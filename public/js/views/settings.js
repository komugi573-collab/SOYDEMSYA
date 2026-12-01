/* Настройки: 8 тем, текст, анимации, энергосбережение, уведомления, приватность, безопасность */
import { h, icon, fmt, avatar } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { THEMES, applySettings, getSettings, currentSeason } from '../core/theme.js';
import { router } from '../core/router.js';
import { topbar, sectionTitle } from '../components/common.js';
import { switchRow, segmented, field, passwordInput, applyErrors } from '../components/forms.js';
import { sheet, confirmDialog, toastOk, toastErr } from '../components/sheet.js';
import { previewSeason } from '../components/fx.js';

let saveTimer = null; let pending = {};
function persist(patch) {
  if (!store.user) return;
  pending = { ...pending, ...patch };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const body = pending; pending = {};
    try { const r = await api.patch('/auth/me', body); if (r.user) store.user = { ...store.user, ...r.user }; } catch (e) { toastErr(e); }
  }, 350);
}
function saveSettings(patch) { applySettings(patch, { animate: 'theme' in patch }); persist({ settings: { ...(store.user && store.user.settings), ...getSettings() } }); }

function themeSwatch(t, cur) {
  const sys = t.id === 'system';
  const b = h('button', { class: ['theme-sw', cur === t.id && 'on'], 'aria-label': t.name, 'aria-pressed': String(cur === t.id), style: sys ? {} : { '--sw-bg': t.bg, '--sw-sf': t.surface, '--sw-ac': t.accent }, on: { click: () => { saveSettings({ theme: t.id }); document.querySelectorAll('.theme-sw').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); } } },
    h('span', { class: ['sw-prev', sys && 'sys'] }, h('i', { class: 'sw-bar' }), h('i', { class: 'sw-card' }), h('i', { class: 'sw-dot' })), h('span', { class: 'sw-name' }, t.name));
  return b;
}

