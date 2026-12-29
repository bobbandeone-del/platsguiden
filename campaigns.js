// Kampanjer: vilka som gäller, när, och vad en tur kostar under dem. Ren logik utan databas och nät.
// Filen finns i två likadana kopior: här (servern bestämmer priset) och campaigns.js i appen (visar det).
// Ändra här och kopiera; testet jämför dem.
//
//   config/campaigns  { on, list: { [id]: { on, pct, from, to } }, own: [{ id, name, from, to, pct, on }], ran, at }
//     on = huvudströmbrytaren, list = ändringar mot CALENDAR, own = egna kampanjer med fasta datum,
//     ran = kampanjer som har körts nyligen, at = senast sparad. Skrivs bara av servern (saveCampaigns).
//   market/{tur}      offers = skaparen är med, prices = [{ p, at }] priser som har gällt
//
// Ärliga rabatter: rabatten räknas alltid på turens lägsta pris de senaste 30 dagarna före kampanjen
// (7 a § prisinformationslagen), och det går alltid minst 30 dagar mellan två kampanjer. Annars skulle det
// lägsta priset vara den förra kampanjens. En kampanj som ligger för tätt börjar senare eller hoppas över.

export const GAP = 30, MAX_LEN = 31, MIN_PCT = 5, MAX_PCT = 50, MAX_OWN = 20;
const DAY = 86400000;

// ---------- Datum, alltid svensk tid ----------

const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' });
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' });
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const dayOf = (t) => fmt.format(t);                               // tidpunkt till "2027-11-22"
export const midnight = (d) => { const t = Date.parse(`${d}T00:00:00Z`); return t - Number(hour.format(t)) * 3600000; };
export const addDays = (d, n) => iso(Date.parse(`${d}T00:00:00Z`) + n * DAY);
const isDay = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && iso(Date.parse(d)) === d;
const isMonthDay = (d) => typeof d === 'string' && isDay(`2027-${d}`);

