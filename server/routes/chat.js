'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const config = require('../config');
const { db, now } = require('../db');
const sec = require('../security');
const chat = require('../services/chat');
const deals = require('../services/deals');
const { processImage } = require('../services/images');
const { dirs } = require('../services/images');
const { sendToUser } = require('../realtime');
const { bad, forbidden, notFound, int, cleanText, cleanLine, parseJSON, clamp } = require('../util');
const { parseJSON: pj } = require('../util');

const router = express.Router();
router.use(sec.requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.limits.chatImageMaxBytes, files: 1 } });
const msgLimit = sec.rateLimit({ name: 'msg', windowSec: 60, max: 40, key: (r) => r.user.id, message: 'Вы отправляете сообщения слишком часто' });

/* ---------- Список диалогов ---------- */
router.get('/conversations', (req, res) => {
  const folder = req.query.folder === 'archived' ? 'archived' : 'inbox';
  const q = cleanLine(req.query.q, 80).toLowerCase();
  const uid = req.user.id;
  const rows = db.prepare(`SELECT * FROM conversations WHERE (buyer_id = ? AND buyer_archived = ?) OR (seller_id = ? AND seller_archived = ?) ORDER BY last_message_at DESC LIMIT 200`)
    .all(uid, folder === 'archived' ? 1 : 0, uid, folder === 'archived' ? 1 : 0);
  let items = rows.map((c) => chat.convListItem(c, uid));
  if (q) {
    // поиск по названию товара, имени собеседника и тексту сообщений
    const inMsgs = new Set(db.prepare(`SELECT DISTINCT m.conv_id FROM messages m JOIN conversations c ON c.id = m.conv_id
      WHERE (c.buyer_id = ? OR c.seller_id = ?) AND m.deleted_at IS NULL AND m.type = 'text' AND LOWER(m.body) LIKE ?`).all(uid, uid, `%${q.replace(/[%_]/g, '')}%`).map((r) => r.conv_id));
    items = items.filter((i) => inMsgs.has(i.id) || (i.listing && i.listing.title.toLowerCase().includes(q)) || i.other.name.toLowerCase().includes(q));
  }
  items.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.last_message_at - a.last_message_at);
  const archivedCount = db.prepare('SELECT COUNT(*) n FROM conversations WHERE (buyer_id = ? AND buyer_archived = 1) OR (seller_id = ? AND seller_archived = 1)').get(uid, uid).n;
  res.json({ items, archived_count: archivedCount });
});

/* ---------- Создание диалога по объявлению ---------- */
router.post('/conversations', sec.rateLimit({ name: 'newconv', windowSec: 3600, max: 40, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const b = req.body || {};
    const lid = int(b.listing_id);
    const l = db.prepare('SELECT id, user_id, status, title FROM listings WHERE id = ?').get(lid);
    if (!l) throw notFound('Объявление не найдено');
    if (l.user_id === req.user.id) throw bad('Это ваше объявление');
    const ex = db.prepare('SELECT * FROM conversations WHERE listing_id = ? AND buyer_id = ?').get(lid, req.user.id);
    if (ex) return res.json({ conversation: chat.convListItem(ex, req.user.id), created: false });
    if (!['active', 'reserved'].includes(l.status)) throw bad('Объявление недоступно для переписки');
    if (db.prepare('SELECT is_demo FROM listings WHERE id = ?').get(lid).is_demo) throw bad('Это демонстрационное объявление: оно создано для проверки интерфейса, продавца не существует. Переписка доступна только с реальными пользователями.', 'demo_listing');
    const seller = db.prepare('SELECT status, privacy FROM users WHERE id = ?').get(l.user_id);
    if (!seller || seller.status !== 'active') throw forbidden('Продавец недоступен');
    if (require('../services/users').isBlockedBetween(req.user.id, l.user_id)) throw forbidden('Вы не можете писать этому продавцу');
    if (pj(seller.privacy, {}).allow_messages === false) throw forbidden('Продавец отключил личные сообщения');
    const t = now();
    const id = db.prepare('INSERT INTO conversations(listing_id,buyer_id,seller_id,created_at,last_message_at) VALUES (?,?,?,?,?)').run(lid, req.user.id, l.user_id, t, t).lastInsertRowid;
    const c = chat.loadConv(id);
    res.status(201).json({ conversation: chat.convListItem(c, req.user.id), created: true });
  } catch (e) { next(e); }
});

/* ---------- Один диалог ---------- */
router.get('/conversations/:id', (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    const item = chat.convListItem(c, req.user.id);
    const offers = deals.offerHistory(c.id);
    const deal = db.prepare("SELECT * FROM deals WHERE conv_id = ? AND status != 'cancelled' ORDER BY id DESC LIMIT 1").get(c.id);
    const l = db.prepare('SELECT id, title, price, old_price, price_type, bargain, status, city, kind FROM listings WHERE id = ?').get(c.listing_id);
    res.json({ conversation: item, offers, deal: deal ? deals.dealDetails(req.user, deal.id) : null, listing: l ? { ...l, bargain: !!l.bargain } : null });
  } catch (e) { next(e); }
});

