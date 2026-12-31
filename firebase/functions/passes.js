// Betalning för röst och AI: respass (en gång), påfyllning (en gång) och Premium (abonnemang per månad eller år), via Stripe.
// Ren logik utan Firebase-omslag, som sales.js. Hur mycket betalningen ger sköts av usage.js.
//
//   config/premium.sell   sant = går att köpa (för alla om on, annars bara för granskare)
//   billing/{uid}         { customer, test, sub, plan, ends, last }  sub = pågående abonnemang, ends = uppsagt till,
//                         last = senaste köpet som går att ångra, lastExtra = senaste påfyllningen
//   passes/{id}           en rad per betalning (Stripes session eller faktura). Tas aldrig bort, behövs i bokföringen
//                         total och refunded är i öre. charged = vad köparen betalade i en annan valuta, settling = växlingen är inte klar
//
// Allt i Stripe märks med metadata.kind = 'pass', så att det inte blandas ihop med köp av turer.
import { fail } from './usage.js';
import { priceIn } from './priser.js';
import { balance } from './sales.js';

export const PRICES = { week: 39, month: 49, year: 299, extra: 29 }; // prisnivåer i kronor, med moms (se priser.js). Visas också i app.js
const NAMES = { week: 'Storiway respass, 7 dagar', month: 'Storiway Premium, månad', year: 'Storiway Premium, år', extra: 'Storiway påfyllning' };
export const REGRET_DAYS = 14;
const DAY = 86400000;
const GRACE = 2 * DAY; // så att tillgången inte bryts medan Stripe drar nästa betalning
const ENDED = ['canceled', 'incomplete_expired', 'unpaid'];

