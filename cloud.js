// Konto och delning via Google Firebase.
// Laddas bara när den behövs. Allt annat i appen fungerar utan konto.
//   users/{uid}            dina nycklar, inställningar och egna platser (bara du kan läsa)
//   groups/{kod}           grupper; koden är inbjudan. groups/{kod}/places = gruppens platser
//   submissions/{id}       platser som väntar på granskning
//   public/{id}            granskade platser som alla ser
//   admins/{uid}           granskare (läggs till i Firebase-konsolen)

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const CONFIG = {
  // Webbnyckeln är offentlig klientkonfig (inte en hemlighet). Den är låst till appens webbadress
  // och till Firebase-tjänsterna, och säkerheten sitter i databasens regler (firebase/firestore.rules).
  apiKey: 'AIzaSyDRUTwYG2q8vElpTHCpLyisRjr2CSRdCzc',
  authDomain: 'platsguiden.firebaseapp.com',
  projectId: 'platsguiden',
  storageBucket: 'platsguiden.firebasestorage.app',
  messagingSenderId: '283694506610',
  appId: '1:283694506610:web:fdc887a58f30d386dad8eb',
};

// Det som följer med kontot mellan telefoner.
export const SYNC_KEYS = ['google-key', 'google-voice', 'ai-key', 'tts-provider', 'azure-key', 'azure-region', 'azure-voice',
  'interests', 'own-name', 'autoread', 'lang', 'favs', 'own-pois', 'guide-mode', 'guide-only', 'guide-km', 'story-style', 'story-len', 'diary', 'visits', 'quiz-level', 'quiz-theme', 'voice-reply'];

// API-nycklarna sparas aldrig i klartext i kontot. De krypteras i telefonen med en nyckelkod som bara
// användaren känner till (PBKDF2 + AES-GCM), så inte ens den som driver databasen kan läsa dem.
export const SECRET_KEYS = ['google-key', 'ai-key', 'azure-key'];
const VAULT_KEY = 'vault-key'; // den härledda krypteringsnyckeln, bara i den här telefonen

let fb = null;       // { app, auth, db, a: auth-funktioner, f: firestore-funktioner }
let applying = false; // sant medan kontots data skrivs in i telefonen (då ska inget skickas tillbaka)
let loading = null;
export const account = { user: null, admin: false, ready: false, groups: [], error: '', vault: 'none' }; // vault: none | locked | open
let onChange = () => {};

export { load as connect };
let server = 'https://europe-north1-platsguiden.cloudfunctions.net';
// Anropar en funktion på servern (firebase/functions) som den inloggade. Felets reason är en kort orsak.
export async function callServer(name, data = {}, ms = 30000) {
  const { auth } = await load();
  const token = await auth.currentUser?.getIdToken();
  const r = await fetch(`${server}/${name}`, { method: 'POST', signal: AbortSignal.timeout?.(ms), headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { reason: j.error?.message || '' });
  return j.result;
}
// Betald röst och AI: { on, paid, trial, sell, company, billing } för den inloggade. Finns inte config/premium är det avstängt för alla.
export async function premiumAccess() {
  if (!account.user) return { on: false };
  const { db, f } = await load();
  const c = (await f.getDoc(f.doc(db, 'config', 'premium'))).data() || {};
  if (c.on !== true && c.test !== true) return { on: false };
  const mine = async (col) => (await f.getDoc(f.doc(db, col, account.user.uid))).data() || {};
  const [a, billing] = await Promise.all([mine('access'), mine('billing')]);
  return { sell: c.sell === true && (c.on === true || account.admin), company: c.company || '', billing, on: c.on === true || account.admin || a.paid?.until > Date.now(), paid: a.paid || null, trial: { used: 0, chars: 0, ...a.trial } };
}
async function load() {
  if (fb) return fb;
  if (!loading) loading = (async () => {
    const [appM, a, f] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
    ]);
    const app = appM.initializeApp(CONFIG);
    const auth = a.getAuth(app);
    auth.languageCode = 'sv';
    const db = f.getFirestore(app);
    // Bara för test på utvecklarens dator: kör mot lokala testservrar i stället för den riktiga databasen.
    if (localStorage.getItem('fb-emu') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      a.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      f.connectFirestoreEmulator(db, '127.0.0.1', 8085);
      server = 'http://127.0.0.1:5001/platsguiden/europe-north1';
    }
    fb = { app, auth, db, a, f };
    return fb;
  })();
  try { return await loading; } catch (e) { loading = null; throw e; }
}