router.get('/conversations/:id/messages', (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    const limit = clamp(int(req.query.limit, 40) || 40, 1, 100);
    const before = int(req.query.before);
    const rows = before
      ? db.prepare('SELECT * FROM messages WHERE conv_id = ? AND id < ? ORDER BY id DESC LIMIT ?').all(c.id, before, limit)
      : db.prepare('SELECT * FROM messages WHERE conv_id = ? ORDER BY id DESC LIMIT ?').all(c.id, limit);
    rows.reverse();
    res.json({ messages: rows.map((m) => chat.messageView(m, c, req.user.id)), has_more: rows.length === limit, other_read_id: c.buyer_id === req.user.id ? c.seller_read_id : c.buyer_read_id });
  } catch (e) { next(e); }
});

function checkText(user, text) {
  const body = cleanText(text, config.limits.messageMax);
  if (!body) throw bad('Введите сообщение');
  const a = sec.analyzeText(body);
  const accountAge = now() - user.created_at;
  if (a.hasLinks && accountAge < 86400 && !['admin', 'moderator'].includes(user.role)) throw bad('Новые аккаунты не могут отправлять ссылки в первые сутки. Это защита от мошенников.', 'new_account_links');
  // антиспам: одинаковый текст в разные диалоги
  const dup = db.prepare("SELECT COUNT(DISTINCT conv_id) n FROM messages WHERE sender_id = ? AND body = ? AND created_at > ? AND type = 'text'").get(user.id, body, now() - 600).n;
  if (dup >= 4) throw bad('Похоже на спам: одинаковое сообщение уже отправлено в несколько диалогов.', 'spam');
  return body;
}

router.post('/conversations/:id/messages', msgLimit, (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    chat.assertCanWrite(c, req.user.id);
    const body = checkText(req.user, (req.body || {}).body);
    let replyTo = int((req.body || {}).reply_to);
    if (replyTo && !db.prepare('SELECT 1 FROM messages WHERE id = ? AND conv_id = ?').get(replyTo, c.id)) replyTo = null;
    const m = chat.postMessage(c, req.user.id, { type: 'text', body, reply_to: replyTo || null });
    res.status(201).json({ message: chat.messageView(m, chat.loadConv(c.id), req.user.id) });
  } catch (e) { next(e); }
});

router.post('/conversations/:id/images', msgLimit, upload.single('file'), async (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    chat.assertCanWrite(c, req.user.id);
    if (!req.file) throw bad('Файл не получен');
    const img = await processImage(req.file.buffer, 'chat');
    const caption = cleanText((req.body || {}).caption, 500);
    const m = chat.postMessage(c, req.user.id, { type: 'image', body: caption, image: img.file, image_thumb: img.thumb, reply_to: int((req.body || {}).reply_to) || null });
    res.status(201).json({ message: chat.messageView(m, chat.loadConv(c.id), req.user.id) });
  } catch (e) { next(e); }
});

/** Фото из чата доступны только участникам диалога */
router.get('/chat-image/:file', (req, res, next) => {
  try {
    const f = String(req.params.file);
    if (!/^[a-f0-9]{32}(_t)?\.webp$/.test(f)) throw notFound();
    const m = db.prepare(`SELECT m.conv_id FROM messages m WHERE (m.image = ? OR m.image_thumb = ?) AND m.deleted_at IS NULL LIMIT 1`).get(`chat/${f}`, `chat/${f}`);
    if (!m) throw notFound();
    chat.convFor(req.user.id, m.conv_id);
    res.set('Cache-Control', 'private, max-age=86400');
    res.set('X-Content-Type-Options', 'nosniff');
    res.sendFile(path.join(dirs.chat, f));
  } catch (e) { next(e); }
});

router.patch('/messages/:id', msgLimit, (req, res, next) => {
  try {
    const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(int(req.params.id));
    if (!m) throw notFound('Сообщение не найдено');
    const c = chat.convFor(req.user.id, m.conv_id);
    if (m.sender_id !== req.user.id) throw forbidden('Редактировать можно только свои сообщения');
    if (m.type !== 'text' || m.deleted_at) throw bad('Это сообщение нельзя изменить');
    if (now() - m.created_at > chat.EDIT_WINDOW) throw bad('Редактирование доступно в течение 48 часов');
    chat.assertCanWrite(c, req.user.id);
    const body = checkText(req.user, (req.body || {}).body);
    db.prepare('UPDATE messages SET body = ?, edited_at = ? WHERE id = ?').run(body, now(), m.id);
    const fresh = db.prepare('SELECT * FROM messages WHERE id = ?').get(m.id);
    for (const uid of [c.buyer_id, c.seller_id]) sendToUser(uid, 'message_edit', { conv_id: c.id, message: chat.messageView(fresh, chat.loadConv(c.id), uid) });
    res.json({ message: chat.messageView(fresh, chat.loadConv(c.id), req.user.id) });
  } catch (e) { next(e); }
});

