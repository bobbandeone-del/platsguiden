// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeSales, split, HOLD_DAYS, NEW_HOLD_DAYS, NEW_PAYOUTS, KEEP_DAYS } from '../sales.js';
import { fakeStripe } from './fake-stripe.js';
import { PRICES, priceIn } from '../priser.js';
import { TERMS, buyerTerms, sellerTerms, firmReady } from '../villkor.js';
import { EU_LIMIT } from '../sales.js';
import { OPEN } from '../lander.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-sales';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, TOUR = 'tur123abc', T0 = Date.UTC(2027, 0, 5);
const FIRM = { name: 'Test AB', org: '1', vat: '1', address: 'x', email: 'x', phone: '1' };
let stripe, sales, t;
const get = async (c, id) => (await db.collection(c).doc(id).get()).data();
const reason = (r) => (e) => e.reason === r;
const event = (type, object) => sales.event({ type, data: { object } });
const buy = async (uid, tour = TOUR, currency) => { await sales.checkout(uid, { tour, ...(currency ? { currency } : {}) }); const s = stripe.st.sessions.at(-1); await event('checkout.session.completed', s); return s; };

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  stripe = fakeStripe(); t = T0;
  sales = makeSales({ db, stripe, appUrl: 'https://app.test/', live: false, now: () => t });
  await db.doc('config/sales').set({ on: true, test: true, vat: 0.25 });
  await db.doc(`market/${TOUR}`).set({ title: 'Gdansk', owner: 'anna', price: 69, status: 'live' });
  stripe.st.accounts.set('acct_a', { ok: true });
  await db.doc('sellers/anna').set({ account: 'acct_a', ready: true, test: true, country: 'us' }); // utan tak
  // Anna har sålt förut, så vanlig väntetid gäller. En ny skapare provas i ett eget test.
  for (const m of ['09', '10', '11']) await db.doc(`payouts/anna_2026-${m}`).set({ seller: 'anna', test: true, status: 'sent' });
});

test('99 kr delas som i underlaget: moms och kortavgift först, sedan hälften var', () => {
  assert.deepEqual(split(99, 0.25), { total: 9900, vat: 1980, fee: 329, creator: 3796, platform: 3795 });
  for (let p = 29; p <= 499; p++) for (const v of [0, 0.06, 0.25]) { const s = split(p, v); assert.equal(s.vat + s.fee + s.creator + s.platform, s.total); }
});

test('köp: priset kommer från servern, och köpet blir klart först när Stripe säger till', async () => {
  const r = await sales.checkout('bo', { tour: TOUR, price: 1 });
  assert.match(r.url, /^https:\/\/pay/);
  assert.equal(stripe.st.sessions[0].params.line_items[0].price_data.unit_amount, 6900);
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  await event('checkout.session.completed', { ...stripe.st.sessions[0], payment_status: 'unpaid' });
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  await event('checkout.session.async_payment_succeeded', stripe.st.sessions[0]);
  await event('checkout.session.completed', stripe.st.sessions[0]);
  assert.equal((await get('purchases', `bo_${TOUR}`)).started, false);
  assert.equal((await db.collection('sales').get()).size, 1);
  assert.equal((await get('sales', 'cs_test_1')).creator, 2730);
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('bought'));
});

test('köp nekas när något saknas', async () => {
  await assert.rejects(sales.checkout('anna', { tour: TOUR }), reason('own'));
  await assert.rejects(sales.checkout('bo', { tour: '../x' }), reason('tour'));
  await assert.rejects(sales.checkout('bo', { tour: 'finnsinte' }), reason('tour'));
  await db.doc('sellers/anna').update({ ready: false });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('seller'));
  await db.doc(`market/${TOUR}`).update({ price: 0 });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('free'));
  await db.doc(`market/${TOUR}`).update({ price: 69, status: 'blocked' });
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

test('ånger: går före öppning, inte efter och inte efter ångertiden', async () => {
  await buy('bo');
  await sales.regret('bo', { tour: TOUR });
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  assert.equal((await get('sales', 'cs_test_1')).status, 'refunded');
  assert.equal(stripe.st.refunds.size, 1);
  assert.equal((await get('receipts', 'regret_cs_test_1')).total, 6900);
  await assert.rejects(sales.regret('bo', { tour: TOUR }), reason('purchase'));
  await buy('bo');
  t += 14 * DAY; // sista dagen kan vara en helgdag, så servern släpper igenom några dagar till
  await sales.regret('bo', { tour: TOUR }); await buy('bo');
  t += 20 * DAY;
  await assert.rejects(sales.regret('bo', { tour: TOUR }), reason('late'));
  await buy('cia'); await sales.open('cia', { tour: TOUR, consent: true });
  await assert.rejects(sales.regret('cia', { tour: TOUR }), reason('started'));
  await assert.rejects(sales.open('dan', { tour: TOUR }), reason('purchase'));
});

