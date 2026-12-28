// Turer i Firebase (se firebase/firestore.rules).
//   tours/{id}               skaparens egen version, med alla steg. shared = alla med länken kan läsa
//   tours/{id}/media/{m}     bild ({steg}_img) och inspelad röst ({steg}_aud) som data-URL, högst ca 700 kB per dokument, längre ljud i flera delar.
//                            Är config/audio.store på ligger ljudet i Cloudflare R2, och här står bara "r2:{nyckel}" (web/ljud.js)
//   market/{id}              granskad tur: det öppna kortet med betyg
//   purchases/{uid}_{id}    köpt eller fått tur, gifts/{kod} present, receipts/{id} bekräftelse (skrivs bara av servern)
//   market/{id}/content/main stegen, market/{id}/media/{m} bild och ljud, market/{id}/reviews/{uid} recensioner
// Skaparen kan alltså ändra sin tur utan att den publicerade versionen påverkas förrän den har granskats igen.

let cloud = null;
export function useCloud(c) { cloud = c; }
const uid = () => cloud.account.user?.uid || '';
const db = () => cloud.connect();
// Namnet som andra ser. E-postadressen används aldrig, inte ens början av den.
export const publicName = () => (localStorage.getItem('own-name') || cloud.account.user?.name || '').trim().slice(0, 60);

const TOUR_FIELDS = ['title', 'desc', 'types', 'mode', 'secret', 'lang', 'city', 'country', 'steps', 'price', 'shared', 'review', 'thumb', 'updatedAt'];
export const mediaId = (step, kind) => `${step}_${kind}`;
const dataUrl = (b) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(b); });

// Inställningarna i config/. Saknas dokumentet är funktionen avstängd. Hämtas en gång per besök.
const configs = {};
export function config(name) {
  return (configs[name] ||= (async () => { const { db: d, f } = await db(); return (await f.getDoc(f.doc(d, 'config', name))).data() || {}; })().catch((e) => { delete configs[name]; throw e; }));
}
// Ett dokument som andra inte får läsa. Nekas det (reglerna är inte publicerade än) räknas det som att det inte finns.
async function own(...path) {
  const { db: d, f } = await db();
  try { return (await f.getDoc(f.doc(d, ...path))).data() || null; } catch (e) { if (e.code === 'permission-denied') return null; throw e; }
}
// Avgiften för egen inspelad röst (firebase/functions/audio.js) och AI:ns genomgång (firebase/review).
export const audioFee = (id) => own('audiofees', id);
export const tourCheck = (id) => own('tourchecks', id);
export const buyAudio = (tour, consent) => cloud.callServer('buyAudio', { tour, consent });
export const regretAudio = (tour) => cloud.callServer('regretAudio', { tour });
export const checkTour = (tour) => cloud.callServer('checkTour', { tour });
export const clearTour = (tour, updatedAt) => cloud.callServer('clearTour', { tour, updatedAt });
export async function giveAudio(t) {
  const { db: d, f } = await db();
  await f.setDoc(f.doc(d, 'audiofees', t.id), { owner: t.owner, free: true, by: uid(), at: Date.now() });
}
export async function checkSteps(id) {
  const { db: d, f } = await db();
  return Object.fromEntries((await f.getDocs(f.collection(d, 'tourchecks', id, 'steps'))).docs.map((x) => [x.id, x.data()]));
}

