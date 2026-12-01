'use strict';
const { db, now } = require('../db');
const { sendToUser, isOnline } = require('../realtime');
const { notify } = require('./notify');
const { analyzeText } = require('../security');
const { bad, forbidden, notFound, parseJSON } = require('../util');
const { isBlockedBetween } = require('./users');

const EDIT_WINDOW = 48 * 3600;

function loadConv(convId) { return db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId); }

/** Возвращает диалог, если пользователь — его участник */
function convFor(uid, convId) {
  const c = loadConv(convId);
  if (!c || (c.buyer_id !== uid && c.seller_id !== uid)) throw notFound('Диалог не найден');
  return c;
}

const otherId = (c, uid) => (c.buyer_id === uid ? c.seller_id : c.buyer_id);
const myRole = (c, uid) => (c.buyer_id === uid ? 'buyer' : 'seller');

function offerView(o) {
  if (!o) return null;
  return { id: o.id, conv_id: o.conv_id, from_id: o.from_id, to_id: o.to_id, amount: o.amount, status: o.status, expires_at: o.expires_at, created_at: o.created_at, resolved_at: o.resolved_at, prev_offer_id: o.prev_offer_id };
}

function dealView(d) {
  if (!d) return null;
  return {
    id: d.id, listing_id: d.listing_id, buyer_id: d.buyer_id, seller_id: d.seller_id, status: d.status,
    original_price: d.original_price, agreed_price: d.agreed_price,
    discount: d.original_price !== null && d.agreed_price !== null ? d.original_price - d.agreed_price : null,
    buyer_confirmed: !!d.buyer_confirmed, seller_confirmed: !!d.seller_confirmed,
    cancel_reason: d.cancel_reason, cancelled_by: d.cancelled_by,
    created_at: d.created_at, reserved_at: d.reserved_at, completed_at: d.completed_at, cancelled_at: d.cancelled_at,
  };
}

function messageView(m, c, viewerId) {
  const mine = m.sender_id === viewerId;
  const otherRead = c ? (c.buyer_id === m.sender_id ? c.seller_read_id : c.buyer_read_id) : 0;
  const out = {
    id: m.id, conv_id: m.conv_id, sender_id: m.sender_id, type: m.type, created_at: m.created_at,
    edited: !!m.edited_at, deleted: !!m.deleted_at,
    body: m.deleted_at ? '' : m.body,
    image: !m.deleted_at && m.image ? `/api/chat-image/${m.image.replace('chat/', '')}` : null,
    image_thumb: !m.deleted_at && m.image_thumb ? `/api/chat-image/${m.image_thumb.replace('chat/', '')}` : null,
    read: mine ? otherRead >= m.id : undefined,
    can_edit: mine && m.type === 'text' && !m.deleted_at && now() - m.created_at < EDIT_WINDOW,
  };
  if (m.reply_to) {
    const r = db.prepare('SELECT id, sender_id, type, body, deleted_at FROM messages WHERE id = ?').get(m.reply_to);
    if (r) out.reply = { id: r.id, sender_id: r.sender_id, type: r.type, body: r.deleted_at ? 'Сообщение удалено' : (r.type === 'image' ? 'Фотография' : r.type === 'offer' ? 'Предложение цены' : r.body.slice(0, 120)) };
  }
  if (m.type === 'offer' && m.offer_id) out.offer = offerView(db.prepare('SELECT * FROM offers WHERE id = ?').get(m.offer_id));
  if (m.type === 'text' && !mine && !m.deleted_at) {
    const a = analyzeText(m.body);
    if (a.suspicious) out.warnings = a.reasons;
    if (a.hasLinks) out.links = a.links.map((l) => l.host);
  }
  return out;
}