test('ånger och öppning samtidigt: bara en av dem går igenom', async () => {
  for (const u of ['b1', 'b2', 'b3']) {
    await buy(u);
    const r = await Promise.allSettled([sales.regret(u, { tour: TOUR }), sales.open(u, { tour: TOUR, consent: true })]);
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
  assert.deepEqual(stripe.st.transfers.map((a) => [a.amount, a.destination, a.currency]), [[12 * 2730, 'acct_a', 'sek']]);
  const e = await sales.earnings('anna');
  assert.equal(e.paid, 12 * 2730); assert.equal(e.waiting, 0); assert.equal(e.sold, 12); assert.equal(e.tours[TOUR].sold, 12);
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
  assert.equal((await sales.earnings('anna')).paid, 11 * 2730);
});

test('återbetalning efter utbetalning dras av nästa gång', async () => {
  for (let i = 0; i < 11; i++) await buy(`k${i}`);
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  await event('charge.refunded', { refunded: true, payment_intent: (await get('sales', 'cs_test_1')).pi });
  assert.equal((await get('sales', 'cs_test_1')).status, 'clawback');
  assert.equal((await db.collection('purchases').get()).size, 10);
  t += 20 * DAY; for (let i = 0; i < 12; i++) await buy(`m${i}`);
  t += 20 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[1].amount, 11 * 2730);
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
  const a = await sales.connect('ny', 'n@x.se', { country: 'SE', terms: TERMS });
  assert.match(a.url, /account_onboarding/);
  const b = await sales.connect('ny', 'n@x.se', {});
  assert.equal(b.url, a.url);
  const { account } = await get('sellers', 'ny');
  assert.equal((await sales.earnings('ny')).ready, false);
  stripe.st.accounts.get(account).ok = true;
  assert.equal((await sales.earnings('ny')).ready, true);
  assert.match((await sales.connect('ny', 'n@x.se', {})).url, /account_dashboard/);
});

test('testköp betalas aldrig ut med riktiga pengar', async () => {
  for (let i = 0; i < 12; i++) await buy(`k${i}`);
  t += HOLD_DAYS * DAY;
  const real = makeSales({ db, stripe, appUrl: 'https://app.test/', live: true, now: () => t, send: async () => {}, emailOf: async () => null, firm: FIRM });
  await db.doc('config/sales').update({ countries: { se: 0.25 }, mailFrom: 'a@test' });
  await real.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
  await assert.rejects(real.checkout('x', { tour: TOUR, land: 'se' }), reason('seller'));
  assert.equal((await real.earnings('anna')).sold, 0);
});

test('öppning kräver samtycke, och bekräftelsen sparas', async () => {
  const s = await buy('bo');
  await assert.rejects(sales.open('bo', { tour: TOUR }), reason('consent'));
  assert.equal((await get('purchases', `bo_${TOUR}`)).started, false);
  assert.equal((await sales.open('bo', { tour: TOUR, consent: true })).receipt.kind, 'start');
  assert.equal((await get('receipts', `start_${s.id}`)).buyer, 'bo');
  assert.equal((await sales.open('bo', { tour: TOUR })).receipt, null);
});

const give = async (uid = 'bo') => { await sales.checkout(uid, { tour: TOUR, gift: { from: 'Bo', to: 'Mormor', note: 'Grattis!', consent: true } }); const s = stripe.st.sessions.at(-1); await event('checkout.session.completed', s); return { s, code: s.metadata.gift }; };

test('present: köps, löses in en gång och öppnas av mottagaren', async () => {
  await assert.rejects(sales.checkout('bo', { tour: TOUR, gift: { to: 'x' } }), reason('consent'));
  await buy('bo'); // givaren kan ha turen själv
  const { s, code } = await give();
  assert.ok(!JSON.stringify(s.params).includes('Mormor')); // hälsningen går inte till Stripe
  await event('checkout.session.completed', s);
  assert.equal((await db.collection('sales').get()).size, 2);
  assert.equal((await get('gifts', code)).note, 'Grattis!');
  await assert.rejects(sales.redeem('anna', { gift: code }), reason('giftown'));
  await assert.rejects(sales.redeem('bo', { gift: code }), reason('have'));
  await assert.rejects(sales.redeem('cia', { gift: 'f'.repeat(24) }), reason('gift'));
  const r = await Promise.allSettled([sales.redeem('cia', { gift: code }), sales.redeem('dan', { gift: code })]);
  assert.equal(r.filter((a) => a.status === 'fulfilled').length, 1);
  const who = r[0].status === 'fulfilled' ? 'cia' : 'dan';
  await sales.redeem(who, { gift: code });
  assert.equal((await get('purchases', `${who}_${TOUR}`)).total, undefined);
  await assert.rejects(sales.regret(who, { tour: TOUR }), reason('gift'));
  await assert.rejects(sales.regret(who, { gift: code }), reason('purchase'));
  await sales.open(who, { tour: TOUR });
  await assert.rejects(sales.regret('bo', { gift: code }), reason('started'));
});

