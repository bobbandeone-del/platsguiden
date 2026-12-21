// Platsguiden – berättar om platsen där du är.
// Allt körs i webbläsaren och använder bara öppna, gratis källor:
//   OpenStreetMap Nominatim (adress / vilken ort du är i), Overpass (sevärdheter, närmaste ort),
//   Wikipedia (texter, artiklar i närheten) och Wikidata (befolkning, historiska händelser).

const $ = (sel) => document.querySelector(sel);
const UI_LANG = 'sv';

const state = {
  lat: null, lon: null,
  lang: 'sv',            // innehållsspråk för Wikipedia
  place: null,           // resultat från Nominatim
  settlement: null,      // { name, type, wikidata, wikipedia }
  admin: [],             // ["Stockholms kommun", "Stockholms län", "Sverige"]
  nearestTowns: [],      // [{name, type, dist}]
  cityEntity: null,      // Wikidata-fakta om orten
  cityArticle: null,     // { title, lang, url, intro, sections: {rubrik: text} }
  nearby: [],            // Wikipedia-artiklar i närheten
  sights: [],            // OSM-sevärdheter
  events: null,          // Wikidata-händelser (laddas när man öppnar fliken)
  topic: 'oversikt',
  loading: false,
};

// ---------- Hjälpare ----------

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeUrl(u) {
  return typeof u === 'string' && u.startsWith('https://') ? u : '';
}
function wikiUrl(lang, title) {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}
function distKm(lat1, lon1, lat2, lon2) {
  const R = 6371, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function fmtDist(km) {
  if (km < 1) return `${Math.round(km * 1000 / 10) * 10} m`;
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`;
}
function fmtNum(n) { return Number(n).toLocaleString('sv-SE'); }

async function getJSON(url, opts = {}, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// Nominatim tillåter max ~1 anrop/sekund; vi köar anropen.
let nominatimQueue = Promise.resolve();
function nominatim(path) {
  const run = async () => {
    const res = await getJSON(`https://nominatim.openstreetmap.org/${path}`, { headers: { 'Accept-Language': `${state.lang},en` } });
    await new Promise((r) => setTimeout(r, 1100));
    return res;
  };
  const p = nominatimQueue.then(run, run);
  nominatimQueue = p.catch(() => {});
  return p;
}

// Overpass-servrarna är ibland överbelastade; prova flera och försök igen en gång efter en kort paus.
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
async function overpass(query) {
  let lastErr;
  for (let round = 0; round < 2; round++) {
    if (round) await new Promise((r) => setTimeout(r, 4000));
    for (const url of OVERPASS) {
      try {
        // Felsvar kommer ibland som HTML med status 200; getJSON kastar då vid tolkningen.
        return await getJSON(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 30000);
      } catch (e) { lastErr = e; }
    }
  }
  throw lastErr;
}

function wikiApi(lang, params) {
  const q = new URLSearchParams({ format: 'json', origin: '*', formatversion: '2', ...params });
  return getJSON(`https://${lang}.wikipedia.org/w/api.php?${q}`);
}

