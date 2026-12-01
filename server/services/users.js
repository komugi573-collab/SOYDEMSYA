'use strict';
const { db, now } = require('../db');
const { parseJSON } = require('../util');

const DEFAULT_PRIVACY = { show_city: true, show_last_seen: true, show_phone: false, allow_messages: true };

/**
 * Статистика пользователей: рейтинг считается ТОЛЬКО по отзывам к завершённым сделкам.
 * Защита от накрутки: каждый автор отзывов считается один раз (берётся его средняя оценка),
 * отзыв возможен лишь после подтверждения сделки обеими сторонами.
 */
function statsFor(ids) {
  const out = new Map();
  if (!ids.length) return out;
  const ph = ids.map(() => '?').join(',');
  const ratings = db.prepare(`
    SELECT target_id, AVG(a) AS avg, COUNT(*) AS authors FROM (
      SELECT target_id, author_id, AVG(rating) AS a FROM reviews
      WHERE target_id IN (${ph}) AND hidden = 0 GROUP BY target_id, author_id
    ) GROUP BY target_id`).all(...ids);
  const counts = db.prepare(`SELECT target_id, COUNT(*) AS n FROM reviews WHERE target_id IN (${ph}) AND hidden = 0 GROUP BY target_id`).all(...ids);
  const deals = db.prepare(`
    SELECT uid, COUNT(*) AS n FROM (
      SELECT seller_id AS uid FROM deals WHERE status='completed' AND seller_id IN (${ph})
      UNION ALL
      SELECT buyer_id AS uid FROM deals WHERE status='completed' AND buyer_id IN (${ph})
    ) GROUP BY uid`).all(...ids, ...ids);
  const created = db.prepare(`SELECT id, created_at FROM users WHERE id IN (${ph})`).all(...ids);
  const rMap = new Map(ratings.map((r) => [r.target_id, r]));
  const cMap = new Map(counts.map((r) => [r.target_id, r.n]));
  const dMap = new Map(deals.map((r) => [r.uid, r.n]));
  for (const u of created) {
    const r = rMap.get(u.id);
    const reviews = cMap.get(u.id) || 0;
    const dealsN = dMap.get(u.id) || 0;
    const rating = r ? Math.round(r.avg * 10) / 10 : null;
    const ageDays = (now() - u.created_at) / 86400;
    // Значок «Надёжный продавец»: реальные завершённые сделки, ≥3 разных автора, высокий рейтинг, возраст ≥ 14 дней
    const trusted = dealsN >= 5 && !!r && r.authors >= 3 && r.avg >= 4.5 && ageDays >= 14;
    out.set(u.id, { rating, reviews, deals: dealsN, trusted });
  }
  return out;
}

function publicUser(u, stats, { self = false } = {}) {
  if (!u) return null;
  const privacy = { ...DEFAULT_PRIVACY, ...parseJSON(u.privacy, {}) };
  const s = stats || { rating: null, reviews: 0, deals: 0, trusted: false };
  const base = {
    id: u.id,
    username: u.username,
    name: u.display_name,
    avatar: u.avatar || null,
    bio: u.bio || '',
    city: privacy.show_city || self ? u.city : null,
    created_at: u.created_at,
    last_seen: privacy.show_last_seen || self ? u.last_seen : null,
    rating: s.rating, reviews: s.reviews, deals: s.deals, trusted: s.trusted,
    is_demo: !!u.is_demo,
    role: ['admin', 'moderator'].includes(u.role) ? u.role : undefined,
  };
  if (u.status === 'deleted') { base.name = 'Аккаунт удалён'; base.avatar = null; base.bio = ''; base.deleted = true; }
  if (self) {
    base.email = u.email;
    base.phone = u.phone || null;
    base.birth_year = u.birth_year;
    base.privacy = privacy;
    base.settings = parseJSON(u.settings, {});
    base.role = u.role;
  } else if (privacy.show_phone && u.phone) {
    base.phone = u.phone; // телефон виден только по согласию владельца
  }
  return base;
}

function usersByIds(ids) {
  const uniq = [...new Set(ids.filter(Boolean))];
  const map = new Map();
  if (!uniq.length) return map;
  const rows = db.prepare(`SELECT * FROM users WHERE id IN (${uniq.map(() => '?').join(',')})`).all(...uniq);
  const stats = statsFor(uniq);
  for (const u of rows) map.set(u.id, publicUser(u, stats.get(u.id)));
  return map;
}

function isBlockedBetween(a, b) {
  return !!db.prepare('SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)').get(a, b, b, a);
}

function userAge(u) {
  if (!u || !u.birth_year) return null;
  return new Date().getFullYear() - u.birth_year;
}

module.exports = { statsFor, publicUser, usersByIds, isBlockedBetween, userAge, DEFAULT_PRIVACY };
