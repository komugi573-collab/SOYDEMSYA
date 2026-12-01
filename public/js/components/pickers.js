/* Выбор города и категории; шторка фильтров поиска */
import { h, icon, fmt, CONDITIONS, debounce, replace } from '../core/dom.js';
import { CAT as CATICONS } from '../core/icons.js';
import { store } from '../core/store.js';
import { api } from '../core/api.js';
import { sheet } from './sheet.js';

export async function loadCities() {
  if (store.cities.length) return store.cities;
  const r = await api.get('/cities', null, { ttl: 3600 });
  store.cities = r.cities; return store.cities;
}

const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');

/** Выбор города. Возвращает Promise<{name,region}|null|'all'>; allowAll — пункт «Вся Россия» */
export function pickCity({ current = null, allowAll = false, title = 'Город' } = {}) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const list = h('div', { class: 'list-flat' });
    const input = h('input', { class: 'input', placeholder: 'Начните вводить название города', type: 'search', autocomplete: 'off', 'aria-label': 'Поиск города' });
    const draw = async () => {
      const cities = await loadCities().catch(() => []);
      const q = norm(input.value.trim());
      let items = cities.filter((c) => !q || norm(c.name).startsWith(q) || norm(c.name).includes(` ${q}`) || (q.length > 2 && norm(c.name).includes(q)));
      if (!q) { const top = cities.slice(0, 12); items = top.concat(cities.slice(12)); }
      replace(list,
        allowAll && !q ? h('button', { class: ['menu-item', !current && 'sel'], on: { click: () => { fin('all'); s.close(); } } }, icon('globe', 22), h('span', { class: 'grow' }, 'Вся Россия'), !current ? icon('check', 20, 'check') : null) : null,
        items.slice(0, 80).map((c) => h('button', { class: ['menu-item', current === c.name && 'sel'], on: { click: () => { fin(c); s.close(); } } },
          icon('location', 22), h('span', { class: 'grow' }, c.name, h('div', { class: 's' }, c.region)), current === c.name ? icon('check', 20, 'check') : null)),
        !items.length ? h('div', { class: 'empty', style: { padding: '28px 12px' } }, h('p', null, 'Такого города нет в списке. Проверьте написание.')) : null);
    };
    input.addEventListener('input', debounce(draw, 80));
    const s = sheet({ title, onClose: () => fin(null), body: h('div', null, h('div', { class: 'input-wrap has-prefix', style: { marginBottom: '8px' } }, icon('search', 20, 'prefix-ico'), input), list) });
    draw();
  });
}

/** Выбор категории (два уровня). Возвращает Promise<{category_id, subcategory_id}|null> ; allowAll — «Все категории» */
export function pickCategory({ categoryId = null, subcategoryId = null, allowAll = false, title = 'Категория', subsOnly = false } = {}) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const body = h('div');
    const rootView = () => {
      replace(body,
        allowAll ? h('button', { class: ['menu-item', !categoryId && 'sel'], on: { click: () => { fin({ category_id: null, subcategory_id: null }); s.close(); } } }, icon('grid', 22), h('span', { class: 'grow' }, 'Все категории'), !categoryId ? icon('check', 20, 'check') : null) : null,
        store.cats.map((c) => h('button', { class: ['menu-item', categoryId === c.id && 'sel'], on: { click: () => subView(c) } },
          icon(CATICONS[c.icon] ? c.icon : 'box', 22), h('span', { class: 'grow' }, c.name, c.adult ? h('span', { class: 'tag warning', style: { marginLeft: '8px' } }, '18+') : null), icon('back', 18, 'chev rot180'))));
    };
    const subView = (c) => {
      replace(body,
        h('button', { class: 'menu-item', on: { click: rootView } }, icon('back', 22), h('span', { class: 'grow fw-5' }, c.name)),
        !subsOnly ? h('button', { class: ['menu-item', categoryId === c.id && !subcategoryId && 'sel'], on: { click: () => { fin({ category_id: c.id, subcategory_id: null }); s.close(); } } }, icon('list', 22), h('span', { class: 'grow' }, `Все в «${c.name}»`)) : null,
        c.subs.map((sub) => h('button', { class: ['menu-item', subcategoryId === sub.id && 'sel'], on: { click: () => { fin({ category_id: c.id, subcategory_id: sub.id }); s.close(); } } }, h('span', { style: { width: '22px' } }), h('span', { class: 'grow' }, sub.name), subcategoryId === sub.id ? icon('check', 20, 'check') : null)));
    };
    const s = sheet({ title, onClose: () => fin(null), body });
    const cur = categoryId && store.catById.get(categoryId);
    if (cur) subView(cur.root || cur); else rootView();
  });
}

/* ---------------- Фильтры ---------------- */
export const SORTS = [
  { id: 'relevance', label: 'По релевантности', q: true },
  { id: 'new', label: 'Сначала новые' },
  { id: 'price_asc', label: 'Сначала дешёвые' },
  { id: 'price_desc', label: 'Сначала дорогие' },
  { id: 'popular', label: 'Популярные' },
  { id: 'near', label: 'Ближе ко мне', auth: true },
];

/**
 * Шторка фильтров. state — текущие параметры (объект), возвращает Promise<state|null>.
 * Поддерживает: цена, состояние, торг, доставка, давность, рейтинг продавца, тип цены, характеристики категории (a.*).
 */
