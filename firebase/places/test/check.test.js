// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeChecker, ruleReasons, supported } from '../check.js';
import { findSources, sameName } from '../sources.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-places';
initializeApp({ projectId });
const db = getFirestore();
const get = async (path) => (await db.doc(path).get()).data();
let checker, calls, ai, down, wiki, emailOk, t;
const WIKI = 'Tempeludden är en udde i Mälaren.\nTempeludden fick sitt namn efter ett lusthus som byggdes av Carl Reinhold Berch omkring 1770.';
const good = { safe: true, reasons: [], support: 'none', quotes: [] };
const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => body });
const item = (label, text) => `<pres:item x><pres:type>Kulturlämning</pres:type><pres:idLabel>L1</pres:idLabel><pres:itemLabel>${label}</pres:itemLabel><pres:description>${text}</pres:description><gml:coordinates cs=",">17.8,59.4</gml:coordinates><pres:representation format="HTML">http://kulturarvsdata.se/raa/1</pres:representation></pres:item>`;
const web = async (url, opt) => {
  calls.push({ url, body: opt.body });
  if (down.some((x) => url.includes(x))) return { ok: false, status: 429 };
  if (url.includes('generativelanguage')) return ai instanceof Error ? { ok: false, status: 429 } : reply({ candidates: [{ finishReason: ai.stop || 'STOP', content: { parts: [{ text: JSON.stringify(ai) }] } }] });
  if (url.includes('overpass')) return reply({ elements: [{ type: 'node', id: 5, tags: { name: 'Tempeludden' } }, { type: 'way', id: 6, tags: { name: 'Kvarnvägen', highway: 'residential' } }] });
  if (url.includes('wikipedia') && url.includes('geosearch')) return reply({ query: { geosearch: wiki } });
  if (url.includes('wikipedia')) return reply({ query: { pages: [{ extract: WIKI }] } });
  if (url.includes('wikidata')) return reply({ query: { geosearch: [] } });
  return reply(`<result><totalHits>1</totalHits>${item('Kvarn', 'Kvarn, nedbrunnen 1980 &amp; återuppbyggd.')}</result>`);
};
const place = { name: 'Mormors källa', desc: 'Här hämtade man vatten som sades bota värk.', how: 'Berättat av mormor', lat: 59.4, lon: 17.8, by: 'bo', byName: 'Bo', status: 'pending', at: 1 };
const send = async (id, over = {}) => { await db.doc(`submissions/${id}`).set({ ...place, ...over }); return checker.check(id); };

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  calls = []; ai = good; down = []; wiki = [{ pageid: 9, title: 'Tempeludden', dist: 20 }]; emailOk = true; t = Date.UTC(2027, 0, 5);
  await db.doc('config/places').set({ on: true, dayCalls: 5, perUser: 3 });
  checker = makeChecker({ db, verified: async () => emailOk, key: () => 'k', fetch: web, now: () => t, wait: 0 });
});

