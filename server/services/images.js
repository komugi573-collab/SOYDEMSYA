'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../config');
const { sniffImage } = require('../security');
const { bad } = require('../util');

sharp.cache({ items: 50, memory: 64 });
sharp.concurrency(2);

const dirs = {
  listing: path.join(config.uploadDir, 'listings'),
  avatar: path.join(config.uploadDir, 'avatars'),
  chat: path.join(config.uploadDir, 'chat'), // не отдаётся статикой, только через авторизованный маршрут
};
Object.values(dirs).forEach((d) => fs.mkdirSync(d, { recursive: true }));

/**
 * Проверяет сигнатуру, пересжимает в WebP (убирает EXIF/GPS и любой «мусор» внутри файла),
 * делает миниатюру и считает средний цвет для плейсхолдера.
 */
async function processImage(buffer, kind = 'listing') {
  const type = sniffImage(buffer);
  if (!type) throw bad('Допустимы только изображения JPEG, PNG, WebP или HEIC', 'bad_image');
  const id = crypto.randomBytes(16).toString('hex');
  const dir = dirs[kind] || dirs.listing;
  const isAvatar = kind === 'avatar';
  const maxSide = isAvatar ? 512 : 1600;
  let base;
  try {
    base = sharp(buffer, { limitInputPixels: 60_000_000, failOn: 'error' }).rotate();
    const meta = await base.metadata();
    if (!meta.width || !meta.height) throw new Error('empty');
    const main = await base.clone()
      .resize({ width: maxSide, height: maxSide, fit: isAvatar ? 'cover' : 'inside', withoutEnlargement: !isAvatar })
      .webp({ quality: 80, effort: 4 }).toBuffer({ resolveWithObject: true });
    const thumbSize = isAvatar ? 128 : 480;
    const thumb = await base.clone()
      .resize({ width: thumbSize, height: thumbSize, fit: isAvatar ? 'cover' : 'inside', withoutEnlargement: true })
      .webp({ quality: 70, effort: 3 }).toBuffer();
    const px = await base.clone().resize(1, 1, { fit: 'cover' }).removeAlpha().raw().toBuffer();
    const color = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const file = `${id}.webp`;
    const thumbFile = `${id}_t.webp`;
    await fs.promises.writeFile(path.join(dir, file), main.data);
    await fs.promises.writeFile(path.join(dir, thumbFile), thumb);
    const sub = kind === 'listing' ? 'listings' : kind === 'avatar' ? 'avatars' : 'chat';
    return { file: `${sub}/${file}`, thumb: `${sub}/${thumbFile}`, width: main.info.width, height: main.info.height, color };
  } catch (e) {
    if (e.status) throw e;
    throw bad('Не удалось обработать изображение. Файл повреждён или слишком большой.', 'bad_image');
  }
}

function removeFiles(...rels) {
  for (const rel of rels) {
    if (!rel) continue;
    const abs = path.join(config.uploadDir, rel);
    if (!abs.startsWith(config.uploadDir + path.sep)) continue;
    fs.promises.unlink(abs).catch(() => {});
  }
}

module.exports = { processImage, removeFiles, dirs };
