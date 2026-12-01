'use strict';
const { db, now } = require('../db');
const config = require('../config');
const { sendToUser } = require('../realtime');
const { notify } = require('./notify');
const chat = require('./chat');
const { bad, forbidden, notFound, int, cleanText } = require('../util');
const L = require('./listings');

const fmt = (n) => `${Number(n).toLocaleString('ru-RU')} ₽`;
const OFFER_LIMIT_PER_CONV = 20;

function loadOffer(id) { return db.prepare('SELECT * FROM offers WHERE id = ?').get(id); }
function loadDeal(id) { return db.prepare('SELECT * FROM deals WHERE id = ?').get(id); }

function broadcastOffer(c, o) {
  for (const uid of [c.buyer_id, c.seller_id]) sendToUser(uid, 'offer', { conv_id: c.id, offer: chat.offerView(o) });
}
function broadcastDeal(c, d) {
  for (const uid of [d.buyer_id, d.seller_id]) sendToUser(uid, 'deal', { conv_id: c ? c.id : d.conv_id, deal: chat.dealView(d) });
}

function listingForOffers(listingId) {
  const l = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
  if (!l) throw notFound('Объявление не найдено');
  return l;
}

function assertOfferable(l) {
  if (l.kind !== 'sell') throw bad('По объявлению «Ищу» торг недоступен');
  if (['free', 'exchange'].includes(l.price_type)) throw bad('Для бесплатных и обменных объявлений торг не предусмотрен');
  if (l.status !== 'active') throw bad(l.status === 'reserved' ? 'Товар уже забронирован' : 'Товар недоступен для покупки', 'listing_unavailable');
}

function activeDealFor(listingId) {
  return db.prepare("SELECT * FROM deals WHERE listing_id = ? AND status IN ('agreed','reserved') ORDER BY id DESC LIMIT 1").get(listingId);
}

function validateAmount(l, amount, isSeller, prev) {
  const a = int(amount);
  if (!a || a <= 0) throw bad('Введите сумму предложения');
  if (a > 10_000_000_000) throw bad('Слишком большая сумма');
  if (l.price) {
    if (a > l.price) throw bad(`Сумма не может быть больше цены объявления (${fmt(l.price)})`);
    if (a < Math.ceil(l.price * 0.1)) throw bad('Слишком низкая цена: предложение должно быть не меньше 10% от цены объявления');
    if (!l.bargain && l.price_type !== 'negotiable' && a !== l.price) throw bad(`Продавец не торгуется. Можно предложить цену объявления — ${fmt(l.price)}`);
  }
  if (prev && a === prev.amount) throw bad('Сумма совпадает с текущим предложением. Примите его или назовите другую цену.');
  return a;
}

