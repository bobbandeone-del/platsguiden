// Kampanjernas regler. Behöver ingen databas. Köp under en kampanj testas i sales.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { active, addDays, blackWeek, cut, dayOf, easter, midnight, offer, schedule, update, GAP } from '../campaigns.js';
import { PRICES } from '../priser.js';

const D = (d, h = 12) => midnight(d) + h * 3600000;
const reason = (r) => (e) => e.reason === r;
const START = D('2027-02-01');
const conf = (input = {}, at = START) => update(undefined, { on: true, ...input }, at);
const span = (c) => [dayOf(c.start), dayOf(c.end - 1)];
const tour = (o = {}) => ({ offers: true, price: 49, prices: [{ p: 49, at: D('2027-01-10') }], ...o });

test('appens och hemsidans kopior är lika med serverns', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  for (const p of ['../../../campaigns.js', '../../../web/campaigns.js']) assert.equal(read(p), read('../campaigns.js'), p);
});

test('datum: svensk midnatt, påsk och Black Week', () => {
  assert.equal(new Date(midnight('2027-07-01')).toISOString(), '2027-06-30T22:00:00.000Z');
  assert.equal(new Date(midnight('2027-11-22')).toISOString(), '2027-11-21T23:00:00.000Z');
  for (const d of ['2027-03-28', '2027-03-29', '2027-10-31', '2027-11-01']) assert.equal(dayOf(midnight(d)), d);
  assert.deepEqual([2026, 2027, 2028, 2030].map(easter), ['2026-04-05', '2027-03-28', '2028-04-16', '2030-04-21']);
  assert.deepEqual([2026, 2027, 2028, 2029].map((y) => blackWeek(y)), [['2026-11-23', '2026-11-29'], ['2027-11-22', '2027-11-28'], ['2028-11-20', '2028-11-26'], ['2029-11-19', '2029-11-25']]);
});

test('kalendern startar och slutar av sig själv, år efter år', () => {
  const cfg = conf();
  assert.deepEqual(schedule(cfg, START).slice(0, 4).map((c) => [c.key, ...span(c)]), [
    ['sommar-2027', '2027-07-01', '2027-07-14'], ['black-2027', '2027-11-22', '2027-11-28'],
    ['nyar-2027', '2027-12-29', '2028-01-06'], ['sommar-2028', '2028-07-01', '2028-07-14']]);
  assert.equal(active(cfg, midnight('2027-11-22') - 1), null);
  assert.equal(active(cfg, midnight('2027-11-22')).key, 'black-2027');
  assert.equal(active(cfg, midnight('2027-11-29') - 1).key, 'black-2027');
  assert.equal(active(cfg, midnight('2027-11-29')), null);
  assert.equal(active(cfg, D('2031-07-05')).key, 'sommar-2031');
  assert.equal(active({ ...cfg, on: false }, D('2027-11-24')), null);
  assert.equal(active(undefined, D('2027-11-24')), null);
});

test('alltid minst 30 hela dagar mellan kampanjer, vad som än är påslaget', () => {
  const all = Object.fromEntries(['pask', 'sommar', 'black', 'jul', 'nyar'].map((id) => [id, { on: true }]));
  const own = [{ id: 'egen01', name: 'Egen', from: '2027-11-01', to: '2027-11-10', pct: 10, on: true }, { id: 'egen02', name: 'Vår', from: '2027-04-10', to: '2027-05-05', pct: 10, on: true }];
  for (let y = 2027; y < 2040; y++) {
    const c = schedule(conf({ list: all, own }), D(`${y}-06-01`)).filter((a) => !a.dropped);
    for (let i = 1; i < c.length; i++) assert.ok(dayOf(c[i].start) >= addDays(dayOf(c[i - 1].end), GAP), `${c[i - 1].key} ${c[i].key}`);
  }
  const s = schedule(conf({ list: all, own }), START);
  assert.equal(s.find((a) => a.key === 'black-2027').dropped, true);
  assert.equal(s.find((a) => a.key === 'egen02-2027').moved, true);
});

test('sparas inställningarna mitt i en period börjar kampanjen då, och det som var före räknas inte', () => {
  const cfg = conf({}, D('2027-01-03'));
  const c = active(cfg, D('2027-01-03', 13));
  assert.equal(c.key, 'nyar-2026'); assert.equal(c.start, D('2027-01-03')); assert.ok(!c.moved);
});

