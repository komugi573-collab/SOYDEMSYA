/* Панель продавца: реальные цифры из БД, без «накрутки» */
import { h, icon, fmt, plural, priceText } from '../core/dom.js';
import { api } from '../core/api.js';
import { topbar, errorState, sectionTitle } from '../components/common.js';
import { barChart } from '../components/charts.js';
import { segmented } from '../components/forms.js';

export default function dashboardView(ctx) {
  let days = 14;
  const box = h('div', { class: 'container' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Панель продавца', backTo: '/profile' }), box);
  const kpi = (ico, val, label, sub) => h('div', { class: 'kpi' }, h('div', { class: 'kpi-ico' }, icon(ico, 18)), h('b', null, val), h('span', null, label), sub ? h('em', null, sub) : null);

  async function load() {
    box.replaceChildren(h('div', { class: 'sk', style: { height: '260px', borderRadius: '14px' } }));
    try {
      const s = await api.get('/my/stats', { days });
      const L = s.listings;
      const series = s.views_series.map((p) => ({ v: p.n, label: new Date(p.day * 1000).getDate() }));
      const sumV = series.reduce((a, b) => a + b.v, 0);
      box.replaceChildren(
        h('div', { class: 'kpi-grid' },
          kpi('eye', fmt.num(s.views_total), 'просмотров всего'), kpi('heart', fmt.num(s.favs_total), 'в избранном'),
          kpi('chat', fmt.num(s.messages.incoming), 'обращений', s.messages.unread ? `${s.messages.unread} непрочитанных` : null),
          kpi('handshake', fmt.num(s.offers.total), 'предложений цены', s.offers.pending ? `${s.offers.pending} ждут ответа` : null)),
        h('div', { class: 'card pad mt12' }, h('div', { class: 'between' }, h('div', null, h('div', { class: 'fw-6' }, 'Просмотры по дням'), h('div', { class: 't-small t-muted' }, `${fmt.num(sumV)} за ${days} дн.`)), segmented([[7, '7 дн'], [14, '14 дн'], [30, '30 дн']], days, (v) => { days = Number(v); load(); })),
          h('div', { class: 'mt12' }, barChart(series, { height: 120 }))),
        h('div', { class: 'kpi-grid mt12' },
          kpi('check-c', fmt.num(s.sales.deals), plural(s.sales.deals, 'продажа', 'продажи', 'продаж'), s.sales.sum ? `на ${fmt.money(s.sales.sum)}` : null),
          kpi('box', fmt.num(s.purchases.deals), plural(s.purchases.deals, 'покупка', 'покупки', 'покупок'), s.purchases.saved > 0 ? `сэкономлено ${fmt.money(s.purchases.saved)}` : null)),
        h('div', { class: 'card pad mt12' }, h('div', { class: 'fw-6' }, 'Объявления'), h('div', { class: 'chips-row mt8' },
          [['active', 'Активные'], ['moderation', 'На проверке'], ['reserved', 'Бронь'], ['sold', 'Проданные'], ['archived', 'Архив'], ['draft', 'Черновики']].map(([k, l]) => h('a', { class: 'chip', href: `/my/listings?tab=${k}` }, `${l}: `, h('b', null, L[k] || 0))))),
        sectionTitle('Лучшие объявления'),
        s.top.length ? h('div', { class: 'col g8' }, s.top.map((t) => h('a', { class: 'card pad top-row', href: `/l/${t.id}` },
          t.thumb ? h('img', { src: t.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'ph-empty' }, icon('image', 20)),
          h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-1' }, t.title), h('div', { class: 't-small t-muted row g8', style: { flexWrap: 'wrap' } }, h('span', null, `${fmt.num(t.views)} просм.`), h('span', null, `${t.favs} в избр.`), h('span', null, `${t.chats} ${plural(t.chats, 'чат', 'чата', 'чатов')}`))),
          h('div', { class: 'conv-rate', title: 'Доля просмотров, закончившихся обращением' }, h('b', null, `${String(t.conversion).replace('.', ',')}%`), h('span', null, 'конверсия'))))) : h('p', { class: 't-muted' }, 'Статистика появится после первых просмотров.'),
        h('p', { class: 't-small t-muted mt16' }, 'Все цифры считаются по реальным действиям пользователей: просмотры одного человека не накручиваются, демо-объявления в статистику не попадают.'));
      ctx.ready();
    } catch (e) { box.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: 'Панель продавца', onShow({ resume }) { if (resume) load(); } };
}
