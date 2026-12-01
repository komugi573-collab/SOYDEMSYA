/* Помощники для работы с DOM. Все пользовательские строки попадают в DOM ТОЛЬКО через textContent / setAttribute. */
import { icon } from './icons.js';
export { icon };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * h('div', { class: 'x', on: { click: fn }, style: { color: 'red' }, dataset: { id: 1 } }, 'текст', child, [children])
 */
export function h(tag, props, ...children) {
  const el = tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'g' || tag === 'rect' || tag === 'line' || tag === 'polyline' || tag === 'text' || tag === 'defs' || tag === 'linearGradient' || tag === 'stop'
    ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class' || k === 'className') el.setAttribute('class', Array.isArray(v) ? v.filter(Boolean).join(' ') : v);
      else if (k === 'style') {
        if (typeof v === 'string') el.setAttribute('style', v);
        else for (const s in v) { if (s.startsWith('--')) el.style.setProperty(s, v[s]); else el.style[s] = v[s]; }
      } else if (k === 'dataset') { for (const d in v) el.dataset[d] = v[d]; }
      else if (k === 'on') { for (const ev in v) el.addEventListener(ev, v[ev], ev === 'scroll' || ev === 'touchstart' || ev === 'touchmove' ? { passive: true } : undefined); }
      else if (k === 'ref') v(el);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'indeterminate') el[k] = v;
      else if (k === 'text') el.textContent = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false || c === true) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function replace(el, ...children) { clear(el); append(el, children); return el; }
export const frag = (...c) => { const f = document.createDocumentFragment(); append(f, c); return f; };

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const raf = () => new Promise((r) => requestAnimationFrame(r));
export function debounce(fn, ms = 250) {
  let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.cancel = () => clearTimeout(t); d.flush = (...a) => { clearTimeout(t); fn(...a); }; return d;
}
export function throttle(fn, ms = 100) {
  let last = 0; let timer = null;
  return (...a) => {
    const now = Date.now(); const rest = ms - (now - last);
    if (rest <= 0) { last = now; fn(...a); } else if (!timer) { timer = setTimeout(() => { timer = null; last = Date.now(); fn(...a); }, rest); }
  };
}
export function rafThrottle(fn) { let q = false; return (...a) => { if (q) return; q = true; requestAnimationFrame(() => { q = false; fn(...a); }); }; }

/* ---------------- Форматирование ---------------- */
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_S = ['янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.'];
const pad2 = (n) => String(n).padStart(2, '0');

