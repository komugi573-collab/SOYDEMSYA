/* Чат: сообщения, фото, ответы, правка/удаление, «печатает…», торг и сделка прямо в диалоге */
import { h, icon, fmt, avatar, linkify, copyText, debounce, throttle, uid as mkUid, priceText } from '../core/dom.js';
import { store, bus } from '../core/store.js';
import { api, compressImage, API_BASE, DEVICE_MODE, getToken } from '../core/api.js';
import { realtime } from '../core/ws.js';
import { router } from '../core/router.js';
import { openGallery } from '../components/gallery.js';
import { menuSheet, confirmDialog, toast, toastErr, toastOk, externalLinkWarning, sheet } from '../components/sheet.js';
import { amountSheet, offerBubble, dealBanner, bargainTimeline, reviewSheet, OFFER_STATUS } from '../components/deal-ui.js';
import { reportSheet } from '../components/report.js';
import { errorState } from '../components/common.js';

const QUICK = ['Здравствуйте! Ещё продаётся?', 'Можно посмотреть товар сегодня?', 'Какой минимальный торг?', 'Где и когда удобно встретиться?'];
const blobCache = new Map();

/** Фото чата защищены: в режиме устройства (Bearer) загружаем через fetch с заголовком */
function chatImg(url, alt = '') {
  const img = h('img', { alt, loading: 'lazy', decoding: 'async', draggable: false });
  if (!DEVICE_MODE) { img.src = url; return img; }
  if (blobCache.has(url)) { img.src = blobCache.get(url); return img; }
  fetch(`${API_BASE}${url}`, { headers: { Authorization: `Bearer ${getToken()}` } }).then((r) => r.blob()).then((b) => { const u = URL.createObjectURL(b); blobCache.set(url, u); img.src = u; }).catch(() => {});
  return img;
}

