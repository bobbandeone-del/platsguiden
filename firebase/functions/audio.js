// Avgiften för egen inspelad röst: en engångssumma per tur, betald av den som skapat den.
//   config/audio       { on, test, fee, vat, company, store }. Saknas det är allt avstängt. Ändras bara i konsolen.
//                      store: nytt ljud sparas i Cloudflare R2 (web/ljud.js) i stället för i Firestore.
//   audiofees/{tur}    avgiften är betald, eller skänkt av en granskare (free). Reglerna släpper ljudet till andra först då.
//   audiosales/{id}    betalningarna, för bokföringen. Bara servern läser.
// fee är en av prisnivåerna i priser.js, så att den har ett jämnt belopp i varje valuta. Bokföringen är i kronor.
// Granskare, ägare och verifierade kända personer (verified/{uid}) betalar inget. Att spela in och lyssna själv är alltid gratis.

import { SalesError, REGRET_DAYS, inKronor } from './sales.js';
import { priceIn } from './priser.js';

const DAY = 86400000;
const fail = (code, reason) => { throw new SalesError(code, reason); };

export function makeAudio({ db, stripe, appUrl, live, now = () => Date.now() }) {
  const col = (c) => db.collection(c);
  const tourId = (v) => (typeof v === 'string' && /^[a-z0-9]{6,20}$/.test(v) ? v : fail('invalid-argument', 'tour'));
  const isAdmin = async (uid) => (await col('admins').doc(uid).get()).exists;

  async function config(uid) {
    const c = (await col('config').doc('audio').get()).data() || {};
    if (c.on !== true && !(c.test === true && await isAdmin(uid))) fail('failed-precondition', 'closed');
    if (!priceIn(c.fee, 'sek') || typeof c.vat !== 'number' || c.vat < 0 || c.vat > 0.3) fail('failed-precondition', 'closed');
    return c;
  }

  async function checkout(uid, data) {
    const id = tourId(data?.tour), c = await config(uid);
    if (data?.consent !== true) fail('invalid-argument', 'consent');
    if ((await col('verified').doc(uid).get()).exists) fail('failed-precondition', 'free');
    const currency = String(data?.currency || 'sek'), price = priceIn(c.fee, currency);
    if (!price) fail('invalid-argument', 'currency');
    const t = (await col('tours').doc(id).get()).data();
    if (!t || t.owner !== uid) fail('not-found', 'tour');
    if (t.review === 'blocked') fail('failed-precondition', 'state');
    if ((await col('audiofees').doc(id).get()).exists) fail('already-exists', 'paid');
    const total = c.fee * 100, title = String(t.title || '').slice(0, 120);
    const page = `${appUrl}?ljud=${id}`;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: uid,
      adaptive_pricing: { enabled: false }, // annars räknar Stripe om våra jämna priser
      line_items: [{ quantity: 1, price_data: { currency, unit_amount: price * 100, product_data: { name: `Egen röst: ${title}`.slice(0, 120) } } }],
      metadata: { kind: 'audio', uid, tour: id, title, sek: String(total), rate: String(c.vat), consentAt: String(now()) },
      success_url: `${page}&kop=klar`,
      cancel_url: page,
    });
    return { url: session.url };
  }

  const parts = (total, rate) => ({ total, vat: total - Math.round(total / (1 + rate)) });
  // Betalades avgiften i en annan valuta räknas kronorna ut från det Stripe satte in, direkt eller i den dagliga körningen.
  async function amounts(session, m) {
    const rate = Number(m.rate), row = parts(Number(m.sek), rate);
    if (session.currency === 'sek') return row;
    const got = await inKronor(stripe, session.payment_intent).catch(() => null);
    return { ...(got ? parts(got.amount, rate) : { ...row, settling: true, rate }), charged: { amount: session.amount_total, currency: session.currency } };
  }
  async function settle(log = () => {}) {
    for (const d of (await col('audiosales').where('settling', '==', true).get()).docs) {
      try { const got = await inKronor(stripe, d.data().pi); if (got) await d.ref.update({ ...parts(got.amount, d.data().rate), settling: false }); } catch (e) { log(e); }
    }
  }

  async function paid(session) {
    const m = session.metadata || {};
    if (m.kind !== 'audio' || session.payment_status !== 'paid') return;
    const sale = col('audiosales').doc(session.id), ref = col('audiofees').doc(m.tour);
    const sums = await amounts(session, m);
    const back = await db.runTransaction(async (tx) => {
      const [s, f] = [await tx.get(sale), await tx.get(ref)];
      if (s.exists) return s.data().status === 'refunding' && s.data().double === true;
      const row = { owner: m.uid, tour: m.tour, title: m.title || '', ...sums, pi: session.payment_intent, consentAt: Number(m.consentAt) || 0, at: now(), test: !live };
      // Redan betald i en annan flik, eller skänkt under tiden: pengarna går tillbaka.
      if (f.exists) { tx.set(sale, { ...row, status: 'refunding', double: true }); return true; }
      tx.set(sale, { ...row, status: 'paid' });
      tx.set(ref, { owner: m.uid, sale: session.id, total: row.total, at: row.at });
      return false;
    });
    if (!back) return;
    await refund(session.payment_intent, 'duplicate', `double_${session.id}`);
    await sale.update({ status: 'refunded', refundedAt: now() });
  }
  const refund = (pi, reason, key) => stripe.refunds.create({ payment_intent: pi, reason }, { idempotencyKey: key })
    .catch((e) => { if (e?.code !== 'charge_already_refunded') throw e; });

  // Går att ångra så länge ingen annan har kunnat höra ljudet och ingen har börjat granska turen.
  async function regret(uid, data) {
    const id = tourId(data?.tour), ref = col('audiofees').doc(id);
    const sale = await db.runTransaction(async (tx) => {
      const f = (await tx.get(ref)).data();
      if (!f || f.owner !== uid || !f.sale) fail('not-found', 'purchase');
      const [s, t, m] = [await tx.get(col('audiosales').doc(f.sale)), await tx.get(col('tours').doc(id)), await tx.get(col('market').doc(id))];
      if (s.data()?.status !== 'paid') fail('failed-precondition', 'state');
      if (now() - s.data().at > REGRET_DAYS * DAY) fail('failed-precondition', 'late');
      const d = t.data();
      if (f.used || m.exists || (d && (d.shared || d.review !== 'none' || d.reviewedAt))) fail('failed-precondition', 'used');
      tx.delete(ref); tx.update(s.ref, { status: 'refunding' });
      return { ref: s.ref, fee: f, pi: s.data().pi };
    });
    try { await refund(sale.pi, 'requested_by_customer', `regret_${sale.ref.id}`); } catch (e) {
      // Hann Stripe ändå göra återbetalningen kommer charge.refunded och rättar till det.
      await db.runTransaction(async (tx) => {
        if ((await tx.get(sale.ref)).data().status !== 'refunding') return;
        tx.update(sale.ref, { status: 'paid' }); tx.set(ref, sale.fee);
      });
      throw e;
    }
    await sale.ref.update({ status: 'refunded', refundedAt: now(), regretAt: now() });
    return { ok: true };
  }

  // Pengarna har gått tillbaka på annat sätt, till exempel i Stripe eller av banken. Då stängs ljudet för andra.
  async function reversed(pi) {
    const id = typeof pi === 'string' ? pi : pi?.id;
    if (!id) return;
    const s = (await col('audiosales').where('pi', '==', id).limit(1).get()).docs[0];
    if (!s) return;
    await db.runTransaction(async (tx) => {
      const row = (await tx.get(s.ref)).data(), ref = col('audiofees').doc(row.tour), f = await tx.get(ref);
      if (row.status === 'refunded') return;
      tx.update(s.ref, { status: 'refunded', refundedAt: now() });
      if (f.exists && f.data().sale === s.id) tx.delete(ref);
    });
  }

  // Stripe kan skicka samma händelse flera gånger.
  async function event(e) {
    const o = e.data.object;
    if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') return paid(o);
    if (e.type === 'charge.refunded' && o.refunded) return reversed(o.payment_intent);
    if (e.type === 'charge.dispute.closed' && o.status === 'lost') return reversed(o.payment_intent);
  }

  // Kontot tas bort. audiosales är bokföring och sparas, men utan koppling till kontot.
  async function forget(uid) {
    for (const d of (await col('audiosales').where('owner', '==', uid).get()).docs) await d.ref.update({ owner: '', title: '' });
    for (const d of (await col('audiofees').where('owner', '==', uid).get()).docs) await d.ref.delete();
    return { ok: true };
  }

  return { checkout, regret, event, settle, forget };
}