/** Покупатель делает первое предложение (в т.ч. «купить по цене объявления») */
function createOffer(user, convId, amount) {
  const c = chat.convFor(user.id, convId);
  if (c.buyer_id !== user.id) throw forbidden('Первое предложение делает покупатель. Вы можете ответить встречным предложением.');
  chat.assertCanWrite(c, user.id);
  const l = listingForOffers(c.listing_id);
  assertOfferable(l);
  if (activeDealFor(l.id)) throw bad('По этому товару уже есть согласованная сделка', 'deal_exists');
  const pending = db.prepare("SELECT * FROM offers WHERE conv_id = ? AND status = 'pending' AND expires_at > ?").get(convId, now());
  if (pending) throw bad('В этом диалоге уже есть активное предложение. Отмените его или дождитесь ответа.', 'offer_pending');
  if (db.prepare('SELECT COUNT(*) n FROM offers WHERE conv_id = ?').get(convId).n >= OFFER_LIMIT_PER_CONV) throw bad('Достигнут лимит предложений в этом диалоге. Обсудите условия в чате.', 'offer_limit');
  const prevAccepted = db.prepare("SELECT 1 FROM deals WHERE conv_id = ? AND buyer_id = ? AND status IN ('completed')").get(convId, user.id);
  if (prevAccepted) throw bad('Сделка по этому товару уже завершена');
  const a = validateAmount(l, amount, false, null);
  const t = now();
  const id = db.prepare('INSERT INTO offers(conv_id,listing_id,from_id,to_id,amount,status,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(convId, l.id, user.id, c.seller_id, a, 'pending', t + config.limits.offerTtlHours * 3600, t).lastInsertRowid;
  const o = loadOffer(id);
  chat.postMessage(c, user.id, { type: 'offer', offer_id: id });
  broadcastOffer(c, o);
  notify(c.seller_id, { type: 'offer_new', title: 'Новое предложение цены', body: `«${l.title}»: ${fmt(a)} вместо ${l.price ? fmt(l.price) : 'договорной'}`, data: { conv_id: c.id, offer_id: id, listing_id: l.id } });
  return o;
}

function takePending(user, offerId) {
  const o = loadOffer(offerId);
  if (!o) throw notFound('Предложение не найдено');
  const c = chat.convFor(user.id, o.conv_id);
  return { o, c };
}

function assertPendingFor(o, uid, mustBeRecipient) {
  if (o.status !== 'pending') throw bad('Предложение уже обработано', 'offer_closed');
  if (o.expires_at <= now()) { expireOne(o); throw bad('Срок действия предложения истёк', 'offer_expired'); }
  if (mustBeRecipient && o.to_id !== uid) throw forbidden('Ответить на предложение может только получатель');
}

function accept(user, offerId) {
  const { o, c } = takePending(user, offerId);
  chat.assertCanWrite(c, user.id);
  assertPendingFor(o, user.id, true);
  const l = listingForOffers(o.listing_id);
  if (l.status !== 'active') throw bad('Товар больше недоступен', 'listing_unavailable');
  if (activeDealFor(l.id)) throw bad('По этому товару уже есть другая согласованная сделка. Завершите или отмените её.', 'deal_exists');
  const buyerId = c.buyer_id; const sellerId = c.seller_id;
  const run = db.transaction(() => {
    const t = now();
    db.prepare("UPDATE offers SET status = 'accepted', resolved_at = ? WHERE id = ?").run(t, o.id);
    // фиксируем цену объявления на момент сделки как «первоначальную»
    const original = l.price !== null && l.price !== undefined ? l.price : o.amount;
    const dealId = db.prepare('INSERT INTO deals(conv_id,listing_id,buyer_id,seller_id,original_price,agreed_price,status,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(c.id, l.id, buyerId, sellerId, original, o.amount, 'agreed', t).lastInsertRowid;
    return dealId;
  });
  const dealId = run();
  const d = loadDeal(dealId);
  const o2 = loadOffer(o.id);
  chat.systemMessage(c, `Цена согласована: ${fmt(d.agreed_price)}${d.original_price > d.agreed_price ? ` (на ${fmt(d.original_price - d.agreed_price)} ниже цены объявления)` : ''}. Оплата и передача товара происходят между вами напрямую, деньги через сервис не списываются.`);
  broadcastOffer(c, o2); broadcastDeal(c, d);
  const other = chat.otherId(c, user.id);
  notify(other, { type: 'offer_accepted', title: 'Предложение принято', body: `«${l.title}»: ${fmt(d.agreed_price)}`, data: { conv_id: c.id, deal_id: dealId, listing_id: l.id } });
  return { offer: chat.offerView(o2), deal: chat.dealView(d) };
}

function decline(user, offerId) {
  const { o, c } = takePending(user, offerId);
  assertPendingFor(o, user.id, true);
  db.prepare("UPDATE offers SET status = 'declined', resolved_at = ? WHERE id = ?").run(now(), o.id);
  const o2 = loadOffer(o.id);
  chat.systemMessage(c, `Предложение ${fmt(o.amount)} отклонено`);
  broadcastOffer(c, o2);
  const l = listingForOffers(o.listing_id);
  notify(chat.otherId(c, user.id), { type: 'offer_declined', title: 'Предложение отклонено', body: `«${l.title}»: ${fmt(o.amount)}`, data: { conv_id: c.id, offer_id: o.id, listing_id: l.id } });
  return chat.offerView(o2);
}

function cancel(user, offerId) {
  const { o, c } = takePending(user, offerId);
  if (o.from_id !== user.id) throw forbidden('Отменить предложение может только его автор');
  assertPendingFor(o, user.id, false);
  db.prepare("UPDATE offers SET status = 'cancelled', resolved_at = ? WHERE id = ?").run(now(), o.id);
  const o2 = loadOffer(o.id);
  chat.systemMessage(c, `Предложение ${fmt(o.amount)} отозвано`);
  broadcastOffer(c, o2);
  notify(o.to_id, { type: 'offer_cancelled', title: 'Предложение отозвано', body: fmt(o.amount), data: { conv_id: c.id, offer_id: o.id } });
  return chat.offerView(o2);
}

/** Встречное предложение: закрывает текущее как «countered» и создаёт новое в обратную сторону */
function counter(user, offerId, amount) {
  const { o, c } = takePending(user, offerId);
  chat.assertCanWrite(c, user.id);
  assertPendingFor(o, user.id, true);
  const l = listingForOffers(o.listing_id);
  assertOfferable(l);
  if (db.prepare('SELECT COUNT(*) n FROM offers WHERE conv_id = ?').get(c.id).n >= OFFER_LIMIT_PER_CONV) throw bad('Достигнут лимит предложений в этом диалоге. Обсудите условия в чате.', 'offer_limit');
  const isSeller = c.seller_id === user.id;
  const a = validateAmount(l, amount, isSeller, o);
  // логика торга: продавец не опускается ниже предложения покупателя, покупатель не поднимается выше встречной цены продавца
  if (isSeller && a < o.amount) throw bad(`Встречная цена продавца не может быть ниже предложения покупателя (${fmt(o.amount)})`);
  if (!isSeller && a > o.amount) throw bad(`Покупатель не может предложить больше встречной цены продавца (${fmt(o.amount)}). Примите предложение.`);
  const t = now();
  const run = db.transaction(() => {
    db.prepare("UPDATE offers SET status = 'countered', resolved_at = ? WHERE id = ?").run(t, o.id);
    return db.prepare('INSERT INTO offers(conv_id,listing_id,from_id,to_id,amount,status,prev_offer_id,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(c.id, l.id, user.id, o.from_id, a, 'pending', o.id, t + config.limits.offerTtlHours * 3600, t).lastInsertRowid;
  });
  const id = run();
  const old = loadOffer(o.id); const nw = loadOffer(id);
  chat.postMessage(c, user.id, { type: 'offer', offer_id: id });
  broadcastOffer(c, old); broadcastOffer(c, nw);
  notify(o.from_id, { type: 'offer_counter', title: 'Встречное предложение', body: `«${l.title}»: ${fmt(a)}`, data: { conv_id: c.id, offer_id: id, listing_id: l.id } });
  return { previous: chat.offerView(old), offer: chat.offerView(nw) };
}

function expireOne(o) {
  const r = db.prepare("UPDATE offers SET status = 'expired', resolved_at = ? WHERE id = ? AND status = 'pending'").run(now(), o.id);
  if (!r.changes) return;
  const c = chat.loadConv(o.conv_id);
  if (!c) return;
  const o2 = loadOffer(o.id);
  chat.systemMessage(c, `Срок предложения ${fmt(o.amount)} истёк`);
  broadcastOffer(c, o2);
  for (const uid of [o.from_id, o.to_id]) notify(uid, { type: 'offer_expired', title: 'Предложение истекло', body: fmt(o.amount), data: { conv_id: c.id, offer_id: o.id } });
}

function expireOffers() {
  const rows = db.prepare("SELECT * FROM offers WHERE status = 'pending' AND expires_at <= ?").all(now());
  rows.forEach(expireOne);
}

/** История предложений по диалогу (для визуализации торга) */
function offerHistory(convId) {
  return db.prepare('SELECT * FROM offers WHERE conv_id = ? ORDER BY id').all(convId).map(chat.offerView);
}

/* ---------------------------- Сделки ---------------------------- */

function dealFor(user, dealId) {
  const d = loadDeal(dealId);
  if (!d || (d.buyer_id !== user.id && d.seller_id !== user.id)) throw notFound('Сделка не найдена');
  return d;
}

function reserve(user, dealId) {
  const d = dealFor(user, dealId);
  if (d.seller_id !== user.id) throw forbidden('Забронировать товар может только продавец');
  if (d.status !== 'agreed') throw bad('Бронирование доступно после согласования цены', 'bad_state');
  const l = L.loadListing(d.listing_id);
  if (!l || l.status !== 'active') throw bad('Объявление недоступно для бронирования', 'listing_unavailable');
  const t = now();
  db.transaction(() => {
    db.prepare("UPDATE deals SET status = 'reserved', reserved_at = ? WHERE id = ?").run(t, d.id);
    db.prepare("UPDATE listings SET status = 'reserved', updated_at = ? WHERE id = ?").run(t, d.listing_id);
  })();
  const d2 = loadDeal(d.id);
  const c = d.conv_id ? chat.loadConv(d.conv_id) : null;
  if (c) chat.systemMessage(c, 'Продавец забронировал товар. После передачи товара подтвердите завершение сделки.');
  broadcastDeal(c, d2);
  L.notifyStatusChange(d.listing_id, l.title, 'reserved');
  notify(d.buyer_id, { type: 'deal_reserved', title: 'Товар забронирован', body: `«${l.title}» ждёт вас`, data: { deal_id: d.id, conv_id: d.conv_id, listing_id: d.listing_id } });
  return chat.dealView(d2);
}

/** Подтверждение получения/передачи: сделка завершается, когда подтвердили обе стороны */
function confirm(user, dealId) {
  const d = dealFor(user, dealId);
  if (d.status !== 'reserved') throw bad(d.status === 'agreed' ? 'Сначала продавец должен забронировать товар' : 'Сделка уже закрыта', 'bad_state');
  const col = d.buyer_id === user.id ? 'buyer_confirmed' : 'seller_confirmed';
  if (d[col]) throw bad('Вы уже подтвердили завершение сделки');
  db.prepare(`UPDATE deals SET ${col} = 1 WHERE id = ?`).run(d.id);
  let d2 = loadDeal(d.id);
  const c = d.conv_id ? chat.loadConv(d.conv_id) : null;
  const l = L.loadListing(d.listing_id);
  if (d2.buyer_confirmed && d2.seller_confirmed) {
    const t = now();
    db.transaction(() => {
      db.prepare("UPDATE deals SET status = 'completed', completed_at = ? WHERE id = ?").run(t, d.id);
      db.prepare("UPDATE listings SET status = 'sold', updated_at = ? WHERE id = ?").run(t, d.listing_id);
      // остальные незавершённые чаты по товару получают системное сообщение
    })();
    d2 = loadDeal(d.id);
    if (c) chat.systemMessage(c, 'Сделка завершена. Теперь вы можете оставить отзыв друг о друге.');
    L.notifyStatusChange(d.listing_id, l.title, 'sold');
    for (const uid of [d.buyer_id, d.seller_id]) notify(uid, { type: 'deal_completed', title: 'Сделка завершена', body: `«${l.title}» — оставьте отзыв`, data: { deal_id: d.id, conv_id: d.conv_id, listing_id: d.listing_id } });
    const stale = db.prepare("SELECT * FROM conversations WHERE listing_id = ? AND id != ?").all(d.listing_id, d.conv_id || 0);
    stale.forEach((sc) => chat.systemMessage(sc, 'Товар продан другому покупателю'));
  } else {
    const other = d.buyer_id === user.id ? d.seller_id : d.buyer_id;
    if (c) chat.systemMessage(c, `${d.buyer_id === user.id ? 'Покупатель' : 'Продавец'} подтвердил(а) завершение сделки. Ждём подтверждения второй стороны.`);
    notify(other, { type: 'deal_confirm', title: 'Подтвердите сделку', body: `«${l.title}»: другая сторона уже подтвердила`, data: { deal_id: d.id, conv_id: d.conv_id } });
  }
  broadcastDeal(c, d2);
  return chat.dealView(d2);
}

function cancelDeal(user, dealId, reason) {
  const d = dealFor(user, dealId);
  if (!['agreed', 'reserved'].includes(d.status)) throw bad('Сделку уже нельзя отменить', 'bad_state');
  const t = now();
  const why = cleanText(reason, 300) || 'Без указания причины';
  const l = L.loadListing(d.listing_id);
  db.transaction(() => {
    db.prepare("UPDATE deals SET status = 'cancelled', cancel_reason = ?, cancelled_by = ?, cancelled_at = ? WHERE id = ?").run(why, user.id, t, d.id);
    if (l && l.status === 'reserved') db.prepare("UPDATE listings SET status = 'active', updated_at = ? WHERE id = ?").run(t, l.id);
  })();
  const d2 = loadDeal(d.id);
  const c = d.conv_id ? chat.loadConv(d.conv_id) : null;
  if (c) chat.systemMessage(c, `Сделка отменена. Причина: ${why}`);
  broadcastDeal(c, d2);
  if (l && l.status === 'reserved') L.notifyStatusChange(l.id, l.title, 'active');
  const other = d.buyer_id === user.id ? d.seller_id : d.buyer_id;
  notify(other, { type: 'deal_cancelled', title: 'Сделка отменена', body: `«${l ? l.title : 'Товар'}»: ${why}`.slice(0, 160), data: { deal_id: d.id, conv_id: d.conv_id } });
  return chat.dealView(d2);
}

/* ---------------------------- Отзывы ---------------------------- */
const REVIEW_WINDOW = 30 * 86400;

function createReview(user, dealId, { rating, text }) {
  const d = dealFor(user, dealId);
  if (d.status !== 'completed') throw bad('Отзыв можно оставить только после завершения сделки', 'bad_state');
  if (now() - d.completed_at > REVIEW_WINDOW) throw bad('Срок для отзыва (30 дней) истёк');
  const r = int(rating);
  if (!r || r < 1 || r > 5) throw bad('Поставьте оценку от 1 до 5');
  if (db.prepare('SELECT 1 FROM reviews WHERE deal_id = ? AND author_id = ?').get(d.id, user.id)) throw bad('Вы уже оставили отзыв по этой сделке', 'duplicate');
  const targetId = d.buyer_id === user.id ? d.seller_id : d.buyer_id;
  // защита от накрутки
  if (d.agreed_price !== null && d.agreed_price < 50) throw bad('Отзывы к сделкам дешевле 50 ₽ не учитываются в рейтинге', 'too_cheap');
  const me = db.prepare('SELECT created_at FROM users WHERE id = ?').get(user.id);
  if (now() - me.created_at < 86400) throw bad('Новые аккаунты могут оставлять отзывы через сутки после регистрации', 'new_account');
  const recent = db.prepare('SELECT 1 FROM reviews WHERE author_id = ? AND target_id = ? AND created_at > ?').get(user.id, targetId, now() - 30 * 86400);
  if (recent) throw bad('Вы уже оставляли отзыв этому пользователю за последние 30 дней', 'recent_review');
  const perDay = db.prepare('SELECT COUNT(*) n FROM reviews WHERE author_id = ? AND created_at > ?').get(user.id, now() - 86400).n;
  if (perDay >= 10) throw bad('Слишком много отзывов за сутки', 'rate');
  const role = d.buyer_id === user.id ? 'seller' : 'buyer'; // роль, в которой оценивается получатель
  const id = db.prepare('INSERT INTO reviews(deal_id,author_id,target_id,role,rating,text,created_at) VALUES (?,?,?,?,?,?,?)')
    .run(d.id, user.id, targetId, role, r, cleanText(text, 1000), now()).lastInsertRowid;
  const l = L.loadListing(d.listing_id);
  notify(targetId, { type: 'review_new', title: 'Новый отзыв', body: `${'★'.repeat(r)}${'☆'.repeat(5 - r)} · «${l ? l.title : 'Сделка'}»`, data: { review_id: id, user_id: targetId } });
  return db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
}

function replyReview(user, reviewId, text) {
  const r = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
  if (!r) throw notFound('Отзыв не найден');
  if (r.target_id !== user.id) throw forbidden('Ответить может только тот, о ком написан отзыв');
  if (r.reply) throw bad('Вы уже ответили на этот отзыв');
  const t = cleanText(text, 500);
  if (!t) throw bad('Введите текст ответа');
  db.prepare('UPDATE reviews SET reply = ?, reply_at = ? WHERE id = ?').run(t, now(), r.id);
  notify(r.author_id, { type: 'review_reply', title: 'Ответ на ваш отзыв', body: t.slice(0, 100), data: { review_id: r.id } });
}

function dealDetails(user, dealId) {
  const d = dealFor(user, dealId);
  const l = db.prepare(`SELECT id, title, price, status, (SELECT thumb FROM listing_photos p WHERE p.listing_id = listings.id ORDER BY sort LIMIT 1) AS thumb FROM listings WHERE id = ?`).get(d.listing_id);
  const oid = d.buyer_id === user.id ? d.seller_id : d.buyer_id;
  const other = db.prepare('SELECT id, display_name, avatar FROM users WHERE id = ?').get(oid);
  const reviews = db.prepare('SELECT id, author_id, target_id, rating, text, reply, created_at FROM reviews WHERE deal_id = ?').all(d.id);
  const offers = d.conv_id ? offerHistory(d.conv_id) : [];
  return {
    ...chat.dealView(d),
    role: d.buyer_id === user.id ? 'buyer' : 'seller',
    listing: l ? { id: l.id, title: l.title, price: l.price, status: l.status, thumb: l.thumb ? `/uploads/${l.thumb}` : null } : null,
    other: { id: other.id, name: other.display_name, avatar: other.avatar },
    my_review: reviews.find((r) => r.author_id === user.id) || null,
    their_review: reviews.find((r) => r.author_id !== user.id) || null,
    can_review: d.status === 'completed' && !reviews.some((r) => r.author_id === user.id) && now() - d.completed_at <= REVIEW_WINDOW,
    offers,
  };
}

module.exports = { createOffer, accept, decline, cancel, counter, expireOffers, offerHistory, reserve, confirm, cancelDeal, createReview, replyReview, dealDetails, loadOffer, loadDeal, activeDealFor };
