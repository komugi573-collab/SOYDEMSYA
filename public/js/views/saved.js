/* Сохранённые поиски */
import { h, icon, fmt } from '../core/dom.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, emptyState, errorState, skeletonRows } from '../components/common.js';
import { switchRow } from '../components/forms.js';
import { confirmDialog, toastOk, toastErr } from '../components/sheet.js';
import { store } from '../core/store.js';

function describe(p) {
  const parts = [];
  if (p.q) parts.push(`«${p.q}»`);
  const c = p.subcategory_id ? store.catById.get(Number(p.subcategory_id)) : p.category_id ? store.catById.get(Number(p.category_id)) : null; if (c) parts.push(c.name);
  if (p.city) parts.push(p.city);
  if (p.price_min || p.price_max) parts.push(`${p.price_min ? `от ${fmt.num(+p.price_min)}` : ''}${p.price_max ? ` до ${fmt.num(+p.price_max)}` : ''} ₽`.trim());
  if (p.condition) parts.push('состояние');
  return parts.join(' · ') || 'Все объявления';
}
export function searchUrl(p) { const u = new URLSearchParams(); for (const [k, v] of Object.entries(p)) if (v !== '' && v != null) u.set(k, v); return `/search?${u}`; }

export default function savedView(ctx) {
  const body = h('div', { class: 'container' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Сохранённые поиски', backTo: '/profile' }), body);
  async function load() {
    body.replaceChildren(skeletonRows(3));
    try {
      const r = await api.get('/saved-searches');
      body.replaceChildren(r.searches.length ? h('div', { class: 'col g12 mt12' }, r.searches.map((s) => h('div', { class: 'card pad' },
        h('a', { href: s.params.kind === 'wanted' ? `/wanted?${new URLSearchParams(s.params)}` : searchUrl(s.params), class: 'col', style: { gap: '2px' } }, h('div', { class: 'fw-6' }, s.name), h('div', { class: 't-small t-muted' }, describe(s.params))),
        h('div', { class: 'between mt8' }, switchRow({ label: 'Уведомлять о новых', on: s.notify, onChange: async (v) => { try { await api.patch(`/saved-searches/${s.id}`, { notify: v }); } catch (e) { toastErr(e); return false; } } }), h('button', { class: 'icon-btn', 'aria-label': 'Удалить', on: { click: async () => { if (!(await confirmDialog({ title: 'Удалить сохранённый поиск?', ok: 'Удалить', danger: true }))) return; try { await api.del(`/saved-searches/${s.id}`); load(); } catch (e) { toastErr(e); } } } }, icon('trash', 20)))))) : emptyState({ icon: 'bell', title: 'Нет сохранённых поисков', text: 'Выполните поиск и нажмите «Сохранить поиск» — сообщим, когда появятся новые объявления.', action: h('a', { class: 'btn primary mt16', href: '/search?focus=1' }, 'Искать') }));
      ctx.ready();
    } catch (e) { body.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: 'Сохранённые поиски' };
}
