'use strict';
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { db, now } = require('../db');
const sec = require('../security');
const L = require('../services/listings');
const { processImage, removeFiles } = require('../services/images');
const { bad, forbidden, notFound, int, parseJSON, cleanLine, clamp } = require('../util');
const { getTree } = require('../categories');

const router = express.Router();
router.use(sec.requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.limits.photoMaxBytes, files: 1 } });

/** Загрузка одной фотографии: проверка сигнатуры, пересжатие, миниатюра */
router.post('/photos', sec.rateLimit({ name: 'photo', windowSec: 600, max: 60, key: (r) => r.user.id }), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw bad('Файл не получен');
    const pending = db.prepare('SELECT COUNT(*) n FROM uploads WHERE user_id = ?').get(req.user.id).n;
    if (pending > 60) throw bad('Слишком много незавершённых загрузок. Опубликуйте или удалите черновики.', 'limit');
    const img = await processImage(req.file.buffer, 'listing');
    db.prepare('INSERT INTO uploads(user_id,file,thumb,width,height,color,purpose,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(req.user.id, img.file, img.thumb, img.width, img.height, img.color, 'listing', now());
    res.status(201).json({ photo: { file: img.file, url: `/uploads/${img.file}`, thumb: `/uploads/${img.thumb}`, color: img.color, w: img.width, h: img.height } });
  } catch (e) { next(e); }
});

router.delete('/photos', (req, res) => {
  const f = String((req.body || {}).file || '');
  const up = db.prepare('SELECT * FROM uploads WHERE file = ? AND user_id = ?').get(f, req.user.id);
  if (up) { db.prepare('DELETE FROM uploads WHERE id = ?').run(up.id); removeFiles(up.file, up.thumb); }
  res.json({ ok: true });
});

router.post('/listings', sec.rateLimit({ name: 'publish', windowSec: 3600, max: 40, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const id = L.createListing(req.user, req.body || {});
    const draftId = int((req.body || {}).draft_id);
    if (draftId) db.prepare('DELETE FROM drafts WHERE id = ? AND user_id = ?').run(draftId, req.user.id);
    res.status(201).json({ listing: L.detail(id, req.user) });
  } catch (e) { next(e); }
});

router.put('/listings/:id', (req, res, next) => {
  try {
    const id = int(req.params.id);
    L.updateListing(req.user, id, req.body || {});
    res.json({ listing: L.detail(id, req.user) });
  } catch (e) { next(e); }
});

router.post('/listings/:id/status', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const target = String((req.body || {}).status || '');
    const result = L.setStatusByOwner(req.user, id, target);
    res.json({ status: result, listing: L.detail(id, req.user) });
  } catch (e) { next(e); }
});

router.delete('/listings/:id', (req, res, next) => {
  try { L.deleteListing(req.user, int(req.params.id)); res.json({ ok: true }); } catch (e) { next(e); }
});

/** Данные для формы редактирования (сырые значения, не отображаемые) */
router.get('/listings/:id/edit', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    if (l.user_id !== req.user.id) throw forbidden('Это чужое объявление');
    const photos = db.prepare('SELECT file, thumb, color, width AS w, height AS h FROM listing_photos WHERE listing_id = ? ORDER BY sort').all(l.id)
      .map((p) => ({ ...p, url: `/uploads/${p.file}`, thumb: `/uploads/${p.thumb}` }));
    const items = db.prepare('SELECT title, price, quantity FROM listing_items WHERE listing_id = ? ORDER BY sort').all(l.id);
    res.json({
      listing: {
        id: l.id, kind: l.kind, title: l.title, description: l.description, category_id: l.category_id, subcategory_id: l.subcategory_id,
        price_type: l.price_type, price: l.price, unit: l.unit, exchange_for: l.exchange_for, quantity: l.quantity, condition: l.condition,
        city: l.city, delivery: !!l.delivery, bargain: !!l.bargain, pickup: l.pickup, attrs: parseJSON(l.attrs, {}), photos, items, status: l.status,
      },
    });
  } catch (e) { next(e); }
});

/* ---------- Мои объявления и панель продавца ---------- */
router.get('/my/listings', (req, res) => {
  const status = String(req.query.status || 'active');
  const map = { active: ['active'], moderation: ['moderation', 'rejected'], reserved: ['reserved'], sold: ['sold'], archived: ['archived', 'removed'], all: ['active', 'moderation', 'rejected', 'reserved', 'sold', 'archived', 'removed'] };
  const st = map[status] || map.active;
  const rows = db.prepare(`SELECT * FROM listings WHERE user_id = ? AND status IN (${st.map(() => '?').join(',')}) ORDER BY updated_at DESC LIMIT 200`).all(req.user.id, ...st);
  const counts = {};
  db.prepare('SELECT status, COUNT(*) n FROM listings WHERE user_id = ? GROUP BY status').all(req.user.id).forEach((r) => { counts[r.status] = r.n; });
  counts.draft = db.prepare('SELECT COUNT(*) n FROM drafts WHERE user_id = ?').get(req.user.id).n;
  res.json({ items: L.hydrate(rows, req.user), counts });
});