// ---------- Position ----------

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Din webbläsare stöder inte positionering.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => reject(new Error(e.code === 1 ? 'Du har inte gett appen tillåtelse att se din position.' : 'Kunde inte hitta din position.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  });
}

// ---------- Datainhämtning ----------

async function loadPlace(lat, lon) {
  state.lat = lat; state.lon = lon;
  state.lang = resolveLang();
  Object.assign(state, { place: null, settlement: null, admin: [], nearestTowns: [], cityEntity: null, cityArticle: null, nearby: [], sights: [], events: null });
  state.loading = true;
  setStatus('Tar reda på var du är…');
  $('#place-coords').textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  render();

  // 1. Adress och ort
  try {
    const place = await nominatim(`reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&namedetails=1&extratags=1`);
    state.place = place;
    const a = place.address || {};
    const sName = a.city || a.town || a.village || a.hamlet || a.municipality;
    const sType = a.city ? 'stad' : a.town ? 'ort' : a.village ? 'by' : a.hamlet ? 'liten by' : a.municipality ? 'kommun' : null;
    if (sName) state.settlement = { name: sName, type: sType };
    state.admin = [a.municipality && a.municipality !== sName ? a.municipality : null, a.county, a.state, a.country].filter(Boolean);
    // Ortens eget OSM-objekt (för Wikidata-id)
    const cityLevel = await nominatim(`reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=${a.city ? 10 : a.town || a.village ? 12 : 10}&extratags=1&namedetails=1`);
    const tags = cityLevel.extratags || {};
    const sameName = !sName || (cityLevel.name || '').toLowerCase() === sName.toLowerCase() || Object.values(cityLevel.namedetails || {}).some((n) => n.toLowerCase() === sName.toLowerCase());
    if (!sameName) { delete tags.wikidata; delete tags.wikipedia; }
    if (state.settlement) {
      state.settlement.wikidata = tags.wikidata || null;
      state.settlement.wikipedia = tags.wikipedia || null;
    } else {
      state.settlement = { name: cityLevel.name, type: 'område', wikidata: tags.wikidata, wikipedia: tags.wikipedia };
    }
  } catch (e) {
    console.warn('Nominatim', e);
  }
  setStatus('');
  render();

  // 2. Resten parallellt
  await Promise.allSettled([loadCity(), loadNearby(), loadSights(), loadNearestTowns()]);
  state.loading = false;
  render();
}

async function loadNearestTowns() {
  const q = `[out:json][timeout:20];node(around:40000,${state.lat},${state.lon})[place~"^(city|town)$"][name];out tags 80;`;
  const res = await overpass(q);
  state.nearestTowns = (res.elements || [])
    .map((el) => ({ name: el.tags[`name:${state.lang}`] || el.tags.name, type: el.tags.place, dist: distKm(state.lat, state.lon, el.lat, el.lon), population: el.tags.population }))
    .filter((t) => t.name !== state.settlement?.name)
    .sort((a, b) => a.dist - b.dist);
  render();
}

async function loadCity() {
  let qid = state.settlement?.wikidata;
  let title = null, lang = state.lang;
  if (qid) {
    const wd = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=claims|sitelinks|labels|descriptions&languages=sv|en&format=json&origin=*`);
    const ent = wd.entities?.[qid];
    if (ent) {
      state.cityEntity = parseEntity(ent);
      const sl = ent.sitelinks || {};
      if (sl[`${lang}wiki`]) title = sl[`${lang}wiki`].title;
      else if (sl.enwiki) { title = sl.enwiki.title; lang = 'en'; }
    }
  }
  if (!title && state.settlement?.wikipedia) {
    const [l, ...rest] = state.settlement.wikipedia.split(':');
    lang = l; title = rest.join(':');
  }
  if (!title && state.settlement?.name) {
    // Reserv: sök artikeln om orten på Wikipedia (namn + kommun/län).
    const ctx = state.admin[0] || '';
    const sr = await wikiApi(lang, { action: 'query', list: 'search', srsearch: `${state.settlement.name} ${ctx}`.trim(), srlimit: '3' });
    const hit = (sr.query?.search || []).find((h) => h.title.toLowerCase().startsWith(state.settlement.name.toLowerCase()));
    if (hit) {
      title = hit.title;
      const pp = await wikiApi(lang, { action: 'query', prop: 'pageprops', ppprop: 'wikibase_item', titles: title, redirects: '1' });
      const qid2 = pp.query?.pages?.[0]?.pageprops?.wikibase_item;
      if (qid2) {
        const wd = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid2)}&props=claims|labels|descriptions&languages=sv|en&format=json&origin=*`);
        if (wd.entities?.[qid2]) state.cityEntity = parseEntity(wd.entities[qid2]);
      }
    }
  }
  if (!title) return;
  const res = await wikiApi(lang, { action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', titles: title, redirects: '1' });
  const page = res.query?.pages?.[0];
  if (!page?.extract) return;
  state.cityArticle = { title: page.title, lang, url: wikiUrl(lang, page.title), ...splitSections(page.extract) };
  render();
}

function splitSections(text) {
  const parts = text.split(/^(={2,4})\s*(.+?)\s*\1\s*$/m);
  const intro = parts[0].trim();
  const sections = {};
  let current = null;
  for (let i = 1; i < parts.length; i += 3) {
    const level = parts[i].length, heading = parts[i + 1], body = (parts[i + 2] || '').trim();
    if (level === 2) { current = heading; sections[current] = body; }
    else if (current) sections[current] += `\n\n${heading}\n${body}`;
  }
  return { intro, sections };
}

function findSection(names) {
  const secs = state.cityArticle?.sections || {};
  for (const key of Object.keys(secs)) {
    if (names.some((n) => key.toLowerCase().startsWith(n)) && secs[key].length > 80) return { heading: key, text: secs[key] };
  }
  return null;
}

function claimValues(ent, prop) {
  const claims = (ent.claims?.[prop] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.datavalue);
  const preferred = claims.filter((c) => c.rank === 'preferred');
  return preferred.length ? preferred : claims;
}

function parseEntity(ent) {
  const out = { label: ent.labels?.sv?.value || ent.labels?.en?.value, description: ent.descriptions?.sv?.value || ent.descriptions?.en?.value };
  // Befolkning: välj senaste mätningen
  const pops = claimValues(ent, 'P1082').map((c) => ({
    value: Number(c.mainsnak.datavalue.value.amount),
    year: c.qualifiers?.P585?.[0]?.datavalue?.value?.time?.slice(1, 5) || null,
  })).sort((a, b) => (b.year || 0) - (a.year || 0));
  if (pops.length) { out.population = pops[0]; out.populationHistory = pops.filter((p) => p.year).reverse(); }
  const area = claimValues(ent, 'P2046')[0];
  if (area) {
    const unit = area.mainsnak.datavalue.value.unit || '';
    let v = Number(area.mainsnak.datavalue.value.amount);
    if (unit.endsWith('Q712226')) out.areaKm2 = v; // km²
    else if (unit.endsWith('Q35852')) out.areaKm2 = v / 100; // hektar
  }
  const inc = claimValues(ent, 'P571')[0];
  if (inc) out.founded = wdTime(inc.mainsnak.datavalue.value);
  const elev = claimValues(ent, 'P2044')[0];
  if (elev) out.elevation = Math.round(Number(elev.mainsnak.datavalue.value.amount));
  if (out.population && out.areaKm2) out.density = out.population.value / out.areaKm2;
  return out;
}

function wdTime(v) {
  if (!v?.time) return null;
  const neg = v.time.startsWith('-');
  const year = parseInt(v.time.slice(1, v.time.indexOf('-', 1)), 10);
  if (v.precision >= 11) return v.time.slice(1, 11);
  if (v.precision === 7) return `${Math.ceil(year / 100)}00-talet`;
  if (v.precision === 8) return `${Math.floor(year / 10) * 10}-talet`;
  return neg ? `${year} f.Kr.` : String(year);
}

async function loadNearby() {
  const get = async (lang) => {
    const res = await wikiApi(lang, {
      action: 'query', generator: 'geosearch', ggscoord: `${state.lat}|${state.lon}`, ggsradius: '10000', ggslimit: '40',
      prop: 'pageimages|coordinates|description', piprop: 'thumbnail', pithumbsize: '200', pilimit: 'max', colimit: 'max',
    });
    const pages = (res.query?.pages || []).map((p) => ({
      title: p.title, lang, url: wikiUrl(lang, p.title), extract: '', description: p.description || '',
      thumb: safeUrl(p.thumbnail?.source), dist: p.coordinates ? distKm(state.lat, state.lon, p.coordinates[0].lat, p.coordinates[0].lon) : null,
    })).sort((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
    // Wikipedia ger högst 20 sammanfattningar per anrop, så de hämtas i omgångar.
    for (let i = 0; i < pages.length; i += 20) {
      const batch = pages.slice(i, i + 20);
      const ex = await wikiApi(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20', titles: batch.map((p) => p.title).join('|') });
      const byTitle = new Map((ex.query?.pages || []).map((p) => [p.title, p.extract || '']));
      batch.forEach((p) => { p.extract = byTitle.get(p.title) || ''; });
    }
    return pages;
  };
  let list = await get(state.lang).catch(() => []);
  if (list.length < 5 && state.lang !== 'en') list = list.concat(await get('en').catch(() => []));
  const seen = new Set();
  state.nearby = list.filter((p) => p.extract && !seen.has(p.title) && seen.add(p.title)).sort((a, b) => (a.dist ?? 99) - (b.dist ?? 99));
  render();
}

const SIGHT_TYPES = {
  attraction: 'Sevärdhet', museum: 'Museum', viewpoint: 'Utsiktsplats', gallery: 'Galleri', artwork: 'Konstverk',
  zoo: 'Djurpark', theme_park: 'Nöjespark', aquarium: 'Akvarium',
  castle: 'Slott/borg', monument: 'Monument', memorial: 'Minnesmärke', ruins: 'Ruin', archaeological_site: 'Fornlämning',
  fort: 'Fästning', manor: 'Herrgård', church: 'Kyrka', ship: 'Historiskt fartyg', city_gate: 'Stadsport', tower: 'Torn',
  monastery: 'Kloster', battlefield: 'Slagfält', wayside_cross: 'Vägkors', building: 'Historisk byggnad',
};

async function loadSights() {
  const run = async (r) => {
    const q = `[out:json][timeout:25];(
      nwr(around:${r},${state.lat},${state.lon})[tourism~"^(attraction|museum|viewpoint|gallery|artwork|zoo|theme_park|aquarium)$"][name];
      nwr(around:${r},${state.lat},${state.lon})[historic~"^(castle|monument|memorial|ruins|archaeological_site|fort|manor|church|ship|city_gate|tower|monastery|battlefield|building)$"][name];
    );out tags center 150;`;
    const res = await overpass(q);
    return (res.elements || []).map((el) => {
      const t = el.tags || {};
      const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
      const kind = SIGHT_TYPES[t.tourism] || SIGHT_TYPES[t.historic] || 'Sevärdhet';
      let wp = null;
      if (t.wikipedia && t.wikipedia.includes(':')) {
        const [l, ...rest] = t.wikipedia.split(':');
        if (/^[a-z-]{2,12}$/.test(l)) wp = wikiUrl(l, rest.join(':'));
      }
      return {
        name: t[`name:${state.lang}`] || t.name, kind, dist: distKm(state.lat, state.lon, lat, lon), lat, lon,
        wiki: wp, wikidata: t.wikidata || null, desc: t[`description:${state.lang}`] || t.description || '',
        // Konstverk och minnesmärken är många; de med Wikipedia-länk prioriteras.
        score: (wp || t.wikidata ? 2 : 0) + (['Konstverk', 'Minnesmärke', 'Vägkors'].includes(kind) ? 0 : 1),
      };
    });
  };
  let list = await run(2500);
  if (list.length < 6) list = await run(10000);
  const seen = new Set();
  state.sights = list.filter((s) => (seen.has(s.name) ? false : seen.add(s.name)))
    .sort((a, b) => b.score - a.score || a.dist - b.dist).slice(0, 40);
  render();
}

// Typer som har datum i Wikidata men inte är historiska händelser.
const NOT_EVENT = /(sport|olympic|season|championship|tournament|competition|match|race|exhibition|fair|collection|building|structure|mansion|monument|palace|square|reserve|protected|tower|park|festival|edition|organization|street|bridge|station|museum|concert|award|school|church|house|road|lake|island)/i;

async function loadEvents() {
  // Allt i Wikidata inom 3 mil som har ett datum (P585 tidpunkt / P580 starttid).
  const sparql = `
SELECT ?item ?itemLabel ?itemDescription (MIN(?d) AS ?date) (SAMPLE(?dist0) AS ?dist)
       (GROUP_CONCAT(DISTINCT ?typeLabel; separator="|") AS ?types)
       (SAMPLE(?sv0) AS ?svTitle) (SAMPLE(?en0) AS ?enTitle) WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?loc .
    bd:serviceParam wikibase:center "Point(${state.lon} ${state.lat})"^^geo:wktLiteral ;
                    wikibase:radius "30" ; wikibase:distance ?dist0 .
  }
  { ?item wdt:P585 ?d . } UNION { ?item wdt:P580 ?d . }
  OPTIONAL { ?item wdt:P31 ?t . ?t rdfs:label ?typeLabel . FILTER(LANG(?typeLabel) = "en") }
  OPTIONAL { ?sv schema:about ?item ; schema:isPartOf <https://sv.wikipedia.org/> ; schema:name ?sv0 . }
  OPTIONAL { ?en schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?en0 . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "sv,en". }
} GROUP BY ?item ?itemLabel ?itemDescription ORDER BY ?date LIMIT 300`;
  const res = await getJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, { headers: { Accept: 'application/sparql-results+json' } }, 45000);
  const seen = new Set();
  state.events = (res.results?.bindings || [])
    .filter((b) => !NOT_EVENT.test(b.types?.value || ''))
    .map((b) => ({
      label: b.itemLabel?.value, desc: b.itemDescription?.value || '',
      date: b.date?.value || null, dist: Number(b.dist?.value),
      url: b.svTitle ? wikiUrl('sv', b.svTitle.value) : b.enTitle ? wikiUrl('en', b.enTitle.value) : safeUrl(b.item?.value),
    }))
    .filter((e) => e.label && !/^Q\d+$/.test(e.label) && !seen.has(e.label) && seen.add(e.label));
}

function fmtEventDate(iso) {
  if (!iso) return '';
  const m = iso.match(/^(-?)(\d+)-(\d\d)-(\d\d)/);
  if (!m) return '';
  const y = parseInt(m[2], 10);
  return m[1] ? `${y} f.Kr.` : String(y);
}

// ---------- Uppläsning och röst ----------

const synth = window.speechSynthesis;
let speakingBtn = null;
function speak(text, btn) {
  if (!synth) return alertInline('Uppläsning stöds inte i den här webbläsaren.');
  if (synth.speaking) {
    synth.cancel();
    if (speakingBtn) speakingBtn.textContent = '🔊 Lyssna';
    if (speakingBtn === btn) { speakingBtn = null; return; }
  }
  const u = new SpeechSynthesisUtterance(text.slice(0, 4000));
  u.lang = state.cityArticle?.lang === 'en' && state.lang === 'en' ? 'en-GB' : 'sv-SE';
  const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith(u.lang.slice(0, 2)));
  if (voice) u.voice = voice;
  u.onend = () => { if (btn) btn.textContent = '🔊 Lyssna'; speakingBtn = null; };
  speakingBtn = btn;
  if (btn) btn.textContent = '⏹ Stoppa';
  synth.speak(u);
}

function setupMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('#btn-mic');
  if (!SR) { btn.style.display = 'none'; return; }
  let rec = null;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = 'sv-SE';
    rec.interimResults = false;
    btn.classList.add('mic-on');
    rec.onresult = (e) => {
      $('#ask-input').value = e.results[0][0].transcript;
      ask($('#ask-input').value);
    };
    rec.onend = () => { btn.classList.remove('mic-on'); rec = null; };
    rec.onerror = () => { btn.classList.remove('mic-on'); rec = null; };
    rec.start();
  });
}

