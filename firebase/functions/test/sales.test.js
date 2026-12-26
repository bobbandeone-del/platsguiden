// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeSales, split, HOLD_DAYS } from '../sales.js';
import { fakeStripe } from './fake-stripe.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-sales';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, TOUR = 'tur123abc', T0 = Date.UTC(2027, 0, 5);
let stripe, sales, t;
const get = async (c, id) => (await db.collection(c).doc(id).get()).data();
const reason = (r) => (e) => e.reason === r;
const event = (type, object) => sales.event({ type, data: { object } });
const buy = async (uid, tour = TOUR) => { await sales.checkout(uid, { tour }); const s = stripe.st.sessions.at(-1); await event('checkout.session.completed', s); return s; };

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  stripe = fakeStripe(); t = T0;
  sales = makeSales({ db, stripe, appUrl: 'https://app.test/', live: false, now: () => t });
  await db.doc('config/sales').set({ on: true, test: true, vat: 0.25 });
  await db.doc(`market/${TOUR}`).set({ title: 'Gdansk', owner: 'anna', price: 49, status: 'live' });
  stripe.st.accounts.set('acct_a', { ok: true });
  await db.doc('creators/anna').set({ account: 'acct_a', ready: true, test: true });
});

test('49 kr delas som i underlaget', () => {
  assert.deepEqual(split(49, 0.25), { total: 4900, vat: 980, creator: 2744, platform: 1176 });
  for (let p = 29; p <= 499; p++) for (const v of [0, 0.06, 0.25]) { const s = split(p, v); assert.equal(s.vat + s.creator + s.platform, s.total); }
});

test('köp: priset kommer från servern, och köpet blir klart först när Stripe säger till', async () => {
  const r = await sales.checkout('bo', { tour: TOUR, price: 1 });
  assert.match(r.url, /^https:\/\/pay/);
  assert.equal(stripe.st.sessions[0].params.line_items[0].price_data.unit_amount, 4900);
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  await event('checkout.session.completed', { ...stripe.st.sessions[0], payment_status: 'unpaid' });
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  await event('checkout.session.async_payment_succeeded', stripe.st.sessions[0]);
  await event('checkout.session.completed', stripe.st.sessions[0]);
  assert.equal((await get('purchases', `bo_${TOUR}`)).started, false);
  assert.equal((await db.collection('sales').get()).size, 1);
  assert.equal((await get('sales', 'cs_test_1')).creator, 2744);
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('bought'));
});

test('köp nekas när något saknas', async () => {
  await assert.rejects(sales.checkout('anna', { tour: TOUR }), reason('own'));
  await assert.rejects(sales.checkout('bo', { tour: '../x' }), reason('tour'));
  await assert.rejects(sales.checkout('bo', { tour: 'finnsinte' }), reason('tour'));
  await db.doc('creators/anna').update({ ready: false });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('seller'));
  await db.doc(`market/${TOUR}`).update({ price: 0 });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('free'));
  await db.doc(`market/${TOUR}`).update({ price: 49, status: 'blocked' });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('tour'));
});

test('avstängd försäljning: bara granskare i testläget', async () => {
  await db.doc('config/sales').set({ on: false, test: true, vat: 0.25 });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('closed'));
  await db.doc('admins/robert').set({ x: 1 });
  await sales.checkout('robert', { tour: TOUR });
  await db.doc('config/sales').set({ on: false, test: false, vat: 0.25 });
  await assert.rejects(sales.checkout('robert', { tour: TOUR }), reason('closed'));
  await db.doc('config/sales').delete();
  await assert.rejects(sales.checkout('robert', { tour: TOUR }), reason('closed'));
});

test('ånger: går före öppning, inte efter och inte efter 14 dagar', async () => {
  await buy('bo');
  await sales.regret('bo', { tour: TOUR });
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  assert.equal((await get('sales', 'cs_test_1')).status, 'refunded');
  assert.equal(stripe.st.refunds.size, 1);
  await assert.rejects(sales.regret('bo', { tour: TOUR }), reason('purchase'));
  await buy('bo');
  t += 15 * DAY;
  await assert.rejects(sales.regret('bo', { tour: TOUR }), reason('late'));
  await buy('cia'); await sales.open('cia', { tour: TOUR });
  await assert.rejects(sales.regret('cia', { tour: TOUR }), reason('started'));
  await assert.rejects(sales.open('dan', { tour: TOUR }), reason('purchase'));
});