export function easter(y) { // påskdagen (Gauss/Meeus)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}
// Black Friday är dagen efter den fjärde torsdagen i november. Veckan är måndag till söndag.
export function blackWeek(y) {
  const first = new Date(Date.UTC(y, 10, 1)).getUTCDay(), friday = 1 + ((4 - first + 7) % 7) + 21 + 1, d = `${y}-11-${friday}`;
  return [addDays(d, -4), addDays(d, 2)];
}

// Färdig kalender. pct och on är utgångsläget; from och to (månad-dag) går att ändra, de rörliga räknas ut.
export const CALENDAR = [
  { id: 'pask', name: 'Påsk', on: false, pct: 15, days: (y) => [addDays(easter(y), -3), addDays(easter(y), 1)] },
  { id: 'sommar', name: 'Sommar', on: true, pct: 20, from: '07-01', to: '07-14' },
  { id: 'black', name: 'Black Week', on: true, pct: 30, days: blackWeek },
  { id: 'jul', name: 'Julklappar', on: false, pct: 20, from: '12-10', to: '12-24' },
  { id: 'nyar', name: 'Mellandagar', on: true, pct: 25, from: '12-26', to: '01-06' },
];
export const settingsOf = (cfg) => CALENDAR.map((c) => ({ ...c, ...(cfg?.list?.[c.id] || {}) }));

// ---------- Vilka kampanjer som gäller ----------

// Alla kampanjer från det att inställningarna sparades till och med nästa år, i tidsordning.
// moved = börjar senare än valt, dropped = får inte plats, för att det måste gå 30 dagar efter den förra.
export function schedule(cfg, now = Date.now()) {
  if (cfg?.on !== true) return [];
  const at = cfg.at || 0, ran = cfg.ran || [], list = [];
  const add = (c, y, from, to) => {
    const key = `${c.id}-${y}`, wanted = midnight(from), cont = ran.find((r) => r.key === key && r.end === at);
    let end = midnight(addDays(to, 1));
    if (cont) end = Math.min(end, midnight(addDays(dayOf(cont.start), MAX_LEN)));
    if (end > at) list.push({ key, id: c.id, name: c.name, pct: c.pct, wanted, end, cont });
  };
  const y0 = Number(dayOf(at || now).slice(0, 4)) - 1, y1 = Number(dayOf(now).slice(0, 4)) + 1;
  for (const c of settingsOf(cfg)) if (c.on) for (let y = y0; y <= y1; y++) {
    const [from, to] = c.days ? c.days(y) : [`${y}-${c.from}`, `${c.to < c.from ? y + 1 : y}-${c.to}`];
    add(c, y, from, to);
  }
  for (const c of cfg.own || []) if (c.on) add(c, c.from.slice(0, 4), c.from, c.to);
  // Den som redan pågår behåller sin plats. Övriga får vänta tills det har gått 30 hela dagar.
  list.sort((a, b) => (b.cont ? 1 : 0) - (a.cont ? 1 : 0) || a.wanted - b.wanted || a.end - b.end);
  let free = 0;
  const block = (end) => { const d = dayOf(end); free = Math.max(free, midnight(addDays(d, midnight(d) === end ? GAP : GAP + 1))); };
  for (const r of ran) if (r.end !== at || !list.some((c) => c.cont === r)) block(r.end);
  return list.map(({ cont, ...c }) => {
    const from = Math.max(c.wanted, at), start = cont ? cont.start : Math.max(from, free);
    if (start >= c.end) return { ...c, start: c.wanted, dropped: true };
    block(c.end);
    return { ...c, start, ...(!cont && start > from ? { moved: true } : {}) };
  }).sort((a, b) => a.start - b.start);
}
export const active = (cfg, now = Date.now()) => schedule(cfg, now).find((c) => !c.dropped && c.start <= now && now < c.end) || null;

// ---------- Priset på en tur ----------

// Lägsta pris från 30 dagar före kampanjen och fram till nu. 0 = har inte varit till salu så länge.
function lowest(tour, start, now) {
  const log = tour.prices || [], from = start - GAP * DAY;
  if (!log.length || log[0].at > from) return 0;
  const used = log.filter((e, i) => e.at <= now && (log[i + 1]?.at ?? Infinity) > from).map((e) => e.p);
  return Math.min(tour.price, ...used);
}
// Rabatterat belopp, avrundat till köparens fördel: kronor och belopp från 100 till hela, andra valutor till tiondelar (3,70 $).
// Hela dollar skulle göra 25 % av 25 $ till 28 %, och då lönar det sig att byta språk innan man köper.
export const cut = (price, pct, currency = 'sek') => { const step = /^sek$/i.test(currency) || price >= 100 ? 100 : 10; return (Math.floor((price * (100 - pct)) / step) * step) / 100; };

// Kampanjpriset för en tur just nu, eller null. full = lägsta pris de senaste 30 dagarna, det som visas överstruket.
export function offer(tour, cfg, now = Date.now()) {
  if (tour?.offers !== true || !(tour.price > 0)) return null;
  const c = active(cfg, now), full = c && lowest(tour, c.start, now);
  return full ? { key: c.key, id: c.id, name: c.name, pct: c.pct, end: c.end, full, price: cut(full, c.pct) } : null;
}

// ---------- Ändra inställningarna ----------

export class CampaignError extends Error { constructor(reason) { super(reason); this.reason = reason; } }
const fail = (r) => { throw new CampaignError(r); };

// Gör ett nytt dokument av det som administratören har fyllt i. Vad som har körts bestäms här, aldrig av webbsidan.
export function update(prev, input, now = Date.now()) {
  const pct = (v) => (Number.isInteger(v) && v >= MIN_PCT && v <= MAX_PCT ? v : fail('pct'));
  const length = (from, to) => { const n = (Date.parse(to) - Date.parse(from)) / DAY + 1; if (n < 1 || n > MAX_LEN) fail('dates'); };
  const list = {}, own = [];
  for (const c of CALENDAR) {
    const v = { ...c, ...(input?.list?.[c.id] || {}) };
    list[c.id] = { on: v.on === true, pct: pct(v.pct) };
    if (c.days) continue;
    if (!isMonthDay(v.from) || !isMonthDay(v.to)) fail('dates');
    length(`2027-${v.from}`, `${v.to < v.from ? 2028 : 2027}-${v.to}`);
    Object.assign(list[c.id], { from: v.from, to: v.to });
  }
  for (const v of input?.own || []) {
    if (own.length >= MAX_OWN || !/^[a-z0-9]{6,12}$/.test(v?.id) || CALENDAR.some((c) => c.id === v.id) || own.some((o) => o.id === v.id)) fail('own');
    const name = String(v.name || '').trim().slice(0, 40);
    if (!name) fail('name');
    if (!isDay(v.from) || !isDay(v.to)) fail('dates');
    length(v.from, v.to);
    own.push({ id: v.id, name, from: v.from, to: v.to, pct: pct(v.pct), on: v.on === true });
  }
  const old = schedule(prev, now).filter((c) => !c.dropped && c.start < now);
  const ran = [...(prev?.ran || []).filter((r) => !old.some((c) => c.key === r.key)), ...old.map((c) => ({ key: c.key, start: c.start, end: Math.min(c.end, now) }))]
    .filter((r) => r.end > now - 2 * GAP * DAY);
  const next = { on: input?.on === true, list, own, ran, at: now };
  // Medan en kampanj pågår får rabatten höjas men inte sänkas, annars stämmer inte det utlovade priset.
  const was = active(prev, now), is = active(next, now);
  if (was && is && was.key === is.key && is.pct < was.pct) fail('running');
  return next;
}
