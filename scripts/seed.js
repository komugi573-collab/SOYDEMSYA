'use strict';
/**
 * Наполнение базы ДЕМОНСТРАЦИОННЫМИ данными.
 *   npm run seed            — добавить демо-данные (если их ещё нет)
 *   npm run seed -- --reset — удалить прежние демо-данные и создать заново
 *   npm run seed -- --remove — только удалить демо-данные
 *
 * Все демо-пользователи и объявления помечены is_demo = 1, не имеют пароля для входа
 * (хэш случайный и нигде не сохраняется) и не смешиваются с реальными данными в статистике и рейтингах.
 */
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../server/config');
const { db, now, ftsIndex } = require('../server/db');
const { seedCategories, getTree, invalidate } = require('../server/categories');
const { CITIES, findCity } = require('../server/cities');
const { processImage, removeFiles } = require('../server/services/images');
const { analyzeText, checkProhibited } = require('../server/security');
const { DEFAULT_PRIVACY } = require('../server/services/users');
const data = require('./demo-data');

const args = new Set(process.argv.slice(2));
const DAY = 86400;

/* ---------- детерминированный ГСЧ: одинаковый результат при каждом запуске ---------- */
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rnd = mulberry32(20261130);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
const between = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const roundPrice = (p) => {
  if (p < 100) return Math.round(p);
  if (p < 1000) return Math.round(p / 10) * 10;
  if (p < 20000) return Math.round(p / 100) * 100;
  if (p < 200000) return Math.round(p / 500) * 500;
  if (p < 2000000) return Math.round(p / 5000) * 5000;
  return Math.round(p / 50000) * 50000;
};

/* ---------- удаление демо-данных ---------- */
function removeDemo() {
  const photos = db.prepare('SELECT lp.file, lp.thumb FROM listing_photos lp JOIN listings l ON l.id = lp.listing_id WHERE l.is_demo = 1').all();
  const avatars = db.prepare('SELECT avatar FROM users WHERE is_demo = 1 AND avatar IS NOT NULL').all();
  db.prepare('DELETE FROM listings_fts WHERE rowid IN (SELECT id FROM listings WHERE is_demo = 1)').run();
  db.prepare('DELETE FROM users WHERE is_demo = 1').run(); // каскадом удаляются объявления, сделки, отзывы, избранное
  db.prepare('DELETE FROM listings WHERE is_demo = 1').run();
  photos.forEach((p) => removeFiles(p.file, p.thumb));
  avatars.forEach((a) => { const rel = a.avatar.replace('/uploads/', ''); removeFiles(rel, rel.replace('.webp', '_t.webp')); });
  console.log(`Демо-данные удалены (файлов: ${photos.length + avatars.length}).`);
}

/* ---------- изображения-заглушки ---------- */
const PALETTES = {
  'Смартфоны и планшеты': [212, 'phone'], 'Компьютеры и ноутбуки': [226, 'laptop'], 'Комплектующие': [188, 'chip'], 'Бытовая техника': [196, 'fridge'],
  'Электроника': [262, 'plug'], 'Автомобили': [8, 'car'], 'Мотоциклы': [24, 'moto'], 'Велосипеды': [150, 'bike'], 'Автозапчасти': [34, 'gear'],
  'Строительные материалы': [28, 'bricks'], 'Инструменты': [44, 'tools'], 'Мебель': [30, 'sofa'], 'Товары для дома': [168, 'home'], 'Продукты питания': [92, 'food'],
  'Одежда и обувь': [326, 'shirt'], 'Книги': [18, 'book'], 'Коллекционные предметы': [48, 'medal'], 'Игрушки': [338, 'toy'], 'Спортивные товары': [140, 'ball'],
  'Сад и огород': [110, 'leaf'], 'Канцелярия': [236, 'pencil'], 'Недвижимость': [204, 'building'], 'Услуги': [172, 'briefcase'], 'Антиквариат': [38, 'vase'],
  'Б/у вещи': [128, 'recycle'], 'Разное': [280, 'dots'],
};

