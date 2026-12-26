// Betald röst och AI: vem som får använda, och hur mycket det får kosta.
// Ren logik utan Firebase-omslag. index.js kopplar in den, ai.js gör själva anropen till Google.
//
//   config/premium            { on, test, dayCap, trialCap, rate, voices }
//                             on = alla, test = bara granskare och de som har fått tillgång. Saknas dokumentet är allt avstängt.
//                             dayCap = högsta kostnad per dygn för hela appen, trialCap = per månad för alla prov (kronor)
//                             rate = kronor per dollar, räkna högt. voices = { 'sv-SE': röstnamn } om en viss röst ska användas
//   access/{uid}              { paid: { id, plan, until, pot, spent, monthCap, month, monthSpent }, trial: { used, chars } }
//   grants/{id}               finns = betalningen eller gåvan är redan inlagd
//   meter/{dag eller prov}_N  vad hela appen har kostat, delat på flera dokument så att många kan använda den samtidigt
//
// Alla belopp i databasen är i miljondels kronor (utom i config). Före varje anrop reserveras det mesta det kan kosta,
// och efteråt rättas summan till den verkliga kostnaden. Därför kan flera anrop samtidigt inte gå över potten.

export const KR = 1e6;
const DAY = 86400000;
export const PLANS = {
  week: { days: 7, pot: 10 * KR, monthCap: null },
  month: { days: 31, pot: 15 * KR, monthCap: null },
  year: { days: 366, pot: 100 * KR, monthCap: 20 * KR },
};
export const TRIAL_STORIES = 5;
const DEFAULTS = { dayCap: 50, trialCap: 100, rate: 12 };
export const SHARDS = 10;

export class UsageError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}
export const fail = (code, reason) => { throw new UsageError(code, reason); };
const spentOut = (reason) => fail('resource-exhausted', reason);

