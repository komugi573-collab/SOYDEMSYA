'use strict';
const express = require('express');
const multer = require('multer');
const config = require('../config');
const { db, now } = require('../db');
const sec = require('../security');
const { bad, unauthorized, forbidden, cleanLine, cleanText, int, parseJSON, clamp } = require('../util');
const { findCity } = require('../cities');
const { publicUser, statsFor, DEFAULT_PRIVACY } = require('../services/users');
const { processImage, removeFiles } = require('../services/images');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024, files: 1 } });

const THEMES = ['dark', 'amoled', 'light', 'graphite', 'ocean', 'emerald', 'violet', 'system'];
const SETTINGS_DEFAULT = { theme: 'dark', text_size: 'm', animations: 'full', power_saver: false, seasonal: true, notify: { messages: true, deals: true, favorites: true, subscriptions: true } };

function sanitizeSettings(input, current) {
  const s = { ...SETTINGS_DEFAULT, ...current };
  if (!input || typeof input !== 'object') return s;
  if (THEMES.includes(input.theme)) s.theme = input.theme;
  if (['s', 'm', 'l', 'xl'].includes(input.text_size)) s.text_size = input.text_size;
  if (['full', 'reduced', 'off'].includes(input.animations)) s.animations = input.animations;
  if (typeof input.power_saver === 'boolean') s.power_saver = input.power_saver;
  if (typeof input.seasonal === 'boolean') s.seasonal = input.seasonal;
  if (input.notify && typeof input.notify === 'object') {
    s.notify = { ...SETTINGS_DEFAULT.notify, ...(current && current.notify) };
    for (const k of Object.keys(SETTINGS_DEFAULT.notify)) if (typeof input.notify[k] === 'boolean') s.notify[k] = input.notify[k];
  }
  return s;
}

function meView(u) {
  const stats = statsFor([u.id]).get(u.id);
  const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0').get(u.id).n;
  const unreadMsgs = unreadMessages(u.id);
  return { ...publicUser(u, stats, { self: true }), unread_notifications: unread, unread_messages: unreadMsgs };
}

function unreadMessages(uid) {
  return db.prepare(`SELECT COUNT(*) n FROM messages m JOIN conversations c ON c.id = m.conv_id
    WHERE m.deleted_at IS NULL AND m.sender_id != ? AND m.type != 'system'
      AND ((c.buyer_id = ? AND m.id > c.buyer_read_id) OR (c.seller_id = ? AND m.id > c.seller_read_id))`).get(uid, uid, uid).n;
}

const regLimit = sec.rateLimit({ name: 'register', windowSec: 3600, max: 10, message: 'Слишком много регистраций с вашего адреса. Попробуйте позже.' });
const loginLimit = sec.rateLimit({ name: 'login', windowSec: 900, max: 30, message: 'Слишком много попыток входа. Подождите 15 минут.' });

