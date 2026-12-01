'use strict';
const { db } = require('./db');
const { slugify } = require('./util');

/* ---------- помощники для описания характеристик ---------- */
const sel = (key, label, options, o = {}) => ({ key, label, type: 'select', options, filterable: o.filter !== false, required: !!o.required });
const num = (key, label, unit, o = {}) => ({ key, label, type: 'number', unit, filterable: o.filter !== false, required: !!o.required });
const txt = (key, label, o = {}) => ({ key, label, type: 'text', filterable: !!o.filter, required: !!o.required });
const bool = (key, label, o = {}) => ({ key, label, type: 'bool', filterable: o.filter !== false, required: false });

const COLORS = ['Чёрный', 'Белый', 'Серый', 'Серебристый', 'Золотой', 'Синий', 'Красный', 'Зелёный', 'Жёлтый', 'Розовый', 'Фиолетовый', 'Коричневый', 'Бежевый', 'Оранжевый'];
const PHONE_BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Honor', 'Google', 'OnePlus', 'realme', 'OPPO', 'vivo', 'Nothing', 'Tecno', 'Infinix', 'Другое'];
const PC_BRANDS = ['Apple', 'ASUS', 'Acer', 'Lenovo', 'HP', 'Dell', 'MSI', 'Gigabyte', 'Huawei', 'Xiaomi', 'Samsung', 'Другое'];
const CAR_BRANDS = ['Audi', 'BMW', 'Chery', 'Citroen', 'Daewoo', 'Ford', 'Geely', 'Haval', 'Honda', 'Hyundai', 'Kia', 'Lada (ВАЗ)', 'Lexus', 'Mazda', 'Mercedes-Benz', 'Mitsubishi', 'Nissan', 'Opel', 'Renault', 'Skoda', 'Subaru', 'Suzuki', 'Toyota', 'Volkswagen', 'Volvo', 'УАЗ', 'ГАЗ', 'Другая'];
const MOTO_BRANDS = ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'BMW', 'Harley-Davidson', 'Ducati', 'KTM', 'Triumph', 'Иж', 'Урал', 'Racer', 'Stels', 'Другая'];

/* ---------- Дерево категорий ----------
   icon — ключ SVG-иконки на клиенте (public/js/icons.js)
   attrs — характеристики верхней категории (наследуются подкатегориями)
   subs — подкатегории: строка или { name, attrs }                       */
