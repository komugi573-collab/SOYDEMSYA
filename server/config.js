'use strict';
const path = require('path');
const fs = require('fs');

// Мини-загрузчик .env (без внешних зависимостей)
(function loadEnv() {
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const root = path.join(__dirname, '..');
const dataDir = path.resolve(root, process.env.DATA_DIR || './data');

module.exports = {
  root,
  port: parseInt(process.env.PORT || '3000', 10),
  env: process.env.NODE_ENV || 'development',
  isProd: (process.env.NODE_ENV || '') === 'production',
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  trustProxy: parseInt(process.env.TRUST_PROXY || '0', 10),
  allowDemo: (process.env.ALLOW_DEMO || 'true') === 'true',
  dataDir,
  uploadDir: path.join(dataDir, 'uploads'),
  dbFile: path.join(dataDir, 'torg.db'),
  session: {
    cookie: 'torg_sid',
    ttlDays: 30,
  },
  limits: {
    photosPerListing: 10,
    photoMaxBytes: 8 * 1024 * 1024,
    chatImageMaxBytes: 6 * 1024 * 1024,
    titleMax: 120,
    descMax: 6000,
    messageMax: 2000,
    offerTtlHours: 48,
    activeListingsPerUser: 200,
  },
  adultAge: 18,
};
