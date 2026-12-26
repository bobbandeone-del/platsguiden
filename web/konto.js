// Kreatörens konto: turer, status, betyg och (när försäljningen är på) intäkter. Turerna ändras i appen.
import { L } from './lang.js';
import { CONFIG, APP } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const main = document.getElementById('main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n, d = 0) => new Intl.NumberFormat(L('sv-SE', 'en-GB'), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const money = (ore) => L(`${num(ore / 100)}\u00a0kr`, `SEK\u00a0${num(ore / 100)}`);
document.title = L('Ditt konto på Storiway', 'Your Storiway account');

const demo = location.hash === '#exempel';
let fb = null, create = false, server = 'https://europe-north1-platsguiden.cloudfunctions.net';

async function connect() {
  const [appM, a, f] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${SDK}/firebase-${m}.js`)));
  const app = appM.initializeApp(CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  auth.languageCode = L('sv', 'en');
  // Bara för test på utvecklarens dator, precis som i cloud.js.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('fb-emu')) {
    a.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    f.connectFirestoreEmulator(db, '127.0.0.1', 8085);
    server = 'http://127.0.0.1:5001/platsguiden/europe-north1';
  }
  fb = { auth, db, a, f };
}

function errText(e) {
  const c = e?.code || '';
  if (/popup-closed|cancelled-popup/.test(c)) return '';
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return L('Fel e-post eller lösenord.', 'Wrong email or password.');
  if (c.includes('email-already-in-use')) return L('Det finns redan ett konto med den e-posten. Logga in i stället.', 'There is already an account with that email. Log in instead.');
  if (c.includes('weak-password')) return L('Lösenordet måste ha minst 6 tecken.', 'The password must be at least 6 characters.');
  if (c.includes('invalid-email')) return L('E-postadressen ser inte rätt ut.', 'That email address does not look right.');
  if (c.includes('popup-blocked')) return L('Webbläsaren stoppade inloggningsfönstret. Tillåt popup-fönster och försök igen.', 'Your browser blocked the login window. Allow pop-ups and try again.');
  if (c.includes('too-many-requests')) return L('För många försök. Vänta en stund.', 'Too many attempts. Wait a while.');
  if (c.includes('network')) return L('Ingen kontakt med nätet. Försök igen.', 'No connection. Try again.');
  return L('Det gick inte. Försök igen.', 'That did not work. Try again.');
}

// ---------- Inloggning ----------

function viewLogin() {
  const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4.1H24v7.6h12.100c-.2 2-1.600 4.900-4.500 6.900l6.900 5.400C42.700 36.500 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-6.900-5.400c-1.900 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.400-9.100l-7.100 5.500C8.100 41.100 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.600 28.400c-.5-1.300-.7-2.800-.7-4.400s.3-3 .7-4.400l-7.200-5.500A22 22 0 0 0 2 24c0 3.600.900 6.900 2.400 9.900z"/><path fill="#EA4335" d="M24 10.500c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.200 29.900 2 24 2 15.400 2 8.100 6.900 4.400 14.100l7.200 5.500C13.300 14.300 18.200 10.500 24 10.500z"/></svg>';
  main.innerHTML = `<div class="login">
    <div><h1>${L('Ditt konto som kreatör', 'Your creator account')}</h1>
      <p class="lead">${L('Se dina turer, vad de har fått för betyg och hur det går med granskningen. Det är samma konto som i appen.', 'See your tours, their ratings and how the review is going. It is the same account as in the app.')}</p>
      <a class="txtbtn" href="#exempel">${L('Visa ett exempel på hur det ser ut', 'Show an example of how it looks')}</a></div>
    <div class="box">
      <button class="btn google" id="google" type="button" style="width:100%">${G}${L('Fortsätt med Google', 'Continue with Google')}</button>
      <div class="or">${L('eller', 'or')}</div>
      <form id="login">
        <label>${L('E-post', 'Email')}<input name="email" type="email" required autocomplete="email"></label>
        <label>${L('Lösenord', 'Password')}<input name="pass" type="password" required minlength="6" autocomplete="${create ? 'new-password' : 'current-password'}"></label>
        <button class="btn dark">${create ? L('Skapa konto', 'Create account') : L('Logga in', 'Log in')}</button>
      </form>
      <p class="msg err" id="err" role="alert" hidden></p>
      <div class="row"><button class="txtbtn" id="swap" type="button">${create ? L('Jag har redan ett konto', 'I already have an account') : L('Skapa nytt konto', 'Create a new account')}</button>
        ${create ? '' : `<button class="txtbtn" id="forgot" type="button">${L('Glömt lösenordet?', 'Forgot your password?')}</button>`}</div>
    </div></div>`;
  const form = document.getElementById('login'), err = document.getElementById('err');
  const say = (t, bad = true) => { err.hidden = !t; err.textContent = t; err.className = bad ? 'msg err' : 'msg'; };
  const run = async (fn) => {
    const all = main.querySelectorAll('button'); all.forEach((b) => { b.disabled = true; }); say('');
    try { if (!fb) await connect().then(listen); await fn(); } catch (e) { say(errText(fb ? e : { code: 'network' })); }
    all.forEach((b) => { b.disabled = false; });
  };
  document.getElementById('google').onclick = () => run(() => { const p = new fb.a.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return fb.a.signInWithPopup(fb.auth, p); });
  form.onsubmit = (e) => { e.preventDefault(); const { email, pass } = Object.fromEntries(new FormData(form)); run(() => fb.a[create ? 'createUserWithEmailAndPassword' : 'signInWithEmailAndPassword'](fb.auth, email, pass)); };
  document.getElementById('swap').onclick = () => { create = !create; const v = form.email.value; viewLogin(); document.getElementById('login').email.value = v; };
  const forgot = document.getElementById('forgot');
  if (forgot) forgot.onclick = () => {
    if (!form.email.reportValidity()) return;
    run(async () => { await fb.a.sendPasswordResetEmail(fb.auth, form.email.value); say(L('Vi har skickat en länk för att byta lösenord, om det finns ett konto med den adressen.', 'If there is an account with that address, we have sent a link to change the password.'), false); });
  };
}

// ---------- Kontot ----------

async function loadAccount(user) {
  const { db, f } = fb;
  const get = async (...p) => { try { const s = await f.getDoc(f.doc(db, ...p)); return s.exists() ? s.data() : null; } catch (e) { if (e.code === 'permission-denied') return null; throw e; } };
  const [me, admin, cfg, own] = await Promise.all([get('users', user.uid), get('admins', user.uid), get('config', 'sales'),
    f.getDocs(f.query(f.collection(db, 'tours'), f.where('owner', '==', user.uid)))]);
  const tours = await Promise.all(own.docs.map(async (d) => {
    const pub = await get('market', d.id);
    const reviews = pub?.ratingCount ? (await f.getDocs(f.query(f.collection(db, 'market', d.id, 'reviews'), f.orderBy('at', 'desc'), f.limit(5)))).docs.map((r) => r.data()) : [];
    return { ...d.data(), id: d.id, pub, reviews };
  }));
  const open = cfg?.on === true || (cfg?.test === true && !!admin);
  let sales = null;
  if (open) {
    try {
      const r = await fetch(`${server}/sellerEarnings`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await user.getIdToken()}` }, body: '{"data":{}}' });
      sales = (await r.json()).result || null;
    } catch { /* visas som att intäkterna inte gick att hämta */ }
  }
  return { name: me?.data?.['own-name'] || user.displayName || '', email: user.email || '', tours: tours.sort((a, b) => b.updatedAt - a.updatedAt), open, sales };
}

