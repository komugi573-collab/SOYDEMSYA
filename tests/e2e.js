'use strict';
/**
 * Сквозная проверка API: два/три аккаунта, чат в реальном времени, торг, сделки, отзывы, права доступа.
 * Запуск: npm test   (сервер поднимается автоматически на свободном порту с временной БД)
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const sharp = require('sharp');
const WebSocket = require('ws');

let BASE; let PORT; let proc; let dataDir;
let passed = 0; let failed = 0;
const failures = [];

function ok(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; failures.push(msg); console.log(`  ✗ ${msg}`); }
}
function section(t) { console.log(`\n▸ ${t}`); }

class Client {
  constructor(name) { this.name = name; this.cookie = ''; this.events = []; }
  async req(method, p, body, form) {
    const h = {};
    if (this.cookie) h.cookie = this.cookie;
    let b;
    if (form) b = body; else if (body !== undefined) { h['content-type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(`${BASE}/api${p}`, { method, headers: h, body: b });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    let j = null;
    if (ct.includes('json')) { try { j = await r.json(); } catch { /* */ } } else { j = Buffer.from(await r.arrayBuffer()); }
    return { status: r.status, body: j };
  }
  get(p) { return this.req('GET', p); }
  post(p, b) { return this.req('POST', p, b === undefined ? {} : b); }
  put(p, b) { return this.req('PUT', p, b === undefined ? {} : b); }
  patch(p, b) { return this.req('PATCH', p, b); }
  del(p, b) { return this.req('DELETE', p, b); }
  connectWS() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { cookie: this.cookie } });
      this.ws.on('message', (raw) => { try { this.events.push(JSON.parse(raw.toString())); } catch { /* */ } });
      this.ws.on('open', () => resolve());
      this.ws.on('error', reject);
    });
  }
  sendWS(e, d) { this.ws.send(JSON.stringify({ e, d })); }
  async waitEvent(name, pred = () => true, ms = 2000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ev = this.events.find((x) => x.e === name && pred(x.d));
      if (ev) return ev.d;
      await new Promise((r) => setTimeout(r, 25));
    }
    return null;
  }
}