export function filtersSheet(state, { counter } = {}) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; resolve(v); };
    const st = { ...state };
    const root = store.catById.get(Number(st.category_id));
    const attrs = root ? (root.root || root).attrs.filter((a) => a.filterable) : [];
    const body = h('div', { class: 'filters' });
    const resultBtn = h('button', { class: 'btn primary grow', on: { click: () => { fin(st); s.close(); } } }, 'Показать');
    const upd = debounce(async () => {
      if (!counter) return; try { const n = await counter(st); resultBtn.textContent = n === 0 ? 'Ничего не найдено' : `Показать ${fmt.num(n)}`; } catch { /* ignore */ }
    }, 250);
    const set = (k, v) => { if (v === '' || v === undefined || v === null || v === false) delete st[k]; else st[k] = v === true ? '1' : v; upd(); };

    const group = (label, ...kids) => h('div', { class: 'f-group' }, h('div', { class: 'f-label' }, label), kids);
    const numInput = (k, ph) => h('div', { class: 'input-wrap' }, h('input', { class: 'input', inputmode: 'numeric', placeholder: ph, value: st[k] || '', 'aria-label': ph, on: { input: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); set(k, e.target.value); } } }));
    const chipSet = (opts, key, multi) => {
      const sel = new Set(String(st[key] || '').split(',').filter(Boolean));
      const wrap = h('div', { class: 'chips wrapped' });
      opts.forEach(([val, label]) => {
        const c = h('button', { class: ['chip', sel.has(val) && 'on'], type: 'button', on: { click: () => {
          if (multi) { sel.has(val) ? sel.delete(val) : sel.add(val); } else { const was = sel.has(val); sel.clear(); if (!was) sel.add(val); }
          wrap.querySelectorAll('.chip').forEach((x, i) => x.classList.toggle('on', sel.has(opts[i][0])));
          set(key, [...sel].join(','));
        } } }, label);
        wrap.appendChild(c);
      });
      return wrap;
    };
    const toggleRow = (label, key) => {
      const sw = h('button', { class: ['switch', st[key] === '1' && 'on'], role: 'switch', 'aria-checked': st[key] === '1', 'aria-label': label, on: { click: () => { const on = !sw.classList.contains('on'); sw.classList.toggle('on', on); sw.setAttribute('aria-checked', on); set(key, on); } } });
      return h('div', { class: 'between f-row' }, h('span', null, label), sw);
    };

    body.append(
      group('Цена, ₽', h('div', { class: 'row g8' }, numInput('price_min', 'от'), numInput('price_max', 'до'))),
      group('Состояние', chipSet(Object.entries(CONDITIONS), 'condition', true)),
      group('Опубликовано', chipSet([['day', 'За сутки'], ['week', 'За неделю'], ['month', 'За месяц']], 'posted', false)),
      group('Тип цены', chipSet([['fixed', 'Фиксированная'], ['negotiable', 'Договорная'], ['free', 'Даром'], ['exchange', 'Обмен']], 'price_type', false)),
      group('Рейтинг продавца', chipSet([['4', 'от 4,0'], ['4.5', 'от 4,5'], ['4.8', 'от 4,8']], 'seller_rating', false)),
      h('div', { class: 'f-group' }, toggleRow('Возможен торг', 'bargain'), toggleRow('Есть доставка', 'delivery')),
    );
    if (attrs.length) {
      body.append(h('div', { class: 'hr-label' }, `Характеристики: ${(root.root || root).name}`));
      for (const a of attrs) {
        if (a.type === 'select') body.append(group(a.label, chipSet(a.options.map((o) => [o, o]), `a.${a.key}`, false)));
        else if (a.type === 'number') body.append(group(`${a.label}${a.unit ? `, ${a.unit}` : ''}`, h('div', { class: 'row g8' }, numInput(`a.${a.key}_min`, 'от'), numInput(`a.${a.key}_max`, 'до'))));
        else if (a.type === 'bool') body.append(h('div', { class: 'f-group' }, toggleRow(a.label, `a.${a.key}`)));
      }
    } else if (!st.category_id) body.append(h('div', { class: 'alert' }, icon('info', 18), h('div', null, 'Выберите категорию, чтобы фильтровать по её характеристикам: марка, пробег, память и т. д.')));

    const s = sheet({
      title: 'Фильтры', wide: true, onClose: () => fin(null), body,
      footer: [h('button', { class: 'btn outline', on: { click: () => {
        for (const k of Object.keys(st)) if (['price_min', 'price_max', 'condition', 'posted', 'price_type', 'seller_rating', 'bargain', 'delivery'].includes(k) || k.startsWith('a.')) delete st[k];
        fin(st); s.close();
      } } }, 'Сбросить'), resultBtn],
    });
    upd();
  });
}

export const ACTIVE_FILTER_KEYS = ['price_min', 'price_max', 'condition', 'posted', 'price_type', 'seller_rating', 'bargain', 'delivery'];
export function activeFilterCount(st) {
  let n = 0; for (const k of Object.keys(st)) if (st[k] !== '' && (ACTIVE_FILTER_KEYS.includes(k) || k.startsWith('a.'))) n += (k.endsWith('_max') && st[k.replace('_max', '_min')] !== undefined) ? 0 : 1;
  return n;
}
