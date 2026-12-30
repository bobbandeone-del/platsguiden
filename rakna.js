// Räknar hur många som använder appen, så lite som möjligt om var och en. Serverns del ligger i firebase/admin/count.js.
//
// Alla: när appen öppnas skickas ett tomt meddelande. Inget läses eller sparas i telefonen för det, och inget skickas med.
// Bara den som har sagt ja: telefonen sparar vilken dag, vecka och månad den senast räknades, och skickar "första gången i dag".
//   Så räknas man en gång utan att vi får något id. Lagen (9 kap. 28 § LEK) kräver ett ja för att spara något i telefonen
//   för statistik, därför frågar appen. Svaret sparas i telefonen, följer inte med kontot och ändras under ⚙.
// Ändras något här: ändra också integritet.html.

const KEY = 'rakna', LAST = 'rakna-senast';
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const SERVER = local ? 'http://127.0.0.1:5001/platsguiden/europe-north1/countOpen' : 'https://europe-north1-platsguiden.cloudfunctions.net/countOpen';
const PAUSE = 30 * 60000; // borta så länge räknas som en ny öppning

export const countAnswer = () => localStorage.getItem(KEY) || ''; // '' = inte svarat, 'ja' eller 'nej'
export function setCount(yes) {
  localStorage.setItem(KEY, yes ? 'ja' : 'nej');
  if (yes) return send(true, 'j'); // öppningen är redan räknad
  localStorage.removeItem(LAST);
}

function periods() {
  const d = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date()), t = new Date(d);
  t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7);
  return { d, w: t.toISOString().slice(0, 10), m: d.slice(0, 7) };
}
// Ett i taget: den som säger ja medan öppningen fortfarande skickas ska också räknas
let queue = Promise.resolve();
const send = (yes, kind) => (queue = queue.then(() => post(yes, kind)));
async function post(yes, kind = 'y') {
  if ((yes && countAnswer() !== 'ja') || navigator.onLine === false || (local && !localStorage.getItem('fb-emu'))) return;
  try {
    let body = '', now = null;
    if (yes) {
      let last = {};
      try { last = JSON.parse(localStorage.getItem(LAST)) || {}; } catch { /* trasigt: räknas på nytt */ }
      now = periods();
      body = `${kind}${['d', 'w', 'm'].filter((k) => last[k] !== now[k]).join('')}`;
    }
    const r = await fetch(SERVER, { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true });
    if (r.ok && now && countAnswer() === 'ja') localStorage.setItem(LAST, JSON.stringify(now));
  } catch { /* utan nät räknas man inte */ }
}
export function initCount() {
  let away = 0;
  send(countAnswer() === 'ja');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { away = Date.now(); return; }
    if (away && Date.now() - away > PAUSE) send(countAnswer() === 'ja');
    away = 0;
  });
}