// ---------- Frågor ----------
// Antagande: utan en betald AI-tjänst svarar appen genom att leta i texterna den redan har hämtat
// (Wikipedia, Wikidata, OSM) och genom en sökning på Wikipedia. Ett AI-svar kan kopplas in senare.

const STOP = new Set('a och att av den det de du en ett för från har hur i jag kan med man mig min när någon något om på som till var vad vem vilka vilken vilket är år the a an of in on at to is are was what who when where how why which there here this that do does did about tell me berätta finns fanns här platsen stället'.split(' '));

function keywords(q) {
  return q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
}

function intent(q) {
  const s = q.toLowerCase();
  if (/(hur många|invånare|bor det|befolkning|population|inhabitants)/.test(s)) return 'befolkning';
  if (/(var är jag|vilken (stad|ort|kommun)|vart är jag|hör (det|detta|jag) till|where am i)/.test(s)) return 'var';
  if (/(sevärd|se här|titta på|besöka|turist|attraktion|museum|sights?)/.test(s)) return 'sevardheter';
  if (/(hänt|händelse|slag |krig|historisk händelse|happened)/.test(s)) return 'handelser';
  if (/(grundad|hur gammal|äldsta|founded|när byggdes)/.test(s)) return 'grundad';
  if (/(historia|history)/.test(s)) return 'historia';
  return null;
}

