/* Общие небольшие компоненты: верхняя панель вида, пустые состояния, скелетоны, шаблон «нужен вход» */
import { h, icon, rafThrottle } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { router } from '../core/router.js';
import { toast } from './sheet.js';

export function topbar({ title, sub, back = true, backTo = '/', actions = [], extra = null, big = false } = {}) {
  const bar = h('header', { class: 'topbar' },
    h('div', { class: 'topbar-row' },
      back ? h('button', { class: 'icon-btn', 'aria-label': 'Назад', on: { click: () => router.back(backTo) } }, icon('back', 22)) : null,
      h('div', { class: 'title clamp-1' }, title, sub ? h('div', { class: 'sub clamp-1' }, sub) : null),
      actions),
    extra);
  const onScroll = rafThrottle(() => bar.classList.toggle('scrolled', window.scrollY > 6));
  window.addEventListener('scroll', onScroll, { passive: true });
  bar.__off = () => window.removeEventListener('scroll', onScroll);
  return bar;
}

export const iconBtn = (name, label, onClick, extra = {}) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, on: { click: onClick }, ...extra }, icon(name, 22));

export function emptyState({ icon: ic = 'box', title, text, action = null }) {
  return h('div', { class: 'empty' }, h('div', { class: 'em-ico' }, icon(ic, 32)), h('h3', null, title), text ? h('p', null, text) : null, action);
}

export function skeletonCards(n = 6) {
  return Array.from({ length: n }, () => h('div', { class: 'sk-card' }, h('div', { class: 'sk sk-ph' }), h('div', { class: 'sk-body' },
    h('div', { class: 'sk sk-line w60' }), h('div', { class: 'sk sk-line' }), h('div', { class: 'sk sk-line w40' }))));
}
export const skeletonGrid = (n = 8) => h('div', { class: 'grid' }, skeletonCards(n));
export const skeletonRows = (n = 5) => h('div', { class: 'list' }, Array.from({ length: n }, () => h('div', { class: 'list-item' }, h('div', { class: 'sk', style: { width: '44px', height: '44px', borderRadius: '50%' } }), h('div', { class: 'main' }, h('div', { class: 'sk sk-line w60', style: { marginBottom: '8px' } }), h('div', { class: 'sk sk-line w80' })))));

export function errorState(err, retry) {
  return emptyState({
    icon: err && err.offline ? 'wifi-off' : 'warning', title: err && err.offline ? 'Нет соединения' : 'Не удалось загрузить',
    text: err && err.message ? err.message : 'Попробуйте ещё раз.',
    action: retry ? h('button', { class: 'btn primary mt16', on: { click: retry } }, icon('refresh', 18), 'Повторить') : null,
  });
}

/** Требует вход: возвращает true, если пользователь авторизован; иначе предлагает войти. */
export function requireAuth(reason = 'Войдите, чтобы продолжить') {
  if (store.user) return true;
  toast(reason, { type: 'info', action: 'Войти', onAction: () => router.navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`) });
  return false;
}

export function sectionTitle(title, { sub, ico, action } = {}) {
  return h('div', { class: 'section-title' }, h('h2', null, ico ? icon(ico, 20) : null, h('span', null, title, sub ? h('span', { class: 'sub' }, sub) : null)), action || null);
}

/** Вкладки с подвижным индикатором. tabs=[{id,label,n}] */
export function tabs(items, active, onChange) {
  const ind = h('i', { class: 'tab-ind' });
  const root = h('div', { class: 'tabs', role: 'tablist' }, ind);
  const btns = new Map();
  const place = () => { const b = btns.get(root.__active); if (!b) return; ind.style.left = `${b.offsetLeft + 12}px`; ind.style.width = `${Math.max(8, b.offsetWidth - 24)}px`; };
  const set = (id, silent) => {
    root.__active = id;
    btns.forEach((b, k) => { b.classList.toggle('on', k === id); b.setAttribute('aria-selected', k === id); });
    place(); const b = btns.get(id); if (b && b.scrollIntoView) { try { root.scrollTo({ left: b.offsetLeft - 40, behavior: 'smooth' }); } catch { /* ignore */ } }
    if (!silent) onChange && onChange(id);
  };
  for (const it of items) {
    const b = h('button', { class: 'tab', role: 'tab', on: { click: () => set(it.id) } }, it.label, it.n !== undefined && it.n !== null ? h('span', { class: 'n' }, it.n) : null);
    btns.set(it.id, b); root.appendChild(b);
  }
  root.set = set; root.setCount = (id, n) => { const b = btns.get(id); if (!b) return; let s = b.querySelector('.n'); if (!s) { s = h('span', { class: 'n' }); b.appendChild(s); } s.textContent = n; place(); };
  root.__active = active; requestAnimationFrame(() => { set(active, true); setTimeout(place, 120); });
  return root;
}

/** Постраничная подгрузка по IntersectionObserver. load(cursorOrPage) -> { items, next } */
export function infiniteSentinel(onVisible) {
  const el = h('div', { class: 'load-more' }, h('div', { class: 'spinner' }));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) onVisible(); }, { rootMargin: '700px 0px' });
    io.observe(el); el.__off = () => io.disconnect();
  }
  return el;
}

/** Копирует и подписывается на bus; возвращает функцию отписки (для destroy) */
export function subs(...pairs) {
  const offs = pairs.map(([ev, fn]) => bus.on(ev, fn));
  return () => offs.forEach((o) => o());
}

/** Куда ведёт уведомление */
export function notifUrl(n) {
  const d = n.data || {};
  if (d.conv_id) return `/messages/${d.conv_id}`;
  if (d.deal_id) return `/deals/${d.deal_id}`;
  if (d.listing_id) return `/l/${d.listing_id}`;
  if (d.user_id) return `/u/${d.user_id}`;
  if (d.ticket_id) return '/support';
  return '/notifications';
}
