/* Шторки (мобильные) / модальные окна (десктоп), подтверждения, тосты. «Назад» закрывает верхний слой. */
import { h, icon, haptic } from '../core/dom.js';
import { router } from '../core/router.js';

/**
 * sheet({ title, body, footer, wide, onClose, dismissible })
 * body / footer — Node или функция (api) => Node. Возвращает { close(), el, body }.
 */
export function sheet(opts = {}) {
  const prevFocus = document.activeElement;
  let closed = false;
  const api = { close: () => ov.close(), el: null, body: null };
  const backdrop = h('div', { class: 'backdrop', on: { click: () => opts.dismissible !== false && api.close() } });
  const bodyEl = h('div', { class: 'sheet-body' });
  const head = opts.title !== null ? h('div', { class: 'sheet-head' },
    h('h3', null, opts.title || ''),
    opts.dismissible === false ? null : h('button', { class: 'icon-btn', 'aria-label': 'Закрыть', on: { click: () => api.close() } }, icon('close', 20))) : null;
  const grab = h('div', { class: 'grab' });
  const el = h('div', { class: ['sheet', opts.wide && 'wide', opts.cls], role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Окно' }, grab, head, bodyEl);
  const resolve = (x) => (typeof x === 'function' ? x(api) : x);
  const b = resolve(opts.body); if (b) bodyEl.append(b);
  if (opts.footer) { const f = resolve(opts.footer); if (f) el.appendChild(h('div', { class: 'sheet-foot' }, f)); }
  api.el = el; api.body = bodyEl;
  document.body.append(backdrop, el);
  document.documentElement.classList.add('lock');

  // жест: потянуть вниз за «ручку» / заголовок
  let sy = 0; let dy = 0; let drag = false;
  const down = (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; drag = true; sy = e.clientY; dy = 0; el.classList.add('dragging'); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  const move = (e) => { if (!drag) return; dy = Math.max(0, e.clientY - sy); el.style.transform = `translateY(${dy}px)`; };
  const up = () => { if (!drag) return; drag = false; el.classList.remove('dragging'); if (dy > 110) api.close(); else { el.style.transform = ''; } };
  [grab, head].forEach((t) => { if (!t) return; t.addEventListener('pointerdown', down); t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up); });

  const onKey = (e) => { if (e.key === 'Escape' && opts.dismissible !== false) { e.stopPropagation(); api.close(); } };
  document.addEventListener('keydown', onKey);

  const teardown = () => {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey);
    el.classList.add('closing'); backdrop.classList.add('closing');
    setTimeout(() => { el.remove(); backdrop.remove(); if (!document.querySelector('.sheet')) document.documentElement.classList.remove('lock'); }, 220);
    try { opts.onClose && opts.onClose(); } catch (e) { console.error(e); }
    try { prevFocus && prevFocus.focus && prevFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
  };
  const ov = router.pushOverlay(teardown);
  setTimeout(() => { const f = el.querySelector('[autofocus], input:not([type=hidden]), textarea'); if (f && opts.focus !== false && window.matchMedia('(hover: hover)').matches) f.focus({ preventScroll: true }); }, 340);
  return api;
}

/** Список действий-кнопок в шторке: items = [{ label, icon, danger, sub, selected, onClick }] */
export function menuSheet(title, items) {
  return sheet({
    title, body: (s) => h('div', null, items.filter(Boolean).map((it) => h('button', {
      class: ['menu-item', it.danger && 'danger', it.selected && 'sel'],
      on: { click: async () => { s.close(); await new Promise((r) => setTimeout(r, 240)); it.onClick && it.onClick(); } },
    }, it.icon ? icon(it.icon, 22) : null, h('span', { class: 'grow' }, it.label, it.sub ? h('div', { class: 's' }, it.sub) : null), it.selected ? icon('check', 20, 'check') : null))),
  });
}

/** Подтверждение. Возвращает Promise<boolean> */
export function confirmDialog({ title, text, ok = 'Подтвердить', cancel = 'Отмена', danger = false, body } = {}) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const s = sheet({
      title, onClose: () => fin(false),
      body: h('div', null, text ? h('p', { class: 't-body', style: { color: 'var(--text-2)' } }, text) : null, body || null),
      footer: [
        h('button', { class: 'btn outline grow', on: { click: () => s.close() } }, cancel),
        h('button', { class: ['btn grow', danger ? 'danger' : 'primary'], on: { click: () => { fin(true); s.close(); } } }, ok),
      ],
    });
  });
}

