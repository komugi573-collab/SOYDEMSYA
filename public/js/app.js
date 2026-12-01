/* Точка входа: оболочка приложения, маршруты, вход, реальное время */
import { h, icon, $, clear, fmt, rafThrottle, lsGet, lsSet } from './core/dom.js';
import { logoMark } from './core/icons.js';
import { store, bus, setUser, setCats } from './core/store.js';
import { api, setToken, getToken, DEVICE_MODE } from './core/api.js';
import { realtime } from './core/ws.js';
import { initTheme, applySettings, mergeServerSettings, getSettings } from './core/theme.js';
import { router, route } from './core/router.js';
import { toast } from './components/sheet.js';
import { initFx } from './components/fx.js';
import { notifUrl } from './components/common.js';

initTheme();
const splashLogo = $('#splash-logo'); if (splashLogo) splashLogo.innerHTML = logoMark(84);

/* ---------------- Маршруты ---------------- */
const V = (path, name = 'default') => () => import(path).then((m) => ({ default: m[name] }));
route('/', V('./views/home.js'), { tab: 'home', keepAlive: true });
route('/search', V('./views/search.js'), { tab: 'search', keepAlive: true });
route('/c/:id', V('./views/search.js'), { tab: 'search', keepAlive: true });
route('/free', V('./views/search.js', 'freeView'), { tab: 'search', keepAlive: true });
route('/wanted', V('./views/search.js', 'wantedView'), { tab: 'search', keepAlive: true });
route('/l/:id', V('./views/listing.js'), { noNav: true });
route('/new', V('./views/create.js'), { auth: true, noNav: true });
route('/edit/:id', V('./views/create.js', 'editView'), { auth: true, noNav: true });
route('/favorites', V('./views/favorites.js'), { auth: true, tab: 'favorites' });
route('/compare', V('./views/compare.js'), { noNav: true });
route('/messages', V('./views/messages.js'), { auth: true, tab: 'messages' });
route('/messages/:id', V('./views/chat.js'), { auth: true, noNav: true, tab: 'messages' });
route('/profile', V('./views/profile.js'), { auth: true, tab: 'profile' });
route('/u/:id', V('./views/user.js'), {});
route('/my/listings', V('./views/mylistings.js'), { auth: true, tab: 'profile' });
route('/my/dashboard', V('./views/dashboard.js'), { auth: true, tab: 'profile' });
route('/deals', V('./views/deals.js'), { auth: true, tab: 'profile' });
route('/deals/:id', V('./views/deals.js', 'dealView'), { auth: true, noNav: true });
route('/settings', V('./views/settings.js'), { tab: 'profile' });
route('/notifications', V('./views/notifications.js'), { auth: true, tab: 'profile' });
route('/support', V('./views/support.js'), { tab: 'profile' });
route('/collections', V('./views/collections.js'), { auth: true, tab: 'profile' });
route('/collections/:id', V('./views/collections.js', 'collectionView'), {});
route('/following', V('./views/following.js'), { auth: true, tab: 'profile' });
route('/saved-searches', V('./views/saved.js'), { auth: true, tab: 'profile' });
route('/login', V('./views/auth.js', 'loginView'), { noNav: true });
route('/register', V('./views/auth.js', 'registerView'), { noNav: true });
route('/rules', V('./views/rules.js'), { tab: 'profile' });