// Skaparens version (t.review) och den publicerade (t.pub.status) kan skilja sig åt.
function state(t) {
  if (t.review === 'blocked' || t.pub?.status === 'blocked') return ['bad', L('Stoppad', 'Blocked')];
  const live = t.pub?.status === 'live';
  if (t.review === 'pending') return ['pending', live ? L('Ny version granskas', 'New version in review') : L('Granskas', 'In review')];
  if (t.review === 'rejected') return ['bad', live ? L('Ny version behöver ändras', 'New version needs changes') : L('Behöver ändras', 'Needs changes')];
  if (live) return ['live', L('Publicerad', 'Published')];
  if (t.pub?.status === 'hidden') return ['', L('Dold', 'Hidden')];
  return ['', L('Utkast', 'Draft')];
}
const stars = (sum, n) => (n ? `${num(sum / n, 1)} ★` : '–');

function viewAccount(d) {
  const live = d.tours.filter((t) => t.pub?.status === 'live');
  const sum = d.tours.reduce((a, t) => a + (t.pub?.ratingSum || 0), 0), count = d.tours.reduce((a, t) => a + (t.pub?.ratingCount || 0), 0);
  const reviews = d.tours.flatMap((t) => t.reviews.map((r) => ({ ...r, tour: t.title }))).filter((r) => r.text).sort((a, b) => b.at - a.at).slice(0, 5);
  const earn = !d.open ? `<strong class="txt">${L('Försäljningen har inte öppnat än', 'Sales have not opened yet')}</strong>${L('När den gör det ser du dina intäkter här. Publicera och samla betyg så länge.', 'When they do, your earnings show up here. Publish and collect ratings in the meantime.')}`
    : !d.sales ? `<strong class="txt">${L('Kunde inte hämta intäkterna', 'Could not load your earnings')}</strong>${L('Ladda om sidan om en stund.', 'Reload the page in a while.')}`
    : `<strong>${money(d.sales.waiting + d.sales.paid)}</strong>${L(`intjänat på ${num(d.sales.sold)} sålda. ${money(d.sales.waiting)} väntar på utbetalning, ${money(d.sales.paid)} är utbetalt.`, `earned from ${num(d.sales.sold)} sales. ${money(d.sales.waiting)} awaiting payout, ${money(d.sales.paid)} paid out.`)}
       ${d.sales.ready || demo ? '' : `<br><a class="btn dark" style="margin-top:16px" href="${APP}?saljare=1">${L('Koppla bankkonto', 'Connect bank account')}</a>`}`;
  const item = (t) => {
    const [cls, label] = state(t), n = t.steps?.length || 0, sold = d.sales?.tours?.[t.id];
    const facts = [t.city, L(`${n} stopp`, `${n} ${n === 1 ? 'stop' : 'stops'}`), t.price ? `${t.price} kr` : L('gratis', 'free'),
      t.pub?.ratingCount ? `${stars(t.pub.ratingSum, t.pub.ratingCount)} (${t.pub.ratingCount})` : '', sold ? L(`${sold.sold} sålda ger dig ${money(sold.creator)}`, `${sold.sold} sold earns you ${money(sold.creator)}`) : ''].filter(Boolean);
    return `<div class="item"><div><h3>${esc(t.title) || L('Tur utan namn', 'Untitled tour')}</h3><p><span class="state ${cls}">${label}</span>${esc(facts.join(', '))}</p></div>
      ${demo ? '' : `<a class="txtbtn" href="${APP}?tur=${encodeURIComponent(t.id)}">${L('Öppna i appen', 'Open in the app')}</a>`}
      ${t.note && ['rejected', 'blocked'].includes(t.review) ? `<p class="note">${L('Från granskaren:', 'From the reviewer:')} ${esc(t.note)}</p>` : ''}</div>`;
  };
  const how = L('Öppna appen, logga in med samma konto och tryck på + högst upp.', 'Open the app, log in with the same account and tap + at the top.');
  main.innerHTML = `<div class="row"><h1>${d.name ? L(`Hej ${esc(d.name)}`, `Hi ${esc(d.name)}`) : L('Ditt konto', 'Your account')}</h1>
      ${demo ? `<a class="txtbtn" href="#">${L('Tillbaka till inloggningen', 'Back to login')}</a>` : `<button class="txtbtn" id="out" type="button">${L('Logga ut', 'Log out')}</button>`}</div>
    <p class="small">${esc(d.email)}</p>
    <div class="stats"><div>${earn}</div>
      <div><strong>${live.length}</strong>${L(live.length === 1 ? 'publicerad tur' : 'publicerade turer', live.length === 1 ? 'published tour' : 'published tours')}</div>
      <div><strong>${stars(sum, count)}</strong>${L(`${count} betyg`, `${count} ${count === 1 ? 'rating' : 'ratings'}`)}</div></div>
    <div class="row"><h2>${L('Dina turer', 'Your tours')}</h2>${d.tours.length ? `<a class="btn dark" href="${APP}">${L('Skapa en till i appen', 'Create another in the app')}</a>` : ''}</div>
    <div class="list">${d.tours.length ? d.tours.map(item).join('') : `<div class="empty"><h3>${L('Här hamnar din första tur', 'Your first tour will show up here')}</h3><p>${how}</p><a class="btn" href="${APP}">${L('Öppna appen', 'Open the app')}</a></div>`}</div>
    ${reviews.length ? `<h2 class="sub">${L('Senaste omdömena', 'Latest reviews')}</h2><div class="list">${reviews.map((r) => `<div class="item"><div><h3>${'★'.repeat(Math.max(0, Math.min(5, r.stars | 0)))} ${esc(r.byName)}</h3><p>${esc(r.text)}</p><p class="small">${esc(r.tour)}</p></div></div>`).join('')}</div>` : ''}`;
  const out = document.getElementById('out');
  if (out) out.onclick = () => fb.a.signOut(fb.auth);
}