// Ett dokument rymmer högst 1 MB. Längre ljud delas: huvuddokumentet säger hur många delar det är, och delarna heter {id}_1, {id}_2 ...
// Stämpeln finns i varje del, så att delar från två olika inspelningar aldrig blandas. Äldre appar läser upp texten i stället.
const PART = 900000;
const HEAD = /^parts:(\d+):(\w+)$/;
async function putMedia(d, f, tour, m) {
  if (m.data && m.id.endsWith('_aud') && (await config('audio')).store === true) {
    const r = await cloud.callAudio('PUT', `/${tour}/${m.id}`, await (await fetch(m.data)).blob());
    m = { id: m.id, data: `r2:${(await r.json()).key}` };
  }
  const ref = (id) => f.doc(d, 'tours', tour, 'media', id);
  const old = await f.getDoc(ref(m.id)), had = Number(HEAD.exec(old.data()?.data || '')?.[1] || 0);
  const n = m.data && m.data.length > PART ? Math.ceil(m.data.length / PART) : 0, stamp = Date.now().toString(36);
  for (let i = 1; i <= n; i++) await f.setDoc(ref(`${m.id}_${i}`), { data: `${stamp}|${m.data.slice((i - 1) * PART, i * PART)}`, at: Date.now() });
  if (m.data) await f.setDoc(ref(m.id), { data: n ? `parts:${n}:${stamp}` : m.data, at: Date.now() });
  else await f.deleteDoc(ref(m.id));
  for (let i = n + 1; i <= had; i++) await f.deleteDoc(ref(`${m.id}_${i}`));
}

// Sparar turen. media: [{ id, data }] som är nya, remove: [id] som ska bort.
export async function saveTour(t, { media = [], remove = [] } = {}) {
  const { db: d, f } = await db();
  const ref = f.doc(d, 'tours', t.id);
  const cur = await f.getDoc(ref);
  const doc = Object.fromEntries(TOUR_FIELDS.map((k) => [k, t[k]]));
  Object.assign(doc, { owner: uid(), ownerName: publicName(), note: cur.exists() ? cur.data().note || '' : '' });
  // Granskarens beslut får inte skrivas över av en telefon med äldre uppgifter.
  if (cur.exists() && (cur.data().review === 'blocked' || !['none', 'pending'].includes(doc.review))) doc.review = cur.data().review;
  await f.setDoc(ref, doc);
  for (const m of [...media, ...remove.map((id) => ({ id }))]) await putMedia(d, f, t.id, m);
  // Det gamla klippet ska inte ligga kvar. Misslyckas det tas det bort nästa gång.
  if ([...media.map((m) => m.id), ...remove].some((id) => id.endsWith('_aud'))) await dropAudio(t.id);
}
export async function myTours() {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, 'tours'), f.where('owner', '==', uid())));
  return s.docs.map((x) => ({ ...x.data(), id: x.id }));
}
const dropAudio = async (id) => { if ((await config('audio')).store !== undefined) await cloud.callAudio('DELETE', `/${id}`).catch((e) => console.warn('Ljud', e)); };
export async function deleteTour(id) {
  const { db: d, f } = await db();
  const m = await f.getDocs(f.collection(d, 'tours', id, 'media'));
  for (const x of m.docs) await f.deleteDoc(x.ref);
  await dropAudio(id);
  if (await tourCheck(id)) await cloud.callServer('forgetCheck', { tour: id });
  const pub = await f.getDoc(f.doc(d, 'market', id));
  if (pub.exists() && pub.data().status === 'live' && pub.data().owner === uid()) await f.updateDoc(pub.ref, { status: 'hidden' });
  await f.deleteDoc(f.doc(d, 'tours', id));
}
export async function getMedia(where, id, mid) {
  const { db: d, f } = await db();
  const one = async (m) => (await f.getDoc(f.doc(d, where, id, 'media', m))).data()?.data ?? null;
  const v = await one(mid), head = HEAD.exec(v || '');
  if (v?.startsWith('r2:')) return dataUrl(await (await cloud.callAudio('GET', `/${where}/${id}/${mid}`)).blob());
  if (!head) return v;
  const parts = await Promise.all(Array.from({ length: Number(head[1]) }, (_, i) => one(`${mid}_${i + 1}`)));
  if (parts.some((p) => !p?.startsWith(`${head[2]}|`))) return null;
  return parts.map((p) => p.slice(head[2].length + 1)).join('');
}

// ---------- Publicerade turer ----------

