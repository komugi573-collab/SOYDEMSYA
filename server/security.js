'use strict';
const crypto = require('crypto');
const { promisify } = require('util');
const config = require('./config');
const { db, now } = require('./db');
const { HttpError, unauthorized, forbidden } = require('./util');

const scrypt = promisify(crypto.scrypt);

/* ------------------------------------------------------------------ */
/* Пароли                                                              */
/* ------------------------------------------------------------------ */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  try {
    const [alg, N, r, p, saltB64, hashB64] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const actual = await scrypt(password, salt, expected.length, { N: +N, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
    return crypto.timingSafeEqual(actual, expected);
  } catch { return false; }
}

const COMMON = new Set(['password', 'password1', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'qwertyuiop', '11111111', 'iloveyou', 'admin123', 'пароль123', 'йцукенгш', '87654321', 'abc12345', 'zaq12wsx', 'q1w2e3r4']);

function checkPasswordPolicy(password, email = '', username = '') {
  if (typeof password !== 'string') return 'Введите пароль';
  if (password.length < 8) return 'Пароль должен быть не короче 8 символов';
  if (password.length > 128) return 'Пароль слишком длинный';
  if (!/[A-Za-zА-Яа-яЁё]/.test(password) || !/\d/.test(password)) return 'Пароль должен содержать буквы и цифры';
  if (COMMON.has(password.toLowerCase())) return 'Этот пароль слишком простой';
  const low = password.toLowerCase();
  if (email && low.includes(String(email).split('@')[0].toLowerCase()) && String(email).split('@')[0].length > 3) return 'Пароль не должен содержать ваш email';
  if (username && username.length > 3 && low.includes(username.toLowerCase())) return 'Пароль не должен содержать ваше имя пользователя';
  return null;
}

/* ------------------------------------------------------------------ */
/* Сессии                                                              */
/* ------------------------------------------------------------------ */
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function createSession(userId, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  const t = now();
  db.prepare('INSERT INTO sessions(user_id, token_hash, created_at, expires_at, user_agent, ip) VALUES (?,?,?,?,?,?)')
    .run(userId, sha256(token), t, t + config.session.ttlDays * 86400, String(req.headers['user-agent'] || '').slice(0, 250), req.ip);
  return token;
}

function setSessionCookie(res, token) {
  res.cookie(config.session.cookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd && /^https:/.test(config.publicUrl),
    maxAge: config.session.ttlDays * 86400 * 1000,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(config.session.cookie, { path: '/' });
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && /^Bearer /i.test(auth)) return { token: auth.slice(7).trim(), via: 'bearer' };
  const c = parseCookies(req.headers.cookie || '')[config.session.cookie];
  if (c) return { token: c, via: 'cookie' };
  return { token: null, via: null };
}

const selUser = db.prepare(`SELECT u.*, s.id AS session_id FROM sessions s JOIN users u ON u.id = s.user_id
  WHERE s.token_hash = ? AND s.expires_at > ?`);
const touchUser = db.prepare('UPDATE users SET last_seen = ? WHERE id = ?');

/** Возвращает пользователя по запросу (cookie или Bearer) либо null */
function userFromToken(token) {
  if (!token) return null;
  const u = selUser.get(sha256(token), now());
  if (!u || u.status !== 'active') return null;
  return u;
}

function authMiddleware(req, res, next) {
  const { token, via } = extractToken(req);
  req.authVia = via;
  req.user = userFromToken(token);
  if (req.user && now() - req.user.last_seen > 60) touchUser.run(now(), req.user.id);
  next();
}

const requireAuth = (req, res, next) => (req.user ? next() : next(unauthorized()));
const requireStaff = (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (!['admin', 'moderator'].includes(req.user.role)) return next(forbidden('Доступно только администрации'));
  return next();
};
const requireAdmin = (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'admin') return next(forbidden('Требуются права администратора'));
  return next();
};

/** Защита от CSRF для cookie-авторизации: Origin/Referer должны совпадать с хостом */
function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.authVia === 'bearer') return next();
  const origin = req.headers.origin || (req.headers.referer ? safeOrigin(req.headers.referer) : null);
  if (!origin) return next(); // не браузерный клиент (curl/нативный): cookie без Origin не уйдёт кросс-сайтово
  const host = req.headers.host;
  let ok = false;
  try {
    const o = new URL(origin);
    ok = o.host === host || (config.publicUrl && o.origin === config.publicUrl);
  } catch { ok = false; }
  if (!ok) return next(new HttpError(403, 'Запрос отклонён (проверка источника)', 'csrf'));
  return next();
}
function safeOrigin(u) { try { return new URL(u).origin; } catch { return null; } }

/* ------------------------------------------------------------------ */
/* Ограничение частоты запросов                                        */
/* ------------------------------------------------------------------ */
const buckets = new Map();

