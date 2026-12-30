import { APP } from './config.js';
import { PRICES, cash, locale } from './priser.js';

// Texterna: grundspråket engelska står i html-filerna (data-t), alla språk i lang/<kod>.js. start.js har redan valt språk.
const NAMES = { sv: 'Svenska', en: 'English', de: 'Deutsch', es: 'Español', pl: 'Polski', zh: '中文', fr: 'Français', pt: 'Português', hi: 'हिन्दी', ar: 'العربية' };
const html = document.documentElement;
// Ett försök till om nätet hackar, så att sidan inte blir engelsk i onödan.
const load = (l) => import(`./lang/${l}.js`).catch(() => import(`./lang/${l}.js?igen`)).then((m) => m.default);

export let lang = html.dataset.lang;
let texts;
try { texts = await load(lang); } catch { lang = 'en'; html.dir = 'ltr'; texts = await load('en'); }

export const T = (key, v = {}) => texts[key].replace(/\{(\w+)\}/g, (_, k) => v[k]);
const loc = locale(lang);
export const num = (n, d = 0) => new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
export const money = cash(lang, 'SEK'); // riktiga belopp
export const [currency, prices] = PRICES[lang];
export const example = cash(lang, currency); // exempel, i språkets valuta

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
  for (const el of document.querySelectorAll('[data-label]')) { el.ariaLabel = T(el.dataset.label); el.title = T(el.dataset.label); }
  for (const el of document.querySelectorAll('[data-stops]')) el.textContent = T('stops', { n: el.dataset.stops });
  for (const el of document.querySelectorAll('[data-tour]')) {
    const t = texts.tours?.[el.dataset.tour]; // [namn, stad]
    if (t) [el.querySelector('b').textContent, el.querySelector('span span').textContent] = t;
  }
  for (const img of document.querySelectorAll('[data-shot]')) img.src = `img/${img.dataset.shot}-${lang}.webp`;
}
// Länkarna till appen får en pil, så att man ser att man lämnar hemsidan.
export const OUT = '<svg class="out" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L17 7M9.500 7H17v7.500"/></svg>';
for (const a of document.querySelectorAll(`a[href^="${APP}"]`)) if (!a.href.includes('integritet.html') && !a.matches('.hop a, .sign')) a.insertAdjacentHTML('beforeend', OUT);

// Knappen uppe till höger visar om man är inloggad. konto.js sätter web-in. Firebase kan ha glömt inloggningen sedan dess,
// så dess egen databas i webbläsaren kontrolleras också. Hela Firebase behöver inte hämtas för det.
const acct = document.getElementById('acct');
const signedIn = () => new Promise((done) => {
  const q = indexedDB.open('firebaseLocalStorageDb');
  q.onupgradeneeded = () => q.transaction.abort(); // finns inte: skapa den inte
  q.onerror = () => done(false);
  q.onsuccess = () => {
    try {
      const r = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys();
      r.onsuccess = () => { q.result.close(); done(r.result.some((k) => String(k).startsWith('firebase:authUser:'))); };
      r.onerror = () => { q.result.close(); done(false); };
    } catch { q.result.close(); done(false); }
  };
});
function showAccount(on) {
  acct.classList.toggle('in', on);
  acct.textContent = T(on ? 'nIn' : 'nLogin');
  if (on) acct.insertAdjacentHTML('afterbegin', '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.200-4 4.200-6 8-6s6.800 2 8 6"/></svg>');
}
async function account() {
  let was = false;
  try { was = !!localStorage.getItem('web-in'); } catch { /* lagringen är avstängd */ }
  showAccount(was);
  if (was && !await signedIn().catch(() => false)) { localStorage.removeItem('web-in'); showAccount(false); }
}
if (acct) {
  account();
  addEventListener('storage', (e) => { if (e.key === 'web-in') account(); }); // in- eller utloggad i en annan flik
  addEventListener('pageshow', (e) => { if (e.persisted) account(); }); // bakåtknappen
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