function freePort() {
  return new Promise((resolve) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
}

async function startServer() {
  PORT = await freePort();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'torg-e2e-'));
  BASE = `http://localhost:${PORT}`;
  proc = spawn('node', [path.join(__dirname, '..', 'server', 'index.js')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, NODE_ENV: 'development' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch { /* */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Сервер не запустился:\n${log}`);
}

async function png(color = { r: 200, g: 80, b: 60 }) {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: color } }).png().toBuffer();
}
async function upload(c, p, buf, name = 'x.png') {
  const fd = new FormData(); fd.append('file', new Blob([buf], { type: 'image/png' }), name);
  return c.req('POST', p, fd, true);
}
const pw = 'Passw0rdXyz';
async function mkPhoto(c, color) { return (await upload(c, '/photos', await png(color))).body.photo.file; }

async function register(name, username, city = 'Москва', year = 1990) {
  const c = new Client(name);
  const r = await c.post('/auth/register', { email: `${username}@test.ru`, username, name, password: pw, birth_year: year, city, accept: true });
  if (r.status !== 201) throw new Error(`register ${username}: ${r.status} ${JSON.stringify(r.body)}`);
  c.id = r.body.user.id;
  return c;
}

async function main() {
  await startServer();
  console.log(`Сервер: ${BASE}  данные: ${dataDir}`);

  /* ---------------------------------------------------------------- */
  section('Регистрация и авторизация');
  const alice = await register('Алиса', 'alice');
  const bob = await register('Боб', 'bob', 'Казань');
  const eve = await register('Ева', 'eve', 'Сочи');
  const kid = new Client('kid');
  let r = await kid.post('/auth/register', { email: 'kid@test.ru', username: 'kidd', name: 'Кид', password: pw, birth_year: new Date().getFullYear() - 15, accept: true });
  ok(r.status === 201, 'регистрация с 14 лет разрешена (15 лет)');
  r = await new Client('x').post('/auth/register', { email: 'weak@test.ru', username: 'weak1', name: 'Слабый', password: '12345678', birth_year: 1990, accept: true });
  ok(r.status === 422 && r.body.error.details.password, 'простой пароль отклонён');
  r = await new Client('x').post('/auth/register', { email: 'alice@test.ru', username: 'other', name: 'Дубль', password: pw, birth_year: 1990, accept: true });
  ok(r.status === 422, 'дубликат email отклонён');
  r = await new Client('x').post('/auth/login', { login: 'alice', password: 'wrong-pass-1' });
  ok(r.status === 401, 'неверный пароль → 401');
  const al2 = new Client('alice2');
  r = await al2.post('/auth/login', { login: 'ALICE@test.ru', password: pw });
  ok(r.status === 200 && r.body.user.username === 'alice', 'вход по email без учёта регистра, вторая сессия');
  r = await al2.get('/auth/me/sessions');
  ok(r.body.sessions.length === 2, 'видны две активные сессии');
  r = await alice.get('/auth/me');
  ok(!('password_hash' in r.body.user), 'хэш пароля не отдаётся клиенту');

  /* ---------------------------------------------------------------- */
  section('Публикация объявлений');
  const cats = (await alice.get('/categories')).body.categories;
  ok(cats.length >= 26, `категорий: ${cats.length} (≥ 26)`);
  ok(cats.every((c) => c.attrs.length >= 2 && c.subs.length >= 4 && c.icon), 'у каждой категории есть характеристики, подкатегории и иконка');
  const ph = cats.find((c) => c.name === 'Смартфоны и планшеты');
  const car = cats.find((c) => c.name === 'Автомобили');
  const photoRes = await upload(alice, '/photos', await png());
  ok(photoRes.status === 201, 'загрузка фото');
  const photo = photoRes.body.photo.file;
  const bad = await upload(alice, '/photos', Buffer.from('<?php system($_GET["c"]); ?>'), 'shell.png');
  ok(bad.status === 400, 'файл не-изображение отклонён по сигнатуре');
  const svg = await upload(alice, '/photos', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.svg');
  ok(svg.status === 400, 'SVG-загрузка отклонена (защита от XSS)');

  const base = { title: 'iPhone 13 128 ГБ', description: 'Отличное состояние, полный комплект, коробка.', category_id: ph.id, subcategory_id: ph.subs[0].id, price_type: 'fixed', price: 40000, condition: 'good', city: 'Москва', bargain: true, delivery: true, attrs: { manufacturer: 'Apple', model: 'iPhone 13', memory: '128 ГБ' }, photos: [photo] };
  r = await alice.post('/listings', base);
  ok(r.status === 201 && r.body.listing.status === 'active', 'объявление опубликовано и активно');
  const L1 = r.body.listing.id;
  r = await alice.post('/listings', { ...base, photos: [await mkPhoto(alice)], title: 'Продам героин быстро', description: 'Закладки по городу, оптом и в розницу.' });
  ok(r.status === 201 && r.body.listing.status === 'moderation', 'запрещённая тематика → на модерации, а не в выдаче');
  const Lbad = r.body.listing.id;
  r = await bob.get('/listings?q=героин');
  ok(r.body.total === 0, 'объявление на модерации не видно в поиске');
  r = await bob.get(`/listings/${Lbad}`);
  ok(r.status === 404, 'чужое объявление на модерации недоступно по прямой ссылке');
  r = await alice.post('/listings', { ...base, photos: [await mkPhoto(alice)], title: 'Телефон', description: 'Перейдите по ссылке bit.ly/abc и оплатите предоплату', price: 1000 });
  ok(r.body.listing && r.body.listing.status === 'moderation', 'подозрительная ссылка/предоплата → модерация');
  r = await alice.post('/listings', { ...base, photos: [await mkPhoto(alice)], title: 'x', description: 'коротко', price: -5, photos: [] });
  ok(r.status === 422 && r.body.error.details.title && r.body.error.details.photos, 'ошибки валидации возвращаются по полям');
  r = await kid.post('/listings', { ...base, photos: [await mkPhoto(alice)], category_id: car.id, subcategory_id: car.subs[0].id, attrs: { brand: 'Kia', model: 'Rio', year: 2015, mileage: 90000 }, price: 500000 });
  ok(r.status === 403, 'несовершеннолетний не может публиковать в категории 18+');
  r = await kid.get('/categories');
  r = await alice.post('/listings', { ...base, photos: [await mkPhoto(alice)], photos: ['listings/notmine.webp'] });
  ok(r.status === 400, 'чужие/несуществующие файлы нельзя привязать к объявлению');
  const alicePhotoOnly = await upload(alice, '/photos', await png({ r: 10, g: 200, b: 10 }));
  r = await bob.post('/listings', { ...base, photos: [await mkPhoto(alice)], photos: [alicePhotoOnly.body.photo.file] });
  ok(r.status === 400, 'нельзя использовать загруженное фото другого пользователя');

  /* ---------------------------------------------------------------- */
  section('Поиск и фильтры');
  r = await bob.get('/listings?q=iphone');
  ok(r.body.total >= 1, 'поиск по названию');
  r = await bob.get('/listings?q=' + encodeURIComponent('Apple'));
  ok(r.body.total >= 1, 'поиск по характеристикам');
  r = await bob.get('/listings?q=iphne');
  ok(r.body.total >= 1 && r.body.corrected, `поиск с опечаткой → «${r.body.corrected}»`);
  r = await bob.get('/listings?price_min=50000');
  ok(r.body.items.every((i) => i.price >= 50000), 'фильтр по минимальной цене');
  r = await bob.get('/listings?a.memory=' + encodeURIComponent('128 ГБ') + '&bargain=1&delivery=1');
  ok(r.body.total >= 1, 'фильтры по характеристикам, торгу и доставке');
  r = await bob.get('/listings?q=' + encodeURIComponent('"); DROP TABLE listings;--'));
  ok(r.status === 200, 'SQL-инъекция в запросе безопасна');
  r = await bob.get('/listings?sort=price_asc&category_id=' + ph.id);
  ok(r.status === 200, 'сортировка и фильтр по категории');

  /* ---------------------------------------------------------------- */
  section('Избранное и подписки');
  r = await bob.put(`/favorites/${L1}`);
  ok(r.status === 200, 'добавление в избранное');
  r = await bob.get('/favorites');
  ok(r.body.items.length === 1 && r.body.items[0].is_fav, 'список избранного');
  r = await bob.post('/folders', { name: 'Телефоны' });
  const folder = r.body.folder.id;
  r = await bob.put(`/favorites/${L1}`, { folder_id: folder });
  r = await bob.get(`/favorites?folder=${folder}`);
  ok(r.body.items.length === 1, 'папки избранного');
  r = await bob.put(`/follows/${alice.id}`);
  ok(r.body.following === true, 'подписка на продавца');
  r = await alice.put(`/favorites/${L1}`);
  ok(r.status === 400, 'нельзя добавить своё объявление в избранное');
  r = await bob.get(`/listings/${L1}`);
  ok(r.body.listing.market.available === false, 'рыночная цена не выдумывается при нехватке данных');

  /* ---------------------------------------------------------------- */
  section('Права доступа');
  r = await bob.put(`/listings/${L1}`, base);
  ok(r.status === 403, 'чужое объявление нельзя редактировать');
  r = await bob.del(`/listings/${L1}`);
  ok(r.status === 403, 'чужое объявление нельзя удалить');
  r = await bob.post(`/listings/${L1}/status`, { status: 'archived' });
  ok(r.status === 403, 'чужому объявлению нельзя менять статус');
  r = await new Client('anon').post('/listings', base);
  ok(r.status === 401, 'публикация без входа → 401');
  r = await bob.get('/admin/stats');
  ok([401, 403, 404].includes(r.status), `админ-API недоступен обычному пользователю (${r.status})`);

  /* ---------------------------------------------------------------- */
  section('Мессенджер: два аккаунта в реальном времени');
  await alice.connectWS(); await bob.connectWS();
  r = await bob.post('/conversations', { listing_id: L1 });
  ok(r.status === 201, 'покупатель создаёт диалог по объявлению');
  const conv = r.body.conversation.id;
  r = await bob.post('/conversations', { listing_id: L1 });
  ok(r.status === 200 && r.body.conversation.id === conv && !r.body.created, 'повторное обращение возвращает тот же диалог');
  r = await alice.post('/conversations', { listing_id: L1 });
  ok(r.status === 400, 'нельзя писать самому себе');
  r = await bob.post(`/conversations/${conv}/messages`, { body: 'Здравствуйте! Ещё продаёте?' });
  ok(r.status === 201, 'отправка сообщения');
  const m1 = r.body.message.id;
  let ev = await alice.waitEvent('message', (d) => d.message.id === m1);
  ok(!!ev && ev.message.body.startsWith('Здравствуйте'), 'продавец получил сообщение по WebSocket мгновенно');
  r = await alice.get('/conversations');
  ok(r.body.items[0].unread === 1, 'счётчик непрочитанных у продавца = 1');
  r = await alice.post(`/conversations/${conv}/read`, {});
  ev = await bob.waitEvent('read', (d) => d.conv_id === conv);
  ok(!!ev && ev.up_to >= m1, 'отправитель увидел статус «прочитано»');
  bob.events.length = 0;
  alice.sendWS('typing', { conv_id: conv });
  ev = await bob.waitEvent('typing', (d) => d.conv_id === conv);
  ok(!!ev, 'индикатор набора текста доходит до собеседника');
  r = await alice.post(`/conversations/${conv}/messages`, { body: 'Да, продаю', reply_to: m1 });
  ok(r.body.message.reply && r.body.message.reply.id === m1, 'ответ на конкретное сообщение');
  const m2 = r.body.message.id;
  r = await alice.patch(`/messages/${m2}`, { body: 'Да, продаю. Можно посмотреть сегодня.' });
  ok(r.status === 200 && r.body.message.edited, 'редактирование своего сообщения');
  r = await bob.patch(`/messages/${m2}`, { body: 'взлом' });
  ok(r.status === 403, 'чужое сообщение редактировать нельзя');
  r = await bob.del(`/messages/${m2}`);
  ok(r.status === 403, 'чужое сообщение удалить нельзя');
  r = await alice.post(`/conversations/${conv}/messages`, { body: 'удалю это' });
  const m3 = r.body.message.id;
  r = await alice.del(`/messages/${m3}`);
  ok(r.status === 200, 'удаление собственного сообщения');
  ev = await bob.waitEvent('message_delete', (d) => d.id === m3);
  ok(!!ev, 'удаление синхронизировано у собеседника');
  r = await upload(alice, `/conversations/${conv}/images`, await png({ r: 1, g: 2, b: 200 }));
  ok(r.status === 201 && r.body.message.image, 'отправка фотографии в чат');
  const imgUrl = r.body.message.image;
  r = await bob.get(imgUrl.replace('/api', ''));
  ok(r.status === 200, 'участник видит фото из чата');
  r = await eve.get(imgUrl.replace('/api', ''));
  ok(r.status === 404 || r.status === 403, 'посторонний не видит фото из чата');
  r = await eve.get(`/conversations/${conv}`);
  ok(r.status === 404, 'посторонний не может открыть чужой диалог');
  r = await eve.get(`/conversations/${conv}/messages`);
  ok(r.status === 404, 'посторонний не может читать чужую переписку');
  r = await eve.post(`/conversations/${conv}/messages`, { body: 'я тут' });
  ok(r.status === 404, 'посторонний не может писать в чужой диалог');
  r = await bob.get('/conversations?q=' + encodeURIComponent('сегодня'));
  ok(r.body.items.length === 1, 'поиск по переписке находит сообщение');
  r = await bob.post(`/conversations/${conv}/pin`, { pinned: true });
  ok(r.body.pinned === true, 'закрепление диалога');
  r = await bob.post(`/conversations/${conv}/archive`, { archived: true });
  r = await bob.get('/conversations');
  ok(r.body.items.length === 0 && r.body.archived_count === 1, 'архивирование диалога');
  r = await bob.get('/conversations?folder=archived');
  ok(r.body.items.length === 1, 'архив содержит диалог');
  r = await bob.post(`/conversations/${conv}/archive`, { archived: false });
  r = await bob.post(`/conversations/${conv}/messages`, { body: 'Смотрите: https://bit.ly/xyz' });
  ok(r.status === 400, 'новый аккаунт не может отправлять ссылки (антимошенничество)');
  r = await alice.post(`/conversations/${conv}/messages`, { body: 'переведите предоплату на карту, код из смс скажите' });
  const scamMsg = r.body.message.id;
  r = await bob.get(`/conversations/${conv}/messages`);
  const flagged = r.body.messages.find((m) => m.id === scamMsg);
  ok(flagged && flagged.warnings && flagged.warnings.length, 'сообщение с признаками мошенничества помечено предупреждением');

  /* ---------------------------------------------------------------- */
  section('Торг: предложение → встречное → согласие');
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 5 });
  ok(r.status === 400, 'нереалистично низкая цена отклонена');
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 99999999 });
  ok(r.status === 400, 'цена выше цены объявления отклонена');
  r = await alice.post(`/conversations/${conv}/offers`, { amount: 30000 });
  ok(r.status === 403, 'продавец не может сделать первое предложение себе же');
  alice.events.length = 0;
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 33000 });
  ok(r.status === 201 && r.body.offer.status === 'pending', 'покупатель предлагает 33 000 ₽');
  const o1 = r.body.offer.id;
  ev = await alice.waitEvent('offer', (d) => d.offer.id === o1);
  ok(!!ev, 'продавец получил предложение в реальном времени');
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 34000 });
  ok(r.status === 400, 'нельзя создать второе активное предложение');
  r = await bob.post(`/offers/${o1}/accept`);
  ok(r.status === 403, 'автор не может принять собственное предложение');
  r = await eve.post(`/offers/${o1}/accept`);
  ok(r.status === 404, 'посторонний не может принять предложение');
  r = await alice.post(`/offers/${o1}/counter`, { amount: 32000 });
  ok(r.status === 400, 'встречная цена продавца не может быть ниже предложения покупателя');
  r = await alice.post(`/offers/${o1}/counter`, { amount: 37000 });
  ok(r.status === 201 && r.body.previous.status === 'countered' && r.body.offer.status === 'pending', 'встречное предложение 37 000 ₽');
  const o2 = r.body.offer.id;
  r = await bob.post(`/offers/${o2}/counter`, { amount: 38000 });
  ok(r.status === 400, 'покупатель не может поднять цену выше встречной');
  r = await bob.post(`/offers/${o2}/counter`, { amount: 35000 });
  ok(r.status === 201, 'покупатель отвечает 35 000 ₽');
  const o3 = r.body.offer.id;
  r = await bob.post(`/offers/${o3}/cancel`);
  ok(r.body.offer.status === 'cancelled', 'отмена предложения автором');
  r = await bob.post(`/offers/${o3}/accept`);
  ok(r.status === 400, 'отменённое предложение нельзя принять');
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 36000 });
  const o4 = r.body.offer.id;
  r = await alice.post(`/offers/${o4}/decline`);
  ok(r.body.offer.status === 'declined', 'продавец отклоняет предложение');
  r = await bob.post(`/conversations/${conv}/offers`, { amount: 36500 });
  const o5 = r.body.offer.id;
  bob.events.length = 0;
  r = await alice.post(`/offers/${o5}/accept`);
  ok(r.status === 200 && r.body.deal.status === 'agreed' && r.body.deal.agreed_price === 36500, 'предложение принято → создана запись о договорённости');
  ok(r.body.deal.original_price === 40000 && r.body.deal.discount === 3500, 'разница между первоначальной и согласованной ценой = 3 500 ₽');
  const deal = r.body.deal.id;
  ev = await bob.waitEvent('deal', (d) => d.deal.id === deal);
  ok(!!ev, 'покупатель мгновенно получил статус сделки');
  r = await bob.get('/notifications');
  ok(r.body.items.some((n) => n.type === 'offer_accepted'), 'уведомление о принятии предложения');
  r = await bob.get(`/listings/${L1}`);
  ok(r.body.listing.status === 'active', 'согласование цены само по себе НЕ резервирует и НЕ продаёт товар');
  r = await bob.post(`/deals/${deal}/confirm`);
  ok(r.status === 400, 'подтвердить получение до бронирования нельзя');
  r = await bob.post(`/deals/${deal}/reserve`);
  ok(r.status === 403, 'бронирует только продавец');
  r = await alice.post(`/deals/${deal}/reserve`);
  ok(r.status === 200 && r.body.deal.status === 'reserved', 'продавец резервирует товар');
  r = await bob.get(`/listings/${L1}`);
  ok(r.body.listing.status === 'reserved', 'статус объявления: забронировано');
  r = await eve.get('/listings?q=iphone');
  ok(!r.body.items.some((i) => i.id === L1), 'забронированный товар скрыт из общей выдачи');
  r = await bob.post(`/deals/${deal}/review`, { rating: 5, text: 'рано' });
  ok(r.status === 400, 'отзыв до завершения сделки невозможен');
  r = await bob.post(`/deals/${deal}/confirm`);
  ok(r.status === 200 && r.body.deal.status === 'reserved' && r.body.deal.buyer_confirmed, 'покупатель подтвердил — ждём продавца');
  r = await bob.post(`/deals/${deal}/confirm`);
  ok(r.status === 400, 'повторное подтверждение отклонено');
  r = await alice.post(`/deals/${deal}/confirm`);
  ok(r.status === 200 && r.body.deal.status === 'completed', 'обе стороны подтвердили → сделка завершена');
  r = await bob.get(`/listings/${L1}`);
  ok(r.body.listing.status === 'sold', 'товар помечен проданным');
  r = await bob.get('/home');
  const allIds = r.body.sections.flatMap((s) => s.items.map((i) => i.id));
  ok(!allIds.includes(L1), 'проданный товар исчез из блоков главной и рекомендаций');
  r = await bob.get('/favorites');
  ok(r.body.items[0].unavailable === true, 'в избранном проданный товар помечен недоступным');
  r = await bob.get('/notifications');
  ok(r.body.items.some((n) => n.type === 'fav_status'), 'уведомление об изменении статуса товара из избранного');

  /* ---------------------------------------------------------------- */
  section('Отзывы и репутация');
  r = await eve.post(`/deals/${deal}/review`, { rating: 1, text: 'накрутка' });
  ok(r.status === 404, 'посторонний не может оставить отзыв по чужой сделке');
  r = await bob.post(`/deals/${deal}/review`, { rating: 5, text: 'Всё отлично, спасибо!' });
  ok(r.status === 201 || r.status === 400, `отзыв покупателя: ${r.status} ${r.body && r.body.error ? r.body.error.message : ''}`);
  const newAccountBlocked = r.status === 400 && r.body.error.code === 'new_account';
  ok(newAccountBlocked, 'защита: новый аккаунт не может сразу оставить отзыв (накрутка)');
  // состарим аккаунты прямым изменением БД, чтобы проверить сам механизм рейтинга
  const Database = require('better-sqlite3');
  const sdb = new Database(path.join(dataDir, 'torg.db'));
  sdb.prepare('UPDATE users SET created_at = created_at - 10 * 86400').run();
  r = await bob.post(`/deals/${deal}/review`, { rating: 5, text: 'Всё отлично, спасибо!' });
  ok(r.status === 201, 'после «взросления» аккаунта отзыв принят');
  r = await bob.post(`/deals/${deal}/review`, { rating: 1, text: 'повтор' });
  ok(r.status === 400, 'второй отзыв по той же сделке запрещён');
  r = await alice.post(`/deals/${deal}/review`, { rating: 4, text: 'Покупатель вежливый' });
  ok(r.status === 201, 'продавец оставляет отзыв о покупателе');
  r = await bob.get(`/users/${alice.id}`);
  ok(r.body.user.rating === 5 && r.body.user.reviews === 1 && r.body.user.deals === 1, 'рейтинг и сделки считаются по реальным завершённым сделкам');
  ok(r.body.user.trusted === false, 'значок «надёжный продавец» не выдаётся за одну сделку');
  r = await alice.get(`/users/${alice.id}/reviews`);
  const rid = r.body.reviews[0].id;
  r = await alice.post(`/reviews/${rid}/reply`, { text: 'Спасибо за покупку!' });
  ok(r.status === 200, 'ответ продавца на отзыв');
  r = await bob.post(`/reviews/${rid}/reply`, { text: 'я не адресат' });
  ok(r.status === 403, 'отвечать на чужой отзыв нельзя');
  r = await alice.post('/reports', { target_type: 'review', target_id: rid, reason: 'fake' });
  ok(r.status === 201, 'жалоба на отзыв');
  r = await alice.get('/my/stats');
  ok(r.body.sales.deals === 1 && r.body.sales.sum === 36500, 'панель продавца: 1 сделка на 36 500 ₽');
  r = await bob.get('/my/stats');
  ok(r.body.purchases.saved === 3500, 'статистика покупателя: сэкономлено 3 500 ₽ благодаря торгу');

  /* ---------------------------------------------------------------- */
  section('Отмена сделки и блокировки');
  r = await alice.post('/listings', { ...base, photos: [await mkPhoto(alice)], title: 'Samsung Galaxy S21', attrs: { manufacturer: 'Samsung', model: 'S21' }, price: 25000 });
  const L2 = r.body.listing.id;
  r = await eve.post('/conversations', { listing_id: L2 });
  const conv2 = r.body.conversation.id;
  r = await eve.post(`/conversations/${conv2}/offers`, { amount: 25000 });
  r = await alice.post(`/offers/${r.body.offer.id}/accept`);
  const deal2 = r.body.deal.id;
  r = await alice.post(`/deals/${deal2}/reserve`);
  r = await eve.post(`/deals/${deal2}/cancel`, { reason: 'Передумала' });
  ok(r.body.deal.status === 'cancelled', 'покупатель отменяет сделку');
  r = await eve.get(`/listings/${L2}`);
  ok(r.body.listing.status === 'active', 'после отмены бронь снимается, товар снова в продаже');
  r = await eve.post('/tickets', { subject: 'Спор по сделке', body: 'Продавец не вышел на связь после согласования', deal_id: deal2 });
  ok(r.status === 201, 'обращение в поддержку по сделке');
  r = await alice.put(`/blocks/${eve.id}`);
  ok(r.body.blocked === true, 'блокировка пользователя');
  r = await eve.post(`/conversations/${conv2}/messages`, { body: 'Алло?' });
  ok(r.status === 403, 'заблокированный не может писать');
  r = await eve.get(`/listings/${L2}`);
  ok(r.status === 404, 'заблокированному не видны объявления заблокировавшего');
  r = await eve.get('/listings?q=samsung');
  ok(r.body.total === 0, 'и в поиске тоже');
  r = await alice.del(`/blocks/${eve.id}`);
  r = await eve.post('/reports', { target_type: 'user', target_id: alice.id, reason: 'fraud', details: 'тест' });
  ok(r.status === 201, 'жалоба на пользователя');
  r = await eve.post('/reports', { target_type: 'user', target_id: alice.id, reason: 'fraud' });
  ok(r.body.duplicate === true, 'повторная жалоба не дублируется');

  /* ---------------------------------------------------------------- */
  section('Редактирование, цены, статусы');
  r = await alice.get(`/listings/${L2}/edit`);
  const form = r.body.listing;
  r = await alice.put(`/listings/${L2}`, { ...form, price: 21000, photos: form.photos.map((p) => p.file) });
  ok(r.status === 200 && r.body.listing.old_price === 25000, 'снижение цены → отображается старая цена');
  r = await alice.get(`/listings/${L2}/price-history`);
  ok(r.body.history.length === 2, 'история цены хранит 2 точки');
  r = await alice.post(`/listings/${L2}/status`, { status: 'archived' });
  ok(r.body.status === 'archived', 'снятие с публикации');
  r = await eve.get('/listings?q=samsung');
  ok(r.body.total === 0, 'снятое объявление не в выдаче');
  r = await alice.post(`/listings/${L2}/status`, { status: 'active' });
  ok(r.body.status === 'active', 'повторная публикация');
  r = await alice.post(`/listings/${L2}/status`, { status: 'draft' });
  ok(r.status === 400, 'недопустимый переход статуса отклонён');
  r = await alice.post('/drafts', { title: 'Черновик велосипеда', category_id: cats[7].id });
  const draftId = r.body.id;
  r = await alice.put(`/drafts/${draftId}`, { title: 'Черновик велосипеда 2', category_id: cats[7].id, price: 9000 });
  r = await alice.get(`/drafts/${draftId}`);
  ok(r.body.draft.data.title === 'Черновик велосипеда 2', 'автосохранение черновика');
  r = await alice.get('/my/listings?status=all');
  ok(r.body.counts.draft === 1, 'счётчик черновиков');

  /* ---------------------------------------------------------------- */
  section('Безопасность и устойчивость');
  const sess = await al2.get('/auth/me');
  ok(sess.body.user, 'вторая сессия работает');
  r = await alice.post('/auth/me/password', { current: pw, next: 'NewPassw0rd!' });
  ok(r.status === 200, 'смена пароля');
  r = await al2.get('/auth/me');
  ok(r.body.user === null, 'после смены пароля остальные сессии завершены');
  const raw = await fetch(`${BASE}/api/listings`, { method: 'POST', headers: { 'content-type': 'text/plain', cookie: alice.cookie, origin: 'http://evil.example' }, body: '{}' });
  ok([403, 415].includes(raw.status), `кросс-сайтовый запрос с cookie отклонён (${raw.status})`);
  const csrf = await fetch(`${BASE}/api/favorites/${L2}`, { method: 'PUT', headers: { 'content-type': 'application/json', cookie: bob.cookie, origin: 'http://evil.example' }, body: '{}' });
  ok(csrf.status === 403, 'CSRF-защита: чужой Origin блокируется');
  const h = await fetch(`${BASE}/`);
  ok(!!h.headers.get('content-security-policy') && h.headers.get('x-content-type-options') === 'nosniff', 'заголовки безопасности (CSP, nosniff)');
  const dirList = await fetch(`${BASE}/uploads/chat/x.webp`);
  ok(dirList.status === 404, 'чат-вложения не доступны через публичную статику');
  const traversal = await fetch(`${BASE}/uploads/..%2f..%2fdata%2ftorg.db`);
  ok(traversal.status !== 200, 'обход пути (path traversal) невозможен');
  const dbfile = await fetch(`${BASE}/torg.db`);
  ok(dbfile.status !== 200 || (dbfile.headers.get('content-type') || '').includes('html'), 'файл БД не отдаётся');

  /* ---------------------------------------------------------------- */
  section('Удаление аккаунта');
  r = await kid.post('/auth/me/delete', { password: 'неверный' });
  ok(r.status === 400, 'удаление требует пароль');
  r = await kid.post('/auth/me/delete', { password: pw });
  ok(r.status === 200, 'аккаунт удалён');
  r = await kid.get('/auth/me');
  ok(r.body.user === null, 'после удаления сессия недействительна');
  r = await new Client('x').post('/auth/login', { login: 'kidd', password: pw });
  ok(r.status === 401, 'удалённый аккаунт не может войти');

  section('Ограничение частоты');
  let limited = 0;
  const lc = new Client('rl');
  for (let i = 0; i < 40; i++) { const rr = await lc.post('/auth/login', { login: 'nobody', password: 'x' + i }); if (rr.status === 429) limited++; }
  ok(limited > 0, 'ограничение частоты запросов срабатывает при переборе паролей');

  sdb.close();
  for (const c of [alice, bob]) c.ws && c.ws.close();
}

main().catch((e) => { failed++; failures.push(`ИСКЛЮЧЕНИЕ: ${e.stack || e}`); console.error(e); }).finally(() => {
  if (proc) proc.kill();
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* */ }
  console.log(`\nИтого: ${passed} пройдено, ${failed} не пройдено`);
  if (failures.length) { console.log('\nПровалено:'); failures.forEach((f) => console.log(`  - ${f}`)); }
  process.exit(failed ? 1 : 0);
});
