/* Подборки: свои и публичные */
import { h, icon, avatar, plural } from '../core/dom.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { topbar, emptyState, errorState, skeletonGrid, skeletonRows } from '../components/common.js';
import { listingCard } from '../components/card.js';
import { menuSheet, promptDialog, confirmDialog, toast, toastOk, toastErr } from '../components/sheet.js';
import { copyText } from '../core/dom.js';

export default function collectionsView(ctx) {
  const body = h('div', { class: 'container' });
  const add = h('button', { class: 'icon-btn', 'aria-label': 'Новая подборка', on: { click: async () => { const t = await promptDialog({ title: 'Новая подборка', placeholder: 'Название', maxlength: 60, required: true, ok: 'Создать' }); if (!t) return; try { await api.post('/collections', { title: t }); load(); } catch (e) { toastErr(e); } } } }, icon('plus', 22));
  const el = h('div', { class: 'view' }, topbar({ title: 'Мои подборки', backTo: '/profile', actions: [add] }), body);
  async function load() {
    body.replaceChildren(skeletonRows(3));
    try {
      const r = await api.get('/collections');
      body.replaceChildren(r.collections.length ? h('div', { class: 'grid mt12' }, r.collections.map((c) => h('a', { class: 'card collection-tile', href: `/collections/${c.id}` }, c.thumb ? h('img', { src: c.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'ph-empty' }, icon('folder', 30)), h('div', { class: 'pad' }, h('div', { class: 'fw-6 clamp-1' }, c.title), h('div', { class: 't-small t-muted' }, `${c.n} шт.`, c.is_public ? ' · публичная' : ''))))) : emptyState({ icon: 'folder', title: 'Подборок пока нет', text: 'Собирайте объявления по темам — например, «Для ремонта» или «Подарки». Подборкой можно поделиться.', action: h('button', { class: 'btn primary mt16', on: { click: () => add.click() } }, 'Создать подборку') }));
      ctx.ready();
    } catch (e) { body.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: 'Подборки' };
}

export function collectionView(ctx) {
  const id = Number(ctx.params.id); const body = h('div', { class: 'container' }); let c = null;
  const bar = h('div'); const el = h('div', { class: 'view' }, bar, body);
  async function load() {
    try {
      const r = await api.get(`/collections/${id}`); c = r.collection; const own = store.user && store.user.id === c.owner.id;
      bar.replaceChildren(topbar({ title: c.title, sub: own ? null : `от ${c.owner.name}`, backTo: own ? '/collections' : '/', actions: own ? [h('button', { class: 'icon-btn', 'aria-label': 'Настройки подборки', on: { click: () => menuSheet('Подборка', [
        { label: 'Переименовать', icon: 'edit', onClick: async () => { const t = await promptDialog({ title: 'Название', value: c.title, maxlength: 60, required: true }); if (!t) return; try { await api.patch(`/collections/${id}`, { title: t }); load(); } catch (e) { toastErr(e); } } },
        { label: c.is_public ? 'Сделать приватной' : 'Опубликовать по ссылке', icon: c.is_public ? 'lock' : 'globe', onClick: async () => { try { await api.patch(`/collections/${id}`, { is_public: !c.is_public }); toastOk(c.is_public ? 'Подборка скрыта' : 'Подборка доступна по ссылке'); load(); } catch (e) { toastErr(e); } } },
        c.is_public ? { label: 'Скопировать ссылку', icon: 'link', onClick: () => copyText(`${location.origin}/collections/${id}`).then(() => toastOk('Ссылка скопирована')).catch(() => {}) } : null,
        { label: 'Удалить подборку', icon: 'trash', danger: true, onClick: async () => { if (!(await confirmDialog({ title: 'Удалить подборку?', ok: 'Удалить', danger: true }))) return; try { await api.del(`/collections/${id}`); router.navigate('/collections', { replace: true }); } catch (e) { toastErr(e); } } }]) } }, icon('more-v', 22))] : [] }));
      body.replaceChildren(r.items.length ? h('div', { class: 'grid mt12' }, r.items.map((l) => { const card = listingCard(l); if (own) { const x = h('button', { class: 'chip sm card-x', 'aria-label': 'Убрать из подборки', on: { click: async (e) => { e.preventDefault(); try { await api.del(`/collections/${id}/items/${l.id}`); card.remove(); } catch (er) { toastErr(er); } } } }, icon('close', 14)); card.append(x); } return card; })) : emptyState({ icon: 'folder', title: 'Подборка пуста', text: 'Добавляйте объявления через меню «⋯» на странице объявления.' }));
      document.title = `${c.title} — Сойдёмся`; ctx.ready();
    } catch (e) { bar.replaceChildren(topbar({ title: 'Подборка' })); body.replaceChildren(errorState(e, load)); ctx.ready(); }
  }
  load(); return { el, title: '' };
}
