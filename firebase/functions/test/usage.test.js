// Körs mot Firestore-emulatorn, se firebase/README.md.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeUsage, KR, PLANS } from '../usage.js';
import { makeAI } from '../ai.js';
import { makeInvites, MAX_USES, TRIES } from '../invites.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-usage';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, T0 = Date.UTC(2027, 0, 5, 12);
const bo = { uid: 'bo', verified: true };
let t, usage, ai, calls, reply;
const get = async (path) => (await db.doc(path).get()).data();
const reason = (r) => (e) => e.reason === r;
const metered = async (prefix) => (await db.collection('meter').get()).docs.filter((d) => d.id.startsWith(prefix)).reduce((a, d) => a + d.data().spent, 0);
const run = (cost) => async () => ({ cost });
const story = { kind: 'story', lang: 'sv', style: 'berattelse', len: 'kort', facts: 'Slottet byggdes 1643.' };

// Låtsas-Google. reply kan ändras per test.
const google = async (url, opt) => {
  calls.push({ url, body: opt.body && JSON.parse(opt.body), headers: opt.headers });
  const r = reply(url);
  if (r instanceof Error) throw r;
  return { ok: !r.status, status: r.status || 200, json: async () => r, text: async () => 'fel' };
};
const normal = (url) => {
  if (url.includes('generateContent')) return { candidates: [{ content: { parts: [{ text: 'En gång fanns ett slott.' }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100, thoughtsTokenCount: 20, totalTokenCount: 1120 } };
  if (url.includes('/voices')) return { voices: [['sv-SE-Chirp3-HD-A', 'FEMALE'], ['sv-SE-Wavenet-B', 'MALE'], ['sv-SE-Wavenet-C', 'FEMALE'], ['sv-SE-Standard-A', 'FEMALE']].map(([name, ssmlGender]) => ({ name, ssmlGender, languageCodes: ['sv-SE'] })) };
  if (url.includes('synthesize')) return { audioContent: 'bXAz' };
  return { data: { translations: [{ translatedText: 'slottet' }] } };
};

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  t = T0; calls = []; reply = normal;
  usage = makeUsage({ db, now: () => t });
  ai = makeAI({ usage, key: () => 'hemlig', token: async () => 'tok', project: projectId, fetch: google });
  await db.doc('config/premium').set({ on: true, rate: 10 });
});

test('avstängt utan config, och i testläge bara för granskare och betalande', async () => {
  await db.doc('config/premium').delete();
  await usage.grant('bo', 'week', 'g1');
  await assert.rejects(ai.generate(bo, story), reason('closed'));
  await db.doc('config/premium').set({ test: true });
  await ai.generate(bo, story);
  await assert.rejects(ai.generate({ uid: 'eva', verified: true }, story), reason('closed'));
  await db.doc('admins/eva').set({});
  await ai.generate({ uid: 'eva', verified: true }, story);
  assert.equal(calls.length, 2);
});

test('kostnaden räknas på det Google faktiskt använde', async () => {
  await usage.grant('bo', 'month', 'g1');
  await ai.generate(bo, story);
  const cost = (1000 * 0.1 + 120 * 0.4) * 10; // miljondels kronor
  assert.equal((await get('access/bo')).paid.spent, cost);
  assert.equal(await metered('2027-01-05'), cost);
  await ai.speak(bo, { text: 'Hej på dig', lang: 'sv-SE' });
  assert.equal((await get('access/bo')).paid.spent, cost + 10 * 4 * 10);
  assert.equal(calls.at(-1).body.voice.name, 'sv-SE-Wavenet-C');
  await ai.translate(bo, { texts: ['castle'], source: 'en', target: 'sv' });
  assert.equal((await get('access/bo')).paid.spent, cost + 400 + 6 * 20 * 10);
});

test('många anrop samtidigt går aldrig över potten', async () => {
  await usage.grant('bo', 'week', 'g1');
  const rs = await Promise.allSettled(Array.from({ length: 15 }, () => usage.spend(bo, { kind: 'other', cost: KR }, run(KR))));
  const other = rs.filter((r) => r.reason && r.reason.reason !== 'pot').map((r) => r.reason.message);
  assert.deepEqual(other, []);
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 10);
  assert.ok(rs.filter((r) => r.status === 'rejected').every((r) => r.reason.reason === 'pot'));
  assert.equal((await get('access/bo')).paid.spent, 10 * KR);
});

