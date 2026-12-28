// Turer & äventyr: användare skapar egna turer och spel steg för steg, delar dem och går varandras.
// Allt som rör turer ligger här. app.js skickar in sina hjälpfunktioner via initTours(ctx).
//   Egna turer sparas i telefonen (localStorage 'my-tours') och, om man är inloggad, i kontot.
//   Bilder och inspelad röst sparas i IndexedDB 'platsguiden-turer'.

import * as store from './tours-cloud.js?v=4';
import { initGifts, giftOffer, viewGift, viewReceipt, canRegret, regretBox, boughtCards, giftActions, giftForms, giftFromLink, afterRender } from './tours-gift.js?v=1';
import { collect, buildZip, saveFile, needsTap } from './tour-export.js?v=1';
import { MAX_REC_S, MAX_TOUR_S, MAX_FILE, REC_BITS, clock, dataToBlob, checkFile } from './tour-audio.js?v=2';

let x = null; // hjälpfunktioner från app.js
const $ = (s) => document.querySelector(s);
const esc = (s) => x.esc(s);
const user = () => x.cloud.account.user;

export const TYPES = [['guide', 'Guidad tur'], ['spel', 'Spel'], ['kul', 'Kul'], ['upplevelse', 'Upplevelse'], ['annat', 'Annat']];
const typeLabel = (t) => TYPES.find(([k]) => k === t)?.[1] || '';
const langName = (l) => x.langs[l]?.ai || esc(l);
const ARRIVE = { walk: 45, drive: 200 }; // meter
const MAX_STEPS = 40;
const SITE = 'https://storiway.com/'; // delningslänkar och kreatörssidor (web/worker.js)
const newId = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { x.toast('Telefonens lagring är full. Ta bort något och försök igen.'); return false; } };