router.post('/register', regLimit, async (req, res, next) => {
  try {
    const b = req.body || {};
    const email = cleanLine(b.email, 120).toLowerCase();
    const username = cleanLine(b.username, 24);
    const name = cleanLine(b.name, 40);
    const errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Введите корректный email';
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) errors.username = 'Логин: 3–24 символа, латиница, цифры, _ . -';
    if (name.length < 2) errors.name = 'Введите имя (от 2 символов)';
    const year = int(b.birth_year);
    const curYear = new Date().getFullYear();
    if (!year || year < 1900 || year > curYear) errors.birth_year = 'Укажите год рождения';
    else if (curYear - year < 14) errors.birth_year = 'Регистрация доступна с 14 лет';
    const pwErr = sec.checkPasswordPolicy(b.password, email, username);
    if (pwErr) errors.password = pwErr;
    const city = findCity(b.city) || findCity('Москва');
    if (b.accept !== true) errors.accept = 'Необходимо принять правила сервиса';
    if (Object.keys(errors).length) { const e = bad('Проверьте введённые данные', 'validation'); e.status = 422; e.details = errors; throw e; }
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) { const e = bad('Этот email уже зарегистрирован', 'validation'); e.status = 422; e.details = { email: 'Этот email уже зарегистрирован' }; throw e; }
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) { const e = bad('Этот логин занят', 'validation'); e.status = 422; e.details = { username: 'Этот логин занят' }; throw e; }
    const hash = await sec.hashPassword(b.password);
    const t = now();
    const id = db.prepare(`INSERT INTO users(email,username,display_name,password_hash,city,birth_year,privacy,settings,created_at,last_seen)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(email, username, name, hash, city.name, year, JSON.stringify(DEFAULT_PRIVACY), JSON.stringify(SETTINGS_DEFAULT), t, t).lastInsertRowid;
    const token = sec.createSession(id, req);
    sec.setSessionCookie(res, token);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.status(201).json({ user: meView(u), token: b.device ? token : undefined });
  } catch (e) { next(e); }
});

router.post('/login', loginLimit, async (req, res, next) => {
  try {
    const b = req.body || {};
    const login = cleanLine(b.login, 120).toLowerCase();
    const u = db.prepare('SELECT * FROM users WHERE (email = ? OR username = ?) AND status != ?').get(login, login, 'deleted');
    const fail = () => { const e = unauthorized('Неверный логин или пароль'); e.code = 'bad_credentials'; return e; };
    if (!u) { await sec.verifyPassword(String(b.password || ''), 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='); throw fail(); }
    if (u.locked_until && u.locked_until > now()) {
      const e = new (require('../util').HttpError)(429, `Вход временно заблокирован. Повторите через ${Math.ceil((u.locked_until - now()) / 60)} мин.`, 'locked');
      throw e;
    }
    const ok = await sec.verifyPassword(String(b.password || ''), u.password_hash);
    if (!ok) {
      const fails = u.failed_logins + 1;
      if (fails >= 6) db.prepare('UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ?').run(now() + 900, u.id);
      else db.prepare('UPDATE users SET failed_logins = ? WHERE id = ?').run(fails, u.id);
      throw fail();
    }
    if (u.status === 'blocked') throw forbidden(`Аккаунт заблокирован${u.block_reason ? `: ${u.block_reason}` : ''}. Обратитесь в поддержку.`);
    db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_seen = ? WHERE id = ?').run(now(), u.id);
    const token = sec.createSession(u.id, req);
    sec.setSessionCookie(res, token);
    res.json({ user: meView(u), token: b.device ? token : undefined });
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => {
  const { token } = sec.extractToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sec.sha256(token));
  sec.clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: meView(req.user) });
});

router.use(sec.requireAuth);

router.patch('/me', (req, res, next) => {
  try {
    const b = req.body || {};
    const u = req.user;
    const upd = {};
    if (b.name !== undefined) { const n = cleanLine(b.name, 40); if (n.length < 2) throw bad('Имя — от 2 символов'); upd.display_name = n; }
    if (b.bio !== undefined) upd.bio = cleanText(b.bio, 500);
    if (b.city !== undefined) { const c = findCity(b.city); if (!c) throw bad('Выберите город из списка'); upd.city = c.name; }
    if (b.phone !== undefined) {
      const p = String(b.phone || '').replace(/[^\d+]/g, '');
      if (p && !/^\+?\d{10,15}$/.test(p)) throw bad('Некорректный номер телефона');
      upd.phone = p || null;
    }
    if (b.privacy && typeof b.privacy === 'object') {
      const cur = { ...DEFAULT_PRIVACY, ...parseJSON(u.privacy, {}) };
      for (const k of Object.keys(DEFAULT_PRIVACY)) if (typeof b.privacy[k] === 'boolean') cur[k] = b.privacy[k];
      upd.privacy = JSON.stringify(cur);
    }
    if (b.settings) upd.settings = JSON.stringify(sanitizeSettings(b.settings, parseJSON(u.settings, {})));
    const keys = Object.keys(upd);
    if (keys.length) db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(',')} WHERE id = ?`).run(...keys.map((k) => upd[k]), u.id);
    res.json({ user: meView(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
  } catch (e) { next(e); }
});

