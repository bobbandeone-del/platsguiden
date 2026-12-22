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
  'interests', 'own-name', 'autoread', 'lang', 'favs', 'own-pois', 'guide-mode', 'guide-only', 'guide-km', 'story-style', 'story-len', 'diary', 'visits', 'quiz-level', 'quiz-theme'];

let fb = null;       // { app, auth, db, a: auth-funktioner, f: firestore-funktioner }
let applying = false; // sant medan kontots data skrivs in i telefonen (då ska inget skickas tillbaka)
let loading = null;
export const account = { user: null, admin: false, ready: false, groups: [], error: '' };
let onChange = () => {};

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
      account.admin = false; account.groups = [];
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

const snapshot = () => Object.fromEntries(SYNC_KEYS.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v != null && v !== ''));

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
      if (k === 'own-pois' || k === 'favs') {
        const merged = known ? v : mergeLists(local[k], v);
        localStorage.setItem(k, merged);
      } else if (known || !local[k]) localStorage.setItem(k, v);
    }
    applying = false;
  }
  localStorage.setItem('sync-uid', uid);
  const adm = await f.getDoc(f.doc(db, 'admins', uid)).catch(() => null);
  account.admin = !!adm?.exists();
  if (!cloud || !known || at > (cloud.at || 0)) await push();
  else localStorage.setItem('sync-at', String(cloud.at || Date.now()));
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
  await f.setDoc(f.doc(db, 'users', account.user.uid), { data: snapshot(), at });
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
export async function review(sub, ok, note = '') {
  const { db, f } = await load();
  if (ok) await f.setDoc(f.doc(db, 'public', sub.id), { ...clean(sub), byName: sub.byName || '', at: Date.now() });
  await f.updateDoc(f.doc(db, 'submissions', sub.id), { status: ok ? 'approved' : 'rejected', note: String(note).slice(0, 300), reviewedAt: Date.now() });
  if (ok) await loadShared();
}