export default function settingsView(ctx) {
  const box = h('div', { class: 'container settings' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Настройки', backTo: '/profile' }), box);
  const S = getSettings(); const u = store.user;
  const priv = (u && u.privacy) || {}; const notify = ((u && u.settings && u.settings.notify) || {});
  const sw = (label, sub, on, fn) => switchRow({ label, sub, on, onChange: fn });
  const notifyKey = (k) => async (v) => { const cur = { ...((store.user.settings && store.user.settings.notify) || {}), [k]: v }; store.user.settings = { ...store.user.settings, notify: cur }; persist({ settings: { ...getSettings(), notify: cur } }); };
  const privKey = (k) => async (v) => { store.user.privacy = { ...store.user.privacy, [k]: v }; persist({ privacy: store.user.privacy }); };
  const group = (title, ...rows) => h('div', { class: 'mt16' }, h('div', { class: 'section-h' }, title), h('div', { class: 'card list pad-rows' }, rows));
  const nv = (k, d = true) => (notify[k] === undefined ? d : !!notify[k]);

  box.append(
    group('Тема оформления', h('div', { class: 'theme-grid' }, THEMES.map((t) => themeSwatch(t, S.theme)))),
    group('Внешний вид',
      h('div', { class: 'set-row' }, h('div', { class: 'fw-5' }, 'Размер текста'), segmented([['s', 'Мелкий'], ['m', 'Обычный'], ['l', 'Крупный'], ['xl', 'Очень крупный']], S.text_size, (v) => saveSettings({ text_size: v }))),
      h('div', { class: 'set-row' }, h('div', { class: 'fw-5' }, 'Анимации'), segmented([['full', 'Полные'], ['reduced', 'Сниженные'], ['off', 'Выкл']], S.animations, (v) => saveSettings({ animations: v }))),
      sw('Режим энергосбережения', 'Отключает тяжёлые эффекты, частицы и плавные переходы', S.power_saver, (v) => { saveSettings({ power_saver: v }); }),
      sw('Сезонное оформление', currentSeason() === 'newyear' ? 'Сейчас: новогодняя гирлянда и снежинки (с 1 декабря)' : 'Праздничные и сезонные украшения', S.seasonal !== false, (v) => { saveSettings({ seasonal: v }); })),
    u ? group('Уведомления',
      sw('Сообщения', 'Новые сообщения в чатах', nv('messages'), notifyKey('messages')), sw('Сделки и предложения цены', 'Предложения, контрпредложения, статусы сделок', nv('deals'), notifyKey('deals')),
      sw('Избранное', 'Снижение цены и продажа товаров из избранного', nv('favorites'), notifyKey('favorites')), sw('Подписки', 'Новые объявления продавцов, на которых вы подписаны', nv('subscriptions'), notifyKey('subscriptions'))) : null,
    u ? group('Приватность',
      sw('Показывать город', 'В профиле и объявлениях', priv.show_city !== false, privKey('show_city')), sw('Показывать «был(а) в сети»', null, priv.show_last_seen !== false, privKey('show_last_seen')),
      sw('Показывать телефон', 'Только в вашем профиле; в объявлениях — если вы укажете его сами', !!priv.show_phone, privKey('show_phone')), sw('Принимать сообщения от всех', 'Если выключено, писать смогут только те, с кем у вас уже есть чат', priv.allow_messages !== false, privKey('allow_messages'))) : null,
    u ? group('Аккаунт и безопасность',
      h('button', { class: 'menu-item', on: { click: passwordSheet } }, icon('lock', 22), h('span', { class: 'grow' }, 'Сменить пароль'), icon('back', 18, 'rot180 t-muted')),
      h('button', { class: 'menu-item', on: { click: sessionsSheet } }, icon('phone', 22), h('span', { class: 'grow' }, 'Активные сеансы'), icon('back', 18, 'rot180 t-muted')),
      h('button', { class: 'menu-item', on: { click: blockedSheet } }, icon('block', 22), h('span', { class: 'grow' }, 'Чёрный список'), icon('back', 18, 'rot180 t-muted')),
      h('button', { class: 'menu-item danger-text', on: { click: deleteSheet } }, icon('trash', 22), h('span', { class: 'grow' }, 'Удалить аккаунт'))) : h('div', { class: 'card pad mt16' }, h('p', { class: 't-small t-muted' }, 'Настройки внешнего вида сохраняются на этом устройстве. Войдите, чтобы они синхронизировались между устройствами.'), h('a', { class: 'btn primary mt8', href: '/login?next=/settings' }, 'Войти')),
    group('О приложении', h('a', { class: 'menu-item', href: '/rules' }, icon('shield', 22), h('span', { class: 'grow' }, 'Правила и безопасность'), icon('back', 18, 'rot180 t-muted')), h('a', { class: 'menu-item', href: '/support' }, icon('help', 22), h('span', { class: 'grow' }, 'Поддержка'), icon('back', 18, 'rot180 t-muted')), h('div', { class: 'set-row t-small t-muted' }, 'Сойдёмся · версия 1.0 · торг без лишних слов')));

  function passwordSheet() {
    const cur = passwordInput({ autocomplete: 'current-password' }); const nw = passwordInput({ autocomplete: 'new-password', placeholder: 'Не короче 8 символов' });
    const F = { current: field({ label: 'Текущий пароль', input: cur }), next: field({ label: 'Новый пароль', input: nw }) };
    const ok = h('button', { class: 'btn primary grow', on: { click: async () => { ok.disabled = true; try { await api.post('/auth/me/password', { current: cur.value || cur.input?.value, next: nw.value || nw.input?.value }); s.close(); toastOk('Пароль изменён, остальные сеансы завершены'); } catch (e) { ok.disabled = false; if (!applyErrors(F, e)) toastErr(e); } } } }, 'Сменить пароль');
    const s = sheet({ title: 'Смена пароля', body: h('div', { class: 'col g12' }, F.current, F.next), footer: [ok] });
  }
  async function sessionsSheet() {
    const body = h('div', { class: 'col g8' }, h('div', { class: 'spinner' }));
    const s = sheet({ title: 'Активные сеансы', body });
    const draw = async () => {
      try {
        const r = await api.get('/auth/me/sessions');
        body.replaceChildren(...r.sessions.map((x) => h('div', { class: 'card pad between' }, h('div', { style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-1' }, shortUA(x.user_agent), x.current ? h('span', { class: 'tag ok ml8' }, 'это устройство') : null), h('div', { class: 't-small t-muted' }, `Вход ${fmt.date(x.created_at)}`)), x.current ? null : h('button', { class: 'btn ghost sm', on: { click: async () => { try { await api.del(`/auth/me/sessions/${x.id}`); draw(); } catch (e) { toastErr(e); } } } }, 'Завершить'))),
          r.sessions.length > 1 ? h('button', { class: 'btn outline mt8', on: { click: async () => { try { await api.post('/auth/me/sessions/logout-others'); toastOk('Остальные сеансы завершены'); draw(); } catch (e) { toastErr(e); } } } }, 'Выйти на всех других устройствах') : null);
      } catch (e) { body.replaceChildren(h('p', { class: 't-muted' }, e.message)); }
    };
    draw();
  }
  function shortUA(ua = '') { const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Браузер'; const o = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''; return `${b}${o ? ` · ${o}` : ''}`; }
  async function blockedSheet() {
    const body = h('div', { class: 'col g8' }, h('div', { class: 'spinner' })); sheet({ title: 'Чёрный список', body });
    const draw = async () => {
      try {
        const r = await api.get('/blocks');
        body.replaceChildren(...(r.users.length ? r.users.map((x) => h('div', { class: 'between' }, h('div', { class: 'row g8', style: { alignItems: 'center' } }, avatar(x, 36), h('span', { class: 'fw-5' }, x.name)), h('button', { class: 'btn outline sm', on: { click: async () => { try { await api.del(`/blocks/${x.id}`); api.clearCache(); router.dropCache(); draw(); } catch (e) { toastErr(e); } } } }, 'Разблокировать'))) : [h('p', { class: 't-muted' }, 'Вы никого не блокировали.')]));
      } catch (e) { body.replaceChildren(h('p', { class: 't-muted' }, e.message)); }
    }; draw();
  }
  function deleteSheet() {
    const pw = passwordInput({ autocomplete: 'current-password' }); const F = field({ label: 'Пароль для подтверждения', input: pw });
    const ok = h('button', { class: 'btn danger grow', on: { click: async () => { ok.disabled = true; try { await api.post('/auth/me/delete', { password: pw.value || pw.input?.value }); s.close(); toastOk('Аккаунт удалён'); window.__app.doLogout(); } catch (e) { ok.disabled = false; F.setError ? F.setError(e.message) : toastErr(e); } } } }, 'Удалить навсегда');
    const s = sheet({ title: 'Удаление аккаунта', body: h('div', { class: 'col g12' }, h('p', { class: 'alert warning' }, 'Профиль, объявления, избранное и переписки будут удалены безвозвратно. Отзывы о вас останутся у других пользователей без привязки к профилю.'), F), footer: [h('button', { class: 'btn outline', on: { click: () => s.close() } }, 'Отмена'), ok] });
  }
  ctx.ready();
  return { el, title: 'Настройки' };
}