const GLYPH = {
  phone: '<rect x="-34" y="-62" width="68" height="124" rx="12" fill="none" stroke="#fff" stroke-width="7"/><circle cx="0" cy="46" r="4" fill="#fff"/>',
  laptop: '<rect x="-62" y="-40" width="124" height="76" rx="7" fill="none" stroke="#fff" stroke-width="7"/><path d="M-76 48h152" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
  chip: '<rect x="-36" y="-36" width="72" height="72" rx="8" fill="none" stroke="#fff" stroke-width="7"/><path d="M-18 -52v16M0 -52v16M18 -52v16M-18 36v16M0 36v16M18 36v16M-52 -18h16M-52 0h16M-52 18h16M36 -18h16M36 0h16M36 18h16" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
  fridge: '<rect x="-34" y="-64" width="68" height="128" rx="9" fill="none" stroke="#fff" stroke-width="7"/><path d="M-34 -14h68M-22 -40v12M-22 6v18" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
  plug: '<path d="M-20 -60v32M20 -60v32M-34 -28h68v22a34 34 0 0 1-68 0zM0 28v36" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  car: '<path d="M-66 18v-22l16-30h52l22 30h30v22zM-46 18a14 14 0 1 0 28 0M26 18a14 14 0 1 0 28 0" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  moto: '<circle cx="-48" cy="22" r="22" fill="none" stroke="#fff" stroke-width="7"/><circle cx="48" cy="22" r="22" fill="none" stroke="#fff" stroke-width="7"/><path d="M-48 22l20-44h40l36 44M-8-22l-8-16h-16" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  bike: '<circle cx="-46" cy="22" r="26" fill="none" stroke="#fff" stroke-width="7"/><circle cx="46" cy="22" r="26" fill="none" stroke="#fff" stroke-width="7"/><path d="M-46 22l22-48h40l30 48M-24-26l30 48" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<circle cx="0" cy="0" r="22" fill="none" stroke="#fff" stroke-width="7"/><path d="M0-62v20M0 42v20M-62 0h20M42 0h20M-44-44l14 14M30 30l14 14M-44 44l14-14M30-30l14-14" stroke="#fff" stroke-width="8" stroke-linecap="round"/>',
  bricks: '<path d="M-58-40h116v26h-116zM-58-14h58v26h-58zM0-14h58v26H0zM-58 12h116v26h-116z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
  tools: '<path d="M-48 48l60-60M-14-34a26 26 0 0 1 40 36l-12-6-10 10 6 12a26 26 0 0 1-36-40" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  sofa: '<path d="M-56 4v-34a12 12 0 0 1 12-12h88a12 12 0 0 1 12 12v34M-68 4a12 12 0 0 1 24 0v22h88V4a12 12 0 0 1 24 0v36h-136zM-52 40v14M52 40v14" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M-60 6l60-54 60 54M-42-8v56h84v-56M-12 48V16h24v32" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  food: '<path d="M-44 8a44 40 0 0 1 88 0zM-52 8h104l-8 34h-88zM-30-26l-6-18M0-34v-18M30-26l6-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  shirt: '<path d="M-24-50l-44 24 14 28 16-8v58h76v-58l16 8 14-28-44-24a24 18 0 0 1-48 0z" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  book: '<path d="M-56-46h44a14 14 0 0 1 12 8v86a14 14 0 0 0-12-8h-44zM56-46H12A14 14 0 0 0 0-38v86a14 14 0 0 1 12-8h44z" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  medal: '<circle cx="0" cy="12" r="30" fill="none" stroke="#fff" stroke-width="7"/><path d="M-20-20l-14-34h28l6 16M20-20l14-34h-28l-6 16" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  toy: '<rect x="-46" y="-6" width="92" height="52" rx="8" fill="none" stroke="#fff" stroke-width="7"/><path d="M-30-6v-14h20v14M10-6v-14h20v14" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  ball: '<circle cx="0" cy="0" r="46" fill="none" stroke="#fff" stroke-width="7"/><path d="M0-46v92M-46 0h92M-32-32a46 46 0 0 1 0 64M32-32a46 46 0 0 0 0 64" fill="none" stroke="#fff" stroke-width="5"/>',
  leaf: '<path d="M-44 44C-48-20-6-54 48-48 54 6 20 48-44 44zM-44 44L8-8" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  pencil: '<path d="M-46 46l8-30 54-54 22 22-54 54zM8-30l22 22" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>',
  building: '<path d="M-40 52v-100h60v100M20 52V-14h28v66M-58 52h116M-26-30h12M-26-8h12M-26 14h12M2-30h4M2-8h4M2 14h4" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  briefcase: '<rect x="-56" y="-26" width="112" height="72" rx="10" fill="none" stroke="#fff" stroke-width="7"/><path d="M-20-26v-14h40v14M-56 8h112" fill="none" stroke="#fff" stroke-width="7"/>',
  vase: '<path d="M-18-54h36M-14-54c0 24-34 28-34 62a48 40 0 0 0 96 0c0-34-34-38-34-62" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  recycle: '<path d="M-14-44l-30 52h22M28-4l30 52H-8M52-14L22-60h-30M-22 8L-8 34M-2-44l22 8M52 36l-8-22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  dots: '<circle cx="-40" cy="0" r="12" fill="#fff"/><circle cx="0" cy="0" r="12" fill="#fff"/><circle cx="40" cy="0" r="12" fill="#fff"/>',
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function wrap(text, max, lines) {
  const words = String(text).split(/\s+/); const out = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/.{0,2}$/, '…'); }
  return out;
}

