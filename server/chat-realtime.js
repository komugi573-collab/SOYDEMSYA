'use strict';
// Обработчики WebSocket-событий клиента: «печатает…» и отметка прочтения.
const realtime = require('./realtime');
const chat = require('./services/chat');

realtime.on('typing', (uid, d) => {
  const id = Number(d.conv_id);
  if (!Number.isInteger(id)) return;
  let c;
  try { c = chat.convFor(uid, id); } catch { return; }
  realtime.sendToUser(chat.otherId(c, uid), 'typing', { conv_id: id, user_id: uid });
});

realtime.on('read', (uid, d) => {
  const id = Number(d.conv_id);
  if (!Number.isInteger(id)) return;
  try { chat.markRead(uid, id, Number.isInteger(Number(d.up_to)) ? Number(d.up_to) : undefined); } catch { /* не участник */ }
});
