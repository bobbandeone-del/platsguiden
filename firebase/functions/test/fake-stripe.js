// En låtsas-Stripe i minnet för testerna, med samma metoder som sales.js använder.
export function fakeStripe() {
  const st = { sessions: [], refunds: new Map(), transfers: [], accounts: new Map(), subs: new Map(), fail: null };
  let n = 0;
  const hit = (name) => { if (st.fail === name) { st.fail = null; throw Object.assign(new Error(`${name} fel`), { code: 'api_error' }); } };
  return {
    st,
    checkout: { sessions: { create: async (p) => { const s = { id: `cs_test_${++n}`, url: `https://pay.test/${n}`, params: p, metadata: p.metadata, payment_status: 'paid', amount_total: p.line_items[0].price_data.unit_amount, payment_intent: `pi_${n}`, livemode: false }; st.sessions.push(s); return s; } } },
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
