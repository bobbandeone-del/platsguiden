// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeAudio } from '../audio.js';
import { makeSales } from '../sales.js';
import { fakeStripe } from './fake-stripe.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-audio';
initializeApp({ projectId });
const db = getFirestore(), DAY = 86400000, TOUR = 'tur123abc';
let stripe, audio, sales, t;
const get = async (path) => (await db.doc(path).get()).data();
const reason = (r) => (e) => e.reason === r;
const event = async (type, object) => { const e = { type, data: { object } }; await sales.event(e); await audio.event(e); };
const payIn = async (currency, settled) => { await audio.checkout('anna', { tour: TOUR, consent: true, currency }); const s = stripe.st.sessions.at(-1); if (settled) stripe.st.settled.set(s.payment_intent, settled); await event('checkout.session.completed', s); return s; };
const pay = async (uid = 'anna') => { await audio.checkout(uid, { tour: TOUR, consent: true }); const s = stripe.st.sessions.at(-1); await event('checkout.session.completed', s); return s; };

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  stripe = fakeStripe(); t = Date.UTC(2027, 0, 5);
  const use = { db, stripe, appUrl: 'https://app.test/', live: false, now: () => t };
  audio = makeAudio(use); sales = makeSales(use);
  await db.doc('config/audio').set({ on: true, fee: 149, vat: 0.25 });
  await db.doc(`tours/${TOUR}`).set({ title: 'Mitt Hässelby', owner: 'anna', shared: false, review: 'none' });
});

