'use strict';
/**
 * Каталог демонстрационных товаров. Формат записи:
 *   [подкатегория, название, цена, состояние, { характеристики }, опции?]
 * Описания генерируются в seed.js детерминированно (одинаковый результат при каждом запуске).
 * Все данные ВЫМЫШЛЕННЫЕ и помечаются флагом is_demo = 1.
 */
const N = 'new'; const LN = 'like_new'; const G = 'good'; const F = 'fair'; const P = 'parts';

const D = {};
const add = (cat, rows) => { D[cat] = (D[cat] || []).concat(rows); };

/* ---------------- Смартфоны и планшеты ---------------- */
const phones = [
  ['Apple', 'iPhone 11', 17000, ['64 ГБ', '128 ГБ'], '4 ГБ'], ['Apple', 'iPhone 12', 26000, ['64 ГБ', '128 ГБ'], '4 ГБ'],
  ['Apple', 'iPhone 13', 37000, ['128 ГБ', '256 ГБ'], '4 ГБ'], ['Apple', 'iPhone 13 mini', 31000, ['128 ГБ'], '4 ГБ'],
  ['Apple', 'iPhone 14', 47000, ['128 ГБ', '256 ГБ'], '6 ГБ'], ['Apple', 'iPhone 14 Pro', 68000, ['128 ГБ', '256 ГБ'], '6 ГБ'],
  ['Apple', 'iPhone 15', 66000, ['128 ГБ', '256 ГБ'], '6 ГБ'], ['Apple', 'iPhone SE 2022', 19000, ['64 ГБ'], '4 ГБ'],
  ['Apple', 'iPhone XR', 14000, ['64 ГБ', '128 ГБ'], '3 ГБ'],
  ['Samsung', 'Galaxy S21', 24000, ['128 ГБ', '256 ГБ'], '8 ГБ'], ['Samsung', 'Galaxy S22', 31000, ['128 ГБ', '256 ГБ'], '8 ГБ'],
  ['Samsung', 'Galaxy S23', 46000, ['128 ГБ', '256 ГБ'], '8 ГБ'], ['Samsung', 'Galaxy A54', 23000, ['128 ГБ', '256 ГБ'], '8 ГБ'],
  ['Samsung', 'Galaxy A34', 17500, ['128 ГБ'], '6 ГБ'], ['Samsung', 'Galaxy Z Flip4', 39000, ['256 ГБ'], '8 ГБ'],
  ['Xiaomi', 'Redmi Note 12', 13500, ['128 ГБ', '256 ГБ'], '6 ГБ'], ['Xiaomi', 'Redmi Note 13 Pro', 21000, ['256 ГБ'], '8 ГБ'],
  ['Xiaomi', 'Poco X5 Pro', 16500, ['256 ГБ'], '8 ГБ'], ['Xiaomi', 'Xiaomi 13T', 33000, ['256 ГБ'], '12 ГБ'],
  ['Honor', 'Honor 70', 21000, ['256 ГБ'], '8 ГБ'], ['Huawei', 'Huawei P40', 15500, ['128 ГБ'], '8 ГБ'],
  ['Google', 'Pixel 7', 29000, ['128 ГБ'], '8 ГБ'], ['OnePlus', 'OnePlus 9', 24000, ['128 ГБ', '256 ГБ'], '8 ГБ'],
  ['realme', 'realme 11 Pro', 17500, ['256 ГБ'], '8 ГБ'], ['Nothing', 'Nothing Phone (2)', 35000, ['256 ГБ'], '12 ГБ'],
];
add('Смартфоны и планшеты', phones.map(([m, model, price, mem, ram]) => ['Смартфоны', `${m === 'Apple' || m === 'Google' || m === 'Nothing' || model.startsWith('Honor') || model.startsWith('realme') || model.startsWith('Huawei') || model.startsWith('Xiaomi') || model.startsWith('OnePlus') ? '' : m + ' '}${model}`.trim(), price, null, { manufacturer: m, model, memory: mem, ram, __vary: true }]));
add('Смартфоны и планшеты', [
  ['Планшеты', 'Apple iPad 9 поколения', 23500, null, { manufacturer: 'Apple', model: 'iPad 9', memory: '64 ГБ', ram: '3 ГБ' }],
  ['Планшеты', 'Apple iPad Air 5', 45000, null, { manufacturer: 'Apple', model: 'iPad Air 5', memory: '256 ГБ', ram: '8 ГБ' }],
  ['Планшеты', 'Samsung Galaxy Tab S8', 38000, null, { manufacturer: 'Samsung', model: 'Galaxy Tab S8', memory: '128 ГБ', ram: '8 ГБ' }],
  ['Планшеты', 'Xiaomi Pad 6', 22000, null, { manufacturer: 'Xiaomi', model: 'Pad 6', memory: '128 ГБ', ram: '6 ГБ' }],
  ['Планшеты', 'Lenovo Tab P11', 13500, null, { manufacturer: 'Другое', model: 'Tab P11', memory: '64 ГБ', ram: '4 ГБ' }],
  ['Умные часы и браслеты', 'Apple Watch SE 44 мм', 16500, null, { manufacturer: 'Apple', model: 'Watch SE', color: 'Серый' }],
  ['Умные часы и браслеты', 'Samsung Galaxy Watch 5', 12500, null, { manufacturer: 'Samsung', model: 'Galaxy Watch 5' }],
  ['Умные часы и браслеты', 'Фитнес-браслет Xiaomi Mi Band 8', 2600, null, { manufacturer: 'Xiaomi', model: 'Mi Band 8' }],
  ['Умные часы и браслеты', 'Huawei Watch GT 3 46 мм', 11000, null, { manufacturer: 'Huawei', model: 'Watch GT 3' }],
  ['Чехлы и защитные стёкла', 'Силиконовый чехол для iPhone 13 (3 шт.)', 600, N, { manufacturer: 'Apple' }],
  ['Зарядные устройства', 'Быстрая зарядка 65 Вт GaN + кабель Type-C', 1900, N, { manufacturer: 'Другое' }],
  ['Запчасти для телефонов', 'Дисплей для Samsung A52 оригинал', 3800, N, { manufacturer: 'Samsung', model: 'A52' }],
]);

