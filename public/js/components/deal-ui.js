/* Торг и сделка: шторка предложения, карточка предложения в чате, визуализация торга, баннер сделки, отзыв */
import { h, icon, fmt, avatar, stars } from '../core/dom.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { sheet, confirmDialog, promptDialog, toastOk, toastErr } from './sheet.js';

export const OFFER_STATUS = {
  pending: ['Ждёт ответа', 'warning'], accepted: ['Принято', 'success'], declined: ['Отклонено', 'danger'],
  countered: ['Есть встречное', 'info'], cancelled: ['Отозвано', 'muted'], expired: ['Истекло', 'muted'],
};
export const DEAL_STATUS = { agreed: 'Цена согласована', reserved: 'Товар забронирован', completed: 'Сделка завершена', cancelled: 'Сделка отменена' };

export function timeLeft(ts) {
  const s = ts - Math.floor(Date.now() / 1000);
  if (s <= 0) return 'истекает';
  const hh = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60);
  return hh >= 1 ? `осталось ${hh} ч ${mm} мин` : `осталось ${Math.max(1, mm)} мин`;
}

/**
 * Шторка ввода цены. mode: 'new' (покупатель) | 'counter' (встречное).
 * limits: { min, max, price } — допустимый диапазон. Возвращает Promise<number|null>
 */
export function amountSheet({ mode, price, min, max, bargain = true, title, hint }) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    let value = mode === 'new' ? (price ? Math.round(price * 0.9 / 10) * 10 : 0) : Math.round((min + max) / 2);
    const input = h('input', { class: 'input amount-input', inputmode: 'numeric', 'aria-label': 'Сумма, ₽', placeholder: '0' });
    const err = h('div', { class: 'err', style: { display: 'none' }, role: 'alert' });
    const setVal = (v) => { value = Math.max(0, Math.round(v)); input.value = value ? fmt.num(value) : ''; check(); };
    const check = () => {
      let m = '';
      if (!value) m = 'Введите сумму';
      else if (max && value > max) m = `Не больше ${fmt.money(max)}`;
      else if (min && value < min) m = `Не меньше ${fmt.money(min)}`;
      err.textContent = m; err.style.display = m ? 'block' : 'none'; ok.disabled = !!m; return !m;
    };
    input.addEventListener('input', () => { const d = input.value.replace(/\D/g, '').slice(0, 11); value = Number(d) || 0; input.value = d ? fmt.num(value) : ''; check(); });
    const presets = [];
    if (mode === 'new' && price) {
      [[0, 'Цена объявления'], [5, '−5%'], [10, '−10%'], [15, '−15%']].forEach(([p, l]) => { if (!bargain && p) return; presets.push([Math.round(price * (1 - p / 100)), l]); });
    } else if (mode === 'counter' && min && max) {
      [min, Math.round((min + max) / 2), max].filter((v, i, a) => a.indexOf(v) === i).forEach((v) => presets.push([v, v === min ? 'Минимум' : v === max ? 'Максимум' : 'Середина']));
    }
    const chips = h('div', { class: 'chips wrapped' }, presets.map(([v, l]) => h('button', { class: 'chip', type: 'button', on: { click: () => setVal(v) } }, h('span', null, l), h('b', { style: { marginLeft: '6px' } }, fmt.money(v)))));
    const ok = h('button', { class: 'btn primary grow', on: { click: () => { if (check()) { fin(value); s.close(); } } } }, mode === 'new' ? 'Отправить предложение' : 'Отправить встречную цену');
    const s = sheet({
      title: title || (mode === 'new' ? 'Предложить цену' : 'Встречная цена'), onClose: () => fin(null),
      body: h('div', { class: 'col g12' },
        price ? h('div', { class: 'between t-muted' }, h('span', null, 'Цена в объявлении'), h('b', { class: 't-text' }, fmt.money(price))) : null,
        hint ? h('div', { class: 't-small t-muted' }, hint) : null,
        h('div', { class: 'input-wrap' }, input, h('span', { class: 'suffix' }, '₽')), err, chips,
        h('div', { class: 'alert info' }, icon('info', 18), h('div', { class: 't-small' }, 'Согласование цены не списывает деньги и не подтверждает получение товара. Расплачиваетесь вы лично при встрече.'))),
      footer: [h('button', { class: 'btn outline', on: { click: () => s.close() } }, 'Отмена'), ok],
    });
    setVal(value); input.focus && setTimeout(() => input.select(), 360);
  });
}