function corpus() {
  const docs = [];
  const ca = state.cityArticle;
  if (ca) {
    docs.push({ src: ca.title, url: ca.url, text: ca.intro });
    for (const [h, t] of Object.entries(ca.sections)) docs.push({ src: `${ca.title} – ${h}`, url: ca.url, text: t });
  }
  for (const p of state.nearby) docs.push({ src: p.title, url: p.url, text: p.extract });
  for (const e of state.events || []) docs.push({ src: e.label, url: e.url, text: `${e.label}${e.date ? ' (' + fmtEventDate(e.date) + ')' : ''}. ${e.desc}` });
  return docs;
}

function searchLocal(q) {
  const kws = keywords(q).map((w) => w.slice(0, Math.max(4, Math.min(w.length, 6))));
  if (!kws.length) return [];
  const hits = [];
  for (const d of corpus()) {
    const sentences = d.text.replace(/\n+/g, ' ').match(/[^.!?]+[.!?]+/g) || [];
    sentences.forEach((sen, i) => {
      const words = sen.toLowerCase().split(/[^\p{L}\p{N}]+/u);
      let score = 0;
      for (const k of kws) if (words.some((w) => w.startsWith(k))) score += 1;
      if (d.src.toLowerCase().split(/\s+/).some((w) => kws.some((k) => w.startsWith(k)))) score += 0.5;
      if (score > 0) hits.push({ score, text: (sen + (sentences[i + 1] || '')).trim(), src: d.src, url: d.url });
    });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 3);
}

