/* Создание и редактирование объявления: фото (сжатие на клиенте, порядок, прогресс), категория и характеристики, цена, черновик, предпросмотр */
import { h, icon, debounce, fmt, CONDITIONS, PICKUPS, priceText, uid, plural } from '../core/dom.js';
import { store } from '../core/store.js';
import { api, compressImage } from '../core/api.js';
import { router } from '../core/router.js';
import { field, textInput, switchRow, segmented, applyErrors } from '../components/forms.js';
import { topbar, errorState } from '../components/common.js';
import { pickCategory, pickCity, loadCities } from '../components/pickers.js';
import { sheet, menuSheet, confirmDialog, toast, toastOk, toastErr } from '../components/sheet.js';
import { listingCard } from '../components/card.js';

const UNITS = ['шт', 'кг', 'г', 'л', 'м', 'м²', 'м³', 'час', 'день', 'услуга', 'упаковка'];
const PRICE_TYPES = [['fixed', 'Цена'], ['negotiable', 'Договорная'], ['per_unit', 'За единицу'], ['free', 'Даром'], ['exchange', 'Обмен']];
const NO_CONDITION = ['Услуги', 'Недвижимость', 'Продукты питания'];
const MAX_PHOTOS = 10;

export default function createView(ctx) { return build(ctx, null); }
export function editView(ctx) { return build(ctx, Number(ctx.params.id)); }