test('present: givaren ångrar före och efter inlösen, och om Stripe inte svarar', async () => {
  const a = await give();
  await sales.regret('bo', { gift: a.code });
  assert.equal((await get('gifts', a.code)).status, 'refunded');
  await assert.rejects(sales.redeem('cia', { gift: a.code }), reason('gift'));
  const b = await give(); await sales.redeem('cia', { gift: b.code });
  stripe.st.fail = 'refund';
  await assert.rejects(sales.regret('bo', { gift: b.code }));
  assert.equal((await get('gifts', b.code)).status, 'redeemed');
  assert.ok(await get('purchases', `cia_${TOUR}`));
  await sales.regret('bo', { gift: b.code });
  assert.equal(await get('purchases', `cia_${TOUR}`), undefined);
  assert.equal(stripe.st.refunds.size, 2);
});

test('present: mottagaren öppnar och givaren ångrar samtidigt, bara en går igenom', async () => {
  for (const u of ['c1', 'c2', 'c3']) {
    const { code } = await give(); await sales.redeem(u, { gift: code });
    const r = await Promise.allSettled([sales.regret('bo', { gift: code }), sales.open(u, { tour: TOUR })]);
    assert.equal(r.filter((a) => a.status === 'fulfilled').length, 1);
  }
});

test('present: skaparen får betalt fast den inte är inlöst, och den gäller även sedan', async () => {
  for (let i = 0; i < 11; i++) await give();
  const code = stripe.st.sessions[0].metadata.gift;
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[0].amount, 11 * 2730);
  t += 200 * DAY; await sales.redeem('cia', { gift: code }); await sales.open('cia', { tour: TOUR });
  await assert.rejects(sales.regret('bo', { gift: code }), reason('started'));
  await event('charge.refunded', { refunded: true, payment_intent: stripe.st.sessions[0].payment_intent });
  assert.equal(await get('purchases', `cia_${TOUR}`), undefined);
  assert.equal((await get('gifts', code)).status, 'refunded');
});

test('present: bestridd betalning går inte att lösa in, och obetalda städas bort', async () => {
  const { s, code } = await give();
  await event('charge.dispute.created', { payment_intent: s.payment_intent });
  await assert.rejects(sales.redeem('cia', { gift: code }), reason('state'));
  await sales.checkout('bo', { tour: TOUR, gift: { consent: true } });
  const late = stripe.st.sessions.at(-1);
  await assert.rejects(sales.redeem('cia', { gift: late.metadata.gift }), reason('gift'));
  t += 8 * DAY; await sales.payout({ create: false });
  assert.equal(await get('gifts', late.metadata.gift), undefined);
  await event('checkout.session.completed', late);
  await sales.redeem('cia', { gift: late.metadata.gift });
});

test('borttaget konto: personuppgifter försvinner, bokföring och betalda presenter finns kvar', async () => {
  await buy('bo'); await sales.open('bo', { tour: TOUR, consent: true }); const { code } = await give(), old = await give();
  await sales.redeem('dan', { gift: old.code });
  await sales.forget('bo');
  await sales.open('dan', { tour: TOUR });
  for (const c of ['purchases', 'receipts']) assert.equal((await db.collection(c).where('buyer', '==', 'bo').get()).size, 0);
  assert.deepEqual([(await get('gifts', code)).buyer, (await get('gifts', code)).note], ['', '']);
  assert.equal((await db.collection('sales').get()).size, 3);
  await sales.redeem('cia', { gift: code });
  await sales.forget('anna'); assert.ok(await get('sellers', 'anna')); // har pengar att få
});

test('egen produkt: ingen skapare och ingen andel, men samma köp, ånger och present', async () => {
  await assert.rejects(sales.checkout('bo', { product: 'flaskan' }), reason('tour'));
  await db.doc('products/flaskan').set({ title: 'Snurra flaskan', price: 39, status: 'live' });
  await assert.rejects(sales.checkout('bo', { tour: 'flaskan' }), reason('tour'));
  await sales.checkout('bo', { product: 'flaskan' });
  const s = stripe.st.sessions.at(-1); assert.match(s.params.success_url, /\?sallskap=flaskan&kop=klar$/);
  await event('checkout.session.completed', s);
  const row = await get('sales', s.id); assert.deepEqual([row.creator, row.seller, row.total, row.product], [0, '', 3900, true]);
  assert.equal((await get('purchases', 'bo_flaskan')).product, true);
  await sales.regret('bo', { tour: 'flaskan' });
  assert.equal(await get('purchases', 'bo_flaskan'), undefined);
  await sales.checkout('bo', { product: 'flaskan', gift: { consent: true } });
  const g = stripe.st.sessions.at(-1); await event('checkout.session.completed', g);
  assert.deepEqual(await sales.redeem('cia', { gift: g.metadata.gift }), { tour: 'flaskan', product: true });
  await sales.open('cia', { tour: 'flaskan' });
  assert.equal((await get('purchases', 'cia_flaskan')).product, true);
  t += 60 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
});

