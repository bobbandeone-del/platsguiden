// Två sorters sidor som måste byggas på servern, så att bild och namn syns när länken delas i ett meddelande:
//   /t/{tur}      delningslänk för en tur     /t/{tur}.jpg      turens bild
//   /k/{kreatör}  kreatörens sida             /k/{kreatör}.jpg  kreatörens bild
//   /land         vilket land anropet kommer från, till den inloggades konto (cloud.js i appen). Inget sparas här.
// Allt annat är vanliga filer. Läser Firestore utan inloggning, alltså bara det som reglerna gör öppet för alla.
import { CONFIG, APP } from './config.js';
import { texts, pick } from './delad-texter.js';
import { priceOf } from './priser.js';
import sv from './lang/sv.js';
import en from './lang/en.js';
import de from './lang/de.js';
import es from './lang/es.js';
import fr from './lang/fr.js';
import pt from './lang/pt.js';
import pl from './lang/pl.js';
import zh from './lang/zh.js';
import hi from './lang/hi.js';
import ar from './lang/ar.js';

const SITE = { sv, en, de, es, fr, pt, pl, zh, hi, ar };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const HEAD = {
  'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const CACHE = 300; // sekunder

// ---------- Firestore ----------

const value = (v) => {
  const [k, x] = Object.entries(v)[0];
  return k === 'integerValue' ? Number(x) : k === 'arrayValue' ? (x.values || []).map(value) : k === 'mapValue' ? fields(x) : k === 'nullValue' ? null : x;
};
const fields = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, value(v)]));
const root = (env) => `${env.FIRESTORE || 'https://firestore.googleapis.com'}/v1/projects/${CONFIG.projectId}/databases/(default)/documents`;
async function read(env, ...path) {
  const r = await fetch(`${root(env)}/${path.map(encodeURIComponent).join('/')}`);
  if (r.status === 404 || r.status === 403) return null; // finns inte, eller är inte öppen
  if (!r.ok) throw new Error(`Firestore ${r.status}`);
  return fields(await r.json());
}
async function toursBy(env, owner) {
  const is = (f, v) => ({ fieldFilter: { field: { fieldPath: f }, op: 'EQUAL', value: { stringValue: v } } });
  const r = await fetch(`${root(env)}:runQuery`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'market' }], where: { compositeFilter: { op: 'AND', filters: [is('owner', owner), is('status', 'live')] } }, limit: 100 } }) });
  if (!r.ok) throw new Error(`Firestore ${r.status}`);
  return (await r.json()).filter((x) => x.document).map((x) => ({ ...fields(x.document), id: x.document.name.split('/').pop() })).sort((a, b) => b.updatedAt - a.updatedAt);
}
// Den granskade turen om den finns, annars skaparens delade version.
async function getTour(env, id) {
  const m = await read(env, 'market', id);
  if (m?.status === 'live') return { ...m, id, col: 'market' };
  const t = await read(env, 'tours', id);
  if (!t) return null;
  const steps = t.steps || [];
  return { ...t, id, col: 'tours', stops: steps.length, mins: 0, cover: steps.find((s) => s.img)?.id || '', free: steps.filter((s) => s.free).length };
}

// Turens namn på besökarens språk, om det finns: gratisturernas namn i lang/, andras i kortets tr (tour-lang.js i appen).
// Beskrivningen följer med bara när den också finns översatt, så att sidan aldrig blandar språk.
function local(x, lang) {
  if (x.lang === lang) return x;
  const own = x.owner === 'startturer' && SITE[lang]?.tours[x.id];
  if (own) return { ...x, title: own[0], city: own[1], desc: '' };
  return x.tr?.[lang] ? { ...x, title: x.tr[lang], desc: '' } : x;
}
async function localTour(env, x, lang) {
  const y = local(x, lang);
  if (y === x || x.owner === 'startturer' || x.price) return y;
  const c = await read(env, 'market', x.id, 'content', lang).catch(() => null);
  return { ...y, desc: c?.desc || '' };
}

// ---------- Sidorna ----------

