/* Сравнение объявлений: до 4 штук, различия подсвечиваются, лучшая цена отмечена */
import { h, icon, fmt, lazyImg } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, emptyState, errorState } from '../components/common.js';
import { toggleCompare } from '../components/card.js';
import { lsSet } from '../core/dom.js';

export default function compareView(ctx) {
  const body = h('div', { class: 'container' });
  const el = h('div', { class: 'view no-nav' }, topbar({ title: 'Сравнение', backTo: '/favorites', actions: [h('button', { class: 'btn ghost sm', on: { click: () => { store.compare = []; lsSet('compare', []); bus.emit('compare'); load(); } } }, 'Очистить')] }), body);
  let onlyDiff = false;
  async function load() {
    const ids = store.compare.slice(0, 4);
    if (ids.length < 2) { body.replaceChildren(emptyState({ icon: 'compare', title: ids.length ? 'Добавьте ещё одно объявление' : 'Нечего сравнивать', text: 'Выберите от 2 до 4 объявлений: на карточках в избранном или в меню «⋯» на странице объявления.', action: h('a', { class: 'btn primary mt16', href: '/' }, 'К объявлениям') })); ctx.ready(); return; }
    try {
      const r = await api.get('/compare', { ids: ids.join(',') });
      const cols = r.items.length;
      const tbl = h('div', { class: 'cmp', style: { '--cols': cols } });
      tbl.append(h('div', { class: 'cmp-head' }, h('div', { class: 'cmp-label' }), ...r.items.map((it, i) => h('div', { class: ['cmp-col', r.best_price_index === i && 'best'] },
        h('a', { href: `/l/${it.id}`, class: 'cmp-ph' }, it.photo ? lazyImg(it.photo.thumb, { alt: it.title, color: it.photo.color }) : icon('image', 28), r.best_price_index === i ? h('span', { class: 'tag success cmp-best' }, 'Лучшая цена') : null),
        h('a', { href: `/l/${it.id}`, class: 'clamp-2 fw-5' }, it.title), h('button', { class: 'btn ghost sm', on: { click: () => { toggleCompare(it.id); load(); } } }, icon('close', 14), 'Убрать')))));
      const rows = r.rows.filter((x) => !onlyDiff || x.differs);
      rows.forEach((row) => tbl.append(h('div', { class: ['cmp-row', row.differs && 'diff'] }, h('div', { class: 'cmp-label' }, row.label), ...row.values.map((v) => h('div', { class: 'cmp-cell' }, v === null || v === undefined || v === '' ? '—' : String(v))))));
      body.replaceChildren(h('label', { class: 'cb-row', style: { margin: '10px 0' } }, h('input', { type: 'checkbox', class: 'cb', checked: onlyDiff, on: { change: (e) => { onlyDiff = e.target.checked; load(); } } }), h('span', { class: 'cb-box' }, icon('check', 14)), h('span', null, 'Показывать только различия')), h('div', { class: 'cmp-wrap' }, tbl));
      ctx.ready();
    } catch (e) { body.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load();
  return { el, title: 'Сравнение' };
}
