/* Полноэкранный просмотр фото: свайп, щипок/двойной тап для зума, перетаскивание, клавиши, закрытие по «Назад» */
import { h, icon, clear } from '../core/dom.js';
import { router } from '../core/router.js';

export function openGallery(photos, start = 0, { title = '' } = {}) {
  if (!photos || !photos.length) return;
  let idx = Math.min(Math.max(0, start), photos.length - 1);
  let scale = 1; let tx = 0; let ty = 0;
  const pointers = new Map(); let pinch0 = 0; let scale0 = 1; let panStart = null; let swipe = null; let lastTap = 0;

  const img = h('img', { class: 'gal-img', alt: title, draggable: false });
  const stage = h('div', { class: 'gal-stage' }, img);
  const counter = h('div', { class: 'gal-count' });
  const thumbs = h('div', { class: 'gal-thumbs' });
  const root = h('div', { class: 'gal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Просмотр фотографий' },
    h('div', { class: 'gal-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Закрыть', on: { click: () => ov.close() } }, icon('close', 24)), counter),
    stage,
    photos.length > 1 ? h('button', { class: 'gal-nav prev', 'aria-label': 'Предыдущее', on: { click: () => go(-1) } }, icon('back', 26)) : null,
    photos.length > 1 ? h('button', { class: 'gal-nav next', 'aria-label': 'Следующее', on: { click: () => go(1) } }, icon('back', 26)) : null,
    photos.length > 1 ? thumbs : null);

  const apply = () => { img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`; root.classList.toggle('zoomed', scale > 1.02); };
  const reset = () => { scale = 1; tx = 0; ty = 0; img.style.transition = 'transform .25s ease'; apply(); setTimeout(() => { img.style.transition = ''; }, 260); };
  function show(i, dir = 0) {
    idx = (i + photos.length) % photos.length; scale = 1; tx = 0; ty = 0; apply();
    img.classList.remove('in-l', 'in-r'); void img.offsetWidth; if (dir) img.classList.add(dir > 0 ? 'in-r' : 'in-l');
    img.style.background = photos[idx].color || '#111';
    img.src = photos[idx].url; counter.textContent = `${idx + 1} / ${photos.length}`;
    [...thumbs.children].forEach((t, k) => t.classList.toggle('on', k === idx));
    const nx = photos[(idx + 1) % photos.length]; if (nx && photos.length > 1) { const pre = new Image(); pre.src = nx.url; }
  }
  function go(d) { show(idx + d, d); }
  photos.forEach((p, i) => thumbs.appendChild(h('button', { class: 'gal-th', 'aria-label': `Фото ${i + 1}`, on: { click: () => show(i, i > idx ? 1 : -1) } }, h('img', { src: p.thumb || p.url, alt: '', draggable: false }))));

  const clampPan = () => { const r = stage.getBoundingClientRect(); const mx = (r.width * (scale - 1)) / 2; const my = (r.height * (scale - 1)) / 2; tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); };
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); scale0 = scale; swipe = null; panStart = null; }
    else if (pointers.size === 1) {
      if (scale > 1) panStart = { x: e.clientX, y: e.clientY, tx, ty }; else swipe = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: Date.now() };
      const now = Date.now(); if (now - lastTap < 280) { if (scale > 1) reset(); else { scale = 2.4; const r = stage.getBoundingClientRect(); tx = (r.width / 2 - e.clientX) * 1.4; ty = (r.height / 2 - e.clientY) * 1.4; clampPan(); img.style.transition = 'transform .25s ease'; apply(); setTimeout(() => { img.style.transition = ''; }, 260); } lastTap = 0; } else lastTap = now;
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); scale = Math.min(5, Math.max(1, scale0 * (d / pinch0))); clampPan(); apply(); }
    else if (panStart) { tx = panStart.tx + (e.clientX - panStart.x); ty = panStart.ty + (e.clientY - panStart.y); clampPan(); apply(); }
    else if (swipe) { swipe.dx = e.clientX - swipe.x; swipe.dy = e.clientY - swipe.y; if (Math.abs(swipe.dx) > Math.abs(swipe.dy)) { img.style.transform = `translate3d(${swipe.dx}px,0,0)`; } else { img.style.transform = `translate3d(0,${swipe.dy}px,0)`; root.style.setProperty('--fade', String(Math.max(0.3, 1 - Math.abs(swipe.dy) / 400))); } }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (swipe && pointers.size === 0) {
      const { dx, dy } = swipe; swipe = null; root.style.removeProperty('--fade');
      if (Math.abs(dy) > 110 && Math.abs(dy) > Math.abs(dx)) { ov.close(); return; }
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) && photos.length > 1) { go(dx < 0 ? 1 : -1); return; }
      apply();
    }
    if (pointers.size === 0) { panStart = null; if (scale < 1.05) reset(); }
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); scale = Math.min(5, Math.max(1, scale * (e.deltaY < 0 ? 1.15 : 0.87))); if (scale === 1) { tx = 0; ty = 0; } clampPan(); apply(); }, { passive: false });
  const onKey = (e) => { if (e.key === 'Escape') ov.close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
  document.addEventListener('keydown', onKey);

  document.body.appendChild(root); document.documentElement.classList.add('lock');
  const ov = router.pushOverlay(() => {
    document.removeEventListener('keydown', onKey); root.classList.add('closing');
    setTimeout(() => { root.remove(); if (!document.querySelector('.sheet')) document.documentElement.classList.remove('lock'); }, 200);
  });
  show(idx);
  return ov;
}

/** Горизонтальная карусель с точками (для страницы объявления). Возвращает элемент */
export function carousel(photos, { onOpen, alt = '' } = {}) {
  const track = h('div', { class: 'car-track' });
  const dots = h('div', { class: 'car-dots' });
  const counter = h('div', { class: 'car-count' });
  let i = 0;
  photos.forEach((p, k) => {
    const im = h('img', { alt: `${alt} — фото ${k + 1}`, decoding: 'async', draggable: false, loading: k === 0 ? 'eager' : 'lazy', src: p.url, style: { background: p.color || 'var(--surface-2)' } });
    track.appendChild(h('button', { class: 'car-slide', type: 'button', 'aria-label': 'Открыть фото', on: { click: () => onOpen && onOpen(k) } }, im));
    dots.appendChild(h('i'));
  });
  const upd = () => { [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); counter.textContent = `${i + 1} / ${photos.length}`; };
  track.addEventListener('scroll', () => { const n = Math.round(track.scrollLeft / track.clientWidth); if (n !== i) { i = n; upd(); } }, { passive: true });
  const root = h('div', { class: 'carousel' }, track, photos.length > 1 ? dots : null, photos.length > 1 ? counter : null,
    photos.length > 1 ? h('button', { class: 'gal-nav prev', 'aria-label': 'Предыдущее', on: { click: () => track.scrollTo({ left: (i - 1) * track.clientWidth, behavior: 'smooth' }) } }, icon('back', 22)) : null,
    photos.length > 1 ? h('button', { class: 'gal-nav next', 'aria-label': 'Следующее', on: { click: () => track.scrollTo({ left: (i + 1) * track.clientWidth, behavior: 'smooth' }) } }, icon('back', 22)) : null);
  upd(); root.goto = (k) => track.scrollTo({ left: k * track.clientWidth }); return root;
}