// Startas av appen. Laddar bara SDK:n direkt om man har varit inloggad förut.
export async function initCloud(cb) {
  onChange = cb || onChange;
  if (!localStorage.getItem('cloud-uid')) { account.ready = true; return; }
  try { await watch(); } catch { account.ready = true; account.error = 'offline'; onChange(); }
}

async function watch() {
  const { auth, a } = await load();
  if (watch.on) return;
  watch.on = true;
  a.onAuthStateChanged(auth, async (user) => {
    account.user = user ? { uid: user.uid, name: user.displayName || '', email: user.email || '' } : null;
    account.ready = true;
    account.error = '';
    if (user) {
      localStorage.setItem('cloud-uid', user.uid);
      try { await pull(true); } catch (e) { account.error = msg(e); }
      try { await loadShared(); } catch { /* offline */ }
      handlePendingJoin();
    } else {
      localStorage.removeItem('cloud-uid');
      account.admin = false; account.groups = []; account.vault = 'none'; cloudVault = null;
    }
    onChange();
  });
}

function msg(e) {
  const c = e?.code || '';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'Fel e-post eller lösenord.';
  if (c.includes('email-already-in-use')) return 'Det finns redan ett konto med den e-posten. Logga in i stället.';
  if (c.includes('weak-password')) return 'Lösenordet måste ha minst 6 tecken.';
  if (c.includes('invalid-email')) return 'E-postadressen ser inte rätt ut.';
  if (c.includes('network')) return 'Ingen kontakt med nätet. Försök igen.';
  if (c.includes('too-many-requests')) return 'För många försök. Vänta en stund.';
  if (c.includes('permission-denied')) return 'Du har inte behörighet till det.';
  return 'Det gick inte. Försök igen.';
}

export async function signInGoogle() {
  account.error = '';
  try {
    const { auth, a } = await load(); await watch();
    const p = new a.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try { await a.signInWithPopup(auth, p); }
    catch (e) { if (String(e?.code).includes('popup-blocked')) await a.signInWithRedirect(auth, p); else throw e; }
  } catch (e) { account.error = msg(e); onChange(); }
}
export async function signInEmail(email, pass, create) {
  account.error = '';
  try {
    const { auth, a } = await load(); await watch();
    if (create) await a.createUserWithEmailAndPassword(auth, email, pass);
    else await a.signInWithEmailAndPassword(auth, email, pass);
  } catch (e) { account.error = msg(e); onChange(); }
}
export async function resetPassword(email) {
  try { const { auth, a } = await load(); await a.sendPasswordResetEmail(auth, email); return true; }
  catch (e) { account.error = msg(e); onChange(); return false; }
}
export async function signOutCloud() {
  const { auth, a } = await load();
  await a.signOut(auth);
}

// ---------- Synk av nycklar, inställningar och egna platser ----------