function page({ lang, t, title, desc, path, image, big, index = true, body, status = 200 }) {
  const full = title.includes('Storiway') ? title : `${title} | Storiway`;
  const img = image || 'https://storiway.com/img/dela.png';
  return new Response(`<!DOCTYPE html>
<html lang="${lang}"${lang === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#08323d">
${index ? `<link rel="canonical" href="https://storiway.com${path}">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="/img/storiway.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/storiway-apple-180.png">
<meta property="og:site_name" content="Storiway">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:url" content="https://storiway.com${path}">
<meta name="twitter:card" content="${big || !image ? 'summary_large_image' : 'summary'}">
<link rel="stylesheet" href="/delad.css">
</head>
<body>
<header><a href="/"><img src="/img/storiway.svg" alt="" width="36" height="36">Storiway</a></header>
<main>${body}</main>
<footer><a href="/">storiway.com</a><a href="${APP}integritet.html">${{ sv: 'Integritet' }[lang] || 'Privacy'}</a><a href="${APP}?synpunkt">${t('report')}</a></footer>
</body>
</html>`, { status, headers: { ...HEAD, 'content-language': lang, 'cache-control': status === 503 ? 'no-store' : `public, max-age=${CACHE}` } });
}
const missing = (lang, t) => page({ lang, t, title: t('noH'), desc: t('noP'), path: '/', index: false, status: 404, body: `<div class="none"><h1>${t('noH')}</h1><p>${t('noP')}</p><a class="btn" href="/">storiway.com</a></div>` });

const facts = (x, t, lang) => [x.city, t('stops', x.stops), x.mins ? t('min', x.mins) : '', x.free && x.free === x.stops ? '' : t(x.mode === 'drive' ? 'drive' : 'walk'), x.price ? priceOf(x.price, lang) : t('free'),
  x.ratingCount ? `★ ${(x.ratingSum / x.ratingCount).toFixed(1)} (${x.ratingCount})` : ''].filter(Boolean);
const hasImg = (x) => !!(x.cover || x.thumb);
const short = (s, n) => { const a = String(s || '').replace(/\s+/g, ' ').trim(); return a.length > n ? `${a.slice(0, n - 1).replace(/\s\S*$/, '')}…` : a; };

// sure = namnet om kontot är verifierat (verified/{uid}). Annars är namnet skaparens eget påhitt, och visas inte på en ogranskad tur.
const mark = (sure, t) => (sure ? ` <span class="sure">✓ ${t('ver')}</span>` : '');
function tourPage(x, sure, lang, t) {
  const raw = x.col === 'tours', by = sure || x.ownerName || 'Storiway';
  return page({ lang, t, title: x.title, desc: `${facts(x, t, lang).join(', ')}. ${short(x.desc, 140)}`.trim(), path: `/t/${x.id}`, index: !raw, big: !!x.cover,
    image: hasImg(x) ? `https://storiway.com/t/${x.id}.jpg?v=${x.updatedAt || 0}` : '',
    body: `<article class="tour${hasImg(x) ? '' : ' plain'}">
  ${hasImg(x) ? `<img class="cover" src="/t/${x.id}.jpg?v=${x.updatedAt || 0}" alt="">` : ''}
  <div><h1 dir="auto">${esc(x.title)}</h1>
  ${raw && !sure ? '' : `<p class="by">${t('by')} ${raw ? `<b>${esc(by)}</b>` : `<a href="/k/${encodeURIComponent(x.owner)}">${esc(by)}</a>`}${mark(sure, t)}</p>`}
  ${sure ? `<p class="small">${esc(t('verP', sure))}</p>` : ''}${!raw && x.about && x.about !== sure ? `<p class="small">${esc(t('about', x.about))}</p>` : ''}
  <p class="facts">${facts(x, t, lang).map((f) => `<span>${esc(f)}</span>`).join('')}</p>
  <a class="btn" href="${APP}?tur=${x.id}">${t('open')}</a>
  <p class="small">${t('easy')}</p>
  ${raw ? `<p class="raw">${t('raw')}</p>` : ''}
  ${x.desc ? `<p class="desc" dir="auto">${esc(x.desc)}</p>` : ''}</div></article>` });
}
function creatorPage(uid, who, list, sure, lang, t) {
  const name = sure || list[0].ownerName || 'Storiway', me = who || {}, id = encodeURIComponent(uid);
  const pic = me.img ? `/k/${id}.jpg?v=${me.at || 0}` : '';
  const link = /^https:\/\/[^\s"<>]+$/.test(me.link || '') && URL.canParse(me.link) ? me.link : '';
  return page({ lang, t, title: name, desc: short(me.bio, 180) || list.slice(0, 3).map((x) => x.title).join(', '), path: `/k/${id}`,
    image: pic ? `https://storiway.com${pic}` : hasImg(list[0]) ? `https://storiway.com/t/${list[0].id}.jpg` : '',
    body: `<section class="who">${pic ? `<img src="${pic}" alt="" width="180" height="180">` : ''}<div><h1 dir="auto">${esc(name)}</h1>${sure ? `<p class="by">${mark(sure, t)}</p><p class="small">${esc(t('verP', sure))}</p>` : ''}
  ${me.bio ? `<p class="desc" dir="auto">${esc(me.bio)}</p>` : ''}${link ? `<p><a class="out" href="${esc(link)}" rel="nofollow ugc noopener">${esc(new URL(link).hostname.replace(/^www\./, ''))}</a></p>` : ''}</div></section>
  <h2>${t('tours')}</h2><ul class="list">${list.map((x) => `<li><a href="/t/${x.id}">${hasImg(x) ? `<img src="/t/${x.id}.jpg?v=${x.updatedAt || 0}" alt="" loading="lazy">` : '<i></i>'}<span><b dir="auto">${esc(x.title)}</b><small>${esc(facts(x, t, lang).join(', '))}</small></span></a></li>`).join('')}</ul>` });
}

function picture(data) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data || '');
  if (!m) return null;
  return new Response(Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), { headers: { 'content-type': `image/${m[1]}`, 'x-content-type-options': 'nosniff', 'cache-control': `public, max-age=${CACHE}` } });
}
async function tourImage(env, id) {
  const x = await getTour(env, id);
  if (!x) return null;
  const big = x.cover ? await read(env, x.col, id, 'media', `${x.cover}_img`) : null;
  return picture(big?.data) || picture(x.thumb);
}