export const fmt = {
  num: (n) => NF.format(n),
  money: (n) => `${NF.format(n)} ₽`,
  signed: (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${NF.format(Math.abs(n))} ₽`,
  time: (ts) => { const d = new Date(ts * 1000); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; },
  date: (ts, withYear = false) => { const d = new Date(ts * 1000); return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear || d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`; },
  since: (ts) => { const d = new Date(ts * 1000); return `с ${MONTHS_S[d.getMonth()]} ${d.getFullYear()}`; },
  dateShort: (ts) => { const d = new Date(ts * 1000); return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`; },
  /** «5 мин назад», «Сегодня, 14:20», «Вчера», «12 ноября» */
  ago(ts) {
    const diff = Math.floor(Date.now() / 1000) - ts;
    if (diff < 45) return 'только что';
    if (diff < 3600) return `${Math.floor(diff / 60) || 1} мин. назад`;
    const d = new Date(ts * 1000); const n = new Date();
    const startToday = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() / 1000;
    if (ts >= startToday) return `Сегодня, ${fmt.time(ts)}`;
    if (ts >= startToday - 86400) return `Вчера, ${fmt.time(ts)}`;
    return fmt.date(ts);
  },
  /** Для списка диалогов: время сегодня, иначе дата */
  chatTime(ts) {
    const n = new Date(); const startToday = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() / 1000;
    if (ts >= startToday) return fmt.time(ts);
    if (ts >= startToday - 86400) return 'Вчера';
    if (ts >= startToday - 6 * 86400) return ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(ts * 1000).getDay()];
    return fmt.dateShort(ts);
  },
  dayLabel(ts) {
    const n = new Date(); const startToday = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() / 1000;
    if (ts >= startToday) return 'Сегодня';
    if (ts >= startToday - 86400) return 'Вчера';
    return fmt.date(ts);
  },
  lastSeen(ts) {
    if (!ts) return '';
    const diff = Math.floor(Date.now() / 1000) - ts;
    if (diff < 120) return 'в сети';
    if (diff < 3600) return `был(а) ${Math.floor(diff / 60)} мин. назад`;
    const n = new Date(); const startToday = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() / 1000;
    if (ts >= startToday) return `был(а) сегодня в ${fmt.time(ts)}`;
    if (ts >= startToday - 86400) return `был(а) вчера в ${fmt.time(ts)}`;
    return `был(а) ${fmt.date(ts)}`;
  },
  bytes: (b) => (b < 1024 ? `${b} Б` : b < 1048576 ? `${(b / 1024).toFixed(0)} КБ` : `${(b / 1048576).toFixed(1)} МБ`),
  percent: (n) => `${Math.round(n * 10) / 10}%`,
};

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100; const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
export const count = (n, one, few, many) => `${fmt.num(n)} ${plural(n, one, few, many)}`;

export const CONDITIONS = { new: 'Новое', like_new: 'Как новое', good: 'Хорошее', fair: 'Удовлетворительное', parts: 'На запчасти' };
export const PICKUPS = { meeting: 'Встреча', pickup: 'Самовывоз', courier: 'Курьер', post: 'Почта / ТК' };
export const STATUS_LABELS = { active: 'Активно', moderation: 'На модерации', reserved: 'Забронировано', sold: 'Продано', archived: 'Снято с публикации', draft: 'Черновик', rejected: 'Отклонено', removed: 'Удалено' };
export const STATUS_TONE = { active: 'success', moderation: 'warning', reserved: 'info', sold: '', archived: '', draft: '', rejected: 'danger', removed: 'danger' };

/** Строка цены объявления: «25 000 ₽», «Договорная», «Бесплатно», «Обмен» */
export function priceText(l) {
  if (l.price_type === 'free') return 'Бесплатно';
  if (l.price_type === 'exchange') return 'Обмен';
  if (l.price === null || l.price === undefined) return 'Договорная';
  if (l.price_type === 'negotiable' && !l.price) return 'Договорная';
  return fmt.money(l.price);
}
export function unitText(l) { return l.price_type === 'per_unit' && l.unit ? `за ${l.unit}` : ''; }

/* ---------------- Прочее ---------------- */
const AV_COLORS = ['#e5484d', '#e07a1f', '#c99a06', '#3d9a50', '#0e9d8f', '#2f7fe0', '#6a5ad6', '#b349b8', '#d6457f'];
export function avatar(user, size = 40, opts = {}) {
  const name = (user && (user.name || user.display_name)) || '?';
  const hash = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  const el = h('span', { class: 'avatar', style: { '--s': `${size}px`, background: user && user.avatar ? 'var(--surface-3)' : AV_COLORS[Math.abs(hash) % AV_COLORS.length] } });
  if (user && user.avatar) el.appendChild(h('img', { src: user.avatar, alt: '', loading: 'lazy', decoding: 'async' }));
  else el.textContent = name.trim().slice(0, 1).toUpperCase();
  if (opts.online) el.appendChild(h('i', { class: 'online' }));
  return el;
}

export function stars(rating, size = 14) {
  const full = Math.round(rating || 0);
  return h('span', { class: 'stars', title: rating ? String(rating) : 'Нет оценок' }, [1, 2, 3, 4, 5].map((i) => icon('star-fill', size, i <= full ? '' : 'off')));
}

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } }); document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch { /* ignore */ } ta.remove(); return Promise.resolve();
}

export function lsGet(key, def = null) { try { const v = localStorage.getItem(key); return v === null ? def : JSON.parse(v); } catch { return def; } }
export function lsSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* квота/приватный режим */ } }
export function lsDel(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

export function qs(params) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) { if (v === undefined || v === null || v === '' || v === false) continue; u.set(k, v === true ? '1' : String(v)); }
  const s = u.toString(); return s ? `?${s}` : '';
}
export const parseQS = (s) => Object.fromEntries(new URLSearchParams(s));

/** Пометка «ссылка» в тексте: возвращает массив узлов (текст + безопасные ссылки-кнопки). onLink(url) — обработчик клика */
const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ru|com|net|org|info|xyz|top|club|online|site|click|link|cc|su|рф)(?:\/[^\s<>"']*)?)/gi;
export function linkify(text, onLink) {
  const out = []; let last = 0; let m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const raw = m[1].replace(/[.,;:!?)]+$/, '');
    out.push(h('button', { class: 'ext-link', type: 'button', title: 'Внешняя ссылка', on: { click: (e) => { e.preventDefault(); e.stopPropagation(); onLink(raw); } } }, raw));
    last = m.index + raw.length; URL_RE.lastIndex = last;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/* Ленивая загрузка изображений: отдельный IntersectionObserver с запасом */
let imgObserver = null;
function getImgObserver() {
  if (imgObserver || !('IntersectionObserver' in window)) return imgObserver;
  imgObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const img = e.target; imgObserver.unobserve(img);
      const src = img.dataset.src; if (src) { img.src = src; delete img.dataset.src; }
    }
  }, { rootMargin: '600px 0px' });
  return imgObserver;
}
export function lazyImg(src, { alt = '', color = null, cls = '' } = {}) {
  const img = h('img', { class: cls, alt, decoding: 'async', draggable: false });
  img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
  img.addEventListener('error', () => { img.classList.add('loaded', 'broken'); img.style.visibility = 'hidden'; }, { once: true });
  if (color) img.style.background = color;
  const io = getImgObserver();
  if (io) { img.dataset.src = src; io.observe(img); } else img.src = src;
  return img;
}

export function uid() { return Math.random().toString(36).slice(2, 10); }
export function shuffle(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
export function haptic(ms = 8) { try { if (navigator.vibrate && document.documentElement.dataset.power !== '1') navigator.vibrate(ms); } catch { /* ignore */ } }
