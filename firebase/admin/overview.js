// Siffrorna på adminsidan (storiway.com/admin): användare, försäljning, intäkter, utgifter och sådant som väntar på Robert.
// Ren logik utan Firebase-omslag, så att den går att testa. index.js kopplar in den och kontrollerar vem som frågar.
//
// Läser det som servern för försäljning, röst och AI skriver (sales, payouts, passes, meter, access). Finns inget där blir det nollor,
// och state talar om att försäljningen inte är öppen. Läser aldrig innehållet i
// användarnas konton (users), bara landet till listan över konton.
//
//   ledger/{id}   { kind: 'in' | 'out', cat, text, amount, every: 'once' | 'month' | 'year', from: 'ÅÅÅÅ-MM-DD', end, at }
//                 intäkter och utgifter som Robert skriver in själv. amount i öre utan moms. end = sista månaden, 'ÅÅÅÅ-MM'
//
// Alla belopp är i öre. Pris är med moms, och delas upp i moms, skaparens del och det som blir kvar.

import { visits } from './count.js';

const DAY = 86400000;
// Kostnaden visas var för sig först när det är så här många, annars går det att räkna ut vem det är med hjälp av listan över konton.
export const MIN_USERS = 5;
// Moms om config/sales saknas. Respassens rader har ingen egen moms, så den räknas ut härifrån.
const VAT = 0.25;
// Uppskattad kortavgift: Stripes pris för vanliga kort inom EES, 1,5 % + 1,80 kr. Andra kort kostar mer (stripe.com/en-se/payments/pricing).
export const cardFee = (total) => Math.round(total * 0.015) + 180;

export class AdminError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}
const bad = (reason) => { throw new AdminError('invalid-argument', reason); };

