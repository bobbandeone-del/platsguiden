// Körs mot Firestore-emulatorn, se firebase/ADMIN.md.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { makeAdmin, ledgerMonths, cardFee } from '../overview.js';
import { makeCount } from '../count.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-admin';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, T = Date.UTC(2027, 1, 10, 12);
const admin = makeAdmin({ db, now: () => T, listUsers: async () => [{ uid: 'a', name: '', email: 'a@x.se', created: T - 5 * DAY, seen: T - DAY }, { uid: 'b', name: 'Bo', email: 'b@x.se', created: T - 45 * DAY, seen: T - 40 * DAY }] });
const put = (path, d) => db.doc(path).set(d);
const reason = (r) => (e) => e.reason === r;
const sale = (id, d) => put(`sales/${id}`, { buyer: 'k', seller: 'anna', tour: 'tur1', title: 'Haga', total: 9900, vat: 1980, creator: 5544, at: T - DAY, test: false, status: 'paid', ...d });

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
});

test('bara ägaren släpps in, inte en vanlig granskare', async () => {
  await put('admins/robert', { owner: true });
  await put('admins/granskare', {});
  await put('admins/luring', { owner: 'true' });
  await admin.guard('robert');
  for (const uid of ['granskare', 'luring', 'ingen']) await assert.rejects(admin.guard(uid), reason('owner'));
});

test('tom databas ger nollor och stängd försäljning', async () => {
  const o = await admin.overview();
  assert.deepEqual(o.state, { sales: 'closed', premium: 'closed', sell: 'closed' });
  assert.equal(o.months.at(-1).m, '2027-02');
  assert.equal(o.months.at(-1).tours.n, 0);
  assert.deepEqual(o.users, { total: 2, active1: 0, active7: 1, active30: 1, new30: 1, prev30: 1 });
  assert.deepEqual(o.months.map((m) => [m.m, m.users]), [['2026-12', 1], ['2027-01', 0], ['2027-02', 1]]);
});

test('försäljning: moms, skaparens del, återbetalningar och testköp hålls isär', async () => {
  await put('market/tur1', { owner: 'anna', ownerName: 'Anna', title: 'Haga', price: 99, status: 'live', ratingSum: 9, ratingCount: 2, at: T - 90 * DAY });
  await sale('a', { campaign: 'vinter-2027', full: 12900 });
  await sale('b', { status: 'paid_out', at: T - 40 * DAY });
  await sale('c', { status: 'refunded' });
  await sale('d', { status: 'clawback', at: T - 40 * DAY });
  await sale('e', { status: 'disputed' });
  await sale('f', { status: 'refunded', double: true });
  await sale('g', { test: true });
  const o = await admin.overview(), feb = o.months.at(-1), jan = o.months.at(-2);
  assert.deepEqual(feb.tours, { n: 1, total: 9900, vat: 1980, creator: 5544, fee: 4 * cardFee(9900) });
  assert.deepEqual(feb.back, { n: 1, total: 9900 });
  assert.equal(jan.m, '2027-01');
  assert.equal(jan.tours.n, 1);
  assert.deepEqual(o.creators, [{ name: 'Anna', sold: 2, owed: 0, paid: 5544 }]); // 5544 väntar, 5544 dras av
  assert.equal(o.disputes, 1);
  assert.equal(o.tours[0].sold, 2);
  assert.deepEqual(o.campaigns, { 'vinter-2027': { n: 1, total: 9900, full: 12900, left: 9900 - 1980 - 5544 - cardFee(9900) } });
  assert.equal(o.hasTest, true);
  assert.equal((await admin.overview({ test: true })).months.at(-1).tours.n, 1);
});

test('respass: delvis återbetalning ger bara det som behålls', async () => {
  await put('passes/a', { plan: 'week', total: 3900, status: 'paid', at: T, test: false });
  await put('passes/b', { plan: 'year', total: 29900, status: 'refunded', refunded: 19900, at: T, test: false });
  await put('passes/c', { plan: 'week', total: 3900, status: 'refunded', at: T, test: false });
  const m = (await admin.overview()).months.at(-1);
  assert.equal(m.passes.total, 13900);
  assert.equal(m.passes.vat, 780 + 2000);
  assert.equal(m.passes.n, 2);
  assert.deepEqual(m.back, { n: 2, total: 23800 });
});

