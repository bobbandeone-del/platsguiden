// Turernas språk. En tur visas på det språk man har valt om det finns en översättning, annars på skaparens språk.
//   Gratisturerna (firebase/startturer): färdiga texter i innehall/turer-<språk>.js.
//   Andras turer: översatta av en granskare. Språken och titlarna ligger på kortet (tr), resten i market/{id}/content/{språk}.
// Fel svar ska aldrig bero på språket: textfrågor godtar både det översatta svaret och originalets.

import * as store from './tours-cloud.js?v=14';

let x = null, changed = () => {};
export function initTourLang(ctx, redraw) { x = ctx; changed = redraw; if (x.state.lang !== 'sv') pack(x.state.lang); }

export const START = 'startturer'; // ägaren till gratisturerna
// Storiways eget bibliotek (betalda och gratis). Texterna är skrivna av oss på varje språk som finns, inte maskinöversatta.
// txt på kortet = { språk: { desc, country, head } }, så att beskrivningen syns även innan turen är köpt.
export const HOUSE = 'storiway';
export const byUs = (t) => t.owner === START || t.owner === HOUSE;
const packs = {}; // språk => { id: översättning }, null medan den hämtas
const failed = new Set(); // det som inte gick att hämta. Då visas originalet, med dess språk utskrivet, medan nya försök görs
const texts = new Map(); // `${id}:${updatedAt}:${språk}` => översättning, null medan den hämtas
const pick = { list: '', id: '', lang: '' }; // valt i listan, och på en viss tur

const known = (l) => !!l && Object.hasOwn(x.langs, l);
export const nameOf = (l) => x.langs[l]?.ui || l;
export const aiName = (l) => x.langs[l]?.ai || x.esc(l);

// Språken som en tur går att få på, originalet först.
export function langsOf(t) {
  if (t.src !== 'market') return [t.lang];
  const l = t.owner === START ? Object.keys(x.langs) : Object.keys(t.tr || {}).filter(known);
  return [t.lang, ...l.filter((k) => k !== t.lang)];
}
export const listLang = () => pick.list;
export function setListLang(l) { pick.list = known(l) ? l : ''; pick.id = ''; }
export function setTourLang(id, l) { pick.id = id; pick.lang = known(l) ? l : ''; }
export const pickedLang = (t) => t.to || (pick.id === t.id ? pick.lang : langsOf(t).includes(pick.list) ? pick.list : '');
// Biblioteket finns på engelska även när det inte finns på appens språk, och det läser fler än svenska.
const wanted = (t) => { const l = pickedLang(t) || x.state.lang; return t.owner === HOUSE && !langsOf(t).includes(l) && t.tr?.en ? 'en' : l; };

function unpack(list) {
  return Object.fromEntries(Object.entries(list).map(([id, [title, desc, city, country, steps]]) => [id, { title, desc, city, country,
    steps: Object.fromEntries(steps.map(([name, story, q, hint, a], i) => [`s${i + 1}`, { name, story, q, hint, options: Array.isArray(a) ? a : [], answer: typeof a === 'string' ? a : '' }])) }]));
}
function pack(l) {
  if (!(l in packs)) {
    packs[l] = null;
    import(`./innehall/turer-${l}.js?v=5`).then((m) => { packs[l] = unpack(m.default); changed(); }, () => { failed.add(l); changed(); setTimeout(() => { delete packs[l]; }, 15000); });
  }
  return packs[l];
}
const str = (v, n) => String(v ?? '').slice(0, n);
const list = (l, n) => (Array.isArray(l) ? l : []).slice(0, 40).map((o) => str(o, n));
function cleanText(d) {
  return { title: str(d.title, 200), desc: str(d.desc, 4000), steps: Object.fromEntries((Array.isArray(d.steps) ? d.steps : []).map((s) => [s?.id, { name: str(s?.name, 200), story: str(s?.story, 9000), q: str(s?.q, 800), hint: str(s?.hint, 400), answer: str(s?.answer, 400), options: (Array.isArray(s?.options) ? s.options : []).slice(0, 6).map((o) => str(o, 240)), extra: list(s?.extra, 2000) }])), head: list(d.head, 600) };
}
const keyOf = (t, l) => `${t.id}:${t.updatedAt || 0}:${l}`;
function saved(t, l) {
  const key = keyOf(t, l);
  if (!texts.has(key)) {
    texts.set(key, null);
    store.marketText(t.id, l).then((d) => { if (d) texts.set(key, cleanText(d)); else failed.add(key); changed(); }).catch(() => { failed.add(key); changed(); setTimeout(() => texts.delete(key), 15000); });
  }
  return texts.get(key);
}
// Det som har hämtats följer med i telefonen när man går turen, så att den fungerar utan nät.
export function keepText(t) {
  const l = wanted(t);
  if (t.src !== 'market' || l === t.lang) return null;
  if (t.kept?.lang === l && t.kept.text) return t.kept;
  if (t.owner === START) { const text = pack(l)?.[t.id]; return text ? { lang: l, text } : null; }
  return t.tr?.[l] ? { lang: l, text: saved(t, l) } : null;
}

