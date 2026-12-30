// Ladda ner en hel upplevelse och kör den utan internet: texter, frågor, bilder, ljud och karta.
//   IndexedDB 'platsguiden-turer' (samma lager som bilder och ljud i tours.js):
//     off:{src}:{id}   nedladdningen: hela turen med texten på det valda språket, by = kontot som den hör till
//     kar:{src}:{id}   kartan (tour-map.js)
// Vem som får ladda ner avgörs av databasens regler: utan rätt att öppna en betald tur finns inga steg att spara.
// Det som är betalt eller bara för inbjudna hör till kontot. Det visas inte för ett annat konto, och tas bort när kontot inte längre får öppna det.

import { mapQuery, packMap } from './tour-map.js?v=1';

let c = null; // det som tours.js skickar in, se initOffline
const packs = new Map(); // `${src}:${id}` => nedladdningen
let job = null; // { key, text } medan något laddas ner
let failed = null; // { key, text }

const keyOf = (t) => `${t.src}:${t.id}`;
// Kontot är känt även utan nät. cloud-uid tas bort när man loggar ut.
const mine = (p) => !p.by || p.by === localStorage.getItem('cloud-uid');
export const online = () => navigator.onLine !== false;
export const packOf = (t) => { const p = t?.id && packs.get(keyOf(t)); return p && mine(p) ? p : null; };
// Turen som den laddades ner, för den som öppnar den från listan eller en länk
export const byId = (id) => (packOf({ src: 'market', id }) || packOf({ src: 'tours', id }))?.tour || null;
export const all = () => [...packs.values()].filter((p) => p.tour.src !== 'own' && mine(p)).sort((a, b) => b.at - a.at).map((p) => p.tour);
// Samma version av turen är nedladdad: allt som finns ligger i telefonen.
export const has = (t) => { const p = packOf(t); return !!p && p.tour.updatedAt === t.updatedAt; };
export const mapOf = (t) => (packOf(t)?.map ? c.db('readonly', (s) => s.get(`kar:${keyOf(t)}`)).catch(() => null) : Promise.resolve(null));

export let ready = null; // ett löfte medan listan över nedladdningar läses vid starten, sedan null
export async function initOffline(ctx) {
  c = ctx;
  const reading = c.db('readonly', (s) => s.getAll(IDBKeyRange.bound('off:', 'off:\uffff'))).catch(() => []);
  ready = Promise.race([reading, new Promise((ok) => { setTimeout(ok, 3000); })]);
  const list = await reading;
  for (const p of list || []) packs.set(keyOf(p.tour), p);
  ready = null;
  addEventListener('online', () => { check(); c.redraw(); });
  addEventListener('offline', () => c.redraw());
  if (packs.size) c.redraw();
}

// lost = kontot får inte längre öppna den, eller så finns den inte
const drop = async (key, lost = false) => {
  const p = packs.get(key);
  packs.delete(key);
  await c.db('readwrite', (s) => {
    s.delete(`off:${key}`);
    // Bild och ljud till egna turer är originalen och ligger kvar.
    if (p?.tour.src !== 'own') s.delete(IDBKeyRange.bound(`${key}:`, `${key}:\uffff`));
    return s.delete(`kar:${key}`);
  }).catch(() => {});
  if (p) c.forget(p.tour, lost);
};
export const remove = (t) => drop(keyOf(t));
// Servern säger att turen inte finns eller inte får öppnas. Hör den till ett annat konto får den ligga kvar åt det.
export async function gone(id) {
  for (const src of ['market', 'tours']) { const p = packOf({ src, id }); if (p && (!p.by || p.by === c.user()?.uid)) await drop(keyOf(p.tour), true); }
}
// Betalda turer kontrolleras när det finns internet, en gång per start. Nätfel räknas inte.
let checked = '';
export async function check() {
  const uid = c.user()?.uid;
  if (!uid || !online() || checked === uid) return;
  checked = uid;
  for (const p of [...packs.values()]) {
    if (p.by !== uid || p.tour.src !== 'market') continue;
    try { await c.store.marketSteps(p.tour.id); } catch (e) {
      if (e.code === 'permission-denied' && c.user()?.uid === uid) { await drop(keyOf(p.tour), true); c.redraw(); } else if (e.code !== 'permission-denied') checked = '';
    }
  }
}

