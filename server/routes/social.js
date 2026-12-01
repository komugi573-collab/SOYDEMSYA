'use strict';
const express = require('express');
const { db, now } = require('../db');
const sec = require('../security');
const L = require('../services/listings');
const { statsFor } = require('../services/users');
const { notify } = require('../services/notify');
const { bad, forbidden, notFound, int, cleanLine, cleanText, parseJSON, clamp } = require('../util');

const router = express.Router();
const pub = express.Router(); // публичные маршруты — подключаются раньше маршрутов с обязательным входом

/* Публичные */
pub.get('/announcements', (req, res) => {
  res.json({ items: db.prepare('SELECT id, title, body, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 3').all() });
});

pub.get('/compare', (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').map((x) => int(x)).filter(Boolean).slice(0, 4);
    if (ids.length < 2) throw bad('Выберите хотя бы два объявления для сравнения');
    const details = ids.map((id) => { try { return L.detail(id, req.user); } catch { return null; } }).filter(Boolean);
    const keys = new Map();
    details.forEach((d) => d.attrs.forEach((a) => { if (!keys.has(a.key)) keys.set(a.key, a.label); }));
    const attrRows = [...keys.entries()].map(([key, label]) => {
      const values = details.map((d) => { const a = d.attrs.find((x) => x.key === key); return a ? a.value : null; });
      return { key, label, values, differs: new Set(values.map((v) => (v === null ? '—' : v))).size > 1 };
    });
    const cond = { new: 'Новое', like_new: 'Как новое', good: 'Хорошее', fair: 'Удовлетворительное', parts: 'На запчасти' };
    const main = [
      { key: 'price', label: 'Цена', values: details.map((d) => (d.price_type === 'free' ? 'Бесплатно' : d.price_type === 'exchange' ? 'Обмен' : d.price !== null ? `${d.price.toLocaleString('ru-RU')} ₽` : 'Договорная')), raw: details.map((d) => d.price) },
      { key: 'condition', label: 'Состояние', values: details.map((d) => cond[d.condition] || '—') },
      { key: 'city', label: 'Город', values: details.map((d) => d.city) },
      { key: 'rating', label: 'Рейтинг продавца', values: details.map((d) => (d.seller.rating !== null ? `${d.seller.rating} (${d.seller.reviews})` : 'Нет оценок')), raw: details.map((d) => d.seller.rating) },
      { key: 'deals', label: 'Сделок у продавца', values: details.map((d) => String(d.seller.deals)) },
      { key: 'bargain', label: 'Торг', values: details.map((d) => (d.bargain ? 'Возможен' : 'Нет')) },
      { key: 'delivery', label: 'Доставка', values: details.map((d) => (d.delivery ? 'Есть' : 'Нет')) },
    ].map((r) => ({ ...r, differs: new Set(r.values).size > 1 }));
    const prices = details.map((d) => d.price).filter((p) => p !== null && p > 0);
    res.json({
      items: details.map((d) => ({ id: d.id, title: d.title, price: d.price, photo: d.photo, status: d.status, city: d.city })),
      rows: [...main, ...attrRows],
      best_price_index: prices.length > 1 ? details.findIndex((d) => d.price === Math.min(...prices)) : null,
    });
  } catch (e) { next(e); }
});

router.use(sec.requireAuth);

/* ---------- Избранное ---------- */
router.get('/favorites', (req, res) => {
  const { folder, q, sort } = req.query;
  const where = ['f.user_id = ?']; const args = [req.user.id];
  if (folder === 'none') where.push('f.folder_id IS NULL');
  else if (int(folder)) { where.push('f.folder_id = ?'); args.push(int(folder)); }
  const text = cleanLine(q, 80).toLowerCase();
  if (text) { where.push('LOWER(l.title) LIKE ?'); args.push(`%${text}%`); }
  const orders = { new: 'f.created_at DESC', price_asc: 'l.price ASC', price_desc: 'l.price DESC', status: "CASE l.status WHEN 'active' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, f.created_at DESC" };
  const rows = db.prepare(`SELECT l.*, f.folder_id, f.price_at_save, f.created_at AS saved_at FROM favorites f JOIN listings l ON l.id = f.listing_id WHERE ${where.join(' AND ')} ORDER BY ${orders[sort] || orders.new} LIMIT 300`).all(...args);
  const extra = new Map(rows.map((r) => [r.id, r]));
  const items = L.hydrate(rows, req.user).map((it) => {
    const e = extra.get(it.id);
    return { ...it, folder_id: e.folder_id, saved_at: e.saved_at, price_at_save: e.price_at_save, price_delta: e.price_at_save !== null && it.price !== null ? it.price - e.price_at_save : null, unavailable: !['active', 'reserved'].includes(it.status) };
  });
  const folders = db.prepare('SELECT fo.id, fo.name, (SELECT COUNT(*) FROM favorites f WHERE f.folder_id = fo.id) AS n FROM fav_folders fo WHERE fo.user_id = ? ORDER BY fo.created_at').all(req.user.id);
  const total = db.prepare('SELECT COUNT(*) n FROM favorites WHERE user_id = ?').get(req.user.id).n;
  res.json({ items, folders, total });
});

