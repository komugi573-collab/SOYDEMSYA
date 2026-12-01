'use strict';
const { db, now, ftsIndex } = require('../db');
const config = require('../config');
const { getTree, getCategory } = require('../categories');
const { findCity } = require('../cities');
const { statsFor, publicUser, userAge } = require('./users');
const { notify } = require('./notify');
const { analyzeText, checkProhibited } = require('../security');
const { HttpError, bad, forbidden, notFound, cleanText, cleanLine, int, clamp, parseJSON, levenshtein, haversine } = require('../util');
const { removeFiles } = require('./images');

const PRICE_TYPES = ['fixed', 'negotiable', 'per_unit', 'free', 'exchange'];
const CONDITIONS = ['new', 'like_new', 'good', 'fair', 'parts'];
const PICKUPS = ['meeting', 'pickup', 'courier', 'post'];
const UNITS = ['шт', 'кг', 'г', 'л', 'м', 'м²', 'м³', 'час', 'день', 'услуга', 'упаковка'];
const KINDS = ['sell', 'wanted'];

function validationError(errors) {
  const e = new HttpError(422, 'Проверьте заполнение формы', 'validation');
  e.details = errors;
  return e;
}

/* ------------------------------------------------------------------ */
/* Валидация формы                                                     */
/* ------------------------------------------------------------------ */
function normalizeAttrs(rootCat, raw, errors, requireAll) {
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const a of rootCat.attrs) {
    let v = src[a.key];
    const empty = v === undefined || v === null || v === '';
    if (empty) {
      if (a.required && requireAll) errors[`attrs.${a.key}`] = `Укажите: ${a.label.toLowerCase()}`;
      continue;
    }
    if (a.type === 'select') {
      v = String(v);
      if (!a.options.includes(v)) { errors[`attrs.${a.key}`] = `Недопустимое значение: ${a.label.toLowerCase()}`; continue; }
      out[a.key] = v;
    } else if (a.type === 'number') {
      const n = Number(String(v).replace(',', '.').replace(/\s/g, ''));
      if (!Number.isFinite(n) || n < 0 || n > 1e9) { errors[`attrs.${a.key}`] = `Некорректное число: ${a.label.toLowerCase()}`; continue; }
      out[a.key] = n;
    } else if (a.type === 'bool') {
      out[a.key] = v === true || v === 'true' || v === 1 || v === '1';
    } else {
      const t = cleanLine(v, 100);
      if (t) out[a.key] = t;
    }
  }
  return out;
}

/**
 * Приводит данные формы к нормальному виду. strict=true — проверка перед публикацией.
 */
function validateInput(input, { strict = true } = {}) {
  const errors = {};
  const v = {};
  const tree = getTree();

  v.kind = KINDS.includes(input.kind) ? input.kind : 'sell';
  v.title = cleanLine(input.title, config.limits.titleMax);
  if (strict && v.title.length < 3) errors.title = 'Название — не короче 3 символов';
  v.description = cleanText(input.description, config.limits.descMax);
  if (strict && v.description.length < 10) errors.description = 'Добавьте описание (от 10 символов)';

  const catId = int(input.category_id);
  const root = tree.find((c) => c.id === catId);
  if (!root) { if (strict) errors.category_id = 'Выберите категорию'; }
  v.category_id = root ? root.id : null;
  const subId = int(input.subcategory_id);
  if (root && subId) {
    if (root.subs.some((s) => s.id === subId)) v.subcategory_id = subId;
    else errors.subcategory_id = 'Подкатегория не относится к выбранной категории';
  } else if (root && strict && root.subs.length) errors.subcategory_id = 'Выберите подкатегорию';
  v.subcategory_id = v.subcategory_id || null;

  v.price_type = PRICE_TYPES.includes(input.price_type) ? input.price_type : 'fixed';
  if (v.kind === 'wanted' && ['free', 'exchange'].includes(v.price_type)) v.price_type = 'negotiable';
  let price = input.price === '' || input.price === null || input.price === undefined ? null : int(String(input.price).replace(/\s/g, ''));
  if (price !== null && (price < 0 || price > 10_000_000_000)) { errors.price = 'Цена вне допустимого диапазона'; price = null; }
  if (v.price_type === 'free') price = 0;
  else if (v.price_type === 'exchange') price = null;
  else if (v.price_type === 'negotiable') { /* цена необязательна */ }
  else if (strict && (price === null || (price <= 0 && v.kind === 'sell'))) errors.price = 'Укажите цену';
  v.price = price;
  v.unit = null;
  if (v.price_type === 'per_unit') {
    v.unit = UNITS.includes(input.unit) ? input.unit : null;
    if (strict && !v.unit) errors.unit = 'Выберите единицу измерения';
  }
  v.exchange_for = v.price_type === 'exchange' ? cleanLine(input.exchange_for, 200) : null;
  if (strict && v.price_type === 'exchange' && !v.exchange_for) errors.exchange_for = 'Напишите, на что готовы обменять';

  v.quantity = clamp(int(input.quantity, 1) || 1, 1, 99999);
  v.condition = CONDITIONS.includes(input.condition) ? input.condition : null;
  const needsCondition = v.kind === 'sell' && root && !['Услуги', 'Недвижимость', 'Продукты питания'].includes(root.name);
  if (strict && needsCondition && !v.condition) errors.condition = 'Укажите состояние';

  const city = findCity(input.city);
  if (city) { v.city = city.name; v.region = city.region; v.lat = city.lat; v.lng = city.lng; }
  else { if (strict) errors.city = 'Выберите город из списка'; v.city = cleanLine(input.city, 80) || ''; v.region = ''; v.lat = null; v.lng = null; }

  v.delivery = v.price_type !== 'free' ? (input.delivery ? 1 : 0) : (input.delivery ? 1 : 0);
  v.bargain = ['free', 'exchange'].includes(v.price_type) || v.kind === 'wanted' ? 0 : (input.bargain || v.price_type === 'negotiable' ? 1 : 0);
  v.pickup = PICKUPS.includes(input.pickup) ? input.pickup : 'meeting';

  v.attrs = root ? normalizeAttrs(root, input.attrs, errors, strict && v.kind === 'sell') : {};

  const items = Array.isArray(input.items) ? input.items.slice(0, 20) : [];
  v.items = items.map((it, i) => ({
    title: cleanLine(it && it.title, 120),
    price: it && it.price !== '' && it.price !== null && it.price !== undefined ? clamp(int(it.price, 0), 0, 10_000_000_000) : null,
    quantity: clamp(int(it && it.quantity, 1) || 1, 1, 9999),
    sort: i,
  })).filter((it) => it.title);
  if (strict && items.length && v.items.length !== items.length) errors.items = 'У каждого товара набора должно быть название';

  v.photos = Array.isArray(input.photos) ? input.photos.filter((p) => typeof p === 'string').slice(0, config.limits.photosPerListing) : [];
  const photoOptional = v.kind === 'wanted' || (root && ['Услуги'].includes(root.name));
  if (strict && !v.photos.length && !photoOptional) errors.photos = 'Добавьте хотя бы одну фотографию';

  if (strict && Object.keys(errors).length) throw validationError(errors);
  if (!strict && Object.keys(errors).length) { /* черновик: ошибки не блокируют */ }
  return v;
}

