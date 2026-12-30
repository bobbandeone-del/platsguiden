// Räknar hur många som använder appen. Ren logik, så att den går att testa. Telefonens del ligger i rakna.js.
//
//   stats/d_ÅÅÅÅ-MM-DD   { open, yes, people }   en dag
//   stats/w_ÅÅÅÅ-MM-DD   { open, yes, people }   veckan som börjar den måndagen
//   stats/m_ÅÅÅÅ-MM      { open, yes, people }   en månad
//
// open   = gånger appen har öppnats, av alla. Där vet vi inte om det är samma person flera gånger.
// yes    = de av gångerna som kommer från någon som har sagt ja till att räknas
// people = personer som har sagt ja, en gång per dag, vecka och månad. Telefonen håller själv reda på om den redan är räknad,
//          så vi får aldrig något id. Bara summor sparas: inget om vem, var eller vilken telefon.
// firestore.rules nekar stats för alla. Bara servern skriver, och bara adminsidan läser.

const DAY = 86400000;
const dayOf = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(ms));
const back = (day, n) => new Date(Date.parse(day) - n * DAY).toISOString().slice(0, 10);
const monday = (day) => back(day, (new Date(day).getUTCDay() + 6) % 7);
const monthsBack = (day, n) => { const [y, m] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };
// Så många öppningar tar en server emot per dag, så att ingen kan driva upp kostnaden med påhittade anrop.
const CAP = 20000;

export function makeCount({ db, inc, now = () => Date.now(), cap = CAP }) {
  let day = '', n = 0;
  // j i stället för y: svarade ja nyss, efter att öppningen redan har räknats.
  // body: '' = har inte sagt ja. 'y' = har sagt ja, följt av d, w och m för det som är första gången den dagen, veckan eller månaden.
  async function hit(body) {
    if (typeof body !== 'string' || !/^([yj]d?w?m?)?$/.test(body)) return false;
    const today = dayOf(now());
    if (today !== day) { day = today; n = 0; }
    if (++n > cap) return false;
    const b = db.batch();
    for (const [k, id] of [['d', today], ['w', monday(today)], ['m', today.slice(0, 7)]]) {
      b.set(db.collection('stats').doc(`${k}_${id}`), { ...(body[0] === 'j' ? {} : { open: inc(1) }), ...(body ? { yes: inc(1) } : {}), ...(body.includes(k) ? { people: inc(1) } : {}) }, { merge: true });
    }
    await b.commit();
    return true;
  }
  return { hit };
}

// Det adminsidan visar: 30 dagar, 12 veckor och 12 månader, äldst först. Dagar före den första räkningen tas inte med.
export async function visits(db, now) {
  const today = dayOf(now), week = monday(today);
  const lists = {
    d: Array.from({ length: 30 }, (_, i) => back(today, 29 - i)),
    w: Array.from({ length: 12 }, (_, i) => back(week, 7 * (11 - i))),
    m: Array.from({ length: 12 }, (_, i) => monthsBack(today, 11 - i)),
  };
  const out = {};
  for (const [k, ids] of Object.entries(lists)) {
    const docs = await db.getAll(...ids.map((id) => db.collection('stats').doc(`${k}_${id}`)));
    const all = docs.map((d, i) => ({ k: ids[i], open: 0, yes: 0, people: 0, ...d.data() })), first = all.findIndex((r) => r.open);
    out[k] = first < 0 ? [] : all.slice(first);
  }
  return out;
}
