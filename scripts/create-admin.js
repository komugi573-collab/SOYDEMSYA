'use strict';
/**
 * Создание администратора из консоли сервера. Пароль никогда не хранится в коде или клиенте.
 *   ADMIN_EMAIL=you@example.ru ADMIN_PASSWORD='...' npm run create-admin
 * либо интерактивно:  npm run create-admin
 */
const readline = require('readline');
const { db, now } = require('../server/db');
const sec = require('../server/security');
const { DEFAULT_PRIVACY } = require('../server/services/users');

function ask(q, silent = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (silent) { rl._writeToOutput = () => {}; process.stdout.write(q); }
    rl.question(silent ? '' : q, (a) => { rl.close(); if (silent) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

(async () => {
  const email = (process.env.ADMIN_EMAIL || await ask('Email администратора: ')).toLowerCase();
  const username = process.env.ADMIN_USERNAME || email.split('@')[0].replace(/[^a-z0-9_.-]/gi, '').slice(0, 24) || 'admin';
  const password = process.env.ADMIN_PASSWORD || await ask('Пароль (не короче 12 символов): ', true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('Некорректный email'); process.exit(1); }
  if (password.length < 12) { console.error('Для администратора пароль должен быть не короче 12 символов'); process.exit(1); }
  const err = sec.checkPasswordPolicy(password, email, username);
  if (err) { console.error(err); process.exit(1); }
  const hash = await sec.hashPassword(password);
  const ex = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (ex) {
    db.prepare("UPDATE users SET role = 'admin', status = 'active', password_hash = ? WHERE id = ?").run(hash, ex.id);
    console.log(`Пользователь ${email} назначен администратором, пароль обновлён.`);
  } else {
    const t = now();
    db.prepare(`INSERT INTO users(email,username,display_name,password_hash,role,birth_year,privacy,created_at,last_seen) VALUES (?,?,?,?, 'admin', 1990, ?,?,?)`)
      .run(email, username, 'Администратор', hash, JSON.stringify(DEFAULT_PRIVACY), t, t);
    console.log(`Администратор ${email} создан (логин: ${username}). Панель: /admin`);
  }
  process.exit(0);
})();
