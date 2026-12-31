// Körs mot Firestore-emulatorn, se firebase/README.md.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makePasses } from '../passes.js';
import { makeSales } from '../sales.js';
import { makeUsage, KR, PLANS } from '../usage.js';
import { fakeStripe } from './fake-stripe.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-passes';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, T0 = Date.UTC(2027, 0, 5, 12), bo = { uid: 'bo', verified: true };
let t, stripe, usage, passes, sales, gone;
const get = async (path) => (await db.doc(path).get()).data();
const paidOf = async (uid = 'bo') => (await get(`access/${uid}`))?.paid;
const reason = (r) => (e) => e.reason === r;
// Som i index.js: båda hanterarna får alla händelser.
const event = async (type, object) => { const e = { type, data: { object } }; await sales.event(e); await passes.event(e); };
const spend = (kr) => usage.spend(bo, { kind: 'other', cost: kr * KR }, async () => ({ cost: kr * KR }));
async function week() {
  await passes.checkout(bo, 'bo@test.se', { plan: 'week' });
  const s = { ...stripe.st.sessions.at(-1), mode: 'payment' };
  await event('checkout.session.completed', s);
  return s;
}
const invoice = (id, plan, reasonOf, sub = 'sub_1') => ({ id, currency: 'sek', amount_paid: plan === 'year' ? 29900 : 9900, billing_reason: reasonOf, lines: { data: [{ period: { end: (t + (plan === 'year' ? 365 : 31) * DAY) / 1000 } }] },
  parent: { subscription_details: { subscription: sub, metadata: { kind: 'pass', uid: 'bo', plan } } } });
async function subscribe(plan = 'month') {
  await passes.checkout(bo, 'bo@test.se', { plan });
  stripe.st.subs.set('sub_1', { id: 'sub_1', status: 'active', cancel_at: null, metadata: stripe.st.sessions.at(-1).params.subscription_data.metadata });
  await event('invoice.paid', invoice('in_1', plan, 'subscription_create'));
  await event('checkout.session.completed', { ...stripe.st.sessions.at(-1), mode: 'subscription', subscription: 'sub_1' });
}

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  t = T0; gone = false; stripe = fakeStripe();
  const now = () => t;
  usage = makeUsage({ db, now });
  passes = makePasses({ db, stripe, usage, appUrl: 'https://app.test/', live: false, userExists: async () => !gone, now });
  sales = makeSales({ db, stripe, appUrl: 'https://app.test/', live: false, now });
  await db.doc('config/premium').set({ on: true, sell: true, dayCap: 1000 });
  await db.doc('access/bo').set({ trial: { ms: 3600000 } }); // provet är slut
});

test('respass: priset kommer från servern, och samma händelse räknas en gång', async () => {
  const s = await week();
  assert.equal(s.params.line_items[0].price_data.unit_amount, 6900);
  await event('checkout.session.completed', s);
  await event('checkout.session.async_payment_succeeded', s);
  const p = await paidOf();
  assert.equal(p.until, T0 + 7 * DAY); assert.equal(p.pot, 10 * KR);
  assert.equal((await db.collection('passes').get()).size, 1);
  assert.equal((await db.collection('sales').get()).size, 0);
});

test('obetald session ger inget', async () => {
  await passes.checkout(bo, '', { plan: 'week' });
  await event('checkout.session.completed', { ...stripe.st.sessions[0], mode: 'payment', payment_status: 'unpaid' });
  assert.equal(await paidOf(), undefined);
});

test('stängt: ingen kan köpa, i testläge bara granskare', async () => {
  await db.doc('config/premium').set({ on: true });
  await assert.rejects(passes.checkout(bo, '', { plan: 'week' }), reason('closed'));
  await db.doc('config/premium').set({ test: true, sell: true });
  await assert.rejects(passes.checkout(bo, '', { plan: 'week' }), reason('closed'));
  await db.doc('admins/bo').set({});
  await passes.checkout(bo, '', { plan: 'week' });
  await assert.rejects(passes.checkout(bo, '', { plan: 'toString' }), reason('plan'));
});

