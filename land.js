// "Upplev landet": det typiska för landet du är i. Mat, dryck, traditioner, saker att göra och historia.
//
// Förslagen för ett femtiotal länder är skrivna i förväg (lands.js) och fungerar utan nät och utan nycklar.
// För övriga länder hämtas förslag från Wikidata: rätter och drycker med ursprung i landet, kulturarv, världsarv och stora händelser.
// Bilder och längre texter kommer från Wikipedia. På andra språk än svenska används Wikipedias text i stället för den svenska.
import { LANDS } from './lands.js?v=1';

export const LAND_CATS = [
  ['mat', 'food', 'Mat'], ['dryck', 'wine', 'Dryck'], ['trad', 'party', 'Traditioner'], ['gor', 'spark', 'Att göra'], ['hist', 'book', 'Historia'],
];
const WD = 'https://www.wikidata.org/w/api.php';

import { icon, iconChip, tile } from './icons.js?v=3';
import { shortList } from './lists.js?v=3';
let d; // det som lånas från app.js: state, getJSON, wikiApi, addThumbs, render, esc …
export const land = { cc: '', chosen: '', cat: 'mat' };
export function initLand(deps) { d = deps; }

const lands = new Map(); // "SE|sv" -> { items, ready, loading, error }
const hereCc = () => (d.state.place?.address?.country_code || '').toUpperCase();
export const landCode = () => land.chosen || hereCc();
export function landName(cc = landCode()) {
  try { return new Intl.DisplayNames([d.state.lang], { type: 'region' }).of(cc) || cc; } catch { return d.state.place?.address?.country || cc; }
}
// Månader som lista, eller ett intervall "MMDD-MMDD" för högtider med fast datum.
function isNow(x) {
  const now = new Date(), m = now.getMonth() + 1;
  if (typeof x.months !== 'string') return !!x.months?.includes(m);
  const [from, to] = x.months.split('-').map(Number), today = m * 100 + now.getDate();
  return today >= from && today <= to;
}

// ---------- Provat ----------
const getDone = () => { try { return JSON.parse(localStorage.getItem('land-done') || '{}'); } catch { return {}; } };
export function toggleDone(id) {
  const all = getDone();
  if (all[id]) delete all[id]; else all[id] = Date.now();
  localStorage.setItem('land-done', JSON.stringify(all));
}

// ---------- Hämtning ----------
const wd = (params) => d.getJSON(`${WD}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`);

// Språk där Wikidata-posten handlar om något annat: på spanska och portugisiska är midsommar de brasilianska junifesterna.
const OTHER_THING = { Q154502: ['es', 'pt'] };

// Namn, artiklar och bilder för förslagen, i ett par anrop. Går det inte visas förslagen ändå.
async function enrich(entry, lang) {
  const items = entry.items.filter((x) => x.q);
  for (let i = 0; i < items.length; i += 50) {
    const part = items.slice(i, i + 50);
    const wikis = [...new Set([lang, 'en'])];
    const res = await wd({ action: 'wbgetentities', ids: part.map((x) => x.q).join('|'), props: 'labels|descriptions|sitelinks', languages: d.wdLangs().join('|'), sitefilter: wikis.map((l) => `${l}wiki`).join('|') });
    for (const x of part) {
      const e = res.entities?.[x.q];
      if (!e) continue;
      const other = OTHER_THING[x.q]?.includes(lang);
      const own = other ? '' : e.sitelinks?.[`${lang}wiki`]?.title, en = e.sitelinks?.enwiki?.title;
      x.wiki = own ? d.wikiUrl(lang, own) : en ? d.wikiUrl('en', en) : '';
      x.enWiki = en ? d.wikiUrl('en', en) : '';
      x.foreign = !own;
      const label = other ? '' : d.wdText(e.labels);
      if (!x.written || lang !== 'sv') {
        if (label) x.name = x.label = d.capFirst(label);
        const desc = (other ? e.descriptions?.en?.value : d.wdText(e.descriptions)) || '';
        x.desc = d.capFirst(desc);
        x.descForeign = lang !== 'en' && !!desc && desc === e.descriptions?.en?.value;
      }
    }
  }
  entry.items = entry.items.filter((x) => x.name);
  entry.named = true;
  d.render();
  if (lang !== 'sv' || !entry.written) await readTexts(entry.items, lang).catch(() => {});
  // Det som bara finns på engelska översätts om man har en Google-nyckel, annars märks det.
  const en = lang === 'en' ? [] : entry.items.filter((x) => x.descForeign);
  if (en.length && d.hasKey()) {
    try { const tr = await d.translate(en.map((x) => x.desc), 'en', lang); en.forEach((x, i) => { x.desc = d.capFirst(tr[i]); x.descForeign = false; x.translated = true; }); } catch { /* visa på engelska */ }
  }
  await d.addThumbs(entry.items).catch(() => {});
  // Saknar artikeln på ditt språk en bild lånas den från den engelska.
  const rest = entry.items.filter((x) => !x.thumb && x.enWiki && x.enWiki !== x.wiki).map((x) => ({ x, wiki: x.enWiki }));
  if (rest.length) { await d.addThumbs(rest).catch(() => {}); for (const r of rest) if (r.thumb) r.x.thumb = r.thumb; }
}
// Första meningarna ur Wikipedia, på ditt språk om artikeln finns där.
async function readTexts(items, lang) {
  const list = items.filter((x) => x.wiki && !x.foreign);
  for (let i = 0; i < list.length; i += 20) {
    const part = list.slice(i, i + 20).map((x) => [x, decodeURIComponent(x.wiki.split('/wiki/')[1]).replace(/_/g, ' ')]);
    const res = await d.wikiApi(lang, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '2', exlimit: '20', titles: part.map(([, t]) => t).join('|') });
    const by = new Map((res.query?.pages || []).map((p) => [p.title, p.extract]));
    for (const [x, t] of part) { const e = d.cleanIntro(by.get(t) || ''); if (e) { x.desc = e; x.descForeign = false; } }
  }
}

