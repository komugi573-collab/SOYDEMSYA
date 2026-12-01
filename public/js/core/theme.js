/* Темы, размер текста, анимации, энергосбережение и сезонное оформление */
import { bus } from './store.js';
import { lsGet, lsSet } from './dom.js';

export const THEMES = [
  { id: 'dark', name: 'Глубокая тёмная', bg: '#0a0d13', surface: '#1a2130', accent: '#c6f432' },
  { id: 'amoled', name: 'AMOLED', bg: '#000000', surface: '#101217', accent: '#7cf5c3' },
  { id: 'light', name: 'Светлая', bg: '#f2f4f8', surface: '#ffffff', accent: '#3f7d00' },
  { id: 'graphite', name: 'Графитовая', bg: '#16171a', surface: '#292c32', accent: '#ff9b3d' },
  { id: 'ocean', name: 'Океаническая', bg: '#06121e', surface: '#122c47', accent: '#3cc3f7' },
  { id: 'emerald', name: 'Изумрудная', bg: '#07130e', surface: '#153027', accent: '#2fe3a0' },
  { id: 'violet', name: 'Фиолетовая', bg: '#0f0b1d', surface: '#231a44', accent: '#b39bff' },
  { id: 'system', name: 'Системная', bg: null, surface: null, accent: null },
];
const META = { dark: '#0a0d13', amoled: '#000000', light: '#f2f4f8', graphite: '#16171a', ocean: '#06121e', emerald: '#07130e', violet: '#0f0b1d' };

const DEFAULTS = { theme: 'dark', text_size: 'm', animations: 'full', power_saver: false, seasonal: true };
let current = { ...DEFAULTS, ...lsGet('settings', {}) };
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const mqMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

export const getSettings = () => ({ ...current });

function resolveTheme(t) { return t === 'system' ? (mq && mq.matches ? 'dark' : 'light') : t; }

export function applySettings(s, { animate = false } = {}) {
  current = { ...current, ...s };
  lsSet('settings', current);
  const root = document.documentElement;
  if (animate && current.animations !== 'off') { root.classList.add('theme-anim'); setTimeout(() => root.classList.remove('theme-anim'), 450); }
  const theme = resolveTheme(current.theme);
  root.dataset.theme = theme;
  root.dataset.text = current.text_size;
  const reduce = current.power_saver || (mqMotion && mqMotion.matches && current.animations === 'full');
  root.dataset.anim = current.animations === 'off' ? 'off' : current.animations === 'reduced' || reduce ? 'reduced' : 'full';
  root.dataset.power = current.power_saver ? '1' : '0';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', META[theme] || '#0a0d13');
  bus.emit('settings', current);
}

/** Мерж серверных настроек (после входа) с локальными */
export function mergeServerSettings(server) {
  if (!server || typeof server !== 'object') return;
  const s = {};
  for (const k of Object.keys(DEFAULTS)) if (server[k] !== undefined) s[k] = server[k];
  applySettings(s);
}

export function initTheme() {
  applySettings({});
  if (mq) mq.addEventListener('change', () => { if (current.theme === 'system') applySettings({}, { animate: true }); });
  if (mqMotion) mqMotion.addEventListener('change', () => applySettings({}));
}

/* ---------------- Сезоны ---------------- */
export function currentSeason(d = new Date()) {
  const m = d.getMonth(); const day = d.getDate();
  if (m === 11 || (m === 0 && day <= 14)) return 'newyear'; // с 1 декабря по 14 января
  if (m === 2 && day >= 1 && day <= 10) return 'spring8'; // женский день, небольшое оформление
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  return 'autumn'; // сентябрь–ноябрь
}