const T = { screen: 'list', tab: 'hitta', filter: '', q: '', market: read('tours-market', []), loading: false, error: '', open: null, reviews: null, pending: null, consent: false, rating: null, reject: false, sales: null, buy: undefined, bought: null, seller: null, agree: false };
let E = null; // turen som redigeras: { id, page, results, recording }
let P = read('tour-play', null); // turen som spelas
let here = null, watch = null, lock = null, recorder = null;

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
    v = await store.getMedia(t.src === 'own' ? 'tours' : t.src, t.id, store.mediaId(step, kind)).catch(() => null);
    if (v) mediaPut(k, v).catch(() => {});
  }
  if (v) mediaCache.set(k, v);
  return v;
}
function hydrate() {
  document.querySelectorAll('[data-tmedia]:not([data-ok])').forEach(async (el) => {
    el.dataset.ok = '1';
    const t = E ? { ...getMine(E.id), src: 'own' } : P && T.screen === 'play' ? P.tour : T.open;
    const v = t && await getMedia(t, el.dataset.tmedia, 'img');
    if (v && /^data:image\//.test(v) && el.isConnected) { el.src = v; el.hidden = false; }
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
const newStep = () => ({ id: newId(6), name: '', lat: null, lon: null, story: '', img: false, aud: false, ch: null });
const newTour = () => ({ id: newId(), title: '', desc: '', types: ['guide'], mode: 'walk', secret: false, lang: x.state.lang, city: '', country: '', price: 0, steps: [newStep()], shared: false, review: 'none', note: '', thumb: '', updatedAt: Date.now(), savedAt: 0, dirty: [] });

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
  if (!t || !user() || (t.by && t.by !== user().uid)) return;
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
    if (l && l.updatedAt > c.updatedAt) { out.push({ ...l, by: me, review: c.review === 'pending' && l.review === 'none' ? l.review : c.review, note: c.note || '' }); scheduleSave(l.id); }
    else out.push({ ...c, src: undefined, owner: undefined, ownerName: undefined, by: me, savedAt: c.updatedAt, dirty: [] });
  }
  for (const l of local) if (!cloudTours.some((c) => c.id === l.id)) {
    if (l.by && l.by !== me) out.push(l);       // hör till ett annat konto i samma telefon
    else if (!l.savedAt) { out.push(l); scheduleSave(l.id); } // ny, inte sparad än
  }
  write('my-tours', out.sort((a, b) => b.updatedAt - a.updatedAt));
  synced = me;
}

// ---------- Köp och försäljning ----------

// Gränserna och andelen finns också på servern (firebase/functions/sales.js), som bestämmer.
const MIN_PRICE = 29, MAX_PRICE = 499, CREATOR_SHARE = 0.7;
const COUNTRIES = 'se,no,dk,fi,ee,lv,lt,pl,de,at,nl,be,lu,fr,es,pt,it,gr,cy,mt,ie,cz,sk,hu,si,hr,ro,bg,is,li,ch,gb'.split(',');
// Försäljningen är dold tills den slås på i databasen. I testläge syns den bara för granskare.
const salesOn = () => !!T.sales?.on || (!!T.sales?.test && x.cloud.account.admin);
// Granskaren öppnar allt utan att köpa. I testläget visas köpet ändå, så att det går att prova med Stripes testkort.
const trying = (t) => mustBuy(t) && x.cloud.account.admin && !!T.sales?.test && !T.sales.on;
const kr = (ore) => `${(ore / 100).toLocaleString('sv-SE', { minimumFractionDigits: ore % 100 ? 2 : 0, maximumFractionDigits: 2 })} kr`;
const creatorGets = (price) => Math.round(Math.round(price * 100 / (1 + (T.sales?.vat ?? 0.25))) * CREATOR_SHARE);
async function loadSales() {
  if (T.sales || T.salesBusy) return;
  T.salesBusy = true;
  try { T.sales = await store.salesConfig(); if (salesOn()) draw(); } catch { /* provas igen nästa gång */ }
  T.salesBusy = false;
}
// ---------- Avgift för egen röst, och AI:ns genomgång ----------

// Avgiften gäller den som delar eller publicerar en tur med egen inspelad röst. Den är dold tills den slås på i databasen (config/audio).
const feeOn = () => !!T.audio?.on || (!!T.audio?.test && x.cloud.account.admin);
// Granskare och ägare betalar inget. I testläget visas avgiften ändå, så att det går att prova.
const feeFree = () => x.cloud.account.admin && !!T.audio?.on;
const hasVoice = (t) => t.steps.some((s) => s.aud);
const needsFee = (t) => feeOn() && !feeFree() && hasVoice(t) && !T.fee;
async function loadAudio(id = '') {
  const key = `${id}:${user()?.uid || ''}`;
  if (T.audioBusy === key) return;
  T.audioBusy = key;
  try {
    const [audio, check] = await Promise.all([store.config('audio'), store.config('check')]);
    const [fee, res] = id && user() ? await Promise.all([store.audioFee(id), check.on === true ? store.tourCheck(id) : null]) : [null, null];
    if (T.audioBusy !== key) return;
    T.audio = audio; T.checkOn = check.on === true;
    if (id) { T.fee = fee; T.check = res; T.audioFor = key; }
    if (['detail', 'edit'].includes(T.screen) && (!id || T.open?.id === id)) draw();
  } catch { /* provas igen nästa gång */ }
  if (T.audioBusy === key) T.audioBusy = '';
}
function feePanel(t) {
  if (T.payingFee === t.id) return '<div class="card"><h2>Betalningen behandlas</h2><p class="meta">Det här uppdateras om en liten stund.</p></div>';
  return `<div class="card tur-buy" id="tur-fee"><h2>Avgift för egen röst</h2><p>Turen har din inspelade röst. Det kostar ${T.audio.fee} kr att dela eller publicera den. Du betalar en gång per tur.</p>
      <p class="meta">I priset ingår upp till ${MAX_TOUR_S / 60} minuter ljud och granskningen. Vill du inte betala tar du bort inspelningarna, så läser appen upp texten i stället.</p>
      <label class="tur-check"><input type="checkbox" data-turbox="feeok" ${T.feeOk ? 'checked' : ''}><span>Jag vill att tjänsten börjar när jag delar turen eller skickar in den, och godkänner att ångerrätten upphör då.</span></label>
      <button type="button" class="primary" data-tur="pay-fee">Betala ${T.audio.fee} kr</button>
      <p class="meta"><span>Priset är med moms. Du betalar på Stripes säkra sida.</span> <span>Du kan ångra köpet i 14 dagar så länge du inte har delat turen eller skickat in den.</span></p>
      ${T.audio.company ? `<p class="meta"><span>Säljare:</span> <span class="no-i18n">${esc(T.audio.company)}</span></p>` : ''}</div>`;
}
function feePaid(t) {
  if (!T.fee?.sale || !feeOn()) return '';
  const undo = !T.fee.used && !t.shared && t.review === 'none' && Date.now() - T.fee.at < 14 * 864e5;
  return `<div class="card"><p>✓ <span>Avgiften för egen röst är betald.</span></p>${undo ? '<button type="button" class="link" data-tur="undo-fee">Ångra köpet</button>' : ''}</div>`;
}
const WHY = { illegal: 'Något kan vara olagligt.', hate: 'Något kan vara hets eller förnedrande.', threat: 'Något kan vara ett hot.', sexual: 'Något kan vara sexuellt.', private_person: 'En privatperson kan vara utpekad.', accusation: 'Någon kan vara anklagad för något.', dangerous: 'Platsen kan vara farlig eller förbjuden.', famous_person: 'Berättaren säger sig vara en känd person.', music: 'Musiken eller klippet kan tillhöra någon annan.', advert: 'Något kan vara reklam.', nonsense: 'Innehållet gick inte att förstå.', other: 'Något behöver en människa titta på.', limit: 'Dagens gräns för genomgångar är nådd. Försök igen i morgon.', no_ai: 'Genomgången gick inte att göra klart.' };
const checked = (t) => !T.checkOn || (T.check?.ok === true && T.check.updatedAt === t.updatedAt);
function checkPanel(t) {
  if (!T.checkOn || !(t.shared || t.review === 'pending')) return '';
  if (T.checking === t.id) return '<div class="card" role="status"><h2>AI går igenom turen</h2><p class="meta">Ljudet, texten och bilderna kontrolleras. Det kan ta några minuter. Du kan göra annat under tiden.</p></div>';
  if (checked(t)) return t.shared ? '<div class="card"><p>✓ <span>Turen är genomgången och kan öppnas av alla som har länken.</span></p></div>' : '';
  const c = T.check?.updatedAt === t.updatedAt ? T.check : null, again = !c || c.retry || Object.values(c.reasons || {}).some((r) => r.includes('limit'));
  const rows = c ? Object.entries(c.reasons).map(([id, why]) => { const s = t.steps.find((a) => a.id === id); return `<li>${s ? `<b class="no-i18n">${esc(s.name)}</b> ` : ''}${why.map((w) => `<span>${WHY[w] || WHY.other}</span>`).join(' ')}</li>`; }).join('') : '';
  return `<div class="card"><h2>${again ? 'Turen behöver gås igenom' : 'En person tittar på turen'}</h2><p class="meta">${again ? 'Ingen annan kan öppna länken förrän AI har gått igenom turen.' : 'AI hittade något som en person behöver bedöma. Tills dess kan ingen annan öppna länken. Du kan också ändra turen, så görs en ny genomgång.'}</p>
      ${rows ? `<ul class="tur-miss">${rows}</ul>` : ''}${again ? '<button type="button" class="primary" data-tur="check">Gå igenom turen nu</button>' : ''}</div>`;
}
// Låter AI:n gå igenom den sparade versionen. Ger sant om andra kan öppna turen efteråt.
async function runCheck(id) {
  if (!(await store.config('check')).on) return true;
  if (T.checking === id) return false;
  T.checkOn = true; T.checking = id; draw();
  let ok = false;
  try { ok = (await store.checkTour(id)).ok === true; } catch (e) { console.warn('Genomgång', e); if (e.reason !== 'changed') x.toast('Genomgången gick inte att göra klart. Försök igen.'); }
  T.checking = '';
  const res = await store.tourCheck(id).catch(() => null);
  if (T.open?.id === id) { T.check = res; if (T.screen === 'detail') draw(); }
  return ok;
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
function buyPanel(t) {
  const b = T.buy;
  if (b === undefined) return '<div class="card"><p class="meta">Hämtar…</p></div>';
  if (b?.started) return '';
  if (b?.gift) return '<div class="card tur-buy"><h2>🎁 Du har fått turen i present</h2><p>Öppna den när det passar dig.</p><button type="button" class="primary" data-tur="unlock">Öppna turen</button></div>';
  if (b) return `<div class="card tur-buy"><h2>Du har köpt turen</h2><p>När du öppnar turen får du hela innehållet direkt, och då kan du inte längre ångra köpet.</p>
      <label class="tur-check"><input type="checkbox" data-turbox="agree" ${T.agree ? 'checked' : ''}><span>Jag vill öppna turen nu och godkänner att ångerrätten upphör.</span></label>
      <button type="button" class="primary" data-tur="unlock">Öppna turen</button>
      ${canRegret(b) ? regretBox(b) : ''}</div>`;
  if (T.paying === t.id) return '<div class="card"><h2>Betalningen behandlas</h2><p class="meta">Turen låses upp här om en liten stund.</p><button type="button" class="link" data-tur="open" data-id="'.concat(esc(t.id), '">Uppdatera</button></div>');
  if (!salesOn() || t.status !== 'live') return '<div class="card"><p class="meta">Turen går inte att köpa just nu.</p></div>';
  return `<div class="card tur-buy">${user() ? `<button type="button" class="primary" data-tur="buy">Köp och betala ${t.price} kr</button>` : `<p>Logga in för att köpa turen för ${t.price} kr.</p><button type="button" class="primary" data-acct="open">Logga in</button>`}
      <p class="meta"><span>Priset är med moms. Du betalar på Stripes säkra sida.</span> <span>Du kan ångra köpet i 14 dagar så länge du inte har öppnat turen.</span></p>
      ${T.sales.company ? `<p class="meta"><span>Säljare:</span> <span class="no-i18n">${esc(T.sales.company)}</span></p>` : ''}</div>`;
}
const connectForm = () => `<form data-turform="seller" class="own-form"><label>Land där du bor eller har ditt företag<select class="tur-in no-i18n" name="country">${COUNTRIES.map((c) => `<option value="${c}">${esc(countryName(c))}</option>`).join('')}</select></label><button class="primary small">Koppla utbetalning</button></form>`;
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
  return `<div class="card"><h2>Dina intäkter</h2>${s.sold ? `<div class="tur-money"><p><b>${kr(s.waiting)}</b><span class="meta">På väg till dig</span></p><p><b>${kr(s.paid)}</b><span class="meta">Utbetalt</span></p></div>
      <table class="tur-table"><thead><tr><th>Tur</th><th>Sålda</th><th>Din del</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
      <p class="meta">Pengarna betalas ut den första i månaden när du har tjänat minst 300 kr. Köp från de senaste 20 dagarna kommer med nästa gång.</p>${sellerPanel()}</div>`;
}

// ---------- Mått och text ----------

// Turer från andra kan innehålla vad som helst. Här görs fälten om till väntade typer innan de visas.
const str = (v, n) => String(v ?? '').slice(0, n);
const num = (v) => (Number.isFinite(v) ? v : 0);
function cleanStep(s) {
  const c = s?.ch, type = ['quiz', 'text', 'mission'].includes(c?.type) ? c.type : '';
  return { id: /^[a-z0-9]{1,20}$/.test(s?.id) ? s.id : 'x', name: str(s?.name, 120), story: str(s?.story, 6000), lat: Number.isFinite(s?.lat) ? s.lat : null, lon: Number.isFinite(s?.lon) ? s.lon : null, img: s?.img === true, aud: s?.aud === true, sec: num(s?.sec),
    ch: type ? { type, q: str(c.q, 500), hint: str(c.hint, 200), answer: str(c.answer, 200), pts: num(c.pts), correct: num(c.correct), options: (Array.isArray(c.options) ? c.options : []).slice(0, 4).map((o) => str(o, 120)) } : null };
}
function clean(t) {
  const n = {};
  for (const k of ['lat', 'lon', 'km', 'mins', 'stops', 'games', 'ratingSum', 'ratingCount', 'price', 'updatedAt']) n[k] = num(t[k]);
  return { ...t, ...n, title: str(t.title, 120), desc: str(t.desc, 3000), city: str(t.city, 100), country: str(t.country, 100), lang: str(t.lang, 5) || 'sv', mode: t.mode === 'drive' ? 'drive' : 'walk', secret: t.secret === true, ownerName: str(t.ownerName, 60), thumb: str(t.thumb, 60000),
    types: TYPES.map(([k]) => k).filter((k) => Array.isArray(t.types) && t.types.includes(k)), ...(Array.isArray(t.steps) ? { steps: t.steps.map(cleanStep) } : {}) };
}

const placed = (s) => Number.isFinite(s.lat) && Number.isFinite(s.lon);
function measures(t) {
  const st = t.steps.filter(placed);
  let km = 0;
  for (let i = 1; i < st.length; i++) km += x.distKm(st[i - 1].lat, st[i - 1].lon, st[i].lat, st[i].lon) * 1.25;
  const mins = Math.max(5, Math.round((km / (t.mode === 'drive' ? 50 : 4.5) * 60 + t.steps.length * 5) / 5) * 5);
  return { km: Math.round(km * 10) / 10, mins, stops: t.steps.length, games: t.steps.filter((s) => s.ch).length, lat: st[0]?.lat ?? 0, lon: st[0]?.lon ?? 0 };
}
const cardOf = (t) => ({ title: t.title, desc: t.desc, types: t.types, mode: t.mode, secret: !!t.secret, lang: t.lang, city: t.city || '', country: t.country || '', price: t.price || 0, thumb: t.thumb || '', cover: t.steps.find((s) => s.img)?.id || '', ...measures(t) });
const fmtTime = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} tim${m % 60 ? ` ${m % 60} min` : ''}`);
const stars = (sum, n) => (n ? `★ ${(sum / n).toFixed(1).replace('.', ',')} (${n})` : '');
const chip = (label, on, attrs) => `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attrs}>${label}</button>`;
const distTo = (t) => (x.state.lat != null && t.lat ? x.distKm(x.state.lat, x.state.lon, t.lat, t.lon) : null);
const listen = (step) => `<button type="button" class="listen" data-tur="hear" data-s="${esc(step)}">${x.ICON.speaker}Lyssna</button>`;
const back = (to, label = 'Tillbaka') => `<button type="button" class="link tur-back" data-tur="${to}">‹ ${label}</button>`;
const metaRow = (t) => [t.city, `${t.stops} stopp`, t.km ? `${String(t.km).replace('.', ',')} km` : '', fmtTime(t.mins), t.mode === 'drive' ? 'med bil' : 'till fots', t.price ? `${t.price}\u00a0kr` : ''].filter(Boolean)
  .map((p, i) => (i === 0 && t.city ? `<span class="no-i18n">${esc(p)}</span>` : `<span>${esc(p)}</span>`)).join('<i> · </i>');
const shareUrl = (id) => `${SITE}t/${id}`;

function draw(top = false) {
  if (document.activeElement && $('#view')?.contains(document.activeElement)) document.activeElement.blur();
  if (x.state.view !== 'resa' || x.trip.mode !== 'turer') return;
  x.render();
  if (top) $('#view').scrollTop = 0;
}
function go(screen, extra = {}) { if (E) clearSearch(); Object.assign(T, { screen, error: '' }, extra); if (screen !== 'edit') stopRec(false); draw(true); }

// ---------- Listan ----------

async function loadMarket() {
  if (T.loading) return;
  T.loading = true; T.error = '';
  try {
    T.market = (await store.listMarket()).map(clean);
    write('tours-market', T.market.slice(0, 150));
    T.loadedAt = Date.now();
  } catch { T.error = T.market.length ? '' : 'Kunde inte hämta turerna. Kontrollera nätet och försök igen.'; T.loadedAt = Date.now(); }
  T.loading = false;
  if (T.screen === 'list' && T.tab === 'hitta') redrawList();
}
async function loadMineTab() {
  if (!user() || T.mineBusy) return;
  T.mineBusy = true;
  try { await syncMine(); [T.bought, T.gifts, T.receipts] = await Promise.all([store.myPurchases(), store.myGifts(), store.myReceipts()]); if (x.cloud.account.admin) T.pending = (await store.pendingTours()).map(clean); } catch { /* visar telefonens */ }
  T.mineBusy = false; T.mineAt = Date.now();
  if (T.screen === 'list' && T.tab === 'mina') draw();
}
function found() {
  const q = T.q.trim().toLowerCase();
  return T.market.filter((t) => (!T.filter || t.types.includes(T.filter)) && (!q || `${t.title} ${t.desc} ${t.city} ${t.country}`.toLowerCase().includes(q)))
    .map((t) => ({ t, d: distTo(t) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9)).slice(0, 60);
}
const cardHtml = (t, d, badge = '') => `<button type="button" class="tur-card" data-tur="open" data-id="${esc(t.id)}">
    ${/^data:image\//.test(t.thumb || '') ? `<img src="${esc(t.thumb)}" alt="">` : `<span class="tur-ph" aria-hidden="true">${t.types.includes('spel') ? '🧩' : '🎧'}</span>`}
    <span class="tur-txt"><b class="no-i18n">${esc(t.title || '…')}</b><span class="meta">${metaRow(t)}</span>
    <span class="meta">${badge}${t.types.map((k) => `<span class="badge">${typeLabel(k)}</span>`).join('')}${t.ratingCount ? `<span class="tur-stars">${stars(t.ratingSum, t.ratingCount)}</span>` : t.src === 'market' ? '<span>Inget betyg än</span>' : ''}${d != null ? `<span>${x.fmtDist(d)}</span>` : ''}</span></span></button>`;
function listHtml() {
  const l = found();
  if (l.length) return l.map(({ t, d }) => cardHtml(t, d)).join('');
  if (T.loading) return '<div class="skeleton"></div><div class="skeleton" style="width:70%"></div>';
  if (T.error) return `<p class="meta err">${T.error}</p><button type="button" class="link" data-tur="reload">Försök igen</button>`;
  return `<p class="meta">${T.market.length ? 'Ingen tur passar sökningen.' : 'Här finns inga publicerade turer än. Bli först: skapa en tur om en plats du kan mycket om.'}</p>`;
}
function redrawList() { const el = $('#tur-list'); if (el) el.innerHTML = listHtml(); else draw(); }
const STATE = { pending: 'Granskas', approved: 'Publicerad', rejected: 'Behöver ändras', blocked: 'Stoppad' };
const stateBadge = (t) => `<span class="badge tur-${t.review === 'none' ? 'draft' : t.review}">${STATE[t.review] || (t.shared ? 'Delad med länk' : 'Utkast')}</span>`;

// Vägen till att skapa eget: samma knapp på startsidan och i Turer. Rutan med valen finns i index.html (#create).
const CREATE_CTA = '<button type="button" class="create-cta" data-create="open"><span class="create-ic" aria-hidden="true">+</span><span><b>Skapa eget</b><span class="meta">Gör en egen tur, ett spel eller lägg till en plats.</span></span></button>';
export function create(kind) {
  const t = newTour();
  // Ett spel börjar med en fråga på första stoppet, så att man ser hur det fungerar.
  if (kind === 'game') { t.types = ['spel']; t.steps[0].ch = { type: 'quiz', q: '', pts: 10, hint: '', options: ['', '', '', ''], correct: 0 }; }
  putMine(t, false); T.tab = 'mina'; showResa(); openEditor(t.id);
}
function viewList() {
  const mine = getAll();
  if (!T.sales) setTimeout(loadSales);
  let h = '';
  if (P) h += `<div class="card tur-resume"><h2 class="no-i18n">${esc(P.tour.title)}</h2><p class="meta">Du är mitt i den här turen.</p><div class="tur-row"><button type="button" class="primary small" data-tur="resume">Fortsätt</button><button type="button" class="link inline" data-tur="quit">Avsluta turen</button></div></div>`;
  h += `<div class="segmented two" role="tablist">${[['hitta', 'Hitta turer'], ['mina', 'Mina turer']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${T.tab === k}" data-tur="tab" data-v="${k}">${l}</button>`).join('')}</div>`;
  h += CREATE_CTA;
  if (T.tab === 'hitta') {
    if (!T.loadedAt && !T.loading) setTimeout(loadMarket);
    return `${h}<div class="card"><input id="tur-q" class="tur-in" type="search" placeholder="Sök stad eller tur, t.ex. Gdansk" aria-label="Sök stad eller tur" value="${esc(T.q)}">
      <div class="chips">${chip('Alla', !T.filter, 'data-tur="filter" data-v=""')}${TYPES.map(([k, l]) => chip(l, T.filter === k, `data-tur="filter" data-v="${k}"`)).join('')}</div>
      <div id="tur-list">${listHtml()}</div></div>`;
  }
  if (user() && (!T.mineAt || synced !== user().uid) && !T.mineBusy) setTimeout(loadMineTab);
  h += `<div class="card"><div class="card-head"><h2>Mina turer</h2><button type="button" class="link inline" data-tur="new">+ Ny tur</button></div>
    ${mine.length ? mine.map((t) => cardHtml({ ...t, ...measures(t) }, null, stateBadge(t))).join('') : '<p class="meta">Du har inte skapat någon tur än. En tur är några stopp på kartan med en berättelse vid varje, och gärna en fråga eller ett uppdrag.</p>'}
    <p class="meta">${user() ? 'Turerna sparas i ditt konto.' : 'Turerna sparas bara i den här telefonen. Logga in för att spara dem i kontot och dela dem.'}</p>
    ${user() ? '' : '<button type="button" class="link" data-acct="open">Logga in</button>'}</div>`;
  if (user()) h += boughtCards();
  if (user() && salesOn()) { if (T.sellerFor !== user().uid) setTimeout(loadSeller); else h += earningsCard(); }
  if (x.cloud.account.admin) {
    h += `<div class="card"><div class="card-head"><h2>Turer att granska</h2><button type="button" class="link inline" data-tur="pending">Uppdatera</button></div>
      ${T.pending == null ? '<p class="meta">Hämtar…</p>' : T.pending.length ? T.pending.map((t) => cardHtml({ ...t, ...measures(t) }, null, '').replace('data-tur="open"', 'data-tur="inspect"')).join('') : '<p class="meta">Inga turer väntar.</p>'}</div>`;
  }
  return h;
}

// ---------- En tur ----------

async function openTour(id, { inspect = false } = {}) {
  const own = !inspect && T.tab === 'mina' ? getMine(id) : null;
  if (own) return go('detail', { open: { ...own, ...measures(own), src: 'own' }, reviews: null, consent: false, rating: null, feeOk: false, audioFor: '' });
  const quick = inspect ? T.pending?.find((t) => t.id === id) : T.market.find((t) => t.id === id);
  go('detail', { open: quick ? { ...quick, ...(inspect ? measures(quick) : {}), inspect } : { id, loading: true }, reviews: null, consent: false, rating: null, reject: false, buy: undefined, agree: false, giving: '', regretting: '' });
  try {
    let t = inspect ? quick : await store.fetchTour(id);
    if (T.open?.id !== id) return;
    if (!t) { T.open = { id, missing: true }; return draw(); }
    t = { ...clean(t), inspect };
    if (t.src === 'tours') Object.assign(t, measures(t));
    else if (mustBuy(t) && !x.cloud.account.admin && !(await loadBuy(id))?.started) t.locked = true;
    else if (!t.steps) { const st = await store.marketSteps(id).catch(() => null); if (st) t.steps = st.map(cleanStep); else t.offline = true; }
    if (T.open?.id !== id) return;
    T.open = t; draw();
    if (mustBuy(t) && x.cloud.account.admin) loadBuy(id).then(() => { if (T.open?.id === id) draw(); });
    if (t.src === 'market') { T.reviews = await store.listReviews(id).catch(() => []); if (T.open?.id === id) draw(); }
  } catch { if (T.open?.id === id) { T.open = { ...T.open, loading: false, offline: true }; draw(); } }
}
function viewDetail() {
  const t = T.open;
  if (!t || t.missing) return `${back('list')}<div class="card"><h2>Turen finns inte</h2><p class="meta">Den kan vara borttagen, eller så har skaparen slutat dela den.</p></div>`;
  if (t.loading) return `${back('list')}<div class="card"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>`;
  if (t.offline && !t.title) return `${back('list')}<div class="card"><p>Kunde inte hämta turen. Kontrollera nätet.</p><button type="button" class="link" data-tur="open" data-id="${esc(t.id)}">Försök igen</button></div>`;
  const mine = t.src === 'own', cover = t.steps?.find((s) => s.img);
  const steps = t.steps || [];
  let h = `${back('list')}<div class="card tur-detail">${cover ? `<img class="tur-cover" data-tmedia="${esc(cover.id)}" alt="" hidden>` : ''}
    <h1 class="no-i18n">${esc(t.title || '…')}</h1><p class="meta">${metaRow(t)}</p>
    <p class="meta">${mine ? stateBadge(t) : ''}${t.types.map((k) => `<span class="badge">${typeLabel(k)}</span>`).join('')}</p>
    ${t.src === 'market' ? `<p class="tur-rate-row"><span class="tur-stars">${t.ratingCount ? stars(t.ratingSum, t.ratingCount) : '☆☆☆☆☆'}</span><button type="button" class="link inline" data-tur="to-reviews">${canRate(t) ? 'Betygsätt' : 'Visa betyg'}</button></p>` : ''}
    <p class="no-i18n tur-pre">${esc(t.desc)}</p>
    ${mine ? '' : `<p class="meta"><span>Skapad av</span> ${t.src === 'market' && t.owner ? `<a class="no-i18n" href="${SITE}k/${encodeURIComponent(t.owner)}" target="_blank" rel="noopener">${esc(t.ownerName || 'Okänd')}</a>` : `<b class="no-i18n">${esc(t.ownerName || 'Okänd')}</b>`}</p>`}
    ${t.lang !== x.state.lang ? `<p class="meta"><span>Turen är på ${langName(t.lang)}.</span>${x.gkey() ? ' <span>Den översätts när du går den.</span>' : ''}</p>` : ''}
    ${t.games ? `<p class="meta"><span>Innehåller ${t.games} ${t.games === 1 ? 'utmaning' : 'utmaningar'} med poäng.</span></p>` : ''}
    ${t.src === 'tours' && !t.inspect ? '<p class="meta"><span>Du ser turen via en länk från skaparen. Den är inte granskad av en person.</span> <span>Skaparen ansvarar för innehållet. Ser du något olagligt eller kränkande, tryck på Anmäl.</span></p>' : ''}
    ${t.src === 'market' && t.owner !== 'startturer' ? '<p class="meta"><span>Skaparen ansvarar för innehållet. Ser du något olagligt eller kränkande, tryck på Anmäl.</span> <span>Storiway har inte verifierat uppgifterna.</span></p>' : ''}
    ${t.offline ? '<p class="meta err">Kunde inte hämta stoppen. Kontrollera nätet.</p>' : ''}
    ${steps.length ? `<button type="button" class="primary" data-tur="start">${mine || t.inspect ? 'Provgå turen' : 'Starta turen'}</button>` : ''}
    <div class="tur-row">${mine ? '<button type="button" class="link inline" data-tur="edit">Ändra</button>' : ''}
      ${!mine && !t.inspect ? '<button type="button" class="link inline" data-tur="share">Dela</button><button type="button" class="link inline" data-report="tour">Anmäl</button>' : ''}</div></div>`;
  if (t.locked) { if (!T.sales) setTimeout(loadSales); h += buyPanel(t); }
  else if (trying(t) && !t.inspect) h += buyPanel(t);
  h += giftOffer(t);
  if (steps.some(placed) && !(t.secret && !mine && !t.inspect)) h += '<div class="tur-map-slot"></div>';
  else if (t.secret) h += '<div class="card"><p>🗺️ <span>Det här är en skattjakt. Du får bara veta riktning och avstånd till nästa stopp.</span></p></div>';
  if (mine) h += keepPanel(t) + sharePanel(t);
  if (t.inspect) h += inspectPanel(t);
  else if (x.cloud.account.admin && t.src === 'market') h += `<div class="card"><h2>Granskare</h2>${T.reject ? noteForm('block', 'Varför stoppas turen? Skaparen ser texten.', 'Stoppa turen') : '<button type="button" class="link" data-tur="ask-block">Stoppa turen</button>'}</div>`;
  if (t.src === 'market') h += reviewsPanel(t);
  return h;
}
const noteForm = (id, ph, btn) => `<form data-turform="${id}" class="own-form"><textarea name="note" rows="3" maxlength="500" required placeholder="${ph}"></textarea><div class="tur-row"><button type="button" class="link inline" data-tur="no-reject">Avbryt</button><button class="primary small">${btn}</button></div></form>`;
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
function sharePanel(t) {
  if (!user()) return `<div class="card"><h2>Dela turen</h2><p class="meta">Logga in för att dela turen med vänner eller skicka in den för granskning.</p><button type="button" class="primary" data-acct="open">Logga in</button>${delBtn}</div>`;
  const miss = problems(t);
  if (miss.length) return `<div class="card"><h2>Kvar innan du kan dela</h2><ul class="tur-miss">${miss.map((m) => `<li><button type="button" class="link inline" data-tur="fix" data-p="${m.page}">${m.text}</button></li>`).join('')}</ul>${delBtn}</div>`;
  const blocked = t.review === 'blocked';
  if (t.price && !T.sales) setTimeout(loadSales);
  if (t.price && salesOn() && T.sellerFor !== user().uid) setTimeout(loadSeller);
  // En tur som kostar något kan skickas in först när skaparen kan få betalt.
  const payFirst = t.price > 0 && !T.seller?.ready && !blocked && t.review !== 'pending';
  if (T.audioFor !== `${t.id}:${user().uid}`) { setTimeout(() => loadAudio(t.id)); if (hasVoice(t)) return '<div class="card"><p class="meta">Hämtar…</p></div>'; }
  const owes = needsFee(t) && !blocked;
  // Är turen redan delad eller inskickad ska det gå att sluta dela den, även innan avgiften är betald.
  if (owes && !t.shared && ['none', 'rejected'].includes(t.review)) return `${feePanel(t)}<div class="card">${delBtn}</div>`;
  return `${owes ? feePanel(t) : feePaid(t)}${checkPanel(t)}<div class="card"><h2>Dela med vänner</h2>${t.price ? '<p class="meta">Turer som kostar något delas när de är publicerade.</p></div>' : `<p class="meta"><span>Alla som har länken kan gå turen. Den syns inte för andra.</span> <span>Du ansvarar för det du delar.</span></p>
      ${blocked ? '' : `<button type="button" class="primary" data-tur="share-link">${t.shared ? 'Skicka länken' : 'Skapa en länk'}</button>${t.shared ? '<button type="button" class="link" data-tur="unshare">Sluta dela med länk</button>' : ''}`}</div>`}
    <div class="card"><h2>Publicera för alla</h2>
      ${t.note && ['rejected', 'blocked'].includes(t.review) ? `<p><b>Från granskaren:</b> <span class="no-i18n">${esc(t.note)}</span></p>` : ''}
      ${blocked ? '<p class="meta">Turen är stoppad och kan inte publiceras.</p>'
    : t.review === 'pending' ? '<p>Turen väntar på granskning. När den är godkänd kan alla hitta den.</p><button type="button" class="link" data-tur="withdraw">Ångra inskicket</button>'
    : payFirst ? (salesOn() ? sellerPanel() : '<p class="meta">Försäljningen är inte öppen. Gör turen gratis för att publicera den.</p>')
    : `<p class="meta">${t.review === 'approved' ? 'Turen är publicerad. Om du har ändrat något skickar du in den igen, så byts den ut när ändringen är godkänd.' : 'Turen granskas först. När den är godkänd kan alla hitta den, och de kan ge den betyg.'}</p>
        ${nameField()}<label class="tur-check"><input type="checkbox" data-turbox="consent" ${T.consent ? 'checked' : ''}><span>Jag har gjort innehållet själv eller får använda det, och jag ansvarar för det. Alla får se texten, bilderna, rösten och mitt namn här ovanför.</span></label>
        <button type="button" class="primary" data-tur="submit">${t.review === 'approved' ? 'Skicka in ändringen' : 'Skicka in för granskning'}</button>
        ${t.review === 'approved' ? '<button type="button" class="link" data-tur="hide">Dölj den publicerade turen</button><button type="button" class="link" data-tur="unhide">Visa den igen</button>' : ''}`}</div>
    <div class="card">${delBtn}</div>`;
}
const delBtn = '<button type="button" class="link tur-del" data-tur="delete">Ta bort turen</button>';
// Det AI:n hittade i ett steg, och utskriften av ljudet, så att granskaren kan läsa i stället för att lyssna på allt.
function aiNote(t, id, aud) {
  const s = T.steps?.[id];
  if (!T.checkOn || T.stepsFor !== t.id) return '';
  if (!s) return '<p class="meta err">AI har inte gått igenom det här.</p>';
  return `${s.reasons.length ? `<p class="err"><b>AI:</b> ${s.reasons.map((r) => WHY[r] || r).join(' ')} <span class="no-i18n">${esc(s.where)}</span>${s.cleared ? ' (redan godkänt av en person)' : ''}</p>` : '<p class="meta">AI hittade inget att anmärka på.</p>'}
    ${aud && s.text ? `<details><summary>Utskrift av ljudet</summary><p class="no-i18n tur-pre">${esc(s.text)}</p></details>` : ''}`;
}
async function loadInspect(t) {
  await loadAudio(t.id);
  if (T.checkOn) { T.steps = await store.checkSteps(t.id).catch(() => ({})); T.stepsFor = t.id; }
  if (T.open?.id === t.id) draw();
}
function inspectPanel(t) {
  if (T.inspectFor !== t.id) { T.inspectFor = t.id; T.steps = null; T.stepsFor = ''; setTimeout(() => loadInspect(t)); }
  const mins = Math.ceil(audioSecs(t) / 60);
  const extra = `${feeOn() && hasVoice(t) ? `<p>${T.fee ? (T.fee.free ? 'Avgiften för egen röst är skänkt.' : 'Avgiften för egen röst är betald.') : 'Avgiften för egen röst är inte betald. Turen går inte att publicera förrän den är det.'}</p>${T.fee ? '' : '<button type="button" class="link" data-tur="give-fee">Bjud på avgiften</button>'}` : ''}
    ${mins ? `<p class="meta">Inspelat ljud: ${mins} min</p>` : ''}${T.checkOn && !checked(t) ? '<button type="button" class="link" data-tur="check">Låt AI gå igenom turen igen</button>' : ''}${aiNote(t, 'card')}`;
  if (T.checking === t.id) return '<div class="card"><p class="meta">AI går igenom turen…</p></div>';
  return `<div class="card"><h2>Innehåll att granska</h2>${extra}<p class="meta">Stoppa bara det som är olämpligt eller farligt. Att något inte går att bekräfta är inget skäl att neka.</p>${t.steps.map((s, i) => `<div class="tur-step"><h3><span>${i + 1}.</span> <span class="no-i18n">${esc(s.name)}</span></h3>
      ${s.img ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}<p class="no-i18n tur-pre">${esc(s.story)}</p>${s.aud ? listen(s.id) : ''}${aiNote(t, s.id, s.aud)}
      ${s.ch ? `<p class="meta"><b>Utmaning:</b> <span class="no-i18n">${esc(s.ch.q)}${s.ch.type === 'quiz' ? ` (${s.ch.options.map((o, j) => (j === s.ch.correct ? `✓ ${esc(o)}` : esc(o))).join(' / ')})` : s.ch.answer ? ` (${esc(s.ch.answer)})` : ''}</span></p>` : ''}</div>`).join('')}
    ${T.reject ? (t.held ? noteForm('stop', 'Varför stoppas turen? Skaparen ser texten.', 'Stoppa turen') : noteForm('reject', 'Vad behöver ändras? Skaparen ser texten.', 'Skicka tillbaka')) : `<div class="tur-row"><button type="button" class="link inline" data-tur="ask-reject">${t.held ? 'Stoppa turen' : 'Skicka tillbaka'}</button>` + '<button type="button" class="primary small" data-tur="approve">'.concat(t.held ? 'Släpp länken' : 'Godkänn och publicera', '</button></div>')}</div>`;
}
const nameField = () => `<label class="tur-name">Ditt namn som andra ser<input class="tur-in" data-turbox="name" maxlength="60" autocomplete="nickname" placeholder="T.ex. ett förnamn eller smeknamn" value="${esc(store.publicName())}"></label>`;
const canRate = (t) => t.src === 'market' && !t.inspect && !t.locked && t.owner !== user()?.uid;
const starPick = (n) => `<div class="tur-pick" role="radiogroup" aria-label="Betyg">${[1, 2, 3, 4, 5].map((i) => `<button type="button" role="radio" aria-checked="${n === i}" aria-label="${i}" class="${i <= n ? 'on' : ''}" data-tur="star" data-v="${i}">★</button>`).join('')}</div>`;
function reviewForm(t) {
  if (!canRate(t)) return '';
  // Stjärnorna syns även utan konto. Valet ligger kvar medan man loggar in.
  if (!user()) return `<p>Vad tyckte du om turen?</p>${starPick(T.rating?.stars || 0)}<p class="meta">${T.rating?.stars ? 'Logga in och skicka sedan ditt betyg. Det är gratis.' : 'Tryck på en stjärna. Du loggar in innan betyget sparas.'}</p>${T.rating?.stars ? '<button type="button" class="primary" data-acct="open">Logga in</button>' : ''}`;
  const old = T.reviews?.find((r) => r.uid === user().uid);
  if (T.rating == null && old) return '<button type="button" class="link" data-tur="rate-edit">Ändra ditt betyg</button><button type="button" class="link" data-tur="rate-del">Ta bort ditt betyg</button>';
  const r = T.rating || { stars: 0, text: '' };
  return `<form data-turform="review" class="own-form"><p>Vad tyckte du om turen?</p>${starPick(r.stars)}<textarea name="text" rows="3" maxlength="1000" placeholder="Hur var turen? (valfritt)" data-turbox="rtext">${esc(r.text)}</textarea>${nameField()}<button class="primary small">Skicka betyg</button></form>`;
}
function reviewsPanel(t) {
  return `<div class="card" id="tur-reviews"><h2>Betyg och recensioner</h2>${reviewForm(t)}
    ${T.reviews == null ? '<p class="meta">Hämtar…</p>' : T.reviews.length ? T.reviews.map((r) => `<div class="tur-review"><p class="meta"><span class="tur-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span> <span class="no-i18n">${esc(r.byName)}</span></p>${r.text ? `<p class="no-i18n">${esc(r.text)}</p>` : ''}${x.cloud.account.admin && r.uid !== user()?.uid ? `<button type="button" class="link inline" data-tur="rm-review" data-u="${esc(r.uid)}">Ta bort</button>` : ''}</div>`).join('') : '<p class="meta">Inga betyg än.</p>'}</div>`;
}

// ---------- Skapa och ändra ----------

function problems(t) {
  const out = [];
  if (!t.title.trim()) out.push({ page: -1, text: 'Ge turen ett namn' });
  if (!t.desc.trim()) out.push({ page: -1, text: 'Skriv en kort beskrivning' });
  if (!t.types.length) out.push({ page: -1, text: 'Välj vad det är för upplevelse' });
  t.steps.forEach((s, i) => {
    if (!s.name.trim()) out.push({ page: i, text: `Steg ${i + 1}: ge stoppet ett namn` });
    if (!placed(s)) out.push({ page: i, text: `Steg ${i + 1}: välj plats på kartan` });
    if (!s.story.trim() && !s.aud) out.push({ page: i, text: `Steg ${i + 1}: skriv eller spela in berättelsen` });
    const c = s.ch;
    if (c && (!c.q.trim() || (c.type === 'quiz' && (c.options.filter((o) => o.trim()).length < 2 || !c.options[c.correct]?.trim())) || (c.type === 'text' && !c.answer.trim()))) out.push({ page: i, text: `Steg ${i + 1}: gör klart utmaningen` });
  });
  return out;
}
const help = (t) => `<p class="meta tur-help">${t}</p>`;
function viewEdit() {
  const t = getMine(E.id);
  if (!t) return viewList();
  const nav = `<div class="segmented tur-nav" role="tablist"><button type="button" role="tab" aria-checked="${E.page < 0}" data-tur="page" data-p="-1">Om turen</button>${t.steps.map((s, i) => `<button type="button" role="tab" aria-checked="${E.page === i}" aria-label="Steg ${i + 1}" data-tur="page" data-p="${i}">${i + 1}</button>`).join('')}<button type="button" data-tur="add" aria-label="Lägg till steg">+</button></div>`;
  const head = `${back('close-edit', 'Klar')}<div class="view-head"><div><p class="eyebrow">Skapa</p><h1>${E.page < 0 ? 'Om turen' : `Steg ${E.page + 1}`}</h1></div></div>${nav}`;
  if (E.page < 0) return `${head}<div class="card tur-form">
      <label>Namn<input class="tur-in" data-tf="title" maxlength="120" value="${esc(t.title)}" placeholder="T.ex. Gdansk på två timmar"></label>
      ${help('Ett namn som säger var turen är och vad man får uppleva.')}
      <label>Beskrivning<textarea class="tur-in" rows="4" data-tf="desc" maxlength="3000" placeholder="Vad får man se och göra? Vem passar den för?">${esc(t.desc)}</textarea></label>
      ${help('Det här läser andra innan de väljer turen.')}
      <fieldset><legend>Vad är det för upplevelse?</legend>${TYPES.map(([k, l]) => `<label class="tur-check"><input type="checkbox" data-turbox="type" value="${k}" ${t.types.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
      ${help('Du kan välja flera.')}
      <fieldset><legend>Hur tar man sig mellan stoppen?</legend><div class="chips">${chip('Till fots', t.mode !== 'drive', 'data-tur="mode" data-v="walk"')}${chip('Med bil', t.mode === 'drive', 'data-tur="mode" data-v="drive"')}</div></fieldset>
      <label class="tur-check"><input type="checkbox" data-turbox="secret" ${t.secret ? 'checked' : ''}><span><b>Skattjakt</b><br>Göm nästa stopp. Deltagarna ser bara riktning och avstånd. Skriv gärna en ledtråd sist i varje berättelse.</span></label>
      ${salesOn() || t.price ? `<label>Pris i kronor<input class="tur-in" type="number" inputmode="numeric" min="${MIN_PRICE}" max="${MAX_PRICE}" step="1" data-turbox="price" value="${t.price || ''}" placeholder="Gratis"></label>
      ${help(t.price ? `Du får ${kr(creatorGets(t.price))} för varje köp.` : `Lämna tomt om turen är gratis. Annars ${MIN_PRICE}–${MAX_PRICE} kr med moms. Du får 70 % av priset efter moms.`)}` : ''}
      <button type="button" class="primary" data-tur="page" data-p="0">Nästa: första stoppet</button></div>`;
  const i = E.page, s = t.steps[i], last = i === t.steps.length - 1;
  return `${head}<div class="card tur-form">
      <label>Var är stoppet?</label>
      <form data-turform="place" class="tur-search"><input class="tur-in" id="tur-place" value="${esc(E.q || '')}" type="search" enterkeyhint="search" placeholder="Sök plats eller adress" aria-label="Sök plats eller adress"><button class="primary small">Sök</button></form>
      <div id="tur-results">${E.found || ''}</div>
      ${help('Sök, eller tryck på kartan där stoppet är. Dra nålen för att finjustera.')}
      <div class="tur-map-slot"></div>
      <button type="button" class="link" data-tur="here">Använd platsen där jag är nu</button>
      <label>Stoppets namn<input class="tur-in" data-tf="name" maxlength="120" value="${esc(s.name)}" placeholder="T.ex. Neptunusfontänen"></label>
      <label>Berättelsen<textarea class="tur-in" rows="7" data-tf="story" maxlength="6000" placeholder="Vad hände här? Vad ska man titta efter?">${esc(s.story)}</textarea></label>
      ${help('Texten läses upp när man kommer fram. Skriv som du pratar, gärna under en minut.')}
      <div class="tur-row"><button type="button" class="listen" data-tur="preview">${x.ICON.speaker}Provlyssna</button>
        <button type="button" class="link inline" data-tur="rec">${E.rec ? '■ Sluta spela in' : s.aud ? 'Spela in på nytt' : '🎙 Spela in egen röst'}</button>
        ${E.rec ? '' : '<button type="button" class="link inline" data-tur="aud-file">Lägg in ljudfil</button>'}</div>
      ${help('Spela in upp till 10 minuter, eller lägg in ett klipp som mp3 eller m4a.')}
      ${feeOn() && !feeFree() ? `<p class="meta">Det är gratis att spela in och lyssna själv. Det kostar ${T.audio.fee} kr när du delar eller publicerar turen.</p>` : ''}
      <p class="meta" id="tur-rec">${E.rec ? `<span>Spelar in…</span> <span class="no-i18n" id="tur-rec-t">0:00 / ${clock(MAX_REC_S)}</span>` : s.aud ? 'Din inspelning spelas i stället för den upplästa texten.' : ''}</p>
      ${s.aud && !E.rec ? '<button type="button" class="link" data-tur="rec-del">Ta bort inspelningen</button>' : ''}
      ${s.img ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}
      <div class="tur-row"><button type="button" class="link inline" data-tur="photo">${s.img ? 'Byt bild' : '📷 Lägg till bild'}</button>${s.img ? '<button type="button" class="link inline" data-tur="photo-del">Ta bort bilden</button>' : ''}</div></div>
    ${challengeForm(s)}
    <div class="card"><button type="button" class="primary" data-tur="add">+ Lägg till steg</button>
      ${last ? '<button type="button" class="link" data-tur="close-edit">Klar, visa turen</button>' : '<button type="button" class="link" data-tur="next">Nästa steg</button>'}
      <div class="tur-row">${i > 0 ? '<button type="button" class="link inline" data-tur="up">Flytta tidigare</button>' : ''}${!last ? '<button type="button" class="link inline" data-tur="down">Flytta senare</button>' : ''}${t.steps.length > 1 ? '<button type="button" class="link inline tur-del" data-tur="rmstep">Ta bort steget</button>' : ''}</div></div>`;
}
const CH_TYPES = [['quiz', 'Välj rätt svar'], ['text', 'Skriv svaret'], ['mission', 'Uppdrag']];
function challengeForm(s) {
  const c = s.ch;
  return `<div class="card tur-form"><h2>Utmaning</h2>${help('Valfritt. Gör turen till ett spel med poäng.')}
    <div class="chips">${chip('Ingen', !c, 'data-tur="ch" data-v=""')}${CH_TYPES.map(([k, l]) => chip(l, c?.type === k, `data-tur="ch" data-v="${k}"`)).join('')}</div>
    ${!c ? '' : `<label>${c.type === 'mission' ? 'Vad ska man göra?' : 'Frågan'}<textarea class="tur-in" rows="2" maxlength="500" data-tf="ch.q" placeholder="${c.type === 'mission' ? 'T.ex. Ta en bild där alla gör samma min som statyn' : 'T.ex. Hur många lejon finns på fontänen?'}">${esc(c.q)}</textarea></label>
      ${c.type === 'quiz' ? `<fieldset><legend>Svar. Markera det rätta.</legend>${c.options.map((o, j) => `<div class="tur-opt"><input type="radio" name="tur-correct" data-turbox="correct" value="${j}" ${c.correct === j ? 'checked' : ''} aria-label="Rätt svar"><input class="tur-in" maxlength="120" data-tf="ch.options.${j}" value="${esc(o)}" placeholder="Svar ${'ABCD'[j]}" aria-label="Svar ${'ABCD'[j]}"></div>`).join('')}</fieldset>${help('Du kan lämna C och D tomma.')}` : ''}
      ${c.type === 'text' ? `<label>Rätt svar<input class="tur-in" maxlength="200" data-tf="ch.answer" value="${esc(c.answer)}" placeholder="T.ex. fyra, 4"></label>${help('Skriv flera godkända svar med komma emellan.')}` : ''}
      ${c.type === 'mission' ? '' : `<label>Ledtråd (valfritt)<input class="tur-in" maxlength="200" data-tf="ch.hint" value="${esc(c.hint)}"></label>`}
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
function setPos(lat, lon, name = '') {
  clearSearch();
  change((t, s) => { s.lat = Math.round(lat * 1e6) / 1e6; s.lon = Math.round(lon * 1e6) / 1e6; if (name && !s.name.trim()) s.name = name.slice(0, 120); if (E.page === 0) { t.city = ''; t.country = ''; } });
}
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
// Sekunder inspelat ljud i turen, utom i det steg som håller på att bytas.
const audioSecs = (t, except = '') => t.steps.reduce((a, s) => a + (s.aud && s.id !== except ? s.sec || 0 : 0), 0);
const TOO_LONG = `En tur kan ha högst ${MAX_TOUR_S / 60} minuter inspelat ljud.`;
async function keepAudio(id, step, blob, sec) {
  forgetSpot();
  await mediaPut(mediaKey({ id, src: 'own' }, step, 'aud'), await blobToData(blob)).catch(() => {});
  const t = getMine(id), s = t?.steps.find((a) => a.id === step);
  if (!s) return;
  s.aud = true; s.sec = Math.round(sec) || 0; dirty(t, step, 'aud'); putMine(t); draw();
}
function pickAudio() {
  const id = E.id, inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'audio/*,.mp3,.m4a,.aac,.wav';
  const step = getMine(id).steps[E.page].id;
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    if (!file) return;
    x.stopSpeaking();
    let blob, sec;
    try { ({ blob, sec } = await checkFile(file)); } catch (e) { return x.toast(e.message === 'size' ? 'Ljudfilen är för stor. Spara den som mp3 eller m4a, högst 8 MB.' : 'Ljudfilen gick inte att läsa. Använd mp3 eller m4a.'); }
    if (audioSecs(getMine(id), step) + sec > MAX_TOUR_S) return x.toast(TOO_LONG);
    await keepAudio(id, step, blob, sec);
  });
  inp.click();
}
async function startRec() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return x.toast('Den här webbläsaren kan inte spela in ljud.');
  const left = Math.min(MAX_REC_S, MAX_TOUR_S - audioSecs(getMine(E.id), getMine(E.id).steps[E.page].id));
  if (left < 10) return x.toast(TOO_LONG);
  x.stopSpeaking();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return x.toast('Appen får inte använda mikrofonen. Tillåt det i telefonens inställningar.'); }
  if (!E || E.page < 0) { stream.getTracks().forEach((a) => a.stop()); return; }
  const id = E.id, step = getMine(id).steps[E.page].id;
  // mp4 går att spela på alla telefoner; webm är reserv.
  const mimeType = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: REC_BITS });
  const parts = [], t0 = Date.now();
  recorder = { rec, keep: true, tick: setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); const el = $('#tur-rec-t'); if (el) el.textContent = `${clock(s)} / ${clock(left)}`; if (s >= left) stopRec(true); }, 500) };
  const mine = recorder;
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  rec.onstop = async () => {
    stream.getTracks().forEach((a) => a.stop());
    const sec = Math.min(left, (Date.now() - t0) / 1000);
    if (!mine.keep || !parts.length) return;
    const blob = new Blob(parts, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
    if (blob.size > MAX_FILE) return x.toast('Inspelningen blev för stor. Gör den lite kortare.');
    await keepAudio(id, step, blob, sec);
  };
  rec.start(1000);
  E.rec = true; draw();
}
function stopRec(keep) {
  if (E) E.rec = false;
  if (!recorder) return;
  const r = recorder; recorder = null;
  clearInterval(r.tick); r.keep = keep;
  if (r.rec.state !== 'inactive') r.rec.stop();
}