export function makeUsage({ db, now = () => Date.now(), random = Math.random }) {
  const doc = (c, id) => db.collection(c).doc(id);
  const local = (len) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(now())).slice(0, len);
  const day = () => local(10), month = () => local(7);

  async function config() {
    const c = { ...DEFAULTS, ...(await doc('config', 'premium').get()).data() };
    if (c.on !== true && c.test !== true) fail('failed-precondition', 'closed');
    for (const k of Object.keys(DEFAULTS)) if (!(Number.isFinite(c[k]) && c[k] > 0)) fail('failed-precondition', 'closed');
    return c;
  }

  // Reserverar kostnaden, eller nekar med en orsak: closed, login, paid (kräver betalning), trial, pot, month, day.
  // kind: 'story' | 'speak' | 'other'. chars = antal tecken som ska läsas upp.
  async function reserve(user, { kind, cost, chars = 0 }) {
    const cfg = await config();
    if (!(Number.isInteger(cost) && cost > 0)) throw new Error('kostnad saknas');
    const start = Math.floor(random() * SHARDS);
    for (let i = 0; ; i++) {
      const shard = (start + i) % SHARDS;
      try { return await db.runTransaction((tx) => attempt(tx, cfg, user, { kind, cost, chars }, shard)); } catch (e) {
        // Den här delen av taket är full. Taket är nått först när alla delar är det.
        if (!(e instanceof UsageError) || !e.full || i === SHARDS - 1) throw e;
      }
    }
  }
  async function attempt(tx, cfg, user, { kind, cost, chars }, shard) {
    const ref = doc('access', user.uid);
    const a = (await tx.get(ref)).data() || {};
    const meters = [{ ref: doc('meter', `${day()}_${shard}`), cap: cfg.dayCap, reason: 'day' }];
    const update = {}, r = { uid: user.uid, kind, cost, chars };
    if (a.paid && a.paid.until > now()) {
      const p = { ...a.paid };
      if (p.month !== month()) { p.month = month(); p.monthSpent = 0; }
      if (p.spent + cost > p.pot) spentOut('pot');
      if (p.monthCap && p.monthSpent + cost > p.monthCap) spentOut('month');
      p.spent += cost; p.monthSpent += cost;
      update.paid = p;
      Object.assign(r, { paid: p.id, month: p.month });
    } else {
      if (cfg.on !== true && !(await tx.get(doc('admins', user.uid))).exists) fail('failed-precondition', 'closed');
      // Utan bekräftad e-post går det att skapa hur många konton som helst för att få nya prov.
      if (!user.verified) fail('failed-precondition', 'verify');
      const t = { used: 0, chars: 0, ...a.trial };
      if (kind === 'story') { if (t.used >= TRIAL_STORIES) spentOut('trial'); t.used++; }
      else if (kind === 'speak') { if (t.chars < chars) fail('permission-denied', 'paid'); t.chars -= chars; }
      else fail('permission-denied', 'paid');
      update.trial = t;
      meters.push({ ref: doc('meter', `prov-${month()}_${shard}`), cap: cfg.trialCap, reason: 'trials' });
    }
    for (const m of meters) m.spent = (await tx.get(m.ref)).data()?.spent || 0;
    for (const m of meters) if (m.spent + cost > (m.cap * KR) / SHARDS) throw Object.assign(new UsageError('resource-exhausted', m.reason), { full: true });
    for (const m of meters) tx.set(m.ref, { spent: m.spent + cost, at: now() });
    tx.set(ref, update, { merge: true });
    r.meters = meters.map((m) => m.ref.id);
    return r;
  }

  // Rättar till den verkliga kostnaden. speech = tecken som ett prov får läsa upp med naturlig röst.
  // failed = Google svarade nej, så inget kostade och provet räknas inte.
  const settle = (r, { actual = 0, speech = 0, failed = false }) => db.runTransaction(async (tx) => {
    const ref = doc('access', r.uid), a = (await tx.get(ref)).data() || {};
    const meters = [];
    for (const id of r.meters) { const m = doc('meter', id); meters.push([m, (await tx.get(m)).data()?.spent || 0]); }
    const diff = (failed ? 0 : Math.ceil(actual)) - r.cost;
    for (const [m, spent] of meters) tx.set(m, { spent: Math.max(0, spent + diff), at: now() });
    if (r.paid) {
      if (a.paid?.id !== r.paid) return null; // ny period hann börja
      const p = { ...a.paid, spent: Math.max(0, a.paid.spent + diff) };
      if (p.month === r.month) p.monthSpent = Math.max(0, p.monthSpent + diff);
      tx.set(ref, { paid: p }, { merge: true });
      return null;
    }
    const t = { used: 0, chars: 0, ...a.trial };
    if (failed) { if (r.kind === 'story') t.used = Math.max(0, t.used - 1); else t.chars += r.chars; }
    else t.chars += speech;
    tx.set(ref, { trial: t }, { merge: true });
    return t;
  });

  // Kör ett anrop inom potten. run() ger { cost, speech, ...svar }. Fel med refused = true betyder att Google inte tog betalt.
  // Vid andra fel, till exempel avbrott, är det okänt om det kostade. Då ligger reservationen kvar.
  async function spend(user, need, run) {
    const r = await reserve(user, need);
    let out;
    try { out = await run(); } catch (e) {
      if (e.refused) await settle(r, { failed: true });
      throw e;
    }
    const { cost, speech = 0, ...rest } = out;
    const trial = await settle(r, { actual: cost, speech });
    return trial ? { ...rest, trial } : rest;
  }

  // Lägger in en betald period. id är betalningens id, så att samma betalning aldrig räknas två gånger.
  // Köper man mer medan en period pågår läggs tid och pott ihop.
  const grant = async (uid, plan, id) => {
    if (!Object.hasOwn(PLANS, plan)) fail('invalid-argument', 'plan');
    const p = PLANS[plan];
    return db.runTransaction(async (tx) => {
      const g = doc('grants', id), ref = doc('access', uid);
      const [seen, cur] = [await tx.get(g), await tx.get(ref)];
      if (seen.exists) return false;
      const old = cur.data()?.paid, active = old && old.until > now();
      tx.set(g, { uid, plan, at: now() });
      tx.set(ref, { paid: {
        id, plan,
        until: (active ? old.until : now()) + p.days * DAY,
        pot: p.pot + (active ? Math.max(0, old.pot - old.spent) : 0), spent: 0,
        monthCap: active && !old.monthCap ? null : p.monthCap,
        month: month(), monthSpent: 0,
      } }, { merge: true });
      return true;
    });
  };

  return { config, spend, reserve, settle, grant };
}
