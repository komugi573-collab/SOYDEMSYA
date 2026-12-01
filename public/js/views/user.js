/* Публичный профиль: рейтинг (по реальным сделкам), распределение оценок, объявления, отзывы */
import { h, icon, fmt, avatar, stars, plural } from '../core/dom.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, tabs, emptyState, errorState, skeletonGrid, skeletonRows, requireAuth } from '../components/common.js';
import { listingCard } from '../components/card.js';
import { menuSheet, confirmDialog, toastOk, toastErr } from '../components/sheet.js';
import { reportSheet } from '../components/report.js';

export default function userView(ctx) {
  const id = Number(ctx.params.id); let u = null; let tab = 'listings';
  const head = h('div'); const content = h('div', { class: 'mt12' });
  const bar = h('div');
  const el = h('div', { class: 'view' }, bar, h('div', { class: 'container' }, head, content));

  async function load() {
    try {
      const r = await api.get(`/users/${id}`, null, { retry: 1 }); u = r.user; drawHead(); showTab(location.hash === '#reviews' ? 'reviews' : tab); document.title = `${u.name} — Сойдёмся`; ctx.ready();
    } catch (e) { bar.replaceChildren(topbar({ title: 'Профиль' })); head.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  function drawHead() {
    const own = store.user && store.user.id === u.id;
    bar.replaceChildren(topbar({ title: u.name, actions: !own && store.user ? [h('button', { class: 'icon-btn', 'aria-label': 'Ещё', on: { click: () => menuSheet(u.name, [
      { label: u.blocked ? 'Разблокировать' : 'Заблокировать', icon: 'block', danger: !u.blocked, onClick: async () => { if (!u.blocked && !(await confirmDialog({ title: `Заблокировать ${u.name}?`, text: 'Вы не увидите его объявления и сообщения.', ok: 'Заблокировать', danger: true }))) return; try { if (u.blocked) await api.del(`/blocks/${u.id}`); else await api.put(`/blocks/${u.id}`, {}); api.clearCache(); router.dropCache(); u.blocked = !u.blocked; toastOk(u.blocked ? 'Пользователь заблокирован' : 'Пользователь разблокирован'); } catch (e) { toastErr(e); } } },
      { label: 'Пожаловаться', icon: 'flag', danger: true, onClick: () => reportSheet({ type: 'user', id: u.id, title: 'Жалоба на пользователя' }) }]) } }, icon('more-v', 22))] : [] }));
    const dist = u.rating_distribution || {}; const total = u.reviews || 0;
    const followBtn = own ? h('a', { class: 'btn outline', href: '/profile' }, 'Мой профиль') : h('button', { class: ['btn', u.following ? 'outline' : 'primary'], on: { click: async () => {
      if (!requireAuth('Войдите, чтобы подписаться на продавца')) return;
      try { if (u.following) await api.del(`/follows/${u.id}`); else await api.put(`/follows/${u.id}`, {}); u.following = !u.following; u.followers += u.following ? 1 : -1; drawHead(); toastOk(u.following ? 'Вы подписались на продавца' : 'Вы отписались'); } catch (e) { toastErr(e); }
    } } }, icon(u.following ? 'check' : 'bell', 18), u.following ? 'Вы подписаны' : 'Подписаться');
    head.replaceChildren(h('div', { class: 'card pad' },
      h('div', { class: 'row g12', style: { alignItems: 'center' } }, avatar(u, 68), h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'prof-name clamp-1' }, u.name, u.trusted ? h('span', { class: 'trust', title: 'Надёжный продавец' }, icon('shield-ok', 18)) : null), h('div', { class: 't-small t-muted' }, `${u.city ? `${u.city} · ` : ''}на сервисе ${fmt.since(u.created_at)}`), u.last_seen ? h('div', { class: 't-small t-muted' }, `был(а) ${fmt.ago(u.last_seen)}`) : null)),
      u.is_demo ? h('div', { class: 'tag demo mt8' }, 'Демонстрационный профиль') : null,
      u.bio ? h('p', { class: 'mt12', style: { color: 'var(--text-2)' } }, u.bio) : null,
      h('div', { class: 'stat-row mt12' },
        h('div', { class: 'stat' }, h('b', null, u.rating ? String(u.rating).replace('.', ',') : '—'), u.rating ? stars(u.rating, 12) : h('span', null, 'нет оценок')),
        h('div', { class: 'stat' }, h('b', null, u.deals), h('span', null, plural(u.deals, 'сделка', 'сделки', 'сделок'))), h('div', { class: 'stat' }, h('b', null, u.active_listings), h('span', null, 'на продаже')), h('div', { class: 'stat' }, h('b', null, u.followers), h('span', null, plural(u.followers, 'подписчик', 'подписчика', 'подписчиков')))),
      u.trusted ? h('div', { class: 'alert success mt12' }, icon('shield-ok', 20), h('div', { class: 't-small' }, 'Надёжный продавец: не менее 5 завершённых сделок, отзывы от 3 разных людей и средняя оценка от 4,5. Значок выдаётся автоматически.')) : null,
      h('div', { class: 'mt12' }, followBtn)),
      total ? h('div', { class: 'card pad mt12' }, h('div', { class: 'l-h' }, 'Оценки'), [5, 4, 3, 2, 1].map((n) => h('div', { class: 'dist-row' }, h('span', null, n), icon('star-fill', 12), h('div', { class: 'dist-bar' }, h('i', { style: { width: `${((dist[n] || 0) / total) * 100}%` } })), h('span', { class: 't-muted' }, dist[n] || 0))),
        h('div', { class: 't-small t-muted mt8' }, 'Рейтинг считается по одному голосу от каждого человека, только по завершённым сделкам.')) : null,
      h('div', { class: 'mt12' }, (tabsEl = tabs([{ id: 'listings', label: 'Объявления', n: u.active_listings }, { id: 'reviews', label: 'Отзывы', n: u.reviews }], tab, showTab))));
  }
  let tabsEl;
  async function showTab(t) {
    tab = t; if (tabsEl && tabsEl.__active !== t) tabsEl.set(t, true);
    if (t === 'listings') {
      content.replaceChildren(skeletonGrid(4));
      try { const r = await api.get(`/users/${id}/listings`, { limit: 48 }); content.replaceChildren(r.items.length ? h('div', { class: 'grid' }, r.items.map((l) => listingCard(l))) : emptyState({ icon: 'box', title: 'Нет активных объявлений' })); } catch (e) { content.replaceChildren(errorState(e, () => showTab('listings'))); }
    } else {
      content.replaceChildren(skeletonRows(3));
      try {
        const r = await api.get(`/users/${id}/reviews`);
        content.replaceChildren(r.reviews.length ? h('div', { class: 'col g8' }, r.reviews.map((rv) => h('div', { class: 'card pad review' }, h('div', { class: 'row g8', style: { alignItems: 'center' } }, avatar(rv.author, 34), h('div', { class: 'grow' }, h('div', { class: 'fw-6 t-small' }, rv.author.name), h('div', { class: 'row g8', style: { alignItems: 'center' } }, stars(rv.rating, 12), h('span', { class: 't-small t-muted' }, `${rv.role === 'seller' ? 'Покупатель' : 'Продавец'} · ${fmt.date(rv.created_at)}`)))),
          rv.text ? h('p', { class: 'mt8' }, rv.text) : null, rv.listing ? h('div', { class: 't-small t-muted mt8' }, `Сделка: ${rv.listing.title}`) : null,
          rv.reply ? h('div', { class: 'reply' }, h('b', null, 'Ответ: '), rv.reply) : (store.user && store.user.id === u.id ? h('button', { class: 'btn ghost sm mt8', on: { click: () => replyTo(rv) } }, icon('reply', 14), 'Ответить') : null)))) : emptyState({ icon: 'star', title: 'Отзывов пока нет', text: 'Отзывы появляются только после завершённых сделок.' }));
      } catch (e) { content.replaceChildren(errorState(e, () => showTab('reviews'))); }
    }
  }
  async function replyTo(rv) {
    const { promptDialog } = await import('../components/sheet.js');
    const t = await promptDialog({ title: 'Ответ на отзыв', multiline: true, maxlength: 400, required: true, ok: 'Опубликовать' }); if (!t) return;
    try { await api.post(`/reviews/${rv.id}/reply`, { text: t }); toastOk('Ответ опубликован'); showTab('reviews'); } catch (e) { toastErr(e); }
  }
  load(); return { el, title: '' };
}