test('årskund: 20 kr per månad och 100 kr totalt', async () => {
  await usage.grant('bo', 'year', 'g1');
  await db.doc('config/premium').update({ dayCap: 1000 });
  for (let m = 0; m < 5; m++) {
    t = Date.UTC(2027, m, 5);
    for (let i = 0; i < 4; i++) await usage.spend(bo, { kind: 'other', cost: 5 * KR }, run(5 * KR));
    await assert.rejects(usage.spend(bo, { kind: 'other', cost: 1 }, run(1)), reason(m < 4 ? 'month' : 'pot'));
  }
  t = Date.UTC(2027, 5, 5);
  await assert.rejects(usage.spend(bo, { kind: 'other', cost: 1 }, run(1)), reason('pot'));
});

test('dagstaket gäller hela appen och släpper nästa dag', async () => {
  await db.doc('config/premium').update({ dayCap: 10 });
  for (const u of ['a', 'b', 'c']) await usage.grant(u, 'month', u);
  const one = (u) => usage.spend({ uid: u, verified: true }, { kind: 'other', cost: KR }, run(KR));
  for (let i = 0; i < 10; i++) await one('abc'[i % 3]);
  await assert.rejects(one('a'), reason('day'));
  assert.equal(await metered('2027-01-05'), 10 * KR);
  t += DAY;
  await one('a');
});

test('misslyckade anrop: nej från Google kostar inget, avbrott räknas för säkerhets skull', async () => {
  await usage.grant('bo', 'month', 'g1');
  reply = () => ({ status: 429 });
  await assert.rejects(ai.generate(bo, story));
  assert.equal((await get('access/bo')).paid.spent, 0);
  assert.equal(await metered('2027'), 0);
  reply = () => new Error('timeout');
  await assert.rejects(ai.generate(bo, story));
  assert.ok((await get('access/bo')).paid.spent > 0);
});

test('borttagen modell: nästa provas, till sitt eget pris', async () => {
  await usage.grant('bo', 'month', 'g1');
  reply = (u) => (u.includes('2.5-flash-lite') ? { status: 404 } : normal(u));
  assert.equal((await ai.generate(bo, story)).text, 'En gång fanns ett slott.');
  assert.equal((await get('access/bo')).paid.spent, (1000 * 0.3 + 120 * 2.5) * 10);
});

test('provet: allt ingår i en timmes användning, och pausen räknas inte', async () => {
  await assert.rejects(ai.generate({ uid: 'x', verified: false }, story), reason('verify'));
  const r = await ai.generate(bo, story);
  assert.equal(r.trial.used, 1); assert.equal(r.trial.ms, 0);
  await ai.speak(bo, { text: r.text, lang: 'sv-SE' });
  await ai.generate(bo, { kind: 'ask', lang: 'sv', context: 'x', question: 'y' });
  await ai.translate(bo, { texts: ['a'], source: 'en', target: 'sv' });
  reply = () => ({ status: 500 });
  await assert.rejects(ai.generate(bo, story));
  assert.equal((await get('access/bo')).trial.used, 1);
  reply = normal;
  t += 25 * 60000; await ai.generate(bo, story);
  t += 3 * DAY; await ai.generate(bo, story); // bilen stod parkerad
  assert.equal((await get('access/bo')).trial.ms, 25 * 60000);
  t += 20 * 60000; await ai.generate(bo, story);
  t += 20 * 60000; await ai.generate(bo, story); // timmen tar slut här, men den här berättelsen får läsas upp
  await assert.rejects(ai.generate(bo, story), reason('trial'));
  await ai.speak(bo, { text: 'Hej', lang: 'sv-SE' });
  t += 3 * 60000;
  await assert.rejects(ai.speak(bo, { text: 'Hej', lang: 'sv-SE' }), reason('trial'));
  t += 30 * DAY;
  await assert.rejects(ai.generate(bo, story), reason('trial'));
});