test('abonnemang: förnyas, och går inte att köpa två gånger', async () => {
  await subscribe();
  assert.equal((await get('billing/bo')).sub, 'sub_1');
  assert.equal((await paidOf()).until, T0 + 33 * DAY);
  await assert.rejects(passes.checkout(bo, '', { plan: 'year' }), reason('bought'));
  await spend(15);
  t += 31 * DAY;
  await event('invoice.paid', invoice('in_2', 'month', 'subscription_cycle'));
  const p = await paidOf();
  assert.equal(p.until, t + 33 * DAY); assert.equal(p.pot, 15 * KR); assert.equal(p.spent, 0);
  assert.equal((await get('billing/bo')).last.id, 'in_1');
  assert.match((await passes.manage(bo)).url, /portal/);
});

test('uppsagt abonnemang: tillgången gäller perioden ut, sedan går det att köpa igen', async () => {
  await subscribe();
  const s = stripe.st.subs.get('sub_1');
  s.cancel_at = (T0 + 31 * DAY) / 1000;
  await event('customer.subscription.updated', s);
  assert.equal((await get('billing/bo')).ends, T0 + 31 * DAY);
  await spend(1);
  s.status = 'canceled';
  await event('customer.subscription.deleted', s);
  assert.equal((await get('billing/bo')).sub, null);
  t += 34 * DAY;
  await assert.rejects(spend(1), reason('trial'));
  await passes.checkout(bo, '', { plan: 'year' });
});

test('ånger: allt tillbaka om inget är använt, annars resten', async () => {
  await week(); t += 3 * DAY;
  assert.equal((await passes.regret(bo)).back, 6900);
  assert.ok((await paidOf()).until <= t);
  await assert.rejects(passes.regret(bo), reason('purchase'));
  await week(); await spend(4);
  assert.equal((await passes.regret(bo)).back, 4140); // 40 % av potten är använd
  await assert.rejects(spend(1), reason('trial'));
  await week(); await spend(10);
  assert.equal((await passes.regret(bo)).back, 0);
  assert.equal(stripe.st.refunds.size, 2);
});

test('ånger av abonnemang avslutar det, och går inte efter 14 dagar', async () => {
  await subscribe('year');
  t += 15 * DAY;
  await assert.rejects(passes.regret(bo), reason('late'));
  t -= 2 * DAY;
  assert.equal((await passes.regret(bo)).back, 29900);
  assert.equal(stripe.st.subs.get('sub_1').status, 'canceled');
  assert.equal((await get('billing/bo')).sub, null);
});

test('ånger: går att försöka igen om Stripe inte svarar, med samma belopp', async () => {
  await week(); await spend(4);
  stripe.st.fail = 'refund';
  await assert.rejects(passes.regret(bo));
  await assert.rejects(spend(1), reason('trial'));
  t += DAY;
  assert.equal((await passes.regret(bo)).back, 4140);
});

test('ånger av ett köp ovanpå ett annat lämnar det första', async () => {
  await week(); await spend(2); await week(); await spend(3);
  assert.equal((await passes.regret(bo)).back, 6900); // de 3 kronorna togs ur det som var kvar av första passet
  const p = await paidOf();
  assert.equal(p.until, T0 + 7 * DAY); assert.equal(p.pot - p.spent, 5 * KR);
});

test('återbetalning i Stripe och bestridd betalning tar bort tillgången', async () => {
  await week();
  const pi = stripe.st.sessions[0].payment_intent;
  await event('charge.refunded', { refunded: false, payment_intent: pi });
  await spend(1);
  await event('charge.dispute.created', { payment_intent: pi });
  await assert.rejects(spend(1), reason('trial'));
  await event('charge.dispute.closed', { status: 'won', payment_intent: pi });
  await event('charge.dispute.closed', { status: 'won', payment_intent: pi });
  assert.equal((await paidOf()).pot, 10 * KR);
  await subscribe();
  await event('charge.refunded', { refunded: true, payment_intent: 'pi_in_1' });
  assert.equal(stripe.st.subs.get('sub_1').status, 'canceled');
  assert.equal((await get('passes/in_1')).status, 'refunded');
});