router.get('/favorites/ids', (req, res) => {
  res.json({ ids: db.prepare('SELECT listing_id FROM favorites WHERE user_id = ?').all(req.user.id).map((r) => r.listing_id) });
});

router.put('/favorites/:id', sec.rateLimit({ name: 'fav', windowSec: 60, max: 120, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const id = int(req.params.id);
    const l = db.prepare('SELECT id, user_id, price, status FROM listings WHERE id = ?').get(id);
    if (!l || !['active', 'reserved', 'sold'].includes(l.status)) throw notFound('Объявление недоступно');
    if (l.user_id === req.user.id) throw bad('Нельзя добавить своё объявление в избранное');
    const folder = int((req.body || {}).folder_id);
    if (folder && !db.prepare('SELECT 1 FROM fav_folders WHERE id = ? AND user_id = ?').get(folder, req.user.id)) throw bad('Папка не найдена');
    const ex = db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND listing_id = ?').get(req.user.id, id);
    if (ex) db.prepare('UPDATE favorites SET folder_id = ? WHERE user_id = ? AND listing_id = ?').run(folder || null, req.user.id, id);
    else {
      db.prepare('INSERT INTO favorites(user_id,listing_id,folder_id,price_at_save,status_at_save,created_at) VALUES (?,?,?,?,?,?)').run(req.user.id, id, folder || null, l.price, l.status, now());
      db.prepare('UPDATE listings SET favs = favs + 1 WHERE id = ?').run(id);
    }
    res.json({ ok: true, is_fav: true });
  } catch (e) { next(e); }
});

router.delete('/favorites/:id', (req, res) => {
  const id = int(req.params.id);
  const r = db.prepare('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?').run(req.user.id, id);
  if (r.changes) db.prepare('UPDATE listings SET favs = MAX(0, favs - 1) WHERE id = ?').run(id);
  res.json({ ok: true, is_fav: false });
});

