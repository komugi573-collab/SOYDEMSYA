/* Список диалогов: поиск, закреплённые, архив, непрочитанные, обновление в реальном времени */
import { h, icon, fmt, avatar, debounce, priceText } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { realtime } from '../core/ws.js';
import { tabs, emptyState, errorState, skeletonRows } from '../components/common.js';
import { menuSheet, toastOk, toastErr } from '../components/sheet.js';

export default function messagesView(ctx) {
  let folder = 'inbox'; let q = ''; let items = []; let archivedCount = 0; let gen = 0;
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Поиск по диалогам', 'aria-label': 'Поиск по диалогам', maxlength: 80 });
  const tabBar = tabs([{ id: 'inbox', label: 'Диалоги' }, { id: 'archived', label: 'Архив' }], 'inbox', (id) => { folder = id; load(); });
  const list = h('div', { class: 'conv-list' }, skeletonRows(6));
  const el = h('div', { class: 'view' }, h('header', { class: 'topbar' }, h('div', { class: 'topbar-row' }, h('div', { class: 'title' }, 'Сообщения'))),
    h('div', { class: 'container' }, h('div', { class: 'input-wrap has-prefix', style: { margin: '4px 0 10px' } }, icon('search', 20, 'prefix-ico'), search), tabBar, list));
  search.addEventListener('input', debounce(() => { q = search.value.trim(); load(); }, 250));

  const row = (c) => {
    const o = c.other; const unread = c.unread > 0;
    const a = h('a', { class: ['conv', unread && 'unread', c.pinned && 'pinned'], href: `/messages/${c.id}` },
      h('span', { class: 'av-wrap' }, avatar(o, 50), o.online ? h('i', { class: 'online-dot' }) : null),
      h('div', { class: 'conv-main' },
        h('div', { class: 'conv-top' }, h('span', { class: 'fw-6 clamp-1' }, o.name), c.pinned ? icon('pin', 13, 't-muted') : null, h('span', { class: 'conv-time' }, c.last ? fmt.ago(c.last.created_at) : fmt.ago(c.last_message_at))),
        c.listing ? h('div', { class: 'conv-listing clamp-1' }, c.listing.title, c.listing.price !== null ? ` · ${priceText(c.listing)}` : '', c.listing.status === 'sold' ? ' · продано' : '') : null,
        h('div', { class: 'conv-last' }, c.pending_offer ? h('span', { class: 'tag warning' }, icon('handshake', 12), fmt.money(c.pending_offer.amount)) : c.deal && c.deal.status !== 'cancelled' ? h('span', { class: 'tag success' }, ({ agreed: 'Цена согласована', reserved: 'Бронь', completed: 'Сделка завершена' })[c.deal.status] || '') : null,
          h('span', { class: 'clamp-1 grow' }, c.last ? `${c.last.mine ? 'Вы: ' : ''}${c.last.preview}` : 'Нет сообщений'), unread ? h('span', { class: 'badge-n inline' }, c.unread > 99 ? '99+' : c.unread) : null)),
      c.listing && c.listing.thumb ? h('img', { class: 'conv-thumb', src: c.listing.thumb, alt: '', loading: 'lazy' }) : null);
    let t; const open = () => menuSheet(o.name, [
      { label: c.pinned ? 'Открепить' : 'Закрепить', icon: 'pin', onClick: async () => { try { await api.post(`/conversations/${c.id}/pin`, { pinned: !c.pinned }); load(true); } catch (e) { toastErr(e); } } },
      { label: folder === 'archived' ? 'Вернуть из архива' : 'В архив', icon: 'archive', onClick: async () => { try { await api.post(`/conversations/${c.id}/archive`, { archived: folder !== 'archived' }); toastOk(folder === 'archived' ? 'Диалог возвращён' : 'Диалог в архиве'); load(true); } catch (e) { toastErr(e); } } },
      { label: 'Открыть профиль', icon: 'user', onClick: () => router.navigate(`/u/${o.id}`) }]);
    a.addEventListener('contextmenu', (e) => { e.preventDefault(); open(); });
    a.addEventListener('pointerdown', () => { t = setTimeout(() => { open(); a.__long = true; }, 520); });
    ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach((ev) => a.addEventListener(ev, () => clearTimeout(t)));
    a.addEventListener('click', (e) => { if (a.__long) { e.preventDefault(); e.stopImmediatePropagation(); a.__long = false; } }, true);
    return a;
  };

  async function load(silent) {
    const my = ++gen;
    if (!silent) list.replaceChildren(skeletonRows(6));
    try {
      const r = await api.get('/conversations', { folder, q: q || undefined }, { retry: 1, persist: !q });
      if (my !== gen) return;
      items = r.items; archivedCount = r.archived_count; tabBar.setCount('archived', archivedCount || '');
      store.unreadMsgs = r.items.reduce((n, c) => n + (folder === 'inbox' ? c.unread : 0), folder === 'inbox' ? 0 : store.unreadMsgs); if (folder === 'inbox' && !q) bus.emit('badges');
      list.replaceChildren(...(items.length ? items.map(row) : [emptyState({ icon: 'chat', title: q ? 'Ничего не найдено' : folder === 'archived' ? 'Архив пуст' : 'Диалогов пока нет', text: q ? 'Попробуйте другой запрос.' : folder === 'archived' ? 'Сюда попадают диалоги, которые вы убрали из основного списка.' : 'Найдите товар и напишите продавцу — переписка появится здесь.', action: !q && folder === 'inbox' ? h('a', { class: 'btn primary mt16', href: '/search' }, 'Найти товар') : null })]));
      if (r.__stale) list.prepend(h('div', { class: 'alert warning' }, icon('wifi-off', 18), h('div', null, 'Нет соединения — показаны сохранённые диалоги.')));
      ctx.ready();
    } catch (e) { if (my === gen) { list.replaceChildren(errorState(e, () => load())); ctx.ready(); } }
  }
  const refresh = debounce(() => load(true), 300);
  const offs = [bus.on('incoming-message', refresh), bus.on('ws:offer', refresh), bus.on('ws:deal', refresh), bus.on('ws:read_self', refresh), bus.on('resync', refresh)];
  load();
  return { el, title: 'Сообщения', onShow({ resume }) { if (resume) load(true); }, destroy() { offs.forEach((o) => o()); } };
}