function placeholderSVG(cat, title, variant, label) {
  const [hue0, glyph] = PALETTES[cat] || [220, 'dots'];
  const hue = (hue0 + variant * 14) % 360;
  const W = 960; const H = 720;
  const c1 = `hsl(${hue} 62% ${variant === 1 ? 34 : 40}%)`; const c2 = `hsl(${(hue + 36) % 360} 70% ${variant === 1 ? 20 : 24}%)`;
  const lines = wrap(title, 24, 3);
  const fs = lines.some((l) => l.length > 20) ? 44 : 50;
  const textY = H - 70 - (lines.length - 1) * (fs + 8);
  const shapes = variant === 0
    ? `<circle cx="760" cy="150" r="230" fill="hsl(${hue} 80% 70% / .13)"/><circle cx="130" cy="560" r="190" fill="hsl(${hue} 80% 70% / .10)"/>`
    : variant === 1
      ? `<rect x="-60" y="380" width="1100" height="500" fill="hsl(${hue} 70% 60% / .10)" transform="rotate(-8 480 500)"/><circle cx="820" cy="120" r="120" fill="hsl(${hue} 80% 70% / .14)"/>`
      : `<circle cx="480" cy="300" r="300" fill="hsl(${hue} 80% 70% / .10)"/><circle cx="480" cy="300" r="190" fill="hsl(${hue} 80% 70% / .10)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>${shapes}
  <g transform="translate(480 ${variant === 2 ? 250 : 240}) scale(${variant === 2 ? 2.2 : 2.6})" opacity=".95">${GLYPH[glyph]}</g>
  ${lines.map((l, i) => `<text x="48" y="${textY + i * (fs + 8)}" font-family="Inter, DejaVu Sans, sans-serif" font-weight="700" font-size="${fs}" fill="#fff">${esc(l)}</text>`).join('')}
  <rect x="40" y="36" rx="14" width="${label.length * 15 + 36}" height="46" fill="rgba(0,0,0,.38)"/>
  <text x="58" y="68" font-family="Inter, DejaVu Sans, sans-serif" font-weight="600" font-size="24" fill="#fff" letter-spacing=".5">${esc(label)}</text>
</svg>`;
}

async function makePhoto(cat, title, variant, label) {
  const png = await sharp(Buffer.from(placeholderSVG(cat, title, variant, label))).png({ compressionLevel: 3 }).toBuffer();
  return processImage(png, 'listing');
}