const wait = () => { main.innerHTML = `<p class="lead" role="status">${L('Hämtar ditt konto…', 'Loading your account…')}</p>`; };
function listen() {
  fb.a.onAuthStateChanged(fb.auth, async (user) => {
    try { if (user) localStorage.setItem('web-in', '1'); else localStorage.removeItem('web-in'); } catch { /* lagringen är avstängd */ }
    if (!user) { if (!document.getElementById('login')) viewLogin(); return; }
    wait();
    try {
      const d = await loadAccount(user);
      if (fb.auth.currentUser?.uid === user.uid) viewAccount(d);
    } catch {
      main.innerHTML = `<h1>${L('Kontot gick inte att hämta', 'Could not load your account')}</h1><p class="lead" style="margin:16px 0 24px">${L('Kontrollera nätet och försök igen.', 'Check your connection and try again.')}</p><button class="btn dark" id="again" type="button">${L('Försök igen', 'Try again')}</button>`;
      document.getElementById('again').onclick = () => location.reload();
    }
  });
}

function example() {
  document.body.insertAdjacentHTML('afterbegin', `<div class="demo">${L('Exempel med påhittade turer, betyg och belopp', 'Example with made-up tours, ratings and amounts')}</div>`);
  const step = (n) => Array(n).fill({}), at = Date.now();
  viewAccount({ name: 'Alex', email: 'alex@example.com', open: true, sales: { ready: true, sold: 74, waiting: 121968, paid: 288288, tours: { a: { sold: 52, creator: 288288 }, b: { sold: 22, creator: 121968 } } }, tours: [
    { id: 'a', title: L('Hamnens hemligheter', 'Secrets of the harbour'), city: L('Göteborg', 'Gothenburg'), steps: step(8), price: 99, review: 'approved', pub: { status: 'live', ratingSum: 91, ratingCount: 19 },
      reviews: [{ stars: 5, byName: 'Kim', text: L('Vi bor här och hade ingen aning om hälften.', 'We live here and had no idea about half of it.'), at }] },
    { id: 'b', title: L('Skattjakt i Slottsskogen', 'Treasure hunt in Slottsskogen'), city: L('Göteborg', 'Gothenburg'), steps: step(10), price: 99, review: 'approved', pub: { status: 'live', ratingSum: 37, ratingCount: 8 },
      reviews: [{ stars: 4, byName: 'Robin', text: L('Barnen ville göra om den direkt.', 'The kids wanted to do it again right away.'), at: at - 1 }] },
    { id: 'c', title: L('Spårvagn genom hundra år', 'A hundred years by tram'), city: L('Göteborg', 'Gothenburg'), steps: step(6), price: 0, review: 'pending', pub: null, reviews: [] }] });
}

addEventListener('hashchange', () => location.reload());
if (demo) example();
else {
  let was = null;
  try { was = localStorage.getItem('web-in'); } catch { /* lagringen är avstängd */ }
  if (was) { wait(); connect().then(listen).catch(viewLogin); } else viewLogin();
}