export default function chatView(ctx) {
  const convId = Number(ctx.params.id);
  const me = store.user;
  let conv = null; let listing = null; let deal = null; let offers = new Map(); let msgs = []; let hasMore = false; let loadingMore = false; let otherReadId = 0;
  let replyTo = null; let editing = null; let typingTimer = 0; let stickBottom = true; let destroyed = false;
  const offs = [];

  /* --- Каркас --- */
  const headMain = h('a', { class: 'chat-who', href: '#', on: { click: (e) => { e.preventDefault(); conv && router.navigate(`/u/${conv.other.id}`); } } }, h('div', { class: 'sk', style: { width: '40px', height: '40px', borderRadius: '50%' } }), h('div', null, h('div', { class: 'sk sk-line', style: { width: '120px' } })));
  const moreBtn = h('button', { class: 'icon-btn', 'aria-label': 'Меню диалога', on: { click: () => convMenu() } }, icon('more-v', 22));
  const header = h('header', { class: 'chat-head' }, h('button', { class: 'icon-btn', 'aria-label': 'Назад', on: { click: () => router.back('/messages') } }, icon('back', 22)), headMain, moreBtn);
  const listingStrip = h('a', { class: 'chat-listing', hidden: true, href: '#' });
  const bannerBox = h('div', { class: 'chat-banner' });
  const list = h('div', { class: 'chat-list' });
  const scroller = h('div', { class: 'chat-scroll' }, h('div', { class: 'chat-inner' }, list));
  const typingEl = h('div', { class: 'typing', hidden: true }, h('span', null, 'печатает'), h('i'), h('i'), h('i'));
  const replyBar = h('div', { class: 'reply-bar', hidden: true });
  const input = h('textarea', { class: 'chat-input', rows: 1, maxlength: 2000, placeholder: 'Сообщение', 'aria-label': 'Сообщение', enterkeyhint: 'send' });
  const fileIn = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic', hidden: true, on: { change: () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) sendImage(f); } } });
  const attachBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Прикрепить фото', on: { click: () => fileIn.click() } }, icon('camera', 22));
  const sendBtn = h('button', { class: 'send-btn', type: 'button', 'aria-label': 'Отправить', disabled: true, on: { click: () => submit() } }, icon('send', 20));
  const offerBtn = h('button', { class: 'chip', type: 'button', hidden: true, on: { click: () => newOffer() } }, icon('handshake', 16), 'Предложить цену');
  const quick = h('div', { class: 'chips scroll chat-quick', hidden: true }, offerBtn, QUICK.map((q) => h('button', { class: 'chip', type: 'button', on: { click: () => { input.value = q; autoGrow(); submit(); } } }, q)));
  const composer = h('div', { class: 'composer' }, replyBar, quick, h('div', { class: 'composer-row' }, attachBtn, input, sendBtn), fileIn);
  const blockedBar = h('div', { class: 'chat-blocked', hidden: true });
  const el = h('div', { class: 'view no-nav chat-view' }, header, listingStrip, bannerBox, scroller, typingEl, composer, blockedBar);

  /* --- Высота под клавиатуру --- */
  const vv = window.visualViewport;
  const fit = () => { const hh = vv ? vv.height : window.innerHeight; el.style.height = `${hh}px`; if (stickBottom) toBottom(); };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', () => { window.scrollTo(0, 0); }); }
  fit();

  const toBottom = (smooth) => { scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); };
  scroller.addEventListener('scroll', () => {
    stickBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    if (scroller.scrollTop < 140 && hasMore && !loadingMore) loadOlder();
  }, { passive: true });

  const autoGrow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(140, input.scrollHeight)}px`; sendBtn.disabled = !input.value.trim(); };
  const sendTyping = throttle(() => realtime.send('typing', { conv_id: convId }), 2500);
  input.addEventListener('input', () => { autoGrow(); if (input.value) sendTyping(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); submit(); } if (e.key === 'Escape') { cancelCompose(); } });
  input.addEventListener('focus', () => setTimeout(() => stickBottom && toBottom(), 250));

  /* --- Рендер сообщений --- */
  const dayLabel = (ts) => { const d = new Date(ts * 1000); const t = new Date(); const y = new Date(Date.now() - 86400000); const same = (a, b) => a.toDateString() === b.toDateString(); return same(d, t) ? 'Сегодня' : same(d, y) ? 'Вчера' : fmt.date(ts); };
  function bubble(m) {
    const mine = m.sender_id === me.id;
    if (m.type === 'system') return h('div', { class: 'msg-system', 'data-id': m.id }, icon('info', 14), h('span', null, m.body));
    if (m.type === 'offer') {
      const o = offers.get(m.offer && m.offer.id) || m.offer;
      return h('div', { class: ['msg-row', mine ? 'mine' : 'theirs', 'offer-row'], 'data-id': m.id }, offerBubble(m, o, { me: me.id, listing, actions: offerActions }), h('div', { class: 'msg-time' }, fmt.time(m.created_at)));
    }
    const node = h('div', { class: ['bubble', m.deleted && 'deleted', m.pending && 'pending', m.failed && 'failed'] });
    if (m.reply) node.append(h('div', { class: 'reply-quote', on: { click: () => jumpTo(m.reply.id) } }, h('b', null, m.reply.sender_id === me.id ? 'Вы' : conv.other.name), h('span', { class: 'clamp-1' }, m.reply.body)));
    if (m.deleted) node.append(h('i', { class: 't-muted' }, 'Сообщение удалено'));
    else {
      if (m.type === 'image') {
        const im = chatImg(m.image_thumb || m.image, 'Фото из чата');
        node.append(h('button', { class: 'chat-photo', type: 'button', 'aria-label': 'Открыть фото', on: { click: () => openChatPhoto(m) } }, im));
      }
      if (m.body) node.append(h('div', { class: 'msg-text' }, linkify(m.body, (u) => externalLinkWarning(u))));
    }
    const meta = h('div', { class: 'msg-meta' }, m.edited && !m.deleted ? h('span', null, 'изм.') : null, h('span', null, fmt.time(m.created_at)),
      mine && !m.deleted ? (m.failed ? h('button', { class: 'retry', on: { click: () => resend(m) } }, 'Повторить') : m.pending ? icon('clock', 12) : icon(m.read ? 'check-all' : 'check', 14, m.read ? 'ticks read' : 'ticks')) : null);
    node.append(meta);
    const row = h('div', { class: ['msg-row', mine ? 'mine' : 'theirs'], 'data-id': m.id }, node);
    if (m.warnings && m.warnings.length) row.append(h('div', { class: 'msg-warn' }, icon('warning', 15), h('span', null, `Осторожно: ${m.warnings.join('; ')}. Не переводите деньги и не переходите по ссылкам.`)));
    else if (m.links && m.links.length && !mine) row.append(h('div', { class: 'msg-warn soft' }, icon('info', 14), h('span', null, `Ссылка на ${m.links.join(', ')} — проверяйте адрес перед переходом.`)));
    if (!m.deleted && !m.pending) { let pressTimer; const open = () => msgMenu(m); node.addEventListener('contextmenu', (e) => { e.preventDefault(); open(); }); node.addEventListener('pointerdown', () => { pressTimer = setTimeout(open, 480); }); ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach((ev) => node.addEventListener(ev, () => clearTimeout(pressTimer))); node.addEventListener('dblclick', () => startReply(m)); }
    return row;
  }
  function redraw(keepBottom = true) {
    const prevH = scroller.scrollHeight; const prevTop = scroller.scrollTop;
    const frag = document.createDocumentFragment(); let lastDay = '';
    for (const m of msgs) {
      const d = dayLabel(m.created_at);
      if (d !== lastDay) { frag.append(h('div', { class: 'day-sep' }, h('span', null, d))); lastDay = d; }
      frag.append(bubble(m));
    }
    if (!msgs.length && conv) frag.append(h('div', { class: 'chat-empty' }, h('div', { class: 'em-ico' }, icon('chat', 30)), h('h3', null, 'Начните диалог'), h('p', null, 'Задайте вопрос о товаре или предложите свою цену. Все договорённости сохраняются в чате.')));
    if (hasMore) frag.prepend(h('div', { class: 'load-older' }, h('div', { class: 'spinner' })));
    list.replaceChildren(frag);
    if (keepBottom && stickBottom) toBottom(); else if (!keepBottom) scroller.scrollTop = prevTop + (scroller.scrollHeight - prevH);
    updateOfferBtn();
  }
  function replaceMsg(m) { const i = msgs.findIndex((x) => x.id === m.id || (m.tmp && x.tmp === m.tmp)); if (i >= 0) msgs[i] = m; else msgs.push(m); }

  /* --- Загрузка --- */
  async function load() {
    try {
      const [c, mm] = await Promise.all([api.get(`/conversations/${convId}`, null, { retry: 1 }), api.get(`/conversations/${convId}/messages`, { limit: 40 }, { retry: 1 })]);
      conv = c.conversation; listing = c.listing; deal = c.deal; offers = new Map((c.offers || []).map((o) => [o.id, o]));
      msgs = mm.messages; hasMore = mm.has_more; otherReadId = mm.other_read_id || 0;
      drawHeader(); drawBanner(); redraw(); toBottom(); markRead(); ctx.ready();
      document.title = `${conv.other.name} — Сойдёмся`;
      if (ctx.query.offer && conv.role === 'buyer') { setTimeout(newOffer, 400); router.setQuery({}); }
      else if (!ctx.query.offer) setTimeout(() => { if (window.matchMedia('(hover: hover)').matches) input.focus(); }, 200);
    } catch (e) {
      el.replaceChildren(h('div', { class: 'container', style: { paddingTop: '90px' } }, errorState(e, () => router.reload()), h('div', { class: 'center mt16' }, h('a', { class: 'btn outline', href: '/messages' }, 'К сообщениям'))));
      ctx.ready();
    }
  }
  async function loadOlder() {
    if (!msgs.length) return; loadingMore = true;
    try { const first = msgs.find((m) => m.id && !m.tmp); const r = await api.get(`/conversations/${convId}/messages`, { limit: 40, before: first.id }); msgs = r.messages.concat(msgs); hasMore = r.has_more; redraw(false); } catch (e) { toastErr(e); } finally { loadingMore = false; }
  }
  const markRead = debounce(() => { const last = [...msgs].reverse().find((m) => m.id && !m.tmp); if (!last || document.hidden) return; realtime.send('read', { conv_id: convId, up_to: last.id }); api.post(`/conversations/${convId}/read`, { up_to: last.id }).then(() => { if (conv && conv.unread) { store.unreadMsgs = Math.max(0, store.unreadMsgs - conv.unread); conv.unread = 0; bus.emit('badges'); } }).catch(() => {}); }, 250);

  function drawHeader() {
    const o = conv.other;
    headMain.replaceChildren(h('span', { class: 'av-wrap' }, avatar(o, 40), o.online ? h('i', { class: 'online-dot' }) : null), h('div', { class: 'grow' }, h('div', { class: 'fw-6 clamp-1' }, o.name), h('div', { class: 't-small t-muted clamp-1', id: 'chat-sub' }, o.online ? 'в сети' : o.last_seen ? `был(а) ${fmt.ago(o.last_seen)}` : conv.role === 'buyer' ? 'Продавец' : 'Покупатель')));
    if (listing) {
      listingStrip.hidden = false; listingStrip.href = `/l/${listing.id}`;
      listingStrip.replaceChildren(conv.listing && conv.listing.thumb ? h('img', { src: conv.listing.thumb, alt: '', loading: 'lazy' }) : h('span', { class: 'ls-ph' }, icon('image', 18)), h('div', { class: 'grow' }, h('div', { class: 'fw-5 clamp-1' }, listing.title), h('div', { class: 't-small' }, h('b', null, priceText(listing)), ['sold', 'archived', 'removed'].includes(listing.status) ? h('span', { class: 'tag muted', style: { marginLeft: '8px' } }, listing.status === 'sold' ? 'Продано' : 'Недоступно') : listing.status === 'reserved' ? h('span', { class: 'tag info', style: { marginLeft: '8px' } }, 'Бронь') : null)), icon('back', 16, 'rot180 t-muted'));
    }
    const blocked = conv.blocked_by_me || conv.blocked_me;
    blockedBar.hidden = !blocked; composer.hidden = !!blocked;
    if (blocked) blockedBar.replaceChildren(icon('block', 18), conv.blocked_by_me ? 'Вы заблокировали этого пользователя. ' : 'Пользователь ограничил переписку. ', conv.blocked_by_me ? h('button', { class: 'link', on: { click: unblock } }, 'Разблокировать') : null);
  }
  function drawBanner() {
    const kids = [];
    const b = dealBanner(deal, { onChange: (d) => { deal = d; api.invalidate('/conversations'); refreshAfterDeal(); }, openReview: (d) => reviewSheet(d, (nd) => { deal = nd; drawBanner(); }), openDeal: () => timelineSheet() });
    if (b) kids.push(b);
    const pend = [...offers.values()].find((o) => o.status === 'pending' && o.expires_at > Math.floor(Date.now() / 1000));
    if (!deal || deal.status === 'cancelled') { if (pend) kids.push(pendingStrip(pend)); }
    bannerBox.replaceChildren(...kids);
    updateOfferBtn();
  }
  function pendingStrip(o) {
    const mine = o.from_id === me.id;
    return h('div', { class: 'pending-strip', on: { click: () => timelineSheet() } }, icon('handshake', 18), h('div', { class: 'grow' }, h('b', null, fmt.money(o.amount)), h('span', { class: 't-small t-muted' }, mine ? ' · ждём ответа' : ' · ждёт вашего ответа')), icon('back', 16, 'rot180 t-muted'));
  }
  async function refreshAfterDeal() {
    try { const c = await api.get(`/conversations/${convId}`); deal = c.deal; listing = c.listing; offers = new Map(c.offers.map((o) => [o.id, o])); drawBanner(); drawHeader(); redraw(); } catch { /* ignore */ }
  }
  function updateOfferBtn() {
    const canOffer = conv && conv.role === 'buyer' && listing && listing.price && listing.status === 'active' && !(deal && deal.status !== 'cancelled') && ![...offers.values()].some((o) => o.status === 'pending' && o.expires_at > Math.floor(Date.now() / 1000)) && !conv.blocked_by_me && !conv.blocked_me;
    offerBtn.hidden = !canOffer;
    quick.hidden = !(canOffer || (conv && conv.role === 'buyer' && !msgs.some((m) => m.type === 'text') && !conv.blocked_by_me && !conv.blocked_me));
  }

  /* --- Торг --- */
  async function newOffer() {
    if (!listing) return;
    const amount = await amountSheet({ mode: 'new', price: listing.price, min: Math.ceil(listing.price * 0.1), max: listing.price, bargain: !!(listing.bargain || listing.price_type === 'negotiable'), hint: listing.bargain || listing.price_type === 'negotiable' ? 'Продавец готов торговаться. Предложение действует 48 часов.' : 'Продавец не торгуется — можно предложить только цену объявления.' });
    if (!amount) return;
    try { const r = await api.post(`/conversations/${convId}/offers`, { amount }); offers.set(r.offer.id, r.offer); drawBanner(); } catch (e) { toastErr(e); }
  }
  const offerActions = {
    async accept(o) { if (!(await confirmDialog({ title: `Принять ${fmt.money(o.amount)}?`, text: 'Цена будет согласована, и вы сможете перейти к бронированию и встрече. Деньги при этом не списываются.', ok: 'Принять' }))) return; try { const r = await api.post(`/offers/${o.id}/accept`); if (r.offer) offers.set(r.offer.id, r.offer); deal = r.deal; refreshAfterDeal(); toastOk('Цена согласована'); } catch (e) { toastErr(e); } },
    async decline(o) { if (!(await confirmDialog({ title: 'Отклонить предложение?', ok: 'Отклонить', danger: true }))) return; try { const r = await api.post(`/offers/${o.id}/decline`); offers.set(r.offer.id, r.offer); redraw(false); drawBanner(); } catch (e) { toastErr(e); } },
    async cancel(o) { try { const r = await api.post(`/offers/${o.id}/cancel`); offers.set(r.offer.id, r.offer); redraw(false); drawBanner(); } catch (e) { toastErr(e); } },
    async counter(o) {
      const isSeller = o.to_id === conv.seller_id || conv.role === 'seller';
      const lo = isSeller ? o.amount + 1 : Math.ceil((listing.price || o.amount) * 0.1); const hi = isSeller ? listing.price || o.amount * 2 : o.amount - 1;
      if (hi < lo) { toast('Для встречного предложения нет свободного диапазона цен', { type: 'warning' }); return; }
      const amount = await amountSheet({ mode: 'counter', price: listing.price, min: lo, max: hi, title: 'Встречная цена', hint: isSeller ? `Покупатель предложил ${fmt.money(o.amount)}. Назовите цену выше этой.` : `Продавец просит ${fmt.money(o.amount)}. Назовите цену ниже этой.` });
      if (!amount) return;
      try { const r = await api.post(`/offers/${o.id}/counter`, { amount }); if (r.old) offers.set(r.old.id, r.old); if (r.offer) offers.set(r.offer.id, r.offer); drawBanner(); redraw(false); } catch (e) { toastErr(e); }
    },
  };
  function timelineSheet() {
    const all = [...offers.values()].sort((a, b) => a.id - b.id);
    sheet({ title: 'История торга', body: h('div', { class: 'col g12' }, all.length ? bargainTimeline(all, listing && listing.price, me.id) : h('div', { class: 't-muted' }, 'Предложений пока не было.'),
      deal ? h('div', { class: 'card pad' }, h('div', { class: 'between' }, h('span', { class: 't-muted' }, 'Согласованная цена'), h('b', null, fmt.money(deal.agreed_price))), h('div', { class: 'between mt8' }, h('span', { class: 't-muted' }, 'Статус'), h('b', null, ({ agreed: 'Цена согласована', reserved: 'Забронировано', completed: 'Завершена', cancelled: 'Отменена' })[deal.status])), deal.status !== 'cancelled' ? h('a', { class: 'btn outline block mt12', href: `/deals/${deal.id}` }, 'Открыть сделку') : null) : null,
      h('div', { class: 'alert info' }, icon('info', 18), h('div', { class: 't-small' }, 'Сервис не принимает платежи: согласованная цена — это договорённость между вами. Сделка завершается, когда обе стороны подтверждают передачу товара.'))) });
  }

  /* --- Отправка --- */
  const pendingByTmp = new Map();
  async function submit() {
    const text = input.value.trim(); if (!text) return;
    if (editing) { const m = editing; try { const r = await api.patch(`/messages/${m.id}`, { body: text }); replaceMsg(r.message); cancelCompose(); redraw(false); } catch (e) { toastErr(e); } return; }
    const tmp = `t${mkUid()}`; const m = { id: null, tmp, sender_id: me.id, type: 'text', body: text, created_at: Math.floor(Date.now() / 1000), pending: true, reply: replyTo ? { id: replyTo.id, sender_id: replyTo.sender_id, body: replyTo.body || (replyTo.type === 'image' ? 'Фотография' : '') } : null };
    msgs.push(m); const rt = replyTo; cancelCompose(); input.value = ''; autoGrow(); stickBottom = true; redraw(); input.focus();
    pendingByTmp.set(tmp, { text, replyTo: rt }); await deliver(m);
  }
  async function deliver(m) {
    const p = pendingByTmp.get(m.tmp);
    try {
      const r = await api.post(`/conversations/${convId}/messages`, { body: p.text, reply_to: p.replyTo ? p.replyTo.id : undefined });
      const i = msgs.findIndex((x) => x.tmp === m.tmp); const dup = msgs.findIndex((x) => x.id === r.message.id);
      if (dup >= 0 && i >= 0 && dup !== i) msgs.splice(i, 1); else if (i >= 0) msgs[i] = r.message;
      pendingByTmp.delete(m.tmp); redraw();
    } catch (e) { m.pending = false; m.failed = true; m.error = e.message; redraw(); toastErr(e); }
  }
  function resend(m) { m.failed = false; m.pending = true; redraw(); deliver(m); }
  async function sendImage(file) {
    if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) { toast('Выберите изображение', { type: 'error' }); return; }
    const tmp = `t${mkUid()}`; const local = URL.createObjectURL(file);
    const m = { id: null, tmp, sender_id: me.id, type: 'image', body: '', image_thumb: local, image: local, created_at: Math.floor(Date.now() / 1000), pending: true };
    msgs.push(m); stickBottom = true; redraw();
    try {
      const small = await compressImage(file, { maxSide: 1600, quality: 0.82 });
      const r = await api.upload(`/conversations/${convId}/images`, small, { reply_to: replyTo ? replyTo.id : '' });
      const i = msgs.findIndex((x) => x.tmp === tmp); if (i >= 0) { if (msgs.some((x) => x.id === r.message.id)) msgs.splice(i, 1); else msgs[i] = r.message; } cancelCompose(); redraw();
    } catch (e) { const i = msgs.findIndex((x) => x.tmp === tmp); if (i >= 0) msgs.splice(i, 1); redraw(); toastErr(e); }
  }
  function openChatPhoto(m) {
    const imgs = msgs.filter((x) => x.type === 'image' && !x.deleted && !x.pending);
    const start = Math.max(0, imgs.findIndex((x) => x.id === m.id));
    if (DEVICE_MODE) { Promise.all(imgs.map(async (x) => { const u = x.image; if (!blobCache.has(u)) { const r = await fetch(`${API_BASE}${u}`, { headers: { Authorization: `Bearer ${getToken()}` } }); blobCache.set(u, URL.createObjectURL(await r.blob())); } return { url: blobCache.get(u), thumb: blobCache.get(u) }; })).then((p) => openGallery(p, start)); return; }
    openGallery(imgs.map((x) => ({ url: x.image, thumb: x.image_thumb })), start);
  }

  /* --- Ответ / правка / меню --- */
  function startReply(m) { editing = null; replyTo = m; drawReply(); input.focus(); }
  function startEdit(m) { replyTo = null; editing = m; input.value = m.body; autoGrow(); drawReply(); input.focus(); }
  function cancelCompose() { replyTo = null; if (editing) { editing = null; input.value = ''; autoGrow(); } drawReply(); }
  function drawReply() {
    const t = replyTo || editing; replyBar.hidden = !t;
    if (t) replyBar.replaceChildren(icon(editing ? 'edit' : 'reply', 18), h('div', { class: 'grow' }, h('div', { class: 'fw-6 t-small' }, editing ? 'Редактирование' : `Ответ: ${t.sender_id === me.id ? 'себе' : conv.other.name}`), h('div', { class: 't-small t-muted clamp-1' }, t.body || (t.type === 'image' ? 'Фотография' : ''))), h('button', { class: 'icon-btn', 'aria-label': 'Отмена', on: { click: cancelCompose } }, icon('close', 18)));
  }
  function jumpTo(id) { const n = list.querySelector(`[data-id="${id}"]`); if (n) { n.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1200); } }
  function msgMenu(m) {
    const mine = m.sender_id === me.id;
    menuSheet('Сообщение', [
      { label: 'Ответить', icon: 'reply', onClick: () => startReply(m) },
      m.body ? { label: 'Копировать текст', icon: 'copy', onClick: () => copyText(m.body).then(() => toastOk('Скопировано')).catch(() => {}) } : null,
      mine && m.can_edit ? { label: 'Изменить', icon: 'edit', onClick: () => startEdit(m) } : null,
      mine ? { label: 'Удалить', icon: 'trash', danger: true, onClick: async () => { if (!(await confirmDialog({ title: 'Удалить сообщение?', text: 'Оно исчезнет у обоих участников.', ok: 'Удалить', danger: true }))) return; try { await api.del(`/messages/${m.id}`); m.deleted = true; m.body = ''; m.image = null; redraw(false); } catch (e) { toastErr(e); } } } : null,
      !mine ? { label: 'Пожаловаться', icon: 'flag', danger: true, onClick: () => reportSheet({ type: 'message', id: m.id, title: 'Жалоба на сообщение' }) } : null]);
  }
  async function unblock() { try { await api.del(`/blocks/${conv.other.id}`); conv.blocked_by_me = false; api.clearCache(); drawHeader(); toastOk('Пользователь разблокирован'); } catch (e) { toastErr(e); } }
  function convMenu() {
    if (!conv) return;
    menuSheet('Диалог', [
      listing ? { label: 'Открыть объявление', icon: 'box', onClick: () => router.navigate(`/l/${listing.id}`) } : null,
      { label: 'Профиль собеседника', icon: 'user', onClick: () => router.navigate(`/u/${conv.other.id}`) },
      deal ? { label: 'История торга и сделка', icon: 'chart', onClick: timelineSheet } : offers.size ? { label: 'История торга', icon: 'chart', onClick: timelineSheet } : null,
      { label: conv.pinned ? 'Открепить' : 'Закрепить', icon: 'pin', onClick: async () => { try { const r = await api.post(`/conversations/${convId}/pin`, { pinned: !conv.pinned }); conv.pinned = r.pinned; toastOk(r.pinned ? 'Диалог закреплён' : 'Диалог откреплён'); } catch (e) { toastErr(e); } } },
      { label: conv.archived ? 'Вернуть из архива' : 'В архив', icon: 'archive', onClick: async () => { try { await api.post(`/conversations/${convId}/archive`, { archived: !conv.archived }); conv.archived = !conv.archived; toastOk(conv.archived ? 'Диалог в архиве' : 'Диалог возвращён'); if (conv.archived) router.back('/messages'); } catch (e) { toastErr(e); } } },
      { label: 'Пожаловаться на пользователя', icon: 'flag', danger: true, onClick: () => reportSheet({ type: 'user', id: conv.other.id, title: 'Жалоба на пользователя' }) },
      !conv.blocked_by_me ? { label: 'Заблокировать', icon: 'block', danger: true, onClick: async () => { if (!(await confirmDialog({ title: `Заблокировать ${conv.other.name}?`, text: 'Он не сможет вам писать, а его объявления исчезнут из ленты.', ok: 'Заблокировать', danger: true }))) return; try { await api.put(`/blocks/${conv.other.id}`, {}); conv.blocked_by_me = true; api.clearCache(); drawHeader(); toastOk('Пользователь заблокирован'); } catch (e) { toastErr(e); } } } : null,
    ]);
  }

  /* --- Реальное время --- */
  offs.push(bus.on('incoming-message', ({ conv_id: cid, message: m }) => {
    if (cid !== convId || destroyed) return;
    if (msgs.some((x) => x.id === m.id)) return;
    msgs.push(m); typingEl.hidden = true;
    if (m.type === 'offer' && m.offer) offers.set(m.offer.id, m.offer);
    if (m.type === 'system') refreshAfterDeal();
    redraw(); markRead();
    if (!stickBottom) toast('Новое сообщение', { type: 'msg', duration: 1800, onClick: () => toBottom(true) });
  }));
  offs.push(realtime.on('message_edit', ({ conv_id: cid, message: m }) => { if (cid !== convId) return; replaceMsg(m); redraw(false); }));
  offs.push(realtime.on('message_delete', ({ conv_id: cid, id }) => { if (cid !== convId) return; const m = msgs.find((x) => x.id === id); if (m) { m.deleted = true; m.body = ''; m.image = null; redraw(false); } }));
  offs.push(realtime.on('read', (d) => { if (d.conv_id !== convId) return; otherReadId = Math.max(otherReadId, d.up_to || 0); let ch = false; for (const m of msgs) if (m.sender_id === me.id && m.id && m.id <= otherReadId && !m.read) { m.read = true; ch = true; } if (ch) redraw(false); }));
  offs.push(realtime.on('typing', (d) => { if (d.conv_id !== convId) return; typingEl.hidden = false; clearTimeout(typingTimer); typingTimer = setTimeout(() => { typingEl.hidden = true; }, 4000); if (stickBottom) toBottom(); }));
  offs.push(realtime.on('offer', (d) => { const o = d.offer || d; if (!o || o.conv_id !== convId) return; offers.set(o.id, o); drawBanner(); redraw(false); }));
  offs.push(realtime.on('deal', (d) => { const x = d.deal || d; if (!x || (x.conv_id && x.conv_id !== convId)) return; refreshAfterDeal(); }));
  offs.push(bus.on('resync', () => { if (!conv) return; api.get(`/conversations/${convId}/messages`, { limit: 40 }).then((r) => { const pend = msgs.filter((m) => m.tmp); msgs = r.messages.concat(pend); hasMore = r.has_more; redraw(); markRead(); }).catch(() => {}); refreshAfterDeal(); }));
  offs.push(bus.on('settings', () => {}));
  const onVis = () => { if (!document.hidden) markRead(); }; document.addEventListener('visibilitychange', onVis);
  const tick = setInterval(() => { if (offers.size && [...offers.values()].some((o) => o.status === 'pending')) { const now = Math.floor(Date.now() / 1000); let ch = false; for (const o of offers.values()) if (o.status === 'pending' && o.expires_at <= now) { o.status = 'expired'; ch = true; } if (ch) { drawBanner(); redraw(false); } } }, 30000);

  load();
  return {
    el, title: '',
    destroy() { destroyed = true; offs.forEach((o) => o()); clearInterval(tick); clearTimeout(typingTimer); document.removeEventListener('visibilitychange', onVis); if (vv) vv.removeEventListener('resize', fit); },
  };
}
