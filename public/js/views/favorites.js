/* Избранное: папки, поиск, сортировка, уведомления о снижении цены, сравнение */
import { h, icon, fmt, debounce, plural } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { listingCard, toggleCompare, inCompare } from '../components/card.js';
import { topbar, emptyState, errorState, skeletonGrid } from '../components/common.js';
import { menuSheet, promptDialog, confirmDialog, sheet, toastOk, toastErr } from '../components/sheet.js';

export default function favoritesView(ctx) {
  let folder = ''; let sort = 'new'; let q = ''; let data = null; let gen = 0;
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Поиск в избранном', 'aria-label': 'Поиск в избранном', maxlength: 80 });
  search.addEventListener('input', debounce(() => { q = search.value.trim(); load(true); }, 250));
  const sortBtn = h('button', { class: 'chip ghost', on: { click: () => menuSheet('Сортировка', [['new', 'Сначала недавно добавленные'], ['price_asc', 'Сначала дешёвые'], ['price_desc', 'Сначала дорогие'], ['status', 'Сначала доступные']].map(([id, label]) => ({ label, selected: sort === id, onClick: () => { sort = id; load(true); } }))) } }, icon('sort', 16), 'Сортировка');
  const compareBtn = h('button', { class: 'btn outline sm', hidden: true, on: { click: () => router.navigate('/compare') } }, icon('compare', 16));
  const folders = h('div', { class: 'chips scroll' });
  const grid = h('div', { class: 'grid' }, skeletonGrid(6).children);
  const info = h('div', { class: 'sort-row' });
  const el = h('div', { class: 'view' }, topbar({ title: 'Избранное', back: false, actions: [compareBtn] }), h('div', { class: 'container' }, h('div', { class: 'input-wrap has-prefix', style: { margin: '6px 0 10px' } }, icon('search', 20, 'prefix-ico'), search), folders, info, grid));

  function drawFolders() {
    const fs = data.folders;
    folders.replaceChildren(
      h('button', { class: ['chip', folder === '' && 'on'], on: { click: () => { folder = ''; load(true); } } }, 'Все', h('span', { class: 'n' }, data.total)),
      ...fs.map((f) => h('button', { class: ['chip', folder === String(f.id) && 'on'], on: { click: () => { folder = String(f.id); load(true); }, contextmenu: (e) => { e.preventDefault(); folderMenu(f); } } }, f.name, h('span', { class: 'n' }, f.n))),
      h('button', { class: 'chip ghost', 'aria-label': 'Новая папка', on: { click: newFolder } }, icon('plus', 16), 'Папка'));
    const longPress = (btn, f) => { let t; btn.addEventListener('pointerdown', () => { t = setTimeout(() => folderMenu(f), 550); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => btn.addEventListener(e, () => clearTimeout(t))); };
    [...folders.querySelectorAll('.chip')].slice(1, -1).forEach((b, i) => longPress(b, fs[i]));
  }
  async function newFolder() { const name = await promptDialog({ title: 'Новая папка', placeholder: 'Например, «Для дачи»', maxlength: 40, required: true, ok: 'Создать' }); if (!name) return; try { await api.post('/folders', { name }); load(true); } catch (e) { toastErr(e); } }
  function folderMenu(f) {
    menuSheet(f.name, [
      { label: 'Переименовать', icon: 'edit', onClick: async () => { const n = await promptDialog({ title: 'Название папки', value: f.name, maxlength: 40, required: true }); if (!n) return; try { await api.patch(`/folders/${f.id}`, { name: n }); load(true); } catch (e) { toastErr(e); } } },
      { label: 'Удалить папку', icon: 'trash', danger: true, onClick: async () => { if (!(await confirmDialog({ title: 'Удалить папку?', text: 'Объявления останутся в избранном — просто без папки.', ok: 'Удалить', danger: true }))) return; try { await api.del(`/folders/${f.id}`); if (folder === String(f.id)) folder = ''; load(true); } catch (e) { toastErr(e); } } }]);
  }
  function moveSheet(l) {
    menuSheet('Переместить в папку', [{ label: 'Без папки', icon: 'heart', selected: !l.folder_id, onClick: () => move(l, null) }, ...data.folders.map((f) => ({ label: f.name, icon: 'folder', selected: l.folder_id === f.id, onClick: () => move(l, f.id) }))]);
  }
  async function move(l, folderId) { try { await api.put(`/favorites/${l.id}`, { folder_id: folderId }); load(true); } catch (e) { toastErr(e); } }

  function card(l) {
    const extra = [];
    if (l.price_delta) extra.push(h('div', { class: ['price-delta', l.price_delta < 0 ? 'down' : 'up'] }, icon('trend', 13, l.price_delta > 0 ? '' : 'flip'), `${l.price_delta < 0 ? '' : '+'}${fmt.money(l.price_delta)} с момента добавления`));
    if (l.unavailable) extra.push(h('div', { class: 'price-delta up' }, 'Недоступно'));
    const c = listingCard(l, { showStatus: true, extra: extra.length ? h('div', null, extra) : null });
    const tools = h('div', { class: 'card-tools' },
      h('button', { class: ['chip sm', inCompare(l.id) && 'on'], type: 'button', 'aria-label': 'Сравнить', on: { click: (e) => { e.preventDefault(); const on = toggleCompare(l.id); e.currentTarget.classList.toggle('on', inCompare(l.id)); drawCompare(); } } }, icon('compare', 14), 'Сравнить'),
      h('button', { class: 'chip sm', type: 'button', on: { click: (e) => { e.preventDefault(); moveSheet(l); } } }, icon('folder', 14), 'Папка'));
    return h('div', { class: 'fav-item' }, c, tools);
  }
  const drawCompare = () => { compareBtn.hidden = store.compare.length < 2; compareBtn.replaceChildren(icon('compare', 16), `Сравнить (${store.compare.length})`); };

  async function load(silent) {
    const my = ++gen; if (!silent) grid.replaceChildren(...skeletonGrid(6).children);
    try {
      const r = await api.get('/favorites', { folder: folder || undefined, q: q || undefined, sort }, { retry: 1 });
      if (my !== gen) return; data = r; drawFolders(); drawCompare();
      info.replaceChildren(h('span', { class: 'res-count' }, r.items.length ? `${r.items.length} ${plural(r.items.length, 'объявление', 'объявления', 'объявлений')}` : ''), sortBtn);
      grid.replaceChildren(...(r.items.length ? r.items.map(card) : [h('div', { style: { gridColumn: '1/-1' } }, emptyState({ icon: 'heart', title: q || folder ? 'Ничего не найдено' : 'В избранном пусто', text: q || folder ? 'Измените запрос или выберите другую папку.' : 'Нажимайте на сердечко у объявления — мы сохраним его здесь и сообщим, если цена снизится.', action: !q && !folder ? h('a', { class: 'btn primary mt16', href: '/' }, 'Смотреть объявления') : null }))]));
      ctx.ready();
    } catch (e) { if (my === gen) { grid.replaceChildren(h('div', { style: { gridColumn: '1/-1' } }, errorState(e, () => load()))); ctx.ready(); } }
  }
  load();
  const off = bus.on('fav', () => { clearTimeout(off.t); off.t = setTimeout(() => load(true), 600); });
  return { el, title: 'Избранное', onShow({ resume }) { if (resume) load(true); }, destroy() { off(); } };
}