async function searchWikipedia(q) {
  const kw = keywords(q).join(' ');
  if (!kw) return null;
  const where = state.settlement?.name || '';
  const res = await wikiApi(state.lang, { action: 'query', list: 'search', srsearch: `${kw} ${where}`.trim(), srlimit: '1' });
  const hit = res.query?.search?.[0];
  if (!hit) return null;
  const ex = await wikiApi(state.lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '4', titles: hit.title });
  const page = ex.query?.pages?.[0];
  return page?.extract ? { title: page.title, text: page.extract, url: wikiUrl(state.lang, page.title) } : null;
}

async function ask(question) {
  question = question.trim();
  if (!question) return;
  setTopic('fraga', false);
  const box = $('#content');
  box.innerHTML = `<div class="card"><h2>${esc(question)}</h2><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>`;
  const it = intent(question);
  let html = '';
  let spoken = '';
  if (it === 'befolkning' && state.cityEntity?.population) {
    spoken = populationSentence();
    html += `<p class="answer">${esc(spoken)}</p>`;
  } else if (it === 'var') {
    spoken = belongsSentence();
    html += `<p class="answer">${esc(spoken)}</p>`;
  } else if (it === 'grundad' && state.cityEntity?.founded) {
    const f = state.cityEntity.founded;
    spoken = `${state.cityEntity.label || state.settlement?.name} grundades ${/talet$/.test(f) ? 'på ' : ''}${f}.`;
    html += `<p class="answer">${esc(spoken)}</p>`;
  } else if (it === 'sevardheter' || it === 'handelser' || it === 'historia') {
    setTopic(it);
    return;
  }
  const local = searchLocal(question);
  if (!html && local.length) {
    spoken = local.map((h) => h.text).join(' ');
    html += local.map((h) => `<p class="answer">${esc(h.text)}<br><span class="meta">Källa: <a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.src)}</a></span></p>`).join('');
  }
  let wiki = null;
  if (!spoken) try { wiki = await searchWikipedia(question); } catch (e) { /* ignorera */ }
  if (wiki && !local.some((h) => h.src === wiki.title)) {
    if (!spoken) spoken = wiki.text;
    html += `<h3>Från Wikipedia: ${esc(wiki.title)}</h3><p>${esc(wiki.text)}</p><p class="meta"><a href="${esc(wiki.url)}" target="_blank" rel="noopener">Läs mer</a></p>`;
  }
  if (!html) html = '<p>Jag hittade inget svar i källorna för den här platsen. Prova att formulera frågan med andra ord, eller välj ett ämne ovan.</p>';
  box.innerHTML = `<div class="card"><div class="row"><h2>${esc(question)}</h2>${spoken ? '<button class="speak">🔊 Lyssna</button>' : ''}</div>${html}
    <p class="muted small">Svaren hämtas ur Wikipedia, Wikidata och OpenStreetMap för platsen.</p></div>`;
  const b = box.querySelector('.speak');
  if (b) b.addEventListener('click', () => speak(spoken, b));
}

// ---------- Texter ----------

