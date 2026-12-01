/* Поиск, категория, «Отдам даром», «Куплю». Состояние хранится в адресе (можно делиться ссылкой). */
import { h, icon, debounce, fmt, plural, lsGet, lsSet, parseQS } from '../core/dom.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { listingCard } from '../components/card.js';
import { skeletonCards, emptyState, errorState, infiniteSentinel, requireAuth } from '../components/common.js';
import { pickCity, pickCategory, filtersSheet, activeFilterCount, SORTS } from '../components/pickers.js';
import { menuSheet, toast, toastErr, toastOk, promptDialog } from '../components/sheet.js';

const NON_QUERY = new Set(['focus']);

function build(ctx, preset = {}) {
  const query = { ...ctx.query };
  const st = { ...query, ...preset };
  if (ctx.params.id) {
    const c = store.catById.get(Number(ctx.params.id));
    if (c) { if (c.parent) { st.category_id = String(c.parent.id); st.subcategory_id = String(c.id); } else st.category_id = String(c.id); }
  }
  if (!st.sort) st.sort = st.q ? 'relevance' : 'new';
  if (st.kind === 'sell') delete st.kind;

  let offset = 0; let total = null; let loading = false; let done = false; let gen = 0; let sentinel = null;
  const title = preset.price_type === 'free' ? 'Отдам даром' : preset.kind === 'wanted' ? 'Куплю' : null;

  const input = h('input', { class: 'input', type: 'search', placeholder: preset.kind === 'wanted' ? 'Что ищут покупатели' : 'Поиск объявлений', value: st.q || '', enterkeyhint: 'search', autocomplete: 'off', maxlength: 120, 'aria-label': 'Поиск', name: 'q' });
  const clearBtn = h('button', { class: 'clear', type: 'button', 'aria-label': 'Очистить', hidden: !st.q, on: { click: () => { input.value = ''; clearBtn.hidden = true; apply({ q: '' }); input.focus(); showSuggest(); } } }, icon('close', 18));
  const suggestBox = h('div', { class: 'suggest-box', hidden: true, role: 'listbox' });
  const back = h('button', { class: 'icon-btn', 'aria-label': 'Назад', on: { click: () => router.back('/') } }, icon('back', 22));
  const bar = h('div', { class: 'search-bar' }, back,
    h('form', { class: 'input-wrap has-prefix', style: { position: 'relative', flex: 1 }, role: 'search', on: { submit: (e) => { e.preventDefault(); suggestBox.hidden = true; input.blur(); apply({ q: input.value.trim(), sort: input.value.trim() ? (st.sort === 'new' ? 'relevance' : st.sort) : (st.sort === 'relevance' ? 'new' : st.sort) }); } } },
      icon('search', 20, 'prefix-ico'), input, clearBtn, suggestBox));
  const header = h('div', { class: 'topbar' }, h('div', { class: 'topbar-row' }, bar));
  const panel = h('div', { class: 'search-panel' });
  const info = h('div');
  const grid = h('div', { class: 'grid' });
  const results = h('div', null, grid);
  const el = h('div', { class: 'view' }, header, h('div', { class: 'container' }, title ? h('h1', { class: 't-h2 mt8' }, title) : null, panel, info, results));

  /* ---- подсказки ---- */
  let sugTimer = 0;
  async function showSuggest() {
    const v = input.value.trim();
    const mine = []; const frag = [];
    const row = (ico, text, onClick, extra) => h('button', { class: 'suggest-item', role: 'option', type: 'button', on: { pointerdown: (e) => e.preventDefault(), click: onClick } }, icon(ico, 18), h('span', { class: 'clamp-1' }, text), extra || null);
    if (v.length < 2) {
      if (store.user) { try { const r = await api.get('/search-history'); r.queries.slice(0, 6).forEach((q) => frag.push(row('clock', q, () => runQuery(q), h('small', { role: 'button', 'aria-label': 'Удалить из истории', on: { click: async (e) => { e.stopPropagation(); await api.del('/search-history', { query: q }).catch(() => {}); showSuggest(); } } }, icon('close', 14))))); if (r.queries.length) frag.unshift(h('div', { class: 'suggest-head' }, h('span', null, 'Вы искали'), h('button', { class: 'link', type: 'button', on: { pointerdown: (e) => e.preventDefault(), click: async () => { await api.del('/search-history', {}).catch(() => {}); showSuggest(); } } }, 'Очистить'))); } catch { /* ignore */ } }
      try { const p = await api.get('/popular-queries', null, { ttl: 120 }); if (p.queries.length) { frag.push(h('div', { class: 'suggest-head' }, h('span', null, 'Популярное'))); p.queries.slice(0, 6).forEach((q) => frag.push(row('trend', q, () => runQuery(q)))); } } catch { /* ignore */ }
    } else {
      try {
        const r = await api.get('/suggest', { q: v }, { retry: 0 });
        if (input.value.trim() !== v) return;
        r.suggestions.forEach((s) => {
          if (s.type === 'category') frag.push(row('grid', s.text, () => { suggestBox.hidden = true; router.navigate(`/c/${s.subcategory_id || s.category_id}`); }, h('small', null, 'категория')));
          else frag.push(row('search', s.text, () => runQuery(s.text), s.hint ? h('small', null, s.hint) : null));
        });
      } catch { /* ignore */ }
    }
    suggestBox.replaceChildren(...frag); suggestBox.hidden = !frag.length;
  }
  function runQuery(q) { input.value = q; clearBtn.hidden = !q; suggestBox.hidden = true; input.blur(); apply({ q, sort: st.sort === 'new' ? 'relevance' : st.sort }); }
  input.addEventListener('input', () => { clearBtn.hidden = !input.value; clearTimeout(sugTimer); sugTimer = setTimeout(showSuggest, 140); });
  input.addEventListener('focus', () => showSuggest());
  input.addEventListener('blur', () => setTimeout(() => { suggestBox.hidden = true; }, 120));
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { suggestBox.hidden = true; input.blur(); } });

  /* ---- панель ---- */
  function catLabel() {
    const sub = st.subcategory_id && store.catById.get(Number(st.subcategory_id));
    const cat = st.category_id && store.catById.get(Number(st.category_id));
    return sub ? sub.name : cat ? cat.name : 'Все категории';
  }
  function drawPanel() {
    const fc = activeFilterCount(st);
    const chips = h('div', { class: 'chips scroll' },
      h('button', { class: ['chip', (st.category_id) && 'on'], on: { click: async () => { const r = await pickCategory({ categoryId: Number(st.category_id) || null, subcategoryId: Number(st.subcategory_id) || null, allowAll: true, title: 'Категория' }); if (r) { for (const k of Object.keys(st)) if (k.startsWith('a.')) delete st[k]; apply({ category_id: r.category_id || '', subcategory_id: r.subcategory_id || '' }, true); } } } }, icon('grid', 16), catLabel(), icon('back', 14, 'rotm90')),
      h('button', { class: ['chip', st.city && 'on'], on: { click: async () => { const r = await pickCity({ current: st.city || null, allowAll: true, title: 'Город' }); if (r === null) return; apply({ city: r === 'all' ? '' : r.name }); } } }, icon('location', 16), st.city || 'Вся Россия', icon('back', 14, 'rotm90')),
      h('button', { class: ['chip', fc && 'on'], on: { click: openFilters } }, icon('filter', 16), 'Фильтры', fc ? h('span', { class: 'filter-count' }, fc) : null),
      st.bargain ? h('button', { class: 'chip on', on: { click: () => apply({ bargain: '' }) } }, 'Торг', icon('close', 14)) : null,
      st.price_type === 'exchange' && !preset.price_type ? h('button', { class: 'chip on', on: { click: () => apply({ price_type: '' }) } }, 'Обмен', icon('close', 14)) : null);
    const sortLabel = (SORTS.find((s) => s.id === st.sort) || SORTS[1]).label;
    const row = h('div', { class: 'sort-row' }, info, h('button', { class: 'chip ghost', on: { click: openSort } }, icon('sort', 16), sortLabel));
    const subs = [];
    const root = st.category_id && store.catById.get(Number(st.category_id));
    if (root && !st.subcategory_id && root.subs && root.subs.length) subs.push(h('div', { class: 'chips scroll subcats' }, root.subs.map((s) => h('a', { class: 'chip', href: `/c/${s.id}` }, s.name))));
    panel.replaceChildren(chips, ...subs, row);
  }
  function openSort() {
    menuSheet('Сортировка', SORTS.filter((s) => (!s.q || st.q) && (!s.auth || store.user)).map((s) => ({ label: s.label, selected: st.sort === s.id, onClick: () => apply({ sort: s.id }) })));
  }
  async function openFilters() {
    const r = await filtersSheet(st, { counter: async (p) => { const q = qparams(p); q.limit = 1; q.offset = 0; return (await api.get('/listings', q, { retry: 0 })).total; } });
    if (r) { for (const k of Object.keys(st)) delete st[k]; Object.assign(st, r); apply({}, true); }
  }

  const qparams = (s = st) => { const o = {}; for (const [k, v] of Object.entries(s)) if (v !== '' && v !== undefined && !NON_QUERY.has(k)) o[k] = v; if (preset.kind) o.kind = preset.kind; if (preset.price_type) o.price_type = preset.price_type; return o; };

  function apply(patch, force) {
    for (const [k, v] of Object.entries(patch)) { if (v === '' || v === undefined || v === null) delete st[k]; else st[k] = v; }
    if (patch.category_id !== undefined && !patch.subcategory_id) delete st.subcategory_id;
    if (!st.q && st.sort === 'relevance') st.sort = 'new';
    const keep = { ...st }; delete keep.kind; if (preset.price_type) delete keep.price_type;
    router.setQuery(keep);
    reset();
  }

  async function loadMore() {
    if (loading || done) return; loading = true; const my = gen;
    const first = offset === 0;
    if (first) grid.replaceChildren(...skeletonCards(8));
    try {
      const r = await api.get('/listings', { ...qparams(), limit: 24, offset }, { retry: 1, persist: first && !st.q });
      if (my !== gen) return;
      if (first) grid.replaceChildren();
      total = r.total; r.items.forEach((l) => grid.append(listingCard(l)));
      offset += r.items.length; done = !r.hasMore || !r.items.length;
      drawInfo(r);
      if (sentinel) sentinel.remove();
      if (!done) { sentinel = infiniteSentinel(loadMore); results.append(sentinel); }
      if (first) ctx.ready();
    } catch (e) {
      if (my !== gen) return;
      if (first) { grid.replaceChildren(); grid.append(h('div', { style: { gridColumn: '1/-1' } }, errorState(e, () => { loading = false; reset(); }))); }
      else toastErr(e);
    } finally { if (my === gen) loading = false; }
  }
  function drawInfo(r) {
    const parts = [];
    if (r && total !== null) parts.push(h('span', { class: 'res-count' }, total === 0 ? 'Ничего не найдено' : `${fmt.num(total)} ${plural(total, 'объявление', 'объявления', 'объявлений')}`));
    info.replaceChildren(...parts);
    el.querySelectorAll('.corrected, .empty-res').forEach((n) => n.remove());
    if (r && r.corrected && st.q) info.after(h('div', { class: 'corrected' }, 'Показаны результаты по запросу «', h('b', null, r.corrected), '» — по «', st.q, '» нашлось мало.'));
    if (r && total === 0) {
      const saveable = st.q || activeFilterCount(st) || st.category_id;
      results.prepend(h('div', { class: 'empty-res' }, emptyState({ icon: 'search', title: 'Ничего не нашли', text: 'Попробуйте изменить запрос, убрать часть фильтров или выбрать другой город.', action: h('div', { class: 'row g8 mt16', style: { justifyContent: 'center', flexWrap: 'wrap' } }, activeFilterCount(st) || st.city ? h('button', { class: 'btn outline', on: { click: () => { for (const k of Object.keys(st)) if (k.startsWith('a.') || ['price_min', 'price_max', 'condition', 'posted', 'price_type', 'seller_rating', 'bargain', 'delivery', 'city'].includes(k)) delete st[k]; apply({}); } } }, 'Сбросить фильтры') : null, saveable ? h('button', { class: 'btn primary', on: { click: saveSearch } }, icon('bell', 18), 'Сообщить о новых') : null) })));
    } else if (r && total > 0 && (st.q || activeFilterCount(st)) && store.user !== undefined) {
      info.append(h('button', { class: 'link-btn', type: 'button', on: { click: saveSearch } }, icon('bell', 16), 'Сохранить поиск'));
    }
  }
  async function saveSearch() {
    if (!requireAuth('Войдите, чтобы сохранять поиски и получать уведомления')) return;
    const name = await promptDialog({ title: 'Сохранить поиск', text: 'Мы сообщим, когда появятся новые объявления по этому запросу.', value: st.q || catLabel(), maxlength: 60, ok: 'Сохранить' });
    if (name === null) return;
    const params = qparams(); delete params.limit; delete params.offset;
    try { await api.post('/saved-searches', { name, params, notify: true }); toastOk('Поиск сохранён. Уведомим о новых объявлениях.', { action: 'Мои поиски', onAction: () => router.navigate('/saved-searches') }); } catch (e) { toastErr(e); }
  }
  function reset() { gen++; offset = 0; total = null; done = false; loading = false; if (sentinel) { sentinel.remove(); sentinel = null; } drawPanel(); loadMore(); }

  drawPanel(); loadMore();
  if (ctx.query.focus) setTimeout(() => { input.focus(); }, 300);
  return {
    el, title: title || (st.q ? st.q : catLabel() !== 'Все категории' ? catLabel() : 'Поиск'),
    onShow() { if (ctx.query.focus && !input.value) input.focus(); },
    destroy() { clearTimeout(sugTimer); },
  };
}

export default function searchView(ctx) { return build(ctx); }
export function freeView(ctx) { return build(ctx, { price_type: 'free' }); }
export function wantedView(ctx) { return build(ctx, { kind: 'wanted' }); }
