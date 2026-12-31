// Kreatörens konto: turer, status, betyg och (när försäljningen är på) intäkter. Turerna ändras i appen.
import { T, num, money as sek, example as local, prices, lang, withLang, OUT } from './lang.js';
import { PRICES, START, split, even, priceOf } from './priser.js';
import { profile } from './profil.js';
import { known } from './kand.js';
import { connect as open } from './fb.js';
import { APP } from './config.js';

const main = document.getElementById('main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const demo = location.hash === '#exempel';
// Köpen är i kronor. Exemplet visas i språkets valuta.
const kr = demo ? local : sek, money = (ore) => kr(ore / 100);
let fb = null, create = false, server = 'https://europe-north1-platsguiden.cloudfunctions.net';

async function connect() {
  fb = await open(lang);
  if (fb.local) server = 'http://127.0.0.1:5001/platsguiden/europe-north1';
}

function errText(e) {
  const c = e?.code || '';
  if (/popup-closed|cancelled-popup/.test(c)) return '';
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return T('eCred');
  if (c.includes('email-already-in-use')) return T('eUsed');
  if (c.includes('weak-password')) return T('eWeak');
  if (c.includes('invalid-email')) return T('eMail');
  if (c.includes('popup-blocked')) return T('ePop');
  if (c.includes('too-many-requests')) return T('eMany');
  if (c.includes('network')) return T('eNet');
  return T('eOther');
}

// ---------- Inloggning ----------

function viewLogin() {
  const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.8-.4-4.1H24v7.6h12.100c-.2 2-1.600 4.900-4.500 6.900l6.900 5.400C42.700 36.500 45 31 45 24.500z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-6.900-5.400c-1.900 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.400-9.100l-7.100 5.500C8.100 41.100 15.400 46 24 46z"/><path fill="#FBBC05" d="M11.600 28.400c-.5-1.300-.7-2.800-.7-4.400s.3-3 .7-4.400l-7.200-5.500A22 22 0 0 0 2 24c0 3.600.900 6.900 2.400 9.900z"/><path fill="#EA4335" d="M24 10.500c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.200 29.900 2 24 2 15.400 2 8.100 6.900 4.400 14.100l7.200 5.500C13.300 14.300 18.200 10.500 24 10.500z"/></svg>';
  main.innerHTML = `<div class="login">
    <div><h1>${T('kH')}</h1>
      <p class="lead">${T('kL')}</p>
      <a class="txtbtn" href="#exempel">${T('kX')}</a></div>
    <div class="box">
      <button class="btn google" id="google" type="button" style="width:100%">${G}${T('kG')}</button>
      <div class="or">${T('kOr')}</div>
      <form id="login">
        <label>${T('fe')}<input name="email" type="email" required autocomplete="email"></label>
        <label>${T('kP')}<input name="pass" type="password" required minlength="6" autocomplete="${create ? 'new-password' : 'current-password'}"></label>
        <button class="btn dark">${create ? T('kNew') : T('nLogin')}</button>
      </form>
      <p class="msg err" id="err" role="alert" hidden></p>
      <div class="row"><button class="txtbtn" id="swap" type="button">${create ? T('kHave') : T('kMk')}</button>
        ${create ? '' : `<button class="txtbtn" id="forgot" type="button">${T('kForgot')}</button>`}</div>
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
    run(async () => { await fb.a.sendPasswordResetEmail(fb.auth, form.email.value); say(T('kSent'), false); });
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
  return { owner: admin?.owner === true, name: me?.data?.['own-name'] || user.displayName || '', email: user.email || '', tours: tours.sort((a, b) => b.updatedAt - a.updatedAt), open, sales };
}

// Skaparens version (t.review) och den publicerade (t.pub.status) kan skilja sig åt.
function state(t) {
  if (t.review === 'blocked' || t.pub?.status === 'blocked') return ['bad', T('sBlocked')];
  const live = t.pub?.status === 'live';
  if (t.review === 'pending') return ['pending', live ? T('sNewRev') : T('sRev')];
  if (t.review === 'rejected') return ['bad', live ? T('sNewChg') : T('sChg')];
  if (live) return ['live', T('sLive')];
  if (t.pub?.status === 'hidden') return ['', T('sHidden')];
  return ['', T('sDraft')];
}
const isDraft = (t) => !t.pub && t.review === 'none';

// ---------- Ta bort ett utkast ----------

// Samma ordning som deleteTour i appens tours-cloud.js: gästerna före inbjudningarna, annars säger reglerna nej.
// Statusen läses på nytt, eftersom utkastet kan ha skickats in eller godkänts i appen sedan sidan hämtades.
async function erase(id) {
  const { db, f } = fb, ref = f.doc(db, 'tours', id);
  const [cur, pub] = await Promise.all([f.getDocFromServer(ref), f.getDocFromServer(f.doc(db, 'market', id))]);
  if (!cur.exists()) return;
  if (pub.exists() || cur.data().review !== 'none') throw Object.assign(new Error('changed'), { code: 'changed' });
  for (const sub of ['guests', 'invites', 'media']) for (const x of (await f.getDocs(f.collection(db, 'tours', id, sub))).docs) await f.deleteDoc(x.ref);
  await f.deleteDoc(ref);
}
function askDelete(t, done) {
  const box = document.createElement('dialog');
  box.className = 'ask'; box.setAttribute('aria-labelledby', 'ask-h');
  box.innerHTML = `<button class="x" type="button" data-a="no" aria-label="${T('kClose')}">✕</button><h2 id="ask-h">${T('kDelH')}</h2>
    <p>${T('kDelP', { t: `<b><bdi>${esc(t.title) || T('kNoName')}</bdi></b>` })}</p>${t.shared || t.audience === 'invited' ? `<p>${T('kDelS')}</p>` : ''}
    <p class="msg err" role="alert" hidden></p>
    <div class="btns"><button class="btn red" type="button" data-a="yes">${T('kDel')}</button><button class="btn line" type="button" data-a="no" autofocus>${T('kKeep')}</button></div>`;
  let busy = false;
  box.onclick = async (e) => {
    const a = e.target === box ? 'no' : e.target.closest('[data-a]')?.dataset.a; // utanför rutan räknas som nej
    if (busy || !a) return;
    if (a === 'no') return box.close();
    const err = box.querySelector('.msg'), all = box.querySelectorAll('button');
    busy = true; err.hidden = true; all.forEach((b) => { b.disabled = true; });
    try { await erase(t.id); box.close(); done(); } catch (e2) { err.textContent = T(e2.code === 'changed' ? 'kPubd' : 'kDelErr'); err.hidden = false; }
    busy = false; all.forEach((b) => { b.disabled = false; });
  };
  box.oncancel = (e) => { if (busy) e.preventDefault(); };
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}
const stars = (sum, n) => (n ? `${num(sum / n, 1)} ★` : '–');

function viewAccount(d) {
  const live = d.tours.filter((t) => t.pub?.status === 'live');
  const sum = d.tours.reduce((a, t) => a + (t.pub?.ratingSum || 0), 0), count = d.tours.reduce((a, t) => a + (t.pub?.ratingCount || 0), 0);
  const reviews = d.tours.flatMap((t) => t.reviews.map((r) => ({ ...r, tour: t.title }))).filter((r) => r.text).sort((a, b) => b.at - a.at).slice(0, 5);
  const earn = !d.open ? `<strong class="txt">${T('mClosedH')}</strong>${T('mClosedP')}`
    : !d.sales ? `<strong class="txt">${T('mFailH')}</strong>${T('mFailP')}`
    : `<strong>${money(d.sales.waiting + d.sales.paid)}</strong>${T('mSum', { n: num(d.sales.sold), a: money(d.sales.waiting), b: money(d.sales.paid) })}
       ${d.sales.ready || demo ? '' : `<br><a class="btn dark" style="margin-top:16px" href="${esc(withLang(`${APP}?saljare=1`))}">${T('mBank')}</a>`}`;
  const item = (t) => {
    const [cls, label] = state(t), n = t.steps?.length || 0, sold = d.sales?.tours?.[t.id];
    const facts = [t.city, T('stops', { n }), t.price ? priceOf(t.price, lang) : T('kFree'),
      t.pub?.ratingCount ? `${stars(t.pub.ratingSum, t.pub.ratingCount)} (${t.pub.ratingCount})` : '', sold ? T('kSold', { n: sold.sold, a: money(sold.creator) }) : ''].filter(Boolean);
    return `<div class="item"><div><h3>${esc(t.title) || T('kNoName')}</h3><p><span class="state ${cls}">${label}</span>${facts.map((x) => `<bdi>${esc(x)}</bdi>`).join(lang === 'ar' ? '، ' : ', ')}</p></div>
      ${demo ? '' : `<div class="acts"><a class="txtbtn" href="${esc(withLang(`${APP}?tur=${encodeURIComponent(t.id)}`))}">${T('kOpen')}${OUT}</a>${isDraft(t) ? `<button class="txtbtn del" type="button" data-del="${esc(t.id)}">${T('kDel')}</button>` : ''}</div>`}
      ${t.note && ['rejected', 'blocked'].includes(t.review) ? `<p class="note">${T('kFrom')} ${esc(t.note)}</p>` : ''}</div>`;
  };
  const how = T('kEmptyP');
  main.innerHTML = `<div class="row"><h1>${d.name ? T('kHi', { n: esc(d.name) }) : T('kH')}</h1>
      ${demo ? `<a class="txtbtn" href="#">${T('kBack')}</a>` : `<button class="txtbtn" id="out" type="button">${T('kOut')}</button>`}</div>
    <p class="small">${d.email ? T('inAs', { n: `<bdi>${esc(d.email)}</bdi>` }) : ''}</p>
    ${d.owner ? `<p style="margin-top:16px"><a class="btn dark" href="admin.html">${T('kAdm')}</a></p>` : ''}
    <div class="stats"><div>${earn}</div>
      <div><strong>${live.length}</strong>${T('kPub')}</div>
      <div><strong>${stars(sum, count)}</strong>${T('kRat', { n: count })}</div></div>
    <div class="row"><h2>${T('kTours')}</h2>${d.tours.length ? `<a class="btn dark" href="${esc(withLang(`${APP}?skapa`))}">${T('kMore')}${OUT}</a>` : ''}</div>
    ${demo ? '' : `<p class="small">${T('kApp')}</p>`}<p class="msg" id="gone" role="status" tabindex="-1" hidden>${T('kGone')}</p>
    <div class="list">${d.tours.length ? d.tours.map(item).join('') : `<div class="empty"><h3>${T('kEmptyH')}</h3><p>${how}</p><a class="btn" href="${esc(withLang(APP))}">${T('nApp')}${OUT}</a></div>`}</div>
    ${reviews.length ? `<h2 class="sub">${T('kRev')}</h2><div class="list">${reviews.map((r) => `<div class="item"><div><h3>${'★'.repeat(Math.max(0, Math.min(5, r.stars | 0)))} ${esc(r.byName)}</h3><p>${esc(r.text)}</p><p class="small">${esc(r.tour)}</p></div></div>`).join('')}</div>` : ''}`;
  main.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { const t = d.tours.find((x) => x.id === b.dataset.del); askDelete(t, () => { viewAccount({ ...d, tours: d.tours.filter((x) => x !== t) }); const g = document.getElementById('gone'); g.hidden = false; g.focus(); }); }; });
  const out = document.getElementById('out');
  if (out) out.onclick = () => fb.a.signOut(fb.auth);
  if (!demo) { const el = document.createElement('div'); main.append(el); profile(el, { fb, uid: fb.auth.currentUser.uid, live: live.length > 0, lang });
    const el2 = document.createElement('div'); main.append(el2); known(el2, { fb, uid: fb.auth.currentUser.uid, lang }); }
}

const wait = () => { main.innerHTML = `<p class="lead" role="status">${T('kLoad')}</p>`; };
function listen() {
  fb.a.onAuthStateChanged(fb.auth, async (user) => {
    try { if (user) localStorage.setItem('web-in', '1'); else localStorage.removeItem('web-in'); } catch { /* lagringen är avstängd */ }
    if (!user) { if (!document.getElementById('login')) viewLogin(); return; }
    wait();
    try {
      const d = await loadAccount(user);
      if (fb.auth.currentUser?.uid === user.uid) viewAccount(d);
    } catch {
      main.innerHTML = `<h1>${T('kErrH')}</h1><p class="lead" style="margin:16px 0 24px">${T('eNet')}</p><button class="btn dark" id="again" type="button">${T('kAgain')}</button>`;
      document.getElementById('again').onclick = () => location.reload();
    }
  });
}

function example() {
  document.body.insertAdjacentHTML('afterbegin', `<div class="demo">${T('kDemo')}</div>`);
  const step = (n) => Array(n).fill({}), at = Date.now();
  const price = prices[START], sum = (n) => even(split(price, lang).you * n) * 100, a = sum(52), b = sum(22);
  viewAccount({ name: 'Alex', email: 'alex@example.com', open: true, sales: { ready: true, sold: 74, waiting: b, paid: a, tours: { a: { sold: 52, creator: a }, b: { sold: 22, creator: b } } }, tours: [
    { id: 'a', title: T('dA'), city: 'Göteborg', steps: step(8), price: PRICES.sv[1][START], review: 'approved', pub: { status: 'live', ratingSum: 91, ratingCount: 19 },
      reviews: [{ stars: 5, byName: 'Kim', text: T('dR1'), at }] },
    { id: 'b', title: T('dB'), city: 'Göteborg', steps: step(10), price: PRICES.sv[1][START], review: 'approved', pub: { status: 'live', ratingSum: 37, ratingCount: 8 },
      reviews: [{ stars: 4, byName: 'Robin', text: T('dR2'), at: at - 1 }] },
    { id: 'c', title: T('dC'), city: 'Göteborg', steps: step(6), price: 0, review: 'pending', pub: null, reviews: [] }] });
}

addEventListener('hashchange', () => location.reload());
if (demo) example();
else {
  let was = null;
  try { was = localStorage.getItem('web-in'); } catch { /* lagringen är avstängd */ }
  if (was) { wait(); connect().then(listen).catch(viewLogin); } else viewLogin();
}