test('Storiways egen tur: ingen säljare, inget tak och ingen andel, men stopp, ånger och present fungerar', async () => {
  const H = 'garbo12345';
  await db.doc(`market/${H}`).set({ title: 'Garbo', owner: 'storiway', price: 99, status: 'hidden' });
  await assert.rejects(sales.checkout('bo', { tour: H }), reason('tour'));
  await db.doc(`market/${H}`).update({ status: 'live' });
  const s = await buy('bo', H); assert.equal(s.metadata.seller, undefined);
  const row = await get('sales', s.id); assert.deepEqual([row.creator, row.seller, row.house, row.product, row.total], [0, '', true, undefined, 9900]);
  assert.equal((await get('purchases', `bo_${H}`)).product, undefined);
  await sales.regret('bo', { tour: H }); assert.equal(await get('purchases', `bo_${H}`), undefined);
  // Stripe är inte klart med avgiften vid köpet: andelen ska ändå bli noll när den räknas klart
  await db.doc(`sales/${s.id}`).update({ status: 'paid', settling: true, rate: 0.25, creator: 0 });
  t += 90 * DAY; await sales.payout({ create: true });
  assert.deepEqual([(await get('sales', s.id)).settling, (await get('sales', s.id)).creator, stripe.st.transfers.length], [false, 0, 0]);
  await db.doc(`sales/${s.id}`).update({ status: 'refunded' });
  await sales.checkout('bo', { tour: H, gift: { consent: true } });
  const g = stripe.st.sessions.at(-1); await event('checkout.session.completed', g);
  assert.deepEqual(await sales.redeem('cia', { gift: g.metadata.gift }), { tour: H, product: false });
  await sales.open('cia', { tour: H });
  await buy('eva', H);
  await db.doc('admins/robert').set({ x: 1 });
  const out = await sales.stop('robert', { tour: H, reason: 'Fel', refund: true });
  assert.deepEqual([out.refunded, out.left, (await get('stops', H)).seller], [2, 0, '']);
  assert.equal(await get('purchases', `eva_${H}`), undefined);
  assert.equal((await db.collection('mails').where('kind', '==', 'stop').get()).size, 0);
});

test('gruppspel: rummet försvinner för alla när köpet betalas tillbaka eller turen stoppas, men bara då', async () => {
  const room = async (id, host, tour = TOUR) => { await db.doc(`rooms/${id}`).set({ host, tour, src: 'market' }); await db.doc(`rooms/${id}/content/main`).set({ steps: [1] }); await db.doc(`rooms/${id}/media/a`).set({ data: 'x' }); };
  const gone = async (id) => !(await get('rooms', id)) && !(await get(`rooms/${id}/content`, 'main')) && !(await get(`rooms/${id}/media`, 'a'));
  const s = await buy('bo'); await sales.open('bo', { tour: TOUR, consent: true });
  await room('r1', 'bo'); await room('r2', 'eva'); await room('r3', 'bo', 'annantur1');
  await event('charge.refunded', { refunded: true, payment_intent: s.payment_intent });
  assert.deepEqual([await gone('r1'), await gone('r2'), await gone('r3')], [true, false, false]);
  // Köpt på nytt: samma händelse igen rör inte det nya spelet
  await buy('bo'); await room('r4', 'bo');
  await event('charge.refunded', { refunded: true, payment_intent: s.payment_intent });
  assert.equal(await gone('r4'), false);
  // En present: rummet hör till den som löste in den
  await sales.checkout('bo2', { tour: TOUR, gift: { consent: true } }); const g = stripe.st.sessions.at(-1); await event('checkout.session.completed', g);
  await sales.redeem('cia', { gift: g.metadata.gift }); await room('r5', 'cia');
  await event('charge.dispute.closed', { status: 'lost', payment_intent: g.payment_intent });
  assert.equal(await gone('r5'), true);
  await db.doc('admins/robert').set({ x: 1 }); await sales.stop('robert', { tour: TOUR, reason: 'Fel' });
  assert.deepEqual([await gone('r2'), await gone('r4'), await gone('r3')], [true, true, false]);
});

test('prisnivåerna är lika i appen, på hemsidan och på servern', async () => {
  for (const f of ['../../../priser.js', '../../../web/priser.js']) assert.deepEqual((await import(f)).PRICES, PRICES);
  for (const [, l] of Object.values(PRICES)) assert.equal(l.length, PRICES.sv[1].length);
  assert.equal(priceIn(99, 'usd'), 9);
  for (const [p, c] of [[50, 'sek'], [0, 'usd'], [99, 'gbp'], [99, 'constructor']]) assert.equal(priceIn(p, c), undefined);
});

