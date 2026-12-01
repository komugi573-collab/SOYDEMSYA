/* Центр уведомлений */
import { h, icon, fmt } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, emptyState, errorState, skeletonRows, notifUrl, subs } from '../components/common.js';
import { confirmDialog, toastErr } from '../components/sheet.js';

const ICONS = { message: 'chat', offer: 'handshake', deal: 'handshake', review: 'star', price_drop: 'trend', favorite: 'heart', follow: 'user', moderation: 'shield', support: 'help', system: 'bell' };

export default function notificationsView(ctx) {
  let items = [];
  const list = h('div', { class: 'list' });
  const mark = h('button', { class: 'icon-btn', 'aria-label': 'Прочитать всё', on: { click: async () => { try { await api.post('/notifications/read', {}); items.forEach((n) => { n.read = true; }); store.unreadNotifs = 0; bus.emit('badges'); draw(); } catch (e) { toastErr(e); } } } }, icon('check-all', 22));
  const del = h('button', { class: 'icon-btn', 'aria-label': 'Очистить', on: { click: async () => { if (!(await confirmDialog({ title: 'Очистить уведомления?', ok: 'Очистить', danger: true }))) return; try { await api.del('/notifications'); items = []; store.unreadNotifs = 0; bus.emit('badges'); draw(); } catch (e) { toastErr(e); } } } }, icon('trash', 22));
  const el = h('div', { class: 'view' }, topbar({ title: 'Уведомления', backTo: '/profile', actions: [mark, del] }), h('div', { class: 'container' }, list));
  function draw() {
    list.replaceChildren(...(items.length ? items.map((n) => h('a', { class: ['list-item notif', !n.read && 'unread'], href: notifUrl(n), on: { click: () => { if (!n.read) { n.read = true; api.post('/notifications/read', { id: n.id }).catch(() => {}); store.unreadNotifs = Math.max(0, store.unreadNotifs - 1); bus.emit('badges'); } } } },
      h('div', { class: 'n-ico' }, icon(ICONS[n.type] || 'bell', 20)), h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-6 clamp-1' }, n.title), n.body ? h('div', { class: 't-small clamp-2', style: { color: 'var(--text-2)' } }, n.body) : null, h('div', { class: 't-small t-muted' }, fmt.ago(n.created_at))), !n.read ? h('i', { class: 'dot-unread' }) : null)) : [emptyState({ icon: 'bell', title: 'Уведомлений нет', text: 'Здесь появятся сообщения, предложения цены, ответы на сделки и снижение цен в избранном.' })]));
    mark.hidden = !items.some((n) => !n.read); del.hidden = !items.length;
  }
  async function load() {
    try { const r = await api.get('/notifications', null, { retry: 1 }); items = r.items; store.unreadNotifs = r.unread; bus.emit('badges'); draw(); } catch (e) { list.replaceChildren(errorState(e, load)); }
    ctx.ready();
  }
  list.replaceChildren(skeletonRows(5)); load();
  const off = subs(['notification', load], ['resync', load]);
  return { el, title: 'Уведомления', destroy: off, onShow({ resume }) { if (resume) load(); } };
}
