/* WebSocket: переподключение с экспоненциальной паузой, пульс, очередь «важных» событий */
import { bus, store } from './store.js';
import { API_BASE, DEVICE_MODE, getToken } from './api.js';

let ws = null; let retry = 0; let timer = null; let hb = null; let wanted = false; let lastOpen = 0;
const handlers = new Map();

export const realtime = {
  on(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, new Set()); handlers.get(ev).add(fn); return () => handlers.get(ev).delete(fn); },
  get connected() { return !!ws && ws.readyState === 1; },
  send(e, d) { if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ e, d })); } catch { /* ignore */ } } },
  start() { wanted = true; connect(); },
  stop() { wanted = false; clearTimeout(timer); clearInterval(hb); if (ws) { try { ws.close(1000); } catch { /* ignore */ } ws = null; } },
};

function url() {
  const base = API_BASE ? API_BASE.replace(/^http/, 'ws') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  return `${base}/ws${DEVICE_MODE && getToken() ? `?token=${encodeURIComponent(getToken())}` : ''}`;
}

function connect() {
  if (!wanted || !store.user) return;
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  try { ws = new WebSocket(url()); } catch { schedule(); return; }
  ws.onopen = () => {
    const reconnect = lastOpen > 0; lastOpen = Date.now(); retry = 0;
    clearInterval(hb); hb = setInterval(() => realtime.send('ping', {}), 25000);
    bus.emit('ws', { open: true, reconnect });
  };
  ws.onmessage = (m) => {
    let msg; try { msg = JSON.parse(m.data); } catch { return; }
    if (!msg || !msg.e || msg.e === 'pong') return;
    const set = handlers.get(msg.e); if (set) for (const fn of [...set]) { try { fn(msg.d); } catch (e) { console.error('ws handler', msg.e, e); } }
    bus.emit(`ws:${msg.e}`, msg.d);
  };
  ws.onclose = () => { clearInterval(hb); ws = null; bus.emit('ws', { open: false }); if (wanted) schedule(); };
  ws.onerror = () => { try { ws && ws.close(); } catch { /* ignore */ } };
}

function schedule() {
  clearTimeout(timer);
  const delay = Math.min(30000, 800 * 2 ** retry) + Math.random() * 500; retry++;
  timer = setTimeout(connect, delay);
}

/* Быстрое восстановление, когда сеть вернулась или вкладка снова видима */
window.addEventListener('online', () => { if (wanted) { retry = 0; connect(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted && !realtime.connected) { retry = 0; connect(); } });