// Länder utan färdiga förslag: Wikidata, mest kända först.
const FOOD = ['Q746549', 'Q2095', 'Q1778821', 'Q19861951', 'Q13360264', 'Q182940', 'Q41415', 'Q10943', 'Q7802', 'Q9053464'];
const DRINK = ['Q40050', 'Q154', 'Q44', 'Q282', 'Q56139', 'Q147538', 'Q2647467', 'Q3246609', 'Q1998962'];
const EVENT = ['Q178561', 'Q198', 'Q10931', 'Q124734', 'Q21994376', 'Q1006311', 'Q8016240', 'Q3199915', 'Q131569', 'Q45382'];
async function fromWikidata(cc) {
  const c = (await wd({ action: 'query', list: 'search', srsearch: `haswbstatement:P297=${cc}`, srlimit: '1' })).query?.search?.[0]?.title;
  if (!c) return [];
  const or = (p, ids) => 'haswbstatement:' + ids.map((q) => `${p}=${q}`).join('|');
  const find = async (cat, q, max) => {
    const res = await wd({ action: 'query', generator: 'search', gsrsearch: q, gsrlimit: '50', prop: 'pageprops', ppprop: 'wb-sitelinks' });
    return Object.values(res.query?.pages || {}).map((p) => ({ id: `${cc}:${p.title}`, q: p.title, cat, n: Number(p.pageprops?.['wb-sitelinks'] || 0) }))
      .filter((x) => x.n >= 2).sort((a, b) => b.n - a.n).slice(0, max);
  };
  const lists = await Promise.all([
    find('mat', `haswbstatement:P495=${c} ${or('P31', FOOD)}`, 10),
    find('dryck', `haswbstatement:P495=${c} ${or('P31', DRINK)}`, 8),
    find('trad', `haswbstatement:P3259 haswbstatement:P17=${c}|P495=${c}`, 10),
    find('gor', `haswbstatement:P1435=Q9259 haswbstatement:P17=${c}`, 10),
    find('hist', `haswbstatement:P17=${c} ${or('P31', EVENT)}`, 10),
  ].map((p) => p.catch(() => null)));
  if (lists.every((l) => l === null)) throw new Error('Wikidata svarar inte');
  const seen = new Set();
  return lists.flat().filter((x) => x && !seen.has(x.q) && seen.add(x.q));
}

const CAT = { m: 'mat', d: 'dryck', t: 'trad', g: 'gor', h: 'hist' };
function entryFor(cc) {
  const key = `${cc}|${d.state.lang}`;
  if (!lands.has(key)) {
    // Utan Wikidata-id finns texten bara på svenska. Rätter och drycker heter ändå sitt eget namn, så de får vara med.
    const sv = d.state.lang === 'sv';
    const rows = LANDS[cc]?.filter((r) => sv || r[1] || 'md'.includes(r[0]));
    lands.set(key, {
      written: !!rows, named: !!rows && d.state.lang === 'sv', started: false, loading: false, error: '',
      items: (rows || []).map(([k, q, name, text, find, months, alcohol]) => ({ id: `${cc}:${name}`, cat: CAT[k], q, name, label: name, desc: sv ? text : '', written: true, find, months, alcohol: !!alcohol })),
    });
  }
  return lands.get(key);
}
async function load(cc) {
  const e = entryFor(cc), lang = d.state.lang;
  if (e.started) return e.promise;
  e.started = true; e.loading = !e.written; e.error = '';
  e.promise = (async () => {
    try {
      if (!e.written) e.items = await fromWikidata(cc);
      await enrich(e, lang);
    } catch {
      if (!e.items.some((x) => x.name)) { e.items = []; e.error = 'Jag kunde inte hämta förslag just nu.'; }
      e.started = false;
      e.retryAt = Date.now() + 30000;
    }
    e.loading = false;
    d.render();
  })();
  return e.promise;
}
const ensure = (cc) => { const e = entryFor(cc); if (!e.started && !(e.retryAt > Date.now())) load(cc); return e; };
export const retryLand = () => { entryFor(landCode()).retryAt = 0; };

