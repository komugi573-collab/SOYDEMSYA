/* Ранняя установка темы — до отрисовки, чтобы не было вспышки. Без inline-скриптов (CSP). */
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('settings') || '{}');
    var t = s.theme || 'dark';
    if (t === 'system') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    var r = document.documentElement;
    r.setAttribute('data-theme', t);
    if (s.text_size) r.setAttribute('data-text', s.text_size);
    var m = { dark: '#0a0d13', amoled: '#000000', light: '#f2f4f8', graphite: '#16171a', ocean: '#06121e', emerald: '#07130e', violet: '#0f0b1d' };
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta && m[t]) meta.setAttribute('content', m[t]);
  } catch (e) { /* ignore */ }
})();