function build(ctx, editId) {
  const isEdit = !!editId;
  const f = { kind: ctx.query.kind === 'wanted' ? 'wanted' : 'sell', title: '', description: '', category_id: null, subcategory_id: null, price_type: 'fixed', price: '', unit: 'шт', exchange_for: '', quantity: 1, condition: '', city: store.city || (store.user && store.user.city) || '', delivery: false, bargain: true, pickup: 'meeting', attrs: {}, items: [], photos: [] };
  let draftId = null; let dirty = false; let saving = false; let submitting = false; let status = null;
  const F = {};
  const root = h('div', { class: 'view no-nav create-view' });
  const content = h('div', { class: 'container col g12', style: { paddingBottom: '120px' } });
  const bar = topbar({ title: isEdit ? 'Редактирование' : f.kind === 'wanted' ? 'Объявление «Куплю»' : 'Новое объявление', back: true, backTo: '/' });
  const saveState = h('span', { class: 't-small t-muted' });
  root.append(bar, content);

  const section = (title, ...kids) => h('section', { class: 'card pad col g12' }, title ? h('h2', { class: 'l-h', style: { margin: 0 } }, title) : null, ...kids);
  const touch = () => { dirty = true; autosave(); };

  /* ---------- Фото ---------- */
  const photoGrid = h('div', { class: 'photo-grid' });
  const photoErr = h('div', { class: 'err', style: { display: 'none' } });
  const fileInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/heif', multiple: true, hidden: true, on: { change: () => { addFiles([...fileInput.files]); fileInput.value = ''; } } });
  function drawPhotos() {
    const tiles = f.photos.map((p, i) => h('div', { class: ['ph-tile', p.error && 'err', p.uploading && 'up'], draggable: false },
      h('img', { src: p.thumb || p.local || '', alt: `Фото ${i + 1}`, style: { background: p.color || 'var(--surface-3)' } }),
      i === 0 ? h('span', { class: 'ph-main' }, 'Главное') : null,
      p.uploading ? h('div', { class: 'ph-prog' }, h('i', { style: { width: `${Math.round((p.progress || 0) * 100)}%` } })) : null,
      p.error ? h('div', { class: 'ph-fail' }, h('button', { type: 'button', class: 'btn sm', on: { click: () => retry(p) } }, 'Повторить')) : null,
      h('button', { class: 'ph-x', type: 'button', 'aria-label': 'Удалить фото', on: { click: () => removePhoto(p) } }, icon('close', 14)),
      f.photos.length > 1 && !p.uploading ? h('div', { class: 'ph-move' },
        i > 0 ? h('button', { type: 'button', 'aria-label': 'Левее', on: { click: () => movePhoto(i, -1) } }, icon('back', 14)) : h('span'),
        i > 0 ? h('button', { type: 'button', 'aria-label': 'Сделать главным', title: 'Сделать главным', on: { click: () => movePhoto(i, -i) } }, icon('star', 14)) : h('span'),
        i < f.photos.length - 1 ? h('button', { type: 'button', 'aria-label': 'Правее', class: 'rot180', on: { click: () => movePhoto(i, 1) } }, icon('back', 14)) : h('span')) : null));
    const add = f.photos.length < MAX_PHOTOS ? h('button', { class: 'ph-add', type: 'button', on: { click: () => fileInput.click() } }, icon('camera', 26), h('span', null, f.photos.length ? 'Добавить' : 'Добавить фото')) : null;
    photoGrid.replaceChildren(...tiles, add);
  }
  function movePhoto(i, d) { const j = i + d; if (j < 0 || j >= f.photos.length) return; const [p] = f.photos.splice(i, 1); f.photos.splice(j, 0, p); drawPhotos(); touch(); }
  async function removePhoto(p) {
    f.photos = f.photos.filter((x) => x !== p); drawPhotos(); touch();
    if (p.xhr) p.xhr.abort && p.xhr.abort();
    if (p.file && !p.existing) api.del('/photos', { file: p.file }).catch(() => {});
  }
  async function addFiles(files) {
    const room = MAX_PHOTOS - f.photos.length;
    if (files.length > room) toast(`Можно добавить не больше ${MAX_PHOTOS} фото`, { type: 'warning' });
    for (const file of files.slice(0, room)) {
      if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) { toast(`«${file.name}» — не изображение`, { type: 'error' }); continue; }
      const p = { id: uid(), uploading: true, progress: 0, local: URL.createObjectURL(file), src: file };
      f.photos.push(p); drawPhotos(); upload(p);
    }
  }
  async function upload(p) {
    p.uploading = true; p.error = false; p.progress = 0; drawPhotos();
    try {
      const small = await compressImage(p.src, { maxSide: 1800, quality: 0.84 });
      const pr = api.upload('/photos', small, {}, (x) => { p.progress = x; const bar_ = photoGrid.querySelectorAll('.ph-tile')[f.photos.indexOf(p)]; const i = bar_ && bar_.querySelector('.ph-prog i'); if (i) i.style.width = `${Math.round(x * 100)}%`; });
      p.xhr = pr; const r = await pr;
      Object.assign(p, r.photo, { uploading: false }); URL.revokeObjectURL(p.local); p.local = null; p.src = null;
      drawPhotos(); touch(); if (F.photos) F.photos.setError('');
    } catch (e) {
      if (e.code === 'aborted') return;
      p.uploading = false; p.error = true; drawPhotos(); toastErr(e);
    }
  }
  const retry = (p) => upload(p);

  /* ---------- Основное ---------- */
  const kindSeg = segmented([['sell', 'Продаю'], ['wanted', 'Куплю']], f.kind, (v) => { f.kind = v; touch(); drawAll(); });
  const titleIn = textInput({ name: 'title', placeholder: 'Например, iPhone 12, 128 ГБ', maxlength: 120, autocapitalize: 'sentences' });
  titleIn.addEventListener('input', () => { f.title = titleIn.value; touch(); });
  const descIn = h('textarea', { class: 'textarea', rows: 6, maxlength: 6000, placeholder: 'Состояние, комплектация, причина продажи, дефекты. Чем честнее описание, тем быстрее сделка.' });
  const descCount = h('span', { class: 't-small t-muted' }, '0 / 6000');
  descIn.addEventListener('input', () => { f.description = descIn.value; descCount.textContent = `${descIn.value.length} / 6000`; touch(); });
  const catBtn = h('button', { class: 'select-btn', type: 'button', on: { click: async () => {
    const r = await pickCategory({ categoryId: f.category_id, subcategoryId: f.subcategory_id, subsOnly: false, title: 'Категория' });
    if (r) { if (r.category_id !== f.category_id) f.attrs = {}; f.category_id = r.category_id; f.subcategory_id = r.subcategory_id; F.category_id.setError(''); F.subcategory_id && F.subcategory_id.setError(''); drawCat(); touch(); drawAll(); }
  } } }, h('span'), icon('back', 16, 'rotm90'));
  const catName = () => { const sub = f.subcategory_id && store.catById.get(f.subcategory_id); const c = f.category_id && store.catById.get(f.category_id); return c ? (sub ? `${c.name} · ${sub.name}` : c.name) : ''; };
  function drawCat() { const n = catName(); catBtn.firstChild.textContent = n || 'Выберите категорию'; catBtn.firstChild.className = n ? '' : 't-muted'; }

  /* ---------- Цена ---------- */
  const priceIn = h('input', { class: 'input', inputmode: 'numeric', placeholder: '0', maxlength: 14, 'aria-label': 'Цена', style: { paddingRight: '36px' } });
  priceIn.addEventListener('input', () => { const d = priceIn.value.replace(/\D/g, '').slice(0, 11); priceIn.value = d ? fmt.num(Number(d)) : ''; f.price = d; touch(); });
  const priceWrap = h('div', { class: 'input-wrap' }, priceIn, h('span', { class: 'suffix' }, '₽'));
  const unitSel = h('button', { class: 'select-btn', type: 'button', on: { click: () => menuSheet('Единица измерения', UNITS.map((u) => ({ label: u, selected: f.unit === u, onClick: () => { f.unit = u; unitSel.firstChild.textContent = u; touch(); } }))) } }, h('span', null, f.unit), icon('back', 16, 'rotm90'));
  const exchangeIn = textInput({ name: 'exchange_for', placeholder: 'Например, на ноутбук или велосипед', maxlength: 200 });
  exchangeIn.addEventListener('input', () => { f.exchange_for = exchangeIn.value; touch(); });
  const ptSeg = h('div', { class: 'chips wrapped' });
  const bargainRow = switchRow({ label: 'Готов торговаться', sub: 'Покупатели смогут предложить свою цену в чате', on: f.bargain, onChange: (v) => { f.bargain = v; touch(); } });

  /* ---------- Состояние, доставка, город ---------- */
  const condChips = h('div', { class: 'chips wrapped' });
  const cityBtn = h('button', { class: 'select-btn', type: 'button', on: { click: async () => { const r = await pickCity({ current: f.city, title: 'Город' }); if (r && r !== 'all') { f.city = r.name; cityBtn.firstChild.textContent = r.name; F.city.setError(''); touch(); } } } }, h('span', null, f.city || 'Выберите город'), icon('back', 16, 'rotm90'));
  const pickupChips = h('div', { class: 'chips wrapped' });
  const deliveryRow = switchRow({ label: 'Возможна доставка', sub: 'Отправка почтой, ТК или курьером — по договорённости', on: f.delivery, onChange: (v) => { f.delivery = v; touch(); } });
  const qtyIn = h('input', { class: 'input', inputmode: 'numeric', value: '1', maxlength: 5, 'aria-label': 'Количество' });
  qtyIn.addEventListener('input', () => { qtyIn.value = qtyIn.value.replace(/\D/g, '').slice(0, 5); f.quantity = Number(qtyIn.value) || 1; touch(); });

  /* ---------- Характеристики ---------- */
  const attrsBox = h('div', { class: 'col g12' });
  function drawAttrs() {
    attrsBox.replaceChildren();
    const c = f.category_id && store.catById.get(f.category_id); const attrs = c ? c.attrs || (c.root && c.root.attrs) || [] : [];
    if (!attrs.length) return;
    for (const a of attrs) {
      const val = f.attrs[a.key];
      let input;
      if (a.type === 'select') {
        const btn = h('button', { class: 'select-btn', type: 'button', on: { click: () => menuSheet(a.label, [{ label: 'Не указано', onClick: () => { delete f.attrs[a.key]; btn.firstChild.textContent = 'Не указано'; touch(); } }, ...a.options.map((o) => ({ label: o, selected: f.attrs[a.key] === o, onClick: () => { f.attrs[a.key] = o; btn.firstChild.textContent = o; F[`attr_${a.key}`] && F[`attr_${a.key}`].setError(''); touch(); } }))]) } }, h('span', { class: val ? '' : 't-muted' }, val || 'Не указано'), icon('back', 16, 'rotm90'));
        input = btn;
        const fld = field({ label: `${a.label}${a.required && f.kind === 'sell' ? ' *' : ''}`, input, name: `attr_${a.key}` }); F[`attr_${a.key}`] = fld; attrsBox.append(fld);
      } else if (a.type === 'number') {
        input = h('input', { class: 'input', inputmode: 'decimal', value: val ?? '', maxlength: 10, placeholder: a.unit || '' });
        input.addEventListener('input', () => { input.value = input.value.replace(/[^\d.,]/g, '').replace(',', '.'); if (input.value === '') delete f.attrs[a.key]; else f.attrs[a.key] = input.value; touch(); });
        const fld = field({ label: `${a.label}${a.unit ? `, ${a.unit}` : ''}${a.required && f.kind === 'sell' ? ' *' : ''}`, input, name: `attr_${a.key}` }); F[`attr_${a.key}`] = fld; attrsBox.append(fld);
      } else if (a.type === 'bool') {
        attrsBox.append(switchRow({ label: a.label, on: val === true || val === '1' || val === 1, onChange: (v) => { if (v) f.attrs[a.key] = true; else delete f.attrs[a.key]; touch(); } }));
      } else {
        input = h('input', { class: 'input', value: val ?? '', maxlength: 100, placeholder: a.label });
        input.addEventListener('input', () => { if (input.value) f.attrs[a.key] = input.value; else delete f.attrs[a.key]; touch(); });
        const fld = field({ label: `${a.label}${a.required && f.kind === 'sell' ? ' *' : ''}`, input, name: `attr_${a.key}` }); F[`attr_${a.key}`] = fld; attrsBox.append(fld);
      }
    }
  }

  /* ---------- Набор товаров ---------- */
  const itemsBox = h('div', { class: 'col g8' });
  function drawItems() {
    itemsBox.replaceChildren(...f.items.map((it, i) => {
      const t = h('input', { class: 'input', placeholder: 'Название позиции', value: it.title || '', maxlength: 120 }); t.addEventListener('input', () => { it.title = t.value; touch(); });
      const p = h('input', { class: 'input', placeholder: 'Цена, ₽', inputmode: 'numeric', value: it.price ?? '', maxlength: 10, style: { maxWidth: '110px' } }); p.addEventListener('input', () => { p.value = p.value.replace(/\D/g, ''); it.price = p.value; touch(); });
      const q = h('input', { class: 'input', placeholder: 'шт', inputmode: 'numeric', value: it.quantity ?? 1, maxlength: 4, style: { maxWidth: '64px' }, 'aria-label': 'Количество' }); q.addEventListener('input', () => { q.value = q.value.replace(/\D/g, ''); it.quantity = q.value || 1; touch(); });
      return h('div', { class: 'item-edit' }, t, h('div', { class: 'row g8' }, p, q, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Удалить позицию', on: { click: () => { f.items.splice(i, 1); drawItems(); touch(); } } }, icon('trash', 20))));
    }), f.items.length < 20 ? h('button', { class: 'btn outline sm', type: 'button', on: { click: () => { f.items.push({ title: '', price: '', quantity: 1 }); drawItems(); touch(); } } }, icon('plus', 16), 'Добавить позицию') : null);
  }

  /* ---------- Отрисовка ---------- */
  function drawPriceTypes() {
    ptSeg.replaceChildren(...PRICE_TYPES.filter(([k]) => f.kind === 'sell' || !['free', 'exchange'].includes(k)).map(([k, l]) => h('button', { class: ['chip', f.price_type === k && 'on'], type: 'button', on: { click: () => { f.price_type = k; touch(); drawPrice(); drawPriceTypes(); } } }, l)));
  }
  function drawPrice() {
    const t = f.price_type;
    const showPrice = ['fixed', 'negotiable', 'per_unit'].includes(t);
    const parts = [];
    if (showPrice) { const fp = field({ label: t === 'negotiable' ? 'Ориентировочная цена (необязательно)' : f.kind === 'wanted' ? 'Бюджет, ₽' : 'Цена, ₽', input: priceWrap, name: 'price' }); F.price = fp; parts.push(t === 'per_unit' ? h('div', { class: 'row g12' }, h('div', { class: 'grow' }, fp), h('div', { style: { width: '120px' } }, (F.unit = field({ label: 'За', input: unitSel, name: 'unit' })))) : fp); }
    if (t === 'exchange') { const fe = field({ label: 'Готов обменять на', input: exchangeIn, name: 'exchange_for' }); F.exchange_for = fe; parts.push(fe); }
    if (t === 'free') parts.push(h('div', { class: 'alert info' }, icon('gift', 20), h('div', null, 'Объявление появится в разделе «Отдам даром».')));
    if (showPrice && f.kind === 'sell' && t !== 'negotiable') parts.push(bargainRow);
    pricePlace.replaceChildren(...parts);
  }
  const pricePlace = h('div', { class: 'col g12' });
  function drawCond() {
    const need = f.kind === 'sell' && !NO_CONDITION.includes((store.catById.get(f.category_id) || {}).name || '');
    condField.hidden = !need;
    condChips.replaceChildren(...Object.entries(CONDITIONS).map(([k, l]) => h('button', { class: ['chip', f.condition === k && 'on'], type: 'button', on: { click: () => { f.condition = k; F.condition.setError(''); touch(); drawCond(); } } }, l)));
  }
  const condField = field({ label: 'Состояние', input: condChips, name: 'condition' }); F.condition = condField;
  function drawPickup() { pickupChips.replaceChildren(...Object.entries(PICKUPS).map(([k, l]) => h('button', { class: ['chip', f.pickup === k && 'on'], type: 'button', on: { click: () => { f.pickup = k; touch(); drawPickup(); } } }, l))); }

  F.photos = Object.assign(h('div'), { setError(m) { photoErr.textContent = m || ''; photoErr.style.display = m ? 'block' : 'none'; } });
  F.title = field({ label: 'Название', input: titleIn, name: 'title' });
  F.description = field({ label: h('span', null, 'Описание'), input: descIn, name: 'description', extra: descCount });
  F.category_id = field({ label: 'Категория', input: catBtn, name: 'category_id' });
  F.city = field({ label: 'Город', input: cityBtn, name: 'city' });
  F.items = Object.assign(h('div'), { setError(m) { itemsErr.textContent = m || ''; } }); const itemsErr = h('div', { class: 'err', style: { display: 'block' } });
  const qtyField = field({ label: 'Количество', input: qtyIn, name: 'quantity' });

  const photoSection = section('Фотографии', h('div', { class: 't-small t-muted', style: { marginTop: '-6px' } }, 'До 10 фото. Первое — главное. Фото сжимаются и очищаются от геолокации автоматически.'), photoGrid, photoErr, fileInput);
  const titleSection = section(null, !isEdit ? kindSeg : null, F.title, F.category_id, F.description);
  const priceSection = section('Цена', ptSeg, pricePlace);
  const detailSection = section('Детали', condField, qtyField, attrsBox);
  const itemsSection = h('details', { class: 'card pad' }, h('summary', { class: 'l-h', style: { margin: 0, cursor: 'pointer' } }, icon('package', 18), 'Набор из нескольких товаров', h('span', { class: 't-small t-muted', style: { marginLeft: 'auto', fontWeight: 400 } }, 'необязательно')), h('div', { class: 'mt12' }, h('div', { class: 't-small t-muted mb8' }, 'Если продаёте комплект, перечислите позиции — покупатель увидит состав.'), itemsBox, itemsErr));
  const meetSection = section('Где и как', F.city, h('div', null, h('div', { class: 'label', style: { marginBottom: '8px' } }, 'Передача товара'), pickupChips), deliveryRow);

  const draftBanner = h('div');
  function drawAll() {
    bar.querySelector('.title').firstChild.textContent = isEdit ? 'Редактирование' : f.kind === 'wanted' ? 'Объявление «Куплю»' : 'Новое объявление';
    kindSeg && kindSeg.querySelectorAll && 0;
    if (f.kind === 'wanted' && ['free', 'exchange'].includes(f.price_type)) f.price_type = 'negotiable';
    drawPriceTypes(); drawPrice(); drawCond(); drawCat(); drawAttrs(); drawPickup(); drawPhotos(); drawItems();
    priceSection.querySelector('h2').textContent = f.kind === 'wanted' ? 'Бюджет' : 'Цена';
  }

  /* ---------- Данные ---------- */
  function payload() {
    const p = { ...f, photos: f.photos.filter((x) => x.file && !x.uploading && !x.error).map((x) => x.file), price: f.price === '' ? null : Number(f.price) };
    if (!f.condition) delete p.condition;
    return p;
  }
  function fill(d) {
    Object.assign(f, d); f.attrs = d.attrs || {}; f.items = (d.items || []).map((i) => ({ ...i }));
    f.price = d.price === null || d.price === undefined || d.price === '' ? '' : String(d.price);
    titleIn.value = f.title || ''; descIn.value = f.description || ''; descCount.textContent = `${descIn.value.length} / 6000`;
    priceIn.value = f.price ? fmt.num(Number(f.price)) : ''; exchangeIn.value = f.exchange_for || ''; qtyIn.value = String(f.quantity || 1);
    cityBtn.firstChild.textContent = f.city || 'Выберите город'; unitSel.firstChild.textContent = f.unit || 'шт';
    bargainRow.sw.classList.toggle('on', !!f.bargain); deliveryRow.sw.classList.toggle('on', !!f.delivery);
    kindSeg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['sell', 'wanted'][i] === f.kind));
  }

  async function autosaveNow() {
    if (isEdit || saving || submitting || !store.user) return;
    if (!f.title.trim() && !f.description.trim() && !f.photos.length) return;
    saving = true; saveState.textContent = 'Сохраняем…';
    try {
      const body = { ...payload(), photos: f.photos.filter((x) => x.file && !x.error).map((x) => x.file) };
      if (draftId) await api.put(`/drafts/${draftId}`, body); else { const r = await api.post('/drafts', body); draftId = r.id; }
      saveState.textContent = 'Черновик сохранён'; dirty = false;
    } catch { saveState.textContent = ''; } finally { saving = false; }
  }
  const autosave = debounce(autosaveNow, 1600);

  async function publish() {
    if (submitting) return;
    if (f.photos.some((p) => p.uploading)) { toast('Дождитесь окончания загрузки фото', { type: 'warning' }); return; }
    if (f.photos.some((p) => p.error)) { toast('Часть фото не загрузилась — повторите или удалите их', { type: 'warning' }); return; }
    submitting = true; submitBtn.classList.add('loading'); submitBtn.disabled = true;
    try {
      const r = isEdit ? await api.put(`/listings/${editId}`, payload()) : await api.post('/listings', { ...payload(), draft_id: draftId });
      api.invalidate('/my'); api.invalidate('/home'); router.dropCache(); dirty = false;
      const l = r.listing;
      if (l.status === 'moderation') toast('Отправлено на проверку — обычно это занимает немного времени', { type: 'warning', duration: 6000 });
      else toastOk(isEdit ? 'Изменения сохранены' : 'Объявление опубликовано');
      router.navigate(`/l/${l.id}`, { replace: true });
    } catch (e) {
      submitting = false; submitBtn.classList.remove('loading'); submitBtn.disabled = false;
      const map = { ...(e.details || {}) }; const fieldsErr = {};
      for (const [k, v] of Object.entries(map)) { if (k === 'attrs' && typeof v === 'object') for (const [ak, am] of Object.entries(v)) fieldsErr[`attr_${ak}`] = am; else fieldsErr[k] = v; }
      if (fieldsErr.items) itemsErr.textContent = fieldsErr.items;
      const shown = applyErrors(F, { details: fieldsErr });
      if (!shown) toastErr(e); else { toast(e.message || 'Проверьте заполнение полей', { type: 'error' }); const first = content.querySelector('.field.error'); first && first.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (fieldsErr.photos) F.photos.setError(fieldsErr.photos); }
    }
  }

  function preview() {
    const l = { id: 0, title: f.title || 'Название объявления', price: f.price === '' ? null : Number(f.price), price_type: f.price_type, unit: f.unit, condition: f.condition || null, city: f.city || '—', published_at: Math.floor(Date.now() / 1000), photo: f.photos[0] && { thumb: f.photos[0].thumb || f.photos[0].local, color: f.photos[0].color }, photos_count: f.photos.length, bargain: f.bargain, delivery: f.delivery, kind: f.kind, status: 'active', own: true };
    sheet({ title: 'Так увидят покупатели', wide: true, body: h('div', null,
      h('div', { class: 'preview-card' }, listingCard(l, { onClick: () => {} })),
      h('h3', { class: 'mt16' }, f.title || 'Без названия'), h('div', { class: 't-muted t-small' }, catName() || 'Категория не выбрана'),
      h('div', { class: 'desc mt8' }, f.description || 'Описание не заполнено'),
      Object.keys(f.attrs).length ? h('dl', { class: 'kv mt12' }, Object.entries(f.attrs).map(([k, v]) => { const c = store.catById.get(f.category_id); const a = c && (c.attrs || (c.root && c.root.attrs) || []).find((x) => x.key === k); return [h('dt', null, a ? a.label : k), h('dd', null, v === true ? 'Да' : String(v))]; })) : null) });
  }

  const submitBtn = h('button', { class: 'btn primary grow', type: 'button', on: { click: publish } }, isEdit ? 'Сохранить' : 'Опубликовать');
  const actionBar = h('div', { class: 'action-bar' }, h('button', { class: 'btn outline', type: 'button', on: { click: preview } }, icon('eye', 18), 'Предпросмотр'), submitBtn);

  content.append(draftBanner, photoSection, titleSection, priceSection, detailSection, itemsSection, meetSection, h('div', { class: 'center' }, saveState));
  root.append(actionBar);

  async function init() {
    await loadCities().catch(() => {});
    if (isEdit) {
      content.style.opacity = '.4';
      try {
        const r = await api.get(`/listings/${editId}/edit`, null, { retry: 1 });
        status = r.listing.status; fill({ ...r.listing, photos: [] });
        f.photos = r.listing.photos.map((p) => ({ ...p, existing: true })); content.style.opacity = '';
      } catch (e) { root.replaceChildren(topbar({ title: 'Редактирование' }), h('div', { class: 'container' }, errorState(e, () => router.reload()))); ctx.ready(); return; }
      if (['moderation', 'rejected'].includes(status)) content.prepend(h('div', { class: 'alert warning' }, icon('info', 20), h('div', null, 'После сохранения объявление снова пройдёт проверку.')));
    } else if (ctx.query.draft) {
      try { const r = await api.get(`/drafts/${Number(ctx.query.draft)}`); draftId = r.draft.id; fill({ ...r.draft.data }); f.photos = r.draft.photos; saveState.textContent = 'Черновик загружен'; } catch (e) { toastErr(e); }
    } else {
      try {
        const r = await api.get('/drafts');
        const d = r.drafts.find((x) => !x.listing_id && (x.title || x.photos));
        if (d) draftBanner.append(h('div', { class: 'alert info' }, icon('info', 20), h('div', { class: 'grow' }, h('b', null, 'Есть неоконченный черновик'), h('div', { class: 't-small' }, d.title || 'Без названия', ` · ${fmt.ago(d.updated_at)}`)),
          h('button', { class: 'btn sm primary', on: { click: () => router.navigate(`/new?draft=${d.id}`, { replace: true }) } }, 'Продолжить')));
      } catch { /* ignore */ }
    }
    drawAll(); fill(f);
    if (isEdit) { /* порядок: fill выше сбрасывает фото */ drawPhotos(); }
    ctx.ready();
  }
  init();
  window.addEventListener('beforeunload', onUnload);
  function onUnload(e) { if (dirty && !isEdit && f.photos.some((p) => p.uploading)) { e.preventDefault(); e.returnValue = ''; } }
  return { el: root, title: isEdit ? 'Редактирование' : 'Новое объявление', destroy() { window.removeEventListener('beforeunload', onUnload); bar.__off && bar.__off(); if (dirty) autosaveNow(); } };
}