test('ånger och öppning samtidigt: bara en av dem går igenom', async () => {
  for (const u of ['b1', 'b2', 'b3']) {
    await buy(u);
    const r = await Promise.allSettled([sales.regret(u, { tour: TOUR }), sales.open(u, { tour: TOUR })]);
    assert.equal(r.filter((a) => a.status === 'fulfilled').length, 1);
  }
});

test('ånger: köpet kommer tillbaka om Stripe inte svarar', async () => {
  await buy('bo'); stripe.st.fail = 'refund';
  await assert.rejects(sales.regret('bo', { tour: TOUR }));
  assert.equal((await get('purchases', `bo_${TOUR}`)).started, false);
  assert.equal((await get('sales', 'cs_test_1')).status, 'paid');
  await sales.regret('bo', { tour: TOUR });
  assert.equal(stripe.st.refunds.size, 1);
});

test('dubbel betalning går tillbaka, även om första försöket misslyckas', async () => {
  await sales.checkout('bo', { tour: TOUR }); await sales.checkout('bo', { tour: TOUR });
  const [a, b] = stripe.st.sessions;
  await event('checkout.session.completed', a);
  stripe.st.fail = 'refund';
  await assert.rejects(event('checkout.session.completed', b));
  await event('checkout.session.completed', b); await event('checkout.session.completed', b);
  assert.equal(stripe.st.refunds.size, 1);
  assert.equal([...stripe.st.refunds.values()][0].payment_intent, b.payment_intent);
  assert.equal((await get('sales', b.id)).status, 'refunded');
  await event('charge.refunded', { refunded: true, payment_intent: b.payment_intent });
  assert.ok(await get('purchases', `bo_${TOUR}`)); // det första köpet finns kvar
});

test('utbetalning: efter ångertiden, minst 300 kr, en gång per köp', async () => {
  for (let i = 0; i < 10; i++) await buy(`k${i}`);
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0); // ångertiden har inte gått
  t += HOLD_DAYS * DAY;
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0); // 274,40 kr
  await buy('k10'); await buy('k11');
  t += 31 * DAY;
  await sales.payout({ create: true }); await sales.payout({ create: true }); await sales.payout({ create: false });
  assert.deepEqual(stripe.st.transfers.map((a) => [a.amount, a.destination, a.currency]), [[12 * 2744, 'acct_a', 'sek']]);
  const e = await sales.earnings('anna');
  assert.equal(e.paid, 12 * 2744); assert.equal(e.waiting, 0); assert.equal(e.sold, 12); assert.equal(e.tours[TOUR].sold, 12);
  t += 31 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 1);
});

test('utbetalning: försöker igen utan att betala dubbelt', async () => {
  for (let i = 0; i < 11; i++) await buy(`k${i}`);
  t += HOLD_DAYS * DAY; stripe.st.fail = 'transfer';
  await assert.rejects(sales.payout({ create: true }));
  assert.equal(stripe.st.transfers.length, 0);
  stripe.st.fail = 'transfer-svar'; // överföringen görs, men svaret kommer inte fram
  await assert.rejects(sales.payout({ create: false }));
  await sales.payout({ create: false });
  assert.equal(stripe.st.transfers.length, 1);
  assert.equal((await sales.earnings('anna')).paid, 11 * 2744);
});

test('återbetalning efter utbetalning dras av nästa gång', async () => {
  for (let i = 0; i < 11; i++) await buy(`k${i}`);
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  await event('charge.refunded', { refunded: true, payment_intent: (await get('sales', 'cs_test_1')).pi });
  assert.equal((await get('sales', 'cs_test_1')).status, 'clawback');
  assert.equal((await db.collection('purchases').get()).size, 10);
  t += 20 * DAY; for (let i = 0; i < 12; i++) await buy(`m${i}`);
  t += 20 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[1].amount, 11 * 2744);
  t += 31 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 2);
});

