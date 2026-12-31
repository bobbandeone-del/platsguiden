// Konto och delning via Google Firebase.
// Laddas bara när den behövs. Allt annat i appen fungerar utan konto.
//   users/{uid}            dina nycklar, inställningar och egna platser (bara du kan läsa)
//                          country, countryAt: landet appen används från, ungefär en gång i månaden. Ägaren ser det på adminsidan (firebase/admin)
//                          leftGroups, reviewed och invited: grupper du lämnat, turer du betygsatt och turer du är inbjuden till, så att allt hittas när kontot tas bort
//   groups/{kod}           grupper; koden är inbjudan. groups/{kod}/places = gruppens platser
//   submissions/{id}       platser som har skickats in, med resultatet av granskningen (se firebase/places)
//   public/{id}            platser som alla ser. check säger om uppgifterna är bekräftade
//   rooms/{kod}            gruppspel, se room-cloud.js
//   admins/{uid}           granskare (läggs till i Firebase-konsolen). owner: true = ägaren, som har allt utan köp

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
  'interests', 'own-name', 'autoread', 'lang', 'favs', 'outings', 'own-pois', 'guide-mode', 'guide-only', 'guide-km', 'detour', 'story-style', 'story-len', 'diary', 'visits', 'quiz-level', 'quiz-theme', 'voice-reply'];

// API-nycklarna sparas aldrig i klartext i kontot. De krypteras i telefonen med en nyckelkod som bara
// användaren känner till (PBKDF2 + AES-GCM), så inte ens den som driver databasen kan läsa dem.
export const SECRET_KEYS = ['google-key', 'ai-key', 'azure-key'];
const VAULT_KEY = 'vault-key'; // den härledda krypteringsnyckeln, bara i den här telefonen

let fb = null;       // { app, auth, db, a: auth-funktioner, f: firestore-funktioner }
let applying = false; // sant medan kontots data skrivs in i telefonen (då ska inget skickas tillbaka)
let loading = null;
export const account = { user: null, admin: false, owner: false, ready: false, groups: [], subs: [], error: '', vault: 'none' }; // vault: none | locked | open
let onChange = () => {};
let accountOnly = false; // sant på sidan där man tar bort sitt konto: då hämtas inget från kontot till telefonen
let countryAt = 0;       // när landet senast sparades på kontot
let docSeen = false;     // sant när kontots dokument finns (se push)