function belongsSentence() {
  const s = state.settlement;
  const a = state.place?.address || {};
  const spot = a.road || a.square || a.pedestrian || a.neighbourhood || '';
  const admin = state.admin.join(', ');
  if (s && ['stad', 'ort', 'by', 'liten by'].includes(s.type)) {
    const where = [a.suburb || a.city_district, s.name].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(' i ');
    return `Du är ${spot ? 'vid ' + spot + ', ' : ''}i ${where}. Platsen hör till ${s.name}${admin ? ' (' + admin + ')' : ''}.`;
  }
  const near = state.nearestTowns[0];
  const area = [s?.type === 'kommun' ? s.name : null, ...state.admin].filter(Boolean).join(', ');
  const base = `Du är inte inne i någon tätort${area ? ', men i ' + area : ''}.`;
  return near ? `${base} Närmaste ${near.type === 'city' ? 'stad' : 'ort'} är ${near.name}, ${fmtDist(near.dist)} bort.` : base;
}

function populationSentence() {
  const e = state.cityEntity;
  if (!e?.population) return '';
  return `I ${e.label || state.settlement?.name} bor ungefär ${fmtNum(e.population.value)} personer${e.population.year ? ' (' + e.population.year + ')' : ''}.`;
}

function firstSentences(text, n = 3) {
  const s = (text || '').replace(/\n+/g, ' ').match(/[^.!?]+[.!?]+/g) || [text || ''];
  return s.slice(0, n).join(' ').trim();
}

function funFact() {
  const pool = [];
  for (const p of state.nearby.slice(0, 15)) {
    const sens = p.extract.replace(/\n+/g, ' ').match(/[^.!?]+[.!?]+/g) || [];
    for (const s of sens.slice(1)) if (/\b(1\d{3}|20\d\d|\d+ ?(meter|m|km|år))\b/.test(s) && s.length < 260) pool.push({ s: s.trim(), p });
  }
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ---------- Rendering ----------

function setStatus(t) { $('#status').textContent = t; $('#status').hidden = !t; }
function alertInline(t) { setStatus(t); }

function card(title, bodyHtml, speakText) {
  return `<div class="card"><div class="row"><h2>${esc(title)}</h2>${speakText ? `<button class="speak" data-speak="${esc(speakText)}">🔊 Lyssna</button>` : ''}</div>${bodyHtml}</div>`;
}
const loadingCard = (title) => card(title, '<div class="skeleton"></div><div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:60%"></div>');
const paragraphs = (t, max = 8) => t.split(/\n+/).filter((p) => p.trim().length > 30).slice(0, max).map((p) => `<p>${esc(p)}</p>`).join('');
const sourceLink = (ca) => ca ? `<p class="meta small"><a href="${esc(ca.url)}" target="_blank" rel="noopener">Läs hela artikeln på Wikipedia</a></p>` : '';

function renderHeader() {
  const s = state.settlement;
  $('#place-name').textContent = s?.name || (state.lat ? 'Okänd plats' : '');
  $('#place-belongs').textContent = state.place ? belongsSentence() : '';
}

function renderOverview() {
  let html = '';
  const ca = state.cityArticle;
  if (ca) {
    const intro = firstSentences(ca.intro, 4);
    html += card(`Om ${ca.title}`, `<p>${esc(intro)}</p>${factsHtml()}${sourceLink(ca)}`, intro);
  } else if (state.loading) html += loadingCard('Om platsen');

  const here = state.nearby.find((p) => p.title !== ca?.title);
  if (here && here.dist != null && here.dist < 1.5) {
    html += card('Precis här', `<h3><a href="${esc(here.url)}" target="_blank" rel="noopener">${esc(here.title)}</a> <span class="meta">${fmtDist(here.dist)}</span></h3><p>${esc(here.extract)}</p>`, `${here.title}. ${here.extract}`);
  }
  const ff = funFact();
  if (ff) html += card('Visste du?', `<p>${esc(ff.s)}</p><p class="meta">Ur <a href="${esc(ff.p.url)}" target="_blank" rel="noopener">${esc(ff.p.title)}</a></p>`, ff.s);

  if (state.sights.length) {
    html += card('Sevärdheter i närheten', state.sights.slice(0, 4).map(sightItem).join('') + `<p><button class="chip" data-goto="sevardheter">Visa alla</button></p>`);
  }
  if (!html && !state.loading) html = card('Inget att visa än', '<p>Vi hittade ingen information om den här platsen. Prova att söka efter en plats ovan.</p>');
  return html;
}

function factsHtml() {
  const e = state.cityEntity;
  if (!e) return '';
  const f = [];
  if (e.population) f.push([fmtNum(e.population.value), `invånare${e.population.year ? ' (' + e.population.year + ')' : ''}`]);
  if (e.areaKm2) f.push([`${fmtNum(Math.round(e.areaKm2 * 10) / 10)} km²`, 'yta']);
  if (e.density) f.push([`${fmtNum(Math.round(e.density))}`, 'invånare per km²']);
  if (e.founded) f.push([e.founded, 'grundad']);
  if (e.elevation != null) f.push([`${e.elevation} m`, 'över havet']);
  return f.length ? `<div class="facts">${f.map(([b, s]) => `<div class="fact"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div>` : '';
}

function renderHistory() {
  const sec = findSection(['historia', 'historik', 'history', 'stadens historia']);
  let html = '';
  if (sec) html += card(`${state.cityArticle.title}s historia`, paragraphs(sec.text, 10) + sourceLink(state.cityArticle), sec.text);
  else if (state.loading) html += loadingCard('Historia');
  const hist = nearbyList().filter((p) => /(\b1\d{3}\b|\bf\.Kr\b|medeltid|grundades|byggdes|historisk|slag|kyrka|borg|slott|fornlämning|ruin)/i.test(p.extract)).slice(0, 8);
  if (hist.length) html += card('Historiska platser i närheten', hist.map(articleItem).join(''));
  if (!html) html = card('Historia', '<p>Ingen historiktext hittades för den här platsen. Titta under Händelser eller I närheten.</p>');
  return html;
}

function renderEvents() {
  if (state.events === null) {
    loadEvents().then(render).catch(() => { state.events = []; render(); });
    state.events = undefined;
  }
  if (!state.events) return loadingCard('Historiska händelser inom 3 mil (kan ta en halv minut)');
  if (!state.events.length) return card('Historiska händelser', '<p>Inga registrerade historiska händelser hittades inom 3 mil från dig i Wikidata.</p>');
  const items = state.events.map((e) => `<div class="item"><div>
      <h3>${e.date ? `<span class="badge">${esc(fmtEventDate(e.date))}</span>` : ''}<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.label)}</a></h3>
      <div class="meta">${esc(e.desc)}${e.desc ? ' · ' : ''}${fmtDist(e.dist)} bort</div></div></div>`).join('');
  const speakText = state.events.slice(0, 10).map((e) => `${e.date ? fmtEventDate(e.date) + ': ' : ''}${e.label}.`).join(' ');
  return card('Historiska händelser inom 3 mil', items, speakText);
}

function sightItem(s) {
  const name = s.wiki ? `<a href="${esc(s.wiki)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name);
  const map = `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=18/${s.lat}/${s.lon}`;
  return `<div class="item"><div><h3>${name}</h3><div class="meta"><span class="badge">${esc(s.kind)}</span>${fmtDist(s.dist)} · <a href="${esc(map)}" target="_blank" rel="noopener">karta</a></div>${s.desc ? `<p>${esc(s.desc)}</p>` : ''}</div></div>`;
}

