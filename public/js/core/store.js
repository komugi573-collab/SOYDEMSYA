/* Глобальное состояние и шина событий */
class Bus {
  constructor() { this.m = new Map(); }
  on(ev, fn) { if (!this.m.has(ev)) this.m.set(ev, new Set()); this.m.get(ev).add(fn); return () => this.off(ev, fn); }
  off(ev, fn) { const s = this.m.get(ev); if (s) s.delete(fn); }
  emit(ev, data) { const s = this.m.get(ev); if (s) for (const fn of [...s]) { try { fn(data); } catch (e) { console.error('bus', ev, e); } } }
}
export const bus = new Bus();

export const store = {
  user: null,
  cats: [],
  catById: new Map(),
  cities: [],
  favIds: new Set(),
  compare: [],
  unreadMsgs: 0,
  unreadNotifs: 0,
  online: navigator.onLine,
  ready: false,
  announcements: [],
  city: null, // выбранный пользователем город для ленты (имя) или null = автоматически
};

export function setUser(u) {
  store.user = u || null;
  if (u) { store.unreadMsgs = u.unread_messages || 0; store.unreadNotifs = u.unread_notifications || 0; } else { store.favIds = new Set(); store.unreadMsgs = 0; store.unreadNotifs = 0; }
  bus.emit('user', store.user);
  bus.emit('badges');
}

export function setCats(cats) {
  store.cats = cats; store.catById = new Map();
  for (const c of cats) { store.catById.set(c.id, { ...c, root: c }); for (const s of c.subs) store.catById.set(s.id, { ...s, root: c, parent: c }); }
}
export const catName = (id) => (store.catById.get(id) || {}).name || '';
export const rootOf = (id) => { const c = store.catById.get(id); return c ? c.root : null; };