test('borttaget konto: inget mer dras', async () => {
  await subscribe();
  await passes.forget(bo);
  assert.equal(stripe.st.subs.get('sub_1').status, 'canceled');
  assert.equal(await get('access/bo'), undefined);
  assert.equal((await get('passes/in_1')).status, 'paid');
  gone = true; stripe.st.subs.get('sub_1').status = 'active';
  await event('invoice.paid', invoice('in_2', 'month', 'subscription_cycle'));
  assert.equal(stripe.st.subs.get('sub_1').status, 'canceled');
  assert.equal(stripe.st.refunds.size, 1);
  assert.equal(await get('access/bo'), undefined);
});

test('i språkets valuta: jämna priser, bokfört i kronor och återbetalt i köparens valuta', async () => {
  for (const [plan, currency, amount] of [['week', 'eur', 700], ['month', 'inr', 89900], ['year', 'pln', 11900]]) {
    await passes.checkout(bo, '', { plan, currency });
    const { price_data } = stripe.st.sessions.at(-1).params.line_items[0];
    assert.deepEqual([price_data.currency, price_data.unit_amount, stripe.st.sessions.at(-1).params.adaptive_pricing.enabled], [currency, amount, false]);
  }
  for (const currency of ['gbp', 'EUR', 'constructor']) await assert.rejects(passes.checkout(bo, '', { plan: 'week', currency }), reason('currency'));

  await passes.checkout(bo, '', { plan: 'week', currency: 'eur' });
  const s = { ...stripe.st.sessions.at(-1), mode: 'payment' };
  await event('checkout.session.completed', s);
  let p = await get(`passes/${s.id}`);
  assert.deepEqual([p.total, p.charged, p.settling], [6900, { amount: 700, currency: 'eur' }, true]);
  assert.ok(await paidOf());
  await passes.settle();
  assert.equal((await get(`passes/${s.id}`)).settling, true);
  stripe.st.settled.set(s.payment_intent, { amount: 4400, currency: 'sek' });
  await spend(5);
  const r = await passes.regret(bo);
  assert.deepEqual([r.back, r.currency], [350, 'eur']);
  assert.equal([...stripe.st.refunds.values()].at(-1).amount, 350);
  await passes.settle();
  p = await get(`passes/${s.id}`);
  assert.deepEqual([p.total, p.refunded, p.settling], [4400, 2200, false]);
});

test('abonnemang i en annan valuta: varje faktura räknas om till kronor', async () => {
  stripe.st.settled.set('pi_in_1', { amount: 5450, currency: 'sek' });
  await passes.checkout(bo, '', { plan: 'month', currency: 'eur' });
  await event('invoice.paid', { ...invoice('in_1', 'month', 'subscription_create'), currency: 'eur', amount_paid: 500 });
  const p = await get('passes/in_1');
  assert.deepEqual([p.total, p.charged, p.settling], [5450, { amount: 500, currency: 'eur' }, undefined]);
  stripe.st.settled.set('pi_in_2', { amount: 500, currency: 'eur' });
  await event('invoice.paid', { ...invoice('in_2', 'month', 'subscription_cycle'), currency: 'eur', amount_paid: 500 });
  await assert.rejects(passes.settle());
});

// ---------- Påfyllning ----------

async function extra(n) {
  await passes.checkout(bo, '', { plan: 'extra' });
  const s = { ...stripe.st.sessions.at(-1), id: `extra_${n}`, payment_intent: `pi_extra_${n}`, mode: 'payment' };
  assert.equal(s.params.line_items[0].price_data.unit_amount, 2900); assert.equal(s.params.mode, 'payment');
  await event('checkout.session.completed', s); await event('checkout.session.completed', s); // samma händelse två gånger
}
const extraOf = async () => (await get('access/bo')).extra;