/* ---------------- Оболочка ---------------- */
const app = $('#app');
const NAV = [
  { id: 'home', label: 'Главная', ico: 'home', href: '/' },
  { id: 'favorites', label: 'Избранное', ico: 'heart', href: '/favorites' },
  { id: 'new', fab: true },
  { id: 'messages', label: 'Сообщения', ico: 'chat', href: '/messages' },
  { id: 'profile', label: 'Профиль', ico: 'user', href: '/profile' },
];
const RAIL = [
  { id: 'home', label: 'Главная', ico: 'home', href: '/' },
  { id: 'search', label: 'Поиск', ico: 'search', href: '/search' },
  { id: 'favorites', label: 'Избранное', ico: 'heart', href: '/favorites' },
  { id: 'messages', label: 'Сообщения', ico: 'chat', href: '/messages' },
  { id: 'mine', label: 'Мои объявления', ico: 'list', href: '/my/listings' },
  { id: 'deals', label: 'Сделки', ico: 'handshake', href: '/deals' },
  { id: 'notifications', label: 'Уведомления', ico: 'bell', href: '/notifications' },
  { id: 'profile', label: 'Профиль', ico: 'user', href: '/profile' },
  { id: 'settings', label: 'Настройки', ico: 'settings', href: '/settings' },
];
const badgeEls = new Map();
let navEls = []; let railEls = [];
const host = h('main', { class: 'view-host', id: 'main' });
const netBanner = h('div', { class: 'net-banner', role: 'status', 'aria-live': 'polite' });
const scrollTop = h('button', { class: 'scroll-top', 'aria-label': 'Наверх', on: { click: () => window.scrollTo({ top: 0, behavior: 'smooth' }) } }, icon('back', 20, 'rot90'));
const bottom = h('nav', { class: 'bottom-nav', 'aria-label': 'Основная навигация' });
const rail = h('aside', { class: 'rail', 'aria-label': 'Основная навигация' });

function navItem(it, rail_) {
  if (it.fab) {
    return h('a', { class: 'nav-fab', href: '/new', 'aria-label': 'Подать объявление' }, h('span', { class: 'fab' }, h('i', { class: 'fab-pulse' }), icon('plus', 26)), h('span', { class: 'fab-label' }, 'Подать'));
  }
  const badge = h('span', { class: 'badge-n', hidden: true });
  badgeEls.set(`${rail_ ? 'r' : 'b'}-${it.id}`, badge);
  const a = h('a', { class: 'nav-item', href: it.href, 'data-nav': it.id, 'aria-label': it.label }, h('span', { class: 'ico-wrap' }, icon(it.ico, 22), rail_ ? null : badge), h('span', { class: 'lbl' }, it.label), rail_ ? badge : null);
  return a;
}
function buildShell() {
  clear(app);
  clear(bottom); clear(rail);
  const lm = h('span'); lm.innerHTML = logoMark(32);
  rail.append(h('a', { class: 'brand', href: '/', 'aria-label': 'Сойдёмся — на главную' }, lm.firstChild, h('span', null, 'Сойдёмся')));
  rail.append(h('a', { class: 'fab-wide', href: '/new' }, icon('plus', 22), h('span', null, 'Подать объявление')));
  RAIL.forEach((it) => rail.append(navItem(it, true)));
  NAV.forEach((it) => bottom.append(navItem(it, false)));
  navEls = [...bottom.querySelectorAll('.nav-item')]; railEls = [...rail.querySelectorAll('.nav-item')];
  app.append(rail, host, bottom, netBanner, scrollTop);
}

function paintBadges() {
  const set = (id, n) => ['b', 'r'].forEach((p) => { const el = badgeEls.get(`${p}-${id}`); if (!el) return; el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n || ''); });
  set('messages', store.unreadMsgs); set('notifications', store.unreadNotifs); set('favorites', 0);
  const total = store.unreadMsgs + store.unreadNotifs;
  document.title = document.title.replace(/^\(\d+\) /, '');
  if (total > 0) document.title = `(${total}) ${document.title}`;
}
bus.on('badges', paintBadges);

function paintActive({ path, tab, hideNav }) {
  const rid = path === '/my/listings' ? 'mine' : path.startsWith('/deals') ? 'deals' : path === '/notifications' ? 'notifications' : path === '/settings' ? 'settings' : path === '/search' || path.startsWith('/c/') || path === '/free' || path === '/wanted' ? 'search' : tab;
  navEls.forEach((el) => el.classList.toggle('active', el.dataset.nav === tab));
  railEls.forEach((el) => el.classList.toggle('active', el.dataset.nav === rid));
  bottom.classList.toggle('hidden', !!hideNav);
  scrollTop.classList.remove('show');
}
bus.on('route', (r) => { paintActive(r); document.title = document.title.replace(/^\(\d+\) /, ''); paintBadges(); });

