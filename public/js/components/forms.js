/* Поля форм: подпись, ошибка, подсказка, пароль с показом, переключатель */
import { h, icon } from '../core/dom.js';

export function field({ label, hint, input, extra = null, name }) {
  const err = h('div', { class: 'err', role: 'alert' });
  const root = h('div', { class: 'field', 'data-name': name || '' }, label ? h('label', null, label, extra) : null, input, err, hint ? h('div', { class: 'hint' }, hint) : null);
  root.setError = (msg) => { root.classList.toggle('error', !!msg); err.textContent = msg || ''; };
  const clearOnInput = () => root.setError('');
  input.addEventListener('input', clearOnInput);
  return root;
}

export function textInput(o = {}) {
  return h('input', { class: 'input', type: o.type || 'text', name: o.name, placeholder: o.placeholder || '', autocomplete: o.autocomplete || 'off', maxlength: o.maxlength, inputmode: o.inputmode, value: o.value ?? '', required: o.required, enterkeyhint: o.enterkeyhint, autocapitalize: o.autocapitalize || 'off', spellcheck: o.spellcheck ?? false });
}

export function passwordInput(o = {}) {
  const input = h('input', { class: 'input', type: 'password', name: o.name || 'password', placeholder: o.placeholder || '', autocomplete: o.autocomplete || 'current-password', maxlength: 128, style: { paddingRight: '46px' } });
  const tgl = h('button', { class: 'clear', type: 'button', 'aria-label': 'Показать пароль', on: { click: () => { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; tgl.replaceChildren(icon(show ? 'eye-off' : 'eye', 20)); tgl.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль'); } } }, icon('eye', 20));
  const wrap = h('div', { class: 'input-wrap' }, input, tgl);
  wrap.input = input;
  return wrap;
}

export function switchRow({ label, sub, on = false, onChange, disabled = false }) {
  const sw = h('button', { class: ['switch', on && 'on'], type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, disabled, on: { click: async () => {
    const next = !sw.classList.contains('on'); sw.classList.toggle('on', next); sw.setAttribute('aria-checked', String(next));
    if (onChange) { try { const ok = await onChange(next); if (ok === false) { sw.classList.toggle('on', !next); sw.setAttribute('aria-checked', String(!next)); } } catch { sw.classList.toggle('on', !next); sw.setAttribute('aria-checked', String(!next)); } }
  } } });
  const row = h('div', { class: 'switch-row' }, h('div', { class: 'grow' }, h('div', { class: 'fw-5' }, label), sub ? h('div', { class: 't-small t-muted' }, sub) : null), sw);
  row.sw = sw; return row;
}

export function checkbox({ label, checked = false, onChange }) {
  const box = h('input', { type: 'checkbox', class: 'cb', checked, on: { change: () => onChange && onChange(box.checked) } });
  const row = h('label', { class: 'cb-row' }, box, h('span', { class: 'cb-box' }, icon('check', 14)), h('span', { class: 'grow' }, label));
  row.box = box; return row;
}

export function segmented(options, value, onChange) {
  const root = h('div', { class: 'segmented', role: 'tablist' }, options.map(([v, l]) => h('button', { type: 'button', class: v === value && 'on', role: 'tab', 'aria-selected': String(v === value), on: { click: () => { root.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', options[i][0] === v); b.setAttribute('aria-selected', String(options[i][0] === v)); }); onChange(v); } } }, l)));
  return root;
}

/** Применяет ошибки валидации сервера (details: {поле: сообщение}) к полям */
export function applyErrors(fields, err) {
  const d = err && err.details; let first = null;
  if (d && typeof d === 'object') for (const [k, msg] of Object.entries(d)) { const f = fields[k]; if (f && f.setError) { f.setError(msg); first = first || f; } }
  if (first) { const i = first.querySelector('input,textarea,button'); i && i.focus && i.focus({ preventScroll: false }); }
  return !!first;
}