const dayOf = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(ms));
const monthOf = (ms) => dayOf(ms).slice(0, 7);
const next = (m) => { const [y, n] = m.split('-').map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`; };

const CATS = { in: ['partner', 'uppdrag', 'ovrigt'], out: ['reklam', 'drift', 'tjanster', 'ovrigt'] };

// De månader en rad gäller, till och med today.
export function ledgerMonths(row, today) {
  if (row.from > today) return [];
  const last = today.slice(0, 7), stop = row.end && row.end < last ? row.end : last, first = row.from.slice(0, 7);
  if (row.every === 'once') return [first];
  const out = [];
  for (let m = first; m <= stop; m = next(m)) if (row.every === 'month' || m.slice(5) === first.slice(5)) out.push(m);
  return out;
}

export function makeAdmin({ db, listUsers, now = () => Date.now() }) {
  const col = (c) => db.collection(c);
  const rows = async (q) => (await q.get()).docs.map((d) => ({ ...d.data(), id: d.id }));
  const count = async (q) => (await q.count().get()).data().count;

  // Bara ägaren. En vanlig granskare (admins/{uid} utan owner) ser inte ekonomin. Fältet sätts i Firebase-konsolen.
  async function guard(uid) {
    if ((await col('admins').doc(uid).get()).data()?.owner !== true) throw new AdminError('permission-denied', 'owner');
  }

  async function overview({ test = false } = {}) {
    const today = dayOf(now()), thisMonth = today.slice(0, 7);
    const [cfgS, cfgP, sales, passes, payouts, meter, access, ledger, market, own, sellers, reports, places, unsure, accounts, seen] = await Promise.all([
      col('config').doc('sales').get(), col('config').doc('premium').get(),
      rows(col('sales').select('seller', 'tour', 'title', 'total', 'vat', 'creator', 'status', 'at', 'test', 'double', 'campaign', 'full')),
      rows(col('passes').select('plan', 'total', 'status', 'refunded', 'at', 'test')),
      rows(col('payouts').select('seller', 'amount', 'status', 'at', 'test')),
      rows(col('meter').select('spent')), rows(col('access').select('paid', 'trial')), rows(col('ledger')),
      rows(col('market').select('owner', 'ownerName', 'title', 'city', 'price', 'status', 'ratingSum', 'ratingCount', 'at')),
      rows(col('tours').select('owner', 'ownerName', 'review')),
      rows(col('sellers').select('ready', 'test')),
      rows(col('reports').where('status', '==', 'new').select('what', 'at')),
      count(col('submissions').where('status', '==', 'pending')),
      count(col('submissions').where('todo', '==', 'facts')), // syns redan för alla men är inte bekräftade
      listUsers(), visits(db, now()),
    ]);
    const s = cfgS.data(), p = cfgP.data(), vat = typeof s?.vat === 'number' ? s.vat : VAT;
    const mode = (c, open) => (open && c.on === true ? 'open' : open && c.test === true ? 'test' : 'closed');

    const months = {};
    const at = (m) => (months[m] ||= {
      users: 0, tours: { n: 0, total: 0, vat: 0, creator: 0, fee: 0 }, passes: { n: 0, total: 0, vat: 0, fee: 0 }, back: { n: 0, total: 0 },
      api: 0, in: {}, out: {}, byTour: {},
    });
    const mine = (r) => (r.test === true) === test;

    // ---------- Turer ----------
    const names = {};
    for (const t of [...own, ...market]) if (t.ownerName) names[t.owner] = t.ownerName;
    const creators = {}, creator = (id) => (creators[id] ||= { name: names[id] || '', sold: 0, owed: 0, paid: 0 });
    const campaigns = {}, tourSold = {};
    let disputes = 0;
    for (const r of sales.filter(mine)) {
      const m = at(monthOf(r.at));
      m.tours.fee += cardFee(r.total); // dras även när köpet betalas tillbaka
      if (r.status === 'clawback') creator(r.seller).owed -= r.creator;
      if (r.status === 'disputed') disputes++;
      if (!['paid', 'paying', 'paid_out'].includes(r.status)) {
        if (r.status !== 'disputed' && !r.double) { m.back.n++; m.back.total += r.total; }
        continue;
      }
      m.tours.n++; m.tours.total += r.total; m.tours.vat += r.vat; m.tours.creator += r.creator;
      const left = r.total - r.vat - r.creator - cardFee(r.total);
      const t = (m.byTour[r.tour] ||= { title: r.title, n: 0, left: 0 });
      t.n++; t.left += left;
      tourSold[r.tour] = (tourSold[r.tour] || 0) + 1;
      const c = creator(r.seller);
      c.sold++; c[r.status === 'paid_out' ? 'paid' : 'owed'] += r.creator;
      if (r.campaign) {
        const k = (campaigns[r.campaign] ||= { n: 0, total: 0, full: 0, left: 0 });
        k.n++; k.total += r.total; k.full += r.full || r.total; k.left += left;
      }
    }

    // ---------- Respass och Premium ----------
    for (const r of passes.filter(mine)) {
      const m = at(monthOf(r.at));
      m.passes.fee += cardFee(r.total);
      if (r.status === 'disputed') { disputes++; continue; }
      // Vid ånger kan en del vara använd och betalas då inte tillbaka.
      const back = r.status === 'refunded' ? r.refunded ?? r.total : r.status === 'refunding' ? r.total : 0;
      const kept = r.total - back;
      if (back) { m.back.n++; m.back.total += back; }
      if (!kept) continue;
      m.passes.n++; m.passes.total += kept; m.passes.vat += kept - Math.round(kept / (1 + vat));
    }

    // ---------- Google, egna rader och användare ----------
    // Mätaren har ett dokument per dag och del, i miljondels kronor. Dokumenten för prov ingår redan i dagarna.
    for (const r of meter) if (/^\d{4}-\d\d-\d\d_/.test(r.id)) at(r.id.slice(0, 7)).api += r.spent / 1e4;
    for (const m of Object.values(months)) m.api = Math.round(m.api);
    for (const r of ledger) for (const m of ledgerMonths(r, today)) { const o = at(m)[r.kind]; o[r.cat] = (o[r.cat] || 0) + r.amount; }

    // Vad röst och AI har kostat för varje konto den här månaden, dyrast först och utan att visa vem det är. I miljondels kronor
    // tills det rundas till hundradels öre. Ägaren har ingen pott, så det som inte hör till något konto är ägarens.
    // Provet har ingen egen månad och räknas den månad det användes senast.
    const mk = (n) => Math.round(n / 100) / 100;
    const perUser = access.map((a) => ({
      kind: a.paid?.month === thisMonth && a.paid.monthSpent ? (a.paid.plan === 'test' ? 'test' : 'paid') : 'trial',
      spent: (a.paid?.month === thisMonth ? a.paid.monthSpent || 0 : 0) + (a.trial?.last && monthOf(a.trial.last) === thisMonth ? a.trial.spent || 0 : 0),
    })).filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
    const all = meter.filter((r) => /^\d{4}-\d\d-\d\d_/.test(r.id) && r.id.startsWith(thisMonth)).reduce((a, r) => a + r.spent, 0), theirs = perUser.reduce((a, r) => a + r.spent, 0);
    const costs = { all: mk(all), users: perUser.length, theirs: mk(theirs), owner: mk(Math.max(0, all - theirs)), top: perUser.length < MIN_USERS ? [] : perUser.slice(0, 10).map((r) => ({ kind: r.kind, spent: mk(r.spent) })) };

    const ago = (ms, days) => ms > now() - days * DAY;
    const users = { total: accounts.length, active1: 0, active7: 0, active30: 0, new30: 0, prev30: 0 };
    for (const u of accounts) {
      if (ago(u.seen, 1)) users.active1++;
      if (ago(u.seen, 7)) users.active7++;
      if (ago(u.seen, 30)) users.active30++;
      if (ago(u.created, 30)) users.new30++; else if (ago(u.created, 60)) users.prev30++;
      at(monthOf(u.created)).users++;
    }

    at(thisMonth);
    const list = [];
    for (let m = Object.keys(months).sort()[0]; m <= thisMonth; m = next(m)) list.push({ m, ...at(m) });

    const kinds = {};
    for (const r of reports) { const k = /^💡/.test(r.what) ? 'saknas' : /^✨/.test(r.what) ? 'battre' : /^Intresse/.test(r.what) ? 'partner' : 'fel'; kinds[k] = (kinds[k] || 0) + 1; }
    const live = market.filter((t) => t.status === 'live');
    return {
      at: now(), test, vat, months: list, users, visits: seen, costs, disputes, campaigns,
      state: { sales: mode(s, s), premium: mode(p, p), sell: mode(p, p?.sell === true) },
      hasTest: [...sales, ...passes].some((r) => r.test === true),
      creators: Object.values(creators).sort((a, b) => b.sold - a.sold),
      makers: { all: new Set(own.map((t) => t.owner)).size, live: new Set(live.map((t) => t.owner).filter((o) => o !== 'startturer')).size, ready: sellers.filter((c) => c.ready && mine(c)).length },
      stuck: payouts.filter((x) => mine(x) && x.status === 'sending' && !ago(x.at, 3)).reduce((a, x) => ({ n: a.n + 1, amount: a.amount + x.amount }), { n: 0, amount: 0 }),
      tours: live.map((t) => ({ id: t.id, title: t.title, city: t.city || '', price: t.price || 0, sum: t.ratingSum || 0, count: t.ratingCount || 0, at: t.at, sold: tourSold[t.id] || 0 })),
      inbox: { tours: own.filter((t) => t.review === 'pending').length, places, unsure, reports: kinds },
      ledger: ledger.sort((a, b) => (a.from < b.from ? 1 : -1)),
    };
  }

  // ---------- Vilka konton som finns ----------

  // Nyast först. Lägg aldrig kostnad eller användning här: de visas utan namn, och det har användarna fått löfte om (integritet.html).
  async function accounts(me) {
    const list = (await listUsers()).sort((a, b) => b.created - a.created), out = [];
    for (let i = 0; i < list.length; i += 300) {
      const part = list.slice(i, i + 300), docs = await db.getAll(...part.map((u) => col('users').doc(u.uid)), { fieldMask: ['country'] });
      part.forEach((u, n) => { const c = docs[n].data()?.country; out.push({ name: u.name, email: u.email, country: /^[A-Z]{2}$/.test(c || '') ? c : '', me: u.uid === me }); });
    }
    return out;
  }

  // ---------- Egna intäkter och utgifter ----------

  async function save(d) {
    if (!Object.hasOwn(CATS, String(d?.kind))) bad('kind');
    if (!CATS[d.kind].includes(d.cat)) bad('cat');
    if (typeof d.text !== 'string' || !d.text.trim()) bad('text');
    if (!Number.isInteger(d.amount) || d.amount <= 0 || d.amount > 1e9) bad('amount');
    if (!['once', 'month', 'year'].includes(d.every)) bad('every');
    if (!/^20\d\d-\d\d-\d\d$/.test(d.from) || Number.isNaN(Date.parse(d.from)) || d.from < '2025') bad('from');
    const row = { kind: d.kind, cat: d.cat, text: d.text.trim().slice(0, 120), amount: d.amount, every: d.every, from: d.from, end: null, at: now() };
    return { id: (await col('ledger').add(row)).id };
  }
  const rowRef = (id) => (typeof id === 'string' && /^[A-Za-z0-9]{10,40}$/.test(id) ? col('ledger').doc(id) : bad('id'));
  // Avsluta en återkommande rad. Den räknas till och med den här månaden, så att historiken stämmer.
  async function end(id) { await rowRef(id).update({ end: monthOf(now()) }); return { ok: true }; }
  async function remove(id) { await rowRef(id).delete(); return { ok: true }; }

  async function ledger(d) {
    if (d?.do === 'save') return save(d.row);
    if (d?.do === 'end') return end(d.id);
    if (d?.do === 'remove') return remove(d.id);
    return bad('do');
  }

  return { guard, overview, accounts, ledger };
}
