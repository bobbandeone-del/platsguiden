// Turer & äventyr: användare skapar egna turer och spel steg för steg, delar dem och går varandras.
// Allt som rör turer ligger här. app.js skickar in sina hjälpfunktioner via initTours(ctx).
//   Egna turer sparas i telefonen (localStorage 'my-tours') och, om man är inloggad, i kontot.
//   Bilder och inspelad röst sparas i IndexedDB 'platsguiden-turer'.

import * as store from './tours-cloud.js?v=14';
import { initGifts, giftOffer, viewGift, viewReceipt, canRegret, regretBox, boughtCards, giftActions, giftForms, giftFromLink, afterRender } from './tours-gift.js?v=4';
import { usePrices, currency, priceOf, levels, creatorGets, about, cash, PRICES } from './priser.js?v=1';
import { useLang, landField, landStop, termsLine, buyInfo, TERMS } from './kop.js?v=1';
import * as invites from './tour-invite.js?v=2';
import { START, HOUSE, byUs, initTourLang, loc, langsOf, nameOf, aiName, hasLang, listLang, setListLang, setTourLang, pickedLang, keepText, cost, tourNames, translateTour } from './tour-lang.js?v=21';
import { icon, tile } from './icons.js?v=2';
import { shortList, shortChips, fold } from './lists.js?v=2';
import { earnCard, idolCard, BLOCKS, TEMPLATES, CHALLENGES, MAX_ORDER, newChallenge, blockOf, buildSteps, toNumber, closeEnough, orderItems, rightOrder, shuffled, challengeReady } from './blocks.js?v=12';
import { AR_ITEMS, arItem, openAR, preloadAR } from './ar.js?v=2';
import { hasPrep, prepCard, tick as tickPrep } from './prep.js?v=1';
import { mystery } from './mystery.js?v=1';
import { mordPack } from './innehall/mord.js?v=1';
import * as offline from './tour-offline.js?v=1';
import { mapLayer } from './tour-map.js?v=1';
import { collect, buildZip, saveFile, needsTap } from './tour-export.js?v=3';
import * as net from './room-cloud.js?v=9';
import * as room from './room.js?v=11';
import { rolegame } from './rollspel.js?v=1';
import { MAX_REC_S, MAX_FILE, REC_BITS, clock as fmtClock, dataToBlob, checkFile } from './tour-audio.js?v=1';

let x = null; // hjälpfunktioner från app.js
const $ = (s) => document.querySelector(s);
const esc = (s) => x.esc(s);
const user = () => x.cloud.account.user;

// Typ: vad det är (en per upplevelse). Tema: vad det handlar om (högst tre).
export const TYPES = [['guide', 'Guidad tur'], ['spel', 'Spel'], ['skattjakt', 'Skattjakt'], ['quiz', 'Quiz'], ['berattelse', 'Berättelse'], ['upplevelse', 'Upplevelse'], ['annat', 'Annat']];
export const THEMES = [['fotspar', 'feet', 'Idolers fotspår'], ['historia', 'museum', 'Historia'], ['spok', 'ghost', 'Spöken och mystik'], ['brott', 'search', 'Brott och deckare'], ['natur', 'tree', 'Natur'], ['mat', 'food', 'Mat och dryck'], ['konst', 'art', 'Konst och arkitektur'],
  ['musik', 'film', 'Musik och film'], ['barn', 'kid', 'Barn och familj'], ['fest', 'party', 'Fest'], ['romantik', 'heart', 'Romantik'], ['liv', 'book', 'Livet och släkten'], ['kul', 'smile', 'Kul'], ['annat', 'spark', 'Annat tema']];
const MAX_THEMES = 3;
const IDOL = 'fotspar'; // temat som lyfts fram i idolCard (blocks.js)
// Äldre turer hade 'kul' bland typerna och inget tema.
const typesOf = (t) => TYPES.map(([k]) => k).filter((k) => Array.isArray(t.types) && t.types.includes(k));
const themesOf = (t) => THEMES.map(([k]) => k).filter((k) => (Array.isArray(t.themes) && t.themes.includes(k)) || (k === 'kul' && Array.isArray(t.types) && t.types.includes('kul'))).slice(0, MAX_THEMES);
const themeText = ([, ic, label]) => `${icon(ic)}<span>${label}</span>`;
// Vem som har gjort upplevelsen: vi, eller någon som har skapat den i appen.
const makerBadge = (t) => (t.src !== 'market' ? '' : `<span class="badge no-i18n ${byUs(t) ? 'tur-us">Storiway' : 'tur-creator">Storiway Creator'}</span>`);
const classBadges = (t) => (t.ar ? '<span class="badge">Kameraspel</span>' : '') + TYPES.filter(([k]) => typesOf(t).includes(k)).map(([, l]) => `<span class="badge">${l}</span>`).join('') + THEMES.filter(([k]) => themesOf(t).includes(k)).map((a) => `<span class="badge">${themeText(a)}</span>`).join('');
const ARRIVE = { walk: 45, drive: 200 }; // meter
const MAX_ITEMS = 5; // föremål per stopp (ar.js)
const MAX_STEPS = 40;
const SITE = 'https://storiway.com/'; // delningslänkar och kreatörssidor (web/worker.js)
const newId = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { x.toast('Telefonens lagring är full. Ta bort något och försök igen.'); return false; } };

const T = { screen: 'list', tab: 'hitta', type: '', theme: '', free: false, gratis: false, maker: '', house: null, q: '', market: read('tours-market', []), loading: false, error: '', open: null, reviews: null, pending: null, consent: false, rating: null, reject: false, sales: null, buy: undefined, bought: null, seller: null, agree: false };
let E = null; // turen som redigeras: { id, page, results, recording }
let P = read('tour-play', null); // turen som spelas. P.room = { code, pid, host, ... } när en grupp spelar på var sin telefon, G är då rummet i nätet
let G = null, unlisten = null;
let R = null; // gruppspelet man håller på att starta eller gå med i, se room.js
let here = null, watch = null, lock = null, recorder = null;
let clock = null; // tidsgränsen som räknas ned: { step, end, timer }

// ---------- Bilder och ljud i telefonen ----------

const idb = () => new Promise((ok, fail) => {
  const r = indexedDB.open('platsguiden-turer', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('media');
  r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
});
async function mediaRun(mode, fn) {
  const db = await idb();
  try { return await new Promise((ok, fail) => { const t = db.transaction('media', mode); const q = fn(t.objectStore('media')); t.oncomplete = () => ok(q?.result ?? null); t.onerror = () => fail(t.error); t.onabort = () => fail(t.error); }); } finally { db.close(); }
}
const mediaCache = new Map();
const mediaPut = (k, v) => { mediaCache.set(k, v); return mediaRun('readwrite', (s) => s.put(v, k)); };
const mediaDel = (k) => { mediaCache.delete(k); return mediaRun('readwrite', (s) => s.delete(k)).catch(() => {}); };
// where: own (mina), tours (delad via länk) eller market (granskad). Versionen gör att en ändrad tur hämtas på nytt.
const mediaKey = (t, step, kind) => (t.src === 'own' ? `own:${t.id}:${step}:${kind}` : `${t.src}:${t.id}:${t.updatedAt || 0}:${step}:${kind}`);
async function getMedia(t, step, kind) {
  const k = mediaKey(t, step, kind);
  if (mediaCache.has(k)) return mediaCache.get(k);
  let v = await mediaRun('readonly', (s) => s.get(k)).catch(() => null);
  if (!v && (t.src !== 'own' || user())) {
    // Är turen nedladdad finns allt redan här. Då väntar den inte på ett dåligt nät för något som troligen saknas.
    const got = offline.has(t);
    if (got && !offline.online()) return null;
    const net = store.getMedia(t.src === 'own' ? 'tours' : t.src, t.id, store.mediaId(step, kind)).catch(() => null);
    v = await (got ? Promise.race([net, new Promise((ok) => { setTimeout(ok, 4000, null); })]) : net);
    if (v) mediaPut(k, v).catch(() => {});
  }
  if (v) mediaCache.set(k, v);
  return v;
}
// Bild och ljud som hör till ett steg. b0 och b1 är bilderna på den riktiga platsen eller personen (pics).
const kindsOf = (s) => [...['img', 'aud', 'snd'].filter((k) => s[k]), ...(s.pics || []).map((_, i) => `b${i}`)];
// Allt utom texten som hör till turen (t från loc): det som hämtas i förväg och följer med en nedladdning. Varje rad är det som getMedia vill ha.
const mediaOf = (t) => t.steps.flatMap((s) => [...kindsOf(s).map((k) => [s.id, k]), ...(narrated(t) ? [[narrId(t.lang), s.id]] : [])]);
// Kopian av bild och ljud för en tur som man inte längre får se.
function purge(id) {
  offline.gone(id);
  const p = `tours:${id}:`;
  for (const k of mediaCache.keys()) if (k.startsWith(p)) mediaCache.delete(k);
  mediaRun('readwrite', (s) => s.delete(IDBKeyRange.bound(p, `${p}\uffff`))).catch(() => {});
  if (P?.tour.id === id && P.tour.src === 'tours') stopPlay();
}
function hydrate() {
  if (P) document.querySelectorAll('[data-tshot]').forEach(async (el) => { const k = shotKey(Number(el.dataset.tshot)); const v = mediaCache.get(k) || await mediaRun('readonly', (s) => s.get(k)).catch(() => null); if (v && el.isConnected) el.src = v; });
  document.querySelectorAll('[data-tmedia]:not([data-ok])').forEach(async (el) => {
    el.dataset.ok = '1';
    const t = E ? { ...getMine(E.id), src: 'own' } : P && T.screen === 'play' ? P.tour : T.open;
    const v = t && await getMedia(t, el.dataset.tmedia, el.dataset.kind || 'img');
    if (v && /^data:image\//.test(v) && el.isConnected) { el.src = v; (el.closest('figure') || el).hidden = false; }
  });
}
const blobToData = (b) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(b); });
async function photoData(file) {
  const bmp = await createImageBitmap(file);
  const draw = (max, q) => {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  };
  let img = draw(1200, 0.75);
  for (const [m, q] of [[1000, 0.65], [800, 0.55]]) if (img.length > 400000) img = draw(m, q);
  return { img, thumb: draw(200, 0.6) };
}

// ---------- Mina turer ----------

const getAll = () => read('my-tours', []);
const getMine = (id) => getAll().find((t) => t.id === id) || null;
function putMine(t, touch = true) {
  if (touch) t.updatedAt = Date.now();
  const l = getAll(), i = l.findIndex((a) => a.id === t.id);
  if (i < 0) l.unshift(t); else l[i] = t;
  write('my-tours', l);
  if (touch) scheduleSave(t.id);
}
const newStep = () => ({ id: newId(6), name: '', lat: null, lon: null, story: '', img: false, aud: false, ch: null, ar: null, free: false });
// En orörd eller tom upplevelse sparas inte. Det som mallen har fyllt i räknas inte, och inte en utmaning utan innehåll.
const isEmpty = (t) => (!!t.fresh && t.fresh === t.updatedAt) || (!t.title.trim() && !t.desc.trim() && t.steps.every((s) => !s.name.trim() && !s.story.trim() && !placed(s) && !s.img && !s.aud && !s.ar && !s.ch?.q?.trim() && !s.ch?.answer?.trim() && !s.ch?.options?.some((o) => o.trim())));
const newTour = (tpl = TEMPLATES[0]) => ({ id: newId(), title: '', desc: '', roles: [], players: { min: 2, max: 8 }, mole: '', types: [...tpl.types], themes: [...tpl.themes || []], mode: 'walk', secret: !!tpl.secret, lang: x.state.lang, city: '', country: '', price: 0, steps: buildSteps(tpl, newStep, x.tr), shared: false, audience: tpl.audience || '', review: 'none', note: '', thumb: '', updatedAt: Date.now(), savedAt: 0, dirty: [] });

// Sparar i kontot en stund efter den senaste ändringen.
const timers = {};
function scheduleSave(id) {
  if (!user()) return;
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => saveNow(id).catch(() => {}), 2500);
}
const saving = {};
function saveNow(id) {
  clearTimeout(timers[id]);
  saving[id] = (saving[id] || Promise.resolve()).catch(() => {}).then(() => doSave(id));
  return saving[id];
}
async function doSave(id) {
  const t = getMine(id);
  if (!t || !user() || (t.by && t.by !== user().uid) || (!t.savedAt && isEmpty(t))) return;
  const dirty = t.dirty || [];
  const media = [], remove = [];
  for (const d of dirty) {
    const [step, kind] = d.split('_');
    const v = await getMedia({ id, src: 'own' }, step, kind);
    if (v && t.steps.some((s) => s.id === step && s[kind])) media.push({ id: d, data: v }); else remove.push(d);
  }
  await store.saveTour(t, { media, remove });
  const cur = getMine(id);
  if (!cur) return;
  cur.savedAt = t.updatedAt; cur.by = user().uid;
  cur.dirty = (cur.dirty || []).filter((d) => !dirty.includes(d));
  putMine(cur, false);
}
// Slår ihop telefonens och kontots turer. Den som ändrades senast gäller; det som tagits bort i kontot tas bort här.
let synced = '';
async function syncMine() {
  if (!user()) return;
  const cloudTours = await store.myTours();
  const me = user().uid;
  const local = getAll();
  const out = [];
  for (const c of cloudTours) {
    const l = local.find((t) => t.id === c.id);
    // Valt "bara inbjudna" i telefonen: kontots äldre uppgift om granskning gäller inte längre.
    if (l && l.updatedAt > c.updatedAt && l.audience === 'invited' && c.review !== 'blocked') { out.push({ ...l, by: me, note: c.note || '' }); scheduleSave(l.id); }
    else if (l && l.updatedAt > c.updatedAt) { out.push({ ...l, by: me, review: c.review === 'pending' && l.review === 'none' ? l.review : c.review, note: c.note || '' }); scheduleSave(l.id); }
    else out.push({ ...c, src: undefined, owner: undefined, ownerName: undefined, by: me, savedAt: c.updatedAt, dirty: [] });
  }
  for (const l of local) if (!cloudTours.some((c) => c.id === l.id)) {
    if (l.by && l.by !== me) out.push(l);       // hör till ett annat konto i samma telefon
    else if (!l.savedAt && (!isEmpty(l) || E?.id === l.id)) { out.push(l); scheduleSave(l.id); } // ny, inte sparad än
  }
  write('my-tours', out.sort((a, b) => b.updatedAt - a.updatedAt));
  synced = me;
}

// ---------- Köp och försäljning ----------

// Dit kan ett svenskt företag betala ut med Stripe Connect (docs.stripe.com/connect/cross-border-payouts, dec 2026).
const COUNTRIES = 'se,no,dk,fi,ee,lv,lt,pl,de,at,nl,be,lu,fr,es,pt,it,gr,cy,mt,ie,cz,sk,hu,si,hr,ro,bg,li,ch,gb,us,ca,au,sg'.split(',');
const PAYS = 'Pengar kan betalas ut till konton i EU, Norge, Liechtenstein, Schweiz, Storbritannien, USA, Kanada, Australien och Singapore. I andra länder kan du lägga upp gratis turer, men inte sälja än.';
// Försäljningen är dold tills den slås på i databasen. I testläge syns den bara för granskare.
const salesOn = () => !!T.sales?.on || (!!T.sales?.test && x.cloud.account.admin);
// Granskaren öppnar allt utan att köpa. I testläget visas köpet ändå, så att det går att prova med Stripes testkort.
const trying = (t) => mustBuy(t) && x.cloud.account.admin && !!T.sales?.test && !T.sales.on;
const kr = (ore) => `${(ore / 100).toLocaleString('sv-SE', { minimumFractionDigits: ore % 100 ? 2 : 0, maximumFractionDigits: 2 })} kr`;
// Priset väljs bland jämna nivåer, som finns i alla språks valutor (priser.js). Det sparas som nivån i kronor.
const priceField = (t) => `<label>Pris<select class="tur-in" data-turbox="price"><option value="0">Gratis</option>${levels.map((p) => `<option class="no-i18n" value="${p}" ${t.price === p ? 'selected' : ''}>${priceOf(p)}</option>`).join('')}</select></label>
      ${help(t.price ? `Du får ungefär ${creatorGets(t.price, T.sales?.vat)} för varje köp.` : '')}${help('Du får hälften av det som är kvar när moms och kortavgift är dragna. Storiway får den andra hälften.')}${help('Den som köper ser priset i sitt eget språks valuta.')}${capText()}${help(PAYS)}`;
async function loadSales() {
  if (T.sales || T.salesBusy) return;
  T.salesBusy = true;
  try { T.sales = await store.salesConfig(); if (salesOn()) draw(); } catch { /* provas igen nästa gång */ }
  T.salesBusy = false;
}
const mustBuy = (t) => t.src === 'market' && t.price > 0 && t.owner !== user()?.uid;
async function loadBuy(id) {
  T.buyFor = user()?.uid;
  const b = user() ? await store.getPurchase(id).catch(() => null) : null;
  if (b && T.paying === id) T.paying = '';
  if (T.open?.id === id) T.buy = b;
  return b;
}
async function loadSeller() {
  if (T.sellerBusy) return;
  T.sellerBusy = true;
  try { T.seller = getAll().some((t) => t.price > 0) || await store.isSeller() ? await store.sellerEarnings() : {}; } catch { T.seller = { error: true }; }
  T.sellerBusy = false; T.sellerFor = user()?.uid;
  draw();
}
// En köper och hela gruppen spelar med på varsin telefon.
const groupLine = (t) => `<p class="tur-group"><b>Priset gäller hela gruppen, inte per person.</b> <span>Upp till ${t.roles?.length ? room.cleanPlayers(t.players).max : net.MAX_PLAYERS} kan spela med på varsin telefon.</span> <span>De andra behöver varken köpa eller ha konto.</span></p>`;
const groupHow = '<p class="meta">Så spelar ni tillsammans: öppna turen, tryck på Spela tillsammans och skicka länken till de andra.</p>';
function buyPanel(t) {
  const b = T.buy;
  if (b === undefined) return '<div class="card"><p class="meta">Hämtar…</p></div>';
  if (b?.started) return '';
  if (b?.gift) return `<div class="card tur-buy"><h2>🎁 Du har fått turen i present</h2><p>Öppna den när det passar dig.</p>${groupHow}<button type="button" class="primary" data-tur="unlock">Öppna turen</button></div>`;
  if (b) return `<div class="card tur-buy"><h2>Du har köpt turen</h2><p>När du öppnar turen får du hela innehållet direkt, och då kan du inte längre ångra köpet.</p><p class="meta">Är det något fel på innehållet kan du klaga även efter att du har öppnat det.</p>${groupHow}
      <label class="tur-check"><input type="checkbox" data-turbox="agree" ${T.agree ? 'checked' : ''}><span>Jag vill öppna turen nu och godkänner att ångerrätten upphör.</span></label>
      <button type="button" class="primary" data-tur="unlock">Öppna turen</button>
      ${canRegret(b) ? regretBox(b) : ''}</div>`;
  if (T.paying === t.id) return '<div class="card"><h2>Betalningen behandlas</h2><p class="meta">Turen låses upp här om en liten stund.</p><button type="button" class="link" data-tur="open" data-id="'.concat(esc(t.id), '">Uppdatera</button></div>');
  if (!salesOn() || t.status !== 'live') return '<div class="card"><p class="meta">Turen går inte att köpa just nu.</p></div>';
  return `<div class="card tur-buy">${groupLine(t)}${user() ? `${landField(T.sales)}<button type="button" class="primary" data-tur="buy">Köp och betala ${priceOf(t.price)}</button>` : `<p>Logga in för att köpa turen för ${priceOf(t.price)}.</p><button type="button" class="primary" data-acct="open">Logga in</button>`}
      <p class="meta"><span>Priset är med moms. Du betalar på Stripes säkra sida.</span> <span>Du kan ångra köpet i 14 dagar så länge du inte har öppnat turen.</span></p>${termsLine}
      ${T.sales.company ? `<p class="meta"><span>Säljare:</span> <span class="no-i18n">${esc(T.sales.company)}</span></p>` : ''}</div>`;
}
// Tillfälligt tak på skaparens intäkter. Samma värden som i firebase/functions/sales.js, och config/sales går före.
const capText = () => {
  const cap = T.sales?.cap ?? 990, free = T.sales?.capFree ?? ['us', 'ca', 'au', 'sg'];
  if (!(cap > 0) || (T.seller?.ready && !T.seller.cap)) return '';
  const lands = free.length ? new Intl.ListFormat(x.state.lang, { type: 'conjunction' }).format(free.map(countryName)) : '';
  return `${help(`Tillfälligt tak: du kan få högst ${about(cap)} per kalenderår, tills skattereglerna är utredda.`)}${help('När taket är nått pausas försäljningen. Gratis turer kan du alltid lägga upp.')}${lands ? help(`Taket gäller inte om du bor i något av de här länderna: ${esc(lands)}.`) : ''}`;
};
const connectForm = () => `<form data-turform="seller" class="own-form"><label>Land där du bor eller har ditt företag<select class="tur-in no-i18n" name="country">${COUNTRIES.map((c) => `<option value="${c}">${esc(countryName(c))}</option>`).join('')}</select></label>${capText()}${help(PAYS)}<label class="tur-check"><input type="checkbox" name="terms"><span>Jag är minst 18 år, är inte momsregistrerad och godkänner villkoren för den som säljer.</span></label><p class="meta"><a href="villkor.html?salja" target="_blank" rel="noopener">Läs villkoren</a></p><button class="primary small">Koppla utbetalning</button></form>`;
const countryName = (c) => { try { return new Intl.DisplayNames([x.state.lang], { type: 'region' }).of(c.toUpperCase()); } catch { return c.toUpperCase(); } };
function sellerPanel() {
  const s = T.seller;
  if (!s) return '<p class="meta">Hämtar…</p>';
  if (s.error) return '<p class="meta err">Kunde inte hämta uppgifterna. Kontrollera nätet.</p><button type="button" class="link" data-tur="seller-reload">Försök igen</button>';
  if (s.ready) return '<button type="button" class="link" data-tur="seller-open">Öppna utbetalningskontot</button>';
  if (s.started) return '<p>Stripe behöver fler uppgifter innan du kan ta betalt.</p><button type="button" class="primary" data-tur="seller-open">Fortsätt hos Stripe</button>';
  return `<p>För att ta betalt kopplar du ett bankkonto hos Stripe, som sköter betalningarna. Appen ser aldrig dina bankuppgifter.</p>${connectForm()}`;
}
function earningsCard() {
  const s = T.seller;
  if (!s) return '';
  if (!s.error && !s.started && !getAll().some((t) => t.price > 0)) return '';
  const rows = Object.values(s.tours || {}).map((t) => `<tr><td class="no-i18n">${esc(t.title)}</td><td>${t.sold}</td><td>${kr(t.creator)}</td></tr>`).join('');
  return `<div class="card"><h2>Dina intäkter</h2>${s.sold ? `<div class="tur-money"><p><b>${kr(s.waiting)}</b><span class="meta">På väg till dig</span></p><p><b>${kr(s.paid)}</b><span class="meta">Utbetalt</span></p>${s.held ? `<p><b>${kr(s.held)}</b><span class="meta">Hålls inne</span></p>` : ''}</div>
      <table class="tur-table"><thead><tr><th>Tur</th><th>Sålda</th><th>Din del</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
      <p class="meta">Pengarna betalas ut den första i månaden när du har tjänat minst 300 kr. De tre första utbetalningarna väntar vi 60 dagar efter varje köp, sedan 20 dagar.</p>${s.cap ? `<p class="meta">Använt av årets tak: ${about(s.cap.used / 100)} av ${about(s.cap.limit / 100)}.</p>${s.cap.paused.length ? `<p><b>Taket är nått, så försäljningen är pausad för:</b> <span class="no-i18n">${esc(s.cap.paused.join(', '))}</span></p>` : ''}` : ''}${sellerPanel()}</div>`;
}

// ---------- Mått och text ----------

// Turer från andra kan innehålla vad som helst. Här görs fälten om till väntade typer innan de visas.
const str = (v, n) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(v) ? v : 0);
function cleanAr(a) {
  const items = (Array.isArray(a?.items) ? a.items : []).filter((i) => AR_ITEMS.some(([k]) => k === i?.k)).slice(0, MAX_ITEMS)
    .map((i) => ({ k: i.k, text: str(i.text, 300), dir: Number.isFinite(i.dir) ? i.dir : null, dist: Number.isFinite(i.dist) ? Math.min(7, Math.max(1.5, i.dist)) : null }));
  return items.length ? { cam: a.cam !== false, items } : null;
}
// Bilder från Wikimedia Commons på den riktiga platsen eller personen: { k: sort, y: år, n: namn, f: filens namn, by: fotograf, l: licens, lu: länk till licensen }.
const PIC_KINDS = { now: 'Nyare bild', then: 'Äldre bild', art: 'Konstverk', who: '' };
const cleanPics = (a) => (Array.isArray(a) ? a : []).slice(0, 2).map((p) => ({ k: Object.hasOwn(PIC_KINDS, p?.k) ? p.k : 'now', y: str(p?.y, 12), n: str(p?.n, 80), f: str(p?.f, 240), by: str(p?.by, 120), l: str(p?.l, 60), lu: /^https:\/\//.test(p?.lu || '') ? str(p.lu, 200) : '' }));
// Visas först när bilden har hämtats. Saknas den syns varken ruta eller text.
function picsHtml(s) {
  if (!s.pics?.length) return '';
  const a = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  return `<div class="tur-pics">${s.pics.map((p, i) => `<figure hidden><img data-tmedia="${esc(s.id)}" data-kind="b${i}" alt="${esc(p.n || s.name)}"><figcaption>${PIC_KINDS[p.k] ? `<span>${PIC_KINDS[p.k]}</span>` : ''}<span class="no-i18n">${p.n ? `${PIC_KINDS[p.k] ? ': ' : ''}${esc(p.n)}` : ''}${p.y ? `, ${esc(p.y)}` : ''}</span><small><span class="no-i18n">${p.by ? `${esc(p.by)} · ` : ''}${p.lu ? a(p.lu, p.l) : esc(p.l)} · ${a(`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.f.replace(/ /g, '_'))}`, 'Wikimedia Commons')}</span>${p.lu ? ' · <span>Förminskad</span>' : ''}</small></figcaption></figure>`).join('')}</div>`;
}
function cleanStep(s) {
  const c = s?.ch, type = CHALLENGES.some(([k]) => k === c?.type) ? c.type : '';
  return { id: /^[a-z0-9]{1,20}$/.test(s?.id) ? s.id : 'x', name: str(s?.name, 120), story: str(s?.story, 6000), lat: Number.isFinite(s?.lat) ? s.lat : null, lon: Number.isFinite(s?.lon) ? s.lon : null, free: s?.free === true, img: s?.img === true, aud: s?.aud === true, snd: str(s?.snd, 200), pics: cleanPics(s?.pics), ar: cleanAr(s?.ar), clues: room.cleanClues(s?.clues),
    ch: type ? { type, q: str(c.q, 500), hint: str(c.hint, 200), answer: str(c.answer, 200), pts: num(c.pts), correct: num(c.correct), tol: num(c.tol), secs: Math.min(3600, Math.max(0, num(c.secs))), photo: c.photo === true, options: (Array.isArray(c.options) ? c.options : []).slice(0, MAX_ORDER).map((o) => str(o, 120)) } : null };
}
function clean(t) {
  const n = {};
  for (const k of ['lat', 'lon', 'km', 'mins', 'stops', 'free', 'games', 'ar', 'ratingSum', 'ratingCount', 'price', 'pics', 'updatedAt']) n[k] = num(t[k]);
  return { ...t, ...n, title: str(t.title, 120), desc: str(t.desc, 3000), city: str(t.city, 100), country: str(t.country, 100), lang: str(t.lang, 5) || 'sv', mode: t.mode === 'drive' ? 'drive' : 'walk', secret: t.secret === true, ownerName: str(t.ownerName, 60), about: str(t.about, 60), narr: /^[A-Za-z]{2,30}$/.test(t.narr || '') ? t.narr : '', thumb: str(t.thumb, 60000),
    tr: Object.fromEntries(Object.entries(t.tr || {}).filter(([l]) => Object.hasOwn(x.langs, l)).map(([l, v]) => [l, str(v, 200)])),
    types: typesOf(t), themes: themesOf(t), roles: room.cleanRoles(t.roles), players: room.cleanPlayers(t.players), mole: str(t.mole, 600),
    txt: Object.fromEntries(Object.entries(t.txt || {}).filter(([l]) => Object.hasOwn(x.langs, l)).map(([l, v]) => [l, { desc: str(v?.desc, 3000), country: str(v?.country, 100), head: (Array.isArray(v?.head) ? v.head : []).slice(0, 17).map((a) => str(a, 600)) }])), ...(Array.isArray(t.steps) ? { steps: t.steps.map(cleanStep) } : {}) };
}

// free: steget behöver ingen plats, även om en plats har valts tidigare.
const placed = (s) => !s.free && Number.isFinite(s.lat) && Number.isFinite(s.lon);
function measures(t) {
  const st = t.steps.filter(placed);
  let km = 0;
  for (let i = 1; i < st.length; i++) km += x.distKm(st[i - 1].lat, st[i - 1].lon, st[i].lat, st[i].lon) * 1.25;
  const mins = Math.max(5, Math.round((km / (t.mode === 'drive' ? 50 : 4.5) * 60 + t.steps.reduce((a, s) => a + (!s.free ? 5 : s.ch ? 2 : 3) + (Object.keys(s.clues || {}).length ? 4 : 0), 0)) / 5) * 5);
  return { km: Math.round(km * 10) / 10, mins, stops: t.steps.length, free: t.steps.filter((s) => s.free).length, games: t.steps.filter((s) => s.ch).length, ar: t.steps.filter((s) => s.ar?.cam && s.ar.items.length).length, lat: st[0]?.lat ?? 0, lon: st[0]?.lon ?? 0 };
}
const cardOf = (t) => ({ title: t.title, desc: t.desc, types: typesOf(t), themes: themesOf(t), mode: t.mode, secret: !!t.secret, lang: t.lang, city: t.city || '', country: t.country || '', price: t.price || 0, thumb: t.thumb || '', cover: t.steps.find((s) => s.img)?.id || '', roles: room.cleanRoles(t.roles), players: room.cleanPlayers(t.players), mole: t.mole || '', ...measures(t) });
const fmtTime = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} tim${m % 60 ? ` ${m % 60} min` : ''}`);
const stars = (sum, n) => (n ? `★ ${(sum / n).toFixed(1).replace('.', ',')} (${n})` : '');
const chip = (label, on, attrs) => `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attrs}>${label}</button>`;
const distTo = (t) => (x.state.lat != null && t.lat ? x.distKm(x.state.lat, x.state.lon, t.lat, t.lon) : null);
const listen = (step) => `<button type="button" class="listen" data-tur="hear" data-s="${esc(step)}">${x.ICON.speaker}Lyssna</button>`;
const back = (to, label = 'Tillbaka') => `<button type="button" class="link tur-back" data-tur="${to}">‹ ${label}</button>`;
const anywhere = (t) => t.free > 0 && t.free === t.stops; // ingen del har en plats
const metaRow = (t) => [t.price ? priceOf(t.price) : t.src === 'market' ? 'Gratis' : '', t.city, t.free ? (t.stops === 1 ? '1 del' : `${t.stops} delar`) : `${t.stops} stopp`, t.km ? `${String(t.km).replace('.', ',')} km` : '', fmtTime(t.mins), anywhere(t) ? 'var som helst' : t.mode === 'drive' ? 'med bil' : 'till fots'].filter(Boolean)
  .map((p, i) => (i === 0 && t.price ? `<b class="no-i18n tur-price">${esc(p)}</b>` : p === t.city ? `<span class="no-i18n">${esc(p)}</span>` : `<span>${esc(p)}</span>`)).join('<i> · </i>');