async function build(env, kind, id, jpg, lang) {
  const t = texts(lang);
  if (jpg) return (kind === 't' ? await tourImage(env, id) : picture((await read(env, 'creators', id))?.img)) || new Response('', { status: 404, headers: { 'cache-control': `public, max-age=${CACHE}` } });
  const sureName = async (uid) => (uid ? (await read(env, 'verified', uid))?.name || '' : '');
  if (kind === 't') { const x = await getTour(env, id); return x ? tourPage(await localTour(env, x, lang), await sureName(x.owner), lang, t) : missing(lang, t); }
  const [list, who, sure] = await Promise.all([toursBy(env, id), read(env, 'creators', id), sureName(id)]);
  return list.length ? creatorPage(id, who, list.map((x) => local(x, lang)), sure, lang, t) : missing(lang, t);
}

// Cloudflare vet landet utifrån IP-adressen. Bara appen får svaret i webbläsaren. XX och T1 betyder okänt.
const APP_ORIGIN = new URL(APP).origin;
function land(req) {
  const c = req.cf?.country;
  return Response.json({ land: /^[A-Z]{2}$/.test(c || '') && c !== 'XX' ? c : '' }, { headers: { 'access-control-allow-origin': APP_ORIGIN, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/land') return land(req);
    const m = /^\/([tk])\/([A-Za-z0-9]{6,128})(\.jpg)?\/?$/.exec(url.pathname);
    if (!m || !['GET', 'HEAD'].includes(req.method)) return env.ASSETS.fetch(req);
    const lang = pick((req.headers.get('accept-language') || '').split(','));
    // Språket ingår i nyckeln, men inte resten av adressen, så att ingen kan tömma Firestore-kvoten med påhittade parametrar.
    const key = new Request(`https://storiway.com/${m[1]}/${m[2]}${m[3] || ''}?l=${m[3] ? '' : lang}`);
    const hit = await caches.default.match(key);
    if (hit) return hit;
    try {
      const res = await build(env, m[1], m[2], !!m[3], lang);
      ctx.waitUntil(caches.default.put(key, res.clone()));
      return res;
    } catch (e) {
      console.error(e);
      const t = texts(lang);
      return page({ lang, t, title: t('offH'), desc: t('offP'), path: '/', index: false, status: 503, body: `<div class="none"><h1>${t('offH')}</h1><p>${t('offP')}</p>${m[1] === 't' ? `<a class="btn" href="${APP}?tur=${m[2]}">${t('open')}</a>` : ''}</div>` });
    }
  },
};