test('avgiften tas ut med rätt belopp och moms och låser upp turen', async () => {
  const s = await pay();
  assert.equal(s.params.line_items[0].price_data.unit_amount, 14900);
  assert.equal(s.params.success_url, `https://app.test/?ljud=${TOUR}&kop=klar`);
  assert.equal((await get(`audiofees/${TOUR}`)).owner, 'anna');
  const row = await get(`audiosales/${s.id}`);
  assert.equal(row.vat, 2980); assert.equal(row.total, 14900); assert.equal(row.status, 'paid'); assert.equal(row.consentAt, t);
  assert.equal(await get(`sales/${s.id}`), undefined); // blandas inte ihop med sålda turer
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('paid'));
});
test('i en annan valuta: jämnt belopp, och bokfört i kronorna som kom in', async () => {
  const s = await payIn('eur', { amount: 14400, currency: 'sek' });
  assert.equal(s.params.line_items[0].price_data.currency, 'eur'); assert.equal(s.params.line_items[0].price_data.unit_amount, 1500); assert.equal(s.params.adaptive_pricing.enabled, false);
  const row = await get(`audiosales/${s.id}`);
  assert.equal(row.total, 14400); assert.equal(row.vat, 2880); assert.deepEqual(row.charged, { amount: 1500, currency: 'eur' }); assert.equal((await get(`audiofees/${TOUR}`)).total, 14400);
});
test('växlingen är inte klar: ljudet öppnas direkt och kronorna räknas ut senare', async () => {
  const s = await payIn('usd'); assert.ok(await get(`audiofees/${TOUR}`));
  let row = await get(`audiosales/${s.id}`); assert.equal(row.settling, true); assert.equal(row.total, 14900);
  await audio.settle(); assert.equal((await get(`audiosales/${s.id}`)).settling, true);
  stripe.st.settled.set(s.payment_intent, { amount: 15000, currency: 'sek' }); await audio.settle();
  row = await get(`audiosales/${s.id}`); assert.equal(row.settling, false); assert.equal(row.total, 15000); assert.equal(row.vat, 3000);
});
test('okänd valuta, avgift utanför prisnivåerna och verifierade kända personer', async () => {
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true, currency: 'toString' }), reason('currency'));
  await db.doc('config/audio').update({ fee: 150 }); await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('closed'));
  await db.doc('config/audio').update({ fee: 149 }); await db.doc('verified/anna').set({ name: 'Anna', at: 1 });
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('free'));
});
test('stängt, utan samtycke, någon annans tur och stoppad tur nekas', async () => {
  await assert.rejects(audio.checkout('anna', { tour: TOUR }), reason('consent'));
  await assert.rejects(audio.checkout('bo', { tour: TOUR, consent: true }), reason('tour'));
  await db.doc(`tours/${TOUR}`).update({ review: 'blocked' });
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('state'));
  await db.doc('config/audio').set({ on: false, test: true, fee: 149, vat: 0.25 });
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('closed'));
  await db.doc('config/audio').delete();
  await assert.rejects(audio.checkout('anna', { tour: TOUR, consent: true }), reason('closed'));
});
test('i testläget kan bara granskare betala', async () => {
  await db.doc('config/audio').set({ on: false, test: true, fee: 149, vat: 0.25 });
  await db.doc('admins/anna').set({});
  assert.ok((await audio.checkout('anna', { tour: TOUR, consent: true })).url);
});
test('obetald betalning och upprepad händelse', async () => {
  await audio.checkout('anna', { tour: TOUR, consent: true });
  const s = stripe.st.sessions.at(-1);
  await event('checkout.session.completed', { ...s, payment_status: 'unpaid' });
  assert.equal(await get(`audiofees/${TOUR}`), undefined);
  await event('checkout.session.async_payment_succeeded', s); await event('checkout.session.completed', s);
  assert.equal((await db.collection('audiosales').get()).size, 1); assert.equal(stripe.st.refunds.size, 0);
});
test('betalt i två flikar: den andra betalningen går tillbaka', async () => {
  await audio.checkout('anna', { tour: TOUR, consent: true }); await audio.checkout('anna', { tour: TOUR, consent: true });
  const [a, b] = stripe.st.sessions;
  await event('checkout.session.completed', a); await event('checkout.session.completed', b); await event('checkout.session.completed', b);
  assert.equal(stripe.st.refunds.size, 1); assert.equal((await get(`audiosales/${b.id}`)).status, 'refunded');
  await event('charge.refunded', { refunded: true, payment_intent: b.payment_intent });
  assert.equal((await get(`audiofees/${TOUR}`)).sale, a.id);
});
test('ånger ger pengarna tillbaka och stänger ljudet', async () => {
  const s = await pay();
  await assert.rejects(audio.regret('bo', { tour: TOUR }), reason('purchase'));
  await audio.regret('anna', { tour: TOUR });
  assert.equal(await get(`audiofees/${TOUR}`), undefined); assert.equal((await get(`audiosales/${s.id}`)).status, 'refunded'); assert.equal(stripe.st.refunds.size, 1);
});
test('ånger nekas när turen är delad, inskickad, granskad, genomgången, publicerad eller för gammal', async () => {
  await pay();
  const tour = db.doc(`tours/${TOUR}`), no = (r = 'used') => assert.rejects(audio.regret('anna', { tour: TOUR }), reason(r));
  await tour.update({ shared: true }); await no();
  await tour.update({ shared: false, review: 'pending' }); await no();
  await tour.update({ review: 'none', reviewedAt: 5 }); await no();
  await tour.set({ owner: 'anna', shared: false, review: 'none' }); await db.doc(`audiofees/${TOUR}`).update({ used: true }); await no();
  await db.doc(`audiofees/${TOUR}`).update({ used: false }); await db.doc(`market/${TOUR}`).set({ status: 'hidden' }); await no();
  await db.doc(`market/${TOUR}`).delete(); t += 20 * DAY; await no('late');
});
test('misslyckad återbetalning lämnar allt som det var', async () => {
  const s = await pay(); stripe.st.fail = 'refund';
  await assert.rejects(audio.regret('anna', { tour: TOUR }));
  assert.equal((await get(`audiofees/${TOUR}`)).sale, s.id); assert.equal((await get(`audiosales/${s.id}`)).status, 'paid');
});
test('återbetald i Stripe eller förlorad tvist stänger ljudet', async () => {
  const s = await pay();
  await event('charge.dispute.closed', { status: 'won', payment_intent: s.payment_intent }); assert.ok(await get(`audiofees/${TOUR}`));
  await event('charge.dispute.closed', { status: 'lost', payment_intent: s.payment_intent }); assert.equal(await get(`audiofees/${TOUR}`), undefined);
});
test('kontot tas bort: bokföringen sparas', async () => {
  const s = await pay(); await audio.forget('anna');
  assert.equal(await get(`audiofees/${TOUR}`), undefined); const row = await get(`audiosales/${s.id}`); assert.equal(row.total, 14900); assert.equal(row.owner, ''); assert.equal(row.title, '');
});
