'use strict';
const express = require('express');
const { db, now, ftsIndex } = require('../db');
const sec = require('../security');
const cats = require('../categories');
const { slugify, bad, forbidden, notFound, int, cleanLine, cleanText, clamp, parseJSON } = require('../util');
const { notify } = require('../services/notify');
const L = require('../services/listings');
const { onlineCount } = require('../realtime');
const { removeFiles } = require('../services/images');

const router = express.Router();
router.use(sec.requireStaff);

function log(admin, action, targetType, targetId, details = '') {
  db.prepare('INSERT INTO admin_log(admin_id,action,target_type,target_id,details,created_at) VALUES (?,?,?,?,?,?)')
    .run(admin.id, action, targetType, targetId || null, String(details).slice(0, 500), now());
}

router.get('/me', (req, res) => res.json({ id: req.user.id, name: req.user.display_name, role: req.user.role }));

/* ---------- Статистика платформы ---------- */
router.get('/stats', (req, res) => {
  const day = 86400; const t = now();
  const one = (sql, ...a) => db.prepare(sql).get(...a).n;
  const days = 14;
  const startDay = Math.floor(t / day) - days + 1;
  const series = (table, col, where = '1=1') => {
    const rows = db.prepare(`SELECT CAST(${col} / 86400 AS INTEGER) d, COUNT(*) n FROM ${table} WHERE ${where} AND ${col} >= ? GROUP BY d`).all(startDay * day);
    const m = new Map(rows.map((r) => [r.d, r.n]));
    return Array.from({ length: days }, (_, i) => ({ day: (startDay + i) * day, n: m.get(startDay + i) || 0 }));
  };
  const byStatus = (table) => Object.fromEntries(db.prepare(`SELECT status, COUNT(*) n FROM ${table} GROUP BY status`).all().map((r) => [r.status, r.n]));
  res.json({
    users: { total: one("SELECT COUNT(*) n FROM users WHERE status != 'deleted'"), new_7d: one('SELECT COUNT(*) n FROM users WHERE created_at > ?', t - 7 * day), blocked: one("SELECT COUNT(*) n FROM users WHERE status = 'blocked'"), demo: one('SELECT COUNT(*) n FROM users WHERE is_demo = 1'), online: onlineCount() },
    listings: { ...byStatus('listings'), total: one('SELECT COUNT(*) n FROM listings'), demo: one('SELECT COUNT(*) n FROM listings WHERE is_demo = 1') },
    deals: byStatus('deals'),
    deal_volume: one("SELECT COALESCE(SUM(agreed_price),0) n FROM deals WHERE status = 'completed'"),
    messages_total: one("SELECT COUNT(*) n FROM messages WHERE type != 'system'"),
    reports_open: one("SELECT COUNT(*) n FROM reports WHERE status = 'open'"),
    tickets_open: one("SELECT COUNT(*) n FROM tickets WHERE status = 'open'"),
    moderation_queue: one("SELECT COUNT(*) n FROM listings WHERE status = 'moderation'"),
    series: { users: series('users', 'created_at'), listings: series('listings', 'created_at'), deals: series('deals', 'created_at') },
    top_categories: db.prepare("SELECT c.name, COUNT(*) n FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.status = 'active' GROUP BY c.id ORDER BY n DESC LIMIT 8").all(),
  });
});

/* ---------- Модерация объявлений ---------- */
router.get('/listings', (req, res) => {
  const status = String(req.query.status || 'moderation');
  const q = cleanLine(req.query.q, 80);
  const where = []; const args = [];
  if (status !== 'all') { where.push('l.status = ?'); args.push(status); }
  if (q) { where.push('(l.title LIKE ? OR u.username LIKE ? OR CAST(l.id AS TEXT) = ?)'); args.push(`%${q}%`, `%${q}%`, q); }
  if (req.query.demo === '0') where.push('l.is_demo = 0');
  const limit = clamp(int(req.query.limit, 30) || 30, 1, 100); const offset = Math.max(0, int(req.query.offset, 0) || 0);
  const rows = db.prepare(`SELECT l.*, u.username, u.display_name FROM listings l JOIN users u ON u.id = l.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY l.updated_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) n FROM listings l JOIN users u ON u.id = l.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`).get(...args).n;
  const cards = L.hydrate(rows, null);
  res.json({ total, items: cards.map((c, i) => ({ ...c, description: rows[i].description.slice(0, 400), moderation_note: rows[i].moderation_note, owner: { id: rows[i].user_id, username: rows[i].username, name: rows[i].display_name } })) });
});