// Det som hör till årstiden först, annars i den ordning de är skrivna.
const listFor = (e, cat) => e.items.filter((x) => x.cat === cat && x.name).sort((a, b) => isNow(b) - isNow(a));

// ---------- Vyer ----------
function findUrl(x) {
  const away = landCode() !== hereCc();
  const base = x.find || x.name;
  // Google Maps letar runt telefonen. Tittar man på ett annat land eller en annan plats måste det stå i sökningen.
  const where = away ? landName() : d.state.manual && !isPlace(x) ? d.state.settlement?.name || '' : '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([base, where].filter(Boolean).join(' '))}`;
}
const isPlace = (x) => x.cat === 'hist' || (x.cat === 'gor' && !x.written);
function itemHtml(x, done) {
  const { esc } = d;
  const canFind = x.find || x.cat === 'mat' || x.cat === 'dryck' || (x.cat === 'gor' && !x.written);
  const near = !isPlace(x) && landCode() === hereCc();
  const tags = [isNow(x) ? '<span class="badge now">Just nu</span>' : '', done[x.id] ? '<span class="badge">✓ Provat</span>' : '', x.alcohol ? '<span class="meta">Alkohol</span>' : ''].join('');
  const foreign = x.descForeign && d.state.lang !== 'en' ? '<span class="meta">Texten finns bara på engelska</span>' : x.translated ? '<span class="meta">Översatt från engelska</span>' : '';
  return `<div class="item has-more land-item">${x.thumb ? `<img src="${esc(x.thumb)}" alt="" loading="lazy">` : tile(LAND_CATS.find(([k]) => k === x.cat)[1])}<div class="item-main"><h3>${esc(x.name)}</h3>${tags || foreign ? `<div class="meta">${tags}${foreign}</div>` : ''}
    ${x.desc ? `<p class="${x.written && d.state.lang === 'sv' ? 'no-i18n' : ''}">${esc(x.desc)}</p>` : ''}<div class="more-box" hidden></div></div>
    <div class="item-actions">${d.moreBtn(x)}${canFind ? `<a class="go" href="${esc(findUrl(x))}" target="_blank" rel="noopener">${near ? 'Hitta nära mig' : 'Visa på kartan'}</a>` : ''}<button type="button" class="chip ${done[x.id] ? 'on' : ''}" data-land="done" data-id="${esc(x.id)}" aria-pressed="${!!done[x.id]}">${done[x.id] ? '✓ Provat' : 'Har provat'}</button></div></div>`;
}

// Kortet på startsidan: tre förslag och en knapp vidare.
export function landCard() {
  const cc = hereCc();
  if (!cc) return '';
  // På andra språk hämtas namnen från Wikidata först. Länder utan färdiga förslag hämtas när man öppnar sidan.
  const e = LANDS[cc] && d.state.lang !== 'sv' ? ensure(cc) : entryFor(cc);
  const picks = e.named ? teaser(e) : [];
  return `<div class="card land-card"><p class="eyebrow">Typiskt för landet</p><h2>Upplev <span>${d.esc(landName(cc))}</span></h2>
    <p class="meta">Mat, dryck, traditioner och historia som hör landet till.</p>
    ${picks.length ? `<ul class="land-picks">${picks.map((x) => `<li>${icon(LAND_CATS.find(([k]) => k === x.cat)[1])}<b>${d.esc(x.name)}</b>${isNow(x) ? ' <span class="badge now">Just nu</span>' : ''}</li>`).join('')}</ul>` : ''}
    <button type="button" class="primary" data-land="open">Visa förslagen</button></div>`;
}
function teaser(e) {
  const done = getDone(), out = [];
  for (const cat of ['mat', 'trad', 'gor']) { const x = listFor(e, cat).find((y) => !done[y.id]); if (x) out.push(x); }
  return out;
}