/** Визуализация торга: «лестница» цен от цены объявления до итога */
export function bargainTimeline(offers, listingPrice, meId) {
  if (!offers.length) return null;
  const vals = [listingPrice, ...offers.map((o) => o.amount)].filter((v) => v);
  const hi = Math.max(...vals); const lo = Math.min(...vals); const span = Math.max(1, hi - lo);
  const pos = (v) => `${8 + ((v - lo) / span) * 84}%`;
  const rows = [];
  if (listingPrice) rows.push(h('div', { class: 'bt-row base' }, h('span', { class: 'bt-dot' }), h('div', { class: 'bt-bar' }, h('i', { style: { left: pos(listingPrice) } })), h('div', { class: 'bt-txt' }, h('b', null, fmt.money(listingPrice)), h('span', null, 'Цена в объявлении'))));
  offers.forEach((o) => {
    const mine = o.from_id === meId; const st = OFFER_STATUS[o.status] || ['', 'muted'];
    rows.push(h('div', { class: ['bt-row', mine ? 'me' : 'other', `st-${o.status}`] }, h('span', { class: 'bt-dot' }), h('div', { class: 'bt-bar' }, h('i', { style: { left: pos(o.amount) } })),
      h('div', { class: 'bt-txt' }, h('b', null, fmt.money(o.amount)), h('span', null, `${mine ? 'Вы' : 'Собеседник'} · ${fmt.time(o.created_at)}`), h('em', { class: `tone-${st[1]}` }, st[0]))));
  });
  return h('div', { class: 'bt' }, rows);
}

/** Пузырь предложения внутри ленты чата */
export function offerBubble(m, o, { me, listing, actions }) {
  // o — актуальное состояние предложения (из кэша), m.offer — на момент отправки
  const offer = o || m.offer; if (!offer) return h('div', { class: 'bubble system' }, 'Предложение цены');
  const mine = offer.from_id === me; const st = OFFER_STATUS[offer.status] || ['', 'muted'];
  const toMe = offer.to_id === me; const pending = offer.status === 'pending' && offer.expires_at > Math.floor(Date.now() / 1000);
  const diff = listing && listing.price ? listing.price - offer.amount : 0;
  const el = h('div', { class: ['offer-card', mine ? 'mine' : 'theirs', `st-${offer.status}`] },
    h('div', { class: 'oc-head' }, icon('handshake', 16), h('span', null, mine ? 'Ваше предложение' : 'Предложение цены'), h('span', { class: `tag ${st[1]}` }, pending ? st[0] : st[0])),
    h('div', { class: 'oc-amount' }, fmt.money(offer.amount)),
    diff > 0 ? h('div', { class: 'oc-sub' }, `на ${fmt.money(diff)} (${Math.round((diff / listing.price) * 100)}%) ниже цены объявления`) : null,
    pending ? h('div', { class: 'oc-sub' }, icon('clock', 13), timeLeft(offer.expires_at)) : null,
    pending && toMe ? h('div', { class: 'oc-actions' },
      h('button', { class: 'btn primary sm', on: { click: () => actions.accept(offer) } }, 'Принять'),
      h('button', { class: 'btn outline sm', on: { click: () => actions.counter(offer) } }, 'Встречная цена'),
      h('button', { class: 'btn ghost sm', on: { click: () => actions.decline(offer) } }, 'Отклонить')) : null,
    pending && mine ? h('div', { class: 'oc-actions' }, h('button', { class: 'btn outline sm', on: { click: () => actions.cancel(offer) } }, 'Отозвать')) : null);
  return el;
}

