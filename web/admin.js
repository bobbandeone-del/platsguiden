// Adminsidan för den som driver Storiway. Alla siffror kommer från servern (firebase/admin), som kontrollerar att det är ägaren
// som frågar. Sidan i sig är öppen att ladda men innehåller inget hemligt. admin.html#exempel visar påhittade siffror.
import { CONFIG, APP } from './config.js';
import { tips } from './admin-tips.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const main = document.getElementById('main'), out = document.getElementById('out');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('sv-SE');
const kr = (ore) => `${num(ore / 100)} kr`;
const monthName = (m, o = { month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat('sv-SE', o).format(new Date(`${m}-15T12:00`));
const demo = location.hash === '#exempel';
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let fb = null, server = 'https://europe-north1-platsguiden.cloudfunctions.net', data = null, tab = 'start', period = 'year', test = false;

const CATS = {
  in: { partner: 'Provision från partner', uppdrag: 'Uppdrag och paket', ovrigt: 'Övrigt' },
  out: { reklam: 'Reklam', drift: 'Drift och bokföring', tjanster: 'Köpta tjänster', ovrigt: 'Övrigt' },
};
const EVERY = { once: 'En gång', month: 'Varje månad', year: 'Varje år' };
const TABS = { start: 'Översikt', sales: 'Försäljning', money: 'Ekonomi', users: 'Användare', camp: 'Kampanjer' };

// ---------- Inloggning och server ----------

async function connect() {
  const [appM, a, f] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${SDK}/firebase-${m}.js`)));
  const app = appM.initializeApp(CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  auth.languageCode = 'sv';
  // Bara för test på utvecklarens dator, precis som i cloud.js.
  if (local && localStorage.getItem('fb-emu')) {
    a.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    f.connectFirestoreEmulator(db, '127.0.0.1', 8085);
    server = 'http://127.0.0.1:5001/platsguiden/europe-north1';
  }
  fb = { auth, db, a, f };
}
async function call(name, body = {}) {
  const r = await fetch(`${server}/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await fb.auth.currentUser.getIdToken()}` }, body: JSON.stringify({ data: body }) });
  const j = await r.json();
  if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.status });
  return j.result;
}

function page(title, text, button = '') { main.innerHTML = `<h1>${title}</h1><p class="lead" style="margin:16px 0 24px">${text}</p>${button}`; }

function viewLogin(msg = '') {
  out.hidden = true;
  main.innerHTML = `<div class="login"><div><h1>Logga in</h1><p class="lead">Bara den som driver Storiway kommer in här.</p><a class="txtbtn" href="#exempel">Se hur sidan ser ut med påhittade siffror</a></div>
    <div class="box"><button class="btn dark" id="google" type="button">Fortsätt med Google</button><div class="or">eller</div>
      <form id="login"><label>E-post<input name="email" type="email" required autocomplete="email"></label>
      <label>Lösenord<input name="pass" type="password" required autocomplete="current-password"></label><button class="btn dark">Logga in</button></form>
      <p class="msg err" id="err" role="alert">${msg}</p></div></div>`;
  const run = async (fn) => {
    const err = document.getElementById('err'); err.textContent = '';
    try { await fn(); } catch (e) {
      if (/popup-closed|cancelled-popup/.test(e.code)) return;
      err.textContent = /invalid-credential|wrong-password|user-not-found/.test(e.code) ? 'Fel e-post eller lösenord.' : /popup-blocked/.test(e.code) ? 'Webbläsaren stoppade inloggningsfönstret. Tillåt popup-fönster och försök igen.' : 'Det gick inte. Försök igen.';
    }
  };
  document.getElementById('google').onclick = () => run(() => { const p = new fb.a.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return fb.a.signInWithPopup(fb.auth, p); });
  document.getElementById('login').onsubmit = (e) => { e.preventDefault(); const { email, pass } = Object.fromEntries(new FormData(e.target)); run(() => fb.a.signInWithEmailAndPassword(fb.auth, email, pass)); };
}

async function load() {
  if (!data) main.innerHTML = '<p class="lead" role="status">Hämtar siffrorna …</p>';
  const uid = fb.auth.currentUser?.uid;
  try {
    const d = await call('adminOverview', { test });
    if (fb.auth.currentUser?.uid !== uid) return;
    data = d; accounts = null; // hämtas på nytt om listan är öppen
    draw();
  } catch (e) {
    if (fb.auth.currentUser?.uid !== uid) return;
    data = null;
    if (e.code === 'PERMISSION_DENIED') return page('Kontot har inte tillgång', `Du är inloggad som ${esc(fb.auth.currentUser.email)}. Bara den som driver Storiway kan se den här sidan.`);
    page('Siffrorna gick inte att hämta', 'Kontrollera nätet och försök igen. Fungerar det ändå inte är servern inte upplagd eller har stannat.', '<button class="btn dark" id="again" type="button">Försök igen</button>');
    document.getElementById('again').onclick = load;
  }
}

// ---------- Summor ----------

const add = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] || 0) + v; return a; };
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
// Intäkter räknas utan moms och utan skaparnas del, så att det är Storiways egna pengar.
const income = (m) => m.tours.total - m.tours.vat - m.tours.creator + m.passes.total - m.passes.vat + total(m.in);
const cost = (m) => m.tours.fee + m.passes.fee + m.api + total(m.out);

function sums(months) {
  const s = { sold: 0, tours: 0, toursTotal: 0, vat: 0, creator: 0, passes: 0, passesN: 0, passesTotal: 0, passesVat: 0, fee: 0, api: 0, backs: 0, backTotal: 0, users: 0, inOwn: {}, outOwn: {}, byTour: {}, in: 0, out: 0 };
  for (const m of months) {
    s.sold += m.tours.n; s.tours += m.tours.total - m.tours.vat - m.tours.creator; s.toursTotal += m.tours.total; s.vat += m.tours.vat; s.creator += m.tours.creator;
    s.passesN += m.passes.n; s.passes += m.passes.total - m.passes.vat; s.passesTotal += m.passes.total; s.passesVat += m.passes.vat;
    s.fee += m.tours.fee + m.passes.fee; s.api += m.api; s.backs += m.back.n; s.backTotal += m.back.total; s.users += m.users;
    add(s.inOwn, m.in); add(s.outOwn, m.out);
    for (const [id, t] of Object.entries(m.byTour)) { const x = (s.byTour[id] ||= { title: t.title, n: 0, left: 0 }); x.n += t.n; x.left += t.left; }
    s.in += income(m); s.out += cost(m);
  }
  s.costs = { Kortavgifter: s.fee, 'Röst och AI hos Google': s.api, ...Object.fromEntries(Object.entries(s.outOwn).map(([k, v]) => [CATS.out[k], v])) };
  return s;
}
const PERIODS = { now: ['Den här månaden', (l) => l.slice(-1)], last: ['Förra månaden', (l) => l.slice(-2, -1)], year: ['Senaste 12 månaderna', (l) => l.slice(-12)], all: ['Sedan starten', (l) => l] };

// ---------- Delar ----------

const table = (head, body, sum) => `<div class="scroll"><table><thead><tr>${head.map((h, i) => `<th scope="col"${i ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead>
  <tbody>${body.map((r) => tr(r)).join('')}${sum ? tr(sum, 'sum') : ''}</tbody></table></div>`;
const tr = (r, cls = '') => `<tr class="${cls}">${r.map((c, i) => (i ? `<td class="n">${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`;
const nothing = (t) => `<p style="color:var(--soft)">${t}</p>`;

// Staplar per månad, med ruta vid pekaren och samma siffror i en tabell. series: [{ name, color, of(månad) }]
// axis: hur en stapel heter, om det inte är månader
const MONTHS = { n: 12, head: 'Månad', unit: 'månader', full: (m) => monthName(m), short: (m) => monthName(m, { month: 'short' }).replace('.', '') + (m.endsWith('-01') ? ` ${m.slice(2, 4)}` : '') };
function bars(months, series, fmt, axis = MONTHS) {
  const list = months.slice(-axis.n);
  if (list.length < 2) return nothing(`Diagrammet visas när det finns siffror för minst två ${axis.unit}.`);
  const W = 1000, H = 250, L = 74, B = 26, T = 8, max = Math.max(1, ...list.flatMap((m) => series.map((s) => s.of(m))));
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(fmt === num ? 1 : 100, [1, 2, 2.5, 5, 10].find((x) => x * mag >= raw) * mag), top = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / top), slot = (W - L) / list.length, bw = Math.min(24, (slot * 0.7) / series.length);
  const ticks = []; for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  const bar = (m, i, s, j) => {
    const v = Math.max(0, s.of(m)), h = y(0) - y(v), x = L + slot * i + slot / 2 - (bw * series.length + 2 * (series.length - 1)) / 2 + j * (bw + 2), r = Math.min(4, h);
    return h < 0.5 ? '' : `<path fill="${s.color}" d="M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
  };
  const { short } = axis, say = (m) => `${axis.full(m.m)}: ${series.map((s) => `${s.name.toLowerCase()} ${fmt(s.of(m))}`).join(', ')}`;
  return `${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')}</div>` : ''}
    <div class="scroll"><div class="plot"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${series.map((s) => s.name).join(' och ')} per ${axis.head.toLowerCase()}">
      ${ticks.map((v) => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#d5dfde"/><text x="${L - 10}" y="${y(v) + 5}" text-anchor="end">${fmt(v)}</text>`).join('')}
      ${list.map((m, i) => `<rect class="hit" tabindex="0" role="img" aria-label="${say(m)}" data-i="${i}" x="${L + slot * i}" y="${T}" width="${slot}" height="${H - T - B}"/><g pointer-events="none">${series.map((s, j) => bar(m, i, s, j)).join('')}</g><text x="${L + slot * (i + 0.5)}" y="${H - 5}" text-anchor="middle">${short(m.m)}</text>`).join('')}
    </svg><div class="pop" hidden></div></div></div>
    <details><summary>Visa som tabell</summary>${table([axis.head, ...series.map((s) => s.name)], [...list].reverse().map((m) => [axis.full(m.m), ...series.map((s) => fmt(s.of(m)))]))}</details>`;
}
main.addEventListener('pointerover', pop); main.addEventListener('focusin', pop);
main.addEventListener('pointerout', pop); main.addEventListener('focusout', pop);
function pop(e) {
  const hit = e.target.closest?.('.hit');
  if (!hit) return;
  const box = hit.closest('.plot').querySelector('.pop'), show = /over|in$/.test(e.type) && e.type !== 'pointerout';
  box.hidden = !show;
  if (!show) return;
  const [title, rest] = hit.getAttribute('aria-label').split(': ');
  box.innerHTML = `<b>${title}</b><br>${rest.split(', ').join('<br>')}`;
  const r = hit.getBoundingClientRect(), p = box.parentElement.getBoundingClientRect(), half = box.offsetWidth / 2;
  box.style.left = `${Math.max(half, Math.min(p.width - half, r.left - p.left + r.width / 2))}px`;
}

// Hur många som använder appen, även utan konto (firebase/admin/count.js).
const dayName = (d, o) => new Intl.DateTimeFormat('sv-SE', o).format(new Date(`${d}T12:00`)).replace('.', '');
const SPAN = {
  d: { n: 14, head: 'Dag', unit: 'dagar', now: 'i dag', full: (d) => dayName(d, { weekday: 'long', day: 'numeric', month: 'long' }), short: (d) => dayName(d, { day: 'numeric', month: 'numeric' }) },
  w: { n: 12, head: 'Vecka', unit: 'veckor', now: 'den här veckan', full: (d) => `veckan från ${dayName(d, { day: 'numeric', month: 'long' })}`, short: (d) => dayName(d, { day: 'numeric', month: 'numeric' }) },
  m: { ...MONTHS, now: 'den här månaden' },
};
let span = 'd';
// Alla öppningar räknas, men personer bara om de har sagt ja. Öppnar de andra appen lika ofta blir det ungefär så här många totalt.
const MIN_YES = 10;
const guess = (r) => (r.people >= MIN_YES ? Math.round((r.open * r.people) / r.yes) : null);
function visitsHtml() {
  const v = data.visits, u = data.users, h = '<h2>Så många använder appen</h2>';
  if (!v) return `<section>${h}<p class="info">Räkningen är inte upplagd på servern än.</p></section>`;
  if (!v.d.length) return `<section>${h}<p class="info">Ingen har räknats än. Siffrorna kommer när någon öppnar appen.</p></section>`;
  const last = Object.fromEntries(Object.keys(SPAN).map((k) => [k, v[k].at(-1)])), ax = SPAN[span];
  const row = (k) => { const r = last[k], g = guess(r); return [`${SPAN[k].now[0].toUpperCase()}${SPAN[k].now.slice(1)}`, num(r.open), num(r.people), g == null ? '–' : `cirka ${num(g)}`, num({ d: u.active1 ?? 0, w: u.active7, m: u.active30 }[k])]; };
  return `<section>${h}<div class="card">${table(['', 'Öppningar', 'Personer som sagt ja', 'Uppskattat antal personer', 'Med konto'], ['d', 'w', 'm'].map(row))}
      <details><summary>Vad betyder siffrorna?</summary><p class="small" style="margin-top:8px"><b>Öppningar</b> är alla gånger appen har öppnats, även av samma person. <b>Personer som sagt ja</b> har svarat ja på frågan i appen och räknas en gång per dag, vecka och månad. <b>Uppskattat antal personer</b> räknar med att de andra öppnar appen lika ofta, och visas när minst ${MIN_YES} har sagt ja. <b>Med konto</b> är konton som har använts de senaste 1, 7 och 30 dygnen, även på hemsidan.</p></details></div>
    <div class="card"><div class="tabs" role="group" aria-label="Period" style="margin:0 0 16px">${Object.entries(SPAN).map(([k, a]) => `<button type="button" aria-pressed="${k === span}" aria-selected="${k === span}" data-span="${k}">Per ${a.head.toLowerCase()}</button>`).join('')}</div>
      ${bars(v[span].map((r) => ({ ...r, m: r.k })), [{ name: 'Öppningar', color: 'var(--ut)', of: (r) => r.open }, { name: 'Personer som sagt ja', color: 'var(--in)', of: (r) => r.people }], num, ax)}</div></section>`;
}

// Vad röst och AI har kostat för varje konto den här månaden (firebase/admin/overview.js). Beloppen är i ören med två decimaler.
const small = (o) => (o > 0 && o < 1 ? 'under 1 öre' : o < 100 ? `${num(Math.round(o))} öre` : `${(o / 100).toFixed(2).replace('.', ',')} kr`);
const KIND = { test: 'Testare', paid: 'Respass eller Premium', trial: 'Provar gratis' };
// Vilka konton som finns. Hämtas först när listan fälls ut (adminAccounts), och visar aldrig kostnad eller användning.
let accounts = null, accountsOpen = false, allAccounts = false;
const region = new Intl.DisplayNames('sv', { type: 'region' });
function accountsHtml() {
  if (!accounts) return '<p role="status">Hämtar kontona …</p>';
  if (accounts === 'fel') return nothing('Kontona gick inte att hämta. Stäng och öppna listan för att försöka igen.');
  const list = allAccounts ? accounts : accounts.slice(0, 10), soft = (t) => `<span class="small" style="color:var(--soft)">${t}</span>`;
  return `${table(['Konto', 'Land'], list.map((a) => [`${esc(a.name || a.email) || 'Utan namn och e-post'}${a.me ? ` ${soft('(du)')}` : ''}${a.name && a.email ? `<br>${soft(esc(a.email))}` : ''}`, a.country ? esc(region.of(a.country)) : soft('Okänt än')]))}
    ${list.length < accounts.length ? `<button class="txtbtn" type="button" data-all>Visa alla ${num(accounts.length)}</button>` : ''}
    <p class="small" style="margin-top:12px;color:var(--soft)">Nyast först. Landet är där appen används, och kommer när kontot öppnar appen nästa gång. Den som reser eller använder VPN kan få fel land.</p>`;
}
async function openAccounts() {
  const show = () => { const el = document.getElementById('accountlist'); if (el) el.innerHTML = accountsHtml(); };
  if (accounts === 'fel') accounts = null;
  show();
  if (accounts) return;
  const uid = fb?.auth.currentUser?.uid;
  let got;
  try { got = demo ? (await import('./admin-exempel.js')).people : await call('adminAccounts'); } catch { got = 'fel'; }
  if (fb?.auth.currentUser?.uid !== uid) return;
  accounts = got; show();
}

function costsHtml() {
  const c = data.costs, h = '<h2>Så mycket kostar användarna</h2><p class="small">Röst, AI och översättning hos Google den här månaden, det som Storiway betalar.</p>';
  if (!c) return `<section>${h}<p class="info">Kostnaden per användare är inte upplagd på servern än.</p></section>`;
  return `<section>${h}<div class="card">${table(['', 'Den här månaden'], [
    ['Per användare i snitt', c.users ? small(c.theirs / c.users) : '–'], [`Alla användare, ${num(c.users)} st`, small(c.theirs)], ['Ditt eget konto', small(c.owner)],
  ], ['Totalt', small(c.all)])}
    ${c.top.length ? `<details><summary>${c.users > c.top.length ? `De ${c.top.length} som kostar mest` : 'Varje användare för sig'}</summary>${table(['', 'Den här månaden'], c.top.map((r, i) => [`Användare ${i + 1}<br><span class="small" style="color:var(--soft)">${KIND[r.kind]}</span>`, small(r.spent)]))}</details>` : ''}
    <details><summary>Vad betyder siffrorna?</summary><p class="small" style="margin-top:8px">Bara den som har använt Storiways röst eller AI kostar något, och är med här. Den som har egna nycklar betalar själv, och telefonens egen röst är gratis. <b>Ditt eget konto</b> är det som inte hör till någon annan, även konton som har tagits bort. Varje användare för sig visas när minst fem har kostat något, så att det inte går att se vem det är. Databasen och servern kostar också lite, och de beloppen står bara på Googles faktura.</p></details></div></section>`;
}

// Så används appen, bara från dem som har sagt ja (firebase/admin/count.js). Nycklarna är desamma som i rakna.js.
const VIEWS = { har: 'Här', historia: 'Historia', sevart: 'Sevärt', resa: 'Resa', mat: 'Mat', upplev: 'Upplev', skapa: 'Skapa', fraga: 'Fråga', land: 'Upplev landet' };
const FEATURES = { guide: 'Reseguiden', korlage: 'Körläget', ai: 'Fråga till AI:n', foto: 'Vad är det där? (kameran)', rutt: 'Planera en resa', utflykt: 'Utflykt', promenad: 'Ljudguide till fots', quiz: 'Frågesporten', sparat: 'Sparat något', skapat: 'Börjat skapa en upplevelse', gruppspel: 'Startat ett gruppspel', inlogg: 'Fått rutan Logga in', konto: 'Loggat in i rutan' };
const PLAYS = { barn: 'Spel och sagor för barn', flaskan: 'Snurra flaskan', vemsade: 'Vem sa det?', forfesten: 'Förfesten', dejten: 'Dejten', saganattbussen: 'Nattbussen', sagafyren: 'Den som svarar' };
const LANGS = { sv: 'Svenska', en: 'Engelska', de: 'Tyska', es: 'Spanska', fr: 'Franska', pl: 'Polska', pt: 'Portugisiska', zh: 'Kinesiska', hi: 'Hindi', ar: 'Arabiska' };
const clock = (s) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.', ',')} h`);
let useMonth = '';
// Hur långt folk kommer i varje upplevelse. steps[n] = öppningar där del n nåddes.
function journeys(k) {
  const by = {};
  for (const [key, n] of Object.entries(k)) {
    const [, id, step] = /^t\.(.+)\.(\d+|slut)$/.exec(key) || [];
    if (!id) continue;
    const t = (by[id] ||= { steps: [], end: 0 });
    if (step === 'slut') t.end = n; else t.steps[step] = n;
  }
  return Object.entries(by).map(([id, { steps, end }]) => {
    let at = -1, most = 0;
    for (let i = 0; i < steps.length; i++) { const lost = (steps[i] || 0) - (i + 1 < steps.length ? steps[i + 1] || 0 : end); if (lost > most) { most = lost; at = i; } }
    return { id, n: steps[0] || 0, end, at };
  }).filter((t) => t.n || t.end).sort((a, b) => b.n - a.n);
}
function useHtml() {
  const list = data.visits?.use, h = '<h2>Så används appen</h2>';
  if (!list) return `<section>${h}<p class="info">Mätningen är inte upplagd på servern än.</p></section>`;
  if (!list.length) return `<section>${h}<p class="info">Inget är mätt än. Siffrorna kommer när någon har svarat ja i appen och sedan använder den.</p></section>`;
  const u = list.find((r) => r.m === useMonth) || list.at(-1), k = u.k, all = k['m.0'], { yes = 0, people = 0 } = data.visits.m.find((r) => r.k === u.m) || {};
  const share = (n) => `${Math.round(Math.min(1, n / all) * 100)} %`;
  const pick = (prefix, names) => Object.entries(names).map(([id, name]) => [name, k[`${prefix}.${id}`] || 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const rows = (l) => l.map(([name, n]) => [name, num(n), share(n)]), HEAD = ['', 'Öppningar', 'Andel'];
  const fold = (title, l, head = HEAD) => (l.length ? `<details><summary>${title}</summary>${table(head, l)}</details>` : '');
  const m = [0, 1, 5, 15, 60].map((x) => k[`m.${x}`] || 0), long = ['Under 1 minut', '1–5 minuter', '5–15 minuter', '15–60 minuter', 'Över 1 timme'].map((name, i) => [name, Math.max(0, m[i] - (m[i + 1] || 0))]);
  const title = (id) => (id === 'egen' ? 'Egna och inbjudnas' : esc(data.tours.find((t) => t.id === id)?.title || PLAYS[id] || id));
  const trips = journeys(k).slice(0, 20), errors = Object.entries(k).filter(([key]) => key.startsWith('e.')).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const used = [...pick('v', VIEWS), ...pick('f', FEATURES)].sort((a, b) => b[1] - a[1]);
  return `<section>${h}<p class="small">Bara från dem som har sagt ja i appen.</p>
    ${list.length > 1 ? `<select id="usemonth" aria-label="Månad">${[...list].reverse().map((r) => `<option value="${r.m}"${r.m === u.m ? ' selected' : ''}>${monthName(r.m)}</option>`).join('')}</select>` : ''}
    <div class="card">${table(['', monthName(u.m)], [['Tid per person', people ? clock(u.sec / people) : '–'], ['Tid per öppning', clock(u.sec / all)], ['Öppningar per person', people ? (yes / people).toFixed(1).replace('.', ',') : '–']])}
      ${fold('Hur länge de stannar', rows(long))}</div>
    <div class="card"><h3>Vad som används mest</h3>${used.length ? table(HEAD, rows(used.slice(0, 10))) : nothing('Inget än.')}${fold(`Visa ${used.length - 10} till`, rows(used.slice(10)))}${fold('Språk', rows(pick('l', LANGS)))}</div>
    <div class="card"><h3>Upplevelser och spel</h3>${trips.length ? table(['Upplevelse', 'Startade', 'Kom till slutet', 'Flest slutar vid'], trips.map((t) => [title(t.id), num(t.n), t.n ? `${Math.round(Math.min(1, t.end / t.n) * 100)} %` : '–', t.at < 0 ? '–' : `del ${t.at + 1}`])) : nothing('Ingen har startat en upplevelse än.')}${fold('Spel', rows(pick('g', PLAYS)))}</div>
    <div class="card"><h3>Fel i appen</h3>${errors.length ? `<p class="small">Skicka listan till Claude, så går det att hitta felet.</p>${table(['Var', 'Gånger'], errors.map(([key, n]) => [esc(key.slice(2)), num(n)]))}` : nothing('Inga fel har rapporterats.')}</div></section>`;
}

const LEVEL = { now: 'Gör nu', soon: 'Snart', idea: 'Idé' };
function closedNote() {
  const { sales, sell } = data.state;
  if (sales === 'open' && sell === 'open') return '';
  if (sales === sell) return `<p class="info">Försäljningen är ${sales === 'test' ? 'bara öppen för test' : 'inte öppen'}. Siffrorna om den fylls på av sig själva när den öppnar.</p>`;
  const w = (s, name) => (s === 'open' ? '' : `${name} ${s === 'test' ? 'är bara öppen för test' : 'är inte öppen'}`);
  const parts = [w(sales, 'Försäljningen av turer'), w(sell, 'försäljningen av respass och Premium')].filter(Boolean).join(' och ');
  return `<p class="info">${parts[0].toUpperCase()}${parts.slice(1)}. De siffrorna fylls på av sig själva när den öppnar.</p>`;
}

// ---------- Flikarna ----------

const VIEW = {
  start(s, months) {
    const i = data.inbox, r = i.reports, notes = (r.saknas || 0) + (r.battre || 0) + (r.fel || 0);
    const todo = [[i.tours, 'tur att granska', 'turer att granska'], [i.places, 'plats att granska', 'platser att granska'], [notes, 'oläst synpunkt', 'olästa synpunkter'], [r.partner || 0, 'partner som vill ha svar', 'partner som vill ha svar'], [i.unsure, 'obekräftad plats, utan brådska', 'obekräftade platser, utan brådska']].filter(([n]) => n);
    const list = tips(data, sums(PERIODS.year[1](data.months)));
    return `<div class="stats"><div><strong>${kr(s.in - s.out)}</strong>kvar före lön och skatt</div><div><strong>${kr(s.in)}</strong>intäkter</div><div><strong>${kr(s.out)}</strong>utgifter</div><div><strong>${num(data.users.total)}</strong>konton, ${num(data.users.active30)} aktiva senaste 30 dagarna</div></div>
      <p class="small" style="margin-top:12px;color:var(--soft)">Intäkterna är utan moms och utan skaparnas del.${data.visits?.d.length ? ` Appen har öppnats ${num(data.visits.d.at(-1).open)} gånger i dag och ${num(data.visits.m.at(-1).open)} gånger den här månaden, se fliken Användare.` : ''}</p>${closedNote()}
      <section class="todo"><h2>Väntar på dig</h2><div class="card">${todo.length ? `${todo.map(([n, one, more]) => `<p><b>${n}</b> ${n === 1 ? one : more}</p>`).join('')}<p style="margin-top:10px"><a href="${APP}">Granska i appen</a></p>` : nothing('Inget just nu.')}</div></section>
      <section><h2>Förslag</h2><p class="small">Räknas fram från siffrorna de senaste tolv månaderna.</p><div class="card" style="padding-block:4px">${list.length ? list.map((t) => `<div class="tip"><span class="state ${t.level}">${LEVEL[t.level]}</span><h3>${esc(t.title)}</h3><p>${esc(t.why)}</p></div>`).join('') : `<div class="tip">${nothing('Det finns för lite underlag för att ge råd än.')}</div>`}</div></section>
      <section><h2>Intäkter och utgifter per månad</h2><div class="card">${bars(data.months, [{ name: 'Intäkter', color: 'var(--in)', of: income }, { name: 'Utgifter', color: 'var(--ut)', of: cost }], kr)}</div></section>`;
  },

  sales(s) {
    const best = Object.entries(s.byTour).sort((a, b) => b[1].left - a[1].left).slice(0, 15), stars = (id) => { const t = data.tours.find((x) => x.id === id); return t?.count ? `${(t.sum / t.count).toFixed(1).replace('.', ',')} ★` : '–'; };
    const all = s.toursTotal + s.passesTotal, camps = Object.entries(data.campaigns);
    return `${closedNote()}<section><h2>Från kundens pris till det som blir kvar</h2><div class="card">${table(['', 'Turer', 'Respass och Premium', 'Totalt'], [
      ['Antal sålda', num(s.sold), num(s.passesN), num(s.sold + s.passesN)],
      ['Kunderna betalade', kr(s.toursTotal), kr(s.passesTotal), kr(all)],
      ['Moms', `−${kr(s.vat)}`, `−${kr(s.passesVat)}`, `−${kr(s.vat + s.passesVat)}`],
      ['Till skaparna', `−${kr(s.creator)}`, '–', `−${kr(s.creator)}`],
    ], ['Din intäkt', kr(s.tours), kr(s.passes), kr(s.tours + s.passes)])}
      <p class="small" style="margin-top:14px;color:var(--soft)">Återbetalat: ${num(s.backs)} köp, ${kr(s.backTotal)}. Räknas inte med ovan.</p></div></section>
      <section><h2>Turer som ger mest</h2><div class="card">${best.length ? table(['Tur', 'Sålda', 'Betyg', 'Kvar efter kortavgift'], best.map(([id, t]) => [esc(t.title), num(t.n), stars(id), kr(t.left)])) : nothing('Inga sålda turer under perioden.')}</div></section>
      <section><h2>Skaparna</h2><p class="small">Alla siffror här gäller sedan starten. Utbetalning sker den första varje månad, när ångertiden har gått ut och summan är minst 300 kr.</p><div class="card">
        <p style="margin-bottom:14px">${num(data.makers.all)} har skapat något, ${num(data.makers.live)} har något publicerat och ${num(data.makers.ready)} har kopplat ett bankkonto.</p>
        ${data.creators.length ? table(['Skapare', 'Sålda', 'Väntar på utbetalning', 'Utbetalt'], data.creators.slice(0, 50).map((c) => [esc(c.name) || 'Utan namn', num(c.sold), kr(c.owed), kr(c.paid)]), ['Alla', num(data.creators.reduce((a, c) => a + c.sold, 0)), kr(data.creators.reduce((a, c) => a + c.owed, 0)), kr(data.creators.reduce((a, c) => a + c.paid, 0))]) : ''}</div></section>
      <section><h2>Vad kampanjerna gav</h2><p class="small">Sedan starten.</p><div class="card">${camps.length ? table(['Kampanj', 'Sålda', 'Rabatt till kunderna', 'Kvar efter kortavgift'], camps.map(([id, c]) => [esc(id), num(c.n), kr(c.full - c.total), kr(c.left)])) : nothing('Inget har sålts under en kampanj än.')}</div></section>`;
  },

  money(s) {
    const own = (o, names) => Object.entries(o).map(([k, v]) => [names[k], kr(v)]);
    const today = new Date().toLocaleDateString('sv-SE'), month = today.slice(0, 7);
    return `${closedNote()}<section><h2>Intäkter</h2><div class="card">${table(['', 'Utan moms'], [['Turer, din del', kr(s.tours)], ['Respass och Premium', kr(s.passes)], ...own(s.inOwn, CATS.in)], ['Summa', kr(s.in)])}</div></section>
      <section><h2>Utgifter</h2><p class="small">Kortavgiften är uppskattad efter Stripes pris för vanliga kort inom EES, 1,5 % + 1,80 kr per köp. Google-kostnaden är det servern har räknat själv. De riktiga beloppen står på fakturorna.</p><div class="card">${table(['', 'Utan moms'], [['Kortavgifter, uppskattat', kr(s.fee)], ['Röst och AI hos Google', kr(s.api)], ...own(s.outOwn, CATS.out)], ['Summa', kr(s.out)])}</div></section>
      <section><h2>Lägg till själv</h2><p class="small">Provision från Viator och Stay22, uppdrag, reklam, domän och annat som inte kommer in av sig självt.</p>
      <form class="card add" id="add"><label>Typ<select name="cat">${Object.entries(CATS).reverse().map(([k, c]) => `<optgroup label="${k === 'in' ? 'Intäkt' : 'Utgift'}">${Object.entries(c).map(([v, n]) => `<option value="${k}:${v}">${n}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label>Vad<input name="text" required maxlength="120" autocomplete="off"></label><label>Kronor utan moms<input name="amount" required inputmode="decimal" autocomplete="off"></label>
        <label>Hur ofta<select name="every">${Object.entries(EVERY).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><label>Från och med<input name="from" type="date" required min="2025-01-01" value="${today}"></label><button class="btn dark">Lägg till</button>
        <p class="msg err" id="adderr" role="alert" style="margin:0" hidden></p></form>
      ${data.ledger.length ? `<div class="card">${table(['Vad', 'Hur ofta', 'Från', 'Belopp', ''], data.ledger.map((r) => [`${esc(r.text)}<br><span class="small" style="color:var(--soft)">${r.kind === 'in' ? 'Intäkt' : 'Utgift'}, ${CATS[r.kind][r.cat].toLowerCase()}</span>`, EVERY[r.every] + (r.end ? `<br><span class="small">till ${monthName(r.end)}</span>` : ''), r.from, kr(r.amount),
        demo ? '' : `${r.every !== 'once' && !(r.end && r.end <= month) ? `<button class="txtbtn" type="button" data-end="${r.id}">Avsluta</button>` : ''}<button class="txtbtn" type="button" data-del="${r.id}">Ta bort</button>`]))}</div>` : ''}</section>`;
  },

  users() {
    const u = data.users;
    return `<div class="stats"><div><strong>${num(u.total)}</strong>konton</div><div><strong>${num(u.active7)}</strong>aktiva 7 dagar</div><div><strong>${num(u.active30)}</strong>aktiva 30 dagar</div><div><strong>${num(u.new30)}</strong>nya 30 dagar, ${num(u.prev30)} perioden innan</div></div>
      <div class="card"><details id="accounts"${accountsOpen ? ' open' : ''}><summary>Visa vilka kontona är</summary><div id="accountlist">${accountsHtml()}</div></details></div>
      ${visitsHtml()}${useHtml()}${costsHtml()}<section id="testers"><p role="status">Hämtar testarna …</p></section>
      <section><h2>Nya konton per månad</h2><p class="small">Borttagna konton räknas inte.</p><div class="card">${bars(data.months, [{ name: 'Nya konton', color: 'var(--in)', of: (m) => m.users }], num)}</div></section>
      <section><h2>Turer som är publicerade</h2><div class="card">${data.tours.length ? table(['Tur', 'Pris', 'Betyg', 'Sålda'], [...data.tours].sort((a, b) => b.count - a.count).map((t) => [`${esc(t.title)}${t.city ? `<br><span class="small" style="color:var(--soft)">${esc(t.city)}</span>` : ''}`, t.price ? `${num(t.price)} kr` : 'Gratis', t.count ? `${(t.sum / t.count).toFixed(1).replace('.', ',')} ★ (${t.count})` : '–', num(t.sold)])) : nothing('Inga turer är publicerade.')}</div></section>`;
  },

  camp: () => '<section id="camp" style="margin-top:32px"><p role="status">Hämtar kampanjerna …</p></section>',
};

function draw() {
  out.hidden = demo;
  const months = PERIODS[period][1](data.months), timed = ['start', 'sales', 'money'].includes(tab);
  main.innerHTML = `<div class="row"><h1>${TABS[tab]}</h1><div class="row">
      ${data.hasTest ? `<label class="small"><input type="checkbox" id="test" style="min-height:0"${test ? ' checked' : ''}> Visa testköp</label>` : ''}
      ${timed ? `<select id="period" aria-label="Period">${Object.entries(PERIODS).map(([k, [n]]) => `<option value="${k}"${k === period ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div></div>
    <div class="tabs" role="tablist">${Object.entries(TABS).map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-tab="${k}">${n}</button>`).join('')}</div>
    ${test ? '<p class="info">Det här är testköp. Inga riktiga pengar.</p>' : ''}${VIEW[tab](sums(months), months)}`;
  for (const p of main.querySelectorAll('.plot')) p.parentElement.scrollLeft = 1e4; // på mobil: börja vid den senaste månaden
  if (tab === 'camp') drawCampaigns();
  if (tab === 'users') import('./admin-testare.js').then((m) => m.default(document.getElementById('testers'), { call, esc, demo, table })).catch(() => { const el = document.getElementById('testers'); if (el) el.innerHTML = nothing('Testarna gick inte att hämta. Försök igen om en stund.'); });
}
// Fliken Kampanjer är en egen modul, som också äger sina data.
async function drawCampaigns() {
  const el = document.getElementById('camp');
  let mod;
  try { mod = await import('./admin-kampanjer.js'); } catch { el.innerHTML = nothing('Kampanjerna är inte färdiga än. De styrs härifrån när de är på plats.'); return; }
  el.innerHTML = '';
  try { await mod.default(el, { fb, call, esc, demo }); } catch { el.innerHTML = nothing('Kampanjerna gick inte att hämta. Försök igen om en stund.'); }
}

main.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('all' in b.dataset) { allAccounts = true; document.getElementById('accountlist').innerHTML = accountsHtml(); return; }
  if (b.dataset.span) { span = b.dataset.span; draw(); main.querySelector(`[data-span=${span}]`).focus(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; draw(); main.querySelector(`[data-tab=${tab}]`).focus(); return; }
  const id = b.dataset.del || b.dataset.end;
  if (!id) return;
  // Två tryck i stället för en fråga i ett fönster.
  if (b.dataset.del && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ta bort helt?'; return; }
  b.disabled = true;
  try { await call('adminLedger', { do: b.dataset.del ? 'remove' : 'end', id }); await load(); } catch { b.disabled = false; b.textContent = 'Gick inte, försök igen'; }
});
main.addEventListener('toggle', (e) => { if (e.target.id === 'accounts') { accountsOpen = e.target.open; if (accountsOpen) openAccounts(); } }, true);
main.addEventListener('change', (e) => {
  if (e.target.id === 'usemonth') { useMonth = e.target.value; draw(); document.getElementById('usemonth').focus(); return; }
  if (e.target.id === 'period') { period = e.target.value; draw(); }
  if (e.target.id === 'test') { test = e.target.checked; load(); }
});
main.addEventListener('submit', async (e) => {
  if (e.target.id !== 'add') return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), [kind, cat] = v.cat.split(':'), err = document.getElementById('adderr');
  const amount = Math.round(Number(v.amount.replace(/[\s\u00a0]|kr/g, '').replace(',', '.')) * 100);
  const say = (t) => { err.hidden = false; err.textContent = t; };
  if (!(amount > 0)) return say('Skriv beloppet med siffror, till exempel 1250.');
  if (demo) return say('Det här är exempelsidan, så inget sparas.');
  const btn = e.target.querySelector('button'); btn.disabled = true;
  try { await call('adminLedger', { do: 'save', row: { kind, cat, text: v.text, amount, every: v.every, from: v.from } }); await load(); } catch { btn.disabled = false; say('Det gick inte att spara. Försök igen.'); }
});
out.onclick = () => fb.a.signOut(fb.auth);
addEventListener('hashchange', () => location.reload());

if (location.protocol === 'http:' && !local) location.replace(location.href.replace('http:', 'https:'));
else if (demo) {
  document.body.insertAdjacentHTML('afterbegin', '<div class="demo">Exempel med påhittade siffror. <a href="#">Till inloggningen</a></div>');
  const { sample } = await import('./admin-exempel.js');
  data = sample();
  draw();
} else {
  main.innerHTML = '<p class="lead" role="status">Hämtar …</p>';
  try {
    await connect();
    fb.a.onAuthStateChanged(fb.auth, (user) => { data = null; tab = 'start'; out.hidden = !user; if (user) load(); else viewLogin(); });
  } catch { page('Ingen kontakt med nätet', 'Ladda om sidan när du har nät igen.'); }
}