test('påfyllning: bara för den som har en betald period, och används först när potten är slut', async () => {
  await assert.rejects(passes.checkout(bo, '', { plan: 'extra' }), reason('noplan'));
  await usage.giveTest('bo');
  await assert.rejects(passes.checkout(bo, '', { plan: 'extra' }), reason('noplan'));
  await usage.endTest('bo');
  await subscribe(); // går att köpa även med pågående abonnemang
  await extra(1);
  await spend(15);
  assert.equal((await extraOf()).spent, 0);
  await spend(5);
  assert.deepEqual([(await extraOf()).spent, (await paidOf()).spent], [5 * KR, 15 * KR]);
  await assert.rejects(spend(4), reason('pot'));
  t += 31 * DAY;
  await event('invoice.paid', invoice('in_2', 'month', 'subscription_cycle')); // förnyelsen rör inte påfyllningen
  assert.deepEqual([(await extraOf()).pot, (await extraOf()).spent, (await paidOf()).pot], [8 * KR, 5 * KR, 15 * KR]);
  t += 40 * DAY; await spend(3); // perioden är slut, men påfyllningen gäller i ett år
  assert.equal((await extraOf()).spent, 8 * KR);
  await assert.rejects(spend(1), reason('trial'));
});

test('påfyllning: hjälper den som har nått månadens del av årspotten, och kostnaden rättas', async () => {
  await subscribe('year'); await spend(20);
  await assert.rejects(spend(1), reason('month'));
  await extra(1);
  await usage.spend(bo, { kind: 'other', cost: 3 * KR }, async () => ({ cost: KR }));
  assert.deepEqual([(await extraOf()).spent, (await paidOf()).spent], [KR, 20 * KR]);
  const r = await Promise.allSettled(Array.from({ length: 12 }, () => spend(1)));
  assert.ok(r.filter((x) => x.status === 'fulfilled').length <= 7);
  assert.ok((await extraOf()).spent <= 8 * KR);
  t += 368 * DAY; // både året och påfyllningen är slut
  await assert.rejects(spend(1), reason('trial'));
});

test('påfyllning: ångras för sig, och bara det oanvända betalas tillbaka', async () => {
  await week(); await spend(10); await extra(1); await extra(2);
  await spend(5); await spend(5); // 8 kr ur den första, 2 kr ur den andra
  assert.equal((await passes.regret(bo, 'extra')).back, 2175);
  assert.deepEqual([(await extraOf()).pot, (await extraOf()).spent], [10 * KR, 10 * KR]);
  await assert.rejects(passes.regret(bo, 'extra'), reason('purchase'));
  assert.equal((await paidOf()).until, T0 + 7 * DAY); // respasset är kvar
  assert.equal((await passes.regret(bo)).back, 0); // helt använt
  await extra(3).catch((e) => assert.equal(e.reason, 'noplan'));
});

test('marginal: varje köp ger mer än vad Google får kosta, i alla valutor', async () => {
  // ECB 16 december 2026, minus fem procent. Dyrast tänkbara kort (3,15 % + 1,80 kr), växling 2 %, Billing 0,7 % och 27 % moms.
  const { PRICES: P } = await import('../priser.js'), { PRICES: OWN } = await import('../passes.js'), { EXTRA } = await import('../usage.js');
  const FX = { SEK: 1, EUR: 11.37, USD: 10.62, PLN: 2.544, BRL: 1.846, CNY: 1.582, INR: 0.1153 };
  for (const [plan, sek] of Object.entries(OWN)) for (const [cur, list] of Object.values(P)) {
    const kr = list[P.sv[1].indexOf(sek)] * FX[cur] * (cur === 'SEK' ? 1 : 0.95), pot = (plan === 'extra' ? EXTRA : PLANS[plan]).pot / KR;
    const left = kr / 1.27 - kr * 0.0585 - 1.8 - pot;
    assert.ok(left / (kr / 1.27) > 0.4, `${plan} ${cur}: ${left.toFixed(1)} kr kvar`);
  }
});
