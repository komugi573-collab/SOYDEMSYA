# Сойдёмся — маркетплейс с честным торгом

Node 22 + Express 5 + SQLite (WAL, FTS5) + WebSocket. Клиент — ES-модули без сборки (`public/`).

## Запуск
```
npm install
npm run seed            # 200+ демо-объявлений (помечены «Демо», отделены флагом is_demo)
npm run create-admin    # создать администратора
PORT=3000 npm start     # http://localhost:3000
npm test                # e2e бэкенда (142 проверки)
```
Переменные: `PORT`, `DATA_DIR` (БД и загрузки), `NODE_ENV=production`. За reverse-proxy (nginx) с HTTPS включите заголовки X-Forwarded-*.

## Структура
- `server/` — API (`routes/`), сервисы (`services/`), БД и схема (`db.js`), безопасность (`security.js`), realtime (`realtime.js`)
- `public/` — SPA: `index.html`, `js/core` (router, api, ws, theme), `js/components`, `js/views`, `css/`, PWA (`manifest`, `sw.js`)
- `scripts/` — seed, create-admin; `tests/e2e.js`

## Статус
Готово: бэкенд, клиент (все экраны). В работе: веб-панель администратора (`/api/admin/*` уже есть), Capacitor/Android, браузерная проверка всех сценариев.
