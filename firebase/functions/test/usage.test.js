// Körs mot Firestore-emulatorn, se firebase/README.md.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeUsage, KR, PLANS } from '../usage.js';
import { makeAI } from '../ai.js';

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

test('provet: fem berättelser som får läsas upp, men inget annat', async () => {
  await assert.rejects(ai.generate({ uid: 'x', verified: false }, story), reason('verify'));
  await assert.rejects(ai.speak(bo, { text: 'Hej', lang: 'sv-SE' }), reason('paid'));
  await assert.rejects(ai.generate(bo, { ...story, len: 'lang' }), reason('paid'));
  await assert.rejects(ai.generate(bo, { kind: 'ask', lang: 'sv', context: 'x', question: 'y' }), reason('paid'));
  await assert.rejects(ai.translate(bo, { texts: ['a'], source: 'en', target: 'sv' }), reason('paid'));
  const r = await ai.generate(bo, story);
  assert.deepEqual(r.trial, { used: 1, chars: Math.ceil(24 * 1.2) + 100 });
  assert.equal((await ai.speak(bo, { text: r.text, lang: 'sv-SE' })).trial.chars, r.trial.chars - 24);
  await assert.rejects(ai.speak(bo, { text: 'a'.repeat(200), lang: 'sv-SE' }), reason('paid'));
  reply = () => ({ status: 500 });
  await assert.rejects(ai.generate(bo, story));
  assert.equal((await get('access/bo')).trial.used, 1);
  reply = normal;
  for (let i = 0; i < 4; i++) await ai.generate(bo, story);
  await assert.rejects(ai.generate(bo, story), reason('trial'));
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
  await assert.rejects(usage.spend(bo, { kind: 'other', cost: 1 }, run(1)), reason('paid'));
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
  await assert.rejects(ai.speak(bo, { text: 'Hej', lang: 'sv-SE' }), reason('paid'));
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