const TREE = [
  {
    name: 'Смартфоны и планшеты', icon: 'phone',
    attrs: [
      sel('manufacturer', 'Производитель', PHONE_BRANDS, { required: true }),
      txt('model', 'Модель', { required: true }),
      sel('memory', 'Встроенная память', ['16 ГБ', '32 ГБ', '64 ГБ', '128 ГБ', '256 ГБ', '512 ГБ', '1 ТБ']),
      sel('ram', 'Оперативная память', ['2 ГБ', '3 ГБ', '4 ГБ', '6 ГБ', '8 ГБ', '12 ГБ', '16 ГБ']),
      sel('color', 'Цвет', COLORS),
      bool('full_set', 'Полный комплект'),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Смартфоны', 'Планшеты', 'Умные часы и браслеты', 'Чехлы и защитные стёкла', 'Зарядные устройства', 'Запчасти для телефонов'],
  },
  {
    name: 'Компьютеры и ноутбуки', icon: 'laptop',
    attrs: [
      sel('brand', 'Бренд', PC_BRANDS, { required: true }),
      txt('model', 'Модель'),
      sel('cpu', 'Процессор', ['Intel Core i3', 'Intel Core i5', 'Intel Core i7', 'Intel Core i9', 'AMD Ryzen 3', 'AMD Ryzen 5', 'AMD Ryzen 7', 'AMD Ryzen 9', 'Apple M-серии', 'Другой']),
      sel('ram', 'Оперативная память', ['4 ГБ', '8 ГБ', '16 ГБ', '32 ГБ', '64 ГБ']),
      sel('storage', 'Накопитель', ['128 ГБ', '256 ГБ', '512 ГБ', '1 ТБ', '2 ТБ', '4 ТБ']),
      num('screen', 'Диагональ экрана', '″'),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Ноутбуки', 'Настольные компьютеры', 'Моноблоки', 'Мониторы', 'Клавиатуры и мыши', 'Сетевое оборудование', 'Принтеры и МФУ', 'Веб-камеры и микрофоны'],
  },
  {
    name: 'Комплектующие', icon: 'chip',
    attrs: [
      txt('brand', 'Производитель', { filter: true }),
      txt('model', 'Модель'),
      num('volume', 'Объём / ёмкость', 'ГБ'),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Процессоры', 'Видеокарты', 'Материнские платы', 'Оперативная память', 'SSD и жёсткие диски', 'Блоки питания', 'Корпуса', 'Системы охлаждения'],
  },
  {
    name: 'Бытовая техника', icon: 'fridge',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      sel('color', 'Цвет', COLORS),
      sel('energy', 'Класс энергопотребления', ['A+++', 'A++', 'A+', 'A', 'B', 'C']),
      num('year', 'Год выпуска', ''),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Холодильники', 'Стиральные и сушильные машины', 'Посудомоечные машины', 'Плиты и духовки', 'Микроволновые печи', 'Пылесосы', 'Кондиционеры и климат', 'Мелкая кухонная техника', 'Утюги и швейные машины'],
  },
  {
    name: 'Электроника', icon: 'plug',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      txt('model', 'Модель'),
      num('diagonal', 'Диагональ', '″', { filter: false }),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Телевизоры', 'Аудиотехника и колонки', 'Наушники', 'Фото- и видеокамеры', 'Игровые консоли', 'Видеоигры', 'Дроны и экшн-камеры', 'Умный дом', 'Электронные книги'],
  },
  {
    name: 'Автомобили', icon: 'car', adult: true,
    attrs: [
      sel('brand', 'Марка', CAR_BRANDS, { required: true }),
      txt('model', 'Модель', { required: true, filter: true }),
      num('year', 'Год выпуска', '', { required: true }),
      num('mileage', 'Пробег', 'км', { required: true }),
      sel('fuel', 'Топливо', ['Бензин', 'Дизель', 'Гибрид', 'Электро', 'Газ']),
      sel('gearbox', 'Коробка передач', ['Механика', 'Автомат', 'Робот', 'Вариатор']),
      sel('drive', 'Привод', ['Передний', 'Задний', 'Полный']),
      sel('body', 'Кузов', ['Седан', 'Хэтчбек', 'Универсал', 'Внедорожник', 'Купе', 'Минивэн', 'Пикап']),
      num('engine', 'Объём двигателя', 'л'),
      sel('owners', 'Владельцев по ПТС', ['1', '2', '3', '4 и более']),
      sel('color', 'Цвет', COLORS),
    ],
    subs: ['Легковые автомобили', 'Внедорожники и кроссоверы', 'Микроавтобусы и минивэны', 'Грузовики и спецтехника', 'Прицепы'],
  },
  {
    name: 'Мотоциклы', icon: 'moto', adult: true,
    attrs: [
      sel('brand', 'Марка', MOTO_BRANDS, { required: true }),
      txt('model', 'Модель', { filter: true }),
      num('year', 'Год выпуска', ''),
      num('mileage', 'Пробег', 'км'),
      num('engine_cc', 'Объём двигателя', 'см³'),
      sel('type', 'Тип', ['Спорт', 'Классика', 'Туристический', 'Эндуро', 'Чоппер', 'Скутер']),
    ],
    subs: ['Мотоциклы', 'Скутеры и мопеды', 'Квадроциклы', 'Снегоходы', 'Мотоэкипировка и шлемы', 'Запчасти для мототехники'],
  },
  {
    name: 'Велосипеды', icon: 'bike',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      sel('wheel', 'Диаметр колёс', ['12″', '16″', '20″', '24″', '26″', '27.5″', '28″/700C', '29″']),
      sel('frame', 'Размер рамы', ['XS', 'S', 'M', 'L', 'XL']),
      sel('speeds', 'Количество скоростей', ['1', '3', '6', '7', '8', '9', '10', '12', '21', '24', '27']),
      sel('material', 'Материал рамы', ['Алюминий', 'Сталь', 'Карбон', 'Титан']),
    ],
    subs: ['Горные', 'Шоссейные и гравийные', 'Городские', 'Электровелосипеды', 'BMX и трюковые', 'Детские велосипеды', 'Самокаты и электросамокаты', 'Запчасти и аксессуары'],
  },
  {
    name: 'Автозапчасти', icon: 'gear',
    attrs: [
      txt('brand', 'Производитель', { filter: true }),
      txt('compat_brand', 'Подходит для марки', { filter: true }),
      txt('compat_model', 'Подходит для модели'),
      txt('oem', 'Артикул / OEM-номер'),
      sel('origin', 'Тип детали', ['Оригинал', 'Аналог', 'Б/у оригинал']),
    ],
    subs: ['Шины и диски', 'Двигатель и трансмиссия', 'Кузовные детали', 'Салон и интерьер', 'Электрика и свет', 'Масла и автохимия', 'Автоаксессуары', 'Автоэлектроника'],
  },
  {
    name: 'Строительные материалы', icon: 'bricks',
    attrs: [
      txt('brand', 'Производитель', { filter: true }),
      txt('material', 'Материал'),
      sel('state', 'Остаток / партия', ['Новая партия', 'Остатки после ремонта', 'Б/у']),
    ],
    subs: ['Отделочные материалы', 'Кирпич и блоки', 'Пиломатериалы', 'Сантехника', 'Электрика и кабель', 'Двери и окна', 'Кровля и фасад', 'Краски и лаки', 'Крепёж'],
  },
  {
    name: 'Инструменты', icon: 'tools',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      sel('power_source', 'Питание', ['От сети', 'Аккумулятор', 'Бензин', 'Ручной', 'Пневматика']),
      num('power', 'Мощность', 'Вт'),
      bool('warranty', 'На гарантии'),
    ],
    subs: ['Электроинструмент', 'Ручной инструмент', 'Измерительный инструмент', 'Станки', 'Сварочное оборудование', 'Компрессоры и пневмоинструмент', 'Оснастка и расходники'],
  },
  {
    name: 'Мебель', icon: 'sofa',
    attrs: [
      txt('brand', 'Производитель', { filter: true }),
      txt('material', 'Материал'),
      sel('color', 'Цвет', COLORS),
      num('width', 'Ширина', 'см', { filter: false }),
      num('height', 'Высота', 'см', { filter: false }),
      num('depth', 'Глубина', 'см', { filter: false }),
      sel('style', 'Стиль', ['Современный', 'Скандинавский', 'Лофт', 'Классика', 'Минимализм', 'Винтаж']),
    ],
    subs: ['Диваны и кресла', 'Кровати и матрасы', 'Шкафы и комоды', 'Столы и стулья', 'Кухонные гарнитуры', 'Офисная мебель', 'Детская мебель', 'Освещение', 'Зеркала и прихожие'],
  },
  {
    name: 'Товары для дома', icon: 'home',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      txt('material', 'Материал'),
      sel('color', 'Цвет', COLORS),
    ],
    subs: ['Посуда и кухонные принадлежности', 'Текстиль и ковры', 'Декор и интерьер', 'Хранение и организация', 'Хозяйственные товары', 'Товары для детей', 'Для ванной'],
  },
  {
    name: 'Продукты питания', icon: 'food',
    attrs: [
      sel('producer', 'Происхождение', ['Фермерское', 'Домашнее', 'Заводское'], { required: true }),
      num('weight', 'Вес / объём упаковки', 'г'),
      txt('shelf', 'Срок годности'),
      bool('organic', 'Без добавок'),
    ],
    subs: ['Выпечка и сладости', 'Мёд и варенье', 'Мясо и рыба', 'Овощи и фрукты', 'Молочные продукты и яйца', 'Консервы и заготовки', 'Чай и кофе', 'Крупы и бакалея'],
  },
  {
    name: 'Одежда и обувь', icon: 'shirt',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      sel('size', 'Размер', ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46']),
      sel('season', 'Сезон', ['Лето', 'Зима', 'Демисезон', 'Всесезонная']),
      sel('color', 'Цвет', COLORS),
      txt('material', 'Материал'),
    ],
    subs: ['Женская одежда', 'Мужская одежда', 'Детская одежда', 'Женская обувь', 'Мужская обувь', 'Детская обувь', 'Сумки и рюкзаки', 'Часы и украшения', 'Аксессуары'],
  },
  {
    name: 'Книги', icon: 'book',
    attrs: [
      txt('author', 'Автор', { filter: true }),
      txt('publisher', 'Издательство'),
      num('year', 'Год издания', ''),
      sel('cover', 'Переплёт', ['Твёрдый', 'Мягкий', 'Суперобложка']),
      sel('language', 'Язык', ['Русский', 'Английский', 'Немецкий', 'Французский', 'Другой']),
    ],
    subs: ['Художественная литература', 'Научная и учебная', 'Детские книги', 'Комиксы и манга', 'Журналы и газеты', 'Редкие издания'],
  },
  {
    name: 'Коллекционные предметы', icon: 'medal',
    attrs: [
      num('year', 'Год', ''),
      txt('country', 'Страна', { filter: true }),
      txt('material', 'Материал'),
      sel('rarity', 'Редкость', ['Обычная', 'Нечастая', 'Редкая', 'Очень редкая']),
      bool('certificate', 'Есть сертификат / экспертиза'),
    ],
    subs: ['Монеты', 'Банкноты', 'Почтовые марки', 'Значки и медали', 'Открытки и фотографии', 'Модели и фигурки', 'Коллекционные карточки', 'Виниловые пластинки'],
  },
  {
    name: 'Игрушки', icon: 'toy',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      sel('age', 'Возраст', ['0–1 год', '1–3 года', '3–6 лет', '6–10 лет', '10+ лет']),
      num('pieces', 'Количество деталей', 'шт', { filter: false }),
    ],
    subs: ['Конструкторы', 'Куклы и пупсы', 'Мягкие игрушки', 'Настольные игры', 'Радиоуправляемые', 'Развивающие', 'Для малышей', 'Творчество'],
  },
  {
    name: 'Спортивные товары', icon: 'ball',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      txt('size', 'Размер'),
      sel('level', 'Уровень', ['Любительский', 'Продвинутый', 'Профессиональный']),
    ],
    subs: ['Фитнес и тренажёры', 'Командные виды спорта', 'Зимние виды спорта', 'Водные виды спорта', 'Туризм и кемпинг', 'Рыбалка', 'Единоборства', 'Теннис и ракетки', 'Йога и пилатес'],
  },
  {
    name: 'Сад и огород', icon: 'leaf',
    attrs: [
      txt('brand', 'Производитель', { filter: true }),
      sel('type', 'Тип', ['Растения', 'Семена', 'Инвентарь', 'Техника', 'Удобрения', 'Конструкции']),
    ],
    subs: ['Растения и саженцы', 'Семена и луковицы', 'Садовый инвентарь', 'Садовая техника', 'Теплицы и парники', 'Удобрения и грунты', 'Бассейны и водоёмы', 'Мангалы и барбекю'],
  },
  {
    name: 'Канцелярия', icon: 'pencil',
    attrs: [
      txt('brand', 'Бренд', { filter: true }),
      num('pack', 'Количество в упаковке', 'шт', { filter: false }),
    ],
    subs: ['Тетради и бумага', 'Ручки и карандаши', 'Художественные товары', 'Офисные принадлежности', 'Школьные принадлежности', 'Папки и органайзеры'],
  },
  {
    name: 'Недвижимость', icon: 'building', adult: true,
    attrs: [
      sel('deal', 'Тип сделки', ['Продажа', 'Аренда'], { required: true }),
      sel('rooms', 'Комнат', ['Студия', '1', '2', '3', '4', '5 и более']),
      num('area', 'Площадь', 'м²', { required: true }),
      num('floor', 'Этаж', ''),
      num('floors_total', 'Этажей в доме', ''),
      sel('house', 'Тип дома', ['Кирпичный', 'Панельный', 'Монолитный', 'Деревянный', 'Блочный']),
    ],
    subs: ['Квартиры', 'Комнаты', 'Дома и дачи', 'Земельные участки', 'Гаражи и машиноместа', 'Коммерческая недвижимость', 'Посуточная аренда'],
  },
  {
    name: 'Услуги', icon: 'briefcase', adult: true,
    attrs: [
      sel('format', 'Формат', ['У клиента', 'У исполнителя', 'Онлайн', 'Дистанционно'], { required: true }),
      num('experience', 'Опыт', 'лет'),
      bool('own_tools', 'Свой инструмент / материалы'),
    ],
    subs: ['Ремонт и строительство', 'Ремонт техники', 'Репетиторы и курсы', 'Грузоперевозки', 'Компьютерная помощь', 'Фото и видео', 'Уборка', 'Красота и уход', 'Мастер на час'],
  },
  {
    name: 'Антиквариат', icon: 'vase',
    attrs: [
      sel('era', 'Эпоха', ['До 1800', 'XIX век', 'Начало XX века', 'СССР', 'Вторая половина XX века']),
      txt('material', 'Материал'),
      txt('origin', 'Происхождение / страна'),
      sel('restoration', 'Реставрация', ['Не требуется', 'Требуется', 'Выполнена']),
      bool('certificate', 'Есть экспертиза'),
    ],
    subs: ['Мебель', 'Живопись и графика', 'Фарфор и стекло', 'Часы и приборы', 'Серебро и бронза', 'Предметы быта'],
  },
  {
    name: 'Б/у вещи', icon: 'recycle',
    attrs: [
      txt('brand', 'Бренд / производитель'),
      sel('kind', 'Тип', ['Одежда', 'Обувь', 'Техника', 'Для детей', 'Для дома', 'Другое']),
    ],
    subs: ['Вещи для детей', 'Одежда и обувь б/у', 'Для дома б/у', 'Электроника б/у', 'Спорт б/у'],
  },
  {
    name: 'Разное', icon: 'dots',
    attrs: [txt('type', 'Тип', { filter: true }), txt('brand', 'Бренд / производитель'), sel('age', 'Возраст вещи', ['До года', '1–3 года', '3–10 лет', 'Больше 10 лет'])],
    subs: ['Музыкальные инструменты', 'Хобби и творчество', 'Подарки и сувениры', 'Билеты', 'Товары для животных', 'Прочее'],
  },
];