/** Создаёт сообщение, обновляет диалог и рассылает событие обоим участникам */
function postMessage(c, senderId, { type = 'text', body = '', image = null, image_thumb = null, reply_to = null, offer_id = null }) {
  const t = now();
  const id = db.prepare('INSERT INTO messages(conv_id,sender_id,type,body,image,image_thumb,reply_to,offer_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(c.id, senderId, type, body, image, image_thumb, reply_to, offer_id, t).lastInsertRowid;
  if (senderId === null) {
    // системные сообщения не меняют статусы прочтения и архив
    db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(t, c.id);
  } else {
    // автор считает своё сообщение прочитанным; у получателя диалог возвращается из архива
    const isBuyer = senderId === c.buyer_id;
    db.prepare(`UPDATE conversations SET last_message_at = ?, ${isBuyer ? 'buyer_read_id' : 'seller_read_id'} = ?,
        ${isBuyer ? 'seller_archived' : 'buyer_archived'} = 0 WHERE id = ?`).run(t, id, c.id);
  }
  const fresh = loadConv(c.id);
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  for (const uid of [c.buyer_id, c.seller_id]) sendToUser(uid, 'message', { conv_id: c.id, message: messageView(m, fresh, uid) });
  if (senderId && type !== 'system') {
    const rid = otherId(c, senderId);
    if (!isOnline(rid)) pushMessageNotification(c, senderId, rid, type === 'image' ? 'Фотография' : type === 'offer' ? 'Предложение цены' : body);
  }
  return m;
}

function pushMessageNotification(c, senderId, rid, preview) {
  const sender = db.prepare('SELECT display_name FROM users WHERE id = ?').get(senderId);
  const listing = db.prepare('SELECT title FROM listings WHERE id = ?').get(c.listing_id);
  // схлопываем уведомления из одного диалога
  const ex = db.prepare("SELECT id FROM notifications WHERE user_id = ? AND type = 'message' AND read = 0 AND created_at > ? AND data LIKE ?")
    .get(rid, now() - 600, `%"conv_id":${c.id}%`);
  const text = String(preview).slice(0, 120);
  if (ex) {
    db.prepare('UPDATE notifications SET body = ?, created_at = ? WHERE id = ?').run(text, now(), ex.id);
    sendToUser(rid, 'notification_update', { id: ex.id, body: text });
    return;
  }
  notify(rid, { type: 'message', title: `${sender.display_name} · ${listing ? listing.title : 'Объявление'}`.slice(0, 100), body: text, data: { conv_id: c.id, listing_id: c.listing_id } });
}

function systemMessage(c, text) { return postMessage(c, null, { type: 'system', body: text }); }

function assertCanWrite(c, uid) {
  const oid = otherId(c, uid);
  if (isBlockedBetween(uid, oid)) throw forbidden('Вы не можете писать этому пользователю');
  const other = db.prepare('SELECT status FROM users WHERE id = ?').get(oid);
  if (!other || other.status !== 'active') throw forbidden('Пользователь недоступен');
}

function markRead(uid, convId, upTo) {
  const c = convFor(uid, convId);
  const col = c.buyer_id === uid ? 'buyer_read_id' : 'seller_read_id';
  const last = db.prepare('SELECT MAX(id) m FROM messages WHERE conv_id = ?').get(convId).m || 0;
  const target = Math.min(upTo || last, last);
  if (target > c[col]) {
    db.prepare(`UPDATE conversations SET ${col} = ? WHERE id = ?`).run(target, convId);
    sendToUser(otherId(c, uid), 'read', { conv_id: convId, up_to: target, by: uid });
    sendToUser(uid, 'read_self', { conv_id: convId, up_to: target });
  }
  return target;
}

/** Данные для списка диалогов */
function convListItem(c, uid) {
  const role = myRole(c, uid);
  const oid = otherId(c, uid);
  const other = db.prepare('SELECT id, display_name, avatar, status, last_seen, privacy FROM users WHERE id = ?').get(oid);
  const priv = parseJSON(other.privacy, {});
  const l = db.prepare('SELECT id, title, price, price_type, status, user_id, (SELECT thumb FROM listing_photos p WHERE p.listing_id = listings.id ORDER BY sort LIMIT 1) AS thumb FROM listings WHERE id = ?').get(c.listing_id);
  const last = db.prepare("SELECT * FROM messages WHERE conv_id = ? AND (deleted_at IS NULL OR type != 'system') ORDER BY id DESC LIMIT 1").get(c.id);
  const myRead = role === 'buyer' ? c.buyer_read_id : c.seller_read_id;
  const unread = db.prepare("SELECT COUNT(*) n FROM messages WHERE conv_id = ? AND id > ? AND sender_id != ? AND deleted_at IS NULL AND type != 'system'").get(c.id, myRead, uid).n;
  const pending = db.prepare("SELECT * FROM offers WHERE conv_id = ? AND status = 'pending' AND expires_at > ? ORDER BY id DESC LIMIT 1").get(c.id, now());
  const deal = db.prepare("SELECT * FROM deals WHERE conv_id = ? AND status != 'cancelled' ORDER BY id DESC LIMIT 1").get(c.id);
  let preview = '';
  if (last) preview = last.deleted_at ? 'Сообщение удалено' : last.type === 'image' ? 'Фотография' : last.type === 'offer' ? 'Предложение цены' : last.body;
  return {
    id: c.id, role, last_message_at: c.last_message_at,
    pinned: !!(role === 'buyer' ? c.buyer_pinned : c.seller_pinned),
    archived: !!(role === 'buyer' ? c.buyer_archived : c.seller_archived),
    unread,
    other: { id: other.id, name: other.status === 'deleted' ? 'Аккаунт удалён' : other.display_name, avatar: other.status === 'deleted' ? null : other.avatar, online: isOnline(other.id), last_seen: priv.show_last_seen === false ? null : other.last_seen },
    listing: l ? { id: l.id, title: l.title, price: l.price, price_type: l.price_type, status: l.status, thumb: l.thumb ? `/uploads/${l.thumb}` : null } : null,
    last: last ? { id: last.id, preview: String(preview).slice(0, 140), mine: last.sender_id === uid, type: last.type, created_at: last.created_at } : null,
    pending_offer: pending ? offerView(pending) : null,
    deal: deal ? { id: deal.id, status: deal.status, agreed_price: deal.agreed_price } : null,
    blocked_by_me: !!db.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?').get(uid, oid),
    blocked_me: !!db.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?').get(oid, uid),
  };
}

module.exports = { EDIT_WINDOW, loadConv, convFor, otherId, myRole, offerView, dealView, messageView, postMessage, systemMessage, assertCanWrite, markRead, convListItem };