test('provet: högst 20 berättelser och 2 kr, även inom timmen', async () => {
  for (let i = 0; i < 20; i++) await ai.generate(bo, story);
  await assert.rejects(ai.generate(bo, story), reason('trial'));
  await ai.speak(bo, { text: 'Hej', lang: 'sv-SE' });
  const eva = { uid: 'eva', verified: true }, one = () => usage.spend(eva, { kind: 'other', cost: KR }, run(KR));
  await one(); await one();
  await assert.rejects(one(), reason('trial'));
});

test('testare: får kosta högst 20 kr, kan fyllas på och avslutas', async () => {
  await db.doc('config/premium').set({ test: true, rate: 10 });
  const YEAR = 365 * DAY, one = (kr) => usage.spend(bo, { kind: 'other', cost: kr * KR }, run(kr * KR));
  for (const d of [0, 51, 1.5, '7', null]) await assert.rejects(usage.giveTest('bo', d), reason('kr'));
  await usage.giveTest('bo');
  for (let i = 0; i < 30; i++) await ai.generate(bo, story);
  let [x] = await usage.listTests();
  assert.equal((await get('access/bo')).test, T0 + YEAR);
  assert.equal(x.uid, 'bo'); assert.equal(x.until, T0 + YEAR); assert.ok(x.spent > 0 && x.spent < 1 && x.left < 20);
  await db.doc('config/premium').update({ dayCap: 1000 });
  for (let i = 0; i < 9; i++) await one(2);
  t += 40 * DAY; // tiden ändrar inget, bara kostnaden
  await assert.rejects(one(2), reason('pot'));
  assert.ok((await usage.listTests())[0].left < 2);
  assert.ok((await get('access/bo')).test > t); // upplevelserna är fortfarande öppna
  await usage.giveTest('bo', 5); await one(2); await one(2);
  await assert.rejects(one(5), reason('pot'));
  assert.equal((await usage.listTests())[0].until, t + YEAR);
  t += DAY; await usage.endTest('bo');
  assert.deepEqual(await usage.listTests(), []);
  await assert.rejects(ai.generate(bo, story), reason('closed'));
  await usage.giveTest('bo');
  t += YEAR + 1;
  assert.deepEqual(await usage.listTests(), []);
  await assert.rejects(ai.generate(bo, story), reason('closed'));
});

test('borttaget konto: inget finns kvar om testaren', async () => {
  await usage.giveTest('bo'); await usage.giveTest('eva');
  await usage.forget('bo');
  assert.equal(await get('access/bo'), undefined);
  assert.deepEqual((await db.collection('grants').get()).docs.map((d) => d.data().uid), ['eva']);
  assert.equal((await usage.listTests()).length, 1);
});

test('testare som har köpt: köpet är kvar när testet avslutas', async () => {
  await usage.giveTest('bo');
  await usage.spend(bo, { kind: 'other', cost: 4 * KR }, run(4 * KR));
  t += 2 * DAY; await usage.grant('bo', 'week', 'köp');
  t += DAY; await usage.endTest('bo');
  const p = (await get('access/bo')).paid;
  assert.equal((await get('access/bo')).test, 0); // köpet öppnar röst och AI, inte de betalda upplevelserna
  assert.ok(p.until >= T0 + 9 * DAY); assert.ok(p.pot >= PLANS.week.pot);
  assert.deepEqual(await usage.listTests(), []);
});