export async function listMarket() {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, 'market'), f.where('status', '==', 'live'), f.limit(500)));
  return s.docs.map((x) => ({ ...x.data(), id: x.id, src: 'market' }));
}
// Öppna en tur från en länk: först den granskade, annars skaparens delade version.
export async function fetchTour(id) {
  const { db: d, f } = await db();
  const get = async (col) => { try { const s = await f.getDoc(f.doc(d, col, id)); return s.exists() ? { ...s.data(), id, src: col } : null; } catch (e) { if (e.code === 'permission-denied') return null; throw e; } };
  const m = await get('market');
  if (m && m.status === 'live') return m;
  return await get('tours') || m;
}
export async function marketSteps(id) {
  const { db: d, f } = await db();
  const s = await f.getDoc(f.doc(d, 'market', id, 'content', 'main'));
  return s.exists() ? s.data().steps : [];
}
export async function setMarketStatus(id, status) {
  const { db: d, f } = await db();
  await f.updateDoc(f.doc(d, 'market', id), { status });
}
export async function marketStatus(id) {
  const { db: d, f } = await db();
  try { const s = await f.getDoc(f.doc(d, 'market', id)); return s.exists() ? s.data().status : ''; } catch { return 'blocked'; }
}

// ---------- Granskning ----------

export async function pendingTours() {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, 'tours'), f.where('review', '==', 'pending'), f.limit(100)));
  const out = s.docs.map((x) => ({ ...x.data(), id: x.id, src: 'tours' }));
  // Turer som bara delas med länk, men som AI:n har hållit inne.
  const held = await f.getDocs(f.query(f.collection(d, 'tourchecks'), f.where('ok', '==', false), f.limit(100))).then((r) => r.docs, () => []);
  for (const h of held) if (!out.some((t) => t.id === h.id)) {
    const t = (await f.getDoc(f.doc(d, 'tours', h.id))).data();
    if (t?.shared && t.review !== 'blocked' && t.updatedAt === h.data().updatedAt) out.push({ ...t, id: h.id, src: 'tours', held: true });
  }
  return out;
}
// card = det öppna kortet. Avbryts om skaparen har ändrat turen sedan granskaren öppnade den.
export async function approveTour(t, card) {
  const { db: d, f } = await db();
  const src = f.doc(d, 'tours', t.id), dst = f.doc(d, 'market', t.id);
  const same = async (get) => { const s = await get(src); if (!s.exists() || s.data().updatedAt !== t.updatedAt || s.data().review !== 'pending') throw Object.assign(new Error('changed'), { code: 'changed' }); };
  await same(f.getDoc);
  const keep = new Set();
  const media = await f.getDocs(f.collection(d, 'tours', t.id, 'media'));
  for (const m of media.docs) { keep.add(m.id); await f.setDoc(f.doc(d, 'market', t.id, 'media', m.id), m.data()); }
  await f.runTransaction(d, async (tx) => {
    await same((r) => tx.get(r));
    const old = await tx.get(dst);
    const o = old.exists() ? old.data() : {};
    tx.set(dst, { ...card, owner: t.owner, ownerName: t.ownerName || '', status: 'live', at: o.at || Date.now(), updatedAt: Date.now(), ratingSum: o.ratingSum || 0, ratingCount: o.ratingCount || 0 });
    tx.set(f.doc(d, 'market', t.id, 'content', 'main'), { steps: t.steps });
    tx.update(src, { review: 'approved', note: '', reviewedAt: Date.now() });
  });
  const old = await f.getDocs(f.collection(d, 'market', t.id, 'media'));
  for (const m of old.docs) if (!keep.has(m.id)) await f.deleteDoc(m.ref);
}
export async function rejectTour(id, note) {
  const { db: d, f } = await db();
  await f.updateDoc(f.doc(d, 'tours', id), { review: 'rejected', note: String(note).slice(0, 500), reviewedAt: Date.now() });
}
export async function blockTour(id, note, market = true) {
  if (market) await setMarketStatus(id, 'blocked');
  const { db: d, f } = await db();
  await f.updateDoc(f.doc(d, 'tours', id), { review: 'blocked', note: String(note).slice(0, 500), reviewedAt: Date.now() }).catch(() => {}); // skaparen kan ha tagit bort sin version
}