router.post('/folders', (req, res, next) => {
  try {
    const name = cleanLine((req.body || {}).name, 40);
    if (name.length < 1) throw bad('Введите название папки');
    if (db.prepare('SELECT COUNT(*) n FROM fav_folders WHERE user_id = ?').get(req.user.id).n >= 30) throw bad('Слишком много папок');
    const id = db.prepare('INSERT INTO fav_folders(user_id,name,created_at) VALUES (?,?,?)').run(req.user.id, name, now()).lastInsertRowid;
    res.status(201).json({ folder: { id, name, n: 0 } });
  } catch (e) { next(e); }
});
router.patch('/folders/:id', (req, res, next) => {
  try {
    const name = cleanLine((req.body || {}).name, 40);
    if (!name) throw bad('Введите название папки');
    db.prepare('UPDATE fav_folders SET name = ? WHERE id = ? AND user_id = ?').run(name, int(req.params.id), req.user.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/folders/:id', (req, res) => {
  db.prepare('DELETE FROM fav_folders WHERE id = ? AND user_id = ?').run(int(req.params.id), req.user.id);
  res.json({ ok: true });
});

/* ---------- Подписки на продавцов ---------- */
router.get('/follows', (req, res) => {
  const rows = db.prepare('SELECT u.id FROM follows f JOIN users u ON u.id = f.seller_id WHERE f.follower_id = ? AND u.status = \'active\' ORDER BY f.created_at DESC').all(req.user.id);
  const ids = rows.map((r) => r.id);
  const stats = statsFor(ids);
  const sellers = ids.length ? db.prepare(`SELECT id, display_name, avatar, city FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
  res.json({
    sellers: ids.map((id) => {
      const u = sellers.find((s) => s.id === id); const s = stats.get(id);
      return { id, name: u.display_name, avatar: u.avatar, city: u.city, rating: s.rating, reviews: s.reviews, trusted: s.trusted, active: db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND status = 'active'").get(id).n };
    }),
  });
});
router.get('/follows/feed', (req, res) => {
  const rows = db.prepare(`SELECT l.* FROM listings l JOIN follows f ON f.seller_id = l.user_id WHERE f.follower_id = ? AND l.status = 'active' ORDER BY l.published_at DESC LIMIT 40`).all(req.user.id);
  res.json({ items: L.hydrate(rows, req.user) });
});
router.put('/follows/:id', (req, res, next) => {
  try {
    const id = int(req.params.id);
    if (id === req.user.id) throw bad('Нельзя подписаться на себя');
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND status = 'active'").get(id)) throw notFound('Пользователь не найден');
    db.prepare('INSERT OR IGNORE INTO follows(follower_id,seller_id,created_at) VALUES (?,?,?)').run(req.user.id, id, now());
    res.json({ following: true });
  } catch (e) { next(e); }
});
router.delete('/follows/:id', (req, res) => {
  db.prepare('DELETE FROM follows WHERE follower_id = ? AND seller_id = ?').run(req.user.id, int(req.params.id));
  res.json({ following: false });
});

/* ---------- Блокировки ---------- */
router.get('/blocks', (req, res) => {
  res.json({ users: db.prepare('SELECT u.id, u.display_name AS name, u.avatar FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ? ORDER BY b.created_at DESC').all(req.user.id) });
});
router.put('/blocks/:id', (req, res, next) => {
  try {
    const id = int(req.params.id);
    if (id === req.user.id) throw bad('Нельзя заблокировать себя');
    const u = db.prepare('SELECT role FROM users WHERE id = ?').get(id);
    if (!u) throw notFound('Пользователь не найден');
    if (u.role !== 'user') throw forbidden('Этого пользователя заблокировать нельзя. Отправьте жалобу.');
    db.prepare('INSERT OR IGNORE INTO blocks(user_id,blocked_id,created_at) VALUES (?,?,?)').run(req.user.id, id, now());
    db.prepare('DELETE FROM follows WHERE (follower_id = ? AND seller_id = ?) OR (follower_id = ? AND seller_id = ?)').run(req.user.id, id, id, req.user.id);
    res.json({ blocked: true });
  } catch (e) { next(e); }
});
router.delete('/blocks/:id', (req, res) => {
  db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?').run(req.user.id, int(req.params.id));
  res.json({ blocked: false });
});

/* ---------- История и сохранённые поиски ---------- */
router.get('/search-history', (req, res) => {
  res.json({ queries: db.prepare('SELECT query FROM search_history WHERE user_id = ? ORDER BY at DESC LIMIT 12').all(req.user.id).map((r) => r.query) });
});
router.delete('/search-history', (req, res) => {
  const q = cleanLine((req.body || {}).query, 120).toLowerCase();
  if (q) db.prepare('DELETE FROM search_history WHERE user_id = ? AND query = ?').run(req.user.id, q);
  else db.prepare('DELETE FROM search_history WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

router.get('/saved-searches', (req, res) => {
  const rows = db.prepare('SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ searches: rows.map((r) => ({ id: r.id, name: r.name, params: parseJSON(r.params, {}), notify: !!r.notify, created_at: r.created_at })) });
});
router.post('/saved-searches', (req, res, next) => {
  try {
    const b = req.body || {};
    const params = b.params && typeof b.params === 'object' ? b.params : {};
    const clean = {};
    for (const [k, v] of Object.entries(params)) if (/^[a-z_.]+$/i.test(k) && ['string', 'number', 'boolean'].includes(typeof v) && String(v).length < 100 && !['offset', 'limit', 'only_id'].includes(k)) clean[k] = v;
    if (!Object.keys(clean).length) throw bad('Задайте запрос или фильтры, чтобы сохранить поиск');
    if (db.prepare('SELECT COUNT(*) n FROM saved_searches WHERE user_id = ?').get(req.user.id).n >= 30) throw bad('Слишком много сохранённых поисков');
    const name = cleanLine(b.name, 60) || cleanLine(clean.q, 60) || 'Мой поиск';
    const id = db.prepare('INSERT INTO saved_searches(user_id,name,params,notify,created_at) VALUES (?,?,?,?,?)').run(req.user.id, name, JSON.stringify(clean), b.notify === false ? 0 : 1, now()).lastInsertRowid;
    res.status(201).json({ search: { id, name, params: clean, notify: b.notify !== false } });
  } catch (e) { next(e); }
});
router.patch('/saved-searches/:id', (req, res) => {
  const b = req.body || {};
  if (typeof b.notify === 'boolean') db.prepare('UPDATE saved_searches SET notify = ? WHERE id = ? AND user_id = ?').run(b.notify ? 1 : 0, int(req.params.id), req.user.id);
  res.json({ ok: true });
});
router.delete('/saved-searches/:id', (req, res) => {
  db.prepare('DELETE FROM saved_searches WHERE id = ? AND user_id = ?').run(int(req.params.id), req.user.id);
  res.json({ ok: true });
});

/* ---------- Подборки ---------- */
router.get('/collections', (req, res) => {
  const rows = db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS n,
      (SELECT lp.thumb FROM collection_items ci JOIN listing_photos lp ON lp.listing_id = ci.listing_id WHERE ci.collection_id = c.id ORDER BY ci.added_at DESC, lp.sort LIMIT 1) AS thumb
    FROM collections c WHERE c.user_id = ? ORDER BY c.created_at DESC`).all(req.user.id);
  res.json({ collections: rows.map((c) => ({ id: c.id, title: c.title, description: c.description, is_public: !!c.is_public, n: c.n, thumb: c.thumb ? `/uploads/${c.thumb}` : null })) });
});
router.post('/collections', (req, res, next) => {
  try {
    const b = req.body || {};
    const title = cleanLine(b.title, 60);
    if (!title) throw bad('Введите название подборки');
    if (db.prepare('SELECT COUNT(*) n FROM collections WHERE user_id = ?').get(req.user.id).n >= 30) throw bad('Слишком много подборок');
    const id = db.prepare('INSERT INTO collections(user_id,title,description,is_public,created_at) VALUES (?,?,?,?,?)').run(req.user.id, title, cleanText(b.description, 300), b.is_public ? 1 : 0, now()).lastInsertRowid;
    res.status(201).json({ collection: { id, title, is_public: !!b.is_public } });
  } catch (e) { next(e); }
});
router.patch('/collections/:id', (req, res, next) => {
  try {
    const b = req.body || {};
    const c = db.prepare('SELECT * FROM collections WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
    if (!c) throw notFound();
    db.prepare('UPDATE collections SET title = ?, description = ?, is_public = ? WHERE id = ?').run(cleanLine(b.title, 60) || c.title, b.description !== undefined ? cleanText(b.description, 300) : c.description, typeof b.is_public === 'boolean' ? +b.is_public : c.is_public, c.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/collections/:id', (req, res) => {
  db.prepare('DELETE FROM collections WHERE id = ? AND user_id = ?').run(int(req.params.id), req.user.id);
  res.json({ ok: true });
});
router.put('/collections/:id/items/:listingId', (req, res, next) => {
  try {
    const c = db.prepare('SELECT id FROM collections WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
    if (!c) throw notFound('Подборка не найдена');
    const l = db.prepare("SELECT id FROM listings WHERE id = ? AND status IN ('active','reserved','sold')").get(int(req.params.listingId));
    if (!l) throw notFound('Объявление недоступно');
    db.prepare('INSERT OR IGNORE INTO collection_items(collection_id,listing_id,added_at) VALUES (?,?,?)').run(c.id, l.id, now());
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/collections/:id/items/:listingId', (req, res) => {
  const c = db.prepare('SELECT id FROM collections WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
  if (c) db.prepare('DELETE FROM collection_items WHERE collection_id = ? AND listing_id = ?').run(c.id, int(req.params.listingId));
  res.json({ ok: true });
});

/* ---------- Уведомления ---------- */
router.get('/notifications', (req, res) => {
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 60').all(req.user.id);
  res.json({
    items: rows.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, data: parseJSON(n.data, {}), read: !!n.read, created_at: n.created_at })),
    unread: db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0').get(req.user.id).n,
  });
});
router.post('/notifications/read', (req, res) => {
  const id = int((req.body || {}).id);
  if (id) db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(id, req.user.id);
  else db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});
router.delete('/notifications', (req, res) => {
  db.prepare('DELETE FROM notifications WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

/* ---------- Жалобы ---------- */
const REASONS = ['spam', 'fraud', 'prohibited', 'fake', 'abuse', 'wrong_category', 'duplicate', 'other'];
router.post('/reports', sec.rateLimit({ name: 'report', windowSec: 3600, max: 20, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const b = req.body || {};
    const type = String(b.target_type || '');
    const id = int(b.target_id);
    if (!['listing', 'user', 'message', 'review', 'conversation'].includes(type) || !id) throw bad('Некорректная жалоба');
    if (!REASONS.includes(b.reason)) throw bad('Выберите причину жалобы');
    let exists = false; let ownerId = null;
    if (type === 'listing') { const r = db.prepare('SELECT user_id FROM listings WHERE id = ?').get(id); exists = !!r; ownerId = r && r.user_id; }
    if (type === 'user') { const r = db.prepare('SELECT id FROM users WHERE id = ?').get(id); exists = !!r; ownerId = id; }
    if (type === 'review') { const r = db.prepare('SELECT author_id, target_id FROM reviews WHERE id = ?').get(id); exists = !!r; ownerId = r && r.author_id; if (r && r.target_id !== req.user.id) throw forbidden('Пожаловаться на отзыв может только тот, о ком он написан'); }
    if (type === 'message') {
      const r = db.prepare('SELECT m.sender_id, c.buyer_id, c.seller_id FROM messages m JOIN conversations c ON c.id = m.conv_id WHERE m.id = ?').get(id);
      exists = !!r && (r.buyer_id === req.user.id || r.seller_id === req.user.id); ownerId = r && r.sender_id;
    }
    if (type === 'conversation') {
      const r = db.prepare('SELECT buyer_id, seller_id FROM conversations WHERE id = ?').get(id);
      exists = !!r && (r.buyer_id === req.user.id || r.seller_id === req.user.id); ownerId = r && (r.buyer_id === req.user.id ? r.seller_id : r.buyer_id);
    }
    if (!exists) throw notFound('Объект жалобы не найден');
    if (ownerId === req.user.id) throw bad('Нельзя пожаловаться на себя');
    const r = db.prepare('INSERT OR IGNORE INTO reports(reporter_id,target_type,target_id,reason,details,created_at) VALUES (?,?,?,?,?,?)')
      .run(req.user.id, type, id, b.reason, cleanText(b.details, 1000), now());
    res.status(r.changes ? 201 : 200).json({ ok: true, duplicate: !r.changes });
  } catch (e) { next(e); }
});

/* ---------- Поддержка ---------- */
router.get('/tickets', (req, res) => {
  res.json({ tickets: db.prepare('SELECT id, subject, status, deal_id, created_at, updated_at FROM tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50').all(req.user.id) });
});
router.post('/tickets', sec.rateLimit({ name: 'ticket', windowSec: 3600, max: 10, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const b = req.body || {};
    const subject = cleanLine(b.subject, 120); const body = cleanText(b.body, 3000);
    if (subject.length < 3) throw bad('Укажите тему обращения');
    if (body.length < 10) throw bad('Опишите проблему подробнее');
    let dealId = int(b.deal_id);
    if (dealId && !db.prepare('SELECT 1 FROM deals WHERE id = ? AND (buyer_id = ? OR seller_id = ?)').get(dealId, req.user.id, req.user.id)) dealId = null;
    const t = now();
    const id = db.prepare('INSERT INTO tickets(user_id,deal_id,subject,status,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(req.user.id, dealId, subject, 'open', t, t).lastInsertRowid;
    db.prepare('INSERT INTO ticket_messages(ticket_id,author_id,is_staff,body,created_at) VALUES (?,?,0,?,?)').run(id, req.user.id, body, t);
    res.status(201).json({ id });
  } catch (e) { next(e); }
});
router.get('/tickets/:id', (req, res, next) => {
  try {
    const t = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
    if (!t) throw notFound('Обращение не найдено');
    const msgs = db.prepare('SELECT id, is_staff, body, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id').all(t.id);
    res.json({ ticket: t, messages: msgs });
  } catch (e) { next(e); }
});
router.post('/tickets/:id/messages', (req, res, next) => {
  try {
    const t = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
    if (!t) throw notFound('Обращение не найдено');
    if (t.status === 'closed') throw bad('Обращение закрыто');
    const body = cleanText((req.body || {}).body, 3000);
    if (!body) throw bad('Введите сообщение');
    db.prepare('INSERT INTO ticket_messages(ticket_id,author_id,is_staff,body,created_at) VALUES (?,?,0,?,?)').run(t.id, req.user.id, body, now());
    db.prepare("UPDATE tickets SET status = 'open', updated_at = ? WHERE id = ?").run(now(), t.id);
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = { router, pub };