const snapshot = () => Object.fromEntries(SYNC_KEYS.filter((k) => !SECRET_KEYS.includes(k)).map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v != null && v !== ''));
const secrets = () => Object.fromEntries(SECRET_KEYS.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v));

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(code, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, 256));
}
const aesKey = (raw) => crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(obj, raw, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(raw), new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, salt, iv: b64(iv), ct: b64(ct) };
}
async function unseal(vault, raw) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, await aesKey(raw), unb64(vault.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
let cloudVault = null; // senast kända krypterade nycklar i kontot

// Användaren väljer (eller skriver in) sin nyckelkod. Finns redan krypterade nycklar måste koden stämma.
export async function setVaultCode(code) {
  if (!account.user || !fb) return false;
  account.error = '';
  if (!code || code.length < 6) { account.error = 'Koden måste ha minst 6 tecken.'; onChange(); return false; }
  const salt = cloudVault?.salt || b64(crypto.getRandomValues(new Uint8Array(16)));
  const raw = await deriveKey(code, unb64(salt));
  if (cloudVault) {
    let data;
    try { data = await unseal(cloudVault, raw); } catch { account.error = 'Fel nyckelkod.'; onChange(); return false; }
    applying = true;
    for (const [k, v] of Object.entries(data || {})) if (SECRET_KEYS.includes(k) && typeof v === 'string' && v) localStorage.setItem(k, v);
    applying = false;
  }
  localStorage.setItem(VAULT_KEY, JSON.stringify({ uid: account.user.uid, salt, raw }));
  account.vault = 'open';
  await push();
  onChange();
  return true;
}
// Glömd kod: de krypterade nycklarna i kontot tas bort. Nycklarna i den här telefonen finns kvar.
export async function resetVault() {
  if (!account.user || !fb) return;
  cloudVault = null;
  localStorage.removeItem(VAULT_KEY);
  account.vault = 'none';
  const { db, f } = fb;
  await f.setDoc(f.doc(db, 'users', account.user.uid), { vault: f.deleteField() }, { merge: true });
  onChange();
}
function vaultKey() {
  try { const v = JSON.parse(localStorage.getItem(VAULT_KEY) || 'null'); return v && v.uid === account.user?.uid ? v : null; } catch { return null; }
}

// Första gången på en telefon slås telefonens och kontots data ihop. Sedan vinner det som ändrades senast.
async function pull(first) {
  const { db, f } = fb;
  const uid = account.user.uid;
  const ref = f.doc(db, 'users', uid);
  const snap = await f.getDoc(ref);
  const cloud = snap.exists() ? snap.data() : null;
  const at = Number(localStorage.getItem('sync-at') || 0);
  const known = localStorage.getItem('sync-uid') === uid;
  if (cloud?.data && (!known || (cloud.at || 0) > at)) {
    const local = snapshot();
    applying = true;
    for (const [k, v] of Object.entries(cloud.data)) {
      if (!SYNC_KEYS.includes(k) || typeof v !== 'string') continue;
      // Äldre konton hade nycklarna i klartext: de tas in i telefonen och sparas sedan bara krypterat.
      if (k === 'own-pois' || k === 'favs') {
        const merged = known ? v : mergeLists(local[k], v);
        localStorage.setItem(k, merged);
      } else if (LOGS.includes(k)) {
        // Besökta platser tas aldrig bort i appen, så de slås alltid ihop. Dagboken bara första gången, annars kommer borttagna anteckningar tillbaka.
        localStorage.setItem(k, known && k === 'diary' ? v : mergeLogs(local[k], v, k === 'visits' ? 100 : 500));
      } else if (known || !local[k]) localStorage.setItem(k, v);
    }
    applying = false;
  }
  cloudVault = cloud?.vault?.ct ? cloud.vault : null;
  const vk = vaultKey();
  if (cloudVault && vk && vk.salt === cloudVault.salt) {
    try {
      const data = await unseal(cloudVault, vk.raw);
      applying = true;
      for (const [k, v] of Object.entries(data || {})) if (SECRET_KEYS.includes(k) && typeof v === 'string' && v && (known || !localStorage.getItem(k))) localStorage.setItem(k, v);
      applying = false;
      account.vault = 'open';
    } catch { localStorage.removeItem(VAULT_KEY); account.vault = 'locked'; }
  } else if (cloudVault) { if (vk) localStorage.removeItem(VAULT_KEY); account.vault = 'locked'; }
  else account.vault = vk ? 'open' : 'none';
  const legacy = cloud?.data && SECRET_KEYS.some((k) => cloud.data[k]);
  localStorage.setItem('sync-uid', uid);
  const adm = await f.getDoc(f.doc(db, 'admins', uid)).catch(() => null);
  account.admin = !!adm?.exists();
  if (!cloud || !known || legacy || at > (cloud.at || 0)) await push();
  else localStorage.setItem('sync-at', String(cloud.at || Date.now()));
}
const LOGS = ['visits', 'diary'];
// Besök på samma ort vid olika tillfällen är olika rader. Nyast först.
function mergeLogs(a, b, max) {
  try {
    const seen = new Set();
    return JSON.stringify([...JSON.parse(a || '[]'), ...JSON.parse(b || '[]')]
      .filter((x) => { const k = x.id || `${x.name}|${x.at}`; return !seen.has(k) && seen.add(k); })
      .sort((x, y) => y.at - x.at).slice(0, max));
  } catch { return b; }
}
function mergeLists(a, b) {
  try {
    const A = JSON.parse(a || '[]'), B = JSON.parse(b || '[]');
    const key = (x) => x.id || x.key || `${x.name}|${x.lat}|${x.lon}`;
    const seen = new Set(A.map(key));
    return JSON.stringify([...A, ...B.filter((x) => !seen.has(key(x)))]);
  } catch { return b; }
}

let pushTimer = 0;
export function scheduleSync() {
  if (!account.user || applying) return;
  localStorage.setItem('sync-at', String(Date.now()));
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => push().catch(() => {}), 1500);
}
async function push() {
  if (!account.user || !fb) return;
  const { db, f } = fb;
  const at = Number(localStorage.getItem('sync-at') || 0) || Date.now();
  const doc = { data: snapshot(), at };
  const fields = ['data', 'at'];
  // Nycklarna skickas bara krypterade, och bara när telefonen har nyckelkoden. Annars lämnas kontots krypterade nycklar orörda.
  const vk = account.vault === 'open' ? vaultKey() : null;
  if (vk) { doc.vault = await seal(secrets(), vk.raw, vk.salt); fields.push('vault'); cloudVault = doc.vault; }
  await f.setDoc(f.doc(db, 'users', account.user.uid), doc, { mergeFields: fields });
  localStorage.setItem('sync-at', String(at));
}

