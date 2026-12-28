// Texterna: grundspråket engelska står i html-filerna (data-t), alla språk i lang/<kod>.js. start.js har redan valt språk.
const NAMES = { sv: 'Svenska', en: 'English', de: 'Deutsch', es: 'Español', pl: 'Polski', zh: '中文', fr: 'Français', pt: 'Português', hi: 'हिन्दी', ar: 'العربية' };
const LOCALE = { sv: 'sv-SE', en: 'en-GB', pt: 'pt-BR', zh: 'zh-CN', ar: 'ar-u-nu-latn' };
const html = document.documentElement;
const load = (l) => import(`./lang/${l}.js`).then((m) => m.default);

export let lang = html.dataset.lang;
let texts;
try { texts = await load(lang); } catch { lang = 'en'; html.dir = 'ltr'; texts = await load('en'); }

export const T = (key, v = {}) => texts[key].replace(/\{(\w+)\}/g, (_, k) => v[k]);
const loc = LOCALE[lang] || lang;
export const num = (n, d = 0) => new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
export const money = (n, d = 0) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'SEK', minimumFractionDigits: d, maximumFractionDigits: d }).format(n);

html.lang = lang;
// Appen öppnas på samma språk som sidan (resolveLang i app.js).
for (const a of document.querySelectorAll('a[href^="https://bobbandeone-del.github.io/platsguiden/"]')) {
  const u = new URL(a.href);
  if (u.pathname.endsWith('/')) { u.searchParams.set('sprak', lang); a.href = u.href.replace('synpunkt=', 'synpunkt'); }
}
if (lang !== 'en') {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = T(el.dataset.t);
  for (const el of document.querySelectorAll('[data-stops]')) el.textContent = T('stops', { n: el.dataset.stops });
  for (const el of document.querySelectorAll('[data-tour]')) {
    const t = texts.tours?.[el.dataset.tour]; // [namn, stad]
    if (t) [el.querySelector('b').textContent, el.querySelector('span span').textContent] = t;
  }
  for (const img of document.querySelectorAll('[data-shot]')) img.src = `img/${img.dataset.shot}-${lang}.webp`;
}
const menu = document.getElementById('lang');
menu.setAttribute('aria-label', T('nLang'));
menu.replaceChildren(...Object.entries(NAMES).map(([code, name]) => { const o = new Option(name, code, code === lang, code === lang); o.lang = code; return o; }));
menu.addEventListener('change', () => { try { localStorage.setItem('web-lang', menu.value); } catch { /* lagringen är avstängd */ } location.reload(); });
html.className = '';