test('samma nivå är ungefär lika mycket värd i alla valutor, så att ingen tjänar på att byta språk', () => {
  // Kronor per enhet, ECB 24 december 2026. Uppdatera kurserna här och se om beloppen fortfarande håller.
  const rate = { SEK: 1, USD: 10.508, EUR: 11.238, PLN: 2.54, BRL: 1.86, CNY: 1.573, INR: 0.1131 };
  for (const [c, l] of Object.values(PRICES)) l.forEach((n, i) => { const k = n * rate[c] / PRICES.sv[1][i]; assert.ok(k > 0.9 && k < 1.17, `${n} ${c} är ${Math.round(k * 100)} % av ${PRICES.sv[1][i]} kr`); });
});

test('köp i dollar: nivåns belopp dras, och skaparen får sin del av kronorna som kom in', async () => {
  await sales.checkout('bo', { tour: TOUR, currency: 'usd' });
  const s = stripe.st.sessions[0];
  assert.deepEqual([s.params.line_items[0].price_data.currency, s.params.line_items[0].price_data.unit_amount, s.params.adaptive_pricing.enabled], ['usd', 700, false]);
  stripe.st.settled.set(s.payment_intent, { amount: 4600, currency: 'sek', fee: 300 });
  await event('checkout.session.completed', s);
  const row = await get('sales', s.id);
  assert.deepEqual([row.total, row.vat, row.creator, row.charged, row.settling, row.fee], [4600, 920, 1690, { amount: 700, currency: 'usd' }, undefined, 300]);
  assert.equal((await sales.earnings('anna')).waiting, 1690);
  assert.deepEqual((await sales.open('bo', { tour: TOUR, consent: true })).receipt.charged, { amount: 700, currency: 'usd' });
  for (const currency of ['gbp', 'USD', 'constructor']) await assert.rejects(sales.checkout('cy', { tour: TOUR, currency }), reason('free'));
});

test('köp i euro: köparen får turen direkt även om växlingen dröjer, men inget betalas ut innan den är klar', async () => {
  const all = [];
  for (let i = 0; i < 12; i++) all.push(await buy(`k${i}`, TOUR, 'eur'));
  assert.equal((await get('purchases', `k0_${TOUR}`)).started, false);
  assert.deepEqual([(await get('sales', all[0].id)).settling, (await get('sales', all[0].id)).creator], [true, 2618]);
  t += (HOLD_DAYS + 1) * DAY;
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
  for (const s of all) stripe.st.settled.set(s.payment_intent, { amount: 7700, currency: 'sek', fee: 300 });
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[0].amount, 12 * 2930);
  assert.deepEqual([(await get('sales', all[0].id)).total, (await get('sales', all[0].id)).settling], [7700, false]);
});

test('present i en annan valuta, och ånger i samma valuta', async () => {
  await sales.checkout('bo', { tour: TOUR, currency: 'inr', gift: { consent: true } });
  const s = stripe.st.sessions[0];
  stripe.st.settled.set(s.payment_intent, { amount: 2500, currency: 'sek', fee: 100 });
  await event('checkout.session.completed', s);
  assert.equal((await get('sales', s.id)).creator, 950);
  assert.deepEqual((await sales.regret('bo', { gift: s.metadata.gift })).receipt.charged, { amount: 64900, currency: 'inr' });
});

test('skaparen tar bort sitt konto: köparna har kvar turen, resten städas bort och de sista pengarna betalas ut', async () => {
  await db.doc(`market/${TOUR}`).update({ ownerName: 'Anna' }); await db.doc(`market/${TOUR}/content/main`).set({ steps: [1] }); await db.doc(`market/${TOUR}/reviews/x`).set({ stars: 5 });
  await db.doc('market/osald').set({ title: 'Osåld', owner: 'anna', price: 69, status: 'live' });
  await buy('bo'); await buy('cia'); await sales.open('bo', { tour: TOUR, consent: true });
  await sales.forget('anna');
  const m = await get('market', TOUR);
  assert.deepEqual([m.owner, m.ownerName, m.status], ['', '', 'hidden']);
  assert.equal((await get('market', 'osald')).owner, 'anna'); // den tar appen bort
  assert.equal(await get(`market/${TOUR}/reviews`, 'x'), undefined);
  await assert.rejects(sales.checkout('dan', { tour: TOUR }), reason('tour'));
  t += (HOLD_DAYS + 1) * DAY;
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[0].amount, 2 * 2730); // under 300 kr
  assert.equal(await get('sellers', 'anna'), undefined);
  t += KEEP_DAYS * DAY;
  await sales.payout({ create: false });
  assert.ok(await get('market', TOUR)); // cia har inte öppnat än
  await sales.open('cia', { tour: TOUR, consent: true });
  t += (KEEP_DAYS - 1) * DAY; await sales.payout({ create: false }); assert.ok(await get(`market/${TOUR}/content`, 'main'));
  t += 2 * DAY; await sales.payout({ create: false });
  assert.deepEqual([await get('market', TOUR), await get(`market/${TOUR}/content`, 'main')], [undefined, undefined]);
});