// ---------- Grupper, granskning och delade platser ----------

const shareName = () => localStorage.getItem('own-name') || account.user?.name || (account.user?.email || '').split('@')[0] || 'en vän';
const clean = (p) => ({ name: String(p.name).slice(0, 120), desc: String(p.desc || '').slice(0, 3000), lat: Number(p.lat), lon: Number(p.lon) });
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

export async function loadShared() {
  const { db, f } = await load();
  const out = [];
  const pub = await f.getDocs(f.query(f.collection(db, 'public'), f.limit(2000)));
  pub.forEach((d) => out.push({ ...d.data(), id: `p_${d.id}`, src: 'public' }));
  if (account.user) {
    const gs = await f.getDocs(f.query(f.collection(db, 'groups'), f.where('members', 'array-contains', account.user.uid)));
    account.groups = gs.docs.map((d) => ({ id: d.id, ...d.data() }));
    for (const g of account.groups) {
      const ps = await f.getDocs(f.collection(db, 'groups', g.id, 'places'));
      ps.forEach((d) => out.push({ ...d.data(), id: `g_${g.id}_${d.id}`, pid: d.id, gid: g.id, group: g.name, src: 'group' }));
    }
  }
  localStorage.setItem('shared-pois', JSON.stringify(out));
  onChange();
  return out;
}