router.post('/listings/:id/approve', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    if (!['moderation', 'rejected'].includes(l.status)) throw bad('Объявление не на модерации');
    db.prepare("UPDATE listings SET status = 'active', moderation_note = NULL, published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?").run(now(), now(), l.id);
    ftsIndex(l.id); L.afterPublished(l.id); L.vocabAdd(l.title);
    log(req.user, 'listing.approve', 'listing', l.id, l.title);
    notify(l.user_id, { type: 'moderation_ok', title: 'Объявление опубликовано', body: `«${l.title}» прошло модерацию`, data: { listing_id: l.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/listings/:id/reject', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    const reason = cleanText((req.body || {}).reason, 300);
    if (reason.length < 3) throw bad('Укажите причину отклонения — она будет показана автору');
    db.prepare("UPDATE listings SET status = 'rejected', moderation_note = ?, updated_at = ? WHERE id = ?").run(reason, now(), l.id);
    log(req.user, 'listing.reject', 'listing', l.id, reason);
    notify(l.user_id, { type: 'moderation_reject', title: 'Объявление отклонено', body: `«${l.title}»: ${reason}`.slice(0, 200), data: { listing_id: l.id } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/listings/:id/remove', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    const reason = cleanText((req.body || {}).reason, 300);
    if (reason.length < 3) throw bad('Укажите причину удаления');
    db.transaction(() => {
      db.prepare("UPDATE listings SET status = 'removed', moderation_note = ?, updated_at = ? WHERE id = ?").run(reason, now(), l.id);
      db.prepare("UPDATE deals SET status = 'cancelled', cancel_reason = 'Объявление удалено администрацией', cancelled_at = ? WHERE listing_id = ? AND status IN ('agreed','reserved')").run(now(), l.id);
    })();
    log(req.user, 'listing.remove', 'listing', l.id, `${l.title} — ${reason}`);
    notify(l.user_id, { type: 'moderation_removed', title: 'Объявление удалено', body: `«${l.title}»: ${reason}`.slice(0, 200), data: { listing_id: l.id } });
    L.notifyStatusChange(l.id, l.title, 'removed');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Жалобы ---------- */
router.get('/reports', (req, res) => {
  const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const rows = db.prepare(`SELECT r.*, u.username AS reporter FROM reports r JOIN users u ON u.id = r.reporter_id WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 100`).all(status);
  const items = rows.map((r) => {
    let target = null;
    if (r.target_type === 'listing') { const l = db.prepare('SELECT id, title, status, user_id FROM listings WHERE id = ?').get(r.target_id); target = l && { id: l.id, title: l.title, status: l.status, owner_id: l.user_id }; }
    if (r.target_type === 'user') { const u = db.prepare('SELECT id, username, display_name, status FROM users WHERE id = ?').get(r.target_id); target = u && { id: u.id, title: `${u.display_name} (@${u.username})`, status: u.status, owner_id: u.id }; }
    if (r.target_type === 'review') { const v = db.prepare('SELECT id, rating, text, hidden, author_id FROM reviews WHERE id = ?').get(r.target_id); target = v && { id: v.id, title: `${'★'.repeat(v.rating)} ${v.text.slice(0, 120)}`, status: v.hidden ? 'hidden' : 'visible', owner_id: v.author_id }; }
    if (r.target_type === 'message') { const m = db.prepare('SELECT id, body, type, sender_id FROM messages WHERE id = ?').get(r.target_id); target = m && { id: m.id, title: m.type === 'image' ? '[фото]' : m.body.slice(0, 200), owner_id: m.sender_id }; }
    if (r.target_type === 'conversation') { const c = db.prepare('SELECT id, buyer_id, seller_id FROM conversations WHERE id = ?').get(r.target_id); target = c && { id: c.id, title: `Диалог #${c.id}` }; }
    const count = db.prepare('SELECT COUNT(*) n FROM reports WHERE target_type = ? AND target_id = ?').get(r.target_type, r.target_id).n;
    return { id: r.id, target_type: r.target_type, target_id: r.target_id, reason: r.reason, details: r.details, status: r.status, resolution: r.resolution, reporter: r.reporter, created_at: r.created_at, target, same_target_reports: count };
  });
  res.json({ items });
});

router.post('/reports/:id/resolve', (req, res, next) => {
  try {
    const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(int(req.params.id));
    if (!r) throw notFound();
    const b = req.body || {};
    const outcome = b.outcome === 'dismiss' ? 'dismissed' : 'resolved';
    const note = cleanText(b.resolution, 300);
    const apply = b.apply;
    if (apply === 'remove_listing' && r.target_type === 'listing') {
      const l = L.loadListing(r.target_id);
      if (l) { db.prepare("UPDATE listings SET status = 'removed', moderation_note = ?, updated_at = ? WHERE id = ?").run(note || 'Нарушение правил сервиса', now(), l.id); log(req.user, 'listing.remove', 'listing', l.id, `по жалобе #${r.id}`); notify(l.user_id, { type: 'moderation_removed', title: 'Объявление удалено', body: `«${l.title}»: ${note || 'нарушение правил'}`, data: { listing_id: l.id } }); }
    }
    if (apply === 'hide_review' && r.target_type === 'review') { db.prepare('UPDATE reviews SET hidden = 1 WHERE id = ?').run(r.target_id); log(req.user, 'review.hide', 'review', r.target_id, `по жалобе #${r.id}`); }
    if (apply === 'block_user') {
      let uid = null;
      if (r.target_type === 'user') uid = r.target_id;
      else if (r.target_type === 'listing') uid = (L.loadListing(r.target_id) || {}).user_id;
      else if (r.target_type === 'message') uid = (db.prepare('SELECT sender_id FROM messages WHERE id = ?').get(r.target_id) || {}).sender_id;
      if (uid) blockUser(req.user, uid, note || 'Нарушение правил сервиса (по жалобе)');
    }
    db.prepare("UPDATE reports SET status = ?, resolution = ?, resolved_by = ?, resolved_at = ? WHERE target_type = ? AND target_id = ? AND status = 'open'")
      .run(outcome, note || null, req.user.id, now(), r.target_type, r.target_id);
    log(req.user, `report.${outcome}`, r.target_type, r.target_id, note);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Пользователи ---------- */
function blockUser(admin, uid, reason) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
  if (!u) throw notFound('Пользователь не найден');
  if (u.role !== 'user') throw forbidden('Нельзя заблокировать сотрудника администрации');
  db.transaction(() => {
    db.prepare("UPDATE users SET status = 'blocked', block_reason = ? WHERE id = ?").run(reason, uid);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
    db.prepare("UPDATE listings SET status = 'removed', moderation_note = 'Аккаунт заблокирован' WHERE user_id = ? AND status IN ('active','reserved','moderation')").run(uid);
    db.prepare("UPDATE deals SET status = 'cancelled', cancel_reason = 'Аккаунт участника заблокирован', cancelled_at = ? WHERE (buyer_id = ? OR seller_id = ?) AND status IN ('agreed','reserved')").run(now(), uid, uid);
  })();
  log(admin, 'user.block', 'user', uid, reason);
}

router.get('/users', (req, res) => {
  const q = cleanLine(req.query.q, 60);
  const where = ["u.status != 'deleted'"]; const args = [];
  if (q) { where.push('(u.username LIKE ? OR u.email LIKE ? OR u.display_name LIKE ? OR CAST(u.id AS TEXT) = ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`, q); }
  if (['active', 'blocked'].includes(req.query.status)) { where.push('u.status = ?'); args.push(req.query.status); }
  if (req.query.demo === '0') where.push('u.is_demo = 0');
  const rows = db.prepare(`SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.block_reason, u.is_demo, u.created_at, u.last_seen, u.city,
      (SELECT COUNT(*) FROM listings l WHERE l.user_id = u.id) AS listings,
      (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'user' AND r.target_id = u.id) AS reports
    FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT 60`).all(...args);
  res.json({ items: rows.map((r) => ({ ...r, email: req.user.role === 'admin' ? r.email : undefined })) });
});

router.post('/users/:id/block', (req, res, next) => {
  try {
    const reason = cleanText((req.body || {}).reason, 300);
    if (reason.length < 3) throw bad('Укажите причину блокировки');
    blockUser(req.user, int(req.params.id), reason);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/users/:id/unblock', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw notFound();
    db.prepare("UPDATE users SET status = 'active', block_reason = NULL WHERE id = ? AND status = 'blocked'").run(id);
    db.prepare("UPDATE listings SET status = 'active', moderation_note = NULL WHERE user_id = ? AND status = 'removed' AND moderation_note = 'Аккаунт заблокирован'").run(id);
    log(req.user, 'user.unblock', 'user', id, '');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/users/:id/role', sec.requireAdmin, (req, res, next) => {
  try {
    const id = int(req.params.id);
    const role = String((req.body || {}).role);
    if (!['user', 'moderator'].includes(role)) throw bad('Допустимые роли: user, moderator. Администраторов назначают только через консоль сервера.');
    const u = db.prepare('SELECT role FROM users WHERE id = ?').get(id);
    if (!u) throw notFound();
    if (u.role === 'admin') throw forbidden('Роль администратора меняется только через консоль сервера');
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
    log(req.user, 'user.role', 'user', id, role);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Отзывы ---------- */
router.post('/reviews/:id/hide', (req, res, next) => {
  try {
    const hidden = (req.body || {}).hidden === false ? 0 : 1;
    const r = db.prepare('UPDATE reviews SET hidden = ? WHERE id = ?').run(hidden, int(req.params.id));
    if (!r.changes) throw notFound();
    log(req.user, hidden ? 'review.hide' : 'review.show', 'review', int(req.params.id), '');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Категории (только администратор) ---------- */
router.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT c.*, (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id OR l.subcategory_id = c.id) AS listings FROM categories c ORDER BY c.parent_id IS NOT NULL, c.sort, c.id').all();
  const attrs = db.prepare('SELECT * FROM category_attrs ORDER BY category_id, sort').all();
  res.json({ categories: rows.map((c) => ({ ...c, attrs: attrs.filter((a) => a.category_id === c.id).map((a) => ({ ...a, options: a.options ? JSON.parse(a.options) : null })) })) });
});

router.post('/categories', sec.requireAdmin, (req, res, next) => {
  try {
    const b = req.body || {};
    const name = cleanLine(b.name, 60);
    if (name.length < 2) throw bad('Введите название');
    const parent = int(b.parent_id) || null;
    if (parent && !db.prepare('SELECT 1 FROM categories WHERE id = ? AND parent_id IS NULL').get(parent)) throw bad('Родительская категория не найдена');
    let slug = parent ? `${db.prepare('SELECT slug FROM categories WHERE id = ?').get(parent).slug}--${slugify(name)}` : slugify(name);
    if (!slug) slug = `cat-${Date.now()}`;
    if (db.prepare('SELECT 1 FROM categories WHERE slug = ?').get(slug)) throw bad('Категория с таким названием уже есть');
    const sort = (db.prepare('SELECT COALESCE(MAX(sort),0)+1 n FROM categories WHERE parent_id IS ?').get(parent).n);
    const icon = parent ? db.prepare('SELECT icon FROM categories WHERE id = ?').get(parent).icon : (cleanLine(b.icon, 20) || 'box');
    const id = db.prepare('INSERT INTO categories(slug,parent_id,name,icon,sort,adult_only) VALUES (?,?,?,?,?,?)').run(slug, parent, name, icon, sort, b.adult_only ? 1 : 0).lastInsertRowid;
    cats.invalidate(); log(req.user, 'category.create', 'category', id, name);
    res.status(201).json({ id });
  } catch (e) { next(e); }
});

router.patch('/categories/:id', sec.requireAdmin, (req, res, next) => {
  try {
    const id = int(req.params.id);
    const c = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!c) throw notFound();
    const b = req.body || {};
    db.prepare('UPDATE categories SET name = ?, icon = ?, sort = ?, adult_only = ?, hidden = ? WHERE id = ?').run(
      cleanLine(b.name, 60) || c.name, cleanLine(b.icon, 20) || c.icon, b.sort !== undefined ? int(b.sort, c.sort) : c.sort,
      b.adult_only !== undefined ? +!!b.adult_only : c.adult_only, b.hidden !== undefined ? +!!b.hidden : c.hidden, id);
    if (!c.parent_id && b.adult_only !== undefined) db.prepare('UPDATE categories SET adult_only = ? WHERE parent_id = ?').run(+!!b.adult_only, id);
    cats.invalidate(); log(req.user, 'category.update', 'category', id, JSON.stringify(b).slice(0, 200));
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/categories/:id/attrs', sec.requireAdmin, (req, res, next) => {
  try {
    const id = int(req.params.id);
    const c = db.prepare('SELECT * FROM categories WHERE id = ? AND parent_id IS NULL').get(id);
    if (!c) throw bad('Характеристики задаются для основной категории');
    const b = req.body || {};
    const key = String(b.key || '').toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(key)) throw bad('Ключ: латиница, цифры и _ (2–30 символов)');
    const label = cleanLine(b.label, 60); if (!label) throw bad('Введите название характеристики');
    if (!['select', 'number', 'text', 'bool'].includes(b.type)) throw bad('Недопустимый тип');
    let options = null;
    if (b.type === 'select') { options = (Array.isArray(b.options) ? b.options : String(b.options || '').split(',')).map((x) => cleanLine(x, 60)).filter(Boolean).slice(0, 60); if (options.length < 2) throw bad('Для списка нужно минимум два варианта'); }
    const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 n FROM category_attrs WHERE category_id = ?').get(id).n;
    db.prepare(`INSERT INTO category_attrs(category_id,key,label,type,options,unit,filterable,required,sort) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(category_id,key) DO UPDATE SET label = excluded.label, type = excluded.type, options = excluded.options, unit = excluded.unit, filterable = excluded.filterable, required = excluded.required`)
      .run(id, key, label, b.type, options ? JSON.stringify(options) : null, cleanLine(b.unit, 10) || null, b.filterable === false ? 0 : 1, b.required ? 1 : 0, sort);
    cats.invalidate(); log(req.user, 'category.attr', 'category', id, key);
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

router.delete('/categories/:id/attrs/:key', sec.requireAdmin, (req, res) => {
  db.prepare('DELETE FROM category_attrs WHERE category_id = ? AND key = ?').run(int(req.params.id), String(req.params.key));
  cats.invalidate(); log(req.user, 'category.attr_delete', 'category', int(req.params.id), req.params.key);
  res.json({ ok: true });
});

/* ---------- Системные уведомления ---------- */
router.get('/announcements', (req, res) => {
  res.json({ items: db.prepare('SELECT a.*, u.username FROM announcements a LEFT JOIN users u ON u.id = a.author_id ORDER BY a.created_at DESC LIMIT 50').all() });
});

router.post('/announcements', sec.requireAdmin, (req, res, next) => {
  try {
    const b = req.body || {};
    const title = cleanLine(b.title, 100); const body = cleanText(b.body, 600);
    if (title.length < 3 || body.length < 3) throw bad('Заполните заголовок и текст');
    const id = db.prepare('INSERT INTO announcements(title,body,author_id,active,created_at) VALUES (?,?,?,1,?)').run(title, body, req.user.id, now()).lastInsertRowid;
    let sent = 0;
    if (b.push) {
      const users = db.prepare("SELECT id FROM users WHERE status = 'active' AND is_demo = 0").all();
      for (const u of users) { notify(u.id, { type: 'system', title, body, data: { announcement_id: id } }); sent++; }
    }
    log(req.user, 'announcement.create', 'announcement', id, title);
    res.status(201).json({ id, pushed: sent });
  } catch (e) { next(e); }
});

router.patch('/announcements/:id', sec.requireAdmin, (req, res) => {
  const active = (req.body || {}).active === false ? 0 : 1;
  db.prepare('UPDATE announcements SET active = ? WHERE id = ?').run(active, int(req.params.id));
  log(req.user, active ? 'announcement.show' : 'announcement.hide', 'announcement', int(req.params.id), '');
  res.json({ ok: true });
});

/* ---------- Поддержка ---------- */
router.get('/tickets', (req, res) => {
  const status = ['open', 'answered', 'closed'].includes(req.query.status) ? req.query.status : 'open';
  const rows = db.prepare(`SELECT t.*, u.username, u.display_name FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.status = ? ORDER BY t.updated_at DESC LIMIT 100`).all(status);
  res.json({ items: rows.map((t) => ({ id: t.id, subject: t.subject, status: t.status, deal_id: t.deal_id, created_at: t.created_at, updated_at: t.updated_at, user: { id: t.user_id, username: t.username, name: t.display_name } })) });
});

router.get('/tickets/:id', (req, res, next) => {
  try {
    const t = db.prepare('SELECT t.*, u.username FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?').get(int(req.params.id));
    if (!t) throw notFound();
    const msgs = db.prepare('SELECT id, is_staff, body, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id').all(t.id);
    const deal = t.deal_id ? db.prepare('SELECT d.*, l.title FROM deals d JOIN listings l ON l.id = d.listing_id WHERE d.id = ?').get(t.deal_id) : null;
    res.json({ ticket: t, messages: msgs, deal });
  } catch (e) { next(e); }
});

router.post('/tickets/:id/reply', (req, res, next) => {
  try {
    const t = db.prepare('SELECT * FROM tickets WHERE id = ?').get(int(req.params.id));
    if (!t) throw notFound();
    const b = req.body || {};
    const body = cleanText(b.body, 3000);
    if (body) {
      db.prepare('INSERT INTO ticket_messages(ticket_id,author_id,is_staff,body,created_at) VALUES (?,?,1,?,?)').run(t.id, req.user.id, body, now());
      notify(t.user_id, { type: 'support_reply', title: 'Ответ поддержки', body: body.slice(0, 140), data: { ticket_id: t.id } });
    }
    const status = b.close ? 'closed' : body ? 'answered' : t.status;
    db.prepare('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?').run(status, now(), t.id);
    log(req.user, b.close ? 'ticket.close' : 'ticket.reply', 'ticket', t.id, '');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- Журнал ---------- */
router.get('/log', (req, res) => {
  const limit = clamp(int(req.query.limit, 50) || 50, 1, 200); const offset = Math.max(0, int(req.query.offset, 0) || 0);
  const rows = db.prepare('SELECT a.*, u.username FROM admin_log a LEFT JOIN users u ON u.id = a.admin_id ORDER BY a.id DESC LIMIT ? OFFSET ?').all(limit, offset);
  res.json({ items: rows.map((r) => ({ id: r.id, admin: r.username || '—', action: r.action, target_type: r.target_type, target_id: r.target_id, details: r.details, created_at: r.created_at })), total: db.prepare('SELECT COUNT(*) n FROM admin_log').get().n });
});

module.exports = { router };
