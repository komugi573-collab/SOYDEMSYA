/* Мои объявления: вкладки по статусам, быстрые действия, продвижение вверх списка («обновить») */
import { h, icon, fmt, plural, STATUS_LABELS } from '../core/dom.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, tabs, emptyState, errorState, skeletonRows } from '../components/common.js';
import { menuSheet, confirmDialog, toastOk, toastErr } from '../components/sheet.js';
import { priceText } from '../core/dom.js';

const TABS = [['active', 'Активные'], ['moderation', 'На проверке'], ['reserved', 'Бронь'], ['sold', 'Проданные'], ['archived', 'Архив'], ['draft', 'Черновики']];

export default function myListingsView(ctx) {
  let tab = ctx.query.tab || 'active';
  const list = h('div', { class: 'col g8 mt12' });
  const bar = tabs(TABS.map(([id, label]) => ({ id, label })), tab, (id) => { tab = id; router.setQuery({ tab: id === 'active' ? '' : id }); load(); });
  const el = h('div', { class: 'view' }, topbar({ title: 'Мои объявления', backTo: '/profile', actions: [h('a', { class: 'icon-btn', href: '/new', 'aria-label': 'Подать объявление' }, icon('plus', 22))] }), h('div', { class: 'container' }, bar, list));

  function item(l) {
    const st = STATUS_LABELS[l.status] || l.status;
    return h('div', { class: 'my-item card' }, h('a', { href: `/l/${l.id}`, class: 'my-main' },
      l.photo ? h('img', { src: l.photo.thumb, alt: '', loading: 'lazy', style: { background: l.photo.color } }) : h('div', { class: 'ph-empty' }, icon('image', 22)),
      h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'fw-5 clamp-2' }, l.title), h('div', { class: 'fw-6 mt8' }, priceText(l)),
        h('div', { class: 't-small t-muted mt8' }, h('span', { class: 'row g8', style: { alignItems: 'center', flexWrap: 'wrap' } }, icon('eye', 13), l.views || 0, icon('heart', 13), l.favs || 0, l.status === 'active' ? h('span', null, `· ${fmt.ago(l.published_at)}`) : h('span', { class: 'tag' }, st))))),
      h('div', { class: 'my-act' }, l.status === 'active' || l.status === 'reserved' ? h('a', { class: 'btn outline sm', href: `/edit/${l.id}` }, icon('edit', 14), 'Изменить') : l.status === 'rejected' ? h('a', { class: 'btn primary sm', href: `/edit/${l.id}` }, 'Исправить') : null,
        h('button', { class: 'btn ghost sm', on: { click: () => menu(l) } }, icon('more-v', 18))));
  }
  function menu(l) {
    const items = [];
    if (l.status === 'active') items.push({ label: 'Снять с публикации', icon: 'archive', onClick: () => setStatus(l, 'archived') });
    if (['archived', 'sold'].includes(l.status)) items.push({ label: 'Опубликовать снова', icon: 'refresh', onClick: () => setStatus(l, 'active') });
    if (l.status === 'active') items.push({ label: 'Отметить проданным', icon: 'check-c', onClick: () => setStatus(l, 'sold') });
    items.push({ label: 'Открыть', icon: 'box', onClick: () => router.navigate(`/l/${l.id}`) }, { label: 'Удалить', icon: 'trash', danger: true, onClick: async () => { if (!(await confirmDialog({ title: 'Удалить объявление?', text: 'Это действие нельзя отменить.', ok: 'Удалить', danger: true }))) return; try { await api.del(`/listings/${l.id}`); api.invalidate('/my'); router.dropCache(); load(); toastOk('Удалено'); } catch (e) { toastErr(e); } } });
    menuSheet(l.title, items);
  }
  async function setStatus(l, st) { try { await api.post(`/listings/${l.id}/status`, { status: st }); api.invalidate('/my'); router.dropCache(); toastOk('Готово'); load(); } catch (e) { toastErr(e); } }

  async function load() {
    list.replaceChildren(skeletonRows(4));
    try {
      if (tab === 'draft') {
        const r = await api.get('/drafts');
        list.replaceChildren(...(r.drafts.length ? r.drafts.map((d) => h('div', { class: 'card pad between' }, h('a', { href: `/new?draft=${d.id}`, class: 'grow' }, h('div', { class: 'fw-5' }, d.title || 'Без названия'), h('div', { class: 't-small t-muted' }, `Изменён ${fmt.ago(d.updated_at)}`)), h('button', { class: 'icon-btn', 'aria-label': 'Удалить черновик', on: { click: async () => { try { await api.del(`/drafts/${d.id}`); load(); } catch (e) { toastErr(e); } } } }, icon('trash', 20)))) : [emptyState({ icon: 'edit', title: 'Черновиков нет', text: 'Недописанные объявления сохраняются автоматически.' })]));
      } else {
        const r = await api.get('/my/listings', { status: tab }, { retry: 1 });
        const counts = r.counts || {}; Object.entries(counts).forEach(([k, n]) => bar.setCount(k, n || ''));
        list.replaceChildren(...(r.items.length ? r.items.map(item) : [emptyState({ icon: 'box', title: tab === 'active' ? 'Нет активных объявлений' : 'Здесь пока пусто', text: tab === 'moderation' ? 'Сюда попадают объявления, которые проверяет модератор.' : 'Опубликуйте объявление — это бесплатно.', action: tab === 'active' ? h('a', { class: 'btn primary mt16', href: '/new' }, icon('plus', 18), 'Подать объявление') : null })]));
      }
      ctx.ready();
    } catch (e) { list.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: 'Мои объявления', onShow({ resume }) { if (resume) load(); } };
}
