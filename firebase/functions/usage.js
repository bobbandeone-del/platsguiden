// Betald röst och AI: vem som får använda, och hur mycket det får kosta.
// Ren logik utan Firebase-omslag. index.js kopplar in den, ai.js gör själva anropen till Google.
//
//   config/premium            { on, test, dayCap, trialCap, rate, voices, sell, company }
//                             on = alla, test = bara granskare och de som har fått tillgång. Saknas dokumentet är allt avstängt.
//                             sell, company = försäljning, se passes.js
//                             dayCap = högsta kostnad per dygn för hela appen, trialCap = per månad för alla prov (kronor)
//                             rate = kronor per dollar, räkna högt. voices = { 'sv-SE': röstnamn } om en viss röst ska användas
//   admins/{uid}              owner: true = ägaren, som har allt utan köp och utan pott. Bara dayCap gäller, som skydd mot fel
//   access/{uid}              { test: när en testares fria tillgång tar slut (kostnaden tar oftast slut först, se paid.pot), paid: { id, plan, until, pot, spent, monthCap, month, monthSpent }, trial: { ms, last, used, story, spent },
//                               extra: { id, until, pot, spent } = påfyllning, används när den vanliga potten eller månadens del är slut }
//                             trial = provtimmen: ms = använd tid, last = senaste anropet, used = antal berättelser, story = senaste berättelsen
//   grants/{id}               finns = betalningen eller gåvan är redan inlagd. added = tiden den gav, revoked = återkallad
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
// Påfyllning (Robert 31 december 2026): 29 kr ger 8 kr i pott. Efter moms, kortavgift och Google är ungefär 13 kr kvar.
export const EXTRA = { days: 365, pot: 8 * KR };
// Provet, en gång per konto: allt ingår i en timme. Tiden räknas mellan anropen, men en paus på mer än GAP räknas inte,
// så att timmen inte går åt medan bilen står parkerad. stories och pot skyddar saldot. Samma tider finns i app.js.
export const TRIAL = { ms: 3600000, gap: 30 * 60000, read: 2 * 60000, stories: 20, pot: 2 * KR };
// Testare som ägaren ger fri tillgång. Gränsen är kostnaden: TEST_KR kronor per person om inget annat är valt.
// När potten är slut nekas det som kostar. Upplevelserna är öppna tills ägaren avslutar, dock högst ett år.
export const TEST_KR = 20, TEST_MAX = 50, TEST_DAYS = 365;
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

  // Reserverar kostnaden, eller nekar med en orsak: closed, login, trial (provet är slut), pot, month, day.
  // kind: 'story' | 'speak' | 'other'.
  async function reserve(user, { kind, cost }) {
    const cfg = await config();
    if (!(Number.isInteger(cost) && cost > 0)) throw new Error('kostnad saknas');
    const start = Math.floor(random() * SHARDS);
    for (let i = 0; ; i++) {
      const shard = (start + i) % SHARDS;
      try { return await db.runTransaction((tx) => attempt(tx, cfg, user, { kind, cost }, shard)); } catch (e) {
        // Den här delen av taket är full. Taket är nått först när alla delar är det.
        if (!(e instanceof UsageError) || !e.full || i === SHARDS - 1) throw e;
      }
    }
  }
  async function attempt(tx, cfg, user, { kind, cost }, shard) {
    const ref = doc('access', user.uid);
    const a = (await tx.get(ref)).data() || {};
    const meters = [{ ref: doc('meter', `${day()}_${shard}`), cap: cfg.dayCap, reason: 'day' }];
    const update = {}, r = { uid: user.uid, kind, cost };
    const admin = await tx.get(doc('admins', user.uid));
    // Räcker inte den betalda potten, eller är perioden slut, tas det ur påfyllningen om det finns en.
    const x = a.extra, paid = a.paid?.until > now(), room = x?.until > now() && x.spent + cost <= x.pot;
    const fresh = paid && a.paid.month !== month(), monthSpent = fresh ? 0 : a.paid?.monthSpent;
    const full = !paid ? 'none' : a.paid.spent + cost > a.paid.pot ? 'pot' : a.paid.monthCap && monthSpent + cost > a.paid.monthCap ? 'month' : '';
    if (admin.data()?.owner === true) r.owner = true;
    else if (full && room) {
      update.extra = { ...x, spent: x.spent + cost };
      r.extra = true;
    } else if (paid) {
      if (full) spentOut(full);
      const p = { ...a.paid, month: month(), monthSpent };
      p.spent += cost; p.monthSpent += cost;
      update.paid = p;
      Object.assign(r, { paid: p.id, month: p.month });
    } else {
      if (cfg.on !== true && !admin.exists) fail('failed-precondition', 'closed');
      // Utan bekräftad e-post går det att skapa hur många konton som helst för att få nya prov.
      if (!user.verified) fail('failed-precondition', 'verify');
      const t = { ms: 0, last: 0, used: 0, spent: 0, ...a.trial };
      // Berättelsen som hämtades precis före slutet får läsas upp.
      const last = kind === 'speak' && now() - (t.story || 0) < TRIAL.read;
      if ((t.ms >= TRIAL.ms && !last) || t.spent + cost > TRIAL.pot || (kind === 'story' && t.used >= TRIAL.stories)) spentOut('trial');
      if (now() - t.last <= TRIAL.gap) t.ms += Math.max(0, now() - t.last);
      t.last = now(); t.spent += cost;
      if (kind === 'story') { t.used++; t.story = now(); }
      update.trial = t;
      meters.push({ ref: doc('meter', `prov-${month()}_${shard}`), cap: cfg.trialCap, reason: 'trials' });
    }
    for (const m of meters) m.spent = (await tx.get(m.ref)).data()?.spent || 0;
    for (const m of meters) if (m.spent + cost > (m.cap * KR) / SHARDS) throw Object.assign(new UsageError('resource-exhausted', m.reason), { full: true });
    for (const m of meters) tx.set(m.ref, { spent: m.spent + cost, at: now() });
    if (!r.owner) tx.set(ref, update, { merge: true });
    r.meters = meters.map((m) => m.ref.id);
    return r;
  }

  // Rättar till den verkliga kostnaden.
  // failed = Google svarade nej, så inget kostade och provet räknas inte.
  const settle = (r, { actual = 0, failed = false }) => db.runTransaction(async (tx) => {
    const ref = doc('access', r.uid), a = (await tx.get(ref)).data() || {};
    const meters = [];
    for (const id of r.meters) { const m = doc('meter', id); meters.push([m, (await tx.get(m)).data()?.spent || 0]); }
    const diff = (failed ? 0 : Math.ceil(actual)) - r.cost;
    for (const [m, spent] of meters) tx.set(m, { spent: Math.max(0, spent + diff), at: now() });
    if (r.owner) return null;
    if (r.extra) {
      if (a.extra) tx.set(ref, { extra: { ...a.extra, spent: Math.max(0, a.extra.spent + diff) } }, { merge: true });
      return null;
    }
    if (r.paid) {
      if (a.paid?.id !== r.paid) return null; // ny period hann börja
      const p = { ...a.paid, spent: Math.max(0, a.paid.spent + diff) };
      if (p.month === r.month) p.monthSpent = Math.max(0, p.monthSpent + diff);
      tx.set(ref, { paid: p }, { merge: true });
      return null;
    }
    if (!a.trial) return null; // kontot togs bort under tiden
    const t = { ...a.trial, spent: Math.max(0, a.trial.spent + diff) };
    if (failed && r.kind === 'story') t.used = Math.max(0, t.used - 1);
    tx.set(ref, { trial: t }, { merge: true });
    return t;
  });

  // Kör ett anrop inom potten. run() ger { cost, ...svar }. Fel med refused = true betyder att Google inte tog betalt.
  // Vid andra fel, till exempel avbrott, är det okänt om det kostade. Då ligger reservationen kvar.
  async function spend(user, need, run) {
    const r = await reserve(user, need);
    let out;
    try { out = await run(); } catch (e) {
      if (e.refused) await settle(r, { failed: true });
      throw e;
    }
    const { cost, ...rest } = out;
    const trial = await settle(r, { actual: cost });
    return trial ? { ...rest, trial } : rest;
  }

  // Lägger in en betald period. id är betalningens id, så att samma betalning aldrig räknas två gånger.
  // Köper man mer medan en period pågår läggs tid och pott ihop. Ett abonnemang anger själv när perioden slutar (until).
  const grant = async (uid, plan, id, { until, test } = {}) => {
    if (plan === 'extra') return grantExtra(uid, id);
    if (!test && !Object.hasOwn(PLANS, plan)) fail('invalid-argument', 'plan');
    const p = test || PLANS[plan];
    return db.runTransaction(async (tx) => {
      const g = doc('grants', id), ref = doc('access', uid);
      const [seen, cur] = [await tx.get(g), await tx.get(ref)];
      if (seen.exists) return false;
      const old = cur.data()?.paid, active = old && old.until > now();
      const from = active ? old.until : now(), to = Math.max(from, until || from + p.days * DAY);
      tx.set(g, { uid, plan, at: now(), added: to - from, ...(test ? { from, pot: test.pot, days: test.days } : {}) });
      tx.set(ref, { paid: {
        id, plan,
        until: to,
        pot: p.pot + (active ? Math.max(0, old.pot - old.spent) : 0), spent: 0,
        monthCap: active && !old.monthCap ? null : p.monthCap,
        month: month(), monthSpent: test && active && old.month === month() ? old.monthSpent : 0, // adminsidan visar månadens kostnad
      } }, { merge: true });
      return true;
    });
  };

  // Påfyllningar läggs ihop i en egen pott, så att de inte försvinner när perioden förnyas.
  const grantExtra = (uid, id) => db.runTransaction(async (tx) => {
    const g = doc('grants', id), ref = doc('access', uid);
    const [seen, cur] = [await tx.get(g), await tx.get(ref)];
    if (seen.exists) return false;
    const old = cur.data()?.extra, live = old?.until > now();
    tx.set(g, { uid, plan: 'extra', at: now(), pot: EXTRA.pot });
    tx.set(ref, { extra: { id, until: now() + EXTRA.days * DAY, pot: EXTRA.pot + (live ? old.pot : 0), spent: live ? old.spent : 0 } }, { merge: true });
    return true;
  });

  // Tar tillbaka en period, till exempel när pengarna betalas tillbaka. Svarar hur stor del av den som hann användas (0–1).
  // Går att köra igen: svaret är detsamma som första gången.
  const revoke = (id) => db.runTransaction(async (tx) => {
    const g = doc('grants', id), row = (await tx.get(g)).data();
    if (!row) return 0;
    if (row.revoked) return row.used;
    if (row.plan === 'extra') {
      const x = (await tx.get(doc('access', row.uid))).data()?.extra;
      // Det som fanns kvar av andra påfyllningar räknas som använt först. Bara det oanvända tas bort.
      const spent = x?.until > now() ? Math.min(row.pot, Math.max(0, x.spent - (x.pot - row.pot))) : row.pot;
      if (x) tx.update(doc('access', row.uid), { 'extra.pot': x.pot - (row.pot - spent) });
      tx.update(g, { revoked: now(), used: spent / row.pot });
      return spent / row.pot;
    }
    const ref = doc('access', row.uid), p = (await tx.get(ref)).data()?.paid, pot = row.pot || PLANS[row.plan].pot;
    let used = 1;
    if (p && p.until > now()) {
      // Det som fanns kvar sedan tidigare räknas som använt först.
      const spent = p.id === id ? Math.max(0, p.spent - (p.pot - pot)) : 0;
      used = spent ? Math.min(1, Math.max(spent / pot, (now() - row.at) / ((row.days || PLANS[row.plan].days) * DAY))) : 0;
      // En testperiod som avslutas tar bara med sig sina egna dagar som är kvar. Har testaren också köpt något rörs inte det.
      const cut = row.plan === 'test' ? Math.min(row.added, Math.max(0, row.from + row.added - now())) : row.added, until = p.until - cut;
      tx.update(ref, { 'paid.until': until, 'paid.pot': row.plan === 'test' && until > now() ? p.pot : Math.max(0, p.pot - pot) });
    }
    tx.update(g, { revoked: now(), used });
    return used;
  });

  // ---------- Testare ----------

  // Fri tillgång för högst kr kronor. Ges den igen fylls potten på.
  async function giveTest(uid, kr = TEST_KR, id = `test_${uid}_${now()}`) {
    if (!Number.isInteger(kr) || kr < 1 || kr > TEST_MAX) fail('invalid-argument', 'kr');
    await grant(uid, 'test', id, { until: now() + TEST_DAYS * DAY, test: { days: TEST_DAYS, pot: kr * KR, monthCap: null } });
    await markTest(uid);
  }
  const testGrants = async () => (await db.collection('grants').where('plan', '==', 'test').get()).docs.filter((d) => !d.data().revoked);
  // Avslutar i förtid. Har testaren också köpt något är den tiden kvar.
  async function endTest(uid) {
    for (const d of await testGrants()) if (d.data().uid === uid) await revoke(d.id);
    await markTest(uid);
  }
  // access.test = när testtiden tar slut. Databasreglerna öppnar alla betalda upplevelser fram till dess, och ett köpt pass gör det inte.
  async function markTest(uid) {
    const ends = (await testGrants()).map((d) => d.data()).filter((g) => g.uid === uid).map((g) => g.from + g.added);
    const ref = doc('access', uid);
    if ((await ref.get()).exists) await ref.set({ test: Math.max(0, ...ends) }, { merge: true });
  }
  // Pågående testare: { uid, until, spent, left } där spent är den del av potten som är använd (0–1) och left är kronorna som är kvar.
  async function listTests() {
    const ends = {}, out = [];
    for (const d of await testGrants()) { const g = d.data(); ends[g.uid] = Math.max(ends[g.uid] || 0, g.from + g.added); }
    for (const [uid, until] of Object.entries(ends)) {
      if (until <= now()) continue;
      const p = (await doc('access', uid).get()).data()?.paid;
      if (p) out.push({ uid, until, spent: p.pot ? Math.min(1, p.spent / p.pot) : 1, left: Math.max(0, p.pot - p.spent) / KR });
    }
    return out.sort((a, b) => a.until - b.until);
  }

  // Kontot tas bort: allt om provet och testperioden raderas. Köp sköts av passes.js.
  async function forget(uid) {
    for (const d of (await db.collection('grants').where('uid', '==', uid).where('plan', '==', 'test').get()).docs) await d.ref.delete();
    await doc('access', uid).delete();
  }

  return { config, spend, reserve, settle, grant, revoke, forget, giveTest, endTest, listTests };
}