// ---------- Betyg ----------

export async function listReviews(id) {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, 'market', id, 'reviews'), f.orderBy('at', 'desc'), f.limit(50)));
  return s.docs.map((x) => ({ ...x.data(), uid: x.id }));
}
// Recensionen och summan på kortet skrivs i samma transaktion; reglerna kontrollerar att de stämmer.
async function changeReview(id, who, next) {
  const { db: d, f } = await db();
  const card = f.doc(d, 'market', id), ref = f.doc(d, 'market', id, 'reviews', who);
  return f.runTransaction(d, async (tx) => {
    const [c, r] = [await tx.get(card), await tx.get(ref)];
    if (!next && !r.exists()) return null;
    const sum = c.data().ratingSum - (r.exists() ? r.data().stars : 0) + (next ? next.stars : 0);
    const count = c.data().ratingCount - (r.exists() ? 1 : 0) + (next ? 1 : 0);
    if (next) tx.set(ref, next); else tx.delete(ref);
    tx.update(card, { ratingSum: sum, ratingCount: count });
    return { ratingSum: sum, ratingCount: count };
  });
}
export async function saveReview(id, stars, text) {
  const { db: d, f } = await db();
  // Så att betyget hittas när kontot tas bort, även om turen har dolts.
  await f.setDoc(f.doc(d, 'users', uid()), { reviewed: f.arrayUnion(id) }, { merge: true });
  return changeReview(id, uid(), { stars, text: String(text).slice(0, 1000), byName: publicName(), at: Date.now() });
}
export const deleteReview = (id, who = uid()) => changeReview(id, who, null);

// ---------- Köp (servern i firebase/functions) ----------

// Finns inte dokumentet är försäljningen avstängd.
export async function salesConfig() {
  const { db: d, f } = await db();
  const s = await f.getDoc(f.doc(d, 'config', 'sales'));
  return s.exists() ? s.data() : {};
}
export async function getPurchase(id) {
  const { db: d, f } = await db();
  // En läsning av ett köp som inte finns nekas av reglerna, därför en sökning.
  const s = await f.getDocs(f.query(f.collection(d, 'purchases'), f.where('buyer', '==', uid()), f.where('tour', '==', id)));
  return s.docs[0]?.data() || null;
}
export async function myPurchases() {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, 'purchases'), f.where('buyer', '==', uid())));
  return s.docs.map((x) => x.data()).sort((a, b) => b.at - a.at);
}
export async function isSeller() {
  const { db: d, f } = await db();
  return (await f.getDoc(f.doc(d, 'sellers', uid()))).exists();
}
export const buyTour = (tour) => cloud.callServer('buyTour', { tour });
export const unlockTour = (tour, consent) => cloud.callServer('openTour', { tour, consent: !!consent });
export const regretTour = (what) => cloud.callServer('regretTour', what); // { tour } eller { gift }
export const giveTour = (tour, gift) => cloud.callServer('buyTour', { tour, gift });
export const redeemGift = (gift) => cloud.callServer('redeemGift', { gift });
export async function getGift(code) {
  const { db: d, f } = await db();
  try { const s = await f.getDoc(f.doc(d, 'gifts', code)); return s.exists() ? s.data() : null; } catch (e) { if (e.code === 'permission-denied') return null; throw e; }
}
const mineOf = async (name) => {
  const { db: d, f } = await db();
  const s = await f.getDocs(f.query(f.collection(d, name), f.where('buyer', '==', uid())));
  return s.docs.map((x) => ({ ...x.data(), id: x.id })).sort((a, b) => b.at - a.at);
};
// Tom lista om reglerna för presenter inte är publicerade än, så att resten av Mina turer ändå visas.
export const myGifts = () => mineOf('gifts').catch(() => []);
export const myReceipts = () => mineOf('receipts').catch(() => []);
export const connectSeller = (country) => cloud.callServer('connectSeller', { country });
export const sellerEarnings = () => cloud.callServer('sellerEarnings');