function rateLimit({ name, windowSec, max, key = (req) => req.ip, message = 'Слишком много запросов. Попробуйте позже.' }) {
  return (req, res, next) => {
    const k = `${name}:${key(req)}`;
    const t = Date.now();
    let b = buckets.get(k);
    if (!b || t - b.start > windowSec * 1000) { b = { start: t, count: 0 }; buckets.set(k, b); }
    b.count++;
    const remaining = Math.max(0, max - b.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    if (b.count > max) {
      const retry = Math.ceil((b.start + windowSec * 1000 - t) / 1000);
      res.setHeader('Retry-After', String(retry));
      return next(new HttpError(429, message, 'rate_limited'));
    }
    return next();
  };
}
setInterval(() => {
  const t = Date.now();
  for (const [k, b] of buckets) if (t - b.start > 3600 * 1000) buckets.delete(k);
}, 5 * 60 * 1000).unref();

/** Для WebSocket и внутренней логики: проверка без middleware */
function hit(name, key, windowSec, max) {
  const k = `${name}:${key}`; const t = Date.now();
  let b = buckets.get(k);
  if (!b || t - b.start > windowSec * 1000) { b = { start: t, count: 0 }; buckets.set(k, b); }
  b.count++;
  return b.count <= max;
}

/* ------------------------------------------------------------------ */
/* Анализ текста: ссылки, мошенничество, запрещённые товары           */
/* ------------------------------------------------------------------ */
const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ru|com|net|org|info|xyz|top|club|online|site|click|link|cc|tk|ml|ga|cf|gq|su|рф)(?:\/[^\s<>"']*)?)/gi;
const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'clck.ru', 'cutt.ly', 'is.gd', 'vk.cc', 'ow.ly', 'rebrand.ly', 'shorturl.at', 'tiny.cc'];
const RISKY_TLDS = ['xyz', 'top', 'click', 'link', 'tk', 'ml', 'ga', 'cf', 'gq', 'cc', 'club', 'online', 'site'];
const SCAM_PHRASES = [
  /предоплат[аыуе]/i, /оплат[аитеу]\s+по\s+ссылк/i, /перейд(?:и|ите)\s+по\s+ссылк/i, /код\s+из\s+(?:смс|sms|сообщени)/i,
  /номер\s+(?:вашей\s+)?карты/i, /cvv|cvc/i, /безопасн(?:ая|ую)\s+сделк[ауи]\s+(?:через|по)\s+ссылк/i,
  /перевед(?:и|ите)\s+(?:на|мне)\s+карт/i, /скину\s+(?:ссылку|фото\s+чека)/i, /напишите\s+в\s+(?:telegram|телеграм|whatsapp|ватсап|вайбер|viber)/i,
  /(?:в\s+)?(?:telegram|телеграм)\s*@/i, /доставка\s+через\s+(?:курьер|сервис).*ссылк/i, /страхов(?:ка|ой)\s+взнос/i,
];
const PROHIBITED = [
  /наркотик|мефедрон|героин|кокаин|амфетамин|спайс|закладк[иа]\s+(?:веществ|клад)|гашиш|марихуан/i,
  /огнестрельн|боевое\s+оружие|пистолет\s+(?:макаров|тт|глок)|автомат\s+калашников|патроны\s+(?:к|для)\s+(?:оружия|ак|пм)|травматическ/i,
  /взрывчат|тротил|порох\s+дымный|граната\b/i,
  /поддельн|фальшив|подделк[аи]\s+документ|паспорт\s+(?:купить|без)|водительск\w+\s+права\s+без|справк[аи]\s+без\s+(?:визита|осмотра)|диплом\s+без/i,
  /обнал|кардинг|дроп\b|слив\s+баз/i,
  /сигарет|табак|кальян\w*\s+табак|вейп|электронн\w+\s+сигарет|снюс|никотин/i,
  /алкогол|самогон|водка\b|коньяк\b|виски\b|пиво\s+(?:разливное|оптом)/i,
  /интим(?:\s|-)?услуг|эскорт|проститу|порно/i,
  /рецептурн|антибиотик\w*\s+без\s+рецепта|донор\w*\s+орган|кровь\s+донор/i,
  /живой\s+товар|редкие\s+животные\s+красная\s+книга|слоновая\s+кость|рог\s+носорога/i,
];

function analyzeText(text) {
  const t = String(text || '');
  const reasons = [];
  const links = [];
  let m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(t))) {
    const raw = m[1];
    let host = raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();
    links.push({ url: raw, host });
    if (SHORTENERS.includes(host)) reasons.push('сокращённая ссылка');
    const tld = host.split('.').pop();
    if (RISKY_TLDS.includes(tld)) reasons.push('подозрительный домен');
    if (/xn--/.test(host) || /[а-яё]/i.test(host) && /[a-z]/i.test(host)) reasons.push('домен с похожими символами');
    if (/(?:avito|авито|sber|сбер|tinkoff|тинькофф|vtb|gosuslugi|госуслуг|cdek|сдэк|boxberry|pochta)/i.test(host)) reasons.push('ссылка имитирует известный сервис');
  }
  for (const re of SCAM_PHRASES) if (re.test(t)) { reasons.push('признаки мошенничества'); break; }
  const unique = [...new Set(reasons)];
  return { links, suspicious: unique.length > 0, reasons: unique, hasLinks: links.length > 0 };
}

function checkProhibited(text) {
  const t = String(text || '');
  for (const re of PROHIBITED) {
    const m = t.match(re);
    if (m) return m[0];
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Проверка файлов по сигнатурам (не доверяем MIME от клиента)         */
/* ------------------------------------------------------------------ */
function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.slice(4, 8).toString('ascii') === 'ftyp' && /hei|mif1|avif/.test(buf.slice(8, 12).toString('ascii'))) return 'heif';
  return null;
}

module.exports = {
  hashPassword, verifyPassword, checkPasswordPolicy,
  createSession, setSessionCookie, clearSessionCookie, userFromToken, extractToken, parseCookies, sha256,
  authMiddleware, requireAuth, requireStaff, requireAdmin, csrfGuard,
  rateLimit, hit,
  analyzeText, checkProhibited, sniffImage,
};