/** Окно с полем ввода. Возвращает Promise<string|null> */
export function promptDialog({ title, text, placeholder = '', value = '', ok = 'Готово', multiline = false, maxlength = 500, required = false } = {}) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const input = multiline ? h('textarea', { class: 'textarea', placeholder, maxlength, rows: 4, value }) : h('input', { class: 'input', placeholder, maxlength, value });
    const err = h('div', { class: 'err' });
    const field = h('div', { class: 'field' }, input, err);
    const submit = () => { const v = input.value.trim(); if (required && !v) { field.classList.add('error'); err.textContent = 'Заполните поле'; return; } fin(v); s.close(); };
    if (!multiline) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    const s = sheet({
      title, onClose: () => fin(null),
      body: h('div', null, text ? h('p', { class: 't-body mb8', style: { color: 'var(--text-2)' } }, text) : null, field),
      footer: [h('button', { class: 'btn outline grow', on: { click: () => s.close() } }, 'Отмена'), h('button', { class: 'btn primary grow', on: { click: submit } }, ok)],
    });
  });
}

/* ---------------- Тосты ---------------- */
let toastHost = null;
const ICONS = { success: 'check-c', error: 'warning', warning: 'warning', info: 'info', msg: 'chat' };
export function toast(text, { type = 'info', title = '', action = null, onAction = null, onClick = null, duration = 3800 } = {}) {
  if (!toastHost) { toastHost = h('div', { class: 'toasts', 'aria-live': 'polite', role: 'status' }); document.body.appendChild(toastHost); }
  while (toastHost.children.length >= 3) toastHost.firstChild.remove();
  let gone = false; let timer;
  const dismiss = () => { if (gone) return; gone = true; clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  const el = h('div', { class: ['toast', type], style: { '--d': `${duration}ms` }, on: { click: (e) => { if (e.target.closest('.t-act')) return; if (onClick) { onClick(); } dismiss(); } } },
    h('span', { class: 't-ico' }, icon(ICONS[type] || 'info', 17)),
    h('div', { class: 't-body' }, title ? h('div', { class: 't-title' }, title) : null, h('div', title ? { class: 't-text' } : { class: 't-title', style: { fontWeight: 550 } }, text)),
    action ? h('button', { class: 't-act', on: { click: () => { onAction && onAction(); dismiss(); } } }, action) : null,
    h('span', { class: 't-bar' }));
  // свайп вверх/в сторону — закрыть
  let sx = 0; let sy = 0;
  el.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  el.addEventListener('pointerup', (e) => { if (Math.abs(e.clientX - sx) > 50 || e.clientY - sy < -24) dismiss(); });
  toastHost.appendChild(el);
  if (type === 'error' || type === 'warning') haptic(14);
  timer = setTimeout(dismiss, duration);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => { timer = setTimeout(dismiss, 1800); });
  return dismiss;
}
export const toastOk = (t, o) => toast(t, { type: 'success', ...o });
export const toastErr = (e, o) => toast(typeof e === 'string' ? e : (e && e.message) || 'Не удалось выполнить действие', { type: 'error', duration: 5000, ...o });

/** Предупреждение при переходе по внешней ссылке */
export function externalLinkWarning(url) {
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  let host = ''; try { host = new URL(href).hostname; } catch { return; }
  sheet({
    title: 'Внешняя ссылка',
    body: h('div', null,
      h('div', { class: 'alert warning' }, icon('warning', 20), h('div', null, 'Вы покидаете «Сойдёмся». Не вводите пароли и данные карты на сторонних сайтах и не переходите по ссылкам от незнакомых людей — так действуют мошенники.')),
      h('div', { class: 'card', style: { marginTop: '12px', padding: '12px', wordBreak: 'break-all' } }, h('div', { class: 't-small t-muted' }, 'Адрес сайта'), h('div', { class: 'fw-5' }, host), h('div', { class: 't-small t-muted', style: { marginTop: '4px' } }, href))),
    footer: (s) => [h('button', { class: 'btn outline grow', on: { click: () => s.close() } }, 'Остаться'),
      h('a', { class: 'btn primary grow', href, target: '_blank', rel: 'noopener noreferrer nofollow', 'data-external': '1', on: { click: () => setTimeout(() => s.close(), 50) } }, 'Всё равно перейти')],
  });
}
