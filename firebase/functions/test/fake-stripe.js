// En låtsas-Stripe i minnet för testerna, med samma metoder som sales.js använder.
export function fakeStripe() {
  const st = { sessions: [], refunds: new Map(), transfers: [], accounts: new Map(), fail: null, settled: new Map(), subs: new Map() };
  let n = 0;
  // Köp av turer i kronor är klara direkt. Avgiften är låg, så att 11 köp av testturen når minsta utbetalningen men inte 10.
  const kr = (id) => { const s = st.sessions.find((x) => x.payment_intent === id); return s?.currency === 'sek' && s.metadata?.kind !== 'pass' ? { amount: s.amount_total, currency: 'sek', fee: 60 } : null; };
  const hit = (name) => { if (st.fail === name) { st.fail = null; throw Object.assign(new Error(`${name} fel`), { code: 'api_error' }); } };
  return {
    st,
    checkout: { sessions: { create: async (p) => { const s = { id: `cs_test_${++n}`, url: `https://pay.test/${n}`, params: p, metadata: p.metadata, payment_status: 'paid', currency: p.line_items[0].price_data.currency, amount_total: p.line_items[0].price_data.unit_amount, payment_intent: `pi_${n}`, livemode: false }; st.sessions.push(s); return s; } } },
    // settled: vad Stripe satte in efter växlingen, { amount, currency }. Saknas den är växlingen inte klar.
    paymentIntents: { retrieve: async (id) => { hit('pi'); return { id, latest_charge: { balance_transaction: st.settled.get(id) || kr(id) } }; } },
    customers: { create: async () => ({ id: `cus_${++n}` }) },
    billingPortal: { sessions: { create: async (p) => ({ url: `https://portal.test/${p.customer}` }) } },
    subscriptions: {
      retrieve: async (id) => st.subs.get(id),
      cancel: async (id) => { hit('cancel'); return Object.assign(st.subs.get(id), { status: 'canceled' }); },
    },
    invoicePayments: { list: async ({ invoice }) => ({ data: [{ payment: { type: 'payment_intent', payment_intent: `pi_${invoice}` } }] }) },
    refunds: { create: async (p, o) => { hit('refund'); if (!st.refunds.has(o.idempotencyKey)) st.refunds.set(o.idempotencyKey, p); return p; } },
    transfers: {
      list: async ({ transfer_group: g }) => ({ data: st.transfers.filter((t) => t.transfer_group === g) }),
      create: async (p) => { hit('transfer'); const t = { id: `tr_${++n}`, ...p }; st.transfers.push(t); hit('transfer-svar'); return t; },
    },
    v2: { core: {
      accounts: {
        create: async (p) => { const a = { id: `acct_${++n}`, params: p, ok: false }; st.accounts.set(a.id, a); return a; },
        retrieve: async (id) => ({ id, configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status: st.accounts.get(id).ok ? 'active' : 'pending' } } } } } }),
      },
      accountLinks: { create: async (p) => ({ url: `https://connect.test/${p.use_case.type}/${p.account}` }) },
    } },
  };
}