function articleItem(p) {
  return `<div class="item">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy">` : ''}<div>
    <h3><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a></h3>
    <div class="meta">${p.description ? esc(p.description) + ' · ' : ''}${p.dist != null ? fmtDist(p.dist) : ''}</div>
    <p>${esc(firstSentences(p.extract, 2))}</p></div></div>`;
}

function renderSights() {
  let html = '';
  const sec = findSection(['sevärdheter', 'turism', 'byggnader', 'kultur', 'sights', 'landmarks', 'tourism', 'attractions', 'culture']);
  if (state.sights.length) html += card('Sevärdheter i närheten', state.sights.map(sightItem).join(''), state.sights.slice(0, 8).map((s) => `${s.name}, ${s.kind.toLowerCase()}, ${fmtDist(s.dist)} bort.`).join(' '));
  else if (state.loading) html += loadingCard('Sevärdheter');
  if (sec) html += card(sec.heading, paragraphs(sec.text, 6) + sourceLink(state.cityArticle), sec.text);
  if (!state.sights.length && !state.loading) {
    // Reserv när OpenStreetMap inte svarar: Wikipedia-artiklar i närheten om byggnader, museer m.m.
    const alt = nearbyList().filter((p) => /(kyrka|museum|slott|borg|ruin|mur|torn|park|monument|staty|byggnad|teater|fyr|church|castle|museum|tower|park|monument|cathedral|palace|bridge|square|torg)/i.test(`${p.title} ${p.description} ${p.extract.slice(0, 200)}`)).slice(0, 12);
    if (alt.length) html = card('Sevärdheter i närheten (från Wikipedia)', '<p class="muted small">Kartdatabasen OpenStreetMap svarade inte just nu, så listan bygger på Wikipedia.</p>' + alt.map(articleItem).join('')) + html;
  }
  if (!html) html = card('Sevärdheter', '<p>Inga sevärdheter hittades i närheten.</p>');
  return html;
}

function renderPopulation() {
  const e = state.cityEntity;
  let html = '';
  if (e?.population) {
    const hist = (e.populationHistory || []).slice(-8);
    const chart = hist.length > 2 ? `<div class="facts">${hist.map((h) => `<div class="fact"><b>${fmtNum(h.value)}</b><span>${esc(h.year)}</span></div>`).join('')}</div>` : '';
    html += card(`Befolkning i ${e.label || state.settlement?.name}`, `<p>${esc(populationSentence())}</p>${factsHtml()}${chart}`, populationSentence());
  }
  const sec = findSection(['befolkning', 'demografi', 'invånare', 'demographics', 'population']);
  if (sec) html += card(sec.heading, paragraphs(sec.text, 6) + sourceLink(state.cityArticle), sec.text);
  if (state.nearestTowns.length) {
    html += card('Orter i närheten', state.nearestTowns.slice(0, 6).map((t) => `<div class="item"><div><h3>${esc(t.name)}</h3><div class="meta">${t.type === 'city' ? 'Stad' : 'Ort'} · ${fmtDist(t.dist)}${t.population ? ' · ' + esc(fmtNum(t.population)) + ' invånare' : ''}</div></div></div>`).join(''));
  }
  if (!html) html = state.loading ? loadingCard('Befolkning') : card('Befolkning', '<p>Inga befolkningsuppgifter hittades.</p>');
  return html;
}

function nearbyList() {
  return state.nearby.filter((p) => p.title !== state.cityArticle?.title);
}

function renderNearby() {
  if (!state.nearby.length) return state.loading ? loadingCard('Wikipedia-artiklar i närheten') : card('I närheten', '<p>Inga Wikipedia-artiklar hittades inom 1 mil.</p>');
  return card('Wikipedia-artiklar i närheten', nearbyList().slice(0, 25).map(articleItem).join(''));
}

function renderAsk() {
  const ex = ['Hur många bor här?', 'Vilken kommun hör jag till?', 'Vad finns det för sevärdheter?', 'När grundades staden?', 'Vad har hänt här?'];
  return card('Fråga om platsen', `<p>Skriv eller säg en fråga nedan. Några exempel:</p>${ex.map((q) => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button> `).join('')}`);
}