router.get('/my/stats', (req, res) => {
  const uid = req.user.id;
  const days = clamp(int(req.query.days, 14) || 14, 7, 90);
  const sinceDay = Math.floor(now() / 86400) - days + 1;
  const counts = {};
  db.prepare('SELECT status, COUNT(*) n FROM listings WHERE user_id = ? GROUP BY status').all(uid).forEach((r) => { counts[r.status] = r.n; });
  const totals = db.prepare("SELECT COALESCE(SUM(views),0) views, COALESCE(SUM(favs),0) favs FROM listings WHERE user_id = ? AND status IN ('active','reserved','sold')").get(uid);
  const series = db.prepare(`SELECT v.day, COUNT(*) n FROM view_log v JOIN listings l ON l.id = v.listing_id WHERE l.user_id = ? AND v.day >= ? GROUP BY v.day`).all(uid, sinceDay);
  const byDay = new Map(series.map((r) => [r.day, r.n]));
  const views = [];
  for (let d = sinceDay; d < sinceDay + days; d++) views.push({ day: d * 86400, n: byDay.get(d) || 0 });
  const incoming = db.prepare(`SELECT COUNT(*) n FROM messages m JOIN conversations c ON c.id = m.conv_id WHERE c.seller_id = ? AND m.sender_id = c.buyer_id AND m.type IN ('text','image') AND m.deleted_at IS NULL`).get(uid).n;
  const unread = db.prepare(`SELECT COUNT(*) n FROM messages m JOIN conversations c ON c.id = m.conv_id WHERE c.seller_id = ? AND m.sender_id = c.buyer_id AND m.id > c.seller_read_id AND m.deleted_at IS NULL`).get(uid).n;
  const offers = db.prepare("SELECT COUNT(*) n FROM offers WHERE to_id = ? AND status = 'pending' AND expires_at > ?").get(uid, now()).n;
  const offersTotal = db.prepare('SELECT COUNT(*) n FROM offers o JOIN listings l ON l.id = o.listing_id WHERE l.user_id = ?').get(uid).n;
  const deals = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(agreed_price),0) sum, COALESCE(SUM(original_price - agreed_price),0) disc FROM deals WHERE seller_id = ? AND status = 'completed'").get(uid);
  const bought = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(agreed_price),0) sum, COALESCE(SUM(original_price - agreed_price),0) saved FROM deals WHERE buyer_id = ? AND status = 'completed'").get(uid);
  const top = db.prepare(`SELECT l.id, l.title, l.views, l.favs, l.status,
      (SELECT COUNT(*) FROM conversations c WHERE c.listing_id = l.id) AS chats,
      (SELECT thumb FROM listing_photos p WHERE p.listing_id = l.id ORDER BY sort LIMIT 1) AS thumb
    FROM listings l WHERE l.user_id = ? AND l.status IN ('active','reserved','sold') ORDER BY (l.views + l.favs * 8) DESC LIMIT 8`).all(uid)
    .map((r) => ({ id: r.id, title: r.title, views: r.views, favs: r.favs, chats: r.chats, status: r.status, thumb: r.thumb ? `/uploads/${r.thumb}` : null, conversion: r.views ? Math.round((r.chats / r.views) * 1000) / 10 : 0 }));
  res.json({
    listings: { active: counts.active || 0, moderation: (counts.moderation || 0) + (counts.rejected || 0), reserved: counts.reserved || 0, sold: counts.sold || 0, archived: counts.archived || 0, draft: db.prepare('SELECT COUNT(*) n FROM drafts WHERE user_id = ?').get(uid).n },
    views_total: totals.views, favs_total: totals.favs, views_series: views, days,
    messages: { incoming, unread }, offers: { pending: offers, total: offersTotal },
    sales: { deals: deals.n, sum: deals.sum, discount: deals.disc },
    purchases: { deals: bought.n, sum: bought.sum, saved: bought.saved },
    top,
  });
});