// ---------- Uppläsning och egen röst ----------

const clip = new Audio();
let clipToken = 0;
// Ett långt klipp som stoppas fortsätter där det var nästa gång, inte från början.
let clipKey = '', clipUrl = '', spot = { key: '', at: 0 };
const forgetSpot = () => { spot = { key: '', at: 0 }; };
export function stopClip() {
  clipToken++;
  if (clipKey && !clip.paused && !clip.ended && clip.currentTime > 10) spot = { key: clipKey, at: clip.currentTime - 3 };
  clip.pause(); clipKey = '';
}
// Måste köras i ett tryck, så att telefonen tillåter ljud när man kommer fram till nästa stopp.
function unlockClip() { x.unlockSpeech(); if (!clip.dataset.ok) { clip.dataset.ok = '1'; clip.src = x.silentWav(); clip.play().catch(() => { delete clip.dataset.ok; }); } }
async function hear(t, s, after = '') {
  x.stopSpeaking(); stopClip();
  const token = clipToken;
  const say = async () => {
    const story = await storyText(t, s);
    if (token !== clipToken) return;
    if (story.text) x.speakIn(story.text, s.name || 'Tur', story.lang);
    if (after) { if (story.text) x.speakMore(after); else x.speak(after, 'Tur'); }
  };
  if (!s.aud) return say();
  const v = await getMedia(t, s.id, 'aud');
  if (token !== clipToken) return;
  if (!v || !/^data:audio\//.test(v)) return say();
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clip.src = clipUrl = URL.createObjectURL(dataToBlob(v));
  const key = mediaKey(t, s.id, 'aud');
  const from = spot.key === key ? spot.at : 0;
  clip.onloadedmetadata = from ? () => { clip.onloadedmetadata = null; clip.currentTime = from; } : null;
  forgetSpot(); clipKey = key;
  clip.onended = () => { x.hidePlayer(); if (after && token === clipToken) x.speak(after, 'Tur'); };
  clip.onerror = () => { if (token === clipToken) { x.hidePlayer(); say(); } };
  try { await clip.play(); if (token === clipToken) x.showPlayer(s.name || 'Tur'); } catch { /* onerror tar hand om det */ if (token === clipToken && !clip.error) say(); }
}
// Turens text på användarens språk om det går, annars på turens eget språk.
async function translated(t, texts) {
  if (t.lang === x.state.lang || !x.gkey()) return { texts, lang: t.lang };
  try { return { texts: await x.translate(texts, t.lang, x.state.lang), lang: x.state.lang }; } catch { return { texts, lang: t.lang }; }
}
async function storyText(t, s) { const r = await translated(t, [s.story.trim()]); return { text: r.texts[0], lang: r.lang }; }

// ---------- Gå turen ----------

const savePlay = () => (P ? write('tour-play', P) : localStorage.removeItem('tour-play'));
async function startTour(t) {
  if (!t.steps?.length) return;
  unlockClip();
  P = { tour: { id: t.id, src: t.src, inspect: !!t.inspect, owner: t.owner || '', title: t.title, mode: t.mode, secret: !!t.secret, lang: t.lang, updatedAt: t.updatedAt, steps: t.steps.filter(placed) }, i: 0, phase: 'setup', done: {}, teams: [], at: Date.now() };
  if (!P.tour.steps.length) { P = null; return x.toast('Turen har inga stopp på kartan än.'); }
  // Bilder och ljud hämtas i förväg, så att turen fungerar även där täckningen är dålig.
  (async () => { for (const s of P?.tour.steps || []) for (const k of ['img', 'aud']) if (s[k] && P) await getMedia(P.tour, s.id, k); })().catch(() => {});
  if (!t.steps.some((s) => s.ch)) return begin();
  savePlay(); go('play');
}
function begin() {
  P.phase = 'go'; savePlay();
  resumePlay();
  const s = P.tour.steps[0];
  x.speak(`Turen börjar. Den har ${P.tour.steps.length} stopp. ${P.tour.secret ? 'Följ riktningen till det första stoppet.' : `Första stoppet är ${s.name}.`} Jag berättar när du är framme.`, 'Tur');
}
let tick = 0;
function resumePlay() {
  // Står man still kommer inga nya positioner, så avståndet kontrolleras också med jämna mellanrum.
  clearInterval(tick); tick = setInterval(() => { if (here) onPos(here.lat, here.lon); }, 4000);
  if (watch == null && navigator.geolocation) watch = navigator.geolocation.watchPosition((p) => onPos(p.coords.latitude, p.coords.longitude), () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  navigator.wakeLock?.request('screen').then((l) => { lock?.release?.().catch(() => {}); lock = l; }).catch(() => {});
  go('play');
}
function stopPlay() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  clearInterval(tick); here = null;
  watch = null; lock?.release?.().catch(() => {}); lock = null;
  x.stopSpeaking(); stopClip();
  P = null; savePlay();
}
function onPos(lat, lon) {
  here = { lat, lon };
  if (!P || P.phase !== 'go') return;
  const s = P.tour.steps[P.i];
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
async function arrive() {
  if (!P || P.phase !== 'go') return;
  P.phase = 'here'; savePlay();
  const { tour } = P, s = tour.steps[P.i];
  if (T.screen === 'play') draw(true);
  hear(tour, s, s.ch ? 'Nu kommer en utmaning. Titta på skärmen.' : '');
  if (tour.lang !== x.state.lang && x.gkey()) {
    const tx = [s.name, s.story, s.ch?.q || '', s.ch?.hint || '', ...(s.ch?.options || [])];
    const r = await translated(tour, tx);
    if (P?.tour === tour && r.lang !== tour.lang) { P.tr = { ...(P.tr || {}), [s.id]: r.texts }; savePlay(); if (T.screen === 'play') draw(); }
  }
}
function nextStop() {
  x.stopSpeaking(); stopClip();
  P.i++; P.wrong = ''; P.show = false; P.hint = false;
  if (P.i >= P.tour.steps.length) { P.phase = 'end'; savePlay(); x.speak('Det var sista stoppet. Bra jobbat!', 'Tur'); return go('play'); }
  P.phase = 'go'; savePlay(); go('play');
  const s = P.tour.steps[P.i], prev = P.tour.steps[P.i - 1];
  const where = x.walkDir(prev.lat, prev.lon, s);
  x.speak(P.tour.secret ? `Nästa stopp ligger ${where}.` : `Nästa stopp är ${s.name}, ${where}.`, 'Tur');
}
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const rightAnswer = (given, answer) => !!norm(given) && String(answer).split(',').some((a) => norm(a) === norm(given));
function score(s, pts, ok, winners = null) {
  P.done[s.id] = { pts, ok, winners };
  if (winners) winners.forEach((i) => { P.teams[i].pts += pts; });
  P.wrong = ''; savePlay(); draw();
}
const ptsOf = (s) => (P.hint ? Math.ceil(s.ch.pts / 2) : s.ch.pts);
const total = () => Object.values(P.done).reduce((a, d) => a + (d.winners ? 0 : d.pts), 0);

function viewPlay() {
  if (!P) return viewList();
  const t = P.tour, n = t.steps.length;
  const quit = '<button type="button" class="link" data-tur="quit">Avsluta turen</button>';
  if (P.phase === 'setup') return `${back('quit')}<div class="card"><h1 class="no-i18n">${esc(t.title)}</h1><h2>Spelar ni i lag?</h2><p class="meta">Skriv lagens namn så räknar appen poäng för varje lag. Lämna tomt om ni spelar tillsammans.</p>
      <form data-turform="teams" class="own-form">${[1, 2, 3, 4].map((i) => `<input name="t" maxlength="30" placeholder="Lag ${i}" aria-label="Lag ${i}">`).join('')}<button class="primary">Börja</button></form></div>`;
  if (P.phase === 'end') return endHtml(t);
  const s = t.steps[P.i], tr = P.tr?.[s.id];
  const bar = `<div class="tur-bar"><span>Stopp ${P.i + 1} av ${n}</span>${P.teams.length ? `<span class="no-i18n">${P.teams.map((a) => `${esc(a.name)} ${a.pts}`).join(' · ')}</span>` : t.steps.some((a) => a.ch) ? `<b>${total()} poäng</b>` : ''}</div>`;
  if (P.phase === 'go') return `<div class="tur-play">${bar}<div class="card"><p class="eyebrow">Nästa stopp</p>${t.secret ? '<h1>Hemligt stopp</h1>' : `<h1 class="no-i18n">${esc(s.name)}</h1>`}
      <p class="tur-dist" id="tur-dist">${distHtml(s)}</p>
      <p class="meta">Berättelsen startar av sig själv när du är framme. Låt appen vara öppen.</p>
      <div class="tur-row">${t.secret ? '' : `<a class="primary small" href="${esc(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=${t.mode === 'drive' ? 'driving' : 'walking'}`)}" target="_blank" rel="noopener">Visa vägen</a>`}<button type="button" class="link inline" data-tur="arrived">Jag är här</button><button type="button" class="link inline" data-tur="skip">Hoppa över</button></div></div>
      ${t.secret ? '' : '<div class="tur-map-slot"></div>'}${quit}</div>`;
  const next = P.i === n - 1 ? 'Avsluta och se resultatet' : 'Nästa stopp';
  const waiting = s.ch && !P.done[s.id];
  return `<div class="tur-play">${bar}<div class="card">${s.img ? `<img class="tur-cover" data-tmedia="${esc(s.id)}" alt="" hidden>` : ''}<h1 class="no-i18n">${esc(tr?.[0] || s.name)}</h1>
      ${listen(s.id)}<p class="no-i18n tur-pre tur-story">${esc(tr?.[1] || s.story)}</p>${tr ? `<p class="meta">Översatt från ${langName(t.lang)}.</p>` : ''}</div>
      ${s.ch ? challengeHtml(s, tr) : ''}
      <button type="button" class="${waiting ? 'link' : 'primary'}" data-tur="step">${waiting ? 'Hoppa över utmaningen' : next}</button>${quit}</div>`;
}
function challengeHtml(s, tr) {
  const c = s.ch, d = P.done[s.id];
  const q = tr?.[2] || c.q, opts = c.options?.map((o, i) => tr?.[4 + i] || o) || [];
  const answer = c.type === 'quiz' ? opts[c.correct] : c.type === 'text' ? c.answer.split(',')[0].trim() : '';
  let h = `<div class="card tur-ch"><p class="eyebrow">${c.type === 'mission' ? 'Uppdrag' : 'Utmaning'}</p><h2 class="no-i18n">${esc(q)}</h2>`;
  const ans = answer ? `<p><span>Rätt svar:</span> <b class="no-i18n">${esc(answer)}</b></p>` : '';
  if (d) return `${h}<p class="tur-res ${d.ok ? 'ok' : 'no'}">${d.winners ? (d.winners.length ? `<span class="no-i18n">${d.winners.map((i) => esc(P.teams[i].name)).join(', ')}</span> <b>+${d.pts}</b>` : 'Inget lag klarade den.') : d.ok ? `Rätt! ${d.pts} poäng.` : 'Inga poäng den här gången.'}</p>${ans}</div>`;
  if (P.hint && c.hint) h += `<p><b>Ledtråd:</b> <span class="no-i18n">${esc(tr?.[3] || c.hint)}</span></p>`;
  const hint = c.hint && !P.hint ? '<button type="button" class="link inline" data-tur="hint">Ledtråd (halva poängen)</button>' : '';
  if (P.teams.length) {
    if (c.type !== 'mission' && !P.show) return `${h}${opts.filter(Boolean).length ? `<ol class="tur-abc no-i18n">${opts.map((o) => (o ? `<li>${esc(o)}</li>` : '')).join('')}</ol>` : ''}<div class="tur-row">${hint}<button type="button" class="primary small" data-tur="reveal">Visa svaret</button></div></div>`;
    return `${h}${ans}<form data-turform="winners"><fieldset><legend>Vilka lag klarade den?</legend>${P.teams.map((a, i) => `<label class="tur-check"><input type="checkbox" name="w" value="${i}"><span class="no-i18n">${esc(a.name)}</span></label>`).join('')}</fieldset><button class="primary small">Spara poängen</button></form></div>`;
  }
  if (c.type === 'quiz') return `${h}<div class="tur-opts">${opts.map((o, i) => (o ? `<button type="button" class="quiz-opt no-i18n" data-tur="answer" data-i="${i}"><b>${'ABCD'[i]}</b> ${esc(o)}</button>` : '')).join('')}</div>${hint}</div>`;
  if (c.type === 'text') return `${h}<form data-turform="answer" class="tur-search"><input class="tur-in" name="a" maxlength="120" placeholder="Ditt svar" aria-label="Ditt svar" autocomplete="off"><button class="primary small">Svara</button></form>${P.wrong ? '<p class="meta err">Inte riktigt. Försök igen.</p>' : ''}<div class="tur-row">${hint}<button type="button" class="link inline" data-tur="give-up">Visa svaret</button></div></div>`;
  return `${h}<button type="button" class="primary" data-tur="mission">Klart!</button></div>`;
}
function endHtml(t) {
  const max = t.steps.reduce((a, s) => a + (s.ch ? s.ch.pts : 0), 0);
  const teams = P.teams.slice().sort((a, b) => b.pts - a.pts);
  return `<div class="card tur-end"><p class="eyebrow">I mål</p><h1 class="no-i18n">${esc(t.title)}</h1>
      ${teams.length ? `<ol class="no-i18n">${teams.map((a) => `<li><b>${esc(a.name)}</b> ${a.pts}</li>`).join('')}</ol>` : max ? `<p class="tur-total">${total()} av ${max} poäng</p>` : '<p>Du har gått hela turen. Bra jobbat!</p>'}
      ${canRate(t) ? `<div class="tur-end-rate"><p>Vad tyckte du om turen?</p>${starPick(0)}<p class="meta">Tryck på en stjärna för att sätta betyg.</p></div>` : ''}<button type="button" class="${canRate(t) ? 'link' : 'primary'}" data-tur="finish">Klar</button></div>`;
}

// ---------- Karta ----------

const M = { el: null, m: null, layer: null, me: null };
export async function mount() {
  hydrate();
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
    M.layer = L.layerGroup().addTo(M.m);
    M.m.on('click', (e) => { if (T.screen === 'edit' && E?.page >= 0) setPos(e.latlng.lat, e.latlng.lng); });
  }
  M.m.invalidateSize(); M.layer.clearLayers(); M.me = null;
  const edit = T.screen === 'edit' && E, play = T.screen === 'play' && P;
  const steps = edit ? getMine(E.id).steps : play ? P.tour.steps : T.open?.steps || [];
  const active = edit ? E.page : play ? P.i : -1;
  const pts = steps.map((s, i) => ({ s, i })).filter(({ s }) => placed(s));
  if (!edit && pts.length > 1) L.polyline(pts.map(({ s }) => [s.lat, s.lon]), { color: '#1f4e5f', weight: 3, opacity: 0.6, dashArray: '4 8' }).addTo(M.layer);
  for (const { s, i } of pts) {
    const mk = L.marker([s.lat, s.lon], { draggable: !!edit && i === active, title: s.name, icon: L.divIcon({ className: `tur-pin${i === active ? ' on' : ''}`, html: String(i + 1), iconSize: [32, 32], iconAnchor: [16, 16] }), zIndexOffset: i === active ? 1000 : 0 }).addTo(M.layer);
    if (edit && i === active) mk.on('dragend', () => { const p = mk.getLatLng(); setPos(p.lat, p.lng); });
  }
  const me = here || (x.state.lat != null ? { lat: x.state.lat, lon: x.state.lon } : null);
  if (play && me) M.me = L.circleMarker([me.lat, me.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#2a7ae2', fillOpacity: 1 }).addTo(M.layer);
  const cur = steps[active];
  if (edit) {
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
function moveHere() { if (M.me && here) M.me.setLatLng([here.lat, here.lon]); }

// ---------- Det som app.js använder ----------

export function render() {
  if (T.screen === 'edit' && E) return viewEdit();
  if (T.screen === 'play' && P) return viewPlay();
  if (T.screen === 'detail') return viewDetail();
  if (T.screen === 'gift') { setTimeout(afterRender); return viewGift(); }
  if (T.screen === 'receipt') return viewReceipt();
  return viewList();
}
export const fullScreen = () => T.screen !== 'list'; // då döljs flikarna Resa till / Utflykt / Turer
export const busy = () => (T.screen === 'edit' && !!E) || !!recorder || (!!P && watch != null);
export function homeCard() {
  const near = T.market.map((t) => ({ t, d: distTo(t) })).filter((a) => a.d != null && a.d < 30).sort((a, b) => a.d - b.d).slice(0, 2);
  return `<div class="card"><div class="card-head"><h2>Turer & äventyr</h2><button type="button" class="link inline" data-tur="home">Visa alla</button></div>
    ${near.length ? near.map(({ t, d }) => cardHtml(t, d)).join('') : '<p class="meta">Gå en tur eller ett spel som någon annan har skapat, eller gör en egen om din stad.</p>'}
    ${CREATE_CTA}</div>`;
}
export const reportInfo = () => (T.open?.title ? { what: `Tur: ${T.open.title}`.slice(0, 190), place: `?tur=${T.open.id}` } : null);
export function onAccount() { if (user() && synced !== user().uid) { T.mineAt = 0; if (T.screen === 'list' && T.tab === 'mina') loadMineTab(); } if (T.screen === 'detail') { if (T.open?.locked && (T.buyFor !== user()?.uid || x.cloud.account.admin)) openTour(T.open.id); else draw(); } if (T.screen === 'gift') draw(); }

const REASONS = { bought: 'Du har redan köpt turen.', seller: 'Turen går inte att köpa just nu.', closed: 'Turen går inte att köpa just nu.', started: 'Turen är redan öppnad, så köpet går inte att ångra.', late: 'Ångertiden på 14 dagar har gått ut.', gift: 'Presenten går inte att använda.', redeemed: 'Presenten är redan inlöst av någon annan.', have: 'Du har redan det här. Ge presenten till någon annan.', giftown: 'Du har skapat turen, så du behöver inte presenten.', paid: 'Avgiften är redan betald.', used: 'Turen är redan delad eller inskickad, så köpet går inte att ångra.', audiofull: 'Ditt utrymme för inspelat ljud är fullt. Ta bort någon inspelning och försök igen.', state: 'Det går inte just nu. Försök igen senare.', consent: 'Kryssa i rutan först.' };
const errText = (e) => REASONS[e?.reason] || (e?.code === 'permission-denied' ? 'Du har inte behörighet till det.' : 'Det gick inte. Kontrollera nätet och försök igen.');
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { console.warn('Tur', e); x.toast(errText(e)); } finally { if (btn?.isConnected) btn.disabled = false; }
}
// Uppdaterar den öppna egna turen och sparar den i kontot direkt.
async function updateOwn(patch) {
  const id = T.open.id, t = getMine(id), before = { ...t };
  Object.assign(t, patch); putMine(t);
  try { await saveNow(id); } catch (e) { const c = getMine(id); for (const k of Object.keys(patch)) c[k] = before[k]; putMine(c, false); throw e; }
  const c = getMine(id);
  if (T.open?.id === id) { T.open = { ...c, ...measures(c), src: 'own' }; draw(); }
}
async function sendLink(id, title) {
  const url = shareUrl(id);
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); x.toast('Länken är kopierad.'); } catch { window.prompt(x.tr('Kopiera länken och skicka den:'), url); }
}
function openEditor(id, page = -1) { E = { id, page }; go('edit'); if (!T.audio) loadAudio(); }
function closeEditor() {
  const id = E.id; stopRec(false); stopClip(); x.stopSpeaking(); E = null;
  const t = getMine(id);
  // En helt tom tur sparas inte.
  if (t && !t.title.trim() && !t.desc.trim() && t.steps.every((s) => !s.name && !s.story && !placed(s) && !s.img && !s.aud)) { removeLocal(id); if (t.savedAt) store.deleteTour(id).catch(() => {}); return go('list', { tab: 'mina' }); }
  T.tab = 'mina'; openTour(id); ensureCity(id);
  // En ändrad tur som redan är delad måste gås igenom igen, annars slutar länken att fungera.
  if (t && user() && (t.shared || t.review === 'pending')) saveNow(id).then(() => runCheck(id)).catch(() => {});
}
function removeLocal(id) { clearTimeout(timers[id]); const t = getMine(id); t?.steps.forEach((s) => { for (const k of ['img', 'aud']) if (s[k]) mediaDel(mediaKey({ id, src: 'own' }, s.id, k)); }); write('my-tours', getAll().filter((a) => a.id !== id)); }
const showResa = () => { x.trip.mode = 'turer'; if (x.state.view !== 'resa') x.setView('resa'); };

const actions = {
  home: () => { T.screen = P ? T.screen : 'list'; T.tab = 'hitta'; showResa(); go('list'); },
  tab: (b) => { T.mineAt = 0; go('list', { tab: b.dataset.v }); },
  list: () => { T.mineAt = 0; go('list'); },
  filter: (b) => { T.filter = b.dataset.v; draw(); },
  reload: () => { loadMarket(); redrawList(); },
  pending: () => { T.pending = null; loadMineTab(); draw(); },
  open: (b) => { if (!(x.state.view === 'resa' && x.trip.mode === 'turer')) { T.tab = 'hitta'; showResa(); } openTour(b.dataset.id); },
  inspect: (b) => openTour(b.dataset.id, { inspect: true }),
  new: () => { const t = newTour(); putMine(t, false); openEditor(t.id); },
  edit: () => openEditor(T.open.id),
  fix: (b) => openEditor(T.open.id, Number(b.dataset.p)),
  'close-edit': closeEditor,
  // Redigering
  page: (b) => { stopRec(true); stopClip(); E.page = Number(b.dataset.p); go('edit'); },
  next: () => { stopRec(true); E.page++; go('edit'); },
  add: () => { stopRec(true); const n = getMine(E.id).steps.length; if (n >= MAX_STEPS) return x.toast(`En tur kan ha högst ${MAX_STEPS} steg.`); const at = E.page < 0 ? n : E.page + 1; change((t) => t.steps.splice(at, 0, newStep()), false); E.page = at; go('edit'); },
  up: () => { change((t) => { t.steps.splice(E.page - 1, 0, t.steps.splice(E.page, 1)[0]); if (E.page <= 1) { t.city = ''; t.country = ''; } }, false); E.page--; go('edit'); },
  down: () => { change((t) => { t.steps.splice(E.page + 1, 0, t.steps.splice(E.page, 1)[0]); if (E.page === 0) { t.city = ''; t.country = ''; } }, false); E.page++; go('edit'); },
  rmstep: (b) => { if (!x.confirmDelete(b)) return; stopRec(false); change((t, s) => { for (const k of ['img', 'aud']) if (s[k]) { mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, k)); dirty(t, s.id, k); } t.steps.splice(E.page, 1); }, false); E.page = Math.max(0, E.page - 1); go('edit'); },
  mode: (b) => change((t) => { t.mode = b.dataset.v; }),
  hit: (b) => { const p = E.results?.[Number(b.dataset.i)]; if (p) setPos(p.lat, p.lon, p.name); },
  here: (b) => run(b, async () => { const id = E.id, page = E.page; try { const p = await x.getPosition(5000); if (E?.id === id && E.page === page) setPos(p.lat, p.lon); } catch (e) { x.toast(e.message || 'Hittar inte din position.'); } }),
  preview: () => { unlockClip(); const t = getMine(E.id), s = t.steps[E.page]; if (!s.story.trim() && !s.aud) return x.toast('Skriv berättelsen först.'); hear({ ...t, src: 'own' }, s); },
  rec: () => (recorder ? (stopRec(true), draw()) : startRec()),
  'aud-file': pickAudio,
  'rec-del': (b) => { if (x.confirmDelete(b)) change((t, s) => { s.aud = false; s.sec = 0; dirty(t, s.id, 'aud'); mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, 'aud')); }); },
  photo: pickPhoto,
  'photo-del': (b) => { if (x.confirmDelete(b)) change((t, s) => { if (t.steps.find((a) => a.img)?.id === s.id) t.thumb = ''; s.img = false; dirty(t, s.id, 'img'); mediaDel(mediaKey({ id: t.id, src: 'own' }, s.id, 'img')); }); },
  ch: (b) => change((t, s) => { const o = s.ch || {}, type = b.dataset.v; s.ch = type ? { type, q: o.q || '', pts: o.pts || 10, hint: o.hint || '', ...(type === 'quiz' ? { options: o.options || ['', '', '', ''], correct: o.correct || 0 } : {}), ...(type === 'text' ? { answer: o.answer || '' } : {}) } : null; }),
  pts: (b) => change((t, s) => { s.ch.pts = Number(b.dataset.v); }),
  // Ladda ner, dela och granska
  keep: (b) => { if (!D?.busy) keep(b.dataset.v === 'part'); },
  'keep-save': async () => { const d = D; if (d?.file && await saveFile(d.file)) { d.saved = true; if (T.screen === 'detail') draw(); } },
  share: () => sendLink(T.open.id, T.open.title),
  'share-link': (b) => run(b, async () => { const t = T.open; if (!t.shared) { await updateOwn({ shared: true }); x.toast('Turen kan nu öppnas av alla som har länken.'); }
    if (!(await runCheck(t.id))) return;
    if (T.open?.id === t.id) await sendLink(t.id, t.title); }),
  unshare: (b) => run(b, () => updateOwn({ shared: false })),
  submit: (b) => { if (!store.publicName()) return x.toast('Skriv ditt namn först.'); if (!T.consent) return x.toast('Kryssa i rutan först.'); return run(b, async () => { await ensureCity(T.open.id); await updateOwn({ review: 'pending' }); T.consent = false; x.toast('Tack! Turen är inskickad för granskning.'); runCheck(T.open.id); }); },
  check: (b) => run(b, async () => { const t = T.open; await runCheck(t.id); if (t.inspect && T.open?.id === t.id) await loadInspect(t); }),
  'pay-fee': (b) => { if (!T.feeOk) return x.toast('Kryssa i rutan först.'); return run(b, async () => { const id = T.open.id; await saveNow(id); location.href = (await store.buyAudio(id, true)).url; }); },
  'undo-fee': (b) => { if (!x.confirmDelete(b, 'Tryck igen för att ångra')) return; return run(b, async () => { const id = T.open.id; await store.regretAudio(id); T.fee = null; T.feeOk = false; x.toast('Köpet är ångrat. Pengarna är på väg tillbaka.'); draw(); }); },
  'give-fee': (b) => run(b, async () => { const t = T.open; await store.giveAudio(t); await loadInspect(t); }),
  // Köpa och sälja
  buy: (b) => run(b, async () => { location.href = (await store.buyTour(T.open.id)).url; }),
  ...giftActions,
  mina: () => { T.mineAt = 0; go('list', { tab: 'mina' }); },
  unlock: (b) => { if (!T.agree && !T.buy?.gift) return x.toast('Kryssa i rutan först.'); const id = T.open.id; return run(b, async () => { await store.unlockTour(id, T.agree); T.bought = null; await openTour(id); }); },
  'seller-open': (b) => run(b, async () => { location.href = (await store.connectSeller()).url; }),
  'seller-reload': () => { T.seller = null; loadSeller(); draw(); },
  withdraw: (b) => run(b, () => updateOwn({ review: 'none' })),
  hide: (b) => run(b, async () => { await store.setMarketStatus(T.open.id, 'hidden'); T.loadedAt = 0; x.toast('Turen är dold för andra.'); }),
  unhide: (b) => run(b, async () => { await store.setMarketStatus(T.open.id, 'live'); T.loadedAt = 0; x.toast('Turen syns för alla igen.'); }),
  delete: (b) => { if (!x.confirmDelete(b)) return; const t = T.open; return run(b, async () => { if (t.savedAt || t.by) { if (!user()) return x.toast('Logga in för att ta bort turen, den finns i ditt konto.'); clearTimeout(timers[t.id]); await (saving[t.id] || Promise.resolve()).catch(() => {}); await store.deleteTour(t.id); T.loadedAt = 0; } removeLocal(t.id); go('list', { tab: 'mina' }); }); },
  'ask-reject': () => { T.reject = true; draw(); }, 'ask-block': () => { T.reject = true; draw(); }, 'no-reject': () => { T.reject = false; draw(); },
  approve: (b) => run(b, async () => { const t = T.open; try { if (T.checkOn && T.check && !T.check.ok) await store.clearTour(t.id, t.updatedAt); if (t.held) { T.pending = null; x.toast('Länken fungerar nu.'); return go('list', { tab: 'mina', mineAt: 0 }); } await store.approveTour(t, cardOf(t)); } catch (e) { if (e.code !== 'changed' && e.reason !== 'changed') throw e; T.pending = null; x.toast('Skaparen har ändrat turen. Öppna den igen.'); return go('list', { tab: 'mina', mineAt: 0 }); } T.loadedAt = 0; T.pending = null; x.toast('Turen är publicerad.'); go('list', { tab: 'mina', mineAt: 0 }); }),
  // Betyg
  star: (b) => { if (T.screen === 'play') return rateFromEnd(Number(b.dataset.v)); T.rating = { text: $('[data-turbox="rtext"]')?.value || '', stars: Number(b.dataset.v) }; draw(); },
  'rate-edit': () => { const r = T.reviews.find((a) => a.uid === user().uid); T.rating = { stars: r.stars, text: r.text }; draw(); },
  'rate-del': (b) => { if (x.confirmDelete(b)) return run(b, () => afterReview(store.deleteReview(T.open.id))); },
  'rm-review': (b) => { if (x.confirmDelete(b)) return run(b, () => afterReview(store.deleteReview(T.open.id, b.dataset.u))); },
  // Gå turen
  start: () => { const t = T.open; if (!P || P.phase === 'end') return startTour(t); if (P.tour.id === t.id && P.tour.src === t.src && P.tour.updatedAt === t.updatedAt) { unlockClip(); return P.phase === 'setup' ? go('play') : resumePlay(); } stopPlay(); return startTour(t); },
  resume: () => { unlockClip(); return ['setup', 'end'].includes(P.phase) ? go('play') : resumePlay(); },
  quit: (b) => { if (P && P.phase !== 'setup' && !x.confirmDelete(b, 'Tryck igen för att avsluta')) return; stopPlay(); go('list'); },
  arrived: () => { unlockClip(); arrive(); },
  skip: () => { unlockClip(); nextStop(); }, step: () => { unlockClip(); nextStop(); },
  hear: (b) => { unlockClip(); const t = T.screen === 'play' ? P.tour : T.open; const s = t.steps.find((a) => a.id === b.dataset.s); if (s) hear(t, s); },
  hint: () => { P.hint = true; savePlay(); draw(); }, reveal: () => { P.show = true; savePlay(); draw(); },
  answer: (b) => { const s = P.tour.steps[P.i], ok = Number(b.dataset.i) === s.ch.correct; score(s, ok ? ptsOf(s) : 0, ok); },
  'give-up': () => score(P.tour.steps[P.i], 0, false),
  mission: () => { const s = P.tour.steps[P.i]; score(s, ptsOf(s), true); },
  finish: () => { stopPlay(); go('list'); },
  'to-reviews': () => $('#tur-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
};
// Stjärnan man trycker på i mål följer med till formuläret på turens sida.
function rateFromEnd(n) {
  const id = P.tour.id; stopPlay(); T.tab = 'hitta';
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
  seller: (f) => run(f.querySelector('.primary'), async () => { location.href = (await store.connectSeller(f.country.value)).url; }),
  place: () => searchPlace($('#tur-place').value.trim()),
  teams: (f) => { unlockClip(); P.teams = [...f.querySelectorAll('[name=t]')].map((i) => i.value.trim()).filter(Boolean).map((name) => ({ name, pts: 0 })); if (P.teams.length === 1) P.teams = []; begin(); },
  answer: (f) => { const s = P.tour.steps[P.i], v = f.a.value; if (!v.trim()) return; if (rightAnswer(v, s.ch.answer)) return score(s, ptsOf(s), true); P.wrong = v; draw(); },
  winners: (f) => { const s = P.tour.steps[P.i], w = [...f.querySelectorAll('[name=w]:checked')].map((i) => Number(i.value)); score(s, ptsOf(s), w.length > 0, w); },
  review: (f) => { const r = T.rating; if (!r?.stars) return x.toast('Välj antal stjärnor först.'); if (!store.publicName()) return x.toast('Skriv ditt namn först.'); return run(f.querySelector('.primary'), async () => { await afterReview(store.saveReview(T.open.id, r.stars, f.text.value.trim())); x.toast('Tack för ditt betyg!'); }); },
  reject: (f) => run(f.querySelector('.primary'), async () => { await store.rejectTour(T.open.id, f.note.value.trim()); T.pending = null; T.reject = false; go('list', { tab: 'mina', mineAt: 0 }); }),
  stop: (f) => run(f.querySelector('.primary'), async () => { await store.blockTour(T.open.id, f.note.value.trim(), false); T.pending = null; T.reject = false; x.toast('Turen är stoppad.'); go('list', { tab: 'mina', mineAt: 0 }); }),
  block: (f) => run(f.querySelector('.primary'), async () => { await store.blockTour(T.open.id, f.note.value.trim()); T.loadedAt = 0; T.reject = false; x.toast('Turen är stoppad.'); go('list'); }),
};