// Var egna platser och turer sparas: bara i telefonen, även i kontot, eller i telefonen tills kontot går att nå.
// Under starten är man troligen fortfarande inloggad, fast det inte är bekräftat än.
export const savedIn = () => (account.user ? 'account' : !localStorage.getItem('cloud-uid') ? 'phone' : account.ready ? 'waiting' : 'account');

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
// Röst och AI via servern: { on, owner, paid, trial } för den inloggade. Finns inte config/premium är det avstängt för alla.
export async function premiumAccess() {
  if (!account.user) { account.tester = false; return { on: false }; }
  const { db, f } = await load();
  const c = (await f.getDoc(f.doc(db, 'config', 'premium'))).data() || {};
  if (c.on !== true && c.test !== true) return { on: false };
  const a = (await f.getDoc(f.doc(db, 'access', account.user.uid))).data() || {};
  account.tester = a.test > Date.now(); // betalda upplevelser är öppna, se isTester i firestore.rules
  return { tester: account.tester, owner: account.owner, on: c.on === true || account.admin || a.paid?.until > Date.now(), paid: a.paid || null, trial: { ms: 0, used: 0, spent: 0, ...a.trial } };
}
async function load() {
  if (fb) return fb;
  if (!loading) loading = (async () => {
    const [appM, a, f] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
    ]);
    const app = appM.initializeApp(CONFIG);
    const auth = a.getAuth(app);
    auth.languageCode = document.documentElement.lang || 'sv'; // språket i inloggningsfönstret och i mejlen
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

// För sidan ta-bort-konto.html: bara inloggning, ingen synk.
export async function openAccountOnly(cb) {
  accountOnly = true;
  onChange = cb;
  try { await watch(); } catch { account.ready = true; account.error = 'Ingen kontakt med nätet. Försök igen.'; onChange(); }
}

async function watch() {
  const { auth, a } = await load();
  if (watch.on) return;
  watch.on = true;
  a.onAuthStateChanged(auth, async (user) => {
    account.user = user ? { uid: user.uid, name: user.displayName || '', email: user.email || '', google: user.providerData.some((p) => p.providerId === 'google.com') } : null;
    account.ready = true;
    account.error = '';
    docSeen = false;
    if (user && accountOnly) {
      const { db, f } = fb;
      account.admin = !!(await f.getDoc(f.doc(db, 'admins', user.uid)).catch(() => null))?.exists();
    } else if (user) {
      localStorage.setItem('cloud-uid', user.uid);
      try { await pull(true); } catch (e) { account.error = msg(e); }
      saveCountry(user.uid).catch(() => {}); // inget som någon behöver vänta på
      try { await loadShared(); } catch { /* offline */ }
      handlePendingJoin();
    } else {
      localStorage.removeItem('cloud-uid');
      account.admin = false; account.owner = false; account.groups = []; account.subs = []; account.vault = 'none'; cloudVault = null;
    }
    onChange();
  });
}

function msg(e) {
  const c = e?.code || '';
  if (c.includes('popup-closed') || c.includes('cancelled-popup')) return '';
  if (c.includes('user-mismatch')) return 'Du valde ett annat konto än det du är inloggad med.';
  if (c.includes('requires-recent-login') || c.includes('popup-blocked')) return 'Logga ut, logga in igen och försök sedan en gång till.';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'Fel e-post eller lösenord.';
  if (c.includes('email-already-in-use')) return 'Det finns redan ett konto med den e-posten. Logga in i stället.';
  if (c.includes('weak-password')) return 'Lösenordet måste ha minst 6 tecken.';
  if (c.includes('invalid-email')) return 'E-postadressen ser inte rätt ut.';
  if (c.includes('network')) return 'Ingen kontakt med nätet. Försök igen.';
  if (c.includes('too-many-requests')) return 'För många försök. Vänta en stund.';
  if (c.includes('permission-denied')) return 'Du har inte behörighet till det.';
  return 'Det gick inte. Försök igen.';
}

// stay: byt aldrig sida om fönstret stoppas, för då försvinner det man håller på med (login.js).
export async function signInGoogle(stay = false) {
  account.error = '';
  try {
    const { auth, a } = await load(); await watch();
    const p = new a.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try { await a.signInWithPopup(auth, p); }
    catch (e) { if (!stay && String(e?.code).includes('popup-blocked')) await a.signInWithRedirect(auth, p); else throw e; }
  } catch (e) { account.error = stay && String(e?.code).includes('popup-blocked') ? 'Webbläsaren stoppade inloggningsfönstret. Tillåt popup-fönster och försök igen.' : msg(e); onChange(); }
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
  docSeen = !!cloud; countryAt = cloud?.countryAt || 0;
  const at = Number(localStorage.getItem('sync-at') || 0);
  const known = localStorage.getItem('sync-uid') === uid, langUnsent = !!localStorage.getItem(LANG_UNSENT), unsent = langUnsent || Object.values(UNSENT).some((x) => localStorage.getItem(x));
  if (cloud?.data && (!known || (cloud.at || 0) > at)) {
    const local = snapshot();
    applying = true;
    for (const [k, v] of Object.entries(cloud.data)) {
      if (!SYNC_KEYS.includes(k) || typeof v !== 'string') continue;
      if (k === 'lang' && langUnsent && local.lang) continue; // valt här men inte sparat i kontot än: det valet gäller
      // Äldre konton hade nycklarna i klartext: de tas in i telefonen och sparas sedan bara krypterat.
      if (k === 'own-pois' || k === 'favs' || k === 'outings') {
        const merged = known && !(UNSENT[k] && localStorage.getItem(UNSENT[k])) ? v : mergeLists(local[k], v);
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
  account.owner = adm?.data()?.owner === true;
  if (unsent) localStorage.setItem('sync-at', String(Date.now()));
  if (!cloud || !known || legacy || unsent || at > (cloud.at || 0)) { await push(); Object.values(UNSENT).forEach((x) => localStorage.removeItem(x)); }
  else localStorage.setItem('sync-at', String(cloud.at || Date.now()));
}
// Landet på kontot, så att vi ser var Storiway används. storiway.com (web/worker.js) svarar med landet utifrån IP-adressen.
// Bara för inloggade, och bara landet sparas. Se integritet.html.
const COUNTRY_DAYS = 30;
async function saveCountry(uid) {
  if (!docSeen || Date.now() - countryAt < COUNTRY_DAYS * 86400000) return;
  const { land } = await (await fetch(localStorage.getItem('fb-emu') ? 'http://127.0.0.1:5001/land' : 'https://storiway.com/land', { credentials: 'omit', referrerPolicy: 'no-referrer' })).json();
  if (!/^[A-Z]{2}$/.test(land || '') || account.user?.uid !== uid) return;
  await fb.f.updateDoc(fb.f.doc(fb.db, 'users', uid), { country: land, countryAt: Date.now() }); // updateDoc: ett borttaget konto skapas inte på nytt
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

const UNSENT = { 'own-pois': 'own-unsent', outings: 'outings-unsent' }; // listor som har ändrats innan kontot svarade
const LANG_UNSENT = 'lang-unsent'; // språket är valt men inte sparat i kontot än. Appen laddas om direkt efter valet, innan det hinner skickas.
let pushTimer = 0;
// key = det som ändrades. Egna platser och sparade utflykter som ändras innan kontot har svarat läggs i kontot vid nästa kontakt (se pull).
export function scheduleSync(key) {
  if (applying) return;
  if (key === 'lang' && !accountOnly) localStorage.setItem(LANG_UNSENT, '1');
  if (!account.user) { if (UNSENT[key] && !accountOnly) localStorage.setItem(UNSENT[key], '1'); return; }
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
  const ref = f.doc(db, 'users', account.user.uid);
  if (docSeen) {
    // Fanns dokumentet förut men inte nu har kontot tagits bort på en annan enhet. Då ska det inte skapas på nytt.
    try { await f.updateDoc(ref, doc); } catch (e) { if (e.code === 'not-found') return signOutCloud(); throw e; }
  } else { await f.setDoc(ref, doc, { mergeFields: fields }); docSeen = true; }
  if (localStorage.getItem('lang') === (doc.data.lang ?? null)) localStorage.removeItem(LANG_UNSENT);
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
  if (account.user) account.subs = await mySubmissions();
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
  await f.setDoc(f.doc(db, 'users', account.user.uid), { leftGroups: f.arrayUnion(id) }, { merge: true });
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

// Platser för alla. Servern granskar dem direkt (firebase/places); det den inte kan avgöra hamnar i granskarens kö.
// E-postadressen används aldrig som namn här, inte ens början av den.
export async function submitPlace(p) {
  const { db, f } = await load();
  const byName = (localStorage.getItem('own-name') || account.user.name || '').trim().slice(0, 60);
  const r = await f.addDoc(f.collection(db, 'submissions'), { ...clean(p), how: String(p.how || '').slice(0, 500), by: account.user.uid, byName, status: 'pending', at: Date.now() });
  return r.id;
}
// Hör av sig när den automatiska granskningen är klar. Ger upp efter en stund om servern inte svarar.
export async function watchSubmission(id, cb) {
  const { db, f } = await load();
  let stop = () => {};
  const timer = setTimeout(() => stop(), 180000);
  stop = f.onSnapshot(f.doc(db, 'submissions', id), async (s) => {
    const d = s.data();
    if (d && d.status === 'pending' && !d.auto) return;
    clearTimeout(timer); stop();
    if (d) { await loadShared().catch(() => {}); cb({ id, ...d }); }
  }, () => clearTimeout(timer));
}
export async function withdrawPlace(id) {
  const { db, f } = await load();
  // Reglerna behöver inskicket för att veta vem som får ta bort den publika platsen, så den tas bort först.
  await f.deleteDoc(f.doc(db, 'public', id));
  await f.deleteDoc(f.doc(db, 'submissions', id));
  await loadShared();
}
async function mySubmissions() {
  const { db, f } = fb;
  const s = await f.getDocs(f.query(f.collection(db, 'submissions'), f.where('by', '==', account.user.uid)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Granskarens kö: det som väntar på beslut och det som syns men inte är bekräftat. Äldst först.
export async function placeQueue() {
  const { db, f } = await load();
  const find = async (field, value) => (await f.getDocs(f.query(f.collection(db, 'submissions'), f.where(field, '==', value), f.limit(100)))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const [wait, facts] = await Promise.all([find('status', 'pending'), find('todo', 'facts')]);
  return [...wait, ...facts].sort((a, b) => a.at - b.at);
}
// act: release (visa för alla) | reject (avslå eller ta bort) | confirm (note = källan) | leave (går inte att bekräfta)
export async function decidePlace(sub, act, note = '') {
  const { db, f } = await load();
  const ref = f.doc(db, 'submissions', sub.id), pub = f.doc(db, 'public', sub.id), at = Date.now(), b = f.writeBatch(db);
  const text = String(note).trim().slice(0, 300);
  if (act === 'release') {
    const mark = { check: sub.check || 'none', checkedBy: sub.checkedBy || '', sources: sub.sources || [] };
    b.set(pub, { ...clean(sub), byName: sub.byName || '', at, ...mark });
    b.update(ref, { status: 'approved', todo: mark.check === 'source' ? '' : 'facts', reviewedAt: at });
  } else if (act === 'reject') {
    b.delete(pub);
    b.update(ref, { status: 'rejected', todo: '', note: text, reviewedAt: at });
  } else if (act === 'confirm') {
    const mark = { check: 'source', checkedBy: 'person', sources: [{ name: '', title: text.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80), url: /^https?:\/\/\S+$/.test(text) ? text : '' }] };
    b.update(pub, mark);
    b.update(ref, { ...mark, todo: '', reviewedAt: at });
  } else b.update(ref, { todo: '', reviewedAt: at });
  await b.commit();
  await loadShared();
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

// ---------- Ta bort kontot ----------

// Firebase tar bara bort ett konto om man nyss har loggat in. Kontrolleras innan något raderas.
async function confirmIdentity(pass) {
  const { auth, a } = fb;
  const u = auth.currentUser;
  if (!account.user.google) await a.reauthenticateWithCredential(u, a.EmailAuthProvider.credential(u.email, pass));
  else if (Date.now() - Date.parse(u.metadata.lastSignInTime) > 120000) {
    const p = new a.GoogleAuthProvider();
    p.setCustomParameters({ login_hint: u.email || '' });
    await a.reauthenticateWithPopup(u, p);
  }
  const t = await u.getIdTokenResult(true);
  if (Date.parse(t.issuedAtTime) - Date.parse(t.authTime) > 200000) throw Object.assign(new Error('login'), { code: 'auth/requires-recent-login' });
}
// Raderar allt som hör till kontot i databasen. Går att köra igen om det avbryts: users-dokumentet tas bort sist.
async function eraseData() {
  const { db, f } = fb;
  const uid = account.user.uid;
  const mine = async (col, field) => (await f.getDocs(f.query(f.collection(db, ...col), f.where(field, '==', uid)))).docs;
  const drop = (docs) => Promise.all(docs.map((d) => f.deleteDoc(d.ref)));
  const all = async (...path) => (await f.getDocs(f.collection(db, ...path))).docs;
  const me = f.doc(db, 'users', uid);
  const meta = (await f.getDoc(me)).data() || {};

  // Grupper: egna platser tas bort. En grupp med andra medlemmar lämnas över till en av dem, annars tas den bort.
  const member = (await f.getDocs(f.query(f.collection(db, 'groups'), f.where('members', 'array-contains', uid)))).docs;
  for (const id of new Set([...member, ...await mine(['groups'], 'owner')].map((d) => d.id).concat(meta.leftGroups || []))) {
    const ref = f.doc(db, 'groups', id);
    const g = (await f.getDoc(ref)).data();
    if (!g) continue;
    // Bara medlemmar når platserna, så i en grupp man har lämnat går man med en kort stund.
    if (!g.members.includes(uid)) await f.updateDoc(ref, { members: f.arrayUnion(uid) });
    const others = g.members.filter((m) => m !== uid);
    if (g.owner === uid && !others.length) { await drop(await all('groups', id, 'places')); await f.deleteDoc(ref); continue; }
    await drop(await mine(['groups', id, 'places'], 'by'));
    await f.updateDoc(ref, { ...(g.owner === uid ? { owner: others[0] } : {}), members: f.arrayRemove(uid) });
  }

  // Platser skickade för granskning, även de som har godkänts och syns för alla. Sedan felrapporter.
  for (const s of await mine(['submissions'], 'by')) { await f.deleteDoc(f.doc(db, 'public', s.id)); await f.deleteDoc(s.ref); }
  await drop(await mine(['reports'], 'by'));

  // Betyg på andras turer. Summan på turens kort ändras i samma steg (kontrolleras av reglerna).
  const live = (await f.getDocs(f.query(f.collection(db, 'market'), f.where('status', '==', 'live')))).docs.map((d) => d.id);
  await Promise.all([...new Set([...live, ...(meta.reviewed || [])])].map(async (id) => {
    const ref = f.doc(db, 'market', id, 'reviews', uid);
    const r = await f.getDoc(ref);
    if (!r.exists()) return;
    const b = f.writeBatch(db);
    b.delete(ref);
    b.update(f.doc(db, 'market', id), { ratingSum: f.increment(-r.data().stars), ratingCount: f.increment(-1) });
    await b.commit();
  }));

  // Egna turer: den publicerade versionen med andras betyg på den, och skaparens egen version.
  for (const t of await mine(['market'], 'owner')) {
    if (t.data().status !== 'deleted') await f.updateDoc(t.ref, { status: 'deleted' });
    for (const sub of ['reviews', 'media', 'content']) await drop(await all('market', t.id, sub));
    await f.deleteDoc(t.ref);
  }
  await f.deleteDoc(f.doc(db, 'creators', uid)).catch((e) => { if (e.code !== 'permission-denied') throw e; }); // den öppna kreatörssidan
  // Ansökan om verifiering, koden och märket
  for (const p of [['verify', uid, 'secret', 'code'], ['verify', uid], ['verified', uid]]) await f.deleteDoc(f.doc(db, ...p)).catch((e) => { if (e.code !== 'permission-denied') throw e; });
  // Spelrum man är värd för
  for (const r of await mine(['rooms'], 'host')) { for (const sub of ['media', 'content']) await drop(await all('rooms', r.id, sub)); await f.deleteDoc(r.ref); }
  for (const t of await mine(['tours'], 'owner')) { for (const sub of ['guests', 'invites', 'media']) await drop(await all('tours', t.id, sub)); await f.deleteDoc(t.ref); }

  // Andras turer som man är inbjuden till: inbjudan, där namnet står, och platsen som gäst.
  for (const id of meta.invited || []) {
    const guest = f.doc(db, 'tours', id, 'guests', uid);
    const g = await f.getDoc(guest);
    if (!g.exists()) continue;
    const b = f.writeBatch(db);
    b.delete(guest); b.delete(f.doc(db, 'tours', id, 'invites', g.data().code));
    await b.commit();
  }

  // Quizrum man har startat (games-quiz.js), med allas svar. Nekas frågan är reglerna för quizrum inte publicerade, och då finns inga.
  const rooms = await mine(['quizrooms'], 'host').catch((e) => { if (e.code === 'permission-denied') return []; throw e; });
  for (const r of rooms) { await drop(await all('quizrooms', r.id, 'secret')); await f.deleteDoc(r.ref); }

  // Har kontot haft fri tillgång som testare ligger det på servern. Nekas frågan är reglerna för det inte publicerade, och då finns inget.
  const access = await f.getDoc(f.doc(db, 'access', uid)).catch((e) => { if (e.code === 'permission-denied') return null; throw e; });
  if (access?.exists()) await callServer('forgetAccess');

  await f.deleteDoc(me);
}
// Sant om kontot är borta. Annars står orsaken i account.error, och inloggningen finns kvar så att man kan försöka igen.
export async function deleteAccount(pass = '') {
  account.error = '';
  const { auth, a } = fb;
  try {
    await confirmIdentity(pass);
    await eraseData();
    await a.deleteUser(auth.currentUser);
  } catch (e) { console.warn('Ta bort konto', e); account.error = msg(e); return false; }
  for (const k of ['cloud-uid', 'sync-uid', 'sync-at', 'shared-pois', VAULT_KEY]) localStorage.removeItem(k);
  return true;
}