export async function createGroup(name) {
  const { db, f } = await load();
  const id = code();
  await f.setDoc(f.doc(db, 'groups', id), { name: String(name).slice(0, 60), owner: account.user.uid, members: [account.user.uid], at: Date.now() });
  await loadShared();
  return id;
}
export const inviteUrl = (id) => `${location.origin}${location.pathname}?grupp=${id}`;
export async function joinGroup(id) {
  const { db, f } = await load();
  const ref = f.doc(db, 'groups', id);
  const g = await f.getDoc(ref);
  if (!g.exists()) throw new Error('Hittade ingen grupp med den inbjudan.');
  if (!g.data().members.includes(account.user.uid)) await f.updateDoc(ref, { members: f.arrayUnion(account.user.uid) });
  await loadShared();
  return g.data().name;
}
export async function leaveGroup(id) {
  const { db, f } = await load();
  await f.updateDoc(f.doc(db, 'groups', id), { members: f.arrayRemove(account.user.uid) });
  await loadShared();
}
export async function shareToGroup(gid, p) {
  const { db, f } = await load();
  await f.addDoc(f.collection(db, 'groups', gid, 'places'), { ...clean(p), by: account.user.uid, byName: shareName(), at: Date.now() });
  await loadShared();
}
export async function removeGroupPlace(gid, pid) {
  const { db, f } = await load();
  await f.deleteDoc(f.doc(db, 'groups', gid, 'places', pid));
  await loadShared();
}
function handlePendingJoin() {
  const id = sessionStorage.getItem('join-group');
  if (!id || !account.user) return;
  sessionStorage.removeItem('join-group');
  joinGroup(id).then((name) => { account.joined = name; onChange(); }).catch((e) => { account.error = e.message || msg(e); onChange(); });
}
export function requestJoin(id) {
  if (!/^[a-z0-9]{6,20}$/.test(id)) return;
  sessionStorage.setItem('join-group', id);
  if (account.user) handlePendingJoin();
  else watch().catch(() => {});
}

export async function submitForReview(p) {
  const { db, f } = await load();
  const r = await f.addDoc(f.collection(db, 'submissions'), { ...clean(p), by: account.user.uid, byName: shareName(), status: 'pending', at: Date.now() });
  return r.id;
}
export async function mySubmissions() {
  const { db, f } = await load();
  const s = await f.getDocs(f.query(f.collection(db, 'submissions'), f.where('by', '==', account.user.uid)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function pendingReviews() {
  const { db, f } = await load();
  const s = await f.getDocs(f.query(f.collection(db, 'submissions'), f.where('status', '==', 'pending'), f.limit(100)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Felrapporter från testare. Vem som helst kan skicka (även utan konto); bara granskare kan läsa.
export async function sendReport(r) {
  const { db, f } = await load();
  const doc = {
    text: String(r.text || '').slice(0, 2000), what: String(r.what || '').slice(0, 200), place: String(r.place || '').slice(0, 200),
    view: String(r.view || '').slice(0, 30), lat: Number(r.lat) || 0, lon: Number(r.lon) || 0,
    by: account.user?.uid || '', byName: account.user ? shareName() : String(r.name || '').slice(0, 60), at: Date.now(), status: 'new',
    app: String(r.app || '').slice(0, 20),
  };
  await f.addDoc(f.collection(db, 'reports'), doc);
}
export async function openReports() {
  const { db, f } = await load();
  const s = await f.getDocs(f.query(f.collection(db, 'reports'), f.where('status', '==', 'new'), f.limit(100)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at);
}
// Granskare får nya rapporter direkt medan appen är öppen (även i bakgrunden).
export async function watchReports(cb) {
  const { db, f } = await load();
  return f.onSnapshot(f.query(f.collection(db, 'reports'), f.where('status', '==', 'new'), f.limit(100)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => y.at - x.at)), () => {});
}
export async function closeReport(id) {
  const { db, f } = await load();
  await f.updateDoc(f.doc(db, 'reports', id), { status: 'done' });
}

export async function review(sub, ok, note = '') {
  const { db, f } = await load();
  if (ok) await f.setDoc(f.doc(db, 'public', sub.id), { ...clean(sub), byName: sub.byName || '', at: Date.now() });
  await f.updateDoc(f.doc(db, 'submissions', sub.id), { status: ok ? 'approved' : 'rejected', note: String(note).slice(0, 300), reviewedAt: Date.now() });
  if (ok) await loadShared();
}