test('Google-kostnaden räknas en gång, även när prov finns med', async () => {
  await put('meter/2027-02-01_3', { spent: 12_500_000 });
  await put('meter/2027-02-02_0', { spent: 2_500_000 });
  await put('meter/prov-2027-02_3', { spent: 12_500_000 });
  assert.equal((await admin.overview()).months.at(-1).api, 1500);
});

test('egna rader: engång, varje månad, varje år, avslut och borttagning', async () => {
  const row = { kind: 'out', cat: 'drift', text: 'Domän', amount: 12000, every: 'month', from: '2026-12-31' };
  assert.deepEqual(ledgerMonths(row, '2027-02-10'), ['2026-12', '2027-01', '2027-02']);
  assert.deepEqual(ledgerMonths({ ...row, end: '2027-01' }, '2027-02-10'), ['2026-12', '2027-01']);
  assert.deepEqual(ledgerMonths({ ...row, every: 'year', from: '2026-02-01' }, '2027-02-10'), ['2026-02', '2027-02']);
  assert.deepEqual(ledgerMonths({ ...row, every: 'once', from: '2027-03-01' }, '2027-02-10'), []);
  const { id } = await admin.ledger({ do: 'save', row });
  await admin.ledger({ do: 'save', row: { ...row, kind: 'in', cat: 'partner', text: 'Viator', every: 'once', from: '2027-02-01', amount: 5000 } });
  let o = await admin.overview();
  assert.deepEqual(o.months.map((m) => m.out.drift), [12000, 12000, 12000]);
  assert.equal(o.months.at(-1).in.partner, 5000);
  await admin.ledger({ do: 'end', id });
  assert.equal((await db.doc(`ledger/${id}`).get()).data().end, '2027-02');
  await admin.ledger({ do: 'remove', id });
  o = await admin.overview();
  assert.equal(o.months.at(-1).out.drift, undefined);
  for (const [k, v] of [['amount', 1.5], ['amount', -1], ['kind', 'constructor'], ['cat', 'partner'], ['from', '2027-13-40'], ['every', 'day'], ['text', ' ']])
    await assert.rejects(admin.ledger({ do: 'save', row: { ...row, [k]: v } }), reason(k));
  await assert.rejects(admin.ledger({ do: 'remove', id: '../x' }), reason('id'));
});

test('väntande ärenden', async () => {
  await put('tours/a', { owner: 'x', review: 'pending' });
  await put('tours/b', { owner: 'x', review: 'approved' });
  await put('submissions/a', { status: 'pending' });
  await put('submissions/b', { status: 'approved', todo: 'facts' });
  await put('reports/a', { status: 'new', what: '💡 Saknas: karta', at: T });
  await put('reports/b', { status: 'new', what: 'Intresse: partnerprogram', at: T });
  await put('reports/c', { status: 'done', what: '🐞 Fel', at: T });
  await put('sellers/x', { account: 'acct_1', ready: true, test: false });
  await put('sellers/y', { account: 'acct_2', ready: true, test: true });
  await put('payouts/x', { seller: 'x', amount: 40000, status: 'sending', at: T - 9 * DAY, test: false });
  const o = await admin.overview();
  assert.deepEqual(o.inbox, { tours: 1, places: 1, unsure: 1, reports: { saknas: 1, partner: 1 } });
  assert.deepEqual(o.stuck, { n: 1, amount: 40000 });
  assert.equal(o.makers.all, 1);
  assert.equal(o.makers.ready, 1);
});

test('öppningar och personer räknas per dag, vecka och månad', async () => {
  let t = Date.UTC(2027, 1, 7, 22, 30); // söndag 23.30 i Sverige
  const c = makeCount({ db, inc: FieldValue.increment, now: () => t, cap: 5 });
  assert.equal(await c.hit(''), true);
  assert.equal(await c.hit('ydwm'), true);
  assert.equal(await c.hit('y'), true);
  assert.equal(await c.hit('jm'), true); // ingen ny öppning
  t += 3600000; // måndag 00.30, ny vecka
  assert.equal(await c.hit('ydw'), true);
  for (const bad of ['x', 'dwm', 'yy', 'ydwmd', null, { a: 1 }]) assert.equal(await c.hit(bad), false);
  const { visits: v } = await admin.overview();
  assert.deepEqual(v.d, [{ k: '2027-02-07', open: 3, yes: 3, people: 1 }, { k: '2027-02-08', open: 1, yes: 1, people: 1 }, { k: '2027-02-09', open: 0, yes: 0, people: 0 }, { k: '2027-02-10', open: 0, yes: 0, people: 0 }]);
  assert.deepEqual(v.w, [{ k: '2027-02-01', open: 3, yes: 3, people: 1 }, { k: '2027-02-08', open: 1, yes: 1, people: 1 }]);
  assert.deepEqual(v.m, [{ k: '2027-02', open: 4, yes: 4, people: 2 }]);
  for (let i = 0; i < 4; i++) assert.equal(await c.hit(''), true);
  assert.equal(await c.hit(''), false); // taket för dagen
  assert.equal((await db.collection('stats').get()).docs.every((d) => Object.keys(d.data()).every((k) => ['open', 'yes', 'people'].includes(k))), true);
});

