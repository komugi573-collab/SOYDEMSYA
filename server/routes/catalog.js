'use strict';
const express = require('express');
const { db, now } = require('../db');
const sec = require('../security');
const { getTree } = require('../categories');
const { CITIES, findCity } = require('../cities');
const L = require('../services/listings');
const { statsFor, publicUser } = require('../services/users');
const { cleanLine, int, notFound, parseJSON } = require('../util');

const router = express.Router();

router.get('/categories', (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ categories: getTree() });
});

router.get('/cities', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ cities: CITIES.map((c) => ({ name: c.name, region: c.region })) });
});

router.get('/home', (req, res) => {
  res.json(L.homeFeed(req.user, cleanLine(req.query.city, 80) || null, { noDemo: req.query.demo === '0' }));
});

router.get('/listings', (req, res) => {
  const p = { ...req.query };
  const q = cleanLine(p.q, 120);
  const result = L.search(p, req.user);
  // История поиска и статистика популярных запросов — только для осмысленных запросов с первой страницы
  if (q.length >= 2 && !(int(p.offset, 0) > 0)) {
    const low = q.toLowerCase();
    if (req.user) {
      db.prepare('INSERT INTO search_history(user_id,query,at) VALUES (?,?,?) ON CONFLICT(user_id,query) DO UPDATE SET at = excluded.at').run(req.user.id, low, now());
      db.prepare('DELETE FROM search_history WHERE user_id = ? AND id NOT IN (SELECT id FROM search_history WHERE user_id = ? ORDER BY at DESC LIMIT 30)').run(req.user.id, req.user.id);
    }
    if (result.total > 0 && sec.hit('searchlog', req.ip, 60, 30)) db.prepare('INSERT INTO search_log(query,at) VALUES (?,?)').run(low, now());
  }
  res.json(result);
});

router.get('/suggest', sec.rateLimit({ name: 'suggest', windowSec: 60, max: 120 }), (req, res) => {
  res.json({ suggestions: L.suggest(req.query.q || '', req.user) });
});

router.get('/popular-queries', (req, res) => {
  const rows = db.prepare('SELECT query, COUNT(*) n FROM search_log WHERE at > ? GROUP BY query HAVING n >= 1 ORDER BY n DESC, MAX(at) DESC LIMIT 10').all(now() - 14 * 86400);
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ queries: rows.map((r) => r.query) });
});

router.get('/listings/:id', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const d = L.detail(id, req.user);
    L.registerView(id, req.user, req.ip);
    res.json({ listing: d });
  } catch (e) { next(e); }
});

router.get('/listings/:id/similar', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    res.json({ items: L.similar(l, req.user) });
  } catch (e) { next(e); }
});

router.get('/listings/:id/price-history', (req, res, next) => {
  try {
    const l = L.loadListing(int(req.params.id));
    if (!l) throw notFound();
    res.json({ history: L.priceHistory(l.id), market: L.marketEstimate(l) });
  } catch (e) { next(e); }
});

/** Публичный профиль */
router.get('/users/:id', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw notFound('Пользователь не найден');
    const stats = statsFor([id]).get(id);
    const pub = publicUser(u, stats);
    const active = db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND status = 'active'").get(id).n;
    const sold = db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND status = 'sold'").get(id).n;
    const followers = db.prepare('SELECT COUNT(*) n FROM follows WHERE seller_id = ?').get(id).n;
    const following = req.user ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND seller_id = ?').get(req.user.id, id) : false;
    const blocked = req.user ? !!db.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?').get(req.user.id, id) : false;
    const dist = db.prepare('SELECT rating, COUNT(*) n FROM reviews WHERE target_id = ? AND hidden = 0 GROUP BY rating').all(id);
    res.json({ user: { ...pub, active_listings: active, sold_listings: sold, followers, following, blocked, rating_distribution: Object.fromEntries(dist.map((d) => [d.rating, d.n])) } });
  } catch (e) { next(e); }
});

router.get('/users/:id/listings', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const status = req.query.status === 'sold' ? 'sold' : 'active';
    const rows = db.prepare('SELECT * FROM listings WHERE user_id = ? AND status = ? ORDER BY COALESCE(published_at, created_at) DESC LIMIT 60').all(id, status);
    res.json({ items: L.hydrate(rows, req.user) });
  } catch (e) { next(e); }
});

router.get('/users/:id/reviews', (req, res, next) => {
  try {
    const id = int(req.params.id);
    const role = ['seller', 'buyer'].includes(req.query.role) ? req.query.role : null;
    const rows = db.prepare(`SELECT r.id, r.rating, r.text, r.reply, r.reply_at, r.created_at, r.role, r.deal_id, u.id AS author_id, u.display_name, u.avatar, l.title AS listing_title, l.id AS listing_id
      FROM reviews r JOIN users u ON u.id = r.author_id JOIN deals d ON d.id = r.deal_id JOIN listings l ON l.id = d.listing_id
      WHERE r.target_id = ? AND r.hidden = 0 ${role ? 'AND r.role = ?' : ''} ORDER BY r.created_at DESC LIMIT 100`).all(...(role ? [id, role] : [id]));
    res.json({ reviews: rows.map((r) => ({ id: r.id, rating: r.rating, text: r.text, reply: r.reply, reply_at: r.reply_at, created_at: r.created_at, role: r.role, listing: { id: r.listing_id, title: r.listing_title }, author: { id: r.author_id, name: r.display_name, avatar: r.avatar } })) });
  } catch (e) { next(e); }
});

/** Подборки, опубликованные пользователями */
router.get('/collections/:id', (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM collections WHERE id = ?').get(int(req.params.id));
    if (!c || (!c.is_public && (!req.user || req.user.id !== c.user_id))) throw notFound('Подборка не найдена');
    const rows = db.prepare("SELECT l.* FROM collection_items ci JOIN listings l ON l.id = ci.listing_id WHERE ci.collection_id = ? AND l.status IN ('active','reserved','sold') ORDER BY ci.added_at DESC").all(c.id);
    const owner = db.prepare('SELECT id, display_name, avatar FROM users WHERE id = ?').get(c.user_id);
    res.json({ collection: { id: c.id, title: c.title, description: c.description, is_public: !!c.is_public, owner: { id: owner.id, name: owner.display_name, avatar: owner.avatar } }, items: L.hydrate(rows, req.user) });
  } catch (e) { next(e); }
});

module.exports = { router };
