/* Небольшие SVG-графики: история цены (ступенчатая линия) и полоса рыночного диапазона */
import { h, fmt } from '../core/dom.js';

const W = 320; const H = 150; const PL = 8; const PR = 8; const PT = 14; const PB = 24;

export function priceChart(points) {
  // points: [{ price, at }] по возрастанию времени
  const pts = points.filter((p) => p.price !== null && p.price !== undefined);
  if (pts.length < 1) return null;
  const now = Math.floor(Date.now() / 1000);
  const series = pts.map((p) => ({ x: p.at, y: p.price }));
  series.push({ x: Math.max(now, series[series.length - 1].x + 3600), y: series[series.length - 1].y });
  const minX = series[0].x; const maxX = series[series.length - 1].x;
  let minY = Math.min(...series.map((p) => p.y)); let maxY = Math.max(...series.map((p) => p.y));
  if (minY === maxY) { minY *= 0.9; maxY *= 1.1; if (minY === maxY) { minY = 0; maxY = 1; } }
  const pad = (maxY - minY) * 0.15; minY -= pad; maxY += pad;
  const sx = (x) => PL + ((x - minX) / Math.max(1, maxX - minX)) * (W - PL - PR);
  const sy = (y) => PT + (1 - (y - minY) / (maxY - minY)) * (H - PT - PB);
  let d = `M${sx(series[0].x).toFixed(1)},${sy(series[0].y).toFixed(1)}`;
  for (let i = 1; i < series.length; i++) d += ` H${sx(series[i].x).toFixed(1)} V${sy(series[i].y).toFixed(1)}`;
  const area = `${d} V${H - PB} H${sx(series[0].x).toFixed(1)} Z`;
  const gid = `g${Math.random().toString(36).slice(2, 7)}`;
  const last = series[series.length - 1];
  const dots = pts.map((p) => h('circle', { cx: sx(p.at).toFixed(1), cy: sy(p.price).toFixed(1), r: 3.4, class: 'pc-dot' }));
  const tip = h('div', { class: 'pc-tip', hidden: true });
  const svg = h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pc-svg', role: 'img', 'aria-label': `История цены: от ${fmt.money(pts[0].price)} до ${fmt.money(pts[pts.length - 1].price)}` },
    h('defs', null, h('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, h('stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '.28' }), h('stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0' }))),
    [0, 0.5, 1].map((t) => h('line', { x1: PL, x2: W - PR, y1: PT + t * (H - PT - PB), y2: PT + t * (H - PT - PB), class: 'pc-grid' })),
    h('path', { d: area, fill: `url(#${gid})` }), h('path', { d, class: 'pc-line' }), dots,
    h('text', { x: PL, y: H - 7, class: 'pc-lbl' }, fmt.dateShort(minX)),
    h('text', { x: W - PR, y: H - 7, class: 'pc-lbl', 'text-anchor': 'end' }, 'сейчас'),
    h('text', { x: W - PR, y: Math.max(11, sy(last.y) - 8), class: 'pc-val', 'text-anchor': 'end' }, fmt.money(last.y)));
  const wrap = h('div', { class: 'pc' }, svg, tip);
  dots.forEach((c, i) => {
    const show = () => { tip.hidden = false; tip.textContent = `${fmt.money(pts[i].price)} · ${fmt.date(pts[i].at)}`; tip.style.left = `${(parseFloat(c.getAttribute('cx')) / W) * 100}%`; tip.style.top = `${(parseFloat(c.getAttribute('cy')) / H) * 100}%`; };
    c.addEventListener('pointerenter', show); c.addEventListener('click', show); c.setAttribute('tabindex', '0'); c.addEventListener('focus', show);
    c.addEventListener('pointerleave', () => { tip.hidden = true; });
  });
  return wrap;
}

/** Полоса рыночного диапазона: low..high, медиана и цена объявления */
export function marketBar({ low, high, median, price }) {
  const min = Math.min(low, price ?? low); const max = Math.max(high, price ?? high);
  const span = Math.max(1, max - min); const pct = (v) => `${(((v - min) / span) * 100).toFixed(1)}%`;
  return h('div', { class: 'mbar' },
    h('div', { class: 'mbar-track' },
      h('i', { class: 'mbar-range', style: { left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` } }),
      h('i', { class: 'mbar-med', style: { left: pct(median) }, title: `Медиана ${fmt.money(median)}` }),
      price !== null && price !== undefined ? h('i', { class: 'mbar-me', style: { left: pct(price) }, title: `Эта цена ${fmt.money(price)}` }) : null),
    h('div', { class: 'mbar-lbl' }, h('span', null, fmt.money(low)), h('span', null, `медиана ${fmt.money(median)}`), h('span', null, fmt.money(high))));
}

/** Столбики по дням (для статистики продавца): values=[{label,v}] */
export function barChart(values, { height = 110 } = {}) {
  const max = Math.max(1, ...values.map((v) => v.v));
  return h('div', { class: 'bars', style: { height: `${height}px` } }, values.map((v) => h('div', { class: 'bar', title: `${v.label}: ${v.v}` },
    h('i', { style: { height: `${Math.max(3, (v.v / max) * 100)}%` } }), h('span', null, v.label))));
}