router.delete('/messages/:id', (req, res, next) => {
  try {
    const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(int(req.params.id));
    if (!m) throw notFound('Сообщение не найдено');
    const c = chat.convFor(req.user.id, m.conv_id);
    if (m.sender_id !== req.user.id) throw forbidden('Удалять можно только свои сообщения');
    if (['offer', 'system'].includes(m.type)) throw bad('Это сообщение нельзя удалить');
    db.prepare("UPDATE messages SET deleted_at = ?, body = '' WHERE id = ?").run(now(), m.id);
    for (const uid of [c.buyer_id, c.seller_id]) sendToUser(uid, 'message_delete', { conv_id: c.id, id: m.id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/conversations/:id/read', (req, res, next) => {
  try { res.json({ up_to: chat.markRead(req.user.id, int(req.params.id), int((req.body || {}).up_to)) }); } catch (e) { next(e); }
});

router.post('/conversations/:id/pin', (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    const col = c.buyer_id === req.user.id ? 'buyer_pinned' : 'seller_pinned';
    const v = (req.body || {}).pinned ? 1 : 0;
    if (v && db.prepare(`SELECT COUNT(*) n FROM conversations WHERE (buyer_id = ? AND buyer_pinned = 1) OR (seller_id = ? AND seller_pinned = 1)`).get(req.user.id, req.user.id).n >= 10) throw bad('Можно закрепить не более 10 диалогов');
    db.prepare(`UPDATE conversations SET ${col} = ? WHERE id = ?`).run(v, c.id);
    res.json({ pinned: !!v });
  } catch (e) { next(e); }
});

router.post('/conversations/:id/archive', (req, res, next) => {
  try {
    const c = chat.convFor(req.user.id, int(req.params.id));
    const col = c.buyer_id === req.user.id ? 'buyer_archived' : 'seller_archived';
    const v = (req.body || {}).archived ? 1 : 0;
    db.prepare(`UPDATE conversations SET ${col} = ? WHERE id = ?`).run(v, c.id);
    res.json({ archived: !!v });
  } catch (e) { next(e); }
});

/* ---------- Торг ---------- */
router.post('/conversations/:id/offers', sec.rateLimit({ name: 'offer', windowSec: 3600, max: 40, key: (r) => r.user.id }), (req, res, next) => {
  try { res.status(201).json({ offer: chat.offerView(deals.createOffer(req.user, int(req.params.id), (req.body || {}).amount)) }); } catch (e) { next(e); }
});
router.post('/offers/:id/accept', (req, res, next) => { try { res.json(deals.accept(req.user, int(req.params.id))); } catch (e) { next(e); } });
router.post('/offers/:id/decline', (req, res, next) => { try { res.json({ offer: deals.decline(req.user, int(req.params.id)) }); } catch (e) { next(e); } });
router.post('/offers/:id/cancel', (req, res, next) => { try { res.json({ offer: deals.cancel(req.user, int(req.params.id)) }); } catch (e) { next(e); } });
router.post('/offers/:id/counter', sec.rateLimit({ name: 'counter', windowSec: 3600, max: 60, key: (r) => r.user.id }), (req, res, next) => {
  try { res.status(201).json(deals.counter(req.user, int(req.params.id), (req.body || {}).amount)); } catch (e) { next(e); }
});

/* ---------- Сделки ---------- */
router.get('/deals', (req, res) => {
  const uid = req.user.id;
  const rows = db.prepare('SELECT id FROM deals WHERE buyer_id = ? OR seller_id = ? ORDER BY COALESCE(completed_at, reserved_at, created_at) DESC LIMIT 100').all(uid, uid);
  res.json({ deals: rows.map((r) => deals.dealDetails(req.user, r.id)) });
});
router.get('/deals/:id', (req, res, next) => { try { res.json({ deal: deals.dealDetails(req.user, int(req.params.id)) }); } catch (e) { next(e); } });
router.post('/deals/:id/reserve', (req, res, next) => { try { res.json({ deal: deals.reserve(req.user, int(req.params.id)) }); } catch (e) { next(e); } });
router.post('/deals/:id/confirm', (req, res, next) => { try { res.json({ deal: deals.confirm(req.user, int(req.params.id)) }); } catch (e) { next(e); } });
router.post('/deals/:id/cancel', (req, res, next) => { try { res.json({ deal: deals.cancelDeal(req.user, int(req.params.id), (req.body || {}).reason) }); } catch (e) { next(e); } });
router.post('/deals/:id/review', sec.rateLimit({ name: 'review', windowSec: 3600, max: 20, key: (r) => r.user.id }), (req, res, next) => {
  try { deals.createReview(req.user, int(req.params.id), req.body || {}); res.status(201).json({ deal: deals.dealDetails(req.user, int(req.params.id)) }); } catch (e) { next(e); }
});
router.post('/reviews/:id/reply', (req, res, next) => {
  try { deals.replyReview(req.user, int(req.params.id), (req.body || {}).text); res.json({ ok: true }); } catch (e) { next(e); }
});

module.exports = { router };