export function initTours(ctx) {
  x = ctx;
  store.useCloud(x.cloud);
  initGifts({ T, x, store, esc, kr, user, salesOn, back, go, draw, run, openTour });
  const v = $('#view');
  v.addEventListener('click', (e) => { const b = e.target.closest('[data-tur]'); if (b && actions[b.dataset.tur]) actions[b.dataset.tur](b); });
  v.addEventListener('submit', (e) => { const f = e.target.closest('[data-turform]'); if (!f) return; e.preventDefault(); const a = document.activeElement; if (f.contains(a)) a.blur(); forms[f.dataset.turform]?.(f); });
  v.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'tur-q') { T.q = el.value; redrawList(); return; }
    if (el.dataset.turbox === 'rtext' && T.rating) T.rating.text = el.value;
    if (!el.dataset.tf || !E) return;
    change((t, s) => { const path = el.dataset.tf.split('.'); let o = E.page < 0 ? t : s; while (path.length > 1) o = o[path.shift()]; o[path[0]] = el.value; }, false);
  });
  v.addEventListener('change', (e) => {
    const el = e.target, k = el.dataset.turbox;
    if (k === 'consent') T.consent = el.checked;
    if (k === 'agree') T.agree = el.checked;
    if (k === 'feeok') T.feeOk = el.checked;
    if (k === 'name') { localStorage.setItem('own-name', el.value.trim()); const n = $('#own-name-set'); if (n) n.value = el.value.trim(); }
    if (!E) return;
    if (k === 'type') change((t) => { t.types = TYPES.map(([a]) => a).filter((a) => (a === el.value ? el.checked : t.types.includes(a))); }, false);
    if (k === 'price') {
      const p = el.value.trim() === '' && !el.validity.badInput ? 0 : Number(el.value || NaN);
      if (p !== 0 && (!Number.isInteger(p) || p < MIN_PRICE || p > MAX_PRICE)) { x.toast(`Priset ska vara ${MIN_PRICE}–${MAX_PRICE} kr.`); el.value = getMine(E.id).price || ''; return; }
      change((t) => { t.price = p; if (p) t.shared = false; });
    }
    if (k === 'secret') change((t) => { t.secret = el.checked; }, false);
    if (k === 'correct') change((t, s) => { s.ch.correct = Number(el.value); }, false);
  });
  $('#player-stop').addEventListener('click', stopClip);
  // Skärmlåset släpps när appen göms; ta tillbaka det när man kommer tillbaka mitt i en tur.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P && watch != null) navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); });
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
async function waitForFee(id) {
  T.payingFee = id;
  for (const s of [2, 2, 3, 4, 6, 8, 12, 20]) {
    await new Promise((r) => setTimeout(r, s * 1000));
    if (user() && await store.audioFee(id).catch(() => null)) break;
  }
  T.payingFee = ''; T.audioFor = '';
  if (T.screen === 'detail' && T.open?.id === id) draw();
}
// Länken från "Dela": ?tur=id
export function openFromLink() {
  const q = new URLSearchParams(location.search), id = q.get('tur');
  // Tillbaka från Stripe, som skapare eller köpare.
  if (q.get('saljare')) { history.replaceState(null, '', location.pathname); T.tab = 'mina'; T.screen = 'list'; showResa(); return true; }
  if (q.get('present')) { history.replaceState(null, '', location.pathname); T.tab = 'hitta'; showResa(); return giftFromLink(q); }
  const voice = q.get('ljud'); // tillbaka från betalningen av avgiften för egen röst
  if (voice && /^[a-z0-9]{6,20}$/.test(voice)) { history.replaceState(null, '', location.pathname); T.tab = 'mina'; showResa(); openTour(voice); if (q.get('kop') === 'klar') waitForFee(voice); return true; }
  if (id && q.get('kop') === 'klar') waitForBuy(id);
  if (id && /^[a-z0-9]{6,20}$/.test(id)) { history.replaceState(null, '', location.pathname); T.tab = 'hitta'; showResa(); openTour(id); return true; }
  return false;
}