test('stoppad kampanj kan inte startas igen direkt, men en ändring under tiden bryter den inte', () => {
  let cfg = conf(); const t = D('2027-11-23');
  const input = (o) => ({ on: true, list: cfg.list, own: [], ...o });
  cfg = update(cfg, input({ list: { ...cfg.list, black: { on: true, pct: 40 } } }), t);
  assert.equal(active(cfg, t + 1).start, midnight('2027-11-22')); assert.equal(active(cfg, t + 1).pct, 40);
  cfg = update(cfg, input(), t + 1000);
  assert.equal(active(cfg, t + 2000).start, midnight('2027-11-22'));
  assert.throws(() => update(cfg, input({ list: { ...cfg.list, black: { on: true, pct: 20 } } }), t + 3000), reason('running'));
  cfg = update(cfg, input({ on: false }), t + 4000);
  assert.equal(active(cfg, t + 5000), null);
  cfg = update(cfg, input({ on: true }), t + 6000);
  assert.equal(active(cfg, t + 7000), null);
  assert.deepEqual(span(schedule(cfg, t + 7000).find((c) => c.id === 'nyar')), ['2027-12-26', '2028-01-06']);
});

test('priset: hela kronor till köparens fördel, räknat på lägsta pris de senaste 30 dagarna', () => {
  const cfg = conf(), now = D('2027-07-05');
  assert.deepEqual([cut(49, 20), cut(29, 50), cut(100, 25)], [39, 14, 75]);
  assert.deepEqual([cut(3, 20, 'usd'), cut(5, 30, 'EUR'), cut(25, 25, 'usd'), cut(449, 25, 'inr')], [2.4, 3.5, 18.7, 336]);
  // Ingen valuta får bli märkbart billigare än kronor bara för att rabatten avrundas.
  const off = (code, l, i, pct) => 100 * (1 - cut(l[i], pct, code) / l[i]);
  for (const [code, l] of Object.values(PRICES)) for (let i = 0; i < l.length; i++) for (const pct of [15, 20, 25, 30]) assert.ok(off(code, l, i, pct) - pct < 3 && off(code, l, i, pct) - off('SEK', PRICES.sv[1], i, pct) < 2, `${code} ${l[i]} ${pct}`);
  const o = offer(tour(), cfg, now);
  assert.equal(o.price, 39); assert.equal(o.full, 49); assert.equal(o.key, 'sommar-2027');
  // Höjt strax före kampanjen: rabatten räknas på det gamla priset.
  assert.equal(offer(tour({ price: 99, prices: [{ p: 49, at: D('2027-01-10') }, { p: 99, at: D('2027-06-20') }] }), cfg, now).full, 49);
  // Höjt för länge sedan: det nya priset gäller.
  assert.equal(offer(tour({ price: 99, prices: [{ p: 49, at: D('2027-01-10') }, { p: 99, at: D('2027-05-20') }] }), cfg, now).full, 99);
  // Ny tur, gratis nyligen, inte med, eller utan historik: ingen rabatt.
  for (const t of [{ prices: [{ p: 49, at: D('2027-06-10') }] }, { prices: [{ p: 0, at: D('2027-01-10') }, { p: 49, at: D('2027-06-10') }] }, { offers: false }, { offers: undefined }, { prices: undefined }, { price: 0 }]) assert.equal(offer(tour(t), cfg, now), null, JSON.stringify(t));
  assert.equal(offer(tour(), cfg, D('2027-08-05')), null);
});

test('fel värden nekas', () => {
  const own = (o) => ({ own: [{ id: 'egen01', name: 'X', from: '2027-05-01', to: '2027-05-03', pct: 10, on: true, ...o }] });
  assert.throws(() => conf({ list: { black: { on: true, pct: 60 } } }), reason('pct'));
  assert.throws(() => conf({ list: { black: { on: true, pct: '20' } } }), reason('pct'));
  assert.throws(() => conf({ list: { sommar: { from: '07-01', to: '09-01' } } }), reason('dates'));
  assert.throws(() => conf({ list: { sommar: { from: '02-30', to: '03-01' } } }), reason('dates'));
  assert.throws(() => conf(own({ to: '2027-04-01' })), reason('dates'));
  assert.throws(() => conf(own({ name: ' ' })), reason('name'));
  assert.throws(() => conf(own({ id: 'black' })), reason('own'));
  assert.equal(conf({ ran: [{ key: 'x', start: 0, end: 9e15 }] }).ran.length, 0);
});
