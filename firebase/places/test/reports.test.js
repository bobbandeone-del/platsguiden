// Körs mot Firestore-emulatorn, se check.test.js. Wikidata-svaren är nedkortade riktiga svar från 2 januari 2027.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { judge, makeReportChecker } from '../reports.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-reports';
initializeApp({ projectId });
const db = getFirestore();
const get = async (path) => (await db.doc(path).get()).data();
const item = (id) => ({ rank: 'normal', mainsnak: { datavalue: { value: { id } } } });
const pop = (n, at, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value: { amount: `+${n}` } } }, qualifiers: { P585: [{ datavalue: { value: { time: `+${at}T00:00:00Z` } } }] } });
const ent = (id, name, type, up, pops) => ({ id, labels: { sv: { value: name } }, claims: { P31: [item(type)], P131: [item(up)], P1082: pops } });
const ENTS = {
  Q21667231: ent('Q21667231', 'Huddinge distrikt', 'Q18333556', 'Q492575', [pop(45178, '2024-12-31'), pop(45339, '2025-12-31', 'preferred')]),
  Q492575: ent('Q492575', 'Huddinge kommun', 'Q127448', 'Q104231', [pop(114686, '2025-12-31'), pop(115777, '2026-09-30', 'preferred')]),
  Q1: ent('Q1', 'Storby', 'Q12813115', 'Q2', [pop(177000, '2023-12-31')]),
  Q2: ent('Q2', 'Storby kommun', 'Q127448', 'Q3', [pop(248000, '2025-12-31')]),
  Q5: ent('Q5', 'Storby stadsdel', 'Q123705', 'Q3', [pop(20000, '2025-12-31')]),
};
const WIKI = 'Huddinge kyrka är en kyrkobyggnad i Huddinge.\nKyrkans äldsta delar byggdes omkring år 1200 och tornet restes på 1400-talet.';
let map, read, verdict, calls;
const reply = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => '<totalHits>0</totalHits>' });
const web = async (url, opt = {}) => {
  calls.push({ url, body: opt.body });
  if (url.includes('generativelanguage')) { const a = url && opt.body.includes('Du läser en felrapport') ? read : verdict; return a ? reply({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(a) }] } }] }) : { ok: false, status: 500 }; }
  if (url.includes('nominatim')) return reply({ name: map.name, address: { town: map.name }, extratags: map.tags });
  if (url.includes('wbgetentities')) { const id = new URL(url).searchParams.get('ids'); return reply({ entities: { [id]: ENTS[id] } }); }
  if (url.includes('pageprops')) return reply({ query: { pages: [{ pageprops: { wikibase_item: map.linked } }] } });
  if (url.includes('list=search')) return reply({ query: { search: [{ pageid: 7, title: 'Huddinge kyrka' }] } });
  if (url.includes('extracts')) return reply({ query: { pages: [{ extract: WIKI }] } });
  if (url.includes('geosearch')) return reply({ query: { geosearch: [] } });
  return reply({ elements: [] });
};
const base = { text: 'Invånare säger 45 000. SCB säger runt 115 000', what: '🐞 Fel: Huddinge', place: 'Huddinge', view: 'har', lat: 59.237, lon: 17.982, by: 'u1', byName: 'Testaren', at: 1, status: 'new', app: '159' };
const send = async (over = {}) => { await db.doc('reports/a').set({ ...base, ...over }); return makeReportChecker({ db, key: () => 'k', fetch: web, wait: 0, pause: 0 }).check('a'); };
const storby = (p, wikidata = 'Q1') => { map = { name: 'Storby', linked: 'Q2', tags: { wikidata, wikipedia: 'sv:Storby kommun', population: String(p) } }; };

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  calls = []; verdict = null; read = { about: 'population', claimed: 115000 };
  map = { name: 'Huddinge', linked: 'Q492575', tags: { wikidata: 'Q21667231', wikipedia: 'sv:Huddinge kommun', population: '95234' } };
  await db.doc('config/places').set({ reports: true, fix: true, reportCalls: 3 });
});

