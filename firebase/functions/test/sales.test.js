// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeSales, split, HOLD_DAYS } from '../sales.js';
import { fakeStripe } from './fake-stripe.js';
import { PRICES, priceIn } from '../priser.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-sales';
initializeApp({ projectId });
const db = getFirestore();
const DAY = 86400000, TOUR = 'tur123abc', T0 = Date.UTC(2027, 0, 5);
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
  await db.doc(`market/${TOUR}`).set({ title: 'Gdansk', owner: 'anna', price: 49, status: 'live' });
  stripe.st.accounts.set('acct_a', { ok: true });
  await db.doc('sellers/anna').set({ account: 'acct_a', ready: true, test: true });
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
  await db.doc('sellers/anna').update({ ready: false });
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

test('ånger: går före öppning, inte efter och inte efter ångertiden', async () => {
  await buy('bo');
  await sales.regret('bo', { tour: TOUR });
  assert.equal(await get('purchases', `bo_${TOUR}`), undefined);
  assert.equal((await get('sales', 'cs_test_1')).status, 'refunded');
  assert.equal(stripe.st.refunds.size, 1);
  assert.equal((await get('receipts', 'regret_cs_test_1')).total, 4900);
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
  const { account } = await get('sellers', 'ny');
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
  t = Date.UTC(2027, 10, 24);
  await assert.rejects(sales.checkout('bo', { tour: TOUR, expect: 49, gift: { consent: true } }), reason('price'));
  assert.equal((await db.collection('gifts').get()).size, 0);
  await sales.checkout('bo', { tour: TOUR, expect: 34, gift: { consent: true } }); // presenter har samma pris
  await event('checkout.session.completed', stripe.st.sessions.at(-1));
  const gift = await get('sales', stripe.st.sessions.at(-1).id);
  assert.deepEqual([gift.total, gift.campaign, gift.full], [3400, 'black-2027', 4900]);
  // I andra valutor räknas rabatten på köparens belopp, och kampanjen följer med när Stripe har växlat.
  await assert.rejects(sales.checkout('eva', { tour: TOUR, currency: 'usd', expect: 5 }), reason('price'));
  await sales.checkout('eva', { tour: TOUR, currency: 'usd', expect: 3.5 });
  const us = stripe.st.sessions.at(-1);
  assert.deepEqual([us.amount_total, us.currency, us.metadata.sek, us.metadata.campaign], [350, 'usd', '3400', 'black-2027']);
  stripe.st.settled.set(us.payment_intent, { amount: 3200, currency: 'sek' });
  await event('checkout.session.completed', us);
  const usd = await get('sales', us.id);
  assert.deepEqual([usd.total, usd.creator, usd.charged.amount, usd.campaign, usd.full], [3200, 1792, 350, 'black-2027', 4900]);
  // Sällskapsspelen ingår inte i kampanjer, vad som än står i dokumentet.
  await db.doc('products/spelet1').set({ title: 'Spel', price: 49, status: 'live', offers: true, prices: [{ p: 49, at: 0 }] });
  await sales.checkout('bo', { product: 'spelet1', expect: 49 });
  assert.equal(stripe.st.sessions.at(-1).amount_total, 4900); assert.ok(!stripe.st.sessions.at(-1).metadata.campaign);
  await db.doc(`market/${TOUR}`).update({ offers: false });
  await buy('dan'); assert.equal((await get('sales', stripe.st.sessions.at(-1).id)).total, 4900);
  assert.equal((await sales.earnings('anna')).tours[TOUR].creator, 2 * 1904 + 2 * 2744 + 1792);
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
  assert.equal(stripe.st.transfers[0].amount, 11 * 2744);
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
  assert.deepEqual([s.params.line_items[0].price_data.currency, s.params.line_items[0].price_data.unit_amount, s.params.adaptive_pricing.enabled], ['usd', 500, false]);
  stripe.st.settled.set(s.payment_intent, { amount: 4600, currency: 'sek' });
  await event('checkout.session.completed', s);
  const row = await get('sales', s.id);
  assert.deepEqual([row.total, row.vat, row.creator, row.charged, row.settling], [4600, 920, 2576, { amount: 500, currency: 'usd' }, undefined]);
  assert.equal((await sales.earnings('anna')).waiting, 2576);
  assert.deepEqual((await sales.open('bo', { tour: TOUR, consent: true })).receipt.charged, { amount: 500, currency: 'usd' });
  for (const currency of ['gbp', 'USD', 'constructor']) await assert.rejects(sales.checkout('cy', { tour: TOUR, currency }), reason('free'));
});

test('köp i euro: köparen får turen direkt även om växlingen dröjer, men inget betalas ut innan den är klar', async () => {
  const all = [];
  for (let i = 0; i < 12; i++) all.push(await buy(`k${i}`, TOUR, 'eur'));
  assert.equal((await get('purchases', `k0_${TOUR}`)).started, false);
  assert.deepEqual([(await get('sales', all[0].id)).settling, (await get('sales', all[0].id)).creator], [true, 2744]);
  t += (HOLD_DAYS + 1) * DAY;
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers.length, 0);
  for (const s of all) stripe.st.settled.set(s.payment_intent, { amount: 5500, currency: 'sek' });
  await sales.payout({ create: true });
  assert.equal(stripe.st.transfers[0].amount, 12 * 3080);
  assert.deepEqual([(await get('sales', all[0].id)).total, (await get('sales', all[0].id)).settling], [5500, false]);
});

test('present i en annan valuta, och ånger i samma valuta', async () => {
  await sales.checkout('bo', { tour: TOUR, currency: 'inr', gift: { consent: true } });
  const s = stripe.st.sessions[0];
  stripe.st.settled.set(s.payment_intent, { amount: 2500, currency: 'sek' });
  await event('checkout.session.completed', s);
  assert.equal((await get('sales', s.id)).creator, 1400);
  assert.deepEqual((await sales.regret('bo', { gift: s.metadata.gift })).receipt.charged, { amount: 44900, currency: 'inr' });
});