const shareUrl = (id) => `${SITE}t/${id}`;

function draw(top = false) {
  if (document.activeElement && $('#view')?.contains(document.activeElement)) document.activeElement.blur();
  if (x.state.view !== 'resa' || x.trip.mode !== 'turer') return;
  x.render();
  if (top) $('#view').scrollTop = 0;
}
function go(screen, extra = {}) { if (E) clearSearch(); if (screen !== 'play') pausePlay(); else if (P?.left) { delete P.left; savePlay(); } Object.assign(T, { screen, error: '' }, extra); if (screen !== 'edit') stopRec(false); draw(true); }

// ---------- Listan ----------

async function loadMarket() {
  if (T.loading) return;
  T.loading = true; T.error = '';
  try {
    const [list] = await Promise.all([store.listMarket(), store.loadVerified().catch(() => {})]);
    T.market = list.map(clean);
    T.loadedAt = Date.now();
    // De närmaste sparas i telefonen, med bild bara för de första så att lagringen räcker.
    const keepers = T.market.map((t) => ({ t, d: distTo(t) })).sort((a, b) => far(a) - far(b)).slice(0, 150).map(({ t }, i) => (i < 20 ? t : { ...t, thumb: '' }));
    if (write('tours-market', keepers)) write('tours-market-at', keepers.length < T.market.length ? 0 : T.loadedAt);
  } catch { T.error = T.market.length ? '' : 'Kunde inte hämta upplevelserna. Kontrollera nätet och försök igen.'; T.loadedAt = Date.now(); }
  T.loading = false;
  if (x.state.view === 'har') return x.render();
  if (T.screen === 'list' && T.tab === 'hitta') { const el = $('#tur-langs'); if (el) el.innerHTML = langPick(); redrawList(); }
}
async function loadMineTab() {
  if (!user() || T.mineBusy) return;
  T.mineBusy = true;
  try { await syncMine(); [T.bought, T.gifts, T.receipts] = await Promise.all([store.myPurchases(), store.myGifts(), store.myReceipts()]); if (x.cloud.account.admin) { await store.loadVerified().catch(() => {}); T.verify = await store.waitingVerify(); T.pending = (await store.pendingTours()).map(clean); T.house = (await store.waitingTours(HOUSE)).map(clean); } } catch { /* visar telefonens */ }
  T.mineBusy = false; T.mineAt = Date.now();
  if (T.screen === 'list' && (T.tab === 'mina' || T.bought?.length || T.gifts?.length || T.receipts?.length)) draw();
}
// Det som går att göra var som helst kommer efter det som finns inom 50 km.
const far = ({ t, d }) => d ?? (anywhere(t) ? 50 : 1e9);
function found() {
  const q = T.q.trim().toLowerCase();
  const l = listLang(), text = (t) => `${t.title} ${t.desc} ${t.city} ${t.country}`;
  return T.market.filter((t) => (!T.free || anywhere(t)) && (!T.gratis || !t.price) && (!T.maker || (T.maker === 'vi') === byUs(t)) && (!T.type || typesOf(t).includes(T.type)) && (!T.theme || themesOf(t).includes(T.theme)) && (!l || langsOf(t).includes(l)) && (!q || `${text(t)} ${text(loc(t))}`.toLowerCase().includes(q)))
    .map((t) => ({ t, d: distTo(t) })).sort((a, b) => far(a) - far(b));
}
// Temat säger mest om innehållet, sedan typen.
const TYPE_ICONS = [['skattjakt', 'chest'], ['quiz', 'quiz'], ['berattelse', 'book'], ['spel', 'game']];
const iconOf = (t) => THEMES.find(([k]) => k !== 'kul' && k !== 'annat' && themesOf(t).includes(k))?.[1] || TYPE_ICONS.find(([k]) => t.types.includes(k))?.[1] || 'play';
// Märkningen beskriver texten på kortet (t är turen från loc): översatt, ej översatt till appens språk, eller visad på ett annat språk som man har valt.
const langBadge = (t) => (t.from && t.owner !== HOUSE ? '<span class="badge tur-lang">Översatt</span>' : t.src !== 'market' || t.lang === x.state.lang ? ''
  : hasLang(t, x.state.lang) ? `<span class="badge tur-lang no-i18n">${esc(nameOf(t.lang))}</span>` : `<span class="badge tur-lang">Inte översatt: ${aiName(t.lang)}</span>`);
const cardWait = '<div class="tur-card" aria-busy="true"><span class="tur-ph" aria-hidden="true"></span><span class="tur-txt"><span class="skeleton"></span><span class="skeleton" style="width:60%"></span></span></div>';
const cardHtml = (raw, d, badge = '') => { const t = loc(raw); if (raw.src !== 'own' && offline.packOf(raw)) badge += '<span class="badge">Nedladdad</span>'; return t.waiting ? cardWait : `<button type="button" class="tur-card" data-tur="open" data-id="${esc(t.id)}">
    ${/^data:image\//.test(t.thumb || '') ? `<img src="${esc(t.thumb)}" alt="">` : `<span class="tur-ph" aria-hidden="true">${icon(iconOf(t))}</span>`}
    <span class="tur-txt"><b class="no-i18n">${esc(t.title.trim() || x.tr('Utan namn'))}</b><span class="meta">${metaRow(t)}</span>
    <span class="meta">${badge}${makerBadge(t)}${langBadge(t)}${classBadges(t)}${t.ratingCount ? `<span class="tur-stars">${stars(t.ratingSum, t.ratingCount)}</span>` : t.src === 'market' ? '<span>Inget betyg än</span>' : ''}${d != null ? `<span>${x.fmtDist(d)}</span>` : ''}</span></span></button>`; };
// Språken som upplevelserna i listan går att få på.
function langPick() {
  const have = new Set(T.market.flatMap(langsOf)), l = Object.keys(x.langs).filter((k) => have.has(k));
  if (l.length < 2) return '';
  return `<label class="tur-langs"><span>Språk</span><select data-turbox="list-lang"><option value="">Alla språk</option>${l.map((k) => `<option class="no-i18n" value="${k}" ${listLang() === k ? 'selected' : ''}>${esc(nameOf(k))}</option>`).join('')}</select></label>`;
}
function listHtml() {
  const l = found();
  if (l.length) return shortList('upplev', l.map(({ t, d }) => cardHtml(t, d)));
  if (T.loading) return '<div class="skeleton"></div><div class="skeleton" style="width:70%"></div>';
  if (T.error) return `<p class="meta err">${T.error}</p><button type="button" class="link" data-tur="reload">Försök igen</button>`;
  if (T.theme === IDOL && !T.q.trim() && !T.type) return '<p class="meta">Här finns inga fotspår än. Bli först: berätta om någon du beundrar.</p>';
  return `<p class="meta">${T.market.length ? 'Inget passar sökningen.' : 'Här finns inget publicerat än. Bli först: skapa något om det du kan mycket om.'}</p>`;
}
// Det som är nedladdat, överst när man är utan nät
function savedCard() {
  const l = offline.all();
  return !l.length ? '' : `<div class="card"><h2>Nedladdade upplevelser</h2>${offline.online() ? '' : '<p class="meta">Du är utan internet. De här fungerar ändå.</p>'}${shortList('nedladdat', l.map((t) => cardHtml(t, distTo(t))), 5)}</div>`;
}
function redrawList() { const el = $('#tur-list'); if (el) el.innerHTML = listHtml(); else draw(); }
const STATE = { pending: 'Granskas', approved: 'Publicerad', rejected: 'Behöver ändras', blocked: 'Stoppad' };
// Ett utkast ser bara skaparen. Är det inte klart ska det synas, så att det inte tas för en färdig tur.
const isDraft = (t) => t.review === 'none' && !t.shared;
// Är den för inbjudna kan någon redan ha tagit emot en inbjudan, så då lovar appen inte att bara skaparen ser den.
const onlyMine = (t) => isDraft(t) && t.audience !== 'invited';
const stateBadge = (t) => `<span class="badge tur-${t.review !== 'none' ? t.review : t.audience === 'invited' && !problems(t).length ? 'invited' : 'draft'}">${STATE[t.review] || (t.shared ? 'Delad med länk' : problems(t).length ? 'Utkast, inte klart' : t.audience === 'invited' ? 'Bara inbjudna' : 'Utkast')}</span>`;