router.post('/me/avatar', sec.rateLimit({ name: 'avatar', windowSec: 600, max: 10 }), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw bad('Файл не получен');
    const img = await processImage(req.file.buffer, 'avatar');
    const old = db.prepare('SELECT avatar FROM users WHERE id = ?').get(req.user.id).avatar;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(`/uploads/${img.thumb.replace('_t.webp', '.webp')}`, req.user.id);
    if (old) { const rel = old.replace('/uploads/', ''); removeFiles(rel, rel.replace('.webp', '_t.webp')); }
    res.json({ user: meView(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
  } catch (e) { next(e); }
});

router.delete('/me/avatar', (req, res) => {
  const old = db.prepare('SELECT avatar FROM users WHERE id = ?').get(req.user.id).avatar;
  db.prepare('UPDATE users SET avatar = NULL WHERE id = ?').run(req.user.id);
  if (old) { const rel = old.replace('/uploads/', ''); removeFiles(rel, rel.replace('.webp', '_t.webp')); }
  res.json({ user: meView(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

router.post('/me/password', sec.rateLimit({ name: 'pw', windowSec: 900, max: 10 }), async (req, res, next) => {
  try {
    const b = req.body || {};
    const ok = await sec.verifyPassword(String(b.current || ''), req.user.password_hash);
    if (!ok) throw bad('Текущий пароль указан неверно', 'bad_password');
    const err = sec.checkPasswordPolicy(b.next, req.user.email, req.user.username);
    if (err) throw bad(err, 'weak_password');
    const hash = await sec.hashPassword(b.next);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    // завершаем все остальные сессии
    const { token } = sec.extractToken(req);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(req.user.id, sec.sha256(token || ''));
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get('/me/sessions', (req, res) => {
  const { token } = sec.extractToken(req);
  const cur = sec.sha256(token || '');
  const rows = db.prepare('SELECT id, token_hash, created_at, user_agent, ip FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC').all(req.user.id, now());
  res.json({ sessions: rows.map((r) => ({ id: r.id, created_at: r.created_at, user_agent: r.user_agent, ip: r.ip, current: r.token_hash === cur })) });
});

router.delete('/me/sessions/:id', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(int(req.params.id), req.user.id);
  res.json({ ok: true });
});

router.post('/me/sessions/logout-others', (req, res) => {
  const { token } = sec.extractToken(req);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(req.user.id, sec.sha256(token || ''));
  res.json({ ok: true });
});

router.post('/me/delete', sec.rateLimit({ name: 'delacc', windowSec: 3600, max: 5 }), async (req, res, next) => {
  try {
    const ok = await sec.verifyPassword(String((req.body || {}).password || ''), req.user.password_hash);
    if (!ok) throw bad('Пароль указан неверно', 'bad_password');
    if (req.user.role === 'admin') throw forbidden('Аккаунт администратора нельзя удалить из приложения');
    const open = db.prepare("SELECT COUNT(*) n FROM deals WHERE (buyer_id = ? OR seller_id = ?) AND status IN ('agreed','reserved')").get(req.user.id, req.user.id).n;
    if (open) throw bad('Есть незавершённые сделки. Завершите или отмените их перед удалением аккаунта.', 'open_deals');
    const id = req.user.id;
    const tx = db.transaction(() => {
      const av = db.prepare('SELECT avatar FROM users WHERE id = ?').get(id).avatar;
      if (av) { const rel = av.replace('/uploads/', ''); removeFiles(rel, rel.replace('.webp', '_t.webp')); }
      db.prepare("UPDATE listings SET status = 'archived', updated_at = ? WHERE user_id = ? AND status NOT IN ('sold','removed')").run(now(), id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM favorites WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM follows WHERE follower_id = ? OR seller_id = ?').run(id, id);
      db.prepare('DELETE FROM saved_searches WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM search_history WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM notifications WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM drafts WHERE user_id = ?').run(id);
      db.prepare(`UPDATE users SET status = 'deleted', email = ?, username = ?, display_name = 'Аккаунт удалён', password_hash = '!', avatar = NULL, bio = '', phone = NULL WHERE id = ?`)
        .run(`deleted+${id}@invalid.local`, `deleted_${id}`, id);
    });
    tx();
    sec.clearSessionCookie(res);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = { router, meView, unreadMessages, THEMES };