test('alla prov tillsammans har ett eget tak, som inte stoppar betalande', async () => {
  await db.doc('config/premium').update({ trialCap: 0.01 });
  await assert.rejects(ai.generate(bo, story), reason('trials'));
  await usage.grant('bo', 'week', 'g1');
  await ai.generate(bo, story);
});

test('samma betalning räknas en gång, och köp ovanpå lägger ihop', async () => {
  assert.equal(await usage.grant('bo', 'week', 'g1'), true);
  assert.equal(await usage.grant('bo', 'week', 'g1'), false);
  await usage.spend(bo, { kind: 'other', cost: 4 * KR }, run(4 * KR));
  await usage.grant('bo', 'month', 'g2');
  const p = (await get('access/bo')).paid;
  assert.equal(p.pot, 21 * KR); assert.equal(p.spent, 0); assert.equal(p.until, T0 + 38 * DAY);
  t = p.until + 1;
  await usage.spend(bo, { kind: 'other', cost: 1 }, run(1)); // provet är kvar
  assert.equal((await get('access/bo')).trial.spent, 1);
  await usage.grant('bo', 'week', 'g3');
  assert.equal((await get('access/bo')).paid.pot, PLANS.week.pot);
  await assert.rejects(usage.grant('bo', 'constructor', 'g4'), reason('plan'));
});

test('ägaren har allt utan köp och pott, men dagstaket gäller', async () => {
  await db.doc('config/premium').set({ test: true, rate: 10, dayCap: 100 });
  await db.doc('admins/bo').set({ owner: true });
  const cost = 9 * KR;
  for (let i = 0; i < 7; i++) await ai.generate(bo, story);
  await ai.generate(bo, { kind: 'ask', lang: 'sv', context: 'x', question: 'y' });
  await ai.speak(bo, { text: 'Hej', lang: 'sv-SE' });
  assert.equal(await get('access/bo'), undefined);
  const before = await metered('2027');
  assert.ok(before > 0);
  assert.equal(await metered('prov'), 0);
  for (let i = 0; i < 10; i++) await usage.spend(bo, { kind: 'other', cost }, run(cost));
  await assert.rejects(usage.spend(bo, { kind: 'other', cost }, run(cost)), reason('day'));
  assert.equal(await metered('2027'), before + 10 * cost);
  // En vanlig granskare har bara provet, och ett köp rörs inte av ägarens användning.
  t += DAY;
  await db.doc('admins/bo').set({ owner: 'ja' });
  assert.equal((await ai.generate(bo, story)).trial.used, 1);
  await usage.grant('bo', 'week', 'g1');
  await db.doc('admins/bo').set({ owner: true });
  await usage.spend(bo, { kind: 'other', cost }, run(cost));
  assert.equal((await get('access/bo')).paid.spent, 0);
});

test('felaktig indata stoppas före Google', async () => {
  await usage.grant('bo', 'month', 'g1');
  for (const d of [null, {}, { ...story, lang: 'xx' }, { ...story, kind: 'fri' }, { ...story, style: 'toString' }, { ...story, facts: '' }, { kind: 'photo', lang: 'sv', context: 'x', image: '<svg>' }])
    await assert.rejects(ai.generate(bo, d), (e) => !!e.reason);
  for (const d of [null, { text: '' }, { text: 'å'.repeat(3000), lang: 'sv-SE' }, { text: 'a', lang: 'sv-SE&x=1' }]) await assert.rejects(ai.speak(bo, d), (e) => !!e.reason);
  for (const d of [null, { texts: [] }, { texts: ['a'.repeat(12001)], source: 'en', target: 'sv' }, { texts: [1], source: 'en', target: 'sv' }]) await assert.rejects(ai.translate(bo, d), (e) => !!e.reason);
  assert.equal(calls.length, 0);
});

// ---------- Inbjudningar ----------

const invites = () => makeInvites({ db, usage, now: () => t });

