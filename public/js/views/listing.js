/* Страница объявления */
import { h, icon, fmt, priceText, unitText, CONDITIONS, PICKUPS, STATUS_LABELS, avatar, stars, linkify, copyText, plural } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { carousel, openGallery } from '../components/gallery.js';
import { priceChart, marketBar } from '../components/charts.js';
import { listingCard, heartButton, toggleCompare, inCompare } from '../components/card.js';
import { skeletonRows, sectionTitle, errorState, requireAuth } from '../components/common.js';
import { sheet, menuSheet, confirmDialog, toast, toastOk, toastErr, externalLinkWarning } from '../components/sheet.js';
import { reportSheet } from '../components/report.js';

const STATUS_NOTE = {
  sold: ['Объявление закрыто: товар продан', 'info'],
  archived: ['Объявление снято с публикации', 'warning'],
  moderation: ['Объявление на проверке у модератора. Оно появится в поиске после одобрения.', 'warning'],
  rejected: ['Модератор отклонил объявление. Исправьте его и отправьте повторно.', 'danger'],
  draft: ['Черновик — не опубликовано', 'info'],
};

export default function listingView(ctx) {
  const id = Number(ctx.params.id);
  const el = h('div', { class: 'view no-nav listing-page' });
  const body = h('div', null, h('div', { class: 'container' }, h('div', { class: 'sk', style: { height: '260px', borderRadius: '16px', marginTop: '60px' } }), h('div', { class: 'mt16' }, skeletonRows(3))));
  const floating = h('div', { class: 'float-top' });
  el.append(floating, body);
  let l = null;
  const offs = [];

  const back = h('button', { class: 'icon-btn glass', 'aria-label': 'Назад', on: { click: () => router.back('/') } }, icon('back', 22));
  floating.append(back);

  async function load() {
    try {
      const r = await api.get(`/listings/${id}`, null, { retry: 1 });
      l = r.listing; render(); document.title = `${l.title} — Сойдёмся`; ctx.ready();
    } catch (e) {
      body.replaceChildren(h('div', { class: 'container', style: { paddingTop: '90px' } }, e.status === 404 || e.status === 403
        ? errorState({ message: e.message || 'Объявление не найдено или удалено' }, null) : errorState(e, load)));
      ctx.ready();
    }
  }

  function render() {
    const photos = l.photos || [];
    const share = async () => {
      const url = `${location.origin}/l/${l.id}`;
      if (navigator.share) { try { await navigator.share({ title: l.title, text: `${l.title} — ${priceText(l)}`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await copyText(url); toastOk('Ссылка скопирована'); } catch { toast(url); }
    };
    const more = () => menuSheet('Действия', [
      { label: inCompare(l.id) ? 'Убрать из сравнения' : 'Добавить к сравнению', icon: 'compare', onClick: () => toggleCompare(l.id) },
      store.user && !l.own ? { label: 'В подборку', icon: 'folder', onClick: addToCollection } : null,
      { label: 'Скопировать ссылку', icon: 'link', onClick: async () => { try { await copyText(`${location.origin}/l/${l.id}`); toastOk('Ссылка скопирована'); } catch { /* ignore */ } } },
      !l.own ? { label: 'Пожаловаться на объявление', icon: 'flag', danger: true, onClick: () => reportSheet({ type: 'listing', id: l.id, title: 'Жалоба на объявление' }) } : null,
      !l.own && store.user ? { label: 'Заблокировать продавца', icon: 'block', danger: true, onClick: blockSeller } : null,
    ]);
    floating.replaceChildren(back, h('div', { class: 'row g8' },
      !l.own ? heartButton(l.id, { large: true }) : null,
      h('button', { class: 'icon-btn glass', 'aria-label': 'Поделиться', on: { click: share } }, icon('share', 21)),
      h('button', { class: 'icon-btn glass', 'aria-label': 'Ещё', on: { click: more } }, icon('more-v', 22))));
    floating.querySelectorAll('.heart-btn').forEach((b) => b.classList.add('glass'));

    const gallery = photos.length ? carousel(photos, { alt: l.title, onOpen: (i) => openGallery(photos, i, { title: l.title }) }) : h('div', { class: 'carousel empty-ph' }, icon('image', 48));
    const note = STATUS_NOTE[l.status];
    const statusBar = note ? h('div', { class: ['alert', note[1]], style: { marginTop: '12px' } }, icon(note[1] === 'danger' ? 'warning' : 'info', 20), h('div', null, note[0], l.moderation_note ? h('div', { class: 't-small' }, l.moderation_note) : null)) : l.status === 'reserved' ? h('div', { class: 'alert info', style: { marginTop: '12px' } }, icon('clock', 20), h('div', null, 'Товар забронирован под сделку. Если она не состоится, он снова станет доступен.')) : null;

    const dropPct = l.old_price && l.price ? Math.round((1 - l.price / l.old_price) * 100) : 0;
    const main = h('div', { class: 'l-main' },
      h('div', { class: 'l-price-row' }, h('div', { class: 'l-price' }, priceText(l), unitText(l) ? h('span', { class: 'unit' }, unitText(l)) : null),
        l.old_price ? h('span', { class: 'old' }, fmt.money(l.old_price)) : null, dropPct >= 3 ? h('span', { class: 'drop' }, `−${dropPct}%`) : null),
      h('h1', { class: 'l-title' }, l.title),
      h('div', { class: 'chips wrapped mt8 tagrow' },
        l.is_demo ? h('span', { class: 'tag demo' }, 'Демо-объявление') : null,
        l.kind === 'wanted' ? h('span', { class: 'tag info' }, 'Куплю') : null,
        l.condition && l.kind !== 'wanted' ? h('span', { class: 'tag' }, CONDITIONS[l.condition]) : null,
        l.bargain || l.price_type === 'negotiable' ? h('span', { class: 'tag bargain' }, 'Торг уместен') : null,
        l.delivery ? h('span', { class: 'tag' }, icon('truck', 13), 'Доставка') : null,
        l.pickup ? h('span', { class: 'tag' }, PICKUPS[l.pickup] || '') : null),
      h('div', { class: 'l-meta' }, icon('location', 16), `${l.city}${l.region && l.region !== l.city ? `, ${l.region}` : ''}`, h('i', { class: 'dot' }), fmt.ago(l.published_at || l.created_at), h('i', { class: 'dot' }), icon('eye', 14), fmt.num(l.views)),
      statusBar,
      l.is_demo ? h('div', { class: 'alert warning', style: { marginTop: '12px' } }, icon('info', 20), h('div', null, 'Это демонстрационное объявление, оно создано для знакомства с сервисом. Написать продавцу и совершить сделку нельзя.')) : null,
      l.warnings && l.warnings.length ? h('div', { class: 'alert warning', style: { marginTop: '12px' } }, icon('warning', 20), h('div', null, h('b', null, 'Осторожно: '), l.warnings.join('. '))) : null);

    const sections = [];
    if (l.exchange_for) sections.push(h('section', { class: 'card pad mt12' }, h('div', { class: 'l-h' }, icon('swap', 18), 'Готов обменять на'), h('div', null, l.exchange_for)));
    if (l.items && l.items.length) sections.push(h('section', { class: 'card pad mt12' }, h('div', { class: 'l-h' }, icon('package', 18), `Состав: ${l.items.length} ${plural(l.items.length, 'позиция', 'позиции', 'позиций')}`),
      h('div', { class: 'items-list' }, l.items.map((it) => h('div', { class: 'item-row' }, h('span', { class: 'grow' }, it.title, it.qty > 1 ? h('span', { class: 't-muted' }, ` × ${it.qty}`) : null), it.price !== null && it.price !== undefined ? h('b', null, fmt.money(it.price)) : null)))));
    sections.push(h('section', { class: 'mt16' }, h('div', { class: 'l-h' }, 'Описание'), h('div', { class: 'desc' }, descNodes(l.description))));
    if (l.attrs && l.attrs.length) sections.push(h('section', { class: 'mt16' }, h('div', { class: 'l-h' }, 'Характеристики'), h('dl', { class: 'kv' }, l.attrs.map((a) => [h('dt', null, a.label), h('dd', null, String(a.value))]))));

    // История цены и честная оценка рынка
    const hist = (l.price_history || []).filter((p) => p.price !== null);
    const priceBlock = h('section', { class: 'card pad mt16' }, h('div', { class: 'l-h' }, icon('chart', 18), 'Цена на рынке'));
    const m = l.market;
    if (m && m.available) {
      const verdict = { below: ['Ниже типичных цен', 'success'], fair: ['В пределах рынка', 'info'], above: ['Выше типичных цен', 'warning'] }[m.verdict];
      priceBlock.append(h('div', { class: 'row g8', style: { alignItems: 'center' } }, h('span', { class: ['tag', verdict[1]] }, verdict[0]), h('span', { class: 't-small t-muted' }, `по ${m.count} ${plural(m.count, 'похожему объявлению', 'похожим объявлениям', 'похожим объявлениям')}${m.completed_deals ? `, ${m.completed_deals} завершённых сделок` : ''}`)),
        marketBar({ low: m.low, high: m.high, median: m.median, price: l.price }),
        h('div', { class: 't-small t-muted mt8' }, 'Диапазон — средние 50% цен похожих объявлений. Оценка ориентировочная и не учитывает состояние и комплектацию.'));
    } else if (l.kind === 'sell' && l.price) {
      priceBlock.append(h('div', { class: 'alert' }, icon('info', 18), h('div', null, m && m.reason === 'insufficient_data' ? `Рыночную оценку не показываем: для неё нужно не менее ${m.needed || 5} похожих объявлений, пока данных недостаточно.` : 'Для этого типа объявлений рыночная оценка не рассчитывается.')));
    }
    if (hist.length) priceBlock.append(h('div', { class: 'mt12' }, h('div', { class: 't-small t-muted mb8' }, hist.length > 1 ? 'История цены этого объявления' : 'Цена не менялась с момента публикации'), priceChart(hist)));
    if (priceBlock.children.length > 1) sections.push(priceBlock);

    // Продавец
    const s = l.seller;
    const sellerCard = h('a', { class: 'card pad mt16 seller-card', href: `/u/${s.id}` },
      avatar(s, 52),
      h('div', { class: 'grow' }, h('div', { class: 'fw-6 clamp-1' }, s.name, s.trusted ? h('span', { class: 'trust', title: 'Надёжный продавец: не менее 5 сделок, оценки от 3 разных людей, средняя от 4,5' }, icon('shield-ok', 16)) : null),
        h('div', { class: 'rate-line' }, s.rating ? [stars(s.rating, 13), h('b', null, s.rating), h('span', { class: 't-muted' }, `${s.reviews} ${plural(s.reviews, 'отзыв', 'отзыва', 'отзывов')}`)] : h('span', { class: 't-muted' }, 'Пока нет оценок'), h('i', { class: 'dot' }), h('span', { class: 't-muted' }, `${s.deals} ${plural(s.deals, 'сделка', 'сделки', 'сделок')}`)),
        h('div', { class: 't-small t-muted' }, `На сервисе ${fmt.since(s.created_at)}${s.last_seen ? ` · был(а) ${fmt.ago(s.last_seen)}` : ''}`)),
      icon('back', 18, 'rot180 t-muted'));
    sections.push(sellerCard);
    if (s.is_demo) sections.push(h('div', { class: 't-small t-muted', style: { margin: '6px 4px 0' } }, 'Демо-продавец: профиль и отзывы созданы для демонстрации.'));

    sections.push(h('section', { class: 'card pad mt12 safety' }, h('div', { class: 'l-h' }, icon('shield', 18), 'Безопасная сделка'),
      h('ul', { class: 'tips' }, ['Не переводите предоплату незнакомым людям и не называйте коды из SMS.', 'Договаривайтесь о цене в чате «Сойдёмся» — там сохраняется вся история.', 'Проверяйте товар при встрече до передачи денег.', 'Не переходите по ссылкам «для оплаты» — это признак мошенничества.'].map((t) => h('li', null, t)))));

    if (l.reviews && l.reviews.length) sections.push(h('section', { class: 'mt16' }, sectionTitle('Отзывы о продавце', { action: h('a', { class: 'link-more', href: `/u/${s.id}#reviews` }, 'Все', icon('back', 14, 'rot180')) }),
      h('div', { class: 'col g8' }, l.reviews.slice(0, 3).map((r) => reviewCard(r)))));

    const similarBox = h('section', { class: 'mt16', hidden: true }); sections.push(similarBox);
    api.get(`/listings/${l.id}/similar`, null, { ttl: 60 }).then((r) => {
      if (!r.items.length) return;
      similarBox.hidden = false; similarBox.append(sectionTitle('Похожие объявления'), h('div', { class: 'grid' }, r.items.slice(0, 6).map((x) => listingCard(x))));
    }).catch(() => {});

    const bar = actionBar();
    body.replaceChildren(h('div', { class: 'l-layout' }, h('div', { class: 'l-gallery' }, gallery), h('div', { class: 'container l-info' }, main, ...sections)), bar);
  }

  function descNodes(text) { return linkify(text || '', (url) => externalLinkWarning(url)); }

  function reviewCard(r) {
    return h('div', { class: 'card pad review' }, h('div', { class: 'row g8', style: { alignItems: 'center' } }, avatar(r.author, 32), h('div', { class: 'grow' }, h('div', { class: 'fw-6 t-small' }, r.author.name), h('div', { class: 'row g8', style: { alignItems: 'center' } }, stars(r.rating, 12), h('span', { class: 't-small t-muted' }, `${r.role === 'seller' ? 'Покупатель' : 'Продавец'} · ${fmt.date(r.created_at)}`))),),
      r.text ? h('p', { class: 'mt8' }, r.text) : null, r.reply ? h('div', { class: 'reply' }, h('b', null, 'Ответ продавца: '), r.reply) : null);
  }

  async function contact(offer) {
    if (!requireAuth('Войдите, чтобы написать продавцу')) return;
    if (l.is_demo) { toast('Демонстрационное объявление: написать продавцу нельзя', { type: 'warning' }); return; }
    try {
      const r = await api.post('/conversations', { listing_id: l.id });
      router.navigate(`/messages/${r.conversation.id}${offer ? '?offer=1' : ''}`);
    } catch (e) { toastErr(e); }
  }

  function actionBar() {
    if (l.own) {
      const editable = !['removed'].includes(l.status);
      return h('div', { class: 'action-bar' },
        h('button', { class: 'btn outline', on: { click: ownerMenu } }, icon('settings', 18), 'Статус'),
        editable ? h('a', { class: 'btn primary grow', href: `/edit/${l.id}` }, icon('edit', 18), 'Редактировать') : null);
    }
    if (!['active', 'reserved'].includes(l.status)) return h('div', { class: 'action-bar' }, h('div', { class: 't-muted grow', style: { textAlign: 'center' } }, l.status === 'sold' ? 'Товар продан' : 'Объявление недоступно'));
    const canOffer = l.kind === 'sell' && l.price && l.price_type !== 'free' && (l.bargain || l.price_type === 'negotiable' || true);
    const conv = l.conversation_id;
    return h('div', { class: 'action-bar' },
      l.seller.phone ? h('button', { class: 'btn outline icon-only', 'aria-label': 'Телефон', on: { click: showPhone } }, icon('phone', 20)) : null,
      canOffer ? h('button', { class: 'btn outline grow', on: { click: () => contact(true) } }, icon('handshake', 19), 'Предложить цену') : null,
      h('button', { class: 'btn primary grow', on: { click: () => (conv ? router.navigate(`/messages/${conv}`) : contact(false)) } }, icon('chat', 19), conv ? 'Открыть чат' : l.kind === 'wanted' ? 'Откликнуться' : 'Написать'));
  }

  function showPhone() {
    sheet({ title: 'Телефон продавца', body: h('div', null, h('div', { class: 'alert warning' }, icon('warning', 20), h('div', null, 'Договаривайтесь и о цене, и об оплате в чате: там сохраняется история. Не переводите предоплату по звонку.')),
      h('a', { class: 'btn primary block mt16', href: `tel:${l.seller.phone}` }, icon('phone', 19), l.seller.phone)) });
  }

  function ownerMenu() {
    const items = [];
    const st = l.status;
    if (st === 'active') items.push({ label: 'Отметить забронированным', icon: 'clock', onClick: () => setStatus('reserved') }, { label: 'Отметить проданным', icon: 'check-c', onClick: () => setStatus('sold') }, { label: 'Снять с публикации', icon: 'archive', onClick: () => setStatus('archived') });
    if (st === 'reserved') items.push({ label: 'Снять бронь', icon: 'rotate', onClick: () => setStatus('active') }, { label: 'Отметить проданным', icon: 'check-c', onClick: () => setStatus('sold') }, { label: 'Снять с публикации', icon: 'archive', onClick: () => setStatus('archived') });
    if (['archived', 'sold'].includes(st)) items.push({ label: 'Опубликовать снова', icon: 'refresh', onClick: () => setStatus('active') });
    if (['moderation', 'rejected'].includes(st)) items.push({ label: 'Снять с публикации', icon: 'archive', onClick: () => setStatus('archived') });
    items.push({ label: 'Статистика и отклики', icon: 'chart', onClick: () => router.navigate('/my/dashboard') }, { label: 'Удалить объявление', icon: 'trash', danger: true, onClick: remove });
    menuSheet('Управление объявлением', items);
  }
  async function setStatus(target) {
    if (target === 'sold' && !(await confirmDialog({ title: 'Отметить проданным?', text: 'Объявление закроется. Если вы продали товар через чат — подтвердите сделку там, чтобы получить отзыв и повысить репутацию.', ok: 'Отметить' }))) return;
    try { const r = await api.post(`/listings/${l.id}/status`, { status: target }); l = r.listing; api.invalidate('/my'); router.dropCache(); render(); toastOk(r.status === 'moderation' ? 'Отправлено на проверку' : 'Статус обновлён'); } catch (e) { toastErr(e); }
  }
  async function remove() {
    if (!(await confirmDialog({ title: 'Удалить объявление?', text: 'Его нельзя будет восстановить. Диалоги по объявлению сохранятся.', ok: 'Удалить', danger: true }))) return;
    try { await api.del(`/listings/${l.id}`); router.dropCache(); toastOk('Объявление удалено'); router.navigate('/my/listings', { replace: true }); } catch (e) { toastErr(e); }
  }
  async function blockSeller() {
    if (!(await confirmDialog({ title: `Заблокировать ${l.seller.name}?`, text: 'Вы не будете видеть объявления этого продавца, а он не сможет писать вам. Разблокировать можно в настройках.', ok: 'Заблокировать', danger: true }))) return;
    try { await api.put(`/blocks/${l.seller.id}`, {}); api.clearCache(); router.dropCache(); toastOk('Пользователь заблокирован'); router.back('/'); } catch (e) { toastErr(e); }
  }
  async function addToCollection() {
    let cols; try { cols = (await api.get('/collections')).collections; } catch (e) { toastErr(e); return; }
    const s = sheet({ title: 'В подборку', body: (sh) => h('div', null,
      cols.map((c) => h('button', { class: 'menu-item', on: { click: async () => { try { await api.put(`/collections/${c.id}/items/${l.id}`, {}); sh.close(); toastOk(`Добавлено в «${c.title}»`); } catch (e) { toastErr(e); } } } }, icon('folder', 22), h('span', { class: 'grow' }, c.title, h('div', { class: 's' }, `${c.n} шт.`)))),
      h('button', { class: 'menu-item', on: { click: async () => {
        const { promptDialog } = await import('../components/sheet.js'); sh.close(); await new Promise((r) => setTimeout(r, 260));
        const t = await promptDialog({ title: 'Новая подборка', placeholder: 'Например, «Для дачи»', maxlength: 60, required: true, ok: 'Создать' }); if (!t) return;
        try { const c = await api.post('/collections', { title: t }); await api.put(`/collections/${c.collection.id}/items/${l.id}`, {}); toastOk('Подборка создана'); } catch (e) { toastErr(e); }
      } } }, icon('plus', 22), h('span', { class: 'grow' }, 'Новая подборка'))) });
    return s;
  }

  offs.push(bus.on('compare', () => {}));
  load();
  // обновление статусов в реальном времени
  offs.push(bus.on('ws:deal', (d) => { if (d && d.deal && d.deal.listing_id === id) load(); }));
  return { el, title: '', destroy() { offs.forEach((o) => o()); } };
}
