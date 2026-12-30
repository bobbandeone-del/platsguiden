// Köp av turer: priser, köp, ånger, återbetalning och utbetalning till skaparna.
// Ren logik utan Firebase-omslag, så att den går att testa med en låtsas-Stripe. index.js kopplar in den riktiga.
//
//   config/sales            { on, test, vat, cap, capFree }  on = alla kan köpa, test = bara granskare
//                           cap = tillfälligt tak i kronor per skapare och kalenderår (0 = inget), capFree = länder utan tak
//                           countries: länder där köparen får bo. true = alla i lander.js, annars en lista med landskoder. Saknas den gäller vat för alla
//                           (bara i testläge). mailFrom = avsändaren för bekräftelserna,
//                           oss = true när företaget är anslutet till OSS (då gäller varje lands sats och ingen gräns)
//   mails/{id}              bekräftelser som ska skickas. sent = skickad. Går det inte provas de igen varje dag
//   sellers/{uid}           { account, ready, test, country }  skaparens konto hos Stripe
//   purchases/{uid}_{tur}   finns = köpt eller fått, started = öppnad (då går stegen att läsa, se firestore.rules)
//                           product = true är något Storiway säljer självt (products/{id}): ingen skapare, ingen andel
//   gifts/{kod}             en present: pending > ready > redeemed, eller refunded. Den som har koden kan lösa in den
//   receipts/{id}           bekräftelser som köparen kan ladda ner: på öppning (ångerrätten upphör) och på ånger
//   sales/{session}         en rad per betalning. Tas aldrig bort, behövs i bokföringen
//   payouts/{uid}_{månad}   en utbetalning till en skapare
//   stops/{tur}             finns = granskaren har stoppat turen: { refund, by, at }. Skaparens pengar för den hålls inne,
//                           och med refund betalas alla köp tillbaka. Skaparens andra turer påverkas inte
//
// Priset på turen är en nivå i hela kronor, med moms. Köparen betalar nivåns belopp i sin egen valuta (priser.js).
// Belopp i sales är alltid i öre, svenska kronor. Vid köp i en annan valuta (charged) räknas de på vad Stripe faktiskt
// satte in efter växlingen. Dröjer det beskedet står en beräkning så länge och settling = true, och inget betalas ut.
// Skaparen får sin del av en present när ångertiden har gått, även om presenten inte är inlöst. Pengarna kan inte
// vänta på mottagaren, eftersom Stripe håller dem i högst 90 dagar.
// En sale går: paid > paying > paid_out. Eller refunding > refunded, disputed, och clawback/settled när pengar
// som redan är utbetalda ska dras av på nästa utbetalning.

import { randomBytes } from 'node:crypto';
import { AggregateField } from 'firebase-admin/firestore';
import { priceIn } from './priser.js';
import { TERMS, firmReady } from './villkor.js';
import { letter } from './mejl.js';
import { openLands, EU_LAND } from './lander.js';

export const PLATFORM_SHARE = 0.5;
// Ångerrätten är 14 dagar, räknat från dagen efter köpet, så länge turen inte är öppnad. Slutar tiden på en helg eller
// helgdag gäller nästa vardag. Fem extra dagar täcker det utan en helgkalender.
export const REGRET_DAYS = 14 + 5;
export const HOLD_DAYS = 20;       // pengar betalas ut först när ångertiden har gått
// En ny skapares pengar väntar längre, så att en olaglig tur hinner upptäckas innan pengarna är borta. Räknas i hela
// datum: ett köp som precis missar en utbetalning är då högst 90 dagar vid nästa, och längre håller Stripe inte pengar.
export const NEW_HOLD_DAYS = 60, NEW_PAYOUTS = 3;
// Tillfälligt tak på vad en skapare får per kalenderår (Robert 29 december 2026), tills skatten är utredd. Ersättning under
// 1 000 kr per person och år är fri från arbetsgivaravgifter (socialavgiftslagen 2 kap. 14 §). Räknas på det som betalas ut
// under året. Svenska avgifter gäller normalt bara arbete i Sverige (4 §), men EU:s regler, som även omfattar Norge,
// Liechtenstein, Schweiz och Storbritannien, kan ge avgifter i skaparens land. Därför är bara de fyra andra länderna utan tak.
// config/sales går före de här värdena. Samma värden finns i tours.js.
export const CAP = 990, CAP_FREE = ['us', 'ca', 'au', 'sg'];
export const GIFT_TEXT = 300, GIFT_NAME = 60;
export const KEEP_DAYS = 365;     // så länge finns en köpt tur kvar efter öppningen när skaparen har tagit bort sitt konto
const PENDING_DAYS = 7;            // en present som aldrig betalades städas bort
export const MIN_PAYOUT = 30000;   // öre
const STOP_BATCH = 100;            // så många återbetalningar hinns med i ett anrop
const DAY = 86400000, MAX_SALES = 400; // en databasskrivning tar högst 500 dokument

export class SalesError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}
const fail = (code, reason) => { throw new SalesError(code, reason); };

// Stripes avgift för ett vanligt EU-kort (stripe.com/se/pricing, dec 2026), i öre. Bara en beräkning tills den verkliga är känd.
export const cardFee = (total) => Math.round(total * 0.015) + 180;
// Moms och kortavgift dras först. Resten delas lika mellan skaparen och plattformen (Roberts val 29 december 2026).
export function split(price, vat, fee = cardFee(Math.round(price * 100))) {
  const total = Math.round(price * 100);
  const net = Math.round(total / (1 + vat));
  const creator = Math.max(0, Math.round((net - fee) * (1 - PLATFORM_SHARE)));
  return { total, vat: total - net, fee, creator, platform: net - fee - creator };
}

