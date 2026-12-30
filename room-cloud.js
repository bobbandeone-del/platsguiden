// Spelrum: en grupp spelar samma upplevelse på var sin telefon.
//   rooms/{kod}               värd, spelare, roller och hur långt gruppen har kommit. Koden är inbjudan, spelarna behöver inget konto
//   rooms/{kod}/content/main  stegen, så att bara värden behöver ha tillgång till (eller ha köpt) spelet
//   rooms/{kod}/media/{m}     bild och ljud, som i tours
// Rummet slutar gälla efter en vecka. Värden tar bort det när spelet är slut.

import { splitMedia } from './tours-cloud.js?v=11';

let cloud = null;
export function useCloud(c) { cloud = c; }
const DAYS = 7;
export const MAX_PLAYERS = 12;
export const CODE = /^[a-z0-9]{20}$/;
const ref = async (code, ...path) => { const { db, f } = await cloud.connect(); return [f, f.doc(db, 'rooms', code, ...path), db]; };

// media: [{ id, data }]
export async function createRoom(code, room, content, media) {
  await dropMine().catch(() => {});
  const [f, r, d] = await ref(code);
  await f.setDoc(r, { ...room, host: cloud.account.user.uid, phase: 'lobby', i: 0, here: -1, hint: -1, done: {}, cast: {}, mole: '', at: Date.now(), expires: Date.now() + DAYS * 864e5 });
  await f.setDoc(f.doc(d, 'rooms', code, 'content', 'main'), content);
  for (const m of media.flatMap(splitMedia)) await f.setDoc(f.doc(d, 'rooms', code, 'media', m.id), { data: m.data });
}
export async function addMedia(code, m) {
  const [f, , d] = await ref(code);
  for (const p of splitMedia(m)) await f.setDoc(f.doc(d, 'rooms', code, 'media', p.id), { data: p.data });
}
export async function getRoom(code) {
  const [f, r] = await ref(code);
  try { const s = await f.getDoc(r); return s.exists() ? s.data() : null; } catch (e) { if (e.code === 'permission-denied') return null; throw e; }
}
export async function getContent(code) { const [f, r] = await ref(code, 'content', 'main'); return (await f.getDoc(r)).data(); }
// Fältnamn med punkt ändrar bara den delen, t.ex. 'players.abc', så att två telefoner inte skriver över varandra.
export async function patchRoom(code, patch) { const [f, r] = await ref(code); await f.updateDoc(r, patch); }
export async function removePlayer(code, pid, cast) { const [f, r] = await ref(code); await f.updateDoc(r, { [`players.${pid}`]: f.deleteField(), ...(cast ? { cast } : {}) }); }
// on(rummet), eller on(null) när det är borttaget eller har gått ut. Returnerar en funktion som slutar lyssna.
export async function listenRoom(code, on) {
  const [f, r] = await ref(code);
  return f.onSnapshot(r, (s) => on(s.exists() ? s.data() : null), (e) => { if (e.code === 'permission-denied') on(null); });
}
export async function dropRoom(code) {
  const [f, r, d] = await ref(code);
  for (const sub of ['media', 'content']) for (const x of (await f.getDocs(f.collection(d, 'rooms', code, sub))).docs) await f.deleteDoc(x.ref);
  await f.deleteDoc(r);
}
// Värdens gamla rum städas bort när ett nytt skapas.
async function dropMine() {
  const { db, f } = await cloud.connect();
  const s = await f.getDocs(f.query(f.collection(db, 'rooms'), f.where('host', '==', cloud.account.user.uid)));
  for (const x of s.docs) if (x.data().expires < Date.now() || x.data().i >= x.data().steps) await dropRoom(x.id);
}

// ---------- Roller ----------

// Delar ut rollerna. Först de som spelarna har valt själva, sedan resten. Varje roll får minst en spelare och varje spelare minst en roll:
// är de färre än rollerna får någon två, är de fler delar några på samma.
export function assignRoles(roles, players) {
  const pids = Object.keys(players).sort((a, b) => players[a].at - players[b].at);
  const cast = Object.fromEntries(pids.map((p) => [p, []]));
  if (!roles.length || !pids.length) return cast;
  for (const p of pids) if (roles.some((r) => r.id === players[p].want)) cast[p].push(players[p].want);
  const count = (id) => pids.filter((p) => cast[p].includes(id)).length;
  const least = () => pids.reduce((a, p) => (cast[p].length < cast[a].length ? p : a));
  for (const r of roles) if (!count(r.id)) cast[least()].push(r.id);
  for (const p of pids) if (!cast[p].length) cast[p].push(roles.reduce((a, r) => (count(r.id) < count(a.id) ? r : a)).id);
  return cast;
}
// Den som kommer mitt i spelet får rollen som minst antal spelare har, helst från någon som har flera.
export function lateRole(roles, cast) {
  const rank = (id) => { const l = Object.values(cast).filter((a) => a.includes(id)); return l.length * 100 - Math.max(0, ...l.map((a) => a.length)); };
  return roles.length ? [roles.reduce((a, r) => (rank(r.id) < rank(a.id) ? r : a)).id] : [];
}
// Någon går hem: rollerna som ingen annan har går till dem som har minst.
export function handOver(cast, gone) {
  const out = Object.fromEntries(Object.entries(cast).filter(([p]) => p !== gone).map(([p, l]) => [p, [...l]]));
  const pids = Object.keys(out);
  if (pids.length) for (const id of cast[gone] || []) if (!pids.some((p) => out[p].includes(id))) out[pids.reduce((a, p) => (out[p].length < out[a].length ? p : a))].push(id);
  return out;
}