test('stoppad tur: pengarna hålls inne, inget nytt köp eller öppning, och ingen annan än granskaren får stoppa', async () => {
  await db.doc('admins/chef').set({});
  for (let i = 0; i < 11; i++) await buy(`k${i}`);
  await assert.rejects(sales.stop('anna', { tour: TOUR }), reason('admin'));
  assert.deepEqual(await sales.stop('chef', { tour: TOUR }), { ok: true, refunded: 0, left: 0 });
  await assert.rejects(sales.open('k0', { tour: TOUR, consent: true }), reason('stopped'));
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
  const e = await sales.earnings('anna');
  assert.equal(e.held, 11 * 2730); assert.equal(e.waiting, 0);
  await sales.regret('k1', { tour: TOUR }); // ångertiden har gått ut, men turen gick aldrig att öppna
  assert.equal(await get('purchases', `k1_${TOUR}`), undefined);
  await sales.stop('chef', { tour: TOUR, release: true });
  await buy('k11'); t += 31 * DAY; await sales.payout({ create: true });
  assert.deepEqual(stripe.st.transfers.map((x) => x.amount), [11 * 2730]);
});

test('stoppad tur med återbetalning: alla köp och presenter går tillbaka, även öppnade och utbetalda', async () => {
  await db.doc('admins/chef').set({});
  await db.doc('market/annan1').set({ title: 'Annan', owner: 'anna', price: 69, status: 'live' });
  for (let i = 0; i < 11; i++) await buy(`k${i}`);
  await sales.open('k0', { tour: TOUR, consent: true });
  t += HOLD_DAYS * DAY; await sales.payout({ create: true }); // redan utbetalt till skaparen
  assert.equal(stripe.st.transfers.length, 1);
  const { code } = await give(); await buy('ny'); await buy('ny', 'annan1');
  stripe.st.fail = 'refund';
  assert.deepEqual(await sales.stop('chef', { tour: TOUR, refund: true }), { ok: true, refunded: 12, left: 1 });
  await sales.payout({ create: false }); // resten tas nästa dag
  assert.equal(stripe.st.refunds.size, 13);
  assert.equal((await db.collection('purchases').get()).size, 1); // köpet av den andra turen finns kvar
  assert.equal((await get('gifts', code)).status, 'refunded');
  const st = (await db.collection('sales').where('tour', '==', TOUR).get()).docs.map((d) => d.data().status);
  assert.equal(st.filter((x) => x === 'clawback').length, 11); assert.equal(st.filter((x) => x === 'refunded').length, 2);
  await sales.payout({ create: false });
  assert.equal(stripe.st.refunds.size, 13);
  assert.equal((await sales.earnings('anna')).waiting, 2730 - 11 * 2730); // dras av på kommande försäljning
});

test('stoppad tur: skaparens andra turer säljs och betalas ut som vanligt', async () => {
  await db.doc('admins/chef').set({});
  await db.doc('market/annan1').set({ title: 'Annan', owner: 'anna', price: 69, status: 'live' });
  for (let i = 0; i < 11; i++) { await buy(`k${i}`, 'annan1'); await buy(`k${i}`); }
  await sales.stop('chef', { tour: TOUR });
  await sales.checkout('ny', { tour: 'annan1' });
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  assert.deepEqual(stripe.st.transfers.map((x) => x.amount), [11 * 2730]);
  const e = await sales.earnings('anna');
  assert.equal(e.held, 11 * 2730); assert.equal(e.paid, 11 * 2730);
});

test('turen stoppas när utbetalningen är bokad men inte skickad: den görs om utan turen', async () => {
  await db.doc('admins/chef').set({});
  await db.doc('market/annan1').set({ title: 'Annan', owner: 'anna', price: 69, status: 'live' });
  for (let i = 0; i < 11; i++) { await buy(`k${i}`, 'annan1'); await buy(`k${i}`); }
  t += HOLD_DAYS * DAY; stripe.st.fail = 'transfer';
  await assert.rejects(sales.payout({ create: true }));
  await sales.stop('chef', { tour: TOUR, refund: true });
  await sales.payout({ create: false });
  assert.equal(stripe.st.transfers.length, 0);
  t += 31 * DAY; await sales.payout({ create: true });
  assert.deepEqual(stripe.st.transfers.map((x) => x.amount), [11 * 2730]);
  assert.equal((await sales.earnings('anna')).waiting, 0); // inget att dra av, pengarna gick aldrig ut
});

test('ny skapare: de tre första utbetalningarna väntar 60 dagar, sedan 20', async () => {
  for (const m of ['09', '10', '11']) await db.doc(`payouts/anna_2026-${m}`).delete();
  const round = async (n) => { for (let i = 0; i < 11; i++) await buy(`r${n}_${i}`); };
  for (let n = 0; n < NEW_PAYOUTS; n++) {
    await round(n);
    t += (NEW_HOLD_DAYS - 1) * DAY; await sales.payout({ create: true });
    assert.equal(stripe.st.transfers.length, n); // en dag för tidigt
    t += DAY; await sales.payout({ create: true });
    assert.equal(stripe.st.transfers.length, n + 1);
  }
  await round('x'); t += 31 * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, NEW_PAYOUTS + 1);
});