/* ---------------- Компьютеры и ноутбуки ---------------- */
add('Компьютеры и ноутбуки', [
  ['Ноутбуки', 'MacBook Air 13 M1', 64000, null, { brand: 'Apple', model: 'MacBook Air M1', cpu: 'Apple M-серии', ram: '8 ГБ', storage: '256 ГБ', screen: 13.3 }],
  ['Ноутбуки', 'MacBook Air 13 M2', 84000, null, { brand: 'Apple', model: 'MacBook Air M2', cpu: 'Apple M-серии', ram: '16 ГБ', storage: '512 ГБ', screen: 13.6 }],
  ['Ноутбуки', 'MacBook Pro 14 M1 Pro', 125000, null, { brand: 'Apple', model: 'MacBook Pro 14', cpu: 'Apple M-серии', ram: '16 ГБ', storage: '512 ГБ', screen: 14.2 }],
  ['Ноутбуки', 'Lenovo IdeaPad 3 15', 31500, null, { brand: 'Lenovo', model: 'IdeaPad 3', cpu: 'AMD Ryzen 5', ram: '8 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'Lenovo ThinkPad T480', 23500, null, { brand: 'Lenovo', model: 'ThinkPad T480', cpu: 'Intel Core i5', ram: '16 ГБ', storage: '256 ГБ', screen: 14 }],
  ['Ноутбуки', 'ASUS TUF Gaming F15', 69000, null, { brand: 'ASUS', model: 'TUF F15', cpu: 'Intel Core i7', ram: '16 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'ASUS Vivobook 15', 34500, null, { brand: 'ASUS', model: 'Vivobook 15', cpu: 'Intel Core i5', ram: '8 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'Acer Aspire 5', 37000, null, { brand: 'Acer', model: 'Aspire 5', cpu: 'Intel Core i5', ram: '16 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'HP Pavilion 15', 39500, null, { brand: 'HP', model: 'Pavilion 15', cpu: 'AMD Ryzen 5', ram: '16 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'Dell Latitude 5420', 27500, null, { brand: 'Dell', model: 'Latitude 5420', cpu: 'Intel Core i5', ram: '16 ГБ', storage: '256 ГБ', screen: 14 }],
  ['Ноутбуки', 'MSI GF63 Thin', 59000, null, { brand: 'MSI', model: 'GF63', cpu: 'Intel Core i5', ram: '16 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Ноутбуки', 'Huawei MateBook D15', 41000, null, { brand: 'Huawei', model: 'MateBook D15', cpu: 'Intel Core i5', ram: '8 ГБ', storage: '512 ГБ', screen: 15.6 }],
  ['Настольные компьютеры', 'Игровой ПК: Ryzen 5 5600 + RTX 3060', 64000, null, { brand: 'Другое', model: 'Сборка', cpu: 'AMD Ryzen 5', ram: '16 ГБ', storage: '1 ТБ' }],
  ['Настольные компьютеры', 'Офисный ПК Core i5 / 16 ГБ / SSD', 15500, null, { brand: 'Другое', model: 'Сборка', cpu: 'Intel Core i5', ram: '16 ГБ', storage: '256 ГБ' }],
  ['Настольные компьютеры', 'Mac mini M1', 41500, null, { brand: 'Apple', model: 'Mac mini M1', cpu: 'Apple M-серии', ram: '8 ГБ', storage: '256 ГБ' }],
  ['Моноблоки', 'Apple iMac 24 M1', 94000, null, { brand: 'Apple', model: 'iMac 24', cpu: 'Apple M-серии', ram: '8 ГБ', storage: '256 ГБ', screen: 24 }],
  ['Мониторы', 'Samsung Odyssey G5 27″ 144 Гц', 21500, null, { brand: 'Samsung', model: 'Odyssey G5', screen: 27 }],
  ['Мониторы', 'LG UltraGear 27GL850', 20500, null, { brand: 'Другое', model: 'UltraGear', screen: 27 }],
  ['Мониторы', 'Dell U2723QE 27″ 4K', 36000, null, { brand: 'Dell', model: 'U2723QE', screen: 27 }],
  ['Мониторы', 'Xiaomi Mi Monitor 23.8″', 7200, null, { brand: 'Xiaomi', model: 'Mi Monitor', screen: 23.8 }],
  ['Клавиатуры и мыши', 'Logitech MX Master 3S', 6400, null, { brand: 'Другое', model: 'MX Master 3S' }],
  ['Клавиатуры и мыши', 'Механическая клавиатура Keychron K2', 7400, null, { brand: 'Другое', model: 'Keychron K2' }],
  ['Принтеры и МФУ', 'Лазерный принтер HP LaserJet 1018', 4300, null, { brand: 'HP', model: 'LaserJet 1018' }],
  ['Принтеры и МФУ', 'МФУ Canon PIXMA G3411 с СНПЧ', 11500, null, { brand: 'Другое', model: 'PIXMA G3411' }],
  ['Сетевое оборудование', 'Wi-Fi роутер TP-Link Archer AX55', 4200, null, { brand: 'Другое', model: 'Archer AX55' }],
]);

/* ---------------- Комплектующие ---------------- */
add('Комплектующие', [
  ['Видеокарты', 'Видеокарта GeForce RTX 3060 12 ГБ', 23500, null, { brand: 'MSI', model: 'RTX 3060', volume: 12 }],
  ['Видеокарты', 'Видеокарта GeForce RTX 3070 8 ГБ', 31500, null, { brand: 'Gigabyte', model: 'RTX 3070', volume: 8 }],
  ['Видеокарты', 'Видеокарта GeForce RTX 4060 8 ГБ', 27500, null, { brand: 'ASUS', model: 'RTX 4060', volume: 8 }],
  ['Видеокарты', 'Видеокарта GTX 1660 Super 6 ГБ', 10800, null, { brand: 'Palit', model: 'GTX 1660 Super', volume: 6 }],
  ['Видеокарты', 'Видеокарта Radeon RX 6600 8 ГБ', 16500, null, { brand: 'Sapphire', model: 'RX 6600', volume: 8 }],
  ['Видеокарты', 'Видеокарта Radeon RX 580 8 ГБ', 6200, null, { brand: 'Sapphire', model: 'RX 580', volume: 8 }],
  ['Процессоры', 'Процессор AMD Ryzen 5 5600', 9300, null, { brand: 'AMD', model: 'Ryzen 5 5600' }],
  ['Процессоры', 'Процессор AMD Ryzen 7 5800X3D', 23500, null, { brand: 'AMD', model: 'Ryzen 7 5800X3D' }],
  ['Процессоры', 'Процессор Intel Core i5-12400F', 10800, null, { brand: 'Intel', model: 'i5-12400F' }],
  ['Процессоры', 'Процессор Intel Core i7-10700', 12800, null, { brand: 'Intel', model: 'i7-10700' }],
  ['Материнские платы', 'Материнская плата MSI B550 Tomahawk', 8400, null, { brand: 'MSI', model: 'B550 Tomahawk' }],
  ['Оперативная память', 'Оперативная память DDR4 16 ГБ (2×8) 3200 МГц', 3100, null, { brand: 'Kingston', model: 'Fury Beast', volume: 16 }],
  ['Оперативная память', 'Оперативная память DDR5 32 ГБ 6000 МГц', 8200, null, { brand: 'Corsair', model: 'Vengeance', volume: 32 }],
  ['SSD и жёсткие диски', 'SSD Samsung 980 NVMe 1 ТБ', 5400, null, { brand: 'Samsung', model: '980', volume: 1000 }],
  ['SSD и жёсткие диски', 'SSD Kingston A400 480 ГБ', 2300, null, { brand: 'Kingston', model: 'A400', volume: 480 }],
  ['SSD и жёсткие диски', 'Жёсткий диск WD Blue 2 ТБ', 3300, null, { brand: 'Western Digital', model: 'Blue', volume: 2000 }],
  ['Блоки питания', 'Блок питания Corsair RM750 750 Вт', 7300, null, { brand: 'Corsair', model: 'RM750' }],
  ['Корпуса', 'Корпус NZXT H510 Flow', 4400, null, { brand: 'NZXT', model: 'H510' }],
  ['Системы охлаждения', 'Кулер Deepcool AK400', 1950, null, { brand: 'Deepcool', model: 'AK400' }],
  ['Системы охлаждения', 'Кулер Thermalright Peerless Assassin 120', 3400, null, { brand: 'Thermalright', model: 'PA120' }],
]);

/* ---------------- Бытовая техника ---------------- */
add('Бытовая техника', [
  ['Холодильники', 'Холодильник Samsung RB37 двухкамерный No Frost', 31500, null, { brand: 'Samsung', color: 'Серебристый', energy: 'A+', year: 2020 }],
  ['Холодильники', 'Холодильник Indesit DS 4180 W', 13800, null, { brand: 'Indesit', color: 'Белый', energy: 'A', year: 2018 }],
  ['Холодильники', 'Холодильник LG GA-B459 CLCL', 27500, null, { brand: 'LG', color: 'Серебристый', energy: 'A+', year: 2019 }],
  ['Стиральные и сушильные машины', 'Стиральная машина LG F2J3 6 кг', 16500, null, { brand: 'LG', color: 'Белый', energy: 'A+', year: 2019 }],
  ['Стиральные и сушильные машины', 'Стиральная машина Bosch Serie 4 8 кг', 25500, null, { brand: 'Bosch', color: 'Белый', energy: 'A+++', year: 2021 }],
  ['Стиральные и сушильные машины', 'Стиральная машина Indesit IWSB 5085', 8700, null, { brand: 'Indesit', color: 'Белый', energy: 'A', year: 2016 }],
  ['Посудомоечные машины', 'Посудомоечная машина Bosch SMS 44 60 см', 29500, null, { brand: 'Bosch', color: 'Белый', energy: 'A+', year: 2020 }],
  ['Плиты и духовки', 'Газовая плита Gefest 3200', 8800, null, { brand: 'Gefest', color: 'Белый', year: 2017 }],
  ['Плиты и духовки', 'Электрический духовой шкаф Electrolux', 16500, null, { brand: 'Electrolux', color: 'Чёрный', energy: 'A', year: 2021 }],
  ['Микроволновые печи', 'Микроволновая печь Samsung 23 л', 4400, null, { brand: 'Samsung', color: 'Серебристый' }],
  ['Пылесосы', 'Беспроводной пылесос Dyson V11', 27500, null, { brand: 'Dyson', color: 'Серый', year: 2021 }],
  ['Пылесосы', 'Робот-пылесос Xiaomi Robot Vacuum S10', 11800, null, { brand: 'Xiaomi', color: 'Белый', year: 2022 }],
  ['Кондиционеры и климат', 'Сплит-система Ballu 09 (до 25 м²)', 21500, null, { brand: 'Ballu', color: 'Белый', energy: 'A', year: 2022 }],
  ['Мелкая кухонная техника', 'Кофемашина DeLonghi Magnifica S', 24500, null, { brand: 'DeLonghi', color: 'Серебристый' }],
  ['Мелкая кухонная техника', 'Мультиварка Redmond RMC-M40S', 2900, null, { brand: 'Redmond', color: 'Чёрный' }],
  ['Мелкая кухонная техника', 'Блендер погружной Bosch MSM', 2400, null, { brand: 'Bosch', color: 'Белый' }],
  ['Утюги и швейные машины', 'Паровой утюг Philips PerfectCare', 3400, null, { brand: 'Philips', color: 'Синий' }],
  ['Утюги и швейные машины', 'Швейная машина Janome 5522', 8800, null, { brand: 'Janome', color: 'Белый', year: 2018 }],
]);

/* ---------------- Электроника ---------------- */
add('Электроника', [
  ['Телевизоры', 'Телевизор Samsung QLED 55″ 4K', 44500, null, { brand: 'Samsung', model: 'QE55Q60', diagonal: 55 }],
  ['Телевизоры', 'Телевизор LG OLED48C1', 69000, null, { brand: 'LG', model: 'OLED48C1', diagonal: 48 }],
  ['Телевизоры', 'Телевизор Sony Bravia 43″ Full HD', 27500, null, { brand: 'Sony', model: 'KDL-43', diagonal: 43 }],
  ['Аудиотехника и колонки', 'Портативная колонка JBL Charge 5', 8800, null, { brand: 'JBL', model: 'Charge 5' }],
  ['Аудиотехника и колонки', 'Умная колонка Яндекс Станция Макс', 13800, null, { brand: 'Яндекс', model: 'Станция Макс' }],
  ['Аудиотехника и колонки', 'Колонка Marshall Emberton', 9300, null, { brand: 'Marshall', model: 'Emberton' }],
  ['Наушники', 'Наушники Apple AirPods Pro 2', 15800, null, { brand: 'Apple', model: 'AirPods Pro 2' }],
  ['Наушники', 'Наушники Sony WH-1000XM4', 14800, null, { brand: 'Sony', model: 'WH-1000XM4' }],
  ['Наушники', 'Наушники Samsung Galaxy Buds2', 4800, null, { brand: 'Samsung', model: 'Galaxy Buds2' }],
  ['Фото- и видеокамеры', 'Зеркальная камера Canon EOS 250D kit', 37500, null, { brand: 'Canon', model: 'EOS 250D' }],
  ['Фото- и видеокамеры', 'Беззеркальная камера Sony A6000 body', 31500, null, { brand: 'Sony', model: 'A6000' }],
  ['Фото- и видеокамеры', 'Фотоаппарат Fujifilm Instax Mini 11', 5800, null, { brand: 'Fujifilm', model: 'Instax Mini 11' }],
  ['Дроны и экшн-камеры', 'Экшн-камера GoPro Hero 10 Black', 21500, null, { brand: 'GoPro', model: 'Hero 10' }],
  ['Дроны и экшн-камеры', 'Квадрокоптер DJI Mini 3 Fly More', 44000, null, { brand: 'DJI', model: 'Mini 3' }],
  ['Игровые консоли', 'Sony PlayStation 5 с дисководом', 44500, null, { brand: 'Sony', model: 'PS5' }],
  ['Игровые консоли', 'Microsoft Xbox Series S 512 ГБ', 21500, null, { brand: 'Microsoft', model: 'Xbox Series S' }],
  ['Игровые консоли', 'Nintendo Switch OLED белая', 23500, null, { brand: 'Nintendo', model: 'Switch OLED' }],
  ['Видеоигры', 'God of War Рагнарёк для PS5 (диск)', 2400, null, { brand: 'Sony', model: 'God of War' }],
  ['Электронные книги', 'Amazon Kindle Paperwhite 11 поколения', 9200, null, { brand: 'Amazon', model: 'Paperwhite' }],
  ['Электронные книги', 'PocketBook 633 Color', 7400, null, { brand: 'PocketBook', model: '633' }],
  ['Умный дом', 'Умная лампа Xiaomi Mi LED Bulb (набор 4 шт.)', 2300, N, { brand: 'Xiaomi', model: 'LED Bulb' }],
]);

/* ---------------- Автомобили ---------------- */
const cars = [
  ['Lada (ВАЗ)', 'Granta', 2019, 550000, 78000, 'Бензин', 'Механика', 'Седан', 1.6, '1', 'Белый'],
  ['Lada (ВАЗ)', 'Vesta', 2018, 760000, 96000, 'Бензин', 'Механика', 'Седан', 1.6, '2', 'Серый'],
  ['Lada (ВАЗ)', 'Niva Travel', 2020, 810000, 41000, 'Бензин', 'Механика', 'Внедорожник', 1.7, '1', 'Зелёный'],
  ['Kia', 'Rio', 2017, 790000, 112000, 'Бензин', 'Автомат', 'Седан', 1.6, '2', 'Серебристый'],
  ['Hyundai', 'Solaris', 2016, 640000, 131000, 'Бензин', 'Автомат', 'Седан', 1.6, '2', 'Белый'],
  ['Toyota', 'Camry', 2015, 1620000, 148000, 'Бензин', 'Автомат', 'Седан', 2.5, '2', 'Чёрный'],
  ['Toyota', 'RAV4', 2018, 2350000, 89000, 'Бензин', 'Вариатор', 'Внедорожник', 2.0, '1', 'Серый'],
  ['Volkswagen', 'Polo', 2018, 920000, 87000, 'Бензин', 'Автомат', 'Седан', 1.6, '1', 'Синий'],
  ['Skoda', 'Octavia', 2014, 860000, 163000, 'Бензин', 'Робот', 'Хэтчбек', 1.8, '3', 'Белый'],
  ['Renault', 'Duster', 2016, 890000, 124000, 'Бензин', 'Механика', 'Внедорожник', 2.0, '2', 'Коричневый'],
  ['Ford', 'Focus', 2012, 410000, 192000, 'Бензин', 'Механика', 'Хэтчбек', 1.6, '3', 'Серебристый'],
  ['Nissan', 'Qashqai', 2015, 1120000, 118000, 'Бензин', 'Вариатор', 'Внедорожник', 2.0, '2', 'Красный'],
  ['Mazda', '3', 2014, 770000, 139000, 'Бензин', 'Автомат', 'Седан', 1.6, '2', 'Серый'],
  ['BMW', '320i', 2013, 1130000, 154000, 'Бензин', 'Автомат', 'Седан', 2.0, '2', 'Чёрный'],
  ['Mercedes-Benz', 'C 200', 2012, 960000, 171000, 'Бензин', 'Автомат', 'Седан', 1.8, '3', 'Серебристый'],
  ['Haval', 'Jolion', 2022, 1720000, 28000, 'Бензин', 'Робот', 'Внедорожник', 1.5, '1', 'Белый'],
  ['Geely', 'Coolray', 2021, 1540000, 47000, 'Бензин', 'Робот', 'Внедорожник', 1.5, '1', 'Синий'],
  ['УАЗ', 'Патриот', 2017, 960000, 102000, 'Бензин', 'Механика', 'Внедорожник', 2.7, '2', 'Зелёный'],
  ['Honda', 'CR-V', 2016, 1780000, 98000, 'Бензин', 'Вариатор', 'Внедорожник', 2.0, '2', 'Серый'],
  ['Chery', 'Tiggo 7 Pro', 2021, 1490000, 52000, 'Бензин', 'Вариатор', 'Внедорожник', 1.5, '1', 'Чёрный'],
];
add('Автомобили', cars.map(([brand, model, year, price, mileage, fuel, gearbox, body, engine, owners, color]) => [
  body === 'Внедорожник' ? 'Внедорожники и кроссоверы' : 'Легковые автомобили', `${brand.replace(' (ВАЗ)', '')} ${model} ${year}`, price, null,
  { brand, model, year, mileage, fuel, gearbox, drive: body === 'Внедорожник' ? 'Полный' : 'Передний', body, engine, owners, color },
]));
add('Автомобили', [['Прицепы', 'Прицеп легковой МЗСА 8213', 62000, null, { brand: 'Другая', model: 'МЗСА 8213', year: 2018 }]]);

/* ---------------- Мотоциклы ---------------- */
add('Мотоциклы', [
  ['Мотоциклы', 'Yamaha YZF-R3', 480000, null, { brand: 'Yamaha', model: 'YZF-R3', year: 2019, mileage: 14000, engine_cc: 321, type: 'Спорт' }],
  ['Мотоциклы', 'Honda CB500F', 520000, null, { brand: 'Honda', model: 'CB500F', year: 2018, mileage: 21000, engine_cc: 471, type: 'Классика' }],
  ['Мотоциклы', 'Kawasaki Z650', 590000, null, { brand: 'Kawasaki', model: 'Z650', year: 2020, mileage: 9000, engine_cc: 649, type: 'Классика' }],
  ['Мотоциклы', 'Racer Tiger RC250GY-C2', 98000, null, { brand: 'Racer', model: 'Tiger', year: 2021, mileage: 5200, engine_cc: 250, type: 'Эндуро' }],
  ['Скутеры и мопеды', 'Скутер Honda Dio AF68', 54000, null, { brand: 'Honda', model: 'Dio', year: 2015, mileage: 8000, engine_cc: 49, type: 'Скутер' }],
  ['Квадроциклы', 'Квадроцикл Stels ATV 500 GT', 285000, null, { brand: 'Другая', model: 'ATV 500 GT', year: 2019, mileage: 1900, engine_cc: 500 }],
  ['Мотоэкипировка и шлемы', 'Шлем интеграл Shoei NXR размер M', 24000, null, { brand: 'Другая', model: 'NXR' }],
  ['Мотоэкипировка и шлемы', 'Мотокуртка текстильная Dainese размер L', 12500, null, { brand: 'Другая', model: 'Dainese' }],
]);

/* ---------------- Велосипеды ---------------- */
add('Велосипеды', [
  ['Городские', 'Велосипед Stels Navigator 590', 13800, null, { brand: 'Stels', wheel: '26″', frame: 'M', speeds: '21', material: 'Сталь' }],
  ['Горные', 'Велосипед Forward Apache 29', 12400, null, { brand: 'Forward', wheel: '29″', frame: 'L', speeds: '21', material: 'Алюминий' }],
  ['Горные', 'Велосипед Merida Big Nine 300', 44500, null, { brand: 'Merida', wheel: '29″', frame: 'L', speeds: '27', material: 'Алюминий' }],
  ['Горные', 'Велосипед Cube Aim Pro', 54000, null, { brand: 'Cube', wheel: '29″', frame: 'M', speeds: '27', material: 'Алюминий' }],
  ['Горные', 'Велосипед Trek Marlin 5', 41500, null, { brand: 'Trek', wheel: '29″', frame: 'M', speeds: '24', material: 'Алюминий' }],
  ['Городские', 'Велосипед Giant Escape 3', 37500, null, { brand: 'Giant', wheel: '28″/700C', frame: 'L', speeds: '24', material: 'Алюминий' }],
  ['Шоссейные и гравийные', 'Шоссейный велосипед Specialized Allez', 91000, null, { brand: 'Specialized', wheel: '28″/700C', frame: 'M', speeds: '24', material: 'Алюминий' }],
  ['BMX и трюковые', 'BMX Haro Downtown', 17500, null, { brand: 'Haro', wheel: '20″', frame: 'S', speeds: '1', material: 'Сталь' }],
  ['Детские велосипеды', 'Детский велосипед Novatrack 16″', 5800, null, { brand: 'Novatrack', wheel: '16″', speeds: '1' }],
  ['Электровелосипеды', 'Электровелосипед Eltreco Cross 500 Вт', 58000, null, { brand: 'Eltreco', wheel: '26″', speeds: '7', material: 'Алюминий' }],
  ['Самокаты и электросамокаты', 'Электросамокат Xiaomi Mi Scooter Pro 2', 21500, null, { brand: 'Xiaomi' }],
  ['Самокаты и электросамокаты', 'Электросамокат Ninebot Max G30', 34500, null, { brand: 'Segway' }],
  ['Запчасти и аксессуары', 'Велошлем Giro с козырьком, размер M', 2400, N, { brand: 'Giro' }],
]);

/* ---------------- Автозапчасти ---------------- */
add('Автозапчасти', [
  ['Шины и диски', 'Зимние шины Nokian Hakkapeliitta 205/55 R16 (комплект)', 17500, null, { brand: 'Nokian', compat_brand: 'Универсальные', origin: 'Оригинал' }],
  ['Шины и диски', 'Литые диски R17 5×114.3 (4 шт.)', 21500, null, { brand: 'Replica', compat_brand: 'Toyota', compat_model: 'Camry', origin: 'Аналог' }],
  ['Двигатель и трансмиссия', 'Тормозные колодки Brembo передние', 4300, N, { brand: 'Brembo', compat_brand: 'Volkswagen', compat_model: 'Polo', origin: 'Оригинал' }],
  ['Электрика и свет', 'Аккумулятор Varta Blue Dynamic 60 Ач', 5900, null, { brand: 'Varta', origin: 'Оригинал' }],
  ['Электрика и свет', 'Фара передняя левая BMW 3 F30 (ксенон)', 11500, null, { brand: 'BMW', compat_brand: 'BMW', compat_model: '3 F30', origin: 'Б/у оригинал' }],
  ['Масла и автохимия', 'Моторное масло Mobil 1 5W-30, 4 л', 3900, N, { brand: 'Mobil', origin: 'Оригинал' }],
  ['Автоэлектроника', 'Видеорегистратор 70mai A400 + камера заднего вида', 4800, null, { brand: '70mai', origin: 'Оригинал' }],
  ['Автоэлектроника', 'Магнитола Pioneer DEH-S1250UB', 6800, null, { brand: 'Pioneer', origin: 'Оригинал' }],
  ['Автоаксессуары', 'Коврики в салон Rival для Kia Rio', 2800, N, { brand: 'Rival', compat_brand: 'Kia', compat_model: 'Rio', origin: 'Аналог' }],
  ['Автоаксессуары', 'Багажник на крышу Thule WingBar', 8900, null, { brand: 'Thule', origin: 'Оригинал' }],
]);

/* ---------------- Стройматериалы / инструменты ---------------- */
add('Строительные материалы', [
  ['Отделочные материалы', 'Ламинат 33 класс «Дуб натуральный»', 780, N, { brand: 'Tarkett', material: 'HDF', state: 'Новая партия' }, { unit: 'м²', qty: 40 }],
  ['Отделочные материалы', 'Керамогранит 60×60 серый матовый', 1150, N, { brand: 'Kerama Marazzi', material: 'Керамогранит', state: 'Остатки после ремонта' }, { unit: 'м²', qty: 18 }],
  ['Кирпич и блоки', 'Газобетонный блок D500 600×300×200', 270, N, { brand: 'Bonolit', material: 'Газобетон', state: 'Новая партия' }, { unit: 'шт', qty: 300 }],
  ['Кирпич и блоки', 'Кирпич облицовочный красный', 24, N, { material: 'Керамика', state: 'Остатки после ремонта' }, { unit: 'шт', qty: 1500 }],
  ['Пиломатериалы', 'Доска обрезная 50×150×6000, сосна', 17500, N, { material: 'Сосна', state: 'Новая партия' }, { unit: 'м³', qty: 6 }],
  ['Краски и лаки', 'Краска Tikkurila Euro Extra 20 интерьерная 9 л', 4300, N, { brand: 'Tikkurila', state: 'Новая партия' }],
  ['Сантехника', 'Смеситель для кухни Grohe Eurosmart', 5600, N, { brand: 'Grohe', material: 'Латунь', state: 'Новая партия' }],
  ['Двери и окна', 'Межкомнатная дверь экошпон 800 мм с коробкой', 7200, N, { material: 'Экошпон', state: 'Новая партия' }],
  ['Кровля и фасад', 'Профнастил С8 оцинкованный 2 м', 480, N, { material: 'Сталь', state: 'Новая партия' }, { unit: 'м²', qty: 120 }],
  ['Электрика и кабель', 'Кабель ВВГнг-LS 3×2.5 (бухта 100 м)', 6800, N, { brand: 'Конкорд', state: 'Новая партия' }],
]);
add('Инструменты', [
  ['Электроинструмент', 'Перфоратор Makita HR2470', 10800, null, { brand: 'Makita', power_source: 'От сети', power: 780 }],
  ['Электроинструмент', 'Шуруповёрт Bosch GSR 12V-15 (2 АКБ)', 7900, null, { brand: 'Bosch', power_source: 'Аккумулятор', power: 300 }],
  ['Электроинструмент', 'Углошлифовальная машина DeWalt DWE4157', 6800, null, { brand: 'DeWalt', power_source: 'От сети', power: 900 }],
  ['Электроинструмент', 'Лобзик электрический Bosch PST 700 E', 4300, null, { brand: 'Bosch', power_source: 'От сети', power: 500 }],
  ['Электроинструмент', 'Циркулярная пила Makita 5704R', 9800, null, { brand: 'Makita', power_source: 'От сети', power: 1200 }],
  ['Ручной инструмент', 'Набор инструментов Jonnesway 94 предмета', 5900, N, { brand: 'Jonnesway', power_source: 'Ручной' }],
  ['Измерительный инструмент', 'Лазерный уровень Bosch GLL 3-80', 7400, null, { brand: 'Bosch', power_source: 'Аккумулятор' }],
  ['Сварочное оборудование', 'Сварочный инвертор Ресанта САИ 220', 6800, null, { brand: 'Ресанта', power_source: 'От сети', power: 6500 }],
  ['Компрессоры и пневмоинструмент', 'Компрессор Fubag Master Kit 24 л', 8800, null, { brand: 'Fubag', power_source: 'От сети', power: 1500 }],
]);

/* ---------------- Мебель / дом / еда ---------------- */
add('Мебель', [
  ['Диваны и кресла', 'Диван угловой раскладной, велюр', 34500, null, { material: 'Велюр', color: 'Серый', width: 280, height: 90, depth: 160, style: 'Современный' }],
  ['Диваны и кресла', 'Кресло-качалка из ротанга', 6800, null, { material: 'Ротанг', color: 'Бежевый', style: 'Винтаж' }],
  ['Кровати и матрасы', 'Кровать IKEA Malm 160×200 с основанием', 14500, null, { brand: 'IKEA', material: 'ЛДСП', color: 'Белый', style: 'Скандинавский' }],
  ['Кровати и матрасы', 'Ортопедический матрас Орматек 160×200', 17500, null, { brand: 'Орматек', color: 'Белый' }],
  ['Шкафы и комоды', 'Шкаф-купе 2-дверный 180 см с зеркалом', 21500, null, { material: 'ЛДСП', color: 'Бежевый', width: 180, height: 220, depth: 60 }],
  ['Шкафы и комоды', 'Комод IKEA Hemnes 8 ящиков', 8800, null, { brand: 'IKEA', material: 'Массив сосны', color: 'Белый', style: 'Скандинавский' }],
  ['Столы и стулья', 'Обеденный стол из дуба 160×90', 17800, null, { material: 'Дуб', color: 'Коричневый', width: 160, depth: 90, height: 75, style: 'Современный' }],
  ['Столы и стулья', 'Стулья кухонные, комплект 4 шт.', 7800, null, { material: 'Металл, текстиль', color: 'Серый', style: 'Лофт' }],
  ['Кухонные гарнитуры', 'Кухонный гарнитур 2.4 м со столешницей', 58000, null, { material: 'МДФ', color: 'Белый', width: 240 }],
  ['Офисная мебель', 'Игровое кресло DXRacer Formula', 8800, null, { brand: 'DXRacer', color: 'Чёрный' }],
  ['Офисная мебель', 'Компьютерный стол угловой 140 см', 5900, null, { material: 'ЛДСП', color: 'Коричневый', width: 140 }],
  ['Детская мебель', 'Кровать-чердак с рабочей зоной', 13500, null, { material: 'ЛДСП', color: 'Белый' }],
  ['Освещение', 'Люстра подвесная на 5 ламп', 3800, null, { material: 'Металл', color: 'Золотой' }],
  ['Зеркала и прихожие', 'Тумба под ТВ 150 см', 5200, null, { material: 'МДФ', color: 'Серый', width: 150 }],
]);
add('Товары для дома', [
  ['Посуда и кухонные принадлежности', 'Набор посуды Tefal Ingenio (13 предметов)', 4200, null, { brand: 'Tefal', material: 'Алюминий' }],
  ['Посуда и кухонные принадлежности', 'Набор кухонных ножей Tramontina (6 шт.)', 3100, N, { brand: 'Tramontina', material: 'Сталь' }],
  ['Текстиль и ковры', 'Ковёр 2×3 м с коротким ворсом', 5900, null, { material: 'Полипропилен', color: 'Бежевый' }],
  ['Текстиль и ковры', 'Постельное бельё сатин 2-спальное', 3400, N, { material: 'Сатин', color: 'Серый' }],
  ['Текстиль и ковры', 'Шторы блэкаут 2 шт. 150×270', 2200, null, { material: 'Полиэстер', color: 'Серый' }],
  ['Декор и интерьер', 'Ваза напольная керамическая 60 см', 1700, null, { material: 'Керамика', color: 'Белый' }],
  ['Хранение и организация', 'Органайзер для хранения обуви на 20 пар', 900, N, { material: 'Пластик' }],
  ['Хозяйственные товары', 'Термос Stanley Classic 1 л', 3100, null, { brand: 'Stanley', material: 'Нержавеющая сталь', color: 'Зелёный' }],
  ['Для ванной', 'Весы напольные электронные Xiaomi Mi Smart Scale 2', 1500, null, { brand: 'Xiaomi', color: 'Белый' }],
  ['Хранение и организация', 'Система хранения IKEA Trofast с контейнерами', 4800, null, { brand: 'IKEA', material: 'Сосна' }],
]);
add('Продукты питания', [
  ['Мёд и варенье', 'Мёд липовый натуральный с пасеки', 900, null, { producer: 'Фермерское', weight: 1000, shelf: '2 года', organic: true }, { unit: 'кг', qty: 40 }],
  ['Мёд и варенье', 'Варенье малиновое домашнее, банка 0.5 л', 350, null, { producer: 'Домашнее', weight: 500, shelf: '1 год', organic: true }, { unit: 'шт', qty: 24 }],
  ['Мясо и рыба', 'Пельмени домашние ручной лепки (говядина/свинина)', 560, null, { producer: 'Домашнее', weight: 1000, shelf: '3 месяца (заморозка)' }, { unit: 'кг', qty: 15 }],
  ['Молочные продукты и яйца', 'Яйца домашние куриные, 10 шт.', 160, null, { producer: 'Фермерское', shelf: '25 суток', organic: true }, { unit: 'упаковка', qty: 30 }],
  ['Молочные продукты и яйца', 'Творог фермерский 9%', 420, null, { producer: 'Фермерское', weight: 1000, shelf: '5 суток', organic: true }, { unit: 'кг', qty: 8 }],
  ['Молочные продукты и яйца', 'Сыр домашний козий', 1100, null, { producer: 'Фермерское', weight: 500, shelf: '14 суток' }, { unit: 'кг', qty: 4 }],
  ['Чай и кофе', 'Кофе в зёрнах арабика свежей обжарки', 1750, N, { producer: 'Заводское', weight: 1000, shelf: '9 месяцев' }, { unit: 'кг', qty: 12 }],
  ['Чай и кофе', 'Чай пуэр шу, блин 357 г', 1400, N, { producer: 'Заводское', weight: 357, shelf: '10 лет' }],
  ['Консервы и заготовки', 'Соленья: огурцы и помидоры, банка 1 л', 280, null, { producer: 'Домашнее', weight: 1000, shelf: '1 год' }, { unit: 'шт', qty: 18 }],
  ['Овощи и фрукты', 'Картофель семенной и столовый, мешок 25 кг', 950, null, { producer: 'Фермерское', weight: 25000, shelf: '6 месяцев' }, { unit: 'шт', qty: 10 }],
  ['Выпечка и сладости', 'Торт на заказ «Медовик» 1.5 кг', 2400, null, { producer: 'Домашнее', weight: 1500, shelf: '3 суток' }],
]);

/* ---------------- Одежда, книги, коллекции, игрушки ---------------- */
add('Одежда и обувь', [
  ['Мужская одежда', 'Куртка зимняя Columbia Omni-Heat, размер L', 8200, null, { brand: 'Columbia', size: 'L', season: 'Зима', color: 'Чёрный', material: 'Полиэстер' }],
  ['Женская одежда', 'Пуховик Zara, размер M', 4600, null, { brand: 'Zara', size: 'M', season: 'Зима', color: 'Бежевый', material: 'Полиэстер, пух' }],
  ['Мужская одежда', 'Джинсы Levi’s 501, размер 32/32', 3200, null, { brand: 'Levi’s', size: 'L', season: 'Всесезонная', color: 'Синий', material: 'Деним' }],
  ['Мужская обувь', 'Кроссовки Nike Air Max 90, размер 42', 6200, null, { brand: 'Nike', size: '42', season: 'Демисезон', color: 'Белый' }],
  ['Мужская обувь', 'Кроссовки Adidas Samba, размер 41', 5600, null, { brand: 'Adidas', size: '41', season: 'Демисезон', color: 'Чёрный' }],
  ['Мужская обувь', 'Ботинки Timberland, размер 43', 7400, null, { brand: 'Timberland', size: '43', season: 'Демисезон', color: 'Коричневый', material: 'Нубук' }],
  ['Женская одежда', 'Платье вечернее Zara, размер S', 1900, null, { brand: 'Zara', size: 'S', season: 'Лето', color: 'Красный' }],
  ['Мужская одежда', 'Пальто мужское шерстяное, размер 50', 6200, null, { size: 'XL', season: 'Демисезон', color: 'Серый', material: 'Шерсть' }],
  ['Сумки и рюкзаки', 'Сумка Michael Kors Jet Set', 7400, null, { brand: 'Michael Kors', color: 'Коричневый', material: 'Кожа' }],
  ['Сумки и рюкзаки', 'Рюкзак The North Face Borealis', 4200, null, { brand: 'The North Face', color: 'Чёрный' }],
  ['Часы и украшения', 'Часы Casio G-Shock GA-2100', 6400, null, { brand: 'Casio', color: 'Чёрный' }],
  ['Часы и украшения', 'Серебряная цепочка 925 пробы, 50 см', 3600, null, { material: 'Серебро', color: 'Серебристый' }],
  ['Детская одежда', 'Детский зимний комбинезон, рост 92', 1600, null, { brand: 'Reima', size: 'XS', season: 'Зима', color: 'Синий' }],
  ['Детская обувь', 'Детские ботинки Ricosta, размер 28', 2100, null, { brand: 'Ricosta', size: '37', season: 'Демисезон', color: 'Красный' }],
  ['Женская обувь', 'Туфли-лодочки на каблуке, размер 38', 2600, null, { size: '38', season: 'Демисезон', color: 'Бежевый' }],
]);
add('Книги', [
  ['Детские книги', 'Гарри Поттер: полный комплект 7 книг, Росмэн', 4200, null, { author: 'Дж. К. Роулинг', publisher: 'Росмэн', year: 2013, cover: 'Твёрдый', language: 'Русский' }],
  ['Художественная литература', 'Мастер и Маргарита, издание 1989 года', 1600, null, { author: 'М. А. Булгаков', publisher: 'Художественная литература', year: 1989, cover: 'Твёрдый', language: 'Русский' }],
  ['Научная и учебная', 'Чистый код. Роберт Мартин', 1200, null, { author: 'Роберт Мартин', publisher: 'Питер', year: 2019, cover: 'Мягкий', language: 'Русский' }],
  ['Художественная литература', 'Война и мир, 4 тома', 1900, null, { author: 'Л. Н. Толстой', publisher: 'Азбука', year: 2015, cover: 'Твёрдый', language: 'Русский' }],
  ['Комиксы и манга', 'Манга «Берсерк», тома 1–10', 7200, null, { author: 'Кэнтаро Миура', publisher: 'Terra Comics', year: 2021, cover: 'Мягкий', language: 'Русский' }],
  ['Редкие издания', 'Энциклопедический словарь Брокгауза и Ефрона (репринт)', 24500, null, { publisher: 'Терра', year: 1991, cover: 'Твёрдый', language: 'Русский' }],
  ['Научная и учебная', 'Сборник задач по математике Сканави', 380, null, { author: 'М. И. Сканави', year: 2012, cover: 'Мягкий', language: 'Русский' }],
  ['Журналы и газеты', 'Журналы «Мурзилка» 1980-х, 12 номеров', 900, null, { year: 1985, language: 'Русский' }],
  ['Художественная литература', 'Dune. Frank Herbert (на английском)', 900, null, { author: 'Frank Herbert', year: 2019, cover: 'Мягкий', language: 'Английский' }],
  ['Научная и учебная', 'Sapiens. Юваль Ной Харари', 650, null, { author: 'Юваль Ной Харари', publisher: 'Синдбад', year: 2019, cover: 'Мягкий', language: 'Русский' }],
]);
add('Коллекционные предметы', [
  ['Монеты', 'Набор юбилейных рублей СССР 1965–1991 (64 монеты)', 18500, null, { year: 1991, country: 'СССР', material: 'Медно-никелевый сплав', rarity: 'Нечастая', certificate: false }],
  ['Почтовые марки', 'Альбом марок СССР 1960–1980-х', 3200, null, { year: 1975, country: 'СССР', rarity: 'Обычная' }],
  ['Значки и медали', 'Набор значков «Олимпиада-80» (30 шт.)', 1800, null, { year: 1980, country: 'СССР', material: 'Металл', rarity: 'Нечастая' }],
  ['Банкноты', 'Банкноты СССР 1961 года, набор в хорошем состоянии', 1400, null, { year: 1961, country: 'СССР', rarity: 'Обычная' }],
  ['Модели и фигурки', 'Коллекция моделей Hot Wheels (20 шт.)', 4200, null, { year: 2018, country: 'США', rarity: 'Обычная' }],
  ['Модели и фигурки', 'Фигурка Funko Pop «Дарт Вейдер» в коробке', 2100, N, { year: 2020, country: 'США', rarity: 'Нечастая' }],
  ['Коллекционные карточки', 'Pokémon TCG: бустер-бокс Scarlet & Violet (запечатан)', 11500, N, { year: 2023, country: 'Япония', rarity: 'Нечастая' }],
  ['Виниловые пластинки', 'Pink Floyd — The Dark Side of the Moon (винил)', 4300, null, { year: 1973, country: 'Великобритания', rarity: 'Нечастая' }],
  ['Виниловые пластинки', 'Кино — «Группа крови» (переиздание, винил)', 3100, null, { year: 2017, country: 'Россия', rarity: 'Обычная' }],
  ['Открытки и фотографии', 'Открытки 1960-х, подборка 50 шт.', 2600, null, { year: 1965, country: 'СССР', rarity: 'Обычная' }],
]);
add('Игрушки', [
  ['Конструкторы', 'LEGO Technic 42115 Lamborghini Sián', 24500, null, { brand: 'LEGO', age: '10+ лет', pieces: 3696 }],
  ['Конструкторы', 'LEGO City «Пожарная часть»', 4300, null, { brand: 'LEGO', age: '6–10 лет', pieces: 509 }],
  ['Конструкторы', 'Магнитный конструктор Magformers 62 детали', 2600, null, { brand: 'Magformers', age: '3–6 лет', pieces: 62 }],
  ['Куклы и пупсы', 'Barbie Dreamhouse трёхэтажный домик', 6200, null, { brand: 'Mattel', age: '3–6 лет' }],
  ['Куклы и пупсы', 'Кукла Reborn «Мила», 50 см', 5100, null, { age: '10+ лет' }],
  ['Мягкие игрушки', 'Большой плюшевый медведь 100 см', 1700, null, { age: '1–3 года' }],
  ['Настольные игры', 'Монополия классическая', 1800, null, { brand: 'Hasbro', age: '6–10 лет' }],
  ['Настольные игры', 'Настольная игра «Мафия» подарочная', 650, N, { age: '10+ лет' }],
  ['Радиоуправляемые', 'Радиоуправляемая машина-внедорожник 1:10', 3100, null, { age: '6–10 лет' }],
  ['Развивающие', 'Развивающий коврик с дугами для малыша', 2100, null, { brand: 'Tiny Love', age: '0–1 год' }],
  ['Для малышей', 'Деревянная железная дорога Brio, 60 деталей', 6400, null, { brand: 'Brio', age: '3–6 лет', pieces: 60 }],
]);

/* ---------------- Спорт, сад, канцелярия ---------------- */
add('Спортивные товары', [
  ['Фитнес и тренажёры', 'Гантели наборные 2×10 кг с замками', 3100, null, { brand: 'Torneo', level: 'Любительский' }],
  ['Фитнес и тренажёры', 'Беговая дорожка Torneo Pulse', 27500, null, { brand: 'Torneo', level: 'Любительский' }],
  ['Фитнес и тренажёры', 'Велотренажёр магнитный Hasttings', 11800, null, { brand: 'Hasttings', level: 'Любительский' }],
  ['Фитнес и тренажёры', 'Штанга разборная 100 кг со стойками', 12500, null, { level: 'Продвинутый' }],
  ['Йога и пилатес', 'Коврик для йоги 6 мм + чехол', 950, N, { brand: 'Bodhi', size: '183×61' }],
  ['Зимние виды спорта', 'Горные лыжи Fischer 170 см с креплениями', 9200, null, { brand: 'Fischer', size: '170', level: 'Любительский' }],
  ['Зимние виды спорта', 'Сноуборд Burton Custom 155 с креплениями', 17800, null, { brand: 'Burton', size: '155', level: 'Продвинутый' }],
  ['Зимние виды спорта', 'Хоккейные коньки Bauer Vapor, размер 42', 6200, null, { brand: 'Bauer', size: '42', level: 'Продвинутый' }],
  ['Командные виды спорта', 'Футбольный мяч Adidas Champions League', 2800, N, { brand: 'Adidas', size: '5' }],
  ['Туризм и кемпинг', 'Палатка 4-местная двухслойная', 6800, null, { brand: 'Alexika', size: '4 места' }],
  ['Туризм и кемпинг', 'Спальный мешок до −15 °C', 3300, null, { brand: 'Norfin', size: 'L' }],
  ['Туризм и кемпинг', 'Туристический рюкзак 80 л', 5200, null, { brand: 'Deuter', size: '80 л' }],
  ['Рыбалка', 'Спиннинг Daiwa Ninja 2.4 м 5–25 г', 5900, null, { brand: 'Daiwa', level: 'Продвинутый' }],
  ['Водные виды спорта', 'Надувная лодка ПВХ Gladiator 330', 34500, null, { brand: 'Gladiator', size: '3.3 м' }],
  ['Единоборства', 'Боксёрские перчатки Everlast 12 oz', 3000, null, { brand: 'Everlast', size: '12 oz' }],
  ['Теннис и ракетки', 'Теннисная ракетка Babolat Pure Drive', 7100, null, { brand: 'Babolat', level: 'Продвинутый' }],
]);
add('Сад и огород', [
  ['Растения и саженцы', 'Саженцы яблони «Антоновка», 3 года', 550, N, { type: 'Растения' }, { unit: 'шт', qty: 30 }],
  ['Семена и луковицы', 'Семена томатов «Бычье сердце» (10 пакетиков)', 450, N, { type: 'Семена' }],
  ['Садовая техника', 'Электрический триммер Bosch ART 26', 4300, null, { brand: 'Bosch', type: 'Техника' }],
  ['Садовая техника', 'Газонокосилка электрическая Stiga 1200 Вт', 11800, null, { brand: 'Stiga', type: 'Техника' }],
  ['Теплицы и парники', 'Теплица из поликарбоната 3×6 м', 24500, N, { brand: 'Сибирская', type: 'Конструкции' }],
  ['Мангалы и барбекю', 'Мангал складной 3 мм, кованый', 2600, N, { type: 'Конструкции' }],
  ['Бассейны и водоёмы', 'Каркасный бассейн Bestway 366×122', 15800, null, { brand: 'Bestway', type: 'Конструкции' }],
  ['Садовый инвентарь', 'Лопата штыковая с черенком', 620, N, { type: 'Инвентарь' }],
  ['Садовый инвентарь', 'Секатор Fiskars профессиональный', 1900, N, { brand: 'Fiskars', type: 'Инвентарь' }],
  ['Удобрения и грунты', 'Торфогрунт универсальный, мешок 50 л', 290, N, { type: 'Удобрения' }, { unit: 'шт', qty: 60 }],
]);
add('Канцелярия', [
  ['Художественные товары', 'Маркеры Copic Sketch, набор 36 цветов', 6200, null, { brand: 'Copic' }],
  ['Тетради и бумага', 'Тетради 48 листов в клетку, 10 шт.', 320, N, { brand: 'Brauberg', pack: 10 }],
  ['Художественные товары', 'Скетчбук Canson 100 листов A4', 820, N, { brand: 'Canson' }],
  ['Художественные товары', 'Акварель «Белые ночи» 24 цвета', 900, N, { brand: 'Невская палитра' }],
  ['Ручки и карандаши', 'Перьевая ручка Parker Jotter', 2900, null, { brand: 'Parker' }],
  ['Офисные принадлежности', 'Калькулятор Casio MS-20UC', 1400, N, { brand: 'Casio' }],
  ['Школьные принадлежности', 'Школьный ранец Tiger Family', 3100, null, { brand: 'Tiger Family' }],
  ['Офисные принадлежности', 'Настольный органайзер из дерева', 720, N, {}],
]);

/* ---------------- Недвижимость, услуги ---------------- */
add('Недвижимость', [
  ['Квартиры', '1-к. квартира, 38 м², 5/9 эт., Казань', 4800000, null, { deal: 'Продажа', rooms: '1', area: 38, floor: 5, floors_total: 9, house: 'Панельный' }, { city: 'Казань' }],
  ['Квартиры', '2-к. квартира, 54 м², 8/16 эт., Москва', 11200000, null, { deal: 'Продажа', rooms: '2', area: 54, floor: 8, floors_total: 16, house: 'Монолитный' }, { city: 'Москва' }],
  ['Квартиры', 'Студия, 24 м², 3/10 эт.', 3900000, null, { deal: 'Продажа', rooms: 'Студия', area: 24, floor: 3, floors_total: 10, house: 'Монолитный' }, { city: 'Екатеринбург' }],
  ['Квартиры', '3-к. квартира, 78 м², 2/5 эт.', 7300000, null, { deal: 'Продажа', rooms: '3', area: 78, floor: 2, floors_total: 5, house: 'Кирпичный' }, { city: 'Нижний Новгород' }],
  ['Квартиры', 'Сдам 1-к. квартиру, 36 м², долгосрочно', 35000, null, { deal: 'Аренда', rooms: '1', area: 36, floor: 4, floors_total: 12, house: 'Панельный' }, { city: 'Новосибирск', ptype: 'per_unit', unit: 'день', rent: true }],
  ['Комнаты', 'Комната 14 м² в 3-к. квартире', 1250000, null, { deal: 'Продажа', rooms: '1', area: 14, floor: 2, floors_total: 5, house: 'Кирпичный' }, { city: 'Самара' }],
  ['Дома и дачи', 'Дом 120 м² на участке 8 соток', 7500000, null, { deal: 'Продажа', rooms: '4', area: 120, floors_total: 2, house: 'Блочный' }, { city: 'Подольск' }],
  ['Дома и дачи', 'Дача 6 соток с баней', 920000, null, { deal: 'Продажа', area: 48, floors_total: 1, house: 'Деревянный' }, { city: 'Воронеж' }],
  ['Земельные участки', 'Участок 8 соток (ИЖС)', 1400000, null, { deal: 'Продажа', area: 800 }, { city: 'Краснодар' }],
  ['Гаражи и машиноместа', 'Гараж 18 м² кирпичный с ямой', 620000, null, { deal: 'Продажа', area: 18 }, { city: 'Челябинск' }],
  ['Коммерческая недвижимость', 'Офис 45 м² в бизнес-центре', 9400000, null, { deal: 'Продажа', area: 45, floor: 6, floors_total: 12 }, { city: 'Санкт-Петербург' }],
  ['Посуточная аренда', 'Апартаменты у моря, посуточно', 4500, null, { deal: 'Аренда', rooms: 'Студия', area: 28, floor: 7, floors_total: 14 }, { city: 'Сочи', ptype: 'per_unit', unit: 'день' }],
]);
add('Услуги', [
  ['Ремонт и строительство', 'Ремонт квартир под ключ', 4500, null, { format: 'У клиента', experience: 9, own_tools: true }, { ptype: 'per_unit', unit: 'м²' }],
  ['Репетиторы и курсы', 'Репетитор по математике, 5–11 класс', 1500, null, { format: 'Онлайн', experience: 7 }, { ptype: 'per_unit', unit: 'час' }],
  ['Репетиторы и курсы', 'Репетитор английского языка, подготовка к IELTS', 1900, null, { format: 'Онлайн', experience: 11 }, { ptype: 'per_unit', unit: 'час' }],
  ['Грузоперевозки', 'Грузоперевозки на Газели, грузчики', 1300, null, { format: 'У клиента', experience: 6, own_tools: true }, { ptype: 'per_unit', unit: 'час' }],
  ['Мастер на час', 'Сборка мебели, навеска полок и карнизов', 1600, null, { format: 'У клиента', experience: 5, own_tools: true }, { ptype: 'per_unit', unit: 'час' }],
  ['Ремонт техники', 'Ремонт ноутбуков и компьютеров', 1200, null, { format: 'У исполнителя', experience: 8 }, { ptype: 'negotiable' }],
  ['Компьютерная помощь', 'Установка Windows, настройка и чистка ПК', 1500, null, { format: 'У клиента', experience: 6 }, {}],
  ['Фото и видео', 'Фотограф на мероприятие и семейные съёмки', 5000, null, { format: 'У клиента', experience: 7, own_tools: true }, { ptype: 'per_unit', unit: 'час' }],
  ['Уборка', 'Генеральная уборка квартир', 2800, null, { format: 'У клиента', experience: 4, own_tools: true }, {}],
  ['Красота и уход', 'Маникюр и педикюр на дому', 2200, null, { format: 'У клиента', experience: 5, own_tools: true }, {}],
  ['Репетиторы и курсы', 'Инструктор по вождению, автомат', 1800, null, { format: 'У клиента', experience: 12 }, { ptype: 'per_unit', unit: 'час' }],
  ['Грузоперевозки', 'Перевозка пианино и крупногабаритных вещей', 6500, null, { format: 'У клиента', experience: 10, own_tools: true }, {}],
  ['Ремонт и строительство', 'Электромонтажные работы, замена проводки', 900, null, { format: 'У клиента', experience: 14, own_tools: true }, { ptype: 'per_unit', unit: 'услуга' }],
]);

/* ---------------- Антиквариат, б/у, разное ---------------- */
add('Антиквариат', [
  ['Предметы быта', 'Самовар тульский, конец XIX века', 34500, G, { era: 'XIX век', material: 'Латунь', origin: 'Россия, Тула', restoration: 'Не требуется', certificate: false }],
  ['Часы и приборы', 'Каминные часы с боем, начало XX века', 27500, G, { era: 'Начало XX века', material: 'Бронза', origin: 'Германия', restoration: 'Выполнена', certificate: true }],
  ['Фарфор и стекло', 'Фарфоровая статуэтка ЛФЗ «Балерина»', 6800, G, { era: 'СССР', material: 'Фарфор', origin: 'СССР, Ленинград', restoration: 'Не требуется' }],
  ['Серебро и бронза', 'Серебряный подстаканник 875 пробы', 6100, G, { era: 'СССР', material: 'Серебро', origin: 'СССР', restoration: 'Не требуется' }],
  ['Предметы быта', 'Патефон с набором пластинок', 9200, F, { era: 'Вторая половина XX века', material: 'Дерево, металл', origin: 'СССР', restoration: 'Требуется' }],
  ['Живопись и графика', 'Картина маслом «Деревенский пейзаж», 1950-е', 17500, G, { era: 'Вторая половина XX века', material: 'Холст, масло', origin: 'СССР', restoration: 'Не требуется', certificate: false }],
  ['Мебель', 'Буфет в стиле модерн, 1930-е', 44500, F, { era: 'Начало XX века', material: 'Дуб', origin: 'Россия', restoration: 'Требуется' }],
  ['Предметы быта', 'Швейная машинка Zinger с тумбой', 11500, F, { era: 'Начало XX века', material: 'Чугун, дерево', origin: 'Германия', restoration: 'Не требуется' }],
]);
add('Б/у вещи', [
  ['Вещи для детей', 'Детская коляска 2 в 1, б/у', 7800, G, { brand: 'Tutis', kind: 'Для детей' }],
  ['Вещи для детей', 'Автокресло 9–36 кг', 3100, G, { brand: 'Britax Römer', kind: 'Для детей' }],
  ['Вещи для детей', 'Пакет детской одежды для мальчика, рост 98–104', 1200, G, { kind: 'Для детей' }],
  ['Для дома б/у', 'Мини-холодильник для офиса', 3400, F, { brand: 'Бирюса', kind: 'Техника' }],
  ['Для дома б/у', 'Микроволновая печь LG, рабочая', 1600, F, { brand: 'LG', kind: 'Техника' }],
  ['Для дома б/у', 'Электрочайник Bosch стеклянный', 450, G, { brand: 'Bosch', kind: 'Для дома' }],
  ['Одежда и обувь б/у', 'Женское демисезонное пальто, размер 46', 1800, G, { kind: 'Одежда' }],
  ['Спорт б/у', 'Роликовые коньки раздвижные 34–37', 1300, G, { kind: 'Другое' }],
]);
add('Разное', [
  ['Музыкальные инструменты', 'Акустическая гитара Yamaha F310', 9200, null, { type: 'Гитара', brand: 'Yamaha' }],
  ['Музыкальные инструменты', 'Цифровое пианино Casio CDP-S100', 29500, null, { type: 'Пианино', brand: 'Casio' }],
  ['Музыкальные инструменты', 'Скрипка 4/4 мастеровая', 12500, null, { type: 'Скрипка' }],
  ['Музыкальные инструменты', 'Синтезатор Yamaha PSR-E373', 14200, null, { type: 'Синтезатор', brand: 'Yamaha' }],
  ['Билеты', 'Два билета на концерт, партер', 6800, N, { type: 'Билеты' }],
  ['Хобби и творчество', 'Набор для вышивки крестиком «Мельница»', 890, N, { type: 'Рукоделие' }],
  ['Подарки и сувениры', 'Подарочный набор «Чай и мёд» в деревянной коробке', 1500, N, { type: 'Подарок' }],
  ['Товары для животных', 'Когтеточка-домик для кошек', 1800, null, { type: 'Для кошек' }],
  ['Товары для животных', 'Лежанка для собаки средних пород', 1500, null, { type: 'Для собак' }],
  ['Товары для животных', 'Клетка для попугая с набором аксессуаров', 2600, null, { type: 'Для птиц' }],
  ['Товары для животных', 'Аквариум 100 л с тумбой и оборудованием', 6800, G, { type: 'Для рыб' }],
  ['Прочее', 'Телескоп Sky-Watcher 130/650', 15800, G, { type: 'Оптика' }],
]);

/* ---------------- Особые типы объявлений ---------------- */
// Ищу товар
const WANTED = [
  ['Смартфоны и планшеты', 'Смартфоны', 'Ищу iPhone 12 или 13, до 30 000 ₽', 30000, 'Рассмотрю варианты с небольшими царапинами. Важно: исправная батарея, отвязанный от iCloud.'],
  ['Велосипеды', 'Детские велосипеды', 'Куплю детский велосипед на 20 дюймов', 7000, 'Для мальчика 7 лет. Желательно в хорошем состоянии, без ржавчины.'],
  ['Мебель', 'Диваны и кресла', 'Ищу недорогой диван в хорошем состоянии', 15000, 'Подойдёт прямой, раскладной, без неприятных запахов. Самовывоз.'],
  ['Разное', 'Музыкальные инструменты', 'Куплю акустическую гитару для начинающего', 8000, 'Нужна для обучения ребёнка. Рассмотрю с чехлом.'],
  ['Услуги', 'Репетиторы и курсы', 'Ищу репетитора по физике для 9 класса', 1500, 'Занятия два раза в неделю, очно или онлайн, подготовка к ОГЭ.'],
  ['Коллекционные предметы', 'Монеты', 'Куплю старые монеты и альбомы с монетами', null, 'Интересуют советские и царские монеты. Приеду за вещами, оценю на месте.'],
  ['Компьютеры и ноутбуки', 'Ноутбуки', 'Нужен ноутбук для учёбы до 25 000 ₽', 25000, 'Подойдёт б/у, главное — SSD и не менее 8 ГБ ОЗУ.'],
  ['Инструменты', 'Электроинструмент', 'Куплю болгарку и шуруповёрт', 9000, 'Рабочие, пусть и б/у. Могу забрать сегодня.'],
];
// Отдам даром
const FREE = [
  ['Мебель', 'Диваны и кресла', 'Отдам диван-книжку, самовывоз', 'Диван в рабочем состоянии, обивка потёрта. Самовывоз, поможем спустить.'],
  ['Б/у вещи', 'Вещи для детей', 'Отдам детскую одежду для девочки 3–4 года', 'Большой пакет: куртки, комбинезоны, платья. Всё чистое.'],
  ['Книги', 'Художественная литература', 'Отдам книги (около 40 штук): классика и детективы', 'Книги хорошо сохранились. Заберите всё сразу, пожалуйста.'],
  ['Разное', 'Товары для животных', 'Отдам лоток и когтеточку для кошки', 'Кошка выросла, вещи остались. Чистые, дезинфицированы.'],
  ['Сад и огород', 'Растения и саженцы', 'Отдам рассаду петунии и бархатцев', 'Лишняя рассада, около 30 горшочков. Приезжайте в выходные.'],
  ['Товары для дома', 'Хозяйственные товары', 'Отдам коробки и упаковочный материал после переезда', 'Крепкие коробки разных размеров, пупырчатая плёнка, скотч. Заберите всё.'],
  ['Мебель', 'Столы и стулья', 'Отдам письменный стол, нужен самовывоз', 'Советский письменный стол, крепкий, нужна небольшая реставрация.'],
  ['Игрушки', 'Конструкторы', 'Отдам детский конструктор (не LEGO), около 500 деталей', 'Полный набор в пластиковом контейнере, детали чистые.'],
];
// Обмен
const EXCHANGE = [
  ['Электроника', 'Игровые консоли', 'Обменяю PlayStation 4 Slim на Nintendo Switch', 'PS4 Slim 500 ГБ, два геймпада, 5 дисков. Рассматриваю Switch в любом состоянии, без доплаты или с небольшой доплатой.', 'Nintendo Switch'],
  ['Велосипеды', 'Горные', 'Обмен горного велосипеда на электросамокат', 'Велосипед Stels, 26″, 21 скорость. Обменяю на электросамокат с запасом хода от 30 км.', 'электросамокат'],
  ['Книги', 'Детские книги', 'Обмен: детские книги на настольные игры', 'Много детских книг в хорошем состоянии (30 шт.), обменяю на настольные игры для семьи.', 'настольные игры'],
  ['Смартфоны и планшеты', 'Планшеты', 'Обмен планшета Lenovo на электронную книгу', 'Рабочий планшет Lenovo, 32 ГБ. Интересует Kindle или PocketBook.', 'электронная книга'],
];
// Наборы товаров
const BUNDLES = [
  ['Одежда и обувь', 'Детская одежда', 'Набор детской одежды для мальчика 5–6 лет, 12 вещей', G, [['Куртка демисезонная', 900, 1], ['Джинсы', 400, 2], ['Футболки', 150, 4], ['Свитер', 350, 2], ['Кроссовки, размер 30', 500, 1]], 'Вещи чистые, без пятен, носились аккуратно. Можно купить весь набор или отдельные позиции.'],
  ['Инструменты', 'Ручной инструмент', 'Комплект инструментов для домашнего мастера', G, [['Набор отвёрток 12 шт.', 500, 1], ['Молоток слесарный', 350, 1], ['Пассатижи и бокорезы', 600, 1], ['Рулетка 5 м', 250, 2], ['Набор свёрл по металлу', 700, 1]], 'Всё рабочее, продаётся комплектом, но возможна продажа по отдельности.'],
  ['Книги', 'Научная и учебная', 'Библиотека программиста: 8 книг по разработке ПО', G, [['Чистый код', 1100, 1], ['Совершенный код', 1300, 1], ['Паттерны проектирования', 1200, 1], ['Рефакторинг', 1000, 1], ['Грокаем алгоритмы', 800, 1]], 'Книги в хорошем состоянии, без пометок. Отдам комплектом дешевле.'],
];

const SELLERS = [
  { username: 'demo_anton', name: 'Антон К.', city: 'Москва', bio: 'Техника и электроника. Всё проверено, чек и коробка по возможности.' },
  { username: 'demo_marina', name: 'Марина С.', city: 'Санкт-Петербург', bio: 'Одежда, книги, вещи для дома. Отправка по городу, встреча у метро.' },
  { username: 'demo_ildar', name: 'Ильдар Р.', city: 'Казань', bio: 'Автомобили и запчасти. Помогу с осмотром.' },
  { username: 'demo_olga', name: 'Ольга В.', city: 'Екатеринбург', bio: 'Мебель и товары для дома. Могу помочь с доставкой.' },
  { username: 'demo_sergey', name: 'Сергей П.', city: 'Новосибирск', bio: 'Инструменты, стройматериалы, всё для ремонта.' },
  { username: 'demo_dasha', name: 'Дарья М.', city: 'Краснодар', bio: 'Детские вещи и игрушки. Всё чистое и в хорошем состоянии.' },
  { username: 'demo_pavel', name: 'Павел Н.', city: 'Нижний Новгород', bio: 'Спорт, туризм, велосипеды.' },
  { username: 'demo_elena', name: 'Елена Т.', city: 'Самара', bio: 'Домашние продукты и сад. Свежее, с хозяйства.' },
  { username: 'demo_artem', name: 'Артём Л.', city: 'Ростов-на-Дону', bio: 'Компьютеры и комплектующие. Тестирую перед продажей.' },
  { username: 'demo_irina', name: 'Ирина Б.', city: 'Уфа', bio: 'Антиквариат и коллекционные предметы.' },
  { username: 'demo_maxim', name: 'Максим Ж.', city: 'Челябинск', bio: 'Телефоны, планшеты, умные часы.' },
  { username: 'demo_nadia', name: 'Надежда Ф.', city: 'Пермь', bio: 'Услуги и мастер-классы. Работаю по договорённости.' },
  { username: 'demo_roman', name: 'Роман Д.', city: 'Воронеж', bio: 'Недвижимость и аренда. Показ в удобное время.' },
  { username: 'demo_vika', name: 'Виктория Г.', city: 'Красноярск', bio: 'Бытовая техника, электроника, б/у вещи.' },
];

const CATEGORY_SELLERS = {
  'Смартфоны и планшеты': ['demo_maxim', 'demo_anton'], 'Компьютеры и ноутбуки': ['demo_artem', 'demo_anton'], 'Комплектующие': ['demo_artem'],
  'Бытовая техника': ['demo_vika', 'demo_olga'], 'Электроника': ['demo_anton', 'demo_vika', 'demo_maxim'], 'Автомобили': ['demo_ildar', 'demo_roman'],
  'Мотоциклы': ['demo_ildar', 'demo_pavel'], 'Велосипеды': ['demo_pavel'], 'Автозапчасти': ['demo_ildar'], 'Строительные материалы': ['demo_sergey'],
  'Инструменты': ['demo_sergey'], 'Мебель': ['demo_olga'], 'Товары для дома': ['demo_olga', 'demo_marina'], 'Продукты питания': ['demo_elena'],
  'Одежда и обувь': ['demo_marina', 'demo_dasha'], 'Книги': ['demo_marina'], 'Коллекционные предметы': ['demo_irina'], 'Игрушки': ['demo_dasha'],
  'Спортивные товары': ['demo_pavel'], 'Сад и огород': ['demo_elena', 'demo_sergey'], 'Канцелярия': ['demo_marina', 'demo_dasha'], 'Недвижимость': ['demo_roman'],
  'Услуги': ['demo_nadia', 'demo_sergey'], 'Антиквариат': ['demo_irina'], 'Б/у вещи': ['demo_vika', 'demo_dasha'], 'Разное': ['demo_nadia', 'demo_vika'],
};

const REVIEWS = {
  5: ['Всё как в описании, встретились вовремя. Рекомендую!', 'Отличный продавец, товар в идеальном состоянии.', 'Быстро договорились, без лишних вопросов. Спасибо!', 'Всё честно, товар полностью соответствует описанию.', 'Приятная сделка, продавец вежливый и пунктуальный.'],
  4: ['Хорошая сделка, небольшие царапины не были указаны, но цена устроила.', 'Всё хорошо, немного задержался с ответом.', 'Товар в порядке, продавец адекватный.'],
  3: ['В целом нормально, но состояние чуть хуже, чем на фото.'],
  2: ['Опоздал на встречу, пришлось ждать.'],
};

module.exports = { D, WANTED, FREE, EXCHANGE, BUNDLES, SELLERS, CATEGORY_SELLERS, REVIEWS, N, LN, G, F, P };
