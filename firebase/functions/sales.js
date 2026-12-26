// Köp av turer: priser, köp, ånger, återbetalning och utbetalning till skaparna.
// Ren logik utan Firebase-omslag, så att den går att testa med en låtsas-Stripe. index.js kopplar in den riktiga.
//
//   config/sales            { on, test, vat }  on = alla kan köpa, test = bara granskare
//   creators/{uid}          { account, ready, test }  skaparens konto hos Stripe
//   purchases/{uid}_{tur}   finns = köpt, started = öppnad (då går stegen att läsa, se firestore.rules)
//   sales/{session}         en rad per betalning. Tas aldrig bort, behövs i bokföringen
//   payouts/{uid}_{månad}   en utbetalning till en skapare
//   config/campaigns        kampanjer, se campaigns.js. En sale i en kampanj får campaign och full (ordinarie pris)
//
// Belopp i Stripe och i sales är i öre. Priset på turen är i hela kronor, med moms.
// En sale går: paid > paying > paid_out. Eller refunding > refunded, disputed, och clawback/settled när pengar
// som redan är utbetalda ska dras av på nästa utbetalning.

import { offer, update, CampaignError } from './campaigns.js';

export const MIN_PRICE = 29, MAX_PRICE = 499;
export const PLATFORM_SHARE = 0.3;
export const REGRET_DAYS = 14;     // ångerrätt så länge turen inte är öppnad
export const HOLD_DAYS = 15;       // pengar betalas ut först när ångertiden har gått
export const MIN_PAYOUT = 30000;   // öre
const DAY = 86400000, MAX_SALES = 400; // en databasskrivning tar högst 500 dokument

export class SalesError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}
const fail = (code, reason) => { throw new SalesError(code, reason); };

// Skaparen får 70 % av priset efter moms. Plattformen betalar moms och kortavgift ur resten.
export function split(price, vat) {
  const total = Math.round(price * 100);
  const net = Math.round(total / (1 + vat));
  const creator = Math.round(net * (1 - PLATFORM_SHARE));
  return { total, vat: total - net, creator, platform: net - creator };
}