test('tillfälligt tak: försäljningen pausas vid 990 kr per år, men inte för gratis länder eller när taket är borta', async () => {
  await db.doc('sellers/anna').update({ country: 'se' });
  await db.doc('market/annan1').set({ title: 'Annan', owner: 'anna', price: 499, status: 'live' });
  for (let i = 0; i < 36; i++) await buy(`k${i}`); // 36 x 27,30 = 982,80 kr
  await assert.rejects(sales.checkout('ny', { tour: TOUR }), reason('cap'));
  assert.deepEqual((await sales.earnings('anna')).cap, { limit: 99000, used: 36 * 2730, paused: ['Annan', 'Gdansk'] });
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[0].amount, 36 * 2730);
  await assert.rejects(sales.checkout('ny', { tour: TOUR }), reason('cap')); // utbetalt räknas hela året
  await db.doc('config/sales').update({ capFree: ['se'] }); await sales.checkout('ny', { tour: TOUR });
  await db.doc('config/sales').update({ capFree: [], cap: 0 }); await sales.checkout('ny', { tour: TOUR });
  await db.doc('config/sales').update({ cap: 990 }); await assert.rejects(sales.checkout('ny', { tour: TOUR }), reason('cap'));
  t += 365 * DAY; await sales.checkout('ny', { tour: TOUR }); // nytt år
  await db.doc('config/sales').update({ capFree: ['se'] });
  assert.equal((await sales.earnings('anna')).cap, undefined);
});

test('tillfälligt tak: köp som hann gå förbi taket betalas ut först nästa år', async () => {
  for (let i = 0; i < 40; i++) await buy(`k${i}`);
  await db.doc('sellers/anna').update({ country: 'se' });
  t += HOLD_DAYS * DAY; await sales.payout({ create: true });
  t += 31 * DAY; await sales.payout({ create: true });
  assert.deepEqual(stripe.st.transfers.map((x) => x.amount), [36 * 2730]);
  await db.doc('sellers/anna').update({ closing: true });
  t += 340 * DAY; await sales.payout({ create: true });
  assert.deepEqual(stripe.st.transfers.map((x) => x.amount), [36 * 2730, 4 * 2730]);
});

test('land: momsen följer landet, stängda länder nekas, och landet sparas som bevis', async () => {
  await db.doc('config/sales').update({ countries: { se: 0.25, de: 0.25, no: 0 } });
  await assert.rejects(sales.checkout('bo', { tour: TOUR }), reason('land'));
  await assert.rejects(sales.checkout('bo', { tour: TOUR, land: 'us' }), reason('land'));
  await assert.rejects(sales.checkout('bo', { tour: TOUR, land: 'constructor' }), reason('land'));
  await sales.checkout('bo', { tour: TOUR, land: 'no' });
  assert.equal(stripe.st.sessions.at(-1).metadata.rate, '0');
  await sales.checkout('bo', { tour: TOUR, land: 'de' });
  await event('checkout.session.completed', { ...stripe.st.sessions.at(-1), customer_details: { address: { country: 'DE' } } });
  const s = (await db.collection('sales').get()).docs[0].data();
  assert.deepEqual([s.land, s.billLand, s.euYear, s.terms, s.vat], ['de', 'de', 2027, TERMS, 1380]);
});

test('andra EU-länder stannar vid gränsen för svensk moms, men inte med OSS, och Sverige påverkas inte', async () => {
  await db.doc('config/sales').update({ countries: { se: 0.25, de: 0.25 } });
  await db.doc('sales/stor').set({ euYear: 2026, total: EU_LIMIT * 1.25, status: 'paid_out' });
  await assert.rejects(sales.checkout('bo', { tour: TOUR, land: 'de' }), reason('land'));
  await sales.checkout('bo', { tour: TOUR, land: 'se' });
  await db.doc('config/sales').update({ oss: true });
  await sales.checkout('bo', { tour: TOUR, land: 'de' });
});

test('riktiga pengar kräver länder, avsändare och ifyllda uppgifter om säljaren', async () => {
  await db.doc('sellers/anna').update({ test: false });
  const make = (more) => makeSales({ db, stripe, appUrl: 'https://app.test/', live: true, now: () => t, emailOf: async () => 'x@test', ...more });
  const send = async () => {}, d = { tour: TOUR, land: 'se' };
  await assert.rejects(make({ send, firm: FIRM }).checkout('bo', d), reason('closed'));
  await db.doc('config/sales').update({ countries: { se: 0.25 }, mailFrom: 'a@test' });
  await assert.rejects(make({ firm: FIRM }).checkout('bo', d), reason('closed'));
  await assert.rejects(make({ send, firm: { ...FIRM, org: '' } }).checkout('bo', d), reason('closed'));
  await make({ send, firm: FIRM }).checkout('bo', d);
});