// Startmallarna. Samma val visas under fliken Skapa och i rutan "Vad vill du skapa?" (#create i index.html).
const opt = (k, ic, label, text) => `<button type="button" class="create-opt" data-create="${k}"><span class="create-ic" aria-hidden="true">${icon(ic)}</span><span><b>${label}</b><span class="meta">${text}</span></span></button>`;
export const createList = (key = 'mallar') => earnCard(x.state.lang) + shortList(key, [...TEMPLATES.map((t) => opt(t.k, t.icon, t.label, t.help)), opt('place', 'pin', 'En plats i appen', 'Ett ställe som saknas i appen. Berättelsen läses upp när du är i närheten.')], 5);
// Det färdiga detektivspelet läggs ut runt spelaren och går att spela eller bygga om direkt.
async function createMystery() {
  T.tab = 'mina'; showResa(); x.toast('Lägger ut spelet runt dig…');
  const [pos, pack] = await Promise.all([x.getPosition(60000).catch(() => (x.state.lat != null ? { lat: x.state.lat, lon: x.state.lon } : null)), mordPack(x.state.lang)]);
  const t = Object.assign(newTour(TEMPLATES.find((a) => a.k === 'mystery')), mystery(x.state.lang, pos?.lat ?? null, pos?.lon ?? null, newId, pack?.mystery));
  putMine(t);
  if (!pos) { x.toast('Hittar inte din position. Välj själv var stoppen ska ligga.'); return openEditor(t.id, 0); }
  openTour(t.id); ensureCity(t.id);
}
// Den första får man skapa utan konto. Nästa kräver ett, och det man redan har finns kvar.
const makeGate = (fn) => (getAll().some((t) => !isEmpty(t)) ? x.gate('more', fn) : fn());
const askSave = () => { if (x.cloud.savedIn() === 'phone' && navigator.onLine !== false) x.askLogin('draft'); };
export function create(kind) {
  if (kind === 'quiz') return x.openQuiz(); // enkla rutan i own-quiz.js, som frågar själv
  return makeGate(() => make(kind));
}
function make(kind) {
  if (kind === 'mystery') return createMystery();
  // Ett färdigt spel visas direkt, så att man kan spela det eller ändra det.
  if (TEMPLATES.find((a) => a.k === kind)?.ready) {
    mordPack(x.state.lang).then((pack) => {
      const t = { ...newTour(TEMPLATES.find((a) => a.k === kind)), ...rolegame(x.state.lang, newId, pack?.rolegame) };
      putMine(t); T.tab = 'mina'; showResa(); openTour(t.id);
    });
    return;
  }
  const t = newTour(TEMPLATES.find((a) => a.k === kind));
  t.fresh = t.updatedAt; // orörd: tas bort om man backar ut direkt
  putMine(t, false); T.tab = 'mina'; showResa(); openEditor(t.id);
}
const SAVED = {
  phone: 'Det du har skapat ligger bara i den här telefonen. Logga in för att spara det i kontot, dela det och skapa mer.',
  account: 'Det du skapar sparas i ditt konto.',
  waiting: 'Kontot går inte att nå just nu. Det du skapar sparas i telefonen och läggs i ditt konto nästa gång det går.',
};
function viewList() {
  const mine = getAll();
  if (!T.sales) setTimeout(loadSales);
  let h = '';
  h += resumeCard(true);
  if (T.tab === 'hitta') {
    h += idolCard(x.state.lang, icon('feet'), T.theme === IDOL) + x.godaCard();
    if (!T.loadedAt && !T.loading) setTimeout(loadMarket);
    // Det man har köpt eller fått ligger där man letar efter något att göra, inte under Skapa.
    if (user() && hasSales() && (!T.mineAt || synced !== user().uid) && !T.mineBusy) setTimeout(loadMineTab);
    const bought = user() ? boughtCards() : '';
    if (bought) h += fold('kopt', 'bag', 'Mina turer', bought, { note: 'Köpt och fått' });
    return `${h}${savedCard()}${invites.sharedPanel()}<button type="button" class="create-cta tur-cta" data-tur="studio"><span class="create-ic" aria-hidden="true">${icon('plus')}</span><span><b>Skapa eget</b><span class="meta">Om vad du vill</span></span></button><div class="card"><input id="tur-q" class="tur-in" type="search" placeholder="Sök stad eller ämne, t.ex. Gdansk" aria-label="Sök stad eller ämne" value="${esc(T.q)}">
      <div class="tur-filters"><label>Typ<select data-turbox="ftype"><option value="">Alla</option>${TYPES.map(([k, l]) => `<option value="${k}" ${T.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Tema<select data-turbox="ftheme"><option value="">Alla</option>${THEMES.map(([k, , l]) => `<option value="${k}" ${T.theme === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label class="tur-langs"><span>Skapad av</span><select data-turbox="fmaker"><option value="">Alla</option>${[['vi', 'Storiway'], ['andra', 'Storiway Creator']].map(([k, l]) => `<option class="no-i18n" value="${k}" ${T.maker === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="chips">${chip('Var som helst', T.free, 'data-tur="ffree"')}${chip('Gratis', T.gratis, 'data-tur="fgratis"')}</div>
      <div id="tur-langs">${langPick()}</div><div id="tur-list">${listHtml()}</div></div>`;
  }
  if (user() && (!T.mineAt || synced !== user().uid) && !T.mineBusy) setTimeout(loadMineTab);
  const intro = `<div class="card"><h2>Vad vill du skapa?</h2><p>Du bestämmer vad det handlar om. Välj en start, så kan du ändra och blanda allt sedan.</p>${createList()}</div>`;
  h += `${mine.length ? '' : intro}<div class="card"><h2>Mina upplevelser</h2>
    ${mine.length ? shortList('mina', mine.map((t) => { const c = cardHtml({ ...t, ...measures(t) }, null, stateBadge(t)); return onlyMine(t) ? `<div class="tur-mine">${c}<button type="button" class="link inline tur-del" data-tur="draft-del" data-id="${esc(t.id)}">Ta bort utkastet</button></div>` : c; }), 5) : '<p class="meta">Det du skapar hamnar här. Bara du ser det tills du väljer att dela.</p>'}
    <p class="meta">${SAVED[x.cloud.savedIn()]}</p>
    ${x.cloud.savedIn() !== 'phone' ? '' : '<button type="button" class="link" data-acct="open">Logga in</button>'}</div>${mine.length ? intro : ''}`;
  if (user() && salesOn()) { if (T.sellerFor !== user().uid) setTimeout(loadSeller); else h += earningsCard(); }
  if (x.cloud.account.admin) {
    h += `${T.verify ? `<div class="card"><h2>Kända personer att kontrollera</h2><p class="meta">Ansökningar som väntar på dig: ${T.verify}</p><div class="tur-row"><a class="primary small" href="${SITE}verifiera.html" target="_blank" rel="noopener">Öppna</a></div></div>` : ''}<div class="card"><div class="card-head"><h2>Turer att granska</h2><button type="button" class="link inline" data-tur="pending">Uppdatera</button></div>
      ${T.pending == null ? '<p class="meta">Hämtar…</p>' : T.pending.length ? shortList('granska', T.pending.map((t) => cardHtml({ ...t, ...measures(t) }, null, '').replace('data-tur="open"', 'data-tur="inspect"')), 5) : '<p class="meta">Inga turer väntar.</p>'}</div>`;
    if (T.house) h += `<div class="card"><h2>Storiways bibliotek att granska</h2>${T.house.length ? `<p class="meta">Bara du ser de här. Öppna, prova och godkänn dem en i taget.</p>${shortList('bibliotek', T.house.map((t) => cardHtml(t, null)))}` : '<p class="meta">Inget väntar.</p>'}<button type="button" class="link" data-tur="house-file">Lägg in upplevelser från en fil</button></div>`;
  }
  return h;
}

// ---------- En tur ----------

async function openTour(id, { inspect = false } = {}) {
  const own = !inspect && T.tab === 'mina' ? getMine(id) : null;
  if (own) return go('detail', { open: { ...own, ...measures(own), src: 'own' }, reviews: null, consent: false, rating: null });
  const quick = inspect ? T.pending?.find((t) => t.id === id) : T.market.find((t) => t.id === id) || T.house?.find((t) => t.id === id);
  // Nedladdad: visas direkt, och byts mot den senaste om det finns nät.
  if (offline.ready) await offline.ready;
  const saved = inspect ? null : offline.byId(id);
  go('detail', { open: saved ? { ...saved } : quick ? { ...quick, ...(inspect ? measures(quick) : {}), inspect } : { id, loading: true }, reviews: null, consent: false, rating: null, reject: false, about: null, buy: undefined, agree: false, giving: '', regretting: '' });
  try {
    const [got] = await Promise.all([inspect ? quick : store.fetchTour(id), store.loadVerified().catch(() => {})]);
    let t = got;
    if (T.open?.id !== id) return;
    if (!t) { await offline.gone(id); invites.lost(id); T.open = { id, missing: true }; return draw(); }
    // Mitt eget utkast, öppnat från kontosidan på storiway.com: visa det som mitt, så att det går att ändra och ta bort.
    if (t.src === 'tours' && !inspect && user() && t.owner === user().uid) { await syncMine(); if (T.open?.id !== id) return; if (getMine(id)) { T.tab = 'mina'; return openTour(id); } }
    t = { ...clean(t), inspect };
    if (t.src === 'tours') Object.assign(t, measures(t));
    else if (!t.steps) {
      const buying = mustBuy(t) && !x.cloud.account.admin;
      if (buying) await loadBuy(id);
      let no = false;
      const st = await store.marketSteps(id, t.pics).catch((e) => { no = e.code === 'permission-denied'; return null; });
      if (st) t.steps = st.map(cleanStep); else if (t.price && no) { t.locked = true; await offline.gone(id); } else if (saved) { T.open.stale = true; return draw(); } else t.offline = true;
    }
    if (saved?.kept && saved.updatedAt === t.updatedAt) t.kept = saved.kept;
    if (T.open?.id !== id) return;
    T.open = t; draw();
    if (mustBuy(t) && x.cloud.account.admin) loadBuy(id).then(() => { if (T.open?.id === id) draw(); });
    if (t.src === 'market') { T.reviews = await store.listReviews(id).catch(() => []); if (T.open?.id === id) draw(); }
  } catch { if (T.open?.id === id) { T.open = { ...T.open, loading: false, offline: !saved, stale: !!saved }; draw(); } }
}
// Den som bjuder in behöver ett konto. Gästerna behöver inget.
// Den som har köpt ska se att de andra spelar med på samma köp.
const groupBought = (t) => (mustBuy(t) && T.buyFor === user()?.uid && T.buy?.started ? '<p class="meta">Du har köpt den för hela gruppen. De du bjuder in spelar med utan att köpa.</p>' : '');
const together = (cls, label) => (user() ? `<button type="button" class="${cls}" data-tur="room-new">${label}</button>` : `<button type="button" class="${cls}" data-acct="open">Logga in och spela tillsammans</button>`);
// Betalda turer innan försäljningen är öppen.
// Spelar man flera räcker det att en köper. Räknat på högst sex, som är ett vanligt sällskap.
function splitLine(t) {
  const n = t.roles?.length ? Math.min(t.players?.max || 0, 6) : 0, i = levels.indexOf(t.price);
  if (n < 3 || i < 0) return '';
  const each = cash(Math.ceil((PRICES[x.state.lang] || PRICES.en)[1][i] / n));
  return `<p class="meta"><span>En köper, alla är med.</span> <span>${`Delat på ${n} blir det ungefär ${each} var.`}</span></p>`;
}
const autoNote = (from) => `<p class="meta tur-auto"><span>Översatt automatiskt från ${aiName(from)}.</span> <span>Det kan bli lite fel.</span></p>`;
// Vilket språk turen är på, och de andra den går att få på.
function langRow(t) {
  const l = langsOf(T.open), live = !pickedLang(T.open) && x.gkey();
  const other = t.lang !== x.state.lang ? `<p class="meta"><span>Språk: ${aiName(t.lang)}</span>${live ? ' <span>Den översätts när du startar.</span>' : ''}</p>` : '';
  if (l.length < 2) return other;
  return `${t.from && t.owner !== HOUSE ? autoNote(t.from) : other}<label class="tur-langs"><span>Språk</span><select data-turbox="tour-lang" class="no-i18n">${l.map((k) => `<option value="${k}" ${k === t.lang ? 'selected' : ''}>${esc(nameOf(k))}</option>`).join('')}</select></label>`;
}
// Granskaren kan låta Google översätta en publicerad tur. Gratisturerna har redan egna texter.
function translatePanel(t) {
  if (t.owner === START || !t.steps) return '';
  const n = cost(t);
  return `<div class="card"><h2>Översätt turen</h2>${T.trBusy ? `<p class="meta" role="status">Översätter, språk ${T.trBusy[0]} av ${T.trBusy[1]}…</p>`
    : !n ? '<p class="meta">Turen finns på alla språk.</p>'
    : `<p class="meta">Turen läggs upp på alla appens språk, med en upplysning om att texten är översatt automatiskt. Översättningen görs med din Google-nyckel och är på ungefär ${n.toLocaleString('sv-SE')} tecken.</p>${x.gkey() ? '<button type="button" class="link" data-tur="translate">Översätt till alla språk</button>' : '<p class="meta err">Lägg in din Google-nyckel under ⚙ först.</p>'}`}</div>`;
}
// Vem som har skapat turen. Namnet är skaparens eget påhitt om kontot inte är verifierat, så på en ogranskad tur som delas med länk visas det inte.
function byline(t, closed) {
  const sure = store.verifiedName(t.owner), name = sure || t.ownerName;
  const about = t.about && t.about !== sure ? `<p class="meta"><span>Berättelse om ${esc(t.about)}, inte av ${esc(t.about)}.</span></p>` : '';
  if (t.src === 'tours' && !sure && !closed && !t.inspect) return '';
  if (byUs(t)) return '<p class="meta"><span>Skapad av</span> <b class="no-i18n">Storiway</b></p>';
  return `<p class="meta"><span>Skapad av</span> ${t.src === 'market' && t.owner ? `<a class="no-i18n" href="${SITE}k/${encodeURIComponent(t.owner)}" target="_blank" rel="noopener">${esc(name || 'Okänd')}</a>` : `<b class="no-i18n">${esc(name || 'Okänd')}</b>`}${sure ? ' <span class="badge tur-sure">✓ Verifierad</span>' : ''}</p>
    ${sure ? `<p class="meta"><span>Storiway har kontrollerat att kontot tillhör ${esc(sure)}.</span></p>` : ''}${about}`;
}
function viewDetail() {
  const t = loc(T.open);
  if (!t || t.missing) return `${back('list')}<div class="card"><h2>Upplevelsen finns inte</h2><p class="meta">Den kan vara borttagen, eller så har skaparen slutat dela den.</p>${user() ? '' : '<p>Är den din? Logga in i appen med samma konto som på hemsidan, så öppnas den.</p><button type="button" class="primary" data-acct="open">Logga in</button>'}</div>`;
  if (t.loading || t.waiting) return `${back('list')}<div class="card"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>`;
  if (t.offline && !t.title) return `${back('list')}<div class="card"><p>Kunde inte hämta upplevelsen. Kontrollera nätet.</p><button type="button" class="link" data-tur="open" data-id="${esc(t.id)}">Försök igen</button></div>`;
  const closed = t.src === 'tours' && t.audience === 'invited' && !t.inspect; // delad med mig personligen
  const mine = t.src === 'own', cover = t.steps?.find((s) => s.img);
  const steps = t.steps || [], unfinished = mine && isDraft(t) && problems(t).length > 0;
  let h = `${back('list')}<div class="card tur-detail">${cover ? `<img class="tur-cover" data-tmedia="${esc(cover.id)}" alt="" hidden>` : ''}
    <h1 class="no-i18n">${esc(t.title.trim() || x.tr('Utan namn'))}</h1><p class="meta">${metaRow(t)}</p>
    <p class="meta">${mine ? stateBadge(t) : ''}${makerBadge(t)}${classBadges(t)}</p>
    ${t.src === 'market' ? `<p class="tur-rate-row"><span class="tur-stars">${t.ratingCount ? stars(t.ratingSum, t.ratingCount) : '☆☆☆☆☆'}</span><button type="button" class="link inline" data-tur="to-reviews">${canRate(t) ? 'Betygsätt' : 'Visa betyg'}</button></p>` : ''}
    <p class="no-i18n tur-pre">${esc(t.desc)}</p>
    ${mine ? '' : byline(t, closed)}
    ${splitLine(t)}
    ${langRow(t)}
    ${t.games ? `<p class="meta"><span>Innehåller ${t.games} ${t.games === 1 ? 'utmaning' : 'utmaningar'} med poäng.</span></p>` : ''}
    ${closed ? '<p class="meta">🔒 <span>Bara du och andra inbjudna kan se det här.</span></p>' : t.src === 'tours' && !t.inspect ? '<p class="meta">Du ser upplevelsen via en länk från skaparen. Varken innehållet eller vem som har skapat den är granskat.</p>' : ''}
    ${t.src === 'market' && !byUs(t) ? '<p class="meta">Innehållet kommer från skaparen. Storiway har inte verifierat uppgifterna.</p>' : ''}
    ${narrNote(t)}
    ${t.offline ? '<p class="meta err">Kunde inte hämta stoppen. Kontrollera nätet.</p>' : ''}
    ${room.roleList(t)}
    ${!unfinished && steps.length && t.roles?.length && !t.inspect && !t.locked && !closed ? together('primary', 'Spela tillsammans') + groupBought(t) : ''}
    ${unfinished ? `<p class="tur-own">${onlyMine(t) ? 'Det här är ett utkast som inte är klart. Bara du ser det.' : 'Utkast, inte klart'}</p><button type="button" class="primary" data-tur="edit">Fortsätt redigera</button>`
    : steps.length ? `<button type="button" class="${t.roles?.length && !t.inspect ? 'link' : 'primary'}" data-tur="start">${mine || t.inspect || t.roles?.length ? 'Prova själv' : 'Starta'}</button>` : ''}
    ${!unfinished && steps.length && !t.roles?.length && !t.inspect && !t.locked && !closed ? together('link', 'Spela tillsammans på flera telefoner') + groupBought(t) : ''}
    <div class="tur-row">${unfinished ? (steps.some((s) => s.free || placed(s)) ? '<button type="button" class="link inline" data-tur="start">Prova själv</button>' : '') : mine ? '<button type="button" class="link inline" data-tur="edit">Ändra</button>' : ''}
      ${!mine && !t.inspect ? `${closed ? '<button type="button" class="link inline" data-tur="inv-leave">Lämna</button>' : '<button type="button" class="link inline" data-tur="share">Dela</button>'}<button type="button" class="link inline" data-report="tour">Anmäl</button>` : ''}</div></div>`;
  if (t.locked) { if (!T.sales) setTimeout(loadSales); h += buyPanel(t); }
  else if (trying(t) && !t.inspect) h += buyPanel(t);
  h += giftOffer(t);
  if (!t.inspect && !mine) h += prepCard(t.id, { phones: t.roles?.length > 0 });
  if (steps.length && !t.inspect && !t.locked && !unfinished) h += offline.panel(t, T.open);
  if (steps.some(placed) && !(t.secret && !mine && !t.inspect)) h += '<div class="tur-map-slot"></div>';
  else if (t.secret) h += '<div class="card"><p>🗺️ <span>Det här är en skattjakt. Du får bara veta riktning och avstånd till nästa stopp.</span></p></div>';
  if (t.owner === HOUSE && t.status === 'hidden' && x.cloud.account.admin) h += `<div class="card"><h2>Godkänn för biblioteket</h2><p class="meta">Bara du ser den här än. När du godkänner syns den för alla.</p>${t.price ? '<p class="meta">Den går att köpa först när försäljningen är öppen.</p>' : ''}<button type="button" class="primary" data-tur="house-ok">Godkänn och visa för alla</button></div>`;
  if (mine) h += keepPanel(t) + sharePanel(t);
  if (t.inspect) h += inspectPanel(t);
  else if (x.cloud.account.admin && t.src === 'market') h += `<div class="card"><h2>Granskare</h2>${T.reject ? noteForm('block', 'Varför stoppas turen? Skaparen ser texten.', 'Stoppa turen', blockMoney()) : '<button type="button" class="link" data-tur="ask-block">Stoppa turen</button>'}</div>${translatePanel(T.open)}`;
  if (t.src === 'market' && !t.stale && offline.online()) h += reviewsPanel(t);
  return h;
}
// Finns försäljningen håller servern inne pengarna för en stoppad tur. Resten väljer granskaren.
const hasSales = () => !!(T.sales?.on || T.sales?.test);
const blockMoney = () => (hasSales() ? `<p class="meta">Kreatörens pengar för turen hålls alltid inne när den stoppas.</p>
  <label class="tur-check"><input type="checkbox" name="refund" checked><span>Betala tillbaka alla köp av turen</span></label>` : '');
const noteForm = (id, ph, btn, more = '') => `<form data-turform="${id}" class="own-form"><textarea name="note" rows="3" maxlength="500" required placeholder="${ph}"></textarea>${more}<div class="tur-row"><button type="button" class="link inline" data-tur="no-reject">Avbryt</button><button class="primary small">${btn}</button></div></form>`;
// Ladda ner: D = { id, at, busy, file, saved, missing }. Gäller bara den version av turen som den skapades från.
let D = null;
const dl = (t) => (D && D.id === t.id && D.at === t.updatedAt ? D : null);
const fmtSize = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} kB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
function keepPanel(t) {
  if (!t.steps.some((s) => s.story.trim() || s.aud || s.img)) return '';
  const d = dl(t);
  const act = d?.busy ? '<p class="meta" role="status">Gör i ordning filen…</p>'
    : d?.missing ? `<p class="err">Allt gick inte att hämta. Kontrollera nätet och att du är inloggad.</p><ul class="tur-miss no-i18n">${d.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <button type="button" class="primary" data-tur="keep">Försök igen</button><button type="button" class="link" data-tur="keep" data-v="part">Ladda ner utan det som saknas</button>`
    : d?.file ? `<p role="status"><b>${d.saved ? 'Filen är nedladdad.' : 'Filen är klar.'}</b> <span class="meta no-i18n">${fmtSize(d.file.size)}</span></p><p class="meta">Packa upp filen och öppna START.html för att läsa och lyssna. Prova gärna direkt, så att du vet att den fungerar.</p>
      <button type="button" class="${d.saved ? 'link' : 'primary'}" data-tur="keep-save">${d.saved ? 'Ladda ner igen' : 'Spara filen'}</button>`
    : '<button type="button" class="primary" data-tur="keep">Ladda ner</button>';
  return `<div class="card" id="tur-keep"><h2>Ladda ner och bevara</h2><p>Du får en fil med texterna, bilderna, platserna och din inspelade röst. Den går att öppna utan appen och utan internet.</p>
    <p class="meta">Bara det du själv har spelat in följer med, inte den upplästa datorrösten. Bilderna sparas i appens storlek, så behåll originalen.</p>
    <p class="tur-own">Vi kan inte lova att appen finns för alltid. Spara filen på minst två ställen, till exempel på datorn och ett usb-minne. Du ansvarar själv för den nedladdade kopian.</p>${act}</div>`;
}
async function keep(part) {
  const t = getMine(T.open.id), d = D = { id: t.id, at: T.open.updatedAt, busy: true };
  const show = () => { if (D === d && T.screen === 'detail' && T.open?.id === t.id) draw(); };
  show();
  try {
    const own = { ...t, src: 'own' };
    const got = await collect(t, (step, kind) => getMedia(own, step, kind), x.tr);
    if (got.missing.length && !part) d.missing = got.missing;
    else {
      d.file = await buildZip(t, got, { author: store.publicName(), tr: x.tr, lang: x.state.lang, rtl: !!x.langs[x.state.lang]?.rtl });
      // iPhone kräver ett nytt tryck för att spara. Övriga laddar ner direkt, om man är kvar på sidan.
      if (!needsTap && D === d && T.screen === 'detail' && T.open?.id === t.id) d.saved = await saveFile(d.file);
    }
  } catch (e) { console.warn('Ladda ner', e); if (D === d) D = null; x.toast('Filen kunde inte skapas. Är berättelsen lång kan det gå bättre på en dator.'); if (T.screen === 'detail' && T.open?.id === t.id) draw(); return; }
  d.busy = false; show();
}
const missList = (miss) => `<ul class="tur-miss">${miss.map((m) => `<li><button type="button" class="link inline" data-tur="fix" data-p="${m.page}">${m.text}</button></li>`).join('')}</ul>`;
function sharePanel(t) {
  const who = invites.audiencePanel(t), aud = invites.audienceOf(t);
  const miss = problems(t), left = miss.length ? `<div class="card"><h2>Kvar innan du kan dela</h2>${missList(miss)}` : '';
  if (!user()) return `${who}${left && `${left}</div>`}<div class="card"><h2>Dela upplevelsen</h2><p class="meta">Logga in för att dela upplevelsen med vänner eller skicka in den för granskning.</p><button type="button" class="primary" data-acct="open">Logga in</button>${delBtn}</div>`;
  if (left) return `${who}${left}${delBtn}</div>`;
  const blocked = t.review === 'blocked';
  if (!blocked && aud !== 'open') return `${who}${aud ? invites.invitePanel(t, true) : ''}<div class="card">${delBtn}</div>`;
  if (t.price && !T.sales) setTimeout(loadSales);
  if (t.price && salesOn() && T.sellerFor !== user().uid) setTimeout(loadSeller);
  // Det som kostar något kan skickas in först när skaparen kan få betalt.
  const payFirst = t.price > 0 && !T.seller?.ready && !blocked && t.review !== 'pending';
  return `${who}<div class="card"><h2>Dela med vänner</h2>${t.price ? '<p class="meta">Turer som kostar något delas när de är publicerade.</p></div>' : `<p class="meta">Alla som har länken kan öppna den. Den syns inte för andra.</p>
      ${blocked ? '' : `<button type="button" class="primary" data-tur="share-link">${t.shared ? 'Skicka länken' : 'Skapa en länk'}</button>${t.shared ? '<button type="button" class="link" data-tur="unshare">Sluta dela med länk</button>' : ''}`}</div>`}
    <div class="card"><h2>Publicera för alla</h2>
      ${t.note && ['rejected', 'blocked'].includes(t.review) ? `<p><b>Från granskaren:</b> <span class="no-i18n">${esc(t.note)}</span></p>` : ''}
      ${blocked ? '<p class="meta">Turen är stoppad och kan inte publiceras.</p>'
    : t.review === 'pending' ? '<p>Upplevelsen väntar på granskning. När den är godkänd kan alla hitta den.</p><button type="button" class="link" data-tur="withdraw">Ångra inskicket</button>'
    : payFirst ? (salesOn() ? sellerPanel() : '<p class="meta">Försäljningen är inte öppen. Gör turen gratis för att publicera den.</p>')
    : `<p class="meta">${t.review === 'approved' ? 'Upplevelsen är publicerad. Om du har ändrat något skickar du in den igen, så byts den ut när ändringen är godkänd.' : 'Upplevelsen granskas först. När den är godkänd kan alla hitta den, och de kan ge den betyg.'}</p>
        ${nameField()}<label class="tur-check"><input type="checkbox" data-turbox="consent" ${T.consent ? 'checked' : ''}><span>Jag har gjort innehållet själv eller får använda det. Jag utger mig inte för att vara någon annan. Alla får se texten, bilderna, rösten och mitt namn här ovanför.</span></label>
        ${themesOf(t).length ? '' : '<p>Välj ett tema innan du publicerar, så att andra hittar hit.</p>'}
        <button type="button" class="primary" ${themesOf(t).length ? 'data-tur="submit"' : 'data-tur="fix" data-p="-1"'}>${!themesOf(t).length ? 'Välj tema' : t.review === 'approved' ? 'Skicka in ändringen' : 'Skicka in för granskning'}</button>
        ${t.review === 'approved' ? '<button type="button" class="link" data-tur="hide">Dölj den publicerade turen</button><button type="button" class="link" data-tur="unhide">Visa den igen</button>' : ''}`}</div>
    ${invites.invitePanel(t, false)}<div class="card">${delBtn}</div>`;
}
const delBtn = '<button type="button" class="link tur-del" data-tur="delete">Ta bort upplevelsen</button>';
function whoPanel(t) {
  if (store.verifiedName(t.owner)) return '';
  const about = T.about ?? T.market.find((m) => m.id === t.id)?.about ?? '';
  return `<p class="tur-own">Skaparen är inte verifierad. Om namnet, texten eller rösten ger sken av att det är en känd person som berättar ska turen skickas tillbaka. Personen kan ansöka på storiway.com/konto.html#verifiera.</p>
    <label class="tur-name">Handlar turen om en känd person? Skriv namnet, så står det att personen inte berättar själv.<input class="tur-in" data-turbox="about" maxlength="60" value="${esc(about)}"></label>`;
}
function inspectPanel(t) {
  return `<div class="card"><h2>Innehåll att granska</h2><p class="meta">Stoppa det som är olämpligt eller farligt, och den som utger sig för att vara någon annan. Att andra uppgifter inte går att bekräfta är inget skäl att neka.</p>${whoPanel(t)}${t.steps.map((s, i) => `<div class="tur-step"><h3><span>${i + 1}.</span> <span class="no-i18n">${esc(s.name)}</span></h3>
      ${s.img ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}${picsHtml(s)}<p class="no-i18n tur-pre">${esc(s.story)}</p>${s.aud ? listen(s.id) : ''}${room.inspectClues(t, s)}${s.ar ? s.ar.items.map(clueHtml).join('') : ''}
      ${s.ch ? `<p class="meta"><b>Utmaning:</b> <span class="no-i18n">${esc(s.ch.q)}${s.ch.type === 'quiz' ? ` (${s.ch.options.map((o, j) => (j === s.ch.correct ? `✓ ${esc(o)}` : esc(o))).join(' / ')})` : s.ch.type === 'order' ? ` (${orderItems(s.ch).map((j) => esc(s.ch.options[j])).join(' → ')})` : s.ch.answer ? ` (${esc(s.ch.answer)})` : ''}</span></p>` : ''}</div>`).join('')}${t.mole ? `<p class="meta"><b>Hemlig förrädare:</b> <span class="no-i18n">${esc(t.mole)}</span></p>` : ''}
    ${T.reject ? noteForm('reject', 'Vad behöver ändras? Skaparen ser texten.', 'Skicka tillbaka') : '<div class="tur-row"><button type="button" class="link inline" data-tur="ask-reject">Skicka tillbaka</button><button type="button" class="primary small" data-tur="approve">Godkänn och publicera</button></div>'}</div>`;
}
const nameField = () => `<label class="tur-name">Ditt namn som andra ser<input class="tur-in" data-turbox="name" maxlength="60" autocomplete="nickname" placeholder="T.ex. ett förnamn eller smeknamn" value="${esc(store.publicName())}"></label>`;
// Den som testar gratis sätter inte betyg på det som kostar, så att betygen kommer från köpare.
const mayRate = (t) => t.src === 'market' && !t.inspect && !t.locked && t.owner !== user()?.uid && !(t.price && x.cloud.account.tester);
// Stjärnorna kommer först när man har varit i mål. Det sparas i telefonen, eftersom man kan spela utan konto.
const finished = (id) => read('tours-done', []).includes(id);
function markDone(t) { if (t.src === 'market' && !t.inspect && !finished(t.id)) write('tours-done', [t.id, ...read('tours-done', [])].slice(0, 500)); }
const canRate = (t) => mayRate(t) && finished(t.id);
const starPick = (n) => `<div class="tur-pick" role="radiogroup" aria-label="Betyg">${[1, 2, 3, 4, 5].map((i) => `<button type="button" role="radio" aria-checked="${n === i}" aria-label="${i}" class="${i <= n ? 'on' : ''}" data-tur="star" data-v="${i}">★</button>`).join('')}</div>`;
function reviewForm(t) {
  if (!mayRate(t)) return '';
  const old = user() && T.reviews?.find((r) => r.uid === user().uid);
  // Den som redan har satt ett betyg får ändra eller ta bort det.
  if (!old && !finished(t.id)) return '<p class="meta">Du kan sätta betyg när du har genomfört upplevelsen.</p>';
  // Stjärnorna syns även utan konto. Valet ligger kvar medan man loggar in.
  if (!user()) return `<p>Vad tyckte du om upplevelsen?</p>${starPick(T.rating?.stars || 0)}<p class="meta">${T.rating?.stars ? 'Logga in och skicka sedan ditt betyg. Det är gratis.' : 'Tryck på en stjärna. Du loggar in innan betyget sparas.'}</p>${T.rating?.stars ? '<button type="button" class="primary" data-acct="open">Logga in</button>' : ''}`;
  if (T.rating == null && old) return '<button type="button" class="link" data-tur="rate-edit">Ändra ditt betyg</button><button type="button" class="link" data-tur="rate-del">Ta bort ditt betyg</button>';
  const r = T.rating || { stars: 0, text: '' };
  return `<form data-turform="review" class="own-form"><p>Vad tyckte du om upplevelsen?</p>${starPick(r.stars)}<textarea name="text" rows="3" maxlength="1000" placeholder="Hur var det? (valfritt)" data-turbox="rtext">${esc(r.text)}</textarea>${nameField()}<button class="primary small">Skicka betyg</button></form>`;
}
function reviewsPanel(t) {
  return `<div class="card" id="tur-reviews"><h2>Betyg och recensioner</h2>${reviewForm(t)}
    ${T.reviews == null ? '<p class="meta">Hämtar…</p>' : T.reviews.length ? shortList('omdomen', T.reviews.map((r) => `<div class="tur-review"><p class="meta"><span class="tur-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span> <span class="no-i18n">${esc(r.byName)}</span></p>${r.text ? `<p class="no-i18n">${esc(r.text)}</p>` : ''}${x.cloud.account.admin && r.uid !== user()?.uid ? `<button type="button" class="link inline" data-tur="rm-review" data-u="${esc(r.uid)}">Ta bort</button>` : ''}</div>`), 5) : '<p class="meta">Inga betyg än.</p>'}</div>`;
}

// ---------- Skapa och ändra ----------

function problems(t) {
  const out = [];
  if (!t.title.trim()) out.push({ page: -1, text: 'Ge upplevelsen ett namn' });
  if (!t.desc.trim()) out.push({ page: -1, text: 'Skriv en kort beskrivning' });
  if (!typesOf(t).length) out.push({ page: -1, text: 'Välj vad det är för upplevelse' });
  if (!t.steps.length) out.push({ page: -1, text: 'Lägg till minst en del' });
  t.steps.forEach((s, i) => {
    const c = s.ch;
    if (!s.name.trim() && !(s.free && c)) out.push({ page: i, text: s.free ? `Steg ${i + 1}: skriv en rubrik` : `Steg ${i + 1}: ge stoppet ett namn` });
    if (!s.free && !placed(s)) out.push({ page: i, text: `Steg ${i + 1}: välj plats på kartan` });
    if (!c && !s.ar && !s.story.trim() && !s.aud && !room.cluesOf(s, t.roles || []).length) out.push({ page: i, text: `Steg ${i + 1}: skriv eller spela in berättelsen` });
    if (s.ar?.items.some((a) => a.k === 'note' && !a.text.trim())) out.push({ page: i, text: `Steg ${i + 1}: skriv vad som står på lappen` });
    if (s.ar?.items.some((a) => a.k === 'photo') && !s.img) out.push({ page: i, text: `Steg ${i + 1}: lägg till en bild till fotot` });
    if (c && !challengeReady(c)) out.push({ page: i, text: `Steg ${i + 1}: gör klart utmaningen` });
  });
  for (const o of t.roles || []) {
    if (!o.name.trim()) out.push({ page: -1, text: 'Ge alla roller ett namn' });
    else if (t.steps.length && !t.steps.some((s) => s.clues?.[o.id]?.trim())) out.push({ page: 0, text: `Skriv något som bara ${esc(o.name.trim())} får se` });
  }
  return out;
}
const help = (t) => `<p class="meta tur-help">${t}</p>`;
// En plats som man har lagt till men inte börjat fylla i.
const blankStop = (s) => !s.free && !placed(s) && !s.name.trim() && !s.story.trim() && !s.img && !s.aud && !s.ar && !s.ch?.q?.trim();
// Vad "Lägg till nästa" ger direkt efter steget s. Tomt = man väljer själv bland byggstenarna.
const quickKind = (t, s) => (!s ? '' : typesOf(t).includes('skattjakt') ? blockOf(s).k : !s.free || blockOf(s).k === 'story' ? 'story' : '');
const addAttrs = (t, s) => { const k = quickKind(t, s); return k ? `data-tur="pick" data-quick data-v="${k}"` : 'data-tur="add"'; };
const nextLabel = (s) => (s && !s.free ? '+ Lägg till nästa plats' : '+ Lägg till nästa del');
const stepState = (t, i, probs) => { const s = t.steps[i]; return !s.free && !placed(s) ? 'Plats inte vald än' : !s.ch && !s.ar && !s.story.trim() && !s.aud && !room.cluesOf(s, t.roles || []).length ? 'Berättelsen saknas' : probs.some((p) => p.page === i) ? 'Inte klar än' : '✓ Klar'; };
function viewEdit() {
  const t = getMine(E.id);
  if (!t) return viewList();
  const n = t.steps.length, picking = !!E.pick, end = t.steps[n - 1];
  const nav = `<div class="segmented tur-nav" role="tablist"><button type="button" role="tab" aria-checked="${!picking && E.page < 0}" data-tur="page" data-p="-1">Översikt</button>${t.steps.map((s, i) => `<button type="button" role="tab" aria-checked="${!picking && E.page === i}" aria-label="Steg ${i + 1}" data-tur="page" data-p="${i}">${i + 1}</button>`).join('')}<button type="button" role="tab" aria-checked="${picking}" ${addAttrs(t, end)} data-end aria-label="Lägg till">+</button></div>`;
  const step = !picking && E.page >= 0 ? t.steps[E.page] : null;
  const h1 = step && !step.free ? `<h1 class="no-i18n" id="tur-h1">${esc(step.name.trim() || x.tr('Ny plats'))}</h1>` : `<h1>${picking ? 'Lägg till' : step ? blockOf(step).label : 'Översikt'}</h1>`;
  const head = `${back('close-edit', 'Klar')}<div class="view-head"><div><p class="eyebrow">${step ? `Steg ${E.page + 1}` : 'Skapa'}</p>${h1}</div></div>${!step && onlyMine(t) ? '<p class="meta tur-draft-note">Utkast. Det du skriver sparas automatiskt, och bara du ser det.</p>' : ''}${nav}`;
  if (picking) return `${head}<div class="card"><p>Välj en byggsten. Du kan blanda dem hur du vill.</p>${BLOCKS.map((b) => `<button type="button" class="create-opt" data-tur="pick" data-v="${b.k}"><span class="create-ic" aria-hidden="true">${icon(b.icon)}</span><span><b>${b.label}</b><span class="meta">${b.help}</span></span></button>`).join('')}<button type="button" class="link" data-tur="no-pick">Avbryt</button></div>`;
  if (E.page < 0) {
    const places = n > 0 && t.steps.every((s) => !s.free), first = n === 1 && blankStop(end), probs = problems(t);
    return `${head}<div class="card tur-form">
      <label>Namn<input class="tur-in" data-tf="title" maxlength="120" value="${esc(t.title)}" placeholder="T.ex. Kalles svensexa i Gdansk"></label></div>
    <div class="card"><h2>${places ? 'Platser' : 'Innehåll'}</h2>${first ? '<p class="meta">Lägg till platserna en i taget. Börja med den första.</p>' : n ? `<div class="tur-parts">${t.steps.map((s, i) => `<button type="button" class="tur-part" data-tur="page" data-p="${i}">${s.free ? `<span class="create-ic" aria-hidden="true">${icon(blockOf(s).icon)}</span>` : `<span class="create-ic tur-no no-i18n" aria-hidden="true">${i + 1}</span>`}<span><b>${s.name.trim() || s.ch?.q.trim() ? `<span class="no-i18n">${esc(s.name.trim() || s.ch.q.trim())}</span>` : `<span>${s.free ? blockOf(s).label : 'Ny plats'}</span>`}</b><span class="meta">${stepState(t, i, probs)}</span></span></button>`).join('')}</div>` : '<p class="meta">Tomt än så länge. Lägg till din första del.</p>'}
      ${t.steps.some(placed) ? '<div class="tur-small"><div class="tur-map-slot"></div></div>' : ''}
      <button type="button" class="primary" ${first ? 'data-tur="page" data-p="0"' : addAttrs(t, end)}>${first ? '+ Lägg till första platsen' : end ? nextLabel(end) : '+ Lägg till'}</button>
      ${!first && quickKind(t, end) ? '<button type="button" class="link" data-tur="add">Lägg till något annat, till exempel en fråga</button>' : ''}</div>
    <div class="card tur-form"><label>Beskrivning<textarea class="tur-in" rows="3" data-tf="desc" maxlength="3000" placeholder="Vad får man uppleva? Vem passar det för?">${esc(t.desc)}</textarea></label>
      ${help('Det här läser andra innan de väljer upplevelsen.')}</div>
    ${fold('tur-typ', 'gear', 'Typ, tema och vem som får se', `<div class="tur-form"><fieldset><legend>Vad är det för upplevelse?</legend><div class="chips">${TYPES.map(([k, l]) => chip(l, typesOf(t)[0] === k, `data-tur="type" data-v="${k}"`)).join('')}</div></fieldset>
      <fieldset><legend>Tema</legend><div class="chips">${shortChips('turtema', THEMES.map((a) => [chip(themeText(a), themesOf(t).includes(a[0]), `data-tur="theme" data-v="${a[0]}"`), themesOf(t).includes(a[0])]))}</div></fieldset>
      ${help('Välj ett till tre teman, så hittar rätt personer hit.')}
      ${themesOf(t).includes(IDOL) ? help('Handlar det om någon annan som lever? Ta inte med var personen bor i dag, och skriv inte som om det vore personen själv som berättar.') : ''}
      ${t.steps.some((s) => !s.free) ? `<fieldset><legend>Hur tar man sig mellan stoppen?</legend><div class="chips">${chip('Till fots', t.mode !== 'drive', 'data-tur="mode" data-v="walk"')}${chip('Med bil', t.mode === 'drive', 'data-tur="mode" data-v="drive"')}</div></fieldset>
      <label class="tur-check"><input type="checkbox" data-turbox="secret" ${t.secret ? 'checked' : ''}><span><b>Skattjakt</b><br>Göm nästa stopp. Deltagarna ser bara riktning och avstånd. Skriv gärna en ledtråd sist i varje berättelse.</span></label>` : ''}
      ${t.review === 'blocked' ? '' : invites.audienceField(t)}</div>`, { force: !typesOf(t).length })}
    ${fold('tur-roller', 'mask', 'Spela med olika roller', room.rolesForm(t), { note: 'Valfritt', force: !!t.roles?.length })}
    ${(salesOn() || t.price) && t.review !== 'blocked' && invites.audienceOf(t) !== 'invited' ? fold('tur-pris', 'bag', 'Pris', `<div class="tur-form">${priceField(t)}</div>`, { note: t.price ? `<span class="no-i18n">${priceOf(t.price)}</span>` : 'Gratis', force: t.price > 0 }) : ''}
    <button type="button" class="primary tur-done" data-tur="close-edit">Klar</button>`;
  }
  const i = E.page, s = t.steps[i], last = i === n - 1;
  // En fråga eller ett uppdrag visar utmaningen först. Berättelsen är då valfri.
  const lead = !!s.ch && !!s.k && s.k !== 'story';
  const story = `${s.free ? `<label>${lead ? 'Rubrik (valfritt)' : 'Rubrik'}<input class="tur-in" data-tf="name" maxlength="120" value="${esc(s.name)}" placeholder="T.ex. Sommaren 1987"></label>` : ''}
      <label>Berättelsen<textarea class="tur-in" rows="6" data-tf="story" maxlength="6000" placeholder="${s.free ? 'Skriv som om du berättar för en vän.' : 'Vad hände här? Vad ska man titta efter?'}">${esc(s.story)}</textarea></label>
      ${help(s.free ? 'Texten läses upp. Skriv som du pratar, gärna under en minut.' : 'Texten läses upp när man kommer fram. Skriv som du pratar, gärna under en minut.')}
      <div class="tur-row"><button type="button" class="listen" data-tur="preview">${x.ICON.speaker}Provlyssna</button>
        <button type="button" class="link inline" data-tur="rec">${E.rec ? '■ Sluta spela in' : s.aud ? 'Spela in på nytt' : '🎙 Spela in egen röst'}</button></div>
      <p class="meta" id="tur-rec">${E.rec ? `<span>Spelar in…</span> <span class="no-i18n" id="tur-rec-t">0:00 / ${fmtClock(MAX_REC_S)}</span>` : s.aud ? 'Din inspelning spelas i stället för den upplästa texten.' : ''}</p>
      ${s.aud && !E.rec ? '<button type="button" class="link" data-tur="rec-del">Ta bort inspelningen</button>' : ''}
      ${s.img ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}
      <div class="tur-row"><button type="button" class="link inline" data-tur="photo">${s.img ? 'Byt bild' : '📷 Lägg till bild'}</button>${s.img ? '<button type="button" class="link inline" data-tur="photo-del">Ta bort bilden</button>' : ''}
        ${E.rec ? '' : '<button type="button" class="link inline" data-tur="aud-file">Lägg in ljudfil</button>'}</div>`;
  const set = placed(s), search = !set || E.move;
  const name = `<label>Platsens namn<input class="tur-in" data-tf="name" maxlength="120" value="${esc(s.name)}" placeholder="T.ex. Neptunusfontänen"></label>`;
  const where = s.free ? `<div class="card tur-form"><fieldset class="tur-where"><legend>Var?</legend><div class="chips">${chip('Var som helst', true, 'data-tur="free" data-v="1"')}${chip('📍 På en plats', false, 'data-tur="free" data-v=""')}</div></fieldset>
      ${help('Kommer direkt efter förra delen. Ingen behöver ta sig någonstans.')}</div>`
    : `<div class="card tur-form ${set ? 'tur-small' : ''}">${set ? name : '<h2>Var är platsen?</h2>'}
      ${search ? `<form data-turform="place" class="tur-search"><input class="tur-in" id="tur-place" value="${esc(E.q || '')}" type="search" enterkeyhint="search" placeholder="Sök plats eller adress" aria-label="Sök plats eller adress"><button class="primary small">Sök</button></form>
      <div id="tur-results">${E.found || ''}</div>
      ${help('Sök, eller tryck på kartan där platsen är.')}` : ''}
      <div class="tur-map-slot"></div>
      ${set ? help('Hamnade nålen lite fel? Dra den, eller tryck på kartan.') : ''}
      <div class="tur-row">${search ? '<button type="button" class="link inline" data-tur="here">Använd platsen där jag är nu</button>' : '<button type="button" class="link inline" data-tur="move">Byt plats</button>'}
        ${set ? '' : '<button type="button" class="link inline" data-tur="free" data-v="1">Behövs ingen plats</button>'}</div>
      ${!set && s.name.trim() ? name : ''}</div>`;
  const extra = (html) => fold('tur-extra', 'quiz', 'Fråga, uppdrag eller ledtråd', html, { note: 'Valfritt', force: !!s.ch || !!s.ar || !!E.arPick });
  const content = lead
    ? `${challengeForm(s, true)}${s.ar ? arForm(s) : ''}${where}<div class="card tur-form"><details ${s.story || s.aud || s.img || s.name || E.rec ? 'open' : ''}><summary>Berättelse, bild och röst (valfritt)</summary>${story}</details></div>`
    : blockOf(s).k === 'ar' ? `${arForm(s)}${where}<div class="card tur-form">${story}</div>${extra(challengeForm(s, false))}`
    : `${where}<div class="card tur-form">${story}</div>${extra(challengeForm(s, false) + arForm(s))}`;
  const place = !s.free, quick = quickKind(t, s);
  // Raden längst ner syns hela tiden, så att man alltid ser hur man kommer vidare till nästa plats.
  return `${head}${content}${room.cluesForm(t, s)}
    <div class="card tur-more">${last ? '' : `<button type="button" class="link" ${addAttrs(t, s)}>${place ? 'Lägg till en plats här emellan' : 'Lägg till en del här emellan'}</button>`}
      ${lead ? `<button type="button" class="link" data-tur="pick" data-v="${blockOf(s).k}">+ En till av samma sort</button>` : ''}
      ${quick ? '<button type="button" class="link" data-tur="add">Lägg till något annat, till exempel en fråga</button>' : ''}
      <div class="tur-row">${i > 0 ? '<button type="button" class="link inline" data-tur="up">Flytta tidigare</button>' : ''}${!last ? '<button type="button" class="link inline" data-tur="down">Flytta senare</button>' : ''}<button type="button" class="link inline tur-del" data-tur="rmstep">${place ? 'Ta bort platsen' : 'Ta bort steget'}</button></div></div>
    <div class="tur-foot"><button type="button" class="tur-foot-all" data-tur="page" data-p="-1">Översikt</button>${last ? `<button type="button" class="primary" ${addAttrs(t, s)}>${nextLabel(s)}</button>` : `<button type="button" class="primary" data-tur="next"><span>${t.steps[i + 1].free ? 'Nästa del' : 'Nästa plats'}</span> ›</button>`}</div>`;
}
// Föremål som bara finns i telefonen. De syns i kameran (ar.js) eller som kort när man kommer fram.
function arForm(s) {
  const a = s.ar, items = a?.items || [];
  const pick = E.arPick || (!items.length && s.k === 'ar');
  return `<div class="card tur-form"><h2>Ledtrådar och föremål</h2>${help('Valfritt. Lägg ut saker som bara finns i telefonen, till exempel ett lik eller en hemlig lapp. Du behöver inte ställa ut något på platsen.')}
    ${items.map((it, i) => `<div class="ar-it"><h3><span aria-hidden="true">${arItem(it.k)[2]}</span> <span>${arItem(it.k)[1]}</span></h3>
      <label>${it.k === 'note' ? 'Vad står det på lappen?' : 'Vad får man veta?'}<textarea class="tur-in" rows="2" maxlength="300" data-tf="ar.items.${i}.text" placeholder="${it.k === 'note' ? 'T.ex. Möt mig vid bron klockan nio.' : 'T.ex. Klockan på armen har stannat på 21.10.'}">${esc(it.text)}</textarea></label>
      <div class="tur-row">${a.cam ? `<button type="button" class="link inline" data-tur="ar-place" data-i="${i}">${it.dist ? '✓ Placerad. Flytta' : 'Placera med kameran'}</button>` : ''}<button type="button" class="link inline tur-del" data-tur="ar-rm" data-i="${i}">Ta bort</button></div></div>`).join('')}
    ${pick ? `<div class="ar-pick">${AR_ITEMS.map(([k, name, icon]) => `<button type="button" data-tur="ar-add" data-v="${k}"><span aria-hidden="true">${icon}</span><span>${name}</span></button>`).join('')}</div>`
    : items.length < MAX_ITEMS ? '<button type="button" class="link" data-tur="ar-pick">+ Lägg till föremål</button>' : ''}
    ${items.length ? `<fieldset><legend>Hur hittar man dem?</legend><div class="chips">${chip('Leta med kameran', a.cam, 'data-tur="ar-mode" data-v="1"')}${chip('Visas som kort', !a.cam, 'data-tur="ar-mode" data-v=""')}</div></fieldset>
      ${a.cam ? `${help('Stå på platsen, sikta med telefonen och tryck på Placera här. Hoppar du över det sprids föremålen ut runt spelaren.')}<button type="button" class="primary" data-tur="ar-test">Provtitta i kameran</button>` : help('Korten dyker upp av sig själva när man kommer fram.')}` : ''}</div>`;
}
const SECS = [[0, 'Ingen'], [30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min']];
function challengeForm(s, lead) {
  const c = s.ch, mission = c?.type === 'mission';
  return `<div class="card tur-form">${lead ? '' : `<h2>Utmaning</h2>${help('Valfritt. Lägg till en fråga eller ett uppdrag med poäng.')}
    <div class="chips">${chip('Ingen', !c, 'data-tur="ch" data-v=""')}${CHALLENGES.map(([k, l]) => chip(l, c?.type === k, `data-tur="ch" data-v="${k}"`)).join('')}</div>`}
    ${!c ? '' : `<label>${mission ? 'Vad ska man göra?' : 'Frågan'}<textarea class="tur-in" rows="2" maxlength="500" data-tf="ch.q" placeholder="${{ mission: 'T.ex. Ta en bild där alla gör samma min som statyn', number: 'T.ex. Vilket år föddes mormor?', order: 'T.ex. Vad hände först?' }[c.type] || 'T.ex. Hur många lejon finns på fontänen?'}">${esc(c.q)}</textarea></label>
      ${c.type === 'quiz' ? `<fieldset><legend>Svar. Markera det rätta.</legend>${c.options.map((o, j) => `<div class="tur-opt"><input type="radio" name="tur-correct" data-turbox="correct" value="${j}" ${c.correct === j ? 'checked' : ''} aria-label="Rätt svar"><input class="tur-in" maxlength="120" data-tf="ch.options.${j}" value="${esc(o)}" placeholder="Svar ${'ABCD'[j]}" aria-label="Svar ${'ABCD'[j]}"></div>`).join('')}</fieldset>${help('Du kan lämna C och D tomma.')}` : ''}
      ${c.type === 'order' ? `<fieldset><legend>Skriv dem i rätt ordning</legend>${c.options.map((o, j) => `<div class="tur-opt"><b>${j + 1}</b><input class="tur-in" maxlength="120" data-tf="ch.options.${j}" value="${esc(o)}" aria-label="${j + 1}"></div>`).join('')}</fieldset>${help('Appen blandar dem åt deltagarna. Lämna rader du inte behöver tomma.')}` : ''}
      ${c.type === 'text' ? `<label>Rätt svar<input class="tur-in" maxlength="200" data-tf="ch.answer" value="${esc(c.answer)}" placeholder="T.ex. fyra, 4"></label>${help('Skriv flera godkända svar med komma emellan.')}` : ''}
      ${c.type === 'number' ? `<label>Rätt svar<input class="tur-in" inputmode="decimal" maxlength="20" data-tf="ch.answer" value="${esc(c.answer)}" placeholder="T.ex. 1931"></label>
        <fieldset><legend>Hur nära räcker?</legend><div class="chips">${[0, 1, 2, 5, 10, 100].map((n) => chip(n ? `±${n}` : 'Exakt', (c.tol || 0) === n, `data-tur="tol" data-v="${n}"`)).join('')}</div></fieldset>` : ''}
      ${mission ? `<label class="tur-check"><input type="checkbox" data-turbox="shot" ${c.photo ? 'checked' : ''}><span><b>Deltagarna tar en bild</b><br>Bilderna visas i slutet och stannar i deras telefon.</span></label>
        <fieldset><legend>Tidsgräns</legend><div class="chips">${SECS.map(([n, l]) => chip(l, (c.secs || 0) === n, `data-tur="secs" data-v="${n}"`)).join('')}</div></fieldset>`
    : `<label>Ledtråd (valfritt)<input class="tur-in" maxlength="200" data-tf="ch.hint" value="${esc(c.hint)}"></label>`}
      <fieldset><legend>Poäng</legend><div class="chips">${[5, 10, 20, 50].map((n) => chip(String(n), c.pts === n, `data-tur="pts" data-v="${n}"`)).join('')}</div></fieldset>`}</div>`;
}
// Ändrar turen som redigeras. fn(tur, steg)
function change(fn, redraw = true) {
  const t = getMine(E.id);
  if (!t) return;
  fn(t, t.steps[E.page]);
  putMine(t);
  if (redraw) draw();
}
const dirty = (t, step, kind) => { t.dirty = [...new Set([...(t.dirty || []), store.mediaId(step, kind)])]; };

const clearSearch = () => { E.q = ''; E.found = ''; E.results = null; };
async function searchPlace(q) {
  if (!q) return;
  // Resultatet sparas i E, så att det finns kvar om appen ritar om sidan under tiden.
  const id = E.id, page = E.page;
  const show = (html) => { if (E?.id !== id || E.page !== page) return; E.q = q; E.found = html; const box = $('#tur-results'); if (box) box.innerHTML = html; };
  show('<p class="meta">Söker…</p>');
  const t = getMine(E.id), prev = t.steps.slice(0, E.page).reverse().find(placed);
  const near = prev || (x.state.lat != null ? { lat: x.state.lat, lon: x.state.lon } : null);
  let r = [];
  if (x.gkey()) {
    try {
      const g = await x.getJSON('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': x.gkey(), 'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location' },
        body: JSON.stringify({ textQuery: q, languageCode: x.state.lang, pageSize: 6, ...(near ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lon }, radius: 30000 } } } : {}) }) }, 10000);
      r = (g.places || []).map((p) => ({ name: p.displayName?.text || '', addr: p.formattedAddress || '', lat: p.location.latitude, lon: p.location.longitude }));
    } catch { /* OpenStreetMap i stället */ }
  }
  if (!r.length) {
    try {
      const bias = near ? `&viewbox=${near.lon - 0.4},${near.lat + 0.25},${near.lon + 0.4},${near.lat - 0.25}` : '';
      const n = await x.nominatim(`search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}${bias}`);
      r = n.map((p) => ({ name: p.name || p.display_name.split(',')[0], addr: p.display_name, lat: Number(p.lat), lon: Number(p.lon) }));
    } catch { return show('<p class="meta err">Sökningen misslyckades. Tryck på kartan i stället.</p>'); }
  }
  if (E?.id === id && E.page === page) E.results = r;
  show(r.length ? r.map((p, i) => `<button type="button" class="tur-hit no-i18n" data-tur="hit" data-i="${i}"><b>${esc(p.name)}</b><span class="meta">${esc(p.addr)}</span></button>`).join('') : '<p class="meta">Hittade ingen sådan plats. Prova med stadens namn också, eller tryck på kartan.</p>');
}
// Ett namn som appen har fyllt i byts när man väljer en annan plats. Det man har skrivit själv rörs aldrig.
let autoName = { step: '', name: '' };
function setPos(lat, lon, name = '') {
  clearSearch(); E.move = false;
  let step = null;
  change((t, s) => {
    const auto = s.name.trim() && autoName.step === s.id && autoName.name === s.name, far = placed(s) && x.distKm(s.lat, s.lon, lat, lon) > 0.1;
    s.lat = Math.round(lat * 1e6) / 1e6; s.lon = Math.round(lon * 1e6) / 1e6;
    if (auto && (name || far)) s.name = '';
    if (name && !s.name.trim()) { s.name = name.slice(0, 120); autoName = { step: s.id, name: s.name }; }
    if (E.page === 0) { t.city = ''; t.country = ''; }
    step = { ...s };
  });
  if (step && !step.name.trim()) suggestName(E.id, step);
}
// Tryckte man på kartan hämtas namnet på det som ligger där. Sidan ritas inte om, eftersom man kan ha börjat skriva.
async function suggestName(id, { id: step, lat, lon }) {
  let name = '';
  try { const r = await x.nominatim(`reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lon}`), a = r.address || {}; name = (r.name || [a.road, a.house_number].filter(Boolean).join(' ')).slice(0, 120); } catch { /* man skriver namnet själv */ }
  const t = getMine(id), s = t?.steps.find((a) => a.id === step);
  if (!name || !s || s.name.trim() || s.lat !== lat || s.lon !== lon) return;
  const here = T.screen === 'edit' && E?.id === id && !E.pick && t.steps[E.page]?.id === step, el = here && $('#view [data-tf="name"]');
  if (el && document.activeElement === el) return;
  s.name = name; autoName = { step, name }; putMine(t);
  if (el) { el.value = name; showName(name); }
}
const showName = (v) => { const h = $('#tur-h1'); if (h) h.textContent = v.trim() || x.tr('Ny plats'); };
async function ensureCity(id) {
  const t = getMine(id), s = t?.steps.find(placed);
  if (!s || t.city) return;
  try {
    const r = await x.nominatim(`reverse?format=jsonv2&zoom=12&addressdetails=1&lat=${s.lat}&lon=${s.lon}`);
    const cur = getMine(id);
    if (!cur) return;
    cur.city = r.address?.city || r.address?.town || r.address?.village || r.address?.municipality || '';
    cur.country = r.address?.country || '';
    putMine(cur);
    if (T.open?.id === id && T.open.src === 'own') { Object.assign(T.open, { city: cur.city, country: cur.country, updatedAt: cur.updatedAt }); if (T.screen === 'detail') draw(); }
  } catch { /* utan ort */ }
}
function pickPhoto() {
  const id = E.id, inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  const step = getMine(id).steps[E.page].id;
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    if (!file) return;
    try {
      const { img, thumb } = await photoData(file);
      await mediaPut(mediaKey({ id, src: 'own' }, step, 'img'), img);
      const t = getMine(id), s = t?.steps.find((a) => a.id === step);
      if (!s) return;
      s.img = true; dirty(t, step, 'img');
      if (!t.thumb || t.steps.find((a) => a.img)?.id === step) t.thumb = thumb;
      putMine(t); draw();
    } catch { x.toast('Bilden gick inte att läsa. Prova en annan.'); }
  });
  inp.click();
}
async function keepAudio(id, step, blob) {
  forgetSpot();
  const key = mediaKey({ id, src: 'own' }, step, 'aud');
  try { await mediaPut(key, await blobToData(blob)); } catch (e) { mediaCache.delete(key); throw e; }
  const t = getMine(id), s = t?.steps.find((a) => a.id === step);
  if (!s) return;
  s.aud = true; dirty(t, step, 'aud'); putMine(t); draw();
}
// Granskaren lägger in Storiways egna upplevelser. De betalda texterna finns bara i filen och i databasen, aldrig i appens filer.
function pickLibrary() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.addEventListener('change', async () => {
    if (!inp.files?.[0]) return;
    x.toast('Lägger in upplevelserna…');
    try { await (await import('./firebase/bibliotek/publicera.js')).importLibrary(inp.files[0]); x.toast('Upplevelserna ligger nu här och väntar på dig.'); } catch (e) { x.toast(e.code === 'file' || e instanceof SyntaxError ? 'Filen gick inte att läsa.' : errText(e)); }
    T.house = null; await loadMineTab();
  });
  inp.click();
}
function pickAudio() {
  const id = E.id, inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'audio/*,.mp3,.m4a,.aac,.wav';
  const step = getMine(id).steps[E.page].id;
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    if (!file) return;
    x.stopSpeaking();
    let blob;
    try { blob = await checkFile(file); } catch (e) { return x.toast(e.message === 'size' ? 'Ljudfilen är för stor. Spara den som mp3 eller m4a, högst 8 MB.' : 'Ljudfilen gick inte att läsa. Använd mp3 eller m4a.'); }
    await keepAudio(id, step, blob).catch(() => x.toast('Inspelningen gick inte att spara. Försök igen.'));
  });
  inp.click();
}
let micWait = false; // väntar på svar om mikrofonen, så att två tryck inte ger två inspelningar
async function startRec() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return x.toast('Den här webbläsaren kan inte spela in ljud.');
  x.stopSpeaking();
  if (micWait) return;
  let stream;
  micWait = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return x.toast('Appen får inte använda mikrofonen. Tillåt det i telefonens inställningar.'); } finally { micWait = false; }
  if (!E || E.page < 0) { stream.getTracks().forEach((a) => a.stop()); return; }
  const id = E.id, step = getMine(id).steps[E.page].id;
  // mp4 går att spela på alla telefoner; webm är reserv.
  const mimeType = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: REC_BITS });
  const parts = [], t0 = Date.now();
  recorder = { rec, keep: true, tick: setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); const el = $('#tur-rec-t'); if (el) el.textContent = `${fmtClock(s)} / ${fmtClock(MAX_REC_S)}`; if (s >= MAX_REC_S) stopRec(true); }, 500) };
  const mine = recorder;
  mine.saved = new Promise((ok) => { mine.done = ok; });
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const finish = async () => {
    stream.getTracks().forEach((a) => a.stop());
    if (!mine.keep) return;
    if (!parts.length) throw new Error('Tom inspelning');
    const blob = new Blob(parts, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
    if (blob.size > MAX_FILE) return x.toast('Inspelningen blev för stor. Gör den lite kortare.');
    await keepAudio(id, step, blob);
  };
  rec.onstop = () => finish().catch((e) => { console.warn('Inspelning', e); x.toast('Inspelningen gick inte att spara. Försök igen.'); }).finally(mine.done);
  rec.start(1000);
  E.rec = true; draw();
}
function stopRec(keep) {
  if (E) E.rec = false;
  if (!recorder) return null;
  const r = recorder; recorder = null;
  clearInterval(r.tick); r.keep = keep;
  if (r.rec.state !== 'inactive') r.rec.stop(); else r.done();
  return r.saved;
}

// ---------- Uppläsning och egen röst ----------

const clip = new Audio();
let clipToken = 0;
// Ett långt klipp som stoppas fortsätter där det var nästa gång, inte från början.
let clipKey = '', clipUrl = '', clipName = '', spot = { key: '', at: 0 };
const forgetSpot = () => { spot = { key: '', at: 0 }; };
export function stopClip() {
  clipToken++;
  if (clipKey && !clip.paused && !clip.ended && clip.currentTime > 10) spot = { key: clipKey, at: clip.currentTime - 3 };
  clip.pause(); clipKey = '';
}
// Hoppa tillbaka i ett inspelat ljud. Svarar false om det inte är ett sådant som hörs, då tar appens egen röst hand om det (speechBack i app.js).
export function clipBack(secs) {
  if (!clipKey && (clip.paused || clip.ended)) return false;
  const at = Math.max(0, clip.currentTime - secs);
  if (clip.ended) { // berättelsen är slut och appen säger att frågan kommer: tillbaka till berättelsens slut
    if (T.screen !== 'play') return false;
    x.hushVoice(); clip.currentTime = at; clip.play().catch(() => {}); x.showPlayer(clipName, true);
  } else clip.currentTime = at;
  return true;
}
// Måste köras i ett tryck, så att telefonen tillåter ljud när man kommer fram till nästa stopp.
const ours = (o) => o === START || o === HOUSE;
const narrated = (t) => t.src === 'market' && ours(t.owner);
// Var ljudet till en berättelse finns. I ett gruppspel hämtar värden det från upplevelsen och lägger det i rummet, så att de andra också kan lyssna.
const teller = (t) => {
  if (narrated(t)) return t;
  const r = t.src === 'rooms' && P?.room?.code === t.id ? P.room : null;
  if (!r || r.from.src !== 'market' || !ours(r.from.owner)) return null;
  return r.host ? { id: r.from.id, src: 'market', updatedAt: t.updatedAt } : t;
};
const shared = new Set();
function shareClip(t, s, data) {
  const id = store.mediaId(narrId(t.lang), s.id), k = `${t.id}:${id}`;
  if (t.src !== 'rooms' || !P?.room?.host || shared.has(k)) return;
  shared.add(k); net.addMedia(t.id, { id, data }).catch(() => {}); // finns det redan i rummet säger databasen nej, och det är bra
}
const narrId = (lang) => `n_${lang}`; // dokumentet heter n_{språk}_{stopp}
const narrNote = (t) => (teller(t) ? '<p class="meta">🎙️ <span>Berättarrösten är en påhittad AI-röst.</span></p>' : '');
function unlockClip() { x.unlockSpeech(); if (!clip.dataset.ok) { clip.dataset.ok = '1'; clip.src = x.silentWav(); clip.play().catch(() => { delete clip.dataset.ok; }); } }
// I gratisturerna och i Storiways egna upplevelser, utom där man får ledtrådar, kommer frågan först när berättelsen är slut, så att man hinner höra svaret (Robert, 30 dec 2026).
const asks = (t, s) => !P?.room && (t.owner === START || (t.owner === HOUSE && !s.ar && !Object.keys(s.clues || {}).length)) && !!s.story && !!s.ch && s.ch.type !== 'mission' && !P?.done[s.id];
const waits = (t, s) => asks(t, s) && !P?.noq && P?.asked !== s.id && !P?.done[s.id];
// Frågorna går att stänga av (Robert, 30 dec 2026). Uppdragen står kvar. Valet gäller hela turen och följer med till nästa guidade tur,
// men inte till spel och quiz, där frågorna är själva upplevelsen.
const muted = (t, s) => !!P?.noq && asks(t, s);
const calm = (t) => t.owner === START || !(t.types || []).some((k) => ['spel', 'quiz', 'skattjakt'].includes(k));
function setNoq(off) {
  P.noq = off; clearInterval(asking);
  if (calm(P.tour)) { if (off) write('tour-noq', 1); else localStorage.removeItem('tour-noq'); }
  if (!off && P.phase === 'here') P.asked = P.tour.steps[P.i].id;
  savePlay();
}
let asking = 0;
function ask(id) { clearInterval(asking); if (!P || P.asked === id) return; P.asked = id; savePlay(); if (T.screen === 'play') draw(); }
function askAfter(s) {
  clearInterval(asking);
  let heard = false, quiet = 0, n = 0, token = 0;
  asking = setInterval(() => {
    if (P?.phase !== 'here' || P.tour.steps[P.i]?.id !== s.id || P.done[s.id]) return clearInterval(asking);
    n++;
    if (x.isSpeaking()) { heard = true; quiet = 0; token = clipToken; } else quiet++;
    if (!(heard ? quiet > 2 : n > 30)) return; // 15 sekunder utan ljud: uppläsningen kom aldrig igång
    ask(s.id);
    // Sägs först nu, så att det inte hörs om man har stängt av frågorna eller stoppat rösten under berättelsen.
    if (heard && token === clipToken) x.speak(P.tour.owner === START ? 'Nu kommer en fråga. Svaret fanns i berättelsen.' : 'Nu kommer en utmaning. Titta på skärmen.', 'Tur');
  }, 500);
}
async function hear(t, s, after = '') {
  x.stopSpeaking(); stopClip();
  const token = clipToken;
  const say = async () => {
    const story = await storyText(t, s);
    if (token !== clipToken) return;
    if (story.text) x.speakIn(story.text, s.name || 'Tur', story.lang);
    if (after) { if (story.text) x.speakMore(after); else x.speak(after, 'Tur'); }
  };
  // På ett långsamt nät syns det att rösten hämtas, och frågan väntar (askAfter ser att något pågår). Dröjer det längre än 12 sekunder läser appen upp i stället.
  const fetched = async (...media) => {
    const show = setTimeout(() => { if (token === clipToken) x.showPlayer(x.tr('Hämtar…'), false, false); }, 1500);
    let late;
    const v = await Promise.race([getMedia(...media), new Promise((ok) => { late = setTimeout(ok, 12000, null); })]);
    clearTimeout(show); clearTimeout(late);
    if (!v && token === clipToken) x.hidePlayer();
    return v;
  };
  // Den påhittade AI-berättaren i gratisturerna och Storiways egna upplevelser. Ljudet finns färdigt för varje språk (firebase/startturer/rost.js), annars läser appen upp.
  const from = teller(t), told = from ? await fetched(from, narrId(t.lang), s.id) : null;
  if (token !== clipToken) return;
  if (told && /^data:audio\//.test(told)) { shareClip(t, s, told); return playClip(told, mediaKey(from, narrId(t.lang), s.id)); }
  if (from && s.story.trim() && P && !P.noClip && !t.saga) { P.noClip = true; x.toast('Berättarens inspelade röst gick inte att hämta. Appens vanliga röst läser i stället.'); }
  // Är texten översatt läses översättningen upp. Skaparens egen röst hörs när man väljer originalets språk.
  if (!s.aud || (t.from && s.story.trim())) return say();
  const v = await fetched(t, s.id, 'aud');
  if (token !== clipToken) return;
  if (!v || !/^data:audio\//.test(v)) return say();
  return playClip(v, mediaKey(t, s.id, 'aud'));
  async function playClip(data, key) {
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clip.src = clipUrl = URL.createObjectURL(dataToBlob(data));
    const from = spot.key === key ? spot.at : 0;
    clip.onloadedmetadata = from ? () => { clip.onloadedmetadata = null; clip.currentTime = from; } : null;
    forgetSpot(); clipKey = key; clipName = s.name || 'Tur';
    clip.onended = () => { x.hidePlayer(); if (after && token === clipToken) x.speak(after, 'Tur'); };
    clip.onerror = () => { if (token === clipToken) { x.hidePlayer(); say(); } };
    try { await clip.play(); if (token === clipToken) x.showPlayer(s.name || 'Tur', true); } catch { /* onerror tar hand om det */ if (token === clipToken && !clip.error) say(); }
  }
}
// Till spökberättelserna (sagor.js), som har sin röst på samma ställe och spelar den i samma spelare.
export const tellStory = (t, s) => hear(t, s);
export const storyVoice = (t, step) => getMedia(t, narrId(t.lang), step);
export const unlockVoice = unlockClip;
// Ett riktigt ljud som hör till berättelsen, med uppgift om var det kommer ifrån.
const soundCard = (s) => `<div class="card tur-snd"><button type="button" class="primary" data-tur="snd" data-s="${esc(s.id)}">${icon('speaker')}<span>Hör ljudet</span></button><p class="meta no-i18n">${esc(s.snd)}</p></div>`;
async function playSound(t, id) {
  x.stopSpeaking(); stopClip();
  const token = clipToken, v = await getMedia(t, id, 'snd');
  if (token !== clipToken) return;
  if (!v || !/^data:audio\//.test(v)) return x.toast('Ljudet gick inte att hämta. Kontrollera nätet.');
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clip.onloadedmetadata = null; clip.onended = () => x.hidePlayer(); clip.onerror = () => x.hidePlayer();
  clip.src = clipUrl = URL.createObjectURL(dataToBlob(v));
  try { await clip.play(); if (token === clipToken) x.showPlayer('Hör ljudet'); } catch { x.hidePlayer(); }
}
// Turens text på användarens språk om det går, annars på turens eget språk.
async function translated(t, texts) {
  if (t.lang === x.state.lang || !x.gkey() || t.to) return { texts, lang: t.lang };
  try { return { texts: await x.translate(texts, t.lang, x.state.lang, tourNames(t)), lang: x.state.lang }; } catch { return { texts, lang: t.lang }; }
}
async function storyText(t, s) { const r = await translated(t, [s.story.trim() || s.ch?.q.trim() || '']); return { text: r.texts[0], lang: r.lang }; }

// ---------- Gå turen ----------

const savePlay = () => (P ? write('tour-play', P) : localStorage.removeItem('tour-play'));
async function startTour(t) {
  if (!t.steps?.length) return;
  unlisten?.(); unlisten = null; G = null;
  unlockClip();
  P = { tour: { id: t.id, src: t.src, inspect: !!t.inspect, owner: t.owner || '', narr: t.narr || '', types: typesOf(t), title: t.title, desc: '', city: '', country: '', tr: t.tr || {}, kept: keepText(t) || t.kept || null, to: pickedLang(t), mode: t.mode, secret: !!t.secret, lang: t.lang, updatedAt: t.updatedAt, roles: room.cleanRoles(t.roles), mole: '', steps: t.steps.filter((s) => s.free || placed(s)) }, i: 0, phase: 'setup', done: {}, teams: [], at: Date.now() };
  P.noq = calm(P.tour) && !!read('tour-noq', 0);
  if (!P.tour.steps.length) { P = null; return x.toast('Det finns inget att starta än. Lägg till en del först.'); }
  // Bilder och ljud hämtas i förväg, så att turen fungerar även där täckningen är dålig.
  (async () => { const now = loc(P.tour); for (const m of mediaOf(now)) if (P) await getMedia(now, ...m); })().catch(() => {});
  if (P.tour.steps.some((s) => s.ar?.cam)) preloadAR().catch(() => {});
  if (!t.steps.some((s) => s.ch) && !hasPrep(t.id)) return begin();
  savePlay(); go('play');
}
function begin() {
  P.phase = 'go'; savePlay();
  resumePlay();
  const s = loc(P.tour).steps[0];
  if (s.free) return arrive();
  x.speak(`Turen börjar. Den har ${P.tour.steps.length} stopp. ${P.tour.secret ? 'Följ riktningen till det första stoppet.' : `Första stoppet är ${s.name}.`} Jag berättar när du är framme.`, 'Tur');
}
let tick = 0;
function resumePlay() {
  // Står man still kommer inga nya positioner, så avståndet kontrolleras också med jämna mellanrum.
  clearInterval(tick); tick = setInterval(() => { if (here) onPos(here.lat, here.lon); }, 4000);
  if (watch == null && navigator.geolocation && P.tour.steps.some(placed)) watch = navigator.geolocation.watchPosition((p) => onPos(p.coords.latitude, p.coords.longitude), () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  navigator.wakeLock?.request('screen').then((l) => { lock?.release?.().catch(() => {}); lock = l; }).catch(() => {});
  go('play');
  const s = P.tour.steps[P.i];
  if (P.phase === 'here' && waits(P.tour, s)) askAfter(s);
}
// Man har lämnat upplevelsen, hur det än gick till. Då ska den vara helt tyst: ingen uppläsning, ingen klocka och ingen bevakning
// av positionen, annars börjar nästa stopp berättas mitt i något annat. Den väntar tills man trycker Fortsätt.
function pausePlay() {
  if (!P || T.screen !== 'play') return;
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null; here = null; clearInterval(tick); tick = 0; clearInterval(asking); stopClock();
  lock?.release?.().catch(() => {}); lock = null;
  x.stopSpeaking(); stopClip();
  unlisten?.(); unlisten = null; G = null;
  T.screen = 'list'; P.left = true; savePlay();
}
function stopPlay() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  clearInterval(tick); tick = 0; here = null; stopClock();
  watch = null; lock?.release?.().catch(() => {}); lock = null;
  x.stopSpeaking(); stopClip();
  unlisten?.(); unlisten = null; G = null;
  dropShots(); P = null; savePlay();
}
function onPos(lat, lon) {
  here = { lat, lon };
  if (!P || P.left || P.phase !== 'go') return;
  const s = P.tour.steps[P.i];
  if (!placed(s)) return;
  const m = x.distKm(lat, lon, s.lat, s.lon) * 1000;
  const el = $('#tur-dist'); if (el) el.innerHTML = distHtml(s);
  moveHere();
  if (m <= ARRIVE[P.tour.mode === 'drive' ? 'drive' : 'walk'] && !x.isSpeaking()) arrive();
}
const distHtml = (s) => {
  const p = here || (x.state.lat != null ? { lat: x.state.lat, lon: x.state.lon } : null);
  if (!p) return '<span>Söker din position…</span>';
  const d = x.distKm(p.lat, p.lon, s.lat, s.lon), b = x.bearing(p.lat, p.lon, s.lat, s.lon);
  return `<span class="tur-arrow" style="transform:rotate(${Math.round(b)}deg)" aria-hidden="true">↑</span><b>${x.fmtDist(d)}</b><span>mot ${x.compassWord(b)}</span>`;
};
// I ett gruppspel räcker det att en kommer fram eller trycker vidare. Rummet i nätet ändras, och alla telefoner följer efter (followRoom).
function arrive() {
  if (!P || P.phase !== 'go') return;
  if (P.room) return push({ here: P.i });
  return enterHere();
}
async function enterHere() {
  const { tour } = P, now = loc(tour), s = now.steps[P.i];
  P.phase = 'here'; (P.was ||= {})[s.id] = true;
  if (s.ar && !s.ar.cam) findAll(s);
  savePlay();
  if (T.screen === 'play') draw(true);
  if (waits(tour, s)) askAfter(s);
  if (leads()) hear(now, s, waits(tour, s) ? '' : s.ar?.cam ? 'Leta efter ledtrådar med kameran.' : s.ch && !P.done[s.id] && !muted(tour, s) && (s.aud || s.story.trim()) ? 'Nu kommer en utmaning. Titta på skärmen.' : '');
  if (now.lang !== x.state.lang && x.gkey() && !tour.to) {
    const tx = [s.story, s.ch?.q || '', s.ch?.hint || '', ...(s.ch?.options || [])], clues = room.cluesOf(s, tour.roles || []), found = s.ar?.items.map((a) => a.text) || [];
    const r = await translated(tour, [...tx, ...clues.map((c) => c.text), ...found]);
    if (P?.tour === tour && r.lang !== tour.lang) { P.tr = { ...(P.tr || {}), [s.id]: [s.name, ...r.texts.slice(0, tx.length)] }; P.trClues = { ...(P.trClues || {}), [s.id]: Object.fromEntries(clues.map((c, i) => [c.id, r.texts[tx.length + i]])) }; P.trAr = { ...(P.trAr || {}), [s.id]: r.texts.slice(tx.length + clues.length) }; savePlay(); if (T.screen === 'play') draw(); }
  }
}
function nextStop() {
  if (P.room && P.i < G.i) { const { hints } = lookOf(G.hint); return push({ hint: lookCode(P.i + 1 < G.i ? P.i + 1 : -1, hints) }); }
  if (P.room) return push({ i: P.i + 1, ...(P.tour.steps[P.i + 1]?.free ? { here: P.i + 1 } : {}) });
  enterStep(P.i + 1);
}
// En sida tillbaka. Svaren ligger per del i P.done, så en besvarad fråga visar bara sitt resultat och ger inga nya poäng.
function prevStep() {
  if (P.i < 1) return;
  if (P.room) return push({ hint: lookCode(P.i - 1, lookOf(G.hint).hints) });
  enterStep(P.i - 1);
}
// Rummet i ett gruppspel går bara framåt (databasreglerna), så en titt bakåt ligger i heltalet hint tillsammans med ledtrådarna:
// 0 och uppåt är delen vars ledtråd är öppnad, -1 är ingenting, och lägre tal bär både delen man tittar på och en bit för varje öppnad ledtråd.
export function lookOf(v) {
  if (!Number.isSafeInteger(v) || v === -1) return { back: -1, hints: 0 };
  if (v >= 0) return { back: -1, hints: v < 41 ? 2 ** v : 0 };
  return { back: ((-1 - v) % 64) - 1, hints: Math.floor((-1 - v) / 64) };
}
export function lookCode(back, hints) {
  if (back < 0 && Number.isInteger(Math.log2(hints))) return Math.log2(hints);
  return -1 - (back + 1) - 64 * hints;
}
const hinted = (hints, i) => Math.floor(hints / 2 ** i) % 2 === 1;
// Ett dubbeltryck, eller två som trycker nästan samtidigt i ett gruppspel, ska inte hoppa över en del.
let enteredAt = 0;
const pageTap = (fn) => { if (Date.now() - enteredAt > (P.room ? 1500 : 600)) fn(); };
// seen: gruppen har redan varit framme vid delen, så vägen dit berättas inte.
function enterStep(i, seen = false) {
  enteredAt = Date.now();
  x.stopSpeaking(); stopClip(); stopClock(); forgetSpot();
  if (P.hint && !P.room) (P.hinted ||= {})[P.tour.steps[P.i]?.id] = true; // går man tillbaka ger frågan fortfarande halva poängen
  P.i = i; P.pick = null; P.wrong = ''; P.show = false; P.asked = ''; P.hint = P.room ? hinted(lookOf(G.hint).hints, i) : !!P.hinted?.[P.tour.steps[i]?.id]; P.picked = []; P.mix = null;
  const { secret } = P.tour, { steps } = loc(P.tour), s = steps[P.i];
  if (!s) { P.phase = 'end'; savePlay(); if (leads()) x.speak(steps.some((a) => a.free) ? 'Nu är du i mål. Bra jobbat!' : 'Det var sista stoppet. Bra jobbat!', 'Tur'); return go('play'); }
  P.phase = 'go'; savePlay(); go('play');
  if (!P.room && (s.free || P.was?.[s.id])) return arrive();
  if (s.free || seen || !leads()) return;
  // Riktningen räknas från förra platsen. Finns ingen sådan än visas den på skärmen.
  const prev = steps.slice(0, P.i).reverse().find(placed);
  if (!prev) return x.speak(secret ? 'Nu ska du till en hemlig plats. Titta på skärmen.' : `Nästa stopp är ${s.name}.`, 'Tur');
  const where = x.walkDir(prev.lat, prev.lon, s);
  x.speak(secret ? `Nästa stopp ligger ${where}.` : `Nästa stopp är ${s.name}, ${where}.`, 'Tur');
}
function stopClock() { if (clock) clearInterval(clock.timer); clock = null; }
function startClock(s) {
  stopClock();
  const end = Date.now() + s.ch.secs * 1000;
  clock = { step: s.id, end, timer: setInterval(() => {
    const el = $('#tur-clock'); if (el) el.textContent = clockText(end - Date.now());
    if (Date.now() < end) return;
    clearInterval(clock.timer); navigator.vibrate?.([300, 150, 300]); x.speak('Tiden är ute!', 'Tur');
  }, 250) };
  draw();
}
const clockText = (ms) => { const n = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
// Bilder från fotouppdrag ligger bara i telefonen tills man avslutar.
const shotKey = (i) => `play:${P.tour.id}:${i}`;
function takeShot() {
  const inp = document.createElement('input'), id = P.tour.id;
  inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    if (!file || P?.tour.id !== id) return;
    try { const { img } = await photoData(file), i = P.shots || 0; await mediaPut(shotKey(i), img); P.shots = i + 1; (P.shotAt ||= []).push(P.tour.steps[P.i].id); P.saved = false; savePlay(); draw(); } catch { x.toast('Bilden gick inte att läsa. Prova en annan.'); }
  });
  inp.click();
}
const allShots = async () => (await Promise.all(Array.from({ length: P.shots || 0 }, (_, i) => mediaCache.get(shotKey(i)) || mediaRun('readonly', (s) => s.get(shotKey(i))).catch(() => null)))).filter(Boolean);
async function saveShots() {
  const files = await Promise.all((await allShots()).map(async (d, i) => new File([await (await fetch(d)).blob()], `storiway-${i + 1}.jpg`, { type: 'image/jpeg' })));
  if (navigator.canShare?.({ files })) { try { await navigator.share({ files }); P.saved = true; savePlay(); } catch { /* avbrutet */ } return; }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  P.saved = true; savePlay();
}
const dropShots = () => { for (let i = 0; i < (P?.shots || 0); i++) mediaDel(shotKey(i)); };
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const rightAnswer = (given, answer) => !!norm(given) && String(answer).split(',').some((a) => norm(a) === norm(given));
function score(s, pts, ok, winners = null) {
  if (P.room) return push({ [`done.${s.id}`]: { pts, ok } });
  P.done[s.id] = { pts, ok, winners };
  if (winners) winners.forEach((i) => { P.teams[i].pts += pts; });
  P.wrong = ''; savePlay(); draw();
}
const ptsOf = (s) => (P.hint ? Math.ceil(s.ch.pts / 2) : s.ch.pts);
const total = () => Object.values(P.done).reduce((a, d) => a + (d.winners ? 0 : d.pts), 0);

// ---------- Ledtrådar ----------

const foundIn = (s) => P.found?.[s.id] || [];
const missing = (s) => (s.ar ? s.ar.items.length - foundIn(s).length : 0);
function setFound(s, list) { P.found = { ...(P.found || {}), [s.id]: list }; savePlay(); }
const findAll = (s) => setFound(s, s.ar.items.map((_, i) => i));
// Ledtrådarnas text, översatt om det går
const clues = (s) => s.ar.items.map((a, i) => ({ ...a, text: P.trAr?.[s.id]?.[i] || a.text }));
const clueHtml = (a) => `<div class="ar-clue"><span aria-hidden="true">${arItem(a.k)[2]}</span><div><b>${arItem(a.k)[1]}</b>${a.text ? `<p class="no-i18n">${esc(a.text)}</p>` : ''}</div></div>`;
function cluesHtml(s) {
  const l = clues(s), got = foundIn(s), left = missing(s);
  return `<div class="card">${s.ar.cam ? `<p class="eyebrow">Ledtrådar</p><h2>${got.length} av ${l.length} hittade</h2>` : '<h2>Ledtrådar</h2>'}${got.map((i) => (l[i] ? clueHtml(l[i]) : '')).join('')}
    ${s.ar.cam ? `${left ? '<p class="meta">Håll upp telefonen och se dig om. Tryck på det du hittar.</p>' : ''}<button type="button" class="${left ? 'primary' : 'link'}" data-tur="ar-look">${left ? 'Leta med kameran' : 'Titta igen'}</button>${left ? '<button type="button" class="link" data-tur="ar-show">Visa ledtrådarna utan kamera</button>' : ''}` : ''}</div>`;
}
// Allt man har hittat vid tidigare stopp, så att man kan lösa gåtan
function bookHtml() {
  const l = loc(P.tour).steps.slice(0, P.i).filter((s) => s.ar && foundIn(s).length);
  const n = l.reduce((a, s) => a + foundIn(s).length, 0);
  return n ? `<details class="card ar-book"><summary><span>Anteckningsboken</span> <span>(${n})</span></summary>${l.map((s) => clues(s).filter((_, i) => foundIn(s).includes(i)).map(clueHtml).join('')).join('')}</details>` : '';
}
const stepPhoto = (t, s) => (s.ar?.items.some((a) => a.k === 'photo') && s.img ? getMedia(t, s.id, 'img').catch(() => null) : null);
async function lookAround() {
  unlockClip();
  const { tour } = P, now = loc(tour), s = now.steps[P.i], list = clues(s);
  await openAR({ items: list, found: foundIn(s), photo: stepPhoto(tour, s), onFound: (i) => {
    if (P?.tour !== tour) return;
    setFound(s, [...new Set([...foundIn(s), i])]);
    if (list[i].text) { x.stopSpeaking(); stopClip(); x.speakIn(list[i].text, s.name || 'Tur', P.trAr?.[s.id] ? x.state.lang : now.lang); }
  } });
  if (P?.tour === tour && T.screen === 'play') draw();
}

const prevHtml = () => (P.i > 0 ? '<button type="button" class="link inline page-back" data-tur="prev">‹ <span>Tillbaka en sida</span></button>' : '');
function viewPlay() {
  if (!P) return viewList();
  const t = loc(P.tour), n = t.steps.length;
  if (t.waiting) return '<div class="card"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>';
  const quit = '<button type="button" class="link" data-tur="quit">Avsluta</button>';
  const quizzes = t.steps.some((s) => s.ch);
  if (P.phase === 'setup') return `${back('quit')}${prepCard(t.id)}<div class="card"><h1 class="no-i18n">${esc(t.title)}</h1>${quizzes ? '<h2>Spelar ni i lag?</h2><p class="meta">Skriv lagens namn så räknar appen poäng för varje lag. Lämna tomt om ni spelar tillsammans.</p>' : ''}
      <form data-turform="teams" class="own-form">${(quizzes ? [1, 2, 3, 4] : []).map((i) => `<input name="t" maxlength="30" placeholder="Lag ${i}" aria-label="Lag ${i}">`).join('')}${t.steps.some((s) => asks(t, s)) ? `<label class="tur-check"><input type="checkbox" data-turbox="quizon" ${P.noq ? '' : 'checked'}><span>Ställ frågor om berättelserna</span></label>` : ''}<button class="primary">Börja</button></form></div>`;
  if (P.phase === 'end') return endHtml(t);
  if (P.room && !G) return `<div class="card"><p class="meta" role="status">Ansluter till de andra…</p><button type="button" class="link" data-tur="resume">Försök igen</button>${quit}</div>`;
  if (P.phase === 'lobby') return `${room.viewLobby(P.room, G, t, prepCard(P.room.from.id, { phones: true, guest: !P.room.host }))}${quit}`;
  const s = t.steps[P.i], tr = t.from && !P.room ? null : P.tr?.[s.id], group = P.room ? room.molePanel(t, G, P.room) + room.teamPanel(t, G, P.room) : '';
  const bar = `<div class="tur-bar"><span>${t.steps.some((a) => a.free) ? 'Del' : 'Stopp'} ${P.i + 1} av ${n}</span>${P.teams.length ? `<span class="no-i18n">${P.teams.map((a) => `${esc(a.name)} ${a.pts}`).join(' · ')}</span>` : t.steps.some((a) => a.ch && !muted(t, a)) ? `<b>${total()} poäng</b>` : ''}</div>`;
  if (P.phase === 'go') return `<div class="tur-play">${bar}<div class="card"><p class="eyebrow">Nästa stopp</p>${t.secret ? '<h1>Hemligt stopp</h1>' : `<h1 class="no-i18n">${esc(s.name)}</h1>`}
      <p class="tur-dist" id="tur-dist">${distHtml(s)}</p>
      <p class="meta">Berättelsen startar av sig själv när du är framme. Låt appen vara öppen.</p>
      <div class="tur-row">${t.secret ? '' : `<a class="primary small" href="${esc(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=${t.mode === 'drive' ? 'driving' : 'walking'}`)}" target="_blank" rel="noopener">Visa vägen</a>`}<button type="button" class="link inline" data-tur="arrived">Jag är här</button><button type="button" class="link inline" data-tur="skip">Hoppa över</button></div></div>
      ${prevHtml()}${bookHtml()}${t.secret ? '' : '<div class="tur-map-slot"></div>'}${group}${quit}</div>`;
  const next = P.i === n - 1 ? 'Avsluta och se resultatet' : t.steps[P.i + 1].free ? 'Fortsätt' : 'Nästa stopp';
  const hunt = s.ar && missing(s) > 0, quiet = muted(t, s), waiting = hunt || (s.ch && !P.done[s.id] && !quiet);
  // Bilden är själv en ledtråd om den ska hittas i kameran.
  const cover = s.img && !(hunt && s.ar.items.some((a) => a.k === 'photo'));
  const told = s.name || s.story || cover || s.aud, later = waits(t, s);
  return `<div class="tur-play">${bar}${!told ? '' : `<div class="card">${cover ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}${picsHtml(s)}<h1 class="no-i18n">${esc(tr?.[0] || s.name)}</h1>
      ${s.story || s.aud ? listen(s.id) : ''}${s.story ? narrNote(t) : ''}<p class="no-i18n tur-pre tur-story">${esc(tr?.[1] || s.story)}</p></div>`}
      ${s.snd ? soundCard(s) : ''}
      ${(t.from && t.owner !== HOUSE) || tr ? autoNote(t.from || t.lang) : ''}
      ${room.cluePanel(t, s, P.room && G, P.room, P.trClues?.[s.id])}${s.ar ? cluesHtml(s) : ''}${bookHtml()}${quiet ? `<p class="meta"><span>Frågorna är avstängda.</span> <button type="button" class="link inline" data-tur="quiz-on">Visa frågorna igen</button></p>` : s.ch && !hunt ? (later ? `<div class="card tur-ch"><p>${t.owner === START ? 'Frågan kommer när berättelsen är slut. Svaret finns i berättelsen.' : 'Frågan kommer när berättelsen är slut.'}</p><button type="button" class="link" data-tur="ask">Visa frågan nu</button></div>` : challengeHtml(s, tr)) : ''}
      ${asks(t, s) && !quiet ? '<button type="button" class="link" data-tur="quiz-off">Inga fler frågor i turen</button>' : ''}
      <button type="button" class="${waiting ? 'link' : 'primary'}" data-tur="step">${hunt ? 'Hoppa över stoppet' : waiting ? 'Hoppa över utmaningen' : next}</button>${prevHtml()}${group}${quit}</div>`;
}
function challengeHtml(s, tr) {
  const c = s.ch, d = P.done[s.id];
  const q = tr?.[2] || c.q, opts = c.options?.map((o, i) => tr?.[4 + i] || o) || [];
  const answer = c.type === 'quiz' ? opts[c.correct] : c.type === 'text' ? c.answer.split(',')[0].trim() : c.type === 'number' ? c.answer : c.type === 'order' ? orderItems(c).map((i) => opts[i]).join(' → ') : '';
  let h = `<div class="card tur-ch"><p class="eyebrow">${blockOf(s).k === 'story' ? 'Utmaning' : blockOf(s).label}</p><h2 class="no-i18n">${esc(q)}</h2>`;
  const ans = answer ? `<p><span>Rätt svar:</span> <b class="no-i18n">${esc(answer)}</b></p>` : '';
  if (d) return `${h}<p class="tur-res ${d.ok ? 'ok' : 'no'}">${d.winners ? (d.winners.length ? `<span class="no-i18n">${d.winners.map((i) => esc(P.teams[i].name)).join(', ')}</span> <b>+${d.pts}</b>` : 'Inget lag klarade den.') : d.ok ? `Rätt! ${d.pts} poäng.` : 'Inga poäng den här gången.'}</p>${ans}</div>`;
  if (P.hint && c.hint) h += `<p><b>Ledtråd:</b> <span class="no-i18n">${esc(tr?.[3] || c.hint)}</span></p>`;
  const hint = c.hint && !P.hint ? '<button type="button" class="link inline" data-tur="hint">Ledtråd (halva poängen)</button>' : '';
  if (c.type === 'order' && !P.mix) { P.mix = shuffled(c); P.picked = []; savePlay(); }
  if (c.secs) h += clock?.step === s.id ? `<p class="tur-clock" id="tur-clock">${clockText(clock.end - Date.now())}</p>` : `<button type="button" class="listen" data-tur="clock">⏱ Starta klockan: ${clockText(c.secs * 1000)}</button>`;
  if (c.type === 'mission' && c.photo) h += `<div class="tur-shots">${shotsHtml(s.id)}</div><button type="button" class="listen" data-tur="shot">📷 ${P.shotAt?.includes(s.id) ? 'Ta en bild till' : 'Ta en bild'}</button>`;
  if (P.teams.length) {
    if (c.type !== 'mission' && !P.show) return `${h}${opts.filter(Boolean).length ? `<ol class="tur-abc no-i18n">${(P.mix ? P.mix.map((i) => opts[i]) : opts).map((o) => (o ? `<li>${esc(o)}</li>` : '')).join('')}</ol>` : ''}<div class="tur-row">${hint}<button type="button" class="primary small" data-tur="reveal">Visa svaret</button></div></div>`;
    return `${h}${ans}<form data-turform="winners"><fieldset><legend>Vilka lag klarade den?</legend>${P.teams.map((a, i) => `<label class="tur-check"><input type="checkbox" name="w" value="${i}"><span class="no-i18n">${esc(a.name)}</span></label>`).join('')}</fieldset><button class="primary small">Spara poängen</button></form></div>`;
  }
  if (c.type === 'quiz') return `${h}<div class="tur-opts">${opts.map((o, i) => (o ? `<button type="button" class="quiz-opt no-i18n${P.pick === i ? ' on' : ''}" data-tur="answer" data-i="${i}"><b>${'ABCD'[i]}</b> ${esc(o)}</button>` : '')).join('')}</div>${P.room ? (P.pick != null ? '<button type="button" class="primary" data-tur="answer-ok">Svara för gruppen</button>' : '<p class="meta">Prata ihop er först. Ni har ett svar tillsammans.</p>') : ''}${hint}</div>`;
  if (c.type === 'order') return `${h}<p class="meta">Tryck på dem i rätt ordning.</p><div class="tur-opts">${P.mix.map((i) => { const n = P.picked.indexOf(i); return `<button type="button" class="quiz-opt no-i18n${n >= 0 ? ' on' : ''}" data-tur="order" data-i="${i}"><b>${n >= 0 ? n + 1 : '·'}</b> ${esc(opts[i])}</button>`; }).join('')}</div>${P.picked.length === P.mix.length ? '<button type="button" class="primary" data-tur="order-ok">Svara</button>' : ''}${hint}</div>`;
  if (c.type === 'number') return `${h}<form data-turform="answer" class="tur-search"><input class="tur-in" name="a" maxlength="20" inputmode="decimal" placeholder="Din gissning" aria-label="Din gissning" autocomplete="off"><button class="primary small">Svara</button></form>${c.tol ? `<p class="meta">±${c.tol} räknas som rätt.</p>` : ''}${hint}</div>`;
  if (c.type === 'text') return `${h}<form data-turform="answer" class="tur-search"><input class="tur-in" name="a" maxlength="120" placeholder="Ditt svar" aria-label="Ditt svar" autocomplete="off"><button class="primary small">Svara</button></form>${P.wrong ? '<p class="meta err">Inte riktigt. Försök igen.</p>' : ''}<div class="tur-row">${hint}<button type="button" class="link inline" data-tur="give-up">Visa svaret</button></div></div>`;
  return `${h}<button type="button" class="primary" data-tur="mission">Klart!</button></div>`;
}
// Utan steg visas alla bilder.
const shotsHtml = (step = '') => (P.shotAt || []).map((id, i) => (!step || id === step ? `<img data-tshot="${i}" alt="">` : '')).join('');
// I ett gruppspel är P.tour rummets kopia. Betyget gäller den tur som kopian kommer från.
// Rummet säger inte vad turen kostar, så det hämtas från turens kort. Kostar den något är det köparen som sätter betyg (databasen nekar gästerna).
const cards = {};
function rated() {
  if (!P.room) return P.tour;
  const { id, src } = P.room.from, t = { ...P.room.from, inspect: false };
  if (src !== 'market') return t;
  const card = cards[id] || T.market.find((m) => m.id === id) || T.house?.find((m) => m.id === id);
  if (!card) { cards[id] = { wait: true }; store.fetchTour(id).then((c) => { if (c) { cards[id] = c; if (T.screen === 'play') draw(); } }).catch(() => {}); }
  return { ...t, price: card?.price || 0, locked: !card || !!card.wait || (!!card.price && !P.room.host) };
}
function endHtml(t) {
  markDone(P.room ? P.room.from : P.tour);
  const max = t.steps.reduce((a, s) => a + (s.ch && !muted(t, s) ? s.ch.pts : 0), 0);
  const teams = P.teams.slice().sort((a, b) => b.pts - a.pts);
  return `<div class="card tur-end"><p class="eyebrow">I mål</p><h1 class="no-i18n">${esc(t.title)}</h1>
      ${teams.length ? `<ol class="no-i18n">${teams.map((a) => `<li><b>${esc(a.name)}</b> ${a.pts}</li>`).join('')}</ol>` : max ? `<p class="tur-total">${total()} av ${max} poäng</p>` : '<p>Du är klar med hela upplevelsen. Bra jobbat!</p>'}
      ${P.room ? room.moleReveal(G) : ''}${P.shots ? `<div class="tur-shots all">${shotsHtml()}</div><button type="button" class="listen" data-tur="shots-save">Spara eller dela bilderna</button><p class="meta">Bilderna finns bara i den här telefonen och tas bort när du trycker Klar.</p>` : ''}
      ${canRate(rated()) ? `<div class="tur-end-rate"><p>Vad tyckte du om upplevelsen?</p>${starPick(0)}<p class="meta">Tryck på en stjärna för att sätta betyg.</p></div>` : ''}<button type="button" class="${canRate(rated()) ? 'link' : 'primary'}" data-tur="finish">Klar</button>${prevHtml()}</div>`;
}

// ---------- Karta ----------

const M = { el: null, m: null, layer: null, me: null };
export async function mount() {
  hydrate();
  const qr = $('#tur-qr');
  if (qr && P?.room) room.qrSvg(roomUrl(P.room.code)).then((svg) => { qr.innerHTML = svg; }).catch(() => qr.remove());
  document.querySelector('.tur-nav [aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  const slot = $('.tur-map-slot');
  if (!slot) return;
  if (!M.el) { M.el = document.createElement('div'); M.el.className = 'map tur-map'; M.el.setAttribute('aria-label', 'Karta'); }
  slot.replaceWith(M.el);
  let L;
  try { L = await x.loadLeaflet(); } catch { M.el.textContent = 'Kartan kunde inte laddas just nu.'; return; }
  if (!M.el.isConnected) return;
  if (!M.m) {
    M.m = L.map(M.el, { zoomControl: false });
    L.control.zoom({ position: 'topright' }).addTo(M.m);
    M.m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(M.m);
    M.own = mapLayer(L); // den nedladdade kartan, under kartbilderna
    M.layer = L.layerGroup().addTo(M.m);
    M.m.on('click', (e) => { if (T.screen === 'edit' && E?.page >= 0) setPos(e.latlng.lat, e.latlng.lng); });
  }
  ownMap();
  M.m.invalidateSize(); M.layer.clearLayers(); M.me = null;
  const edit = T.screen === 'edit' && E, play = T.screen === 'play' && P;
  const steps = edit ? getMine(E.id).steps : play ? loc(P.tour).steps : loc(T.open)?.steps || [];
  const active = edit ? E.page : play ? P.i : -1;
  const pts = steps.map((s, i) => ({ s, i })).filter(({ s }) => placed(s));
  if (!(edit && active >= 0) && pts.length > 1) L.polyline(pts.map(({ s }) => [s.lat, s.lon]), { color: '#1f4e5f', weight: 3, opacity: 0.6, dashArray: '4 8' }).addTo(M.layer);
  for (const { s, i } of pts) {
    const mk = L.marker([s.lat, s.lon], { draggable: !!edit && i === active, title: s.name, icon: L.divIcon({ className: `tur-pin${i === active ? ' on' : ''}`, html: String(i + 1), iconSize: [32, 32], iconAnchor: [16, 16] }), zIndexOffset: i === active ? 1000 : 0 }).addTo(M.layer);
    if (edit && i === active) mk.on('dragend', () => { const p = mk.getLatLng(); setPos(p.lat, p.lng); });
    else if (edit) mk.on('click', () => { if (E) actions.page({ dataset: { p: i } }); });
  }
  const me = here || (x.state.lat != null ? { lat: x.state.lat, lon: x.state.lon } : null);
  if (play && me) M.me = L.circleMarker([me.lat, me.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#2a7ae2', fillOpacity: 1 }).addTo(M.layer);
  const cur = steps[active];
  if (edit && active >= 0) {
    const c = cur && placed(cur) ? cur : pts.filter(({ i }) => i < active).pop()?.s || pts[0]?.s || me;
    // Behåll zoomen när man flyttar nålen, men flytta kartan när man byter steg.
    const same = M.key === `${E.id}:${E.page}` && M.m._loaded;
    if (!c) M.m.setView([59.33, 18.06], 4);
    else if (same) { if (!M.m.getBounds().contains([c.lat, c.lon]) || M.m.getZoom() < 12) M.m.setView([c.lat, c.lon], 16); } else M.m.setView([c.lat, c.lon], cur && placed(cur) ? 16 : 13);
    M.key = `${E.id}:${E.page}`;
    return;
  }
  M.key = '';
  const b = play ? [[cur.lat, cur.lon], ...(me && x.distKm(me.lat, me.lon, cur.lat, cur.lon) < 50 ? [[me.lat, me.lon]] : [])] : pts.map(({ s }) => [s.lat, s.lon]);
  if (b.length > 1) M.m.fitBounds(b, { padding: [30, 30], maxZoom: 17 }); else M.m.setView(b[0], 15);
}
async function ownMap() {
  const t = T.screen === 'play' && P ? P.tour : T.screen === 'detail' ? T.open : null, key = t && offline.packOf(t)?.map ? `${t.src}:${t.id}:${offline.packOf(t).at}` : '';
  if (M.ownKey === key) return;
  M.ownKey = key;
  const map = key ? await offline.mapOf(t) : null;
  if (M.ownKey !== key) return;
  if (map) { if (!M.m.hasLayer(M.own)) M.own.addTo(M.m).bringToBack(); M.own.setMap(map); } else M.own.remove();
}
function moveHere() { if (M.me && here) M.me.setLatLng([here.lat, here.lon]); }

// ---------- Det som app.js använder ----------

export function render() {
  if (T.screen === 'edit' && E) return viewEdit();
  if (T.screen === 'play' && P) return viewPlay();
  if (T.screen === 'room' && R) return `${back(R.t ? 'room-back' : 'list')}${R.t ? room.viewNew(R, playName()) : room.viewJoin(R, playName())}`;
  if (T.screen === 'detail') return viewDetail();
  if (T.screen === 'gift') { setTimeout(afterRender); return viewGift(); }
  if (T.screen === 'receipt') return viewReceipt();
  if (T.screen === 'invite') return invites.viewInvite();
  return viewList();
}
// Texterna på det valda språket har kommit. Rör inte sidan medan någon skriver.
function textReady() {
  if (P?.tour && !P.tour.kept?.text) { const k = keepText(P.tour); if (k?.text) { P.tour.kept = k; savePlay(); } }
  const a = document.activeElement;
  if (E || recorder || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#view').contains(a))) { if (T.screen === 'list') redrawList(); return; }
  if (x.state.view === 'har') x.render(); else if (T.screen === 'list' && T.tab === 'hitta' && $('#tur-list')) redrawList(); else draw();
}
// Fliken Skapa längst ner. Den delar vy med Resa (Upplevelser): det egna och skaparen hör till Skapa, andras till Resa.
export const wasMaking = () => x.trip.mode === 'turer' && (T.screen === 'edit' || (T.tab === 'mina' && ['list', 'detail'].includes(T.screen)));
export const making = () => x.state.view === 'resa' && wasMaking();
export function openMake() { if (T.screen === 'edit' && E && getMine(E.id)) { showResa(); return draw(); } actions.studio(); }
export function leaveMake() { leaving(); E = null; T.screen = 'list'; T.tab = 'hitta'; }
export const fullScreen = () => T.screen !== 'list'; // då döljs flikarna Resa till / Utflykt / Turer
export const busy = () => (T.screen === 'edit' && !!E) || (T.screen === 'room' && !!R) || !!recorder || !!unlisten || (!!P && !!tick);
// "Du är mitt i den här", överst i listan och på startsidan. På startsidan bara när man verkligen har börjat.
export function resumeCard(all = false) {
  if (!P || (!all && ['setup', 'end'].includes(P.phase))) return '';
  const now = loc(P.tour);
  return `<div class="card tur-resume">${now.waiting ? '<div class="skeleton"></div>' : `<h2 class="no-i18n">${esc(now.title)}</h2>`}<p class="meta">Du är mitt i den här.</p><div class="tur-row"><button type="button" class="primary small" data-tur="resume">Fortsätt</button><button type="button" class="link inline" data-tur="quit">Avsluta</button></div></div>`;
}
// Förslag på fliken Här: det som går att göra där man är, det närmaste först. Det som går att göra var som helst
// kommer bara med när inget finns i närheten. Betalt föreslås bara för den som kan öppna det, se canOpen.
const HERE_KM = 30, RIGHT_HERE_KM = 2, HERE_ROWS = 3;
// Testare får öppna Storiways egna upplevelser, men inte skaparnas.
const canOpen = (t) => !t.price || onSale() || x.cloud.account.admin || (t.owner === HOUSE && !!x.cloud.account.tester);
const suggested = () => T.market.filter((t) => canOpen(t) && t.id !== P?.tour?.id);
const nearHere = () => suggested().map((t) => ({ t, d: distTo(t) })).filter((a) => a.d != null && a.d < HERE_KM).sort((a, b) => a.d - b.d);
const inMyLang = (t) => langsOf(t).includes(x.state.lang);
// Listan hämtas högst en gång i timmen härifrån. T.loadedAt = 0 betyder att något har ändrats och att den ska hämtas om.
const marketOld = () => T.loadedAt === 0 || Date.now() - (T.loadedAt || read('tours-market-at', 0)) > 36e5;
// Kort rad: avståndet först, sedan det man behöver för att bestämma sig. Resten står när man öppnar den.
const hereRow = (raw, d) => { const t = loc(raw); return t.waiting ? cardWait : `<button type="button" class="tur-card" data-tur="open" data-id="${esc(t.id)}">
    ${/^data:image\//.test(t.thumb || '') ? `<img src="${esc(t.thumb)}" alt="">` : `<span class="tur-ph" aria-hidden="true">${icon(iconOf(t))}</span>`}
    <span class="tur-txt"><b class="no-i18n">${esc(t.title.trim() || x.tr('Utan namn'))}</b>
    <span class="meta">${[d != null ? `<b>${x.fmtDist(d)}</b>` : '', t.price ? `<span class="no-i18n">${esc(priceOf(t.price))}</span>` : '<span>Gratis</span>', `<span>${fmtTime(t.mins)}</span>`, anywhere(t) ? '' : `<span>${t.mode === 'drive' ? 'med bil' : 'till fots'}</span>`].filter(Boolean).join('<i> · </i>')}</span>
    <span class="meta">${makerBadge(t)}${langBadge(t)}${t.ratingCount ? `<span class="tur-stars">${stars(t.ratingSum, t.ratingCount)}</span>` : ''}</span></span></button>`; };
export function hereCard() {
  if (x.state.lat == null || !offline.online()) return ''; // utan nät visas de nedladdade (homeCard)
  if (!T.loading && marketOld()) setTimeout(loadMarket);
  const near = nearHere(), list = near.length ? near : suggested().filter(anywhere).sort((a, b) => inMyLang(b) - inMyLang(a)).map((t) => ({ t, d: null }));
  if (!list.length) return '';
  return `<div class="card tur-here"><h2 class="h-ic">${icon('play')}<span>${!near.length ? 'Gör något där du är' : near[0].d <= RIGHT_HERE_KM ? 'Upplevelser här' : 'Upplevelser i närheten'}</span></h2>
    ${near.length ? '' : '<p class="meta">Det finns ingen upplevelse på plats i närheten än. De här går att göra var som helst.</p>'}
    ${shortList('har-upplev', list.map(({ t, d }) => hereRow(t, d)), HERE_ROWS)}</div>`;
}
// Meningen som läses upp efter "Var är jag?". Varje upplevelse nämns en gång, och bara på språket som rösten talar.
const mentioned = new Set();
export function hereSentence() {
  const a = x.state.lat == null || (P && !['setup', 'end'].includes(P.phase)) ? null : nearHere()[0], t = a && a.d <= RIGHT_HERE_KM ? loc(a.t) : null;
  if (!t || t.waiting || t.lang !== x.state.lang || mentioned.has(t.id)) return '';
  mentioned.add(t.id);
  return `Här finns också upplevelsen ”${t.title.replace(/[”"]/g, '').trim()}”. Du hittar den på skärmen.`;
}
export function homeCard() {
  return `${offline.online() ? '' : savedCard()}${earnCard(x.state.lang, true)}${idolCard(x.state.lang, icon('feet'))}<div class="card"><h2>Upplevelser</h2><p class="meta">Guidade turer, spel, quiz och berättelser. Gör andras, eller skapa en egen om vad du vill.</p>
    <div class="tur-ways"><button type="button" data-tur="home">${icon('play')}<b>Upplev andras</b><small>Turer, spel, quiz och berättelser</small></button><button type="button" class="make" data-tur="studio">${icon('pen')}<b>Skapa eget</b><small>Om vad du vill</small></button></div></div>`;
}
// Till "Vad ska vi göra?" (goda.js): turerna som går att köpa. Tom lista tills försäljningen är byggd och påslagen.
const onSale = () => !!T.sales?.on || (!!T.sales?.test && !!x.cloud.account.admin); // i testläge bara för granskare
export const hasPaid = () => onSale() && T.market.some((t) => t.price > 0);
export async function forSale() {
  if (!store.salesConfig) return [];
  if (!T.sales) T.sales = await store.salesConfig();
  if (!onSale()) return [];
  if (!T.loadedAt) await loadMarket();
  return T.market.filter((t) => t.price > 0 && t.owner !== user()?.uid).map((t) => { const l = loc(t); return { ...t, title: l.title || t.title, desc: l.desc || t.desc }; });
}
export function show(id) { T.tab = 'hitta'; showResa(); openTour(id); }
export const reportInfo = () => (T.open?.title ? { what: `Tur: ${T.open.title}`.slice(0, 190), place: `?tur=${T.open.id}` } : null);
export function onAccount() { if (user() && synced !== user().uid) { T.mineAt = 0; if (T.screen === 'list' && T.tab === 'mina') loadMineTab(); } if (T.screen === 'detail') { if ((T.open?.missing && user()) || (T.open?.locked && (T.buyFor !== user()?.uid || x.cloud.account.admin))) openTour(T.open.id); else draw(); } if (T.screen === 'gift') draw(); invites.onAccount(); offline.check(); }

const REASONS = { bought: 'Du har redan köpt turen.', seller: 'Turen går inte att köpa just nu.', closed: 'Turen går inte att köpa just nu.', cap: 'Turen går inte att köpa just nu.', land: 'Försäljningen är inte öppen i ditt land än.', terms: 'Villkoren har ändrats. Uppdatera sidan och försök igen.', started: 'Turen är redan öppnad, så köpet går inte att ångra.', late: 'Ångertiden på 14 dagar har gått ut.', stopped: 'Turen är stoppad och går inte att öppna. Du kan få tillbaka pengarna.', gift: 'Presenten går inte att använda.', redeemed: 'Presenten är redan inlöst av någon annan.', have: 'Du har redan det här. Ge presenten till någon annan.', giftown: 'Du har skapat turen, så du behöver inte presenten.', state: 'Det går inte just nu. Försök igen senare.', consent: 'Kryssa i rutan först.' };
const errText = (e) => REASONS[e?.reason] || (e?.code === 'permission-denied' ? 'Du har inte behörighet till det.' : 'Det gick inte. Kontrollera nätet och försök igen.');
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { console.warn('Tur', e); x.toast(errText(e)); } finally { if (btn?.isConnected) btn.disabled = false; }
}
// Uppdaterar den öppna egna turen och sparar den i kontot direkt.
async function updateOwn(patch, id = T.open.id) {
  const t = getMine(id), before = { ...t };
  Object.assign(t, patch); putMine(t);
  try { await saveNow(id); } catch (e) { const c = getMine(id); for (const k of Object.keys(patch)) c[k] = before[k]; putMine(c, false); throw e; }
  const c = getMine(id);
  if (T.open?.id === id) { T.open = { ...c, ...measures(c), src: 'own' }; draw(); } else if (E?.id === id) draw();
}
// Vem som får se turen. En tur som inte har sparats i kontot än (t.ex. utan namn) ändras bara i telefonen.
async function changeAudience(id, patch) {
  const t = getMine(id);
  if (user() && t.savedAt) return updateOwn(patch, id);
  Object.assign(t, patch); putMine(t);
  if (T.open?.id === id) Object.assign(T.open, patch, { updatedAt: t.updatedAt });
  draw();
}
const sendLink = (id, title) => sendUrl(shareUrl(id), title);
async function sendUrl(url, title) {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); x.toast('Länken är kopierad.'); } catch { window.prompt(x.tr('Kopiera länken och skicka den:'), url); }
}

// ---------- Gruppspel: alla på var sin telefon ----------

const roomUrl = (code) => `${location.origin}${location.pathname}?spel=${code}`;
const playName = () => localStorage.getItem('play-name') || store.publicName();
// Värdens telefon läser upp. Annars pratar alla telefoner i mun på varandra.
// Har värden gått hem tar den som har varit med längst över. host på en spelare i rummet säger vem värden är.
const leads = () => {
  if (!P.room || P.room.host) return true;
  if (!P.room.led || !G || Object.values(G.players).some((p) => p.host)) return false;
  return Object.entries(G.players).sort(([a, p], [b, q]) => p.at - q.at || (a < b ? -1 : 1))[0]?.[0] === P.room.pid;
};
async function push(patch) {
  try { await net.patchRoom(P.room.code, patch); } catch (e) {
    // Nekas ändringen har någon annan redan svarat eller gått vidare. Då visar rummet redan det rätta.
    if (e.code !== 'permission-denied') { console.warn('Spelrum', e); x.toast(errText(e)); }
  }
}
async function connectRoom() {
  unlisten?.(); unlisten = null;
  const code = P.room.code;
  const off = await net.listenRoom(code, (r) => { if (P?.room?.code === code && !P.left) followRoom(r); });
  if (P?.room?.code === code && !P.left) unlisten = off; else off();
}
// Rummet har ändrats: gå dit gruppen är.
function followRoom(r) {
  if (!r || !r.players[P.room.pid]) {
    if (P.phase === 'end' && G) return; // värden har stängt rummet, men resultatet ligger kvar
    stopPlay(); go('list'); return x.toast(r ? 'Du är inte längre med i spelet.' : 'Spelet är avslutat.');
  }
  const seen = JSON.stringify([G, P.phase]);
  G = r;
  if (Object.values(r.players).some((p) => p.host)) P.room.led = true; // rum från före 30 dec 2026 saknar uppgiften
  const { steps } = P.tour, was = P.phase, real = Math.min(r.i, steps.length), { back, hints } = lookOf(r.hint), i = back >= 0 && back < real ? back : real;
  P.done = Object.fromEntries(Object.entries(r.done).map(([k, d]) => [k, { pts: num(d?.pts), ok: d?.ok === true, winners: null }]));
  P.hint = hinted(hints, i);
  if (clock && P.done[clock.step]) stopClock();
  const phase = r.phase === 'lobby' ? 'lobby' : i >= steps.length ? 'end' : i < real || r.here >= i ? 'here' : 'go';
  if (phase === 'lobby') P.phase = phase;
  else if (was === 'lobby' || i !== P.i) {
    enterStep(i, phase === 'here');
    if (was === 'lobby') { navigator.vibrate?.(200); resumePlay(); }
    if (phase === 'here') return enterHere();
    return;
  } else if (phase === 'here' && was === 'go') return enterHere();
  savePlay();
  if (T.screen === 'play' && JSON.stringify([G, P.phase]) !== seen) draw();
}
function playRoom(code, pid, host, r, content) {
  const c = clean({ title: r.title, lang: r.lang, mode: r.mode, secret: r.secret, roles: content.roles, mole: content.mole, steps: content.steps });
  P = { tour: { id: code, src: 'rooms', owner: '', inspect: false, title: c.title, mode: c.mode, secret: c.secret, lang: c.lang, updatedAt: r.at, roles: c.roles, mole: c.mole, steps: c.steps, ...(Object.hasOwn(x.langs, content.from || '') ? { from: content.from } : {}) },
    room: { code, pid, host, from: { id: String(r.tour), src: String(r.src), owner: String(r.owner || '') } }, i: 0, phase: 'lobby', done: {}, teams: [], at: Date.now() };
  G = null; R = null; savePlay(); go('play');
  history.replaceState(null, '', location.pathname);
  // Värdens telefon läser upp. Ljudet hämtas i förväg, så att det kommer direkt.
  if (host) (async () => { const now = P.tour, from = teller(now); if (from) for (const s of now.steps) if (P?.tour === now && s.story.trim()) await getMedia(from, narrId(now.lang), s.id); })().catch(() => {});
  return connectRoom();
}
// Rummet får texterna på det språk värden ser. Svaret på originalets språk godtas också.
function hostText(raw) {
  const t = loc(raw);
  return t.from ? { ...t, steps: t.steps.map((s, i) => (s.ch?.type === 'text' ? { ...s, ch: { ...s.ch, answer: `${s.ch.answer},${raw.steps[i].ch.answer}` } } : s)) } : raw;
}
async function hostRoom(raw, name) {
  const t = hostText(raw), from = t.owner === HOUSE ? '' : t.from || '';
  const steps = t.steps.filter((s) => s.free || placed(s)).map(cleanStep), media = [];
  if (!steps.length) { R.busy = false; draw(); return x.toast('Det finns inget att starta än. Lägg till en del först.'); }
  for (const s of steps) for (const k of kindsOf(s)) { const data = await getMedia(t, s.id, k); if (data) media.push({ id: store.mediaId(s.id, k), data }); }
  const code = newId(20), pid = newId(10), at = Date.now();
  const r = { tour: t.id, src: t.src, owner: t.owner || '', title: t.title, lang: t.lang, mode: t.mode, secret: !!t.secret, size: R.size, steps: steps.length, players: { [pid]: { name, want: '', at, host: true } } };
  const mole = R.mole && R.size >= room.MOLE_MIN ? t.mole || '' : '';
  await net.createRoom(code, r, { roles: room.cleanRoles(t.roles), mole, steps, from }, media);
  await playRoom(code, pid, true, { ...r, at }, { roles: t.roles, mole, steps, from });
}
async function openInvite(code) {
  R = { code, busy: true }; showResa(); go('room');
  const mine = R;
  try { mine.room = await net.getRoom(code); } catch { mine.error = true; }
  mine.busy = false;
  if (R === mine && T.screen === 'room') draw();
}
async function joinRoom(name) {
  const { code } = R, pid = newId(10), at = Date.now();
  const content = await net.getContent(code), r = await net.getRoom(code);
  if (!r || !content || Object.keys(r.players).length >= r.size) { R.room = r; return draw(); }
  // Den som kommer mitt i spelet får rollen som minst antal har.
  const patch = { [`players.${pid}`]: { name, want: '', at } };
  if (r.phase !== 'lobby') patch[`cast.${pid}`] = net.lateRole(room.cleanRoles(content.roles), r.cast);
  try { await net.patchRoom(code, patch); } catch (e) { if (e.code !== 'permission-denied') throw e; R.room = await net.getRoom(code); return draw(); } // någon annan hann före till den sista platsen
  if (P) { endRoom(); stopPlay(); }
  await playRoom(code, pid, false, r, content);
}
const freshCast = (gone) => (G.phase === 'lobby' ? null : net.handOver(G.cast, gone));
// Värden går mitt i spelet: berättarens ljud till resten av delarna läggs i rummet, så att nästa telefon kan spela upp det.
function leaveClips() {
  const t = P.tour, from = teller(t), code = P.room.code, rest = [...t.steps.slice(P.i), ...t.steps.slice(0, P.i).reverse()].filter((s) => s.story.trim());
  if (!from) return;
  (async () => { for (const s of rest) { const id = narrId(t.lang), data = await getMedia(from, id, s.id); if (data) await net.addMedia(code, { id: store.mediaId(id, s.id), data }).catch(() => {}); } })().catch(() => {});
}
// Värden stänger rummet när alla är klara eller om spelet inte har börjat. Annars spelar de andra vidare.
async function endRoom() {
  if (!P?.room) return;
  const { room: { code, pid, host }, phase } = P;
  try {
    if (host && (phase === 'lobby' || phase === 'end')) return await net.dropRoom(code);
    if (host && phase !== 'end') leaveClips();
    const r = G || await net.getRoom(code);
    if (phase !== 'end' && r?.players[pid]) await net.removePlayer(code, pid, r.phase === 'lobby' ? null : net.handOver(r.cast, pid));
  } catch (e) { console.warn('Spelrum', e); } // rummet går ut av sig självt
}

// Ett quiz med bara vanliga frågor ändras i den enkla rutan och spelas i Bilfrågesporten (own-quiz.js).
const plainQuiz = (t) => typesOf(t).includes('quiz') && !t.roles?.length && t.steps.length > 0 && t.steps.every((s) => s.free && s.ch?.type === 'quiz' && s.ch.options.length === 4 && !s.name.trim() && !s.story.trim() && !s.img && !s.aud && !s.ar);
export const ownQuiz = {
  gate: makeGate, askSave,
  all: () => getAll().filter(plainQuiz),
  get: getMine, put: (t) => putMine(t), remove: destroy,
  make: () => ({ ...newTour(TEMPLATES.find((a) => a.k === 'quiz')), steps: [] }),
  step: () => ({ ...newStep(), k: 'quiz', free: true, ch: newChallenge('quiz') }),
  open: (id) => { T.tab = 'mina'; showResa(); openTour(id); },
  edit: (id) => { T.tab = 'mina'; showResa(); openEditor(id); },
  // Hämtar det som finns i kontot första gången man är inloggad. Sant om listan kan ha ändrats.
  sync: async () => {
    if (!user() || synced === user().uid || T.mineBusy) return false;
    T.mineBusy = true;
    try { await syncMine(); return true; } catch { return false; } finally { T.mineBusy = false; }
  },
  // Rutan har stängts: visa ändringen om man står på sidan bakom.
  refresh: (id) => { if (T.screen === 'detail' && T.open?.id === id && T.open.src === 'own' && getMine(id)) openTour(id); else if (T.screen === 'list' && T.tab === 'mina') draw(); },
};
function openEditor(id, page = -1) { E = { id, page, pick: false }; go('edit'); }
// "Klar" i skaparen. Ett utkast som inte är klart sparas eller kastas, det väljer man själv. En inspelning som pågår sparas först.
async function closeEditor() {
  const id = E.id;
  await stopRec(true);
  if (E?.id !== id) return;
  stopClip(); x.stopSpeaking();
  const t = getMine(id);
  if (!t) { E = null; return go('list', { tab: 'mina' }); }
  if (isEmpty(t)) { dropEmpty(t); x.toast('Inget var ifyllt, så inget sparades.'); return go('list', { tab: 'mina' }); }
  if (isDraft(t) && problems(t).length) return askLeave(t);
  leaveEditor(onlyMine(t) ? 'Upplevelsen är sparad. Bara du ser den tills du delar den.' : 'Ändringarna är sparade.');
}
function dropEmpty(t) { if (E?.id === t.id) E = null; removeLocal(t.id); if (t.savedAt) store.deleteTour(t.id).catch(() => {}); }
function leaveEditor(note) { const id = E.id; E = null; T.tab = 'mina'; openTour(id); ensureCity(id); x.toast(note); askSave(); }
function askLeave(t) {
  $('#tur-leave-miss').innerHTML = problems(t).map((m) => `<li>${m.text}</li>`).join('');
  $('#tur-leave').showModal();
}
// Rutan ligger i index.html. Kryss, Esc och tryck utanför (initSheets i app.js) gör ingenting: man är kvar i skaparen.
function initLeave() {
  const box = $('#tur-leave');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-leave]'), a = b?.dataset.leave;
    if (!a) return;
    if (a === 'drop' && E) { const t = getMine(E.id); if (!x.confirmDelete(b, 'Tryck igen för att ta bort')) return; box.close(); return void run(null, async () => { if (await destroy(t)) x.toast('Utkastet är borttaget.'); }); }
    box.close();
    if (a === 'save' && E) leaveEditor('Utkastet är sparat under Mina upplevelser.');
  });
}
// Man lämnar skaparen genom att byta flik i appen. Utkastet finns kvar, men det ska man få veta.
export function leaving() {
  pausePlay();
  if (T.screen !== 'edit' || !E) return;
  const t = getMine(E.id);
  if (!t || isEmpty(t)) { stopRec(false); if (t) dropEmpty(t); E = null; T.screen = 'list'; T.tab = 'mina'; return; }
  stopRec(true);
  x.toast(isDraft(t) ? 'Utkastet är sparat under Mina upplevelser.' : 'Ändringarna är sparade.');
}
// Tar bort turen i telefonen och i kontot. Falskt om det kräver inloggning.
async function destroy(t) {
  if (t.savedAt || t.by) {
    if (!user()) { x.toast('Logga in för att ta bort turen, den finns i ditt konto.'); return false; }
    clearTimeout(timers[t.id]); await (saving[t.id] || Promise.resolve()).catch(() => {}); await store.deleteTour(t.id); T.loadedAt = 0;
  }
  if (E?.id === t.id) E = null;
  removeLocal(t.id); go('list', { tab: 'mina' });
  return true;
}
function removeLocal(id) { offline.remove({ id, src: 'own' }); clearTimeout(timers[id]); const t = getMine(id); t?.steps.forEach((s) => { for (const k of ['img', 'aud']) if (s[k]) mediaDel(mediaKey({ id, src: 'own' }, s.id, k)); }); write('my-tours', getAll().filter((a) => a.id !== id)); }
const showResa = () => { x.trip.mode = 'turer'; x.trip.exp = 'turer'; if (x.state.view !== 'resa') x.setView('resa'); };

const actions = {
  ...invites.actions,
  home: () => { T.screen = P ? T.screen : 'list'; T.tab = 'hitta'; showResa(); go('list'); },
  idol: () => { T.screen = 'list'; showResa(); go('list', { tab: 'hitta', theme: IDOL, type: '', q: '', free: false }); $('#tur-list')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
  'idol-off': () => go('list', { theme: '' }),
  studio: () => { T.screen = 'list'; showResa(); T.mineAt = 0; go('list', { tab: 'mina' }); },
  tab: (b) => { T.mineAt = 0; go('list', { tab: b.dataset.v }); },
  list: () => { T.mineAt = 0; if (R) { R = null; history.replaceState(null, '', location.pathname); } go('list'); },
  ffree: () => { T.free = !T.free; draw(); },
  fgratis: () => { T.gratis = !T.gratis; draw(); },
  snd: (b) => playSound(P.tour, b.dataset.s),
  'house-file': pickLibrary,
  'house-ok': (b) => run(b, async () => { await store.setMarketStatus(T.open.id, 'live'); T.loadedAt = 0; T.house = T.house?.filter((t) => t.id !== T.open.id); x.toast('Den syns nu för alla.'); go('list', { tab: 'mina' }); }),
  type: (b) => change((t) => { t.themes = themesOf(t); t.types = [b.dataset.v]; }),
  theme: (b) => change((t) => {
    const k = b.dataset.v, now = themesOf(t);
    if (!now.includes(k) && now.length >= MAX_THEMES) return x.toast(`Välj högst ${MAX_THEMES} teman.`);
    t.types = typesOf(t); t.themes = now.includes(k) ? now.filter((a) => a !== k) : [...now, k];
  }),
  reload: () => { loadMarket(); redrawList(); },
  pending: () => { T.pending = null; loadMineTab(); draw(); },
  open: (b) => { if (!(x.state.view === 'resa' && x.trip.mode === 'turer')) { T.tab = 'hitta'; showResa(); } openTour(b.dataset.id); },
  inspect: (b) => openTour(b.dataset.id, { inspect: true }),
  edit: () => { const t = getMine(T.open.id); return t && plainQuiz(t) ? x.openQuiz(t.id) : openEditor(T.open.id); },
  fix: (b) => openEditor(T.open.id, Number(b.dataset.p)),
  'close-edit': closeEditor,
  // Redigering
  page: (b) => { stopRec(true); stopClip(); E.pick = E.arPick = E.move = false; E.page = Number(b.dataset.p); go('edit'); },
  next: () => { stopRec(true); stopClip(); E.arPick = E.move = false; E.page++; go('edit'); },
  move: () => { E.move = true; draw(); $('#tur-place')?.focus(); },
  add: () => { stopRec(true); stopClip(); E.arPick = false; E.pick = true; go('edit'); },
  'no-pick': () => { E.pick = false; go('edit'); },
  // Den nya delen hamnar efter den man står på och får samma val av plats eller var som helst.
  // data-quick: knapparna som lägger till nästa plats direkt. data-end: sist i stället för efter den man står på.
  pick: (b) => {
    const steps = getMine(E.id).steps, n = steps.length;
    if ('end' in b.dataset) E.page = E.pick || E.page < 0 ? E.page : n - 1;
    const before = E.page < 0 ? n - 1 : E.page;
    // Är den förra platsen orörd blir det inte en tom plats till.
    if ('quick' in b.dataset && steps[before] && blankStop(steps[before])) { if (E.page !== before || E.pick) { E.pick = false; E.page = before; go('edit'); } return x.toast('Välj först var den här platsen är.'); }
    stopRec(true); stopClip();
    if (n >= MAX_STEPS) return x.toast(`En upplevelse kan ha högst ${MAX_STEPS} delar.`);
    const at = E.page < 0 ? n : E.page + 1, prev = steps[at - 1], block = BLOCKS.find((a) => a.k === b.dataset.v);
    change((t) => t.steps.splice(at, 0, { ...newStep(), k: block.k, free: prev ? !!prev.free : block.k !== 'story', ...block.make() }), false);
    E.pick = E.arPick = E.move = false; E.page = at; go('edit');
  },
  up: () => { change((t) => { t.steps.splice(E.page - 1, 0, t.steps.splice(E.page, 1)[0]); if (E.page <= 1) { t.city = ''; t.country = ''; } }, false); E.page--; go('edit'); },
  down: () => { change((t) => { t.steps.splice(E.page + 1, 0, t.steps.splice(E.page, 1)[0]); if (E.page === 0) { t.city = ''; t.country = ''; } }, false); E.page++; go('edit'); },
  rmstep: (b) => { if (!x.confirmDelete(b)) return; stopRec(false); change((t, s) => { for (const k of ['img', 'aud']) if (s[k]) { mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, k)); dirty(t, s.id, k); } t.steps.splice(E.page, 1); }, false); E.page = Math.min(E.page, getMine(E.id).steps.length - 1); go('edit'); },
  free: (b) => change((t, s) => { s.free = !!b.dataset.v; t.city = ''; t.country = ''; }),
  tol: (b) => change((t, s) => { s.ch.tol = Number(b.dataset.v); }),
  secs: (b) => change((t, s) => { s.ch.secs = Number(b.dataset.v); }),
  mode: (b) => change((t) => { t.mode = b.dataset.v; }),
  hit: (b) => { const p = E.results?.[Number(b.dataset.i)]; if (p) setPos(p.lat, p.lon, p.name); },
  here: (b) => run(b, async () => { const id = E.id, page = E.page; try { const p = await x.getPosition(5000); if (E?.id === id && E.page === page) setPos(p.lat, p.lon); } catch (e) { x.toast(e.message || 'Hittar inte din position.'); } }),
  preview: async () => { unlockClip(); const page = E.page; if (recorder) { await stopRec(true); if (E?.page !== page) return; draw(); } const t = getMine(E.id), s = t.steps[page]; if (!s.story.trim() && !s.aud) return x.toast('Skriv berättelsen först.'); hear({ ...t, src: 'own' }, s); },
  rec: () => (recorder ? (stopRec(true), draw()) : startRec()),
  'aud-file': pickAudio,
  'rec-del': (b) => { if (x.confirmDelete(b)) change((t, s) => { s.aud = false; dirty(t, s.id, 'aud'); mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, 'aud')); }); },
  photo: pickPhoto,
  'photo-del': (b) => { if (x.confirmDelete(b)) change((t, s) => { if (t.steps.find((a) => a.img)?.id === s.id) t.thumb = ''; s.img = false; dirty(t, s.id, 'img'); mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, 'img')); }); },
  'ar-pick': () => { E.arPick = true; draw(); },
  'ar-add': (b) => { const k = b.dataset.v; E.arPick = false; change((t, s) => { s.ar ||= { cam: true, items: [] }; if (s.ar.items.length < MAX_ITEMS) s.ar.items.push({ k, text: '', dir: null, dist: null }); }); if (k === 'photo' && !getMine(E.id).steps[E.page].img) pickPhoto(); },
  'ar-rm': (b) => { if (x.confirmDelete(b)) change((t, s) => { s.ar.items.splice(Number(b.dataset.i), 1); if (!s.ar.items.length) s.ar = null; }); },
  'ar-mode': (b) => change((t, s) => { s.ar.cam = !!b.dataset.v; }),
  'ar-place': async (b) => {
    const { id, page } = E, i = Number(b.dataset.i), t = getMine(id), s = t.steps[page];
    const r = await openAR({ items: s.ar.items, place: i, photo: stepPhoto({ ...t, src: 'own' }, s) });
    if (!r || E?.id !== id || E.page !== page) return;
    change((_, st) => { Object.assign(st.ar.items[i], r); });
    x.toast(r.dir == null ? 'Telefonen har ingen kompass, så föremålet hamnar åt ett annat håll för spelaren.' : 'Föremålet är placerat.');
  },
  'ar-test': () => { const t = getMine(E.id), s = t.steps[E.page]; return openAR({ items: s.ar.items, photo: stepPhoto({ ...t, src: 'own' }, s) }); },
  ch: (b) => change((t, s) => { s.ch = b.dataset.v ? newChallenge(b.dataset.v, s.ch || {}) : null; }),
  pts: (b) => change((t, s) => { s.ch.pts = Number(b.dataset.v); }),
  // Kör utan internet
  'off-get': () => offline.download(T.open),
  'off-map': () => offline.retryMap(T.open),
  'off-del': async (b) => { if (!x.confirmDelete(b)) return; const t = T.open; await offline.remove(t); if (T.open === t) draw(); },
  // Ladda ner, dela och granska
  keep: (b) => { if (!D?.busy) keep(b.dataset.v === 'part'); },
  'keep-save': async () => { const d = D; if (d?.file && await saveFile(d.file)) { d.saved = true; if (T.screen === 'detail') draw(); } },
  share: () => sendLink(T.open.id, loc(T.open).title),
  'share-link': (b) => run(b, async () => { const t = T.open; if (!t.shared) { await updateOwn({ shared: true }); x.toast('Alla som har länken kan öppna den nu.'); } await sendLink(t.id, t.title); }),
  unshare: (b) => run(b, () => updateOwn({ shared: false })),
  submit: (b) => { if (!store.publicName()) return x.toast('Skriv ditt namn först.'); if (!T.consent) return x.toast('Kryssa i rutan först.'); return run(b, async () => { await ensureCity(T.open.id); await updateOwn({ review: 'pending' }); T.consent = false; x.toast('Tack! Upplevelsen är inskickad för granskning.'); }); },
  // Köpa och sälja
  buy: (b) => { const stop = landStop(T.sales); return stop ? x.toast(stop) : run(b, async () => { location.href = (await store.buyTour(T.open.id, currency(), buyInfo(T.sales))).url; }); },
  ...giftActions,
  mina: () => { T.mineAt = 0; go('list', { tab: 'mina' }); },
  unlock: (b) => { if (!T.agree && !T.buy?.gift) return x.toast('Kryssa i rutan först.'); const id = T.open.id; return run(b, async () => { await store.unlockTour(id, T.agree); T.bought = null; await openTour(id); }); },
  'seller-open': (b) => run(b, async () => { location.href = (await store.connectSeller()).url; }),
  'seller-reload': () => { T.seller = null; loadSeller(); draw(); },
  withdraw: (b) => run(b, () => updateOwn({ review: 'none' })),
  hide: (b) => run(b, async () => { await store.setMarketStatus(T.open.id, 'hidden'); T.loadedAt = 0; x.toast('Turen är dold för andra.'); }),
  unhide: (b) => run(b, async () => { await store.setMarketStatus(T.open.id, 'live'); T.loadedAt = 0; x.toast('Turen syns för alla igen.'); }),
  delete: (b) => { if (!x.confirmDelete(b)) return; const t = T.open; return run(b, () => destroy(t)); },
  // Direkt i listan. Bara utkast: finns det en publicerad version öppnas upplevelsen i stället, så att man ser vad man tar bort.
  'draft-del': (b) => {
    if (!x.confirmDelete(b)) return;
    const t = getMine(b.dataset.id);
    if (t) return run(b, async () => { if (t.savedAt && user() && await store.marketStatus(t.id)) return openTour(t.id); if (await destroy(t)) x.toast('Utkastet är borttaget.'); });
  },
  'ask-reject': () => { T.reject = true; draw(); }, 'ask-block': () => { T.reject = true; draw(); }, 'no-reject': () => { T.reject = false; draw(); },
  approve: (b) => run(b, async () => { const t = T.open; try { await store.approveTour(t, { ...cardOf(t), about: (T.about ?? T.market.find((m) => m.id === t.id)?.about ?? '').trim().slice(0, 60) }); } catch (e) { if (e.code !== 'changed') throw e; T.pending = null; x.toast('Skaparen har ändrat turen. Öppna den igen.'); return go('list', { tab: 'mina', mineAt: 0 }); } T.loadedAt = 0; T.pending = null; x.toast('Turen är publicerad.'); go('list', { tab: 'mina', mineAt: 0 }); }),
  translate: async (b) => {
    const t = T.open, show = (i, n) => { T.trBusy = [i, n]; if (T.screen === 'detail') draw(); };
    if (T.trBusy) return;
    await run(b, async () => { try { await translateTour(t, show); x.toast('Turen finns nu på alla språk.'); } finally { T.trBusy = null; T.loadedAt = 0; } });
    if (T.screen === 'detail') draw();
  },
  // Betyg
  star: (b) => { if (T.screen === 'play') { if (P.shots && !P.saved) return x.toast('Spara bilderna först, eller tryck Klar.'); return rateFromEnd(Number(b.dataset.v)); } T.rating = { text: $('[data-turbox="rtext"]')?.value || '', stars: Number(b.dataset.v) }; draw(); },
  'rate-edit': () => { const r = T.reviews.find((a) => a.uid === user().uid); T.rating = { stars: r.stars, text: r.text }; draw(); },
  'rate-del': (b) => { if (x.confirmDelete(b)) return run(b, () => afterReview(store.deleteReview(T.open.id))); },
  'rm-review': (b) => { if (x.confirmDelete(b)) return run(b, () => afterReview(store.deleteReview(T.open.id, b.dataset.u))); },
  // Roller i skaparen
  'role-add': (b) => { const p = room.PRESETS.find(([ic]) => ic === b.dataset.v); change((t) => { t.roles = [...(t.roles || []), { id: newId(6), icon: p?.[0] || '⭐', name: p ? x.tr(p[1]) : '', desc: '' }].slice(0, room.MAX_ROLES); t.players = room.cleanPlayers(t.players); t.mole ||= ''; }); },
  'role-del': (b) => { if (x.confirmDelete(b)) change((t) => { t.roles = t.roles.filter((r) => r.id !== b.dataset.v); t.steps.forEach((s) => { if (s.clues) delete s.clues[b.dataset.v]; }); }); },
  // Gruppspel
  'room-new': () => { const t = T.open, p = t.roles?.length ? room.cleanPlayers(t.players) : { min: 2, max: net.MAX_PLAYERS }; R = { t, size: Math.min(p.max, Math.max(p.min, t.roles?.length || 2)), mole: false }; go('room'); },
  'room-back': () => { R = null; go('detail'); },
  'room-retry': () => openInvite(R.code),
  'room-size': (b) => { const n = $('[data-turform="room-new"]')?.name; if (n?.value) localStorage.setItem('play-name', n.value.trim()); R.size = Number(b.dataset.v); if (R.size < room.MOLE_MIN) R.mole = false; draw(); },
  'room-link': () => sendUrl(roomUrl(P.room.code), P.tour.title),
  'room-role': (b) => push({ [`players.${P.room.pid}.want`]: G.players[P.room.pid].want === b.dataset.v ? '' : b.dataset.v }),
  'room-kick': (b) => { if (x.confirmDelete(b)) net.removePlayer(P.room.code, b.dataset.v, freshCast(b.dataset.v)).catch((e) => x.toast(errText(e))); },
  'room-start': (b) => { unlockClip(); return run(b, async () => { const pids = Object.keys(G.players); await net.patchRoom(P.room.code, { phase: 'play', cast: net.assignRoles(P.tour.roles, G.players), here: P.tour.steps[0].free ? 0 : -1, mole: P.tour.mole && pids.length >= room.MOLE_MIN ? pids[crypto.getRandomValues(new Uint32Array(1))[0] % pids.length] : '' }); }); },
  // Gå turen
  start: () => { const t = T.open; if (!P || P.phase === 'end') return startTour(t); if (P.tour.id === t.id && P.tour.src === t.src && P.tour.updatedAt === t.updatedAt) { unlockClip(); P.tour.to = pickedLang(t); return P.phase === 'setup' ? go('play') : resumePlay(); } endRoom(); stopPlay(); return startTour(t); },
  resume: () => { if (!P) return x.render(); unlockClip(); showResa(); if (P.room) { go('play'); connectRoom().catch((e) => x.toast(errText(e))); return P.phase === 'go' || P.phase === 'here' ? resumePlay() : undefined; } return ['setup', 'end'].includes(P.phase) ? go('play') : resumePlay(); },
  quit: () => {
    const at = P?.at, end = () => { if (P?.at !== at) return; endRoom(); stopPlay(); go('list'); if (x.state.view === 'har') x.render(); };
    return !P || ['setup', 'end'].includes(P.phase) ? end() : x.askQuit(end);
  },
  'ar-look': lookAround,
  'ar-show': () => { findAll(P.tour.steps[P.i]); draw(); },
  arrived: () => { unlockClip(); arrive(); },
  'quiz-off': () => { setNoq(true); draw(); }, 'quiz-on': () => { setNoq(false); draw(); },
  ask: () => ask(P.tour.steps[P.i].id),
  skip: () => { unlockClip(); pageTap(nextStop); }, step: () => { unlockClip(); pageTap(nextStop); }, prev: () => { unlockClip(); pageTap(prevStep); },
  hear: (b) => { unlockClip(); const t = loc(T.screen === 'play' ? P.tour : T.open); const s = t.steps.find((a) => a.id === b.dataset.s); if (s) hear(t, s); },
  hint: () => { if (P.room) { const { back, hints } = lookOf(G.hint); return push({ hint: lookCode(back, hinted(hints, P.i) ? hints : hints + 2 ** P.i) }); } P.hint = true; savePlay(); draw(); }, reveal: () => { P.show = true; savePlay(); draw(); },
  // I grupp väljer man först och svarar sedan, så att ingen råkar svara åt alla.
  'answer-ok': () => { const s = P.tour.steps[P.i], ok = P.pick === s.ch.correct; score(s, ok ? ptsOf(s) : 0, ok); },
  answer: (b) => { if (P.room) { P.pick = Number(b.dataset.i); savePlay(); return draw(); } const s = P.tour.steps[P.i], ok = Number(b.dataset.i) === s.ch.correct; score(s, ok ? ptsOf(s) : 0, ok); },
  order: (b) => { const i = Number(b.dataset.i); P.picked = P.picked.includes(i) ? P.picked.filter((a) => a !== i) : [...P.picked, i]; savePlay(); draw(); },
  'order-ok': () => { const s = P.tour.steps[P.i], ok = rightOrder(P.picked, s.ch); score(s, ok ? ptsOf(s) : 0, ok); },
  clock: () => { unlockClip(); startClock(P.tour.steps[P.i]); }, shot: takeShot, 'shots-save': (b) => run(b, saveShots),
  'give-up': () => score(P.tour.steps[P.i], 0, false),
  mission: () => { stopClock(); const s = P.tour.steps[P.i]; score(s, ptsOf(s), true); },
  finish: (b) => { if (P.shots && !P.saved && !x.confirmDelete(b, 'Tryck igen: bilderna tas bort')) return; endRoom(); stopPlay(); go('list'); },
  'to-reviews': () => $('#tur-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
};
// Stjärnan man trycker på i mål följer med till formuläret på turens sida.
function rateFromEnd(n) {
  const id = rated().id; endRoom(); stopPlay(); T.tab = 'hitta';
  const done = openTour(id);
  T.rating = { stars: n, text: '' };
  done.then(() => { if (T.open?.id === id) $('#tur-reviews')?.scrollIntoView({ block: 'start' }); });
}
async function afterReview(p) {
  const r = await p, id = T.open.id;
  if (r) { Object.assign(T.open, r); const m = T.market.find((t) => t.id === id); if (m) Object.assign(m, r); }
  T.rating = null; T.reviews = await store.listReviews(id); draw();
}
const forms = {
  ...giftForms,
  seller: (f) => (!f.terms.checked ? x.toast('Kryssa i rutan först.') : run(f.querySelector('.primary'), async () => { location.href = (await store.connectSeller({ country: f.country.value, terms: TERMS, lang: x.state.lang })).url; })),
  'room-new': (f) => { const name = f.name.value.trim(); if (!name || R.busy) return; localStorage.setItem('play-name', name); unlockClip(); if (P) { endRoom(); stopPlay(); } R.busy = true; draw(); const mine = R; return hostRoom(R.t, name).catch((e) => { console.warn('Spelrum', e); mine.busy = false; x.toast(errText(e)); if (R === mine) draw(); }); },
  'room-join': (f) => { const name = f.name.value.trim(); if (!name) return; localStorage.setItem('play-name', name); unlockClip(); return run(f.querySelector('.primary'), () => joinRoom(name)); },
  ...invites.forms,
  place: () => searchPlace($('#tur-place').value.trim()),
  teams: (f) => { unlockClip(); P.teams = [...f.querySelectorAll('[name=t]')].map((i) => i.value.trim()).filter(Boolean).map((name) => ({ name, pts: 0 })); if (P.teams.length === 1) P.teams = []; begin(); },
  answer: (f) => { const s = P.tour.steps[P.i], v = f.a.value; if (!v.trim()) return; if (s.ch.type === 'number') { if (!Number.isFinite(toNumber(v))) return x.toast('Skriv en siffra.'); const ok = closeEnough(v, s.ch); return score(s, ok ? ptsOf(s) : 0, ok); } if (rightAnswer(v, `${s.ch.answer},${loc(P.tour).steps[P.i].ch.answer}`)) return score(s, ptsOf(s), true); P.wrong = v; draw(); },
  winners: (f) => { const s = P.tour.steps[P.i], w = [...f.querySelectorAll('[name=w]:checked')].map((i) => Number(i.value)); score(s, ptsOf(s), w.length > 0, w); },
  review: (f) => { const r = T.rating; if (!r?.stars) return x.toast('Välj antal stjärnor först.'); if (!store.publicName()) return x.toast('Skriv ditt namn först.'); return run(f.querySelector('.primary'), async () => { await afterReview(store.saveReview(T.open.id, r.stars, f.text.value.trim())); x.toast('Tack för ditt betyg!'); }); },
  reject: (f) => run(f.querySelector('.primary'), async () => { await store.rejectTour(T.open.id, f.note.value.trim()); T.pending = null; T.reject = false; go('list', { tab: 'mina', mineAt: 0 }); }),
  block: (f) => run(f.querySelector('.primary'), async () => { await store.blockTour(T.open.id, f.note.value.trim(), hasSales() ? { refund: f.refund.checked, reason: f.note.value.trim() } : null); T.loadedAt = 0; T.reject = false; x.toast('Turen är stoppad.'); go('list'); }),
};

