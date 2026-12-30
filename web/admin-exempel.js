// Påhittade siffror för admin.html#exempel. Samma form som svaret från adminOverview (firebase/admin/overview.js).
const DAY = 86400000;
export function sample() {
  const now = Date.now(), d = new Date(now);
  const key = (back) => { const x = new Date(d.getFullYear(), d.getMonth() - back, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
  const fee = (n, price) => n * (Math.round(price * 0.015) + 180);
  const months = [2, 5, 9, 14, 17, 31, 44, 39, 58].map((n, i) => {
    const p = Math.round(n * 0.8), total = n * 9900, vat = n * 1980, creator = n * 5544, pt = p * 4900, a = Math.ceil(n * 0.6);
    const left = (k) => k * (9900 - 1980 - 5544) - fee(k, 9900);
    return {
      m: key(8 - i), users: 12 + n * 4, tours: { n, total, vat, creator, fee: fee(n, 9900) }, passes: { n: p, total: pt, vat: Math.round(pt * 0.2), fee: fee(p, 4900) },
      back: { n: i % 3 === 2 ? 1 : 0, total: i % 3 === 2 ? 9900 : 0 }, api: p * 620 + 900, in: i > 3 ? { partner: 9000 + i * 2500 } : {}, out: { drift: 12000, ...(i === 5 ? { reklam: 150000 } : {}) },
      byTour: { a: { title: 'Gamla hamnen på en timme', n: a, left: left(a) }, b: { title: 'Mordet på Nygatan', n: n - a, left: left(n - a) } },
    };
  });
  // Dagar, veckor och månader som appen har räknats, se firebase/admin/count.js
  const iso = (t) => new Date(t).toLocaleDateString('sv-SE'), mon = now - ((d.getDay() + 6) % 7) * DAY;
  const seen = (k, open, per) => ({ k, open, yes: Math.round(open * 0.6), people: Math.round((open * 0.6) / per) });
  const visits = {
    d: Array.from({ length: 30 }, (_, i) => seen(iso(now - (29 - i) * DAY), 90 + i * 2 + [0, 6, 14, 9, 31, 58, 44][i % 7], 1.6)),
    w: Array.from({ length: 12 }, (_, i) => seen(iso(mon - (11 - i) * 7 * DAY), 420 + i * 47 + (i % 3) * 30, 3.4)),
    m: Array.from({ length: 9 }, (_, i) => seen(key(8 - i), 900 + i * 260 + (i % 2) * 120, 6.1)),
  };
  return {
    at: now, test: false, visits, vat: 0.25, months, hasTest: false, disputes: 1,
    users: { total: 984, active1: 38, active7: 121, active30: 236, new30: 244, prev30: 168 }, campaigns: { 'black-week': { n: 21, total: 145530, full: 207900, left: 30240 } },
    state: { sales: 'open', premium: 'open', sell: 'open' },
    creators: [{ name: 'Alex', sold: 136, owed: 210672, paid: 543312 }, { name: 'Kim', sold: 83, owed: 99792, paid: 360360 }],
    makers: { all: 31, live: 12, ready: 2 }, stuck: { n: 0, amount: 0 },
    tours: [
      { id: 'a', title: 'Gamla hamnen på en timme', city: 'Göteborg', price: 99, sum: 187, count: 40, at: now - 260 * DAY, sold: 136 },
      { id: 'b', title: 'Mordet på Nygatan', city: 'Göteborg', price: 99, sum: 98, count: 22, at: now - 200 * DAY, sold: 83 },
      { id: 'c', title: 'Parkens fåglar', city: 'Lund', price: 0, sum: 43, count: 9, at: now - 120 * DAY, sold: 0 },
      { id: 'd', title: 'Spökvandring i mörker', city: 'Visby', price: 149, sum: 0, count: 0, at: now - 80 * DAY, sold: 0 }],
    inbox: { tours: 2, places: 1, unsure: 3, reports: { saknas: 4, battre: 2, fel: 1, partner: 1 } },
    ledger: [{ id: '1', kind: 'out', cat: 'reklam', text: 'Annonser inför sommaren', amount: 150000, every: 'once', from: `${key(3)}-04`, end: null }, { id: '2', kind: 'out', cat: 'drift', text: 'Bokföringsprogram', amount: 12000, every: 'month', from: `${key(8)}-01`, end: null }],
  };
}