test('användningen summeras, och bara kända nycklar och publika upplevelser sparas', async () => {
  const c = makeCount({ db, inc: FieldValue.increment, now: () => T });
  await put('market/publik', { status: 'live' });
  await put('market/dold', { status: 'live', audience: 'invited' });
  await put('market/stoppad', { status: 'blocked' });
  await c.hit('ydwm');
  const say = (s, k) => c.hit(`u${JSON.stringify({ s, k })}`);
  assert.equal(await say(100, ['m.0', 'l.sv', 'v.har', 't.publik.0', 't.dold.0', 'e.app.js 139:12 TypeError']), true);
  assert.equal(await say(50, ['m.0', 'v.har', 'v.hemligt', 'g.djurkoren', 't.stoppad.slut', 'f.ai', 'e.app.js 1:2 Något Robert skrev', '__proto__', 'a.b']), true);
  assert.equal(await say(7, []), true); // bara tid: det som redan är räknat ska stå kvar
  for (const bad of ['u', 'u{}', 'unull', 'u{"s":-1,"k":[]}', 'u{"s":1.5,"k":[]}', 'u{"s":99999,"k":[]}', 'u{"s":1,"k":[1]}', `u${JSON.stringify({ s: 1, k: Array(61).fill('m.0') })}`]) assert.equal(await c.hit(bad), false, bad);
  const { visits: v } = await admin.overview();
  assert.deepEqual(v.use, [{ m: v.m.at(-1).k, sec: 157, k: { 'm.0': 2, 'l.sv': 1, 'v.har': 2, 'f.ai': 1, 't.publik.0': 1, 't.egen.0': 1, 't.egen.slut': 1, 'e.app.js 139:12 TypeError': 1 } }]);
  assert.equal(v.m.at(-1).open, 1); // användningen räknas inte som en öppning
});

test('kostnad per konto: bara den här månaden, ägaren för sig och inget om vem', async () => {
  const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(T)).slice(0, 7);
  await put(`meter/${month}-01_0`, { spent: 6e6 });
  await put(`meter/prov-${month}_0`, { spent: 1e6 });
  await put('meter/2020-01-01_0', { spent: 9e6 });
  await put('access/anna', { paid: { plan: 'test', month, monthSpent: 3e6 } });
  await put('access/bo', { trial: { last: T, spent: 1e6 } });
  await put('access/gammal', { paid: { plan: 'week', month: '2020-01', monthSpent: 5e6 }, trial: { last: 1, spent: 1e6 } });
  assert.deepEqual((await admin.overview()).costs, { all: 600, users: 2, theirs: 400, owner: 200, top: [] }); // för få för att visas var för sig
  for (const n of [1, 2, 3]) await put(`access/u${n}`, { paid: { plan: 'week', month, monthSpent: n * 1e4 } });
  const { costs } = await admin.overview();
  assert.deepEqual(costs.top, [{ kind: 'test', spent: 300 }, { kind: 'trial', spent: 100 }, ...[3, 2, 1].map((n) => ({ kind: 'paid', spent: n }))]);
  assert.equal(JSON.stringify(costs).includes('anna'), false);
});

test('listan över konton: namn, e-post och land, inget annat ur kontot', async () => {
  await put('users/a', { country: 'SE', countryAt: T, data: { diary: 'hemligt' } });
  await put('users/b', { country: '<b>' });
  assert.deepEqual(await admin.accounts('b'), [{ name: '', email: 'a@x.se', country: 'SE', me: false }, { name: 'Bo', email: 'b@x.se', country: '', me: true }]);
});