export function initTours(ctx) {
  x = ctx;
  usePrices(() => x.state.lang); useLang(() => x.state.lang);
  store.useCloud(x.cloud); net.useCloud(x.cloud); room.initRoom(x);
  initGifts({ T, x, store, esc, kr, user, salesOn, back, go, draw, run, openTour });
  initTourLang(x, textReady);
  invites.initInvites({ x, T, store, esc, user, draw, go, run, sendUrl, nameField, cardHtml, clean, measures, saveNow, purge, openTour, showResa, getMine, change: changeAudience });
  initLeave();
  offline.initOffline({ x, store, user, db: mediaRun, mediaKey, mediaOf, placed, loc, keepText, preloadAR,
    playing: (key) => !!P && `${P.tour.src}:${P.tour.id}` === key,
    // Nedladdningen är borttagen: glöm också det som ligger i minnet.
    forget: (t, lost) => {
      if (t.src === 'own') return;
      for (const k of mediaCache.keys()) if (k.startsWith(`${t.src}:${t.id}:`)) mediaCache.delete(k);
      if (lost && t.price > 0 && P?.tour.id === t.id && P.tour.src === t.src) { const on = T.screen === 'play'; stopPlay(); if (on) go('list'); }
    },
    liveText: (t) => t.lang !== x.state.lang && !pickedLang(t) && !!x.gkey() && loc(t).lang === t.lang,
    localVoice: x.localVoice,
    redraw: () => { if (x.state.view === 'har') x.render(); else if (['list', 'detail'].includes(T.screen)) draw(); } });
  // Tomma turer som blev kvar när appen stängdes mitt i skapandet.
  const mine = getAll(), full = mine.filter((t) => t.savedAt || !isEmpty(t));
  if (full.length < mine.length) write('my-tours', full);
  const v = $('#view');
  v.addEventListener('click', (e) => { const b = e.target.closest('[data-tur]'); if (b && actions[b.dataset.tur]) actions[b.dataset.tur](b); });
  v.addEventListener('submit', (e) => { const f = e.target.closest('[data-turform]'); if (!f) return; e.preventDefault(); const a = document.activeElement; if (f.contains(a)) a.blur(); forms[f.dataset.turform]?.(f); });
  v.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'tur-q') { T.q = el.value; redrawList(); return; }
    invites.onInput(el);
    if (el.dataset.turbox === 'rtext' && T.rating) T.rating.text = el.value;
    if (!el.dataset.tf || !E) return;
    change((t, s) => { const path = el.dataset.tf.split('.'); let o = E.page < 0 ? t : s; while (path.length > 1) o = o[path[0]] ??= {}, path.shift(); o[path[0]] = el.value; }, false);
    if (el.dataset.tf === 'name' && E.page >= 0) showName(el.value);
  });
  v.addEventListener('change', (e) => {
    const el = e.target, k = el.dataset.turbox;
    if (k === 'prep') return tickPrep(el.value, el.checked);
    if (k === 'quizon') return P && setNoq(!el.checked);
    if (k === 'fmaker') { T.maker = el.value; redrawList(); }
    if (k === 'ftype' || k === 'ftheme') { const was = T.theme; T[k.slice(1)] = el.value; if (was !== T.theme && [was, T.theme].includes(IDOL)) draw(); else redrawList(); }
    if (k === 'list-lang') { setListLang(el.value); el.blur(); redrawList(); }
    if (k === 'tour-lang') { x.stopSpeaking(); stopClip(); setTourLang(T.open.id, el.value); draw(); }
    if (k === 'consent') T.consent = el.checked;
    if (k === 'about') T.about = el.value;
    if (k === 'agree') T.agree = el.checked;
    if (k === 'room-mole' && R) R.mole = el.checked;
    if (k === 'name') { localStorage.setItem('own-name', el.value.trim()); const n = $('#own-name-set'); if (n) n.value = el.value.trim(); }
    if (k === 'audience') run(null, () => invites.setAudience(E ? E.id : T.open.id, el.value)).then(() => draw());
    if (!E) return;
    if (k === 'players') change((t) => { const p = { ...room.cleanPlayers(t.players), [el.dataset.k]: Number(el.value) }; if (p.min > p.max) p[el.dataset.k === 'min' ? 'max' : 'min'] = Number(el.value); t.players = p; });
    if (k === 'price') change((t) => { t.price = Number(el.value); if (t.price) t.shared = false; });
    if (k === 'secret') change((t) => { t.secret = el.checked; }, false);
    if (k === 'shot') change((t, s) => { s.ch.photo = el.checked; });
    if (k === 'correct') change((t, s) => { s.ch.correct = Number(el.value); }, false);
  });
  $('#player-stop').addEventListener('click', stopClip);
  // Paus i en berättelse: rutan ligger kvar, så att frågan väntar och ingen annan röst börjar prata.
  $('#player-pause').addEventListener('click', (e) => { const go = clip.paused; if (go) clip.play().catch(() => {}); else clip.pause(); e.currentTarget.textContent = go ? 'Paus' : 'Fortsätt'; });
  // Skärmlåset släpps när appen göms; ta tillbaka det när man kommer tillbaka mitt i en tur.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P && tick) navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); });
}
// Betalningen är gjord, men köpet syns först när Stripe har meddelat servern. Det tar oftast några sekunder.
async function waitForBuy(id) {
  T.paying = id;
  for (const s of [2, 2, 3, 4, 6, 8, 12, 20]) {
    await new Promise((r) => setTimeout(r, s * 1000));
    if (T.paying !== id) return; // köpet har redan hittats
    if (!user()) continue; // inloggningen är inte klar än
    if (await store.getPurchase(id).catch(() => null)) { T.paying = ''; if (T.screen === 'detail' && T.open?.id === id && !T.buy) openTour(id); return; }
  }
}
// En personlig inbjudan har också #bjud=kod (efter #, så att koden aldrig skickas till webbservern).
// Länken från "Dela": ?tur=id. Från storiway.com följer språket med (&sprak=de), och då visas turen på det.
// Inbjudan till ett gruppspel: ?spel=kod, som ligger kvar i adressen tills man har gått med.
export function openFromLink() {
  const q = new URLSearchParams(location.search), id = q.get('tur'), code = q.get('spel'), invite = /^#bjud=([a-z0-9]{20,40})$/.exec(location.hash)?.[1];
  // Tillbaka från Stripe, som skapare eller köpare.
  if (q.get('saljare')) { history.replaceState(null, '', location.pathname); T.tab = 'mina'; T.screen = 'list'; showResa(); return true; }
  if (q.get('present')) { history.replaceState(null, '', location.pathname); T.tab = 'hitta'; showResa(); return giftFromLink(q); }
  if (id && q.get('kop') === 'klar') waitForBuy(id);
  if (code && net.CODE.test(code)) {
    if (P?.room?.code === code) { history.replaceState(null, '', location.pathname); showResa(); go('play'); connectRoom().catch(() => {}); } else openInvite(code);
    return true;
  }
  // Appen laddades om mitt i ett gruppspel: tillbaka till de andra direkt.
  if (!id && P?.room && !P.left && P.phase !== 'end' && Date.now() - P.at < 6 * 36e5) { showResa(); actions.resume(); return true; }
  if (!id) return invites.resumeInvite();
  if (id && /^[a-z0-9]{6,20}$/.test(id)) { history.replaceState(null, '', location.pathname); if (invite) { invites.openInvite(id, invite); return true; } if (q.get('sprak')) setTourLang(id, q.get('sprak')); show(id); return true; }
  return false;
}