function textOf(t, l) {
  if (t.src !== 'market' || l === t.lang) return null;
  if (t.owner === START) return pack(l)?.[t.id] || (t.kept?.lang === l && t.kept.text) || null;
  if (!Object.hasOwn(t.tr || {}, l)) return null;
  if (t.kept?.lang === l && t.kept.text) return t.kept.text;
  // I listan räcker titeln, som redan finns på kortet.
  return t.steps ? saved(t, l) : { title: t.tr[l], ...t.txt?.[l] };
}
// Föremålens texter och rollernas ledtrådar i ett steg, alltid i samma ordning. Och rollerna och det hemliga uppdraget i turen.
const cluesOf = (s) => Object.keys(s.clues || {}).sort();
const extraOf = (s) => [...(s.ar?.items || []).map((a) => a.text || ''), ...cluesOf(s).map((k) => s.clues[k])];
const headOf = (t) => [...(t.roles || []).flatMap((a) => [a.name, a.desc || '']), t.mole || ''];
function locStep(s, r) {
  if (!r) return s;
  const c = s.ch, e = r.extra || [], n = s.ar?.items.length || 0;
  return { ...s, ...(s.ar && { ar: { ...s.ar, items: s.ar.items.map((a, i) => ({ ...a, text: e[i] || a.text })) } }),
    ...(s.clues && { clues: Object.fromEntries(cluesOf(s).map((k, i) => [k, e[n + i] || s.clues[k]])) }), name: r.name || s.name, story: r.story || s.story,
    ch: c && { ...c, q: r.q || c.q, hint: c.hint && (r.hint || c.hint), options: (c.options || []).map((o, i) => o && (r.options[i] || o)), answer: r.answer || c.answer } };
}
// Översättningen är på väg. Då ska originalet inte hinna synas.
const coming = (t, l) => t.src === 'market' && l !== t.lang && (t.owner === START
  ? known(l) && packs[l] === null && !failed.has(l)
  : !!t.steps && texts.get(keyOf(t, l)) === null && !failed.has(keyOf(t, l)));
// Finns turen på appens språk? Då är det ett val, eller ett nätfel, om den visas på ett annat.
export const hasLang = (t, l) => t.lang === l || langsOf(t).includes(l);
// Turen på det valda språket. Titel, beskrivning, språk och märkning kommer alltid ur samma objekt:
//   lang = språket som texten är på, from = originalets språk (bara när texten är översatt), waiting = översättningen hämtas.
export function loc(t) {
  if (!t) return t;
  const l = wanted(t), r = textOf(t, l);
  if (!r || t.from) return coming(t, l) ? { ...t, waiting: true } : t;
  // Kortet i listan har bara en översatt titel. Beskrivningen visas när den också är hämtad.
  return { ...t, title: r.title || t.title, desc: 'desc' in r ? r.desc || t.desc : '', city: r.city || t.city, country: r.country || t.country, lang: l, from: t.lang,
    ...(t.roles?.length && r.head?.length ? { roles: t.roles.map((a, i) => ({ ...a, name: r.head[2 * i] || a.name, desc: r.head[2 * i + 1] || a.desc })), mole: t.mole && (r.head[2 * t.roles.length] || t.mole) } : {}),
    ...(t.steps ? { steps: t.steps.map((s) => locStep(s, r.steps?.[s.id])) } : {}) };
}

// ---------- Granskaren översätter en publicerad tur ----------

// Stoppens namn är oftast egennamn (Stortorget, Sånga kyrka). De står kvar som skaparen skrev dem, även inne i texterna.
export const tourNames = (t) => [t.city, ...(t.steps || []).map((s) => s.name)];
const partsOf = (s) => [s.story, s.ch?.q || '', s.ch?.hint || '', s.ch?.type === 'text' ? s.ch.answer.split(',')[0].trim() : '', ...(s.ch?.options || [])];
const missing = (t) => Object.keys(x.langs).filter((l) => !langsOf(t).includes(l));
// Antal tecken som skickas till Google för de språk som saknas.
export const cost = (t) => missing(t).length * [t.title, t.desc, ...headOf(t), ...t.steps.flatMap((s) => [...partsOf(s), ...extraOf(s)])].join('').length;
export async function translateTour(t, progress) {
  const left = missing(t);
  for (const [i, l] of left.entries()) {
    progress(i + 1, left.length);
    const [title, desc, ...head] = await x.translate([t.title, t.desc, ...headOf(t)], t.lang, l, tourNames(t));
    const steps = [];
    for (const s of t.steps) {
      const parts = partsOf(s), all = await x.translate([...parts, ...extraOf(s)], t.lang, l, tourNames(t));
      const [story, q, hint, answer, ...options] = all.slice(0, parts.length), extra = all.slice(parts.length);
      steps.push({ id: s.id, name: s.name, story, q, hint, answer, options, ...(extra.length ? { extra } : {}) });
    }
    await store.saveMarketText(t, l, { title, desc, head, steps });
    t.tr = { ...(t.tr || {}), [l]: title };
  }
  return t.tr;
}
