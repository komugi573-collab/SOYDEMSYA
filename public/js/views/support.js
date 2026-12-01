/* Поддержка: обращения и переписка со службой */
import { h, icon, fmt } from '../core/dom.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, emptyState, errorState, skeletonRows, requireAuth } from '../components/common.js';
import { field, textInput, applyErrors } from '../components/forms.js';
import { sheet, toastOk, toastErr } from '../components/sheet.js';

const ST = { open: 'Открыто', answered: 'Есть ответ', closed: 'Закрыто', pending: 'В работе' };
const FAQ = [
  ['Как работает «Сойдёмся»?', 'Вы находите товар, пишете продавцу, предлагаете свою цену и договариваетесь. Сервис фиксирует согласованную цену, но не принимает деньги и не подтверждает получение товара.'],
  ['Как не стать жертвой мошенников?', 'Не переводите предоплату незнакомым людям, не переходите по подозрительным ссылкам и не передавайте коды из СМС. Встречайтесь в людных местах и проверяйте товар до расчёта.'],
  ['Почему объявление на проверке?', 'Новые объявления проходят автоматическую проверку на запрещённые товары и спам. Если что-то вызвало вопрос, объявление проверит модератор — обычно это занимает немного времени.'],
  ['Откуда берётся рейтинг?', 'Только из отзывов по завершённым сделкам: оба участника подтвердили сделку, и от одного человека учитывается один голос. Накрутить рейтинг нельзя.'],
  ['Что такое демо-объявления?', 'Это пример наполнения, они отмечены значком «Демо». Написать продавцу демо-объявления нельзя — это не реальные люди.'],
];

export default function supportView(ctx) {
  const box = h('div', { class: 'container' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Поддержка', backTo: '/profile', actions: [h('button', { class: 'icon-btn', 'aria-label': 'Новое обращение', on: { click: () => newTicket() } }, icon('plus', 22))] }), box);
  function newTicket(dealId) {
    if (!requireAuth('Войдите, чтобы написать в поддержку')) return;
    const subject = textInput({ maxlength: 120, placeholder: 'Например: продавец не выходит на связь' });
    const body = h('textarea', { class: 'textarea', rows: 6, maxlength: 3000, placeholder: 'Опишите, что произошло. Укажите номер объявления или сделки, если есть.' });
    const F = { subject: field({ label: 'Тема', input: subject }), body: field({ label: 'Сообщение', input: body }) };
    const send = h('button', { class: 'btn primary grow', on: { click: async () => {
      send.disabled = true;
      try { const r = await api.post('/tickets', { subject: subject.value.trim(), body: body.value.trim(), deal_id: dealId || undefined }); s.close(); toastOk('Обращение отправлено'); router.navigate(`/support?t=${r.id}`); } catch (e) { send.disabled = false; if (!applyErrors(F, e)) toastErr(e); }
    } } }, 'Отправить');
    const s = sheet({ title: dealId ? `Обращение по сделке №${dealId}` : 'Новое обращение', body: h('div', { class: 'col g12' }, F.subject, F.body), footer: [send] });
  }
  async function showList() {
    box.replaceChildren(skeletonRows(2));
    const faq = h('div', { class: 'card list mt12' }, FAQ.map(([q, a]) => { const d = h('details', { class: 'faq' }, h('summary', null, q, icon('back', 16, 'rotm90 chev')), h('p', null, a)); return d; }));
    let mine = null;
    if (store.user) { try { const r = await api.get('/tickets'); mine = h('div', { class: 'col g8' }, r.tickets.length ? r.tickets.map((t) => h('a', { class: 'card pad deal-row', href: `/support?t=${t.id}` }, h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-1' }, t.subject), h('div', { class: 't-small t-muted' }, fmt.ago(t.updated_at))), h('span', { class: ['tag', t.status === 'closed' && 'bad'] }, ST[t.status] || t.status))) : h('p', { class: 't-muted t-small' }, 'Обращений пока нет.')); } catch (e) { mine = errorState(e, showList); } }
    box.replaceChildren(
      h('div', { class: 'card pad support-hero' }, h('div', { class: 'fw-6' }, 'Нужна помощь?'), h('p', { class: 't-small t-muted' }, 'Опишите проблему — ответит живой человек. Если вы столкнулись с мошенниками, сразу напишите нам и пожалуйтесь на объявление или пользователя.'), h('button', { class: 'btn primary mt8', on: { click: () => newTicket(Number(ctx.query.deal) || undefined) } }, icon('chat', 18), 'Написать в поддержку')),
      mine ? h('div', { class: 'mt16' }, h('div', { class: 'section-h' }, 'Мои обращения'), mine) : null,
      h('div', { class: 'section-h mt16' }, 'Частые вопросы'), faq, h('a', { class: 'btn ghost block mt12', href: '/rules' }, icon('shield', 18), 'Правила и безопасность'));
    ctx.ready();
    if (ctx.query.deal && store.user) newTicket(Number(ctx.query.deal));
  }
  async function showTicket(id) {
    box.replaceChildren(skeletonRows(3));
    try {
      const r = await api.get(`/tickets/${id}`); const t = r.ticket;
      const msgs = h('div', { class: 'tk-msgs' }, r.messages.map((m) => h('div', { class: ['tk-msg', m.is_staff && 'staff'] }, h('div', { class: 't-small t-muted' }, `${m.is_staff ? 'Поддержка' : 'Вы'} · ${fmt.ago(m.created_at)}`), h('p', null, m.body))));
      const inp = h('textarea', { class: 'textarea', rows: 3, maxlength: 3000, placeholder: 'Ваше сообщение' });
      const send = h('button', { class: 'btn primary', on: { click: async () => { if (!inp.value.trim()) return; send.disabled = true; try { await api.post(`/tickets/${id}/messages`, { body: inp.value.trim() }); showTicket(id); } catch (e) { send.disabled = false; toastErr(e); } } } }, 'Отправить');
      box.replaceChildren(h('a', { class: 'btn ghost sm', href: '/support' }, icon('back', 16), 'Все обращения'), h('div', { class: 'card pad mt8' }, h('div', { class: 'between' }, h('div', { class: 'fw-6' }, t.subject), h('span', { class: ['tag', t.status === 'closed' && 'bad'] }, ST[t.status] || t.status)), msgs), t.status === 'closed' ? h('p', { class: 't-muted t-small mt12' }, 'Обращение закрыто. Если вопрос остался, создайте новое.') : h('div', { class: 'col g8 mt12' }, inp, send));
    } catch (e) { box.replaceChildren(errorState(e, () => showTicket(id))); }
    ctx.ready();
  }
  const route = () => (ctx.query.t ? showTicket(ctx.query.t) : showList());
  route();
  return { el, title: 'Поддержка', onShow({ resume }) { if (resume) route(); } };
}
