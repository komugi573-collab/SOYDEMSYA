'use strict';
const { WebSocketServer } = require('ws');
const { db, now } = require('./db');
const { extractToken, userFromToken, hit } = require('./security');

/** userId -> Set<WebSocket> */
const clients = new Map();
const handlers = {};

function sendToUser(userId, event, payload) {
  const set = clients.get(userId);
  if (!set) return 0;
  const msg = JSON.stringify({ e: event, d: payload });
  let n = 0;
  for (const ws of set) if (ws.readyState === 1) { ws.send(msg); n++; }
  return n;
}

function isOnline(userId) {
  const set = clients.get(userId);
  return !!set && set.size > 0;
}

function onlineCount() { return clients.size; }

/** Регистрация обработчиков входящих событий клиента (typing, read и т.д.) */
function on(event, fn) { handlers[event] = fn; }

function attach(server, { allowedOrigin } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    if (!req.url.startsWith('/ws')) { socket.destroy(); return; }
    // Проверка Origin: браузерные кросс-сайтовые подключения не допускаются
    const origin = req.headers.origin;
    if (origin && allowedOrigin && !allowedOrigin(origin, req.headers.host)) { socket.destroy(); return; }
    const { token } = extractToken(req);
    const url = new URL(req.url, 'http://x');
    const user = userFromToken(token || url.searchParams.get('token'));
    if (!user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.userId = user.id;
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const uid = ws.userId;
    if (!clients.has(uid)) clients.set(uid, new Set());
    clients.get(uid).add(ws);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.send(JSON.stringify({ e: 'hello', d: { t: now() } }));

    ws.on('message', (raw) => {
      if (!hit('ws', uid, 10, 60)) return; // не более 60 событий за 10 с
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg.e !== 'string') return;
      if (msg.e === 'ping') { ws.send('{"e":"pong"}'); return; }
      const h = handlers[msg.e];
      if (h) { try { h(uid, msg.d || {}); } catch (err) { /* не роняем сокет */ } }
    });

    ws.on('close', () => {
      const set = clients.get(uid);
      if (set) { set.delete(ws); if (!set.size) clients.delete(uid); }
      db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now(), uid);
    });
    ws.on('error', () => {});
  });

  // Пинг для обнаружения оборванных соединений
  const iv = setInterval(() => {
    for (const set of clients.values()) {
      for (const ws of set) {
        if (!ws.isAlive) { ws.terminate(); continue; }
        ws.isAlive = false;
        try { ws.ping(); } catch { /* ignore */ }
      }
    }
  }, 30000);
  iv.unref();
  wss.on('close', () => clearInterval(iv));
  return wss;
}

module.exports = { attach, sendToUser, isOnline, onlineCount, on };