export function renderLand() {
  const { esc } = d, cc = landCode();
  const codes = [...new Set([hereCc(), land.chosen, ...Object.keys(LANDS)].filter(Boolean))].map((c) => [c, landName(c)]).sort((a, b) => a[1].localeCompare(b[1], d.state.lang));
  const pick = `<label class="land-pick"><span class="meta">Land</span><select id="land-select" aria-label="Välj land">${cc ? '' : '<option value="">Välj land</option>'}${codes.map(([c, n]) => `<option value="${esc(c)}" ${c === cc ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const back = '<button type="button" class="link land-back" data-view="har">‹ Tillbaka</button>';
  if (!cc) return `${back}<div class="view-head"><div><p class="eyebrow">Typiskt för landet</p><h1>Välj ett land</h1></div></div>${pick}`;
  const e = ensure(cc), done = getDone(), waiting = !e.named && e.started;
  const list = waiting ? [] : listFor(e, land.cat);
  const n = e.items.filter((x) => done[x.id]).length;
  let html = `${back}<div class="view-head"><div><p class="eyebrow">Typiskt för landet</p><h1>${esc(landName(cc))}</h1></div>${list.length ? d.listenBtn(landNarration(land.cat), 'Läs upp') : ''}</div>${pick}
    <div class="segmented land-cats ic-tabs" role="tablist">${LAND_CATS.map(([k, ic, l]) => `<button role="tab" aria-selected="${land.cat === k}" aria-checked="${land.cat === k}" data-land="cat" data-cat="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
  if (e.items.length && !waiting) html += `<div class="land-progress"><div class="land-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${e.items.length}" aria-valuenow="${n}"><i style="width:${Math.round((n / e.items.length) * 100)}%"></i></div><span class="meta">${n} av ${e.items.length} provade</span></div>`;
  if (list.length) {
    const alc = land.cat === 'dryck' ? '<p class="meta">Kör du? Spara smakprovet till kvällen. Den som kör dricker inte.</p>' : '';
    html += d.card('', alc + shortList(`land-${land.cat}`, list.map((x) => itemHtml(x, done))));
    if (cc === hereCc() && land.cat === 'mat') html += d.card('Åk på en mattur', '<p>Gårdsbutiker, saluhallar och ysterier i närheten, som en färdig runda.</p><button type="button" class="primary small" data-land="tour" data-theme="lokalmat">Gör en temaresa</button>');
    if (cc === hereCc() && land.cat === 'dryck') html += d.card('Åk på provning', '<p>Välj vad ni vill prova, så gör appen en runda till ställen i närheten.</p><div class="trip-buttons">' + iconChip('beer', 'Ölprovning', false, 'data-land="tour" data-theme="ol"') + '' + iconChip('wine', 'Vin', false, 'data-land="tour" data-theme="vin"') + '' + iconChip('bottle', 'Destillerier', false, 'data-land="tour" data-theme="sprit"') + '</div>');
  } else if (e.loading || waiting) html += d.skeleton('Letar efter det typiska…');
  else if (e.error) html += d.card('', `<p>${esc(e.error)}</p><button type="button" class="link" data-land="retry">Försök igen</button>`);
  else html += d.card('', '<p>Jag hittade inget här än. Prova en annan kategori.</p>');
  html += `<p class="meta land-src">${e.written && d.state.lang === 'sv' ? 'Korta texter av Storiway. Bilder och Hör mer från Wikipedia.' : 'Texter och bilder från Wikipedia och Wikidata.'}</p>`;
  return html;
}

// ---------- Uppläsning ----------
const firstTwo = (t) => (t.match(/[^.!?]+[.!?]+(\s|$)/g) || [t]).slice(0, 2).join('').trim();
export function landNarration(cat) {
  const e = entryFor(landCode());
  const list = cat ? listFor(e, cat).slice(0, 4) : teaser(e);
  if (!list.length) return 'Jag har inga förslag för det här landet än.';
  return `Typiskt för ${landName()}: ${list.map((x) => `${x.name}. ${x.descForeign && d.state.lang !== 'en' ? '' : firstTwo(x.desc || '')}`.trim()).join(' ')}`;
}
// Från rösten: "vad är typiskt svenskt?", "vad ska man äta här?". Svarar för landet man är i.
export async function speakableLand(text = '') {
  land.chosen = '';
  const cc = hereCc();
  if (!cc) return 'Jag vet inte vilket land du är i än.';
  const e = ensure(cc);
  if (!e.written || d.state.lang !== 'sv') await Promise.race([e.promise, new Promise((r) => setTimeout(r, 12000))]);
  const cat = /(dricka|dryck|snaps|drink|trink)/i.test(text) ? 'dryck' : /(mat|rätt|äta|food|eat|dish|essen)/i.test(text) ? 'mat' : /(tradition|högtid|fira)/i.test(text) ? 'trad' : /(histor|geschicht)/i.test(text) ? 'hist' : '';
  return landNarration(cat);
}
export const LAND_RE = /(typisk|nationalrätt|traditionell|tradition(er|s)?\b|(svensk|norsk|dansk|finsk|tysk|fransk|italiensk|spansk|lokal)[a-zå-ö]* (mat|rätt|dryck|upplevelse)|national dish|typical|traditional|typisch)/i;