function render() {
  renderHeader();
  if (state.topic === 'fraga' && $('#content').dataset.answer === '1') return;
  const views = { oversikt: renderOverview, historia: renderHistory, handelser: renderEvents, sevardheter: renderSights, befolkning: renderPopulation, narheten: renderNearby, fraga: renderAsk };
  if (!state.lat) return;
  $('#content').innerHTML = views[state.topic]();
}

function setTopic(t, doRender = true) {
  state.topic = t;
  document.querySelectorAll('.chip[data-topic]').forEach((c) => c.classList.toggle('active', c.dataset.topic === t));
  $('#content').dataset.answer = doRender ? '' : '1';
  if (doRender) render();
}

// ---------- Språk ----------

function resolveLang() {
  const pref = localStorage.getItem('lang') || 'auto';
  if (pref !== 'auto') return pref;
  return 'sv'; // Svenska först; engelska används som reserv när svenska källor saknas.
}

// ---------- Start ----------

async function locate() {
  setStatus('Hämtar din position…');
  try {
    const p = await getPosition();
    await loadPlace(p.lat, p.lon);
  } catch (e) {
    setStatus(`${e.message} Du kan söka efter en plats i stället.`);
  }
}

let lastLoaded = null;
function watchMovement() {
  if (!('geolocation' in navigator)) return;
  navigator.geolocation.watchPosition((p) => {
    const { latitude: lat, longitude: lon } = p.coords;
    if (!lastLoaded) { lastLoaded = { lat, lon }; return; }
    if (state.manual) return;
    if (distKm(lastLoaded.lat, lastLoaded.lon, lat, lon) > 1 && !state.loading) {
      lastLoaded = { lat, lon };
      loadPlace(lat, lon);
    }
  }, () => {}, { enableHighAccuracy: false, maximumAge: 120000 });
}

function init() {
  $('#lang-select').value = localStorage.getItem('lang') || 'auto';
  $('#lang-select').addEventListener('change', (e) => {
    localStorage.setItem('lang', e.target.value);
    if (state.lat) loadPlace(state.lat, state.lon);
  });
  $('#btn-locate').addEventListener('click', () => { state.manual = false; locate(); });
  $('#topics').addEventListener('click', (e) => {
    const b = e.target.closest('[data-topic]');
    if (b) setTopic(b.dataset.topic);
  });
  $('#content').addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speak]');
    if (sp) return speak(sp.dataset.speak, sp);
    const g = e.target.closest('[data-goto]');
    if (g) return setTopic(g.dataset.goto);
    const a = e.target.closest('[data-ask]');
    if (a) { $('#ask-input').value = a.dataset.ask; ask(a.dataset.ask); }
  });
  $('#ask-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('#ask-input').value); });
  $('#manual-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#manual-input').value.trim();
    if (!q) return;
    setStatus('Söker…');
    try {
      const r = await nominatim(`search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`);
      if (!r.length) return setStatus('Hittade ingen plats med det namnet.');
      state.manual = true;
      await loadPlace(Number(r[0].lat), Number(r[0].lon));
    } catch { setStatus('Sökningen misslyckades. Kontrollera nätverket.'); }
  });
  setupMic();

  // Testläge: ?lat=..&lon=.. hoppar över GPS (bra för att prova andra platser).
  const params = new URLSearchParams(location.search);
  if (params.has('lat') && params.has('lon')) {
    state.manual = true;
    loadPlace(Number(params.get('lat')), Number(params.get('lon')));
  } else {
    locate();
    watchMovement();
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

init();
