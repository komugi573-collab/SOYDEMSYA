/* Сделки: список и карточка сделки с историей торга. Деньги в сервисе не участвуют. */
import { h, icon, fmt, avatar, plural } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { realtime } from '../core/ws.js';
import { topbar, tabs, emptyState, errorState, skeletonRows, subs } from '../components/common.js';
import { dealBanner, reviewSheet, bargainTimeline, DEAL_STATUS } from '../components/deal-ui.js';
import { reportSheet } from '../components/report.js';

const FILTERS = [['active', 'Текущие'], ['completed', 'Завершённые'], ['cancelled', 'Отменённые']];
const inGroup = (d, g) => (g === 'active' ? ['agreed', 'reserved'].includes(d.status) : d.status === g);

export default function dealsView(ctx) {
  let all = []; let group = ctx.query.f || 'active';
  const list = h('div', { class: 'col g8 mt12' });
  const bar = tabs(FILTERS.map(([id, label]) => ({ id, label })), group, (id) => { group = id; draw(); });
  const el = h('div', { class: 'view' }, topbar({ title: 'Мои сделки', backTo: '/profile' }), h('div', { class: 'container' }, bar, h('p', { class: 't-small t-muted mt8' }, 'Сойдёмся не принимает деньги и ничего не гарантирует: сервис фиксирует договорённость о цене и помогает не потерять детали.'), list));
  function draw() {
    FILTERS.forEach(([id]) => bar.setCount(id, all.filter((d) => inGroup(d, id)).length || ''));
    const rows = all.filter((d) => inGroup(d, group));
    list.replaceChildren(...(rows.length ? rows.map((d) => h('a', { class: ['card pad deal-row', `st-${d.status}`], href: `/deals/${d.id}` },
      d.listing && d.listing.thumb ? h('img', { src: d.listing.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'ph-empty' }, icon('image', 20)),
      h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-1' }, d.listing ? d.listing.title : 'Объявление удалено'), h('div', { class: 't-small t-muted clamp-1' }, `${d.role === 'seller' ? 'Покупатель' : 'Продавец'}: ${d.other.name}`), h('div', { class: 'row g8 mt8', style: { alignItems: 'center' } }, h('b', null, fmt.money(d.agreed_price)), h('span', { class: ['tag', d.status === 'completed' && 'ok', d.status === 'cancelled' && 'bad'] }, DEAL_STATUS[d.status]))),
      d.can_review ? h('span', { class: 'tag warn' }, 'Отзыв') : icon('back', 18, 'rot180 t-muted'))) : [emptyState({ icon: 'handshake', title: 'Сделок пока нет', text: 'Договоритесь о цене в чате — и сделка появится здесь.' })]));
  }
  async function load() {
    list.replaceChildren(skeletonRows(3));
    try { all = (await api.get('/deals', null, { retry: 1 })).deals; draw(); ctx.ready(); } catch (e) { list.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load();
  const off = subs(['ws:deal', () => load()], ['resync', load]);
  return { el, title: 'Сделки', destroy: off, onShow({ resume }) { if (resume) load(); } };
}

export function dealView(ctx) {
  const id = Number(ctx.params.id); let deal = null;
  const box = h('div', { class: 'container' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Сделка', backTo: '/deals' }), box);
  function draw() {
    const d = deal; const me = store.user;
    box.replaceChildren(
      dealBanner(d, { onChange: (nd) => { deal = { ...deal, ...nd }; load(); }, openReview: (x) => reviewSheet(x, () => load()) }),
      h('a', { class: 'card pad deal-row mt12', href: d.listing ? `/l/${d.listing.id}` : '#' }, d.listing && d.listing.thumb ? h('img', { src: d.listing.thumb, alt: '' }) : h('div', { class: 'ph-empty' }, icon('image', 20)), h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-2' }, d.listing ? d.listing.title : 'Объявление удалено'), h('div', { class: 't-small t-muted mt8' }, `Цена в объявлении: ${fmt.money(d.original_price)}`))),
      h('a', { class: 'card pad deal-row mt12', href: `/u/${d.other.id}` }, avatar(d.other, 44), h('div', { class: 'grow' }, h('div', { class: 'fw-6' }, d.other.name), h('div', { class: 't-small t-muted' }, d.role === 'seller' ? 'Покупатель' : 'Продавец')), icon('back', 18, 'rot180 t-muted')),
      h('div', { class: 'row g8 mt12' }, d.conv_id ? h('a', { class: 'btn outline grow', href: `/messages/${d.conv_id}` }, icon('chat', 18), 'Открыть чат') : null, d.status === 'completed' || d.status === 'cancelled' ? h('a', { class: 'btn outline grow', href: `/support?deal=${d.id}` }, icon('help', 18), 'Проблема со сделкой') : h('a', { class: 'btn ghost grow', href: `/support?deal=${d.id}` }, icon('help', 18), 'Написать в поддержку')),
      d.offers && d.offers.length ? h('div', { class: 'card pad mt12' }, h('div', { class: 'fw-6 mb8' }, 'История торга'), bargainTimeline(d.offers, d.original_price, me.id)) : null,
      d.my_review || d.their_review ? h('div', { class: 'card pad mt12' }, h('div', { class: 'fw-6' }, 'Отзывы'),
        [['Ваш отзыв', d.my_review], [`Отзыв ${d.other.name}`, d.their_review]].filter((x) => x[1]).map(([t, r]) => h('div', { class: 'mt8' }, h('div', { class: 't-small t-muted' }, t), h('div', { class: 'row g8', style: { alignItems: 'center' } }, h('b', null, `${r.rating} / 5`), h('span', null, r.text || '')))),
        d.their_review ? h('button', { class: 'btn ghost sm mt8', on: { click: () => reportSheet({ type: 'review', id: d.their_review.id, title: 'Жалоба на отзыв' }) } }, icon('flag', 14), 'Пожаловаться на отзыв') : null) : null,
      h('p', { class: 't-small t-muted mt16' }, `Сделка создана ${fmt.date(d.created_at)}${d.completed_at ? `, завершена ${fmt.date(d.completed_at)}` : ''}. Передача товара и расчёт происходят вне сервиса.`));
  }
  async function load() { try { deal = (await api.get(`/deals/${id}`, null, { retry: 1 })).deal; draw(); } catch (e) { box.replaceChildren(errorState(e, load)); } ctx.ready(); }
  load();
  const off = subs(['ws:deal', ({ deal: d }) => { if (d && d.id === id) load(); }], ['resync', load]);
  return { el, title: 'Сделка', destroy: off };
}
