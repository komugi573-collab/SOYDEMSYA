/* Клиентский роутер: History API, анимации направления, сохранение прокрутки, keep-alive для вкладок, стек оверлеев */
import { store, bus } from './store.js';
import { h, clear, parseQS } from './dom.js';

const routes = [];
let host = null;
let cur = null;
let renderToken = 0;
let histIdx = 0;
const keep = new Map(); // key -> { view, el, route }
const KEEP_MAX = 6;
const overlays = [];
let overlayWaiters = [];
let suppressPop = 0;

export function route(pattern, loader, opts = {}) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/\/:([a-zA-Z]+)(\?)?/g, (_, k, opt) => { keys.push(k); return opt ? '(?:/([^/]+))?' : '/([^/]+)'; })}/?$`);
  routes.push({ pattern, re, keys, loader, opts });
}

function match(path) {
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) { const params = {}; r.keys.forEach((k, i) => { params[k] = m[i + 1] ? decodeURIComponent(m[i + 1]) : undefined; }); return { route: r, params }; }
  }
  return null;
}

export const router = {
  start(hostEl) {
    host = hostEl;
    histIdx = (history.state && history.state.idx) || 0;
    history.scrollRestoration = 'manual';
    history.replaceState({ ...(history.state || {}), idx: histIdx }, '');
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', onLinkClick);
    return render(location.pathname + location.search, 'none');
  },
  get path() { return location.pathname; },
  get query() { return parseQS(location.search); },

  async navigate(url, { replace = false } = {}) {
    await router.closeOverlays();
    if (url === location.pathname + location.search && !replace) { window.scrollTo({ top: 0, behavior: 'smooth' }); bus.emit('route:same'); return; }
    saveScroll();
    if (replace) history.replaceState({ idx: histIdx }, '', url);
    else { histIdx++; history.pushState({ idx: histIdx }, '', url); }
    return render(url, replace ? 'fade' : 'fwd');
  },

  /** Назад по истории приложения; если истории нет — переход на запасной адрес */
  back(fallback = '/') {
    if (overlays.length) { router.closeTopOverlay(); return; }
    if (histIdx > 0) history.back(); else router.navigate(fallback, { replace: true });
  },

  /** Меняет query в адресной строке без перерисовки */
  setQuery(params, { replace = true } = {}) {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) u.set(k, v === true ? '1' : String(v));
    const url = location.pathname + (u.toString() ? `?${u}` : '');
    if (replace) history.replaceState({ ...(history.state || {}) }, '', url); else { histIdx++; history.pushState({ idx: histIdx }, '', url); }
  },

  reload() { keep.delete(location.pathname + location.search); return render(location.pathname + location.search, 'fade'); },
  dropCache(prefix) { for (const k of [...keep.keys()]) if (!prefix || k.startsWith(prefix)) { const c = keep.get(k); try { c.view.destroy && c.view.destroy(); } catch { /* ignore */ } keep.delete(k); } },

  /* ---------- Оверлеи: шторки, галерея, диалоги. Системная кнопка «Назад» закрывает верхний ---------- */
  pushOverlay(teardown) {
    const id = Math.random().toString(36).slice(2);
    overlays.push({ id, teardown });
    history.pushState({ __ov: id, idx: histIdx }, '');
    return {
      id,
      close() { return closeOverlay(id); },
    };
  },
  closeTopOverlay() { if (overlays.length) closeOverlay(overlays[overlays.length - 1].id); },
  closeOverlays() {
    if (!overlays.length) return Promise.resolve();
    return new Promise((resolve) => { overlayWaiters.push(resolve); const n = overlays.length; suppressPop = 0; for (let i = 0; i < n; i++) history.back(); });
  },
  get hasOverlay() { return overlays.length > 0; },
};

function closeOverlay(id) {
  const i = overlays.findIndex((o) => o.id === id);
  if (i < 0) return;
  if (i === overlays.length - 1) { history.back(); return; }
  const [o] = overlays.splice(i, 1); try { o.teardown(); } catch { /* ignore */ }
}

function saveScroll() { try { history.replaceState({ ...(history.state || {}), scroll: window.scrollY }, ''); } catch { /* ignore */ } }

function onPop(e) {
  if (overlays.length) {
    const o = overlays.pop();
    try { o.teardown(); } catch (err) { console.error(err); }
    if (!overlays.length && overlayWaiters.length) { const w = overlayWaiters; overlayWaiters = []; w.forEach((f) => f()); }
    return;
  }
  const st = e.state || {};
  if (st.__ov) { history.back(); return; }
  const idx = st.idx ?? 0;
  const dir = idx < histIdx ? 'back' : 'fwd';
  histIdx = idx;
  render(location.pathname + location.search, dir, st.scroll);
}

function onLinkClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.external) return;
  const href = a.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('//')) return;
  e.preventDefault();
  router.navigate(href, { replace: a.dataset.replace === '1' });
}

function notFoundView() {
  return {
    el: h('div', { class: 'view no-nav' }, h('div', { class: 'empty', style: { paddingTop: '30vh' } },
      h('h3', null, 'Страница не найдена'), h('p', null, 'Возможно, ссылка устарела или объявление удалено.'),
      h('a', { class: 'btn primary mt16', href: '/' }, 'На главную'))),
    title: 'Не найдено',
  };
}

async function render(url, dir, scrollTo) {
  const token = ++renderToken;
  const u = new URL(url, location.origin);
  const m = match(u.pathname);
  if (m && m.route.opts.auth && !store.user) {
    const next = encodeURIComponent(u.pathname + u.search);
    history.replaceState({ idx: histIdx }, '', `/login?next=${next}`);
    return render(`/login?next=${next}`, 'fade');
  }
  const key = u.pathname + u.search;
  const prev = cur;
  if (prev) leave(prev);

  let view; let route = m && m.route; let cached = false;
  if (route && route.opts.keepAlive && keep.has(key)) {
    const c = keep.get(key); keep.delete(key); view = c.view; view.el = c.el; cached = true;
  } else {
    const ctx = {
      params: m ? m.params : {}, query: parseQS(u.search), path: u.pathname, url: key, dir, router,
      ready: null, signal: null,
    };
    let readyResolve; const readyP = new Promise((r) => { readyResolve = r; }); ctx.ready = readyResolve; ctx.readyPromise = readyP;
    try {
      if (!m) view = notFoundView();
      else {
        const mod = await route.loader();
        if (token !== renderToken) return;
        view = await mod.default(ctx);
      }
    } catch (err) {
      console.error('route error', err);
      view = { el: h('div', { class: 'view no-nav' }, h('div', { class: 'empty', style: { paddingTop: '28vh' } },
        h('h3', null, 'Не удалось открыть страницу'), h('p', null, err && err.offline ? 'Нет соединения с сервером.' : 'Попробуйте обновить страницу.'),
        h('button', { class: 'btn primary mt16', onClick: () => router.reload() }, 'Повторить'))), title: 'Ошибка' };
    }
    if (token !== renderToken) { try { view.destroy && view.destroy(); } catch { /* ignore */ } return; }
    view.ctx = ctx;
  }

  clear(host);
  const el = view.el;
  if (!cached) { el.classList.add('view-enter'); if (dir === 'fwd' || dir === 'back' || dir === 'fade') el.classList.add(dir); }
  else { el.classList.remove('view-enter'); void el.offsetWidth; el.classList.add('view-enter', 'fade'); }
  host.appendChild(el);
  cur = { key, view, el, route: route || null, tab: route ? route.opts.tab : null };
  document.title = view.title ? `${view.title} — Сойдёмся` : 'Сойдёмся — торговая площадка';
  bus.emit('route', { path: u.pathname, tab: cur.tab, hideNav: !!(route && route.opts.noNav), view });

  // восстановление прокрутки: при возврате — на сохранённую позицию, иначе наверх
  const target = (dir === 'back' || (cached && dir !== 'fwd')) && typeof scrollTo === 'number' ? scrollTo : (cached && cached.scroll) || 0;
  if (cached) { window.scrollTo(0, view.__scroll ?? target ?? 0); view.onShow && view.onShow({ resume: true, dir }); }
  else {
    window.scrollTo(0, 0);
    if (target > 0 && view.ctx && view.ctx.readyPromise) {
      Promise.race([view.ctx.readyPromise, new Promise((r) => setTimeout(r, 900))]).then(() => { if (token === renderToken) window.scrollTo(0, target); });
    }
  }
  view.onShow && !cached && view.onShow({ resume: false, dir });
}

function leave(prev) {
  const view = prev.view;
  try { view.onHide && view.onHide(); } catch { /* ignore */ }
  if (prev.route && prev.route.opts.keepAlive) {
    view.__scroll = window.scrollY;
    keep.set(prev.key, { view, el: prev.el, route: prev.route });
    while (keep.size > KEEP_MAX) { const k = keep.keys().next().value; const c = keep.get(k); try { c.view.destroy && c.view.destroy(); } catch { /* ignore */ } keep.delete(k); }
  } else { try { view.destroy && view.destroy(); } catch (e) { console.error(e); } }
}

/** Для view: узнать, что вид сейчас на экране */
export const isCurrent = (view) => cur && cur.view === view;