test('bestridd betalning hålls inne', async () => {
  const s = await buy('bo');
  await event('charge.dispute.created', { payment_intent: s.payment_intent });
  assert.equal((await get('sales', s.id)).status, 'disputed');
  await event('charge.dispute.closed', { status: 'won', payment_intent: s.payment_intent });
  assert.equal((await get('sales', s.id)).status, 'paid');
  await event('charge.dispute.created', { payment_intent: s.payment_intent });
  await event('charge.dispute.closed', { status: 'lost', payment_intent: s.payment_intent });
  assert.equal((await get('sales', s.id)).status, 'refunded');
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
});

test('skaparen kopplar konto', async () => {
  await assert.rejects(sales.connect('ny', 'n@x.se', { country: 'Sverige' }), reason('country'));
  assert.equal((await sales.earnings('ny')).started, false);
  const a = await sales.connect('ny', 'n@x.se', { country: 'SE' });
  assert.match(a.url, /account_onboarding/);
  const b = await sales.connect('ny', 'n@x.se', {});
  assert.equal(b.url, a.url);
  const { account } = await get('creators', 'ny');
  assert.equal((await sales.earnings('ny')).ready, false);
  stripe.st.accounts.get(account).ok = true;
  assert.equal((await sales.earnings('ny')).ready, true);
  assert.match((await sales.connect('ny', 'n@x.se', {})).url, /account_dashboard/);
});

test('testköp betalas aldrig ut med riktiga pengar', async () => {
  for (let i = 0; i < 12; i++) await buy(`k${i}`);
  t += HOLD_DAYS * DAY;
  const real = makeSales({ db, stripe, appUrl: 'https://app.test/', live: true, now: () => t });
  await real.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
  await assert.rejects(real.checkout('x', { tour: TOUR }), reason('seller'));
  assert.equal((await real.earnings('anna')).sold, 0);
});

test('kampanj: lägre pris, delat 70/30, och samma pris som knappen visade', async () => {
  await db.doc('admins/robert').set({ owner: true }); await db.doc('admins/granskare').set({ x: 1 });
  t = Date.UTC(2027, 1, 1);
  await assert.rejects(sales.saveCampaigns('bo', { on: true }), reason('owner'));
  await assert.rejects(sales.saveCampaigns('granskare', { on: true }), reason('owner'));
  await assert.rejects(sales.saveCampaigns('robert', { on: true, list: { black: { on: true, pct: 90 } } }), reason('pct'));
  const saved = await sales.saveCampaigns('robert', { on: true });
  assert.deepEqual(await get('config', 'campaigns'), saved);
  await assert.rejects(sales.saveCampaigns('robert', { on: false }), reason('changed')); // gammal flik
  await db.doc(`market/${TOUR}`).update({ offers: true, prices: [{ p: 49, at: Date.UTC(2027, 0, 5) }] });
  await sales.checkout('bo', { tour: TOUR, expect: 49 }); // ingen kampanj än
  t = Date.UTC(2027, 10, 24); // Black Week, 30 %
  await assert.rejects(sales.checkout('bo', { tour: TOUR, expect: 49 }), reason('price'));
  await sales.checkout('bo', { tour: TOUR, expect: 34 });
  const s = stripe.st.sessions.at(-1);
  t = Date.UTC(2027, 11, 1); // betalningen blir klar efter kampanjen: det lovade priset gäller
  await event('checkout.session.completed', s);
  const row = await get('sales', s.id);
  assert.deepEqual([row.total, row.vat, row.creator, row.campaign, row.full], [3400, 680, 1904, 'black-2027', 4900]);
  await buy('cia');
  const plain = await get('sales', stripe.st.sessions.at(-1).id);
  assert.equal(plain.total, 4900); assert.ok(!('campaign' in plain));
  t = Date.UTC(2027, 10, 24); await db.doc(`market/${TOUR}`).update({ offers: false });
  await buy('dan'); assert.equal((await get('sales', stripe.st.sessions.at(-1).id)).total, 4900);
  assert.equal((await sales.earnings('anna')).tours[TOUR].creator, 1904 + 2 * 2744);
});