/* ---------- генерация текста ---------- */
const CONDITION_RU = { new: 'новое', like_new: 'как новое', good: 'хорошее', fair: 'удовлетворительное', parts: 'на запчасти' };
const OPENERS = ['Продаю в связи с переездом.', 'Продаю, так как купил(а) новую модель.', 'Пользовались аккуратно, без претензий.', 'Продаю за ненадобностью.', 'Освобождаю место, поэтому продаю.', 'Продаю свой экземпляр, всё работает как должно.', 'Состояние соответствует фото.', 'Продаётся из личной коллекции.', 'Не пригодилось, поэтому продаю.', 'Продаю, всё в рабочем состоянии.'];
const CLOSERS_BARGAIN = ['Небольшой торг возможен при осмотре.', 'Торг уместен.', 'Готов рассмотреть разумное предложение.', 'Уступлю при быстрой сделке.'];
const CLOSERS = ['Смотреть можно в любое удобное время, пишите.', 'Встреча в людном месте, показываю и проверяю на месте.', 'Отвечаю в течение часа, пишите в сообщения.', 'Могу прислать дополнительные фото по запросу.', 'Приезжайте, проверите всё лично.', 'Звоните днём или пишите в сообщения.'];
const DELIVERY_NOTES = ['Возможна отправка транспортной компанией.', 'Отправлю по России, упакую надёжно.', 'Доставлю по городу за отдельную плату.'];

function descFor(item) {
  const { cat, title, attrs, condition, bargain, delivery, priceType } = item;
  const parts = [];
  parts.push(pick(OPENERS));
  const specs = Object.entries(attrs).filter(([, v]) => v !== '' && v !== false && v !== undefined);
  const root = getTree().find((c) => c.name === cat);
  if (specs.length && root) {
    const lines = specs.map(([k, v]) => { const d = root.attrs.find((a) => a.key === k); if (!d) return null; return `— ${d.label}: ${v === true ? 'да' : typeof v === 'number' ? v.toLocaleString('ru-RU') + (d.unit ? ` ${d.unit}` : '') : v}`; }).filter(Boolean);
    if (lines.length) parts.push(`Основные характеристики:\n${lines.join('\n')}`);
  }
  if (condition) parts.push(`Состояние: ${CONDITION_RU[condition]}.${condition === 'fair' ? ' Есть следы использования, подробности и дополнительные фото пришлю по запросу.' : condition === 'new' ? ' Не использовалось, в оригинальной упаковке.' : condition === 'like_new' ? ' Практически без следов использования.' : ''}`);
  if (['Смартфоны и планшеты', 'Компьютеры и ноутбуки', 'Электроника', 'Бытовая техника', 'Комплектующие', 'Инструменты'].includes(cat) && condition !== 'new') parts.push(pick(['Всё работает исправно, проверю при вас.', 'Неисправностей нет, работает без нареканий.', 'Рабочее, ремонтировалось только по гарантии.', 'Тестировалось перед продажей, работает стабильно.']));
  if (cat === 'Автомобили') parts.push(pick(['Обслуживался по регламенту, все чеки сохранены.', 'Два комплекта резины, вложений не требует.', 'ПТС оригинал, один владелец по документам, не такси, не в залоге.', 'Состояние кузова хорошее, возможен осмотр на СТО.']));
  if (cat === 'Недвижимость') parts.push(pick(['Свободная продажа, документы готовы.', 'Развитая инфраструктура, рядом остановки и магазины.', 'Тихий двор, чистый подъезд.', 'Показ в удобное время.']));
  if (cat === 'Услуги') parts.push(pick(['Работаю по договорённости, согласую сроки и стоимость заранее.', 'Выезд по городу, примеры работ покажу.', 'Гарантия на выполненные работы.']));
  if (cat === 'Продукты питания') parts.push(pick(['Свежее, изготовлено в этом месяце.', 'Своё хозяйство, без добавок.', 'Могу привезти по городу при заказе от определённой суммы.']));
  if (bargain && priceType !== 'free') parts.push(pick(CLOSERS_BARGAIN));
  if (delivery) parts.push(pick(DELIVERY_NOTES));
  parts.push(pick(CLOSERS));
  return parts.join('\n\n');
}

/* ---------- характеристики: проверка по описанию категории ---------- */
function cleanAttrs(cat, raw, warnings, title) {
  const root = getTree().find((c) => c.name === cat);
  const out = {};
  for (const [k, vRaw] of Object.entries(raw)) {
    if (k === '__vary') continue;
    const d = root.attrs.find((a) => a.key === k);
    if (!d) { warnings.push(`${title}: нет поля «${k}» в категории`); continue; }
    let v = Array.isArray(vRaw) ? pick(vRaw) : vRaw;
    if (d.type === 'select' && !d.options.includes(v)) { warnings.push(`${title}: «${v}» нет в списке «${d.label}»`); continue; }
    if (d.type === 'number') v = Number(v);
    out[k] = v;
  }
  return out;
}

