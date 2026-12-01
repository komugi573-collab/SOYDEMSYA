/* SVG-иконки. UI-иконки рисуются на сетке 24×24 (контур 1.8), категорийные — на сетке 140×140. */
const S = (d) => `<path d="${d}"/>`;
const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

export const UI = {
  home: S('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  heart: S('M12 20.5s-7.5-4.6-9.3-9.3A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.3 4.6c-1.8 4.7-9.3 9.3-9.3 9.3z'),
  plus: S('M12 5v14M5 12h14'), minus: S('M5 12h14'),
  chat: S('M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-4.4A8.5 8.5 0 1 1 20.5 12z'),
  user: S('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0'),
  users: S('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6'),
  search: S('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4'),
  filter: S('M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4'),
  sort: S('M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3'),
  close: S('M6 6l12 12M18 6 6 18'),
  back: S('M15 5l-7 7 7 7'), 'chev-r': S('M9 5l7 7-7 7'), 'chev-d': S('M5 9l7 7 7-7'), 'chev-u': S('M5 15l7-7 7 7'),
  check: S('M5 12.5l4.5 4.5L19 7.5'), check2: S('M2.5 12.5 7 17l8-8M10.5 15.5l1.5 1.5 9.5-9.5'),
  'check-c': C(12, 12, 9) + S('M8 12.5l3 3 5-6'),
  pin: S('M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z') + C(12, 9.5, 2.5),
  pushpin: S('M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6'),
  share: S('M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7'),
  more: C(5, 12, 1.4) + C(12, 12, 1.4) + C(19, 12, 1.4),
  'more-v': C(12, 5, 1.4) + C(12, 12, 1.4) + C(12, 19, 1.4),
  edit: S('M4 20h4L19 9l-4-4L4 16zM14 6l4 4'),
  trash: S('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6'),
  camera: S('M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z') + C(12, 13, 3.8),
  image: S('M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4') + C(9, 9.5, 1.2),
  send: S('M21 3 3 10.5l7 3 3 7zM10 13.5 21 3'),
  reply: S('M10 8 4 13l6 5M4 13h9a7 7 0 0 1 7 7'),
  archive: S('M3 5h18v4H3zM5 9v10h14V9M10 13h4'),
  block: C(12, 12, 9) + S('M5.6 5.6l12.8 12.8'),
  flag: S('M5 21V4M5 5h12l-2 4 2 4H5'),
  bell: S('M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0'),
  settings: C(12, 12, 3) + S('M19.4 13a7.5 7.5 0 0 0 0-2l2-1.5-2-3.5-2.3 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.3-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2l-2 1.5 2 3.5 2.3-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.3 1 2-3.5z'),
  moon: S('M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'),
  sun: C(12, 12, 4) + S('M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6'),
  star: S('M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z'),
  tag: S('M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z') + C(8, 8, 1.1),
  truck: S('M2 6h12v10H2zM14 9h4l3 3v4h-7') + C(6, 18, 2) + C(17, 18, 2),
  swap: S('M4 8h14l-3-3M20 16H6l3 3'),
  clock: C(12, 12, 9) + S('M12 7v5l3 2'),
  eye: S('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z') + C(12, 12, 3),
  'eye-off': S('M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.7A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2'),
  shield: S('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
  'shield-ok': S('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 5-5'),
  lock: S('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3'),
  logout: S('M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9'),
  compare: S('M4 4h6v16H4zM14 4h6v16h-6z'),
  folder: S('M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z'),
  list: S('M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01'),
  grid: S('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  chart: S('M4 20V10M10 20V4M16 20v-7M22 20H2'),
  'trend-down': S('M3 7l6 6 4-4 8 8M21 11v6h-6'), 'trend-up': S('M3 17l6-6 4 4 8-8M21 13V7h-6'),
  info: C(12, 12, 9) + S('M12 11v5M12 8h.01'),
  warning: S('M12 3.5 22 20.5H2zM12 10v5M12 17.8h.01'),
  link: S('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  copy: S('M9 9h11v11H9zM5 15V4h11'),
  gift: S('M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 7 8 3.5 10 3.5S12 7 12 7zM12 7c3 0 4-3.5 2-3.5S12 7 12 7z'),
  ruble: S('M8 20V5h5a4 4 0 0 1 0 8H8M6 16h8'),
  calendar: S('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'),
  drag: S('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'),
  zoom: S('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M8 11h6M11 8v6'),
  fire: S('M12 21c4 0 6.5-2.5 6.5-6 0-3-2-5-3-7-.5 2-2 3-3 3 0-3-1-6-4-8 0 4-3 6-3 11 0 4 2.5 7 6.5 7z'),
  sparkle: S('M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'),
  percent: S('M19 5 5 19') + C(7, 7, 2) + C(17, 17, 2),
  bookmark: S('M6 3h12v18l-6-4-6 4z'),
  headset: S('M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3zM20 19c0 1.5-1.5 2-4 2h-2'),
  mail: S('M3 6h18v12H3zM3 7l9 7 9-7'),
  phone: S('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z'),
  refresh: S('M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5'),
  'wifi-off': S('M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 3.5-2.2M12 20h.01M19 13a10 10 0 0 0-7-3M2 9.5a15 15 0 0 1 5-3'),
  receipt: S('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'),
  palette: S('M12 21a9 9 0 1 1 9-9c0 2-2 3-4 3h-2a2 2 0 0 0-1.5 3.3c.8 1 .2 2.7-1.5 2.7zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01'),
  'text-size': S('M4 19 9 6l5 13M5.8 15h6.4M15 19l3-8 3 8M16 17h4'),
  zap: S('M13 3 5 14h6l-1 7 8-11h-6z'),
  box: S('M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9'),
  rotate: S('M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5'),
  upload: S('M12 16V4M7 9l5-5 5 5M4 16v4h16v-4'),
  download: S('M12 4v12M7 11l5 5 5-5M4 20h16'),
  key: C(8, 15, 4) + S('M11 12l9-9M16 7l3 3'),
  globe: C(12, 12, 9) + S('M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18'),
  smile: C(12, 12, 9) + S('M8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01'),
  package: S('M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.3l9 4.5'),
  handshake: S('M2 11l4-4 4 1 3-2 3 2 4-1 2 4-5 6-2 1-3-2-3 3-3-1-4-5zM9 14l3 3'),
  wallet: S('M4 7a2 2 0 0 1 2-2h12v3M4 7v11a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-1zM16.5 14h.01'),
  location: S('M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z') + C(12, 9.5, 2.5),
  scan: S('M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16'),
  hammer: S('M14 4l6 6-3 3-6-6zM12 9l-8 8 3 3 8-8'),
  inbox: S('M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5'),
};

export const CAT = {
  phone: '<rect x="-34" y="-62" width="68" height="124" rx="12" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="0" cy="46" r="4" fill="currentColor"/>',
  laptop: '<rect x="-62" y="-40" width="124" height="76" rx="7" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-76 48h152" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>',
  chip: '<rect x="-36" y="-36" width="72" height="72" rx="8" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-18 -52v16M0 -52v16M18 -52v16M-18 36v16M0 36v16M18 36v16M-52 -18h16M-52 0h16M-52 18h16M36 -18h16M36 0h16M36 18h16" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  fridge: '<rect x="-34" y="-64" width="68" height="128" rx="9" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-34 -14h68M-22 -40v12M-22 6v18" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>',
  plug: '<path d="M-20 -60v32M20 -60v32M-34 -28h68v22a34 34 0 0 1-68 0zM0 28v36" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  car: '<path d="M-66 18v-22l16-30h52l22 30h30v22zM-46 18a14 14 0 1 0 28 0M26 18a14 14 0 1 0 28 0" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  moto: '<circle cx="-48" cy="22" r="22" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="48" cy="22" r="22" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-48 22l20-44h40l36 44M-8-22l-8-16h-16" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  bike: '<circle cx="-46" cy="22" r="26" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="46" cy="22" r="26" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-46 22l22-48h40l30 48M-24-26l30 48" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<circle cx="0" cy="0" r="22" fill="none" stroke="currentColor" stroke-width="8"/><path d="M0-62v20M0 42v20M-62 0h20M42 0h20M-44-44l14 14M30 30l14 14M-44 44l14-14M30-30l14-14" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>',
  bricks: '<path d="M-58-40h116v26h-116zM-58-14h58v26h-58zM0-14h58v26H0zM-58 12h116v26h-116z" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/>',
  tools: '<path d="M-48 48l60-60M-14-34a26 26 0 0 1 40 36l-12-6-10 10 6 12a26 26 0 0 1-36-40" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  sofa: '<path d="M-56 4v-34a12 12 0 0 1 12-12h88a12 12 0 0 1 12 12v34M-68 4a12 12 0 0 1 24 0v22h88V4a12 12 0 0 1 24 0v36h-136zM-52 40v14M52 40v14" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M-60 6l60-54 60 54M-42-8v56h84v-56M-12 48V16h24v32" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  food: '<path d="M-44 8a44 40 0 0 1 88 0zM-52 8h104l-8 34h-88zM-30-26l-6-18M0-34v-18M30-26l6-18" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  shirt: '<path d="M-24-50l-44 24 14 28 16-8v58h76v-58l16 8 14-28-44-24a24 18 0 0 1-48 0z" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  book: '<path d="M-56-46h44a14 14 0 0 1 12 8v86a14 14 0 0 0-12-8h-44zM56-46H12A14 14 0 0 0 0-38v86a14 14 0 0 1 12-8h44z" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  medal: '<circle cx="0" cy="12" r="30" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-20-20l-14-34h28l6 16M20-20l14-34h-28l-6 16" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  toy: '<rect x="-46" y="-6" width="92" height="52" rx="8" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-30-6v-14h20v14M10-6v-14h20v14" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  ball: '<circle cx="0" cy="0" r="46" fill="none" stroke="currentColor" stroke-width="8"/><path d="M0-46v92M-46 0h92M-32-32a46 46 0 0 1 0 64M32-32a46 46 0 0 0 0 64" fill="none" stroke="currentColor" stroke-width="6"/>',
  leaf: '<path d="M-44 44C-48-20-6-54 48-48 54 6 20 48-44 44zM-44 44L8-8" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  pencil: '<path d="M-46 46l8-30 54-54 22 22-54 54zM8-30l22 22" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
  building: '<path d="M-40 52v-100h60v100M20 52V-14h28v66M-58 52h116M-26-30h12M-26-8h12M-26 14h12M2-30h4M2-8h4M2 14h4" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  briefcase: '<rect x="-56" y="-26" width="112" height="72" rx="10" fill="none" stroke="currentColor" stroke-width="8"/><path d="M-20-26v-14h40v14M-56 8h112" fill="none" stroke="currentColor" stroke-width="8"/>',
  vase: '<path d="M-18-54h36M-14-54c0 24-34 28-34 62a48 40 0 0 0 96 0c0-34-34-38-34-62" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  recycle: '<path d="M-14-44l-30 52h22M28-4l30 52H-8M52-14L22-60h-30M-22 8L-8 34M-2-44l22 8M52 36l-8-22" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  dots: '<circle cx="-40" cy="0" r="12" fill="currentColor"/><circle cx="0" cy="0" r="12" fill="currentColor"/><circle cx="40" cy="0" r="12" fill="currentColor"/>',
  box: '<path d="M-58-30L0-60l58 30v60L0 60l-58-30zM-58-30L0 0l58-30M0 0v60" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>',
};

export const FILLED = new Set(['heart-fill', 'star-fill']);
UI.target = '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>';
UI.megaphone = '<path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>';
UI.help = '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5h.01"/>';
UI.trend = UI['trend-down'];
UI['check-all'] = UI.check2;
UI['heart-fill'] = UI.heart; UI['star-fill'] = UI.star;

const cache = new Map();
export function svgString(name, size = 22, cls = '') {
  if (CAT[name]) return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="-70 -70 140 140" aria-hidden="true">${CAT[name]}</svg>`;
  const inner = UI[name] || UI.box;
  const fill = FILLED.has(name);
  return `<svg class="ico ${cls}${fill ? ' fill' : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

/** Создаёт SVG-элемент иконки (шаблоны статичны и доверенные — пользовательских данных тут нет). */
export function icon(name, size = 22, cls = '') {
  const key = `${name}|${size}|${cls}`;
  let tpl = cache.get(key);
  if (!tpl) { tpl = document.createElement('template'); tpl.innerHTML = svgString(name, size, cls); cache.set(key, tpl); }
  return tpl.content.firstChild.cloneNode(true);
}

export function logoMark(size = 28) {
  return `<svg class="ico logo" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><defs><clipPath id="lm-c-${size}"><circle cx="12" cy="16" r="9"/></clipPath></defs><circle cx="12" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="2.6" opacity=".92"/><circle cx="20" cy="16" r="9" fill="none" stroke="var(--accent)" stroke-width="2.6"/><circle cx="20" cy="16" r="9" fill="var(--accent)" clip-path="url(#lm-c-${size})"/></svg>`;
}
