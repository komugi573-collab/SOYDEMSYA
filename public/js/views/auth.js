/* Вход и регистрация */
import { h, icon } from '../core/dom.js';
import { logoMark } from '../core/icons.js';
import { api, DEVICE_MODE } from '../core/api.js';
import { router } from '../core/router.js';
import { field, textInput, passwordInput, checkbox, applyErrors } from '../components/forms.js';
import { pickCity, loadCities } from '../components/pickers.js';
import { toastErr, toastOk } from '../components/sheet.js';
import { store } from '../core/store.js';

function shell(title, sub, ...children) {
  const lm = h('span'); lm.innerHTML = logoMark(44);
  return h('div', { class: 'view no-nav auth-view' }, h('div', { class: 'auth-card' },
    h('button', { class: 'icon-btn auth-back', 'aria-label': 'Назад', on: { click: () => router.back('/') } }, icon('back', 22)),
    h('div', { class: 'auth-head' }, lm.firstChild, h('h1', null, title), h('p', null, sub)), ...children));
}
const nextUrl = (ctx) => { const n = ctx.query.next; return n && n.startsWith('/') && !n.startsWith('//') ? n : '/'; };

async function finish(ctx, r) {
  const fn = window.__app && window.__app.onAuthSuccess;
  if (fn) await fn(r.user, r.token);
  toastOk(`Здравствуйте, ${r.user.name}!`);
  router.navigate(nextUrl(ctx), { replace: true });
}

export function loginView(ctx) {
  if (store.user) { setTimeout(() => router.navigate(nextUrl(ctx), { replace: true }), 0); }
  const login = textInput({ name: 'login', autocomplete: 'username', placeholder: 'Email или логин', enterkeyhint: 'next' });
  const pw = passwordInput({ autocomplete: 'current-password', placeholder: 'Пароль' });
  const fLogin = field({ label: 'Email или логин', input: login, name: 'login' });
  const fPw = field({ label: 'Пароль', input: pw, name: 'password' });
  const globalErr = h('div', { class: 'alert danger', hidden: true });
  const btn = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Войти');
  const form = h('form', { class: 'col g12', novalidate: true, on: { submit: async (e) => {
    e.preventDefault(); globalErr.hidden = true; let bad = false;
    if (!login.value.trim()) { fLogin.setError('Введите email или логин'); bad = true; }
    if (!pw.input.value) { fPw.setError('Введите пароль'); bad = true; }
    if (bad) return;
    btn.disabled = true; btn.classList.add('loading');
    try { const r = await api.post('/auth/login', { login: login.value.trim(), password: pw.input.value, device: DEVICE_MODE }); await finish(ctx, r); }
    catch (err) { btn.disabled = false; btn.classList.remove('loading'); globalErr.hidden = false; globalErr.replaceChildren(icon('warning', 20), h('div', null, err.message)); pw.input.value = ''; pw.input.focus(); }
  } } }, fLogin, fPw, globalErr, btn);
  const el = shell('С возвращением', 'Войдите, чтобы писать продавцам, торговаться и сохранять объявления', form,
    h('div', { class: 'auth-alt' }, 'Нет аккаунта? ', h('a', { href: `/register${ctx.query.next ? `?next=${encodeURIComponent(ctx.query.next)}` : ''}`, 'data-replace': '1' }, 'Зарегистрироваться')),
    h('div', { class: 't-small t-muted', style: { textAlign: 'center', marginTop: '14px' } }, 'Забыли пароль? Напишите в ', h('a', { href: '/support', class: 't-accent' }, 'поддержку'), ' — мы поможем восстановить доступ.'));
  return { el, title: 'Вход', onShow: () => { if (window.matchMedia('(hover: hover)').matches) login.focus(); } };
}