const late = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
// Språkfilen och kameradelen hämtas annars först när de behövs. De läggs där appens uppdateringar inte rensar dem (sw.js).
async function keepFiles() {
  if (!('caches' in window)) return;
  const urls = [...new Set(performance.getEntriesByType('resource').map((r) => r.name))].filter((u) => u.startsWith(location.origin) && /\/(lang|innehall|vendor)\/[^?]+\.js/.test(u));
  const ca = await caches.open('platsguiden-data-v1');
  for (const u of urls) { if (await ca.match(u)) continue; const r = await fetch(u); if (r.ok) { await ca.delete(u, { ignoreSearch: true }); await ca.put(u, r); } }
}
async function getMap(t) {
  const pts = t.steps.filter(c.placed).map((s) => [s.lat, s.lon]);
  const res = await late(c.x.overpass(mapQuery(pts), 60000, 1), 150000);
  // Servern svarar ibland med ett tomt eller avbrutet svar när den har för mycket att göra.
  if (res.remark && /error|timed out/i.test(res.remark)) throw new Error(res.remark);
  const map = packMap(res);
  if (!map.length) throw new Error('empty map');
  return map;
}
const wantsMap = (t) => !t.secret && t.steps.some(c.placed);

export async function download(raw) {
  if (job) return c.x.toast('En annan nedladdning pågår. Vänta tills den är klar.');
  const key = keyOf(raw);
  if (!online()) { failed = { key, text: 'Du behöver internet för att ladda ner.' }; return c.redraw(); }
  const mineJob = job = { key, text: 'Förbereder…' };
  failed = null; c.redraw();
  const say = (s) => { mineJob.text = s; const el = document.querySelector('#tur-off-now'); if (el) el.textContent = c.x.tr(s); };
  try {
    navigator.storage?.persist?.().catch(() => {}); // så att telefonen inte rensar bort det
    const tour = JSON.parse(JSON.stringify({ ...raw, kept: c.keepText(raw), inspect: false })), now = c.loc(tour);
    const want = c.mediaOf(now), total = want.length + (wantsMap(tour) ? 1 : 0);
    let done = 0, bytes = JSON.stringify(tour).length;
    const next = async () => {
      for (let m = want.shift(); m; m = want.shift()) {
        const k = c.mediaKey(now, ...m);
        let v = await c.db('readonly', (s) => s.get(k));
        if (!v && (raw.src !== 'own' || c.user())) {
          v = await late(c.store.getMedia(raw.src === 'own' ? 'tours' : raw.src, raw.id, c.store.mediaId(...m)), 60000);
          if (v) await c.db('readwrite', (s) => s.put(v, k));
        }
        bytes += Math.round((v?.length || 0) * 0.75);
        say(`Laddar ner ${++done} av ${total}…`);
      }
    };
    await Promise.all([next(), next(), next()]);
    if (tour.steps.some((s) => s.ar?.cam)) await c.preloadAR();
    await keepFiles();
    let map = false;
    if (wantsMap(tour)) {
      say('Hämtar kartan…');
      try { const m = await getMap(tour); await c.db('readwrite', (s) => s.put(m, `kar:${key}`)); map = true; bytes += JSON.stringify(m).length; } catch (e) { if (e?.name === 'QuotaExceededError') throw e; console.warn('Karta', e); }
    }
    const personal = raw.src !== 'own' && (raw.price > 0 || raw.audience === 'invited' || (raw.src === 'market' && raw.status !== 'live'));
    const p = { tour, at: Date.now(), by: personal ? c.user()?.uid || '' : '', lang: now.lang, bytes, map };
    await c.db('readwrite', (s) => s.put(p, `off:${key}`));
    packs.set(key, p);
    if (raw.src !== 'own') await tidy(key, raw.updatedAt);
  } catch (e) {
    console.warn('Ladda ner', e);
    failed = { key, text: e?.name === 'QuotaExceededError' ? 'Telefonen har inte plats för mer. Ta bort en gammal nedladdning först.' : 'Nedladdningen avbröts. Det som hann hämtas finns kvar, så det går fortare nästa gång.' };
  }
  job = null; c.redraw();
}
// Bilder och ljud från en äldre version av turen
async function tidy(key, version) {
  if (c.playing(key)) return;
  const keys = await c.db('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(`${key}:`, `${key}:\uffff`))).catch(() => []);
  const old = keys.filter((k) => !k.startsWith(`${key}:${version || 0}:`));
  if (old.length) await c.db('readwrite', (s) => { for (const k of old) s.delete(k); }).catch(() => {});
}
export async function retryMap(t) {
  const key = keyOf(t), p = packOf(t);
  if (!p || job) return;
  job = { key, text: 'Hämtar kartan…' }; failed = null; c.redraw();
  try { const m = await getMap(p.tour); await c.db('readwrite', (s) => s.put(m, `kar:${key}`)); p.map = true; await c.db('readwrite', (s) => s.put(p, `off:${key}`)); } catch (e) { console.warn('Karta', e); c.x.toast('Kartan gick inte att hämta just nu. Försök igen senare.'); }
  job = null; c.redraw();
}

const size = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))}\u00a0kB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',')}\u00a0MB`);
// Rutan på turens sida. t = turen på det språk som visas, raw = originalet.
export function panel(t, raw) {
  const key = keyOf(raw), p = packOf(raw), busy = job?.key === key, old = p && p.tour.updatedAt !== raw.updatedAt, other = p && !old && p.lang !== t.lang;
  const get = (label) => `<button type="button" class="primary" data-tur="off-get">${label}</button>`;
  const del = '<button type="button" class="link" data-tur="off-del">Ta bort nedladdningen</button>';
  let h;
  if (busy) h = `<p role="status" id="tur-off-now">${job.text}</p><p class="meta">Låt appen vara öppen tills det är klart.</p>`;
  else if (p && !old && !other) h = `<p class="tur-off-ok"><b>Nedladdad. Fungerar utan internet.</b> <span class="meta no-i18n">${size(p.bytes)}</span></p>
    ${wantsMap(p.tour) && !p.map ? '<p class="meta">Kartan gick inte att hämta. Riktning och avstånd till stoppen fungerar ändå.</p><button type="button" class="link" data-tur="off-map">Hämta kartan</button>' : ''}${del}`;
  else if (p) h = `<p>${old ? 'Upplevelsen har ändrats sedan du laddade ner den.' : 'Du har laddat ner upplevelsen på ett annat språk.'}</p>${get(old ? 'Ladda ner igen' : 'Ladda ner på det här språket')}${del}`;
  else h = `<p class="meta">Ladda ner allt innan du ger dig av: ${wantsMap(t) ? 'texter, frågor, bilder, ljud och karta' : 'texter, frågor, bilder och ljud'}.</p>${get('Ladda ner')}`;
  const notes = [];
  if (!busy && c.liveText(raw)) notes.push('Utan internet visas texten på originalets språk.');
  if (!busy && !c.localVoice(t.lang)) notes.push('Telefonen saknar en egen röst för språket. Utan internet får du läsa själv där det inte finns inspelat ljud.');
  if (!busy) notes.push('På en gemensam telefon behövs inget internet. Att spela på var sin telefon kräver internet.');
  return `<div class="card" id="tur-off"><h2>Kör utan internet</h2>${failed?.key === key && !busy ? `<p class="meta err" role="alert">${failed.text}</p>` : ''}${h}${notes.map((n) => `<p class="meta">${n}</p>`).join('')}</div>`;
}