test('okänd plats släpps ut, märks som inte verifierad och hamnar i kön', async () => {
  const r = await send('a');
  assert.deepEqual([r.status, r.todo, r.check], ['approved', 'facts', 'none']);
  const p = await get('public/a');
  assert.equal(p.check, 'none');
  assert.ok(!('how' in p) && !('by' in p));
});
test('plats som finns i en källa visar källan, men berättelsen är inte bekräftad', async () => {
  const r = await send('a', { name: 'Tempeludden' });
  assert.deepEqual([r.check, r.todo], ['place', 'facts']);
  assert.deepEqual(r.sources.map((s) => s.name), ['OpenStreetMap', 'Wikipedia']);
});
test('berättelse som stöds ordagrant blir verifierad med källa', async () => {
  ai = { ...good, support: 'all', quotes: [{ source: 2, text: 'Tempeludden fick sitt namn efter ett lusthus som byggdes av Carl Reinhold Berch' }] };
  const r = await send('a', { name: 'Tempeludden', desc: 'Namnet kommer från ett lusthus som Carl Reinhold Berch byggde omkring 1770.' });
  assert.deepEqual([r.check, r.todo, r.sources.length, r.sources[0].name], ['source', '', 1, 'Wikipedia']);
});
test('AI:n kan inte verifiera med påhittade citat, fel årtal eller fel namn', () => {
  const src = [{ title: 'Tempeludden', text: WIKI, same: true }];
  const q = { support: 'all', quotes: [{ source: 1, text: 'Tempeludden fick sitt namn efter ett lusthus som byggdes av Carl Reinhold Berch' }] };
  const p = (desc) => ({ name: 'Tempeludden', desc });
  assert.equal(supported(p('Ett lusthus som Carl Reinhold Berch byggde omkring 1770.'), src, q).length, 1);
  assert.equal(supported(p('Ett lusthus som Carl Reinhold Berch byggde omkring 1690.'), src, q).length, 0);
  assert.equal(supported(p('Ett lusthus som Gustav Vasa lät bygga en gång i tiden.'), src, q).length, 0);
  assert.equal(supported(p('Ett lusthus som Carl Reinhold Berch byggde omkring 1770.'), src, { support: 'all', quotes: [{ source: 1, text: 'Tempeludden byggdes av romarna för länge sedan' }] }).length, 0);
  assert.equal(supported(p('Ett lusthus som Carl Reinhold Berch byggde omkring 1770.'), src, { support: 'all', quotes: [{ source: 7, text: 'x' }] }).length, 0);
});
test('olämpligt innehåll stoppas till en person', async () => {
  ai = { ...good, safe: false, reasons: ['private_person', 'påhittad'] };
  const r = await send('a');
  assert.deepEqual([r.status, r.todo, r.auto.reasons], ['pending', 'safety', ['private_person']]);
  assert.equal(await get('public/a'), undefined);
});
test('kontaktuppgifter och länkar går alltid till en person', async () => {
  assert.deepEqual(ruleReasons({ name: 'Kvarnen', desc: 'Ring 070-123 45 67' }), ['contact']);
  assert.deepEqual(ruleReasons({ name: 'Kvarnen', desc: 'Köp på kvarnen.se' }), ['link']);
  assert.deepEqual(ruleReasons({ name: 'Kvarnen', desc: 'Byggd 1780-1850, brann 17-18/5 1980.', how: 'https://sv.wikipedia.org/wiki/X' }), []);
  assert.deepEqual(ruleReasons({ name: 'Den gamla', desc: '' }), ['nonsense']);
  assert.equal((await send('a', { desc: 'Mejla bo@example.com' })).status, 'pending');
});
test('utan AI, med avbrutet svar eller obekräftad e-post släpps inget ut', async () => {
  ai = new Error(); assert.deepEqual((await send('a')).auto.reasons, ['no_ai']);
  ai = { ...good, stop: 'SAFETY' }; assert.deepEqual((await send('b')).auto.reasons, ['no_ai']);
  ai = good; emailOk = false; assert.deepEqual((await send('c')).auto.reasons, ['unverified_user']);
});
test('avstängd: ingen AI, inget släpps ut, men källorna är hittade', async () => {
  await db.doc('config/places').delete();
  const r = await send('a', { name: 'Tempeludden' });
  assert.deepEqual([r.status, r.check, r.auto.reasons], ['pending', 'place', ['off']]);
  assert.ok(!calls.some((c) => c.url.includes('generativelanguage')));
});
test('gränserna per person och dag håller, även samtidigt', async () => {
  const all = await Promise.all([1, 2, 3, 4, 5].map((i) => send(`a${i}`)));
  assert.equal(all.filter((r) => r.status === 'approved').length, 3);
  const more = await Promise.all([1, 2, 3].map((i) => send(`b${i}`, { by: 'eva' })));
  assert.equal(more.filter((r) => r.status === 'approved').length, 2);
  assert.equal(calls.filter((c) => c.url.includes('generativelanguage')).length, 5);
  t += 86400000;
  assert.equal((await send('c')).status, 'approved');
  assert.equal((await db.collection('placequota').get()).size, 1);
});
test('körs inte två gånger, och inte på det som är avgjort eller borttaget', async () => {
  await send('a');
  assert.equal(await checker.check('a'), null);
  assert.equal(await send('b', { status: 'rejected' }), null);
  assert.equal(await checker.check('finns-inte'), null);
});
test('en källa som inte svarar stoppar inte de andra', async () => {
  down = ['wikipedia', 'overpass'];
  const r = await send('a', { name: 'Gamla kvarnen' });
  assert.deepEqual(r.auto.missed, ['OpenStreetMap', 'Wikipedia']);
  assert.deepEqual([r.check, r.sources[0].title, r.sources[0].url], ['place', 'Kvarn, L1', 'https://kulturarvsdata.se/raa/1']);
});
test('namn jämförs på ord, inte på bokstäver', async () => {
  assert.ok(sameName('Gamla Kvarnen', 'kvarnen'));
  assert.ok(!sameName('Kvarnen', 'Kvarnvägen'));
  assert.ok(!sameName('Den gamla', 'Den gamla skolan'));
  const { sources } = await findSources({ name: 'Kvarnvägen', lat: 1, lon: 1 }, { fetch: web, wait: 0 });
  assert.ok(!sources.some((s) => s.name === 'OpenStreetMap'));
});