/* ---------- основная часть ---------- */
async function main() {
  seedCategories(); invalidate();
  if (args.has('--remove')) { removeDemo(); return; }
  const existing = db.prepare('SELECT COUNT(*) n FROM users WHERE is_demo = 1').get().n;
  if (existing && !args.has('--reset')) { console.log('Демо-данные уже есть (используйте --reset для пересоздания).'); return; }
  if (existing) removeDemo();

  const t0 = Date.now();
  const tree = getTree();
  const catByName = new Map(tree.map((c) => [c.name, c]));
  const warnings = [];

  /* 1. Демо-продавцы */
  const users = new Map();
  const insUser = db.prepare(`INSERT INTO users(email,username,display_name,password_hash,bio,city,birth_year,role,status,is_demo,privacy,settings,created_at,last_seen)
    VALUES (?,?,?,?,?,?,?, 'user','active',1,?, '{}', ?, ?)`);
  for (const s of data.SELLERS) {
    const created = now() - between(60, 220) * DAY;
    const id = insUser.run(`${s.username}@demo.invalid`, s.username, s.name, `!${crypto.randomBytes(8).toString('hex')}`, s.bio, s.city, between(1972, 2000), JSON.stringify(DEFAULT_PRIVACY), created, now() - between(0, 3) * DAY - between(0, 80000)).lastInsertRowid;
    users.set(s.username, { id, ...s, created });
  }
  const sellerList = [...users.values()];

  /* 2. Список объявлений */
  const specs = [];
  const topCities = CITIES.slice(0, 40).map((c) => c.name);
  for (const [cat, rows] of Object.entries(data.D)) {
    if (!catByName.has(cat)) { warnings.push(`Нет категории «${cat}»`); continue; }
    const root = catByName.get(cat);
    for (const row of rows) {
      const [sub, title, price, cond, attrsRaw, meta = {}] = row;
      const subCat = root.subs.find((s) => s.name === sub);
      if (!subCat) { warnings.push(`${title}: нет подкатегории «${sub}» в «${cat}»`); continue; }
      specs.push({ cat, root, subCat, title, price, cond, attrsRaw, meta, kind: 'sell' });
    }
  }
  for (const [cat, sub, title, budget, desc] of data.WANTED) specs.push({ cat, root: catByName.get(cat), subCat: catByName.get(cat).subs.find((s) => s.name === sub), title, price: budget, cond: null, attrsRaw: {}, meta: { desc }, kind: 'wanted' });
  for (const [cat, sub, title, desc] of data.FREE) specs.push({ cat, root: catByName.get(cat), subCat: catByName.get(cat).subs.find((s) => s.name === sub), title, price: 0, cond: pick(['good', 'fair']), attrsRaw: {}, meta: { desc, ptype: 'free' }, kind: 'sell' });
  for (const [cat, sub, title, desc, want] of data.EXCHANGE) specs.push({ cat, root: catByName.get(cat), subCat: catByName.get(cat).subs.find((s) => s.name === sub), title, price: null, cond: 'good', attrsRaw: {}, meta: { desc, ptype: 'exchange', want }, kind: 'sell' });
  for (const [cat, sub, title, cond, items, desc] of data.BUNDLES) specs.push({ cat, root: catByName.get(cat), subCat: catByName.get(cat).subs.find((s) => s.name === sub), title, price: items.reduce((a, [, p, q]) => a + p * q, 0), cond, attrsRaw: {}, meta: { desc, items }, kind: 'sell' });
  for (const sp of specs) if (!sp.subCat) warnings.push(`${sp.title}: подкатегория не найдена`);
  const valid = specs.filter((s) => s.subCat);

  /* 3. Вставка */
  const insListing = db.prepare(`INSERT INTO listings(user_id,category_id,subcategory_id,kind,title,description,price_type,price,old_price,quantity,unit,condition,city,region,lat,lng,delivery,bargain,pickup,exchange_for,attrs,status,views,favs,is_demo,created_at,updated_at,published_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,1,?,?,?)`);
  const insPhoto = db.prepare('INSERT INTO listing_photos(listing_id,file,thumb,width,height,color,sort) VALUES (?,?,?,?,?,?,?)');
  const insHist = db.prepare('INSERT INTO price_history(listing_id,price,at) VALUES (?,?,?)');
  const insItem = db.prepare('INSERT INTO listing_items(listing_id,title,price,quantity,sort) VALUES (?,?,?,?,?)');

  const created = [];
  let photoCount = 0;
  let idx = 0;
  for (const sp of valid) {
    idx++;
    const owners = data.CATEGORY_SELLERS[sp.cat] || [];
    const seller = users.get(owners.length ? owners[idx % owners.length] : pick(sellerList).username);
    const attrs = cleanAttrs(sp.cat, sp.attrsRaw, warnings, sp.title);
    const needsCond = !['Услуги', 'Недвижимость', 'Продукты питания'].includes(sp.cat) && sp.kind === 'sell';
    let condition = sp.cond;
    if (!condition && needsCond) condition = sp.cat === 'Автомобили' || sp.cat === 'Мотоциклы' ? pick(['good', 'good', 'like_new']) : pick(['like_new', 'good', 'good', 'good', 'fair', 'new']);
    if (!needsCond) condition = null;
    let city = sp.meta.city || (chance(0.82) ? seller.city : pick(topCities));
    if (!findCity(city)) city = seller.city;
    const c = findCity(city);

    // цена с небольшим разбросом вокруг базовой
    let price = sp.price;
    if (sp.kind === 'sell' && price && !sp.meta.items && sp.meta.ptype !== 'free') price = roundPrice(price * (0.88 + rnd() * 0.26) * (condition === 'fair' ? 0.9 : condition === 'new' ? 1.08 : 1));
    let priceType = sp.meta.ptype || 'fixed';
    if (sp.meta.ptype === 'per_unit') priceType = 'per_unit';
    if (sp.kind === 'wanted') priceType = price ? 'fixed' : 'negotiable';
    if (sp.meta.unit && !sp.meta.ptype && sp.cat === 'Строительные материалы') priceType = 'per_unit';
    if (sp.meta.unit && sp.meta.ptype !== 'free' && sp.cat === 'Продукты питания') priceType = 'per_unit';
    if (sp.meta.ptype === 'negotiable') priceType = 'negotiable';
    if (priceType === 'negotiable' && chance(0.5)) price = null;
    if (priceType === 'exchange') price = null;
    if (sp.meta.ptype === 'free') price = 0;
    const unit = priceType === 'per_unit' ? (sp.meta.unit || 'шт') : null;
    const bargain = !['free', 'exchange'].includes(priceType) && sp.kind === 'sell' ? (chance(0.55) || priceType === 'negotiable') : false;
    const delivery = ['Автомобили', 'Недвижимость', 'Услуги', 'Мебель'].includes(sp.cat) ? chance(0.15) : chance(0.45);
    const ageDays = Math.pow(rnd(), 1.7) * 55;
    const published = now() - Math.floor(ageDays * DAY) - between(0, 40000);
    const old = price && sp.kind === 'sell' && chance(0.14) && !['free', 'exchange'].includes(priceType) ? roundPrice(price * (1.08 + rnd() * 0.14)) : null;
    const r = rnd();
    const status = sp.kind === 'wanted' ? 'active' : r < 0.045 ? 'sold' : r < 0.075 ? 'reserved' : r < 0.09 ? 'archived' : 'active';
    const views = Math.floor((20 + rnd() * 380) * (1 + (55 - ageDays) / 40) * (price && price < 20000 ? 1.2 : 1));
    const description = sp.meta.desc && !sp.meta.items ? `${sp.meta.desc}\n\n${pick(CLOSERS)}` : (sp.meta.items ? `${sp.meta.desc}\n\nВ наборе:\n${sp.meta.items.map(([n, p, q]) => `— ${n}${q > 1 ? ` × ${q}` : ''}`).join('\n')}\n\n${pick(CLOSERS)}` : descFor({ cat: sp.cat, title: sp.title, attrs, condition, bargain, delivery, priceType }));

    // проверка текстов теми же правилами, что и у пользовательских
    const txt = `${sp.title}\n${description}`;
    const banned = checkProhibited(txt); const an = analyzeText(txt);
    if (banned) warnings.push(`${sp.title}: запрещённое слово «${banned}»`);
    if (an.suspicious) warnings.push(`${sp.title}: подозрительный текст (${an.reasons.join(', ')})`);

    const id = insListing.run(seller.id, sp.root.id, sp.subCat.id, sp.kind, sp.title, description, priceType, price, old, sp.meta.qty || 1, unit, condition, c.name, c.region, c.lat + (rnd() - 0.5) * 0.08, c.lng + (rnd() - 0.5) * 0.12,
      +delivery, +bargain, pick(['meeting', 'meeting', 'pickup']), sp.meta.want || null, JSON.stringify(attrs), status, views, published - 60, published > now() ? now() : published + 0, published).lastInsertRowid;
    // updated_at ближе к публикации; при снижении цены — позже
    if (old) db.prepare('UPDATE listings SET updated_at = ? WHERE id = ?').run(Math.min(now(), published + between(1, 8) * DAY), id);
    if (price !== null && sp.kind === 'sell') {
      if (old) { insHist.run(id, old, published); insHist.run(id, price, Math.min(now(), published + between(1, 8) * DAY)); } else insHist.run(id, price, published);
    }
    if (sp.meta.items) sp.meta.items.forEach(([n, p, q], i) => insItem.run(id, n, p, q, i));
    created.push({ id, sp, seller, status, price, published, photos: [], title: sp.title, cat: sp.cat });
  }

  /* 4. Фото (по 1–3 на объявление; у «Ищу» фото нет) */
  const withPhotos = created.filter((c) => c.sp.kind === 'sell');
  let done = 0;
  const label = 'ДЕМО · ' + 'фото-заглушка';
  const queue = withPhotos.slice();
  async function worker() {
    while (queue.length) {
      const c = queue.shift();
      const nPhotos = ['Автомобили', 'Недвижимость', 'Мебель', 'Мотоциклы'].includes(c.cat) ? between(2, 3) : chance(0.45) ? 1 : between(2, 3);
      const row = [];
      for (let v = 0; v < nPhotos; v++) {
        const shortTitle = c.title;
        const img = await makePhoto(c.cat, shortTitle, v, label);
        insPhoto.run(c.id, img.file, img.thumb, img.width, img.height, img.color, v);
        row.push(img); photoCount++;
      }
      done++;
      if (done % 50 === 0) process.stdout.write(`  фото: ${done}/${withPhotos.length}\n`);
    }
  }
  await Promise.all([worker(), worker(), worker()]);

  /* 5. Полнотекстовый индекс */
  for (const c of created) ftsIndex(c.id);

  /* 6. Избранное между демо-пользователями (реальные записи → счётчики честные) */
  const insFav = db.prepare('INSERT OR IGNORE INTO favorites(user_id,listing_id,price_at_save,status_at_save,created_at) VALUES (?,?,?,?,?)');
  for (const c of created.filter((x) => x.status === 'active' && x.sp.kind === 'sell')) {
    const n = chance(0.35) ? 0 : between(1, 6);
    const others = sellerList.filter((u) => u.id !== c.seller.id).sort(() => rnd() - 0.5).slice(0, n);
    for (const u of others) insFav.run(u.id, c.id, c.price, 'active', c.published + between(0, 5) * DAY > now() ? now() : c.published + between(0, 5) * DAY);
  }
  db.prepare('UPDATE listings SET favs = (SELECT COUNT(*) FROM favorites f WHERE f.listing_id = listings.id) WHERE is_demo = 1').run();

  /* 7. Демо-сделки (для проданных и забронированных) и отзывы */
  const insDeal = db.prepare('INSERT INTO deals(listing_id,buyer_id,seller_id,original_price,agreed_price,status,buyer_confirmed,seller_confirmed,created_at,reserved_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const insRev = db.prepare('INSERT INTO reviews(deal_id,author_id,target_id,role,rating,text,created_at) VALUES (?,?,?,?,?,?,?)');
  const weightedRating = () => { const r = rnd(); return r < 0.66 ? 5 : r < 0.9 ? 4 : r < 0.97 ? 3 : 2; };
  let dealsN = 0; let revN = 0;
  const soldBySeller = new Map();
  for (const c of created.filter((x) => x.status === 'sold' || x.status === 'reserved')) {
    const buyer = pick(sellerList.filter((u) => u.id !== c.seller.id));
    const agreed = c.price ? roundPrice(c.price * (0.9 + rnd() * 0.1)) : null;
    const created_at = Math.min(now() - DAY, c.published + between(1, 6) * DAY);
    if (c.status === 'reserved') { insDeal.run(c.id, buyer.id, c.seller.id, c.price, agreed, 'reserved', 0, 0, created_at, created_at + 3600, null); dealsN++; continue; }
    const completed = Math.min(now() - 3600, created_at + between(1, 4) * DAY);
    const dealId = insDeal.run(c.id, buyer.id, c.seller.id, c.price, agreed, 'completed', 1, 1, created_at, created_at + 7200, completed).lastInsertRowid;
    dealsN++;
    soldBySeller.set(c.seller.id, (soldBySeller.get(c.seller.id) || 0) + 1);
    const rating = weightedRating();
    insRev.run(dealId, buyer.id, c.seller.id, 'seller', rating, pick(data.REVIEWS[rating]), completed + between(1, 3) * 3600); revN++;
    if (chance(0.7)) { const r2 = weightedRating() >= 4 ? 5 : 4; insRev.run(dealId, c.seller.id, buyer.id, 'buyer', r2, pick(data.REVIEWS[r2]), completed + between(3, 10) * 3600); revN++; }
  }
  // Дополнительные завершённые демо-сделки по уже проданным товарам — чтобы у части продавцов было достаточно оценок для проверки значка «надёжный».
  // Это отдельные «архивные» объявления (sold), помеченные как демо.
  const extraSellers = sellerList.filter((u) => ['demo_anton', 'demo_marina', 'demo_pavel', 'demo_artem'].includes(u.username));
  for (const s of extraSellers) {
    const need = Math.max(0, 7 - (soldBySeller.get(s.id) || 0));
    for (let k = 0; k < need; k++) {
      const root = catByName.get(pick(data.CATEGORY_SELLERS ? Object.keys(data.CATEGORY_SELLERS).filter((cn) => (data.CATEGORY_SELLERS[cn] || []).includes(s.username)) : ['Разное']));
      const sub = pick(root.subs);
      const published = now() - between(30, 80) * DAY;
      const price = roundPrice(between(800, 12000));
      const id = insListing.run(s.id, root.id, sub.id, 'sell', `${pick(['Продан', 'Архив'])}: ${root.name.toLowerCase()} (демо-запись №${k + 1})`, 'Архивная демонстрационная запись о проданном товаре. Используется для расчёта демо-рейтинга.', 'fixed', price, null, 1, null, 'good', s.city, (findCity(s.city) || {}).region || '', null, null, 0, 0, 'meeting', null, '{}', 'sold', between(40, 200), published, published + 4 * DAY, published).lastInsertRowid;
      const buyer = pick(sellerList.filter((u) => u.id !== s.id));
      const completed = published + between(3, 12) * DAY;
      const dealId = insDeal.run(id, buyer.id, s.id, price, price, 'completed', 1, 1, published + DAY, published + DAY + 3600, completed).lastInsertRowid;
      const rating = chance(0.8) ? 5 : 4;
      insRev.run(dealId, buyer.id, s.id, 'seller', rating, pick(data.REVIEWS[rating]), completed + 7200); revN++; dealsN++;
    }
  }

  /* 8. Итог */
  const total = db.prepare('SELECT COUNT(*) n FROM listings WHERE is_demo = 1').get().n;
  const active = db.prepare("SELECT COUNT(*) n FROM listings WHERE is_demo = 1 AND status = 'active'").get().n;
  console.log(`\nГотово за ${((Date.now() - t0) / 1000).toFixed(1)} с:`);
  console.log(`  демо-продавцов: ${sellerList.length}`);
  console.log(`  демо-объявлений: ${total} (активных: ${active}), фото: ${photoCount}`);
  console.log(`  демо-сделок: ${dealsN}, отзывов: ${revN}`);
  if (warnings.length) { console.log(`\nПредупреждения (${warnings.length}):`); warnings.forEach((w) => console.log('  - ' + w)); process.exitCode = warnings.length ? 2 : 0; }
}

main().then(() => process.exit(process.exitCode || 0)).catch((e) => { console.error(e); process.exit(1); });