/* ------------------------------------------------------------------ */
/* Фото                                                                */
/* ------------------------------------------------------------------ */
function resolvePhotos(userId, listingId, files) {
  const out = [];
  const own = listingId ? new Map(db.prepare('SELECT * FROM listing_photos WHERE listing_id = ?').all(listingId).map((p) => [p.file, p])) : new Map();
  const seen = new Set();
  for (const f of files) {
    if (seen.has(f)) continue; seen.add(f);
    if (own.has(f)) { out.push({ ...own.get(f), existing: true }); continue; }
    const up = db.prepare('SELECT * FROM uploads WHERE file = ? AND user_id = ? AND purpose = ?').get(f, userId, 'listing');
    if (!up) throw bad('Одна из фотографий не найдена. Загрузите её заново.', 'bad_photo');
    out.push({ ...up, existing: false });
  }
  return out;
}

function savePhotos(listingId, photos) {
  const keep = new Set(photos.filter((p) => p.existing).map((p) => p.file));
  const old = db.prepare('SELECT * FROM listing_photos WHERE listing_id = ?').all(listingId);
  for (const p of old) {
    if (!keep.has(p.file)) {
      db.prepare('DELETE FROM listing_photos WHERE id = ?').run(p.id);
      removeFiles(p.file, p.thumb);
    }
  }
  photos.forEach((p, i) => {
    if (p.existing) db.prepare('UPDATE listing_photos SET sort = ? WHERE id = ?').run(i, p.id);
    else {
      db.prepare('INSERT INTO listing_photos(listing_id,file,thumb,width,height,color,sort) VALUES (?,?,?,?,?,?,?)')
        .run(listingId, p.file, p.thumb, p.width, p.height, p.color, i);
      db.prepare('DELETE FROM uploads WHERE id = ?').run(p.id);
    }
  });
}

function saveItems(listingId, items) {
  db.prepare('DELETE FROM listing_items WHERE listing_id = ?').run(listingId);
  const ins = db.prepare('INSERT INTO listing_items(listing_id,title,price,quantity,sort) VALUES (?,?,?,?,?)');
  items.forEach((it, i) => ins.run(listingId, it.title, it.price, it.quantity, i));
}

/* ------------------------------------------------------------------ */
/* Автомодерация                                                       */
/* ------------------------------------------------------------------ */
function autoModerate(user, v) {
  if (['admin', 'moderator'].includes(user.role)) return { status: 'active', note: null };
  const text = [v.title, v.description, v.exchange_for, ...Object.values(v.attrs || {}), ...(v.items || []).map((i) => i.title)].join(' \n ');
  const bannedHit = checkProhibited(text);
  if (bannedHit) return { status: 'moderation', note: `Автопроверка: возможно запрещённый товар или услуга («${bannedHit.slice(0, 40)}»)` };
  const a = analyzeText(text);
  if (a.suspicious) return { status: 'moderation', note: `Автопроверка: ${a.reasons.join(', ')}` };
  const recent = db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND created_at > ? AND is_demo = 0").get(user.id, now() - 3600).n;
  if (recent >= 10) return { status: 'moderation', note: 'Автопроверка: слишком много объявлений за короткое время' };
  return { status: 'active', note: null };
}

function assertCanUseCategory(user, categoryId) {
  const c = getCategory(categoryId);
  if (c && c.root.adult) {
    const age = userAge(user);
    if (age === null || age < config.adultAge) throw forbidden('Размещение в этой категории доступно только с 18 лет');
  }
}

/* ------------------------------------------------------------------ */
/* Создание / обновление                                               */
/* ------------------------------------------------------------------ */
const loadListing = (id) => db.prepare('SELECT * FROM listings WHERE id = ?').get(id);

