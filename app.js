// Storiway – berättar om platsen där du är.
// Allt körs i webbläsaren och använder bara öppna, gratis källor:
//   OpenStreetMap Nominatim (adress / vilken ort du är i), Overpass (sevärdheter, närmaste ort),
//   Wikipedia (texter, artiklar i närheten) och Wikidata (befolkning, historiska händelser).

import * as cloud from './cloud.js?v=29';
import { QUIZ_BANK, QUIZ_THEMES } from './quizbank.js?v=1';
import * as tours from './tours.js?v=62';
import { initOwnQuiz, ownQuizCard, openOwnQuiz } from './own-quiz.js?v=5';
import { initGames, gamesCard, gamesFromLink, gamesAccount, guideGames, openGame, loadGameShop, parkGame, parkedCard, mountGames, gamesTap, gamesBusy } from './games.js?v=24';
import * as i18n from './i18n.js?v=94';
import { NEAR, NEAR_FIRST, NEAR_MORE, nearKind, openAt, LESS } from './near.js?v=1';
import { landCard, renderLand, land, initLand, toggleDone, retryLand, speakableLand, LAND_RE } from './land.js?v=6';
import * as places from './places.js?v=5';
import { PARTNERS, partnerOn, partnerUrl } from './partners.js?v=4';
import { icon, iconChip, kindIcon, tile, endBtn } from './icons.js?v=3';
import { shortList, shortText, shortChips, resetLists, fold, reveal } from './lists.js?v=3';
import { weatherUrl, readForecast, conditions, fitsWeather, weatherScore, isIndoor, INDOOR_KINDS, indoorQuery, indoorKind, tagIndoor, SWIM_HALLS, weatherNotes } from './weather.js?v=2';
import { costOf, withinCost, costNotes, COST_LEVELS, inMoney, toSek } from './cost.js?v=2';
import { FUN_THEMES, FUN_WORDS, funKind, funMin, isFun, kindByName, notForKids, shouldBook, funQuery, funIcon } from './fun.js?v=1';
import { cash, currency } from './priser.js?v=1';
import { initGoda, godaCard, renderGoda, godaClick } from './goda.js?v=1';
import { gate, askLogin, initLogin, loginChanged, loginDone } from './login.js?v=3';
import { initTesta, testChanged, testForm, testSpent } from './testa.js?v=2';
import { makePlayer } from './player.js?v=1';
import { initCount, countAnswer, setCount, used } from './rakna.js?v=2';
// Talspråk för röst och taligenkänning.
const L = () => i18n.LANGS[state.lang] || i18n.LANGS.sv;
const aiLang = () => L().ai;
// Turer kan läsas upp på ett annat språk än appens (se speakIn).
let speechOverride = '';
const SL = () => i18n.LANGS[speechOverride] || L();
const speechLang = () => SL().speech;
const ttsLang = () => SL().tts || SL().speech;
const voiceLang = (name) => (name.match(/^[a-z]{2,3}-[A-Z]{2}/) || [''])[0]; // "cmn-CN-Chirp3-HD-Aoede" → "cmn-CN"
const dateLang = () => (state.lang === 'ar' ? 'ar-u-nu-latn' : speechLang());
// Etiketter i Wikidata: valt språk först, sedan engelska.
const wdLangs = () => [...(L().wikidata || [state.lang]), 'en', 'mul'].filter((x, i, a) => a.indexOf(x) === i);
const wdText = (o) => { for (const l of wdLangs()) if (o?.[l]?.value) return o[l].value; };

const $ = (sel) => document.querySelector(sel);

const state = {
  lat: null, lon: null,
  lang: 'sv',            // innehållsspråk för Wikipedia
  place: null,           // resultat från Nominatim
  settlement: null,      // { name, type, wikidata, wikipedia }
  admin: [],             // ["Stockholms kommun", "Stockholms län", "Sverige"]
  nearestTowns: [],      // [{name, type, dist}]
  cityEntity: null,      // Wikidata-fakta om orten
  cityArticle: null,     // { title, lang, url, intro, sections: {rubrik: text} }
  nearby: [],            // Wikipedia-artiklar i närheten
  sights: [],            // OSM-sevärdheter
  events: null,          // Wikidata-händelser (laddas när man öppnar fliken)
  topic: 'oversikt',
  loading: false,
};

const ICON = {
  pin: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  landmark: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2.5 10h19L12 3z"/></svg>',
  eye: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  food: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.2 1.2-3.5 3.8-3.5 7v3H17"/></svg>',
  chat: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.7A8 8 0 1 1 21 12z"/></svg>',
  gear: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  speaker: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  search: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  mic: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  send: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

// ---------- Hjälpare ----------

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeUrl(u) {
  return typeof u === 'string' && u.startsWith('https://') ? u : '';
}
function wikiUrl(lang, title) {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}
function distKm(lat1, lon1, lat2, lon2) {
  const R = 6371, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
// Okänt avstånd ger tom text. null räknas annars som 0 och blev "0 m".
function fmtDist(km) {
  if (km == null || !Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000 / 10) * 10} m`;
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`;
}
function fmtNum(n) { return Number(n).toLocaleString('sv-SE'); } // mönstren i i18n.js räknar med mellanslag

// Snabbare svar: uppslag i Wikipedia, Wikidata och Nominatim sparas i telefonen en vecka,
// så att samma fråga inte behöver gå över ett dåligt mobilnät igen.
const API_CACHE = 'platsguiden-api-v1';
const API_TTL = 7 * 24 * 3600 * 1000;
const CACHEABLE = /^https:\/\/([a-z-]+\.wikipedia\.org|commons\.wikimedia\.org|www\.wikidata\.org|query\.wikidata\.org|nominatim\.openstreetmap\.org)\//;
async function cacheGet(key, ttl = API_TTL) {
  try {
    const hit = await (await caches.open(API_CACHE)).match(key);
    if (!hit || Date.now() - Number(hit.headers.get('x-saved') || 0) > ttl) return undefined;
    return await hit.json();
  } catch { return undefined; }
}
async function cachePut(key, data) {
  try { await (await caches.open(API_CACHE)).put(key, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'x-saved': String(Date.now()) } })); } catch { /* fullt eller ej stöd */ }
}
// Wikipedia svarar ibland "för mycket att göra" med status 200. Det är ett fel och får inte sparas som ett tomt svar.
const busyAnswer = (d) => /busy|ratelimit|maxlag|readonly|internal_api_error|timeout/i.test(d?.error?.code || '');
// Texten från webbläsaren eller servern ("Failed to fetch", "HTTP 429") säger inget för den som reser. Egna texter visas som de är.
function plainError(e, other = 'Något gick fel.') {
  if (!e?.message) return other;
  return e.name !== 'Error' || /^(HTTP \d|Wiki: |timeout)/.test(e.message) ? 'Sökningen misslyckades. Kontrollera nätverket.' : e.message;
}
async function getJSON(url, opts = {}, timeoutMs = 20000) {
  const cacheable = 'caches' in window && !opts.method && CACHEABLE.test(url);
  if (cacheable) { const hit = await cacheGet(url); if (hit !== undefined && !busyAnswer(hit)) return hit; }
  const data = await fetchJSON(url, opts, timeoutMs);
  if (busyAnswer(data)) throw new Error(`Wiki: ${data.error.code}`);
  if (cacheable) cachePut(url, data);
  return data;
}
async function fetchJSON(url, opts, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// Nominatim tillåter max ~1 anrop/sekund; vi köar anropen.
let nominatimQueue = Promise.resolve();
function nominatim(path) {
  const run = async () => {
    // Språket ligger i adressen, så att sparade svar inte blandas ihop när man byter språk.
    const res = await getJSON(`https://nominatim.openstreetmap.org/${path}&accept-language=${(L().wikidata || [state.lang]).join(',')},en`);
    await new Promise((r) => setTimeout(r, 1100));
    return res;
  };
  const p = nominatimQueue.then(run, run);
  nominatimQueue = p.catch(() => {});
  return p;
}

// Overpass-servrarna är ibland överbelastade; prova flera och försök igen en gång efter en kort paus.
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
async function overpass(query, timeoutMs = 15000, rounds = 2) {
  const key = `https://cache.platsguiden/overpass?q=${encodeURIComponent(query)}`;
  const hit = 'caches' in window ? await cacheGet(key, 3 * 24 * 3600 * 1000) : undefined;
  if (hit !== undefined) return hit;
  const res = await overpassNet(query, timeoutMs, rounds);
  if ('caches' in window) cachePut(key, res);
  return res;
}
async function overpassNet(query, timeoutMs, rounds) {
  let lastErr;
  for (let round = 0; round < rounds; round++) {
    if (round) await new Promise((r) => setTimeout(r, 4000));
    for (const url of OVERPASS) {
      try {
        // Felsvar kommer ibland som HTML med status 200; getJSON kastar då vid tolkningen.
        return await getJSON(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, timeoutMs);
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr;
}

function wikiApi(lang, params) {
  // Kinesiska Wikipedia blandar tecken; variant ger förenklad skrift.
  const q = new URLSearchParams({ format: 'json', origin: '*', formatversion: '2', ...(lang === 'zh' ? { variant: 'zh-cn' } : {}), ...params });
  return getJSON(`https://${lang}.wikipedia.org/w/api.php?${q}`);
}

// ---------- Skärmhöjd ----------
// Installerad på Android kan Chrome ange en höjd som är större än det som syns (adressfältets höjd räknas med),
// och då hamnar menyn bakom telefonens knappar. CSS utgår från 100svh; är det ändå för högt gäller den uppmätta höjden.
function fitHeight() {
  const root = document.documentElement, vv = window.visualViewport;
  if (!vv || vv.scale > 1.01) return;
  if (document.activeElement?.matches('input, textarea, select')) return; // tangentbordet är uppe
  root.style.removeProperty('--app-h');
  const app = document.querySelector('.app');
  const seen = Math.min(vv.height, window.innerHeight);
  if (seen > 200 && app.offsetHeight > seen + 1) root.style.setProperty('--app-h', `${Math.floor(seen)}px`);
}
window.visualViewport?.addEventListener('resize', fitHeight);
window.addEventListener('resize', fitHeight);
window.addEventListener('pageshow', fitHeight);
document.addEventListener('focusout', () => setTimeout(fitHeight, 300));
document.addEventListener('visibilitychange', () => { if (!document.hidden) fitHeight(); });
fitHeight();

// ---------- Position ----------

const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function getPosition(maxAge = 60000) {
  const once = (opts) => new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), reject, opts));
  if (!('geolocation' in navigator)) return Promise.reject(new Error('Din webbläsare stöder inte positionering.'));
  // Exakt position först; går det inte (t.ex. inomhus på iPhone) räcker en ungefärlig.
  return once({ enableHighAccuracy: true, timeout: 12000, maximumAge: maxAge })
    .catch((e) => (e.code === 1 ? Promise.reject(e) : once({ enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 })))
    .catch((e) => {
      if (e.code !== 1) throw new Error('Kunde inte hitta din position.');
      throw new Error(IOS
        ? 'Appen får inte se din position. På iPhone: öppna Inställningar › Integritet och säkerhet › Platstjänster, slå på Platstjänster och välj Safari-webbplatser › Medan appen används. Ladda sedan om sidan och tryck Tillåt.'
        : 'Du har inte gett appen tillåtelse att se din position.');
    });
}

// ---------- Datainhämtning ----------

// Hela platsen sparas också som en ögonblicksbild per ruta på ungefär en kilometer.
// Kommer man tillbaka visas och läses den upp direkt, utan att vänta på nätet.
const SNAP_FIELDS = ['place', 'settlement', 'admin', 'nearestTowns', 'cityEntity', 'cityArticle', 'nearby', 'spots', 'wide', 'spotsAt', 'sights', 'events', 'happenings', 'oldPhotos'];
const snapKey = (lat, lon) => `https://cache.platsguiden/snap6/${state.lang}/${lat.toFixed(2)}/${lon.toFixed(2)}`;
function saveSnap(lat, lon) {
  if (!('caches' in window) || state.lat !== lat || state.lon !== lon) return;
  if (!state.settlement || !(state.cityArticle || state.nearby.length)) return; // spara inte en misslyckad hämtning
  const snap = { at: Date.now(), lat, lon };
  SNAP_FIELDS.forEach((f) => { snap[f] = state[f] === undefined ? null : state[f]; });
  cachePut(snapKey(lat, lon), snap);
}
async function loadSnap(lat, lon) {
  if (!('caches' in window)) return null;
  const snap = await cacheGet(snapKey(lat, lon), 3 * 24 * 3600 * 1000);
  if (!snap || distKm(lat, lon, snap.lat, snap.lon) > 1.5) return null;
  return snap;
}
// Räknar om avstånden från där du är nu och lägger det närmaste först.
function refreshDistances(lat, lon) {
  for (const list of [state.spots, state.wide, state.sights, state.nearby, state.nearestTowns]) {
    (list || []).forEach((x) => { if (x.lat != null && x.lon != null) x.dist = distKm(lat, lon, x.lat, x.lon); });
    list?.sort?.((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
  }
  if (state.spots?.length) state.sights = pickSights();
}
function useSnap(snap, lat, lon) {
  SNAP_FIELDS.forEach((f) => { state[f] = snap[f]; });
  refreshDistances(lat, lon);
  state.corePromise = Promise.resolve();
  state.sightsPromise = Promise.resolve();
  state.loading = false;
  state.fromSnap = true;
}

// Ökar för varje ny plats. Svar som hör till en tidigare plats kastas, så att fakta om två orter aldrig blandas.
let placeRun = 0;
async function loadPlace(lat, lon) {
  const run = ++placeRun, stale = () => run !== placeRun;
  state.lat = lat; state.lon = lon;
  Object.assign(state, { place: null, settlement: null, admin: [], nearestTowns: [], cityEntity: null, cityArticle: null, nearby: [], spots: [], wide: [], spotsAt: null, sights: [], events: null, eventsFailed: false, sightsFailed: false, sightsBusy: false, corePromise: null, sightsPromise: null, fact: undefined, fromSnap: false });
  const snap = await loadSnap(lat, lon);
  if (stale()) return;
  if (snap && state.lat === lat && state.lon === lon) {
    useSnap(snap, lat, lon);
    state.loadedAt = Date.now();
    recordVisit();
    collectArea();
    collectNearby(lat, lon);
    setStatus('');
    render();
    // Bilden kan vara tagen en bit bort. Då hämtas det som ligger närmast på nytt.
    if (!state.spotsAt || distKm(lat, lon, state.spotsAt.lat, state.spotsAt.lon) > 0.4) state.sightsPromise = loadSights().then(() => saveSnap(lat, lon)).catch(() => {});
    else describeNear(lat, lon);
    loadHappenings().then(() => saveSnap(lat, lon)).catch((e) => console.warn('Evenemang', e)); // datum och avstånd kan ha ändrats
    if (state.oldPhotos == null) loadPhotosFor(lat, lon);
    if (state.events == null) fetchEvents(lat, lon);
    return;
  }
  state.loading = true;
  state.loadedAt = Date.now();
  setStatus('Tar reda på var du är…');
  render();

  // 1. Adress och ort
  try {
    const place = await nominatim(`reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&namedetails=1&extratags=1`);
    if (stale()) return;
    state.place = place;
    const a = place.address || {};
    // I storstäder saknar adressen ibland "city" i ytterområden; då är stadsdelen den bästa ortsangivelsen.
    const district = !(a.city || a.town || a.village || a.hamlet) && (a.suburb || a.quarter || a.city_district);
    const sName = a.city || a.town || a.village || a.hamlet || district || a.municipality;
    const sType = a.city ? 'stad' : a.town ? 'ort' : a.village ? 'by' : a.hamlet ? 'liten by' : district ? 'stadsdel' : a.municipality ? 'kommun' : null;
    if (sName) state.settlement = { name: sName, type: sType };
    state.admin = [a.municipality && a.municipality !== sName ? a.municipality : null, a.county, a.state, a.country].filter(Boolean);
    // Ortens eget OSM-objekt (för Wikidata-id)
    const cityLevel = await nominatim(`reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=${a.city ? 10 : a.town || a.village ? 12 : district ? 14 : 10}&extratags=1&namedetails=1`);
    if (stale()) return;
    const tags = cityLevel.extratags || {};
    const sameName = !sName || (cityLevel.name || '').toLowerCase() === sName.toLowerCase() || Object.values(cityLevel.namedetails || {}).some((n) => n.toLowerCase() === sName.toLowerCase());
    if (!sameName) { delete tags.wikidata; delete tags.wikipedia; }
    if (state.settlement) {
      state.settlement.wikidata = tags.wikidata || null;
      state.settlement.wikipedia = tags.wikipedia || null;
    } else {
      state.settlement = { name: cityLevel.name, type: 'område', wikidata: tags.wikidata, wikipedia: tags.wikipedia };
    }
    // Ortens namn på alla språk (Göteborg, Gothenburg). Används för att känna igen bilder från orten.
    if (sameName) state.settlement.names = [...new Set(Object.entries(cityLevel.namedetails || {}).filter(([k]) => /name(:|$)/.test(k)).map(([, n]) => n))];
  } catch (e) {
    console.warn('Nominatim', e);
  }
  if (stale()) return;
  recordVisit();
  setStatus('');
  render();

  // 2. Resten parallellt. Text om orten och artiklar i närheten behövs först för uppläsningen.
  state.sightsPromise = Promise.allSettled([loadSights(), loadNearestTowns()]);
  loadHappenings().catch((e) => console.warn('Evenemang', e));
  loadPhotosFor(lat, lon);
  state.loadingCore = true;
  state.corePromise = Promise.allSettled([loadCity(), loadNearby()]);
  await state.corePromise;
  if (stale()) return;
  state.loadingCore = false;
  if (state.lat === lat) { collectArea(); collectNearby(lat, lon); }
  render();
  await state.sightsPromise;
  if (stale()) return;
  state.loading = false;
  render();
  // Historiska händelser tar längre tid; hämtas i bakgrunden.
  saveSnap(lat, lon);
  collectArea();
  collectNearby(lat, lon);
  if (state.events === null) fetchEvents(lat, lon);
}
// Svarar inte tjänsten förblir listan tom på svar (null), så att den hämtas på nytt nästa gång i stället för att sparas som "inget har hänt här".
function fetchEvents(lat, lon) {
  const run = placeRun;
  state.events = undefined; state.eventsFailed = false;
  loadEvents().catch(() => { if (run === placeRun) { state.events = null; state.eventsFailed = true; } }).finally(() => { if (run !== placeRun) return; saveSnap(lat, lon); render(); });
}

async function loadNearestTowns() {
  const run = placeRun;
  const q = `[out:json][timeout:20];node(around:40000,${state.lat},${state.lon})[place~"^(city|town)$"][name];out 200;`; // inte "out tags", då saknas koordinaterna
  const res = await overpass(q);
  if (run !== placeRun) return;
  state.nearestTowns = (res.elements || [])
    .map((el) => ({ name: el.tags[`name:${state.lang}`] || el.tags.name, type: el.tags.place, lat: el.lat, lon: el.lon, dist: distKm(state.lat, state.lon, el.lat, el.lon), population: el.tags.population }))
    .filter((t) => Number.isFinite(t.dist) && t.name !== state.settlement?.name)
    .sort((a, b) => a.dist - b.dist);
  render();
}

// Flera orter i OpenStreetMap pekar på ett distrikt i Wikidata, som är den gamla församlingen och bara en del av orten (Huddinge: 45 000
// i stället för 115 000). Heter kommunen som orten är det kommunens uppgifter som gäller. En by i en annan kommun behåller sitt distrikt.
const DISTRICT = 'Q18333556', MUNICIPALITY = 'Q127448';
const isA = (ent, type) => claimValues(ent, 'P31').some((c) => c.mainsnak.datavalue.value.id === type);
const entityUrl = (qid) => `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=claims|sitelinks|labels|descriptions&languages=${wdLangs().join('|')}&format=json&origin=*`;
async function wholeTown(ent) {
  const up = isA(ent, DISTRICT) && claimValues(ent, 'P131')[0]?.mainsnak.datavalue.value.id;
  if (!up) return ent;
  const parent = (await getJSON(entityUrl(up)).catch(() => null))?.entities?.[up];
  const names = [state.settlement?.name, ...(state.settlement?.names || [])].filter(Boolean).map((n) => n.toLowerCase());
  const titles = [...Object.values(parent?.labels || {}).map((l) => l.value), parent?.sitelinks?.svwiki?.title].filter(Boolean).map((n) => n.toLowerCase());
  return parent && isA(parent, MUNICIPALITY) && titles.some((l) => names.some((n) => l === n || l.startsWith(`${n} `) || l.startsWith(`${n}s `))) ? parent : ent;
}

// Orter där en granskad felrapport har visat att kartan pekar på fel område (firebase/places/reports.js). Saknas listan gäller kartan.
async function corrected(qid) {
  const url = 'https://firestore.googleapis.com/v1/projects/platsguiden/databases/(default)/documents/config/corrections', key = 'https://cache.platsguiden/corrections';
  let use = 'caches' in window ? await cacheGet(key, 6 * 3600 * 1000) : undefined;
  if (!use) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!r.ok && r.status !== 404) return qid;
      use = Object.fromEntries(Object.entries((r.ok ? await r.json() : {}).fields?.use?.mapValue?.fields || {}).map(([k, v]) => [k, v.stringValue]));
      if ('caches' in window) cachePut(key, use);
    } catch { return qid; }
  }
  return /^Q\d+$/.test(use[qid] || '') ? use[qid] : qid;
}

async function loadCity() {
  const run = placeRun, stale = () => run !== placeRun;
  let qid = state.settlement?.wikidata;
  let title = null, lang = state.lang;
  if (qid) {
    qid = await corrected(qid);
    const wd = await getJSON(entityUrl(qid));
    const ent = wd.entities?.[qid] && await wholeTown(wd.entities[qid]);
    if (stale()) return;
    if (ent) {
      state.cityEntity = parseEntity(ent);
      const sl = ent.sitelinks || {};
      if (sl[`${lang}wiki`]) title = sl[`${lang}wiki`].title;
      else if (sl.enwiki) { title = sl.enwiki.title; lang = 'en'; }
    }
  }
  if (!title && state.settlement?.wikipedia) {
    const [l, ...rest] = state.settlement.wikipedia.split(':');
    lang = l; title = rest.join(':');
    if (![state.lang, 'en'].includes(lang)) ({ lang, title } = await bestArticle({ lang, title }));
    if (stale()) return;
  }
  if (!title && state.settlement?.name) {
    // Reserv: sök artikeln om orten på Wikipedia (namn + kommun/län).
    const ctx = state.admin[0] || '';
    const sr = await wikiApi(lang, { action: 'query', list: 'search', srsearch: `${state.settlement.name} ${ctx}`.trim(), srlimit: '3' });
    if (stale()) return;
    const hit = (sr.query?.search || []).find((h) => h.title.toLowerCase().startsWith(state.settlement.name.toLowerCase()));
    if (hit) {
      title = hit.title;
      const pp = await wikiApi(lang, { action: 'query', prop: 'pageprops', ppprop: 'wikibase_item', titles: title, redirects: '1' });
      const qid2 = pp.query?.pages?.[0]?.pageprops?.wikibase_item;
      if (qid2) {
        const wd = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid2)}&props=claims|labels|descriptions&languages=${wdLangs().join('|')}&format=json&origin=*`);
        if (stale()) return;
        if (wd.entities?.[qid2]) state.cityEntity = parseEntity(wd.entities[qid2]);
      }
    }
  }
  if (!title) return;
  const res = await wikiApi(lang, { action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', titles: title, redirects: '1' });
  const page = res.query?.pages?.[0];
  if (!page?.extract) return;
  const art = { title: page.title, lang, url: wikiUrl(lang, page.title), ...splitSections(page.extract), foreign: lang !== state.lang };
  if (art.foreign && canTranslate()) {
    // Artikeln finns inte på valt språk: översätt ingressen och historien, det är de som visas och läses upp.
    const h = Object.keys(art.sections).find((k) => HISTORY_HEADS.some((n) => k.toLowerCase().startsWith(n)));
    try {
      const tr = await translate([art.intro.slice(0, 2500), h ? art.sections[h].slice(0, 4000) : ''], lang, state.lang, [art.title]);
      art.intro = tr[0];
      if (h) art.sections[h] = tr[1];
      art.translated = true;
    } catch { /* visa originalet */ }
  }
  // Bara valt språk eller engelska visas. Annars räcker upplysningen och en länk till en översättning.
  if (!readable(art) && lang !== 'en') { art.intro = ''; art.sections = {}; }
  if (stale()) return;
  state.cityArticle = art;
  render();
}

function splitSections(text) {
  const parts = text.split(/^(={2,4})\s*(.+?)\s*\1\s*$/m);
  const intro = parts[0].replace(/\s*\(\s*[,;:]?\s*\)/g, '').trim();
  const sections = {};
  let current = null;
  for (let i = 1; i < parts.length; i += 3) {
    const level = parts[i].length, heading = parts[i + 1], body = (parts[i + 2] || '').trim();
    if (level === 2) { current = heading; sections[current] = body; }
    else if (current) sections[current] += `\n\n${heading}\n${body}`;
  }
  return { intro, sections };
}

// Rubriker som betyder "historia". Ord för fler språk ligger i lang/.
let HISTORY_HEADS = ['historia', 'historik', 'history', 'stadens historia'];
// Text som går att läsa upp på valt språk.
const readable = (x) => !!x && (!x.foreign || !!x.translated);
const foreignArticle = (x) => (!x?.foreign ? '' : x.translated ? (x.lang === 'en' ? 'Översatt från engelska Wikipedia.' : 'Översatt från Wikipedia på ett annat språk.') : x.lang === 'en' ? 'Det finns bara en engelsk artikel om det här.' : 'Det finns ingen artikel på ditt språk om det här.');
function findSection(names) {
  const secs = state.cityArticle?.sections || {};
  for (const key of Object.keys(secs)) {
    if (names.some((n) => key.toLowerCase().startsWith(n)) && secs[key].length > 80) return { heading: key, text: secs[key] };
  }
  return null;
}

function claimValues(ent, prop) {
  const claims = (ent.claims?.[prop] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue);
  const preferred = claims.filter((c) => c.rank === 'preferred');
  return preferred.length ? preferred : claims;
}

function parseEntity(ent) {
  const out = { label: wdText(ent.labels), description: wdText(ent.descriptions), municipality: isA(ent, MUNICIPALITY) };
  // Befolkning: välj senaste mätningen
  const pops = claimValues(ent, 'P1082').map((c) => ({
    value: Number(c.mainsnak.datavalue.value.amount),
    at: c.qualifiers?.P585?.[0]?.datavalue?.value?.time || '',
  })).sort((a, b) => b.at.localeCompare(a.at)).map(({ value, at }) => ({ value, year: at.slice(1, 5) || null })); // flera mätningar kan vara från samma år
  if (pops.length) { out.population = pops[0]; out.populationHistory = pops.filter((p) => p.year).reverse(); }
  const area = claimValues(ent, 'P2046')[0];
  if (area) {
    const unit = area.mainsnak.datavalue.value.unit || '';
    let v = Number(area.mainsnak.datavalue.value.amount);
    if (unit.endsWith('Q712226')) out.areaKm2 = v; // km²
    else if (unit.endsWith('Q35852')) out.areaKm2 = v / 100; // hektar
  }
  const inc = claimValues(ent, 'P571')[0];
  if (inc) out.founded = wdTime(inc.mainsnak.datavalue.value);
  const elev = claimValues(ent, 'P2044')[0];
  if (elev) out.elevation = Math.round(Number(elev.mainsnak.datavalue.value.amount));
  if (out.population && out.areaKm2) out.density = out.population.value / out.areaKm2;
  return out;
}

function wdTime(v) {
  if (!v?.time) return null;
  const neg = v.time.startsWith('-');
  const year = parseInt(v.time.slice(1, v.time.indexOf('-', 1)), 10);
  // Före vår tideräkning visas bara årtalet, och inget alls när bara århundradet är känt.
  if (neg) return v.precision === 7 || v.precision === 8 ? null : `${year} f.Kr.`;
  if (v.precision >= 11) return v.time.slice(1, 11);
  if (v.precision === 7) return `${Math.floor((year - 1) / 100) * 100}-talet`;
  if (v.precision === 8) return `${Math.floor(year / 10) * 10}-talet`;
  return String(year);
}

async function loadNearby() {
  const run = placeRun;
  const get = async (lang) => {
    const res = await wikiApi(lang, {
      action: 'query', generator: 'geosearch', ggscoord: `${state.lat}|${state.lon}`, ggsradius: '10000', ggslimit: '40',
      prop: 'pageimages|coordinates|description', piprop: 'thumbnail', pithumbsize: '480', pilimit: 'max', colimit: 'max',
    });
    const pages = (res.query?.pages || []).map((p) => ({
      title: p.title, lang, url: wikiUrl(lang, p.title), extract: '', description: p.description || '',
      thumb: safeUrl(p.thumbnail?.source), lat: p.coordinates?.[0]?.lat, lon: p.coordinates?.[0]?.lon,
      dist: p.coordinates ? distKm(state.lat, state.lon, p.coordinates[0].lat, p.coordinates[0].lon) : null,
      lat: p.coordinates?.[0]?.lat, lon: p.coordinates?.[0]?.lon,
    })).sort((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
    // Wikipedia ger högst 20 sammanfattningar per anrop, så de hämtas i omgångar.
    for (let i = 0; i < pages.length; i += 20) {
      const batch = pages.slice(i, i + 20);
      const ex = await wikiApi(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20', titles: batch.map((p) => p.title).join('|') });
      const byTitle = new Map((ex.query?.pages || []).map((p) => [p.title, p.extract || '']));
      batch.forEach((p) => { p.extract = byTitle.get(p.title) || ''; });
    }
    return pages;
  };
  // Valt språk först (med ett omförsök om Wikipedia inte svarar). Engelska bara som komplement när det saknas.
  let list = await get(state.lang).catch(() => null);
  if (!list) list = await get(state.lang).catch(() => []);
  if (list.length < 5 && state.lang !== 'en') {
    const en = await get('en').catch(() => []);
    list = list.concat(await preferLocal(en, 'title'));
  }
  if (run !== placeRun) return;
  const seen = new Set();
  state.nearby = list.filter((p) => p.extract && !seen.has(p.title) && seen.add(p.title)).sort((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
  render();
}

// Engelska träffar byts mot artikeln på valt språk om en sådan finns. Annars märks de som engelska
// och översätts om det finns en Google-nyckel.
async function preferLocal(items, nameKey = 'title') {
  const to = state.lang;
  if (to === 'en') return items;
  const en = items.filter((x) => x.lang === 'en' || /^https:\/\/en\.wikipedia/.test(x.url || x.wiki || ''));
  if (!en.length) return items;
  const titleOf = (x) => x.enTitle || parseWikiUrl(x.url || x.wiki)?.title || x[nameKey];
  const map = new Map();
  for (let i = 0; i < en.length; i += 50) {
    try {
      const res = await wikiApi('en', { action: 'query', prop: 'langlinks', lllang: to, lllimit: 'max', redirects: '1', titles: en.slice(i, i + 50).map(titleOf).join('|') });
      for (const pg of res.query?.pages || []) { const local = pg.langlinks?.[0]?.title; if (local) map.set(pg.title, local); }
    } catch { /* behåll engelska */ }
  }
  let toLocal = en.filter((x) => map.has(titleOf(x)));
  const extracts = new Map(), descs = new Map();
  for (let i = 0; i < toLocal.length; i += 20) {
    try {
      const titles = toLocal.slice(i, i + 20).map((x) => map.get(titleOf(x)));
      const ex = await wikiApi(to, { action: 'query', prop: 'extracts|description', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20', titles: titles.join('|') });
      for (const pg of ex.query?.pages || []) { extracts.set(pg.title, pg.extract || ''); descs.set(pg.title, pg.description || ''); }
    } catch { /* ok */ }
  }
  // Gick det inte att hämta texten på valt språk behålls den engelska artikeln, så att texten och länken hör ihop.
  toLocal = toLocal.filter((x) => !('extract' in x) || extracts.get(map.get(titleOf(x))));
  // Räknas ut innan titlarna byts, annars hamnar redan utbytta artiklar också bland de engelska.
  const rest = en.filter((x) => !toLocal.includes(x));
  for (const x of toLocal) {
    const local = map.get(titleOf(x));
    x[nameKey] = local; x.lang = to;
    if ('url' in x) x.url = wikiUrl(to, local);
    if ('wiki' in x) x.wiki = wikiUrl(to, local);
    if ('extract' in x) x.extract = extracts.get(local);
    if ('description' in x) x.description = descs.get(local) || '';
    x.foreign = false;
  }
  rest.forEach((x) => { x.foreign = true; });
  if (rest.length && canTranslate()) {
    try {
      // Namnet står kvar som det är. Bara texterna översätts.
      const tr = await translate(rest.flatMap((x) => [x.extract || '-', x.description || '-']), 'en', to, rest.map((x) => x[nameKey]));
      rest.forEach((x, i) => {
        if (x.extract) x.extract = tr[i * 2];
        if (x.description) x.description = capFirst(tr[i * 2 + 1]);
        x.translated = true;
      });
    } catch { /* visa på engelska */ }
  }
  return items;
}
const foreignNote = (x) => (x.foreign ? (x.translated ? ' · översatt från engelska' : ' · finns bara på engelska') : '');

const SIGHT_TYPES = {
  attraction: 'Sevärdhet', museum: 'Museum', viewpoint: 'Utsiktsplats', gallery: 'Galleri', artwork: 'Konstverk',
  zoo: 'Djurpark', theme_park: 'Nöjespark', aquarium: 'Akvarium',
  castle: 'Slott/borg', monument: 'Monument', memorial: 'Minnesmärke', ruins: 'Ruin', archaeological_site: 'Fornlämning',
  fort: 'Fästning', manor: 'Herrgård', church: 'Kyrka', ship: 'Historiskt fartyg', city_gate: 'Stadsport', tower: 'Torn',
  monastery: 'Kloster', battlefield: 'Slagfält', wayside_cross: 'Vägkors', building: 'Historisk byggnad',
};

// Mindre platser: uddar, grottor, parker, bad, runstenar och namngivna ställen. De hämtas bara nära dig.
const NATURE_TYPES = { cape: 'Udde', cave_entrance: 'Grotta', peak: 'Bergstopp', beach: 'Strand', spring: 'Källa', hot_spring: 'Källa', geyser: 'Källa', rock: 'Klippa', stone: 'Klippa', arch: 'Klippa' };
const LEISURE_TYPES = { park: 'Park', garden: 'Trädgård', nature_reserve: 'Naturreservat' };
const BUILT_TYPES = { lighthouse: 'Fyr', windmill: 'Kvarn', watermill: 'Kvarn', tower: 'Torn', obelisk: 'Monument' };
function sightKind(t) {
  return SIGHT_TYPES[t.tourism === 'attraction' ? t.historic : t.tourism] || SIGHT_TYPES[t.tourism] || SIGHT_TYPES[t.historic]
    || BUILT_TYPES[t.man_made] || (/^(rune_?stone|tomb|milestone|boundary_stone|stone)$/.test(t.historic || '') ? 'Fornlämning' : '')
    || (t.historic ? 'Historisk plats' : '') || (t.waterway === 'waterfall' ? 'Vattenfall' : '') || NATURE_TYPES[t.natural] || LEISURE_TYPES[t.leisure]
    || (t.amenity === 'fountain' ? 'Fontän' : '') || (t.amenity === 'place_of_worship' ? (t.religion === 'christian' ? 'Kyrka' : 'Helig plats') : '')
    || (t.place ? 'Plats' : 'Sevärdhet');
}
const SPOT_KM = 1.5;
const spotsQuery = (at) => `(
      nwr(${at})[tourism~"^(attraction|museum|viewpoint|gallery|artwork|zoo|theme_park|aquarium)$"][name];
      nwr(${at})[historic][name];
      nwr(${at})[natural~"^(cape|cave_entrance|peak|beach|spring|hot_spring|geyser|rock|stone|arch)$"][name];
      nwr(${at})[waterway=waterfall][name];
      nwr(${at})[leisure~"^(park|garden|nature_reserve)$"][name];
      nwr(${at})[man_made~"^(lighthouse|windmill|watermill|tower|obelisk)$"][name];
      nwr(${at})[amenity~"^(place_of_worship|fountain)$"][name];
      node(${at})[place~"^(locality|islet)$"][name];
    );out tags center 500;`;
// Fritexten i OpenStreetMap är på landets språk. Den visas när det är valt språk. Svensk text översätts om det går (descSv).
function localDesc(t) {
  let own = '';
  try { own = new Intl.Locale(`und-${state.place?.address?.country_code || 'SE'}`).maximize().language; } catch { /* okänt land */ }
  const desc = t[`description:${state.lang}`] || (own === state.lang ? t.description : '') || '';
  return { desc, ...(!desc && own === 'sv' && t.description ? { descSv: t.description } : {}) };
}
function parseSight(el, lat0, lon0) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  const kind = sightKind(t);
  let wp = null;
  if (t.wikipedia && t.wikipedia.includes(':')) {
    const [l, ...rest] = t.wikipedia.split(':');
    if (/^[a-z-]{2,12}$/.test(l)) wp = wikiUrl(l, rest.join(':'));
  }
  return {
    id: `${el.type || ''}${el.id || ''}`, osm: true,
    name: t[`name:${state.lang}`] || t.name, kind, dist: distKm(lat0, lon0, lat, lon), lat, lon, intl: t['name:en'] || t.name,
    wiki: wp, wikidata: t.wikidata || null, ...localDesc(t), hours: t.opening_hours || '',
    // Konstverk och minnesmärken är många; de med Wikipedia-länk prioriteras.
    score: (wp || t.wikidata ? 2 : 0) + (['Konstverk', 'Minnesmärke', 'Vägkors', 'Plats', 'Park'].includes(kind) ? 0 : 1),
  };
}
// Det som ligger allra närmast kommer alltid med. Listan fylls på med det mest sevärda en bit bort (där dina
// intressen väger in) och visas med det närmaste först.
function pickSights() {
  const near = [], rest = [], seen = new Set();
  let unnamed = 0;
  for (const x of [...(state.spots || []), ...(state.wide || [])].sort((a, b) => a.dist - b.dist)) {
    if (seen.has(x.name)) continue;
    // Namngivna ställen utan annan uppgift är många på vissa håll; bara de närmaste visas.
    if (x.kind === 'Plats' && (x.dist > 0.8 || ++unnamed > 3)) continue;
    seen.add(x.name);
    (near.length < 20 && x.dist < SPOT_KM ? near : rest).push(x);
  }
  rest.sort((a, b) => (b.score + interestBoost(b)) - (a.score + interestBoost(a)) || a.dist - b.dist);
  return [...near, ...rest.slice(0, 40 - near.length)].sort((a, b) => a.dist - b.dist);
}
async function loadSights() {
  const run = placeRun;
  state.sightsBusy = true; state.sightsFailed = false;
  try { await fetchSights(); } catch (e) { if (run === placeRun) state.sightsFailed = true; throw e; } finally {
    if (run === placeRun) { state.sightsBusy = false; if (!state.sights.length) render(); }
  }
}
async function fetchSights() {
  const { lat, lon } = state, placeId = placeRun;
  const run = async (r) => {
    const q = `[out:json][timeout:25];${spotsQuery(`around:${SPOT_KM * 1000},${lat},${lon}`)}(
      nwr(around:${r},${lat},${lon})[tourism~"^(attraction|museum|viewpoint|gallery|zoo|theme_park|aquarium)$"][name];
      nwr(around:${r},${lat},${lon})[historic~"^(castle|monument|ruins|archaeological_site|fort|manor|church|ship|city_gate|tower|monastery|battlefield|building)$"][name];
    );out tags center 200;`;
    const ids = new Set();
    return ((await overpass(q)).elements || []).map((el) => parseSight(el, lat, lon)).filter((x) => x.lat != null && !ids.has(x.id) && ids.add(x.id));
  };
  let list = await run(2500);
  if (list.length < 6) list = await run(10000).catch((e) => { if (!list.length) throw e; return list; });
  if (placeId !== placeRun) return; // du har hunnit till en annan plats
  // Avstånden gäller där du är nu, även om du har gått en bit medan listan hämtades.
  list.forEach((x) => { x.dist = distKm(state.lat, state.lon, x.lat, x.lon); });
  if (distKm(lat, lon, state.lat, state.lon) > 1) return;
  state.spots = list.filter((x) => distKm(lat, lon, x.lat, x.lon) <= SPOT_KM);
  state.wide = list.filter((x) => distKm(lat, lon, x.lat, x.lon) > SPOT_KM);
  state.spotsAt = { lat, lon };
  state.sights = pickSights();
  render();
  const shown = state.sights;
  Promise.all([localLinks(shown).catch(() => 0), fromSwedish(shown)]).then(([a, b]) => a + b).then((n) => { if (n && !readingNow()) render(); return addThumbs(shown); }).then((n) => { if (n) render(); }).catch(() => {});
  describeNear(lat, lon);
}

// ---------- Texter om mindre platser ----------
// Små platser har sällan en egen artikel, men nämns ofta i artikeln om gården, parken eller byn intill.
// Tempeludden står till exempel i artikeln om Riddersvik. Då hämtas just det stycket.
const NO_PROSE = /^=+\s*(referenser|noter|källor|litteratur|se även|externa länkar|vidare läsning|bilder|galleri|references|notes|sources|see also|external links|further reading|gallery|bibliography|einzelnachweise|weblinks|literatur|siehe auch|referencias|enlaces externos|véase también|références|voir aussi|liens externes|przypisy|linki zewnętrzne|bibliografia|referências|ligações externas|ver também|参考|外部链接|सन्दर्भ|مراجع)/i;
const TERRAIN = /^(\p{L}{5,}?)(udden?|näset|holmen?|kullen?|backen?|höjden|berget|viken|klippan)$/iu;
// En mening som börjar med "De" eller "Den" går inte att förstå utan meningen före.
const PRONOUN = /^(den|det|de|dessa|denna|detta|han|hon|här|där|it|they|this|these|he|she|there)\s/i;
// En staty heter ofta som en person. Då måste texten handla om själva konstverket.
const ART_WORDS = /staty|skulptur|byst|konstverk|relief|fontän|minnesm|minnessten|monument|statue|sculpture|\bbust\b|artwork|memorial|fountain/i;
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function passageAbout(full, name) {
  const paras = [];
  for (const line of String(full || '').split('\n')) {
    if (NO_PROSE.test(line)) break;
    if (/^=+/.test(line) || line.trim().length < 40) continue;
    paras.push((line.match(/[^.!?。।؟]+[.!?。।؟]+["”»)]*\s*|[^.!?。।؟]+$/g) || [line]).map((x) => x.trim()).filter(Boolean));
  }
  const find = (re) => {
    for (const p of paras) { const i = p.findIndex((x) => re.test(x)); if (i >= 0) { const from = i && PRONOUN.test(p[i]) ? i - 1 : i; return p.slice(from, from + 4); } }
    return null;
  };
  const hit = find(wholeWord(reEsc(name)));
  if (!hit) return '';
  // Platsen heter ofta efter något: Tempeludden efter templet på udden. Det stycket säger mer än en uppräkning.
  // Det används bara när artikeln också nämner platsen vid namn.
  const root = name.match(TERRAIN)?.[1];
  const better = root && find(wholeWord(reEsc(root)));
  return (better && better.length > 1 ? better : hit).join(' ');
}
async function mentionOf(x) {
  const name = x.name || '';
  if (name.length < 5) return null;
  for (const wl of state.lang === 'en' ? ['en'] : [state.lang, 'en']) {
    if (wl !== state.lang && !canTranslate()) continue; // engelsk text kan inte läsas upp utan översättning
    let titles;
    try {
      const res = await wikiApi(wl, { action: 'query', list: 'search', srsearch: `"${name.replace(/"/g, '')}" nearcoord:5km,${x.lat.toFixed(4)},${x.lon.toFixed(4)}`, srlimit: '3' });
      titles = (res.query?.search || []).map((p) => p.title);
    } catch (e) {
      // Wikipedias sökning är ofta överbelastad. Läs då de närmaste artiklarna i stället.
      titles = (state.nearby || []).filter((p) => p.lang === wl && p.lat != null).map((p) => ({ t: p.title, d: distKm(x.lat, x.lon, p.lat, p.lon) })).filter((p) => p.d < 2).sort((a, b) => a.d - b.d).slice(0, 3).map((p) => p.t);
      if (!titles.length) throw e;
    }
    for (const title of titles) {
      const res = await wikiApi(wl, { action: 'query', prop: 'extracts', explaintext: '1', titles: title, redirects: '1' });
      const full = res.query?.pages?.[0]?.extract || '';
      const same = title.toLowerCase() === name.toLowerCase();
      let text = cleanIntro(same ? firstSentences(full, 4) : passageAbout(full, name));
      if (!text || (['Konstverk', 'Minnesmärke', 'Monument'].includes(x.kind) && !ART_WORDS.test(text))) continue;
      if (wl !== state.lang) text = (await translate([text], wl, state.lang, [name, title]))[0];
      return { text, title, url: wikiUrl(wl, title) };
    }
  }
  return null;
}
// Fyller på en plats med text: egen artikel, artikeln i Wikidata eller ett stycke i en artikel intill.
// Kastar fel om nätet eller Wikipedia inte svarar, så att det går att försöka igen.
const describing = new Map();
function describe(x) {
  if (!x?.osm || x.checked) return Promise.resolve();
  if (!describing.has(x)) describing.set(x, describeNow(x).finally(() => describing.delete(x)));
  return describing.get(x);
}
async function describeNow(x) {
  if (!x.wiki && x.wikidata && /^Q\d+$/.test(x.wikidata)) {
    const wd = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${x.wikidata}&props=sitelinks|descriptions&languages=${state.lang}&format=json&origin=*`);
    const ent = wd.entities?.[x.wikidata] || {};
    for (const l of [state.lang, 'en']) { const title = ent.sitelinks?.[`${l}wiki`]?.title; if (title && !x.wiki) x.wiki = wikiUrl(l, title); }
    if (!x.desc) x.desc = capFirst(ent.descriptions?.[state.lang]?.value || '');
  }
  if (x.wiki) x.intro = cleanIntro(firstSentences(await spokenSummary(parseWikiUrl(x.wiki)), 3));
  if (!x.intro) {
    const m = await mentionOf(x);
    if (m) { x.intro = m.text; if (!x.wiki) x.src = { title: m.title, url: m.url }; }
  }
  x.checked = true;
}
const spotText = (x) => x.intro || x.desc || firstSentences(x.extract || '', 3);
async function describeNear(lat, lon) {
  let n = 0;
  await state.corePromise; // artiklarna i närheten är reserv när sökningen inte svarar
  for (const x of state.sights.filter((s) => s.dist < 0.5 && !s.checked).slice(0, 4)) {
    try { await describe(x); n++; } catch { /* nytt försök när den ska läsas upp */ }
  }
  if (n && !readingNow()) { render(); saveSnap(lat, lon); }
}
// Det som ligger allra närmast dig just nu.
function closest() {
  const arts = nearbyList().filter((p) => p.dist != null && p.dist < 0.5 && readable(p));
  const spots = sightsForView().filter((s) => s.dist != null && s.dist < 0.3);
  const s = spots[0], a = arts[0];
  return s && (!a || s.dist <= a.dist + 0.02) ? s : a || null;
}
function closestSentence() {
  const x = closest();
  if (!x) return '';
  const name = x.name || x.title, text = x.name ? firstSentences(spotText(x), 4).replace(/ +/g, ' ') : firstSentences(x.extract, 2);
  const named = text.slice(0, 80).toLowerCase().includes(name.toLowerCase());
  if (x.dist < 0.1) return `Precis där du står: ${named ? text : `${name}. ${text}`}`.trim();
  return `Närmast dig: ${name}, ${spokenDist(x.dist)}. ${text}`.trim();
}
// Skärmen ritas inte om medan någon läser, lyssnar eller skriver.
const readingNow = () => isSpeaking() || !!document.querySelector('.more-box:not([hidden])') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
// Du har gått en bit men är kvar i samma område: samma uppgifter, nya avstånd.
function movedHere(lat, lon) {
  if (state.lat == null || state.loading || state.loadingCore) return;
  state.lat = lat; state.lon = lon;
  refreshDistances(lat, lon);
  sceneMove();
  if (!readingNow()) render();
  describeNear(lat, lon);
}

// ---------- På gång i närheten: evenemang från Visit Sweden ----------
// Visit Swedens nationella API (öppna data, ingen nyckel). Alla regioner är inte anslutna ännu,
// så listan kan vara tom. Sökningen görs på länet och filtreras sedan på avstånd och datum.
const VS_STORE = 'https://data.visitsweden.com/store/search?type=solr&rdfFormat=application/ld+json';
// Länen efter ISO-kod (SE-AB osv.). Koden är lika på alla språk, men namnet i adressen följer appens språk.
const SE_LAN = { AB: 'Stockholms län', C: 'Uppsala län', D: 'Södermanlands län', E: 'Östergötlands län', F: 'Jönköpings län', G: 'Kronobergs län', H: 'Kalmar län', I: 'Gotlands län', K: 'Blekinge län', M: 'Skåne län', N: 'Hallands län', O: 'Västra Götalands län', S: 'Värmlands län', T: 'Örebro län', U: 'Västmanlands län', W: 'Dalarnas län', X: 'Gävleborgs län', Y: 'Västernorrlands län', Z: 'Jämtlands län', AC: 'Västerbottens län', BD: 'Norrbottens län' };
const LAN = Object.values(SE_LAN);
// Länets svenska namn, eller '' utanför Sverige.
const swedishLan = (a = {}) => (a.country_code !== 'se' ? '' : SE_LAN[(a['ISO3166-2-lvl4'] || '').replace('SE-', '')] || LAN.find((l) => l === a.county) || '');
const vsSlug = (county) => (county || '').toLowerCase().replace(/ län$/, '').replace(/s$/, '').replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/[^a-z]/g, '');
async function loadHappenings() {
  const { lat, lon } = state, before = state.happenings;
  try { await fetchHappenings(lat, lon); } catch (e) {
    if (state.lat === lat && state.lon === lon) state.happenings = before; // t.ex. offline: behåll den sparade listan
    throw e;
  }
}
async function fetchHappenings(lat, lon) {
  state.happenings = null;
  const county = swedishLan(state.place?.address);
  if (!county) { state.happenings = []; return; }
  const slug = vsSlug(county);
  const today = new Date().toISOString().slice(0, 10);
  const cacheKey = `vs4-${state.lang}-${slug}-${today}`;
  let events = null;
  try { events = JSON.parse(sessionStorage.getItem(cacheKey) || 'null'); } catch { /* ingen cache */ }
  if (!events) {
    events = [];
    const q = `public:true+AND+rdfType:http%5C%3A%2F%2Fschema.org%2FEvent+AND+metadata.object.uri:http%5C%3A%2F%2Fdata.visitsweden.com%2Fregion%2F${slug}`;
    for (let page = 0; page < 4; page++) {
      const res = await getJSON(`${VS_STORE}&limit=100&offset=${page * 100}&query=${q}`, {}, 15000);
      const kids = res.resource?.children || [];
      for (const c of kids) { const e = parseVsEvent(c.metadata?.['@graph'] || []); if (e && (e.end || e.start) >= today) events.push(e); }
      if (kids.length < 100) break;
    }
    try { sessionStorage.setItem(cacheKey, JSON.stringify(events)); } catch { /* fullt */ }
  }
  const here = () => state.lat === lat && state.lon === lon;
  const show = async (list) => {
    const near = list
      .map((e) => ({ ...e, dist: e.lat != null ? distKm(lat, lon, e.lat, e.lon) : null }))
      .filter((e) => e.dist != null && e.dist <= 40)
      .sort((a, b) => (a.start || '').localeCompare(b.start || '') || a.dist - b.dist);
    await Promise.all([translateTitles(near.slice(0, 6)), fromSwedish(near.slice(0, 6))]);
    if (!here()) return;
    state.happenings = near;
    render();
  };
  // Samma koordinat på olika orter betyder att arrangören har angett sin egen adress. Slå då upp platsens adress i stället.
  const placesAt = {};
  for (const e of events) if (e.lat != null && e.place) (placesAt[`${e.lat},${e.lon}`] ||= new Set()).add(e.place.toLowerCase());
  const shared = events.filter((e) => placesAt[`${e.lat},${e.lon}`]?.size > 1);
  const sure = events.filter((e) => !shared.includes(e));
  await show(sure);
  if (!shared.length) return;
  const found = [];
  for (const e of shared.slice(0, 12)) {
    if (!here()) return;
    try {
      const hit = e.street && (await nominatim(`search?format=jsonv2&limit=1&countrycodes=se&q=${encodeURIComponent([e.street, `${e.zip} ${e.place}`.trim()].join(', '))}`))[0];
      if (hit) found.push({ ...e, lat: Number(hit.lat), lon: Number(hit.lon) });
    } catch { /* utan säker plats visas evenemanget inte */ }
  }
  if (found.length && here()) await show([...sure, ...found]);
}
// Visit Stockholm har ofta titeln bara på engelska, utan språkmärkning. Artistnamn och konserter lämnas som de är.
const EN_TITLE = /(^|[^\p{L}])(the|and|at|in|of|with|for|from|by|your|open|christmas|holidays?|new year[’']?s?|exhibition|workshops?|party|night|market|theatre|theater|tasting|walk|tour)(?=[^\p{L}]|$)/iu;
async function translateTitles(list) {
  const en = list.filter((e) => e.foreign && !e.translated);
  if (!en.length || !canTranslate()) return;
  try {
    const tr = await translate(en.map((e) => e.name), 'en', state.lang, en.map((e) => e.place));
    en.forEach((e, i) => { e.name = tr[i]; e.translated = true; });
  } catch (err) { console.warn('Översättning', err); }
}
function parseVsEvent(g) {
  const v = (x) => {
    if (Array.isArray(x)) { const y = x.find((z) => z['@language'] === state.lang) || x.find((z) => z['@language'] === 'en') || x.find((z) => z['@language'] === 'sv') || x[0]; return y?.['@value'] ?? y?.['@id'] ?? ''; }
    return x?.['@value'] ?? x?.['@id'] ?? x ?? '';
  };
  const e = g.find((n) => n['@type'] === 'schema:Event');
  if (!e) return null;
  const geo = g.find((n) => n['@type'] === 'schema:GeoCoordinates');
  const adr = g.find((n) => n['@type'] === 'schema:PostalAddress');
  // En del kommuner skriver decimalkomma.
  const deg = (x) => Number(String(v(x)).replace(',', '.'));
  const lat = deg(geo?.['schema:latitude']), lon = deg(geo?.['schema:longitude']);
  const kindMap = { MusicEvent: 'Musik', TheaterEvent: 'Teater', SportsEvent: 'Sport', ExhibitionEvent: 'Utställning', VisualArtsEvent: 'Konst', SocialEvent: 'Evenemang', Festival: 'Festival', FoodEvent: 'Mat', ChildrensEvent: 'För barn', ComedyEvent: 'Humor', DanceEvent: 'Dans', LiteraryEvent: 'Litteratur', BusinessEvent: 'Mässa', SaleEvent: 'Marknad' };
  const types = [].concat(e['schema:additionalType'] || []).map((t) => String(t['@id'] || t).split('/').pop());
  const kind = types.map((t) => kindMap[t]).find(Boolean) || 'Evenemang';
  const url = safeUrl(v(e['schema:url']));
  const name = String(v(e['schema:name'])).trim();
  const hasEnglish = [].concat(e['schema:description'] || []).some((d) => d['@language'] === 'en');
  const foreign = state.lang !== 'en' && typeof e['schema:name'] === 'string' && hasEnglish && !types.some((t) => t.endsWith('MusicEvent')) && EN_TITLE.test(name);
  // Text som bara finns på svenska visas inte på andra språk, om den inte kan översättas.
  const only = (k) => { const x = e[k]; const langs = [].concat(x || []).map((z) => z['@language']); return state.lang !== 'sv' && !!x && !langs.includes(state.lang) && !langs.includes('en') && (langs.includes('sv') || i18n.looksSwedish(v(x))); };
  return {
    name, foreign, svOnly: !foreign && only('schema:name') && types.every((t) => !t.endsWith('MusicEvent')), zip: String(v(adr?.['schema:postalCode']) || ''), start: String(v(e['schema:startDate'])).slice(0, 16), end: String(v(e['schema:endDate'])).slice(0, 10),
    lat: Number.isFinite(lat) && lat ? lat : null, lon: Number.isFinite(lon) && lon ? lon : null, place: String(v(adr?.['schema:addressLocality']) || ''),
    street: String(v(adr?.['schema:streetAddress']) || ''), kind, url: url || '', ...{ [only('schema:description') ? 'descSv' : 'desc']: String(v(e['schema:description']) || '').replace(/\s+/g, ' ').trim().slice(0, 400) },
  };
}
function fmtWhen(e) {
  const d = (x) => new Date(x.slice(0, 10) + 'T12:00').toLocaleDateString(dateLang(), { day: 'numeric', month: 'short' });
  const today = new Date().toISOString().slice(0, 10);
  if (!e.start) return '';
  const time = e.start.length > 10 && !/T00:00/.test(e.start) ? ` kl ${new Date(e.start).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}` : '';
  if (e.end && e.end > e.start.slice(0, 10)) return e.start.slice(0, 10) <= today ? `pågår till ${d(e.end)}` : `${d(e.start)}–${d(e.end)}`;
  return e.start.slice(0, 10) === today ? `i dag${time}` : `${d(e.start)}${time}`;
}
function happeningsCard(max = 5) {
  const list = state.happenings;
  if (list == null) return '';
  if (!list.length) return card('På gång i närheten', '<p class="meta">Inga evenemang hittades i närheten. Listan kommer från Visit Sweden, och alla regioner är inte anslutna ännu.</p>', 'cal');
  const items = shortList('happen', list.map((e) => `<div class="item has-more">${tile(kindIcon(e.kind) === 'pin' ? 'cal' : kindIcon(e.kind))}<div class="item-main"><h3>${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.name)}</a>` : esc(e.name)}</h3>
    <div class="meta"><span class="badge">${esc(e.kind)}</span>${esc(fmtWhen(e))} · ${esc(e.place || '')}${e.dist != null ? ` · ${fmtDist(e.dist)}` : ''}${e.foreign ? (e.translated ? ' · översatt från engelska' : ' · titeln finns bara på engelska') : e.svOnly ? ' · titeln finns bara på svenska' : ''}${descNote(e)}</div>${e.desc ? `<p>${esc(firstSentences(e.desc, 2))}</p>` : ''}</div>
    <div class="item-actions">${e.lat != null ? `<a class="go" href="${esc(mapsUrl(e.lat, e.lon))}" target="_blank" rel="noopener">Hitta hit</a>` : ''}${e.url ? `<a class="link inline" href="${esc(e.url)}" target="_blank" rel="noopener">Mer info</a>` : ''}</div></div>`), max);
  return card('På gång i närheten', `<p class="meta">Evenemang inom 4 mil, från Visit Sweden.</p>${items}${listenBtn(happeningsNarration(), 'Läs upp')}`, 'cal');
}
function happeningsNarration() {
  const l = (state.happenings || []).slice(0, 4);
  if (!l.length) return 'Jag hittade inga evenemang i närheten just nu.';
  return `På gång i närheten: ${l.map((e) => `${e.name}, ${fmtWhen(e).replace('kl ', 'klockan ')}${e.place ? ` i ${e.place}` : ''}`).join('. ')}.`;
}

// Bilder: miniatyrbilden från platsens Wikipedia-artikel.
async function addThumbs(list) {
  const byLang = {};
  for (const x of list) { const w = !x.thumb && parseWikiUrl(x.wiki); if (w) (byLang[w.lang] ||= []).push([w.title, x]); }
  let n = 0;
  for (const [lang, items] of Object.entries(byLang)) {
    for (let i = 0; i < items.length; i += 40) {
      const chunk = items.slice(i, i + 40);
      const res = await wikiApi(lang, { action: 'query', titles: chunk.map(([t]) => t).join('|'), prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '480', pilimit: 'max', redirects: '1' });
      const norm = new Map([...(res.query?.normalized || []), ...(res.query?.redirects || [])].map((r) => [r.from, r.to]));
      const thumbs = new Map((res.query?.pages || []).filter((pg) => pg.thumbnail).map((pg) => [pg.title, safeUrl(pg.thumbnail.source)]));
      for (const [t, x] of chunk) { const th = thumbs.get(norm.get(norm.get(t) || t) || norm.get(t) || t); if (th) { x.thumb = th; n++; } }
    }
  }
  return n;
}

// Typer som har datum i Wikidata men inte är historiska händelser.
const NOT_EVENT = /(eclipse|sport|olympic|season|championship|tournament|competition|match|race|exhibition|fair|collection|building|structure|mansion|monument|palace|square|reserve|protected|tower|park|festival|edition|organization|street|bridge|station|museum|concert|award|school|church|house|road|lake|island)/i;

async function loadEvents() {
  const run = placeRun;
  // Allt i Wikidata inom 3 mil som har ett datum (P585 tidpunkt / P580 starttid).
  const sparql = `
SELECT ?item ?itemLabel ?itemDescription (MIN(?d) AS ?date) (SAMPLE(?dist0) AS ?dist)
       (GROUP_CONCAT(DISTINCT ?typeLabel; separator="|") AS ?types)
       (SAMPLE(?sv0) AS ?svTitle) (SAMPLE(?en0) AS ?enTitle) (SAMPLE(?svl0) AS ?svLabel) WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?loc .
    bd:serviceParam wikibase:center "Point(${state.lon} ${state.lat})"^^geo:wktLiteral ;
                    wikibase:radius "30" ; wikibase:distance ?dist0 .
  }
  { ?item wdt:P585 ?d . } UNION { ?item wdt:P580 ?d . }
  OPTIONAL { ?item wdt:P31 ?t . ?t rdfs:label ?typeLabel . FILTER(LANG(?typeLabel) = "en") }
  OPTIONAL { ?item rdfs:label ?svl0 . FILTER(LANG(?svl0) IN (${(L().wikidata || [state.lang]).map((x) => `"${x}"`).join(', ')})) }
  OPTIONAL { ?sv schema:about ?item ; schema:isPartOf <https://${state.lang}.wikipedia.org/> ; schema:name ?sv0 . }
  OPTIONAL { ?eng schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?en0 . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${wdLangs().join(',')}". }
} GROUP BY ?item ?itemLabel ?itemDescription ORDER BY ?date LIMIT 300`;
  const res = await getJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, { headers: { Accept: 'application/sparql-results+json' } }, 45000);
  if (run !== placeRun) return;
  const seen = new Set();
  state.events = (res.results?.bindings || [])
    .filter((b) => !NOT_EVENT.test(b.types?.value || ''))
    .map((b) => ({
      label: b.itemLabel?.value, desc: b.itemDescription?.value || '',
      date: sureDate(b.date?.value, `${b.itemLabel?.value || ''} ${b.itemDescription?.value || ''}`), dist: Number(b.dist?.value),
      url: b.svTitle ? wikiUrl(state.lang, b.svTitle.value) : b.enTitle ? wikiUrl('en', b.enTitle.value) : safeUrl(b.item?.value),
      wp: b.svTitle ? { lang: state.lang, title: b.svTitle.value } : b.enTitle ? { lang: 'en', title: b.enTitle.value } : null,
      foreign: state.lang !== 'en' && !b.svLabel,
    }))
    .filter((e) => e.label && !/^Q\d+$/.test(e.label) && !seen.has(e.label) && seen.add(e.label))
    .sort((a, b) => a.dist - b.dist); // närmast först, både i listan och när appen berättar
  // Titlar som bara finns på engelska översätts till valt språk om det finns en Google-nyckel.
  const foreign = state.events.filter((e) => e.foreign);
  if (foreign.length && canTranslate()) {
    try {
      const tr = await translate(foreign.flatMap((e) => [e.label, e.desc || '-']));
      foreign.forEach((e, i) => {
        e.origLabel = e.label;
        e.label = capFirst(tr[i * 2] || e.label);
        if (e.desc) e.desc = tr[i * 2 + 1] || e.desc;
        e.translated = true;
      });
    } catch { /* visa originalet */ }
  }
}

const capFirst = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;

// Google Cloud Translation (samma nyckel som rösten). Svar sparas så att samma text inte översätts två gånger.
const trCache = JSON.parse(localStorage.getItem('tr-cache3') || '{}');
// Ortnamn och namn på byggnader ska inte översättas (Gåseborg blev "Gooseburg", Sånga kyrka "Sing Church").
// Namn som appen känner till märks därför så att Google lämnar dem ifred. Etablerade namn på andra språk, som
// Gothenburg, kommer från OpenStreetMap, Wikidata och Wikipedia. Ord ur ordlistan, t.ex. "Kyrka", är inte egennamn.
function knownNames() {
  const lists = [state.nearestTowns, state.spots, state.wide, state.sights, state.nearby, trip.sights, food.results, getOwn()];
  return [state.settlement?.name, ...lists.flatMap((l) => (l || []).map((x) => x.name || x.title))];
}
function nameFinder(names) {
  const list = [...new Set(names)].filter((n) => n && n.length > 3 && /^\p{Lu}/u.test(n) && !i18n.known(n)).sort((a, b) => b.length - a.length);
  return list.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map(reEsc).join('|')})s?(?![\\p{L}\\p{N}])`, 'gu') : null;
}
const withoutNames = (text) => { const re = nameFinder(knownNames()); return re ? text.replace(re, ' ') : text; };
const markNames = (text, re) => esc(text).replace(/\n/g, '<br>').replace(re, (n) => `<span translate="no" class="notranslate">${n}</span>`);
const htmlText = (html) => new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent;
// names = egennamn i texterna, utöver dem som redan är kända.
async function translate(texts, source = 'en', target = state.lang, names = []) {
  const gkey = cloudCfg().gkey;
  if (!canTranslate()) throw new Error('Ingen nyckel');
  const re = nameFinder([...names, ...knownNames()].map((n) => n && esc(n)));
  const todo = [...new Set(texts.filter((t) => t && !trCache[target + '|' + t]))];
  // Ange källspråket; korta titlar gissas annars ofta fel (t.ex. som norska) och lämnas oöversatta.
  const named = re ? todo.filter((t) => esc(t).search(re) >= 0) : [], rest = todo.filter((t) => !named.includes(t));
  for (const [list, format] of [[rest, 'text'], [named, 'html']]) for (let i = 0, part; i < list.length; i += part.length) {
    part = list.slice(i, i + 100);
    const send = () => (format === 'html' ? part.map((t) => markNames(t, re)) : part);
    if (!gkey) {
      // Servern tar emot högst 12 000 tecken åt gången.
      while (part.length > 1 && send().join('').length > 11000) part = part.slice(0, Math.ceil(part.length / 2));
      const { texts: out } = await askServer('aiTranslate', { texts: send(), source: i18n.LANGS[source]?.google || source, target: i18n.LANGS[target]?.google || target, html: format === 'html' });
      out.forEach((t, j) => { trCache[target + '|' + part[j]] = format === 'html' ? htmlText(t) : t; });
      continue;
    }
    const res = await getJSON(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(gkey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: send(), source, target: i18n.LANGS[target]?.google || target, format }),
    }, 15000);
    (res.data?.translations || []).forEach((t, j) => { trCache[target + '|' + part[j]] = format === 'html' ? htmlText(t.translatedText) : t.translatedText; });
  }
  const out = texts.map((t) => (t ? trCache[target + '|' + t] || t : t));
  const keys = Object.keys(trCache);
  if (keys.length > 400) keys.slice(0, keys.length - 400).forEach((k) => delete trCache[k]);
  try { localStorage.setItem('tr-cache3', JSON.stringify(trCache)); localStorage.removeItem('tr-cache2'); } catch { /* fullt */ }
  return out;
}
// Beskrivningar som bara finns på svenska (descSv) översätts om det finns en nyckel. Annars visas ingen beskrivning.
async function fromSwedish(list) {
  const todo = list.filter((x) => x.descSv && !x.desc);
  if (!todo.length || state.lang === 'sv' || !canTranslate()) return 0;
  try {
    const tr = await translate(todo.map((x) => x.descSv), 'sv', state.lang, todo.map((x) => x.name || x.title));
    todo.forEach((x, i) => { x.desc = tr[i]; x.descTr = true; });
    return todo.length;
  } catch (e) { console.warn('Översättning', e); return 0; }
}
const descNote = (x) => (x.descTr ? ' · beskrivningen är översatt' : '');

function fmtEventDate(iso) {
  if (!iso) return '';
  const m = iso.match(/^(-?)(\d+)-(\d\d)-(\d\d)/);
  if (!m) return '';
  const y = parseInt(m[2], 10);
  return m[1] ? `${y} f.Kr.` : String(y);
}

// Datumet i Wikidata är ibland fel. Nämner texten årtal som inte går ihop med datumet visas inget årtal, hellre än fel.
function sureDate(iso, text) {
  const y = Number(iso?.match(/^(\d+)-/)?.[1]);
  const years = (text.match(/(?<!\d)(1\d{3}|20\d{2})(?!\d)/g) || []).map(Number);
  return y && years.length && (y < Math.min(...years) || y > Math.max(...years)) ? null : iso || null;
}

// ---------- Uppläsning ----------
// Texten delas upp i meningar, eftersom vissa webbläsare tystnar mitt i långa uppläsningar.

const synth = window.speechSynthesis;

// Med Bluetooth växlar telefonen till samtalsläge medan mikrofonen är på, och då spelar bilen upp allt svagare.
// Därför stängs mikrofonen helt innan appen pratar, och ljudet får en stund på sig att växla tillbaka.
const MIC_SETTLE_MS = 1500;
const mic = { rec: null, freeAt: 0, closed: null };
function micOpen(rec) { mic.rec = rec; }
function micClosed(rec) { if (mic.rec !== rec) return; mic.rec = null; mic.freeAt = Date.now() + MIC_SETTLE_MS; mic.closed?.(); mic.closed = null; }
const micBusy = () => !!mic.rec || Date.now() < mic.freeAt;
const waitMs = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function micQuiet() {
  const rec = mic.rec;
  if (rec) {
    const closed = new Promise((ok) => { const before = mic.closed; mic.closed = () => { before?.(); ok(); }; });
    try { rec.abort(); } catch { /* redan stängd */ }
    await Promise.race([closed, waitMs(2000)]);
    micClosed(rec); // telefonen sa aldrig att den slutat lyssna
  }
  while (Date.now() < mic.freeAt) await waitMs(mic.freeAt - Date.now());
}
// Telefonens röst väntar på mikrofonen här. Tillägg läggs i samma kö, så att ordningen behålls.
let deviceHeld = null;
function deviceQueue(list) {
  if (deviceHeld) { deviceHeld.push(...list); return; }
  if (!micBusy()) { list.forEach((u) => synth.speak(u)); return; }
  const held = deviceHeld = [...list];
  micQuiet().then(() => { if (deviceHeld !== held) return; deviceHeld = null; held.forEach((u) => synth.speak(u)); });
}
let speechUnlocked = false;

function autoRead() { return localStorage.getItem('autoread') !== 'off'; }

// Rösterna skiljer sig mycket mellan telefoner. Vi väljer den som låter mest naturlig:
// "Natural"/"Neural"/"Online" (Edge), "Premium"/"Enhanced"/"Förbättrad" (iPhone) och Googles röster (Android/Chrome).
function voiceScore(v) {
  let score = 0;
  if (/natural|neural|online/i.test(v.name)) score += 50;
  if (/premium|enhanced|förbättrad|siri/i.test(v.name)) score += 40;
  if (/google/i.test(v.name)) score += 20;
  if (!v.localService) score += 5;
  if (/compact|espeak/i.test(v.name)) score -= 30;
  return score;
}

function voicesFor(lang) {
  const all = synth?.getVoices() || [];
  const code = (v) => (v.lang || '').toLowerCase().replace('_', '-');
  // Kinesiska: bara mandarin från fastlandet i första hand, inte kantonesiska. Rätt land går före andra varianter.
  const fits = lang === 'zh-CN' ? (v) => /^(zh|cmn)/.test(code(v)) && !/hk|yue/.test(code(v)) : (v) => code(v).startsWith(lang.slice(0, 2));
  const score = (v) => voiceScore(v) + (code(v) === lang.toLowerCase() || /^cmn.*cn/.test(code(v)) ? 60 : 0);
  return all.filter(fits).sort((a, b) => score(b) - score(a));
}

function pickVoice(lang) {
  const every = voicesFor(lang), local = every.filter((v) => v.localService);
  const list = navigator.onLine === false && local.length ? local : every; // en del röster kräver nät
  const saved = localStorage.getItem(`voice-${lang.slice(0, 2)}`);
  return list.find((v) => v.voiceURI === saved) || list[0] || null;
}

function fillVoiceSelect() {
  const sel = $('#voice-select');
  if (!sel || !synth) return;
  const lang = speechLang();
  const list = voicesFor(lang);
  const current = pickVoice(lang);
  sel.innerHTML = list.length
    ? list.map((v) => `<option value="${esc(v.voiceURI)}" ${v === current ? 'selected' : ''}>${esc(v.name)}</option>`).join('')
    : `<option value="">${state.lang === 'sv' ? 'Ingen svensk röst hittades' : 'Ingen röst för ditt språk hittades'}</option>`;
}

// iPhone tillåter bara uppläsning som startas av ett tryck; ett kort tyst ljud "låser upp" rösten.
function unlockSpeech() {
  unlockAudio();
  if (!synth || speechUnlocked) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth.speak(u);
  speechUnlocked = true;
}

// På andra språk än svenska översätts uppläsningen först. Kön håller ordningen mellan speak och speakMore.
let spoken = Promise.resolve();
function speak(text, label = 'Läser upp') {
  if (text && text.length > 40) { drive.said = text; updateDrive(); }
  // Utan Google-nyckel översätts allt direkt, så att uppläsningen startar i själva trycket (krävs på iPhone).
  if (state.lang !== 'sv' && canTranslate()) {
    const id = narrationId;
    spoken = i18n.tSpoken(text).then((tx) => { if (id === narrationId) speakNow(tx, label); });
    return;
  }
  speakNow(state.lang !== 'sv' ? i18n.applySpoken(text) : text, label);
}
function speakNow(text, label) {
  speechId++;
  if (voiceFor() && navigator.onLine !== false) return cloudSpeak(text, label);
  deviceSpeak(text, label);
}

// Läser upp en text på ett bestämt språk, utan att översätta den.
function speakIn(text, label, lang) {
  speechOverride = lang && lang !== state.lang ? lang : '';
  try { speakNow(text, label); } finally { speechOverride = ''; }
  const id = speechId;
  return () => (id === speechId ? spokenAt() : -1);
}
// Till markeringen av texten som läses (follow.js). Var varje mening slutar i det som sägs, räknat i tecken efter tvätten.
function spokenEnds(parts, lang) {
  speechOverride = lang && lang !== state.lang ? lang : '';
  try { let n = 0; return parts.map((p) => { const c = cleanForSpeech(p); return (n += c ? c.length + 1 : 0); }); } finally { speechOverride = ''; }
}
// Hur många tecken appens röst har läst. null: har inte börjat, -1: tyst.
let speechId = 0; // ökar för varje ny uppläsning, men inte för tillägg
const PER_SEC = (lang) => (lang.startsWith('zh') ? 4.5 : 14); // telefonens röst, tecken i sekunden
const deviceChars = (d) => d.pos || (d.at ? Math.min(d.list[d.i].c.length - 1, (Date.now() - d.at) / 1000 * PER_SEC(d.list[d.i].lang)) : 0);
const lengthOf = (list) => list.reduce((n, a) => n + a.length, 0);
function spokenAt() {
  if (!isSpeaking()) return -1;
  if (device) return device.at && !device.wait ? device.base + lengthOf(device.list.slice(0, device.i).map((l) => l.c)) + deviceChars(device) : null;
  if (!cloudNow?.dur) return null;
  return lengthOf(cloudPast.map((p) => p.text)) + Math.min(1, audio.currentTime / cloudNow.dur) * cloudNow.text.length;
}

function speakMore(text) {
  if (state.lang !== 'sv') {
    const id = narrationId;
    spoken = spoken.then(() => i18n.tSpoken(text)).then((tx) => { if (id === narrationId) speakMoreNow(tx); });
    return;
  }
  speakMoreNow(text);
}
function speakMoreNow(text) {
  if (voiceFor() && navigator.onLine !== false) return cloudSpeakMore(text);
  deviceSpeakMore(text);
}

// Decimaltal: rösten slarvar ofta över kommat, så att "1,7 kilometer" lät som "1 7 kilometer". Därför sägs kommat som ett ord.
// Språk med decimalpunkt (engelska m.fl.) saknas här, för där läses "1.7" rätt. Skärmen visar fortfarande 1,7.
const DECIMAL_WORD = { sv: 'komma', de: 'Komma', es: 'coma', fr: 'virgule', pt: 'vírgula', pl: 'przecinek' };
function sayDecimals(text) {
  const word = DECIMAL_WORD[speechLang().slice(0, 2)];
  if (!word) return text;
  return text.replace(/(?<![\d.,])(\d+),(\d{1,2})(?![\d,]*\d)/g, (_, whole, dec) => (/^0+$/.test(dec) ? whole : `${whole} ${word} ${dec[0] === '0' ? [...dec].join(' ') : dec}`));
}
// Delar upp i meningar. En punkt mitt i ett tal ("1.7", "12.30") avslutar inte meningen.
const SPOKEN_SENTENCES = /(?:[^.!?。！？।؟]|\.(?=\d))+[.!?。！？।؟]*\s*/g;
function cleanForSpeech(text) {
  return sayDecimals(String(text || '')).replace(/\s*\(\s*[,;:]?\s*\)/g, '').replace(/\s*\((\d{4})\)/g, state.lang === 'sv' ? ', år $1' : ', $1').replace(/\s+/g, ' ').trim();
}

function deviceSpeak(text, label = 'Läser upp') {
  if (!synth) { setStatus('Uppläsning stöds inte i den här webbläsaren.'); return; }
  deviceHeld = null;
  const wasBusy = synth.speaking || synth.pending;
  if (wasBusy) synth.cancel();
  const clean = cleanForSpeech(text);
  if (!clean) return;
  const parts = clean.match(SPOKEN_SENTENCES) || [clean];
  const chunks = [];
  for (const p of parts) {
    if (chunks.length && (chunks[chunks.length - 1] + p).length < 220) chunks[chunks.length - 1] += p;
    else chunks.push(p);
  }
  const lang = speechLang();
  const voice = pickVoice(lang);
  const d = device = { list: chunks.map((c) => ({ c, lang, voice })), base: 0, i: 0, at: 0, pos: 0, run: 0, wait: false };
  showPlayer(label);
  devicePlay(d, 0, wasBusy);
}
// Det telefonens röst läser: bitarna, vilken som läses (i), när den började (at) och hur långt den har kommit om telefonen säger det (pos).
let device = null;
function devicePlay(d, from, wasBusy) {
  d.at = 0; d.wait = true;
  const run = ++d.run;
  const queue = () => { if (device !== d || d.run !== run) return; d.wait = false; deviceQueue(d.list.slice(from).map((_, k) => deviceLine(d, from + k))); };
  // iPhone tappar ibland det som läggs i kö direkt efter cancel().
  if (wasBusy && IOS) setTimeout(queue, 150); else queue();
}
function deviceLine(d, i) {
  const { c, lang, voice } = d.list[i], run = d.run, live = () => device === d && d.run === run;
  const u = new SpeechSynthesisUtterance(c);
  u.lang = lang;
  if (voice) u.voice = voice;
  u.rate = 1;
  u.onstart = () => { voiceAlive(); if (live()) Object.assign(d, { i, at: Date.now(), pos: 0 }); };
  u.onboundary = (e) => { voiceAlive(); if (live() && e?.charIndex) d.pos = e.charIndex; };
  u.onend = () => { if (live() && i === d.list.length - 1) hidePlayer(); };
  u.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled' || !live()) return;
    hidePlayer();
    setStatus(e.error === 'not-allowed' ? 'Telefonen stoppade uppläsningen. Tryck på knappen igen.' : 'Uppläsningen fungerade inte på den här telefonen.');
  };
  keepUtterance(u);
  return u;
}
// Telefonens röst går inte att spola. Vi räknar ut ungefär var den är och börjar om från meningen som lästes då.
function deviceBack(secs) {
  const d = device;
  if (!d?.at || d.wait || deviceHeld) return;
  let i = d.i, at = deviceChars(d) - secs * PER_SEC(d.list[i].lang);
  while (at < 0 && i > 0) at += d.list[--i].c.length;
  const part = d.list[i];
  let cut = 0;
  for (const m of part.c.matchAll(SPOKEN_SENTENCES)) if (m.index <= at) cut = m.index;
  if (cut) d.list.splice(i++, 1, { ...part, c: part.c.slice(0, cut) }, { ...part, c: part.c.slice(cut) });
  voiceAlive();
  d.run++; synth.cancel();
  devicePlay(d, i, true);
}
// Safari kan slänga uppläsningar som inget pekar på, och då kommer aldrig onend.
const liveUtterances = [];
function keepUtterance(u) { liveUtterances.push(u); if (liveUtterances.length > 30) liveUtterances.shift(); }

let narrationId = 0; // ökar när användaren trycker Stopp, så att sena tillägg inte läses upp
function stopSpeaking() { narrationId++; tours.stopClip(); voice.pending = null; deviceHeld = device = null; synth?.cancel(); cloudStop(); hidePlayer(); }

// Lägg till text efter det som redan läses upp (utan att avbryta).
function deviceSpeakMore(text) {
  if (!synth || !text) return;
  const c = cleanForSpeech(text), lang = speechLang();
  if (!c) return;
  const line = { c, lang, voice: pickVoice(lang) };
  const going = device && !$('#player').hidden;
  voiceAlive();
  $('#player').hidden = false;
  if (!going) { device = { list: [line], base: 0, i: 0, at: 0, pos: 0, run: 0, wait: false }; devicePlay(device, 0); return; }
  device.list.push(line);
  if (!device.wait) deviceQueue([deviceLine(device, device.list.length - 1)]);
}

// Knappen i spelaren. Inspelat ljud spolas exakt, telefonens röst börjar om från en mening ungefär så långt bak.
const BACK_S = 10;
function speechBack() { if (!tours.clipBack(BACK_S)) { if (cloudPlaying) cloudBack(BACK_S); else deviceBack(BACK_S); } }
// Tystar appens egen röst men låter ett inspelat ljud vara.
function hushVoice() { narrationId++; deviceHeld = device = null; synth?.cancel(); cloudStop(); }

function eventsSentence(max = 2) {
  const ev = (state.events || []).filter((e) => e.date).sort((a, b) => a.dist - b.dist).slice(0, max);
  if (!ev.length) return '';
  const parts = ev.map((e) => `År ${fmtEventDate(e.date)}: ${e.label}, ${fmtDist(e.dist).replace(' km', ' kilometer').replace(' m', ' meter')} härifrån`);
  return `${ev.length > 1 ? 'Historiska händelser' : 'En historisk händelse'} i närheten. ${parts.join('. ')}.`;
}
// När rösten senast gav livstecken. Telefonen tappar ibland "klart"-signalen, till exempel när en annan app tar över ljudet,
// och då skulle appen annars tro att den pratar för alltid.
let voiceAt = 0;
function voiceAlive() { voiceAt = Date.now(); }
function voiceStuck() {
  const quiet = Date.now() - voiceAt;
  return isSpeaking() && !tours.busy() && quiet > (synth?.speaking ? 150000 : 45000);
}
function showPlayer(label, pause = false, back = true) { voiceAlive(); $('#player-back').hidden = !back; $('#player-label').textContent = label; const p = $('#player-pause'); p.hidden = !pause; p.textContent = 'Paus'; $('#player').hidden = false; updateDrive(); }
function hidePlayer() { $('#player').hidden = true; updateDrive(); if (voice.pending) { const k = voice.pending; voice.pending = null; setTimeout(() => listenCommand(k), 350); } }

// ---------- Röst och AI via appens server ----------
// Testare som ägaren har gett fri tillgång behöver ingen egen nyckel. Servern (firebase/functions, se PR 25)
// håller reda på hur mycket som är kvar. Nekar den används telefonens röst och de vanliga texterna i stället.
// En egen nyckel går alltid före.
const server = { access: { on: false }, quietUntil: 0, reason: '' };
// Testare har en kostnadsgräns. När den är nådd stängs allt som kostar av på en gång, tills ägaren fyller på (då får potten nytt id).
const TEST_OUT = 'test-out', TEST_TOLD = 'test-told';
const testOut = () => { const p = server.access.paid; return p?.plan === 'test' && !server.access.owner && (p.spent >= p.pot * 0.99 || localStorage.getItem(TEST_OUT) === p.id); };
// Berättar det en gång, men aldrig under körning eller mitt i en upplevelse. Då kommer det nästa gång appen öppnas.
function tellTestOut() {
  const id = testOut() && server.access.paid.id;
  if (!id || localStorage.getItem(TEST_TOLD) === id || isDriving() || tours.busy() || document.querySelector('dialog[open]')) return;
  localStorage.setItem(TEST_TOLD, id);
  testSpent();
}
const serverOn = () => server.access.on && !testOut() && Date.now() > server.quietUntil && navigator.onLine !== false;
const serverPaid = () => serverOn() && (server.access.owner || server.access.paid?.until > Date.now());
// Provet: en timmes användning med allt, en gång per konto. Samma tal som TRIAL i firebase/functions/usage.js.
const TRIAL = { ms: 3600000, gap: 30 * 60000, read: 2 * 60000, stories: 20, pot: 2e6 };
const trialOver = (t = {}) => t.ms >= TRIAL.ms || t.used >= TRIAL.stories || t.spent >= TRIAL.pot;
const serverTrial = () => serverOn() && !serverPaid() && !trialOver(server.access.trial);
const canTranslate = () => !!cloudCfg().gkey || serverPaid() || serverTrial();
const canAI = () => !!aiKey() || serverPaid() || serverTrial();
async function loadAccess() {
  const n = server.load = (server.load || 0) + 1;
  server.quietUntil = 0; server.reason = '';
  const x = await cloud.premiumAccess().catch(() => ({ on: false }));
  if (n === server.load) { server.access = x; tellTestOut(); }
}

// Hämtar hur mycket som är kvar, utan att börja fråga servern igen om den nyss sa nej.
const refreshAccess = () => cloud.premiumAccess().then((x) => { server.access = x; }, () => {}).then(renderAccount);
async function askServer(name, data, ms) {
  try {
    const r = await cloud.callServer(name, data, ms);
    server.reason = '';
    if (r.trial) server.access.trial = r.trial;
    return r;
  } catch (e) {
    // Potten är slut, taket är nått eller tillgången har gått ut: fråga inte igen på en stund.
    if (['closed', 'login', 'verify', 'paid', 'trial', 'trials', 'pot', 'month', 'day'].includes(e.reason)) {
      server.reason = e.reason;
      server.quietUntil = Date.now() + 15 * 60000;
      if (e.reason === 'pot' && server.access.paid?.plan === 'test') localStorage.setItem(TEST_OUT, server.access.paid.id);
      refreshAccess().then(tellTestOut);
    }
    throw e;
  }
}
// Skickar en fråga till Gemini: med egen nyckel direkt (body), annars via servern (ask).
async function gemini(body, ask, ms) {
  if (!aiKey()) return (await askServer('aiText', { ...ask, lang: state.lang }, ms + 5000)).text;
  for (const [i, model] of AI_MODELS.entries()) {
    try {
      const res = await getJSON(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKey() }, body: JSON.stringify(body),
      }, ms);
      const text = (res.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (text) return text;
    } catch (e) { if (i === AI_MODELS.length - 1 || !/HTTP 404/.test(e.message)) throw e; }
  }
  return '';
}
const plainText = (t) => t.replace(/[*#_`]/g, '').trim();

// ---------- Naturlig röst (Microsoft Azure) ----------
// Nyckeln skrivs in under inställningar och sparas bara i telefonen (localStorage), aldrig i koden.
// Texten delas i bitar som hämtas samtidigt, så att uppläsningen kan börja efter första biten.

const audio = makePlayer();
audio.preload = 'auto';
audio.addEventListener('timeupdate', () => voiceAlive());
let cloudQueue = [];   // [{ promise: Promise<url> }]
let cloudPlaying = false;
let cloudNow = null, cloudPast = []; // biten som läses och de som är lästa, så att det går att hoppa tillbaka
let cloudGen = 0;
let audioUnlocked = false;

const cloudCfg = () => ({
  provider: localStorage.getItem('tts-provider') || (localStorage.getItem('azure-key') ? 'azure' : 'google'),
  key: localStorage.getItem('azure-key') || '',
  region: localStorage.getItem('azure-region') || 'swedencentral',
  voice: localStorage.getItem('azure-voice') || 'sv-SE-SofieNeural',
  gkey: localStorage.getItem('google-key') || '',
  gvoice: localStorage.getItem('google-voice') || '',
});
// Berättelsen som hämtades precis innan provet tog slut får läsas upp.
const voiceFor = () => cloudEnabled() || (cloudCfg().provider === 'google' && serverOn() && Date.now() - (server.access.trial?.story || 0) < TRIAL.read);
function cloudEnabled() {
  const c = cloudCfg();
  return c.provider === 'google' ? !!c.gkey || serverPaid() || serverTrial() : c.provider === 'azure' ? !!c.key && c.voice.slice(0, 2) === state.lang : false;
}

// Kort tyst ljud som spelas i själva trycket, så att telefonen tillåter ljud efteråt.
function silentWav() {
  const n = 800, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function unlockAudio() {
  if (audioUnlocked || !cloudEnabled()) return;
  audioUnlocked = true;
  audio.src = silentWav();
  audio.play().catch(() => { audioUnlocked = false; });
}

function ssmlEscape(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

async function googleFetch(text) {
  const { gkey } = cloudCfg();
  let { gvoice } = cloudCfg();
  if (voiceLang(gvoice) !== ttsLang()) gvoice = '';
  const languageCode = ttsLang();
  if (!gkey) {
    const { audio: mp3 } = await askServer('aiSpeak', { text, lang: languageCode }, 15000);
    return mp3Url(mp3);
  }
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(gkey)}`, {
    method: 'POST',
    signal: AbortSignal.timeout?.(12000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { text }, voice: gvoice ? { languageCode, name: gvoice } : { languageCode }, audioConfig: { audioEncoding: 'MP3' } }),
  });
  if (!r.ok) {
    const msg = (await r.json().catch(() => ({})))?.error?.message || '';
    throw new Error(r.status === 403 ? 'Nyckeln godtogs inte eller tjänsten är inte påslagen' : r.status === 429 ? 'Gratiskvoten är slut för tillfället' : `Fel ${r.status} ${msg.slice(0, 80)}`);
  }
  return mp3Url((await r.json()).audioContent);
}
const mp3Url = (b64) => URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' }));

// Hämtar Googles röster på valt språk till inställningarna, de mest naturliga först.
async function loadGoogleVoices() {
  const { gkey, gvoice } = cloudCfg();
  const sel = $('#google-voice');
  const st = $('#google-key-status');
  const status = (t, cls) => { if (st) { st.textContent = t; st.className = `meta key-status ${cls || ''}`; } };
  if (!gkey) { sel.innerHTML = '<option value="">Skriv in nyckeln först</option>'; status('Ingen nyckel inlagd.'); return; }
  status('Kontrollerar nyckeln…');
  try {
    const lang = ttsLang();
    const res = await getJSON(`https://texttospeech.googleapis.com/v1/voices?languageCode=${lang}&key=${encodeURIComponent(gkey)}`);
    const rank = (n) => (/Chirp3-HD/.test(n) ? 0 : /Chirp/.test(n) ? 1 : /Neural2|Studio/.test(n) ? 2 : /Wavenet/.test(n) ? 3 : 4);
    const voices = (res.voices || []).filter((v) => v.languageCodes.includes(lang)).sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
    if (!voices.length) { sel.innerHTML = '<option value="">Inga röster hittades</option>'; status('Nyckeln fungerar, men inga röster hittades.', 'bad'); return; }
    status('✓ Nyckeln fungerar.', 'ok');
    const chosen = voices.some((v) => v.name === gvoice) ? gvoice : voices[0].name;
    localStorage.setItem('google-voice', chosen);
    sel.innerHTML = voices.map((v) => `<option value="${esc(v.name)}" ${v.name === chosen ? 'selected' : ''}>${esc(v.name.replace(/^[a-z]{2,3}-[A-Z]{2}-/, ''))} (${v.ssmlGender === 'FEMALE' ? 'kvinna' : v.ssmlGender === 'MALE' ? 'man' : '–'})</option>`).join('');
  } catch {
    sel.innerHTML = '<option value="">Kunde inte hämta röster – kontrollera nyckeln</option>';
    status('Nyckeln fungerar inte. Kontrollera att Text-to-Speech API är påslaget och att nyckeln får användas på den här sidan.', 'bad');
  }
}

async function cloudFetch(text) {
  if (cloudCfg().provider === 'google') return googleFetch(text);
  const { key, region, voice } = cloudCfg();
  const lang = voice.slice(0, 5);
  const ssml = `<speak version="1.0" xml:lang="${lang}"><voice name="${voice}">${ssmlEscape(text)}</voice></speak>`;
  const r = await fetch(`https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    signal: AbortSignal.timeout?.(12000),
    headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3' },
    body: ssml,
  });
  if (!r.ok) throw new Error(r.status === 401 ? 'Nyckeln godtogs inte' : r.status === 429 ? 'Gratiskvoten är slut för tillfället' : `Fel ${r.status}`);
  return URL.createObjectURL(await r.blob());
}

function cloudChunks(text) {
  const parts = cleanForSpeech(text).match(SPOKEN_SENTENCES) || [];
  const chunks = [];
  for (const p of parts) {
    // Första biten hålls kort så att rösten kommer igång snabbt.
    const limit = chunks.length <= 1 ? 160 : 600;
    if (chunks.length && (chunks[chunks.length - 1] + p).length < limit) chunks[chunks.length - 1] += p;
    else chunks.push(p);
  }
  return chunks.filter((c) => c.trim());
}

function cloudEnqueue(text) {
  const gen = cloudGen;
  for (const c of cloudChunks(text)) cloudQueue.push({ text: c, promise: cloudFetch(c), gen });
  if (!cloudPlaying) cloudPlayNext();
}

async function cloudPlayNext(from = 0) {
  const item = cloudNow = cloudQueue.shift();
  if (!item) { cloudPlaying = false; hidePlayer(); return; }
  cloudPlaying = true;
  try {
    const url = item.url = await item.promise;
    if (item.gen !== cloudGen) return;
    if (micBusy()) { await micQuiet(); if (item.gen !== cloudGen) return; }
    audio.src = url;
    audio.onloadedmetadata = () => { audio.onloadedmetadata = null; item.dur = audio.duration || 0; if (from) audio.currentTime = from; };
    audio.onended = () => { cloudPast.push(item); cloudPlayNext(); };
    await audio.play();
  } catch (e) {
    if (item.gen !== cloudGen || cloudNow !== item) return;
    // Reserv: läs resten med telefonens röst och berätta varför.
    console.warn('Molnröst', e);
    setStatus(e?.reason && server.reason ? 'Naturlig röst är slut för tillfället, så telefonens röst används.' : /not allowed|user didn|NotAllowed/i.test(String(e?.message || e?.name)) ? 'Tryck på knappen igen för att starta ljudet.' : `Molnrösten svarade inte (${String(e.message).slice(0, 60)}), så telefonens röst används.`);
    const rest = [item.text, ...cloudQueue.filter((q) => q.gen === item.gen).map((q) => q.text)].join(' ');
    const read = lengthOf(cloudPast.map((p) => p.text));
    cloudQueue = [];
    cloudPlaying = false;
    deviceSpeak(rest, $('#player-label').textContent);
    if (device) device.base = read;
  }
}

function cloudBack(secs) {
  if (!cloudNow?.dur) return; // hämtas fortfarande
  let item = cloudNow, at = audio.currentTime - secs;
  if (at >= 0 || !cloudPast.length) { audio.currentTime = Math.max(0, at); return; }
  while (at < 0 && cloudPast.length) { cloudQueue.unshift(item); item = cloudPast.pop(); at += item.dur; }
  cloudQueue.unshift(item);
  cloudPlayNext(Math.max(0, at));
}
function cloudSpeak(text, label) {
  cloudStop();
  deviceHeld = device = null;
  if (synth?.speaking) synth.cancel();
  showPlayer(label);
  cloudEnqueue(text);
}
function cloudSpeakMore(text) {
  $('#player').hidden = false;
  cloudEnqueue(text);
}
function cloudStop() {
  cloudGen++;
  for (const q of [...cloudPast, cloudNow]) if (q?.url) URL.revokeObjectURL(q.url);
  cloudPast = []; cloudNow = null;
  cloudQueue = [];
  cloudPlaying = false;
  audio.pause();
}

// ---------- Röst in (frågor) ----------

function setupMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('#btn-mic');
  if (!SR) { btn.hidden = true; return; }
  let rec = null;
  btn.addEventListener('click', () => {
    unlockSpeech();
    if (rec) { rec.stop(); return; }
    stopSpeaking();
    rec = new SR();
    rec.lang = speechLang();
    rec.interimResults = false;
    btn.classList.add('listening');
    $('#ask-input').placeholder = 'Jag lyssnar…';
    rec.onresult = (e) => {
      $('#ask-input').value = e.results[0][0].transcript;
      ask($('#ask-input').value);
    };
    const done = () => { btn.classList.remove('listening'); $('#ask-input').placeholder = 'Fråga något om platsen…'; rec = null; };
    const r = rec;
    rec.onend = () => { micClosed(r); done(); };
    rec.onerror = done;
    micOpen(r);
    try { rec.start(); } catch { micClosed(r); done(); }
  });
}

// ---------- Prata med appen: svara med rösten utan att röra telefonen ----------
// Efter att reseguiden föreslagit en plats lyssnar appen några sekunder: "ja" navigerar dit,
// "berätta mer" läser mer, "nej" eller "tyst" avbryter. I körläget finns också en mikrofonknapp.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const voice = { pending: null, rec: null, at: 0 };
const voiceReplyOn = () => !!SR && localStorage.getItem('voice-reply') !== 'off';
// Frågan om mikrofonen ska komma när man trycker, inte mitt i ett röstsvar under körning.
let micAsked = false;
async function prepareMic() {
  if (micAsked || !voiceReplyOn() || !navigator.mediaDevices?.getUserMedia) return;
  micAsked = true;
  try {
    const st = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null);
    if (st?.state === 'granted') return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    mic.freeAt = Date.now() + MIC_SETTLE_MS;
  } catch { micAsked = false; }
}
const CMD = {
  yes: /^(ja|jo|japp|jajamän|javisst|absolut|gärna|åk dit|åka dit|kör dit|okej|ok|yes|yeah|yep|sure|gerne)(?!\p{L})/iu,
  // Hela svaret ska vara ett ja. Prat i bilen och radion börjar ofta med "jag" eller "ja" utan att vara ett svar till appen.
  onlyYes: /^((ja|jo|japp|jajamän|javisst|visst|absolut|gärna|tack|okej|ok|(jag vill |vill |vi |du kan )?(åka?|åker|köra?) dit|kör på|det vill (jag|vi)|(jag|vi) vill( det)?|yes|yeah|yep|sure|please|let['’]?s go|go there|take me there|bitte|gerne|klar|na klar|fahr hin)([\s,.!]+|$))+$/iu,
  more: /(berätta mer|mer om|mera|mer\b|tell me more|more|mehr|erzähl mehr)/i,
  no: /^(nej|nä+|inte|no|nope|nein|nicht jetzt|tyst|stopp|sluta|stop|quiet|ruhe)(?!\p{L})/iu,
  not: /(^|[^\p{L}])(inte|aldrig|nej|not|don['’]?t|never|nicht|kein\p{L}*)(?!\p{L})/iu, // "jag vill inte" är ett nej
  // Hela svaret är ett nej. Telefonen hör ofta ett kort "nej" som "hej" eller "ej".
  onlyNo: /^((hej|ej|nix|näpp|nej ?då|nej ?tack|nehej|tack|hoppa över( den)?|skippa( den)?|strunta i (det|den)|(vi )?(kör|åk|åker) vidare|fortsätt|nästa|en annan gång|skip( it)?|keep (going|driving)|next|never ?mind|weiter|weiterfahren)([\s,.!]+|$))+$/iu,
  next: /(^|[^\p{L}])(nästa|en annan|ett annat|något annat|next|another( one)?|nächste[rs]?|andere[rs]?)(?!\p{L})/iu,
  where: /(var är jag|berätta om platsen|where am i|wo bin ich)/i,
  guideOn: /(starta|slå på|sätt på) (reseguiden|guiden)|(start|turn on) the guide/i,
  guideOff: /(stäng av|stoppa|slå av) (reseguiden|guiden)|(stop|turn off) the guide/i,
};
const LISTEN_MS = 10000;
// again: andra försöket på samma fråga, när det första bara gav tystnad, radioprat eller något appen inte förstod.
function listenCommand(kind = 'free', again = false) {
  if (!SR || voice.rec) return;
  const rec = new SR();
  voice.rec = rec;
  voice.at = Date.now();
  rec.lang = speechLang();
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  setListening(true);
  let heard = false, missed = false, err = '';
  const offer = kind === 'offer' && guide.offer;
  const stopAt = setTimeout(() => { try { rec.stop(); } catch { /* ok */ } }, LISTEN_MS);
  rec.onresult = (e) => {
    heard = true;
    const alts = Array.from(e.results[0]).map((a) => a.transcript.trim().toLowerCase());
    voiceNote(`Jag hörde: "${alts[0] || ''}"`);
    missed = handleCommand(alts, kind) === MISSED;
  };
  const done = () => {
    clearTimeout(stopAt);
    if (voice.rec !== rec) return;
    voice.rec = null;
    setListening(false);
    if (heard && !missed) return;
    if (offer && !again && (missed || !err || err === 'no-speech')) {
      setTimeout(() => { if (guide.offer === offer && !isSpeaking()) listenCommand(kind, true); }, 400);
      return;
    }
    if (missed) return;
    if (/not-allowed|service-not-allowed/.test(err)) voiceNote('Appen får inte använda mikrofonen. Tryck på 🎤 och välj Tillåt.');
    else if (err !== 'aborted' && kind !== 'free' && guide.offer) voiceNote('Jag hörde inget svar. Tryck på Åk dit, eller på 🎤 och säg ja.');
    else updateDrive();
  };
  rec.onend = () => { micClosed(rec); done(); };
  rec.onerror = (e) => { err = e.error || ''; done(); };
  micOpen(rec);
  try { rec.start(); } catch (e) { err = e.name || ''; micClosed(rec); done(); }
}
// Kort text om vad rösten uppfattade, i körläget och i förslagsrutan.
function voiceNote(t) {
  if (drive.on) $('#drive-said').textContent = t;
  const h = $('#offer-listen');
  if (h && guide.offer) { h.textContent = t; h.hidden = false; }
}
function setListening(on) {
  sceneClock();
  document.body.classList.toggle('listening', on);
  const m = $('#drive-mic');
  if (m) { m.classList.toggle('on', on); m.setAttribute('aria-pressed', String(on)); }
  const hint = $('#offer-listen');
  if (hint && on) { hint.textContent = guide.offer?.near ? '🎤 Lyssnar: säg ja, nej eller nästa' : '🎤 Lyssnar: säg ja, nej eller berätta mer'; hint.hidden = false; }
  if (on && drive.on) $('#drive-said').textContent = guide.offer?.near ? 'Jag lyssnar… Säg ja, nej eller nästa.' : guide.offer ? 'Jag lyssnar… Säg till exempel "ja", "berätta mer", "nej" eller "var är jag".' : 'Jag lyssnar… Säg till exempel "närmaste restaurang", "närmaste rastplats" eller "var är jag".';
}
// Telefonen hör ofta ett kort "ja" som "jag", så det räknas när det är hela svaret. På språk med egen ordlista
// (se i18n.hear) är bara ja-ordet översatt, så där räcker det att svaret är kort och börjar med ja.
function saidYes(a) {
  if (CMD.onlyYes.test(a) || /^jag[.!]?$/i.test(a)) return true;
  return !['sv', 'en', 'de'].includes(state.lang) && CMD.yes.test(a) && a.split(/\s+/).length <= 4;
}
// Ett nej mitt i ett kort svar räknas också: "jag sa nej", "men nej tack".
function saidNo(a) {
  if (CMD.no.test(a) || (CMD.onlyNo.test(a) && !/^tack[.!]?$/i.test(a))) return true;
  return CMD.not.test(a) && !/(varför inte|why not|warum nicht)/i.test(a) && (a.split(/\s+/).length <= 5 || CMD.yes.test(a) || CMD.more.test(a) || /^(jag|vi) (vill|ska) /i.test(a));
}
const MISSED = 'missed'; // svaret på frågan gick inte att förstå
function handleCommand(alts, kind) {
  const t = alts[0] || '';
  const heard = alts.map((a) => i18n.hear(a));
  const any = (re) => heard.some((a) => re.test(a));
  const o = guide.offer;
  // "Nästa" säger nej till ett föreslaget ställe men vill höra om nästa. Annars betyder det att guiden ska fortsätta.
  if (o?.near && heard.some((a) => !CMD.not.test(a) && (CMD.next.test(a) || CMD.more.test(a)))) return nextNear();
  const seek = drive.on && heard.map(nearKind).find(Boolean);
  if (seek) return findNear(seek);
  if (o) {
    // Den tolkning som telefonen är säkrast på gäller först.
    for (const a of heard) {
      if (saidNo(a)) {
        tasteFeedback(guide.offer, -1); hideOffer(); stopSpeaking();
        speak('Okej, då fortsätter vi.', 'Reseguide'); // annars märks det inte att svaret gick fram
        return;
      }
      if (CMD.more.test(a)) return tellMore(guide.offer);
      if (saidYes(a)) return goOffer(true);
    }
  }
  if (any(CMD.no)) { stopSpeaking(); return; }
  if (any(CMD.guideOn)) return guide.on ? speak('Reseguiden är redan på.', 'Reseguide') : toggleGuide();
  if (any(CMD.guideOff)) return guide.on ? toggleGuide() : null;
  if (any(CMD.where)) return whereAmI();
  if (any(/(vad händer|på gång|evenemang|what's on|events)/i)) return speak(happeningsNarration(), 'På gång');
  if (any(LAND_RE)) return speakableLand(heard.find((a) => LAND_RE.test(a))).then((txt) => speak(txt, 'Typiskt för landet'));
  if (any(/(utflykt|förslag på tur|vad kan vi göra|outing|day trip)/i)) {
    outing.where = ''; outing.placeText = null; // sagt i bilen gäller platsen där man är, om man inte säger en ort
    parseOuting(t);
    trip.mode = 'utflykt';
    const back = drive.on;
    return planOuting().then(() => { if (!outing.plan && !outing.error) return; if (!back) setView('resa'); speak(outing.plan ? outingNarration() : outing.error, 'Utflykt'); });
  }
  if (any(CMD.more)) return whereAmI();
  // Allt annat blir en fråga om platsen, och svaret läses upp.
  if (kind === 'free' && (t.split(' ').length >= 2 || (state.lang === 'zh' && t.length >= 3))) {
    const back = drive.on;
    return ask(t, { read: true }).then(() => { if (back) { $('#drive').hidden = false; updateDrive(); } });
  }
  if (kind === 'free') speak('Jag uppfattade inte det. Säg till exempel ja, berätta mer eller var är jag.', 'Röst');
  return MISSED;
}
async function tellMore(o) {
  if (o?.near) return nextNear();
  if (!o?.toldMore) tasteFeedback(o, 0.5);
  stopSpeaking();
  armOffer();
  const id = narrationId;
  if (o.toldMore) { speak(`Det var allt jag vet om ${o.name}. Tryck på Åk dit om du vill åka dit.`, o.name); return; }
  o.toldMore = true;
  if (drive.scene) drive.scene.hold = true; // frågan stängs inte medan texten hämtas
  updateDrive();
  let text = '';
  try {
    const w = o.wiki ? parseWikiUrl(o.wiki) : null;
    text = !w && o.about ? o.about : await spokenSummary(w || { lang: state.lang, title: o.name });
  } catch { /* ingen text */ }
  text ||= o.about || '';
  const body = text ? (storyOn() ? await maybeStory(`${o.name}. ${text}`) : `${o.name}. ${text}`) : `Jag hittade inte mer om ${o.name}.`;
  if (drive.scene) drive.scene.hold = false;
  if (id !== narrationId || guide.offer !== o) return; // svarade nej, tryckte Tyst eller åkte medan texten hämtades
  // Hinner man köra förbi medan texten läses ställs inte frågan igen.
  const here = scenePos(), lane = o.ahead && here && laneAt(here.lat, here.lon);
  if (lane && !lane.inTime(o, body.length / 14 + 20)) speak(body, o.name);
  else {
    voice.pending = voiceReplyOn() ? 'offer' : null;
    speak(`${body}${here ? ` Det ligger ${spokenDist(distKm(here.lat, here.lon, o.lat, o.lon))}.` : ''} Vill du åka dit?`, o.name);
  }
  updateDrive();
}

// ---------- Frågor ----------
// Antagande: utan en betald AI-tjänst svarar appen genom att leta i texterna den redan har hämtat
// (Wikipedia, Wikidata, OSM) och genom en sökning på Wikipedia. Ett AI-svar kan kopplas in senare.

const STOP = new Set('a och att av den det de du din ditt dina en ett för från har hur i jag kan med man mig min mitt mina när heter heta hette kallas någon något om på som till var vad vem vilka vilken vilket är år the a an of in on at to is are was what who when where how why which there here this that do does did about tell me my your name named called berätta finns fanns här platsen stället'.split(' '));

// Frågor om användaren själv ("Vad heter min granne?") kan ingen källa om platsen svara på. "Min stad" går bra.
const PERSONAL = /(^|[^\p{L}])(min|mitt|mina|my|mein|meine|meinen|meiner|mi|mis|mój|moja|moje|mon|ma|mes|meu|minha|meus|minhas)(?=[^\p{L}]|$)(?!\s+(kommun|stad|ort|by|plats|trakt|närhet|town|city|area))|我的|मेरे|मेरी|मेरा/iu;

function keywords(q) {
  const min = state.lang === 'zh' ? 1 : 2;
  return q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter((w) => w.length > min && !STOP.has(w));
}

function intent(q) {
  const s = i18n.hear(q).toLowerCase();
  if (/(hur många|invånare|bor det|befolkning|population|inhabitants)/.test(s)) return 'befolkning';
  if (/(var är jag|vilken (stad|ort|kommun)|vart är jag|hör (det|detta|jag) till|where am i)/.test(s)) return 'var';
  if (/(sevärd|att se|se här|titta på|besöka|turist|attraktion|museum|sights?)/.test(s)) return 'sevart';
  if (/(hänt|händelse|slag |krig|happened)/.test(s)) return 'handelser';
  if (/(grundad|hur gammal|founded)/.test(s)) return 'grundad';
  if (/(historia|history)/.test(s)) return 'historia';
  return null;
}

function corpus() {
  const docs = [];
  const ca = state.cityArticle;
  if (ca) {
    docs.push({ src: ca.title, url: ca.url, text: ca.intro });
    for (const [h, t] of Object.entries(ca.sections)) docs.push({ src: `${ca.title} – ${h}`, url: ca.url, text: t });
  }
  for (const p of state.nearby) docs.push({ src: p.title, url: p.url, text: p.extract });
  for (const e of state.events || []) docs.push({ src: e.label, url: e.url, text: `${e.label}${e.date ? ' (' + fmtEventDate(e.date) + ')' : ''}. ${e.desc}` });
  return docs;
}

const stems = (q) => [...new Set(keywords(q).map((w) => w.slice(0, Math.max(4, Math.min(w.length, 6)))))];
const matches = (kws, text) => { const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u); return kws.filter((k) => words.some((w) => w.startsWith(k))).length; };
// Hur många av frågans ord som texten måste ha: båda om de är två, annars minst sex av tio.
const enough = (kws) => Math.max(Math.min(2, kws.length), Math.ceil(kws.length * 0.6));
function searchLocal(q) {
  const kws = stems(q);
  if (!kws.length || PERSONAL.test(q)) return [];
  const hits = [];
  for (const d of corpus()) {
    const sentences = d.text.replace(/\n+/g, ' ').match(/[^.!?。！？।؟]+[.!?。！？।؟]+/g) || [];
    sentences.forEach((sen, i) => {
      const text = (sen + (sentences[i + 1] || '')).trim(), own = matches(kws, sen), all = matches(kws, text);
      // Ett enda gemensamt ord av flera räcker inte, då handlar texten oftast om något annat.
      if (own && matches(kws, `${text} ${d.src}`) >= enough(kws)) hits.push({ score: all + own / 10 + (matches(kws, d.src) ? 0.5 : 0), text, src: d.src, url: d.url });
    });
  }
  // Två träffar i rad i samma text delar en mening. Då räcker den första.
  return hits.sort((a, b) => b.score - a.score).filter((h, i, all) => !all.slice(0, i).some((x) => x.text.includes(h.text) || h.text.includes(x.text))).slice(0, 2);
}

async function searchWikipedia(q) {
  const kw = keywords(q).join(' ');
  if (!kw || PERSONAL.test(q)) return null;
  const where = state.settlement?.name || '';
  const res = await wikiApi(state.lang, { action: 'query', list: 'search', srsearch: `${kw} ${where}`.trim(), srlimit: '1' });
  const hit = res.query?.search?.[0];
  if (!hit) return null;
  const ex = await wikiApi(state.lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '3', titles: hit.title });
  const page = ex.query?.pages?.[0];
  // Den bästa träffen kan ändå handla om något helt annat än frågan.
  const kws = stems(q);
  if (!page?.extract || !(matches(kws, page.title) || matches(kws, page.extract) >= enough(kws))) return null;
  return { title: page.title, text: page.extract, url: wikiUrl(state.lang, page.title) };
}

let askRun = 0;
async function ask(question, opts = {}) {
  question = question.trim();
  if (!question) return;
  const run = ++askRun; // ett långsamt svar får inte skriva över svaret på en nyare fråga
  unlockSpeech();
  setView('fraga', { read: false });
  const box = $('#answer');
  box.innerHTML = `<div class="card"><h2>${esc(question)}</h2><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>`;
  if (state.lat != null && !state.corePromise) await waitFor(() => state.corePromise, 30000);
  if (state.corePromise) await state.corePromise;
  if (run !== askRun) return;
  if (state.lat == null && !canAI()) {
    const t = 'Jag vet inte var du är än. Tryck på Var är jag? först.';
    box.innerHTML = `<div class="card"><h2>${esc(question)}</h2><p class="answer">${t}</p><button type="button" class="primary small" data-view="har">Här</button></div>`;
    if (autoRead() || opts.read) speak(t, 'Svar');
    return;
  }
  const it = intent(question);
  // Med en AI-nyckel svarar Gemini utifrån allt appen vet om platsen.
  if (canAI()) {
    try {
      const a = await askAI(question);
      if (run !== askRun) return;
      if (a) {
        box.innerHTML = `<div class="card"><h2>${esc(question)}</h2><p class="answer">${esc(a)}</p><p class="meta">Svar från Google Gemini, byggt på Wikipedia och kartdata om platsen. Kan innehålla fel.</p>${listenBtn(a)}</div>`;
        $('#ask-input').value = '';
        if (autoRead() || opts.read) speak(a, 'Svar');
        return;
      }
    } catch (e) { console.warn('AI', e); }
    if (run !== askRun) return;
  }
  if (['sevart', 'historia', 'handelser'].includes(it)) {
    $('#ask-input').value = '';
    return setView(it === 'handelser' ? 'historia' : it, { read: true });
  }
  let html = '';
  let spoken = '';
  if (it === 'befolkning' && state.cityEntity?.population) spoken = populationSentence();
  else if (it === 'var') spoken = belongsSentence();
  else if (it === 'grundad' && state.cityEntity?.founded) {
    const f = state.cityEntity.founded;
    const yr = /^\d{4}-\d\d-\d\d$/.test(f) ? f.slice(0, 4) : f;
    spoken = state.settlement?.type === 'kommun' || state.cityEntity.municipality
      ? `${state.cityEntity.label || state.settlement.name} blev kommun i nuvarande form ${/talet$/.test(yr) ? 'på ' : ''}${yr}.`
      : `${state.cityEntity.label || state.settlement?.name} grundades ${/talet$/.test(yr) ? 'på ' : ''}${yr.replace(/\.$/, '')}.`;
  }
  if (spoken) html = `<p class="answer">${esc(spoken)}</p>`;
  if (!spoken) {
    const local = searchLocal(question);
    if (local.length) {
      spoken = local.map((h) => h.text).join(' ');
      html = local.map((h) => `<p class="answer">${esc(h.text)}</p><p class="meta">Källa: <a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.src)}</a></p>`).join('');
    } else {
      let wiki = null;
      try { wiki = await searchWikipedia(question); } catch { /* ignorera */ }
      if (wiki) {
        spoken = wiki.text;
        html = `<p class="answer">${esc(wiki.text)}</p><p class="meta">Källa: <a href="${esc(wiki.url)}" target="_blank" rel="noopener">${esc(wiki.title)}</a></p>`;
      }
    }
  }
  if (run !== askRun) return;
  if (!spoken) {
    spoken = 'Jag hittade inget svar om den här platsen. Prova att fråga på ett annat sätt.';
    html = `<p class="answer">${esc(spoken)}</p>`;
  }
  box.innerHTML = `<div class="card"><h2>${esc(question)}</h2>${html}${listenBtn(spoken)}</div>`;
  $('#ask-input').value = '';
  if (autoRead() || opts.read) speak(spoken, 'Svar');
}

// ---------- AI-svar (Google Gemini) ----------
// Nyckeln sparas bara i telefonen. Frågan skickas tillsammans med det appen redan hämtat om platsen.
const AI_MODELS = ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
const aiKey = () => localStorage.getItem('ai-key') || '';
function aiContext() {
  const out = [];
  out.push(`Plats: ${state.settlement?.name || 'okänd'} (${belongsSentence()})`);
  if (state.lat != null) out.push(`Koordinater: ${state.lat.toFixed(4)}, ${state.lon.toFixed(4)}`);
  const ca = state.cityArticle;
  if (ca?.intro) out.push(`Om ${ca.title}: ${ca.intro.slice(0, 1500)}`);
  const sec = findSection(HISTORY_HEADS);
  if (sec) out.push(`Historia: ${sec.text.slice(0, 2500)}`);
  const e = state.cityEntity;
  if (e?.population) out.push(`Befolkning: ${e.population.value}${e.population.year ? ' (' + e.population.year + ')' : ''}`);
  const near = nearbyList().slice(0, 12).map((p) => `- ${p.title} (${fmtDist(p.dist)}): ${firstSentences(p.extract, 2)}`);
  if (near.length) out.push(`Artiklar i närheten:\n${near.join('\n')}`);
  const sights = sightsForView().slice(0, 15).map((x) => `- ${x.name} (${x.kind}, ${fmtDist(x.dist)})${x.desc ? ': ' + x.desc : ''}`);
  if (sights.length) out.push(`Sevärdheter:\n${sights.join('\n')}`);
  const ev = (state.events || []).slice(0, 20).map((x) => `- ${x.date ? fmtEventDate(x.date) + ': ' : ''}${x.label}${x.desc ? ' – ' + x.desc : ''} (${fmtDist(x.dist)})`);
  if (ev.length) out.push(`Historiska händelser i närheten:\n${ev.join('\n')}`);
  if (trip.to) out.push(`Användarens resa: till ${trip.to.name}${trip.stops.length ? ' via ' + trip.stops.map((x) => x.name).join(', ') : ''}.`);
  const ints = getInterests().map((id) => INTERESTS.find((i) => i.id === id)?.label).filter(Boolean);
  if (ints.length) out.push(`Användaren är intresserad av: ${ints.join(', ')}.`);
  return out.join('\n\n').slice(0, 14000);
}
async function askAI(question) {
  used('f.ai');
  const context = aiContext();
  const body = {
    systemInstruction: { parts: [{ text: `Du är Storiway, en reseguide som läses upp i bilen. Svara på ${aiLang()} i 2–5 meningar, i talspråk utan listor, rubriker eller markdown. Bygg svaret på underlaget om platsen. Om underlaget inte räcker får du använda allmän kunskap men säg då att du är osäker. Hitta aldrig på årtal eller namn. Står det i underlaget att något inte är verifierat ska du säga det.` }] },
    contents: [{ role: 'user', parts: [{ text: `Underlag om platsen där användaren är:\n${context}\n\nFråga: ${question}` }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
  };
  return plainText(await gemini(body, { kind: 'ask', context, question }, 20000));
}
// Berättarstil: AI:n gör om appens fakta till en berättelse, i den stil och längd du valt under ⚙.
const STORY_STYLES = {
  berattelse: 'Gör om underlaget till en levande berättelse, som en engagerad guide som berättar i bilen. Börja med det mest spännande. Måla upp hur det kan ha sett ut eller känts.',
  barn: 'Berätta för barn mellan 6 och 10 år. Använd enkla ord och korta meningar, lyft fram det som är spännande, konstigt eller roligt, och avsluta gärna med en fråga till barnen i bilen.',
  nord: 'Berätta för någon som älskar historia. Ta med årtal, personer, orsaker och sammanhang som finns i underlaget, och förklara varför det var viktigt.',
};
const storyCfg = () => ({ style: localStorage.getItem('story-style') || (!aiKey() && canAI() ? 'berattelse' : 'fakta'), len: localStorage.getItem('story-len') || 'kort' });
const storyOn = () => canAI() && storyCfg().style in STORY_STYLES;
const storyCache = new Map();
async function aiStory(facts) {
  const { style, len } = storyCfg();
  const k = `${style}|${len}|${facts}`;
  if (storyCache.has(k)) return storyCache.get(k);
  const words = len === 'lang' ? 'ungefär 200 ord' : 'ungefär 70 ord';
  const body = {
    systemInstruction: { parts: [{ text: `Du är Storiway, en reseguide vars text läses upp i bilen. ${STORY_STYLES[style]} Skriv på ${aiLang()}, ${words}, i talspråk utan listor, rubriker eller markdown. Använd bara fakta som finns i underlaget. Hitta aldrig på årtal, namn eller händelser. Avstånd och riktningar får du ta med om de står i underlaget.` }] },
    contents: [{ role: 'user', parts: [{ text: `Underlag:\n${facts.slice(0, 8000)}` }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: len === 'lang' ? 700 : 300 },
  };
  const text = plainText(await gemini(body, { kind: 'story', style, len, facts: facts.slice(0, 8000) }, 15000));
  if (text) storyCache.set(k, text);
  return text;
}
// Ger berättelsen om AI:n hinner, annars den vanliga texten.
async function maybeStory(facts, maxMs = 9000) {
  if (!storyOn() || !facts) return facts;
  const [plain, caveats] = places.splitCaveats(facts);
  const t = await Promise.race([aiStory(plain).catch(() => ''), new Promise((r) => setTimeout(() => r(''), maxMs))]);
  return t ? [t, caveats].filter(Boolean).join(' ') : facts;
}
async function checkAIKey() {
  const st = $('#ai-key-status');
  if (!st) return;
  if (!aiKey()) { st.textContent = 'Ingen AI-nyckel. Frågor besvaras med sökning i Wikipedia.'; st.className = 'meta key-status'; return; }
  st.textContent = 'Kontrollerar nyckeln…'; st.className = 'meta key-status';
  try {
    await getJSON(`https://generativelanguage.googleapis.com/v1beta/models/${AI_MODELS[0]}`, { headers: { 'x-goog-api-key': aiKey() } }, 10000);
    st.textContent = '✓ AI-nyckeln fungerar.'; st.className = 'meta key-status ok';
  } catch {
    st.textContent = 'AI-nyckeln fungerar inte. Kontrollera att Gemini API är påslaget och att nyckeln får användas på den här sidan.'; st.className = 'meta key-status bad';
  }
}

// ---------- Texter ----------

function belongsSentence() {
  const s = state.settlement;
  const a = state.place?.address || {};
  const spot = a.road || a.square || a.pedestrian || a.neighbourhood || '';
  const admin = state.admin.join(', ');
  if (s && ['stad', 'ort', 'by', 'liten by'].includes(s.type)) {
    const where = [a.suburb || a.city_district, s.name].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(state.lang === 'sv' ? ' i ' : ', ');
    return `Du är ${spot ? 'vid ' + spot + ', ' : ''}i ${where}. Platsen hör till ${s.name}${admin ? ' (' + admin + ')' : ''}.`;
  }
  if (s?.type === 'stadsdel') return `Du är ${spot ? 'vid ' + spot + ', ' : ''}i ${s.name}${admin ? ', ' + admin : ''}.`;
  const near = state.nearestTowns[0];
  // Utan svar från adresstjänsten vet vi inte om det är en tätort.
  if (!state.place) return `Jag kunde inte slå upp adressen just nu.${near ? ` Närmaste ${near.type === 'city' ? 'stad' : 'ort'} är ${near.name}, ${fmtDist(near.dist)} bort.` : ''}`;
  const area = [s?.type === 'kommun' ? s.name : null, ...state.admin].filter(Boolean).join(', ');
  const base = `Du är inte inne i någon tätort${area ? ', men i ' + area : ''}.`;
  return near ? `${base} Närmaste ${near.type === 'city' ? 'stad' : 'ort'} är ${near.name}, ${fmtDist(near.dist)} bort.` : base;
}

// Samma mening men utan parentes, för uppläsning.
function belongsSpoken() {
  return belongsSentence().replace(/ \(([^)]*)\)/, ', i $1');
}

function populationSentence() {
  const e = state.cityEntity;
  if (!e?.population) return '';
  return `I ${e.label || state.settlement?.name} bor ungefär ${fmtNum(e.population.value)} personer${e.population.year ? ' (' + e.population.year + ')' : ''}.`;
}

function firstSentences(text, n = 3) {
  const s = (text || '').replace(/\n+/g, ' ').match(/[^.!?。！？।؟]+[.!?。！？।؟]+/g) || [text || ''];
  return s.slice(0, n).join(' ').trim();
}

// "Visste du?" ska handla om platsen man är på. Wikipedia söks inom en mil, så här räknas bara det som ligger nära,
// och i andra hand artikeln om själva orten. p är alltid artikeln som meningen är hämtad ur.
const FACT_KM = 2;
const factNear = (p) => p === state.cityArticle || (p.dist != null && p.dist <= FACT_KM && state.nearby.includes(p));
const factsIn = (p, text) => (text.replace(/\n+/g, ' ').match(/[^.!?。！？।؟]+[.!?。！？।؟]+/g) || []).slice(1)
  .filter((s) => /\b(1\d{3}|20\d\d|\d+ ?(meter|m|km|år))\b/.test(s) && s.length < 260).map((s) => ({ s: s.trim(), p }));
function funFact() {
  // Har man rört sig eller bytt plats sedan faktan valdes gäller den kanske inte längre.
  if (state.fact && !factNear(state.fact.p)) state.fact = undefined;
  if (state.fact) return state.fact;
  let pool = nearbyList().filter((p) => readable(p) && factNear(p)).slice(0, 15).flatMap((p) => factsIn(p, p.extract));
  const ca = state.cityArticle;
  // Ortens första meningar står redan i kortet ovanför.
  if (!pool.length && !state.loading && readable(ca)) pool = factsIn(ca, ca.intro).filter(({ s }) => !firstSentences(ca.intro, 4).includes(s));
  const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  // Spara valet så att samma fakta visas och läses upp. Inget val sparas inte: artiklarna kan komma senare.
  if (pick) state.fact = pick;
  return pick;
}

function nearbyList() {
  return state.nearby.filter((p) => p.title !== state.cityArticle?.title);
}

function joinList(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} och ${items[items.length - 1]}`;
}

// Det som läses upp när man trycker på "Var är jag?".
function homeNarration() {
  const out = [belongsSpoken(), closestSentence()];
  const ca = state.cityArticle;
  if (ca) out.push(readable(ca) ? firstSentences(ca.intro, 3) : foreignArticle(ca));
  const pop = populationSentence();
  if (pop && !(ca && /invånare/.test(firstSentences(ca.intro, 3)))) out.push(pop.replace(/ \((\d{4})\)/, ', enligt siffror från $1'));
  const here = closest();
  const sights = sightsForView().filter((x) => !places.unproven(x) && x.name !== (here?.name || here?.title)).slice(0, 3).map((x) => x.name);
  if (sights.length) out.push(`I närheten finns ${joinList(sights)}.`);
  const ff = funFact();
  if (state.events?.length) out.push(eventsSentence());
  if (ff) out.push(`Visste du det här om ${ff.p.title}? ${ff.s}`);
  return out.filter(Boolean).join(' ');
}

function historyNarration() {
  const out = [];
  const sec = findSection(HISTORY_HEADS);
  if (sec && !readable(state.cityArticle)) out.push(foreignArticle(state.cityArticle));
  else if (sec) {
    const paras = sec.text.split(/\n+/).filter((p) => p.trim().length > 60);
    let txt = '';
    for (const p of paras) { if ((txt + p).length > 1400) break; txt += p + ' '; }
    out.push(txt || firstSentences(sec.text, 6));
  }
  const ev = (state.events || []).slice(0, 6).map((e) => `${e.date ? 'År ' + fmtEventDate(e.date) + ': ' : ''}${e.label}.`);
  if (ev.length) out.push(`Några historiska händelser i närheten. ${ev.join(' ')}`);
  if (!out.length) {
    const hist = historicPlaces().filter(readable).slice(0, 3);
    if (hist.length) out.push(hist.map((p) => firstSentences(p.extract, 2)).join(' '));
  }
  return out.join(' ') || (state.eventsFailed ? NO_ANSWER : 'Jag hittade ingen historik om den här platsen.');
}

const NO_ANSWER = 'Kartdatabasen svarar inte just nu. Försök igen om en liten stund.';
const retryCard = () => card('', `<p>${NO_ANSWER}</p><button type="button" class="primary small" data-retry="place">Försök igen</button>`);
function sightsNarration() {
  const list = sightsForView().filter((x) => !places.unproven(x)).slice(0, 6);
  if (!list.length) return state.sightsFailed ? NO_ANSWER : 'Jag hittade inga sevärdheter i närheten.';
  return `Här är sevärdheter i närheten. ${list.map((s) => `${s.name}, ${fmtDist(s.dist).replace('km', 'kilometer').replace(' m', ' meter')} bort.`).join(' ')}`;
}

// Kort översikt som läses när man öppnar fliken; resten väljer man själv.
function historyOverview() {
  const out = [];
  const sec = findSection(HISTORY_HEADS);
  if (sec && !readable(state.cityArticle)) out.push(foreignArticle(state.cityArticle));
  else if (sec) out.push(firstSentences(sec.text.split(/\n+/).filter((p) => p.trim().length > 60).join(' '), 3));
  const n = state.events?.length || 0;
  if (n) out.push(`Det finns ${n === 1 ? 'en historisk händelse' : n + ' historiska händelser'} i närheten. Tryck på en för att höra mer, eller välj Läs upp allt.`);
  else if (!sec) out.push(historicPlaces().length || state.oldPhotos?.length ? 'Tryck på något i listan för att höra mer.' : state.eventsFailed ? NO_ANSWER : 'Jag hittade ingen historik om den här platsen.');
  return out.join(' ');
}
function sightsOverview() {
  const all = sightsForView(), list = all.filter((x) => !places.unproven(x));
  if (!list.length && all.length) return 'Här finns bara tips från användare. De är inte verifierade. Tryck på ett för att höra mer.';
  if (!list.length) return state.sightsFailed ? NO_ANSWER : 'Jag hittade inga sevärdheter i närheten.';
  const names = list.slice(0, 3).map((x) => x.name);
  return `${list.length === 1 ? 'En sevärdhet' : list.length + ' sevärdheter'} i närheten${list.length > 3 ? ', bland annat' : ':'} ${joinList(names)}. Tryck på en för att höra mer.`;
}

// "Hör mer": en riktig sammanfattning av en händelse, sevärdhet eller plats.
const moreCache = new Map();
const moreItems = [];
function moreKey(item) { const i = moreItems.indexOf(item); return i >= 0 ? i : moreItems.push(item) - 1; }
async function wikiSummary(lang, title) {
  const res = await wikiApi(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '7', titles: title, redirects: '1' });
  return res.query?.pages?.[0]?.extract || '';
}
// Artikeln på valt språk om den finns, annars den engelska, annars den vi har.
async function bestArticle(wp) {
  if (wp.lang === state.lang) return wp;
  for (const to of [state.lang, 'en']) {
    if (wp.lang === to) return wp;
    try {
      const res = await wikiApi(wp.lang, { action: 'query', prop: 'langlinks', lllang: to, redirects: '1', titles: wp.title });
      const title = res.query?.pages?.[0]?.langlinks?.[0]?.title;
      if (title) return { lang: to, title };
    } catch { /* prova nästa */ }
  }
  return wp;
}
// Sammanfattning på valt språk. Finns ingen artikel översätts texten (med Google-nyckel); annars är foreign satt utan translated.
async function localSummary(wp0) {
  const wp = await bestArticle(wp0);
  const text = await wikiSummary(wp.lang, wp.title);
  const out = { text, lang: wp.lang, foreign: wp.lang !== state.lang };
  if (text && out.foreign && canTranslate()) {
    try { out.text = (await translate(text.split(/\n+/), wp.lang, state.lang, [wp.title])).join('\n'); out.translated = true; } catch { /* originalet */ }
  }
  return out;
}
// Bara text som går att läsa upp på valt språk, annars tomt.
async function spokenSummary(wp) { const s = await localSummary(wp); return readable(s) ? s.text : ''; }
function parseWikiUrl(u) {
  const m = (u || '').match(/^https:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/);
  return m ? { lang: m[1], title: decodeURIComponent(m[2]).replace(/_/g, ' ') } : null;
}
async function moreText(it) {
  if (moreCache.has(it)) return moreCache.get(it);
  let text = '', note = '', link = '', out_translated = false;
  if (!it.wiki) await describe(it).catch(() => {});
  const wp = it.wp || parseWikiUrl(it.wiki || it.url);
  if (it.own) text = it.desc || '';
  else if (it.extract && it.extract.length > 200) { text = it.extract; note = foreignArticle(it); out_translated = !!it.translated; }
  else if (wp) {
    try {
      const sum = await localSummary(wp);
      text = sum.text;
      if (text) { note = foreignArticle(sum); out_translated = !!sum.translated; }
      // Svensk text (eller annan som varken är på valt språk eller engelska) visas inte. Då länkas en översättning i stället.
      if (text && !readable(sum) && sum.lang !== 'en') { text = ''; link = readUrl(wikiUrl(sum.lang, wp.title)); }
    } catch { /* visa det vi har */ }
  }
  text = cleanIntro(text || it.intro || it.extract || '');
  const out = { text, note, link, translated: out_translated };
  if (text || link) moreCache.set(it, out);
  return out;
}
function cleanIntro(t) { return String(t).replace(/\s*\(\s*[,;:]?\s*\)/g, '').replace(/\n+/g, '\n').trim(); }
// Artiklar som varken finns på valt språk eller på engelska öppnas översatta hos Google.
function readUrl(u) {
  const w = parseWikiUrl(u);
  return w && ![state.lang, 'en'].includes(w.lang) ? `https://translate.google.com/translate?sl=${w.lang}&tl=${L().google || state.lang}&u=${encodeURIComponent(u)}` : u;
}
// Byter länkar till Wikipedia på andra språk mot artikeln på valt språk, annars den engelska, om den finns.
async function localLinks(list) {
  let n = 0;
  for (const to of new Set([state.lang, 'en'])) {
    const byLang = {};
    for (const x of list) { const w = parseWikiUrl(x.wiki); if (w && ![state.lang, 'en'].includes(w.lang)) (byLang[w.lang] ||= []).push([w.title, x]); }
    for (const [from, items] of Object.entries(byLang)) {
      for (let i = 0; i < items.length; i += 50) {
        const part = items.slice(i, i + 50);
        const res = await wikiApi(from, { action: 'query', prop: 'langlinks', lllang: to, lllimit: 'max', redirects: '1', titles: part.map(([t]) => t).join('|') });
        const moved = new Map([...(res.query?.normalized || []), ...(res.query?.redirects || [])].map((r) => [r.from, r.to]));
        const found = new Map((res.query?.pages || []).map((pg) => [pg.title, pg.langlinks?.[0]?.title]));
        for (const [t, x] of part) { const title = found.get(moved.get(moved.get(t) || t) || moved.get(t) || t); if (title) { x.wiki = wikiUrl(to, title); n++; } }
      }
    }
  }
  return n;
}
const srcLine = (x) => (x.src?.url ? `<p class="meta">Ur <a href="${esc(x.src.url)}" target="_blank" rel="noopener">${esc(x.src.title)}</a></p>` : '');
async function playMore(btn) {
  const it = moreItems[Number(btn.dataset.more)];
  if (!it) return;
  const box = btn.closest('.item, .booking')?.querySelector('.more-box');
  btn.classList.add('busy');
  const title = it.label || it.name || it.title;
  const when = it.date ? `År ${fmtEventDate(it.date)}. ` : '';
  showPlayer(title);
  const { text, note, link, translated } = await moreText(it);
  btn.classList.remove('busy');
  if (box) {
    btn.setAttribute('aria-expanded', 'true');
    // Hopfällbara kort fälls också ihop med ett tryck på kortet.
    const card = btn.closest('.item'), folds = foldable(card);
    box.hidden = !!folds && !card.classList.contains('open');
    box.innerHTML = (text ? `${note ? `<p class="meta">${esc(note)}</p>` : ''}${text.split('\n').map((p) => `<p>${esc(p)}</p>`).join('')}${srcLine(it)}` : link ? `<p class="meta">${esc(note)}</p><p><a href="${esc(link)}" target="_blank" rel="noopener">Läs översatt med Google</a></p>` : '<p class="meta">Jag hittade ingen mer text om det här.</p>') + '<button type="button" class="link inline" data-more-close>Stäng</button>';
  }
  const where = it.dist != null ? ` Det ligger ${fmtDist(it.dist).replace(' km', ' kilometer').replace(' m', ' meter')} härifrån.` : '';
  const desc = !text && (it.desc || it.description) ? ` ${it.desc || it.description}.` : '';
  // Text på ett annat språk läses inte upp med fel röst; då säger vi bara det viktigaste.
  const body = note && !translated ? `${it.desc ? it.desc + '. ' : ''}${note}${text ? ' Texten visas på skärmen.' : ''}` : text;
  const plain = `${when}${title}.${desc} ${body}${where}`;
  speak(text && storyOn() ? await maybeStory(plain) : plain, title);
}
const moreBtn = (it) => `<button class="more" data-more="${moreKey(it)}" aria-label="Hör mer om ${esc(it.label || it.name || it.title)}">${ICON.speaker}<span>Hör mer</span></button>`;

// Hur intressant en plats är; dina intressen (under ⚙) väger in.
function interestScore(x) {
  let sc = x.wiki ? 2 : 1;
  if (/castle|ruins|fort|archaeological|monastery|battlefield/.test(`${x.tags?.historic || ''}`) || /Slott|borg|Ruin|Fornborg|Kloster|Fästning/.test(x.kind || '')) sc += 1;
  // Det finns väldigt många kyrkor; bara de mest kända lyfts fram om du inte valt kyrkor som intresse.
  if (/Kyrka/.test(x.kind || '') && (x.links || 0) < 8) sc -= 1.5;
  return sc + (typeof interestBoost === 'function' ? interestBoost(x) : 0);
}

function historicPlaces() {
  return nearbyList().filter((p) => HISTORIC.test(p.extract));
}
let HISTORIC = /(\b1\d{3}\b|\bf\.Kr\b|medeltid|grundades|byggdes|historisk|slag|kyrka|borg|slott|fornlämning|ruin|castle|ruins|medieval|century)/i;

// Appen känner igen slott, kyrkor och annat på ord i titlar och beskrivningar. Här läggs ordens motsvarigheter på valt språk till.
function localWords() {
  const add = (re, ...keys) => { const w = keys.map(i18n.words).filter(Boolean).join('|'); return w ? new RegExp(`${re.source}|${w}`, 'i') : re; };
  const cats = { slott: ['slott'], forntid: ['forntid'], ruin: ['ruin'], natur: ['natur'], museum: ['museer'], minne: ['minne', 'krig'], fyr: ['fyr'], kyrka: ['kyrkor'], industri: ['industri'] };
  INTERESTS.forEach((i) => { i.re = add(i.re, i.id); });
  GUIDE_CATS.forEach((c) => { c[1] = add(c[1], ...cats[c[0]]); });
  for (const [k, v] of Object.entries(OUT_THEMES)) if (v.name) v.name = add(v.name, k);
  GUIDE_WORTHY = add(GUIDE_WORTHY, 'slott', 'forntid', 'ruin', 'natur', 'museer', 'minne', 'krig', 'fyr', 'kyrkor', 'industri');
  HISTORIC = add(HISTORIC, 'slott', 'forntid', 'ruin', 'krig', 'kyrkor');
  if (i18n.words('historia')) HISTORY_HEADS = [...HISTORY_HEADS, ...i18n.words('historia').split('|')];
}

// Sevärdheter från OpenStreetMap, med Wikipedia som reserv om kartdatabasen inte svarar.
function sightsForView() {
  const base = sightsForViewBase(), known = new Set(base.filter((x) => x.wiki || x.wikidata).map((x) => x.name));
  // Ett tips från en användare får inte tränga undan samma plats när den finns i en öppen källa.
  const own = ownNear(state.lat, state.lon, 5).filter((o) => o.src !== 'public' || !known.has(o.name));
  return [...own, ...base.filter((x) => !own.some((o) => o.name === x.name))];
}
function sightsForViewBase() {
  if (state.sights.length) return state.sights;
  if (state.loading) return [];
  return nearbyList()
    .filter((p) => p.lat != null && /(kyrka|museum|slott|borg|ruin|mur|torn|park|monument|staty|byggnad|teater|fyr|church|castle|tower|cathedral|palace|bridge|square|torg)/i.test(`${p.title} ${p.description} ${p.extract.slice(0, 200)}`))
    .slice(0, 15)
    .map((p) => ({ name: p.title, kind: p.description || 'Plats', dist: p.dist, lat: p.lat, lon: p.lon, wiki: p.url, desc: firstSentences(p.extract, 1), thumb: p.thumb }));
}

// ---------- Mat längs vägen ----------
// Användaren anger vart hen ska och när hen vill äta. Rutten räknas fram med OSRM (öppen ruttjänst),
// punkten på rutten om X minuter tas fram, och restauranger nära den delen av vägen hämtas från OpenStreetMap.
// Antagande: OpenStreetMap har inga betyg, så "bäst" bygger på närhet till vägen, att tiden passar
// och hur välbeskrivet stället är (kök, öppettider, webbplats). Betyg kräver t.ex. Googles betalda platstjänst.

const food = {
  dest: JSON.parse(localStorage.getItem('food-dest') || 'null'), // { name, lat, lon }
  minutes: Number(localStorage.getItem('food-minutes') || 30),
  results: null,   // null = inte sökt, [] = inget hittat
  loading: false,
  error: '',
  route: null,
};

const CUISINE_SV = {
  pizza: 'pizza', burger: 'hamburgare', swedish: 'svensk husmanskost', regional: 'lokal mat', italian: 'italienskt',
  asian: 'asiatiskt', chinese: 'kinesiskt', thai: 'thailändskt', sushi: 'sushi', japanese: 'japanskt', indian: 'indiskt',
  kebab: 'kebab', coffee_shop: 'kaffe', cake: 'bakverk', sandwich: 'smörgåsar', seafood: 'fisk och skaldjur',
  fish: 'fisk', steak_house: 'kött', mexican: 'mexikanskt', greek: 'grekiskt', lebanese: 'libanesiskt',
  vegetarian: 'vegetariskt', vegan: 'veganskt', chicken: 'kyckling', breakfast: 'frukost', ice_cream: 'glass',
  french: 'franskt', international: 'internationellt', vietnamese: 'vietnamesiskt', korean: 'koreanskt',
};
const FOOD_KIND = { restaurant: 'Restaurang', cafe: 'Kafé', fast_food: 'Snabbmat' };

// Reserv om kartservrarna är överbelastade: Nominatim kan söka restauranger i en ruta runt några punkter.
async function foodFallback(points) {
  const picks = points.length > 3 ? [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]] : points;
  const out = [];
  for (const p of picks) {
    const d = 0.03;
    const vb = `${p.lon - d},${p.lat + d},${p.lon + d},${p.lat - d}`;
    for (const amenity of ['restaurant', 'cafe']) {
      try {
        const r = await nominatim(`search?format=jsonv2&amenity=${amenity}&viewbox=${vb}&bounded=1&limit=20&extratags=1`);
        r.forEach((x) => out.push({ lat: Number(x.lat), lon: Number(x.lon), tags: { name: x.name, amenity, ...(x.extratags || {}) } }));
      } catch { /* hoppa över */ }
    }
  }
  return out.filter((x) => x.tags.name);
}

async function routeTo(from, to) { return routeVia([from, to]); }

// Bilväg genom flera punkter (start, stopp, mål) via OSRM.
async function routeVia(points) {
  const path = points.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&annotations=duration`;
  // Ligger platsen på en ö utan väg flyttar vägtjänsten den till närmaste väg, ibland på en annan kontinent.
  const res = await getJSON(url, {}, 25000).catch((e) => { if (e.message === 'HTTP 400') return {}; throw e; });
  const r = res.routes?.[0];
  if (!r || (res.waypoints || []).some((w) => w.distance > 20000)) throw new Error('Hittade ingen bilväg dit.');
  const coords = r.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
  let durs = r.legs.flatMap((l) => l.annotation?.duration || []);
  // Anpassa om antalet tider inte stämmer med antalet punkter (kan hända vid flera delsträckor).
  if (durs.length !== coords.length - 1) {
    const per = r.duration / Math.max(1, coords.length - 1);
    durs = Array(coords.length - 1).fill(per);
  }
  // Sekunder från start till varje punkt.
  const t = [0];
  for (let i = 0; i < durs.length; i++) t.push(t[i] + durs[i]);
  return { coords, t, duration: r.duration, distance: r.distance };
}

// Delen av rutten mellan två tider (sekunder), glesad till punkter ungefär var 1,5 km.
function routeSlice(route, fromSec, toSec) {
  const pts = [];
  let last = null;
  route.coords.forEach((c, i) => {
    if (route.t[i] < fromSec || route.t[i] > toSec) return;
    if (!last || distKm(last.lat, last.lon, c.lat, c.lon) > 1.5) { pts.push({ ...c, sec: route.t[i] }); last = c; }
  });
  return pts;
}

// Punkterna att söka runt när man vill stanna om en viss tid. Tar resan slut före det söks hela vägen (short), och målet är alltid med.
function stopPoints(route, target, win) {
  const short = route.duration < target - win;
  const from = short ? 0 : Math.max(0, target - win), to = Math.min(route.duration, target + win);
  const pts = routeSlice(route, from, to), end = route.coords[route.coords.length - 1];
  if (to >= route.duration && (!pts.length || distKm(pts[pts.length - 1].lat, pts[pts.length - 1].lon, end.lat, end.lon) > 0.3)) pts.push({ ...end, sec: route.duration });
  return { points: pts, short };
}

function nearestOnRoute(route, lat, lon) {
  let best = { d: Infinity, sec: 0 };
  for (let i = 0; i < route.coords.length; i += 2) {
    const c = route.coords[i];
    const d = distKm(lat, lon, c.lat, c.lon);
    if (d < best.d) best = { d, sec: route.t[i] };
  }
  return best;
}

// Google Places (New): betyg och recensioner. Använder samma nyckel som rösten.
const GTYPE_SV = { restaurant: 'Restaurang', cafe: 'Kafé', fast_food_restaurant: 'Snabbmat', bakery: 'Bageri', pizza_restaurant: 'Pizzeria', hamburger_restaurant: 'Hamburgare' };
async function googlePlaces(points, radius, types = ['restaurant', 'cafe', 'fast_food_restaurant'], onError = (e) => { food.gError = e; }) {
  const gkey = cloudCfg().gkey;
  if (!gkey || !points.length) return [];
  // Högst tre sökpunkter: början, mitten och slutet av tidsfönstret.
  const pick = points.length <= 3 ? points : [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]];
  const fields = 'places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.primaryType,places.primaryTypeDisplayName,places.currentOpeningHours.openNow,places.googleMapsUri,places.websiteUri,places.businessStatus';
  const one = (p) => getJSON('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': gkey, 'X-Goog-FieldMask': fields },
    body: JSON.stringify({
      includedTypes: types, maxResultCount: 20, rankPreference: 'POPULARITY',
      languageCode: L().google || state.lang,
      locationRestriction: { circle: { center: { latitude: p.lat, longitude: p.lon }, radius: Math.min(radius, 50000) } },
    }),
  }, 12000).then((r) => r.places || []).catch((e) => { onError(/HTTP 40[03]/.test(e.message) ? 'denied' : 'failed'); return []; });
  const all = (await Promise.all(pick.map(one))).flat();
  const seen = new Set();
  return all.filter((g) => g.location && g.displayName?.text && g.businessStatus !== 'CLOSED_PERMANENTLY' && !seen.has(g.id) && seen.add(g.id));
}

const normName = (n) => (n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function sameName(a, b) {
  a = normName(a); b = normName(b);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a) || a.split(' ')[0] === b.split(' ')[0] && a.split(' ')[0].length > 3 && !/^(restaurang|restaurant|pizzeria|cafe|kafe|bistro|sushi|thai|grill|the)$/.test(a.split(' ')[0]);
}

const FOOD_KM = [5, 15]; // letar själv 5 km bort när inget finns nära, och 15 km när man ber om det
async function findFood(wider = false) {
  food.loading = true; food.error = ''; food.results = null;
  render();
  try {
    let here = state.lat != null ? { lat: state.lat, lon: state.lon } : null;
    if (!state.manual) {
      try { const p = await getPosition(10000); here = { lat: p.lat, lon: p.lon }; } catch { /* använd senast kända */ }
    }
    if (!here) throw new Error('Jag vet inte var du är än.');
    const target = food.minutes * 60;
    let points, route = null;
    if (onTrip() && food.minutes > 0) {
      route = await tripRoute(here);
      food.route = route;
      const at = stopPoints(route, target, Math.max(8 * 60, target * 0.25)); // sök ±25 % av tiden, minst ±8 min
      points = at.points;
      food.short = at.short ? Math.max(2, Math.round(route.duration / 60)) : 0;
    } else {
      points = [{ ...here, sec: 0 }];
      food.short = 0;
    }
    const first = route ? 1.5 : 3;
    food.from = first;
    for (const km of wider ? [FOOD_KM[1]] : [first, FOOD_KM[0]]) {
      food.km = km;
      food.results = await foodWithin(km, here, points, route);
      if (food.results.length) break;
    }
  } catch (e) {
    food.error = plainError(e);
    food.results = [];
  } finally {
    food.loading = false;
  }
  render();
  if (food.results?.length && autoRead()) speak(foodNarration(), 'Mat');
}
async function foodWithin(km, here, points, route) {
  const wish = food.short ? Math.min(food.minutes, food.short) : food.minutes;
  const poly = points.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(',');
  const q = `[out:json][timeout:25];nwr(around:${km * 1000},${poly})[amenity~"^(restaurant|cafe|fast_food)$"][name];out tags center 300;`;
  food.gError = '';
  const gPromise = googlePlaces(points, Math.max(km * 1000, route ? 2000 : 3000));
  let res;
  try { res = await overpass(q, 20000, 1); } catch { res = null; }
  const gPlaces = await gPromise;
  if (!res) {
    // Ett tomt svar från reserven betyder inte att det saknas ställen, bara att kartservrarna är nere.
    res = { elements: await foodFallback(points) };
    if (!res.elements.length && !gPlaces.length) throw new Error('Kartdatabasen svarar inte just nu. Försök igen om en liten stund.');
  }
  const list = (res.elements || []).map((el) => {
    const t = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    const near = route ? nearestOnRoute(route, lat, lon) : { d: distKm(here.lat, here.lon, lat, lon), sec: 0 };
    const cuisines = (t.cuisine || '').split(';').map((c) => CUISINE_SV[c.trim()] || '').filter(Boolean);
    // Ungefärlig tid: tid längs rutten + omväg (ca 50 km/h tur och retur i stadsmiljö).
    const etaMin = Math.round((near.sec + (route ? near.d * 2 * 72 : near.d * 72)) / 60);
    let score = 0, detail = 0;
    if (t.amenity === 'restaurant') score += 3;
    if (t.cuisine) detail += 2;
    if (t.opening_hours) detail += 2;
    if (t.website || t['contact:website']) detail += 1;
    if (t.wikidata || t.wikipedia) detail += 2;
    score += detail;
    if (/mcdonald|burger king|max |subway|pizza hut|kfc|espresso house|pressbyrå|7-eleven|circle k|preem|okq8|ingo|shell/i.test(t.name) || t.brand) score -= 1;
    score -= near.d * 2;                                   // nära vägen är bättre
    if (route) score -= Math.abs(etaMin - wish) / 10; // tiden ska passa
    return {
      name: t.name, kind: FOOD_KIND[t.amenity] || 'Mat', cuisines, lat, lon, off: near.d, eta: etaMin, score, detail,
      hours: svHours(t.opening_hours || ''), website: safeUrl(t.website || t['contact:website'] || ''),
    };
  }).filter((r) => r.lat != null);
  // Slå ihop med Google: samma ställe får betyg, nya ställen läggs till.
  for (const g of gPlaces) {
    const lat = g.location.latitude, lon = g.location.longitude, name = g.displayName.text;
    const twin = list.find((r) => distKm(r.lat, r.lon, lat, lon) < 0.15 && sameName(r.name, name));
    const near = route ? nearestOnRoute(route, lat, lon) : { d: distKm(here.lat, here.lon, lat, lon), sec: 0 };
    const extra = { rating: g.rating, ratings: g.userRatingCount || 0, openNow: g.currentOpeningHours?.openNow, gmaps: safeUrl(g.googleMapsUri || '') };
    if (twin) { Object.assign(twin, extra); if (!twin.website) twin.website = safeUrl(g.websiteUri || ''); continue; }
    const etaMin = Math.round((near.sec + (route ? near.d * 2 * 72 : near.d * 72)) / 60);
    let score = g.primaryType === 'restaurant' || /restaurant$/.test(g.primaryType || '') ? 3 : 1;
    score -= near.d * 2;
    if (route) score -= Math.abs(etaMin - wish) / 10;
    list.push({
      name, kind: g.primaryTypeDisplayName?.text || GTYPE_SV[g.primaryType] || 'Mat', cuisines: [], lat, lon, off: near.d, eta: etaMin, score,
      hours: '', website: safeUrl(g.websiteUri || ''), ...extra,
    });
  }
  // Betyget väger tyngst när många har recenserat; då spelar OSM-detaljerna mindre roll.
  for (const r of list) {
    if (r.rating) r.score += (r.rating - 3.8) * 8 * Math.min(1, Math.log10(r.ratings + 1) / 2.5) + 1 - (r.detail || 0) * 0.6;
    if (r.openNow === false && (!route || food.minutes <= 30)) r.score -= 6;
  }
  const seen = new Set();
  // Bara ställen som passar tiden, om resan inte är kortare än så. En omväg får ta tid när man söker längre bort.
  const maxOff = route && !food.short ? Math.max(15, food.minutes * 0.4) + (km - 1.5) * 2.4 : Infinity;
  return list.filter((r) => Math.abs(r.eta - food.minutes) <= maxOff).filter((r) => !seen.has(r.name) && seen.add(r.name)).sort((a, b) => b.score - a.score).slice(0, 12);
}

function svHours(h) {
  // 1 januari 2024 var en måndag.
  const day = (i) => new Date(2024, 0, 1 + i).toLocaleDateString(dateLang(), { weekday: 'short' });
  const days = { PH: i18n.t('helgdag', true) };
  ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].forEach((d, i) => { days[d] = day(i); });
  if (/^\s*24\/7\s*$/.test(h)) return 'öppet dygnet runt';
  return h.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => days[d]).replace(/\b(off|closed)\b/g, i18n.t('stängt', true)).replace(/;\s*/g, ', ');
}

const foodShort = () => `Resan tar ungefär ${food.short} minuter, kortare än tiden du valde. Därför visas ställen längs hela vägen.`;
function foodNarration() {
  const top = (food.results || []).slice(0, 3);
  if (!top.length) return 'Jag hittade inga matställen där.';
  const when = onTrip() && food.minutes > 0 ? `om ungefär ${food.minutes} minuter` : 'nära dig';
  const parts = top.map((r, i) => `${i === 0 ? 'Mitt bästa förslag är' : i === 1 ? 'Annars' : 'Eller'} ${r.name}, ${r.cuisines[0] || r.kind.toLowerCase()}${r.rating ? `, betyg ${fmtRating(r.rating)}` : ''}${onTrip() && food.minutes > 0 ? `, om cirka ${r.eta} minuter` : `, ${fmtDist(r.off).replace(' km', ' kilometer').replace(' m', ' meter')} bort`}.`);
  return `${food.short ? foodShort() : `Här är matställen ${when}.`} ${parts.join(' ')}`;
}

const fmtRating = (x) => x.toFixed(1).replace('.', ',');

function foodMapsUrl(r) {
  const mode = 'driving';
  if (onTrip() && food.minutes > 0) {
    // Stanna och ät, kör sedan vidare till målet.
    return tripMapsUrl([{ lat: r.lat, lon: r.lon, eta: r.eta }]) || `https://www.google.com/maps/dir/?api=1&destination=${food.dest.lat},${food.dest.lon}&waypoints=${r.lat},${r.lon}&travelmode=${mode}`;
  }
  return r.gmaps || mapsUrl(r.lat, r.lon);
}

function foodItem(r, i) {
  const what = [r.kind, ...r.cuisines.slice(0, 2)].join(' · ');
  const when = onTrip() && food.minutes > 0 ? `om ca ${r.eta} min · ${fmtDist(r.off)} från vägen` : `${fmtDist(r.off)} bort`;
  return `<div class="item food ${i === 0 ? 'top' : ''}">
    ${tile(kindIcon(r.kind) === 'pin' ? 'food' : kindIcon(r.kind))}
    <div class="item-main">
      <h3 class="no-i18n">${esc(r.name)}</h3>
      ${r.rating ? `<div class="stars"><span aria-hidden="true">★</span> ${fmtRating(r.rating)} <span class="meta">(${r.ratings.toLocaleString('sv-SE')} omdömen)</span>${r.openNow === true ? ' <span class="open">Öppet nu</span>' : r.openNow === false ? ' <span class="closed">Stängt nu</span>' : ''}</div>` : ''}
      <div class="meta">${esc(what)}</div>
      <div class="meta">${esc(when)}</div>
      ${r.hours ? `<div class="meta hours">Öppet: ${esc(r.hours)}</div>` : ''}
      ${r.website ? `<a class="meta" href="${esc(r.website)}" target="_blank" rel="noopener">Webbplats</a>` : ''}
    </div>
    <div class="item-actions">${onTrip() ? pickBtn({ name: r.name, lat: r.lat, lon: r.lon, eta: r.eta, kind: 'Mat' }) : ''}<a class="go" href="${esc(foodMapsUrl(r))}" target="_blank" rel="noopener">${onTrip() && food.minutes > 0 ? 'Kör hit' : 'Hitta hit'}</a></div>
  </div>`;
}

const kmTxt = (n) => String(n).replace('.', ',');
function renderFood() {
  const times = [0, 15, 30, 45, 60, 90, 120];
  const label = (m) => (m === 0 ? 'Nu' : m < 60 ? `${m} min` : m === 60 ? '1 tim' : `${String(m / 60).replace('.', ',')} tim`);
  let html = `<div class="${trip.route ? 'card ' : ''}form">
      ${trip.route ? heading('Mat längs vägen', 'food') : ''}
      ${trip.to ? '' : '<p class="meta">Lägg in ett mål ovan så letar jag längs vägen i stället.</p>'}
      <label class="field-label">Jag vill äta om</label>
      <div class="segmented" role="radiogroup">${times.map((m) => `<button role="radio" aria-checked="${m === food.minutes}" data-minutes="${m}">${label(m)}</button>`).join('')}</div>
      <button class="primary" data-food="search">${food.loading ? 'Letar…' : 'Hitta mat'}</button>
    </div>`;
  if (food.loading) html += card('Letar efter matställen…', '<p class="meta">Letar längs vägen. Det kan ta upp till en halv minut.</p><div class="skeleton"></div><div class="skeleton" style="width:70%"></div>');
  else if (food.error) html += card('', `<p>${esc(food.error)}</p>`);
  else if (food.results?.length) {
    const hasRatings = food.results.some((x) => x.rating);
    const hint = !cloudCfg().gkey
      ? '<p class="meta food-hint"><span>Vill du se betyg från Google? Lägg in en egen nyckel.</span><button class="link inline" data-food="key">Inställningar</button></p>'
      : !hasRatings && food.gError === 'denied' ? '<p class="meta food-hint"><span>Inga betyg: din nyckel har inte Places API (New) påslaget.</span><button class="link inline" data-food="key" data-help="fixar">Så fixar du</button></p>' : '';
    html += `<div class="card"><div class="card-head">${heading('Matförslag', 'food')}${listenBtn(foodNarration(), 'Läs upp')}</div>` + (food.short ? `<p class="meta">${foodShort()}</p>` : '') + (food.km > food.from ? `<p class="meta">Inget fanns inom ${kmTxt(food.from)} km, så jag letade upp till ${kmTxt(food.km)} km bort.</p>` : '') + hint + shortList('mat', food.results.map(foodItem), 5) + `<p class="meta">Data från OpenStreetMap${hasRatings ? ' och Google (betyg)' : ''}. Kontrollera öppettiderna innan du svänger av.</p></div>`;
  } else if (food.results) {
    const more = food.km < FOOD_KM[1], route = onTrip() && food.minutes > 0;
    html += card('', `<p>Jag hittade inga matställen inom ${kmTxt(food.km)} km ${route ? 'från vägen' : 'från dig'}.</p><p class="meta">${route ? (more ? 'Sök längre bort, eller välj en annan tid ovanför.' : 'Kartan kan sakna ställen. Välj en annan tid eller ändra resan.') : more ? 'Sök längre bort, eller lägg in ett mål så letar jag längs vägen.' : 'Kartan kan sakna ställen. Lägg in ett mål så letar jag längs vägen.'}</p>${more ? `<button type="button" class="primary small" data-food="wider">Sök inom ${FOOD_KM[1]} km</button>` : ''}`);
  }
  return html;
}

// ---------- Pauser: laddstolpar, toaletter, rastplatser, lekplatser och bad ----------

const STOP_TYPES = {
  ladd: { ic: 'bolt', label: 'Laddstolpe', plural: 'laddstolpar', q: ['nwr[amenity=charging_station]'] },
  wc: { ic: 'wc', label: 'Toalett', plural: 'toaletter', q: ['nwr[amenity=toilets]'] },
  rast: { ic: 'park', label: 'Rastplats', plural: 'rastplatser', q: ['nwr[highway=rest_area]', 'nwr[highway=services]'] },
  lek: { ic: 'kid', label: 'Lekplats', plural: 'lekplatser', q: ['nwr[leisure=playground]'] },
  bad: { ic: 'swim', label: 'Badplats', plural: 'badplatser', q: ['nwr[leisure=bathing_place]', 'nwr[leisure=swimming_area]', 'nwr[natural=beach][name]'] },
};
const pause = { type: localStorage.getItem('pause-type') || 'ladd', loading: false, error: '', results: null, forType: '' };
const SOCKETS = { type2: 'Typ 2', type2_combo: 'CCS', ccs: 'CCS', chademo: 'CHAdeMO', tesla_supercharger: 'Tesla', type2_cable: 'Typ 2 (kabel)', schuko: 'Schuko' };
function pauseDetails(t, type) {
  const d = [];
  if (type === 'ladd') {
    const so = Object.keys(t).filter((k) => /^socket:[a-z0-9_]+$/.test(k) && t[k] !== 'no' && t[k] !== '0').map((k) => SOCKETS[k.slice(7)]).filter(Boolean);
    if (so.length) d.push([...new Set(so)].join(', '));
    const kw = Math.max(0, ...Object.keys(t).filter((k) => /^socket:.+:output$/.test(k)).map((k) => parseFloat(t[k]) || 0));
    if (kw) d.push(`upp till ${Math.round(kw)} kW`);
    if (t.capacity) d.push(`${t.capacity} platser`);
    if (t.name && (t.operator || t.network)) d.push(t.operator || t.network);
  }
  if (type === 'wc' || type === 'rast') {
    if (t.toilets === 'yes' && type === 'rast') d.push('toalett');
    if (t.fee === 'yes') d.push('kostar'); else if (t.fee === 'no') d.push('gratis');
    if (t.wheelchair === 'yes') d.push('tillgänglig med rullstol');
    if (t.changing_table === 'yes') d.push('skötbord');
  }
  if (t.opening_hours) d.push(svHours(t.opening_hours));
  return d.join(' · ');
}
async function findPauses() {
  const type = pause.type, def = STOP_TYPES[type];
  pause.loading = true; pause.error = ''; pause.results = null; pause.forType = type;
  render();
  try {
    let here = state.lat != null ? { lat: state.lat, lon: state.lon } : null;
    if (!state.manual) { try { const p = await getPosition(10000); here = { lat: p.lat, lon: p.lon }; } catch { /* senast kända */ } }
    if (!here) throw new Error('Jag vet inte var du är än.');
    const target = food.minutes * 60;
    let points, route = null;
    if (onTrip() && food.minutes > 0) {
      route = await tripRoute(here);
      points = stopPoints(route, target, Math.max(10 * 60, target * 0.3)).points;
    } else points = [{ ...here, sec: 0 }];
    const poly = points.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join(',');
    const radius = route ? (type === 'rast' ? 400 : 1500) : 5000;
    const q = `[out:json][timeout:25];(${def.q.map((x) => `${x}(around:${radius},${poly});`).join('')});out tags center 200;`;
    const res = await overpass(q, 22000, 2);
    const list = (res.elements || []).map((el) => {
      const t = el.tags || {};
      const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
      if (lat == null) return null;
      const near = route ? nearestOnRoute(route, lat, lon) : { d: distKm(here.lat, here.lon, lat, lon), sec: 0 };
      const eta = Math.round((near.sec + near.d * (route ? 2 : 1) * 72) / 60);
      let score = -near.d * 3 - (route ? Math.abs(eta - food.minutes) / 8 : 0);
      if (t.name) score += 1;
      if (type === 'ladd') score += Math.min(3, (parseInt(t.capacity, 10) || 1) / 3) + (Object.keys(t).some((k) => /ccs|type2_combo|chademo|tesla/.test(k)) ? 2 : 0);
      if (t.access === 'private' || t.access === 'customers' && type === 'wc') score -= 5;
      return { name: t.name || t.operator || def.label, kind: def.label, lat, lon, off: near.d, eta, score, details: pauseDetails(t, type), private: t.access === 'private' };
    }).filter((x) => x && !x.private);
    const seen = new Set();
    pause.results = list.filter((x) => { const k = `${x.name}|${x.lat.toFixed(3)}|${x.lon.toFixed(3)}`; return !seen.has(k) && seen.add(k); })
      .sort((a, b) => b.score - a.score).slice(0, 10)
      .sort((a, b) => (route ? a.eta - b.eta : a.off - b.off));
    pause.route = !!route;
  } catch (e) {
    pause.error = /HTTP|timeout|Failed|överbelast/i.test(e.message || '') ? 'Kartdatabasen svarar inte just nu. Försök igen om en liten stund.' : (e.message || 'Något gick fel.');
    pause.results = [];
  } finally { pause.loading = false; }
  render();
  if (pause.results?.length && autoRead()) speak(pauseNarration(), STOP_TYPES[type].label);
}
function pauseNarration() {
  const def = STOP_TYPES[pause.forType], r = pause.results || [];
  if (!r.length) return '';
  const first = r[0];
  const off = first.off < 0.4 ? 'precis vid vägen' : spokenDist(first.off).replace('härifrån', 'från vägen');
  const where = pause.route ? `om ungefär ${spokenMin(first.eta)}, ${off}` : spokenDist(first.off);
  return `Jag hittade ${r.length} ${r.length === 1 ? def.label.toLowerCase() : def.plural}. ${pause.route ? 'Först' : 'Närmast'}: ${first.name}, ${where}.${first.details ? ` ${first.details.replace(/ · /g, ', ')}.` : ''}`;
}
function pauseItem(x) {
  return `<div class="item">${tile(STOP_TYPES[pause.forType].ic)}<div class="item-main"><h3>${esc(x.name)}</h3>
    <div class="meta"><span class="badge">${esc(x.kind)}</span>${pause.route ? `om ca ${fmtMin(x.eta)} · ${fmtDist(x.off)} från vägen` : fmtDist(x.off)}</div>${x.details ? `<p class="meta">${esc(x.details)}</p>` : ''}</div>
    <div class="item-actions">${pause.route ? pickBtn(x) : ''}<a class="go" href="${esc(mapsUrl(x.lat, x.lon))}" target="_blank" rel="noopener">Kör hit</a></div></div>`;
}
function renderPauses() {
  const times = [0, 15, 30, 45, 60, 90, 120];
  const label = (m) => (m === 0 ? 'Nu' : m < 60 ? `${m} min` : m === 60 ? '1 tim' : `${String(m / 60).replace('.', ',')} tim`);
  let html = `<div class="${trip.route ? 'card ' : ''}form">${trip.route ? heading('Pauser längs vägen', 'cup') : ''}
    <div class="chips">${Object.entries(STOP_TYPES).map(([k, d]) => iconChip(d.ic, esc(d.label), pause.type === k, `data-pause="${k}"`)).join('')}</div>
    ${onTrip() ? `<label class="field-label">Jag vill stanna om</label><div class="segmented" role="radiogroup">${times.map((m) => `<button role="radio" aria-checked="${m === food.minutes}" data-minutes="${m}">${label(m)}</button>`).join('')}</div>` : ''}
    <button class="primary" data-pause="search">${pause.loading ? 'Letar…' : `Hitta ${STOP_TYPES[pause.type].plural}`}</button></div>`;
  if (pause.loading) html += skeleton(`Letar efter ${STOP_TYPES[pause.type].plural}…`);
  else if (pause.error) html += card('', `<p>${esc(pause.error)}</p>`);
  else if (pause.results?.length && pause.forType === pause.type) html += `<div class="card"><div class="card-head">${heading(esc(STOP_TYPES[pause.forType].plural[0].toUpperCase() + STOP_TYPES[pause.forType].plural.slice(1)), STOP_TYPES[pause.forType].ic)}${listenBtn(pauseNarration(), 'Läs upp')}</div>${shortList('paus', pause.results.map(pauseItem), 5)}<p class="meta">Data från OpenStreetMap. Uppgifterna kan vara ofullständiga.</p></div>`;
  else if (pause.results && pause.forType === pause.type) html += card('', `<p>Jag hittade inga ${STOP_TYPES[pause.type].plural} där. Prova en annan tid.</p>`);
  return html;
}

async function setFoodDest(q) {
  q = q.trim();
  if (!q) return;
  food.error = '';
  try {
    const r = await nominatim(`search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`);
    if (!r.length) { food.error = 'Hittade ingen plats med det namnet.'; render(); return; }
    food.dest = { name: r[0].name || q, lat: Number(r[0].lat), lon: Number(r[0].lon) };
    localStorage.setItem('food-dest', JSON.stringify(food.dest));
    if (!food.minutes) { food.minutes = 30; localStorage.setItem('food-minutes', '30'); }
    findFood();
  } catch {
    food.error = 'Sökningen misslyckades. Kontrollera nätverket.';
    render();
  }
}

const fmtMin = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} tim${m % 60 ? ` ${m % 60} min` : ''}`);

function spokenMin(m) {
  const h = Math.floor(m / 60), r = m % 60;
  if (!h) return `${r} minut${r === 1 ? '' : 'er'}`;
  return `${h} timm${h === 1 ? 'e' : 'ar'}${r ? ` och ${r} minut${r === 1 ? '' : 'er'}` : ''}`;
}

// ---------- Boka via partner (provision) ----------
// Länkarna märks "Annons" och påverkar aldrig urval, ordning eller det som läses upp.
// Under körning öppnas ingen bokning: den sparas och ligger kvar på Här och Resa tills man har stannat.
// Det man har bokat kan läggas in som stopp i resan, och guiden berättar om platsen inför besöket.
const bookData = new Map();
const BOOKABLE = /museum|slott|borg|fästning|nöjespark|djurpark|akvarium|galleri|kloster|fartyg|torn|sevärdhet/i;
let lastSpeed = { kmh: 0, at: 0 }, lastFast = 0;
function noteSpeed(c) { lastSpeed = { kmh: (c.speed || 0) * 3.6, at: Date.now() }; if (lastSpeed.kmh > 10) lastFast = Date.now(); }
const isDriving = () => guide.on || drive.on || (lastSpeed.kmh > 20 && Date.now() - lastSpeed.at < 120000);
// Det som aldrig bokades försvinner av sig självt efter två veckor.
const getBookings = () => { try { return JSON.parse(localStorage.getItem('bookings') || '[]').filter((b) => b.done || Date.now() - b.at < 14 * 86400000); } catch { return []; } };
const saveBookings = (l) => localStorage.setItem('bookings', JSON.stringify(l.slice(0, 30)));

// En märkt partnerknapp. b = { partner, name (visas i listan), query (det som söks), place (var i appen), label },
// och gärna lat, lon, kind och wiki, så att det bokade kan bli ett stopp och läsas upp.
const bookKey = (b) => `${b.partner}|${b.query}`;
function bookBtn(b) {
  if (!partnerOn(b.partner)) return '';
  const k = bookKey(b);
  bookData.set(k, b);
  return `<a class="book" data-book="${esc(k)}" href="${esc(partnerUrl(b.partner, b))}" target="_blank" rel="sponsored nofollow noopener"><span class="ad">Annons</span><span>${esc(b.label || 'Sök biljetter')}</span></a>`;
}
const cityName = () => { const a = state.place?.address || {}; return a.city || a.town || ''; };
// Biljetter till en sevärdhet: bara för kända platser av en sort som brukar ha inträde eller visningar.
function ticketBtn(x, place) {
  if (x.own || !x.wiki || !BOOKABLE.test(x.kind || '')) return '';
  const near = place === 'sevart' && cityName();
  return bookBtn({ partner: 'viator', name: x.name, query: [x.intl || x.name, near].filter(Boolean).join(', '), place, lat: x.lat, lon: x.lon, kind: x.kind, wiki: x.wiki });
}
function toursCard() {
  const big = state.nearestTowns.find((t) => t.type === 'city' && t.dist < 50);
  const city = cityName() || big?.name;
  if (!city || !partnerOn('viator')) return '';
  return card(`Turer och aktiviteter i ${city}`, `<p class="meta">Guidade turer och biljetter hos ${esc(PARTNERS.viator.name)}. Bokar du där får Storiway provision.</p>${bookBtn({ partner: 'viator', name: `Turer i ${city}`, query: city, place: 'stad', label: 'Sök turer' })}`);
}
function bookingRow(b) {
  if (!bookData.has(bookKey(b))) bookData.set(bookKey(b), b);
  const k = esc(bookKey(b));
  const stop = b.done && b.lat != null;
  return `<div class="booking"><b>${esc(b.name)}</b><div class="trip-buttons">
    ${b.done ? '' : `${bookBtn(b)}<button type="button" class="link inline" data-booked="${k}">Jag har bokat</button>`}
    ${stop && trip.to ? (b.stay ? sleepBtn(b) : pickBtn(b)) : ''}${b.done && b.wiki ? moreBtn(bookData.get(bookKey(b))) : ''}${stop ? `<a class="go" href="${esc(mapsUrl(b.lat, b.lon))}" target="_blank" rel="noopener">Hitta hit</a>` : ''}
    <button type="button" class="link inline" data-unbook="${k}">Ta bort</button></div><div class="more-box" hidden></div></div>`;
}
function bookingsCard() {
  const l = getBookings();
  const todo = l.filter((b) => !b.done && partnerOn(b.partner));
  const done = l.filter((b) => b.done);
  return (todo.length ? card('Sparat att boka', `<p class="meta">${isDriving() ? 'Listan väntar tills ni har stannat.' : 'Tryck på Jag har bokat när det är klart. Då kan du lägga in stoppet i resan och höra om platsen inför besöket.'}</p>${todo.map(bookingRow).join('')}`) : '')
    + (done.length ? card('Mina bokningar', `<p class="meta">Biljett och tider finns i bekräftelsen från den du bokade hos.</p>${done.map(bookingRow).join('')}`) : '');
}
// Fångas före allt annat, så att ingen bokningssida öppnas medan bilen rullar.
document.addEventListener('click', (e) => {
  const hit = (sel) => e.target.closest?.(sel);
  const rm = hit('[data-unbook]');
  if (rm) { saveBookings(getBookings().filter((b) => bookKey(b) !== rm.dataset.unbook)); return render(); }
  const ok = hit('[data-booked]');
  if (ok) { saveBookings(getBookings().map((b) => (bookKey(b) === ok.dataset.booked ? { ...b, done: true } : b))); return render(); }
  const a = hit('[data-book]');
  const b = a && bookData.get(a.dataset.book);
  if (!b) return;
  const driving = isDriving();
  if (driving) e.preventDefault();
  if (!getBookings().some((x) => bookKey(x) === bookKey(b))) saveBookings([{ ...b, at: Date.now() }, ...getBookings()]);
  if (driving) toast('Sparat. Boka när ni har stannat.');
  setTimeout(render, 0); // efter att länken har öppnats
}, true);

// ---------- Planera resan ----------
// Start (din position eller en adress), egna stopp och mål. Längs rutten visas sevärdheter och mat,
// och allt du väljer öppnas som en rutt i Google Maps.

const savedTrip = JSON.parse(localStorage.getItem('trip') || 'null') || {};
const trip = {
  from: savedTrip.from || null,           // null = min position
  to: savedTrip.to || null,
  stops: savedTrip.stops || [],           // egna stopp på vägen
  picked: savedTrip.picked || [],         // valda sevärdheter och matställen
  passed: savedTrip.passed || [],         // stopp du redan har varit vid
  route: null, routeFrom: null, sights: null, loading: false, error: '', section: 'sevart',
};
food.dest = trip.to;
localStorage.removeItem('food-dest'); // mål från äldre versioner, kom annars tillbaka efter Rensa resan
// En sparad resa gäller först när rutten är uträknad och syns under Resa. Annars skulle en glömd resa styra mat, pauser och Google Maps.
const onTrip = () => !!(trip.to && trip.route);
function saveTrip() {
  food.dest = trip.to;
  localStorage.setItem('trip', JSON.stringify({ from: trip.from, to: trip.to, stops: trip.stops, picked: trip.picked, passed: trip.passed }));
}
const pickKey = (x) => `${x.lat.toFixed(4)},${x.lon.toFixed(4)}`;
const isPicked = (x) => trip.picked.some((p) => pickKey(p) === pickKey(x));
const pickData = new Map();
function pickBtn(x) {
  const k = pickKey(x);
  pickData.set(k, x);
  const on = isPicked(x);
  return `<button class="pick ${on ? 'on' : ''}" data-pick="${esc(k)}" aria-pressed="${on}">${on ? '✓ Stopp' : '+ Stopp'}</button>`;
}
function togglePick(k) {
  const x = pickData.get(k);
  if (!x) return;
  if (trip.picked.some((p) => pickKey(p) === k)) trip.picked = trip.picked.filter((p) => pickKey(p) !== k);
  else {
    if (trip.stops.length + trip.picked.length >= 9) { toast('Google Maps tar högst 9 stopp.'); return; }
    trip.picked.push({ name: x.name, lat: x.lat, lon: x.lon, eta: x.eta ?? null, sec: x.sec ?? null, extra: x.detour ? x.extra : null, kind: x.kind || '' });
  }
  saveTrip();
  render();
}

async function geocode(q) {
  const r = await nominatim(`search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`);
  if (!r.length) throw new Error(`Hittade ingen plats som heter ${q}.`);
  return { name: r[0].name || q.split(',')[0], lat: Number(r[0].lat), lon: Number(r[0].lon), type: r[0].type || '', area: areaOf(r[0].display_name) };
}
// "Visby, Region Gotland, Gotlands län, 621 57, Sverige" → "Gotlands län, Sverige", så att man ser att det blev rätt ort.
const areaOf = (full) => String(full || '').split(', ').slice(1).filter((x) => !/^[\d\s-]+$/.test(x)).slice(-2).join(', ');

// Rutten från start via egna stopp till mål. Sparas så att den inte räknas om i onödan.
async function tripRoute(here) {
  const start = trip.from || here;
  if (!start || !trip.to) throw new Error('Lägg in ett mål först.');
  const key = JSON.stringify([start.lat.toFixed(3), start.lon.toFixed(3), trip.stops, trip.to]);
  if (trip.route && trip.routeFrom === key) return trip.route;
  trip.route = await routeVia([start, ...trip.stops, trip.to]);
  trip.routeFrom = key;
  food.route = trip.route;
  return trip.route;
}

// Sevärdheter längs vägen, från två källor samtidigt: OpenStreetMap (Overpass) och Wikidata.
// Overpass är ofta överbelastad, så Wikidata gör att listan fungerar ändå. Bara platser med Wikipedia/Wikidata tas med.
const WD_CLASSES = {
  Q23413: 'Slott/borg', Q17715832: 'Borgruin', Q879050: 'Herrgård', Q1802963: 'Herrgård', Q16560: 'Slott', Q16970: 'Kyrka', Q2977: 'Domkyrka',
  Q33506: 'Museum', Q207694: 'Konstmuseum', Q756102: 'Friluftsmuseum', Q109607: 'Ruin', Q839954: 'Fornlämning', Q57821: 'Fästning',
  Q44613: 'Kloster', Q744099: 'Fornborg', Q570116: 'Sevärdhet', Q43501: 'Djurpark', Q194195: 'Nöjespark', Q39715: 'Fyr',
  Q6017969: 'Utsiktsplats', Q46169: 'Nationalpark', Q34038: 'Vattenfall',
};
function routePoints(route, stepKm) {
  const pts = [];
  let last = null;
  route.coords.forEach((c, i) => { if (!last || distKm(last.lat, last.lon, c.lat, c.lon) >= stepKm) { pts.push({ ...c, sec: route.t[i] }); last = c; } });
  return pts;
}
async function sightsOverpass(route) {
  const total = route.distance / 1000;
  const pts = routePoints(route, Math.max(3, total / 70));
  const poly = pts.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(',');
  const r = total > 150 ? 3000 : 2000;
  const q = `[out:json][timeout:30];(
    nwr(around:${r},${poly})[tourism~"^(attraction|museum|viewpoint|zoo|theme_park)$"][name][~"^(wikipedia|wikidata)$"~"."];
    nwr(around:${r},${poly})[historic~"^(castle|ruins|archaeological_site|fort|manor|monastery|battlefield|church|monument|city_gate)$"][name][~"^(wikipedia|wikidata)$"~"."];
  );out tags center 300;`;
  const res = await overpass(q, 25000, 1);
  return (res.elements || []).map((el) => {
    const t = el.tags || {};
    let wiki = null;
    if (t.wikipedia && t.wikipedia.includes(':')) { const [l, ...rest] = t.wikipedia.split(':'); if (/^[a-z-]{2,12}$/.test(l)) wiki = wikiUrl(l, rest.join(':')); }
    return { name: t[`name:${state.lang}`] || t.name, intl: t['name:en'] || t.name, kind: SIGHT_TYPES[t.tourism] || SIGHT_TYPES[t.historic] || 'Sevärdhet', lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, wiki, tags: t, links: 3 };
  });
}
// Wikipedia-artiklar nära punkter längs vägen, filtrerade med Wikidata på typ (slott, kyrka, museum …).
async function sightsWikidata(route) {
  const total = route.distance / 1000;
  const maxOff = nearRouteKm(route);
  const pts = routePoints(route, Math.max(6, total / 25)).slice(0, 30);
  const found = new Map();
  let answers = 0;
  const geo = async (lang, p) => {
    const res = await wikiApi(lang, { action: 'query', generator: 'geosearch', ggscoord: `${p.lat}|${p.lon}`, ggsradius: '10000', ggslimit: '50', prop: 'coordinates|pageprops', ppprop: 'wikibase_item' });
    answers++;
    for (const pg of res.query?.pages || []) {
      const c = pg.coordinates?.[0], q = pg.pageprops?.wikibase_item;
      if (!c || !q || found.has(q)) continue;
      if (nearestOnRoute(route, c.lat, c.lon).d > maxOff) continue;
      found.set(q, { name: pg.title, lat: c.lat, lon: c.lon, wiki: wikiUrl(lang, pg.title) });
    }
  };
  for (const lang of [state.lang, 'en']) {
    for (let i = 0; i < pts.length; i += 5) await Promise.all(pts.slice(i, i + 5).map((p) => geo(lang, p).catch(() => {})));
    if (found.size >= 15) break;
  }
  if (!answers) throw new Error(NO_ANSWER);
  if (!found.size) return [];
  const ids = [...found.keys()].slice(0, 400);
  const sparql = `SELECT ?item ?cls ?links WHERE {
  VALUES ?item { ${ids.map((q) => 'wd:' + q).join(' ')} }
  VALUES ?cls { ${Object.keys(WD_CLASSES).map((q) => 'wd:' + q).join(' ')} }
  ?item wdt:P31 ?cls ; wikibase:sitelinks ?links .
}`;
  const res = await getJSON(`https://query.wikidata.org/sparql`, { method: 'POST', headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(sparql) }, 25000);
  const out = (res.results?.bindings || []).map((b) => {
    const q = b.item.value.split('/').pop(), cls = b.cls.value.split('/').pop();
    return { ...found.get(q), kind: WD_CLASSES[cls] || 'Sevärdhet', links: Number(b.links?.value || 0), cls };
  }).filter((x) => x.name);
  return preferLocal(out, 'name');
}
async function sightsAlongRoute(route) {
  const maxOff = nearRouteKm(route);
  const [a, b] = await Promise.allSettled([sightsOverpass(route), sightsWikidata(route)]);
  await localLinks(a.value || []).catch(() => {});
  const own = allOwn().map((o) => ({ ...o, own: true, links: 5 }));
  const list = [...own, ...(a.value || []), ...(b.value || [])];
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('Kartdatabaserna svarar inte just nu. Försök igen om en stund.');
  const seen = [];
  return list
    .filter((x) => x.lat != null && x.name)
    .filter((x) => { const dup = seen.some((y) => y.name === x.name || distKm(y.lat, y.lon, x.lat, x.lon) < 0.15); if (!dup) seen.push(x); return !dup; })
    .map((x) => {
      const near = nearestOnRoute(route, x.lat, x.lon);
      return { ...x, off: near.d, sec: near.sec, eta: Math.round((near.sec + near.d * 2 * 60) / 60), score: interestScore(x) + Math.min(3, Math.log2((x.links || 1) + 1)) - near.d / 2 };
    })
    .filter((x) => x.off <= maxOff)
    .sort((a, b) => b.score - a.score).slice(0, 30)
    .sort((a, b) => a.eta - b.eta);
}

// ---------- Avstickare ----------
// Hur mycket extra körtid en avstickare får ta, i minuter. 0 = bara det som ligger nära vägen.
const DETOURS = [[0, 'Nära vägen'], [15, '15 min'], [30, '30 min'], [60, '1 tim']];
// Platsen ska finnas på så här många språk på Wikipedia, och på fler om omvägen är längre än en halvtimme.
const detourLinks = (extra) => (extra > 30 ? 3 : 2);
const DETOUR_KM_MIN = 0.65;  // så långt från vägen, fågelvägen, hinner man högst per minut extra körtid
const DETOUR_MIN_KM = 2.3;   // ungefärlig extra körtid per kilometer när vägtjänsten inte svarar
const DETOUR_WINDOW = 1200;  // man får lämna rutten upp till 20 minuter före och komma tillbaka 20 minuter efter
const DETOUR_MAX = 20;
const detour = { loading: false, error: '' };
const detourMin = () => { const m = Number(localStorage.getItem('detour')); return DETOURS.some(([x]) => x === m) ? m : 0; };
const nearRouteKm = (route) => (route.distance > 150000 ? 4 : 2.5);

// Kända platser inom en cirkel, från Wikidata. Bara de som har en artikel på valt språk eller engelska.
// Typen måste filtreras före antalet språk, annars tar frågan för lång tid i städer.
const detourClasses = () => Object.keys(WD_CLASSES).filter((q) => q !== 'Q16970' || getInterests().includes('kyrkor'));
async function detourCircle(c, km, classes = detourClasses(), minLinks = detourLinks(0)) {
  const sparql = `SELECT ?item ?cls ?links ?coord ?loc ?eng WHERE {
  hint:Query hint:optimizer "None" .
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${c.lon.toFixed(3)} ${c.lat.toFixed(3)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${Math.ceil(km)}" . }
  ?item wdt:P31 ?cls . FILTER(?cls IN (${classes.map((q) => 'wd:' + q).join(',')}))
  ?item wikibase:sitelinks ?links . FILTER(?links >= ${minLinks})
  OPTIONAL { ?loc schema:about ?item ; schema:isPartOf <https://${state.lang}.wikipedia.org/> }
  OPTIONAL { ?eng schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
} ORDER BY DESC(?links) LIMIT 400`;
  const res = await getJSON('https://query.wikidata.org/sparql', { method: 'POST', headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(sparql) }, 15000);
  return (res.results?.bindings || []).map((b) => {
    const m = b.coord.value.match(/^Point\(([-\d.]+) ([-\d.]+)\)/), w = parseWikiUrl(b.loc?.value || b.eng?.value || '');
    return m && w ? { name: w.title, lat: Number(m[2]), lon: Number(m[1]), wiki: wikiUrl(w.lang, w.title), kind: WD_CLASSES[b.cls.value.split('/').pop()] || 'Sevärdhet', links: Number(b.links.value) } : null;
  }).filter(Boolean);
}
// Verklig extra körtid: från rutten till platsen och tillbaka, minus tiden det ändå hade tagit att köra den biten.
async function detourTimes(route, list) {
  const at = (sec) => { const i = route.t.findIndex((t) => t >= sec); return i < 0 ? route.coords.length - 1 : i; };
  // En omväg får inte hoppa över ett stopp man redan har lagt in.
  const marks = [0, ...trip.stops.map((x) => nearestOnRoute(route, x.lat, x.lon).sec), route.duration];
  for (const x of list) {
    x.a = at(Math.max(x.sec - DETOUR_WINDOW, ...marks.filter((m) => m <= x.sec)));
    x.b = at(Math.min(x.sec + DETOUR_WINDOW, ...marks.filter((m) => m >= x.sec)));
  }
  const ask = async (part) => {
    const n = part.length, ll = (p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
    const path = [...part.map((x) => route.coords[x.a]), ...part, ...part.map((x) => route.coords[x.b])].map(ll).join(';');
    const idx = (from, to) => Array.from({ length: to - from }, (_, i) => from + i).join(';');
    // Rader: vägen före och platserna. Kolumner: platserna och vägen efter.
    const res = await getJSON(`https://router.project-osrm.org/table/v1/driving/${path}?annotations=duration&sources=${idx(0, 2 * n)}&destinations=${idx(n, 3 * n)}`, {}, 15000);
    part.forEach((x, i) => {
      const out = res.durations?.[i]?.[i], back = res.durations?.[n + i]?.[n + i];
      if (out == null || back == null) { x.extra = Infinity; return; } // ingen bilväg dit, till exempel en ö
      x.extra = Math.max(1, Math.round((out + back - (route.t[x.b] - route.t[x.a])) / 60));
      x.eta = Math.round((route.t[x.a] + out) / 60);
    });
  };
  for (let i = 0; i < list.length; i += 33) await ask(list.slice(i, i + 33)).catch(() => {}); // då gäller uppskattningen
}
async function detoursAlongRoute(route, limit) {
  const total = route.distance / 1000, maxKm = limit * DETOUR_KM_MIN, nearKm = nearRouteKm(route);
  const step = Math.max(maxKm * 1.6, total / 12);
  const km = Math.min(60, Math.hypot(maxKm, step / 2));
  const pts = routePoints(route, step);
  const end = route.coords[route.coords.length - 1], last = pts[pts.length - 1];
  if (distKm(last.lat, last.lon, end.lat, end.lon) > step / 2) pts.push(end);
  const raw = allOwn().map((o) => ({ ...o, own: true, links: 5 }));
  let failed = 0;
  for (let i = 0; i < pts.length; i += 3) {
    await Promise.all(pts.slice(i, i + 3).map(async (c) => {
      try { raw.push(...await detourCircle(c, km)); } catch { failed++; }
    }));
  }
  if (failed === pts.length) throw new Error('Kartdatabaserna svarar inte just nu. Försök igen om en stund.');
  const near = trip.near || [], seen = [];
  let list = raw.filter((x) => {
    if (near.concat(seen).some((y) => y.name === x.name || distKm(y.lat, y.lon, x.lat, x.lon) < 0.15)) return false;
    return seen.push(x);
  }).map((x) => {
    const n = nearestOnRoute(route, x.lat, x.lon);
    const extra = Math.round(n.d * DETOUR_MIN_KM);
    return { ...x, off: n.d, sec: n.sec, extra, eta: Math.round(n.sec / 60 + extra / 2) };
  }).filter((x) => x.off > nearKm && x.off <= maxKm);
  const score = (x) => interestScore(x) + Math.min(4, Math.log2(x.links + 1)) - x.extra / 15;
  list = list.sort((a, b) => score(b) - score(a)).slice(0, 66);
  await detourTimes(route, list);
  // Högst fyra per tiondel av resan, så att förslagen inte samlas kring en enda stad.
  const per = {};
  list = list.filter((x) => x.extra <= limit && x.links >= detourLinks(x.extra)).map((x) => ({ ...x, score: score(x) })).sort((a, b) => b.score - a.score)
    .filter((x) => { const k = Math.floor((x.sec / route.duration) * 10); per[k] = (per[k] || 0) + 1; return per[k] <= 4; }).slice(0, DETOUR_MAX);
  return list.map(({ a, b, ...x }) => {
    // Här säger reseguiden till: ungefär åtta minuter innan rutten är som närmast platsen, så att man hinner svänga av.
    const c = route.coords[Math.max(a, route.t.findIndex((t) => t >= Math.max(0, x.sec - 480)))];
    return { ...x, detour: true, leave: { lat: c.lat, lon: c.lon } };
  });
}
async function findDetours() {
  const route = trip.route, limit = detourMin();
  trip.sights = trip.near; detour.error = ''; detour.loading = limit > 0;
  render();
  if (!limit) return;
  const current = () => trip.route === route && detourMin() === limit;
  try {
    const far = await detoursAlongRoute(route, limit);
    if (current()) trip.sights = [...trip.near, ...far].sort((a, b) => a.sec - b.sec);
  } catch (e) { if (current()) detour.error = plainError(e); }
  if (current()) { detour.loading = false; render(); }
}
function setDetour(min) {
  localStorage.setItem('detour', String(min));
  if (trip.near && trip.route) findDetours(); else render();
}
function detourPicker() {
  const min = detourMin();
  return `<div class="card form"><label class="field-label">Så långa avstickare vill jag göra</label>
    <div class="segmented four" role="radiogroup" aria-label="Så långa avstickare vill jag göra">${DETOURS.map(([m, l]) => `<button type="button" role="radio" aria-checked="${m === min}" data-detour="${m}">${l}</button>`).join('')}</div>
    <p class="meta">${min ? 'Extra körtid fram och tillbaka till vägen. Tiden på platsen tillkommer.' : 'Visar bara det som ligger några kilometer från vägen.'}</p>
    ${detour.loading ? '<p class="meta" role="status">Letar efter avstickare…</p>' : detour.error ? `<p class="meta err">${esc(detour.error)}</p>` : min && trip.sights && !trip.sights.some((x) => x.detour) ? '<p class="meta">Jag hittade inga avstickare inom den tiden.</p>' : ''}</div>`;
}

async function planTrip({ quiet = false } = {}) {
  if (!quiet) used('f.rutt');
  trip.loading = true; trip.error = ''; trip.sights = trip.near = null; food.results = null;
  render();
  try {
    let here = null;
    if (!trip.from) {
      if (state.manual || state.lat == null) here = state.lat != null ? { lat: state.lat, lon: state.lon } : null;
      else { try { const p = await getPosition(10000); here = { lat: p.lat, lon: p.lon }; } catch { here = { lat: state.lat, lon: state.lon }; } }
      if (!here) throw new Error('Jag vet inte var du är. Skriv in en startpunkt.');
    }
    const route = await tripRoute(here);
    // Rutten kan ha ändrats, så räkna om när man passerar de valda stoppen.
    for (const p of trip.picked) { const n = nearestOnRoute(route, p.lat, p.lon); p.sec = n.sec; p.eta = Math.round(n.sec / 60 + (p.extra ? p.extra / 2 : n.d * 2)); }
    trip.loading = false;
    suggestNights();
    render();
    const near = await sightsAlongRoute(route);
    if (trip.route !== route) return; // resan ändrades under tiden
    trip.near = near;
    trip.loading = false;
    await findDetours();
    if (trip.route !== route) return;
  } catch (e) {
    trip.error = plainError(e);
  } finally {
    trip.loading = false;
  }
  render();
  if (trip.sights && !quiet && autoRead()) speak(tripNarration(), 'Resan');
}

// ---------- Övernattning ----------
// Egna övernattningar ligger bland stoppen med sleep: true. På långa resor föreslår appen orter
// ungefär där dagens körning tar slut, och boenden i den ort man väljer.
const DAY_HOURS = [4, 5, 6, 8];
const sleep = { hours: Number(localStorage.getItem('day-hours')) || 6, nights: [], loading: false, open: '', stays: {}, type: 'alla' };
const STAY_TYPES = { alla: 'Alla', hotell: 'Hotell', rum: 'Vandrarhem och B&B', camping: 'Camping' };
const STAY_IC = { alla: 'lay', hotell: 'bed', rum: 'ppl', camping: 'tent' };
const STAY_OSM = { hotel: ['hotell', 'Hotell'], motel: ['hotell', 'Motell'], hostel: ['rum', 'Vandrarhem'], guest_house: ['rum', 'B&B'], camp_site: ['camping', 'Camping'] };
const STAY_GOOGLE = { hostel: ['rum', 'Vandrarhem'], guest_house: ['rum', 'B&B'], bed_and_breakfast: ['rum', 'B&B'], inn: ['rum', 'Värdshus'], motel: ['hotell', 'Motell'], campground: ['camping', 'Camping'], rv_park: ['camping', 'Ställplats'], camping_cabin: ['camping', 'Stugor'] };

// Lägger in stoppet där det ger minst omväg, så att ordningen på rutten blir rätt.
function insertStop(x) {
  const start = trip.from || (state.lat != null ? { lat: state.lat, lon: state.lon } : null);
  const pts = [start, ...trip.stops, trip.to];
  const d = (a, b) => (a && b ? distKm(a.lat, a.lon, b.lat, b.lon) : 0);
  let best = { extra: Infinity, i: trip.stops.length };
  for (let i = 0; i <= trip.stops.length; i++) {
    const extra = d(pts[i], x) + d(x, pts[i + 1]) - d(pts[i], pts[i + 1]);
    if (extra < best.extra) best = { extra, i };
  }
  trip.stops.splice(best.i, 0, x);
}
// Resans etapper mellan övernattningarna, i sekunder från start.
function tripLegs() {
  const r = trip.route;
  if (!r) return [];
  const marks = trip.stops.filter((x) => x.sleep).map((x) => ({ sec: nearestOnRoute(r, x.lat, x.lon).sec, name: x.name })).sort((a, b) => a.sec - b.sec);
  const legs = [];
  let from = 0;
  for (const m of [...marks, { sec: r.duration, name: trip.to.name }]) { legs.push({ from, to: m.sec, name: m.name }); from = m.sec; }
  return legs;
}
// Var man behöver sova om man kör högst så många timmar om dagen (med lite marginal).
function nightTargets() {
  const max = sleep.hours * 3600;
  return tripLegs().flatMap((l) => {
    const len = l.to - l.from, n = Math.max(0, Math.ceil(len / (max * 1.15)) - 1);
    return Array.from({ length: n }, (_, i) => l.from + (len * (i + 1)) / (n + 1));
  });
}
async function townAt(route, sec) {
  const c = route.coords[route.t.findIndex((x) => x >= sec)];
  if (!c) return null;
  const a = (await nominatim(`reverse?format=jsonv2&lat=${c.lat.toFixed(4)}&lon=${c.lon.toFixed(4)}&zoom=10&addressdetails=1`)).address || {};
  // På landsbygden finns ofta bara kommunen. Den heter för det mesta som sin huvudort ("Söderhamns kommun").
  const name = a.city || a.town || a.village || (a.municipality || '').replace(/(?<!å|nä|for)s kommun$| (kommun|municipality)$/i, '');
  if (!name) return null;
  // Ortens centrum, inte punkten på vägen.
  const box = `${c.lon - 0.6},${c.lat + 0.3},${c.lon + 0.6},${c.lat - 0.3}`;
  const hit = (await nominatim(`search?format=jsonv2&limit=1&featureType=settlement&q=${encodeURIComponent(name)}&viewbox=${box}&bounded=1`))[0];
  if (!hit) return null;
  const at = { lat: Number(hit.lat), lon: Number(hit.lon) };
  const near = nearestOnRoute(route, at.lat, at.lon);
  return { name, lat: at.lat, lon: at.lon, off: near.d, sec: near.sec + near.d * 72, pop: 0 };
}
async function suggestNights() {
  const route = trip.route, targets = nightTargets();
  sleep.nights = []; sleep.loading = targets.length > 0;
  if (!targets.length) return;
  const windows = targets.map((t) => {
    const pts = [];
    for (const p of routeSlice(route, Math.max(0, t - 45 * 60), Math.min(route.duration, t + 45 * 60))) {
      const last = pts[pts.length - 1];
      if (!last || distKm(last.lat, last.lon, p.lat, p.lon) >= 8) pts.push(p);
    }
    return pts;
  });
  let towns = [];
  try {
    const q = `[out:json][timeout:25];(${windows.filter((w) => w.length).map((w) => `node[place~"^(city|town)$"][name](around:9000,${w.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(',')});`).join('')});out 300;`;
    towns = ((await Promise.race([overpass(q, 12000, 1), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000))])).elements || []).map((el) => {
      const near = nearestOnRoute(route, el.lat, el.lon);
      const pop = parseInt(String(el.tags.population || '').replace(/\D/g, ''), 10) || (el.tags.place === 'city' ? 60000 : 6000);
      return { name: el.tags[`name:${state.lang}`] || el.tags.name, lat: el.lat, lon: el.lon, off: near.d, sec: near.sec + near.d * 72, pop };
    });
  } catch { /* reserv nedan */ }
  const nights = [];
  for (const t of targets) {
    const score = (x) => Math.min(5.3, Math.log10(x.pop)) * 1.5 - Math.abs(x.sec - t) / 1200 - x.off / 5;
    let list = towns.filter((x) => Math.abs(x.sec - t) <= 3600).sort((a, b) => score(b) - score(a)).slice(0, 3);
    if (!list.length) {
      // Kartdatabasen svarade inte eller saknar orter där: slå upp orterna vid och strax före och efter punkten.
      for (const sec of targets.length > 2 ? [t] : [t, t - 1800, t + 1800]) {
        const x = await townAt(route, sec).catch(() => null);
        if (x && !list.some((y) => y.name === x.name)) list.push(x);
      }
    }
    nights.push({ towns: list, sel: 0 });
  }
  if (trip.route !== route) return; // resan ändrades under tiden
  sleep.nights = nights; sleep.loading = false;
  if (state.view === 'resa') render();
}

// Reserv när kartdatabasen inte svarar: samma sorts platser via adressökningen.
async function staysFromSearch(place) {
  const box = `${(place.lon - 0.14).toFixed(4)},${(place.lat + 0.07).toFixed(4)},${(place.lon + 0.14).toFixed(4)},${(place.lat - 0.07).toFixed(4)}`;
  const res = await Promise.all(['hotel', 'hostel', 'camping'].map((w) => nominatim(`search?format=jsonv2&limit=20&extratags=1&bounded=1&viewbox=${box}&q=${w}`)));
  return { elements: res.flat().filter((x) => x.name && STAY_OSM[x.type]).map((x) => ({ lat: Number(x.lat), lon: Number(x.lon), tags: { ...x.extratags, name: x.name, tourism: x.type } })) };
}
// Kartdatabasen är ofta överbelastad. Svarar den inte inom fem sekunder letar reserven samtidigt, och det som kommer först används.
function staysNear(place, q) {
  const main = overpass(q, 12000, 1);
  const spare = Promise.race([main.then(() => new Promise(() => {}), () => {}), new Promise((ok) => setTimeout(ok, 5000))])
    .then(() => staysFromSearch(place)).then((r) => (r.elements.length ? r : Promise.reject(new Error('Inga träffar'))));
  return Promise.any([main, spare]);
}
// Boenden nära en ort: OpenStreetMap, plus Google-betyg om användaren har en egen nyckel.
async function findStays(place) {
  const k = pickKey(place);
  sleep.open = k;
  if (sleep.stays[k]?.list?.length || sleep.stays[k]?.loading) return render();
  const st = sleep.stays[k] = { loading: true, list: null, error: '' };
  render();
  const q = `[out:json][timeout:25];nwr[tourism~"^(${Object.keys(STAY_OSM).join('|')})$"][name](around:8000,${place.lat.toFixed(5)},${place.lon.toFixed(5)});out tags center 150;`;
  const [osm, goo] = await Promise.allSettled([staysNear(place, q), googlePlaces([place], 8000, ['lodging'], () => {})]);
  const list = (osm.value?.elements || []).map((el) => {
    const t = el.tags || {}, [type, kind] = STAY_OSM[t.tourism] || [];
    const web = t.website || t['contact:website'] || '';
    return { name: t.name, type, kind, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, web: /^https?:\/\//i.test(web) ? web : '', stars: parseInt(t.stars, 10) || 0 };
  }).filter((x) => x.type && x.lat != null);
  for (const g of goo.value || []) {
    const lat = g.location.latitude, lon = g.location.longitude;
    const hit = list.find((x) => distKm(x.lat, x.lon, lat, lon) < 0.3 && sameName(x.name, g.displayName.text));
    const extra = { rating: g.rating || 0, votes: g.userRatingCount || 0 };
    if (hit) { Object.assign(hit, extra); hit.web = hit.web || g.websiteUri || ''; } else {
      const [type, kind] = STAY_GOOGLE[g.primaryType] || ['hotell', 'Hotell'];
      list.push({ name: g.displayName.text, type, kind, lat, lon, web: g.websiteUri || '', stars: 0, ...extra });
    }
  }
  const seen = new Set();
  st.list = list.map((x) => {
    const d = distKm(place.lat, place.lon, x.lat, x.lon);
    // Ordningen bygger bara på betyg och läge, aldrig på provision.
    const grade = x.votes ? (x.rating * x.votes + 3.8 * 30) / (x.votes + 30) : 3.6;
    return { ...x, d, town: place.name, score: grade * 2 - d / 3 + (x.web ? 0.3 : 0) };
  }).filter((x) => { const n = normName(x.name); return !seen.has(n) && seen.add(n); }).sort((a, b) => b.score - a.score);
  if (osm.status === 'rejected' && !st.list.length) st.error = 'Kartdatabasen svarar inte just nu. Försök igen om en liten stund.';
  st.loading = false;
  render();
}
// Väljer var man sover. Ett boende ersätter orten om man redan valt att sova där.
function sleepAt(x) {
  const old = trip.stops.findIndex((s) => s.sleep && distKm(s.lat, s.lon, x.lat, x.lon) < 12);
  if (old < 0 && trip.stops.length + trip.picked.length >= 9) { toast('Google Maps tar högst 9 stopp.'); return; }
  if (old >= 0) trip.stops.splice(old, 1);
  insertStop({ name: x.name, lat: x.lat, lon: x.lon, sleep: true, stay: !!(x.type || x.stay) });
  saveTrip();
  planTrip({ quiet: true });
}
function sleepAction(el) {
  const a = el.dataset.sleep, v = el.dataset.v;
  if (a === 'tab') { trip.section = 'sova'; render(); $('#sleep-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (a === 'hours') { sleep.hours = Number(v); localStorage.setItem('day-hours', v); suggestNights(); return render(); }
  if (a === 'type') { sleep.type = v; return render(); }
  if (a === 'town') { const [n, i] = v.split(':').map(Number); if (sleep.nights[n]) sleep.nights[n].sel = i; return render(); }
  const x = pickData.get(v);
  if (!x) return;
  if (a === 'stays') { if (sleep.open === v) { sleep.open = ''; return render(); } return findStays(x); }
  if (a === 'here') return sleepAt(x);
}
const nightsText = (n) => `${n} ${n === 1 ? 'natt' : 'nätter'}`;
function sleepNarration() {
  const n = nightTargets().length;
  return n ? ` Om du kör ${sleep.hours} timmar om dagen behöver du sova ${nightsText(n)} på vägen. Förslag finns under Sova.` : '';
}
function sleepBanner() {
  const n = nightTargets().length;
  if (!n || trip.section === 'sova') return '';
  return card('Lång resa', `<p>Om du kör ${sleep.hours} timmar om dagen behöver du sova ${nightsText(n)} på vägen.</p><button type="button" class="primary small" data-sleep="tab">Föreslå var</button>`);
}
function sleepBtn(x) {
  const k = pickKey(x), on = trip.stops.some((s) => s.sleep && pickKey(s) === k);
  pickData.set(k, x);
  return `<button type="button" class="pick ${on ? 'on' : ''}" data-sleep="here" data-v="${esc(k)}" aria-pressed="${on}">${on ? '✓ Sover här' : 'Sov här'}</button>`;
}
function stayItem(x) {
  const link = stayLink(x);
  return `<div class="item">${tile(STAY_IC[x.type] || 'bed')}<div class="item-main"><h3>${esc(x.name)}</h3>
    <div class="meta"><span class="badge">${esc(x.kind)}</span>${x.rating ? `★ ${fmtRating(x.rating)} (${x.votes}) · ` : x.stars ? `${'★'.repeat(Math.min(5, x.stars))} · ` : ''}<span>${fmtDist(x.d)} från centrum</span></div></div>
    <div class="item-actions">${sleepBtn(x)}${link}${x.web ? `<a class="link inline" href="${esc(x.web)}" target="_blank" rel="noopener">Webbplats</a>` : ''}</div></div>`;
}
function stayList(place) {
  const st = sleep.stays[pickKey(place)];
  if (sleep.open !== pickKey(place) || !st) return '';
  if (st.loading) return '<div class="skeleton"></div><div class="skeleton" style="width:70%"></div>';
  if (st.error) return `<p class="meta err">${esc(st.error)}</p>`;
  const list = st.list.filter((x) => sleep.type === 'alla' || x.type === sleep.type);
  return `<div class="chips">${Object.entries(STAY_TYPES).map(([k, l]) => iconChip(STAY_IC[k], esc(l), sleep.type === k, `data-sleep="type" data-v="${k}"`)).join('')}</div>
    ${list.length ? shortList(`sova-${pickKey(place)}`, list.map(stayItem), 5) : '<p>Jag hittade inga sådana boenden där.</p>'}`;
}
function staysBtn(place) {
  const k = pickKey(place);
  pickData.set(k, { ...pickData.get(k), ...place });
  return `<button type="button" class="link inline" data-sleep="stays" data-v="${esc(k)}">${sleep.open === k ? 'Dölj boenden' : 'Visa boenden'}</button>`;
}
function renderSleep() {
  const legs = tripLegs(), sleeps = trip.stops.filter((x) => x.sleep);
  let html = `<div class="card form" id="sleep-card">${heading('Övernattning', 'bed')}
    <label class="field-label">Så länge vill jag köra om dagen</label>
    <div class="segmented" role="radiogroup">${DAY_HOURS.map((h) => `<button type="button" role="radio" aria-checked="${h === sleep.hours}" data-sleep="hours" data-v="${h}">${h} tim</button>`).join('')}</div>
    ${sleeps.length ? legs.filter((l, i) => i < legs.length - 1 || l.to - l.from > 1200).map((l, i) => `<p class="meta"><b>Dag ${i + 1}</b> · <span>till ${esc(l.name)}</span> · ${fmtMin(Math.round((l.to - l.from) / 60))}</p>`).join('') : ''}</div>`;
  if (sleep.loading) html += skeleton('Letar bra ställen att sova på…');
  else if (sleep.nights.length) {
    html += card('Förslag på vägen', sleep.nights.map((n, i) => {
      const t = n.towns[n.sel];
      if (!t) return '<p class="meta">Jag hittade ingen lämplig ort. Skriv in en egen med + Övernattning.</p>';
      pickData.set(pickKey(t), { name: t.name, lat: t.lat, lon: t.lon });
      return `<div class="night"><h3>${esc(t.name)}</h3><p class="meta"><span>efter ca ${fmtMin(Math.round(t.sec / 60))}</span> · <span>${fmtDist(t.off)} från vägen</span></p>
        ${n.towns.length > 1 ? `<div class="chips">${n.towns.map((x, j) => `<button type="button" class="chip ${j === n.sel ? 'on' : ''}" data-sleep="town" data-v="${i}:${j}" aria-pressed="${j === n.sel}">${esc(x.name)}</button>`).join('')}</div>` : ''}
        <div class="trip-buttons">${staysBtn(t)}<button type="button" class="primary small" data-sleep="here" data-v="${esc(pickKey(t))}">Sov här</button></div>${stayList(t)}</div>`;
    }).join(''));
  } else if (!sleeps.length) html += card('', '<p class="meta">Resan går att köra på en dag. Vill du ändå sova på vägen, tryck på + Övernattning och skriv var.</p>');
  const places = [...sleeps.map((x) => ({ ...x, label: x.name })), { ...trip.to, label: trip.to.name }];
  html += card('Boenden där du ska vara', places.map((x) => `<div class="night"><div class="trip-row"><span class="dot ${x.sleep ? 'stop sleep' : 'end'}"></span><span class="trip-name">${esc(x.label)}</span>${staysBtn(x)}</div>${stayList(x)}</div>`).join('')
    + '<p class="meta">Data från OpenStreetMap, och från Google om du har en egen nyckel. Listan ordnas efter betyg och läge. Kontrollera pris och lediga rum innan du åker.</p>');
  return html;
}
// Bokningslänk för ett boende: partnerknappen (märkt Annons) när Stay22 är aktivt, annars en vanlig sökning utan provision.
// Camping bokas oftast på platsens egen webbplats.
function stayLink(x) {
  if (x.type === 'camping') return '';
  if (partnerOn('stay22')) return bookBtn({ partner: 'stay22', name: x.name, query: `${x.name}, ${x.town}`, hotel: x.name, town: x.town, place: 'resa', label: 'Sök rum', lat: x.lat, lon: x.lon, kind: x.kind, stay: true });
  if (isDriving()) return '';
  return `<a class="go" href="${esc(`https://www.booking.com/searchresults.html?${new URLSearchParams({ ss: `${x.name}, ${x.town}` })}`)}" target="_blank" rel="noopener">Sök rum</a>`;
}

// ---------- Resa utan täckning ----------
// Laddar ner det reseguiden behöver längs rutten (orter, sevärdheter och texter), så att den kan berätta även där nätet är dåligt.
const offline = { busy: false, progress: '', error: '' };
const getOffline = () => { try { return JSON.parse(localStorage.getItem('offline-trip') || 'null'); } catch { return null; } };
async function downloadTrip() {
  const r = trip.route;
  if (!r || offline.busy) return;
  offline.busy = true; offline.error = ''; offline.progress = 'Förbereder…'; render();
  const pts = [];
  let last = null;
  for (const c of r.coords) if (!last || distKm(last.lat, last.lon, c.lat, c.lon) >= 12) { pts.push(c); last = c; }
  pts.push(r.coords[r.coords.length - 1]);
  const pack = { at: Date.now(), to: trip.to?.name || '', towns: [], places: [], sights: [] };
  const seen = new Set();
  try {
    for (let i = 0; i < pts.length; i++) {
      const c = pts[i];
      offline.progress = `Laddar ner ${i + 1} av ${pts.length}…`; renderOfflineProgress();
      try {
        const res = await wikiApi(state.lang, { action: 'query', generator: 'geosearch', ggscoord: `${c.lat}|${c.lon}`, ggsradius: '10000', ggslimit: '20', prop: 'coordinates|description|extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20' });
        for (const pg of res.query?.pages || []) {
          if (seen.has(pg.title) || !pg.coordinates?.[0]) continue;
          seen.add(pg.title);
          pack.places.push({ name: pg.title, description: pg.description || '', lat: pg.coordinates[0].lat, lon: pg.coordinates[0].lon, text: cleanIntro(pg.extract || '') });
        }
      } catch { /* hoppa över punkten */ }
      try {
        const a = (await nominatim(`reverse?format=jsonv2&lat=${c.lat}&lon=${c.lon}&zoom=12&addressdetails=1`)).address || {};
        const town = a.city || a.town || a.village;
        if (town && !pack.towns.some((t) => t.name === town)) {
          let about = '';
          try { about = firstSentences(await wikiSummary(state.lang, town), 2); if (!new RegExp(town.split(' ')[0], 'i').test(about)) about = ''; } catch { /* utan text */ }
          pack.towns.push({ name: town, muni: a.municipality || '', lat: c.lat, lon: c.lon, text: about });
        }
      } catch { /* ok */ }
    }
    offline.progress = 'Sparar texter om sevärdheterna…'; renderOfflineProgress();
    for (const x of (trip.sights || []).slice(0, 30 + DETOUR_MAX)) {
      let text = x.desc || '';
      const w = parseWikiUrl(x.wiki);
      if (w) { try { text = firstSentences(await spokenSummary(w), 4) || text; } catch { /* ok */ } }
      pack.sights.push({ name: x.name, kind: x.kind || '', lat: x.lat, lon: x.lon, text, ...(x.detour ? { detour: true, extra: x.extra, eta: x.eta, sec: x.sec, leave: x.leave } : {}) });
    }
    localStorage.setItem('offline-trip', JSON.stringify(pack));
    offline.progress = '';
    speak(`Klart. Resan till ${pack.to} är nedladdad, med ${pack.towns.length} orter och ${pack.places.length + pack.sights.length} platser. Reseguiden kan berätta även där täckningen är dålig.`, 'Nedladdat');
  } catch (e) {
    offline.error = e?.name === 'QuotaExceededError' ? 'Telefonen har inte plats för mer. Ta bort en gammal nedladdning först.' : 'Nedladdningen avbröts. Försök igen när du har bra täckning.';
  } finally { offline.busy = false; render(); }
}
function renderOfflineProgress() { const el = $('#offline-status'); if (el) el.textContent = offline.progress; }
function offlineCard() {
  const p = getOffline();
  const same = p && p.to === trip.to?.name;
  const body = offline.busy
    ? `<p class="meta" id="offline-status">${esc(offline.progress)}</p><p class="meta">Låt appen vara öppen tills det är klart. Det tar ungefär en halv minut per tio mil.</p>`
    : `${offline.error ? `<p class="meta err">${esc(offline.error)}</p>` : ''}${same ? `<p class="meta">✓ Nedladdad ${esc(fmtDay(p.at))}: ${p.towns.length} orter och ${p.places.length + p.sights.length} platser. Reseguiden använder den när nätet är dåligt. Kartan och Google-rösten behöver fortfarande nät; då används telefonens röst.</p>` : '<p class="meta">Ska du köra där täckningen är dålig? Ladda ner resan medan du har nät, så kan reseguiden berätta om orter och sevärdheter längs vägen ändå.</p>'}
      <div class="trip-buttons">${p ? '<button class="link inline" data-offline="del">Ta bort nedladdning</button>' : '<span></span>'}<button class="primary small" data-offline="get">${same ? 'Ladda ner igen' : 'Ladda ner resan'}</button></div>`;
  return fold('offline', 'save', 'Utan täckning', body, { force: offline.busy, note: same ? '✓' : '' });
}
// Reseguiden när nätet inte svarar: ta det som finns i nedladdningen.
function offlineNext(lat, lon, cfg, wanted) {
  const p = getOffline();
  if (!p) return null;
  const lane = laneAt(lat, lon);
  const s = p.sights.map((x) => ({ x, d: distKm(lat, lon, x.lat, x.lon) })).filter((c) => (lane ? !c.x.detour && lane.sees(c.x, Math.max(cfg.km, 3)) : c.d <= Math.max(cfg.km, 3)) && !guide.told.has('r' + c.x.name)).sort((a, b) => a.d - b.d)[0];
  if (s) { guide.told.add('r' + s.x.name); if (lane) return aheadAsk(s.x, s.x.name, s.d, s.x.text, 'r' + s.x.name, true); return { title: s.x.name, at: s.x, text: `På din rutt: ${s.x.name}, ${spokenDist(s.d)}. ${s.x.text}` }; }
  const far = p.sights.find((x) => x.detour && detourDue(x, lat, lon, lane) && (isPicked(x) || wanted(x)));
  if (far) return detourStory(far, far.text);
  if (!cfg.only) {
    const t = p.towns.map((x) => ({ x, d: distKm(lat, lon, x.lat, x.lon) })).filter((c) => c.d < 4 && c.x.name !== guide.town && !guide.told.has('t' + c.x.name)).sort((a, b) => a.d - b.d)[0];
    if (t) { guide.town = t.x.name; guide.told.add('t' + t.x.name); return { title: t.x.name, text: `Nu kommer du till ${t.x.name}${t.x.muni && t.x.muni !== t.x.name ? ` i ${t.x.muni}` : ''}. ${t.x.text}` }; }
  }
  const pl = p.places.filter((x) => !guide.told.has(x.name) && GUIDE_WORTHY.test(`${x.name} ${x.description} ${x.text.slice(0, 200)}`) && wanted({ name: x.name, description: `${x.description} ${x.text.slice(0, 200)}` }))
    .map((x) => ({ x, d: distKm(lat, lon, x.lat, x.lon) })).filter((c) => (lane ? lane.sees(c.x, cfg.km) : c.d <= cfg.km)).sort((a, b) => a.d - b.d)[0];
  if (pl) { guide.told.add(pl.x.name); if (lane) return aheadAsk({ ...pl.x, desc: pl.x.description }, pl.x.name, pl.d, pl.x.text, pl.x.name); return { title: pl.x.name, at: pl.x, text: `${pl.x.name}, ${spokenDist(pl.d)}. ${pl.x.text}` }; }
  return null;
}

function tripNarration() {
  const r = trip.route;
  if (!r) return '';
  const mins = Math.round(r.duration / 60), h = Math.floor(mins / 60), m = mins % 60;
  const dur = h ? `${h} timm${h === 1 ? 'e' : 'ar'}${m ? ` och ${m} minuter` : ''}` : `${m} minuter`;
  const top = (trip.sights || []).slice().sort((a, b) => b.score - a.score).slice(0, 3).sort((a, b) => a.eta - b.eta);
  const along = top.length ? ` Längs vägen finns bland annat ${joinList(top.map((x) => `${x.name}${x.eta < 3 ? ' direkt i början' : `, efter cirka ${spokenMin(x.eta)}`}`))}.` : '';
  return `Resan till ${trip.to.name} är ${Math.round(r.distance / 1000)} kilometer och tar ungefär ${dur}.${along}${sleepNarration()} Tryck på plus Stopp för att lägga till ett stopp.`;
}

// Hela resan som en Google Maps-rutt. Egna stopp och valda ställen sorteras i den ordning man passerar dem.
// Under färd räknas rutten från där du är nu, och stopp du redan har passerat tas inte med. Annars leder Google Maps tillbaka.
function tripHere() {
  if (state.manual || (trip.from && !guide.on)) return null; // en resa som planeras från en annan plats
  return guide.on && guide.at ? guide.at : state.lat != null ? { lat: state.lat, lon: state.lon } : null;
}
function stopPassed(x, here) {
  if (!here) return false;
  if (trip.passed.includes(pickKey(x)) || distKm(here.lat, here.lon, x.lat, x.lon) < 0.2) return true;
  if (!trip.route) return false;
  // Går rutten samma väg fram och tillbaka gäller första gången, så att en omväg som är kvar inte försvinner.
  const { coords, t } = trip.route, near = nearestOnRoute(trip.route, here.lat, here.lon).d;
  if (near > 20) return false;
  const i = coords.findIndex((c) => distKm(here.lat, here.lon, c.lat, c.lon) <= near + 1);
  return nearestOnRoute(trip.route, x.lat, x.lon).sec < t[i] - 60;
}
// Under färd: kom ihåg vilka stopp du har varit vid, även om appen startas om.
function notePassed(lat, lon) {
  const now = [...trip.stops, ...trip.picked].filter((x) => distKm(lat, lon, x.lat, x.lon) < 0.5 && !trip.passed.includes(pickKey(x)));
  if (now.length) { trip.passed.push(...now.map(pickKey)); saveTrip(); }
}
function tripMapsUrl(extra = []) {
  if (!trip.to) return '';
  const route = trip.route, here = tripHere();
  const order = (x) => (x.sec != null ? x.sec : x.eta != null ? x.eta * 60 : route ? nearestOnRoute(route, x.lat, x.lon).sec : 0);
  const wps = [...[...trip.stops, ...trip.picked].filter((x) => !stopPassed(x, here)), ...extra]
    .filter((x, i, a) => a.findIndex((y) => pickKey(y) === pickKey(x)) === i)
    .map((x) => ({ ...x, o: order(x) })).sort((a, b) => a.o - b.o).slice(0, 9);
  const u = new URLSearchParams({ api: '1', destination: `${trip.to.lat},${trip.to.lon}`, travelmode: 'driving' });
  const ll = (x) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
  u.set('destination', ll(trip.to));
  // Utan origin börjar Google Maps där telefonen är. Det är rätt under färd, men inte när resan planeras från en sökt plats.
  const start = here ? null : trip.from || (state.manual && state.lat != null ? { lat: state.lat, lon: state.lon } : null);
  if (start) u.set('origin', ll(start));
  if (wps.length) u.set('waypoints', wps.map(ll).join('|'));
  return `https://www.google.com/maps/dir/?${u.toString().replace(/%2C/g, ',').replace(/%7C/g, '|')}`;
}

function tripSightItem(x) {
  const title = x.wiki ? `<a href="${esc(readUrl(x.wiki))}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name);
  return `<div class="item has-more">${tile(kindIcon(x.kind, x.name))}<div class="item-main"><h3>${title}</h3>
    <div class="meta"><span class="badge">${esc(x.kind)}</span>om ca ${fmtMin(x.eta)} · ${x.detour ? `avstickare, ca ${fmtMin(x.extra)} extra` : `${fmtDist(x.off)} från vägen`}${foreignNote(x)}</div><div class="more-box" hidden></div></div>
    <div class="item-actions">${pickBtn(x)}${x.wiki ? moreBtn(x) : ''}${ticketBtn(x, 'resa')}</div>${favBtn(x)}</div>`;
}

// ---------- Utflyktsförslag: "vi har tre timmar och två barn" blir en färdig tur ----------
const outing = { hours: 3, kids: false, walk: false, loading: false, error: '', plan: null, skip: new Set(), theme: '', custom: '',
  where: '', placeText: null, place: null, savedId: '', reach: 0, free: false, max: 0, single: false }; // reach: längsta restid dit i minuter, 0 = spelar ingen roll.
  // where: here | other | '' (inte valt). Se outWhere. free: bara gratis. max: högsta summa per person i kronor, 0 = ingen gräns.
  // hours: 0 = ingen tidsgräns. single: bara en aktivitet.
// Temaresor: samma runda som en utflykt, men bara platser som hör till temat.
// kind = typer från Wikidata, name = ord i namnet på Wikipedia-artiklar som saknar typ.
const OUT_THEMES = {
  ...FUN_THEMES,
  slott: { tag: 'Slott', ic: 'castle', label: 'Slott och borgar', title: 'slott och borgar', kind: /Slott|Borg|Herrgård|Fästning|Fornborg/, name: /(slott|borg\b|borgen|herrgård|säteri|fästning|castle|manor)/i },
  forntid: { tag: 'Fornlämning', ic: 'stone', label: 'Vikingar och forntid', title: 'vikingar och forntid', kind: /Fornlämning|Fornborg/, name: /(runsten|runristning|gravfält|fornborg|vikinga|hällrist|skeppssättning|domarring|ättehög|storhög|kungshög|fornlämning|runestone|viking|burial)/i },
  kyrkor: { tag: 'Kyrka', ic: 'church', label: 'Kyrkor', title: 'kyrkor och kloster', kind: /Kyrka|Domkyrka|Kloster/, name: /(kyrka|kloster|kapell|church|cathedral|abbey)/i },
  natur: { tag: 'Natur', ic: 'tree', label: 'Natur', title: 'natur och utsikter', kind: /Nationalpark|Vattenfall|Utsiktsplats/, name: /(naturreservat|nationalpark|vattenfall|utsikt|ravin|grotta|national park|waterfall|nature reserve)/i },
  museer: { tag: 'Museum', ic: 'museum', label: 'Museer', title: 'museer', kind: /Museum/, name: /(museum|museet|konsthall)/i },
  film: { tag: 'Filmplats', ic: 'film', label: 'Filmplatser', title: 'filmplatser', kind: null, name: null },
  // Teman med osm hämtas direkt från kartan: det är där det syns vad som finns i dag.
  lokalmat: { ic: 'cheese', label: 'Lokal mat', title: 'lokal mat', osm: ['[shop~"^(farm|cheese|dairy)$"]', '[amenity=marketplace]', '[craft~"^(cheese|beekeeper|oil_mill)$"]'] },
  ol: { ic: 'beer', label: 'Ölprovning', title: 'öl och bryggerier', alcohol: true, osm: ['[craft=brewery]', '[microbrewery=yes]', '[industrial=brewery]'] },
  vin: { ic: 'wine', label: 'Vin', title: 'vin och vingårdar', alcohol: true, osm: ['[craft=winery]', '[tourism=wine_cellar]', '[shop=winery]'] },
  sprit: { ic: 'bottle', label: 'Destillerier', title: 'destillerier', alcohol: true, osm: ['[craft=distillery]'] },
  eget: { ic: 'pen', label: 'Eget tema', title: '', custom: true },
};
// Museer av särskilda slag (sjöhistoriska, stads-, musik- och naturhistoriska museer …), utöver dem i WD_CLASSES.
const MUSEUM_CLASSES = ['Q1863818', 'Q17431399', 'Q2327632', 'Q97662266', 'Q16735822', 'Q17000320', 'Q17455058', 'Q2772772', 'Q12104174', 'Q1970365', 'Q588140', 'Q2516357', 'Q10416961', 'Q2087181', 'Q2106220', 'Q3329412', 'Q1595639', 'Q10571947'];
const themeTitle = () => (outing.theme === 'eget' ? `"${outing.custom}"` : OUT_THEMES[outing.theme]?.title || '');
// Provningar börjar som promenad, så att ingen behöver köra.
function setOutTheme(k) {
  outing.theme = k in OUT_THEMES ? k : '';
  if (OUT_THEMES[k]?.alcohol) { outing.walk = true; outing.kids = false; }
}
function readCustomTheme() { const el = $('#outing-custom'); if (el && outing.theme === 'eget') outing.custom = el.value.trim().slice(0, 60); }
const isAlcoholTour = () => !!OUT_THEMES[outing.theme]?.alcohol || (outing.theme === 'eget' && /(öl\b|ölprov|vin\b|vinprov|whisk|snaps|brygg|\bpub|\bbar\b|beer|wine|bier|wein)/i.test(outing.custom));
const OSM_KIND = [
  [(t) => indoorKind(t) === 'Simhall', 'Simhall'], [(t) => t.leisure === 'water_park', 'Badland'],
  [(t) => t.craft === 'brewery' || t.microbrewery === 'yes' || t.industrial === 'brewery', 'Bryggeri'],
  [(t) => t.craft === 'winery' || t.tourism === 'wine_cellar' || t.shop === 'winery', 'Vingård'],
  [(t) => t.craft === 'distillery', 'Destilleri'], [(t) => t.shop === 'farm', 'Gårdsbutik'],
  [(t) => t.shop === 'cheese' || t.craft === 'cheese' || t.shop === 'dairy', 'Ost och mejeri'], [(t) => t.amenity === 'marketplace', 'Marknad'],
  [(t) => t.craft === 'beekeeper', 'Biodlare'], [(t) => t.craft === 'oil_mill', 'Oljepress'], [(t) => t.amenity === 'restaurant', 'Restaurang'], [(t) => t.amenity === 'cafe', 'Kafé'],
  [(t) => t.tourism === 'museum', 'Museum'], [(t) => t.tourism === 'gallery', 'Galleri'], [(t) => t.shop, 'Butik'], [(t) => t.craft, 'Hantverk'], [(t) => t.amenity === 'pub' || t.amenity === 'bar', 'Pub'],
];
const osmPlace = (el) => {
  const t = el.tags || {};
  return { name: t.name, kind: funKind(t) || (OSM_KIND.find(([f]) => f(t)) || [0, 'Sevärdhet'])[1], lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, hours: t.opening_hours || '', indoor: tagIndoor(t), fee: t.fee || '', charge: t.charge || '', wiki: t.wikipedia ? wikiUrl(t.wikipedia.split(':')[0], t.wikipedia.split(':').slice(1).join(':')) : '',
    links: 3 + (t.website || t['contact:website'] ? 2 : 0) + (t.opening_hours ? 2 : 0) + (t.wikidata ? 4 : 0) + (t.tourism ? 2 : 0) };
};
async function osmTheme(filters, lat, lon, km) {
  const q = `[out:json][timeout:25];(${filters.map((f) => `nwr${f}[name](around:${Math.round(km * 1000)},${lat.toFixed(5)},${lon.toFixed(5)});`).join('')});out tags center 200;`;
  return ((await overpass(q, 25000, 1)).elements || []).filter((el) => !el.tags?.['disused:craft'] && el.tags?.name).map(osmPlace);
}
// Vanliga egna teman som kartan har en egen märkning för. Allt annat söks på namn och i Wikipedia.
// Orden räknas bara från ordets början, så att "bok" inte träffar "ombokning" och "ost" inte "rostfritt".
// q är vad Google ska söka på och types vilka sorters ställen som duger; utan det blir "glass" glasbruk.
const atWord = (words) => new RegExp(`(^|[^\\p{L}])(${words})`, 'iu');
const wholeWord = (words) => new RegExp(`(^|[^\\p{L}])(${words})($|[^\\p{L}])`, 'iu');
const CUSTOM_OSM = [
  { re: atWord('kaffe|kafé|fika|coffee|café'), osm: ['[amenity=cafe]'], q: 'café', types: /cafe|coffee/ },
  { re: atWord('glass(?!bl|br|ko|mu|work|art| art)'), lang: 'sv', osm: ['[amenity=ice_cream]', '[shop=ice_cream]'], q: 'glassbar', types: /ice_cream/ },
  { re: wholeWord('ice cream|eis|eisdiele'), osm: ['[amenity=ice_cream]', '[shop=ice_cream]'], q: 'ice cream shop', types: /ice_cream/ },
  { re: atWord('choklad|godis|chocolate'), osm: ['[shop~"^(chocolate|confectionery)$"]'], types: /chocolate|candy|confectionery/ },
  { re: wholeWord('ost|ostar|ostprovning|osttur|ostbutik(er)?'), lang: 'sv', osm: ['[shop~"^(cheese|dairy)$"]', '[craft=cheese]'], q: 'ostbutik' },
  { re: wholeWord('te|tehus|teprovning'), lang: 'sv', osm: ['[shop=tea]', '[cuisine=tea]'], q: 'tehus', types: /tea_house|tea_store/ },
  { re: atWord('loppis|antik|vintage|second ?hand|flea'), osm: ['[shop~"^(antiques|second_hand|charity)$"]'] },
  { re: atWord('keramik|hantverk|pottery|craft'), osm: ['[craft~"^(pottery|glassblower|basket_maker|blacksmith)$"]', '[shop=pottery]'] },
  { re: atWord('konst(?!ig)|art($|[^\\p{L}])|galler'), osm: ['[tourism~"^(gallery|artwork)$"]'], types: /art_gallery|art_museum|art_studio|sculpture|museum/ },
  { re: wholeWord('fyr|fyrar|fyrtur|fyrtorn|lighthouses?'), osm: ['[man_made=lighthouse]'], q: 'fyr lighthouse', name: /fyr($|[^\p{L}]|en|torn|plats)|lighthouse|leucht/iu },
  { re: atWord('bageri|bröd|bakery'), osm: ['[shop=bakery]'], types: /bakery/ },
  { re: atWord('bok(?!ning)|böcker|book(?!ing)'), osm: ['[shop=books]', '[amenity=library]'], q: 'bokhandel', types: /book_store|library/ },
  { re: atWord('bad(?!minton|rum)|strand|stränder|beach|swim'), osm: ['[leisure=bathing_place]', '[natural=beach]'], q: 'badplats', types: /beach|swimming|water_park/ },
  { re: atWord('ölprov|öl($|[^\\p{L}])|brygg|beer'), osm: OUT_THEMES.ol.osm, q: 'bryggeri ölprovning', types: /brewery|brewpub|^(pub|bar|gastropub)$/ },
  { re: atWord('vinprov|vin($|[^\\p{L}])|vingård|wine'), osm: OUT_THEMES.vin.osm, q: 'vingård vinprovning', types: /winery|wine_bar|vineyard/ },
  { re: atWord('whisk|gin($|[^\\p{L}])|snaps|destill'), osm: OUT_THEMES.sprit.osm },
  { re: atWord('kvarn|mill($|[^\\p{L}])'), osm: ['[man_made~"^(windmill|watermill)$"]'] },
  { re: atWord('tåg|järnväg|railway|train'), osm: ['[railway=station][historic]', '[tourism=museum][name~"järnväg|spårväg|railway|train",i]'], q: 'järnvägsmuseum', name: /järnväg|spårväg|tåg|railway|train/i },
];
const customThemes = (text) => CUSTOM_OSM.filter((c) => (!c.lang || c.lang === state.lang) && c.re.test(text));
// Den som vill bada när det är kallt får simhallar i stället för badplatser. En strand kan man gå på ändå.
const SWIM_WORD = atWord('bad(?!minton|rum)|simma|simhall|swim');
const wantsHalls = (c) => outing.theme === 'eget' && !c.swim && SWIM_WORD.test(outing.custom);
// Handlar texten om temat? Något av temats ord ska finnas i början av ett ord. Böjningen spelar ingen roll.
function aboutTheme(text) {
  const words = text.split(/[ -]+/).filter((w) => w.length > 2);
  const stem = (w) => (w.length > 5 ? w.replace(/(arna|erna|orna|ar|er|or|en|et|s)$/i, '') : w);
  if (!words.length) return () => true;
  if (!/^[\p{Script=Latin}\p{N}]+$/u.test(words.join(''))) return (s) => words.some((w) => s.includes(w));
  // Korta ord måste stå för sig själva, annars blir "zen" zenit.
  const re = new RegExp(`(^|[^\\p{L}])(${words.map((w) => (w.length < 4 ? `${w}(en|et|ar|er|s)?($|[^\\p{L}])` : stem(w))).join('|')})`, 'iu');
  return (s) => re.test(s);
}
// Ställen från Google, för den som har en nyckel. fits avgör vilka träffar som duger.
async function googleText(textQuery, fits, lat, lon, km) {
  const gkey = cloudCfg().gkey;
  if (!gkey) return [];
  const r = await getJSON('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': gkey, 'X-Goog-FieldMask': 'places.displayName,places.location,places.rating,places.userRatingCount,places.primaryTypeDisplayName,places.businessStatus,places.types' }, body: JSON.stringify({ textQuery, languageCode: state.lang, pageSize: 20, locationBias: { circle: { center: { latitude: lat, longitude: lon }, radius: Math.min(50000, km * 1000) } } }) }, 12000);
  return (r.places || []).filter((g) => g.location && g.businessStatus !== 'CLOSED_PERMANENTLY' && fits(g)).map((g) => ({ name: g.displayName.text, kind: g.primaryTypeDisplayName?.text || 'Sevärdhet', lat: g.location.latitude, lon: g.location.longitude, rating: g.rating, links: 4 + (g.rating ? (g.rating - 3.5) * 6 * Math.min(1, Math.log10((g.userRatingCount || 0) + 1) / 2.5) : 0) }));
}
// Roliga saker att göra (fun.js). Kartan först, och Google bara när kartan vet för lite, eftersom den sökningen kostar.
async function funCandidates(theme, lat, lon, km) {
  let down = false;
  const near = Math.min(km, 40), known = (x) => isFun(x.kind) || /Badplats|Djurpark|Akvarium/.test(x.kind);
  const list = (await osmTheme(theme.osm, lat, lon, near).catch(() => { down = true; return []; })).filter(known);
  if (list.length >= 3) return list;
  const more = (await googleText(theme.q, () => true, lat, lon, near).catch(() => [])).map((x) => ({ ...x, kind: kindByName(`${x.name} ${x.kind}`) })).filter((x) => x.kind);
  if (down && !more.length) throw new Error('Kartdatabasen svarar inte just nu. Försök igen om en liten stund.');
  return [...list, ...more];
}
async function customCandidates(text, lat, lon, km, halls = false) {
  const themes = halls ? [{ re: /simhall|badhus|swimming (pool|hall|centre)/i, osm: SWIM_HALLS, q: 'simhall', types: /swimming|water_park/ }] : customThemes(text), known = themes.flatMap((c) => c.osm);
  const safe = text.replace(/[^\p{L}\p{N} -]/gu, '').trim();
  const about = aboutTheme(safe);
  // Känner kartan till sorten räcker den. Namn som bara råkar innehålla ordet ger fel ställen.
  const byName = safe.length > 2 && !known.length ? ['tourism', 'historic', 'shop', 'craft', 'amenity', 'leisure'].map((k) => `[${k}][name~"(^|[ -])${safe}",i]`) : [];
  // Wikipedia: artiklar i närheten som handlar om temat. Sådant som beskrivs i dåtid finns oftast inte kvar.
  const wiki = async (lang) => {
    const res = await wikiApi(lang, { action: 'query', generator: 'search', gsrsearch: `${safe} nearcoord:${Math.round(km)}km,${lat.toFixed(4)},${lon.toFixed(4)}`, gsrlimit: '20', prop: 'coordinates|extracts|description', exintro: '1', explaintext: '1', exsentences: '1', exlimit: '20' });
    return (res.query?.pages || []).filter((p) => p.coordinates?.[0] && !/\b(var|was|were) (ett|en|a|an|the)\b/i.test(p.extract || ''))
      .filter((p) => { const s = `${p.title} ${p.description || ''} ${p.extract || ''}`; return themes.length ? themes.some((c) => c.re.test(s)) : about(s); })
      .map((p) => ({ name: p.title, kind: capFirst(p.description || 'Sevärdhet'), lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, wiki: wikiUrl(lang, p.title), links: 9 - Math.min(6, p.index / 3) }));
  };
  const google = async () => {
    const theme = themes[0];
    const fits = (g) => (!theme?.types || (g.types || []).some((t) => theme.types.test(t))) && (!theme?.name || theme.name.test(g.displayName.text));
    return googleText(theme?.q || text, fits, lat, lon, km);
  };
  const res = await Promise.allSettled([google(), known.length ? osmTheme(known, lat, lon, km) : [], byName.length ? osmTheme(byName, lat, lon, km) : [], safe && !halls ? wiki(state.lang) : []]);
  if (res.every((r) => r.status === 'rejected')) throw new Error('Kartdatabasen svarar inte just nu. Försök igen om en liten stund.');
  return res.flatMap((r) => r.value || []);
}
// Inspelningsplatser från Wikidata (egenskapen "inspelningsplats", P915) inom radien.
async function filmCandidates(lat, lon, km) {
  const lang = wdLangs().join(',');
  const q = `SELECT ?loc ?locLabel ?coord (GROUP_CONCAT(DISTINCT ?filmLabel; separator="|") AS ?films) WHERE {
    SERVICE wikibase:around { ?loc wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${Math.round(km)}" . }
    ?film wdt:P915 ?loc .
    SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}". ?film rdfs:label ?filmLabel . ?loc rdfs:label ?locLabel . }
  } GROUP BY ?loc ?locLabel ?coord LIMIT 60`;
  const res = await getJSON('https://query.wikidata.org/sparql', { method: 'POST', headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(q) }, 25000);
  return (res.results?.bindings || []).map((b) => {
    const m = b.coord.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    const films = b.films.value.split('|').filter((f) => f && !/^Q\d+$/.test(f));
    return m && films.length ? { name: b.locLabel.value, lat: Number(m[2]), lon: Number(m[1]), kind: 'Filmplats', films, desc: `Här spelades ${joinList(films.slice(0, 3).map((f) => `"${f}"`))} in.`, links: 4 + films.length * 3 } : null;
  }).filter((x) => x && !/^Q\d+$/.test(x.name));
}
const OUT_HOURS = [[0, 'Ingen tidsgräns'], [1, '1 tim'], [2, '2 tim'], [3, '3 tim'], [5, 'Halvdag'], [8, 'Heldag']];
// Hur långt bort turen får gå (km) och hur många stopp den har, efter tid och färdsätt.
const outRadius = (h, walk) => (walk ? { 0: 5, 1: 1.5, 2: 2.5, 3: 3.5, 5: 5, 8: 7 } : { 0: 45, 1: 12, 2: 20, 3: 30, 5: 45, 8: 70 })[h] || 20;
// Längsta restid dit, enkel väg. Bara tider som lämnar något kvar av utflykten går att välja.
const reachChoices = () => [15, 30, 45, 60, 90].filter((m) => m * 2 <= (outing.hours || 24) * 48);
const outReach = () => (reachChoices().includes(outing.reach) ? outing.reach : 0);
const reachKm = (min) => (min / 60) * (outing.walk ? 4.5 / 1.3 : 70 / 1.35);
// Verklig restid från starten till var och en av platserna, i sekunder.
async function timesFrom(start, pts) {
  const guess = pts.map((p) => (distKm(start.lat, start.lon, p.lat, p.lon) * (outing.walk ? 1.3 / 4.5 : 1.35 / 50)) * 3600);
  if (outing.walk || !pts.length) return guess;
  try {
    const path = [start, ...pts].map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const d = (await getJSON(`https://router.project-osrm.org/table/v1/driving/${path}?sources=0&annotations=duration`, {}, 15000)).durations?.[0];
    if (d) return pts.map((_, i) => d[i + 1] ?? Infinity);
  } catch { /* uppskatta */ }
  return guess;
}
// Vad utflykten får kosta per person: 'free', högsta pris i kronor eller 0 (ingen gräns).
const outLimit = () => (outing.free ? 'free' : outing.max);
const money = (sek) => cash(inMoney(sek, currency()));
// Ställen där kartan säger om det kostar. Svarar inte kartan gäller vanliga priser.
async function feePlaces(lat, lon, km) {
  const q = `[out:json][timeout:15];nwr(around:${Math.round(km * 1000)},${lat.toFixed(5)},${lon.toFixed(5)})[tourism~"^(museum|gallery|zoo|aquarium|theme_park|attraction)$"][fee][name];out tags center 200;`;
  const res = await overpass(q, 15000, 1).catch(() => null);
  return (res?.elements || []).filter((el) => el.tags?.name).map((el) => ({ ...osmPlace(el), ...({ zoo: { kind: 'Djurpark' }, aquarium: { kind: 'Akvarium' }, theme_park: { kind: 'Nöjespark' } })[el.tags.tourism] }));
}
// Lägger på priserna, och när allt ska vara gratis även ställen med fri entré som kartan känner till.
function withCosts(list, fees) {
  const same = (x) => fees.find((f) => normName(f.name) === normName(x.name) && distKm(f.lat, f.lon, x.lat, x.lon) < 1);
  const add = outing.free && (!outing.theme || outing.theme === 'museer') ? fees.filter((f) => f.fee === 'no' && f.lat != null && (!outing.theme || f.kind === 'Museum') && !list.some((x) => normName(x.name) === normName(f.name))) : [];
  return [...list, ...add].map((x) => { const f = same(x); return { ...x, cost: costOf(f ? { ...x, fee: x.fee || f.fee, charge: x.charge || f.charge } : x) }; });
}
const outStops = (h) => (outing.single ? 1 : 0) || ({ 0: 4, 1: 1, 2: 2, 3: 3, 5: 4, 8: 5 })[h] || 3;
const KID_RE = /(djurpark|zoo|nöjespark|theme|akvarium|aquarium|lekplats|playground|badplats|beach|strand|friluftsmuseum|leksak|vattenfall|utsikt|fornborg|slott|borg|fästning|naturreservat|nationalpark)/i;
function visitMin(x) {
  const k = `${x.kind || ''} ${x.name || ''}`;
  if (funMin(x.kind)) return funMin(x.kind);
  if (/Nöjespark|Djurpark|theme|zoo/i.test(k)) return outing.kids ? 120 : 90;
  if (/Museum|Friluftsmuseum|Akvarium/i.test(k)) return 60;
  if (/Bryggeri|Vingård|Destilleri/i.test(k)) return 45;
  if (/Slott|borg|Fästning|Kloster|Herrgård/i.test(k)) return 50;
  if (/Lekplats|Badplats|Bibliotek/i.test(k)) return 40;
  if (/Utsikt|Fyr|Vattenfall|Monument|Minnes|Runsten|Fornlämning/i.test(k)) return 20;
  if (/Kyrka|Domkyrka/i.test(k)) return 25;
  return 35;
}
const BY_CAR = /(^|[^\p{L}])(bil|bilen|bilar|kör|köra|drive|driving|car)(?!\p{L})/u;
// Tolkar fritext som "vi har tre timmar och två barn" eller "promenad en timme".
function parseOuting(t) {
  let s = i18n.hear(t).toLowerCase();
  const nums = { en: 1, ett: 1, one: 1, två: 2, two: 2, tre: 3, three: 3, fyra: 4, four: 4, fem: 5, five: 5, sex: 6, six: 6, sju: 7, åtta: 8 };
  let h = null;
  // "högst 30 minuter bort" gäller resan dit, inte hur lång utflykten är.
  const far = s.match(/(?:högst|max|maximalt|at most|within|höchstens|inom)\s+(\d+|en|ett|one|eine[rn]?)\s*(?:och en halv\s*)?(min|timm|tim|hour|stund)\p{L}*\s*(?:bort|resa|restid|resväg|dit|bilresa|bilväg|härifrån|away|drive|entfernt|fahrt)/u);
  if (far) {
    const min = (Number(far[1]) || 1) * (far[2] === 'min' ? 1 : 60) + (/och en halv/.test(far[0]) ? 30 : 0);
    outing.reach = [15, 30, 45, 60, 90].filter((x) => x <= min).pop() || 15;
    s = s.replace(far[0], ' ');
  }
  // "gratis" eller "högst 200 kr": beloppet får inte läsas som timmar.
  const price = s.match(/(?:högst|max|maximalt|at most|up to|höchstens|under)\s+(€|\$)?\s*(\d+)\s*(kr\p{L}*|sek|€|euros?|\$|usd|dollars?)?/u);
  const costs = price && (price[1] || price[3]);
  if (costs) { outing.free = false; outing.max = toSek(Number(price[2]), costs, currency()); s = s.replace(price[0], ' '); }
  else if (/gratis|kostnadsfri|for free|free of charge|kostenlos/.test(s)) { outing.free = true; outing.max = 0; }
  const m = s.match(/(\d+(?:[.,]\d+)?|en|ett|två|tre|fyra|fem|sex|sju|åtta|one|two|three|four|five|six)\s*(timm|tim|h\b|hour|stund)/);
  if (m) h = Number(m[1].replace(',', '.')) || nums[m[1]];
  const half = s.match(/(\d+|en|ett|två|tre|fyra|fem|sex|sju|åtta) och en halv ?tim/);
  if (half) h = (Number(half[1]) || nums[half[1]]) + 0.5;
  if (/halv ?dag|half ?day/.test(s)) h = 5;
  if (/hel ?dag|hela dagen|full ?day|all day/.test(s)) h = 8;
  if (h) outing.hours = OUT_HOURS.map(([x]) => x).filter(Boolean).reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a));
  if (/ingen tidsgräns|utan tidsgräns|hur länge som helst|no time limit|ohne zeitlimit|kein zeitlimit/.test(s)) outing.hours = 0;
  if (/(bara|endast) (en|ett) (sak|aktivitet|ställe|plats|grej)|(only|just) one (thing|place|activity)|nur eine[n]? (sache|aktivität|ort)/.test(s)) outing.single = true;
  else if (/flera (saker|aktiviteter|ställen|platser|stopp)|several|mehrere/.test(s)) outing.single = false;
  if (/barn|kids|child|unge|ungar|familj/.test(s)) outing.kids = true;
  if (/utan barn|bara vuxna|adults/.test(s)) outing.kids = false;
  if (/promenad|gå |till fots|walk|on foot/.test(s)) outing.walk = true;
  if (BY_CAR.test(s)) outing.walk = false;
  // Tema i fri text, t.ex. "en slottsrunda" eller "vikingatur".
  const th = [['ol', /ölprov|ölresa|ölrunda|brygg|beer|(^|\s)öl(\s|$)/], ['vin', /vinprov|vinresa|vingård|wine|\bvin\b/], ['sprit', /whisk|destilleri|distiller/], ['lokalmat', /lokal mat|gårdsbutik|mattur|matresa|local food|saluhall/], ['slott', /slott|borg|castle/], ['forntid', /viking|forntid|runsten|fornlämning/], ['kyrkor', /kyrk|kloster|church/], ['natur', /natur|utsikt|vattenfall|nature/], ['museer', /museum|museer|museet/], ['film', /film|inspelning|movie/], ...FUN_WORDS].find(([, re]) => re.test(s));
  if (th && outing.kids && OUT_THEMES[th[0]].alcohol) setKids(true);
  else if (th) { const car = BY_CAR.test(s); setOutTheme(th[0]); if (car) outing.walk = false; }
  else { const own = t.match(/(?:temaresa|tema|theme|thema)\s+(?:om |med |about |über )?(.{3,40})$/i); if (own) { outing.theme = 'eget'; outing.custom = own[1].trim(); if ($('#outing-custom')) $('#outing-custom').value = outing.custom; } }
  // "slott i Visby, tre timmar": orten i texten blir startplats, annars skulle den tyst ignoreras.
  const at = t.match(/(?:^|\s)(?:[Ii]|[Ff]rån|[Rr]unt|[Kk]ring|[Nn]ära|[Ii]n|[Ff]rom|[Aa]round|[Nn]ear|[Aa]b|[Àà]|[Dd]epuis)\s+(\p{Lu}[\p{L}'’-]+(?:\s\p{Lu}[\p{L}'’-]+)*)/u);
  if (at) { outing.where = 'other'; outing.placeText = at[1]; }
  return !!(h || far || costs || /utflykt|tur|outing|trip/.test(s));
}
// Vädret där utflykten börjar. Dröjer svaret eller saknas nät går förslaget efter årstiden.
async function outingWeather(lat, lon, hours) {
  const url = weatherUrl(lat, lon);
  let data = 'caches' in window ? await cacheGet(url, 3600 * 1000) : undefined;
  if (data === undefined) {
    data = await getJSON(url, {}, 7000).catch(() => null);
    if (data && 'caches' in window) cachePut(url, data);
  }
  return conditions(readForecast(data, hours), lat);
}
async function outingCandidates(lat, lon, km, c) {
  const special = OUT_THEMES[outing.theme];
  if (special?.osm || special?.custom) {
    let list;
    if (special.custom) list = await customCandidates(outing.custom, lat, lon, km, wantsHalls(c));
    else if (special.fun) list = await funCandidates(special, lat, lon, km);
    else { try { list = await osmTheme(special.osm, lat, lon, km); } catch { throw new Error('Kartdatabasen svarar inte just nu. Försök igen om en liten stund.'); } }
    const names = new Set();
    return list.filter((x) => x.lat != null && distKm(lat, lon, x.lat, x.lon) <= km && !names.has(normName(x.name)) && names.add(normName(x.name)));
  }
  const ring = km <= 8 ? [{ lat, lon }] : [{ lat, lon }, ...[0, 72, 144, 216, 288].map((deg) => {
    const r = (km * 0.55) / 111, a = (deg * Math.PI) / 180;
    return { lat: lat + r * Math.cos(a), lon: lon + (r * Math.sin(a)) / Math.cos((lat * Math.PI) / 180) };
  })];
  const found = new Map();
  const geo = async (lang, p) => {
    const res = await wikiApi(lang, { action: 'query', generator: 'geosearch', ggscoord: `${p.lat}|${p.lon}`, ggsradius: String(Math.min(10000, Math.round(km * 1000))), ggslimit: '50', prop: 'coordinates|pageprops', ppprop: 'wikibase_item' });
    for (const pg of res.query?.pages || []) {
      const c = pg.coordinates?.[0], q = pg.pageprops?.wikibase_item;
      if (!c || !q || found.has(q) || distKm(lat, lon, c.lat, c.lon) > km) continue;
      found.set(q, { name: pg.title, lat: c.lat, lon: c.lon, wiki: wikiUrl(lang, pg.title) });
    }
  };
  const tasks = [];
  for (const lang of state.lang === 'en' ? ['en'] : [state.lang, 'en']) for (const p of ring) tasks.push(geo(lang, p).catch(() => {}));
  // Wikipedia ger bara de 50 närmaste artiklarna. I en stadskärna tar de slut inom något kvarter, så det kända längre bort hämtas från Wikidata.
  const classes = Object.keys(WD_CLASSES).filter((q) => (special ? special.kind?.test(WD_CLASSES[q]) : q !== 'Q16970'));
  if (outing.theme === 'museer') classes.push(...MUSEUM_CLASSES);
  let far = [], down = false;
  if (classes.length) tasks.push(detourCircle({ lat, lon }, km, classes, special ? 1 : 3)
    .then((l) => { far = l.filter((x) => distKm(lat, lon, x.lat, x.lon) <= km).map((x) => (outing.theme === 'museer' && !special.kind.test(x.kind) ? { ...x, kind: 'Museum' } : x)); })
    .catch(() => { down = true; }));
  // Lekplatser, badplatser och djurparker finns sällan på Wikipedia; för barnfamiljer hämtas de från kartan.
  const kidsQ = outing.kids ? overpass(`[out:json][timeout:20];(
    nwr(around:${Math.round(Math.min(km, 15) * 1000)},${lat},${lon})[tourism~"^(zoo|theme_park|aquarium)$"][name];
    nwr(around:${Math.round(Math.min(km, 6) * 1000)},${lat},${lon})[leisure~"^(playground|water_park)$"][name];
    ${c.swim ? `nwr(around:${Math.round(Math.min(km, 10) * 1000)},${lat},${lon})[leisure=bathing_place][name];` : ''}
    ${c.bad ? indoorQuery(lat, lon, km) : ''}
    ${funQuery(lat, lon, km)}
  );out tags center ${c.bad ? 200 : 120};`, 20000, 1).catch(() => ({ elements: [] })) : Promise.resolve({ elements: [] });
  await Promise.all(tasks);
  let wd = [];
  if (found.size) {
    const ids = [...found.keys()].slice(0, 400);
    const sparql = `SELECT ?item ?cls ?links WHERE { VALUES ?item { ${ids.map((q) => 'wd:' + q).join(' ')} } VALUES ?cls { ${Object.keys(WD_CLASSES).map((q) => 'wd:' + q).join(' ')} } ?item wdt:P31 ?cls ; wikibase:sitelinks ?links . }`;
    try {
      const res = await getJSON('https://query.wikidata.org/sparql', { method: 'POST', headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(sparql) }, 25000);
      wd = (res.results?.bindings || []).map((b) => ({ ...found.get(b.item.value.split('/').pop()), kind: WD_CLASSES[b.cls.value.split('/').pop()] || 'Sevärdhet', links: Number(b.links?.value || 0) }));
      wd = await preferLocal(wd, 'name');
    } catch { /* bara kartan */ }
  }
  const kids = ((await kidsQ).elements || []).map((el) => {
    const t = el.tags || {};
    const kind = t.tourism === 'zoo' ? 'Djurpark' : t.tourism === 'theme_park' ? 'Nöjespark' : t.tourism === 'aquarium' ? 'Akvarium' : t.leisure === 'playground' ? 'Lekplats' : t.leisure === 'water_park' ? 'Badland' : funKind(t) || indoorKind(t) || 'Badplats';
    return { name: t.name, kind, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, links: t.wikidata ? 8 : /Lekplats|Bibliotek/.test(kind) ? 1 : 3, indoor: tagIndoor(t), hours: t.opening_hours || '', fee: t.fee || '', charge: t.charge || '' };
  });
  const own = allOwn().filter((o) => distKm(lat, lon, o.lat, o.lon) <= km).map((o) => ({ ...o, own: true, links: 6 }));
  const th = OUT_THEMES[outing.theme];
  let extra = [];
  if (th?.name) {
    // Artiklar utan typ i Wikidata men med temat i namnet (t.ex. runstenar).
    const inWd = new Set(wd.map((x) => x.name));
    extra = [...found.values()].filter((x) => !inWd.has(x.name) && th.name.test(x.name)).map((x) => ({ ...x, kind: th.tag, links: 3 }));
  }
  if (outing.theme === 'film') extra = await filmCandidates(lat, lon, km).catch(() => []);
  const seen = new Set();
  let all = [...own, ...wd, ...far, ...extra, ...kids].filter((x) => x.name && x.lat != null && !seen.has(x.name) && seen.add(x.name));
  if (th) all = all.filter((x) => (outing.theme === 'film' ? x.kind === 'Filmplats' : (th.kind?.test(x.kind || '') || th.name?.test(`${x.name} ${x.kind || ''}`))));
  // Inget svar är inte samma sak som att det inte finns något.
  if (!all.length && down) throw new Error('Kartdatabasen svarar inte just nu. Försök igen om en liten stund.');
  return all;
}
function outingScore(x, lat, lon, km, c) {
  let sc = Math.log2(1 + (x.links || 0)) + interestBoost(x) * 1.5;
  if (/Kyrka/.test(x.kind) && outing.theme !== 'kyrkor') sc -= outing.kids ? 3 : 1.5;
  if (outing.kids) sc += KID_RE.test(`${x.kind} ${x.name}`) || isFun(x.kind) || (c.bad && isIndoor(x)) ? 3 : -0.5;
  if (outing.theme !== 'djur') sc += weatherScore(x, c); // djur finns mest utomhus, så där säger vädret inget om vad som är bäst
  if (x.kind === 'Ridning') sc -= 2; // oftast bara bokade lektioner
  if (x.kind === 'Lekplats') sc -= 1; // många lekplatser; bara som komplement
  sc -= (distKm(lat, lon, x.lat, x.lon) / km) * 1.5;
  return sc;
}
// Ordnar stoppen som en runda (närmaste granne) från start och tillbaka.
function loopOrder(start, pts) {
  const left = [...pts], out = [];
  let cur = start;
  while (left.length) {
    left.sort((a, b) => distKm(cur.lat, cur.lon, a.lat, a.lon) - distKm(cur.lat, cur.lon, b.lat, b.lon));
    cur = left.shift(); out.push(cur);
  }
  return out;
}
async function legTimes(points) {
  if (outing.walk) return points.slice(1).map((p, i) => (distKm(points[i].lat, points[i].lon, p.lat, p.lon) * 1.3 / 4.5) * 3600);
  try {
    const path = points.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const res = await getJSON(`https://router.project-osrm.org/route/v1/driving/${path}?overview=false`, {}, 20000);
    if (res.routes?.[0]) return res.routes[0].legs.map((l) => l.duration);
  } catch { /* uppskatta */ }
  return points.slice(1).map((p, i) => (distKm(points[i].lat, points[i].lon, p.lat, p.lon) * 1.35 / 50) * 3600);
}
async function outingFood(near, cold = false) {
  const r = outing.walk ? 800 : 2000;
  const q = `[out:json][timeout:20];nwr(around:${r},${near.lat},${near.lon})[amenity~"^(restaurant|cafe${outing.kids ? (cold ? '|fast_food' : '|fast_food|ice_cream') : ''})$"][name];out tags center 60;`;
  let els = [];
  try { els = (await overpass(q, 20000, 1)).elements || []; } catch { try { els = await foodFallback([near]); } catch { /* ingen mat */ } }
  const list = els.map((el) => ({ name: el.tags?.name, kind: el.tags?.amenity === 'cafe' ? 'Kafé' : el.tags?.amenity === 'fast_food' ? 'Snabbmat' : el.tags?.amenity === 'ice_cream' ? 'Glass' : 'Restaurang', lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon, cuisine: el.tags?.cuisine || '' }))
    .filter((x) => x.name && x.lat != null).sort((a, b) => distKm(near.lat, near.lon, a.lat, a.lon) - distKm(near.lat, near.lon, b.lat, b.lon));
  return list.find((x) => x.kind === 'Restaurang' || x.kind === 'Kafé') || list[0] || null;
}
// Var utflykten börjar: där man är, eller på en plats man skriver. Har man sökt fram en plats i appen föreslås den.
const outWhere = () => outing.where || (state.manual ? 'other' : 'here');
const outPlace = () => outing.placeText ?? (state.manual ? state.settlement?.name || '' : '');
// Texten tolkas en gång och töms, så att den inte ändrar tillbaka det man väljer efteråt.
function takeOutText() { const el = $('#outing-text'); parseOuting(el?.value || ''); if (el) el.value = ''; readCustomTheme(); }
function readOutPlace() { const v = $('#outing-place')?.value.trim(); if (v != null && v !== outPlace()) outing.placeText = v.slice(0, 80); }
const HERE_NAME = 'Din position';
async function outingStart() {
  if (outWhere() === 'other') {
    const q = outPlace();
    if (outing.placeText == null && state.manual && state.lat != null) return { lat: state.lat, lon: state.lon, name: q || 'Start' };
    if (!q) throw new Error('Skriv var utflykten ska börja, till exempel Visby.');
    if (outing.place?.name !== q) { const p = await geocode(q); outing.place = { name: p.name, lat: p.lat, lon: p.lon, area: p.area }; }
    return outing.place;
  }
  // En färsk position, men den senast kända duger om det dröjer.
  const known = state.lat != null && !state.manual ? { lat: state.lat, lon: state.lon } : null;
  const fresh = getPosition(30000).catch(() => null);
  const p = await (known ? Promise.race([fresh, new Promise((ok) => { setTimeout(ok, 6000); })]) : fresh) || known;
  if (!p) throw new Error('Jag hittar inte din position. Välj en annan plats att utgå från.');
  const near = state.settlement?.name && distKm(p.lat, p.lon, state.lat, state.lon) < 3;
  return { lat: p.lat, lon: p.lon, name: near ? state.settlement.name : HERE_NAME };
}
let outingRun = 0;
async function planOuting(again = false) {
  if (again && outing.plan) outing.plan.stops.forEach((x) => outing.skip.add(x.name));
  if (!again) outing.skip.clear();
  if (outing.theme === 'eget' && !outing.custom) { outing.error = 'Skriv vad temat ska vara, till exempel glass eller fyrar.'; return render(); }
  if (outing.kids && isAlcoholTour()) { outing.error = 'Den utflykten passar inte med barn. Välj ett annat tema.'; return render(); }
  // Byter man tema medan appen letar ska den gamla sökningen inte skriva över den nya.
  const run = ++outingRun;
  used('f.utflykt');
  outing.loading = true; outing.error = ''; if (!again) outing.plan = null; outing.savedId = ''; render();
  try {
    const later = outWhere() === 'other', start = await outingStart();
    if (run !== outingRun) return;
    if (later && outing.placeText != null) outing.placeText = start.name;
    const reach = outReach(), km = reach ? Math.min(80, reachKm(reach)) : outRadius(outing.hours, outing.walk) * (outing.theme ? 1.3 : 1);
    const c = await outingWeather(start.lat, start.lon, later ? 24 : outing.hours || 8);
    // Det som är stängt just nu föreslås inte, när kartan har öppettider. Simhall och lekland kräver lite längre tid.
    const extra = (x) => isFun(x.kind) || INDOOR_KINDS.includes(x.kind);
    const shut = (x) => !later && extra(x) && openAt(x.hours, new Date())?.open === false;
    const tooLong = (x) => !outing.theme && extra(x) && visitMin(x) > (outing.hours || 24) * 48;
    const asked = outing.theme === 'eget' && !wantsHalls(c); // den som själv skriver "stränder" får stränder
    const limit = outLimit();
    const [found, fees] = await Promise.all([outingCandidates(start.lat, start.lon, km, c), limit ? feePlaces(start.lat, start.lon, Math.min(km, 30)) : []]);
    const all = withCosts(found, fees).filter((x) => distKm(start.lat, start.lon, x.lat, x.lon) <= km && (asked || fitsWeather(x, c)) && !shut(x) && !tooLong(x) && !(outing.kids && notForKids(x)));
    let cands = all.filter((x) => withinCost(x.cost, limit));
    if (all.length && !cands.length) throw new Error(limit === 'free' ? 'Jag hittade inget gratis inom räckhåll. Prova längre tid, eller låt utflykten kosta lite.' : 'Jag hittade inget till det priset. Höj gränsen eller prova längre tid.');
    // Har alla förslag visats börjar det om från början.
    const fresh = cands.filter((x) => !outing.skip.has(x.name));
    if (fresh.length) cands = fresh; else outing.skip.clear();
    if (!cands.length) throw new Error(isAlcoholTour() && outing.walk ? 'Jag hittade ingen provning på gångavstånd. Prova Bil om någon i sällskapet kör och inte dricker.' : outing.theme ? `Jag hittade inget om ${themeTitle()} inom räckhåll. Prova längre tid eller ett annat tema.` : 'Jag hittade inga sevärdheter inom räckhåll. Prova längre tid eller bil i stället för promenad.');
    let ranked = cands.map((x) => ({ ...x, sc: outingScore(x, start.lat, start.lon, km, c) })).sort((a, b) => b.sc - a.sc);
    if (reach || (outing.single && outing.hours)) {
      // Kartans närmaste väg kan vara lång, så restiden räknas på riktigt för de bästa.
      const best = ranked.slice(0, 40), secs = await timesFrom(start, best);
      const near = best.filter((_, i) => !reach || secs[i] <= reach * 60);
      // En enda aktivitet ska hinnas med, med resan fram och tillbaka.
      const fits = outing.single && outing.hours ? best.filter((x, i) => near.includes(x) && secs[i] * 2 + visitMin(x) * 60 <= outing.hours * 3960) : near;
      ranked = fits.length ? fits : near;
      if (!ranked.length) throw new Error('Jag hittade inget så nära. Välj längre restid.');
    }
    const budget = (outing.hours || 24) * 3600;
    const meal = (!outing.hours || outing.hours >= 3) && !outing.single && limit !== 'free' ? (outing.kids ? 45 : 60) * 60 : 0;
    let n = Math.min(outStops(outing.hours), ranked.length);
    let stops, legs, food = null;
    // Färre stopp tills turen ryms i tiden.
    // Ryms inte de bästa provas de av de bästa som ligger närmast, innan ett stopp tas bort.
    // I kyla och regn ska det inte göra att en lekplats runt hörnet går före det som är inomhus.
    const inside = c.bad && !outing.theme ? ranked.filter(isIndoor) : [];
    if (inside.length) ranked = ranked.filter((x) => x.kind !== 'Lekplats');
    const nearby = (inside.length > 1 ? inside : ranked).slice(0, 12).sort((a, b) => distKm(start.lat, start.lon, a.lat, a.lon) - distKm(start.lat, start.lon, b.lat, b.lon));
    for (let from = ranked; n >= 1; from === ranked && n > 1 ? from = nearby : (from = ranked, n--)) {
      // Högst en lekplats, en simhall och så vidare, och inte två stopp som ligger nästan på samma ställe.
      const pick = [];
      for (const x of from) {
        if (pick.length >= n) break;
        if ((!outing.theme || /^(action|aventyr|sport|spel)$/.test(outing.theme)) && (x.kind === 'Lekplats' || extra(x)) && pick.some((p) => p.kind === x.kind)) continue;
        if (pick.some((p) => distKm(p.lat, p.lon, x.lat, x.lon) < 0.15)) continue;
        // Gränsen gäller alla inträden tillsammans.
        if (!withinCost(x.cost, limit, pick.reduce((a, p) => a + (p.cost?.sek || 0), 0))) continue;
        pick.push(x);
      }
      stops = loopOrder(start, pick);
      legs = await legTimes([start, ...stops, start]);
      const total = legs.reduce((a, b) => a + b, 0) + stops.reduce((a, x) => a + visitMin(x) * 60, 0) + meal;
      if (total <= budget * 1.1 || n === 1) break;
    }
    if (meal) {
      const mid = stops[Math.floor((stops.length - 1) / 2)];
      food = await outingFood(mid, c.cold);
    }
    if (run !== outingRun) return;
    outing.plan = { start, stops, legs, food, foodAfter: Math.floor((stops.length - 1) / 2), at: Date.now(), later,
      weather: weatherNotes(c, { later, theme: !!outing.theme, inside: stops.every(isIndoor), halls: wantsHalls(c) }), met: !!c.wx, free: limit === 'free' };
  } catch (e) { if (run !== outingRun) return; outing.plan = null; outing.error = plainError(e, 'Det gick inte att göra ett förslag just nu.'); }
  outing.loading = false; render();
}
// Efter en provning: boenden nära sista stoppet, med samma lista som i Resa.
function tourStays() {
  const x = outing.plan.stops[outing.plan.stops.length - 1];
  const place = { name: outing.plan.start.name === HERE_NAME ? x.name : outing.plan.start.name, lat: x.lat, lon: x.lon };
  return `<div class="tour-stays">${staysBtn(place)}${stayList(place)}</div>`;
}
function outingTimeline() {
  const p = outing.plan;
  if (!p) return [];
  const rows = [];
  const begin = Date.now();
  let t = begin;
  const clock = (ms) => new Date(ms).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  p.stops.forEach((x, i) => {
    t += (p.legs[i] || 0) * 1000;
    rows.push({ type: 'stop', x, at: clock(t), travel: Math.round((p.legs[i] || 0) / 60), stay: visitMin(x) });
    t += visitMin(x) * 60000;
    if (p.food && i === p.foodAfter) {
      t += 5 * 60000;
      rows.push({ type: 'food', x: p.food, at: clock(t), stay: outing.kids ? 45 : 60 });
      t += (outing.kids ? 45 : 60) * 60000;
    }
  });
  t += (p.legs[p.stops.length] || 0) * 1000;
  rows.push({ type: 'home', at: clock(t), total: Math.round((t - begin) / 300000) * 5, travel: Math.round((p.legs[p.stops.length] || 0) / 60) });
  return rows;
}
function outingUrl() {
  const p = outing.plan;
  const pts = [];
  p.stops.forEach((x, i) => { pts.push(x); if (p.food && i === p.foodAfter) pts.push(p.food); });
  const ll = (x) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(p.start)}&destination=${ll(p.start)}&waypoints=${pts.slice(0, 9).map(ll).join('|')}&travelmode=${outing.walk ? 'walking' : 'driving'}`;
}
// Gamla sparade utflykter saknar priser, och då sägs inget om dem.
function outCosts() {
  const p = outing.plan;
  if (!p.stops.some((x) => x.cost !== undefined)) return [];
  return [...costNotes(p.stops, { money, kids: outing.kids, food: !!p.food }), ...(p.free && !outing.single && (!outing.hours || outing.hours >= 3) ? ['Ta med egen matsäck.'] : []), ...(p.stops.some(shouldBook) ? ['Boka gärna innan, det kan vara fullt.'] : [])];
}
const costTag = (x) => (x.cost === undefined ? '' : ` · ${!x.cost ? 'pris okänt' : x.cost.sek ? `ca ${money(x.cost.sek)}` : 'gratis'}`);
function outingNarration() {
  const rows = outingTimeline();
  if (!rows.length) return '';
  const how = outing.walk ? 'promenad' : 'utflykt med bil';
  const parts = rows.filter((r) => r.type !== 'home').map((r, i) => r.type === 'food' ? `Sedan äter ni på ${r.x.name}` : `${i === 0 ? 'Först' : 'Sedan'} ${r.x.name}${r.x.kind && !/sevärdhet|egen plats/i.test(r.x.kind) ? `, ${r.x.kind.split('/')[0].toLowerCase()}` : ''}`);
  const home = rows[rows.length - 1];
  const film = rows.filter((r) => r.type === 'stop' && r.x.films).map((r) => `Vid ${r.x.name} spelades ${joinList(r.x.films.slice(0, 2).map((f) => f))} in.`).join(' ');
  const text = `Här är ${outing.theme ? `en temaresa om ${themeTitle()}` : `ett förslag på en ${how}`}${outing.kids ? ' för hela familjen' : ''}. ${parts.join('. ')}.${film ? ` ${film}` : ''} ${outing.plan.later ? `Hela utflykten tar ungefär ${spokenMin(home.total)}` : `Ni är tillbaka ungefär klockan ${home.at}`}. ${isAlcoholTour() ? 'Kom ihåg att den som kör inte dricker.' : 'Tryck på Öppna i Google Maps för att köra.'}`;
  return (outing.plan.weather || []).map((x) => `${x} `).join('') + text + outCosts().map((x) => ` ${x}`).join('');
}
// Fram till förslaget, så att man slipper leta efter det längre ner.
const showPlan = () => $(outing.plan ? '.outing-plan' : '.outing .err')?.scrollIntoView({ block: outing.plan ? 'start' : 'center' });
// Det som är valt under Restid och kostnad, så att det syns även när avdelningen är stängd.
const outNote = () => [outReach() ? `Högst ${outReach()} min` : '', outing.free ? 'Bara gratis' : outing.max ? `Högst ${money(outing.max)}` : ''].filter(Boolean).join(' · ') || 'Spelar ingen roll';
// Temana i fun.js har egna ikoner (svg), de andra tar sin från icons.js.
function themeChip(k, t) {
  const on = outing.theme === k, attrs = `data-out="theme" data-v="${k}" ${t.alcohol && outing.kids ? 'disabled' : ''}`;
  return t.svg ? `<button type="button" class="chip ic ${on ? 'on' : ''}" aria-pressed="${on}" ${attrs}>${t.svg}<span>${t.label}</span></button>` : iconChip(t.ic, t.label, on, attrs);
}
// Provningar hör inte ihop med barn.
function setKids(on) {
  outing.kids = on;
  if (on && OUT_THEMES[outing.theme]?.alcohol) outing.theme = '';
}
function renderOuting() {
  const chip = (on, attrs, label) => `<button type="button" class="chip ${on ? 'on' : ''}" ${attrs} aria-pressed="${on}">${label}</button>`;
  const other = outWhere() === 'other', here = !state.manual && state.settlement?.name;
  let html = `<div class="card outing">${heading('Var ska utflykten börja?', 'pin')}
    <div class="chips">${iconChip('go', 'Där jag är nu', !other, 'data-out="where" data-v="here"')}${iconChip('search', 'En annan plats', other, 'data-out="where" data-v="other"')}</div>
    ${other ? `<form id="outing-place-form" class="ask" autocomplete="off"><input id="outing-place" type="search" maxlength="80" enterkeyhint="go" value="${esc(outPlace())}" placeholder="T.ex. Visby eller Gamla stan" aria-label="Var utflykten ska börja"></form>`
    : `<p class="meta">${here ? `Utgår från där du är nu: ${esc(here)}.` : 'Utgår från där du är nu.'}</p>`}
    ${heading('Vad vill ni göra?', 'route')}
    <form id="outing-form" class="ask" autocomplete="off"><input id="outing-text" type="search" placeholder="T.ex. vi har tre timmar och två barn" aria-label="Beskriv utflykten"><button type="submit" class="send" aria-label="Gör förslag">➤</button></form>
    <p class="chips-label">Hur lång tid har ni?</p><div class="chips">${OUT_HOURS.map(([h, l]) => chip(outing.hours === h, `data-out="h" data-v="${h}"`, l)).join('')}</div>
    <p class="chips-label">Hur många aktiviteter?</p><div class="chips">${chip(!outing.single, 'data-out="single" data-v=""', 'Flera')}${chip(outing.single, 'data-out="single" data-v="1"', 'Bara en')}</div>
    <div class="chips">${iconChip('kid', 'Med barn', outing.kids, 'data-out="kids"')}${iconChip('car', 'Bil', !outing.walk, 'data-out="car"')}${iconChip('walk', 'Promenad', outing.walk, 'data-out="walk"')}</div>
    ${fold('utflykt-val', 'route', 'Restid och kostnad', `<p class="chips-label">Hur långt får det vara dit?</p><div class="chips">${chip(!outReach(), 'data-out="reach" data-v="0"', 'Spelar ingen roll')}${reachChoices().map((m) => chip(outReach() === m, `data-out="reach" data-v="${m}"`, `Högst ${m} min`)).join('')}</div>
    <p class="chips-label">Får utflykten kosta pengar?</p><div class="chips">${chip(!outing.free, 'data-out="free" data-v=""', 'Får kosta')}${chip(outing.free, 'data-out="free" data-v="1"', 'Bara gratis')}</div>
    ${outing.free ? '' : `<p class="chips-label">Högsta kostnad per person</p><div class="chips">${chip(!outing.max, 'data-out="max" data-v="0"', 'Ingen gräns')}${[...new Set([...COST_LEVELS, ...(outing.max ? [outing.max] : [])])].sort((a, b) => a - b).map((m) => chip(outing.max === m, `data-out="max" data-v="${m}"`, `Högst ${money(m)}`)).join('')}</div>`}`, { note: outNote() })}
    <p class="chips-label">Tema</p><div class="chips">${shortChips('tema', [[iconChip('lay', 'Allt', !outing.theme, 'data-out="theme" data-v=""'), !outing.theme], ...Object.entries(OUT_THEMES).map(([k, t]) => [themeChip(k, t), outing.theme === k])])}</div>
    ${outing.theme === 'eget' ? `<div class="ask"><input id="outing-custom" type="text" maxlength="60" value="${esc(outing.custom)}" placeholder="T.ex. glass, fyrar eller loppis" aria-label="Eget tema"></div>` : ''}
    ${outing.kids ? '<p class="meta">Öl, vin och destillerier går inte att välja med barn.</p>' : ''}
    ${isAlcoholTour() ? '<p class="tour-note">Gå, åk kollektivt eller sov över. Den som kör dricker inte.</p>' : ''}
    <button type="button" class="primary" data-out="plan">${outing.loading ? 'Letar efter en bra tur…' : 'Gör ett förslag'}</button>
    ${outing.error ? `<p class="meta err">${esc(outing.error)}</p>` : ''}</div>`;
  const rows = outingTimeline();
  if (rows.length) {
    html += `<div class="card outing-plan"><div class="card-head"><h2>Förslag</h2><button type="button" class="chip out-again" data-out="again" ${outing.loading ? 'disabled' : ''}>${outing.loading ? 'Letar…' : 'Visa nytt förslag'}</button></div>${listenBtn(outingNarration(), 'Läs upp')}${outing.plan.weather ? `<p class="meta out-weather">${outing.plan.weather.map((x) => `<span>${x}</span>`).join(' ')}${outing.plan.met ? ' <a href="https://api.met.no/" target="_blank" rel="noopener">Väder: MET Norway</a>' : ''}</p>` : ''}<ol class="timeline">
      <li class="tl-start"><b>${esc(outing.plan.start.name)}</b><span class="meta">${outing.plan.later ? `Start${outing.plan.start.area ? ` · ${esc(outing.plan.start.area)}` : ''}` : 'Start nu'}</span></li>
      ${rows.map((r) => r.type === 'home' ? `<li class="tl-home"><span class="tl-travel">${r.travel} min ${outing.walk ? 'promenad' : 'bilväg'}</span><b>Tillbaka</b><span class="meta">${outing.plan.later ? `Hela utflykten tar ca ${fmtMin(r.total)}` : `ca ${r.at}`}</span></li>`
        : `<li class="${r.type === 'food' ? 'tl-food' : ''}">${r.travel != null ? `<span class="tl-travel">${r.travel} min ${outing.walk ? 'promenad' : 'bilväg'}</span>` : ''}
          <b>${r.x.wiki ? `<a href="${esc(readUrl(r.x.wiki))}" target="_blank" rel="noopener">${esc(r.x.name)}</a>` : esc(r.x.name)}</b>
          <span class="meta">${r.type === 'food' ? icon('food') : funIcon(r.x.kind, icon) || icon(kindIcon(r.x.kind, r.x.name))}<span>${esc(r.x.kind || '')}${outing.plan.later ? '' : ` · ca ${r.at}`} · stanna ${r.stay} min${r.type === 'stop' ? costTag(r.x) : ''}</span></span>${r.x.films ? `<span class="meta">${icon('film')}<span>${esc(r.x.films.slice(0, 3).join(', '))}</span></span>` : ''}${r.type === 'stop' && isAlcoholTour() ? `<a class="meta" href="https://www.google.com/maps/dir/?api=1&destination=${r.x.lat.toFixed(5)},${r.x.lon.toFixed(5)}&travelmode=transit" target="_blank" rel="noopener">Kollektivt hit</a>` : ''}${r.type === 'stop' ? ticketBtn(r.x, 'utflykt') : ''}</li>`).join('')}
    </ol>
    ${outCosts().length ? `<p class="meta out-cost">${outCosts().map((x) => `<span>${x}</span>`).join(' ')}</p>` : ''}
    ${outing.walk ? `<button type="button" class="primary go-wide" data-walk="start">${icon('play')}<span>Starta ljudguiden</span></button><p class="meta">Ljudguiden berättar om varje stopp när du kommer fram och säger sedan vart du ska gå. Låt appen vara öppen.</p>` : ''}
    <a class="${outing.walk ? 'link' : 'primary go-wide'}" href="${esc(outingUrl())}" target="_blank" rel="noopener">Öppna i Google Maps</a>
    ${saveOutingBtn()}
    <button type="button" class="link" data-out="own">Gör om till en egen utflyktsdag</button><p class="meta">Byt ställen, lägg till tips och dela med andra.</p>
    ${isAlcoholTour() ? tourStays() : ''}
    </div>`;
  }
  return html + savedOutingsCard() + tours.dayCard(outing.plan?.start || (other && outing.place) || null);
}

// ---------- Sparade utflykter: en att göra-lista som man kan öppna igen och bocka av ----------
// Hela förslaget sparas, så att det går att öppna utan att söka på nytt. Listan följer med kontot (SYNC_KEYS i cloud.js).
const MAX_OUTINGS = 100;
const getOutings = () => { try { return JSON.parse(localStorage.getItem('outings') || '[]'); } catch { return []; } };
const setOutings = (l) => localStorage.setItem('outings', JSON.stringify(l));
const OUTING_SAVED = {
  phone: 'Sparad i din telefon, under Sparade utflykter. Logga in om du vill ha den på fler enheter.',
  account: 'Sparad i telefonen och i ditt konto, under Sparade utflykter.',
  waiting: 'Sparad i telefonen, under Sparade utflykter. Den läggs i ditt konto när appen får kontakt.',
};
const slimStop = (x) => x && ({ name: x.name, kind: x.kind || '', lat: Number(x.lat.toFixed(5)), lon: Number(x.lon.toFixed(5)), ...(x.wiki && { wiki: x.wiki }), ...(x.intl && { intl: x.intl }), ...(x.own && { own: true }), ...(x.cost !== undefined && { cost: x.cost }), ...(x.films && { films: x.films.slice(0, 3) }), ...(x.desc && { desc: x.desc.slice(0, 300) }) });
function saveOuting() {
  const p = outing.plan, l = getOutings();
  if (!p || l.some((o) => o.id === outing.savedId)) return;
  if (l.length >= MAX_OUTINGS) return toast('Listan är full. Ta bort en sparad utflykt först.');
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const { hours, kids, single, walk: onFoot, theme, custom } = outing, reach = outReach(), limit = outLimit();
  setOutings([{ id, at: Date.now(), hours, kids, single, walk: onFoot, reach, limit, theme, custom: theme === 'eget' ? custom : '',
    plan: { start: { name: p.start.name, area: p.start.area || '', lat: p.start.lat, lon: p.start.lon }, stops: p.stops.map(slimStop), legs: p.legs.map(Math.round), food: slimStop(p.food), foodAfter: p.foodAfter } }, ...l]);
  outing.savedId = id;
}
function openOuting(id) {
  const o = getOutings().find((x) => x.id === id);
  if (!o) return;
  outingRun++; // en sökning som pågår ska inte skriva över den man öppnar
  const web = (x) => x && ({ ...x, wiki: safeUrl(x.wiki || '') });
  Object.assign(outing, { hours: o.hours, kids: !!o.kids, single: !!o.single, walk: !!o.walk, reach: o.reach || 0, free: o.limit === 'free', max: Number(o.limit) || 0, theme: o.theme || '', custom: o.custom || '', loading: false, error: '', savedId: id,
    where: 'other', placeText: o.plan.start.name, place: o.plan.start, plan: { ...o.plan, free: o.limit === 'free', stops: o.plan.stops.map(web), food: web(o.plan.food), later: true } });
  outing.skip.clear();
  trip.mode = trip.last = 'utflykt';
  setView('resa');
  $('.outing-plan')?.scrollIntoView({ block: 'start' });
}
function outingsClick(b) {
  const { saved, id } = b.dataset;
  if (saved === 'open') return openOuting(id);
  if (saved === 'rm') { if (!confirmDelete(b)) return; setOutings(getOutings().filter((o) => o.id !== id)); }
  if (saved === 'done') setOutings(getOutings().map((o) => (o.id === id ? { ...o, done: o.done ? 0 : Date.now() } : o)));
  render();
}
const saveOutingBtn = () => (getOutings().some((o) => o.id === outing.savedId)
  ? `<p class="meta out-saved">${icon('check')}<span>${OUTING_SAVED[cloud.savedIn()]}</span></p>`
  : `<button type="button" class="pick go-wide" data-out="save">Spara utflykten</button>`);
function outingRow(o) {
  const title = o.theme === 'eget' ? `<h3 class="no-i18n">${esc(capFirst(o.custom))}</h3>` : `<h3>${OUT_THEMES[o.theme]?.label || (o.walk ? 'Promenad' : 'Utflykt')}</h3>`;
  const time = OUT_HOURS.find(([h]) => h === o.hours)?.[1];
  return `<div class="item nofold out-row ${o.done ? 'done' : ''}"><button type="button" class="out-check" role="checkbox" aria-checked="${!!o.done}" aria-label="Gjord" data-saved="done" data-id="${esc(o.id)}">${o.done ? '✓' : ''}</button>
    <div class="item-main">${title}<div class="meta">${[esc(o.plan.start.name), time, o.walk ? 'Promenad' : 'Bil', `${o.plan.stops.length} stopp`].filter(Boolean).join(' · ')}</div><div class="meta no-i18n">${esc(o.plan.stops.map((x) => x.name).join(', '))}</div></div>
    <div class="item-actions"><button type="button" class="go" data-saved="open" data-id="${esc(o.id)}">Öppna</button><button type="button" class="link inline" data-saved="rm" data-id="${esc(o.id)}">Ta bort</button></div></div>`;
}
// De som är kvar att göra först, de avbockade sist.
function savedOutingsCard(start = true) {
  const l = getOutings();
  if (!l.length) return '';
  const left = l.filter((o) => !o.done);
  return fold('utflykter', 'check', 'Sparade utflykter', shortList('utflykter', [...left, ...l.filter((o) => o.done)].map(outingRow), 5), { start, note: left.length ? `${left.length} kvar att göra` : 'Alla är gjorda' });
}

// ---------- Ljudguide till fots: nästa berättelse startar när du kommer fram ----------
const walk = { on: false, stops: [], i: 0, watch: null, lock: null, here: null, told: new Set() };
const ARRIVE_M = 60;
function walkStops() {
  const p = outing.plan;
  const out = [];
  p.stops.forEach((x, i) => { out.push(x); if (p.food && i === p.foodAfter) out.push({ ...p.food, food: true }); });
  return out;
}
async function startWalk() {
  used('f.promenad');
  if (!outing.plan) return;
  unlockSpeech();
  Object.assign(walk, { on: true, stops: walkStops(), i: 0, here: null, told: new Set() });
  try { walk.lock = await navigator.wakeLock?.request('screen'); } catch { /* ok */ }
  walk.watch = navigator.geolocation?.watchPosition((p) => onWalkPos(p.coords.latitude, p.coords.longitude), (e) => { if (e.code === 1 && walk.on) { stopWalk(); noPosition(); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  const first = walk.stops[0];
  const d = state.lat != null ? distKm(state.lat, state.lon, first.lat, first.lon) : null;
  speak(`Ljudguiden är igång. Vi har ${walk.stops.length} stopp. Första stoppet är ${first.name}${d != null ? `, ${walkDir(state.lat, state.lon, first)}` : ''}. Jag berättar när du är framme.`, 'Ljudguide');
  render();
  $('#walk-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// Utan position kan varken reseguiden eller ljudguiden göra något. Säg det i stället för att stå på och vara tyst.
function noPosition() {
  const t = 'Du har inte gett appen tillåtelse att se din position.';
  stopSpeaking(); toast(t); speak(t, 'Var är jag?');
}
function stopWalk() {
  walk.on = false;
  if (walk.watch != null) navigator.geolocation.clearWatch(walk.watch);
  walk.watch = null; walk.lock?.release?.().catch(() => {}); walk.lock = null;
  render();
}
const walkDir = (lat, lon, x) => `${fmtDist(distKm(lat, lon, x.lat, x.lon)).replace(' km', ' kilometer').replace(' m', ' meter')} åt ${compassWord(bearing(lat, lon, x.lat, x.lon))}`;
async function walkStory(x) {
  if (x.food) return `Här är ${x.name}, ${String(x.kind || 'restaurang').toLowerCase()}. Dags för en paus.`;
  let about = x.desc || (x.films ? `Här spelades ${joinList(x.films.slice(0, 3))} in.` : '');
  const w = x.wiki && parseWikiUrl(x.wiki);
  if (w) { try { about = firstSentences(cleanIntro(await spokenSummary(w)), 5) || about; } catch { /* utan text */ } }
  return `Nu är du framme vid ${x.name}. ${about}`;
}
async function onWalkPos(lat, lon) {
  if (!walk.on) return;
  walk.here = { lat, lon };
  collectNearby(lat, lon, walk.stops.map((x) => ({ name: x.name, lat: x.lat, lon: x.lon, kind: x.kind })));
  const x = walk.stops[walk.i];
  if (!x) return;
  const m = distKm(lat, lon, x.lat, x.lon) * 1000;
  updateWalkCard();
  if (m > ARRIVE_M || walk.told.has(walk.i) || isSpeaking()) return;
  walk.told.add(walk.i);
  await arriveWalk();
}
async function arriveWalk() {
  const x = walk.stops[walk.i];
  const text = await walkStory(x);
  if (!walk.on || walk.stops[walk.i] !== x) return; // avslutad eller vidare medan texten hämtades
  walk.i++;
  const next = walk.stops[walk.i];
  const tail = next ? ` När du är klar: nästa stopp är ${next.name}, ${walkDir(x.lat, x.lon, next)}.` : ' Det var sista stoppet. Tack för promenaden!';
  speak(text + tail, x.name);
  if (!next) setTimeout(stopWalk, 1000);
  render();
}
function updateWalkCard() {
  const el = $('#walk-card');
  if (el) el.outerHTML = walkCard();
}
function walkCard() {
  if (!walk.on) return '';
  const x = walk.stops[walk.i];
  const d = x && walk.here ? distKm(walk.here.lat, walk.here.lon, x.lat, x.lon) : null;
  return `<div class="card walk-card" id="walk-card"><div class="card-head">${heading('Ljudguide', 'play')}${endBtn('data-walk="stop" aria-label="Avsluta ljudguiden"')}</div>
    <p class="meta">Stopp ${Math.min(walk.i + 1, walk.stops.length)} av ${walk.stops.length}</p>
    ${x ? `<p class="walk-next">Nästa: <b>${esc(x.name)}</b>${d != null ? ` · ${fmtDist(d)} åt ${compassWord(bearing(walk.here.lat, walk.here.lon, x.lat, x.lon))}` : ''}</p>
    <div class="trip-buttons"><a class="primary small" href="${esc(`https://www.google.com/maps/dir/?api=1&destination=${x.lat.toFixed(5)},${x.lon.toFixed(5)}&travelmode=walking`)}" target="_blank" rel="noopener">Visa vägen</a>
    <button type="button" class="link inline" data-walk="here">Jag är här</button><button type="button" class="link inline" data-walk="skip">Hoppa över</button></div>` : '<p>Klart!</p>'}</div>`;
}

// Tiden räknas från starten, så den visas bara när rutten är uträknad.
const pickedCard = () => (trip.to && trip.picked.length ? card('Dina stopp', trip.picked.map((p, i) => `<div class="trip-row"><span class="dot stop"></span><span class="trip-name">${esc(p.name)}${trip.route && p.eta != null ? ` <span class="meta">· om ca ${fmtMin(p.eta)}</span>` : ''}</span><button class="link inline" data-trip="unpick" data-i="${i}">Ta bort</button></div>`).join('')) : '');
// Fliken Upplev längst ner: upplevelserna och sällskapsspelen. Den delar vy med Resa (trip.mode 'turer'), trip.exp är vad som visas.
const expTabs = () => `<div class="segmented two ic-tabs" role="tablist">${[['turer', 'Upplevelser', 'play'], ['spel', 'Spel & Berättelser', 'game']].map(([k, l, ic]) => `<button role="tab" aria-selected="${(trip.exp || 'turer') === k}" data-exp="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
// Vad sidan gör, direkt under rubriken.
const lead = (text) => `<p class="view-lead">${text}</p>`;
function renderTrip() {
  const r = trip.route;
  const modeTabs = `<div class="segmented two ic-tabs" role="tablist">${[['resa', 'Resa till', 'car'], ['utflykt', 'Utflykt', 'route']].map(([k, l, ic]) => `<button role="tab" aria-selected="${(trip.mode || 'resa') === k}" data-tripmode="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
  if (tours.making() && !tours.fullScreen()) return `<div class="view-head"><div><h1>Skapa eget</h1></div></div>${tours.render()}`;
  if (trip.mode === 'turer') return tours.fullScreen() ? tours.render() : `<div class="view-head"><div><p class="eyebrow">Upptäck</p><h1>Upplevelser</h1></div></div>${expTabs()}${parkedCard()}${trip.exp === 'spel' ? gamesCard() : tours.render()}`;
  if (trip.mode === 'utflykt') return `<div class="view-head"><div><p class="eyebrow">Planera</p><h1>Utflykt</h1></div></div>${lead('Säg hur lång tid ni har, så föreslår jag en runda med sevärdheter, och mat om ni har minst tre timmar. Den börjar och slutar där du är nu, eller på en annan plats som du väljer. Du kan spara utflykten och göra den senare.')}${modeTabs}${walkCard()}${renderOuting()}`;
  const stopRows = trip.stops.map((st, i) => `<div class="trip-row"><span class="dot stop${st.sleep ? ' sleep' : ''}"></span><span class="trip-name">${esc(st.name)}${st.sleep ? ' <span class="badge">Övernattning</span>' : ''}</span><button type="button" class="link inline" data-trip="rmstop" data-i="${i}">Ta bort</button></div>`).join('');
  let html = `<div class="view-head"><div><p class="eyebrow">Planera</p><h1>Resan</h1></div>${r && trip.sights ? listenBtn(tripNarration(), 'Läs upp') : ''}</div>${r && trip.to ? '' : lead('Skriv in vart du ska, och gärna stopp på vägen. Då visar jag sevärdheter och matställen längs rutten, och du kan öppna hela resan i Google Maps.')}${modeTabs}
    <div class="card form trip">
      <form id="trip-form" autocomplete="off">
        <label class="trip-row"><span class="dot"></span><input id="trip-from" type="search" placeholder="Min position" value="${esc(trip.from?.name || '')}" aria-label="Start"></label>
        ${stopRows}
        <label class="trip-row" ${trip.addingStop ? '' : 'hidden'} id="trip-stop-row"><span class="dot stop"></span><input id="trip-stop" type="search" placeholder="Stopp på vägen, t.ex. Gränna" aria-label="Stopp"></label>
        <label class="trip-row" ${trip.addingSleep ? '' : 'hidden'} id="trip-sleep-row"><span class="dot stop sleep"></span><input id="trip-sleep" type="search" placeholder="Var vill du sova? Ort eller hotell" aria-label="Övernattning"></label>
        <label class="trip-row"><span class="dot end"></span><input id="trip-to" type="search" enterkeyhint="go" placeholder="Vart ska du? T.ex. Göteborg" value="${esc(trip.to?.name || '')}" aria-label="Mål"></label>
        <div class="trip-add">
          <button type="button" data-trip="addstop">${icon('pin')}<span>Lägg till stopp</span></button>
          <button type="button" data-trip="addsleep">${icon('bed')}<span>Övernattning</span></button>
        </div>
        <button type="submit" class="primary">${trip.loading ? 'Räknar ut rutten…' : 'Planera resan'}</button>
        ${trip.to ? '<button type="button" class="link trip-clear" data-trip="clear">Rensa resan</button>' : ''}
      </form>
    </div>`;
  if (trip.error) html += card('', `<p>${esc(trip.error)}</p>`);
  html += bookingsCard();
  if (r && trip.to) {
    const mins = Math.round(r.duration / 60), h = Math.floor(mins / 60), m = mins % 60;
    const n = trip.stops.length + trip.picked.length, more = trip.picked.reduce((sum, p) => sum + (p.extra || 0), 0);
    html += `<div class="card trip-sum"><div><b>${h ? `${h} tim ${m} min` : `${m} min`}</b><span>${Math.round(r.distance / 1000)} km till ${esc(trip.to.name)}${n ? ` · ${n} stopp` : ''}</span>${more ? `<span>plus ca ${fmtMin(more)} för avstickare</span>` : ''}</div>
      <a class="go big" href="${esc(tripMapsUrl())}" target="_blank" rel="noopener">Öppna i Google Maps</a></div>`;
    html += '<div class="map-slot" data-map="resa"></div>';
    html += sleepBanner();
    html += offlineCard();
    html += pickedCard();
    html += `<div class="segmented four ic-tabs" role="tablist">${[['sevart', 'Sevärt', 'eye'], ['mat', 'Mat', 'food'], ['paus', 'Pauser', 'cup'], ['sova', 'Sova', 'bed']].map(([k, l, ic]) => `<button role="tab" aria-selected="${trip.section === k}" aria-checked="${trip.section === k}" data-section="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
    if (trip.section === 'sevart') {
      html += detourPicker();
      if (!trip.sights) html += trip.error ? '' : skeleton('Letar sevärdheter längs vägen…');
      else if (!trip.sights.length) html += card('', '<p>Jag hittade inga kända sevärdheter nära vägen.</p>');
      else html += card('', '<p class="meta">Tryck på + Stopp för att lägga till ett stopp i rutten.</p>' + shortList('resa', trip.sights.map(tripSightItem)));
    } else if (trip.section === 'paus') html += renderPauses();
    else if (trip.section === 'sova') html += renderSleep();
    else html += renderFood();
  } else if (!trip.loading) {
    html += pickedCard(); // även innan rutten är uträknad, så att gamla stopp inte följer med osynligt
    html += fold('mat', 'food', 'Mat nära dig', renderFood());
    html += fold('paus', 'cup', 'Pauser nära dig', renderPauses());
  }
  return html;
}

let submitting = false;
async function submitTrip() {
  if (submitting) return;
  submitting = true;
  try { await readTrip(); } finally { submitting = false; }
}
async function readTrip() {
  const fromV = $('#trip-from')?.value.trim() || '';
  const toV = $('#trip-to')?.value.trim() || '';
  const stopV = $('#trip-stop')?.value.trim() || '';
  const sleepV = $('#trip-sleep')?.value.trim() || '';
  trip.error = '';
  if (!toV) { trip.error = 'Skriv in vart du ska.'; render(); return; }
  trip.loading = true; render();
  try {
    // Alla platser slås upp först. Hittas inte någon av dem ligger den gamla resan kvar orörd.
    const from = !fromV || /^min position$/i.test(fromV) ? null : fromV !== trip.from?.name ? await geocode(fromV) : trip.from;
    const to = toV !== trip.to?.name ? await geocode(toV) : trip.to;
    const picked = to === trip.to ? trip.picked : [];
    if ((stopV ? 1 : 0) + (sleepV ? 1 : 0) + trip.stops.length + picked.length > 9) throw new Error('Google Maps tar högst 9 stopp.');
    const st = stopV ? await geocode(stopV) : null, night = sleepV ? await geocode(sleepV) : null;
    Object.assign(trip, { from, to, picked, passed: guide.on && to === trip.to ? trip.passed : [] });
    if (st) {
      if (trip.stops.some((x) => x.sleep)) insertStop(st); else trip.stops.push(st);
      trip.addingStop = false;
    }
    if (night) { insertStop({ ...night, sleep: true }); trip.addingSleep = false; trip.section = 'sova'; }
    trip.route = null;
    saveTrip();
    // Det skrivna är nu sparat, så fälten ska visa det och inte läggas till en gång till.
    for (const [id, v] of [['from', from?.name || ''], ['to', to.name], ['stop', ''], ['sleep', '']]) { const el = $(`#trip-${id}`); if (el) el.value = v; }
  } catch (e) {
    trip.loading = false; trip.error = plainError(e); render(); return;
  }
  if (!food.minutes) food.minutes = 30;
  planTrip();
}

// Ta bort kräver två tryck, så att man inte råkar radera något.
// Första trycket byter texten på knappen, det andra gäller. Medan den väntar ritas sidan inte om (render),
// annars hoppar texten tillbaka när ny information kommer och trycket räknas inte.
let armed = null; // { btn, before, timer, missed }
function disarm() {
  if (!armed) return;
  const { btn, before, timer, missed } = armed;
  armed = null; clearTimeout(timer); btn.textContent = before;
  if (missed) render();
}
function confirmDelete(btn, ask = 'Tryck igen för att ta bort') {
  if (armed?.btn === btn) { armed.missed = false; disarm(); return true; }
  disarm();
  armed = { btn, before: btn.textContent, timer: setTimeout(disarm, 4000), missed: false };
  btn.textContent = ask;
  return false;
}
document.addEventListener('click', (e) => { if (armed && !armed.btn.contains(e.target)) disarm(); }, true);
// Avsluta en tur eller ett spel: en ruta som ligger kvar tills man har svarat.
let quitFn = null;
function askQuit(fn) { quitFn = fn; $('#ask-quit').showModal(); }

// ---------- Dina intressen ----------

const INTERESTS = [
  { id: 'forntid', ic: 'stone', label: 'Vikingar & forntid', re: /fornl|runsten|runinskrift|fornborg|gravfält|grav|viking|järnålder|bronsålder|archaeolog|hällrist|domarring|skeppssättning/i },
  { id: 'slott', ic: 'castle', label: 'Slott & herrgårdar', re: /slott|borg|herrgård|castle|manor|palace|säteri/i },
  { id: 'krig', ic: 'shield', label: 'Slag & försvar', re: /slag|battle|krig|fästning|fort|skans|befäst/i },
  { id: 'kyrkor', ic: 'church', label: 'Kyrkor & kloster', re: /kyrk|kloster|kapell|church|monastery|cathedral/i },
  { id: 'natur', ic: 'tree', label: 'Natur & utsikter', re: /utsikt|natur|nationalpark|vattenfall|viewpoint|reservat|berg|grotta/i },
  { id: 'museer', ic: 'museum', label: 'Museer & konst', re: /museum|galleri|konst|gallery|artwork/i },
  { id: 'barn', ic: 'kid', label: 'Barnvänligt', re: /djurpark|nöjespark|akvarium|zoo|theme|lekplats|aquarium|friluftsmuseum/i },
];
const getInterests = () => JSON.parse(localStorage.getItem('interests') || '[]');
function interestBoost(x) {
  const chosen = getInterests();
  if (!chosen.length) return 0;
  const text = `${x.kind || ''} ${x.name || x.title || ''} ${x.tags?.historic || ''} ${x.tags?.tourism || ''} ${x.description || ''}`;
  let b = 0;
  for (const i of INTERESTS) if (chosen.includes(i.id) && i.re.test(text)) b += i.id === 'kyrkor' ? 4 : 2.5;
  return b;
}
function renderInterests() {
  const chosen = getInterests();
  const html = INTERESTS.map((i) => iconChip(i.ic, esc(i.label), chosen.includes(i.id), `data-interest="${i.id}"`)).join('');
  for (const el of [$('#interests'), $('#welcome-interests')]) if (el) el.innerHTML = html;
}
function toggleInterest(id) {
  const c = getInterests();
  localStorage.setItem('interests', JSON.stringify(c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  renderInterests();
  if (state.spots?.length) state.sights = pickSights();
  if (trip.sights) trip.sights = trip.sights.map((x) => ({ ...x, score: x.score })).sort((a, b) => a.eta - b.eta);
  render();
}

// ---------- Favoriter och var du har varit ----------

const getFavs = () => JSON.parse(localStorage.getItem('favs') || '[]');
const getVisits = () => JSON.parse(localStorage.getItem('visits') || '[]');
const favData = new Map();
const isFav = (x) => x.lat != null && getFavs().some((f) => pickKey(f) === pickKey(x));
function favBtn(x) {
  if (x.lat == null) return '';
  const k = pickKey(x);
  favData.set(k, x);
  const on = isFav(x);
  return `<button class="fav ${on ? 'on' : ''}" data-fav="${esc(k)}" aria-pressed="${on}" aria-label="${on ? 'Ta bort från favoriter' : 'Spara som favorit'}">${on ? '★' : '☆'}</button>`;
}
function toggleFav(k) {
  const x = favData.get(k);
  let f = getFavs();
  if (f.some((y) => pickKey(y) === k)) f = f.filter((y) => pickKey(y) !== k);
  else if (x) return gate('save', () => addFav(x));
  localStorage.setItem('favs', JSON.stringify(f));
  render();
}
function addFav(x) {
  const f = getFavs().filter((y) => pickKey(y) !== pickKey(x)); // kan ha kommit från kontot under inloggningen
  f.unshift({ name: x.name || x.title || x.label, lat: x.lat, lon: x.lon, kind: x.kind || x.description || '', wiki: x.wiki || x.url || null, at: Date.now() });
  localStorage.setItem('favs', JSON.stringify(f.slice(0, 200)));
  render();
}
function recordVisit() {
  const name = state.settlement?.name;
  if (!name || state.manual) return; // en sökt plats är inget besök
  const v = getVisits();
  const last = v[0];
  if (last && last.name === name && Date.now() - last.at < 3 * 3600 * 1000) return;
  v.unshift({ name, area: state.admin.slice(0, 2).join(', '), lat: state.lat, lon: state.lon, at: Date.now() });
  localStorage.setItem('visits', JSON.stringify(v.slice(0, 100)));
}
// ---------- Samla platser: stämplar för sevärdheter du har varit vid, orter, län och länder ----------
const getCol = () => { try { return { places: {}, towns: {}, lan: {}, countries: {}, ...JSON.parse(localStorage.getItem('collection') || '{}') }; } catch { return { places: {}, towns: {}, lan: {}, countries: {} }; } };
const BADGES = [
  ['first', '📍', 'Första stämpeln', 'Samla din första sevärdhet', (c) => [c.n, 1]],
  ['ten', '🎒', 'Upptäckare', 'Samla 10 sevärdheter', (c) => [c.n, 10]],
  ['fifty', '🧭', 'Äventyrare', 'Samla 50 sevärdheter', (c) => [c.n, 50]],
  ['castle', '🏰', 'Slottsjägare', 'Besök 3 slott eller borgar', (c) => [c.cat.slott || 0, 3]],
  ['viking', '🪓', 'Runjägare', 'Besök 3 fornlämningar eller runstenar', (c) => [c.cat.forntid || 0, 3]],
  ['church', '⛪', 'Kyrkvandrare', 'Besök 5 kyrkor', (c) => [c.cat.kyrka || 0, 5]],
  ['nature', '🌲', 'Naturälskare', 'Besök 3 naturplatser eller utsikter', (c) => [c.cat.natur || 0, 3]],
  ['museum', '🖼', 'Museiråtta', 'Besök 3 museer', (c) => [c.cat.museum || 0, 3]],
  ['towns', '🏘', 'Ortsamlare', 'Var i 10 olika orter', (c) => [c.towns, 10]],
  ['lan', '🗺', 'Långfärd', 'Var i 5 olika län', (c) => [c.lan, 5]],
  ['sweden', '🇸🇪', 'Hela Sverige', 'Var i alla 21 län', (c) => [c.lan, 21]],
  ['abroad', '✈️', 'Världsresenär', 'Var i 2 länder', (c) => [c.countries, 2]],
];
// Äldre stämplar kan ha länets namn på engelska, eller en region i ett annat land. Bara svenska län räknas, och varje län en gång.
const lanOf = (name) => LAN.find((l) => l === name || (/ County$/.test(name) && vsSlug(l) === vsSlug(name.replace(/ County$/, ''))));
function colStats(col = getCol()) {
  const cat = {};
  Object.values(col.places).forEach((p) => { cat[p.cat] = (cat[p.cat] || 0) + 1; });
  return { n: Object.keys(col.places).length, cat, towns: Object.keys(col.towns).length, lan: new Set(Object.keys(col.lan).map(lanOf).filter(Boolean)).size, countries: Object.keys(col.countries).length };
}
const earned = (col) => { const st = colStats(col); return new Set(BADGES.filter((b) => { const [have, need] = b[4](st); return have >= need; }).map((b) => b[0])); };
function collect(update) {
  if (state.manual) return; // en sökt plats räknas inte, bara där du faktiskt är
  const col = getCol();
  const before = earned(col);
  const added = update(col);
  if (!added) return;
  localStorage.setItem('collection', JSON.stringify(col));
  const fresh = BADGES.filter((b) => earned(col).has(b[0]) && !before.has(b[0]));
  if (fresh.length) {
    const b = fresh[fresh.length - 1];
    setTimeout(() => { speakMore(`Grattis! Du har fått märket ${b[2]}.`); toast(`${b[1]} Nytt märke: ${b[2]}`); }, 1500);
  }
}
// Orten, länet och landet där du är.
function collectArea() {
  const a = state.place?.address || {};
  collect((col) => {
    let n = 0;
    const town = state.settlement?.name;
    if (town && !col.towns[town]) { col.towns[town] = Date.now(); n++; }
    const lan = swedishLan(a);
    if (lan && !col.lan[lan]) { col.lan[lan] = Date.now(); n++; }
    if (a.country_code && !col.countries[a.country_code]) { col.countries[a.country_code] = a.country || a.country_code; n++; }
    return n;
  });
}
// Sevärdheter inom 300 meter räknas som besökta.
function collectNearby(lat, lon, extra = []) {
  const list = [...(state.sights || []).filter((x) => x.src || !['Plats', 'Park'].includes(x.kind)).map((x) => ({ name: x.name, lat: x.lat, lon: x.lon, kind: x.kind })), ...(state.nearby || []).filter((x) => GUIDE_WORTHY.test(`${x.title} ${x.description || ''}`)).map((x) => ({ name: x.title, lat: x.lat, lon: x.lon, kind: x.description || '' })), ...extra];
  collect((col) => {
    let n = 0;
    for (const x of list) {
      if (!x.name || x.lat == null || col.places[x.name] || distKm(lat, lon, x.lat, x.lon) > 0.3) continue;
      const g = guideCat(`${x.name} ${x.kind || ''}`);
      col.places[x.name] = { kind: x.kind || '', cat: g.cat === 'minne' || g.cat === 'ruin' ? 'forntid' : g.cat, at: Date.now(), lat: x.lat, lon: x.lon, town: state.settlement?.name || '' };
      n++;
    }
    return n;
  });
}
function toast(t) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = t; el.hidden = false; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.classList.remove('show'); }, 4000);
}
let colOpen = false;
function collectionCard() {
  const col = getCol(), st = colStats(col), got = earned(col);
  if (!st.n && !st.towns) return fold('samla', 'badge', 'Samla platser', '<p class="meta">Var nära en sevärdhet så hamnar den här som en stämpel. Samla märken för slott, runstenar, kyrkor, län och mer.</p>');
  const recent = Object.entries(col.places).sort((a, b) => b[1].at - a[1].at);
  const tiles = BADGES.slice().sort((a, b) => got.has(b[0]) - got.has(a[0]));
  return fold('samla', 'badge', 'Samla platser', `<div class="col-stats"><div><b>${st.n}</b><span>sevärdheter</span></div><div><b>${st.towns}</b><span>orter</span></div><div><b>${st.lan}</b><span>län</span></div><div><b>${st.countries}</b><span>${st.countries === 1 ? 'land' : 'länder'}</span></div></div>
    ${shortList('marken', tiles.map((b) => { const [have, need] = b[4](st); const on = got.has(b[0]); return `<div class="badge-tile ${on ? 'on' : ''}" title="${esc(b[3])}"><span class="b-ic">${b[1]}</span><b>${esc(b[2])}</b><small>${on ? 'Klart!' : `${Math.min(have, need)} av ${need}`}</small></div>`; }), 6).replace(/<div class="ll-part"/g, '<div class="ll-part badges"')}
    ${recent.length ? `<button class="link" data-col="toggle">${colOpen ? 'Dölj stämplarna' : `Visa mina stämplar (${recent.length})`}</button>` : ''}
    ${colOpen ? `<ul class="col-list">${shortList('stamplar', recent.map(([name, p]) => `<li><b>${esc(name)}</b><span class="meta">${esc([p.kind, p.town, fmtDay(p.at)].filter(Boolean).join(' · '))}</span></li>`))}</ul>` : ''}`, { note: `${got.size} av ${BADGES.length} märken` });
}
const fmtDay = (t) => new Date(t).toLocaleDateString(dateLang(), { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
function renderMine() {
  let html = collectionCard();
  const own = getOwn();
  html += fold('egna', 'pin', 'Egna platser', `<div class="fold-add"><button class="link inline" data-own="new">+ Lägg till</button></div>
    ${ownForm ? renderOwnForm() : ''}
    ${own.length ? shortList('egna', own.map(ownItem), 5) : (ownForm ? '' : `<p class="meta">Spara sådant som inte finns i kartor och uppslagsverk, till exempel en gammal kvarngrund eller en historia du har hört. ${OWN_SAVED[cloud.savedIn()]}</p>`)}
    ${own.length ? '<div class="trip-buttons"><button class="link inline" data-own="export">Dela mina platser</button><button class="link inline" data-own="import">Hämta delade platser</button></div>' : '<div class="trip-buttons"><span></span><button class="link inline" data-own="import">Hämta delade platser</button></div>'}`, { force: !!ownForm, note: own.length ? `<span class="no-i18n">${own.length}</span>` : '' });
  html += renderGroups();
  const favs = getFavs();
  if (favs.length) html += fold('favs', 'star', 'Favoriter', shortList('favs', favs.map((f) => `<div class="item">${tile(kindIcon(f.kind, f.name))}<div class="item-main"><h3>${f.wiki ? `<a href="${esc(readUrl(safeUrl(f.wiki)))}" target="_blank" rel="noopener">${esc(f.name)}</a>` : esc(f.name)}</h3><div class="meta">${esc(f.kind || '')}${state.lat != null ? ` · ${fmtDist(distKm(state.lat, state.lon, f.lat, f.lon))}` : ''}</div></div><div class="item-actions">${favBtn(f)}<a class="go" href="${esc(mapsUrl(f.lat, f.lon))}" target="_blank" rel="noopener">Hitta hit</a></div></div>`), 5), { note: `<span class="no-i18n">${favs.length}</span>` });
  html += savedOutingsCard(false);
  html += renderDiary();
  return html;
}

// ---------- Resedagbok: platser du har varit på, med egna anteckningar och bilder ----------
// Anteckningar sparas i telefonen (och i kontot om du är inloggad). Bilder sparas bara i telefonen.
const getDiary = () => { try { return JSON.parse(localStorage.getItem('diary') || '[]'); } catch { return []; } };
const saveDiary = (d) => localStorage.setItem('diary', JSON.stringify(d.slice(0, 500)));
let diaryForm = false;
const photoDB = () => new Promise((ok, fail) => {
  const r = indexedDB.open('platsguiden', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
});
async function photoPut(id, blob) { const db = await photoDB(); return new Promise((ok, fail) => { const t = db.transaction('photos', 'readwrite'); t.objectStore('photos').put(blob, id); t.oncomplete = ok; t.onerror = () => fail(t.error); }); }
async function photoGet(id) { const db = await photoDB(); return new Promise((ok) => { const q = db.transaction('photos').objectStore('photos').get(id); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); }
async function photoDel(id) { const db = await photoDB(); return new Promise((ok) => { const t = db.transaction('photos', 'readwrite'); t.objectStore('photos').delete(id); t.oncomplete = ok; t.onerror = ok; }); }
// Bilden förminskas så att många får plats i telefonen.
async function shrinkPhoto(file, max = 1280) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
}
function diaryDays() {
  const items = [...getVisits().map((v) => ({ ...v, type: 'visit' })), ...getDiary().map((d) => ({ ...d, type: 'note' }))].sort((a, b) => b.at - a.at);
  const days = [];
  for (const it of items) {
    const day = new Date(it.at).toDateString();
    let d = days[days.length - 1];
    if (!d || d.day !== day) days.push(d = { day, at: it.at, items: [] });
    d.items.push(it);
  }
  return days;
}
function renderDiary() {
  const days = diaryDays();
  const here = state.settlement?.name;
  const form = diaryForm ? `<form id="diary-form" class="own-form" autocomplete="off">
      <p class="meta">${here ? `Sparas vid ${esc(here)}.` : 'Sparas där du är nu.'}</p>
      <textarea id="diary-note" rows="3" placeholder="Vad hände? Vad såg ni?"></textarea>
      <label class="photo-pick"><input id="diary-photos" type="file" accept="image/*" multiple hidden>${icon('cam')}<span>Lägg till bilder</span><span class="meta" id="diary-photo-count"></span></label>
      <div class="trip-buttons"><button type="button" class="link inline" data-diary="cancel">Avbryt</button><button type="submit" class="primary small">Spara i dagboken</button></div>
    </form>` : '';
  const list = shortList('dagbok', days.map((d) => `<div class="diary-day"><h3>${esc(new Date(d.at).toLocaleDateString(dateLang(), { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>${d.items.map((it) => it.type === 'visit'
    ? `<div class="trip-row"><span class="dot stop"></span><span class="trip-name">${esc(it.name)} <span class="meta">${esc(it.area || '')}</span></span><span class="meta">${esc(new Date(it.at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }))}</span></div>`
    : `<div class="diary-note"><div class="meta"><span>${esc([it.place, new Date(it.at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · '))}</span><button class="link inline" data-diary="del" data-id="${esc(it.id)}">Ta bort</button></div>${it.note ? `<p>${esc(it.note)}</p>` : ''}${(it.photos || []).length ? `<div class="diary-photos">${it.photos.map((p) => `<img data-photo="${esc(p)}" alt="" loading="lazy">`).join('')}</div>` : ''}</div>`).join('')}</div>`), 3);
  return fold('dagbok', 'book', 'Resedagbok', `<div class="fold-add"><button class="link inline" data-diary="new">+ Anteckning</button></div>${form}
    ${days.length ? list : (diaryForm ? '' : '<p class="meta">Platserna du besöker hamnar här av sig själva. Lägg till egna anteckningar och bilder, och dela dagboken när resan är slut.</p>')}
    ${days.length ? '<div class="trip-buttons"><span></span><button class="link inline" data-diary="share">Dela dagboken</button></div>' : ''}`, { force: diaryForm });
}
// Bilderna hämtas ur telefonens lagring efter att listan har ritats.
const photoUrls = new Map();
async function hydratePhotos(root = document) {
  for (const img of root.querySelectorAll('img[data-photo]:not([src])')) {
    const id = img.dataset.photo;
    if (!photoUrls.has(id)) { const b = await photoGet(id).catch(() => null); if (b) photoUrls.set(id, URL.createObjectURL(b)); }
    if (photoUrls.has(id)) img.src = photoUrls.get(id); else img.remove();
  }
}
async function saveDiaryForm() {
  const note = $('#diary-note').value.trim();
  const files = [...($('#diary-photos').files || [])].slice(0, 12);
  if (!note && !files.length) return;
  gate('save', () => putDiary(note, files));
}
async function putDiary(note, files) {
  const btn = $('#diary-form button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Sparar…'; }
  const photos = [];
  for (const f of files) {
    try { const id = `ph${Date.now().toString(36)}${photos.length}`; await photoPut(id, await shrinkPhoto(f)); photos.push(id); } catch { /* hoppa över bilden */ }
  }
  const d = getDiary();
  d.push({ id: `d${Date.now().toString(36)}`, at: Date.now(), place: state.settlement?.name || '', lat: state.lat, lon: state.lon, note, photos });
  saveDiary(d);
  diaryForm = false; render();
  speak(`Sparat i dagboken${photos.length ? ` med ${photos.length} ${photos.length === 1 ? 'bild' : 'bilder'}` : ''}.`, 'Dagbok');
}
async function deleteDiary(id) {
  const d = getDiary(), it = d.find((x) => x.id === id);
  if (!it) return;
  for (const p of it.photos || []) await photoDel(p).catch(() => {});
  saveDiary(d.filter((x) => x.id !== id)); render();
}
// Dela: en fristående webbsida med texter och bilder, som går att öppna på vilken telefon eller dator som helst.
async function shareDiary() {
  const days = diaryDays().reverse();
  const toData = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  let body = '';
  for (const d of days) {
    body += `<h2>${esc(new Date(d.at).toLocaleDateString(dateLang(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</h2>`;
    for (const it of d.items.slice().reverse()) {
      const t = new Date(it.at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
      if (it.type === 'visit') { body += `<p class="v">${t} · ${esc(it.name)}${it.area ? `, ${esc(it.area)}` : ''}</p>`; continue; }
      body += `<div class="n"><p class="v">${t}${it.place ? ` · ${esc(it.place)}` : ''}</p>${it.note ? `<p>${esc(it.note)}</p>` : ''}`;
      for (const p of it.photos || []) { const b = await photoGet(p).catch(() => null); if (b) body += `<img src="${await toData(b)}" alt="">`; }
      body += '</div>';
    }
  }
  const html = `<!DOCTYPE html><html lang="${state.lang}" dir="${L().rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(i18n.t('Resedagbok', true))}</title><style>body{font-family:system-ui,sans-serif;max-width:680px;margin:0 auto;padding:20px;color:#1d2b30;line-height:1.5}h1{color:#1f4e5f}h2{margin-top:28px;border-bottom:1px solid #ddd;padding-bottom:4px;text-transform:capitalize}.v{color:#667;font-size:.9em;margin:4px 0}.n{background:#f4f1ea;border-radius:14px;padding:10px 14px;margin:10px 0}img{width:100%;border-radius:12px;margin:6px 0}</style></head><body><h1>${esc(i18n.t('Resedagbok', true))}</h1>${body}<p class="v">${esc(i18n.t('Skapad med Storiway.', true))}</p></body></html>`;
  const file = new File([html], `resedagbok-${new Date().toISOString().slice(0, 10)}.html`, { type: 'text/html' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: i18n.t('Resedagbok', true) }); return; } catch { /* avbrutet */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- Egna platser (i telefonen, och i kontot om man är inloggad) ----------

const OWN_SAVED = {
  phone: 'Du loggar in när du sparar, så följer platserna med om du byter telefon.',
  account: 'Platserna sparas i telefonen och i ditt konto, och bara du ser dem tills du delar dem.',
  waiting: 'Kontot går inte att nå just nu. Platserna sparas i telefonen och läggs i ditt konto nästa gång det går.',
};

let ownForm = false;
const ALL_INFO = 'Du behöver inte kunna bevisa det. Vi letar efter källor automatiskt, och tills uppgifterna är bekräftade står det Inte verifierad.';
const openCreate = () => { $('#create-list').innerHTML = tours.createList(); $('#create').showModal(); };
// Valen i rutan bakom + och under Skapa: en egen plats, eller en mall i blocks.js.
function startCreate(k) {
  if (k !== 'place') return tours.create(k);
  ownForm = true; setView('har'); render(); $('#own-form')?.scrollIntoView({ block: 'center' }); $('#own-name')?.focus({ preventScroll: true });
}
const getOwn = () => JSON.parse(localStorage.getItem('own-pois') || '[]');
const saveOwn = (list) => localStorage.setItem('own-pois', JSON.stringify(list));
// Platser från grupper du är med i och granskade platser från andra (hämtas när du är inloggad).
const getShared = () => { try { return JSON.parse(localStorage.getItem('shared-pois') || '[]'); } catch { return []; } };
const sharedPlace = (o) => (o.src === 'group' ? { ...o, kind: `Från ${o.group}` } : places.forApp(o));
function allOwn() {
  const own = getOwn();
  const mine = new Set(own.map((o) => o.submitted && `p_${o.submitted}`).filter(Boolean));
  const shared = getShared().filter((x) => !mine.has(x.id) && !(x.src === 'group' && x.by === cloud.account.user?.uid))
    .map(sharedPlace);
  return [...own.map((o) => ({ ...o, kind: o.shared ? 'Delad plats' : 'Egen plats' })), ...shared];
}
function ownNear(lat, lon, km) {
  if (lat == null) return [];
  return allOwn().map((o) => ({ ...o, dist: distKm(lat, lon, o.lat, o.lon), own: true }))
    .filter((o) => o.dist <= km).sort((a, b) => a.dist - b.dist);
}
function renderOwnForm() {
  return `<form id="own-form" class="own-form" autocomplete="off">
    <input id="own-name" type="text" placeholder="Namn, t.ex. Gamla kvarnen" aria-label="Namn" required>
    <textarea id="own-desc" rows="3" placeholder="Berätta om platsen. Det här läses upp när du är i närheten."></textarea>
    <input id="own-how" type="text" maxlength="500" placeholder="Hur vet du det? T.ex. från en bok" aria-label="Hur vet du det?">
    <input id="own-where" type="search" placeholder="Var? Lämna tomt för där du är nu" aria-label="Plats">
    ${cloud.account.user ? `<label class="own-all"><input id="own-all" type="checkbox"><span><b>Visa för alla på Storiway</b><span class="meta">${ALL_INFO}</span></span></label>` : '<p class="meta">Vill du att alla ska se platsen? Logga in under ⚙ först.</p>'}
    <div class="trip-buttons"><button type="button" class="link inline" data-own="cancel">Avbryt</button><button type="submit" class="primary small">Spara platsen</button></div>
  </form>`;
}
let ownShareOpen = '';
function reviewState(o) {
  const t = places.submissionState(cloud.account.subs.find((x) => x.id === o.submitted));
  return t && ` · ${t}`;
}
function ownItem(o) {
  const d = state.lat != null ? fmtDist(distKm(state.lat, state.lon, o.lat, o.lon)) : '';
  const x = { ...o, kind: o.shared ? 'Delad plats' : 'Egen plats' };
  const acc = cloud.account, rejected = acc.subs.find((s) => s.id === o.submitted && s.status === 'rejected');
  let share = '';
  if (acc.user && !o.shared) {
    if (ownShareOpen === o.id) {
      share = `<div class="share-menu">${acc.groups.map((g) => `<button class="link inline" data-own="togroup" data-id="${esc(o.id)}" data-g="${esc(g.id)}">Dela med ${esc(g.name)}</button>`).join('')}
        ${o.submitted ? '' : `<button class="link inline" data-own="submit" data-id="${esc(o.id)}">Visa för alla på Storiway</button>`}
        <button class="link inline" data-own="shareclose">Stäng</button>${o.submitted ? '' : `<p class="meta">${ALL_INFO}</p>`}</div>`;
    } else if (acc.groups.length || !o.submitted) share = `<button class="link inline" data-own="share" data-id="${esc(o.id)}">Dela…</button>`;
  }
  return `<div class="item has-more">${tile(kindIcon(o.name))}<div class="item-main"><h3>${esc(o.name)}</h3><div class="meta"><span class="badge">${o.shared ? 'Delad' : 'Egen'}</span>${d}${o.shared ? ` · från ${esc(o.shared)}` : ''}${reviewState(o)}</div>${o.desc ? `<p>${esc(firstSentences(o.desc, 2))}</p>` : ''}${rejected?.note ? `<p class="meta"><b>Från granskaren:</b> <span class="no-i18n">${esc(rejected.note)}</span></p>` : ''}<div class="more-box" hidden></div>${share.startsWith('<div') ? share : ''}</div>
    <div class="item-actions">${o.desc ? moreBtn(x) : ''}<a class="go" href="${esc(mapsUrl(o.lat, o.lon))}" target="_blank" rel="noopener">Hitta hit</a>${share.startsWith('<button') ? share : ''}${o.submitted && acc.user ? `<button class="link inline" data-own="withdraw" data-id="${esc(o.id)}">Sluta visa för alla</button>` : ''}<button class="link inline" data-own="del" data-id="${esc(o.id)}">Ta bort</button></div></div>`;
}
function sharedItem(o) {
  const d = state.lat != null ? fmtDist(distKm(state.lat, state.lon, o.lat, o.lon)) : '';
  const x = sharedPlace(o);
  const mine = o.src === 'group' && o.by === cloud.account.user?.uid;
  return `<div class="item has-more">${tile(kindIcon(o.name))}<div class="item-main"><h3>${esc(o.name)}</h3><div class="meta"><span class="badge${places.unproven(o) ? ' unproven' : ''}">${o.src === 'group' ? esc(o.group) : places.checkLabel(o)}</span>${d}${o.byName ? ` · från ${esc(o.byName)}` : ''}</div>${o.desc ? `<p>${esc(firstSentences(o.desc, 2))}</p>` : ''}${o.src === 'group' ? '' : places.sourcesHtml(o)}<div class="more-box" hidden></div></div>
    <div class="item-actions">${o.desc ? moreBtn(x) : ''}<a class="go" href="${esc(mapsUrl(o.lat, o.lon))}" target="_blank" rel="noopener">Hitta hit</a>${mine ? `<button class="link inline" data-own="ungroup" data-g="${esc(o.gid)}" data-id="${esc(o.pid)}">Ta bort från gruppen</button>` : ''}</div></div>`;
}

// ---------- Grupper och granskning (kräver inloggning) ----------

let groupForm = false;
const reviews = { list: null, loading: false, error: '' };
function renderGroups() {
  const acc = cloud.account;
  if (!acc.user && cloud.savedIn() !== 'phone') return fold('grupper', 'ppl', 'Dela med vänner', `<p class="meta">${acc.ready ? 'Kontot går inte att nå just nu.' : 'Ansluter till ditt konto…'}</p>`);
  if (!acc.user) return fold('grupper', 'ppl', 'Dela med vänner', `<p class="meta">Logga in under ⚙ för att skapa en grupp, bjuda in vänner och se varandras platser, eller visa en plats för alla.</p><div class="trip-buttons"><span></span><button class="link inline" data-acct="open">Logga in</button></div>`);
  const gl = acc.groups.map((g) => {
    const n = getShared().filter((x) => x.gid === g.id).length;
    return `<div class="item nofold"><div class="item-main"><h3>${esc(g.name)}</h3><div class="meta">${g.members.length} ${g.members.length === 1 ? 'medlem' : 'medlemmar'} · ${n} ${n === 1 ? 'plats' : 'platser'}</div></div>
      <div class="item-actions"><button class="link inline" data-grp="invite" data-g="${esc(g.id)}">Bjud in</button><button class="link inline" data-grp="leave" data-g="${esc(g.id)}">Lämna</button></div></div>`;
  }).join('');
  const form = groupForm ? `<form id="group-form" class="own-form" autocomplete="off"><input id="group-name" type="text" placeholder="Gruppens namn, t.ex. Familjen" aria-label="Gruppens namn" required maxlength="60"><div class="trip-buttons"><button type="button" class="link inline" data-grp="cancel">Avbryt</button><button type="submit" class="primary small">Skapa grupp</button></div></form>` : '';
  const shared = getShared();
  const near = state.lat != null ? shared.map((x) => ({ ...x, dist: distKm(state.lat, state.lon, x.lat, x.lon) })).sort((a, b) => a.dist - b.dist) : shared;
  let html = fold('grupper', 'ppl', 'Grupper', `<div class="fold-add"><button class="link inline" data-grp="new">+ Ny grupp</button></div>${form}
    ${gl || (groupForm ? '' : '<p class="meta">Skapa en grupp och bjud in familj eller vänner. Platser ni delar med gruppen syns och läses upp för alla i den.</p>')}
    ${acc.joined ? `<p class="meta">Du är nu med i ${esc(acc.joined)}.</p>` : ''}`, { force: groupForm || !!acc.joined, note: acc.groups.length ? `<span class="no-i18n">${acc.groups.length}</span>` : '' });
  if (near.length) html += fold('delade', 'map', 'Delade platser', shortList('delade', near.map(sharedItem), 5), { note: `<span class="no-i18n">${near.length}</span>` });
  if (acc.admin) {
    html += places.queueCard(reviews);
    html += reportsCard();
  }
  return html;
}
async function loadReviews() {
  reviews.loading = true; reviews.error = ''; render();
  try { reviews.list = await cloud.placeQueue(); } catch { reviews.error = 'Kunde inte hämta platserna.'; }
  reviews.loading = false; render();
}
async function groupAction(a, gid) {
  const g = cloud.account.groups.find((x) => x.id === gid);
  try {
    if (a === 'invite' && g) {
      const url = cloud.inviteUrl(gid);
      const text = `${i18n.t(`Gå med i ${g.name} i Storiway`, true)}: ${url}`;
      if (navigator.share) { try { await navigator.share({ title: 'Storiway', text: i18n.t(`Gå med i ${g.name} i Storiway`, true), url }); return; } catch { /* avbrutet */ } }
      try { await navigator.clipboard.writeText(text); speak('Länken är kopierad. Skicka den till dem du vill bjuda in.', 'Inbjudan'); } catch { window.prompt(i18n.t('Kopiera länken och skicka den:', true), url); }
    }
    if (a === 'leave' && g) { await cloud.leaveGroup(gid); render(); }
  } catch { speak('Det gick inte just nu. Försök igen.', 'Fel'); }
}
async function saveOwnForm() {
  const name = $('#own-name').value.trim(), desc = $('#own-desc').value.trim(), where = $('#own-where').value.trim(), how = $('#own-how').value.trim(), all = !!$('#own-all')?.checked;
  if (!name) return;
  gate('save', () => putOwn({ name, desc, where, how, all }));
}
async function putOwn({ name, desc, where, how, all }) {
  let pos;
  try {
    if (where) pos = await geocode(where);
    else if (state.manual || state.lat != null && !navigator.geolocation) pos = { lat: state.lat, lon: state.lon };
    else { try { const p = await getPosition(5000); pos = { lat: p.lat, lon: p.lon }; } catch { pos = { lat: state.lat, lon: state.lon }; } }
  } catch (e) { setStatus(e.message); return; }
  if (pos?.lat == null) { alertInline('Jag vet inte var du är. Skriv in en plats.'); return; }
  const list = getOwn();
  list.unshift({ id: `o${Date.now().toString(36)}`, name, desc, ...(how ? { how } : {}), lat: pos.lat, lon: pos.lon, at: Date.now() });
  saveOwn(list);
  ownForm = false;
  if (all) return shareOwn('submit', list[0].id);
  render();
  speak(`${name} är sparad.`, 'Sparad');
}
function alertInline(t) { const f = $('#own-form'); if (f) { let m = f.querySelector('.meta.err'); if (!m) { m = document.createElement('p'); m.className = 'meta err'; f.prepend(m); } m.textContent = t; } }

// Dela: en fil som man skickar till vänner (SMS, mejl …). De hämtar in den i sin app. Ingen server behövs.
async function exportOwn() {
  const data = { app: 'platsguiden', v: 1, from: localStorage.getItem('own-name') || '', places: getOwn().filter((o) => !o.shared).map(({ name, desc, lat, lon }) => ({ name, desc, lat, lon })) };
  const file = new File([JSON.stringify(data, null, 1)], 'mina-platser.storiway.json', { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: i18n.t('Mina platser i Storiway', true), text: i18n.t('Öppna Storiway, gå till Här › Egna platser › Hämta delade platser och välj filen.', true) }); return; } catch { /* avbrutet */ }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importOwn() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.addEventListener('change', async () => {
    try {
      const data = JSON.parse(await inp.files[0].text());
      if (data.app !== 'platsguiden' || !Array.isArray(data.places)) throw new Error();
      const list = getOwn();
      let n = 0;
      for (const p of data.places.slice(0, 500)) {
        const lat = Number(p.lat), lon = Number(p.lon);
        if (!p.name || !Number.isFinite(lat) || !Number.isFinite(lon) || list.some((o) => o.name === p.name && distKm(o.lat, o.lon, lat, lon) < 0.05)) continue;
        list.push({ id: `s${Date.now().toString(36)}${n}`, name: String(p.name).slice(0, 120), desc: String(p.desc || '').slice(0, 3000), lat, lon, shared: String(data.from || 'en vän').slice(0, 60), at: Date.now() });
        n++;
      }
      saveOwn(list); render();
      speak(n ? `Jag hämtade ${n} ${n === 1 ? 'plats' : 'platser'}.` : 'Det fanns inga nya platser i filen.', 'Hämtat');
    } catch { speak('Filen gick inte att läsa. Den ska komma från Storiway.', 'Fel'); }
  });
  inp.click();
}

async function shareOwn(a, id, gid) {
  const list = getOwn(), o = list.find((x) => x.id === id);
  if (!o) return;
  try {
    if (a === 'togroup') {
      const g = cloud.account.groups.find((x) => x.id === gid);
      await cloud.shareToGroup(gid, o);
      speak(`${o.name} är delad med ${g?.name || 'gruppen'}.`, 'Delat');
    } else {
      o.submitted = await cloud.submitPlace(o);
      saveOwn(list);
      cloud.account.subs.push({ id: o.submitted, status: 'pending' });
      speak(`Tack! ${o.name} är skickad och kontrolleras nu.`, 'Skickat');
      cloud.watchSubmission(o.submitted, (s) => { toast(s.status === 'approved' ? 'Klart! Nu ser alla din plats.' : 'En granskare tittar på din plats innan alla ser den.'); if (!readingNow()) render(); }).catch(() => {});
    }
  } catch { speak('Det gick inte att dela just nu. Försök igen.', 'Fel'); }
  ownShareOpen = '';
  render();
}

// ---------- Konto (Firebase): sparar nycklar och inställningar, delning ----------

// Vägen till hemsidan, på samma språk som appen.
const siteLinks = () => document.querySelectorAll('[data-site]').forEach((a) => { a.href = `https://storiway.com/${a.dataset.site}?sprak=${state.lang}`; });
// Lösenordsfältet finns bara när man har öppnat inloggningen, annars vill webbläsaren spara lösenord när man byter sida.
const MAIL_FORM = `<form id="acct-form" autocomplete="on">
        <input id="acct-email" type="email" autocomplete="username" placeholder="E-post" aria-label="E-post" required>
        <input id="acct-pass" type="password" autocomplete="current-password" placeholder="Lösenord (minst 6 tecken)" aria-label="Lösenord" required minlength="6">
        <div class="trip-buttons"><button type="submit" class="primary small">Logga in</button><button type="button" class="link inline" id="acct-create">Skapa konto</button></div>
        <button type="button" class="link inline" id="acct-reset">Glömt lösenordet?</button>
      </form>`;
function renderAccount() {
  siteLinks();
  const el = $('#account');
  if (!el) return;
  const a = cloud.account;
  const err = a.error ? `<p class="meta err">${esc(a.error)}</p>` : '';
  if (!a.ready) { el.innerHTML = '<p class="meta">Ansluter till ditt konto…</p>'; return; }
  if (a.user) {
    el.innerHTML = `<p class="meta">Inloggad som <b>${esc(a.user.name || a.user.email)}</b>${a.user.name && a.user.email ? ` (${esc(a.user.email)})` : ''}. Inställningar, favoriter och egna platser sparas i kontot, så de följer med när du loggar in på en annan telefon.${a.owner ? ' Du är administratör.' : a.admin ? ' Du är granskare.' : ''}</p>${a.owner ? '<p><a class="primary small admin-link" href="https://storiway.com/admin" target="_blank" rel="noopener">Öppna adminsidan</a></p>' : ''}${accessHtml()}${a.owner || a.tester ? '' : testForm()}${vaultHtml(a)}${err}
      <button type="button" class="link inline" id="acct-out">Logga ut</button> · <a class="link inline" href="ta-bort-konto.html">Ta bort mitt konto</a>`;
    return;
  }
  const invite = sessionStorage.getItem('join-group') ? '<p class="meta err">Du har fått en inbjudan till en grupp. Logga in för att gå med.</p>' : '';
  el.innerHTML = `${invite}<p class="meta">Du kan prova allt utan konto. Logga in när du vill spara, skapa, köpa, dela eller starta ett gruppspel. Kontot är gratis.</p>${err}
    <button type="button" class="primary small" id="acct-google">Logga in med Google</button>
    <details class="howto" id="acct-mail"><summary>Logga in med e-post i stället</summary>
      <div id="acct-mail-box"></div>
    </details>${testForm()}`;
}
// Hur mycket som är kvar av betald röst och AI. Syns bara när den är påslagen för kontot.
function accessHtml() {
  const { on, owner, tester, paid, trial } = server.access;
  if (!on) return '';
  const row = (t) => `<p class="meta">${t}</p>`;
  if (owner) return row('Du är ägare, så naturlig röst och AI ingår utan köp och utan pott.') + (server.reason === 'day' ? row('Dagens tak för hela appen är nått, så telefonens röst används.') : '');
  if (paid?.until > Date.now() && paid.plan === 'test') {
    return row('Du är testare, så Storiways betalda upplevelser är öppna utan att du betalar.') + (testOut()
      ? row('Din testbudget är slut, så naturlig röst, AI och översättning är avstängda. Allt annat fungerar som vanligt.')
      : row(`Naturlig röst, AI och översättning ingår tills din testbudget är slut. ${Math.max(1, Math.floor((1 - paid.spent / paid.pot) * 100))} % är kvar.`) + (server.reason === 'day' ? row('Naturlig röst och AI vilar just nu. Telefonens röst används.') : ''));
  }
  if (paid?.until > Date.now()) {
    const left = Math.max(0, Math.floor((1 - paid.spent / paid.pot) * 100));
    const stop = { pot: 'Potten är slut, så telefonens röst används.', month: 'Månadens del är slut, så telefonens röst används till månadsskiftet.', day: 'Naturlig röst och AI vilar just nu. Telefonens röst används.' }[server.reason];
    return (tester ? row('Du är testare, så Storiways betalda upplevelser är öppna utan att du betalar.') : '') + row(`Naturlig röst och AI ingår till ${esc(fmtDay(paid.until))}.`) + row(`${left} % av potten är kvar.`) + (stop ? row(stop) : '');
  }
  const verify = server.reason === 'verify' ? row('Logga in med Google för att prova AI-berättelser med naturlig röst.') : '';
  if (trialOver(trial)) return verify + row('Provtimmen är slut, så telefonens röst används.');
  // Minuterna är användning, så klockan står när appen inte berättar.
  return verify || row(`Du har ${Math.ceil((TRIAL.ms - (trial?.ms || 0)) / 60000)} minuter kvar av provtimmen, utan gräns.`);
}
// Nyckelkoden: API-nycklarna krypteras i telefonen innan de sparas i kontot.
function vaultHtml(a) {
  const form = (btn, ph) => `<form id="vault-form" class="vault-form"><input id="vault-code" type="text" class="secret" autocomplete="off" autocapitalize="off" spellcheck="false" minlength="6" placeholder="${ph}" aria-label="Nyckelkod" required><button type="submit" class="primary small">${btn}</button></form>`;
  if (a.vault === 'open') return `<div class="vault ok"><p class="meta"><b>🔒 Nycklarna är krypterade.</b> De sparas i kontot låsta med din nyckelkod. Ingen annan kan läsa dem, inte heller den som driver appen. På en ny telefon loggar du in och skriver koden en gång.</p><button type="button" class="link inline" id="vault-reset">Byt eller glömt koden</button></div>`;
  if (a.vault === 'locked') return `<div class="vault"><p class="meta"><b>🔒 Dina nycklar finns krypterade i kontot.</b> Skriv din nyckelkod för att hämta dem till den här telefonen.</p>${form('Hämta nycklar', 'Din nyckelkod')}<button type="button" class="link inline" id="vault-reset">Glömt koden?</button></div>`;
  return `<div class="vault"><p class="meta"><b>Spara nycklarna krypterat.</b> Välj en nyckelkod (minst 6 tecken) som du kommer ihåg. API-nycklarna låses med koden i telefonen innan de sparas, så ingen annan kan läsa dem, inte heller den som driver appen. Utan kod sparas nycklarna bara i den här telefonen.</p>${form('Spara med kod', 'Välj en nyckelkod')}</div>`;
}

function initAccount() {
  const box = $('#account');
  box.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'acct-google') { t.disabled = true; t.textContent = 'Öppnar Google…'; await cloud.signInGoogle(); renderAccount(); }
    if (t.id === 'acct-out') { await cloud.signOutCloud(); renderAccount(); render(); }
    if (t.id === 'vault-reset') {
      if (!confirmDelete(t, 'Tryck igen: nycklarna i kontot tas bort (de i telefonen finns kvar)')) return;
      await cloud.resetVault(); renderAccount();
    }
    if (t.id === 'acct-create') {
      const f = $('#acct-form');
      if (f.reportValidity()) await cloud.signInEmail($('#acct-email').value.trim(), $('#acct-pass').value, true);
    }
    if (t.id === 'acct-reset') {
      const m = $('#acct-email').value.trim();
      if (!m) { $('#acct-email').focus(); return; }
      if (await cloud.resetPassword(m)) { cloud.account.error = `Vi har skickat ett mejl till ${m} så att du kan välja ett nytt lösenord.`; renderAccount(); $('#acct-mail').open = true; }
    }
  });
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'vault-form') {
      const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Krypterar…';
      if (await cloud.setVaultCode($('#vault-code').value)) refreshSettingsFields();
      renderAccount(); return;
    }
    if (e.target.id === 'acct-form') await cloud.signInEmail($('#acct-email').value.trim(), $('#acct-pass').value, false);
  });
  // Allt som ska följa med kontot skickas upp en stund efter att det ändrats.
  const set = localStorage.setItem.bind(localStorage), del = localStorage.removeItem.bind(localStorage);
  const watched = new Set(cloud.SYNC_KEYS);
  try {
    localStorage.setItem = (k, v) => { set(k, v); if (watched.has(k)) cloud.scheduleSync(k); };
    localStorage.removeItem = (k) => { del(k); if (watched.has(k)) cloud.scheduleSync(k); };
  } catch { /* vissa webbläsare tillåter inte detta; då synkas det vid nästa ändring */ }
  let wasUser = null;
  cloud.initCloud(() => {
    if (loginChanged()) return renderAccount();
    const uid = cloud.account.user?.uid || null;
    if (uid !== wasUser) {
      wasUser = uid;
      // Nycklar och inställningar kan ha kommit från kontot: visa dem.
      if (uid) refreshSettingsFields();
      server.access = { on: false };
      loadAccess().then(() => { renderAccount(); render(); testChanged(); });
    }
    renderAccount();
    syncReportWatch();
    tours.onAccount();
    gamesAccount();
    render();
    loginDone();
    if (!uid) testChanged();
  });
  renderAccount();
  const g = new URLSearchParams(location.search).get('grupp');
  if (g) {
    history.replaceState(null, '', location.pathname);
    cloud.requestJoin(g);
    if (!localStorage.getItem('cloud-uid')) {
      renderAccount();
      localStorage.setItem('welcomed', '1');
      setTimeout(() => { $('#settings').showModal(); reveal($('#account')).scrollIntoView({ block: 'start' }); }, 300);
    }
  }
}
function refreshSettingsFields() {
  $('#google-key').value = localStorage.getItem('google-key') || '';
  $('#ai-key').value = aiKey();
  $('#own-name-set').value = localStorage.getItem('own-name') || '';
  $('#autoread').checked = autoRead();
  showLangChoice();
  $('#tts-provider').value = cloudCfg().provider;
  renderInterests();
  $('#story-style').value = storyCfg().style; $('#story-len').value = storyCfg().len;
  $('#guide-mode').value = guideCfg().mode; $('#guide-only').value = guideCfg().only ? '1' : '0'; $('#guide-km').value = String(guideCfg().km);
  audioUnlocked = false;
}

// ---------- Reseguide: berättar själv medan du kör ----------

const guide = { on: false, watch: null, lock: null, last: null, lastTownCheck: null, town: null, told: new Set(), quietAt: 0, retryAt: 0, busy: false, fixAt: 0, tick: null, lastCat: '', pools: {} };
const GUIDE_STEP_KM = 0.3;    // så långt ska bilen ha rört sig innan guiden letar igen
const GUIDE_STEP_FOOT = 0.04; // till fots letar den oftare
const CLOSE_KM = 0.25;        // och berättar först om det som ligger så här nära
const GUIDE_PAUSE_MS = 20000; // tystnad efter en berättelse
const GUIDE_POOL = 500;       // så många artiklar ryms i en sökning
// Smartare guide: kommer ihåg vad den redan har berättat (30 dagar) och lär sig vad du gillar.
// Ett nej eller att du hoppar över sänker sådana platser, ja och "berätta mer" höjer dem.
const TOLD_DAYS = 30;
const toldStore = JSON.parse(localStorage.getItem('guide-told') || '{}');
for (const [k, t] of Object.entries(toldStore)) if (Date.now() - t > TOLD_DAYS * 864e5) delete toldStore[k];
Object.keys(toldStore).forEach((k) => guide.told.add(k));
const toldAdd = guide.told.add.bind(guide.told);
guide.told.add = (k) => {
  toldStore[k] = Date.now();
  const keys = Object.keys(toldStore);
  if (keys.length > 600) keys.sort((a, b) => toldStore[a] - toldStore[b]).slice(0, keys.length - 600).forEach((x) => delete toldStore[x]);
  try { localStorage.setItem('guide-told', JSON.stringify(toldStore)); } catch { /* fullt */ }
  return toldAdd(k);
};
const GUIDE_CATS = [
  ['slott', /(slott|borg\b|herrgård|castle|manor|fästning|fortress|fornborg|palats|palace)/i, 3],
  ['forntid', /(runsten|gravfält|hällrist|domarring|fornl|skeppssättning|rune)/i, 2.5],
  ['ruin', /ruin/i, 2.5],
  ['natur', /(nationalpark|vattenfall|naturreservat|utsikt|national park|waterfall|grotta)/i, 2.5],
  ['museum', /museum|museet/i, 2],
  ['minne', /(minnessten|monument|slaget|battle|minnesmärke)/i, 2],
  ['fyr', /(fyr\b|fyren|lighthouse)/i, 2],
  ['kyrka', /(kyrka|kloster|church|domkyrka|kapell)/i, 1.2],
  ['industri', /(kvarn|bruk\b|bruket|gruva|mill|mine)/i, 1],
];
function guideCat(text) { const c = GUIDE_CATS.find(([, re]) => re.test(text)); return c ? { cat: c[0], base: c[2] } : { cat: 'annat', base: 0.8 }; }
// Sådant som är intressant i städer men inte ger samlarmärken.
const GUIDE_MORE = [
  ['handelse', /(\bmordet på|terror|bombd|attentat|upplopp|kravall|assassination|bombing|\briot)/i, 2.5],
  ['byggnad', /(palats|konserthus|opera|teater|observatori|skyskrap|rådhus|stadshus|stadsbibliotek|byggnadsminne|theatre|concert hall|city hall|skyscraper)/i, 1.6],
  ['plats', /(torg\b|\btorg|park\b|parken\b|arena|stadion|staty|skulptur|fontän|\bbro\b|square|stadium|statue|fountain|bridge)/i, 1.2],
];
// Artiklar som har en position men inte är något att titta på: förvaltning, skolor, företag, stadsdelar.
const GUIDE_DULL = /(tingslag|domsag|församling\b|distrikt\b|kontrakt\b|\bpastorat|valkrets|ambassad|station\b|skolan?\b|skolor\b|gymnasi|universitet|institut|sjukhus|klinik|företag|bolag|förlag|tidning|förening|förbund|organisation|myndighet|stiftelse|handelskammare|kommun\b|stadskommun|stadsdel|huvudstad|tätort|småort|socken\b|\bort\b|bostadsområde|informellt område|motorväg|tunneln?\b|köpcentrum|studios?\b|parish|district|embassy|school|university|hospital|company|municipality|suburb|neighbou?rhood|village)/i;
// "skulptur i Solna kommun" är en skulptur, så bara orden före platsangivelsen räknas.
const kindOf = (desc) => String(desc || '').split(/ (?:i|på|vid|in|at|of|utanför|från|som) /)[0];
const guideDull = (x) => GUIDE_DULL.test(x.title) || GUIDE_DULL.test(kindOf(x.desc));
function guideKind(text) {
  const c = guideCat(text);
  if (c.cat !== 'annat') return c;
  const m = GUIDE_MORE.find(([, re]) => re.test(text));
  return m ? { cat: m[0], base: m[2] } : c;
}
const taste = JSON.parse(localStorage.getItem('guide-taste') || '{}');
function tasteFeedback(o, delta) {
  if (!o || o.near) return; // en mack säger inget om vad man vill höra om
  const cat = o.cat || guideCat(`${o.name} ${o.kind || ''} ${o.desc || ''}`).cat;
  taste[cat] = Math.max(-3, Math.min(3, (taste[cat] || 0) + delta));
  localStorage.setItem('guide-taste', JSON.stringify(taste));
}
// Hur reseguiden säger till: uppläsning, notis eller båda; allt intressant eller bara dina intressen; och hur nära.
const guideCfg = () => ({
  mode: localStorage.getItem('guide-mode') || 'speak',
  only: localStorage.getItem('guide-only') === '1',
  km: Number(localStorage.getItem('guide-km')) || 2.5,
});
// Frågan kommer sist, för man svarar direkt på den och mikrofonen öppnas först när rösten har tystnat.
const offerAsk = (listen) => (listen ? 'Säg ja, nej eller berätta mer. Vill du åka dit?' : 'Vill du åka dit? Tryck på Åk dit.');
async function guideSay(text, title, at, scene) {
  const { mode } = guideCfg();
  const offer = at?.lat != null && at?.lon != null ? { name: at.name || title, lat: Number(at.lat), lon: Number(at.lon), kind: at.kind || '', eta: at.eta ?? null, sec: at.sec ?? null, extra: at.detour ? at.extra : null, wiki: at.wiki || '', cat: at.cat, ahead: !!at.ahead, about: at.about || '' } : null;
  const listen = offer && mode !== 'notify' && voiceReplyOn();
  if (offer) { showOffer(offer); text = `${text.trim()} ${offerAsk(listen)}`; }
  else if (scene) setScene(scene);
  if (mode !== 'notify') speak(text, 'Reseguide');
  if (listen) voice.pending = 'offer';
  if (mode !== 'speak' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      text = await i18n.tSpoken(text); // notisen ligger utanför sidan och översätts inte av sig själv
      const reg = await navigator.serviceWorker?.ready;
      const opts = { body: (firstSentences(text.replace(/^[^.]*\.\s*/, ''), 2) || text).replace(/\s+/g, ' '), tag: 'platsguiden-guide', renotify: true, icon: 'icons/storiway-192.png', badge: 'icons/storiway-192.png', data: { text, offer, go: offer ? offerUrl(offer) : '' }, actions: offer ? [{ action: 'go', title: i18n.t('Åk dit', true) }, { action: 'listen', title: i18n.t('Lyssna', true) }] : [] };
      if (reg?.showNotification) await reg.showNotification(title, opts);
      else new Notification(title, opts);
    } catch { if (mode === 'notify') speak(text, 'Reseguide'); }
  }
}
// "Vill du åka dit?": stor knapp efter att reseguiden berättat. Ett ja gäller bara den platsen, även om en resa är
// sparad under Resa. Resans mål och stopp följer aldrig med till Google Maps härifrån, och resan ändras inte.
let offerTimer = null;
const offerUrl = (o) => `https://www.google.com/maps/dir/?api=1&destination=${o.lat.toFixed(5)},${o.lon.toFixed(5)}&travelmode=driving`;
function showOffer(o) {
  guide.offer = o;
  const el = $('#offer');
  if (!el) return;
  $('#offer-name').textContent = o.name;
  $('#offer .offer-q').textContent = 'Vill du åka dit?';
  el.hidden = false;
  if (drive.on) setScene({ ...o, offer: true });
  updateDrive();
  armOffer();
}
// Obesvarat säger inget om smaken: den som kör svarar sällan. I körläget stängs frågan tidigare, se sceneClock.
function armOffer() {
  clearTimeout(offerTimer);
  offerTimer = setTimeout(() => (isSpeaking() || voice.rec ? armOffer() : hideOffer()), 120000);
}
function hideOffer() { if (guide.offer?.near) drive.said = '';  const el = $('#offer'); if (el) el.hidden = true; guide.offer = null; clearTimeout(offerTimer); if (drive.scene?.offer) closeScene(); updateDrive(); }
function goOffer(byVoice = false) {
  const o = guide.offer;
  if (!o) return;
  tasteFeedback(o, 1);
  const url = offerUrl(o);
  hideOffer();
  stopSpeaking();
  render();
  if (byVoice) {
    // Telefonen låter inte en webbapp öppna Google Maps utan ett tryck. Då visas en stor knapp i stället.
    showGoNow(o, url);
    speak(`Okej. Tryck på den stora knappen så startar Google Maps mot ${o.name}.`, 'Åk dit');
    return;
  }
  const w = window.open(url, '_blank');
  if (w) w.opener = null; else location.href = url;
}
let goNowTimer = 0;
function showGoNow(o, url) {
  let el = $('#go-now');
  if (!el) {
    el = document.createElement('button');
    el.id = 'go-now';
    el.className = 'go-now';
    el.addEventListener('click', () => {
      const u = el.dataset.url;
      el.hidden = true;
      stopSpeaking();
      const w = window.open(u, '_blank');
      if (w) w.opener = null; else location.href = u;
    });
    document.body.append(el);
  }
  el.dataset.url = url;
  el.innerHTML = `<b>Starta Google Maps</b><span>${esc(o.name)}</span><small>Tryck var som helst</small>`;
  el.hidden = false;
  clearTimeout(goNowTimer);
  goNowTimer = setTimeout(() => { el.hidden = true; }, 90000);
}
async function askNotify() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ok */ } }
  return Notification.permission;
}
let GUIDE_WORTHY = /(slott|borg|herrgård|kyrka|kloster|ruin|fornl|runsten|fornborg|gravfält|slag|museum|fästning|kvarn|bruk|gruva|fyr|utsikt|nationalpark|vattenfall|naturreservat|minnessten|monument|hällrist|domarring|castle|manor|church|ruins|battle|museum|fortress|mill|lighthouse|waterfall|national park)/i;
async function toggleGuide() {
  if (guide.on) return stopGuide();
  if (!navigator.geolocation) { setStatus('Telefonen kan inte ge din position.'); return; }
  guide.on = true;
  used('f.guide');
  unlockSpeech();
  prepareMic();
  try { guide.lock = await navigator.wakeLock?.request('screen'); } catch { /* inte alla telefoner */ }
  Object.assign(guide, { last: null, at: null, retryAt: 0, quietAt: 0 });
  watchGuide();
  guide.tick = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (voiceStuck()) stopSpeaking();
    if (Date.now() - guide.fixAt > 60000) watchGuide(); // positionen har slutat komma
  }, 15000);
  const cfg = guideCfg();
  if (cfg.mode !== 'speak' && (await askNotify()) !== 'granted') localStorage.setItem('guide-mode', 'speak');
  if (!guide.on) return;
  const how = guideCfg().mode === 'notify' ? 'skickar en notis' : guideCfg().mode === 'both' ? 'säger till och skickar en notis' : 'berättar';
  const what = cfg.only && getInterests().length ? 'något du är intresserad av' : 'något intressant';
  speak(`Reseguiden är på. Jag ${how} när du närmar dig ${what}${trip.sights?.length ? ', även längs din rutt' : ''}. Låt appen vara öppen med skärmen tänd.`, 'Reseguide');
  render();
}
function watchGuide() {
  if (guide.watch != null) navigator.geolocation.clearWatch(guide.watch);
  guide.fixAt = Date.now();
  guide.watch = navigator.geolocation.watchPosition((p) => { guide.fixAt = Date.now(); noteSpeed(p.coords); onGuidePos(p.coords.latitude, p.coords.longitude); }, (e) => { if (e.code === 1 && guide.on) { stopGuide(); noPosition(); } }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}
function stopGuide() {
  guide.on = false;
  clearInterval(guide.tick);
  if (guide.watch != null) navigator.geolocation.clearWatch(guide.watch);
  guide.watch = null;
  guide.lock?.release?.().catch(() => {});
  guide.lock = null;
  render();
}
document.addEventListener('visibilitychange', async () => {
  if (guide.on && document.visibilityState === 'visible') watchGuide(); // telefonen kan ha stängt av positionen i bakgrunden
  if (guide.on && document.visibilityState === 'visible' && !guide.lock) { try { guide.lock = await navigator.wakeLock?.request('screen'); } catch { /* ok */ } }
  if (document.visibilityState === 'hidden') { guide.lock = null; drive.lock = null; walk.lock = null; }
  else for (const m of [drive, walk]) if (m.on && !m.lock) { try { m.lock = await navigator.wakeLock?.request('screen'); } catch { /* ok */ } }
});
const isSpeaking = () => !$('#player').hidden;
// Till fots: ingen snabb rörelse den senaste minuten. Alla telefoner anger inte fart, så sträckan räknas också.
let track = [];
function noteTrack(lat, lon, now) {
  track = track.filter((p) => now - p.t < 60000);
  const old = track.find((p) => now - p.t >= 15000);
  if (old && distKm(old.lat, old.lon, lat, lon) / ((now - old.t) / 3600000) > 10) lastFast = now;
  track.push({ lat, lon, t: now });
  const from = track.findLast((p) => distKm(p.lat, p.lon, lat, lon) >= 0.12);
  if (from) guide.dir = { brg: bearing(from.lat, from.lon, lat, lon), at: now };
}
const onFoot = () => Date.now() - lastFast > 90000;
// ---------- Framför bilen: under körning föreslås bara det man hinner svänga av till ----------
const LEAD_MIN_S = 80;  // så långt före måste frågan komma: ungefär 20 s för fråga och svar, och minst en minut kvar
const LEAD_MAX_S = 320; // längre fram än så är det för tidigt att fråga
const LEAD_LATE_S = 50; // gränsen precis innan uppläsningen, när hämtningen har tagit tid
// Vägen framåt: null till fots och innan färdriktningen är känd. Ligger bilen på den uträknade rutten räknas tiden
// längs den, annars rakt fram i färdriktningen.
function laneAt(lat, lon) {
  const dir = guide.dir, now = Date.now();
  if (onFoot() || !dir || now - dir.at > 600000) return null;
  // Snittet över den senaste minuten och telefonens egen fart, den högsta gäller så att frågan inte kommer för sent.
  const old = track[0], secs = old ? (now - old.t) / 1000 : 0;
  const avg = secs >= 10 ? distKm(old.lat, old.lon, lat, lon) / secs * 3600 : 0;
  const kmh = Math.min(150, Math.max(30, avg, now - lastSpeed.at < 15000 ? lastSpeed.kmh : 0));
  const angle = (b) => Math.abs(((b - dir.brg + 540) % 360) - 180);
  const min = kmh * LEAD_MIN_S / 3600, max = Math.max(3, Math.min(10, kmh * LEAD_MAX_S / 3600));
  let sec = null;
  if (trip.route) {
    const n = nearestOnRoute(trip.route, lat, lon), next = trip.route.coords[trip.route.t.findIndex((t) => t > n.sec + 30)];
    if (n.d < 0.5 && next && angle(bearing(lat, lon, next.lat, next.lon)) < 90) sec = n.sec;
  }
  const lane = {
    min, max, sec,
    at(x) {
      const d = distKm(lat, lon, x.lat, x.lon), a = angle(bearing(lat, lon, x.lat, x.lon)) * Math.PI / 180;
      return { d, along: d * Math.cos(a), across: d * Math.sin(a) };
    },
    // Sekunder tills man är vid platsen. Negativt: den är passerad.
    lead: (x) => (sec != null && x.sec != null ? x.sec - sec : lane.at(x).along / kmh * 3600),
    // Går platsen att föreslå nu? side: så långt från vägen får den ligga.
    sees(x, side) {
      const lead = lane.lead(x);
      if (sec != null && x.sec != null) return lead >= LEAD_MIN_S && lead <= LEAD_MAX_S;
      const { along, across } = lane.at(x);
      return lead >= LEAD_MIN_S && along <= max && across <= Math.min(side, along);
    },
    inTime: (x, secs = LEAD_LATE_S) => lane.lead(x) >= secs && (x.sec != null || lane.at(x).across <= lane.at(x).along),
    // Mitten av sträckan framför, så att en sökning räcker åt rätt håll även i en stad.
    mid() {
      const km = (min + max) / 2, b = dir.brg * Math.PI / 180;
      return { lat: lat + km / 111.2 * Math.cos(b), lon: lon + km / (111.2 * Math.cos(lat * Math.PI / 180)) * Math.sin(b), km: max > 6 ? 10 : 5 };
    },
  };
  return lane;
}
// Under körning nämns platsen bara kort före frågan. Hela berättelsen (about) kommer vid "berätta mer".
function aheadAsk(x, name, d, about, key, route) {
  const first = firstSentences(x.desc || about || '', 1);
  const short = first.length > 160 ? '' : capFirst(first);
  return { title: name, key, at: { ...x, name, ahead: true, about }, text: `${route ? 'På din rutt' : 'Längre fram'}: ${name}, ${spokenDist(d)}. ${short}${short && !/[.!?。！？।؟]$/.test(short) ? '.' : ''}` };
}
function untell(key) { guide.told.delete(key); delete toldStore[key]; }
// Frågan försvinner när platsen är passerad, men aldrig mitt i ett svar eller en berättelse.
function dropPassed(lat, lon) {
  const o = guide.offer;
  if (!o?.ahead) return;
  const d = distKm(lat, lon, o.lat, o.lon);
  o.closest = Math.min(o.closest ?? d, d);
  const lane = laneAt(lat, lon);
  if (lane && lane.at(o).along < 0 && d > o.closest + 0.2 && !isSpeaking() && !voice.rec && !voice.pending) hideOffer();
}
async function onGuidePos(lat, lon) {
  if (guide.on) { guide.at = { lat, lon }; noteTrack(lat, lon, Date.now()); notePassed(lat, lon); dropPassed(lat, lon); sceneMove(); }
  if (!guide.on || guide.busy) return;
  collectNearby(lat, lon, (trip.sights || []).map((x) => ({ name: x.name, lat: x.lat, lon: x.lon, kind: x.kind })));
  const now = Date.now();
  // Medan appen pratar eller lyssnar väntar guiden, men sträckan räknas inte som genomsökt.
  if (voice.rec && now - voice.at > 20000) voice.rec = null; // telefonen sa aldrig att den slutat lyssna
  if (isSpeaking() || voice.rec || drive.scene?.hold || near.busy) { guide.quietAt = now; return; }
  if (now - guide.quietAt < GUIDE_PAUSE_MS || now < guide.retryAt) return;
  if (guide.last && distKm(guide.last.lat, guide.last.lon, lat, lon) < (onFoot() ? GUIDE_STEP_FOOT : GUIDE_STEP_KM)) return;
  if (!onFoot() && !laneAt(lat, lon)) return; // färdriktningen är inte känd än
  guide.busy = true;
  try {
    const r = await guideNext(lat, lon);
    // Hämtningen kan ha tagit tid: är det för sent nu sägs inget, och guiden letar vidare direkt.
    const lane = r?.at?.ahead && laneAt(guide.at.lat, guide.at.lon);
    if (lane && !lane.inTime(r.at)) { untell(r.key); return; }
    if (near.busy || guide.offer?.near) { if (r?.key) untell(r.key); return; } // man letar efter något just nu
    // Till fots kan flera saker ligga på samma ställe, så då letar guiden vidare efter pausen.
    guide.last = r?.close ? null : { lat, lon };
    const text = typeof r === 'string' ? r : r?.text;
    if (text && guide.on && !isSpeaking()) { guide.quietAt = Date.now(); guideSay(text, r?.title || 'Storiway', r?.at, r?.scene); }
  } catch { guide.retryAt = Date.now() + 10000; } finally { guide.busy = false; } // nätet svarade inte: nytt försök strax
}
const spokenDist = (d) => (d < 0.4 ? 'alldeles i närheten' : `${fmtDist(d).replace(' km', ' kilometer').replace(' m', ' meter')} härifrån`);
async function guideNext(lat, lon) {
  const cfg = guideCfg();
  const wanted = (x) => !cfg.only || !getInterests().length || interestBoost(x) > 0;
  if (!navigator.onLine) return offlineNext(lat, lon, cfg, wanted);
  try { return await guideOnline(lat, lon, cfg, wanted); } catch (e) { const o = offlineNext(lat, lon, cfg, wanted); if (o) return o; throw e; }
}
const detourDue = (x, lat, lon, lane) => x.leave && !(lane?.sec != null && lane.lead(x) < LEAD_MIN_S) && !guide.told.has('r' + x.name) && distKm(lat, lon, x.leave.lat, x.leave.lon) < 3;
function detourStory(x, about) {
  guide.told.add('r' + x.name);
  return { title: x.name, at: x, text: `Snart kan du göra en avstickare till ${x.name}. Den tar ungefär ${spokenMin(x.extra)} extra. ${about}` };
}
async function guideOnline(lat, lon, cfg, wanted) {
  // 1. Egna och delade platser
  // Tips från andra användare tas bara när du är nära, så att de inte tränger undan det som är känt.
  const lane = laneAt(lat, lon);
  const own = ownNear(lat, lon, lane ? lane.max * 1.5 : Math.min(cfg.km, 2)).find((o) => (lane ? lane.sees(o, o.src === 'public' ? 0.5 : Math.min(cfg.km, 2)) : o.src !== 'public' || o.dist <= 0.5) && !guide.told.has('o' + o.id));
  if (own && lane) { guide.told.add('o' + own.id); return aheadAsk(own, own.name, own.dist, own.desc || '', 'o' + own.id); }
  if (own) { guide.told.add('o' + own.id); return { title: own.name, at: own, text: `Här i närheten: ${own.name}. ${own.desc || ''}` }; }
  // Till fots: det som ligger allra närmast först, även små platser
  const foot = onFoot();
  if (foot) { const c = await guideClose(lat, lon, wanted); if (c) return c; }
  // 2. Sevärt längs den planerade rutten (sådant du valt först)
  if (trip.sights?.length) {
    const near = trip.sights
      .filter((x) => x.lat != null && !guide.told.has('r' + x.name) && (trip.picked.some((p) => p.name === x.name) || wanted(x)))
      .map((x) => ({ x, d: distKm(lat, lon, x.lat, x.lon), picked: trip.picked.some((p) => p.name === x.name) }))
      .filter((c) => (lane ? !c.x.detour && lane.sees(c.x, Math.max(cfg.km, 3)) : c.d <= Math.max(cfg.km, 3)))
      .sort((a, b) => (b.picked - a.picked) || (lane ? lane.lead(a.x) - lane.lead(b.x) : a.d - b.d))[0];
    if (near) {
      guide.told.add('r' + near.x.name);
      let about = near.x.desc || '';
      if (!about && near.x.wiki) { try { const w = parseWikiUrl(near.x.wiki); if (w) about = firstSentences(await spokenSummary(w), 2); } catch { /* utan text */ } }
      if (lane) return aheadAsk(near.x, near.x.name, near.d, about, 'r' + near.x.name, true);
      return { title: `Snart: ${near.x.name}`, at: near.x, text: `På din rutt: ${near.x.name}, ${spokenDist(near.d)}. ${about}` };
    }
  }
  // En längre avstickare säger guiden till om innan man passerar avfarten, inte när man är nära platsen.
  const far = (trip.sights || []).find((x) => x.detour && detourDue(x, lat, lon, lane) && (isPicked(x) || wanted(x)));
  if (far) {
    let about = far.desc || '';
    if (!about && far.wiki) { try { const w = parseWikiUrl(far.wiki); if (w) about = firstSentences(await spokenSummary(w), 2); } catch { /* utan text */ } }
    return detourStory(far, about);
  }
  // 3. Ny ort (inte när du bara vill höra om dina intressen)
  if (!cfg.only && (!guide.lastTownCheck || distKm(guide.lastTownCheck.lat, guide.lastTownCheck.lon, lat, lon) > 2.5)) {
    guide.lastTownCheck = { lat, lon };
    let a = {};
    try { a = (await nominatim(`reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=12&addressdetails=1`)).address || {}; } catch { /* orten är inte viktigast */ }
    const town = a.city || a.town || a.village;
    if (town && town !== guide.town) {
      const first = guide.town == null;
      guide.town = town;
      if (!first && !guide.told.has('t' + town)) {
        guide.told.add('t' + town);
        let about = '';
        try { about = firstSentences(await wikiSummary(state.lang, town), 2); } catch { /* utan text */ }
        if (about && !new RegExp(town.split(' ')[0], 'i').test(about)) about = '';
        return { scene: { name: town, wiki: about ? wikiUrl(state.lang, town) : '', town: true, at: { lat, lon } }, text: `Nu kommer du till ${town}${a.municipality && a.municipality !== town ? ` i ${a.municipality}` : ''}. ${about}` };
      }
    }
  }
  // 4. Något intressant i närheten
  // Valt språk först. Finns inget där provas engelska Wikipedia, och texten översätts om det går.
  for (const wl of state.lang === 'en' ? ['en'] : [state.lang, 'en']) {
    const hit = await guideNearby(wl, lat, lon, foot ? { ...cfg, km: Math.min(cfg.km, 1) } : cfg, wanted, lane);
    if (hit) return hit;
  }
  return '';
}
// Små platser runt dig. Startsidan har dem oftast redan; annars hämtas de här.
async function guideSpots(lat, lon) {
  if (state.spotsAt && distKm(lat, lon, state.spotsAt.lat, state.spotsAt.lon) < 1.2) return state.spots;
  if (!guide.spots || distKm(lat, lon, guide.spots.lat, guide.spots.lon) > 1.2) {
    const res = await overpass(`[out:json][timeout:20];${spotsQuery(`around:${SPOT_KM * 1000},${lat.toFixed(3)},${lon.toFixed(3)}`)}`, 12000, 1);
    guide.spots = { lat, lon, list: (res.elements || []).map((el) => parseSight(el, lat, lon)).filter((x) => x.lat != null) };
  }
  return guide.spots.list;
}
// Utan text är ett namn på en park eller ett konstverk inget att berätta. En utsikt eller fornlämning är det ändå.
const QUIET_KINDS = ['Plats', 'Park', 'Trädgård', 'Strand', 'Konstverk', 'Kyrka', 'Helig plats', 'Fontän', 'Galleri'];
async function guideClose(lat, lon, wanted) {
  const told = (n) => guide.told.has(n) || guide.told.has('r' + n);
  const spots = await guideSpots(lat, lon).catch(() => []);
  const pool = await guidePool(state.lang, lat, lon, 1).catch(() => ({ list: [] }));
  const names = new Set(spots.map((x) => x.name));
  const list = [...spots.map((x) => ({ x, spot: true, name: x.name })), ...pool.list.filter((x) => !names.has(x.title) && !guideDull(x)).map((x) => ({ x, name: x.title }))]
    .map((c) => ({ ...c, d: distKm(lat, lon, c.x.lat, c.x.lon) }))
    .filter((c) => c.d <= CLOSE_KM && !told(c.name) && !told(parseWikiUrl(c.x.wiki)?.title) && !(c.x.checked && c.x.mute))
    .filter((c) => wanted({ name: c.name, kind: c.x.kind || '', description: c.x.desc || '' }))
    .sort((a, b) => a.d - b.d).slice(0, 6);
  for (const { x, spot, name, d } of list) {
    let about = '';
    try {
      if (spot) { await describe(x); about = spotText(x); } else { await guideTexts(state.lang, [x]); about = cleanIntro(x.text || ''); }
    } catch { continue; } // inget svar: platsen är kvar till nästa försök
    if (!about && (!spot || QUIET_KINDS.includes(x.kind))) { x.checked = x.mute = true; continue; }
    guide.told.add(name);
    const title = parseWikiUrl(x.wiki)?.title;
    if (title) guide.told.add(title);
    // Du är redan framme, så här kommer ingen fråga om att åka dit.
    return { close: true, title: name, scene: { name, lat: x.lat, lon: x.lon, wiki: spot ? x.wiki : wikiUrl(state.lang, name) }, text: `${name}, ${spokenDist(d)}. ${about}` };
  }
  return null;
}
// Alla artiklar runt bilen, med plats och längd men utan text. I en stad ligger hundratals inom någon kilometer,
// så listan hämtas brett en gång och räcker sedan en bra bit av vägen, även om nätet försvinner.
async function guidePool(wl, lat, lon, km) {
  const old = guide.pools[wl];
  const usable = old && old.km === km ? old.reach - distKm(old.lat, old.lon, lat, lon) : 0;
  if (old && usable > old.reach * 0.5) return old;
  try {
    const res = await wikiApi(wl, { action: 'query', generator: 'geosearch', ggscoord: `${lat.toFixed(4)}|${lon.toFixed(4)}`, ggsradius: String(Math.round(km * 1000)), ggslimit: String(GUIDE_POOL), prop: 'coordinates|description|info', colimit: 'max' });
    const list = (res.query?.pages || []).filter((p) => p.coordinates?.[0])
      .map((p) => ({ title: p.title, desc: p.description || '', len: p.length || 0, lat: p.coordinates[0].lat, lon: p.coordinates[0].lon }));
    // Blev listan full når den bara så långt som till den artikel som ligger längst bort.
    const reach = list.length >= GUIDE_POOL * 0.9 ? Math.max(...list.map((x) => distKm(lat, lon, x.lat, x.lon))) : km;
    guide.pools[wl] = { lat, lon, km, reach, list };
    return guide.pools[wl];
  } catch (e) {
    if (usable > 0) return old;
    throw e;
  }
}
async function guideTexts(wl, items) {
  const need = items.filter((x) => x.text == null).slice(0, 20);
  if (!need.length) return;
  const res = await wikiApi(wl, { action: 'query', titles: need.map((x) => x.title).join('|'), prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20' });
  const got = new Map((res.query?.pages || []).map((p) => [p.title, p.extract || '']));
  // Hänvisningar som "För teatern i Göteborg, se Folkteatern" ska inte läsas upp.
  need.forEach((x) => { x.text = (got.get(x.title) || '').replace(/^(?:(?:För|For) [^\n]*(?:, se |, see )[^\n]*\n+)+/, ''); });
}
async function guideNearby(wl, lat, lon, cfg, wanted, lane) {
  const km = Math.min(cfg.km, 10), mid = lane?.mid();
  const pool = mid ? await guidePool(wl, mid.lat, mid.lon, mid.km) : await guidePool(wl, lat, lon, km);
  const near = Math.max(Math.min(km, pool.reach), 0.5);
  // Poäng: typ av plats, hur mycket som finns skrivet, dina intressen, vad du har gillat förut, minus avståndet.
  // Smaken påverkar bara ordningen, så att några nej aldrig gör guiden tyst.
  const rate = (x) => {
    const text = `${x.title} ${kindOf(x.desc)} ${(x.text || '').slice(0, 200)}`;
    const d = distKm(lat, lon, x.lat, x.lon);
    const { cat, base } = guideKind(text);
    const p = lane?.at(x), away = p ? (p.along - lane.min) / (lane.max - lane.min) + p.across / km : (d / near) * 2;
    const known = Math.max(0, Math.min(3, Math.log2(Math.max(x.len, 1) / 4000)));
    const worth = base + known * 0.8 + interestBoost({ name: x.title, description: x.desc, kind: '' }) * 1.5 - away;
    const ok = GUIDE_WORTHY.test(text) || cat !== 'annat' || x.len >= 8000;
    return { x, d, cat, ok, worth, step: p ? Math.floor(p.along * 2) : 0, sc: worth + (taste[cat] || 0) * 0.4 - (cat === guide.lastCat ? 0.6 : 0) };
  };
  const rank = (list) => list.map(rate).sort((a, b) => b.sc - a.sc);
  const fresh = pool.list.filter((x) => !guide.told.has(x.title) && !guide.told.has('r' + x.title) && !guideDull(x) && (lane ? lane.sees(x, km) : distKm(lat, lon, x.lat, x.lon) <= km));
  const wants = (x) => wanted({ name: x.title, description: `${x.desc} ${(x.text || '').slice(0, 200)}` });
  // Det bästa som redan syns på titeln först, sedan resten, så att texter bara hämtas för de tjugo mest lovande.
  const top = rank(fresh).sort((a, b) => (b.ok && wants(b.x)) - (a.ok && wants(a.x)) || b.sc - a.sc).slice(0, 20).map((c) => c.x);
  await guideTexts(wl, top);
  // Under körning kommer det som ligger närmast framför bilen först, i steg om en halv kilometer.
  const best = rank(top).filter((c) => c.ok && c.worth >= 0 && wants(c.x) && (c.x.text || c.x.desc)).sort((a, b) => a.step - b.step)[0];
  if (!best) return '';
  guide.lastCat = best.cat;
  const { title } = best.x;
  guide.told.add(title);
  let about = cleanIntro(best.x.text || capFirst(best.x.desc)), desc = best.x.desc;
  const name = title;
  if (wl !== state.lang) {
    // Utan Google-nyckel läses bara namnet, eftersom den engelska texten inte passar rösten.
    let done = false;
    if (canTranslate()) { try { [about, desc] = await translate([about, desc || about], wl, state.lang, [title]); done = true; } catch { /* bara namnet */ } }
    about = done ? `${about} Översatt från engelska.` : 'Det finns bara en engelsk artikel om det här.';
    if (!done) desc = '';
  }
  if (lane) return aheadAsk({ lat: best.x.lat, lon: best.x.lon, cat: best.cat, wiki: wikiUrl(wl, title), desc }, name, best.d, about, title);
  return { title: name, at: { name, cat: best.cat, lat: best.x.lat, lon: best.x.lon, wiki: wikiUrl(wl, title) }, text: `${name}, ${spokenDist(best.d)}. ${about}` };
}

// ---------- Tyck till: synpunkter, önskemål och felrapporter ----------
// Typen läggs först i "what", så att granskaren ser den och Firestore-reglerna kan vara som de är.
const REPORT_KINDS = { saknas: '💡 Saknas', battre: '✨ Kan bli bättre', fel: '🐞 Fel' };
let reportCtx = null, reportKind = '';
function setReportKind(k) {
  reportKind = k;
  document.querySelectorAll('#report [data-kind]').forEach((b) => { const on = b.dataset.kind === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function openReport(kind, el) {
  const item = kind === 'item' ? el.closest('.item') : null;
  const what = item ? itemKey(item) : kind === 'place' ? (state.settlement?.name || '') : '';
  const tour = kind === 'tour' ? tours.reportInfo() : null;
  reportCtx = { what, place: state.settlement?.name || '', view: state.view, lat: state.lat ? Math.round(state.lat * 1000) / 1000 : 0, lon: state.lon ? Math.round(state.lon * 1000) / 1000 : 0 };
  if (tour) Object.assign(reportCtx, tour);
  $('#report-what').textContent = tour ? `Gäller: ${tour.what}` : what ? `Gäller: ${what}${reportCtx.place && reportCtx.place !== what ? ` (nära ${reportCtx.place})` : ''}` : 'Skriv vad du saknar, vad som kan bli bättre eller vad som är fel.';
  setReportKind(kind === 'general' ? '' : 'fel');
  $('#report-status').textContent = '';
  $('#report-name').hidden = !!cloud.account.user;
  $('#report-name').value = localStorage.getItem('own-name') || '';
  $('#help').open && $('#help').close();
  $('#report').showModal();
  setTimeout(() => $('#report-text').focus(), 50);
}
// Alla rutor (dialog.sheet) stängs med krysset eller ett tryck utanför. Fältet man skriver i lämnas först,
// så att det sparas. Drar man ut ur rutan när man markerar text ska den vara kvar, därför räknas var trycket började.
function initSheets() {
  const outside = (d, e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  document.querySelectorAll('dialog.sheet').forEach((d) => {
    let down = false;
    const close = () => { if (d.contains(document.activeElement)) document.activeElement.blur(); d.close(); };
    d.addEventListener('pointerdown', (e) => { down = outside(d, e); });
    d.addEventListener('click', (e) => { if (e.target.closest('[data-sheet-close]') || (down && outside(d, e))) close(); });
  });
}
function initReports() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-report]');
    if (b) { e.stopPropagation(); openReport(b.dataset.report, b); }
  }, true);
  $('#report-form').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) setReportKind(b.dataset.kind === reportKind ? '' : b.dataset.kind); });
  $('#report-close').addEventListener('click', () => $('#report').close());
  $('#report-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('[type=submit]');
    btn.disabled = true; $('#report-status').textContent = 'Skickar…';
    try {
      await cloud.sendReport({ ...reportCtx, what: [REPORT_KINDS[reportKind], reportCtx.what].filter(Boolean).join(': '), text: $('#report-text').value.trim(), name: $('#report-name').value.trim(), app: document.querySelector('script[src^="app.js"]')?.getAttribute('src')?.split('v=')[1] || '' });
      $('#report-text').value = ''; // annars ligger texten kvar till nästa gång, så att den inte försvinner om man råkar stänga
      $('#report-status').textContent = 'Tack! Vi har fått din synpunkt.';
      setTimeout(() => $('#report').close(), 1200);
    } catch { $('#report-status').textContent = 'Det gick inte att skicka. Kontrollera nätet och försök igen.'; }
    finally { btn.disabled = false; }
  });
}
const reports = { list: null, loading: false, error: '' };
async function loadReports() {
  reports.loading = true; reports.error = ''; render();
  try { reports.list = await cloud.openReports(); } catch { reports.error = 'Kunde inte hämta rapporterna.'; }
  reports.loading = false; render();
}
// Avisering vid ny felrapport: granskaren får en notis så fort en testare skickar något.
let reportUnsub = null;
async function syncReportWatch() {
  if (cloud.account.admin && !reviews.list && !reviews.loading && !reviews.error) loadReviews();
  if (cloud.account.admin && !reportUnsub) {
    reportUnsub = 'starting';
    try {
      reportUnsub = await cloud.watchReports((list) => {
        const seen = Number(localStorage.getItem('reports-seen') || 0);
        const fresh = list.filter((x) => x.at > seen);
        reports.list = list;
        if (fresh.length && seen) notifyReports(fresh);
        localStorage.setItem('reports-seen', String(Math.max(seen, ...list.map((x) => x.at), 1)));
        render();
      });
    } catch { reportUnsub = null; }
  } else if (!cloud.account.admin && typeof reportUnsub === 'function') { reportUnsub(); reportUnsub = null; }
}
async function notifyReports(fresh) {
  const x = fresh[0];
  const title = i18n.t(fresh.length > 1 ? `${fresh.length} nya synpunkter` : `Ny synpunkt${x.place ? ` från ${x.place}` : ''}`, true);
  const body = `${x.byName || i18n.t('Anonym', true)}: ${String(x.text).slice(0, 120)}`;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { (await navigator.serviceWorker?.ready)?.showNotification(title, { body, tag: 'platsguiden-report', icon: 'icons/storiway-192.png', badge: 'icons/storiway-192.png', data: { report: true } }); }
  catch { try { new Notification(title, { body }); } catch { /* ingen notis */ } }
}
const REPORT_VIEWS = { har: 'Här', historia: 'Historia', sevart: 'Sevärt', resa: 'Resa', fraga: 'Fråga', land: 'Upplev landet', spel: 'Spel & Berättelser', hemsida: 'Hemsidan' };
// Rubriken sparas på svenska: typen först och sedan det som rapporten gäller, t.ex. en titel som någon har skrivit.
function reportHead(x) {
  const kind = Object.values(REPORT_KINDS).find((k) => (x.what || '').startsWith(k)), rest = kind ? x.what.slice(kind.length).replace(/^: /, '') : x.what;
  const own = rest || (kind ? '' : x.place);
  return [kind && `<span>${kind}</span>`, own && `<span class="${/^(Tur|Intresse): /.test(own) ? '' : 'no-i18n'}">${esc(own)}</span>`].filter(Boolean).join(': ') || 'Allmänt';
}
// Vad den automatiska kontrollen kom fram till. Den är till för granskaren, den som skickade in rapporten ser den inte.
const VERDICTS = {
  fixed: '✅ Rapporten stämmer. Rättat automatiskt.', right: '⚠️ Rapporten stämmer, men är inte rättad.', solved: '✅ Källan säger som rapporten, och appen visar det nu.',
  both: 'ℹ️ Båda uppgifterna finns i källan, men de gäller olika områden.', wrong: '❌ Källan stöder inte rapporten.', app: '🛠 Gäller appen, inte fakta. Behöver läsas av en person.', unclear: '❔ Gick inte att kontrollera automatiskt.',
};
function verdictHtml(a) {
  if (!VERDICTS[a?.verdict]) return '';
  const num = (x) => `${esc(x.name)}: ${a.about === 'founded' ? esc(x.value) : fmtNum(x.value)}${x.year ? ` (${esc(x.year)})` : ''}`;
  const src = (a.sources || []).filter((s) => /^https:\/\//.test(s.url)).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}: ${esc(s.title)}</a>`).join(' · ');
  return `<div class="verdict"><p><b>${VERDICTS[a.verdict]}</b></p>${[a.shown, a.found].filter((x) => x?.value != null).map((x) => `<p class="meta no-i18n">${num(x)}</p>`).join('')}${a.quote ? `<p class="meta no-i18n">”${esc(a.quote)}”</p>` : ''}${src ? `<p class="meta no-i18n">${src}</p>` : ''}</div>`;
}
function reportsCard() {
  const r = reports.list;
  const notifyOn = 'Notification' in window && Notification.permission === 'granted';
  const d = (t) => new Date(t).toLocaleString(dateLang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `<div class="card" id="reports-card"><div class="card-head"><h2>Synpunkter och felrapporter</h2><button class="link inline" data-rep="load">${r ? 'Uppdatera' : 'Visa'}</button></div>
    ${reports.loading ? '<p class="meta">Hämtar…</p>' : ''}${reports.error ? `<p class="meta err">${esc(reports.error)}</p>` : ''}
    ${r ? (r.length ? shortList('rapporter', r.map((x) => `<div class="item nofold"><div class="item-main"><h3>${reportHead(x)}</h3><div class="meta">${x.byName ? `<span class="no-i18n">${esc(x.byName)}</span>` : '<span>anonym</span>'} · <span class="no-i18n">${d(x.at)}</span> · <span>${esc(REPORT_VIEWS[x.view] || x.view)}</span>${x.lat ? ` · <a href="${esc(mapsUrl(x.lat, x.lon))}" target="_blank" rel="noopener">plats</a>` : ''}</div><p class="no-i18n">${esc(x.text)}</p>${verdictHtml(x.auto)}</div>
      <div class="item-actions"><button class="link inline" data-rep="done" data-id="${esc(x.id)}">Klar</button></div></div>`), 5) : '<p class="meta">Inga nya rapporter.</p>') : '<p class="meta">Det testarna rapporterar hamnar här.</p>'}
    <p class="meta">${notifyOn ? '🔔 Du får en notis när en ny rapport kommer, så länge appen är öppen eller ligger i bakgrunden.' : '<button class="link inline" data-rep="notify">🔔 Få en notis vid nya rapporter</button>'}</p></div>`;
}

// ---------- Körläge: en avskalad skärm med några få stora knappar ----------
// Läget sparas i sessionStorage: det överlever en omladdning (t.ex. en uppdatering under körning), men när
// appen har stängts och öppnas på nytt visas startsidan.
const drive = { on: false, said: '', lock: null, scene: null, watch: null, at: null };
async function openDrive() {
  drive.on = true;
  used('f.korlage');
  sessionStorage.setItem('drive', '1');
  unlockSpeech();
  prepareMic();
  $('#drive').hidden = false;
  try { drive.lock = await navigator.wakeLock?.request('screen'); } catch { /* inte alla telefoner */ }
  if (guide.offer && !drive.scene) setScene({ ...guide.offer, offer: true });
  updateDrive();
  driveMap();
  watchDrive();
}
function closeDrive() {
  drive.on = false;
  watchDrive();
  near.run++; near.busy = '';
  closeScene();
  sessionStorage.removeItem('drive');
  $('#drive').hidden = true;
  if (!guide.on) { drive.lock?.release?.().catch(() => {}); }
  drive.lock = null;
  render();
}
function updateDrive() {
  if (!drive.on) return;
  const el = $('#drive');
  if (!el) return;
  $('#drive-place').textContent = state.settlement?.name || (state.lat ? 'Okänd plats' : 'Tryck på Berätta');
  if (near.busy) $('#drive-said').textContent = 'Letar…';
  else if (drive.scene) { if (!voice.rec) $('#drive-said').textContent = ''; } // namnet, bilden och kartan räcker
  else $('#drive-said').textContent = drive.said ? firstSentences(drive.said, 2) : 'Tryck på Berätta så läser jag upp om platsen. Starta reseguiden så säger jag till om sevärt på vägen.';
  const g = $('#drive-guide');
  g.classList.toggle('on', guide.on);
  g.setAttribute('aria-pressed', String(guide.on));
  g.querySelector('b').textContent = guide.on ? 'Reseguiden på' : 'Reseguiden av';
  g.querySelector('small').textContent = guide.on ? 'Tryck för att stänga av' : 'Säger till om sevärt';
  const go = $('#drive-go');
  go.hidden = !guide.offer;
  go.querySelector('small').textContent = guide.offer?.name || '';
  // Berätta och Tyst delar plats: samma knapp startar och stoppar rösten.
  $('#drive-quiet').hidden = $('#player').hidden;
  $('#drive-tell').hidden = !$('#player').hidden;
  renderNear();
  const mic = $('#drive-mic');
  if (mic) mic.hidden = !SR;
  updateScene();
  if (!smap.me && state.lat != null) driveMap(); // positionen kom efter att läget öppnades
}

// ---------- Körlägets bild och karta: visas medan appen berättar och försvinner sedan av sig själv ----------
const SCENE_ASK_MS = 15000; // tid att svara på "Vill du åka dit?" när rösten har tystnat (kortare än GUIDE_PAUSE_MS)
const SCENE_END_MS = 6000;  // utan fråga
const smap = { m: null, layer: null, me: null };
const scenePos = () => (guide.on && guide.at) || (drive.on && !state.manual && drive.at) || (state.lat != null ? { lat: state.lat, lon: state.lon } : null);
// sc: { name, lat, lon, wiki, offer, town, at }. Har platsen ingen säker bild visas reserven, om den finns och har en.
function setScene(sc, spare) {
  if (!drive.on || !sc) return;
  clearTimeout(drive.scene?.timer);
  drive.scene = sc;
  $('#dsc-photo').hidden = true;
  $('#drive').classList.add('has-scene');
  $('#drive-scene').hidden = false;
  $('#dsc-name').textContent = sc.name;
  updateScene();
  driveMap();
  scenePhoto(sc).then((src) => {
    if (drive.scene !== sc) return;
    if (src) { $('#dsc-img').src = src; $('#dsc-photo').hidden = false; sceneFit(); }
    else if (spare) scenePhoto(spare).then((s) => { if (s && drive.scene === sc) setScene(spare); });
  });
}
function closeScene() {
  clearTimeout(drive.scene?.timer);
  drive.scene = null;
  $('#drive-scene').hidden = $('#dsc-photo').hidden = true;
  $('#drive').classList.remove('has-scene');
  driveMap();
}
function updateScene() {
  const sc = drive.scene;
  if (!sc) return;
  const p = scenePos();
  $('#dsc-dist').textContent = sc.near ? sc.road : sc.lat != null && p ? fmtDist(distKm(p.lat, p.lon, sc.lat, sc.lon)) : '';
  $('#dsc-q').innerHTML = sc.near ? sc.info.map((x) => `<span>${esc(x)}</span>`).join(' · ') : !sc.offer ? '' : 'Vill du åka dit?';
  $('#dsc-more').innerHTML = sc.near ? `${icon('r')}<b>Nästa</b>` : `${ICON.speaker}<b>Berätta mer</b>`;
  $('#drive-scene').classList.toggle('asking', !!sc.offer);
  $('#dsc-more').disabled = sc.near ? near.end : !!guide.offer?.toldMore;
  $('#dsc-quiet').disabled = $('#player').hidden;
  sceneClock();
}
// Nedräkningen går bara när appen varken pratar, lyssnar eller hämtar mer text. Annars börjar den om.
function sceneClock() {
  const sc = drive.scene;
  if (!sc) return;
  const wait = isSpeaking() || !!voice.rec || !!voice.pending || !!sc.hold;
  if (wait) { clearTimeout(sc.timer); sc.timer = 0; }
  else if (!sc.timer) sc.timer = setTimeout(() => { if (drive.scene !== sc) return; if (sc.offer) hideOffer(); else { closeScene(); updateDrive(); } }, sc.offer ? SCENE_ASK_MS : SCENE_END_MS);
  const bar = $('#dsc-bar');
  bar.style.animationDuration = `${SCENE_ASK_MS}ms`;
  bar.classList.toggle('run', !wait && !!sc.offer);
}
// Bilden från platsens egen artikel, men bara om artikeln ligger där platsen ligger. Kartor, vapen och logotyper visas inte.
async function scenePhoto(sc) {
  const w = parseWikiUrl(sc.wiki), at = sc.at || sc;
  if (!w || at.lat == null) return '';
  try {
    const res = await wikiApi(w.lang, { action: 'query', titles: w.title, prop: 'pageimages|coordinates', piprop: 'thumbnail|name', pithumbsize: '960', redirects: '1' });
    const p = res.query?.pages?.[0], c = p?.coordinates?.[0];
    if (!p?.thumbnail || !c || distKm(at.lat, at.lon, c.lat, c.lon) > (sc.town ? 15 : 3)) return '';
    if (/\.(svg|gif)$|vapen|coat.of.arms|logo|karta|(^|[^a-z])map([^a-z]|$)|flag|locat/i.test(p.pageimage || '')) return '';
    const src = safeUrl(p.thumbnail.source);
    const img = new Image();
    img.src = src;
    await img.decode();
    return src;
  } catch { return ''; } // kartan räcker
}
// Kartan ligger bakom hela körläget. Den går inte att dra i: den som kör ska bara behöva titta.
const PIN = '<svg viewBox="0 0 32 42"><path d="M16 41S2 26 2 15.500a14 14 0 0 1 28 0C30 26 16 41 16 41z" fill="#f0a53a" stroke="#fff" stroke-width="3"/><circle cx="16" cy="15.500" r="5" fill="#fff"/></svg>';
async function driveMap() {
  if (!drive.on) return;
  const p = scenePos();
  if (!p && drive.scene?.lat == null) return;
  let L;
  try { L = await loadLeaflet(); } catch { return; } // bakgrunden räcker
  if (!drive.on) return;
  if (!smap.m) {
    smap.m = L.map($('#dsc-map'), { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, zoomAnimation: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(smap.m); // källan står i .dsc-credit
    smap.layer = L.layerGroup();
    window.addEventListener('resize', () => { if (drive.on) sceneFit(); });
  }
  sceneFit();
  if (!smap.m.hasLayer(smap.layer)) smap.layer.addTo(smap.m);
  smap.layer.clearLayers();
  const sc = drive.scene, now = scenePos();
  const mark = (at, className, html, size, anchor) => L.marker([at.lat, at.lon], { interactive: false, keyboard: false, icon: L.divIcon({ className, html, iconSize: size, iconAnchor: anchor }) }).addTo(smap.layer);
  smap.me = now ? mark(now, 'dsc-me', '', [26, 26], [13, 13]) : null;
  if (sc?.lat != null) mark(sc, 'dsc-pin', PIN, [44, 58], [22, 56]);
}
// Den del av kartan som syns mellan rubriken, bilden och panelen, i kartans egna pixlar.
function freeMap() {
  const all = $('#drive').getBoundingClientRect(), g = $('.dsc-gap').getBoundingClientRect();
  return { l: g.left - all.left, t: g.top - all.top, r: all.right - g.right, b: all.bottom - g.bottom, w: all.width, h: all.height };
}
function sceneFit() {
  const sc = drive.scene, p = scenePos();
  if (!smap.m) return;
  const pts = [sc?.lat != null && [sc.lat, sc.lon], p && [p.lat, p.lon]].filter(Boolean);
  if (!pts.length) return;
  smap.m.invalidateSize({ animate: false });
  const f = freeMap(), x = Math.min(44, (f.w - f.l - f.r) / 4), y = Math.min(60, (f.h - f.t - f.b) / 3);
  smap.m.fitBounds(pts, { paddingTopLeft: [f.l + x, f.t + y], paddingBottomRight: [f.r + x, f.b + y / 2], maxZoom: pts.length > 1 ? 16 : 14, animate: false });
}
// Bilen rör sig på kartan. Utsnittet ändras bara när bilen är på väg ut ur det, så att bilden är lugn.
function sceneMove() {
  const p = scenePos();
  if (!drive.on || !p) return;
  updateScene();
  if (!smap.me) return;
  smap.me.setLatLng([p.lat, p.lon]);
  const f = freeMap(), c = smap.m.latLngToContainerPoint([p.lat, p.lon]);
  if (c.x < f.l + 24 || c.x > f.w - f.r - 24 || c.y < f.t + 24 || c.y > f.h - f.b - 24) sceneFit();
}
// ---------- Närmaste restaurang, rastplats, affär ... i körläget ----------
// Knapparna och rösten ("närmaste restaurang") gör samma sak: letar i OpenStreetMap, räknar körtiden och föreslår ett
// ställe i taget med samma fråga som reseguiden. Under körning kommer det som ligger framför bilen först.
const near = { busy: '', run: 0, kind: '', list: [], i: 0, step: 0, seen: null, end: false, unsure: false, open: false };
const NEAR_TURN_S = 15; // närmare än så hinner man inte svänga av
// Medan körläget är öppet följs positionen även utan reseguiden, så att färdriktningen är känd när man frågar.
function watchDrive() {
  if (drive.watch != null) { navigator.geolocation.clearWatch(drive.watch); drive.watch = null; }
  if (!drive.on || !navigator.geolocation) { drive.at = null; return; }
  drive.watch = navigator.geolocation.watchPosition((p) => {
    drive.at = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() };
    if (guide.on) return; // reseguiden följer redan med
    noteSpeed(p.coords);
    noteTrack(drive.at.lat, drive.at.lon, drive.at.t);
    sceneMove();
  }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
function renderNear() {
  const row = $('#drive-near');
  const btn = (k) => `<button class="near-btn${near.busy === k ? ' on' : ''}" data-drive="near" data-near="${k}">${NEAR[k].svg || icon(NEAR[k].ic)}<b>${NEAR[k].label}</b></button>`;
  const html = NEAR_FIRST.map(btn).join('') + `<button class="near-btn more" data-drive="near-more" aria-expanded="${near.open}">${near.open ? LESS : icon('plus')}<b>${near.open ? 'Färre' : 'Mer'}</b></button>` + (near.open ? NEAR_MORE.map(btn).join('') : '');
  if (row.dataset.html !== html) { row.innerHTML = html; row.dataset.html = html; } // ritas inte om i onödan, då kan ett tryck gå förlorat
}
async function nearPos() {
  if (drive.at && Date.now() - drive.at.t < 15000) return drive.at;
  if (state.manual && onFoot()) return { lat: state.lat, lon: state.lon };
  try { return await getPosition(10000); } catch (e) { const p = scenePos(); if (p) return p; throw e; }
}
async function findNear(kind) {
  hideOffer();
  closeScene();
  stopSpeaking();
  Object.assign(near, { kind, list: [], i: 0, step: 0, seen: new Set(), end: false });
  speak('Ett ögonblick, jag letar.', 'Söker'); // direkt i trycket, det låser upp rösten på iPhone
  return searchNear();
}
function nextNear() {
  stopSpeaking();
  hideOffer();
  if (near.i + 1 < near.list.length) { near.i++; return nearSay(); }
  return searchNear();
}
// Letar vidare utåt tills något hittas. Fel och tomma svar sägs också, annars vet den som kör inte vad som hände.
async function searchNear() {
  const run = ++near.run, def = NEAR[near.kind], old = near.list.length;
  near.busy = near.kind;
  near.unsure = false;
  updateDrive();
  let problem = '';
  try {
    const here = await nearPos();
    while (near.step < def.km.length && near.list.length === old) {
      const found = await nearStep(def, here, def.km[near.step], near.step === def.km.length - 1);
      if (run !== near.run) return;
      near.step++;
      near.list.push(...found);
    }
  } catch (e) { problem = /HTTP|timeout|abort|Failed|fetch|network|JSON|svarar inte/i.test(`${e.name} ${e.message}`) ? 'Kartdatabasen svarar inte just nu. Försök igen om en liten stund.' : plainError(e); }
  if (run !== near.run) return;
  if (isSpeaking()) await waitFor(() => !isSpeaking() || run !== near.run, 4000);
  if (run !== near.run) return;
  near.busy = '';
  if (near.list.length > old) { near.i = old; return nearSay(); }
  if (near.unsure) problem ||= 'Kartdatabasen svarar inte just nu. Försök igen om en liten stund.';
  if (!problem) near.end = true;
  updateDrive();
  const text = problem || (old ? 'Det var alla jag hittade.' : `Jag hittade inget inom ${def.km[def.km.length - 1]} kilometer.`);
  drive.said = text;
  speak(text, 'Närmaste');
  updateDrive();
}
// Ett steg i sökningen. Det som ligger bakom bilen tas bara med i det sista steget, och kommer då sist.
async function nearStep(def, here, km, last) {
  const lane = laneAt(here.lat, here.lon);
  // Under körning flyttas cirkeln framåt, så att den räcker längre åt rätt håll.
  const b = lane && guide.dir.brg * Math.PI / 180, fwd = lane && !last ? km * 0.7 : 0;
  const c = { lat: here.lat + fwd / 111.2 * Math.cos(b), lon: here.lon + fwd / (111.2 * Math.cos(here.lat * Math.PI / 180)) * Math.sin(b) };
  const on = lane?.sec != null && trip.route;
  const seen = near.seen, list = [];
  for (const el of await nearFetch(def, c, km)) {
    const t = el.tags || {}, lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    if (lat == null || /^(private|no)$/.test(t.access || '') || t.disused === 'yes') continue;
    const x = { name: t.name || t.brand || t.operator || def.kind, kind: t.amenity === 'fast_food' ? 'Snabbmat' : def.kind, lat, lon, hours: def.hours ? t.opening_hours || '' : '', known: !!def.hours, d: distKm(here.lat, here.lon, lat, lon) };
    if (on) { const n = nearestOnRoute(trip.route, lat, lon); if (n.d < 3) x.sec = n.sec; }
    x.behind = !!lane && lane.lead(x) < NEAR_TURN_S;
    if (x.behind && !last) continue;
    list.push(x);
  }
  list.sort((a, z) => a.behind - z.behind || a.d - z.d);
  const pick = [];
  for (const x of list) {
    if (pick.length >= 12) break;
    // Samma ställe kan vara ritat flera gånger, till exempel en laddplats med en punkt per stolpe.
    const k = `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
    if (seen.has(k) || [...near.list, ...pick].some((p) => p.name === x.name && distKm(p.lat, p.lon, x.lat, x.lon) < 0.15)) continue;
    pick.push(x);
  }
  await nearTimes(here, lane && guide.dir.brg, pick);
  const now = Date.now();
  for (const x of pick) { seen.add(`${x.lat.toFixed(5)},${x.lon.toFixed(5)}`); x.state = openAt(x.hours, new Date(now + x.min * 60000)); }
  // Det som är stängt när man kommer fram hamnar efter det som är öppet.
  const shut = (x) => x.state?.open === false;
  return pick.filter((x) => x.min < Infinity).sort((a, z) => a.behind - z.behind || shut(a) - shut(z) || a.min - z.min);
}
async function nearFetch(def, c, km) {
  const at = `(around:${Math.round(km * 1000)},${c.lat.toFixed(3)},${c.lon.toFixed(3)})`;
  const main = overpass(`[out:json][timeout:20];(${def.q.map((f) => `nwr${at}${f};`).join('')});out tags center 1500;`, 12000, 1).then((r) => r.elements || []);
  // Svarar kartservrarna långsamt frågas Nominatim också. Den har färre ställen, så är det tomt letar appen vidare
  // längre bort, och hittas inget alls sägs det att kartan inte svarar.
  const spare = async () => {
    const dy = km / 111.2, dx = dy / Math.cos(c.lat * Math.PI / 180);
    const r = await nominatim(`search?format=jsonv2&${def.osm}&viewbox=${c.lon - dx},${c.lat + dy},${c.lon + dx},${c.lat - dy}&bounded=1&limit=40&extratags=1`);
    if (!r.length) return Promise.race([main, waitMs(6000).then(() => { throw new Error('HTTP 504'); })]).catch(() => { near.unsure = true; return []; });
    return r.map((x) => ({ lat: Number(x.lat), lon: Number(x.lon), tags: { ...(x.extratags || {}), name: x.name, amenity: x.type } }));
  };
  let done = false;
  main.then(() => { done = true; }, () => {});
  await Promise.race([main.catch(() => {}), waitMs(7000)]);
  return done ? main : Promise.any([main, spare()]).catch(() => { throw new Error('HTTP 504'); });
}
// Körtid och körsträcka till varje ställe. Färdriktningen skickas med, så att en rastplats på andra sidan motorvägen
// får den tid det tar att vända. Svarar inte vägtjänsten används avståndet.
async function nearTimes(here, brg, list) {
  for (const x of list) { x.road = x.d * 1.3; x.min = Math.max(1, Math.round(x.road * (x.d > 10 ? 0.9 : 1.5))); }
  if (!list.length) return;
  const path = [here, ...list].map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/table/v1/driving/${path}?sources=0&annotations=duration,distance`;
  const get = (u) => getJSON(u, {}, 5000);
  let r = null;
  try { r = await (brg == null ? get(url) : get(`${url}&bearings=${Math.round(brg) % 360},60${';'.repeat(list.length)}`).catch(() => get(url))); } catch { return; }
  list.forEach((x, i) => {
    const s = r.durations?.[0]?.[i + 1], m = r.distances?.[0]?.[i + 1];
    if (s == null) { x.min = Infinity; return; } // ingen bilväg dit, till exempel en ö
    x.min = Math.max(1, Math.round(s / 60));
    if (m != null) x.road = Math.max(m / 1000, x.d);
  });
}
function nearSay() {
  const x = near.list[near.i], st = x.state;
  const moving = !!laneAt(x.lat, x.lon);
  const lead = x.behind ? 'Närmast, men bakom dig: ' : near.i ? 'Nästa: ' : moving ? 'Närmast framför dig: ' : 'Närmast: ';
  const open = !st ? '' : !st.open ? 'Enligt kartan stängt när du kommer fram. ' : st.until ? `Enligt kartan öppet till ${st.until}. ` : 'Enligt kartan öppet dygnet runt. ';
  const dist = fmtDist(x.road).replace(' km', ' kilometer').replace(' m', ' meter');
  near.end = near.i + 1 >= near.list.length && near.step >= NEAR[near.kind].km.length;
  const info = [x.kind, ...(!x.known ? [] : [!st ? 'Öppettider saknas' : !st.open ? 'Stängt' : st.until ? `Öppet till ${st.until}` : 'Öppet dygnet runt'])];
  const listen = voiceReplyOn();
  showOffer({ name: x.name === x.kind ? i18n.t(x.kind, true) : x.name, lat: x.lat, lon: x.lon, kind: x.kind, wiki: '', near: true, ahead: moving && !x.behind, road: `${fmtMin(x.min)} · ${fmtDist(x.road)}`, info });
  const ask = !listen ? 'Vill du åka dit? Tryck på Åk dit.' : near.end ? 'Säg ja eller nej. Vill du åka dit?' : 'Säg ja, nej eller nästa. Vill du åka dit?';
  const what = x.name === x.kind ? x.name : `${x.name}, ${x.kind.toLowerCase()}`;
  speak(`${lead}${what}, om ungefär ${spokenMin(x.min)}, ${dist} härifrån. ${open}${ask}`, 'Närmaste');
  if (listen) voice.pending = 'offer';
  updateDrive();
}
// "Berätta": det som ligger närmast visas om det har en säker bild, annars orten.
function hereScene() {
  if (!drive.on || state.lat == null) return;
  const x = closest();
  const near = x && { name: x.name || x.title, lat: x.lat, lon: x.lon, wiki: x.wiki || (x.title ? x.url : '') };
  const town = state.settlement?.name && { name: state.settlement.name, wiki: state.cityArticle?.url || '', town: true, at: { lat: state.lat, lon: state.lon } };
  if (near || town) setScene(near || town, near ? town : null);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-drive]');
  if (!b) return;
  const a = b.dataset.drive;
  if (a === 'open') openDrive();
  else if (a === 'close') closeDrive();
  else if (a === 'tell') { stopSpeaking(); whereAmI(); }
  else if (a === 'guide') toggleGuide().then(updateDrive);
  else if (a === 'go') goOffer();
  else if (a === 'more') { if (guide.offer) tellMore(guide.offer); }
  else if (a === 'no') { tasteFeedback(guide.offer, -1); hideOffer(); stopSpeaking(); }
  else if (a === 'near') findNear(b.dataset.near);
  else if (a === 'near-more') { near.open = !near.open; renderNear(); sceneFit(); }
  else if (a === 'quiet') { near.run++; near.busy = ''; stopSpeaking(); if (drive.scene && !drive.scene.offer) closeScene(); updateDrive(); }
  else if (a === 'mic') { if (voice.rec) voice.rec.stop(); else { stopSpeaking(); listenCommand('free'); } }
});

// ---------- Rendering ----------

function setStatus(t) { state.status = t; const el = $('#status'); if (el) { el.textContent = t; el.hidden = !t; } }

const listenBtn = (text, label = 'Lyssna') => text ? `<button class="listen" data-speak="${esc(text)}" data-label="${esc(label)}">${ICON.speaker}${esc(label)}</button>` : '';
const heading = (title, ic) => (ic ? `<h2 class="h-ic">${icon(ic)}<span>${title}</span></h2>` : `<h2>${title}</h2>`);
const card = (title, body, ic) => `<div class="card">${title ? heading(esc(title), ic) : ''}${body}</div>`;
const skeleton = (title) => card(title, '<div class="skeleton"></div><div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:60%"></div>');
const paragraphs = (t, max = 8) => t.split(/\n+/).filter((p) => p.trim().length > 30).slice(0, max).map((p) => `<p>${esc(p)}</p>`).join('');
const sourceLink = (ca) => ca ? `<p class="meta"><a href="${esc(readUrl(ca.url))}" target="_blank" rel="noopener">Läs mer på Wikipedia</a></p>` : '';

function mapsUrl(lat, lon) {
  const mode = state.lat != null && distKm(state.lat, state.lon, lat, lon) < 2 ? 'walking' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=${mode}`;
}

function sightItem(s) {
  const title = s.wiki ? `<a href="${esc(readUrl(s.wiki))}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name);
  const go = s.lat != null ? `<a class="go" href="${esc(mapsUrl(s.lat, s.lon))}" target="_blank" rel="noopener" aria-label="Vägbeskrivning till ${esc(s.name)} i Google Maps">Hitta hit</a>` : '';
  const more = s.wiki || s.osm || (s.desc && s.desc.length > 40) ? moreBtn(s) : '';
  return `<div class="item has-more">${s.thumb ? `<img src="${esc(s.thumb)}" alt="" loading="lazy">` : tile(kindIcon(s.kind, s.name))}<div class="item-main"><h3 class="no-i18n">${title}</h3><div class="meta"><span class="badge${places.unproven(s) ? ' unproven' : ''}">${esc(s.kind)}</span>${s.dist != null ? fmtDist(s.dist) : ''}${s.hours ? ` · Öppet ${esc(svHours(s.hours))}` : ''}${s.wiki && /^https:\/\/en\./.test(s.wiki) && state.lang !== 'en' ? ' · artikeln finns bara på engelska' : ''}${descNote(s)}</div>${(s.raw ?? s.desc) || s.src?.url ? `<p>${esc((s.raw ?? s.desc) || firstSentences(s.intro, 3))}${s.src?.url && !s.desc ? ` (${esc(s.src.title)}, Wikipedia)` : ''}</p>` : ''}${s.own && s.src === 'public' ? places.sourcesHtml(s) : ''}<div class="more-box" hidden></div></div><div class="item-actions">${more}${go}${ticketBtn(s, 'sevart')}</div>${s.own ? '' : favBtn(s)}</div>`;
}

function articleItem(p) {
  const go = p.lat != null ? `<a class="go" href="${esc(mapsUrl(p.lat, p.lon))}" target="_blank" rel="noopener" aria-label="Vägbeskrivning till ${esc(p.title)} i Google Maps">Hitta hit</a>` : '';
  return `<div class="item has-more">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy">` : tile(kindIcon(p.description, p.title))}<div class="item-main">
    <h3 class="no-i18n"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a></h3>
    <div class="meta">${p.description ? esc(p.description) + ' · ' : ''}${p.dist != null ? fmtDist(p.dist) : ''}${foreignNote(p)}</div>
    <p>${esc(firstSentences(p.extract, 2))}</p><div class="more-box" hidden></div></div><div class="item-actions">${moreBtn(p)}${go}</div>${favBtn({ ...p, name: p.title })}</div>`;
}

function factsHtml() {
  const e = state.cityEntity;
  if (!e) return '';
  const f = [];
  if (e.population) f.push([fmtNum(e.population.value), `invånare${e.population.year ? ' (' + e.population.year + ')' : ''}`]);
  if (e.areaKm2) f.push([`${fmtNum(Math.round(e.areaKm2 * 10) / 10)} km²`, 'yta']);
  if (e.founded) f.push([/^\d{4}-\d\d-\d\d$/.test(e.founded) ? e.founded.slice(0, 4) : e.founded, state.settlement?.type === 'kommun' || e.municipality ? 'blev kommun' : 'grundad']);
  if (e.elevation != null) f.push([`${e.elevation} m`, 'över havet']);
  return f.length ? `<div class="facts">${f.map(([b, s]) => `<div class="fact"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>` : '';
}

function renderHome() {
  return `<div id="home-resume">${resumeCards()}</div><section class="hero">
      <div id="home-hero">${renderHeroInfo()}</div>
      <div class="where-wrap">
        <button id="btn-where" class="where" aria-label="Var är jag? Läs upp om platsen">${ICON.pin}<span class="label">Var är jag?</span></button>
      </div>
      <p id="status" class="status" ${state.status ? '' : 'hidden'}>${esc(state.status || '')}</p>
      <div id="guide-wrap">${guideToggle()}</div>
    </section>
    <div id="home-dyn">${renderHomeContent()}</div>`;
}

function guideToggle() {
  return `<button class="drive-open" data-drive="open" aria-label="Öppna körläget">${icon('car')}<span>Körläge</span></button><button class="guide-toggle ${guide.on ? 'on' : ''}" data-guide="1" aria-pressed="${guide.on}"><span class="led"></span>${guide.on ? 'Reseguiden är på · tryck för att stänga av' : 'Starta reseguiden – säger till om sevärt på vägen'}</button>`;
}

function renderHeroInfo() {
  const s = state.settlement;
  if (!state.lat) return `<p class="eyebrow">Välkommen</p><h1>Var är du?</h1><p class="belongs">Tryck på knappen så berättar jag om platsen du är på.</p><button type="button" class="hero-find" data-find="1">${icon('search')}<span>Sök plats</span></button>`;
  const near = state.manual ? '' : '<p class="eyebrow">Du är nära</p>';
  if (!state.place && state.loading) return `${near}<h1>…</h1><p class="belongs">Tar reda på var du är.</p>`;
  const newReports = cloud.account.admin && reports.list?.length ? `<button type="button" class="hero-report" data-goto-reports="1">💬 ${reports.list.length} ${reports.list.length === 1 ? 'ny synpunkt' : 'nya synpunkter'}</button>` : '';
  return `${newReports}${near}<h1>${esc(s?.name || 'Okänd plats')}</h1><p class="belongs">${esc(state.place ? belongsSentence() : '')}</p>${factsHtml()}${state.manual ? `<button type="button" class="hero-find" data-find="me">${icon('pin')}<span>Använd min position igen</span></button>` : ''}${state.place ? '<button type="button" class="hero-report" data-report="place">Något fel här? Rapportera</button>' : ''}`;
}

// Det man är mitt i ligger överst på startsidan, så att man ser att det finns kvar.
const resumeCards = () => tours.resumeCard() + parkedCard();
function renderHomeContent() {
  let html = '';
  if (!state.lat) return countCard() + tours.homeCard() + renderMine() + feedbackCard();
  // Nycklar när de behövs: tips om mänsklig röst först när man har använt uppläsningen några gånger.
  if (!cloudEnabled() && Number(localStorage.getItem('reads') || 0) >= 2 && !localStorage.getItem('hint-voice-off')) {
    html += `<div class="card hint"><h2>Vill du ha en mer mänsklig röst?</h2><p>Telefonens röst kan låta robotaktig. Med en egen gratis Google-nyckel läser appen upp med en naturlig röst. Det tar ungefär 10 minuter att ordna, enklast på en dator.</p>
      <div class="trip-buttons"><button type="button" class="primary small" data-hint="voice">Visa hur</button><button type="button" class="link inline" data-hint="off">Inte nu</button></div></div>`;
  }
  const spot = closest(), here = spot?.name ? spot : nearbyList()[0];
  if (here && here.dist != null && here.dist < 1) html += card('Precis här', here.name ? sightItem(here) : articleItem(here), 'pin');
  html += countCard();
  html += tours.hereCard();
  const ca = state.cityArticle;
  if (ca) html += card(`Om ${ca.title}`, `${ca.intro ? `<p>${esc(firstSentences(ca.intro, 4))}</p>` : ''}${sourceLink(ca)}${foreignArticle(ca) ? `<p class="meta">${foreignArticle(ca)}</p>` : ''}`, 'book');
  else if (state.loading) html += skeleton('Om platsen');
  html += tours.homeCard();
  html += landCard();
  html += bookingsCard();
  html += happeningsCard(3);
  const ff = funFact();
  if (ff) html += card('Visste du?', `<p>${esc(ff.s)}</p><p class="meta"><span>Ur</span> <a href="${esc(ff.p.url)}" target="_blank" rel="noopener">${esc(ff.p.title)}</a>${ff.p.dist != null ? ` · <span>${fmtDist(ff.p.dist)} bort</span>` : ''}</p>`, 'bulb');
  const sights = sightsForView().filter((x) => x !== here && x.name !== here?.name);
  if (sights.length) html += card('Nära dig', sights.slice(0, 3).map(sightItem).join('') + `<button class="link" data-view="sevart">Visa alla sevärdheter</button>`, 'eye');
  return html + renderMine() + feedbackCard();
}
// Frågan om att räknas (rakna.js). Båda svaren är lika lätta att välja, och utan svar räknas bara öppningen.
const countCard = () => (countAnswer() || !localStorage.getItem('welcomed') ? '' : `<div class="card"><h2>Får vi se hur Storiway används?</h2><p>Säger du ja räknar vi dig, hur länge du använder appen, vad du använder i den och om något går fel. Telefonen sparar när du senast räknades. Vi får bara veta antal, aldrig vem du är, din position eller vad du skriver.</p>
  <div class="yes-no"><button type="button" class="pick" data-count="ja">Ja, det går bra</button><button type="button" class="pick" data-count="nej">Nej tack</button></div></div>`);
const feedbackCard = () => card('Saknar du något?', '<p>Berätta vad du saknar eller vad som kan bli bättre. Du behöver inget konto.</p><button type="button" class="primary small" data-report="general">Tyck till</button>', 'msg');

// Namn på s, x och z får inget extra s på svenska (Västerås historia). Övriga språk känner igen mönstret med s.
const historyTitle = (t) => `${t}${state.lang === 'sv' && /[sxz]$/i.test(t) ? '' : 's'} historia`;
const eventIcon = (e) => { const k = kindIcon(`${e.label} ${e.desc}`); return ['shield', 'ship', 'church', 'castle'].includes(k) ? k : 'clock'; };
function renderHistory() {
  if (!state.lat) return emptyState();
  let html = `<div class="view-head"><div><p class="eyebrow">${esc(state.settlement?.name || '')}</p><h1>Historia</h1></div>${listenBtn(historyNarration(), 'Läs upp allt')}</div>${lead('Vad som har hänt på platsen och i trakten. Tryck på en rad för att läsa eller höra mer.')}`;
  const sec = findSection(HISTORY_HEADS);
  if (sec) html += card(historyTitle(state.cityArticle.title), shortText('historia', paragraphs(sec.text, 10).split(/(?<=<\/p>)/)) + sourceLink(state.cityArticle) + (foreignArticle(state.cityArticle) ? `<p class="meta">${foreignArticle(state.cityArticle)}</p>` : ''), 'book');
  else if (state.loading) html += skeleton('Historia');
  if (state.events === undefined) html += skeleton('Historiska händelser');
  else if (state.events?.length) {
    html += card('Händelser i närheten', shortList('handelser', state.events.slice().sort((a, b) => a.dist - b.dist).map((e) => `<div class="item has-more">${tile(eventIcon(e))}<div class="item-main">
      <h3>${e.date ? `<span class="badge">${esc(fmtEventDate(e.date))}</span>` : ''}<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.label)}</a></h3>
      <div class="meta">${esc(e.desc)}${e.desc ? ' · ' : ''}${fmtDist(e.dist)} bort${e.translated ? ' · översatt' : foreignNote(e)}</div><div class="more-box" hidden></div></div><div class="item-actions">${moreBtn(e)}</div></div>`)), 'clock');
  } else if (state.eventsFailed) html += retryCard();
  const hist = historicPlaces();
  if (!sec && !state.loading && state.events && !state.events.length && !hist.length && !state.oldPhotos?.length) html += card('', '<p>Jag hittade ingen historik om den här platsen.</p>');
  html += oldPhotosCard();
  if (hist.length) html += card('Historiska platser', shortList('historiska', hist.map(articleItem), 5), 'museum');
  return html;
}

// ---------- Då och nu: gamla fotografier från Wikimedia Commons (fritt licensierade) ----------
// Bara bilder med koordinater, ett årtal före 1970 och en text som hör till orten. Visas med fotograf och licens, som villkoren kräver.
const stripHtml = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// Kartpositionen på Commons räcker inte: den är ibland fel, eller visar museet som äger bilden. Därför måste titeln, texten
// eller kategorierna också nämna en ort härifrån. Porträtt visar en person och ingen plats, så de tas inte med.
const photoWords = (t) => ` ${String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
const VAGUE_PLACE = /^(centrum|center|centre|city|zentrum|centro|downtown|norr|soder|oster|vaster|north|south|east|west)$/;
const PORTRAIT = /\b(portratt\p{L}*|portraits?|portraet|retratos?|(18|19|20)\d\d (births|deaths)|living people)\b/u;
const COLLECTION = /^\s*(collections? |images? from |images? by |photographs? by |files? from |media (from|contributed|donated)|uploaded )|\b(museum|museet|archives?|library) (collections?|images)\b/i;
const HOLDER = '(?: \\p{L}+)? (?:\\p{L}*museums?|\\p{L}*museets?|\\p{L}*arkivs?|archives?|library|\\p{L}*bibliotek\\p{L}*)(?= )';
function localPlaceNames() {
  const a = state.place?.address || {};
  const raw = [a.city, a.town, a.village, a.hamlet, a.suburb, a.quarter, a.city_district, a.borough, a.municipality, a.county, a.road,
    state.settlement?.name, ...(state.settlement?.names || []), ...(state.nearestTowns || []).filter((t) => t.dist < 8).map((t) => t.name)];
  const names = new Set();
  for (const n of raw) {
    const full = photoWords(n).trim();
    const short = full.replace(/ (kommun|stad|lan|municipality|county|district)$/, '');
    for (const x of [full, short, short !== full ? short.replace(/s$/, '') : '']) if (x.length > 1 && !VAGUE_PLACE.test(x)) names.add(x);
  }
  return [...names];
}
function photoIsLocal({ title, desc, categories }, names) {
  const cats = String(categories || '').split('|').filter((c) => !COLLECTION.test(c));
  const text = [title, desc, ...cats].map(photoWords).join('|');
  if (PORTRAIT.test(text)) return false;
  return names.some((n) => {
    // Kinesiska, japanska och thailändska skrivs utan mellanslag mellan orden.
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(n)) return text.includes(n);
    // "Göteborgs museums samlingar" säger vem som äger bilden, inte var den är tagen.
    return new RegExp(` ${n}s?(?= )(?!${HOLDER})`, 'u').test(text);
  });
}
// Platsen kan ha sparats innan bilderna hann hämtas. Då hämtas de när man kommer tillbaka, och den sparade platsen fylls på.
function loadPhotosFor(lat, lon) {
  const run = placeRun;
  loadOldPhotos().catch(() => { if (run === placeRun) state.oldPhotos = []; }).finally(() => { if (run !== placeRun) return; if (state.oldPhotos?.length && !state.loading) saveSnap(lat, lon); render(); });
}
async function loadOldPhotos() {
  state.oldPhotos = null;
  const lat = state.lat, lon = state.lon, run = placeRun;
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'geosearch', ggscoord: `${lat}|${lon}`, ggsradius: '5000', ggslimit: '200', ggsnamespace: '6',
    prop: 'imageinfo|coordinates', iiprop: 'url|extmetadata', iiurlwidth: '640', iiextmetadatalanguage: state.lang, iiextmetadatafilter: 'DateTimeOriginal|LicenseShortName|Artist|ImageDescription|ObjectName|Categories' });
  // Grannorterna hämtas samtidigt och behövs för att känna igen bilderna. Vänta på dem en stund, men inte hur länge som helst.
  const [res] = await Promise.all([getJSON(`https://commons.wikimedia.org/w/api.php?${q}`), Promise.race([state.sightsPromise, new Promise((ok) => { setTimeout(ok, 8000); })])]);
  if (run !== placeRun) return;
  const names = localPlaceNames();
  const yearOf = (t) => { const m = String(t || '').match(/\b(18[4-9]\d|19[0-6]\d)\b/); return m ? Number(m[1]) : null; };
  const out = [];
  for (const pg of res.query?.pages || []) {
    const ii = pg.imageinfo?.[0];
    const md = ii?.extmetadata || {};
    if (!ii?.thumburl || !/\.(jpe?g|png|tiff?)$/i.test(pg.title)) continue;
    const dateTxt = stripHtml(md.DateTimeOriginal?.value);
    const year = yearOf(dateTxt) || (!dateTxt ? yearOf(pg.title) || yearOf(stripHtml(md.ImageDescription?.value)) : null);
    if (!year || !stripHtml(md.LicenseShortName?.value)) continue; // utan licens visas bilden inte
    if (!photoIsLocal({ title: `${pg.title.replace(/^File:|\.\w+$/g, '')} ${stripHtml(md.ObjectName?.value)}`, desc: stripHtml(md.ImageDescription?.value), categories: stripHtml(md.Categories?.value) }, names)) continue;
    const c = pg.coordinates?.[0];
    out.push({
      title: stripHtml(md.ObjectName?.value) || pg.title.replace(/^File:|\.\w+$/g, '').replace(/_/g, ' '),
      desc: stripHtml(md.ImageDescription?.value).slice(0, 300), year, thumb: ii.thumburl, page: ii.descriptionurl,
      artist: stripHtml(md.Artist?.value).slice(0, 80), license: stripHtml(md.LicenseShortName?.value),
      lat: c?.lat ?? lat, lon: c?.lon ?? lon, dist: c ? distKm(lat, lon, c.lat, c.lon) : null,
    });
  }
  const list = out.sort((a, b) => (a.dist ?? 9) - (b.dist ?? 9)).slice(0, 12);
  // Bildtexter på svenska visas bara på svenska, eller när de kan översättas.
  if (state.lang !== 'sv') {
    const sv = list.filter((x) => i18n.looksSwedish(x.desc));
    sv.forEach((x) => { x.descSv = x.desc; x.desc = ''; });
    await fromSwedish(sv);
    if (run !== placeRun) return;
  }
  state.oldPhotos = list;
}
const streetViewUrl = (lat, lon) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(5)},${lon.toFixed(5)}`;
function oldPhotosCard() {
  const list = state.oldPhotos;
  if (list === null && state.lat) return skeleton('Då och nu');
  if (!list?.length) return '';
  return card('Då och nu', `<p class="meta">Gamla fotografier från trakten. Tryck på en bild för att se hur platsen ser ut i dag.</p>
    <div class="then-strip">${list.map((x, i) => `<button type="button" class="then-item" data-then="${i}"><img src="${esc(x.thumb)}" alt="" loading="lazy"><span>${x.year}</span></button>`).join('')}</div>
    <div id="then-view"></div>`, 'img');
}
function showThen(i) {
  const x = state.oldPhotos?.[i];
  const el = $('#then-view');
  if (!x || !el) return;
  el.innerHTML = `<figure class="then-big"><img src="${esc(x.thumb)}" alt="${esc(x.title)}"><figcaption><b class="no-i18n">${esc(x.title)}</b> · ${x.year}${x.dist != null ? ` · ${fmtDist(x.dist)} bort` : ''}
    ${x.desc && x.desc !== x.title ? `<br>${esc(x.desc.slice(0, 200))}` : ''}<br><span class="meta">Foto: ${esc(x.artist || 'okänd')} · ${esc(x.license || 'fri licens')} · <a href="${esc(safeUrl(x.page))}" target="_blank" rel="noopener">Wikimedia Commons</a></span></figcaption></figure>
    <div class="trip-buttons"><a class="primary small" href="${esc(streetViewUrl(x.lat, x.lon))}" target="_blank" rel="noopener">Se platsen i dag</a>
    <button type="button" class="link inline" data-speak="${esc(`Ett fotografi från år ${x.year}: ${x.title}. ${x.desc && x.desc !== x.title ? x.desc.slice(0, 200) : ''}`)}" data-label="Då och nu">Läs upp</button></div>`;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderSights() {
  if (!state.lat) return emptyState();
  const list = sightsForView();
  let html = `<div class="view-head"><div><p class="eyebrow">I närheten</p><h1>Sevärt</h1></div>${list.length ? listenBtn(sightsNarration(), 'Läs upp allt') : ''}</div>${lead('Det som är värt att se i närheten, det närmaste först. Tryck på en rad för att läsa eller höra mer.')}`;
  html += '<div class="map-slot" data-map="sevart"></div>';
  if (list.length) {
    const note = state.sights.length || !state.sightsFailed ? '' : '<p class="meta">Kartdatabasen svarade inte just nu, så listan bygger på Wikipedia.</p>';
    html += card('', note + shortList('sevart', list.map(sightItem)));
  } else if (state.loading || state.sightsBusy) html += skeleton('Sevärdheter');
  else if (state.sightsFailed) html += retryCard();
  else html += card('', '<p>Inga sevärdheter hittades i närheten.</p>');
  const more = nearbyList().filter((p) => !list.some((s) => s.name === p.title));
  const enNote = more.some((p) => p.foreign) ? `<p class="meta">Jag hittade inte allt på ${state.lang === 'sv' ? 'svenska' : 'ditt språk'}. Det som bara finns på engelska Wikipedia är märkt.</p>` : '';
  if (more.length) html += card('Mer i närheten', enNote + shortList('artiklar', more.map(articleItem), 5), 'search');
  html += toursCard();
  if (state.nearestTowns.length) {
    html += card('Orter runt omkring', shortList('orter', state.nearestTowns.slice(0, 10).map((t) => `<div class="item">${tile('town')}<div class="item-main"><h3 class="no-i18n">${esc(t.name)}</h3><div class="meta">${t.type === 'city' ? 'Stad' : 'Ort'}${fmtDist(t.dist) ? ` · ${fmtDist(t.dist)}` : ''}${t.population ? ' · ' + esc(fmtNum(t.population)) + ' invånare' : ''}</div></div></div>`), 3), 'town');
  }
  return html;
}

function renderAsk() {
  const ex = ['Hur många bor här?', 'Vilken kommun hör jag till?', 'Vad har hänt här?', 'När grundades staden?', 'Vad finns att se?'];
  return `<div class="view-head"><div><p class="eyebrow">Fråga om platsen</p><h1>Vad undrar du?</h1></div></div>${lead('Skriv eller säg din fråga, så svarar jag utifrån det jag vet om platsen.')}
    <form id="ask-form" class="ask" autocomplete="off">
      <input id="ask-input" type="text" enterkeyhint="send" placeholder="Fråga något om platsen…" aria-label="Din fråga">
      <button type="button" id="btn-mic" class="mic" aria-label="Fråga med rösten">${ICON.mic}</button>
      <button type="submit" class="send" aria-label="Skicka">${ICON.send}</button>
    </form>
    <div class="suggest">${ex.map((q) => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div id="answer"></div>
    <div class="card look-card">${heading('Vad är det där?', 'eye')}
      <p class="meta">${canAI() ? 'Fota en byggnad eller utsikt, så berättar appen vad det är. Eller peka med telefonen.' : 'Peka telefonen mot det du ser, så gissar appen vad det är utifrån riktningen. Med en AI-nyckel kan du också fota.'}</p>
      <div class="look-btns"><button class="primary" data-look="point">${icon('target')}<span>Peka</span></button>${canAI() ? `<label class="primary look-photo">${icon('cam')}<span>Fota</span><input id="look-file" type="file" accept="image/*" capture="environment" hidden></label>` : ''}</div>
      <div id="look-out"></div></div>
    <div id="quiz">${renderQuiz()}</div>`;
}

// ---------- "Vad är det där?": riktning (kompass) och, med AI-nyckel, foto ----------
function bearing(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r);
  const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function lookCandidates(maxKm = 4) {
  if (state.lat == null) return [];
  const out = [], seen = new Set();
  const add = (name, lat, lon, kind, about, wiki) => {
    if (!name || lat == null || lon == null || seen.has(name)) return;
    const d = distKm(state.lat, state.lon, lat, lon);
    if (d > maxKm || d < 0.02) return;
    seen.add(name);
    out.push({ name, lat, lon, kind: kind || '', about: about || '', wiki, d, b: bearing(state.lat, state.lon, lat, lon) });
  };
  (state.sights || []).forEach((x) => add(x.name, x.lat, x.lon, x.kind, x.desc, x.wiki));
  (state.nearby || []).forEach((x) => add(x.title, x.lat, x.lon, x.description, x.extract, x.url));
  allOwn().forEach((x) => add(x.name, x.lat, x.lon, x.kind, x.desc));
  return out;
}
const compassWord = (b) => ['norr', 'nordost', 'öster', 'sydost', 'söder', 'sydväst', 'väster', 'nordväst'][Math.round(b / 45) % 8];
async function readHeading() {
  if (typeof DeviceOrientationEvent === 'undefined') throw new Error('nocompass');
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    // iPhone kräver ett ja; nyare Chrome har samma funktion men svarar ibland utan att fråga. Lyssna ändå.
    await DeviceOrientationEvent.requestPermission().catch(() => 'denied');
  }
  return new Promise((resolve, reject) => {
    const vals = [];
    const on = (e) => {
      const h = e.webkitCompassHeading != null ? e.webkitCompassHeading : (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null);
      if (h != null) vals.push(h);
      if (vals.length >= 5) finish();
    };
    const finish = () => {
      window.removeEventListener('deviceorientationabsolute', on); window.removeEventListener('deviceorientation', on); clearTimeout(t);
      if (!vals.length) return reject(new Error('nocompass'));
      const x = vals.reduce((a, h) => a + Math.cos(h * Math.PI / 180), 0), y = vals.reduce((a, h) => a + Math.sin(h * Math.PI / 180), 0);
      resolve((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
    };
    const t = setTimeout(finish, 1500);
    window.addEventListener('deviceorientationabsolute', on);
    window.addEventListener('deviceorientation', on);
  });
}
function lookShow(html) { const el = $('#look-out'); if (el) el.innerHTML = html; }
async function lookPoint() {
  unlockSpeech();
  if (state.lat == null) { lookShow('<p class="meta">Tryck på Var är jag? först, så vet jag var du står.</p>'); return; }
  lookShow('<p class="meta">Håll telefonen stilla och peka mot det du ser…</p>');
  let h;
  try { h = await readHeading(); } catch { lookShow('<p class="meta">Telefonen ger ingen kompassriktning här. Prova att fota i stället, eller titta under Sevärt.</p>'); return; }
  const diff = (b) => Math.abs(((b - h + 540) % 360) - 180);
  const hits = lookCandidates().map((c) => ({ ...c, off: diff(c.b) })).filter((c) => c.off <= 30)
    .sort((a, b) => (a.off / 30 + a.d / 4) - (b.off / 30 + b.d / 4)).filter((c, i) => !i || c.kind !== places.TIP).slice(0, 3);
  if (!hits.length) {
    lookShow(`<p class="meta">Du pekar mot ${compassWord(h)}. Jag hittar inget känt åt det hållet inom 4 km.</p>`);
    speak(`Du pekar mot ${compassWord(h)}. Jag hittar inget känt åt det hållet.`, 'Vad är det där?');
    return;
  }
  const [best, ...rest] = hits;
  const about = firstSentences(cleanIntro(best.about || ''), 2);
  const say = `Åt ${compassWord(h)}, ${spokenDist(best.d).replace(' härifrån', ' bort')}, ligger troligen ${best.name}. ${about}${rest.length ? ` Åt samma håll finns också ${joinList(rest.map((r) => r.name))}.` : ''}`;
  lookShow(`<div class="item nofold"><div class="item-main"><h3>${esc(best.name)}</h3><div class="meta">${esc(best.kind)}${best.kind ? ' · ' : ''}${fmtDist(best.d)} · åt ${compassWord(best.b)}</div>${about ? `<p>${esc(about)}</p>` : ''}${rest.length ? `<p class="meta">Också åt det hållet: ${esc(rest.map((r) => r.name).join(', '))}</p>` : ''}</div></div>`);
  speak(say, 'Vad är det där?');
}
async function lookPhoto(file) {
  unlockSpeech();
  lookShow('<p class="meta">Tittar på bilden…</p>');
  let heading = null;
  try { heading = await Promise.race([readHeading(), new Promise((r) => setTimeout(() => r(null), 1600))]); } catch { /* utan riktning */ }
  try {
    const blob = await shrinkPhoto(file, 1024);
    const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    const cands = lookCandidates(6).sort((a, b) => a.d - b.d).slice(0, 25)
      .map((c) => `- ${c.name} (${c.kind || 'plats'}), ${fmtDist(c.d)} åt ${compassWord(c.b)}${c.about ? `: ${firstSentences(cleanIntro(c.about), 1)}` : ''}`).join('\n');
    const where = [state.settlement?.name, ...(state.admin || [])].filter(Boolean).join(', ');
    const context = `Användaren står i ${where || 'okänd ort'}${heading != null ? ` och kameran pekar mot ${compassWord(heading)}` : ''}.\nKända platser i närheten:\n${cands || '(inga)'}\n\nVad är det på bilden?`;
    const body = {
      systemInstruction: { parts: [{ text: `Du är Storiway. Användaren har fotat något och undrar vad det är. Svara på ${aiLang()} i 2–4 meningar, i talspråk utan listor eller markdown. Börja med vad det troligen är. Välj helst bland platserna i listan om bilden passar; annars beskriv vad du ser och säg att du är osäker. Hitta aldrig på namn eller årtal.` }] },
      contents: [{ role: 'user', parts: [
        { text: context },
        { inline_data: { mime_type: 'image/jpeg', data: b64 } },
      ] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 300 },
    };
    used('f.foto');
    const text = plainText(await gemini(body, { kind: 'photo', context, image: b64 }, 30000));
    if (!text) throw new Error('tomt');
    lookShow(`<div class="answer"><p>${esc(text)}</p></div>`);
    speak(text, 'Vad är det där?');
  } catch (e) {
    lookShow(`<p class="meta err">${/HTTP 40[0-3]|HTTP 429/.test(e?.message || '') ? 'AI-nyckeln fungerade inte (kontrollera nyckeln och att betalning är påslagen).' : 'Det gick inte att titta på bilden just nu.'} Prova Peka i stället.</p>`);
  }
}

// ---------- Bilfrågesport: frågor om trakten ni kör igenom ----------
const quiz = { qs: null, custom: null, i: 0, score: 0, answered: null, loading: false, error: '', level: localStorage.getItem('quiz-level') || 'vuxna', theme: localStorage.getItem('quiz-theme') || 'trakten' };
// De inbyggda frågorna på appens språk: svenska i quizbank.js, övriga i innehall/quiz-<språk>.js.
const banks = { sv: QUIZ_BANK };
async function loadBank() {
  const l = state.lang;
  if (!banks[l]) try { banks[l] = (await import(`./innehall/quiz-${l}.js?v=1`)).default; } catch { /* utan nät gäller frågorna trakten */ }
}
const themeLabel = (t) => QUIZ_THEMES.find(([k]) => k === t)?.[1] || 'Trakten';
function bankQuiz(theme, level, n = 6) {
  const bank = banks[state.lang] || QUIZ_BANK, own = bank !== QUIZ_BANK;
  const themes = theme === 'blandat' ? Object.keys(bank) : [theme];
  const rows = themes.flatMap((t) => bank[t]?.[level] || []);
  return shuffle(rows).slice(0, n).map(([q, right, w1, w2, fact]) => mcq(q, right, [w1, w2], fact)).filter(Boolean).map((q) => ({ ...q, own }));
}
// Finns frågorna inte på språket (utan nät) översätts de med Google-nyckeln. Saknas den gäller frågorna trakten i stället.
const bankReadable = () => !!banks[state.lang] || canTranslate();
function offlineQuiz() {
  if (!bankReadable()) return localQuiz();
  if (quiz.theme === 'trakten') return localQuiz();
  if (quiz.theme === 'blandat') return shuffle([...localQuiz().slice(0, 3), ...bankQuiz('blandat', quiz.level, 4)]).slice(0, 6);
  return bankQuiz(quiz.theme, quiz.level);
}
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function mcq(q, right, wrongs, fact = '') {
  const opts = shuffle([right, ...[...new Set(wrongs.map(String))].filter((w) => w !== String(right)).slice(0, 2)].map(String));
  return opts.length === 3 ? { q, options: opts, answer: opts.indexOf(String(right)), fact } : null;
}
function yearWrongs(y) { const s = y > 1800 ? [rnd(8, 30), rnd(31, 70)] : [rnd(40, 120), rnd(121, 300)]; return [y - s[0], y + s[1]].map((x) => Math.min(x, new Date().getFullYear())); }
// Utan AI: frågor byggda direkt av det appen vet om platsen.
function localQuiz() {
  const qs = [];
  const town = state.settlement?.name;
  const e = state.cityEntity;
  if (e?.population?.value > 50 && town) {
    const n = e.population.value, r = (x) => fmtNum(x >= 10000 ? Math.round(x / 1000) * 1000 : x >= 1000 ? Math.round(x / 100) * 100 : Math.round(x / 10) * 10);
    qs.push(mcq(`Ungefär hur många bor i ${town}?`, r(n), [r(n * (rnd(25, 45) / 100)), r(n * (rnd(200, 350) / 100))], `${town} hade ${fmtNum(n)} invånare${e.population.year ? ' år ' + e.population.year : ''}.`));
  }
  const yr = /f\.Kr/.test(e?.founded || '') ? 0 : parseInt(String(e?.founded || '').match(/\d{3,4}/)?.[0], 10);
  if (yr && town && /talet/.test(String(e.founded))) {
    const c = Math.floor(yr / 100) * 100, cs = (x) => `${x}-talet`;
    qs.push(mcq(`Under vilket århundrade grundades ${town}?`, cs(c), [cs(c - rnd(2, 4) * 100), cs(c + rnd(2, 4) * 100)].filter((x) => !x.startsWith('-')), `${town} grundades på ${cs(c)}.`));
  } else if (yr && town) qs.push(mcq(`Ungefär när grundades ${town}?`, yr, yearWrongs(yr), `${town} grundades ${e.founded}.`));
  const lan = swedishLan(state.place?.address);
  if (lan) qs.push(mcq('Vilket län är ni i just nu?', lan, shuffle(LAN.filter((l) => l !== lan)), `Ni är i ${lan}.`));
  for (const ev of shuffle((state.events || []).filter((x) => x.date && /^\d{4}/.test(x.date) && !x.foreign)).slice(0, 2)) {
    const y = parseInt(ev.date.slice(0, 4), 10);
    qs.push(mcq(`Vilket år hände det här: ${ev.label}?`, y, yearWrongs(y), `${ev.label} var år ${y}${ev.desc ? ', ' + ev.desc : ''}. Det var ${spokenDist(ev.dist).replace('härifrån', 'härifrån')}.`));
  }
  const sights = sightsForView().filter((x) => !x.own && x.kind && x.kind !== 'Plats');
  const kinds = [...new Set(sights.map((x) => x.kind))];
  for (const x of shuffle(sights).slice(0, 2)) {
    const others = shuffle(kinds.filter((k) => k !== x.kind));
    const fill = shuffle(['Slott', 'Kyrka', 'Fornlämning', 'Museum', 'Utsiktsplats', 'Ruin', 'Minnessten', 'Kvarn'].filter((k) => k !== x.kind));
    qs.push(mcq(`Vad är ${x.name}?`, x.kind, [...others, ...fill], `${x.name}: ${x.kind.toLowerCase()}, ${spokenDist(x.dist)}.${x.desc ? ' ' + x.desc : ''}`));
  }
  const t = state.nearestTowns.filter((x) => x.name !== town)[0];
  if (t) {
    const km = Math.max(1, Math.round(t.dist));
    qs.push(mcq(`Hur långt är det fågelvägen till ${t.name}?`, `${km} km`, [`${Math.max(1, Math.round(km / 3))} km`, `${km * 3} km`], `Det är ungefär ${km} kilometer fågelvägen till ${t.name}.`));
  }
  return shuffle(qs.filter(Boolean)).slice(0, 6);
}
async function aiQuiz() {
  const context = aiContext();
  const body = {
    systemInstruction: { parts: [{ text: `Du gör en frågesport som läses upp i en bil. ${quiz.level === 'barn' ? 'Frågorna är för barn mellan 6 och 10 år: enkla ord, korta frågor och roliga svarsalternativ.' : 'Frågorna är för vuxna: gärna lite kluriga, blanda svårt och lätt.'} ${quiz.theme === 'trakten' ? 'Tema: platsen och trakten. Bygg bara på underlaget.' : `Tema: ${themeLabel(quiz.theme)}${quiz.theme === 'blandat' ? ' (blanda trakten, historia, natur, mat, sport och kultur)' : ''}. Koppla gärna till Sverige eller trakten i underlaget när det går. Använd bara välkända fakta som du är helt säker på.`} Gör 6 flervalsfrågor på ${aiLang()}. Varje fråga har exakt tre korta svarsalternativ och ett rätt svar. Svara bara med JSON: [{"q":"fråga","options":["a","b","c"],"answer":0,"fact":"en mening som förklarar svaret"}]` }] },
    contents: [{ role: 'user', parts: [{ text: `Underlag:\n${context}` }] }],
    generationConfig: { temperature: 0.8, maxOutputTokens: 1500, responseMimeType: 'application/json' },
  };
  const txt = await gemini(body, { kind: 'quiz', context, theme: quiz.theme, level: quiz.level }, 20000);
  const arr = JSON.parse(txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1));
  const qs = arr.filter((x) => x && typeof x.q === 'string' && Array.isArray(x.options) && x.options.length === 3 && Number.isInteger(x.answer) && x.answer >= 0 && x.answer < 3)
    .map((x) => ({ q: String(x.q), options: x.options.map(String), answer: x.answer, fact: String(x.fact || '') }));
  return qs.length >= 3 ? qs.slice(0, 6) : null;
}
const LETTERS = ['A', 'B', 'C', 'D'];
function quizSpeech(q) { return `${q.q} ${q.options.map((o, i) => `${LETTERS[i]}: ${o.replace(/\.$/, '')}.`).join(' ')}`; }
// text är den del av say som redan är på språket om frågan är det (own). Då översätts bara resten.
function sayQuiz(say, q, text) {
  if (!q.own || !text) return speak(say, 'Frågesport');
  if (q.lang && q.lang !== state.lang) return speakIn(text, 'Frågesport', q.lang); // egen frågesport på ett annat språk än appens
  if (state.lang === 'sv') return speakIn(say, 'Frågesport', 'sv');
  speakIn(i18n.applySpoken(say.replace(text, () => '¤'), true).replace('¤', () => text), 'Frågesport', state.lang);
}
function renderQuiz() {
  if (quiz.loading) return card('Bilfrågesport', '<p class="meta">Hittar på frågor om trakten…</p><div class="skeleton"></div>');
  if (!quiz.qs) return `<div class="card"><div class="card-head">${heading('Bilfrågesport', 'quiz')}</div><p class="meta">Frågor som läses upp så att alla i bilen kan svara. ${canAI() ? 'AI:n gör nya frågor varje gång.' : 'Med en AI-nyckel blir det nya frågor varje gång.'}</p>
    <label class="field-label">För vem?</label><div class="chips">${[['barn', 'Barn'], ['vuxna', 'Vuxna']].map(([k, l]) => `<button type="button" class="chip ${quiz.level === k ? 'on' : ''}" data-quiz="level" data-v="${k}" aria-pressed="${quiz.level === k}">${l}</button>`).join('')}</div>
    <label class="field-label">Tema</label><div class="chips">${QUIZ_THEMES.map(([k, l]) => `<button type="button" class="chip ${quiz.theme === k ? 'on' : ''}" data-quiz="theme" data-v="${k}" aria-pressed="${quiz.theme === k}">${esc(l)}</button>`).join('')}</div>
    ${quiz.error ? `<p class="meta err">${esc(quiz.error)}</p>` : ''}<button class="primary" data-quiz="start">Starta frågesporten</button></div>${ownQuizCard()}`;
  if (quiz.i >= quiz.qs.length) return `<div class="card quiz"><h2>Klart!</h2><p class="quiz-score">${quiz.score} av ${quiz.qs.length} rätt</p><div class="trip-buttons"><button class="link inline" data-quiz="menu">${quiz.custom ? 'Klar' : 'Byt tema'}</button>${quiz.custom ? `<button type="button" class="primary small" data-oq="play" data-id="${esc(quiz.custom.id)}">Spela igen</button>` : '<button class="primary small" data-quiz="start">Nya frågor</button>'}</div></div>`;
  const q = quiz.qs[quiz.i], a = quiz.answered, no = q.own ? ' no-i18n' : ''; // own = redan på språket
  return `<div class="card quiz"><div class="card-head"><h2>Fråga ${quiz.i + 1} av ${quiz.qs.length}</h2>${endBtn('data-quiz="quit"')}</div>
    <p class="meta">${quiz.score} rätt</p>
    <p class="quiz-q${no}">${esc(q.q)}</p>
    <div class="quiz-opts${no}">${q.options.map((o, i) => `<button class="quiz-opt ${a != null ? (i === q.answer ? 'right' : i === a ? 'wrong' : '') : ''}" data-quiz="ans" data-i="${i}" ${a != null ? 'disabled' : ''}><b>${LETTERS[i]}</b>${esc(o)}</button>`).join('')}</div>
    ${a != null ? `<p class="meta${no}">${esc(q.fact || '')}</p><button class="primary" data-quiz="next">${quiz.i + 1 < quiz.qs.length ? 'Nästa fråga' : 'Se resultatet'}</button>` : `<button class="link inline" data-quiz="repeat">${ICON.speaker} Läs frågan igen</button>`}</div>`;
}
// Spelar en egen frågesport (own-quiz.js).
function playOwnQuiz(custom, qs) {
  if (!qs.length) return;
  unlockSpeech();
  Object.assign(quiz, { qs, custom, i: 0, score: 0, answered: null, loading: false, error: '' });
  if (state.view !== 'fraga') setView('fraga', { read: false }); else drawQuiz();
  $('#quiz').scrollIntoView({ block: 'start' });
  const text = quizSpeech(qs[0]);
  sayQuiz(`Fråga 1. ${text}`, qs[0], text);
}
function drawQuiz() { const el = $('#quiz'); if (el) el.innerHTML = renderQuiz(); }
async function quizAction(btn) {
  const a = btn.dataset.quiz;
  if (a === 'start') {
    used('f.quiz');
    quiz.loading = true; quiz.error = ''; drawQuiz();
    let qs = canAI() ? await aiQuiz().catch(() => null) : null;
    if (!qs) { await loadBank(); qs = offlineQuiz(); }
    quiz.loading = false;
    if (qs.length < 2) { quiz.qs = null; quiz.error = 'Jag vet för lite om platsen just nu. Tryck på Var är jag? först, eller välj ett annat tema.'; return drawQuiz(); }
    Object.assign(quiz, { qs, custom: null, i: 0, score: 0, answered: null });
    drawQuiz(); sayQuiz(`Frågesport om ${themeLabel(quiz.theme).toLowerCase()}! Första frågan. ${quizSpeech(qs[0])}`, qs[0], quizSpeech(qs[0]));
  } else if (a === 'ans' && quiz.answered == null) {
    const i = Number(btn.dataset.i), q = quiz.qs[quiz.i];
    quiz.answered = i;
    if (i === q.answer) quiz.score++;
    drawQuiz();
    if (quiz.custom) { // svaret är användarens egen text och ska inte översättas
      const right = `${LETTERS[q.answer]}, ${q.options[q.answer]}.`;
      return sayQuiz(i === q.answer ? `Rätt! ${right}` : `Tyvärr, rätt svar är ${right}`, q, right);
    }
    sayQuiz(`${i === q.answer ? 'Rätt!' : `Tyvärr, rätt svar är ${LETTERS[q.answer]}, ${q.options[q.answer]}.`} ${q.fact || ''}`, q, q.fact);
  } else if (a === 'next') {
    quiz.i++; quiz.answered = null; drawQuiz();
    if (quiz.i < quiz.qs.length) sayQuiz(`Fråga ${quiz.i + 1}. ${quizSpeech(quiz.qs[quiz.i])}`, quiz.qs[quiz.i], quizSpeech(quiz.qs[quiz.i]));
    else speak(`Slut! Ni fick ${quiz.score} av ${quiz.qs.length} rätt.${quiz.score === quiz.qs.length ? ' Alla rätt, snyggt!' : ''}`, 'Frågesport');
  } else if (a === 'repeat') sayQuiz(quizSpeech(quiz.qs[quiz.i]), quiz.qs[quiz.i], quizSpeech(quiz.qs[quiz.i]));
  else if (a === 'level' || a === 'theme') { quiz[a] = btn.dataset.v; localStorage.setItem(`quiz-${a}`, btn.dataset.v); quiz.error = ''; drawQuiz(); }
  else if (a === 'quit') askQuit(() => { stopSpeaking(); quiz.qs = quiz.custom = null; drawQuiz(); });
  else if (a === 'menu') { stopSpeaking(); quiz.qs = quiz.custom = null; drawQuiz(); }
}

function emptyState() {
  return `<div class="hint"><p>Jag vet inte var du är än.</p><button class="link" data-view="har">Gå till Här och tryck på Var är jag?</button></div>`;
}

const VIEWS = { har: renderHome, historia: renderHistory, sevart: renderSights, resa: renderTrip, mat: renderTrip, fraga: renderAsk, land: renderLand, goda: renderGoda, spel: () => '' };

// Fliken som lyser längst ner. Skapa är ingen egen vy, se making() i tours.js.
function markTabs() {
  const on = tours.making() ? 'skapa' : state.view === 'resa' && trip.mode === 'turer' ? 'upplev' : { land: 'har', goda: 'upplev', spel: 'upplev' }[state.view] || state.view;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === on)));
  return on;
}
function openExp() {
  trip.mode = 'turer';
  if (tours.wasMaking()) tours.leaveMake();
  if (state.view === 'spel') trip.exp = 'spel';
  setView('resa');
}
// Det man har skrivit men inte skickat ligger kvar när sidan ritas om, till exempel för att en ny position har kommit.
function keepTyped(root, draw) {
  const old = [...root.querySelectorAll('input[id], textarea[id]')].filter((x) => /^(trip-|own-|group-|diary-|outing-text)/.test(x.id) && !/^(checkbox|file)$/.test(x.type) && x.value !== x.defaultValue).map((x) => [x.id, x.value, x.defaultValue]);
  draw();
  for (const [id, value, was] of old) { const el = root.querySelector(`#${id}`); if (el && el.defaultValue === was) el.value = value; }
}
function render() {
  updateDrive();
  markTabs();
  if (state.view === 'spel') return; // spelen ritar sig själva, se games.js
  if (armed && $('#view').contains(armed.btn)) { armed.missed = true; return; }
  if (state.view === 'fraga') return; // frågevyn ritas bara om när man byter till den
  // På startsidan ritas bara innehållet om, så att knappen inte byts ut mitt i ett tryck.
  const dyn = $('#home-dyn');
  if (state.view === 'har' && dyn) { $('#home-resume').innerHTML = resumeCards(); if (diaryForm && dyn.querySelector('#diary-form')) return; if (document.activeElement && dyn.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; keepTyped(dyn, () => { dyn.innerHTML = renderHomeContent(); }); $('#home-hero').innerHTML = renderHeroInfo(); $('#guide-wrap').innerHTML = guideToggle(); hydratePhotos(dyn); restoreOpen(dyn); return; }
  // Rita inte om medan användaren skriver i ett fält.
  if (document.activeElement && $('#view').contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  keepTyped($('#view'), () => { $('#view').innerHTML = VIEWS[state.view](); });
  mountMap();
  restoreOpen($('#view'));
}

// Listorna är hopfällda: titel, bild och avstånd syns, texten och knapparna kommer fram när man trycker.
const openItems = new Set();
const itemKey = (el) => el.querySelector('h3')?.textContent.trim() || '';
const foldable = (el) => el?.classList.contains('item') && !el.classList.contains('nofold') && el.querySelector(':scope > .item-actions');
function restoreOpen(root) {
  root?.querySelectorAll('.item').forEach((el) => { if (foldable(el) && openItems.has(itemKey(el))) { el.classList.add('open'); addReportBtn(el); } });
}
function addReportBtn(el) {
  const a = el.querySelector(':scope > .item-actions');
  if (a && !a.querySelector('[data-report]')) a.insertAdjacentHTML('beforeend', '<button type="button" class="link inline report-link" data-report="item">Rapportera fel</button>');
}
function toggleItem(el) {
  const k = itemKey(el);
  const on = el.classList.toggle('open');
  if (on) addReportBtn(el);
  if (on) openItems.add(k); else openItems.delete(k);
  // Texten från "Hör mer" följer med när kortet fälls ihop och kommer tillbaka när det öppnas.
  const box = el.querySelector('.more-box');
  if (box) box.hidden = !on || !box.innerHTML;
  el.querySelector('.fold-btn')?.setAttribute('aria-expanded', String(on));
}

// ---------- Karta (Leaflet + OpenStreetMap) ----------
// Kartan skapas en gång och flyttas in på sin plats varje gång vyn ritas om, så att den inte laddas om.
const map = { el: null, L: null, m: null, layer: null, loading: null, key: '' };
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!map.loading) map.loading = new Promise((ok, fail) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; document.head.append(css);
    const js = document.createElement('script'); js.src = 'vendor/leaflet/leaflet.js'; js.onload = () => ok(window.L); js.onerror = () => { map.loading = null; fail(new Error('Kartan kunde inte laddas.')); }; document.head.append(js);
  });
  return map.loading;
}
function mapPoints(kind) {
  const pts = [];
  if (kind === 'resa' && trip.route) {
    for (const x of trip.sights || []) pts.push({ ...x, cls: trip.picked.some((p) => p.name === x.name) ? 'picked' : 'sight' });
    for (const st of trip.stops) pts.push({ ...st, kind: st.sleep ? 'Övernattning' : 'Stopp', cls: st.sleep ? 'sleep' : 'stop' });
    if (trip.to) pts.push({ ...trip.to, kind: 'Mål', cls: 'end' });
    return pts;
  }
  for (const x of sightsForView()) pts.push({ ...x, cls: x.own ? 'own' : 'sight' });
  for (const p of nearbyList()) if (p.lat != null && !pts.some((x) => x.name === p.title)) pts.push({ name: p.title, kind: p.description || 'Artikel', lat: p.lat, lon: p.lon, wiki: p.url, extract: p.extract, title: p.title, cls: 'article' });
  return pts.filter((x) => x.lat != null).slice(0, 80);
}
async function mountMap() {
  tours.mount();
  const slot = document.querySelector('.map-slot');
  if (!slot || state.lat == null) return;
  if (!map.el) { map.el = document.createElement('div'); map.el.className = 'map'; map.el.setAttribute('aria-label', 'Karta'); }
  slot.replaceWith(map.el);
  let L;
  try { L = await loadLeaflet(); } catch { map.el.innerHTML = '<p class="meta" style="padding:16px">Kartan kunde inte laddas just nu.</p>'; return; }
  if (!map.el.isConnected) return;
  if (!map.m) {
    map.m = L.map(map.el, { zoomControl: false, attributionControl: true, tap: true });
    L.control.zoom({ position: 'topright' }).addTo(map.m);
    map.m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map.m);
    map.layer = L.layerGroup().addTo(map.m);
  }
  map.m.invalidateSize();
  const kind = state.view === 'resa' ? 'resa' : 'sevart';
  const pts = mapPoints(kind);
  const key = `${kind}|${state.lat}|${state.lon}|${pts.map((x) => x.name + (x.thumb ? 1 : 0)).join(',')}|${trip.route?.distance || ''}`;
  if (key === map.key) return;
  map.key = key;
  map.layer.clearLayers();
  const bounds = [[state.lat, state.lon]];
  if (kind === 'resa' && trip.route) {
    const line = trip.route.coords.filter((_, i) => i % 3 === 0).map((c) => [c.lat, c.lon]);
    L.polyline(line, { color: '#1f4e5f', weight: 5, opacity: 0.8 }).addTo(map.layer);
    bounds.push(...line);
  }
  L.circleMarker([state.lat, state.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#2a7ae2', fillOpacity: 1 }).addTo(map.layer).bindPopup('<b>Du är här</b>');
  for (const x of pts) {
    const html = `<div class="map-pop">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : ''}<b>${esc(x.name)}</b><span class="meta">${esc(x.kind || '')}${x.dist != null ? ` · ${fmtDist(x.dist)}` : ''}</span>
      <div class="map-pop-actions">${x.wiki || x.desc || x.extract ? moreBtn(x) : ''}<a class="go" href="${esc(mapsUrl(x.lat, x.lon))}" target="_blank" rel="noopener">Hitta hit</a></div></div>`;
    L.circleMarker([x.lat, x.lon], { radius: x.cls === 'article' ? 6 : 8, className: `mk mk-${x.cls}`, weight: 2 }).addTo(map.layer).bindPopup(html, { maxWidth: 240 });
    if (kind === 'sevart' && x.cls !== 'article') bounds.push([x.lat, x.lon]);
  }
  if (bounds.length > 1) map.m.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
  else map.m.setView([state.lat, state.lon], 14);
}

function setView(v, { read = false } = {}) {
  const changed = state.view !== v;
  if (changed && state.view === 'resa') tours.leaving();
  if (changed && state.view === 'spel') parkGame();
  if (changed) resetLists();
  state.view = v;
  used(`v.${markTabs()}`);
  if (v === 'spel') return mountGames($('#view'));
  if (changed || v !== 'fraga') {
    $('#view').innerHTML = VIEWS[v]();
    $('#view').scrollTop = 0;
    mountMap();
    hydratePhotos($('#view'));
    restoreOpen($('#view'));
    if (v === 'fraga') setupMic();
  }
  if (read && autoRead() && state.lat && !state.loading) {
    if (v === 'historia') speak(historyOverview(), 'Historia');
    if (v === 'sevart') speak(sightsOverview(), 'Sevärt');
  }
}

// Storiway-ikonen leder alltid till startsidan, även från helskärm (körläge, spel, kamera).
// En tur eller ett spel som pågår väntar på startsidan. Ett utkast sparas (tours.leaving i setView).
function goHome() {
  const driving = drive.on;
  if (driving) closeDrive();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  if (state.view === 'har') render();
  else { if (!driving) stopSpeaking(); setView('har'); } // i bilen får reseguiden berätta klart
  $('#view').scrollTop = 0;
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-home]')) goHome(); });

// ---------- Språk ----------

// Språket väljs i start.js, som körs innan sidan ritas. Det ändras aldrig medan appen är öppen, annars blandas språken.
const resolveLang = () => window.pickLang();

// Språket kan bytas högst upp i appen, på välkomstskärmen och under ⚙. Alla tre listorna visar samma val.
const langPicks = () => document.querySelectorAll('[data-lang-pick]');
function showLangChoice() {
  // Kontot kan ha lagt in ett annat språk medan appen är öppen (se pull i cloud.js). Det gäller först vid nästa start.
  // Visa då språket som appen har nu. Annars ser det nya redan valt ut, och ett tryck på det gör ingenting.
  const pick = resolveLang() === state.lang ? localStorage.getItem('lang') || 'auto' : state.lang;
  langPicks().forEach((s) => { s.value = pick; });
  document.querySelectorAll('.lang-code').forEach((el) => { el.textContent = state.lang.toUpperCase(); });
}
function chooseLang(value) {
  localStorage.setItem('lang', value);
  sessionStorage.removeItem('link-lang');
  showLangChoice();
  // Länkens språk (?sprak=) gäller inte längre när man har valt själv, inte ens "Automatiskt".
  const url = new URL(location.href);
  if (url.searchParams.has('sprak')) { url.searchParams.delete('sprak'); history.replaceState(null, '', url); }
  if (resolveLang() === state.lang) return;
  // Ett nytt språk gäller hela appen, så den laddas om. Man kommer tillbaka till samma flik.
  sessionStorage.setItem('after-update', JSON.stringify({ view: state.view, mode: trip.mode, quiet: true }));
  location.reload();
}

// ---------- Start ----------

const SEARCH_TIP = 'Du kan söka efter en plats under inställningar (⚙).';
// Att hitta positionen kan ta upp till en halv minut. Säg efter en stund att man kan söka i stället, medan appen letar vidare.
async function positionWithTip(maxAge) {
  const timer = setTimeout(() => { if (state.lat == null && !state.manual) setStatus('Hämtar din position… Du kan söka efter en plats under inställningar (⚙).'); }, 8000);
  try { return await getPosition(maxAge); } finally { clearTimeout(timer); }
}
async function locate() {
  setStatus('Hämtar din position…');
  try {
    const p = await positionWithTip();
    if (state.manual) return; // man hann söka fram en plats själv
    lastLoaded = { lat: p.lat, lon: p.lon };
    await loadPlace(p.lat, p.lon);
  } catch (e) {
    if (!state.manual) setStatus(`${e.message} ${SEARCH_TIP}`);
  }
}

// "Var är jag?": hämta platsen vid behov och läs upp en sammanfattning.
let whereBusy = false;
// "Var är jag?": tänkt för bilen. Varje tryck tar en färsk position; har man rört sig hämtas ny fakta.
async function whereAmI() {
  if (whereBusy) return;
  localStorage.setItem('reads', String(Number(localStorage.getItem('reads') || 0) + 1));
  unlockSpeech();
  const btn = $('#btn-where');
  const setBusy = (on) => {
    whereBusy = on;
    btn?.classList.toggle('busy', on);
    const label = btn?.querySelector('.label');
    if (label) label.textContent = on ? 'Ett ögonblick…' : 'Var är jag?';
  };
  setBusy(true);
  const myId = ++narrationId;
  if (!state.corePromise) {
    // Platsen är inte klar än: säg något direkt, medan trycket pågår. Det låser upp rösten på iPhone och visar att något händer.
    if (!state.lat) setStatus('Hämtar din position…');
    speak('Ett ögonblick, jag kollar var du är.', 'Söker');
  }
  try {
    let needLoad = !state.lat || !state.corePromise;
    if (!state.manual) {
      try {
        const p = await positionWithTip(5000);
        if (state.manual) needLoad = !state.corePromise;
        else if (state.lat && lastLoaded && !state.loading && distKm(lastLoaded.lat, lastLoaded.lon, p.lat, p.lon) <= 0.3) movedHere(p.lat, p.lon);
        else if (!state.lat || distKm(state.lat, state.lon, p.lat, p.lon) > 0.3) {
          needLoad = true;
          lastLoaded = { lat: p.lat, lon: p.lon };
          state.fact = undefined;
          if (state.lat) speak('Ett ögonblick, jag kollar var du är.', 'Söker');
          loadPlace(p.lat, p.lon);
          await waitFor(() => state.corePromise);
        }
      } catch (e) {
        if (!state.manual) setStatus(`${e.message} ${SEARCH_TIP}`);
        if (!state.lat) return;
      }
    }
    // Startsidan kan fortfarande hålla på att hämta adressen (långsamt nät); vänta in den i stället för att ge upp.
    if (!state.corePromise && state.lat) await waitFor(() => state.corePromise, 30000);
    if (needLoad && !state.corePromise) return;
    // Byts platsen medan vi väntar gäller den nya.
    for (let p = null; p !== state.corePromise;) {
      p = state.corePromise;
      await p;
      if (!state.corePromise) await waitFor(() => state.corePromise, 30000);
    }
    // Vänta en kort stund på sevärdheterna, men inte för länge.
    if (state.sightsPromise) await Promise.race([state.sightsPromise, new Promise((r) => setTimeout(r, 4000))]);
    const first = closest();
    if (first) await Promise.race([describe(first).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
    if (myId !== narrationId) return;
    render();
    let narration = homeNarration();
    if (storyOn()) {
      const extra = [state.cityArticle?.intro, ...Object.values(state.cityArticle?.sections || {})].filter(Boolean).join('\n').slice(0, 3000);
      narration = await maybeStory(`${narration}\n\nMer om orten:\n${extra}`);
      if (narration.includes('Mer om orten:')) narration = homeNarration();
      if (myId !== narrationId) return;
    }
    hereScene();
    speak([narration, tours.hereSentence()].filter(Boolean).join(' '), state.settlement?.name || 'Platsen');
    // Historiska händelser kan ta en stund att hämta; läs upp dem efteråt när de kommer.
    if (state.events === undefined) {
      setBusy(false);
      const hadEvents = false;
      await waitFor(() => state.events !== undefined, 30000);
      if (myId === narrationId && !hadEvents && state.events?.length) speakMore(eventsSentence());
    }
  } finally {
    setBusy(false);
  }
}

function waitFor(fn, maxMs = 60000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const t = setInterval(() => { if (fn() || Date.now() - start > maxMs) { clearInterval(t); resolve(); } }, 100);
  });
}

let lastLoaded = null;
const begin = () => { locate(); watchMovement(); };
// "Börja skapa" på storiway.com (?skapa): rutan "Vad vill du skapa?" direkt. Man kan skapa hemifrån, så frågan om
// position väntar tills man stänger rutan utan att välja, byter flik eller trycker på Var är jag?.
async function startFromCreate() {
  history.replaceState(null, '', location.pathname);
  $('#welcome').hidden = true;
  let waiting = true;
  const go = () => { if (waiting) { waiting = false; begin(); } };
  $('#create').addEventListener('close', () => setTimeout(() => { if (state.view === 'har' && !ownForm && !$('#own-quiz').open) go(); }), { once: true });
  document.addEventListener('click', (e) => { if (e.target.closest('.tabs button, #btn-where')) go(); });
  openCreate();
  const ok = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
  if (ok?.state === 'granted') go();
}
function watchMovement() {
  if (!('geolocation' in navigator)) return;
  navigator.geolocation.watchPosition((p) => {
    const { latitude: lat, longitude: lon } = p.coords;
    noteSpeed(p.coords);
    if (!lastLoaded || state.manual || state.loading) return;
    if (distKm(lastLoaded.lat, lastLoaded.lon, lat, lon) > 1) {
      lastLoaded = { lat, lon };
      state.fact = undefined;
      loadPlace(lat, lon);
    } else if ((p.coords.accuracy || 0) < 80 && distKm(state.lat, state.lon, lat, lon) > 0.04) movedHere(lat, lon);
  }, () => {}, { enableHighAccuracy: false, maximumAge: 20000 });
}

function init() {
  state.view = 'har';
  state.lang = resolveLang();
  i18n.setLang(state.lang, (texts, to) => translate(texts, 'sv', to), canTranslate, withoutNames);
  localWords();
  const langOptions = '<option value="auto">Automatiskt</option>' + Object.entries(i18n.LANGS).map(([k, v]) => `<option value="${k}" class="no-i18n">${v.ui}</option>`).join('');
  langPicks().forEach((s) => { s.innerHTML = langOptions; s.addEventListener('change', () => chooseLang(s.value)); });
  i18n.watchDom();
  showLangChoice();
  $('#ai-key').value = aiKey();
  $('#ai-key').addEventListener('change', () => { localStorage.setItem('ai-key', $('#ai-key').value.trim()); checkAIKey(); });
  $('#btn-settings').addEventListener('click', checkAIKey);
  document.querySelectorAll('[data-ic]').forEach((el) => { el.outerHTML = icon(el.dataset.ic); });
  renderInterests();
  $('#interests').addEventListener('click', (e) => { const b = e.target.closest('[data-interest]'); if (b) toggleInterest(b.dataset.interest); });
  const guideSel = () => { $('#guide-mode').value = guideCfg().mode; $('#guide-only').value = guideCfg().only ? '1' : '0'; $('#guide-km').value = String(guideCfg().km); };
  guideSel();
  $('#btn-settings').addEventListener('click', guideSel);
  $('#guide-mode').addEventListener('change', async (e) => {
    const v = e.target.value;
    if (v !== 'speak') {
      const perm = await askNotify();
      if (perm !== 'granted') {
        $('#guide-note').textContent = perm === 'unsupported' ? 'Den här webbläsaren kan inte visa notiser. Reseguiden läser upp i stället.' : 'Notiser är avstängda för appen. Slå på dem under telefonens inställningar för Chrome eller appen, och välj sedan Notis igen.';
        e.target.value = 'speak'; localStorage.setItem('guide-mode', 'speak'); return;
      }
    }
    localStorage.setItem('guide-mode', v);
  });
  $('#guide-only').addEventListener('change', (e) => {
    localStorage.setItem('guide-only', e.target.value);
    if (e.target.value === '1' && !getInterests().length) $('#guide-note').textContent = 'Välj först vad du är intresserad av ovan. Annars säger reseguiden till om allt intressant.';
  });
  $('#guide-km').addEventListener('change', (e) => localStorage.setItem('guide-km', e.target.value));
  $('#voice-reply').value = localStorage.getItem('voice-reply') === 'off' ? 'off' : 'on';
  $('#voice-reply').addEventListener('change', (e) => { localStorage.setItem('voice-reply', e.target.value); micAsked = false; prepareMic(); });
  navigator.serviceWorker?.addEventListener('message', (e) => {
    const o = e.data?.offer;
    if (e.data?.type === 'went' && o) { hideOffer(); render(); return; }
    if (o) showOffer(o);
    if (e.data?.type === 'speak' && e.data.text) { unlockSpeech(); speak(e.data.text, 'Reseguide'); }
  });
  $('#offer-go')?.addEventListener('click', () => goOffer());
  localStorage.removeItem('drive'); // sparades här i äldre versioner
  if (sessionStorage.getItem('drive') === '1') openDrive();
  $('#offer-no')?.addEventListener('click', () => { tasteFeedback(guide.offer, -1); hideOffer(); });
  const storySel = () => { $('#story-style').value = storyCfg().style; $('#story-len').value = storyCfg().len; };
  storySel();
  $('#btn-settings').addEventListener('click', storySel);
  $('#story-style').addEventListener('change', (e) => { localStorage.setItem('story-style', e.target.value); storyCache.clear(); });
  $('#story-len').addEventListener('change', (e) => { localStorage.setItem('story-len', e.target.value); });
  $('#own-name-set').value = localStorage.getItem('own-name') || '';
  $('#own-name-set').addEventListener('change', (e) => localStorage.setItem('own-name', e.target.value.trim()));
  $('#autoread').checked = autoRead();
  $('#autoread').addEventListener('change', (e) => localStorage.setItem('autoread', e.target.checked ? 'on' : 'off'));
  $('#btn-settings').addEventListener('click', () => { fillVoiceSelect(); $('#settings').showModal(); if (server.access.on) refreshAccess(); });
  if (synth) synth.addEventListener?.('voiceschanged', fillVoiceSelect);
  $('#voice-select').addEventListener('change', (e) => {
    localStorage.setItem(`voice-${state.lang}`, e.target.value);
  });
  $('#tts-provider').value = cloudCfg().provider;
  $('#google-key').value = cloudCfg().gkey;
  const showProvider = () => {
    const p = $('#tts-provider').value;
    $('#google-settings').hidden = p !== 'google';
    $('#azure-settings').hidden = p !== 'azure';
    if (p === 'google') loadGoogleVoices();
  };
  $('#tts-provider').addEventListener('change', () => { localStorage.setItem('tts-provider', $('#tts-provider').value); audioUnlocked = false; showProvider(); });
  $('#google-key-clear').addEventListener('click', () => {
    localStorage.removeItem('google-key'); localStorage.removeItem('google-voice');
    $('#google-key').value = ''; audioUnlocked = false; loadGoogleVoices();
  });
  $('#google-key').addEventListener('change', () => { localStorage.setItem('google-key', $('#google-key').value.trim()); audioUnlocked = false; loadGoogleVoices(); });
  $('#google-voice').addEventListener('change', () => localStorage.setItem('google-voice', $('#google-voice').value));
  $('#btn-settings').addEventListener('click', showProvider);
  $('#azure-key').value = cloudCfg().key;
  $('#azure-region').value = cloudCfg().region;
  $('#azure-voice').value = cloudCfg().voice;
  const saveCloud = () => {
    localStorage.setItem('azure-key', $('#azure-key').value.trim());
    localStorage.setItem('azure-region', $('#azure-region').value);
    localStorage.setItem('azure-voice', $('#azure-voice').value);
    audioUnlocked = false;
  };
  ['change', 'input'].forEach((ev) => ['#azure-key', '#azure-region', '#azure-voice'].forEach((id) => $(id).addEventListener(ev, saveCloud)));
  $('#voice-test').addEventListener('click', () => {
    unlockSpeech();
    speakNow(i18n.t('Hej! Så här låter jag när jag berättar om platsen du är på.', true), 'Testar rösten');
  });
  $('#settings-close').addEventListener('click', () => $('#settings').close());
  $('#player-stop').addEventListener('click', stopSpeaking);
  $('#player-back').addEventListener('click', speechBack);
  // 'Upplev' är redan en rubrik (Upplev landet) med andra översättningar.
  $('#tab-upplev').textContent = state.lang === 'sv' ? 'Upplev' : i18n.t('Upplev andras');
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    unlockSpeech();
    stopSpeaking();
    if (b.dataset.view === 'skapa') return tours.openMake();
    if (b.dataset.view === 'upplev') return openExp();
    // Upplev och Skapa ligger i samma vy som Resa. En tur som pågår pausas, som när man byter till en annan flik.
    if (b.dataset.view === 'resa' && trip.mode === 'turer') { if (tours.wasMaking()) tours.leaveMake(); else if (state.view === 'resa') tours.leaving(); trip.mode = trip.last || 'resa'; }
    setView(b.dataset.view, { read: true });
  });
  $('#view').addEventListener('click', (e) => {
    if (e.target.closest('#btn-where')) return whereAmI();
    const it = e.target.closest('.item');
    if (foldable(it) && !e.target.closest('a, button, input, select, textarea, label, .item-actions, .more-box')) return toggleItem(it);
    const cn = e.target.closest('[data-count]');
    if (cn) { setCount(cn.dataset.count === 'ja'); $('#count-me').checked = countAnswer() === 'ja'; toast('Tack! Du kan ändra dig under ⚙.'); return render(); }
    const fv = e.target.closest('[data-fav]');
    if (fv) return toggleFav(fv.dataset.fav);
    if (e.target.closest('[data-guide]')) return toggleGuide();
    const hi = e.target.closest('[data-hint]');
    if (hi) {
      localStorage.setItem('hint-voice-off', '1');
      if (hi.dataset.hint === 'voice') { refreshSettingsFields(); $('#settings').showModal(); setTimeout(() => reveal($('#tts-provider'))?.scrollIntoView({ block: 'center' }), 100); }
      return render();
    }
    if (e.target.closest('[data-earn]')) return openCreate();
    const mk = e.target.closest('[data-create]'); if (mk) return startCreate(mk.dataset.create);
    const gm = e.target.closest('[data-games]');
    if (gm) return gamesTap(gm, askQuit);
    const ow = e.target.closest('[data-own]');
    if (ow) {
      const a = ow.dataset.own;
      if (a === 'new') { ownForm = true; render(); $('#own-name')?.focus(); return; }
      if (a === 'cancel') { ownForm = false; return render(); }
      if (a === 'del') { const o = getOwn().find((x) => x.id === ow.dataset.id); if (o && confirmDelete(ow)) { saveOwn(getOwn().filter((x) => x.id !== o.id)); render(); } return; }
      if (a === 'withdraw') {
        const list = getOwn(), o = list.find((x) => x.id === ow.dataset.id);
        if (o && confirmDelete(ow, 'Tryck igen för att sluta visa')) cloud.withdrawPlace(o.submitted).then(() => { delete o.submitted; saveOwn(list); render(); }).catch(() => speak('Det gick inte just nu. Försök igen.', 'Fel'));
        return;
      }
      if (a === 'export') return exportOwn();
      if (a === 'share') { ownShareOpen = ow.dataset.id; return render(); }
      if (a === 'shareclose') { ownShareOpen = ''; return render(); }
      if (a === 'togroup' || a === 'submit') return shareOwn(a, ow.dataset.id, ow.dataset.g);
      if (a === 'ungroup') { if (confirmDelete(ow)) cloud.removeGroupPlace(ow.dataset.g, ow.dataset.id).then(render).catch(() => speak('Det gick inte just nu.', 'Fel')); return; }
      if (a === 'import') return importOwn();
    }
    const gr = e.target.closest('[data-grp]');
    if (gr) {
      const a = gr.dataset.grp;
      if (a === 'new') { groupForm = true; render(); $('#group-name')?.focus(); return; }
      if (a === 'cancel') { groupForm = false; return render(); }
      return groupAction(a, gr.dataset.g);
    }
    const fi = e.target.closest('[data-find]');
    if (fi?.dataset.find === 'me') return $('#btn-gps').click();
    if (fi) { $('#btn-settings').click(); reveal($('#manual-input')); $('#manual-input').scrollIntoView({ block: 'center' }); $('#manual-input').focus(); return; }
    if (e.target.closest('[data-retry]')) return loadPlace(state.lat, state.lon);
    if (e.target.closest('[data-goto-reports]')) { $('#reports-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const rp = e.target.closest('[data-rep]');
    if (rp) {
      if (rp.dataset.rep === 'load') return loadReports();
      if (rp.dataset.rep === 'notify') return askNotify().then(render);
      rp.disabled = true;
      return cloud.closeReport(rp.dataset.id).then(() => { reports.list = reports.list.filter((x) => x.id !== rp.dataset.id); render(); }).catch(() => { rp.disabled = false; });
    }
    const rv = e.target.closest('[data-rev]');
    if (rv) {
      if (rv.dataset.rev === 'load') return loadReviews();
      const sub = reviews.list?.find((x) => x.id === rv.dataset.id);
      if (!sub) return;
      const act = rv.dataset.rev, note = rv.closest('.item').querySelector('.rev-note').value.trim();
      if (act === 'confirm' && !note) return toast('Skriv källan först, så att andra kan se den.');
      if (act === 'reject' && !confirmDelete(rv, 'Tryck igen')) return;
      rv.disabled = true; reviews.error = '';
      cloud.decidePlace(sub, act, note).then(loadReviews).catch(() => { reviews.error = 'Det gick inte att spara beslutet.'; render(); });
      return;
    }
    if (e.target.closest('[data-acct="open"]')) return askLogin();
    const dy = e.target.closest('[data-diary]');
    if (dy) {
      const a = dy.dataset.diary;
      if (a === 'new') { diaryForm = true; render(); $('#diary-note')?.focus(); return; }
      if (a === 'cancel') { diaryForm = false; return render(); }
      if (a === 'share') return shareDiary();
      if (a === 'del') { if (confirmDelete(dy)) deleteDiary(dy.dataset.id); return; }
    }
    const pz = e.target.closest('[data-pause]');
    if (pz) {
      if (pz.dataset.pause === 'search') { unlockSpeech(); return findPauses(); }
      pause.type = pz.dataset.pause; localStorage.setItem('pause-type', pause.type); return render();
    }
    const ofl = e.target.closest('[data-offline]');
    if (ofl) { if (ofl.dataset.offline === 'get') { unlockSpeech(); downloadTrip(); } else if (confirmDelete(ofl)) { localStorage.removeItem('offline-trip'); render(); } return; }
    const sl = e.target.closest('[data-sleep]');
    if (sl) return sleepAction(sl);
    const pk = e.target.closest('[data-pick]');
    if (pk) return togglePick(pk.dataset.pick);
    const sec = e.target.closest('[data-section]');
    if (sec) { trip.section = sec.dataset.section; return render(); }
    const tm = e.target.closest('[data-tripmode]');
    if (tm) { trip.mode = trip.last = tm.dataset.tripmode; return render(); }
    const ex = e.target.closest('[data-exp]');
    if (ex) { trip.exp = ex.dataset.exp; return render(); }
    const gd = e.target.closest('[data-goda]');
    if (gd) return godaClick(gd);
    const ld = e.target.closest('[data-land]');
    if (ld) {
      const a = ld.dataset.land;
      if (a === 'open') { land.chosen = ''; return setView('land'); }
      if (a === 'cat') { land.cat = ld.dataset.cat; stopSpeaking(); return render(); }
      if (a === 'done') { toggleDone(ld.dataset.id); return render(); }
      if (a === 'retry') { retryLand(); return render(); }
      if (a === 'tour') { trip.mode = 'utflykt'; setOutTheme(ld.dataset.theme); outing.plan = null; outing.error = ''; return setView('resa'); }
    }
    const ob = e.target.closest('[data-out]');
    if (ob) {
      const k = ob.dataset.out;
      if (k === 'own') return tours.dayFromPlan({ walk: outing.walk, kids: outing.kids, stops: outingTimeline().filter((r) => r.x).map((r) => ({ ...r.x, stay: r.stay })) });
      if (k === 'save') return gate('save', () => { saveOuting(); render(); });
      readOutPlace();
      if (k === 'h') outing.hours = Number(ob.dataset.v);
      else if (k === 'single') outing.single = !!ob.dataset.v;
      else if (k === 'free') outing.free = !!ob.dataset.v;
      else if (k === 'max') outing.max = Number(ob.dataset.v);
      else if (k === 'reach') outing.reach = Number(ob.dataset.v);
      else if (k === 'theme') setOutTheme(ob.dataset.v);
      else if (k === 'kids') setKids(!outing.kids);
      else if (k === 'car') outing.walk = false;
      else if (k === 'walk') outing.walk = true;
      else if (k === 'plan') { unlockSpeech(); takeOutText(); return planOuting().then(showPlan); }
      else if (k === 'where') outing.where = ob.dataset.v;
      else if (k === 'again') return planOuting(true).then(showPlan);
      if (outing.loading) { outingRun++; outing.loading = false; }
      if (outing.plan && k !== 'plan') outing.plan = null;
      render();
      if (k === 'where' && outWhere() === 'other') $('#outing-place')?.focus();
      return;
    }
    const so = e.target.closest('[data-saved]');
    if (so) return outingsClick(so);
    const tb = e.target.closest('[data-trip]');
    if (tb) {
      const a = tb.dataset.trip, i = Number(tb.dataset.i);
      if (a === 'addstop') { trip.addingStop = true; $('#trip-stop-row').hidden = false; $('#trip-stop').focus(); return; }
      if (a === 'addsleep') { trip.addingSleep = true; $('#trip-sleep-row').hidden = false; $('#trip-sleep').focus(); return; }
      if (a === 'rmstop') { trip.stops.splice(i, 1); trip.route = null; saveTrip(); return trip.to ? planTrip({ quiet: true }) : render(); }
      if (a === 'unpick') { trip.picked.splice(i, 1); saveTrip(); return render(); }
      if (a === 'clear') { if (!confirmDelete(tb)) return; ['from', 'to', 'stop', 'sleep'].forEach((k) => { const el = $(`#trip-${k}`); if (el) el.value = ''; }); Object.assign(trip, { from: null, to: null, stops: [], picked: [], passed: [], route: null, sights: null, error: '', addingStop: false, addingSleep: false }); sleep.nights = []; sleep.open = ''; food.results = null; saveTrip(); return render(); }
    }
    const mc = e.target.closest('[data-more-close]');
    if (mc) { const b = mc.closest('.more-box'); b.hidden = true; b.innerHTML = ''; const m = b.closest('.item, .booking')?.querySelector('[data-more]'); m?.setAttribute('aria-expanded', 'false'); m?.focus(); return; }
    const mb = e.target.closest('[data-more]');
    if (mb) { unlockSpeech(); return playMore(mb); }
    const sp = e.target.closest('[data-speak]');
    if (sp) { unlockSpeech(); return speak(sp.dataset.speak, sp.dataset.label || 'Läser upp'); }
    const v = e.target.closest('[data-view]');
    if (v) return setView(v.dataset.view, { read: true });
    const qz = e.target.closest('[data-quiz]');
    if (qz) { unlockSpeech(); return quizAction(qz); }
    if (e.target.closest('[data-look="point"]')) return lookPoint();
    if (e.target.closest('[data-col="toggle"]')) { colOpen = !colOpen; return render(); }
    const wk = e.target.closest('[data-walk]');
    if (wk) {
      const k = wk.dataset.walk;
      if (k === 'start') return startWalk();
      if (k === 'stop') { stopSpeaking(); return stopWalk(); }
      if (k === 'here') { unlockSpeech(); walk.told.add(walk.i); return arriveWalk(); }
      if (k === 'skip') { walk.i++; const n = walk.stops[walk.i]; if (n && walk.here) speak(`Nästa stopp är ${n.name}, ${walkDir(walk.here.lat, walk.here.lon, n)}.`, 'Ljudguide'); if (!n) stopWalk(); return render(); }
    }
    const th = e.target.closest('[data-then]');
    if (th) return showThen(Number(th.dataset.then));
    const a = e.target.closest('[data-ask]');
    if (a) { $('#ask-input').value = a.dataset.ask; ask(a.dataset.ask); return; }
    const det = e.target.closest('[data-detour]');
    if (det) { setDetour(Number(det.dataset.detour)); return; }
    const m = e.target.closest('[data-minutes]');
    if (m) { food.minutes = Number(m.dataset.minutes); localStorage.setItem('food-minutes', String(food.minutes)); food.results = null; render(); return; }
    const f = e.target.closest('[data-food]');
    if (f?.dataset.food === 'key') { $('#btn-settings').click(); reveal($('#google-key')); const d = $('#google-settings .howto'); if (d && /fixar/.test(f.dataset.help || '')) d.open = true; $('#google-key')?.scrollIntoView({ block: 'center' }); return; }
    if (f?.dataset.food === 'search') { unlockSpeech(); const v = $('#dest-input')?.value.trim(); if (v && v !== food.dest?.name) return setFoodDest(v); return findFood(); }
    if (f?.dataset.food === 'wider') { unlockSpeech(); return findFood(true); }
    if (f?.dataset.food === 'clear') { food.dest = null; localStorage.removeItem('food-dest'); food.results = null; render(); }
  });
  $('#view').addEventListener('change', (e) => {
    if (e.target.id === 'outing-custom') { readCustomTheme(); return; }
    if (e.target.id === 'outing-place') { readOutPlace(); return; }
    if (e.target.id === 'land-select') { land.chosen = e.target.value; e.target.blur(); return render(); }
    if (e.target.id === 'look-file' && e.target.files?.[0]) { lookPhoto(e.target.files[0]); e.target.value = ''; return; }
    if (e.target.id === 'diary-photos') { const n = e.target.files?.length || 0; $('#diary-photo-count').textContent = n ? `${n} ${n === 1 ? 'bild vald' : 'bilder valda'}` : ''; }
  });
  $('#view').addEventListener('submit', (e) => {
    if (e.target.id === 'dest-form') { e.preventDefault(); $('#dest-input').blur(); return setFoodDest($('#dest-input').value); }
    if (e.target.id === 'own-form') { e.preventDefault(); return saveOwnForm(); }
    if (e.target.id === 'diary-form') { e.preventDefault(); return saveDiaryForm(); }
    if (e.target.id === 'group-form') {
      e.preventDefault();
      const n = $('#group-name').value.trim();
      if (!n) return;
      document.activeElement?.blur();
      cloud.createGroup(n).then((id) => { groupForm = false; render(); groupAction('invite', id); }).catch(() => speak('Gruppen kunde inte skapas just nu.', 'Fel'));
      return;
    }
    if (e.target.id === 'outing-form' || e.target.id === 'outing-place-form') { e.preventDefault(); document.activeElement?.blur(); unlockSpeech(); readOutPlace(); takeOutText(); return planOuting().then(showPlan); }
    if (e.target.id === 'trip-form') { e.preventDefault(); document.activeElement?.blur(); unlockSpeech(); return submitTrip(); }
    if (e.target.id !== 'ask-form') return;
    e.preventDefault();
    ask($('#ask-input').value);
  });
  $('#welcome-start').addEventListener('click', () => {
    localStorage.setItem('welcomed', '1');
    $('#welcome').hidden = true;
    unlockSpeech();
    whereAmI();
  });
  $('#welcome-x').addEventListener('click', () => $('#welcome-skip').click());
  $('#welcome-skip').addEventListener('click', () => { localStorage.setItem('welcomed', '1'); $('#welcome').hidden = true; render(); });
  $('#welcome-interests').addEventListener('click', (e) => { const b = e.target.closest('[data-interest]'); if (b) toggleInterest(b.dataset.interest); });
  renderInterests();
  $('#btn-intro').addEventListener('click', () => { $('#settings').close(); renderInterests(); $('#welcome').hidden = false; });
  $('#create').addEventListener('click', (e) => {
    const k = e.target.closest('[data-create]')?.dataset.create;
    if (!k) return;
    $('#create').close();
    startCreate(k);
  });
  $('#ask-quit-yes').addEventListener('click', () => { $('#ask-quit').close(); quitFn?.(); quitFn = null; });
  $('#btn-help').addEventListener('click', () => $('#help').showModal());
  $('#help-close').addEventListener('click', () => $('#help').close());
  initReports();
  initLogin({ cloud, esc });
  initTesta({ cloud, askLogin, spent: testOut, opened: () => loadAccess().then(() => { renderAccount(); render(); }) });
  $('#count-me').checked = countAnswer() === 'ja';
  $('#count-me').addEventListener('change', (e) => { setCount(e.target.checked); render(); });
  initSheets();
  $('#manual-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#manual-input').value.trim();
    if (!q) return;
    $('#manual-status').textContent = 'Söker…';
    try {
      const r = await nominatim(`search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`);
      if (!r.length) { $('#manual-status').textContent = 'Hittade ingen plats med det namnet.'; return; }
      $('#manual-status').textContent = '';
      $('#settings').close();
      state.manual = true;
      state.fact = undefined;
      setView('har');
      await loadPlace(Number(r[0].lat), Number(r[0].lon));
    } catch { $('#manual-status').textContent = 'Sökningen misslyckades. Kontrollera nätverket.'; }
  });
  $('#btn-gps').addEventListener('click', () => { state.manual = false; state.loadedAt = 0; $('#settings').close(); setView('har'); whereAmI(); });

  places.initPlaces({ esc, mapsUrl });
  initGoda({ state, esc, card, setView, distKm, bookBtn, partnerOn, city: () => cityName() || state.settlement?.name || '', games: guideGames, loadGames: loadGameShop, openGame, render, paidTours: tours.forSale, hasPaidTours: tours.hasPaid, openTour: tours.show });
  tours.initTours({ godaCard, state, trip, esc, cloud, ICON, render, setView, toast, speak, speakIn, spokenEnds, speakMore, stopSpeaking, isSpeaking, unlockSpeech, silentWav, showPlayer, hidePlayer, hushVoice,
    distKm, fmtDist, bearing, compassWord, walkDir, confirmDelete, askQuit, loadLeaflet, nominatim, getJSON, getPosition, translate, overpass: overpassNet, localVoice: (l) => { const v = voicesFor(i18n.LANGS[l]?.speech || l); return !v.length || v.some((a) => a.localService); }, tr: (s) => i18n.t(s, true), langs: i18n.LANGS, gkey: () => cloudCfg().gkey, canTranslate, openQuiz: openOwnQuiz, gate, askLogin });
  initOwnQuiz({ esc, heading, tr: (s) => i18n.t(s, true), confirmDelete, play: playOwnQuiz, mine: tours.ownQuiz, changed: () => { if (!quiz.qs && !quiz.loading) drawQuiz(); } });
  initGames({ state, askQuit, cloud, esc, render, setView, isSpeaking, stopSpeaking, showList: () => { tours.leaveMake(); trip.mode = 'turer'; trip.exp = 'spel'; setView('resa'); } });
  initLand({ state, getJSON, wikiApi, wikiUrl, addThumbs, translate, wdLangs, wdText, hasKey: canTranslate, cleanIntro, capFirst, esc, card, skeleton, listenBtn, moreBtn, render });
  initAccount();
  $('#account').addEventListener('toggle', (e) => { if (e.target.id === 'acct-mail') $('#acct-mail-box').innerHTML = e.target.open ? MAIL_FORM : ''; }, true);
  initCount({ lang: () => state.lang, view: () => state.view || 'har', speaking: () => isSpeaking(), busy: () => isSpeaking() || guide.on || walk.on || drive.on || tours.busy() || gamesBusy() });
  setView('har');
  if (!localStorage.getItem('welcomed')) $('#welcome').hidden = false;
  if (tours.openFromLink() || gamesFromLink()) $('#welcome').hidden = true;
  // Länken "skriv till oss" på integritetssidan.
  if (new URLSearchParams(location.search).has('synpunkt')) { history.replaceState(null, '', location.pathname); openReport('general'); }
  // Testläge: ?lat=..&lon=.. hoppar över GPS (bra för att prova andra platser).
  const params = new URLSearchParams(location.search);
  if (params.has('lat') && params.has('lon')) {
    state.manual = true;
    loadPlace(Number(params.get('lat')), Number(params.get('lon')));
  } else if (params.has('skapa')) startFromCreate();
  else begin();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(watchUpdates).catch(() => {});
  // Efter en automatisk uppdatering eller ett språkbyte: tillbaka till samma flik. En uppdatering säger också till.
  const after = sessionStorage.getItem('after-update');
  if (after) {
    sessionStorage.removeItem('after-update');
    let quiet = false;
    try { const a = JSON.parse(after); quiet = !!a.quiet; if (a.mode) trip.mode = a.mode; if (a.view && VIEWS[a.view]) setView(a.view); } catch { /* ok */ }
    if (!quiet) setTimeout(() => toast('✓ Appen är uppdaterad till senaste versionen'), 800);
  }
}

// ---------- Automatisk uppdatering ----------
// Appen frågar efter en ny version när den öppnas, när man kommer tillbaka till den och varje halvtimme.
// En ny version laddas in först när det inte stör: inte mitt i en uppläsning, reseguide, ljudguide eller ett formulär.
let updateReady = false;
function watchUpdates(reg) {
  const hadController = !!navigator.serviceWorker.controller;
  const check = () => reg.update().catch(() => {});
  setInterval(check, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { check(); if (updateReady) applyUpdate(); } });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // första installationen, inget att uppdatera
    updateReady = true;
    applyUpdate();
  });
}
function updateBusy() {
  const dialogOpen = [...document.querySelectorAll('dialog')].some((d) => d.open) || !$('#welcome')?.hidden;
  const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  return isSpeaking() || guide.on || walk.on || tours.busy() || gamesBusy() || !!voice.rec || dialogOpen || typing || ($('#go-now') && !$('#go-now').hidden) || outing.loading || whereBusy;
}
function applyUpdate() {
  if (!updateReady) return;
  if (updateBusy()) {
    // Försök igen om en stund, och visa en knapp så att man kan uppdatera själv.
    showUpdateBtn();
    clearTimeout(applyUpdate.t);
    applyUpdate.t = setTimeout(applyUpdate, 30000);
    return;
  }
  sessionStorage.setItem('after-update', JSON.stringify({ view: state.view, mode: trip.mode }));
  location.reload();
}
function showUpdateBtn() {
  if ($('#update-btn')) return;
  const b = document.createElement('button');
  b.id = 'update-btn'; b.className = 'update-btn'; b.type = 'button';
  b.textContent = 'Ny version finns · tryck för att uppdatera';
  b.addEventListener('click', () => { stopSpeaking(); if (guide.on) stopGuide(); if (walk.on) stopWalk(); sessionStorage.setItem('after-update', JSON.stringify({ view: state.view, mode: trip.mode })); location.reload(); });
  document.body.append(b);
}

// Språkfilen hämtas först, så att texterna är på rätt språk från början.
i18n.loadLang(resolveLang()).finally(() => {
  try { init(); } finally { requestAnimationFrame(window.showPage); }
});
