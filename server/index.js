'use strict';
const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');

const config = require('./config');
const { db, now } = require('./db');
const sec = require('./security');
const realtime = require('./realtime');
const { seedCategories } = require('./categories');
const { removeFiles } = require('./services/images');
const L = require('./services/listings');

seedCategories();

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      mediaSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
}));
app.use(compression());

/* ---------- Статика ---------- */
const publicDir = path.join(config.root, 'public');
app.use('/uploads', (req, res, next) => {
  // чат-вложения не отдаются статикой: доступ только через авторизованный маршрут
  if (/^\/chat\//.test(req.path)) return res.status(404).end();
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  return next();
}, express.static(config.uploadDir, { index: false, dotfiles: 'ignore', fallthrough: false }));

app.use(express.static(publicDir, {
  index: false,
  maxAge: config.isProd ? '1h' : 0,
  setHeaders(res, p) {
    if (/\.(woff2?|svg|png|webp|jpg)$/.test(p)) res.set('Cache-Control', 'public, max-age=2592000');
    if (/sw\.js$|manifest\.webmanifest$/.test(p)) res.set('Cache-Control', 'no-cache');
  },
}));

/* ---------- API ---------- */
const api = express.Router();
api.use(express.json({ limit: '200kb' }));
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Мутации принимаются только как JSON/multipart: простые формы из чужих сайтов отсекаются
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const ct = req.headers['content-type'] || '';
    const hasBody = req.headers['content-length'] && req.headers['content-length'] !== '0';
    if (hasBody && !/^application\/json|^multipart\/form-data/i.test(ct)) return next(Object.assign(new Error('Неподдерживаемый тип содержимого'), { status: 415 }));
  }
  next();
});
api.use(sec.rateLimit({ name: 'api', windowSec: 60, max: 600 }));
api.use(sec.authMiddleware);
api.use(sec.csrfGuard);

api.get('/health', (req, res) => res.json({ ok: true, time: now() }));
api.use('/auth', require('./routes/auth').router);
api.use('/', require('./routes/catalog').router);
api.use('/', require('./routes/social').pub);
api.use('/', require('./routes/listings').router);
api.use('/', require('./routes/social').router);
if (fs.existsSync(path.join(__dirname, 'routes', 'chat.js'))) api.use('/', require('./routes/chat').router);
if (fs.existsSync(path.join(__dirname, 'routes', 'admin.js'))) api.use('/admin', require('./routes/admin').router);

api.use((req, res) => res.status(404).json({ error: { message: 'Метод не найден', code: 'not_found' } }));
app.use('/api', api);

app.get('/healthz', (req, res) => res.type('text').send('ok'));

/* ---------- SPA ---------- */
function sendIndex(file) {
  return (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(publicDir, file)); };
}
app.get(/^\/admin(\/.*)?$/, sendIndex('admin/index.html'));
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) return next();
  return sendIndex('index.html')(req, res);
});

/* ---------- Ошибки ---------- */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') err = Object.assign(new Error('Слишком большой запрос'), { status: 413, code: 'too_large' });
  if (err && err.code === 'LIMIT_FILE_SIZE') err = Object.assign(new Error('Файл слишком большой'), { status: 413, code: 'too_large' });
  if (err instanceof SyntaxError && err.status === 400) err = Object.assign(new Error('Некорректный JSON'), { status: 400, code: 'bad_json' });
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  res.status(status).json({ error: { message: status >= 500 ? 'Внутренняя ошибка сервера' : err.message, code: err.code || (status >= 500 ? 'server_error' : 'error'), details: err.details } });
});

/* ---------- Запуск ---------- */
const server = http.createServer(app);
realtime.attach(server, {
  allowedOrigin: (origin, host) => {
    try { const o = new URL(origin); return o.host === host || (config.publicUrl && o.origin === config.publicUrl); } catch { return false; }
  },
});
if (fs.existsSync(path.join(__dirname, 'chat-realtime.js'))) require('./chat-realtime');

/* ---------- Фоновые задачи ---------- */
function maintenance() {
  try {
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
    // осиротевшие загрузки старше 3 суток
    const stale = db.prepare('SELECT * FROM uploads WHERE created_at < ?').all(now() - 3 * 86400);
    for (const u of stale) {
      const used = db.prepare('SELECT 1 FROM drafts WHERE user_id = ? AND data LIKE ?').get(u.user_id, `%${u.file}%`);
      if (used && u.created_at > now() - 30 * 86400) continue;
      db.prepare('DELETE FROM uploads WHERE id = ?').run(u.id);
      removeFiles(u.file, u.thumb);
    }
    db.prepare('DELETE FROM search_log WHERE at < ?').run(now() - 60 * 86400);
    db.prepare('DELETE FROM view_log WHERE at < ?').run(now() - 120 * 86400);
    require('./services/deals').expireOffers && require('./services/deals').expireOffers();
  } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') console.error('maintenance', e); }
}
const mt = setInterval(maintenance, 60 * 1000); mt.unref();
setTimeout(maintenance, 3000).unref();

if (require.main === module) {
  server.listen(config.port, () => {
    L.vocabRebuild();
    console.log(`Торг запущен: http://localhost:${config.port}  (${config.env})`);
  });
  const stop = () => { server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}

module.exports = { app, server };
