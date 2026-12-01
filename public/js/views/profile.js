/* Профиль и меню аккаунта */
import { h, icon, fmt, avatar, stars, plural } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api, compressImage } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar } from '../components/common.js';
import { field, textInput } from '../components/forms.js';
import { pickCity } from '../components/pickers.js';
import { sheet, confirmDialog, toastOk, toastErr } from '../components/sheet.js';

export function editProfileSheet(onDone) {
  const u = store.user; let city = u.city;
  const name = textInput({ value: u.name, maxlength: 40, autocomplete: 'name' }); const bio = h('textarea', { class: 'textarea', rows: 3, maxlength: 500, placeholder: 'Расскажите о себе и о том, чем торгуете' }, u.bio || '');
  const phone = textInput({ value: u.phone || '', inputmode: 'tel', placeholder: '+7 900 000-00-00', maxlength: 20, autocomplete: 'tel' });
  const cityBtn = h('button', { class: 'select-btn', type: 'button', on: { click: async () => { const r = await pickCity({ current: city }); if (r && r !== 'all') { city = r.name; cityBtn.firstChild.textContent = city; } } } }, h('span', null, city || 'Выберите город'), icon('back', 16, 'rotm90'));
  const F = { name: field({ label: 'Имя', input: name }), bio: field({ label: 'О себе', input: bio }), city: field({ label: 'Город', input: cityBtn }), phone: field({ label: 'Телефон', input: phone, hint: 'Показывается другим только если вы включите это в настройках приватности.' }) };
  const save = h('button', { class: 'btn primary grow', on: { click: async () => {
    save.disabled = true;
    try { const r = await api.patch('/auth/me', { name: name.value.trim(), bio: bio.value.trim(), city, phone: phone.value.trim() }); store.user = { ...store.user, ...r.user }; bus.emit('user', store.user); s.close(); toastOk('Профиль обновлён'); onDone && onDone(); } catch (e) { save.disabled = false; if (e.details && e.details.phone) F.phone.setError(e.details.phone); else toastErr(e); }
  } } }, 'Сохранить');
  const s = sheet({ title: 'Редактировать профиль', body: h('div', { class: 'col g12' }, F.name, F.bio, F.city, F.phone), footer: [h('button', { class: 'btn outline', on: { click: () => s.close() } }, 'Отмена'), save] });
}

export function avatarPicker(onDone) {
  const inp = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, on: { change: async () => {
    const f = inp.files[0]; if (!f) return;
    try { const small = await compressImage(f, { maxSide: 800, quality: 0.85 }); const r = await api.upload('/auth/me/avatar', small); store.user = { ...store.user, avatar: r.avatar || (r.user && r.user.avatar) }; if (r.user) store.user = { ...store.user, ...r.user }; bus.emit('user', store.user); toastOk('Фото обновлено'); onDone && onDone(); } catch (e) { toastErr(e); }
  } } });
  document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60000);
}

export default function profileView(ctx) {
  const u = store.user;
  const box = h('div', { class: 'container' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Профиль', back: false, actions: [h('a', { class: 'icon-btn', href: '/settings', 'aria-label': 'Настройки' }, icon('settings', 22))] }), box);
  const row = (ico, label, href, extra) => h('a', { class: 'menu-item', href }, icon(ico, 22), h('span', { class: 'grow' }, label), extra || null, icon('back', 18, 'rot180 t-muted'));
  function draw() {
    const me = store.user; if (!me) return;
    box.replaceChildren(
      h('div', { class: 'card pad prof-head' },
        h('button', { class: 'prof-av', 'aria-label': 'Изменить фото', on: { click: () => avatarPicker(draw) } }, avatar(me, 72), h('span', { class: 'prof-cam' }, icon('camera', 14))),
        h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'prof-name clamp-1' }, me.name, me.trusted ? h('span', { class: 'trust' }, icon('shield-ok', 18)) : null), h('div', { class: 't-small t-muted' }, `@${me.username}${me.city ? ` · ${me.city}` : ''}`),
          h('div', { class: 'rate-line' }, me.rating ? [stars(me.rating, 13), h('b', null, me.rating), h('span', { class: 't-muted' }, `${me.reviews} ${plural(me.reviews, 'отзыв', 'отзыва', 'отзывов')}`)] : h('span', { class: 't-muted' }, 'Оценок пока нет'), h('i', { class: 'dot' }), h('span', { class: 't-muted' }, `${me.deals} ${plural(me.deals, 'сделка', 'сделки', 'сделок')}`))),
        h('button', { class: 'icon-btn', 'aria-label': 'Редактировать', on: { click: () => editProfileSheet(draw) } }, icon('edit', 20))),
      me.bio ? h('p', { class: 'card pad mt12 t-body', style: { color: 'var(--text-2)' } }, me.bio) : null,
      h('div', { class: 'card list mt12' }, row('list', 'Мои объявления', '/my/listings'), row('chart', 'Панель продавца', '/my/dashboard'), row('handshake', 'Мои сделки', '/deals'), row('bell', 'Уведомления', '/notifications', store.unreadNotifs ? h('span', { class: 'badge-n inline' }, store.unreadNotifs) : null)),
      h('div', { class: 'card list mt12' }, row('heart', 'Избранное', '/favorites'), row('user', 'Подписки', '/following'), row('search', 'Сохранённые поиски', '/saved-searches'), row('folder', 'Подборки', '/collections'), row('compare', 'Сравнение', '/compare', store.compare.length ? h('span', { class: 'tag' }, store.compare.length) : null)),
      h('div', { class: 'card list mt12' }, row('settings', 'Настройки', '/settings'), row('help', 'Поддержка', '/support'), row('shield', 'Правила и безопасность', '/rules'), ['admin', 'moderator'].includes(me.role) ? h('a', { class: 'menu-item', href: '/admin/', 'data-external': '1' }, icon('shield-ok', 22), h('span', { class: 'grow' }, 'Панель администратора'), icon('back', 18, 'rot180 t-muted')) : null),
      h('button', { class: 'btn outline block mt16 danger-text', on: { click: async () => { if (await confirmDialog({ title: 'Выйти из аккаунта?', ok: 'Выйти', danger: true })) window.__app.doLogout(); } } }, icon('logout', 18), 'Выйти'));
  }
  draw(); api.get('/auth/me').then((r) => { if (r.user) { store.user = { ...store.user, ...r.user }; draw(); } }).catch(() => {}); ctx.ready();
  const off = bus.on('badges', draw);
  return { el, title: 'Профиль', destroy: off, onShow({ resume }) { if (resume) draw(); } };
}
