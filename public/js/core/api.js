/* API-клиент: повторы GET, дедупликация, кэш, офлайн-режим, загрузка файлов с прогрессом */
import { bus, store } from './store.js';
import { qs, lsGet, lsSet, sleep } from './dom.js';

const cfg = window.__CONFIG__ || {};
export const API_BASE = (cfg.apiBase || localStorage.getItem('apiBase') || '').replace(/\/$/, '');
/** Режим устройства (Android-обёртка / другой origin): авторизация по Bearer-токену, а не cookie */
export const DEVICE_MODE = !!(cfg.device || window.Capacitor || API_BASE);
const TOKEN_KEY = 'torg_token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

export class ApiError extends Error {
  constructor(status, message, code, details) { super(message); this.status = status; this.code = code; this.details = details; }
  get offline() { return this.status === 0; }
}

const inflight = new Map();
const memCache = new Map();

function headers(extra) {
  const h = { Accept: 'application/json', ...(extra || {}) };
  if (DEVICE_MODE) { const t = getToken(); if (t) h.Authorization = `Bearer ${t}`; }
  return h;
}

async function parse(res) {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) { try { return await res.json(); } catch { return null; } }
  return null;
}

async function request(method, path, { body, params, retry = 0, signal, form } = {}) {
  const url = `${API_BASE}/api${path}${params ? qs(params) : ''}`;
  let attempt = 0;
  for (;;) {
    let res;
    try {
      const h = headers(body !== undefined && !form ? { 'Content-Type': 'application/json' } : null);
      res = await fetch(url, { method, headers: h, body: form ? form : body !== undefined ? JSON.stringify(body) : undefined, credentials: DEVICE_MODE ? 'omit' : 'same-origin', signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      if (attempt < retry) { attempt++; await sleep(350 * 2 ** attempt + Math.random() * 200); continue; }
      store.online = false; bus.emit('net', false);
      throw new ApiError(0, 'Нет соединения с сервером', 'offline');
    }
    if (!store.online) { store.online = true; bus.emit('net', true); }
    if (res.status >= 500 && attempt < retry) { attempt++; await sleep(350 * 2 ** attempt); continue; }
    const data = await parse(res);
    if (!res.ok) {
      const err = (data && data.error) || {};
      const e = new ApiError(res.status, err.message || (res.status === 429 ? 'Слишком много запросов. Подождите немного.' : 'Что-то пошло не так. Попробуйте ещё раз.'), err.code, err.details);
      if (res.status === 401 && err.code === 'auth_required') bus.emit('auth:expired');
      throw e;
    }
    return data;
  }
}

export const api = {
  /** GET с дедупликацией одинаковых запросов; opts.ttl — кэш в памяти (сек), opts.persist — резервная копия в localStorage для офлайна */
  async get(path, params, opts = {}) {
    const key = `${path}${params ? qs(params) : ''}`;
    if (opts.ttl) { const c = memCache.get(key); if (c && Date.now() - c.t < opts.ttl * 1000) return c.v; }
    if (inflight.has(key) && !opts.signal) return inflight.get(key);
    const p = request('GET', path, { params, retry: opts.retry ?? 2, signal: opts.signal })
      .then((v) => { if (opts.ttl) memCache.set(key, { t: Date.now(), v }); if (opts.persist) lsSet(`api:${key}`, { t: Date.now(), v }); return v; })
      .catch((e) => { if (opts.persist && e.offline) { const c = lsGet(`api:${key}`); if (c) return { ...c.v, __stale: true }; } throw e; })
      .finally(() => inflight.delete(key));
    if (!opts.signal) inflight.set(key, p);
    return p;
  },
  post: (path, body, o) => request('POST', path, { body: body === undefined ? {} : body, ...o }),
  put: (path, body, o) => request('PUT', path, { body: body === undefined ? {} : body, ...o }),
  patch: (path, body, o) => request('PATCH', path, { body, ...o }),
  del: (path, body, o) => request('DELETE', path, { body, ...o }),
  invalidate(prefix) { for (const k of memCache.keys()) if (k.startsWith(prefix)) memCache.delete(k); },
  clearCache() { memCache.clear(); },

  /** Загрузка файла с прогрессом. Возвращает Promise<json>, у промиса есть .abort() */
  upload(path, file, fields = {}, onProgress) {
    const xhr = new XMLHttpRequest();
    const promise = new Promise((resolve, reject) => {
      xhr.open('POST', `${API_BASE}/api${path}`);
      xhr.withCredentials = !DEVICE_MODE;
      const t = DEVICE_MODE ? getToken() : null; if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        let data = null; try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else { const err = (data && data.error) || {}; reject(new ApiError(xhr.status, err.message || 'Не удалось загрузить файл', err.code, err.details)); }
      };
      xhr.onerror = () => reject(new ApiError(0, 'Нет соединения с сервером', 'offline'));
      xhr.onabort = () => reject(new ApiError(-1, 'Загрузка отменена', 'aborted'));
      const fd = new FormData(); for (const k in fields) if (fields[k] !== undefined && fields[k] !== null) fd.append(k, fields[k]);
      fd.append('file', file, file.name || 'photo.jpg');
      xhr.send(fd);
    });
    promise.abort = () => xhr.abort();
    return promise;
  },
};

window.addEventListener('online', () => { store.online = true; bus.emit('net', true); });
window.addEventListener('offline', () => { store.online = false; bus.emit('net', false); });

/* ---------------- Сжатие фото на клиенте ---------------- */
export async function compressImage(file, { maxSide = 1600, quality = 0.82 } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 180 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k); const hgt = Math.round(bmp.height * k);
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = hgt;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, hgt); bmp.close && bmp.close();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
    if (blob && blob.size < file.size) return new File([blob], (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { /* браузер не умеет — отправим как есть */ }
  return file;
}
