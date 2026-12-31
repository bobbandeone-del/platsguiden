// Räknar hur många som använder appen och hur den används, så lite som möjligt om var och en. Serverns del ligger i firebase/admin/count.js.
//
// Alla: när appen öppnas skickas ett tomt meddelande. Inget läses eller sparas i telefonen för det, och inget skickas med.
// Bara den som har sagt ja:
//   Telefonen sparar vilken dag, vecka och månad den senast räknades, och skickar "första gången i dag". Så räknas man en gång
//   utan att vi får något id. Lagen (9 kap. 28 § LEK) kräver ett ja för att spara något i telefonen för statistik.
//   När appen läggs undan skickas hur länge den användes och vad som användes, en gång per sak och öppning (used).
//   Listan ligger bara i minnet. Servern lägger ihop allas till summor och sparar aldrig vad som hör ihop.
// Skicka aldrig position, ortnamn, sökord, frågor eller annat som någon har skrivit. Spel för barn räknas bara som "barn".
// Svaret sparas i telefonen, följer inte med kontot och ändras under ⚙.
// Ändras något här: ändra också frågan (countCard i app.js) och integritet.html, och fråga igen om det är mer än folk har sagt ja till.

const KEY = 'rakna', LAST = 'rakna-senast';
// Den första frågan (30 dec 2026) gällde bara antalet personer, och sparade 'ja'. Det räcker inte för det här, så de får frågan igen.
const YES = 'ja2';
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const SERVER = local ? 'http://127.0.0.1:5001/platsguiden/europe-north1/countOpen' : 'https://europe-north1-platsguiden.cloudfunctions.net/countOpen';
const PAUSE = 30 * 60000; // borta så länge räknas som en ny öppning
const IDLE = 2 * 60000; // framme men orörd och tyst så länge: då räknas inte tiden

export const countAnswer = () => ({ [YES]: 'ja', nej: 'nej' })[localStorage.getItem(KEY)] || ''; // '' = inte svarat, 'ja' eller 'nej'
const said = () => countAnswer() === 'ja';
export function setCount(yes) {
  localStorage.setItem(KEY, yes ? YES : 'nej');
  if (!yes) { localStorage.removeItem(LAST); fresh(); return; }
  fresh(); start();
  return send(true, 'j'); // öppningen är redan räknad
}

function periods() {
  const d = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date()), t = new Date(d);
  t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7);
  return { d, w: t.toISOString().slice(0, 10), m: d.slice(0, 7) };
}
const off = () => navigator.onLine === false || (local && !localStorage.getItem('fb-emu'));
const post = (body) => fetch(SERVER, { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true });
// Ett i taget: den som säger ja medan öppningen fortfarande skickas ska också räknas
let queue = Promise.resolve();
const send = (yes, kind) => (queue = queue.then(() => opened(yes, kind)));
async function opened(yes, kind = 'y') {
  if ((yes && !said()) || off()) return;
  try {
    let body = '', now = null;
    if (yes) {
      let last = {};
      try { last = JSON.parse(localStorage.getItem(LAST)) || {}; } catch { /* trasigt: räknas på nytt */ }
      now = periods();
      body = `${kind}${['d', 'w', 'm'].filter((k) => last[k] !== now[k]).join('')}`;
    }
    const r = await post(body);
    if (r.ok && now && said()) localStorage.setItem(LAST, JSON.stringify(now));
  } catch { /* utan nät räknas man inte */ }
}

// ---------- Hur appen används ----------

let ctx = null; // { lang, view, busy, speaking } från app.js
let seen, todo, ms, sent, last, touched, errors;
function fresh() { seen = new Set(); todo = []; ms = sent = errors = 0; last = touched = Date.now(); }
fresh();
// Något har använts. Räknas högst en gång per öppning. Nycklarna står i firebase/admin/count.js, som slänger allt annat.
export function used(key) {
  if (!said() || seen.has(key)) return;
  seen.add(key); todo.push(key);
}
function start() { if (ctx) { used('m.0'); used(`l.${ctx.lang()}`); used(`v.${ctx.view()}`); } }
function add(step) { ms += step; for (const m of [1, 5, 15, 60]) if (ms >= m * 60000) used(`m.${m}`); }
function tick() {
  const now = Date.now(), step = Math.min(now - last, 60000);
  last = now;
  if (!said() || !(document.visibilityState === 'hidden' ? ctx.speaking() : now - touched < IDLE || ctx.busy())) return;
  add(step);
  if (ms - sent > 10 * 60000) flush(); // stängs appen tvärt försvinner högst tio minuter
}
function flush() {
  const s = Math.round((ms - sent) / 1000);
  if (!said() || off() || (!todo.length && s < 5)) return;
  const k = todo.splice(0, 60);
  sent = ms;
  post(`u${JSON.stringify({ s, k })}`).catch(() => {});
}
// Bara var i vår egen kod det gick fel och vilken sorts fel. Aldrig felets text, för där kan det stå något någon har skrivit.
function failed(e) {
  if (!said() || errors >= 5 || !(e instanceof Error) || e.name === 'AbortError' || /fetch|network|load failed|HTTP \d/i.test(e.message)) return;
  const at = /\/([a-z0-9-]+\.js)\?v=(\d+):(\d+)/.exec(e.stack || '');
  if (!at) return;
  errors++;
  used(`e.${at[1]} ${at[2]}:${at[3]} ${/^[A-Za-z]{1,30}$/.test(e.name) ? e.name : 'Error'}`);
}

export function initCount(c) {
  ctx = c;
  let away = 0;
  send(said());
  start();
  for (const t of ['pointerdown', 'keydown', 'scroll']) addEventListener(t, () => { touched = Date.now(); }, { capture: true, passive: true });
  addEventListener('error', (e) => failed(e.error));
  addEventListener('unhandledrejection', (e) => failed(e.reason));
  setInterval(tick, 15000);
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { away = Date.now(); if (said() && (away - touched < IDLE || ctx.busy())) add(Math.min(away - last, 60000)); last = away; flush(); return; }
    tick(); touched = Date.now(); // lyssnade man med skärmen släckt räknas det
    if (away && Date.now() - away > PAUSE && !ctx.speaking()) { flush(); fresh(); send(said()); start(); }
    away = 0;
  });
}