function createListing(user, input) {
  const v = validateInput(input, { strict: true });
  assertCanUseCategory(user, v.category_id);
  const active = db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND status IN ('active','moderation','reserved')").get(user.id).n;
  if (active >= config.limits.activeListingsPerUser) throw bad('Достигнут лимит активных объявлений', 'limit');
  const photos = resolvePhotos(user.id, null, v.photos);
  const mod = autoModerate(user, v);
  const t = now();
  const run = db.transaction(() => {
    const id = db.prepare(`INSERT INTO listings(user_id,category_id,subcategory_id,kind,title,description,price_type,price,old_price,quantity,unit,condition,
        city,region,lat,lng,delivery,bargain,pickup,exchange_for,attrs,status,moderation_note,created_at,updated_at,published_at)
      VALUES (?,?,?,?,?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(user.id, v.category_id, v.subcategory_id, v.kind, v.title, v.description, v.price_type, v.price, v.quantity, v.unit, v.condition,
        v.city, v.region, v.lat, v.lng, v.delivery, v.bargain, v.pickup, v.exchange_for, JSON.stringify(v.attrs), mod.status, mod.note, t, t,
        mod.status === 'active' ? t : null).lastInsertRowid;
    savePhotos(id, photos);
    saveItems(id, v.items);
    if (v.price !== null) db.prepare('INSERT INTO price_history(listing_id, price, at) VALUES (?,?,?)').run(id, v.price, t);
    ftsIndex(id);
    return id;
  });
  const id = run();
  vocabAdd(v.title);
  if (mod.status === 'active') afterPublished(id);
  return id;
}

function updateListing(user, id, input) {
  const l = loadListing(id);
  if (!l) throw notFound('Объявление не найдено');
  if (l.user_id !== user.id) throw forbidden('Это чужое объявление');
  if (['removed'].includes(l.status)) throw forbidden('Объявление удалено администрацией');
  const v = validateInput(input, { strict: true });
  assertCanUseCategory(user, v.category_id);
  const photos = resolvePhotos(user.id, id, v.photos);
  const t = now();
  let status = l.status;
  let note = l.moderation_note;
  // Изменение текста опубликованного объявления снова проходит автопроверку
  const textChanged = l.title !== v.title || l.description !== v.description;
  if (['active', 'reserved', 'moderation', 'rejected'].includes(l.status) && (textChanged || l.status === 'rejected')) {
    const mod = autoModerate(user, v);
    if (mod.status === 'moderation') { status = 'moderation'; note = mod.note; }
    else if (['moderation', 'rejected'].includes(l.status)) { status = 'active'; note = null; }
  }
  let oldPrice = l.old_price;
  const priceChanged = v.price !== l.price && v.price !== null;
  if (priceChanged) {
    if (l.price !== null && v.price < l.price) oldPrice = l.price; // снижение цены → показываем старую
    else oldPrice = null; // рост цены сбрасывает отметку о скидке
  }
  const run = db.transaction(() => {
    db.prepare(`UPDATE listings SET category_id=?,subcategory_id=?,kind=?,title=?,description=?,price_type=?,price=?,old_price=?,quantity=?,unit=?,condition=?,
        city=?,region=?,lat=?,lng=?,delivery=?,bargain=?,pickup=?,exchange_for=?,attrs=?,status=?,moderation_note=?,updated_at=?,
        published_at = CASE WHEN published_at IS NULL AND ? = 'active' THEN ? ELSE published_at END WHERE id=?`)
      .run(v.category_id, v.subcategory_id, v.kind, v.title, v.description, v.price_type, v.price, oldPrice, v.quantity, v.unit, v.condition,
        v.city, v.region, v.lat, v.lng, v.delivery, v.bargain, v.pickup, v.exchange_for, JSON.stringify(v.attrs), status, note, t, status, t, id);
    savePhotos(id, photos);
    saveItems(id, v.items);
    if (priceChanged) db.prepare('INSERT INTO price_history(listing_id, price, at) VALUES (?,?,?)').run(id, v.price, t);
    ftsIndex(id);
  });
  run();
  vocabAdd(v.title);
  if (priceChanged && l.price !== null && v.price < l.price && ['active', 'reserved'].includes(status)) notifyPriceDrop(id, l.price, v.price, v.title);
  if (l.status !== 'active' && status === 'active') afterPublished(id);
  return id;
}

/** Смена статуса владельцем */
function setStatusByOwner(user, id, target) {
  const l = loadListing(id);
  if (!l) throw notFound('Объявление не найдено');
  if (l.user_id !== user.id) throw forbidden('Это чужое объявление');
  const allowed = {
    active: ['archived', 'sold', 'reserved'],
    reserved: ['active', 'sold', 'archived'],
    archived: ['active'],
    sold: ['active'],
    moderation: ['archived'],
    rejected: ['archived'],
  };
  if (!(allowed[l.status] || []).includes(target)) throw bad('Недопустимая смена статуса', 'bad_transition');
  if (target === 'active' && ['archived', 'sold'].includes(l.status)) {
    const v = { title: l.title, description: l.description, exchange_for: l.exchange_for, attrs: parseJSON(l.attrs, {}), items: [] };
    const mod = autoModerate(user, v);
    if (mod.status === 'moderation') {
      db.prepare("UPDATE listings SET status='moderation', moderation_note=?, updated_at=? WHERE id=?").run(mod.note, now(), id);
      return 'moderation';
    }
  }
  db.prepare('UPDATE listings SET status = ?, updated_at = ?, published_at = CASE WHEN ? = \'active\' AND ? IN (\'archived\',\'sold\') THEN ? ELSE published_at END WHERE id = ?')
    .run(target, now(), target, l.status, now(), id);
  if (target === 'active' && ['archived', 'sold'].includes(l.status)) afterPublished(id);
  notifyStatusChange(id, l.title, target);
  return target;
}

function deleteListing(user, id) {
  const l = loadListing(id);
  if (!l) throw notFound('Объявление не найдено');
  if (l.user_id !== user.id && user.role !== 'admin') throw forbidden('Это чужое объявление');
  const hasDeals = db.prepare("SELECT 1 FROM deals WHERE listing_id = ? AND status IN ('agreed','reserved','completed')").get(id);
  if (hasDeals) throw bad('Нельзя удалить объявление со сделкой. Снимите его с публикации.', 'has_deals');
  const photos = db.prepare('SELECT file, thumb FROM listing_photos WHERE listing_id = ?').all(id);
  db.prepare('DELETE FROM listings_fts WHERE rowid = ?').run(id);
  db.prepare('DELETE FROM listings WHERE id = ?').run(id);
  photos.forEach((p) => removeFiles(p.file, p.thumb));
}

/* ------------------------------------------------------------------ */
/* Уведомления, связанные с объявлением                                */
/* ------------------------------------------------------------------ */
function notifyPriceDrop(listingId, oldP, newP, title) {
  const favs = db.prepare('SELECT user_id FROM favorites WHERE listing_id = ?').all(listingId);
  const l = loadListing(listingId);
  for (const f of favs) {
    if (f.user_id === l.user_id) continue;
    notify(f.user_id, {
      type: 'price_drop', title: 'Цена снижена',
      body: `«${title}»: ${fmt(oldP)} → ${fmt(newP)}`, data: { listing_id: listingId },
    });
  }
}

function notifyStatusChange(listingId, title, status) {
  const labels = { sold: 'продано', reserved: 'забронировано', archived: 'снято с публикации', active: 'снова в продаже', removed: 'удалено' };
  if (!labels[status]) return;
  const favs = db.prepare('SELECT user_id FROM favorites WHERE listing_id = ?').all(listingId);
  const owner = db.prepare('SELECT user_id FROM listings WHERE id = ?').get(listingId);
  for (const f of favs) {
    if (owner && f.user_id === owner.user_id) continue;
    notify(f.user_id, { type: 'fav_status', title: 'Изменился статус товара', body: `«${title}» — ${labels[status]}`, data: { listing_id: listingId } });
  }
}

function afterPublished(listingId) {
  setImmediate(() => {
    try {
      const l = loadListing(listingId);
      if (!l || l.status !== 'active') return;
      // подписчики продавца
      const followers = db.prepare('SELECT follower_id FROM follows WHERE seller_id = ?').all(l.user_id);
      const seller = db.prepare('SELECT display_name FROM users WHERE id = ?').get(l.user_id);
      for (const f of followers) {
        notify(f.follower_id, { type: 'seller_new', title: `Новое у ${seller.display_name}`, body: l.title, data: { listing_id: l.id, seller_id: l.user_id } });
      }
      // сохранённые поиски
      const saved = db.prepare('SELECT * FROM saved_searches WHERE notify = 1 AND user_id != ?').all(l.user_id);
      for (const s of saved) {
        const params = parseJSON(s.params, {});
        const res = search({ ...params, only_id: l.id, limit: 1 }, null);
        if (res.items.length) {
          notify(s.user_id, { type: 'search_match', title: 'Новое по вашему поиску', body: `${s.name}: ${l.title}`, data: { listing_id: l.id, saved_search_id: s.id } });
        }
      }
    } catch (e) { console.error('afterPublished', e); }
  });
}

const fmt = (n) => `${Number(n).toLocaleString('ru-RU')} ₽`;

/* ------------------------------------------------------------------ */
/* Выдача: карточки и детальная страница                              */
/* ------------------------------------------------------------------ */
function hydrate(rows, viewer) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  const photos = db.prepare(`SELECT listing_id, thumb, file, color, width, height, sort FROM listing_photos WHERE listing_id IN (${ph}) ORDER BY listing_id, sort`).all(...ids);
  const firstPhoto = new Map(); const count = new Map();
  for (const p of photos) {
    count.set(p.listing_id, (count.get(p.listing_id) || 0) + 1);
    if (!firstPhoto.has(p.listing_id)) firstPhoto.set(p.listing_id, p);
  }
  const favs = new Set();
  if (viewer) db.prepare(`SELECT listing_id FROM favorites WHERE user_id = ? AND listing_id IN (${ph})`).all(viewer.id, ...ids).forEach((f) => favs.add(f.listing_id));
  const sellerIds = [...new Set(rows.map((r) => r.user_id))];
  const sellers = new Map();
  const urows = db.prepare(`SELECT * FROM users WHERE id IN (${sellerIds.map(() => '?').join(',')})`).all(...sellerIds);
  const stats = statsFor(sellerIds);
  urows.forEach((u) => sellers.set(u.id, publicUser(u, stats.get(u.id))));
  const tree = getTree();
  const catName = new Map();
  tree.forEach((r) => { catName.set(r.id, r.name); r.subs.forEach((s) => catName.set(s.id, s.name)); });
  return rows.map((r) => {
    const p = firstPhoto.get(r.id);
    const s = sellers.get(r.user_id);
    return {
      id: r.id, title: r.title, kind: r.kind, status: r.status,
      price: r.price, old_price: r.old_price && r.price !== null && r.old_price > r.price ? r.old_price : null,
      price_type: r.price_type, unit: r.unit, quantity: r.quantity, exchange_for: r.exchange_for,
      city: r.city, region: r.region, condition: r.condition, bargain: !!r.bargain || r.price_type === 'negotiable', delivery: !!r.delivery,
      published_at: r.published_at || r.created_at, updated_at: r.updated_at,
      photo: p ? { thumb: `/uploads/${p.thumb}`, color: p.color, w: p.width, h: p.height } : null,
      photos_count: count.get(r.id) || 0,
      is_fav: favs.has(r.id), is_demo: !!r.is_demo, views: r.views, favs: r.favs,
      category: { id: r.category_id, name: catName.get(r.category_id) },
      subcategory: r.subcategory_id ? { id: r.subcategory_id, name: catName.get(r.subcategory_id) } : null,
      seller: s ? { id: s.id, name: s.name, avatar: s.avatar, rating: s.rating, reviews: s.reviews, trusted: s.trusted, is_demo: s.is_demo } : null,
      moderation_note: viewer && viewer.id === r.user_id ? r.moderation_note : undefined,
      own: viewer ? viewer.id === r.user_id : false,
    };
  });
}

function attrsLabeled(l) {
  const root = getCategory(l.category_id);
  if (!root) return [];
  const a = parseJSON(l.attrs, {});
  return root.root.attrs.filter((d) => a[d.key] !== undefined && a[d.key] !== '').map((d) => ({
    key: d.key, label: d.label,
    value: d.type === 'bool' ? (a[d.key] ? 'Да' : 'Нет') : d.type === 'number' ? `${Number(a[d.key]).toLocaleString('ru-RU')}${d.unit ? ` ${d.unit}` : ''}` : String(a[d.key]),
    raw: a[d.key],
  }));
}

function detail(id, viewer) {
  const l = loadListing(id);
  if (!l) throw notFound('Объявление не найдено');
  const own = viewer && viewer.id === l.user_id;
  const staff = viewer && ['admin', 'moderator'].includes(viewer.role);
  if (!['active', 'reserved', 'sold'].includes(l.status) && !own && !staff) throw notFound('Объявление недоступно');
  // скрываем из выдачи при блокировке между пользователями
  if (viewer && !own && db.prepare('SELECT 1 FROM blocks WHERE user_id = ? AND blocked_id = ?').get(l.user_id, viewer.id)) throw notFound('Объявление недоступно');
  const card = hydrate([l], viewer)[0];
  const photos = db.prepare('SELECT file, thumb, color, width, height FROM listing_photos WHERE listing_id = ? ORDER BY sort').all(id)
    .map((p) => ({ url: `/uploads/${p.file}`, thumb: `/uploads/${p.thumb}`, color: p.color, w: p.width, h: p.height }));
  const items = db.prepare('SELECT title, price, quantity FROM listing_items WHERE listing_id = ? ORDER BY sort').all(id);
  const seller = db.prepare('SELECT * FROM users WHERE id = ?').get(l.user_id);
  const stats = statsFor([l.user_id]).get(l.user_id);
  const sellerPub = publicUser(seller, stats);
  const sellerActive = db.prepare("SELECT COUNT(*) n FROM listings WHERE user_id = ? AND status = 'active'").get(l.user_id).n;
  const following = viewer ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND seller_id = ?').get(viewer.id, l.user_id) : false;
  const reviews = db.prepare(`SELECT r.id, r.rating, r.text, r.reply, r.created_at, r.role, u.id AS author_id, u.display_name, u.avatar
      FROM reviews r JOIN users u ON u.id = r.author_id WHERE r.target_id = ? AND r.hidden = 0 ORDER BY r.created_at DESC LIMIT 5`).all(l.user_id);
  const textCheck = analyzeText(`${l.title}\n${l.description}`);
  const conv = viewer && !own ? db.prepare('SELECT id FROM conversations WHERE listing_id = ? AND buyer_id = ?').get(id, viewer.id) : null;
  const myDeal = viewer ? db.prepare("SELECT id, status, agreed_price FROM deals WHERE listing_id = ? AND (buyer_id = ? OR seller_id = ?) AND status != 'cancelled' ORDER BY id DESC LIMIT 1").get(id, viewer.id, viewer.id) : null;
  return {
    ...card,
    description: l.description,
    attrs: attrsLabeled(l), pickup: l.pickup,
    photos, items,
    seller: { ...sellerPub, active_listings: sellerActive, following },
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, text: r.text, reply: r.reply, created_at: r.created_at, role: r.role, author: { id: r.author_id, name: r.display_name, avatar: r.avatar } })),
    warnings: textCheck.suspicious ? textCheck.reasons : [],
    price_history: priceHistory(id),
    market: marketEstimate(l),
    conversation_id: conv ? conv.id : null,
    deal: myDeal || null,
    allowed_pickup: l.pickup,
    created_at: l.created_at,
  };
}

function priceHistory(id) {
  const rows = db.prepare('SELECT price, at FROM price_history WHERE listing_id = ? ORDER BY at, id').all(id);
  return rows;
}

/* ------------------------------------------------------------------ */
/* Ориентировочная рыночная цена — только по реальным данным           */
/* ------------------------------------------------------------------ */
const MIN_COMPARABLES = 5;

function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q; const base = Math.floor(pos); const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
}

function marketEstimate(l) {
  if (l.kind !== 'sell' || !l.price || !['fixed', 'negotiable', 'per_unit'].includes(l.price_type)) return { available: false, reason: 'not_applicable' };
  const attrs = parseJSON(l.attrs, {});
  const since = now() - 180 * 86400;
  const model = attrs.model ? String(attrs.model).toLowerCase() : null;
  const brand = attrs.manufacturer || attrs.brand || null;
  const tries = [];
  if (model && l.subcategory_id) tries.push({ basis: 'model', sql: "AND l.subcategory_id = ? AND LOWER(json_extract(l.attrs,'$.model')) = ?", args: [l.subcategory_id, model] });
  if (brand && l.subcategory_id) tries.push({ basis: 'brand', sql: "AND l.subcategory_id = ? AND COALESCE(json_extract(l.attrs,'$.manufacturer'), json_extract(l.attrs,'$.brand')) = ?", args: [l.subcategory_id, brand] });
  if (l.subcategory_id) tries.push({ basis: 'subcategory', sql: 'AND l.subcategory_id = ?', args: [l.subcategory_id] });
  for (const t of tries) {
    const rows = db.prepare(`SELECT l.price AS p FROM listings l WHERE l.id != ? AND l.kind='sell' AND l.price > 0 AND l.price_type IN ('fixed','negotiable','per_unit')
      AND l.status IN ('active','reserved','sold') AND l.published_at > ? AND l.is_demo = ? ${t.sql}`).all(l.id, since, l.is_demo, ...t.args).map((r) => r.p);
    const deals = db.prepare(`SELECT d.agreed_price AS p FROM deals d JOIN listings l ON l.id = d.listing_id WHERE d.status='completed' AND d.agreed_price > 0 AND l.id != ?
      AND d.completed_at > ? ${t.sql}`).all(l.id, since, ...t.args).map((r) => r.p);
    const all = rows.concat(deals).sort((a, b) => a - b);
    if (all.length >= MIN_COMPARABLES) {
      // отсечение выбросов по межквартильному размаху
      const q1 = quantile(all, 0.25); const q3 = quantile(all, 0.75); const iqr = q3 - q1;
      const cleaned = all.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
      if (cleaned.length >= MIN_COMPARABLES) {
        const median = Math.round(quantile(cleaned, 0.5));
        return {
          available: true, basis: t.basis, count: cleaned.length, median,
          low: Math.round(quantile(cleaned, 0.25)), high: Math.round(quantile(cleaned, 0.75)),
          verdict: l.price < quantile(cleaned, 0.25) ? 'below' : l.price > quantile(cleaned, 0.75) ? 'above' : 'fair',
          completed_deals: deals.length,
        };
      }
    }
  }
  return { available: false, reason: 'insufficient_data', needed: MIN_COMPARABLES };
}

/* ------------------------------------------------------------------ */
/* Поиск                                                               */
/* ------------------------------------------------------------------ */
const vocab = new Map(); let vocabBuiltAt = 0;
const tokenize = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/i).filter(Boolean);
function vocabAdd(text) { for (const w of tokenize(text)) if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 1); }
function vocabRebuild() {
  vocab.clear();
  for (const r of db.prepare("SELECT title, attrs FROM listings WHERE status IN ('active','reserved','sold')").all()) {
    vocabAdd(r.title);
    const a = parseJSON(r.attrs, {});
    if (a.model) vocabAdd(a.model);
    if (a.manufacturer) vocabAdd(a.manufacturer);
    if (a.brand) vocabAdd(a.brand);
  }
  getTree().forEach((c) => { vocabAdd(c.name); c.subs.forEach((s) => vocabAdd(s.name)); });
  vocabBuiltAt = Date.now();
}
function vocabEnsure() { if (!vocabBuiltAt || Date.now() - vocabBuiltAt > 10 * 60 * 1000) vocabRebuild(); }

function suggestWord(w) {
  if (w.length < 4 || vocab.has(w)) return null;
  const max = w.length <= 5 ? 1 : 2;
  const found = [];
  for (const [cand, cnt] of vocab) {
    if (Math.abs(cand.length - w.length) > max) continue;
    const d = levenshtein(w, cand, max);
    if (d <= max) found.push({ cand, d, cnt });
  }
  found.sort((a, b) => a.d - b.d || b.cnt - a.cnt);
  return found.slice(0, 3).map((f) => f.cand);
}

const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,./`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>?~";
const RU = 'йцукенгшщзхъфывапролджэячсмитьбю.ёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,Ё';
function fixLayout(s) {
  const toRu = [...s].map((c) => { const i = EN.indexOf(c); return i >= 0 ? RU[i] : c; }).join('');
  const toEn = [...s].map((c) => { const i = RU.indexOf(c); return i >= 0 ? EN[i] : c; }).join('');
  return { toRu, toEn };
}

/* Синонимы: русское написание ↔ латиница (поиск по бренду на любом языке) */
const SYN_GROUPS = [
  ['айфон', 'iphone'], ['самсунг', 'samsung'], ['сяоми', 'ксиоми', 'ксиаоми', 'xiaomi'], ['хуавей', 'хуавэй', 'huawei'], ['хонор', 'honor'],
  ['эпл', 'эппл', 'apple'], ['макбук', 'macbook'], ['айпад', 'ipad'], ['эирподс', 'airpods'], ['леново', 'lenovo'], ['асус', 'asus'], ['эйсер', 'acer'],
  ['плейстейшн', 'плейстейшен', 'playstation'], ['иксбокс', 'xbox'], ['нинтендо', 'nintendo'], ['сони', 'sony'], ['филипс', 'philips'],
  ['тойота', 'toyota'], ['ниссан', 'nissan'], ['хонда', 'honda'], ['мазда', 'mazda'], ['мицубиси', 'mitsubishi'], ['субару', 'subaru'], ['сузуки', 'suzuki'],
  ['бмв', 'bmw'], ['мерседес', 'mercedes'], ['ауди', 'audi'], ['фольксваген', 'volkswagen'], ['шкода', 'skoda'], ['рено', 'renault'], ['форд', 'ford'],
  ['киа', 'kia'], ['хендай', 'хёндай', 'хундай', 'hyundai'], ['лада', 'lada'], ['ваз', 'lada'], ['опель', 'opel'], ['вольво', 'volvo'], ['лексус', 'lexus'],
  ['ямаха', 'yamaha'], ['кавасаки', 'kawasaki'], ['харлей', 'harley'], ['бош', 'bosch'], ['макита', 'makita'], ['дewalt', 'девольт'], ['лего', 'lego'],
  ['дайсон', 'dyson'], ['гугл', 'google'], ['реалми', 'realme'], ['найк', 'nike'], ['адидас', 'adidas'], ['пума', 'puma'], ['телефон', 'смартфон'],
  ['ноутбук', 'laptop'], ['велосипед', 'велик'], ['холодильник', 'холодос'],
  ['галакси', 'гэлакси', 'гелакси', 'galaxy'], ['редми', 'redmi'], ['поко', 'poco'], ['пиксель', 'pixel'], ['плэйстейшн', 'ps5', 'playstation'],
  ['наушники', 'airpods'], ['кроссовки', 'кеды'], ['телевизор', 'тв'], ['стиралка', 'стиральная'], ['пылесос', 'dyson'], ['дрель', 'шуруповерт'],
  ['гитара', 'guitar'], ['монитор', 'monitor'], ['видеокарта', 'видюха', 'gpu', 'geforce', 'radeon'], ['процессор', 'cpu', 'ryzen'],
];
const SYN = new Map();
for (const g of SYN_GROUPS) for (const w of g) SYN.set(w, [...(SYN.get(w) || []), ...g.filter((x) => x !== w)]);

function ftsExpr(tokens, expand) {
  const parts = [];
  const like = [];
  for (const t of tokens) {
    if (t.length < 3) { like.push(t); continue; }
    const alts = [t, ...(SYN.get(t) || []).filter((s) => s.length >= 3)];
    if (expand) { const s = suggestWord(t); if (s) alts.push(...s); }
    parts.push(alts.length > 1 ? `(${alts.map((a) => `"${a}"`).join(' OR ')})` : `"${t}"`);
  }
  return { match: parts.join(' AND '), like };
}

function buildWhere(p, viewer, ctx) {
  const w = []; const a = [];
  w.push("l.status = 'active'");
  if (p.only_id) { w.push('l.id = ?'); a.push(int(p.only_id)); }
  const kind = p.kind === 'wanted' ? 'wanted' : p.kind === 'all' ? null : 'sell';
  if (kind) { w.push('l.kind = ?'); a.push(kind); }
  if (p.seller_id) { w.push('l.user_id = ?'); a.push(int(p.seller_id)); }
  if (p.category_id) { w.push('l.category_id = ?'); a.push(int(p.category_id)); }
  if (p.subcategory_id) { w.push('l.subcategory_id = ?'); a.push(int(p.subcategory_id)); }
  if (p.city) { w.push('l.city = ?'); a.push(String(p.city)); }
  else if (p.region) { w.push('l.region = ?'); a.push(String(p.region)); }
  if (p.price_min !== undefined && p.price_min !== '' && int(p.price_min) !== null) { w.push('l.price >= ?'); a.push(int(p.price_min)); }
  if (p.price_max !== undefined && p.price_max !== '' && int(p.price_max) !== null) { w.push('l.price <= ?'); a.push(int(p.price_max)); }
  const conds = String(p.condition || '').split(',').filter((c) => CONDITIONS.includes(c));
  if (conds.length) { w.push(`l.condition IN (${conds.map(() => '?').join(',')})`); a.push(...conds); }
  if (p.bargain === '1' || p.bargain === 1 || p.bargain === true) w.push("(l.bargain = 1 OR l.price_type = 'negotiable')");
  if (p.delivery === '1' || p.delivery === 1 || p.delivery === true) w.push('l.delivery = 1');
  if (PRICE_TYPES.includes(p.price_type)) { w.push('l.price_type = ?'); a.push(p.price_type); }
  const min = Number(p.seller_rating);
  if (min > 0) { w.push('l.user_id IN (SELECT target_id FROM reviews WHERE hidden = 0 GROUP BY target_id HAVING AVG(rating) >= ?)'); a.push(min); }
  const since = { day: 86400, week: 7 * 86400, month: 30 * 86400 }[p.posted];
  if (since) { w.push('l.published_at >= ?'); a.push(now() - since); }
  // характеристики: a.manufacturer=Apple, a.year_min=2015, a.warranty=1
  for (const [k, val] of Object.entries(p)) {
    const m = /^a\.([a-z_]+?)(_min|_max)?$/.exec(k);
    if (!m || val === '' || val === undefined) continue;
    const path = `$.${m[1]}`;
    if (m[2] === '_min') { w.push('CAST(json_extract(l.attrs, ?) AS REAL) >= ?'); a.push(path, Number(val)); }
    else if (m[2] === '_max') { w.push('CAST(json_extract(l.attrs, ?) AS REAL) <= ?'); a.push(path, Number(val)); }
    else if (val === '1' || val === 'true') { w.push('json_extract(l.attrs, ?) = 1'); a.push(path); }
    else { w.push('json_extract(l.attrs, ?) = ?'); a.push(path, String(val)); }
  }
  if (!config.allowDemo || p.demo === '0' || p.demo === 0 || p.demo === false) w.push('l.is_demo = 0');
  if (p.demo === 'only') w.push('l.is_demo = 1');
  if (viewer) {
    w.push('l.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)'); a.push(viewer.id);
    w.push('l.user_id NOT IN (SELECT user_id FROM blocks WHERE blocked_id = ?)'); a.push(viewer.id);
  }
  // возрастные ограничения: категории 18+ скрыты от несовершеннолетних
  const age = viewer ? userAge(viewer) : null;
  if (viewer && (age === null || age < config.adultAge)) {
    w.push('l.category_id NOT IN (SELECT id FROM categories WHERE adult_only = 1)');
  }
  if (ctx.match) { w.push('listings_fts MATCH ?'); a.push(ctx.match); }
  for (const t of ctx.like) { w.push('l.title LIKE ?'); a.push(`%${t}%`); }
  return { where: w.join(' AND '), args: a };
}

function runSearch(p, viewer, tokens, expand) {
  const { match, like } = ftsExpr(tokens, expand);
  const ctx = { match, like };
  const { where, args } = buildWhere(p, viewer, ctx);
  const from = match ? 'FROM listings l JOIN listings_fts ON listings_fts.rowid = l.id' : 'FROM listings l';
  const limit = clamp(int(p.limit, 24) || 24, 1, 48);
  const offset = Math.max(0, int(p.offset, 0) || 0);
  let order = 'l.published_at DESC, l.id DESC';
  const sort = p.sort;
  const extra = []; const extraArgs = [];
  if (sort === 'price_asc') order = 'l.price IS NULL, l.price ASC, l.id DESC';
  else if (sort === 'price_desc') order = 'l.price DESC, l.id DESC';
  else if (sort === 'popular') { order = '((l.favs * 8 + l.views) * 1.0 / (1 + (? - COALESCE(l.published_at, l.created_at)) / 604800.0)) DESC, l.id DESC'; extra.push(now()); }
  else if (sort === 'relevance' && match) order = 'bm25(listings_fts, 8.0, 1.0, 3.0) ASC, l.published_at DESC';
  else if (sort === 'near' && viewer && viewer.city) {
    const c = findCity(p.city || viewer.city);
    if (c) { order = '((l.lat - ?) * (l.lat - ?) + ((l.lng - ?) * (l.lng - ?)) * 0.35) ASC, l.published_at DESC'; extra.push(c.lat, c.lat, c.lng, c.lng); }
  }
  const total = db.prepare(`SELECT COUNT(*) n ${from} WHERE ${where}`).get(...args).n;
  const rows = db.prepare(`SELECT l.* ${from} WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, ...extra, limit, offset);
  return { total, rows, limit, offset };
}

function search(p, viewer) {
  vocabEnsure();
  const q = cleanLine(p.q, 120);
  let tokens = tokenize(q);
  let res = runSearch(p, viewer, tokens, false);
  let corrected = null;
  if (tokens.length && res.total < 3 && !p.only_id) {
    // 1) опечатки (расстояние Левенштейна по словарю)
    const exp = runSearch(p, viewer, tokens, true);
    if (exp.total > res.total) {
      res = exp;
      corrected = tokens.map((t) => { const s = suggestWord(t); return s ? s[0] : t; }).join(' ');
    }
  }
  if (tokens.length && res.total === 0 && !p.only_id) {
    // 2) неправильная раскладка клавиатуры
    const { toRu, toEn } = fixLayout(q);
    for (const alt of [toRu, toEn]) {
      if (alt === q) continue;
      const t2 = tokenize(alt);
      const r2 = runSearch(p, viewer, t2, false);
      if (r2.total > 0) { res = r2; corrected = alt; break; }
    }
  }
  const items = hydrate(res.rows, viewer);
  return { items, total: res.total, offset: res.offset, limit: res.limit, hasMore: res.offset + items.length < res.total, corrected };
}

function suggest(q, viewer) {
  vocabEnsure();
  const s = cleanLine(q, 60).toLowerCase().replace(/ё/g, 'е');
  const out = [];
  if (s.length < 2) return out;
  // 1) популярные запросы пользователей
  const popular = db.prepare(`SELECT query, COUNT(*) n FROM search_log WHERE query LIKE ? AND at > ? GROUP BY query ORDER BY n DESC LIMIT 4`).all(`${s}%`, now() - 30 * 86400);
  popular.forEach((r) => out.push({ type: 'query', text: r.query }));
  // 2) категории
  getTree().forEach((c) => {
    if (c.name.toLowerCase().includes(s)) out.push({ type: 'category', text: c.name, category_id: c.id });
    c.subs.forEach((sub) => { if (sub.name.toLowerCase().includes(s)) out.push({ type: 'category', text: sub.name, category_id: c.id, subcategory_id: sub.id }); });
  });
  // 3) слова из реальных объявлений (последнее слово запроса)
  const parts = s.split(/\s+/); const last = parts.pop();
  if (last.length >= 2) {
    const words = [];
    for (const [w, cnt] of vocab) if (w.startsWith(last) && w !== last) words.push([w, cnt]);
    words.sort((a, b) => b[1] - a[1]);
    words.slice(0, 5).forEach(([w]) => out.push({ type: 'query', text: [...parts, w].join(' ') }));
  }
  // 4) исправление опечаток
  const fix = suggestWord(last);
  if (fix) out.push({ type: 'query', text: [...parts, fix[0]].join(' '), hint: 'возможно, вы искали' });
  const seen = new Set();
  return out.filter((x) => { const k = x.type + x.text.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
}

/* ------------------------------------------------------------------ */
/* Рекомендации и блоки главной                                        */
/* ------------------------------------------------------------------ */
function recommendations(viewer, limit = 12, noDemo = false) {
  if (!viewer) return null;
  const aff = new Map(); const subAff = new Map();
  const add = (map, id, w) => { if (id) map.set(id, (map.get(id) || 0) + w); };
  const since = now() - 45 * 86400;
  db.prepare(`SELECT l.category_id c, l.subcategory_id s, COUNT(*) n FROM view_log v JOIN listings l ON l.id = v.listing_id WHERE v.user_id = ? AND v.at > ? GROUP BY c, s`).all(viewer.id, since)
    .forEach((r) => { add(aff, r.c, r.n); add(subAff, r.s, r.n); });
  db.prepare(`SELECT l.category_id c, l.subcategory_id s, COUNT(*) n FROM favorites f JOIN listings l ON l.id = f.listing_id WHERE f.user_id = ? GROUP BY c, s`).all(viewer.id)
    .forEach((r) => { add(aff, r.c, r.n * 3); add(subAff, r.s, r.n * 3); });
  db.prepare(`SELECT l.category_id c, l.subcategory_id s, COUNT(*) n FROM conversations cv JOIN listings l ON l.id = cv.listing_id WHERE cv.buyer_id = ? GROUP BY c, s`).all(viewer.id)
    .forEach((r) => { add(aff, r.c, r.n * 4); add(subAff, r.s, r.n * 4); });
  const queries = db.prepare('SELECT query FROM search_history WHERE user_id = ? ORDER BY at DESC LIMIT 15').all(viewer.id);
  for (const { query } of queries) {
    const tk = tokenize(query).filter((t) => t.length >= 3);
    if (!tk.length) continue;
    try {
      const rows = db.prepare('SELECT l.category_id c, l.subcategory_id s FROM listings l JOIN listings_fts ON listings_fts.rowid = l.id WHERE listings_fts MATCH ? AND l.status = \'active\' LIMIT 20')
        .all(tk.map((t) => `"${t}"`).join(' AND '));
      rows.forEach((r) => { add(aff, r.c, 2 / Math.max(rows.length, 1) * 5); add(subAff, r.s, 2 / Math.max(rows.length, 1) * 5); });
    } catch { /* ignore */ }
  }
  if (!aff.size) return null;
  const top = [...aff.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map((e) => e[0]);
  const seen = new Map(db.prepare('SELECT listing_id, COUNT(*) n FROM view_log WHERE user_id = ? GROUP BY listing_id').all(viewer.id).map((r) => [r.listing_id, r.n]));
  const favs = new Set(db.prepare('SELECT listing_id FROM favorites WHERE user_id = ?').all(viewer.id).map((r) => r.listing_id));
  const cities = findCity(viewer.city);
  const age = userAge(viewer);
  const rows = db.prepare(`SELECT l.* FROM listings l WHERE l.status = 'active' AND l.kind = 'sell' AND l.user_id != ? AND l.category_id IN (${top.map(() => '?').join(',')})
      AND l.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)
      ${age === null || age < config.adultAge ? 'AND l.category_id NOT IN (SELECT id FROM categories WHERE adult_only = 1)' : ''}
      ${noDemo || !config.allowDemo ? 'AND l.is_demo = 0' : ''}
      ORDER BY l.published_at DESC LIMIT 400`).all(viewer.id, ...top, viewer.id);
  const scored = rows.filter((r) => !favs.has(r.id)).map((r) => {
    const ageDays = (now() - (r.published_at || r.created_at)) / 86400;
    let score = (aff.get(r.category_id) || 0) + (subAff.get(r.subcategory_id) || 0) * 0.6;
    score = Math.log2(1 + score) * 2;
    score += Math.exp(-ageDays / 14) * 1.5;
    score += Math.log10(1 + r.views + r.favs * 5) * 0.3;
    if (cities && r.city === viewer.city) score += 0.8;
    score -= Math.min(seen.get(r.id) || 0, 3) * 0.7;
    return { r, score };
  }).sort((a, b) => b.score - a.score);
  // разнообразие: не более 4 из одной подкатегории подряд
  const picked = []; const subCount = new Map();
  for (const x of scored) {
    const k = x.r.subcategory_id || x.r.category_id;
    if ((subCount.get(k) || 0) >= 4) continue;
    subCount.set(k, (subCount.get(k) || 0) + 1);
    picked.push(x.r);
    if (picked.length >= limit) break;
  }
  const names = new Map(); getTree().forEach((c) => { names.set(c.id, c.name); c.subs.forEach((s) => names.set(s.id, s.name)); });
  const topSub = [...subAff.entries()].sort((a, b) => b[1] - a[1])[0];
  return { items: hydrate(picked, viewer), reason: topSub ? `Вам может понравиться: «${names.get(topSub[0])}»` : 'На основе ваших просмотров' };
}

function sectionRows(sql, args, viewer) { return hydrate(db.prepare(sql).all(...args), viewer); }

function blockClause(viewer, noDemo = false) {
  const demoSql = !config.allowDemo || noDemo ? ' AND l.is_demo = 0' : '';
  if (!viewer) return { sql: demoSql, args: [] };
  const age = userAge(viewer);
  return {
    sql: `${demoSql} AND l.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?) AND l.user_id NOT IN (SELECT user_id FROM blocks WHERE blocked_id = ?)
      ${age === null || age < config.adultAge ? ' AND l.category_id NOT IN (SELECT id FROM categories WHERE adult_only = 1)' : ''}`,
    args: [viewer.id, viewer.id],
  };
}

function homeFeed(viewer, cityName, opts = {}) {
  const noDemo = !!opts.noDemo;
  const city = findCity(cityName || (viewer && viewer.city));
  const b = blockClause(viewer, noDemo);
  const base = "SELECT l.* FROM listings l WHERE l.status = 'active' AND l.kind = 'sell'";
  const sections = [];
  const rec = recommendations(viewer, 12, noDemo);
  if (rec && rec.items.length) sections.push({ key: 'recommended', title: 'Рекомендации для вас', subtitle: rec.reason, items: rec.items });
  if (viewer) {
    const viewed = hydrate(db.prepare(`SELECT l.* FROM view_log v JOIN listings l ON l.id = v.listing_id WHERE v.user_id = ? AND l.status IN ('active','reserved')${noDemo || !config.allowDemo ? ' AND l.is_demo = 0' : ''} ORDER BY v.at DESC LIMIT 40`).all(viewer.id)
      .filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i).slice(0, 12), viewer);
    if (viewed.length) sections.push({ key: 'viewed', title: 'Вы недавно смотрели', items: viewed });
  }
  if (city) {
    const box = db.prepare(`${base} AND l.lat BETWEEN ? AND ? AND l.lng BETWEEN ? AND ?${b.sql} ORDER BY l.published_at DESC LIMIT 120`)
      .all(city.lat - 1.2, city.lat + 1.2, city.lng - 2.2, city.lng + 2.2, ...b.args)
      .map((r) => ({ r, d: haversine(city.lat, city.lng, r.lat, r.lng) })).filter((x) => x.d <= 120).sort((a, b2) => a.d - b2.d || b2.r.published_at - a.r.published_at).slice(0, 12);
    if (box.length) {
      const items = hydrate(box.map((x) => x.r), viewer);
      items.forEach((it, i) => { it.distance_km = Math.round(box[i].d); });
      sections.push({ key: 'nearby', title: 'Товары поблизости', subtitle: `В радиусе 120 км от города ${city.name}`, items });
    }
  }
  const mk = (key, title, sql, args = [], subtitle) => {
    const items = sectionRows(sql, args, viewer);
    if (items.length) sections.push({ key, title, subtitle, items });
  };
  mk('recent', 'Недавно опубликовано', `${base}${b.sql} ORDER BY l.published_at DESC, l.id DESC LIMIT 12`, b.args);
  mk('popular', 'Популярное', `${base} AND l.published_at > ?${b.sql} ORDER BY ((l.favs * 8 + l.views) * 1.0 / (1 + (? - l.published_at) / 604800.0)) DESC LIMIT 12`, [now() - 30 * 86400, ...b.args, now()]);
  mk('price_drops', 'Цена снижена', `${base} AND l.old_price IS NOT NULL AND l.old_price > l.price${b.sql} ORDER BY l.updated_at DESC LIMIT 12`, b.args);
  mk('bargain', 'Готовы торговаться', `${base} AND (l.bargain = 1 OR l.price_type = 'negotiable')${b.sql} ORDER BY l.published_at DESC LIMIT 12`, b.args);
  mk('free', 'Отдают даром', `${base} AND l.price_type = 'free'${b.sql} ORDER BY l.published_at DESC LIMIT 12`, b.args);
  if (!rec) {
    // нет истории — честно говорим об этом и показываем популярное
    const pop = sections.find((s) => s.key === 'popular');
    if (pop) pop.subtitle = viewer ? 'Пока мало данных для персональных рекомендаций' : 'Войдите, чтобы получить персональные рекомендации';
  }
  return { city: city ? city.name : null, sections, personalized: !!rec };
}

function similar(l, viewer, limit = 8) {
  const attrs = parseJSON(l.attrs, {});
  const brand = attrs.manufacturer || attrs.brand || null;
  const b = blockClause(viewer);
  const lo = l.price ? Math.floor(l.price * 0.5) : 0; const hi = l.price ? Math.ceil(l.price * 1.7) : 1e12;
  const rows = db.prepare(`SELECT l.* FROM listings l WHERE l.status = 'active' AND l.id != ? AND l.kind = ? AND l.category_id = ?
      AND (l.subcategory_id IS ? OR l.subcategory_id = ?) AND (l.price IS NULL OR l.price BETWEEN ? AND ?)${b.sql} ORDER BY l.published_at DESC LIMIT 60`)
    .all(l.id, l.kind, l.category_id, l.subcategory_id, l.subcategory_id, lo, hi, ...b.args);
  const scored = rows.map((r) => {
    const ra = parseJSON(r.attrs, {});
    let s = 0;
    if (brand && (ra.manufacturer === brand || ra.brand === brand)) s += 3;
    if (r.city === l.city) s += 1;
    if (l.price && r.price) s += 1 - Math.min(1, Math.abs(r.price - l.price) / l.price);
    return { r, s };
  }).sort((a, b2) => b2.s - a.s).slice(0, limit).map((x) => x.r);
  return hydrate(scored, viewer);
}

/** Учёт просмотра: один просмотр от одного посетителя в сутки, владелец не считается */
function registerView(listingId, viewer, ip) {
  const l = db.prepare('SELECT id, user_id, status FROM listings WHERE id = ?').get(listingId);
  if (!l || l.status !== 'active') return;
  if (viewer && viewer.id === l.user_id) return;
  const day = Math.floor(now() / 86400);
  const key = viewer ? `u${viewer.id}` : `ip${require('crypto').createHash('sha1').update(String(ip)).digest('hex').slice(0, 12)}`;
  const r = db.prepare('INSERT OR IGNORE INTO view_log(listing_id,user_id,viewer_key,day,at) VALUES (?,?,?,?,?)').run(listingId, viewer ? viewer.id : null, key, day, now());
  if (r.changes) db.prepare('UPDATE listings SET views = views + 1 WHERE id = ?').run(listingId);
  else if (viewer) db.prepare('UPDATE view_log SET at = ? WHERE listing_id = ? AND viewer_key = ? AND day = ?').run(now(), listingId, key, day);
}

module.exports = {
  PRICE_TYPES, CONDITIONS, PICKUPS, UNITS,
  validateInput, createListing, updateListing, setStatusByOwner, deleteListing, loadListing,
  hydrate, detail, search, suggest, homeFeed, recommendations, similar, registerView, marketEstimate, priceHistory,
  vocabRebuild, vocabAdd, notifyStatusChange, afterPublished, autoModerate, attrsLabeled, resolvePhotos, savePhotos,
};
