/* Карточка объявления, избранное (с эффектом), список сравнения */
import { h, icon, lazyImg, priceText, unitText, fmt, CONDITIONS, haptic, lsGet, lsSet, plural } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { requireAuth } from './common.js';
import { toast, toastErr } from './sheet.js';

/* ---------- Избранное ---------- */
const favBtns = new Map(); // id -> Set<button>

export function setFavState(id, on) {
  if (on) store.favIds.add(id); else store.favIds.delete(id);
  const set = favBtns.get(id);
  if (set) for (const b of set) { if (!b.isConnected) { set.delete(b); continue; } paintHeart(b, on, false); }
  bus.emit('fav', { id, on });
}

function paintHeart(btn, on, animate) {
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', on ? 'Убрать из избранного' : 'В избранное');
  const ico = btn.querySelector('.ico');
  if (ico) ico.replaceWith(icon(on ? 'heart-fill' : 'heart', btn.classList.contains('lg') ? 24 : 20, on ? 'fill' : ''));
  if (animate && on) {
    btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
    const colors = ['#ff5c7a', '#ffb454', '#ff8fa6', '#ffd166', '#ff5c7a', '#ff9eb5'];
    const burst = h('span', { class: 'burst' }, colors.map((c, i) => h('i', { style: { '--c': c, '--a': `${i * 60 + Math.random() * 20}deg` } })));
    btn.appendChild(burst); setTimeout(() => burst.remove(), 700);
  }
}

export async function toggleFav(id, { onUndo } = {}) {
  if (!requireAuth('Войдите, чтобы сохранять объявления в избранное')) return null;
  const was = store.favIds.has(id);
  setFavState(id, !was); haptic(was ? 6 : 12);
  const btns = favBtns.get(id); if (btns && !was) btns.forEach((b) => b.isConnected && paintHeart(b, true, true));
  try {
    if (was) await api.del(`/favorites/${id}`); else await api.put(`/favorites/${id}`, {});
    api.invalidate('/favorites');
    if (was) toast('Убрано из избранного', { action: 'Вернуть', onAction: () => { toggleFav(id); onUndo && onUndo(); }, duration: 4200 });
    return !was;
  } catch (e) { setFavState(id, was); toastErr(e); return was; }
}

export function heartButton(id, { large = false, own = false } = {}) {
  if (own) return null;
  const on = store.favIds.has(id);
  const b = h('button', { class: ['heart-btn', large && 'lg'], type: 'button', on: { click: (e) => { e.preventDefault(); e.stopPropagation(); toggleFav(id); } } }, icon('heart', large ? 24 : 20));
  paintHeart(b, on, false);
  if (!favBtns.has(id)) favBtns.set(id, new Set());
  favBtns.get(id).add(b);
  return b;
}

/* ---------- Сравнение (хранится на устройстве) ---------- */
store.compare = lsGet('compare', []);
export const inCompare = (id) => store.compare.includes(id);
export function toggleCompare(id) {
  const i = store.compare.indexOf(id);
  if (i >= 0) { store.compare.splice(i, 1); lsSet('compare', store.compare); bus.emit('compare'); toast('Убрано из сравнения'); return false; }
  if (store.compare.length >= 4) { toast('В сравнение можно добавить до 4 объявлений', { type: 'warning' }); return false; }
  store.compare.push(id); lsSet('compare', store.compare); bus.emit('compare');
  toast(`В сравнении: ${store.compare.length} ${plural(store.compare.length, 'объявление', 'объявления', 'объявлений')}`, { action: store.compare.length > 1 ? 'Сравнить' : null, onAction: () => import('../core/router.js').then((m) => m.router.navigate('/compare')) });
  return true;
}

/* ---------- Карточка ---------- */
/** opts: { mode: 'grid'|'h'|'scroll', dim, showStatus, onClick, extra } */
export function listingCard(l, opts = {}) {
  const mode = opts.mode || 'grid';
  const unavailable = l.status === 'sold' || l.status === 'archived' || l.status === 'removed';
  const photo = l.photo ? lazyImg(l.photo.thumb, { alt: l.title, color: l.photo.color }) : null;
  const badges = [];
  if (l.is_demo) badges.push(h('span', { class: 'tag demo', title: 'Демонстрационное объявление — не настоящее' }, 'Демо'));
  if (l.price_type === 'free') badges.push(h('span', { class: 'tag free' }, 'Бесплатно'));
  else if (l.price_type === 'exchange') badges.push(h('span', { class: 'tag' }, icon('swap', 12), 'Обмен'));
  else if (l.bargain) badges.push(h('span', { class: 'tag bargain' }, 'Торг'));
  if (l.kind === 'wanted') badges.push(h('span', { class: 'tag' }, 'Куплю'));
  if (l.delivery) badges.push(h('span', { class: 'tag', title: 'Возможна доставка' }, icon('truck', 12)));
  if (opts.showStatus && l.status !== 'active') badges.push(h('span', { class: ['tag', 'info'] }, ({ moderation: 'Модерация', reserved: 'Бронь', sold: 'Продано', archived: 'Снято', draft: 'Черновик', rejected: 'Отклонено' })[l.status] || l.status));
  const drop = l.old_price && l.price !== null ? Math.round((1 - l.price / l.old_price) * 100) : 0;

  const a = h('a', { class: ['lcard', mode === 'h' && 'h', mode === 'scroll' && 'scroll', (unavailable || opts.dim) && 'dim'], href: `/l/${l.id}`, 'data-id': l.id, 'aria-label': l.title },
    h('div', { class: 'ph' },
      photo, !photo ? h('div', { class: 'ph-empty' }, icon('image', 30)) : null,
      badges.length ? h('div', { class: 'badges' }, badges.slice(0, 3)) : null,
      l.photos_count > 1 && mode !== 'h' ? h('span', { class: 'photo-count' }, icon('camera', 12), l.photos_count) : null,
      l.status === 'sold' ? h('div', { class: 'overlay-label' }, 'Продано') : l.status === 'reserved' && opts.showStatus === undefined ? null : null),
    h('div', { class: 'body' },
      h('div', { class: 'price' }, priceText(l),
        unitText(l) ? h('span', { class: 'unit' }, unitText(l)) : null,
        l.old_price ? h('span', { class: 'old' }, fmt.money(l.old_price)) : null,
        drop >= 3 ? h('span', { class: 'drop' }, `−${drop}%`) : null),
      h('div', { class: 'title clamp-2' }, l.title),
      l.condition && l.kind !== 'wanted' && mode !== 'scroll' ? h('div', { class: 'cond' }, CONDITIONS[l.condition] || '') : null,
      h('div', { class: 'meta' }, h('span', null, l.city || ''), h('i', { class: 'dot' }), h('span', null, fmt.ago(l.published_at))),
      opts.extra || null,
      l.seller && opts.showSeller ? h('div', { class: 'meta' }, l.seller.rating ? h('span', { class: 'rating-chip' }, icon('star-fill', 12), l.seller.rating) : null, h('span', null, l.seller.name)) : null));
  if (!l.own) { const hb = heartButton(l.id); if (hb) a.appendChild(hb); }
  if (opts.onClick) a.addEventListener('click', (e) => { if (e.target.closest('.heart-btn')) return; e.preventDefault(); opts.onClick(l, e); });
  return a;
}
