/* Главная: поиск, категории, быстрые разделы, лента подборок (персональная — только на основе реальной истории) */
import { h, icon, lsGet, lsSet, rafThrottle, shuffle } from '../core/dom.js';
import { logoMark } from '../core/icons.js';
import { store, bus } from '../core/store.js';
import { api } from '../core/api.js';
import { router } from '../core/router.js';
import { listingCard } from '../components/card.js';
import { skeletonGrid, skeletonCards, sectionTitle, errorState, emptyState } from '../components/common.js';
import { pickCity } from '../components/pickers.js';
import { toastErr } from '../components/sheet.js';

export default function homeView(ctx) {
  const lm = h('span'); lm.innerHTML = logoMark(30);
  const cityName = () => store.city || (store.user && store.user.city) || lsGet('city', null);
  const cityLabel = h('span', null, cityName() || 'Вся Россия');
  const cityBtn = h('button', { class: 'city-btn', 'aria-label': 'Выбрать город', on: { click: async () => {
    const r = await pickCity({ current: cityName(), allowAll: true, title: 'Ваш город' });
    if (r === null) return;
    const name = r === 'all' ? null : r.name; store.city = name; lsSet('city', name); if (!name) store.city = ''; cityLabel.textContent = name || 'Вся Россия';
    load(true);
  } } }, icon('location', 18), cityLabel, icon('back', 14, 'rotm90'));
  const searchBtn = h('button', { class: 'search-fake', on: { click: () => router.navigate('/search?focus=1') }, 'aria-label': 'Поиск' }, icon('search', 20), h('span', null, 'Поиск объявлений'));
  const head = h('div', { class: 'home-head' }, h('div', { class: 'between' }, h('div', { class: 'home-brand' }, lm.firstChild, h('span', { class: 'name' }, 'Сойдёмся')), cityBtn), searchBtn);
  const onScroll = rafThrottle(() => head.classList.toggle('scrolled', window.scrollY > 4));
  window.addEventListener('scroll', onScroll, { passive: true });

  const cats = h('div', { class: 'cat-row', role: 'list' }, store.cats.map((c) => h('a', { class: 'cat-tile', href: `/c/${c.id}`, role: 'listitem' }, h('span', { class: 'ci' }, icon(c.icon, 28)), h('span', null, c.name))));
  const quick = h('div', { class: 'quick-row' },
    h('a', { class: 'quick', href: '/free' }, h('span', { class: 'qi' }, icon('gift', 20)), h('span', null, 'Отдам даром', h('small', null, 'Бесплатно'))),
    h('a', { class: 'quick', href: '/wanted' }, h('span', { class: 'qi' }, icon('target', 20)), h('span', null, 'Куплю', h('small', null, 'Ищут покупатели'))),
    h('a', { class: 'quick', href: '/search?price_type=exchange' }, h('span', { class: 'qi' }, icon('swap', 20)), h('span', null, 'Обмен', h('small', null, 'Без денег'))),
    h('a', { class: 'quick', href: '/search?bargain=1' }, h('span', { class: 'qi' }, icon('handshake', 20)), h('span', null, 'Торг уместен', h('small', null, 'Договоримся'))));
  const announce = h('div', { class: 'announce' });
  const feed = h('div', { class: 'feed' }, h('div', { class: 'mt16' }, skeletonGrid(6)));
  const el = h('div', { class: 'view' }, h('div', { class: 'container' }, head, cats, quick, announce, feed));

  let demoShown = false;
  async function load(force) {
    feed.replaceChildren(h('div', { class: 'mt16' }, skeletonGrid(6)));
    try {
      const city = cityName();
      const data = await api.get('/home', city ? { city } : null, { persist: true, retry: 1 });
      feed.replaceChildren();
      if (data.__stale) feed.append(h('div', { class: 'alert warning mt12' }, icon('wifi-off', 18), h('div', null, 'Показаны сохранённые данные — нет соединения.')));
      if (!data.sections.length) {
        feed.append(emptyState({ icon: 'box', title: 'Пока нет объявлений', text: city ? `В городе «${city}» ещё ничего не опубликовано. Станьте первым или выберите другой город.` : 'Опубликуйте первое объявление — это бесплатно.', action: h('a', { class: 'btn primary mt16', href: '/new' }, icon('plus', 18), 'Подать объявление') }));
      }
      if (data.personalized === false && store.user) {
        // честное сообщение: персонализации пока нет
        feed.append(h('div', { class: 'promo' }, h('div', { class: 'grow' }, h('h3', null, 'Подборка станет персональной'), h('p', null, 'Смотрите объявления и добавляйте в избранное — на основе вашей реальной истории мы подберём похожие.'))));
      }
      for (const s of data.sections) {
        const first = data.sections.indexOf(s) === 0;
        const items = s.items;
        const useScroll = ['popular', 'price_drops', 'bargain', 'free'].includes(s.key) && !first;
        feed.append(h('section', { class: 'mt16', 'data-section': s.key },
          sectionTitle(s.title, { sub: s.subtitle, action: moreLink(s.key) }),
          useScroll ? h('div', { class: 'hscroll' }, items.map((l) => listingCard(l, { mode: 'scroll' }))) : h('div', { class: 'grid' }, items.map((l) => listingCard(l)))));
        if (items.some((l) => l.is_demo)) demoShown = true;
      }
      if (demoShown) feed.append(h('div', { class: 'demo-note' }, icon('info', 18), h('div', null, 'Часть объявлений помечена «Демо» — это демонстрационные данные для знакомства с сервисом. Связаться с «демо»-продавцом нельзя.')));
      ctx.ready();
    } catch (e) { feed.replaceChildren(errorState(e, () => load(true))); ctx.ready(); }
  }
  const moreLink = (key) => {
    const q = { recent: '/search?sort=new', popular: '/search?sort=popular', price_drops: '/search?sort=new', bargain: '/search?bargain=1', free: '/free' }[key];
    return q ? h('a', { class: 'link-more', href: q }, 'Все', icon('back', 14, 'rot180')) : null;
  };
  api.get('/announcements', null, { ttl: 120 }).then((r) => {
    for (const a of r.items.slice(0, 2)) announce.append(h('div', { class: 'alert info' }, icon('megaphone', 20), h('div', null, h('b', null, a.title), a.body ? h('div', { class: 't-small' }, a.body) : null)));
  }).catch(() => {});
  load();

  const offs = [bus.on('user', () => { cityLabel.textContent = cityName() || 'Вся Россия'; load(); }), bus.on('route:same', () => {})];
  return {
    el, title: '',
    onShow({ resume }) { if (resume && Date.now() - (el.__t || 0) > 5 * 60 * 1000) load(); el.__t = Date.now(); },
    destroy() { window.removeEventListener('scroll', onScroll); offs.forEach((o) => o()); },
  };
}
