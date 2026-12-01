'use strict';
const { db, now } = require('../db');
const { sendToUser } = require('../realtime');

/**
 * Создаёт уведомление и сразу отправляет его пользователю по WebSocket.
 * Учитывает настройки пользователя (категории уведомлений можно отключить).
 */
function notify(userId, { type, title, body = '', data = {} }) {
  const u = db.prepare('SELECT settings FROM users WHERE id = ? AND status = ?').get(userId, 'active');
  if (!u) return null;
  let s = {};
  try { s = JSON.parse(u.settings || '{}'); } catch { /* ignore */ }
  const prefs = s.notify || {};
  const group = groupOf(type);
  if (group && prefs[group] === false) return null;
  const id = db.prepare('INSERT INTO notifications(user_id,type,title,body,data,read,created_at) VALUES (?,?,?,?,?,0,?)')
    .run(userId, type, title, body, JSON.stringify(data), now()).lastInsertRowid;
  const n = { id, type, title, body, data, read: 0, created_at: now() };
  sendToUser(userId, 'notification', n);
  return n;
}

function groupOf(type) {
  if (type.startsWith('message')) return 'messages';
  if (type.startsWith('offer') || type.startsWith('deal')) return 'deals';
  if (type.startsWith('price') || type.startsWith('fav')) return 'favorites';
  if (type.startsWith('seller') || type.startsWith('search')) return 'subscriptions';
  return null; // системные нельзя отключить
}

module.exports = { notify };