const STEPS = [['agreed', 'Цена'], ['reserved', 'Бронь'], ['completed', 'Готово']];
/** Баннер сделки над перепиской */
export function dealBanner(deal, { onChange, openReview, openDeal }) {
  if (!deal) return null;
  const meId = store.user.id; const isSeller = deal.role === 'seller';
  const idx = deal.status === 'cancelled' ? -1 : STEPS.findIndex((s) => s[0] === deal.status);
  const confirmedByMe = isSeller ? deal.seller_confirmed : deal.buyer_confirmed;
  const confirmedByOther = isSeller ? deal.buyer_confirmed : deal.seller_confirmed;
  const act = async (fn, okMsg) => { try { const r = await fn(); onChange && onChange(r.deal); okMsg && toastOk(okMsg); } catch (e) { toastErr(e); } };
  const btns = [];
  if (deal.status === 'agreed') {
    if (isSeller) btns.push(h('button', { class: 'btn primary sm', on: { click: () => act(() => api.post(`/deals/${deal.id}/reserve`), 'Товар забронирован') } }, 'Забронировать'));
    else btns.push(h('span', { class: 't-small t-muted' }, 'Ждём, когда продавец забронирует товар'));
  }
  if (deal.status === 'reserved') {
    if (!confirmedByMe) btns.push(h('button', { class: 'btn primary sm', on: { click: async () => { if (await confirmDialog({ title: 'Подтвердить сделку?', text: isSeller ? 'Подтвердите, что передали товар и расчёт состоялся. Деньги проходят между вами напрямую — сервис их не принимает.' : 'Подтвердите, что получили товар и всё в порядке. Деньги проходят между вами и продавцом напрямую — сервис их не принимает.', ok: isSeller ? 'Товар передан' : 'Товар получен' })) act(() => api.post(`/deals/${deal.id}/confirm`), 'Вы подтвердили сделку'); } } }, isSeller ? 'Товар передан' : 'Товар получен'));
    else btns.push(h('span', { class: 't-small t-muted' }, confirmedByOther ? 'Завершаем…' : 'Ждём подтверждения собеседника'));
  }
  if (['agreed', 'reserved'].includes(deal.status)) btns.push(h('button', { class: 'btn ghost sm danger-text', on: { click: async () => {
    const reason = await promptDialog({ title: 'Отменить сделку?', text: 'Товар снова станет доступен. Укажите причину — её увидит собеседник.', placeholder: 'Причина отмены', multiline: true, ok: 'Отменить сделку', maxlength: 300 });
    if (reason === null) return; act(() => api.post(`/deals/${deal.id}/cancel`, { reason }), 'Сделка отменена');
  } } }, 'Отменить'));
  if (deal.status === 'completed') {
    if (deal.can_review) btns.push(h('button', { class: 'btn primary sm', on: { click: () => openReview(deal) } }, icon('star', 16), 'Оставить отзыв'));
    else if (deal.my_review) btns.push(h('span', { class: 't-small t-muted' }, 'Ваш отзыв отправлен'));
  }
  const steps = h('div', { class: 'deal-steps' }, STEPS.map((s, i) => h('div', { class: ['ds', i < idx && 'done', i === idx && 'cur'] }, h('i', null, i < idx || (i === idx && deal.status === 'completed') ? icon('check', 12) : String(i + 1)), h('span', null, s[1]))));
  return h('div', { class: ['deal-banner', `st-${deal.status}`] },
    h('div', { class: 'db-top' }, h('div', { class: 'grow' }, h('div', { class: 'db-title' }, DEAL_STATUS[deal.status]), h('div', { class: 'db-price' }, fmt.money(deal.agreed_price), deal.discount > 0 ? h('span', { class: 'drop' }, `−${fmt.money(deal.discount)}`) : null)),
      openDeal ? h('button', { class: 'icon-btn', 'aria-label': 'Подробности сделки', on: { click: openDeal } }, icon('receipt', 20)) : null),
    deal.status !== 'cancelled' ? steps : h('div', { class: 't-small t-muted' }, deal.cancel_reason ? `Причина: ${deal.cancel_reason}` : ''),
    btns.length ? h('div', { class: 'db-actions' }, btns) : null);
}

/** Отзыв после сделки */
export function reviewSheet(deal, onDone) {
  let rating = 0;
  const text = h('textarea', { class: 'textarea', rows: 4, maxlength: 600, placeholder: 'Как прошла сделка? Была ли актуальна информация в объявлении, вежлив ли собеседник, пунктуален ли?' });
  const err = h('div', { class: 'err', style: { display: 'none' } });
  const starBtns = [1, 2, 3, 4, 5].map((n) => h('button', { class: 'star-btn', type: 'button', 'aria-label': `${n} из 5`, on: { click: () => { rating = n; draw(); err.style.display = 'none'; } } }, icon('star-fill', 34)));
  const labels = ['', 'Ужасно', 'Плохо', 'Нормально', 'Хорошо', 'Отлично'];
  const lab = h('div', { class: 'star-label' }, 'Выберите оценку');
  const draw = () => { starBtns.forEach((b, i) => b.classList.toggle('on', i < rating)); lab.textContent = labels[rating] || 'Выберите оценку'; };
  const send = h('button', { class: 'btn primary grow', on: { click: async () => {
    if (!rating) { err.textContent = 'Поставьте оценку'; err.style.display = 'block'; return; }
    send.disabled = true;
    try { const r = await api.post(`/deals/${deal.id}/review`, { rating, text: text.value.trim() }); s.close(); toastOk('Спасибо! Отзыв опубликован'); onDone && onDone(r.deal); } catch (e) { send.disabled = false; toastErr(e); }
  } } }, 'Опубликовать отзыв');
  const s = sheet({ title: `Отзыв о ${deal.other.name}`, body: h('div', { class: 'col g12' },
    h('div', { class: 'row g12', style: { alignItems: 'center' } }, avatar(deal.other, 44), h('div', null, h('div', { class: 'fw-6' }, deal.other.name), h('div', { class: 't-small t-muted clamp-1' }, deal.listing ? deal.listing.title : ''))),
    h('div', { class: 'stars-pick' }, starBtns), lab, err, text,
    h('div', { class: 't-small t-muted' }, 'Отзыв нельзя изменить после публикации. Оценка учитывается в рейтинге только по завершённой сделке.')),
    footer: [h('button', { class: 'btn outline', on: { click: () => s.close() } }, 'Позже'), send] });
}