// Digitala tjänster till privatpersoner i andra EU-länder får ha svensk moms så länge försäljningen dit är högst 99 680 kr
// utan moms, i år och förra året. Försäljningen till dem stannar lite innan. Sedan krävs OSS och varje lands momssats.
export const EU_LIMIT = 9500000; // öre

// Turer som Storiway har gjort självt har den här ägaren. Ingen kan ha den som konto. Ingen skapare får del av dem.
export const HOUSE = 'storiway';

const newCode = () => randomBytes(12).toString('hex');
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, max);

// send({ to, from, subject, text }) skickar ett mejl och emailOf(uid) ger adressen. Utan dem skickas inget (testläge).
export function makeSales({ db, stripe, appUrl, live, now = () => Date.now(), send: post = null, emailOf = async () => null, firm }) {
  const col = (c) => db.collection(c);
  // Konton och köp från Stripes testläge räknas inte när riktiga pengar används, och tvärtom.
  const accountOf = (c) => (c && c.test === !live ? c.account : undefined);
  const purchaseRef = (uid, tour) => col('purchases').doc(`${uid}_${tour}`);
  const tourId = (v) => (typeof v === 'string' && /^[a-z0-9]{6,20}$/.test(v) ? v : fail('invalid-argument', 'tour'));
  const giftCode = (v) => (typeof v === 'string' && /^[a-f0-9]{24}$/.test(v) ? v : fail('invalid-argument', 'gift'));
  const giftRef = (code) => col('gifts').doc(code);

  async function config(uid) {
    const c = (await col('config').doc('sales').get()).data() || {};
    const admin = c.on !== true && c.test === true && (await col('admins').doc(uid).get()).exists;
    if (c.on !== true && !admin) fail('failed-precondition', 'closed');
    // Riktiga pengar kräver att länderna, avsändaren och säljarens uppgifter i villkoren är ifyllda.
    if (live && !(c.countries && c.mailFrom && post && firmReady(firm))) fail('failed-precondition', 'closed');
    if (typeof c.vat !== 'number' || c.vat < 0 || c.vat > 0.3) fail('failed-precondition', 'closed');
    return c;
  }

  // Skaparens tak i öre. Okänt land har tak.
  const capOf = (seller, c) => {
    const cap = typeof c?.cap === 'number' ? c.cap : CAP, free = Array.isArray(c?.capFree) ? c.capFree : CAP_FREE;
    return cap <= 0 || free.includes(seller?.country) ? Infinity : Math.round(cap * 100);
  };
  const salesConfig = async () => (await col('config').doc('sales').get()).data() || {};
  const paidThisYear = (payouts) => payouts.filter((p) => p.test === !live && new Date(p.at).getUTCFullYear() === new Date(now()).getUTCFullYear()).reduce((a, p) => a + p.amount, 0);
  // Det som har betalats ut i år och det som väntar. Stoppade och bestridda köp räknas med, eftersom de kan betalas ut.
  const usedOf = (sales, payouts) => paidThisYear(payouts) + sales.filter((s) => s.test === !live).reduce((a, s) => a + (['paid', 'disputed'].includes(s.status) ? s.creator : s.status === 'clawback' ? -s.creator : 0), 0);
  const readUsed = async (uid) => {
    const [s, p] = await Promise.all([col('sales').where('seller', '==', uid).where('status', 'in', ['paid', 'disputed', 'clawback']).get(), col('payouts').where('seller', '==', uid).get()]);
    return usedOf(s.docs.map((d) => d.data()), p.docs.map((d) => d.data()));
  };

  // Landet där köparen bor avgör momsen. Köparen anger det själv, och kortets land sparas som bevis.
  async function vatFor(c, land) {
    const lands = openLands(c);
    if (!lands) return c.vat;
    const l = typeof land === 'string' && Object.hasOwn(lands, land) ? lands[land] : null, rate = l?.vat;
    if (typeof rate !== 'number' || rate < 0 || rate > 0.3) fail('failed-precondition', 'land');
    const year = new Date(now()).getUTCFullYear(), years = [year, year - 1];
    // Återbetalda köp räknas med, så att gränsen hellre nås för tidigt än för sent.
    const sold = async (field, v) => (await col('sales').where(field, '==', v).aggregate({ total: AggregateField.sum('total'), n: AggregateField.count() }).get()).data();
    if (EU_LAND.includes(land) && c.oss !== true) for (const y of years) if (((await sold('euYear', y)).total || 0) / (1 + rate) >= EU_LIMIT) fail('failed-precondition', 'land');
    // Många länder räknar tolv månader i följd. I år och förra året tillsammans täcker alltid dem.
    if (l.max || l.antal) {
      const [a, b] = await Promise.all(years.map((y) => sold('landYear', `${land}_${y}`)));
      if ((l.max && (a.total || 0) + (b.total || 0) >= l.max * 100) || (l.antal && a.n + b.n >= l.antal)) fail('failed-precondition', 'land');
    }
    return rate;
  }

  // ---------- Mejl ----------

  // Mejlet sparas först, så att det skickas en enda gång och inte försvinner om tjänsten är nere.
  async function mail(id, kind, uid, lang, data) {
    if (!post) return;
    const ref = col('mails').doc(id);
    try {
      await ref.create({ kind, uid, lang: lang === 'sv' ? 'sv' : 'en', data: JSON.stringify(data), at: now(), sent: false });
      await deliver(ref);
    } catch { /* fanns redan, eller provas igen i den dagliga körningen */ }
  }
  async function deliver(ref) {
    const m = (await ref.get()).data(), { mailFrom: from } = await salesConfig(), to = await emailOf(m.uid);
    if (!to) return ref.delete(); // kontot är borttaget
    if (!from) throw new Error('mailFrom saknas i config/sales');
    await post({ id: ref.id, from, to, ...letter(m.kind, m.lang, JSON.parse(m.data)) });
    await ref.update({ sent: true, sentAt: now() });
  }
  const about = (id, s) => ({ sale: id, title: s.title, total: s.total, vat: s.vat, boughtAt: s.at, ...(s.charged ? { charged: s.charged } : {}) });
  const orderMail = (id, s) => mail(`order_${id}`, 'order', s.buyer, s.lang, { ...about(id, s), gift: !!s.gift, url: s.gift ? `${appUrl}?present=${s.gift}` : `${appUrl}?${s.product ? 'sallskap' : 'tur'}=${s.tour}` });
  // Skaparen får veta när taket är nått. Ett mejl per år.
  async function capMail(uid) {
    const e = await capState(uid, (await col('sellers').doc(uid).get()).data(), await salesConfig());
    if (e?.paused.length) await mail(`cap_${uid}_${new Date(now()).getUTCFullYear()}`, 'cap', uid, (await col('sellers').doc(uid).get()).data()?.lang, { limit: e.limit, titles: e.paused });
  }
  async function capState(uid, c, cfg) {
    const cap = capOf(c, cfg);
    if (cap === Infinity) return null;
    const used = await readUsed(uid), mine = await col('market').where('owner', '==', uid).get();
    return { limit: cap, used, paused: mine.docs.map((d) => d.data()).filter((m) => m.status === 'live' && m.price > 0 && used + split(m.price, cfg.vat ?? 0.25).creator > cap).map((m) => m.title) };
  }

  // Gruppspel ligger i ett rum som alla i gruppen läser från. Tas rummet bort avslutas spelet i allas telefoner.
  async function closeRooms(tour, host) {
    const q = col('rooms').where('tour', '==', tour);
    for (const d of (await (host ? q.where('host', '==', host) : q).get()).docs) await db.recursiveDelete(d.ref);
  }

  const stopRef = (tour) => col('stops').doc(tour);

  // ---------- Köparen ----------

  async function checkout(uid, data) {
    const product = data?.product !== undefined;
    const id = tourId(product ? data.product : data?.tour);
    const cfg = await config(uid);
    const tour = (await col(product ? 'products' : 'market').doc(id).get()).data();
    if (!tour || tour.status !== 'live') fail('not-found', 'tour');
    if (!product && tour.owner === uid) fail('failed-precondition', 'own');
    const currency = String(data?.currency || 'sek'), price = priceIn(tour.price, currency);
    if (!price) fail('failed-precondition', 'free');
    const gift = data?.gift ? newCode() : '';
    // Den som ger bort turen kan ha den själv sedan tidigare.
    if (gift) { if (data.gift.consent !== true) fail('invalid-argument', 'consent'); } else if ((await purchaseRef(uid, id).get()).exists) fail('already-exists', 'bought');
    const land = String(data?.land || ''), rate = await vatFor(cfg, land), s = split(tour.price, rate);
    const house = !product && tour.owner === HOUSE;
    if (!product && !house) {
      const seller = (await col('sellers').doc(tour.owner).get()).data();
      if (!accountOf(seller) || !seller.ready) fail('failed-precondition', 'seller');
      const cap = capOf(seller, cfg);
      if (cap < Infinity && await readUsed(tour.owner) + s.creator > cap) fail('failed-precondition', 'cap');
    }
    const kind = product ? { product: true } : {}, page = `${appUrl}?${product ? 'sallskap' : 'tur'}=${id}`;
    // Hälsningen sparas här och skickas aldrig till Stripe.
    if (gift) await giftRef(gift).set({ ...kind, buyer: uid, tour: id, title: String(tour.title).slice(0, 120), from: text(data.gift.from, GIFT_NAME), to: text(data.gift.to, GIFT_NAME), note: text(data.gift.note, GIFT_TEXT), status: 'pending', consentAt: now(), at: now() });
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: uid,
      adaptive_pricing: { enabled: false }, // annars räknar Stripe om våra jämna priser
      line_items: [{ quantity: 1, price_data: { currency, unit_amount: price * 100, product_data: { name: String(tour.title).slice(0, 120), ...(product ? {} : { description: data?.lang === 'sv' ? 'Ett pris för hela gruppen' : 'One price for the whole group' }) } } }],
      // Uppdelningen låses vid köpet, så att den inte ändras om priset eller momsen ändras innan betalningen är klar.
      metadata: { uid, tour: id, ...(product ? { product: '1' } : house ? { house: '1' } : { seller: tour.owner }), title: String(tour.title).slice(0, 120), creator: String(product || house ? 0 : s.creator), vat: String(s.vat), sek: String(s.total), rate: String(rate), land, terms: TERMS, lang: data?.lang === 'sv' ? 'sv' : 'en', ...(gift ? { gift } : {}) },
      payment_intent_data: { capture_method: 'automatic', transfer_group: `tour_${id}`, metadata: { tour: id } },
      success_url: gift ? `${appUrl}?present=${gift}&kop=klar` : `${page}&kop=klar`,
      cancel_url: page,
    });
    return { url: session.url };
  }

  // Stegen låses upp först här. Från och med nu gäller inte ångerrätten. Det har köparen godkänt, och samtycket sparas.
  // En present har givaren redan godkänt vid köpet, så mottagaren behöver inte göra det.
  async function open(uid, data) {
    const ref = purchaseRef(uid, tourId(data?.tour));
    const receipt = await db.runTransaction(async (tx) => {
      const p = await tx.get(ref);
      if (!p.exists) fail('not-found', 'purchase');
      const { started, gift, sale, title } = p.data();
      if (started) return null;
      if (!p.data().product && (await tx.get(stopRef(p.data().tour))).exists) fail('failed-precondition', 'stopped');
      if (!gift && data.consent !== true) fail('invalid-argument', 'consent');
      const sr = col('sales').doc(sale), s = (await tx.get(sr)).data();
      const g = gift ? await tx.get(giftRef(gift)) : null; // borta om givaren har tagit bort sitt konto
      const at = now();
      tx.update(ref, { started: true, startedAt: at });
      tx.update(sr, { startedAt: at });
      if (gift) { if (g.exists) tx.update(g.ref, { startedAt: at }); return null; }
      const r = { buyer: uid, kind: 'start', title, total: s.total, ...(s.charged ? { charged: s.charged } : {}), sale, boughtAt: s.at, at };
      tx.set(col('receipts').doc(`start_${sale}`), r);
      return { ...r, vat: s.vat, lang: s.lang };
    });
    if (receipt) await mail(`start_${receipt.sale}`, 'start', uid, receipt.lang, receipt);
    return { ok: true, receipt };
  }

  // Den som har betalat ångrar: ett eget köp ({ tour }) eller en present ({ gift }).
  async function regret(uid, data) {
    const code = data?.gift ? giftCode(data.gift) : '';
    const own = code ? null : purchaseRef(uid, tourId(data?.tour));
    // Köpet tas bort i samma transaktion som återbetalningen bokas, så att turen inte hinner öppnas emellan.
    const { undo, saleRef, sale } = await db.runTransaction(async (tx) => {
      const head = await tx.get(code ? giftRef(code) : own);
      if (!head.exists || head.data().buyer !== uid) fail('not-found', 'purchase');
      if (!code && head.data().gift) fail('failed-precondition', 'gift'); // en present ångras av den som gav den
      if (!head.data().sale) fail('failed-precondition', 'state');
      const sr = col('sales').doc(head.data().sale), s = (await tx.get(sr)).data();
      if (s?.startedAt) fail('failed-precondition', 'started');
      if (s?.status !== 'paid') fail('failed-precondition', 'state');
      // Är turen stoppad går den inte att öppna, och då får man alltid tillbaka pengarna.
      if (now() - s.at > REGRET_DAYS * DAY && !(await tx.get(stopRef(s.tour))).exists) fail('failed-precondition', 'late');
      const pr = code ? s.redeemedBy && purchaseRef(s.redeemedBy, s.tour) : own;
      const p = pr ? (code ? await tx.get(pr) : head) : null;
      const back = [];
      if (code) { back.push([giftRef(code), head.data()]); tx.update(giftRef(code), { status: 'refunded' }); }
      if (p?.exists && p.data().sale === sr.id) { back.push([pr, p.data()]); tx.delete(pr); }
      tx.update(sr, { status: 'refunding' });
      return { undo: back, saleRef: sr, sale: s };
    });
    const at = now();
    try {
      await stripe.refunds.create({ payment_intent: sale.pi, reason: 'requested_by_customer' }, { idempotencyKey: `regret_${saleRef.id}` });
    } catch (e) {
      if (e?.code !== 'charge_already_refunded') {
        // Hann Stripe ändå göra återbetalningen kommer charge.refunded och rättar till det.
        await db.runTransaction(async (tx) => {
          if ((await tx.get(saleRef)).data().status !== 'refunding') return;
          tx.update(saleRef, { status: 'paid' });
          for (const [r, d] of undo) tx.set(r, d);
        });
        throw e;
      }
    }
    const receipt = { buyer: uid, kind: 'regret', title: sale.title, total: sale.total, ...(sale.charged ? { charged: sale.charged } : {}), sale: saleRef.id, boughtAt: sale.at, at };
    const batch = db.batch();
    batch.update(saleRef, { status: 'refunded', refundedAt: now(), regretAt: at });
    batch.set(col('receipts').doc(`regret_${saleRef.id}`), receipt);
    await batch.commit();
    await mail(`regret_${saleRef.id}`, 'regret', uid, sale.lang, { ...receipt, vat: sale.vat });
    return { ok: true, receipt };
  }

  // Mottagaren löser in presenten på sitt konto. Turen är fortfarande inte öppnad, så givaren kan ångra sig.
  async function redeem(uid, data) {
    const code = giftCode(data?.gift), ref = giftRef(code);
    return db.runTransaction(async (tx) => {
      const g = (await tx.get(ref)).data();
      if (!g || !['ready', 'redeemed'].includes(g.status)) fail('not-found', 'gift');
      const sr = col('sales').doc(g.sale), s = (await tx.get(sr)).data();
      if (g.status === 'redeemed') { if (s.redeemedBy === uid) return { tour: g.tour, product: !!g.product }; fail('failed-precondition', 'redeemed'); }
      if (s.test === live || !['paid', 'paying', 'paid_out'].includes(s.status)) fail('failed-precondition', 'state');
      if (s.seller === uid) fail('failed-precondition', 'giftown');
      const pr = purchaseRef(uid, g.tour);
      if ((await tx.get(pr)).exists) fail('already-exists', 'have');
      tx.set(pr, { ...(g.product ? { product: true } : {}), buyer: uid, tour: g.tour, title: g.title, at: now(), started: false, sale: g.sale, gift: code });
      tx.update(sr, { redeemedBy: uid, redeemedAt: now() });
      tx.update(ref, { status: 'redeemed' });
      return { tour: g.tour, product: !!g.product };
    });
  }

  // Kontot tas bort. Raderna i sales är bokföring och måste sparas, men allt annat om personen försvinner.
  async function forget(uid) {
    // Turer som någon har köpt finns kvar för köparna, dolda och utan skaparens namn. Appen tar bort resten.
    for (const d of (await col('market').where('owner', '==', uid).get()).docs) {
      if (!(await needed(d.id))) continue;
      await d.ref.update({ owner: '', ownerName: '', status: d.data().status === 'blocked' ? 'blocked' : 'hidden', orphan: true, ratingSum: 0, ratingCount: 0 });
      for (const r of (await d.ref.collection('reviews').get()).docs) await r.ref.delete();
    }
    const drop = async (c) => { for (const d of (await col(c).where('buyer', '==', uid).get()).docs) await d.ref.delete(); };
    await drop('purchases'); await drop('receipts');
    for (const d of (await col('mails').where('uid', '==', uid).get()).docs) await d.ref.delete();
    // En betald present ska gå att lösa in även när givaren har tagit bort sitt konto.
    for (const d of (await col('gifts').where('buyer', '==', uid).get()).docs) await (d.data().status === 'ready' ? d.ref.update({ buyer: '', from: '', note: '' }) : d.ref.delete());
    const s = col('sellers').doc(uid);
    if ((await s.get()).exists) { await s.update({ closing: true }); await close(s); }
    return { ok: true };
  }
  // Kopplingen till Stripe behövs tills skaparen har fått sina pengar. Den sista utbetalningen har ingen minsta gräns.
  async function close(ref) {
    const left = await col('sales').where('seller', '==', ref.id).where('status', 'in', ['paid', 'paying', 'disputed', 'clawback']).limit(1).get();
    if (left.empty) await ref.delete();
  }
  // Behövs turen fortfarande av någon som har köpt eller fått den? Det som inte är öppnat eller inlöst väntar hur länge som helst.
  async function needed(tour) {
    const bought = await col('purchases').where('tour', '==', tour).get();
    if (bought.docs.some((d) => !d.data().product && (!d.data().started || now() - d.data().startedAt < KEEP_DAYS * DAY))) return true;
    const gifts = await col('gifts').where('tour', '==', tour).get();
    return gifts.docs.some((d) => !d.data().product && d.data().status === 'ready');
  }

  // ---------- Skaparen ----------

  const active = (a) => a?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === 'active';
  const readAccount = (id) => stripe.v2.core.accounts.retrieve(id, { include: ['configuration.recipient'] });

  // Öppnar Stripes egen sida, där skaparen fyller i legitimation och bankkonto. Inget av det passerar appen.
  async function connect(uid, email, data) {
    await config(uid);
    const ref = col('sellers').doc(uid), back = `${appUrl}?saljare=1`;
    let account = accountOf((await ref.get()).data());
    if (!account) {
      const country = String(data?.country || '').toLowerCase();
      if (!/^[a-z]{2}$/.test(country)) fail('invalid-argument', 'country');
      if (!email) fail('failed-precondition', 'email');
      if (data?.terms !== TERMS) fail('failed-precondition', 'terms'); // skaparen har godkänt den här versionen av villkoren
      const a = await stripe.v2.core.accounts.create({
        contact_email: email,
        dashboard: 'express',
        identity: { country },
        defaults: { responsibilities: { fees_collector: 'application', losses_collector: 'application' } },
        configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
        metadata: { uid },
      }, { idempotencyKey: `creator_${uid}_${country}` });
      // Två tryck samtidigt ska inte ge två konton.
      account = await db.runTransaction(async (tx) => {
        const cur = accountOf((await tx.get(ref)).data());
        if (cur) return cur;
        tx.set(ref, { account: a.id, ready: false, test: !live, country, terms: TERMS, termsAt: now(), lang: data.lang === 'sv' ? 'sv' : 'en', at: now() });
        return a.id;
      });
    } else if (active(await readAccount(account))) {
      await ref.update({ ready: true });
      return { url: (await stripe.v2.core.accountLinks.create({ account, use_case: { type: 'account_dashboard', account_dashboard: { refresh_url: back } } })).url };
    }
    const link = await stripe.v2.core.accountLinks.create({
      account,
      use_case: { type: 'account_onboarding', account_onboarding: { refresh_url: back, return_url: back } },
    });
    return { url: link.url };
  }

  async function earnings(uid) {
    const ref = col('sellers').doc(uid), c = (await ref.get()).data();
    let ready = false;
    const account = accountOf(c);
    if (account) {
      ready = active(await readAccount(account));
      if (ready !== c.ready) await ref.update({ ready });
    }
    const out = { started: !!account, ready, sold: 0, waiting: 0, paid: 0, held: 0, tours: {} };
    const sales = await col('sales').where('seller', '==', uid).get();
    const stopped = await stoppedOf(sales.docs, (refs) => db.getAll(...refs));
    for (const d of sales.docs) {
      const s = d.data();
      if (s.test === live) continue;
      if (s.status === 'clawback') out.waiting -= s.creator;
      if (!['paid', 'paying', 'paid_out'].includes(s.status)) continue;
      out.sold++;
      out[s.status === 'paid_out' ? 'paid' : s.status === 'paid' && stopped.has(s.tour) ? 'held' : 'waiting'] += s.creator;
      const t = out.tours[s.tour] ||= { title: s.title, sold: 0, creator: 0 };
      t.sold++; t.creator += s.creator;
    }
    const cap = await capState(uid, c, await salesConfig());
    if (cap) out.cap = cap;
    return out;
  }

  // ---------- Granskaren stoppar en tur ----------

  // Pengarna för turen hålls inne från och med nu. refund betalar tillbaka alla köp.
  // Bara den stoppade turens pengar berörs, aldrig skaparens andra turer. release häver stoppet, men köp som är
  // återbetalda förblir det.
  async function stop(uid, data) {
    if (!(await col('admins').doc(uid).get()).exists) fail('permission-denied', 'admin');
    const tour = tourId(data?.tour), ref = stopRef(tour);
    const m = (await col('market').doc(tour).get()).data();
    const old = (await ref.get()).data();
    const seller = m?.owner === HOUSE ? '' : m?.owner || old?.seller || (await col('sales').where('tour', '==', tour).limit(1).get()).docs[0]?.data().seller || '';
    if (data.release === true) {
      await ref.delete();
      return { ok: true };
    }
    await ref.set({ seller, title: m?.title || old?.title || '', refund: data.refund === true || old?.refund === true, by: uid, at: old?.at || now() });
    await closeRooms(tour);
    const reason = text(data.reason, 500);
    if (seller && !old && reason) await mail(`stop_${tour}_${now()}`, 'stop', seller, (await col('sellers').doc(seller).get()).data()?.lang, { title: m?.title || '', reason, refund: data.refund === true, at: now() });
    // Hinns inte alla återbetalningar med nu tar den dagliga körningen resten.
    return { ok: true, ...(data.refund === true ? await refundTour(tour) : { refunded: 0, left: 0 }) };
  }
  async function refundTour(tour) {
    const all = (await col('sales').where('tour', '==', tour).where('status', 'in', ['paid', 'paying', 'paid_out']).get()).docs
      .filter((d) => d.data().test === !live && !d.data().product);
    let refunded = 0;
    for (const d of all.slice(0, STOP_BATCH)) {
      try {
        await stripe.refunds.create({ payment_intent: d.data().pi, reason: 'requested_by_customer' }, { idempotencyKey: `stop_${d.id}` })
          .catch((e) => { if (e?.code !== 'charge_already_refunded') throw e; });
        await reversed(d.data().pi);
        refunded++;
      } catch { /* står kvar och provas igen i morgon */ }
    }
    return { refunded, left: all.length - refunded };
  }
  // Vilka av försäljningarnas turer är stoppade?
  async function stoppedOf(docs, getAll) {
    const ids = [...new Set(docs.map((d) => d.data()).filter((s) => !s.product).map((s) => s.tour))];
    return new Set(ids.length ? (await getAll(ids.map(stopRef))).filter((d) => d.exists).map((d) => d.id) : []);
  }

  // ---------- Händelser från Stripe ----------

  // Kronorna som köpet gav och avgiften som Stripe tog, delade enligt split(). null = Stripe är inte klart med köpet än.
  async function settled(pi, rate, own) {
    const p = await stripe.paymentIntents.retrieve(pi, { expand: ['latest_charge.balance_transaction'] });
    const b = p.latest_charge?.balance_transaction;
    if (!b?.amount) return null;
    if (b.currency !== 'sek') throw new Error(`Köpet ${pi} sattes in i ${b.currency}, inte i kronor`);
    const { total, vat, fee, creator } = split(b.amount / 100, rate, b.fee || 0);
    const card = p.latest_charge.payment_method_details?.card?.country;
    return { total, vat, fee, creator: own ? 0 : creator, ...(card ? { cardLand: card.toLowerCase() } : {}) };
  }
  // Köparen ska få sin tur direkt, även om Stripe inte har svarat om växling och avgift än.
  async function saleRow(session, m) {
    const row = { ...(m.product ? { product: true } : {}), ...(m.house ? { house: true } : {}), buyer: m.uid, seller: m.seller || '', tour: m.tour, title: m.title || '', total: Number(m.sek), vat: Number(m.vat), creator: Number(m.creator), pi: session.payment_intent, at: now(), test: !live,
      land: m.land || '', billLand: (session.customer_details?.address?.country || '').toLowerCase(), terms: m.terms || '', lang: m.lang || 'sv', ...(m.land ? { landYear: `${m.land}_${new Date(now()).getUTCFullYear()}` } : {}), ...(EU_LAND.includes(m.land) ? { euYear: new Date(now()).getUTCFullYear() } : {}) };
    const got = await settled(session.payment_intent, Number(m.rate), row.product || row.house).catch(() => null);
    return { ...row, ...(session.currency === 'sek' ? {} : { charged: { amount: session.amount_total, currency: session.currency } }), ...(got || { settling: true, rate: Number(m.rate) }) };
  }
  // Köp som väntar på Stripe räknas klart i den dagliga körningen.
  async function settle(ref) {
    const s = (await ref.get()).data(), got = await settled(s.pi, s.rate, s.product || s.house);
    if (got) await ref.update({ ...got, settling: false });
  }
  const paidGift = (session, m, sale, row) => db.runTransaction(async (tx) => {
    const ref = giftRef(m.gift), [s, g] = [await tx.get(sale), await tx.get(ref)];
    if (s.exists) return;
    tx.set(sale, { ...row, status: 'paid', gift: m.gift });
    // Betalades den först efter att den städats bort finns inte hälsningen kvar, men presenten gäller.
    tx.set(ref, { ...(m.product ? { product: true } : {}), buyer: m.uid, tour: m.tour, title: m.title || '', from: '', to: '', note: '', ...g.data(), status: 'ready', sale: session.id, at: now() });
  });

  async function paid(session) {
    if (session.payment_status !== 'paid') return;
    const m = session.metadata || {};
    if (!m.uid || !m.tour || !(m.seller || m.product || m.house)) return; // inte ett köp av en tur
    const sale = col('sales').doc(session.id), ref = purchaseRef(m.uid, m.tour);
    const row = await saleRow(session, m);
    if (m.gift) { await paidGift(session, m, sale, row); await orderMail(session.id, { ...row, gift: m.gift }); if (row.seller) await capMail(row.seller); return; }
    const double = await db.runTransaction(async (tx) => {
      const [s, p] = [await tx.get(sale), await tx.get(ref)];
      if (s.exists) return s.data().status === 'refunding' && s.data().double === true;
      if (p.exists) { tx.set(sale, { ...row, status: 'refunding', double: true }); return true; }
      tx.set(sale, { ...row, status: 'paid' });
      tx.set(ref, { ...(m.product ? { product: true } : {}), buyer: m.uid, tour: m.tour, title: row.title, total: row.total, ...(row.charged ? { charged: row.charged } : {}), at: row.at, started: false, sale: session.id });
      return false;
    });
    if (!double) { await orderMail(session.id, row); if (row.seller) await capMail(row.seller); return; }
    // Samma tur betald två gånger, till exempel i två flikar. Den andra betalningen går tillbaka.
    await stripe.refunds.create({ payment_intent: session.payment_intent, reason: 'duplicate' }, { idempotencyKey: `double_${session.id}` })
      .catch((e) => { if (e?.code !== 'charge_already_refunded') throw e; });
    await sale.update({ status: 'refunded', refundedAt: now() });
  }

  const saleOf = async (pi) => (pi ? (await col('sales').where('pi', '==', typeof pi === 'string' ? pi : pi.id).limit(1).get()).docs[0]?.ref : null);

  // Pengarna har gått tillbaka till köparen: ta bort köpet och skaparens del.
  async function reversed(pi) {
    const ref = await saleOf(pi);
    if (!ref) return;
    const { product, gift, redeemedBy, buyer, tour } = (await ref.get()).data(), holder = gift ? redeemedBy : buyer;
    await db.runTransaction(async (tx) => {
      const s = (await tx.get(ref)).data(), pr = purchaseRef(s.gift ? s.redeemedBy || '-' : s.buyer, s.tour), p = await tx.get(pr);
      const g = s.gift ? await tx.get(giftRef(s.gift)) : null;
      if (['refunded', 'clawback', 'settled'].includes(s.status)) return;
      // Är pengarna redan på väg till skaparen dras de av på nästa utbetalning.
      const sent = ['paying', 'paid_out'].includes(s.status);
      tx.update(ref, { status: sent ? 'clawback' : 'refunded', refundedAt: now() });
      if (p.exists && p.data().sale === ref.id) tx.delete(pr);
      if (g?.exists) tx.update(g.ref, { status: 'refunded' });
    });
    // Körs även när händelsen kommer igen. Den som har köpt på nytt sedan dess får behålla sitt spel.
    if (holder && !product && !(await purchaseRef(holder, tour).get()).exists) await closeRooms(tour, holder);
  }
  // En bestridd betalning hålls inne tills banken har bestämt sig.
  async function disputed(pi) {
    const ref = await saleOf(pi);
    if (ref) await db.runTransaction(async (tx) => {
      const s = (await tx.get(ref)).data();
      if (s.status === 'paid') tx.update(ref, { status: 'disputed' });
    });
  }
  async function disputeClosed(d) {
    if (d.status === 'lost') return reversed(d.payment_intent);
    const ref = await saleOf(d.payment_intent);
    if (ref) await db.runTransaction(async (tx) => { if ((await tx.get(ref)).data().status === 'disputed') tx.update(ref, { status: 'paid' }); });
  }

  // Stripe kan skicka samma händelse flera gånger. Allt här nedanför tål det.
  async function event(e) {
    const o = e.data.object;
    if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') return paid(o);
    if (e.type === 'charge.refunded' && o.refunded) return reversed(o.payment_intent);
    if (e.type === 'charge.dispute.created') return disputed(o.payment_intent);
    if (e.type === 'charge.dispute.closed') return disputeClosed(o);
  }

  // ---------- Utbetalning ----------

  // Körs varje dag. Den första i månaden skapas nya utbetalningar, övriga dagar provas de som inte gick igenom igen.
  async function payout({ create }) {
    const month = new Date(now()).toISOString().slice(0, 7), errors = [];
    const fx = await col('sales').where('settling', '==', true).get();
    for (const d of fx.docs) if (d.data().test === !live) await settle(d.ref).catch((e) => errors.push(e));
    for (const p of (await col('stops').where('refund', '==', true).get()).docs) await refundTour(p.id).then((n) => { if (n.left) throw new Error(`${n.left} återbetalningar kvar för ${p.id}`); }).catch((e) => errors.push(e));
    if (create) {
      const cfg = await salesConfig();
      const creators = await col('sellers').where('ready', '==', true).get();
      for (const c of creators.docs) if (accountOf(c.data())) await claim(c.id, c.data(), month, capOf(c.data(), cfg)).catch((e) => errors.push(e));
    }
    const open = await col('payouts').where('status', '==', 'sending').get();
    for (const p of open.docs) if (p.data().test === !live) await send(p).catch((e) => errors.push(e));
    if (post) for (const m of (await col('mails').where('sent', '==', false).get()).docs) await deliver(m.ref).catch((e) => errors.push(e));
    const old = await col('gifts').where('status', '==', 'pending').get();
    for (const g of old.docs) if (now() - g.data().at > PENDING_DAYS * DAY) await g.ref.delete().catch((e) => errors.push(e));
    for (const s of (await col('sellers').where('closing', '==', true).get()).docs) await close(s.ref).catch((e) => errors.push(e));
    for (const m of (await col('market').where('orphan', '==', true).get()).docs) await (async () => { if (!(await needed(m.id))) await db.recursiveDelete(m.ref); })().catch((e) => errors.push(e));
    if (errors.length) throw new AggregateError(errors, `${errors.length} fel i dagens körning`);
  }
  // Bokar försäljningarna på en utbetalning, så att samma köp aldrig kan betalas ut två gånger.
  const claim = (uid, { account, closing }, month, cap) => db.runTransaction(async (tx) => {
    const ref = col('payouts').doc(`${uid}_${month}`);
    if ((await tx.get(ref)).exists) return;
    const sent = (await tx.get(col('payouts').where('seller', '==', uid))).docs.map((d) => d.data()).filter((p) => p.test === !live), earlier = sent.length;
    const day = (ms) => Math.floor(ms / DAY);
    const ripe = (at) => (earlier < NEW_PAYOUTS ? day(now()) - day(at) >= NEW_HOLD_DAYS : now() - at >= HOLD_DAYS * DAY);
    const mine = await tx.get(col('sales').where('seller', '==', uid).where('status', 'in', ['paid', 'clawback']));
    const docs = mine.docs.filter((d) => d.data().test === !live);
    const back = docs.filter((d) => d.data().status === 'clawback');
    const stopped = await stoppedOf(docs, (refs) => tx.getAll(...refs));
    const due = docs.filter((d) => d.data().status === 'paid' && !stopped.has(d.data().tour) && !d.data().settling && ripe(d.data().at)).sort((a, b) => a.data().at - b.data().at);
    // Flera köp samtidigt kan ha gått förbi taket. Det som inte ryms i år väntar till nästa.
    const rows = back.slice(0, MAX_SALES), room = cap - paidThisYear(sent);
    let amount = -rows.reduce((a, d) => a + d.data().creator, 0);
    for (const d of due) if (rows.length < MAX_SALES && amount + d.data().creator <= room) { rows.push(d); amount += d.data().creator; }
    if (amount < (closing ? 1 : MIN_PAYOUT)) return;
    tx.set(ref, { seller: uid, account, test: !live, amount, count: rows.length, status: 'sending', at: now() });
    for (const d of rows) tx.update(d.ref, { status: d.data().status === 'clawback' ? 'settled' : 'paying', payout: ref.id });
  });
  // Stoppades en tur efter bokningen men innan pengarna gick iväg görs utbetalningen om nästa månad, utan den turen.
  const unbook = (p) => db.runTransaction(async (tx) => {
    const { docs } = await tx.get(col('sales').where('payout', '==', p.id));
    if (!(await stoppedOf(docs.filter((d) => d.data().status !== 'settled'), (refs) => tx.getAll(...refs))).size) return false;
    const back = { paying: 'paid', settled: 'clawback', clawback: 'refunded' };
    for (const d of docs) tx.update(d.ref, { status: back[d.data().status] || d.data().status, payout: null });
    tx.delete(p.ref);
    return true;
  });
  async function send(p) {
    const { account, amount } = p.data();
    // Gick överföringen igenom förra gången utan att svaret kom fram finns den redan hos Stripe.
    const old = await stripe.transfers.list({ transfer_group: p.id, limit: 1 });
    if (!old.data[0] && await unbook(p)) return;
    const t = old.data[0] || await stripe.transfers.create({ amount, currency: 'sek', destination: account, transfer_group: p.id }, { idempotencyKey: `payout_${p.id}` });
    const rows = await col('sales').where('payout', '==', p.id).get();
    await db.runTransaction(async (tx) => {
      const cur = await Promise.all(rows.docs.map((d) => tx.get(d.ref)));
      for (const d of cur) if (d.data().status === 'paying') tx.update(d.ref, { status: 'paid_out' });
      tx.update(p.ref, { status: 'sent', transfer: t.id, sentAt: now() });
    });
  }

  return { checkout, open, regret, redeem, forget, connect, earnings, stop, event, payout };
}