test('mejl: köp, öppning, ånger, stopp och tak skickas en gång och provas igen om tjänsten är nere', async () => {
  await db.doc('config/sales').update({ mailFrom: 'Storiway <kop@test>' });
  const out = []; let down = true;
  sales = makeSales({ db, stripe, appUrl: 'https://app.test/', live: false, now: () => t, emailOf: async (u) => (u === 'borta' ? null : `${u}@test`), send: async (m) => { if (down) throw new Error('nere'); out.push(m); } });
  const s = await buy('bo');
  assert.equal(out.length, 0);
  down = false; await sales.payout({ create: false });
  await event('checkout.session.completed', s); await sales.payout({ create: false });
  assert.deepEqual(out.map((m) => [m.id, m.to]), [[`order_${s.id}`, 'bo@test']]);
  assert.match(out[0].text, /Withdrawal form|WITHDRAWAL FORM/); assert.match(out[0].text, /tur=tur123abc/);
  await sales.open('bo', { tour: TOUR, consent: true });
  await sales.checkout('eva', { tour: TOUR, lang: 'sv' }); await event('checkout.session.completed', stripe.st.sessions.at(-1));
  await sales.regret('eva', { tour: TOUR });
  assert.match(out.at(-1).subject, /ångrat/); assert.match(out.at(-1).text, /69,00/);
  await buy('borta'); assert.ok(!out.some((m) => m.to === 'borta@test'));
  await db.doc('sellers/anna').update({ country: 'se', lang: 'sv' });
  for (let i = 0; i < 34; i++) await buy(`m${i}`);
  assert.equal(out.filter((m) => m.id === 'cap_anna_2027').length, 1);
  await db.doc('admins/robert').set({ x: 1 });
  await sales.stop('robert', { tour: TOUR, refund: false, reason: 'Fel bild' }); await sales.stop('robert', { tour: TOUR, refund: true, reason: 'Fel bild' });
  assert.equal(out.filter((m) => m.id.startsWith('stop_')).length, 1); assert.match(out.find((m) => m.id.startsWith('stop_')).text, /Skäl: Fel bild/);
  await sales.forget('bo'); assert.ok((await db.collection('mails').where('uid', '==', 'bo').get()).empty);
});

test('skaparen måste godkänna den senaste versionen av villkoren', async () => {
  await assert.rejects(sales.connect('ny', 'ny@test', { country: 'se' }), reason('terms'));
  await assert.rejects(sales.connect('ny', 'ny@test', { country: 'se', terms: '2020-01-01' }), reason('terms'));
  await sales.connect('ny', 'ny@test', { country: 'se', terms: TERMS });
  assert.deepEqual([(await get('sellers', 'ny')).terms, (await get('sellers', 'ny')).termsAt], [TERMS, T0]);
});

test('villkoren har lika många rader på båda språken och inga tomma uppgifter när allt är ifyllt', () => {
  assert.ok(firmReady(FIRM));
  for (const f of [buyerTerms, sellerTerms]) { assert.equal(f('sv', FIRM).split('\n').length, f('en', FIRM).split('\n').length); assert.doesNotMatch(f('sv', FIRM) + f('en', FIRM), /[{}]|\[…\]/); }
});

test('länder i hela världen: listan öppnas med true, varje land stannar vid sin gräns, och okontrollerade länder är stängda', async () => {
  await db.doc('config/sales').update({ countries: true });
  for (const c of ['gb', 'in', 'ch', 'ca', 'br', 'cn']) await assert.rejects(sales.checkout('bo', { tour: TOUR, land: c }), reason('land'));
  for (const c of ['se', 'de', 'no', 'us', 'hk']) await sales.checkout('bo', { tour: TOUR, land: c });
  await sales.checkout('bo', { tour: TOUR, land: 'no' }); await event('checkout.session.completed', stripe.st.sessions.at(-1));
  const s = (await db.collection('sales').get()).docs[0].data();
  assert.deepEqual([s.landYear, s.vat, s.euYear], ['no_2027', 0, undefined]);
  await db.doc('sales/n1').set({ landYear: 'no_2026', total: OPEN.no.max * 100 - 6900 });
  await assert.rejects(sales.checkout('eva', { tour: TOUR, land: 'no' }), reason('land'));
  const b = db.batch(); for (let i = 0; i < OPEN.us.antal; i++) b.set(db.doc(`sales/u${i}`), { landYear: 'us_2027', total: 100 }); await b.commit();
  await assert.rejects(sales.checkout('eva', { tour: TOUR, land: 'us' }), reason('land'));
  await db.doc('config/sales').update({ countries: ['se'] });
  await sales.checkout('eva', { tour: TOUR, land: 'se' });
  await assert.rejects(sales.checkout('eva', { tour: TOUR, land: 'de' }), reason('land'));
});