export function makePasses({ db, stripe, usage, appUrl, live, userExists, now = () => Date.now() }) {
  const doc = (c, id) => db.collection(c).doc(id);
  const billing = (uid) => doc('billing', uid);
  // Uppgifter från Stripes testläge gäller inte när riktiga pengar används, och tvärtom.
  const billingOf = async (uid) => { const b = (await billing(uid).get()).data(); return b && b.test === !live ? b : {}; };

  async function checkout(user, email, data) {
    const cfg = await usage.config(), plan = data?.plan;
    if (cfg.sell !== true || (cfg.on !== true && !(await doc('admins', user.uid).get()).exists)) fail('failed-precondition', 'closed');
    if (typeof plan !== 'string' || !Object.hasOwn(PRICES, plan)) fail('invalid-argument', 'plan');
    const currency = String(data.currency || 'sek'), price = priceIn(PRICES[plan], currency);
    if (!price) fail('invalid-argument', 'currency');
    const once = plan === 'week' || plan === 'extra';
    // Påfyllning är till för den som redan har betalat. Testares gräns höjer ägaren på adminsidan.
    if (plan === 'extra') { const p = (await doc('access', user.uid).get()).data()?.paid; if (!(p?.until > now()) || p.plan === 'test') fail('failed-precondition', 'noplan'); }
    const b = await billingOf(user.uid);
    if (!once && b.sub) fail('already-exists', 'bought');
    let { customer } = b;
    if (!customer) {
      customer = (await stripe.customers.create({ ...(email ? { email } : {}), metadata: { uid: user.uid } }, { idempotencyKey: `customer_${user.uid}` })).id;
      await billing(user.uid).set({ customer, test: !live });
    }
    const metadata = { kind: 'pass', uid: user.uid, plan };
    const price_data = { currency, unit_amount: price * 100, product_data: { name: NAMES[plan] } };
    const session = await stripe.checkout.sessions.create({
      customer, client_reference_id: user.uid, metadata,
      adaptive_pricing: { enabled: false }, // annars räknar Stripe om våra jämna priser
      ...(once
        ? { mode: 'payment', line_items: [{ quantity: 1, price_data }], payment_intent_data: { metadata } }
        : { mode: 'subscription', line_items: [{ quantity: 1, price_data: { ...price_data, recurring: { interval: plan } } }], subscription_data: { metadata } }),
      success_url: `${appUrl}?pass=klar`, cancel_url: appUrl,
    });
    return { url: session.url };
  }

  // Stripes egen sida för kort, kvitton och uppsägning.
  async function manage(user) {
    const { customer } = await billingOf(user.uid);
    if (!customer) fail('not-found', 'purchase');
    return { url: (await stripe.billingPortal.sessions.create({ customer, return_url: appUrl })).url };
  }

  const refund = (pi, amount, key) => stripe.refunds.create({ payment_intent: pi, ...(amount ? { amount } : {}), reason: 'requested_by_customer' }, { idempotencyKey: key })
    .catch((e) => { if (e?.code !== 'charge_already_refunded') throw e; });
  const stop = (sub) => stripe.subscriptions.cancel(sub).catch((e) => { if (e?.code !== 'resource_missing') throw e; });

  // Ångra: hela beloppet om inget är använt, annars den del som är kvar. Tillgången tas bort först,
  // och går något fel hos Stripe kan samma knapp tryckas igen utan att något betalas tillbaka två gånger.
  // what = 'extra' gäller påfyllningen, annars respasset eller abonnemanget.
  async function regret(user, what) {
    const key = what === 'extra' ? 'lastExtra' : 'last', { [key]: last } = await billingOf(user.uid);
    if (!last) fail('not-found', 'purchase');
    const ref = doc('passes', last.id), p = (await ref.get()).data();
    if (!['paid', 'refunding'].includes(p.status)) fail('failed-precondition', 'state');
    if (p.status === 'paid' && now() - p.at > REGRET_DAYS * DAY) fail('failed-precondition', 'late');
    await ref.update({ status: 'refunding' });
    const left = 1 - await usage.revoke(last.id), { amount, currency } = p.charged || { amount: p.total, currency: 'sek' };
    const back = Math.round(amount * left); // i den valuta köparen betalade
    if (p.sub) await stop(p.sub);
    if (back > 0) await refund(p.pi, back, `regret_${last.id}`);
    await ref.update({ status: 'refunded', refunded: Math.round(p.total * left), refundedAt: now() });
    await billing(user.uid).update({ [key]: null, ...(p.sub ? { sub: null, ends: null } : {}) });
    return { ok: true, back, currency };
  }

  // När kontot tas bort: abonnemanget avslutas direkt, så att inget mer dras. Raderna i passes behövs i bokföringen.
  async function forget(user) {
    const { sub } = await billingOf(user.uid);
    if (sub) await stop(sub);
    await billing(user.uid).delete();
    await usage.forget(user.uid);
    return { ok: true };
  }

  // ---------- Händelser från Stripe ----------

  // Beloppet i öre. Tillgången ska inte vänta på växlingen, så dröjer den gäller en beräkning tills den dagliga körningen (settle).
  async function money(plan, amount, currency, pi) {
    if (currency === 'sek') return { total: amount };
    const total = pi && (await balance(stripe, pi).catch(() => null))?.amount;
    return { charged: { amount, currency }, total: total || PRICES[plan] * 100, ...(total ? {} : { settling: true }) };
  }
  async function settle() {
    const errors = [];
    for (const d of (await db.collection('passes').where('settling', '==', true).get()).docs) {
      const p = d.data();
      if (p.test !== !live) continue;
      try {
        const total = (await balance(stripe, p.pi))?.amount;
        // En återbetalning som redan är gjord räknas om i samma förhållande.
        if (total) await d.ref.update({ total, settling: false, ...(p.refunded ? { refunded: Math.round(p.refunded * total / p.total) } : {}) });
      } catch (e) { errors.push(e); }
    }
    if (errors.length) throw new AggregateError(errors, `${errors.length} köp gick inte att räkna om till kronor`);
  }

  // Raden skrivs före tillgången. Kommer samma händelse igen görs bara det som saknas.
  async function paid(id, row, until) {
    await db.runTransaction(async (tx) => {
      const ref = doc('passes', id);
      if ((await tx.get(ref)).exists) return;
      tx.set(ref, { ...row, status: 'paid', at: now(), test: !live });
      if (row.first) tx.set(billing(row.uid), { [row.plan === 'extra' ? 'lastExtra' : 'last']: { id, plan: row.plan, at: now() } }, { merge: true });
    });
    await usage.grant(row.uid, row.plan, id, { until });
  }
  async function invoicePaid(inv) {
    const d = inv.parent?.subscription_details, m = d?.metadata;
    if (m?.kind !== 'pass' || !(inv.amount_paid > 0)) return;
    const sub = typeof d.subscription === 'string' ? d.subscription : d.subscription.id;
    const pays = await stripe.invoicePayments.list({ invoice: inv.id, limit: 1 });
    const of = pays.data[0]?.payment?.payment_intent, pi = (typeof of === 'string' ? of : of?.id) || null;
    if (!(await userExists(m.uid))) {
      // Kontot är borttaget men abonnemanget levde kvar.
      await stop(sub);
      if (pi) await refund(pi, 0, `gone_${inv.id}`);
      return;
    }
    const end = Math.max(...inv.lines.data.map((l) => l.period.end)) * 1000;
    await paid(inv.id, { uid: m.uid, plan: m.plan, ...await money(m.plan, inv.amount_paid, inv.currency, pi), pi, sub, first: inv.billing_reason === 'subscription_create' }, end + GRACE);
  }
  // Läser alltid det aktuella läget, eftersom händelserna kan komma i fel ordning.
  async function syncSub(id) {
    const s = await stripe.subscriptions.retrieve(id), { kind, uid, plan } = s.metadata || {};
    if (kind !== 'pass') return;
    await db.runTransaction(async (tx) => {
      const b = (await tx.get(billing(uid))).data();
      if (!b) return;
      if (ENDED.includes(s.status)) { if (b.sub === id) tx.update(billing(uid), { sub: null, plan: null, ends: null }); return; }
      if (s.status === 'incomplete') return;
      tx.update(billing(uid), { sub: id, plan, ends: s.cancel_at ? s.cancel_at * 1000 : null });
    });
  }
  const passOf = async (pi) => (pi ? (await db.collection('passes').where('pi', '==', typeof pi === 'string' ? pi : pi.id).limit(1).get()).docs[0] : null);
  // Pengarna har gått tillbaka, eller hålls inne av banken: ta bort tillgången och avsluta abonnemanget.
  async function reversed(pi, status) {
    const d = await passOf(pi);
    if (!d || d.data().status === 'refunded') return;
    await usage.revoke(d.id);
    if (d.data().sub) await stop(d.data().sub);
    await d.ref.update({ status });
  }
  async function disputeClosed(o) {
    if (o.status === 'lost') return reversed(o.payment_intent, 'refunded');
    const d = o.status === 'won' && await passOf(o.payment_intent);
    if (!d || d.data().status !== 'disputed') return;
    await usage.grant(d.data().uid, d.data().plan, `${d.id}_won`);
    await d.ref.update({ status: 'paid' });
  }

  async function event(e) {
    const o = e.data.object;
    if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') {
      if (o.metadata?.kind !== 'pass') return;
      if (o.mode === 'subscription') return syncSub(typeof o.subscription === 'string' ? o.subscription : o.subscription.id);
      if (o.payment_status === 'paid') return paid(o.id, { uid: o.metadata.uid, plan: o.metadata.plan, ...await money(o.metadata.plan, o.amount_total, o.currency, o.payment_intent), pi: o.payment_intent, first: true });
      return;
    }
    if (e.type === 'invoice.paid') return invoicePaid(o);
    if (e.type === 'customer.subscription.updated' || e.type === 'customer.subscription.deleted') { if (o.metadata?.kind === 'pass') return syncSub(o.id); return; }
    if (e.type === 'charge.refunded' && o.refunded) return reversed(o.payment_intent, 'refunded');
    if (e.type === 'charge.dispute.created') return reversed(o.payment_intent, 'disputed');
    if (e.type === 'charge.dispute.closed') return disputeClosed(o);
  }

  return { checkout, manage, regret, forget, event, settle };
}