/* ---------- Черновики (автосохранение) ---------- */
router.get('/drafts', (req, res) => {
  const rows = db.prepare('SELECT id, listing_id, data, updated_at FROM drafts WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50').all(req.user.id);
  res.json({ drafts: rows.map((r) => { const d = parseJSON(r.data, {}); return { id: r.id, listing_id: r.listing_id, updated_at: r.updated_at, title: d.title || '', price: d.price ?? null, category_id: d.category_id || null, photo: d.photos && d.photos[0] ? (d.photo_meta && d.photo_meta[d.photos[0]] ? d.photo_meta[d.photos[0]].thumb : null) : null }; }) });
});

router.get('/drafts/:id', (req, res, next) => {
  try {
    const r = db.prepare('SELECT * FROM drafts WHERE id = ? AND user_id = ?').get(int(req.params.id), req.user.id);
    if (!r) throw notFound('Черновик не найден');
    const data = parseJSON(r.data, {});
    // восстанавливаем только те фото, которые ещё лежат в загрузках пользователя
    const files = Array.isArray(data.photos) ? data.photos : [];
    const photos = [];
    for (const f of files) {
      const up = db.prepare('SELECT * FROM uploads WHERE file = ? AND user_id = ?').get(f, req.user.id)
        || db.prepare('SELECT lp.* FROM listing_photos lp JOIN listings l ON l.id = lp.listing_id WHERE lp.file = ? AND l.user_id = ?').get(f, req.user.id);
      if (up) photos.push({ file: up.file, url: `/uploads/${up.file}`, thumb: `/uploads/${up.thumb}`, color: up.color, w: up.width, h: up.height });
    }
    res.json({ draft: { id: r.id, listing_id: r.listing_id, updated_at: r.updated_at, data: { ...data, photos: undefined }, photos } });
  } catch (e) { next(e); }
});

function sanitizeDraft(body) {
  const b = body || {};
  const out = {};
  for (const k of ['kind', 'title', 'description', 'price_type', 'price', 'unit', 'exchange_for', 'quantity', 'condition', 'city', 'pickup']) if (b[k] !== undefined) out[k] = typeof b[k] === 'string' ? b[k].slice(0, config.limits.descMax) : b[k];
  for (const k of ['category_id', 'subcategory_id']) if (b[k] !== undefined) out[k] = int(b[k]);
  for (const k of ['delivery', 'bargain']) out[k] = !!b[k];
  out.attrs = b.attrs && typeof b.attrs === 'object' ? b.attrs : {};
  out.items = Array.isArray(b.items) ? b.items.slice(0, 20) : [];
  out.photos = Array.isArray(b.photos) ? b.photos.filter((p) => typeof p === 'string').slice(0, config.limits.photosPerListing) : [];
  return out;
}

router.post('/drafts', sec.rateLimit({ name: 'draft', windowSec: 3600, max: 60, key: (r) => r.user.id }), (req, res) => {
  const n = db.prepare('SELECT COUNT(*) n FROM drafts WHERE user_id = ?').get(req.user.id).n;
  if (n >= 30) return res.status(400).json({ error: { message: 'Слишком много черновиков. Удалите ненужные.', code: 'limit' } });
  const t = now();
  const id = db.prepare('INSERT INTO drafts(user_id,listing_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run(req.user.id, null, JSON.stringify(sanitizeDraft(req.body)), t, t).lastInsertRowid;
  res.status(201).json({ id, updated_at: t });
});

router.put('/drafts/:id', sec.rateLimit({ name: 'draftsave', windowSec: 60, max: 60, key: (r) => r.user.id }), (req, res, next) => {
  try {
    const id = int(req.params.id);
    const r = db.prepare('SELECT id FROM drafts WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!r) throw notFound('Черновик не найден');
    db.prepare('UPDATE drafts SET data = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(sanitizeDraft(req.body)), now(), id);
    res.json({ id, updated_at: now() });
  } catch (e) { next(e); }
});

router.delete('/drafts/:id', (req, res) => {
  const id = int(req.params.id);
  const r = db.prepare('SELECT data FROM drafts WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (r) {
    // удаляем незакреплённые загрузки, которые были только в этом черновике
    const files = (parseJSON(r.data, {}).photos || []);
    db.prepare('DELETE FROM drafts WHERE id = ?').run(id);
    for (const f of files) {
      const used = db.prepare('SELECT 1 FROM drafts WHERE user_id = ? AND data LIKE ?').get(req.user.id, `%${f}%`);
      const up = db.prepare('SELECT * FROM uploads WHERE file = ? AND user_id = ?').get(f, req.user.id);
      if (up && !used) { db.prepare('DELETE FROM uploads WHERE id = ?').run(up.id); removeFiles(up.file, up.thumb); }
    }
  }
  res.json({ ok: true });
});

module.exports = { router };
