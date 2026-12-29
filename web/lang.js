import { APP } from './config.js';
import { PRICES } from './priser.js';

// Texterna: grundspråket engelska står i html-filerna (data-t), alla språk i lang/<kod>.js. start.js har redan valt språk.
const NAMES = { sv: 'Svenska', en: 'English', de: 'Deutsch', es: 'Español', pl: 'Polski', zh: '中文', fr: 'Français', pt: 'Português', hi: 'हिन्दी', ar: 'العربية' };
const LOCALE = { sv: 'sv-SE', en: 'en-GB', pt: 'pt-BR', zh: 'zh-CN', ar: 'ar-u-nu-latn' };
const html = document.documentElement;
// Ett försök till om nätet hackar, så att sidan inte blir engelsk i onödan.
const load = (l) => import(`./lang/${l}.js`).catch(() => import(`./lang/${l}.js?igen`)).then((m) => m.default);

export let lang = html.dataset.lang;
let texts;
try { texts = await load(lang); } catch { lang = 'en'; html.dir = 'ltr'; texts = await load('en'); }

export const T = (key, v = {}) => texts[key].replace(/\{(\w+)\}/g, (_, k) => v[k]);
const loc = LOCALE[lang] || lang;
export const num = (n, d = 0) => new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const cash = (currency) => (n, d = 0) => new Intl.NumberFormat(loc, { style: 'currency', currency, currencyDisplay: currency === 'SEK' ? 'symbol' : 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
export const money = cash('SEK'); // riktiga belopp
export const [currency, prices] = PRICES[lang];
export const example = cash(currency); // exempel, i språkets valuta

html.lang = lang;
// Länkar till appen får alltid med språket (start.js i appen läser det). Länkar mellan hemsidans sidor får det när det inte är
// enhetens eget språk, så att det följer med även om webbläsaren inte sparar något.
export const withLang = (href) => {
  const u = new URL(href, location.href), here = u.origin === location.origin;
  if (here ? lang !== html.dataset.own : u.href.startsWith(APP)) u.searchParams.set('sprak', lang);
  return u.href.replace('synpunkt=', 'synpunkt');
};
for (const a of document.querySelectorAll('a[href]:not([href^="#"], [href^="mailto:"])')) a.href = withLang(a.href);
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
menu.addEventListener('change', () => { 
  const u = new URL(location.href);
  u.searchParams.delete('sprak');
  try { localStorage.setItem('web-lang', menu.value); } catch { u.searchParams.set('sprak', menu.value); } // lagringen är avstängd
  history.replaceState(null, '', u);
  location.reload();
});
html.className = '';
