'use strict';
const fs = require('fs');
const Database = require('better-sqlite3');
const config = require('./config');

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadDir, { recursive: true });

const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = NORMAL');
db.pragma('busy_timeout = 5000');

const SCHEMA_VERSION = 1;

const schema = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar        TEXT,
  bio           TEXT NOT NULL DEFAULT '',
  city          TEXT NOT NULL DEFAULT 'Москва',
  birth_year    INTEGER,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  block_reason  TEXT,
  is_demo       INTEGER NOT NULL DEFAULT 0,
  privacy       TEXT NOT NULL DEFAULT '{"show_city":true,"show_last_seen":true,"show_phone":false,"allow_messages":true}',
  settings      TEXT NOT NULL DEFAULT '{}',
  phone         TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until  INTEGER,
  created_at    INTEGER NOT NULL,
  last_seen     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  user_agent TEXT,
  ip         TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,
  parent_id  INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  icon       TEXT NOT NULL DEFAULT 'box',
  sort       INTEGER NOT NULL DEFAULT 0,
  adult_only INTEGER NOT NULL DEFAULT 0,
  hidden     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);

CREATE TABLE IF NOT EXISTS category_attrs (
  id          INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  key         TEXT NOT NULL,
  label       TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('select','number','text','bool')),
  options     TEXT,
  unit        TEXT,
  filterable  INTEGER NOT NULL DEFAULT 1,
  required    INTEGER NOT NULL DEFAULT 0,
  sort        INTEGER NOT NULL DEFAULT 0,
  UNIQUE(category_id, key)
);

