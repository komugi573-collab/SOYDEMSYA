/* Жалоба на объявление / пользователя / сообщение / отзыв */
import { h, icon } from '../core/dom.js';
import { api } from '../core/api.js';
import { sheet, toastOk, toastErr } from './sheet.js';
import { requireAuth } from './common.js';

export const REASONS = [
  ['fraud', 'Мошенничество', 'Просят предоплату, ссылки, уход из сервиса'],
  ['prohibited', 'Запрещённый товар', 'Оружие, наркотики, поддельные документы и т. п.'],
  ['fake', 'Подделка или неверное описание', 'Товар не соответствует объявлению'],
  ['spam', 'Спам или реклама', 'Навязчивые рассылки, повторы'],
  ['abuse', 'Оскорбления и угрозы', 'Грубость, давление, дискриминация'],
  ['wrong_category', 'Неверная категория', ''],
  ['duplicate', 'Дубликат объявления', ''],
  ['other', 'Другое', 'Опишите проблему'],
];

export function reportSheet({ type, id, title = 'Пожаловаться' }) {
  if (!requireAuth('Войдите, чтобы отправить жалобу')) return;
  let reason = null;
  const details = h('textarea', { class: 'textarea', rows: 3, maxlength: 500, placeholder: 'Подробности (необязательно)' });
  const err = h('div', { class: 'err' });
  const list = h('div', { class: 'radio-list' }, REASONS.map(([k, label, sub]) => h('button', { class: 'radio-row', type: 'button', 'aria-pressed': 'false', on: { click: (e) => {
    reason = k; list.querySelectorAll('.radio-row').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', b === e.currentTarget); }); err.textContent = '';
  } } }, h('span', { class: 'radio-dot' }), h('span', { class: 'grow' }, label, sub ? h('div', { class: 's' }, sub) : null))));
  const send = h('button', { class: 'btn primary grow', on: { click: async () => {
    if (!reason) { err.textContent = 'Выберите причину'; return; }
    send.disabled = true;
    try { await api.post('/reports', { target_type: type, target_id: id, reason, details: details.value.trim() }); s.close(); toastOk('Жалоба отправлена. Модераторы проверят её.'); } catch (e) { send.disabled = false; toastErr(e); }
  } } }, 'Отправить');
  const s = sheet({ title, body: h('div', null, list, err, h('div', { class: 'mt12' }, details)), footer: [h('button', { class: 'btn outline', on: { click: () => s.close() } }, 'Отмена'), send] });
}