test('inbjudan: koden ger fri tillgång en gång per konto och tar slut när platserna är fyllda', async () => {
  await db.doc('config/premium').set({ test: true, rate: 10 });
  const inv = invites(), code = await inv.create({ kr: 15, max: 2, note: 'Kompisar' });
  assert.match(code, /^[A-HJKMNP-Z2-9]{10}$/);
  const typed = ` ${code.slice(0, 5).toLowerCase()}-${code.slice(5)} `;
  assert.deepEqual(await inv.join('bo', typed), { until: T0 + 365 * DAY });
  assert.deepEqual(await inv.join('bo', code), { until: T0 + 365 * DAY }); // en gång till ändrar inget
  await ai.generate(bo, story);
  await inv.join('eva', code);
  await assert.rejects(inv.join('kim', code), reason('full'));
  assert.equal(await get('access/kim'), undefined);
  const [i] = await inv.list();
  assert.deepEqual([i.uses, i.uids, i.kr, i.note], [2, ['bo', 'eva'], 15, 'Kompisar']);
  assert.equal((await usage.listTests()).length, 2);
  assert.equal((await get('access/bo')).paid.pot, 15 * KR);
  t += 365 * DAY + 1;
  await assert.rejects(inv.join('bo', code), reason('used'));
  await assert.rejects(ai.generate(bo, story), reason('closed'));
});

test('inbjudan: många samtidigt går inte över antalet platser', async () => {
  const inv = invites(), code = await inv.create({ max: 3 });
  const r = await Promise.allSettled(Array.from({ length: 8 }, (_, n) => inv.join(`p${n}`, code)));
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 3);
  assert.equal((await inv.list())[0].uses, 3);
  assert.equal((await usage.listTests()).length, 3);
});

test('inbjudan: avstängd, för gammal och avslutad testare', async () => {
  const inv = invites(), a = await inv.create({ max: 5 }), b = await inv.create({ max: 5 });
  await inv.join('bo', a); await inv.close(a);
  await assert.rejects(inv.join('eva', a), reason('closed'));
  assert.equal((await usage.listTests()).length, 1); // den som redan är med är kvar
  await inv.join('bo', b);
  assert.equal((await get(`invites/${b}`)).uses, 0); // har redan tillgång och tar ingen plats
  await usage.endTest('bo');
  await assert.rejects(inv.join('bo', a), reason('used'));
  t += 31 * DAY;
  await assert.rejects(inv.join('eva', b), reason('closed'));
  await assert.rejects(inv.close('FINNSINTE'), reason('code'));
});

test('inbjudan: gissningar stoppas, och felaktiga val nekas', async () => {
  const inv = invites(), code = await inv.create({ max: 5 });
  for (let n = 0; n < TRIES; n++) await assert.rejects(inv.join('bo', n ? `FEL${n}` : undefined), reason('code'));
  await assert.rejects(inv.join('bo', code), reason('tries'));
  t += DAY; await inv.join('bo', code);
  for (const kr of [0, 51, '7', 1.5]) await assert.rejects(inv.create({ kr, max: 1 }), reason('kr'));
  await db.doc('invites/GAMMAL').set({ days: 7, max: 2, uses: 0, uids: [], at: t, expires: t + DAY, off: false }); // från före kostnadstaket
  await inv.join('eva', 'gammal'); assert.equal((await get('access/eva')).paid.pot, 20 * KR);
  for (const m of [0, MAX_USES + 1, 1.5, undefined]) await assert.rejects(inv.create({ max: m }), reason('max'));
});

test('inbjudan: borttaget konto lämnar inget efter sig men platsen är använd', async () => {
  const inv = invites(), code = await inv.create({ max: 1 });
  await inv.join('bo', code); await inv.forget('bo'); await usage.forget('bo');
  assert.deepEqual([(await get(`invites/${code}`)).uids, (await get(`invites/${code}`)).uses], [[], 1]);
  await assert.rejects(inv.join('bo2', code), reason('full'));
});