export function makeSales({ db, stripe, appUrl, live, now = () => Date.now() }) {
  const col = (c) => db.collection(c);
  // Konton och köp från Stripes testläge räknas inte när riktiga pengar används, och tvärtom.
  const accountOf = (c) => (c && c.test === !live ? c.account : undefined);
  const purchaseRef = (uid, tour) => col('purchases').doc(`${uid}_${tour}`);
  const tourId = (v) => (typeof v === 'string' && /^[a-z0-9]{6,20}$/.test(v) ? v : fail('invalid-argument', 'tour'));

  async function config(uid) {
    const c = (await col('config').doc('sales').get()).data() || {};
    const admin = c.on !== true && c.test === true && (await col('admins').doc(uid).get()).exists;
    if (c.on !== true && !admin) fail('failed-precondition', 'closed');
    if (typeof c.vat !== 'number' || c.vat < 0 || c.vat > 0.3) fail('failed-precondition', 'closed');
    return c;
  }

  // ---------- Köparen ----------

  async function checkout(uid, data) {
    const id = tourId(data?.tour);
    const cfg = await config(uid);
    const tour = (await col('market').doc(id).get()).data();
    if (!tour || tour.status !== 'live') fail('not-found', 'tour');
    if (tour.owner === uid) fail('failed-precondition', 'own');
    if (!Number.isInteger(tour.price) || tour.price < MIN_PRICE || tour.price > MAX_PRICE) fail('failed-precondition', 'free');
    if ((await purchaseRef(uid, id).get()).exists) fail('already-exists', 'bought');
    const seller = (await col('creators').doc(tour.owner).get()).data();
    if (!accountOf(seller) || !seller.ready) fail('failed-precondition', 'seller');
    // Under en kampanj delas det sänkta priset 70/30, så både skaparen och plattformen får mindre per köp.
    const deal = offer(tour, (await col('config').doc('campaigns').get()).data(), now());
    const price = deal ? deal.price : tour.price;
    // Köparen ska aldrig betala något annat än det som stod på knappen, till exempel när en kampanj just har tagit slut.
    if (data.expect !== undefined && data.expect !== price) fail('failed-precondition', 'price');
    const s = split(price, cfg.vat);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: uid,
      line_items: [{ quantity: 1, price_data: { currency: 'sek', unit_amount: s.total, product_data: { name: String(tour.title).slice(0, 120) } } }],
      // Uppdelningen låses vid köpet, så att den inte ändras om priset eller momsen ändras innan betalningen är klar.
      metadata: { uid, tour: id, seller: tour.owner, title: String(tour.title).slice(0, 120), creator: String(s.creator), vat: String(s.vat), ...(deal ? { campaign: deal.key, full: String(deal.full * 100) } : {}) },
      payment_intent_data: { transfer_group: `tour_${id}`, metadata: { tour: id } },
      success_url: `${appUrl}?tur=${id}&kop=klar`,
      cancel_url: `${appUrl}?tur=${id}`,
    });
    return { url: session.url };
  }

  // Stegen låses upp först här. Från och med nu gäller inte ångerrätten, och det har köparen fått godkänna.
  async function open(uid, data) {
    const ref = purchaseRef(uid, tourId(data?.tour));
    await db.runTransaction(async (tx) => {
      const p = await tx.get(ref);
      if (!p.exists) fail('not-found', 'purchase');
      if (!p.data().started) tx.update(ref, { started: true, startedAt: now() });
    });
    return { ok: true };
  }

  async function regret(uid, data) {
    const ref = purchaseRef(uid, tourId(data?.tour));
    // Köpet tas bort i samma transaktion som återbetalningen bokas, så att turen inte hinner öppnas emellan.
    const { purchase, saleRef, sale } = await db.runTransaction(async (tx) => {
      const p = await tx.get(ref);
      if (!p.exists) fail('not-found', 'purchase');
      if (p.data().started) fail('failed-precondition', 'started');
      if (now() - p.data().at > REGRET_DAYS * DAY) fail('failed-precondition', 'late');
      const sr = col('sales').doc(p.data().sale), s = await tx.get(sr);
      if (s.data()?.status !== 'paid') fail('failed-precondition', 'state');
      tx.delete(ref); tx.update(sr, { status: 'refunding' });
      return { purchase: p.data(), saleRef: sr, sale: s.data() };
    });
    try {
      await stripe.refunds.create({ payment_intent: sale.pi, reason: 'requested_by_customer' }, { idempotencyKey: `regret_${saleRef.id}` });
    } catch (e) {
      if (e?.code !== 'charge_already_refunded') {
        // Hann Stripe ändå göra återbetalningen kommer charge.refunded och rättar till det.
        await db.runTransaction(async (tx) => {
          if ((await tx.get(saleRef)).data().status !== 'refunding') return;
          tx.update(saleRef, { status: 'paid' }); tx.set(ref, purchase);
        });
        throw e;
      }
    }
    await saleRef.update({ status: 'refunded', refundedAt: now() });
    return { ok: true };
  }

  // ---------- Skaparen ----------

  const active = (a) => a?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === 'active';
  const readAccount = (id) => stripe.v2.core.accounts.retrieve(id, { include: ['configuration.recipient'] });

  // Öppnar Stripes egen sida, där skaparen fyller i legitimation och bankkonto. Inget av det passerar appen.
  async function connect(uid, email, data) {
    await config(uid);
    const ref = col('creators').doc(uid), back = `${appUrl}?saljare=1`;
    let account = accountOf((await ref.get()).data());
    if (!account) {
      const country = String(data?.country || '').toLowerCase();
      if (!/^[a-z]{2}$/.test(country)) fail('invalid-argument', 'country');
      if (!email) fail('failed-precondition', 'email');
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
        tx.set(ref, { account: a.id, ready: false, test: !live, at: now() });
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
    const ref = col('creators').doc(uid), c = (await ref.get()).data();
    let ready = false;
    const account = accountOf(c);
    if (account) {
      ready = active(await readAccount(account));
      if (ready !== c.ready) await ref.update({ ready });
    }
    const out = { started: !!account, ready, sold: 0, waiting: 0, paid: 0, tours: {} };
    const sales = await col('sales').where('seller', '==', uid).get();
    for (const d of sales.docs) {
      const s = d.data();
      if (s.test === live) continue;
      if (s.status === 'clawback') out.waiting -= s.creator;
      if (!['paid', 'paying', 'paid_out'].includes(s.status)) continue;
      out.sold++;
      out[s.status === 'paid_out' ? 'paid' : 'waiting'] += s.creator;
      const t = out.tours[s.tour] ||= { title: s.title, sold: 0, creator: 0 };
      t.sold++; t.creator += s.creator;
    }
    return out;
  }

  // ---------- Kampanjer ----------

  // Bara ägaren (admins/{uid}.owner), inte andra granskare.
  async function saveCampaigns(uid, data) {
    if ((await col('admins').doc(uid).get()).data()?.owner !== true) fail('permission-denied', 'owner');
    const ref = col('config').doc('campaigns');
    return db.runTransaction(async (tx) => {
      const prev = (await tx.get(ref)).data();
      // Sidan skickar med vilken version den visade, så att två öppna flikar inte skriver över varandra.
      if ((prev?.at || 0) !== (data?.at || 0)) fail('aborted', 'changed');
      let next;
      try { next = update(prev, data, now()); } catch (e) { if (e instanceof CampaignError) fail('invalid-argument', e.reason); throw e; }
      tx.set(ref, next);
      return next;
    });
  }

  // ---------- Händelser från Stripe ----------

  async function paid(session) {
    if (session.payment_status !== 'paid') return;
    const m = session.metadata || {};
    if (!m.uid || !m.tour || !m.seller) return; // inte ett köp av en tur
    const sale = col('sales').doc(session.id), ref = purchaseRef(m.uid, m.tour);
    const double = await db.runTransaction(async (tx) => {
      const [s, p] = [await tx.get(sale), await tx.get(ref)];
      if (s.exists) return s.data().status === 'refunding' && s.data().double === true;
      const row = { buyer: m.uid, seller: m.seller, tour: m.tour, title: m.title || '', total: session.amount_total, vat: Number(m.vat), creator: Number(m.creator), pi: session.payment_intent, at: now(), test: !live, ...(m.campaign ? { campaign: m.campaign, full: Number(m.full) } : {}) };
      if (p.exists) { tx.set(sale, { ...row, status: 'refunding', double: true }); return true; }
      tx.set(sale, { ...row, status: 'paid' });
      tx.set(ref, { buyer: m.uid, tour: m.tour, title: row.title, total: row.total, at: row.at, started: false, sale: session.id });
      return false;
    });
    if (!double) return;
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
    await db.runTransaction(async (tx) => {
      const s = (await tx.get(ref)).data(), pr = purchaseRef(s.buyer, s.tour), p = await tx.get(pr);
      if (['refunded', 'clawback', 'settled'].includes(s.status)) return;
      // Är pengarna redan på väg till skaparen dras de av på nästa utbetalning.
      const sent = ['paying', 'paid_out'].includes(s.status);
      tx.update(ref, { status: sent ? 'clawback' : 'refunded', refundedAt: now() });
      if (p.exists && p.data().sale === ref.id) tx.delete(pr);
    });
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
    if (create) {
      const creators = await col('creators').where('ready', '==', true).get();
      for (const c of creators.docs) if (accountOf(c.data())) await claim(c.id, c.data().account, month).catch((e) => errors.push(e));
    }
    const open = await col('payouts').where('status', '==', 'sending').get();
    for (const p of open.docs) if (p.data().test === !live) await send(p).catch((e) => errors.push(e));
    if (errors.length) throw new AggregateError(errors, `${errors.length} utbetalningar gick inte igenom`);
  }
  // Bokar försäljningarna på en utbetalning, så att samma köp aldrig kan betalas ut två gånger.
  const claim = (uid, account, month) => db.runTransaction(async (tx) => {
    const ref = col('payouts').doc(`${uid}_${month}`);
    if ((await tx.get(ref)).exists) return;
    const mine = await tx.get(col('sales').where('seller', '==', uid).where('status', 'in', ['paid', 'clawback']));
    const docs = mine.docs.filter((d) => d.data().test === !live);
    const back = docs.filter((d) => d.data().status === 'clawback');
    const due = docs.filter((d) => d.data().status === 'paid' && now() - d.data().at >= HOLD_DAYS * DAY).sort((a, b) => a.data().at - b.data().at);
    const rows = [...back, ...due].slice(0, MAX_SALES);
    const amount = rows.reduce((a, d) => a + (d.data().status === 'clawback' ? -1 : 1) * d.data().creator, 0);
    if (amount < MIN_PAYOUT) return;
    tx.set(ref, { seller: uid, account, test: !live, amount, count: rows.length, status: 'sending', at: now() });
    for (const d of rows) tx.update(d.ref, { status: d.data().status === 'clawback' ? 'settled' : 'paying', payout: ref.id });
  });
  async function send(p) {
    const { account, amount } = p.data();
    // Gick överföringen igenom förra gången utan att svaret kom fram finns den redan hos Stripe.
    const old = await stripe.transfers.list({ transfer_group: p.id, limit: 1 });
    const t = old.data[0] || await stripe.transfers.create({ amount, currency: 'sek', destination: account, transfer_group: p.id }, { idempotencyKey: `payout_${p.id}` });
    const rows = await col('sales').where('payout', '==', p.id).get();
    await db.runTransaction(async (tx) => {
      const cur = await Promise.all(rows.docs.map((d) => tx.get(d.ref)));
      for (const d of cur) if (d.data().status === 'paying') tx.update(d.ref, { status: 'paid_out' });
      tx.update(p.ref, { status: 'sent', transfer: t.id, sentAt: now() });
    });
  }

  return { checkout, open, regret, connect, earnings, saveCampaigns, event, payout };
}
