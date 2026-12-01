/* Подписки на продавцов и лента их новых объявлений */
import { h, icon, avatar, stars, plural } from '../core/dom.js';
import { api } from '../core/api.js';
import { topbar, emptyState, errorState, skeletonRows, tabs, sectionTitle } from '../components/common.js';
import { listingCard } from '../components/card.js';
import { toastErr, toastOk } from '../components/sheet.js';

export default function followingView(ctx) {
  const body = h('div'); let tab = 'feed';
  const bar = tabs([{ id: 'feed', label: 'Новые' }, { id: 'sellers', label: 'Продавцы' }], 'feed', (id) => { tab = id; load(); });
  const el = h('div', { class: 'view' }, topbar({ title: 'Подписки', backTo: '/profile' }), h('div', { class: 'container' }, bar, body));
  async function load() {
    body.replaceChildren(skeletonRows(4));
    try {
      if (tab === 'feed') {
        const r = await api.get('/follows/feed');
        body.replaceChildren(r.items.length ? h('div', { class: 'grid mt12' }, r.items.map((l) => listingCard(l, { showSeller: true }))) : emptyState({ icon: 'bell', title: 'Пока тихо', text: 'Подпишитесь на продавцов на их страницах — новые объявления появятся здесь.' }));
      } else {
        const r = await api.get('/follows');
        body.replaceChildren(r.sellers.length ? h('div', { class: 'list mt12' }, r.sellers.map((s) => h('div', { class: 'list-item' }, h('a', { href: `/u/${s.id}`, class: 'row g12 grow', style: { alignItems: 'center', minWidth: 0 } }, avatar(s, 48), h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-6 clamp-1' }, s.name), h('div', { class: 't-small t-muted' }, `${s.city || ''} · ${s.active} ${plural(s.active, 'объявление', 'объявления', 'объявлений')}`), s.rating ? h('div', { class: 'rate-line' }, stars(s.rating, 12), h('b', null, s.rating)) : null)),
          h('button', { class: 'btn outline sm', on: { click: async (e) => { try { await api.del(`/follows/${s.id}`); toastOk('Вы отписались'); load(); } catch (er) { toastErr(er); } } } }, 'Отписаться')))) : emptyState({ icon: 'user', title: 'Вы ни на кого не подписаны', text: 'Откройте профиль продавца и нажмите «Подписаться».' }));
      }
      ctx.ready();
    } catch (e) { body.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: 'Подписки' };
}