function upsertCategory({ slug, parent_id, name, icon, sort, adult_only }) {
  const ex = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
  if (ex) {
    db.prepare('UPDATE categories SET parent_id = ?, icon = ?, sort = ?, adult_only = ? WHERE id = ?')
      .run(parent_id, icon, sort, adult_only, ex.id);
    return ex.id;
  }
  return db.prepare('INSERT INTO categories(slug,parent_id,name,icon,sort,adult_only) VALUES (?,?,?,?,?,?)')
    .run(slug, parent_id, name, icon, sort, adult_only).lastInsertRowid;
}

function seedCategories() {
  const run = db.transaction(() => {
    TREE.forEach((c, i) => {
      const id = upsertCategory({ slug: slugify(c.name), parent_id: null, name: c.name, icon: c.icon, sort: i, adult_only: c.adult ? 1 : 0 });
      db.prepare('DELETE FROM category_attrs WHERE category_id = ?').run(id);
      c.attrs.forEach((a, k) => {
        db.prepare('INSERT INTO category_attrs(category_id,key,label,type,options,unit,filterable,required,sort) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(id, a.key, a.label, a.type, a.options ? JSON.stringify(a.options) : null, a.unit || null, a.filterable ? 1 : 0, a.required ? 1 : 0, k);
      });
      c.subs.forEach((s, j) => {
        const name = typeof s === 'string' ? s : s.name;
        upsertCategory({ slug: `${slugify(c.name)}--${slugify(name)}`, parent_id: id, name, icon: c.icon, sort: j, adult_only: c.adult ? 1 : 0 });
      });
    });
  });
  run();
}

/* ---------- Кэш дерева для API ---------- */
let cache = null;
function invalidate() { cache = null; }

function getTree() {
  if (cache) return cache;
  const cats = db.prepare('SELECT * FROM categories WHERE hidden = 0 ORDER BY sort, id').all();
  const attrs = db.prepare('SELECT * FROM category_attrs ORDER BY category_id, sort').all();
  const byCat = new Map();
  for (const a of attrs) {
    if (!byCat.has(a.category_id)) byCat.set(a.category_id, []);
    byCat.get(a.category_id).push({
      key: a.key, label: a.label, type: a.type, unit: a.unit,
      options: a.options ? JSON.parse(a.options) : undefined,
      filterable: !!a.filterable, required: !!a.required,
    });
  }
  const roots = cats.filter((c) => !c.parent_id).map((c) => ({
    id: c.id, slug: c.slug, name: c.name, icon: c.icon, adult: !!c.adult_only,
    attrs: byCat.get(c.id) || [], subs: [],
  }));
  const rootById = new Map(roots.map((r) => [r.id, r]));
  for (const c of cats.filter((x) => x.parent_id)) {
    const r = rootById.get(c.parent_id);
    if (r) r.subs.push({ id: c.id, slug: c.slug, name: c.name });
  }
  cache = roots;
  return roots;
}

function getCategory(id) {
  for (const r of getTree()) {
    if (r.id === id) return { root: r, sub: null };
    const s = r.subs.find((x) => x.id === id);
    if (s) return { root: r, sub: s };
  }
  return null;
}

module.exports = { seedCategories, getTree, getCategory, invalidate, TREE };
