/* Сезонное оформление: Новый год (с 1 декабря по 14 января) — снег и гирлянда; осень — листья; весна — лепестки; лето — пылинки света.
   Отключается в настройках, в режиме энергосбережения, при «Анимации: выкл» и при prefers-reduced-motion. */
import { h } from '../core/dom.js';
import { bus } from '../core/store.js';
import { getSettings, currentSeason } from '../core/theme.js';

let canvas = null; let ctx = null; let raf = 0; let parts = []; let season = null; let garland = null; let running = false; let last = 0;
const BULBS = ['#ff5c7a', '#ffd166', '#5ad1ff', '#9dff7a', '#c79bff'];

function enabled() {
  const s = getSettings();
  const root = document.documentElement.dataset;
  return s.seasonal !== false && !s.power_saver && root.anim === 'full' && !document.hidden;
}

function mkGarland() {
  const n = Math.ceil(window.innerWidth / 38);
  const w = n * 38;
  let d = `M0 2 `; let bulbs = '';
  for (let i = 0; i < n; i++) { const x = i * 38; d += `Q${x + 19} 16 ${x + 38} 2 `; }
  for (let i = 0; i < n; i++) {
    const x = i * 38 + 19; const c = BULBS[i % BULBS.length];
    bulbs += `<g class="bulb" style="animation-delay:${(i % 5) * 0.45}s"><rect x="${x - 2}" y="9" width="4" height="4" fill="#2a2f3a"/><ellipse cx="${x}" cy="16" rx="3.6" ry="4.6" fill="${c}"/></g>`;
  }
  const el = h('div', { class: 'garland', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 ${w} 22" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#2a2f3a" stroke-width="1.6"/>${bulbs}</svg>`;
  return el;
}

function spawn(initial) {
  const W = canvas.width; const H = canvas.height; const k = window.devicePixelRatio || 1;
  const p = { x: Math.random() * W, y: initial ? Math.random() * H : -20 * k, r: 0, vx: 0, vy: 0, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.04, ph: Math.random() * 6.28, o: 0.3 + Math.random() * 0.45 };
  if (season === 'newyear') { p.r = (1.2 + Math.random() * 2.6) * k; p.vy = (0.35 + p.r / k * 0.28) * k; p.vx = (Math.random() - 0.5) * 0.3 * k; }
  else if (season === 'autumn') { p.r = (5 + Math.random() * 5) * k; p.vy = (0.5 + Math.random() * 0.7) * k; p.vx = (0.2 + Math.random() * 0.4) * k; p.c = ['#e0782b', '#c9562a', '#d9a23a', '#a8452a'][Math.floor(Math.random() * 4)]; }
  else if (season === 'spring' || season === 'spring8') { p.r = (3 + Math.random() * 3) * k; p.vy = (0.4 + Math.random() * 0.5) * k; p.vx = (0.15 + Math.random() * 0.3) * k; p.c = ['#ffb7d1', '#ffd6e5', '#ffffff'][Math.floor(Math.random() * 3)]; }
  else { p.r = (1.5 + Math.random() * 2) * k; p.vy = -(0.1 + Math.random() * 0.2) * k; p.vx = (Math.random() - 0.5) * 0.2 * k; p.y = initial ? p.y : H + 10 * k; p.c = '#ffe9a8'; p.o = 0.25 + Math.random() * 0.35; }
  return p;
}

function frame(t) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(2.5, (t - last) / 16.7 || 1); last = t;
  const W = canvas.width; const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const dark = document.documentElement.dataset.theme !== 'light';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.ph += 0.012 * dt; p.a += p.va * dt;
    p.x += (p.vx + Math.sin(p.ph) * 0.35 * (window.devicePixelRatio || 1)) * dt; p.y += p.vy * dt;
    if (p.y > H + 24 || p.y < -30 || p.x > W + 30 || p.x < -30) { parts[i] = spawn(false); if (season !== 'summer') parts[i].x = Math.random() * W; continue; }
    ctx.globalAlpha = p.o;
    if (season === 'newyear') { ctx.fillStyle = dark ? '#fff' : '#8fb4d8'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
    else if (season === 'summer') { ctx.fillStyle = dark ? p.c : '#f2c14e'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
    else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.283); ctx.fill(); ctx.restore(); }
  }
  ctx.globalAlpha = 1;
}

function resize() { if (!canvas) return; const k = window.devicePixelRatio || 1; canvas.width = Math.floor(window.innerWidth * k); canvas.height = Math.floor(window.innerHeight * k); }

function stop() { running = false; cancelAnimationFrame(raf); if (canvas) { canvas.remove(); canvas = null; ctx = null; } parts = []; if (garland) { garland.remove(); garland = null; } }

function start() {
  stop();
  season = currentSeason();
  if (!enabled()) return;
  canvas = h('canvas', { class: 'fx-canvas', 'aria-hidden': 'true' }); document.body.appendChild(canvas); ctx = canvas.getContext('2d'); resize();
  const small = window.innerWidth < 700;
  const n = season === 'newyear' ? (small ? 40 : 90) : season === 'summer' ? (small ? 14 : 28) : (small ? 12 : 24);
  parts = Array.from({ length: n }, () => spawn(true));
  if (season === 'newyear') { garland = mkGarland(); document.body.appendChild(garland); }
  running = true; last = performance.now(); raf = requestAnimationFrame(frame);
}

export function initFx() {
  start();
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (canvas) { resize(); if (garland) { garland.remove(); garland = mkGarland(); document.body.appendChild(garland); } } }, 200); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { running = false; cancelAnimationFrame(raf); } else if (canvas) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } else start(); });
  bus.on('settings', () => start());
  // смена сезона без перезагрузки (в полночь на 1 декабря и т. п.)
  setInterval(() => { if (currentSeason() !== season) start(); }, 3600 * 1000);
}
/** Для проверки/демо: принудительно задать сезон */
export function previewSeason(s) { season = s; const was = enabled(); if (!was) return; stop(); season = s; canvas = h('canvas', { class: 'fx-canvas' }); document.body.appendChild(canvas); ctx = canvas.getContext('2d'); resize(); parts = Array.from({ length: 60 }, () => spawn(true)); if (s === 'newyear') { garland = mkGarland(); document.body.appendChild(garland); } running = true; raf = requestAnimationFrame(frame); }
