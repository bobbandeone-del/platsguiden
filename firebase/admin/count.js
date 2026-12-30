// Räknar hur många som använder appen. Ren logik, så att den går att testa. Telefonens del ligger i rakna.js.
//
//   stats/d_ÅÅÅÅ-MM-DD   { open, yes, people }   en dag
//   stats/w_ÅÅÅÅ-MM-DD   { open, yes, people }   veckan som börjar den måndagen
//   stats/m_ÅÅÅÅ-MM      { open, yes, people }   en månad
//
// open   = gånger appen har öppnats, av alla. Där vet vi inte om det är samma person flera gånger.
// yes    = de av gångerna som kommer från någon som har sagt ja till att räknas
//   stats/u_ÅÅÅÅ-MM      { sec, k: { nyckel: antal } }   så används appen den månaden, bara från dem som har sagt ja
//
// people = personer som har sagt ja, en gång per dag, vecka och månad. Telefonen håller själv reda på om den redan är räknad,
//          så vi får aldrig något id. Bara summor sparas: inget om vem, var eller vilken telefon.
// sec    = hur många sekunder appen har använts sammanlagt
// k      = i hur många öppningar något användes. Se KEYS. Varje sak läggs till för sig, så det går inte att se vad som hör ihop.
// firestore.rules nekar stats för alla. Bara servern skriver, och bara adminsidan läser.

const DAY = 86400000;
const dayOf = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(ms));
const back = (day, n) => new Date(Date.parse(day) - n * DAY).toISOString().slice(0, 10);
const monday = (day) => back(day, (new Date(day).getUTCDay() + 6) % 7);
const monthsBack = (day, n) => { const [y, m] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };
// Så många öppningar tar en server emot per dag, så att ingen kan driva upp kostnaden med påhittade anrop.
const CAP = 20000;

// Nycklarna telefonen får skicka (used i rakna.js). Allt annat slängs, så att inget oväntat kan hamna i databasen.
const KEYS = [
  /^m\.(0|1|5|15|60)$/, // öppningar som mättes (0), och de som varade minst så många minuter
  /^l\.[a-z]{2}$/, // språk
  /^v\.(har|historia|sevart|resa|upplev|skapa|fraga|mat|land|goda|spel)$/, // flikar
  /^f\.(guide|korlage|ai|foto|rutt|utflykt|promenad|quiz|inlogg|konto|sparat|skapat|gruppspel)$/, // funktioner
  /^g\.(barn|flaskan|vemsade|forfesten|dejten|saganattbussen|sagafyren)$/, // spel. Allt för barn är en enda nyckel
  /^e\.[a-z0-9-]{1,30}\.js \d{1,5}:\d{1,6} [A-Za-z]{1,30}$/, // fel: fil, version, rad och sort
];
// Upplevelser: hur långt de har kommit. De som inte är publika räknas ihop som 'egen'.
const TOUR = /^t\.([A-Za-z0-9_-]{1,60})\.(\d\d?|slut)$/;
const MAX_ERRORS = 200; // olika fel per dag och server

export function makeCount({ db, inc, now = () => Date.now(), cap = CAP }) {
  let day = '', n = 0, errors = new Set(), live = { at: 0, ids: new Set() };
  // Bara upplevelser som är publicerade för alla får synas med sitt id.
  async function isLive(id) {
    if (now() - live.at > 10 * 60000) live = { at: now(), ids: new Set((await db.collection('market').where('status', '==', 'live').select('audience').get()).docs.filter((d) => d.data().audience !== 'invited').map((d) => d.id)) };
    return live.ids.has(id);
  }
  // Så används appen: 'u' och { s: sekunder, k: [nycklar] }.
  async function use(text) {
    let d;
    try { d = JSON.parse(text); } catch { return false; }
    if (!Number.isInteger(d?.s) || d.s < 0 || d.s > 4 * 3600 || !Array.isArray(d.k) || d.k.length > 60) return false;
    const k = {};
    for (const raw of d.k) {
      if (typeof raw !== 'string') return false;
      const t = TOUR.exec(raw), key = t && !(await isLive(t[1])) ? `t.egen.${t[2]}` : raw;
      if (!t && !KEYS.some((re) => re.test(raw))) continue;
      if (raw.startsWith('e.')) { if (!errors.has(raw) && errors.size >= MAX_ERRORS) continue; errors.add(raw); }
      k[key] = inc(1);
    }
    await db.collection('stats').doc(`u_${dayOf(now()).slice(0, 7)}`).set({ sec: inc(d.s), ...(Object.keys(k).length ? { k } : {}) }, { merge: true }); // en tom k skulle radera månadens summor
    return true;
  }
  // j i stället för y: svarade ja nyss, efter att öppningen redan har räknats.
  // body: '' = har inte sagt ja. 'y' = har sagt ja, följt av d, w och m för det som är första gången den dagen, veckan eller månaden.
  async function hit(body) {
    const using = typeof body === 'string' && body[0] === 'u';
    if (!using && (typeof body !== 'string' || !/^([yj]d?w?m?)?$/.test(body))) return false;
    const today = dayOf(now());
    if (today !== day) { day = today; n = 0; errors = new Set(); }
    if (++n > cap) return false;
    if (using) return use(body.slice(1));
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
  // Så används appen, månad för månad, äldst först. Månader utan mätning tas inte med.
  const use = await db.getAll(...lists.m.map((id) => db.collection('stats').doc(`u_${id}`)));
  out.use = use.map((d, i) => ({ m: lists.m[i], sec: 0, k: {}, ...d.data() })).filter((r) => r.k['m.0']);
  return out;
}