test('Huddinge: källan säger som rapporten och appen är redan rättad', async () => {
  const r = await send();
  assert.deepEqual([r.verdict, r.shown.name, r.shown.value, r.shown.year], ['solved', 'Huddinge kommun', 115777, '2026']);
  assert.equal(await get('config/corrections'), undefined);
  assert.equal((await get('reports/a')).status, 'new');
});
test('fel siffra i rapporten ändrar ingenting', async () => {
  read.claimed = 900000;
  assert.equal((await send()).verdict, 'wrong');
  assert.equal(await get('config/corrections'), undefined);
});
test('kartan pekar på en stadsdel: rättas när Wikidata och OpenStreetMap är överens, och nästa rapport ser det', async () => {
  storby(240000, 'Q5'); read.claimed = 250000;
  const r = await send({ place: 'Storby', what: '🐞 Fel: Storby' });
  assert.deepEqual([r.verdict, r.shown.value, r.found.value], ['fixed', 20000, 248000]);
  assert.deepEqual(await get('config/corrections'), { use: { Q5: 'Q2' } });
  assert.equal((await send({ place: 'Storby', what: '🐞 Fel: Storby' })).verdict, 'solved');
});
test('utan fix: true rättas inget', async () => {
  await db.doc('config/places').set({ reports: true });
  storby(240000, 'Q5'); read.claimed = 250000;
  assert.equal((await send({ place: 'Storby', what: '🐞 Fel: Storby' })).verdict, 'right');
  assert.equal(await get('config/corrections'), undefined);
});
test('tätort och kommun är båda rätt, så en rapport kan inte byta ut den ena mot den andra', async () => {
  storby(177000); read.claimed = 248000;
  assert.equal((await send({ place: 'Storby', what: '🐞 Fel: Storby' })).verdict, 'both');
  assert.equal(await get('config/corrections'), undefined);
});
test('sakuppgift kräver ett ordagrant citat', async () => {
  read = { about: 'fact', claimed: 0 };
  verdict = { verdict: 'report_right', source: 1, quote: 'Kyrkans äldsta delar byggdes omkring år 1200' };
  const over = { what: '🐞 Fel: Huddinge kyrka', text: 'Kyrkan byggdes på 1200-talet' };
  const r = await send(over);
  assert.deepEqual([r.verdict, r.sources[0].title], ['right', 'Huddinge kyrka']);
  verdict.quote = 'Kyrkan byggdes av utomjordingar år 1200';
  assert.equal((await send(over)).verdict, 'unclear');
});
test('årtal för en kyrka jämförs med artikeln om kyrkan, aldrig med ortens årtal', async () => {
  read = { about: 'founded', claimed: 1200 };
  verdict = { verdict: 'report_right', source: 1, quote: 'Kyrkans äldsta delar byggdes omkring år 1200' };
  const r = await send({ what: '🐞 Fel: Huddinge kyrka', text: 'Kyrkan är från 1200-talet, inte 1850' });
  assert.deepEqual([r.verdict, r.about, r.sources[0].title], ['right', '', 'Huddinge kyrka']);
  assert.ok(!calls.some((c) => c.url.includes('nominatim')));
});
test('fel i appen går till en person, önskemål och turer rörs inte, och namnet skickas aldrig till AI:n', async () => {
  read = { about: 'app', claimed: 0 };
  assert.equal((await send()).verdict, 'app');
  assert.ok(!calls.some((c) => String(c.body).includes('Testaren') || String(c.body).includes('u1')));
  calls = [];
  assert.equal(await send({ what: '💡 Saknas: Huddinge' }), null);
  assert.equal(await send({ what: '🐞 Fel: Tur: Gamla stan' }), null);
  assert.equal(calls.length, 0);
});
test('taket per dygn, avstängt läge och AI som inte svarar', async () => {
  read = null;
  for (let i = 0; i < 3; i++) assert.equal((await send()).verdict, 'unclear');
  assert.equal(await send(), null);
  await db.doc('config/places').set({ on: true });
  assert.equal(await send(), null);
  assert.equal((await get('reports/a')).auto, undefined);
});
test('judge: saknat tal i appen', () => {
  const c = [{ id: 'Q2', value: 85000 }];
  assert.equal(judge({ about: 'population', claimed: 86000, shown: null, cands: c, osm: 0, linked: 'Q2' }).fix, true);
  assert.equal(judge({ about: 'population', claimed: 86000, shown: null, cands: c, osm: 0, linked: 'Q9' }).fix, false);
});