CREATE TABLE IF NOT EXISTS listings (
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id   INTEGER NOT NULL REFERENCES categories(id),
  subcategory_id INTEGER REFERENCES categories(id),
  kind          TEXT NOT NULL DEFAULT 'sell' CHECK (kind IN ('sell','wanted')),
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  price_type    TEXT NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed','negotiable','per_unit','free','exchange')),
  price         INTEGER,
  old_price     INTEGER,
  quantity      INTEGER NOT NULL DEFAULT 1,
  unit          TEXT,
  condition     TEXT CHECK (condition IN ('new','like_new','good','fair','parts') OR condition IS NULL),
  city          TEXT NOT NULL,
  region        TEXT NOT NULL DEFAULT '',
  lat           REAL,
  lng           REAL,
  delivery      INTEGER NOT NULL DEFAULT 0,
  bargain       INTEGER NOT NULL DEFAULT 0,
  pickup        TEXT NOT NULL DEFAULT 'meeting' CHECK (pickup IN ('meeting','pickup','courier','post')),
  exchange_for  TEXT,
  attrs         TEXT NOT NULL DEFAULT '{}',
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','moderation','active','reserved','sold','archived','rejected','removed')),
  moderation_note TEXT,
  views         INTEGER NOT NULL DEFAULT 0,
  favs          INTEGER NOT NULL DEFAULT 0,
  is_demo       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  published_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_listings_status_pub ON listings(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_cat ON listings(category_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_sub ON listings(subcategory_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_user ON listings(user_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_city ON listings(city, status);

CREATE TABLE IF NOT EXISTS listing_photos (
  id         INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  file       TEXT NOT NULL,
  thumb      TEXT NOT NULL,
  width      INTEGER,
  height     INTEGER,
  color      TEXT,
  sort       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_photos_listing ON listing_photos(listing_id, sort);

-- Загрузки, ещё не привязанные к объявлению (чтобы проверять владельца файла)
CREATE TABLE IF NOT EXISTS uploads (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file       TEXT NOT NULL UNIQUE,
  thumb      TEXT NOT NULL,
  width      INTEGER,
  height     INTEGER,
  color      TEXT,
  purpose    TEXT NOT NULL DEFAULT 'listing',
  created_at INTEGER NOT NULL
);

-- Черновики объявлений (автосохранение): данные формы хранятся как JSON до публикации
CREATE TABLE IF NOT EXISTS drafts (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER REFERENCES listings(id) ON DELETE CASCADE,
  data       TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drafts_user ON drafts(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS listing_items (
  id         INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  price      INTEGER,
  quantity   INTEGER NOT NULL DEFAULT 1,
  sort       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS price_history (
  id         INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  price      INTEGER NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_price_history ON price_history(listing_id, at);

CREATE TABLE IF NOT EXISTS view_log (
  id         INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  viewer_key TEXT NOT NULL,
  day        INTEGER NOT NULL,
  at         INTEGER NOT NULL,
  UNIQUE(listing_id, viewer_key, day)
);
CREATE INDEX IF NOT EXISTS idx_view_log_user ON view_log(user_id, at DESC);
CREATE INDEX IF NOT EXISTS idx_view_log_listing ON view_log(listing_id, day);

CREATE TABLE IF NOT EXISTS search_history (
  id      INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query   TEXT NOT NULL,
  at      INTEGER NOT NULL,
  UNIQUE(user_id, query)
);

CREATE TABLE IF NOT EXISTS search_log (
  id    INTEGER PRIMARY KEY,
  query TEXT NOT NULL,
  at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_search_log_at ON search_log(at);

CREATE TABLE IF NOT EXISTS saved_searches (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  params     TEXT NOT NULL,
  notify     INTEGER NOT NULL DEFAULT 1,
  last_seen_id INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fav_folders (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  folder_id  INTEGER REFERENCES fav_folders(id) ON DELETE SET NULL,
  price_at_save INTEGER,
  status_at_save TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX IF NOT EXISTS idx_fav_listing ON favorites(listing_id);

CREATE TABLE IF NOT EXISTS collections (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_public  INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS collection_items (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  listing_id    INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  added_at      INTEGER NOT NULL,
  PRIMARY KEY (collection_id, listing_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (follower_id, seller_id)
);

CREATE TABLE IF NOT EXISTS blocks (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id              INTEGER PRIMARY KEY,
  listing_id      INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      INTEGER NOT NULL,
  last_message_at INTEGER NOT NULL,
  buyer_archived  INTEGER NOT NULL DEFAULT 0,
  seller_archived INTEGER NOT NULL DEFAULT 0,
  buyer_pinned    INTEGER NOT NULL DEFAULT 0,
  seller_pinned   INTEGER NOT NULL DEFAULT 0,
  buyer_read_id   INTEGER NOT NULL DEFAULT 0,
  seller_read_id  INTEGER NOT NULL DEFAULT 0,
  UNIQUE(listing_id, buyer_id)
);
CREATE INDEX IF NOT EXISTS idx_conv_buyer ON conversations(buyer_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conv_seller ON conversations(seller_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY,
  conv_id    INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  type       TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text','image','offer','system')),
  body       TEXT NOT NULL DEFAULT '',
  image      TEXT,
  image_thumb TEXT,
  reply_to   INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  offer_id   INTEGER,
  edited_at  INTEGER,
  deleted_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conv_id, id);

CREATE TABLE IF NOT EXISTS offers (
  id           INTEGER PRIMARY KEY,
  conv_id      INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  listing_id   INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  from_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','countered','cancelled','expired')),
  prev_offer_id INTEGER REFERENCES offers(id) ON DELETE SET NULL,
  expires_at   INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  resolved_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_offers_conv ON offers(conv_id, id);

CREATE TABLE IF NOT EXISTS deals (
  id              INTEGER PRIMARY KEY,
  conv_id         INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
  listing_id      INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_price  INTEGER,
  agreed_price    INTEGER,
  status          TEXT NOT NULL DEFAULT 'agreed' CHECK (status IN ('agreed','reserved','completed','cancelled')),
  buyer_confirmed INTEGER NOT NULL DEFAULT 0,
  seller_confirmed INTEGER NOT NULL DEFAULT 0,
  cancel_reason   TEXT,
  cancelled_by    INTEGER,
  created_at      INTEGER NOT NULL,
  reserved_at     INTEGER,
  completed_at    INTEGER,
  cancelled_at    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_deals_buyer ON deals(buyer_id, status);
CREATE INDEX IF NOT EXISTS idx_deals_seller ON deals(seller_id, status);
CREATE INDEX IF NOT EXISTS idx_deals_listing ON deals(listing_id, status);

CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY,
  deal_id    INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('seller','buyer')),
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text       TEXT NOT NULL DEFAULT '',
  reply      TEXT,
  reply_at   INTEGER,
  hidden     INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE(deal_id, author_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_target ON reviews(target_id, role);

CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('listing','user','message','review','conversation')),
  target_id   INTEGER NOT NULL,
  reason      TEXT NOT NULL,
  details     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolution  TEXT,
  resolved_by INTEGER REFERENCES users(id),
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER,
  UNIQUE(reporter_id, target_type, target_id)
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  data       TEXT NOT NULL DEFAULT '{}',
  read       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read, id DESC);

CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id    INTEGER REFERENCES deals(id) ON DELETE SET NULL,
  subject    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id         INTEGER PRIMARY KEY,
  ticket_id  INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_staff   INTEGER NOT NULL DEFAULT 0,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_log (
  id         INTEGER PRIMARY KEY,
  admin_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  target_type TEXT,
  target_id  INTEGER,
  details    TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_log_at ON admin_log(created_at DESC);

CREATE VIRTUAL TABLE IF NOT EXISTS listings_fts USING fts5(
  title, description, attrs, tokenize = 'trigram'
);
`;

function migrate() {
  db.exec(schema);
  const row = db.prepare("SELECT value FROM meta WHERE key='schema_version'").get();
  if (!row) db.prepare("INSERT INTO meta(key,value) VALUES('schema_version', ?)").run(String(SCHEMA_VERSION));
}
migrate();

const now = () => Math.floor(Date.now() / 1000);

/** Синхронизация полнотекстового индекса для одного объявления */
function ftsIndex(listingId) {
  const l = db.prepare('SELECT id, title, description, attrs, status FROM listings WHERE id = ?').get(listingId);
  db.prepare('DELETE FROM listings_fts WHERE rowid = ?').run(listingId);
  if (!l) return;
  let attrText = '';
  try { attrText = Object.values(JSON.parse(l.attrs || '{}')).join(' '); } catch { /* ignore */ }
  db.prepare('INSERT INTO listings_fts(rowid, title, description, attrs) VALUES (?,?,?,?)')
    .run(l.id, l.title, l.description, attrText);
}

function tx(fn) { return db.transaction(fn); }

module.exports = { db, now, ftsIndex, tx };