window.addEventListener('scroll', rafThrottle(() => scrollTop.classList.toggle('show', window.scrollY > 900)), { passive: true });

/* Индикатор сети */
let netTimer = null;
bus.on('net', (on) => {
  clearTimeout(netTimer);
  if (!on) { clear(netBanner); netBanner.className = 'net-banner off show'; netBanner.append(icon('wifi-off', 18), 'Нет соединения. Показываем сохранённое, пробуем переподключиться…'); }
  else if (netBanner.classList.contains('off')) {
    clear(netBanner); netBanner.className = 'net-banner ok show'; netBanner.append(icon('check-c', 18), 'Соединение восстановлено');
    netTimer = setTimeout(() => netBanner.classList.remove('show'), 2200);
  }
});
if (!navigator.onLine) bus.emit('net', false);

/* ---------------- Пользователь и реальное время ---------------- */
async function loadUserData() {
  if (!store.user) return;
  try { const r = await api.get('/favorites/ids'); store.favIds = new Set(r.ids); bus.emit('favs'); } catch { /* ignore */ }
  realtime.start();
}
function applyUser(u) {
  setUser(u);
  if (u && u.settings) mergeServerSettings(u.settings);
}
export async function onAuthSuccess(user, token) {
  if (token) setToken(token);
  api.clearCache(); router.dropCache();
  applyUser(user); await loadUserData();
}
export async function doLogout() {
  try { await api.post('/auth/logout'); } catch { /* ignore */ }
  setToken(null); realtime.stop(); api.clearCache(); router.dropCache(); applyUser(null);
  router.navigate('/', { replace: true });
}
bus.on('auth:expired', () => {
  if (!store.user) return;
  setToken(null); realtime.stop(); applyUser(null);
  toast('Сессия завершена. Войдите снова.', { type: 'warning', action: 'Войти', onAction: () => router.navigate('/login') });
  const r = router.path; if (['/favorites', '/messages', '/profile', '/new', '/my/listings', '/deals', '/notifications'].some((p) => r.startsWith(p))) router.navigate('/login', { replace: true });
});

realtime.on('notification', (n) => {
  store.unreadNotifs++; bus.emit('badges');
  if (n.type === 'message' && router.path === `/messages/${n.data && n.data.conv_id}`) return;
  toast(n.body || '', { title: n.title, type: n.type === 'message' ? 'msg' : 'info', onClick: () => router.navigate(notifUrl(n)) });
  bus.emit('notification', n);
});
realtime.on('message', ({ conv_id: convId, message: m }) => {
  const mine = store.user && m.sender_id === store.user.id;
  bus.emit('incoming-message', { conv_id: convId, message: m });
  if (mine || m.type === 'system') return;
  if (router.path !== `/messages/${convId}`) store.unreadMsgs++;
  bus.emit('badges');
});
bus.on('ws', ({ open, reconnect }) => { if (open && reconnect) { api.invalidate('/conversations'); bus.emit('resync'); } });

/* ---------------- Запуск ---------------- */
async function start() {
  buildShell();
  initFx();
  try {
    const [cats, me] = await Promise.all([
      api.get('/categories', null, { ttl: 300, persist: true, retry: 2 }),
      api.get('/auth/me', null, { retry: 2 }).catch((e) => (e.offline ? { user: null, offline: true } : { user: null })),
    ]);
    setCats(cats.categories);
    applyUser(me.user);
  } catch (e) {
    host.append(h('div', { class: 'empty', style: { paddingTop: '30vh' } }, h('div', { class: 'em-ico' }, icon('wifi-off', 32)), h('h3', null, 'Не удаётся подключиться'), h('p', null, 'Проверьте интернет и попробуйте ещё раз.'), h('button', { class: 'btn primary mt16', on: { click: () => location.reload() } }, 'Повторить')));
    app.hidden = false; $('#splash').classList.add('out'); return;
  }
  app.hidden = false;
  await router.start(host);
  await loadUserData();
  setTimeout(() => $('#splash').classList.add('out'), 120);
  store.ready = true;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(() => { /* офлайн-кэш не критичен */ });
}
start();
window.__app = { router, store, bus, onAuthSuccess, doLogout };