export function registerView(ctx) {
  if (store.user) { setTimeout(() => router.navigate(nextUrl(ctx), { replace: true }), 0); }
  let city = null; loadCities().then((cs) => { city = cs.find((c) => c.name === (store.city || 'Москва')) || cs[0]; cityBtn.firstChild.textContent = city.name; }).catch(() => {});
  const name = textInput({ name: 'name', autocomplete: 'name', placeholder: 'Как вас зовут', maxlength: 40, autocapitalize: 'words' });
  const email = textInput({ name: 'email', type: 'email', autocomplete: 'email', placeholder: 'name@example.com', inputmode: 'email' });
  const username = textInput({ name: 'username', autocomplete: 'username', placeholder: 'Латиницей, 3–24 символа', maxlength: 24 });
  const year = textInput({ name: 'year', inputmode: 'numeric', placeholder: 'ГГГГ', maxlength: 4 });
  year.addEventListener('input', () => { year.value = year.value.replace(/\D/g, '').slice(0, 4); });
  const pw = passwordInput({ autocomplete: 'new-password', placeholder: 'Не короче 8 символов, буквы и цифры' });
  const cityBtn = h('button', { class: 'select-btn', type: 'button', on: { click: async () => { const r = await pickCity({ current: city && city.name, title: 'Ваш город' }); if (r && r !== 'all') { city = r; cityBtn.firstChild.textContent = r.name; } } } }, h('span', null, 'Москва'), icon('back', 16, 'rotm90'));
  const meter = h('div', { class: 'pw-meter' }, h('i'), h('i'), h('i'), h('i'));
  pw.input.addEventListener('input', () => { const v = pw.input.value; let s = 0; if (v.length >= 8) s++; if (/[A-Za-zА-Яа-я]/.test(v) && /\d/.test(v)) s++; if (v.length >= 12) s++; if (/[^A-Za-zА-Яа-я0-9]/.test(v) && v.length >= 10) s++; meter.dataset.s = String(s); });
  let accepted = false;
  const accept = checkbox({ label: h('span', null, 'Принимаю ', h('a', { href: '/rules', class: 't-accent', target: '_blank' }, 'правила сервиса'), ' и подтверждаю, что мне есть 14 лет'), onChange: (v) => { accepted = v; fAcc.setError(''); } });
  const F = {
    name: field({ label: 'Имя', input: name, name: 'name' }), email: field({ label: 'Email', input: email, name: 'email' }),
    username: field({ label: 'Логин', input: username, name: 'username', hint: 'Виден другим пользователям, например ivan_p' }),
    birth_year: field({ label: 'Год рождения', input: year, name: 'birth_year', hint: 'Нужен для ограничений 18+. Другим не показывается.' }),
    city: field({ label: 'Город', input: cityBtn, name: 'city' }), password: field({ label: 'Пароль', input: pw, name: 'password', hint: null }),
  };
  F.password.append(meter);
  const fAcc = h('div', { class: 'field' }, accept, h('div', { class: 'err' })); fAcc.setError = (m) => { fAcc.classList.toggle('error', !!m); fAcc.lastChild.textContent = m || ''; }; F.accept = fAcc;
  const globalErr = h('div', { class: 'alert danger', hidden: true });
  const btn = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Создать аккаунт');
  const form = h('form', { class: 'col g12', novalidate: true, on: { submit: async (e) => {
    e.preventDefault(); globalErr.hidden = true;
    const body = { name: name.value.trim(), email: email.value.trim(), username: username.value.trim(), birth_year: Number(year.value), password: pw.input.value, city: city ? city.name : 'Москва', accept: accepted, device: DEVICE_MODE };
    const errs = {};
    if (body.name.length < 2) errs.name = 'Введите имя (от 2 символов)';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) errs.email = 'Введите корректный email';
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(body.username)) errs.username = 'Логин: 3–24 символа, латиница, цифры, _ . -';
    if (!body.birth_year || body.birth_year < 1900 || body.birth_year > new Date().getFullYear()) errs.birth_year = 'Укажите год рождения';
    if (body.password.length < 8) errs.password = 'Пароль должен быть не короче 8 символов';
    if (!accepted) errs.accept = 'Необходимо принять правила';
    if (Object.keys(errs).length) { applyErrors(F, { details: errs }); return; }
    btn.disabled = true; btn.classList.add('loading');
    try { const r = await api.post('/auth/register', body); await finish(ctx, r); }
    catch (err) { btn.disabled = false; btn.classList.remove('loading'); if (!applyErrors(F, err)) { globalErr.hidden = false; globalErr.replaceChildren(icon('warning', 20), h('div', null, err.message)); } }
  } } }, F.name, F.email, F.username, h('div', { class: 'row g12' }, h('div', { class: 'grow' }, F.birth_year), h('div', { class: 'grow' }, F.city)), F.password, F.accept, globalErr, btn);
  const el = shell('Создать аккаунт', 'Бесплатно. Нужен только email — подтверждение по SMS не требуется', form,
    h('div', { class: 'auth-alt' }, 'Уже есть аккаунт? ', h('a', { href: `/login${ctx.query.next ? `?next=${encodeURIComponent(ctx.query.next)}` : ''}`, 'data-replace': '1' }, 'Войти')));
  return { el, title: 'Регистрация' };
}
