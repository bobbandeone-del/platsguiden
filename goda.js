// "Vad ska vi göra?": tre snabba frågor ger högst tre förslag, till exempel på en dejt eller när man har tråkigt.
//
// Här visas bara sådant som Storiway tjänar på (Roberts val): turer och spel till försäljning, aktiviteter via Viator
// och boende via Stay22. Därför gäller:
// - Det står alltid vid förslagen att de är kommersiella, och partnerknappar märks "Annons" (bookBtn i app.js).
// - Förslagen väljs efter svaren, aldrig efter hur mycket de ger.
// - Vi lovar inte att något är ledigt eller öppet, för det vet appen inte.
// - Raden överst bland turerna syns först när det finns mer än boende att föreslå. ?annonstest visar det ändå.
// Allt räknas ut i telefonen. Svaren sparas inte och skickas ingenstans, och ingen AI används.

import { priceOf } from './priser.js?v=2';

let d = null; // hjälpfunktioner från app.js
export function initGoda(deps) { d = deps; }

const QUESTIONS = [
  ['who', 'Vilka är ni?', [['par', '💞', 'Vi är på dejt'], ['vanner', '🎉', 'Ett gäng vänner'], ['familj', '🧸', 'Familj med barn'], ['ensam', '🙂', 'Bara jag']]],
  ['time', 'Hur lång tid har ni?', [['kort', '⏱️', 'En timme'], ['timmar', '🌆', 'Några timmar'], ['heldag', '☀️', 'Hela dagen'], ['natt', '🌙', 'Över natten']]],
  ['mood', 'Vad är ni sugna på?', [['mysigt', '🕯️', 'Något mysigt'], ['skratt', '😂', 'Att skratta'], ['spanning', '⚡', 'Lite spänning'], ['nytt', '✨', 'Något helt nytt']]],
];

// Aktiviteter som söks hos Viator i den stad man är i. q = sökordet (engelska ger flest träffar).
// warm = utomhus, föreslås inte under vinterhalvåret. alc = alkohol, aldrig till familjer.
const ACTIVITIES = [
  { id: 'vin', icon: '🍷', name: 'Vinprovning', desc: 'Smaka er igenom några glas och kora en favorit.', q: 'wine tasting', who: ['par', 'vanner'], mood: ['mysigt', 'nytt'], time: ['timmar'], alc: true },
  { id: 'ol', icon: '🍺', name: 'Ölprovning', desc: 'Gissa smakerna. Den som har mest fel bjuder på middag.', q: 'beer tasting', who: ['par', 'vanner'], mood: ['skratt', 'nytt'], time: ['timmar'], alc: true },
  { id: 'laga', icon: '🍳', name: 'Matlagningskurs', desc: 'Laga något ni aldrig har vågat er på, och ät upp det efteråt.', q: 'cooking class', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['mysigt', 'skratt', 'nytt'], time: ['timmar'] },
  { id: 'mat', icon: '🍽️', name: 'Matvandring', desc: 'Ät er genom stan, en liten rätt i taget.', q: 'food tour', who: ['par', 'vanner', 'ensam'], mood: ['mysigt', 'nytt'], time: ['timmar'] },
  { id: 'bat', icon: '⛵', name: 'Båttur', desc: 'Se stan från vattnet. Ta med en filt.', q: 'boat tour', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['mysigt', 'nytt'], time: ['timmar'], warm: true },
  { id: 'spa', icon: '🧖', name: 'Spa', desc: 'Lägg undan mobilen och gör ingenting alls.', q: 'spa', who: ['par', 'vanner', 'ensam'], mood: ['mysigt'], time: ['timmar', 'heldag'] },
  { id: 'spok', icon: '👻', name: 'Spökvandring', desc: 'Mörka gränder och gamla historier. Någon att hålla i handen är bra att ha.', q: 'ghost tour', who: ['par', 'vanner', 'ensam'], mood: ['spanning', 'skratt'], time: ['timmar'] },
  { id: 'escape', icon: '🔐', name: 'Escape room', desc: 'Lös gåtorna innan tiden går ut. Ni märker snabbt vem som tar befälet.', q: 'escape room', who: ['par', 'vanner', 'familj'], mood: ['spanning', 'skratt'], time: ['kort', 'timmar'] },
  { id: 'show', icon: '🎭', name: 'Show eller konsert', desc: 'Klä upp er och låt någon annan stå för underhållningen.', q: 'show', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['mysigt', 'skratt'], time: ['timmar'] },
  { id: 'museum', icon: '🖼️', name: 'Museum', desc: 'Välj varsitt favoritföremål och berätta varför.', q: 'museum', who: ['par', 'familj', 'ensam'], mood: ['mysigt', 'nytt'], time: ['kort', 'timmar'] },
  { id: 'cykel', icon: '🚲', name: 'Cykeltur med guide', desc: 'Hinn med mer av stan, utan att leta efter vägen.', q: 'bike tour', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['nytt', 'skratt'], time: ['timmar'], warm: true },
  { id: 'kajak', icon: '🛶', name: 'Paddla kajak', desc: 'Lugnt vatten eller lite fart. Räkna med att bli blöt.', q: 'kayak', who: ['par', 'vanner', 'ensam'], mood: ['spanning', 'nytt'], time: ['timmar', 'heldag'], warm: true },
  { id: 'aventyr', icon: '🧗', name: 'Äventyr i naturen', desc: 'Klättra, vandra eller åk något snabbt. Ni får något att prata om länge.', q: 'outdoor adventure', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['spanning', 'nytt'], time: ['heldag'] },
  { id: 'dagstur', icon: '🚌', name: 'Dagsutflykt', desc: 'Någon annan kör och har planerat. Ni tittar ut genom fönstret.', q: 'day trip', who: ['par', 'vanner', 'familj', 'ensam'], mood: ['mysigt', 'nytt'], time: ['heldag'] },
  { id: 'park', icon: '🎢', name: 'Nöjespark eller djurpark', desc: 'Låt den yngsta bestämma vad ni gör först.', q: 'theme park zoo tickets', who: ['familj', 'vanner'], mood: ['skratt', 'spanning'], time: ['timmar', 'heldag'] },
];
const S = { step: 0, ans: {}, picks: [], seen: new Set(), tours: [] };

// ---------- Urvalet ----------

const cold = (lat, month) => Math.abs(lat ?? 0) > 40 && (lat > 0 ? month < 3 || month > 9 : month > 3 && month < 9);
function candidates() {
  const { lat } = d.state, city = d.city(), out = [];
  if (d.partnerOn('viator') && city) for (const a of ACTIVITIES) if (!(a.warm && cold(lat, new Date().getMonth()))) out.push({ ...a, src: 'viator', city });
  // Sällskapsspelen beskriver själva vilka de passar: { id, name, desc, price, mins, who, mood, adult }.
  for (const g of d.games()) out.push({ icon: '🎲', ...g, src: 'spel', time: ['kort', 'timmar'] });
  // En köpt tur är gjord för en plats, så bara de som ligger nära föreslås.
  for (const t of S.tours) {
    const km = lat != null && t.lat ? d.distKm(lat, d.state.lon, t.lat, t.lon) : Infinity;
    if (km < 30) out.push({ id: t.id, src: 'tur', icon: t.types.includes('spel') ? '🧩' : '🎧', name: t.title, desc: t.desc, city: t.city, price: t.price, mins: t.mins, who: QUESTIONS[0][2].map(([k]) => k), mood: tourMood(t), time: t.mins <= 75 ? ['kort', 'timmar'] : t.mins <= 240 ? ['timmar'] : ['heldag'] });
  }
  if (d.partnerOn('stay22')) {
    if (city) out.push({ id: 'hotell', src: 'stay22', icon: '🛎️', name: 'En hotellnatt på hemmaplan', desc: 'Byt vardagen mot nybäddade lakan och en lång frukost.', city, who: ['par', 'vanner', 'ensam', 'familj'], mood: ['mysigt'], time: ['natt'] });
    const other = d.state.nearestTowns.find((t) => t.type === 'city' && t.name !== city && t.dist > 15 && t.dist < 200);
    if (other) out.push({ id: 'stad', src: 'stay22', icon: '🧳', name: 'En natt i grannstaden', desc: 'Nära nog för att åka i dag, långt nog för att känna sig bortrest.', city: other.name, who: ['par', 'vanner', 'ensam', 'familj'], mood: ['nytt', 'skratt', 'spanning'], time: ['natt'] });
  }
  return out;
}
const tourMood = (t) => {
  const th = t.themes || [];
  const m = [];
  if (t.types.includes('spel') || t.types.includes('skattjakt') || th.includes('spok') || th.includes('brott')) m.push('spanning');
  if (th.includes('kul') || t.types.includes('kul') || t.types.includes('quiz')) m.push('skratt');
  if (th.includes('mat') || th.includes('konst')) m.push('mysigt');
  return [...m, 'nytt'];
};

// Vilka man är och tiden måste stämma. Känslan väger tyngst av resten, sedan slumpen, så att det inte alltid blir samma.
// Finns det för lite som passar känslan fylls det på med annat som passar sällskapet och tiden.
export function choose(list, ans, seen = new Set(), rnd = Math.random) {
  const fits = list.filter((o) => o.who.includes(ans.who) && !((o.alc || o.adult) && ans.who === 'familj')
    && (o.time.includes(ans.time) || (ans.time === 'natt' && o.time.some((k) => k === 'timmar' || k === 'heldag'))));
  const ranked = fits.map((o) => ({ o, s: (o.mood.includes(ans.mood) ? 2 : 0) + rnd() })).sort((a, b) => b.s - a.s).map((x) => x.o);
  const fresh = ranked.filter((o) => !seen.has(key(o)));
  const out = [];
  // Den som har en hel natt ska få minst ett ställe att sova på.
  const bed = ans.time === 'natt' && fresh.find((o) => o.src === 'stay22');
  if (bed) out.push(bed);
  for (const o of fresh) if (out.length < 3 && !out.includes(o) && !(o.src === 'stay22' && bed)) out.push(o);
  return out;
}
const key = (o) => `${o.src}:${o.id}`;
function pick() {
  const all = candidates();
  S.picks = choose(all, S.ans, S.seen);
  if (!S.picks.length && S.seen.size) { S.seen.clear(); S.picks = choose(all, S.ans); }
  S.picks.forEach((o) => S.seen.add(key(o)));
}

// ---------- Vyer ----------

export const godaReady = () => d.partnerOn('viator') || d.games().length > 0 || d.hasPaidTours();
// Spelens priser hämtas en gång, sedan ritas listan om så att raden kan visas.
let asked = false;
export function godaCard() {
  if (!asked) { asked = true; d.loadGames().then(() => { if (d.games().length) d.render(); }).catch(() => {}); }
  if (!godaReady()) return '';
  return `<button type="button" class="create-cta" data-goda="start"><span class="create-ic" aria-hidden="true">💡</span><span><b>Vad ska vi göra?</b><span class="meta">Den perfekta dejten, eller något kul när ni har tråkigt. Svara på tre frågor och få förslag.</span></span></button>`;
}
const DISCLOSE = '<p class="meta goda-src">Förslagen kommer från Storiway och våra partner. Vi tjänar pengar när du köper eller bokar.</p>';

export function renderGoda() {
  const back = `<button type="button" class="link land-back" ${S.step ? 'data-goda="back"' : 'data-tur="home"'}>‹ Tillbaka</button>`;
  const title = S.ans.who === 'par' ? 'Den perfekta dejten' : 'Vad ska vi göra?';
  if (S.step >= QUESTIONS.length) return `${back}${resultHtml(title)}`;
  const [id, q, opts] = QUESTIONS[S.step];
  const n = QUESTIONS.length, i = S.step + 1;
  return `${back}<div class="goda-q"><p class="eyebrow">${title}</p>
    <div class="goda-dots" role="img" aria-label="Fråga ${i} av ${n}">${Array.from({ length: n }, (_, j) => `<i class="${j < i ? 'on' : ''}"></i>`).join('')}</div>
    <h1 id="goda-h" tabindex="-1">${S.ans.who === 'ensam' ? { time: 'Hur lång tid har du?', mood: 'Vad är du sugen på?' }[id] || q : q}</h1>
    <div class="goda-opts">${opts.map(([k, ic, l]) => `<button type="button" class="goda-opt ${S.ans[id] === k ? 'on' : ''}" data-goda="ans" data-v="${k}"><span aria-hidden="true">${ic}</span><b>${l}</b></button>`).join('')}</div>
    <button type="button" class="link" data-goda="surprise"><span aria-hidden="true">🎲</span> <span>Överraska mig</span></button>${DISCLOSE}</div>`;
}
function resultHtml(title) {
  const chips = QUESTIONS.map(([id, , opts]) => opts.find(([k]) => k === S.ans[id])).map(([, ic, l]) => `<span class="badge"><span aria-hidden="true">${ic}</span> <span>${l}</span></span>`).join('');
  const none = d.city() ? 'Jag hittade inget som passar just det. Prova en annan tid eller känsla.' : 'Jag vet inte var du är än. Tryck på Var är jag? och försök igen.';
  const search = S.picks.some((o) => o.src === 'viator' || o.src === 'stay22');
  return `<div class="view-head"><div><p class="eyebrow">${title}</p><h1 id="goda-h" tabindex="-1">${S.picks.length ? 'Det här tror vi på' : 'Inget förslag den här gången'}</h1></div></div>
    <p class="goda-chips">${chips}</p>${S.picks.length ? DISCLOSE : ''}
    ${S.picks.length ? S.picks.map(offerHtml).join('') : d.card('', `<p>${none}</p>`)}
    ${search ? '<p class="meta">Vi har inte kollat vad som är ledigt. Tider och priser ser du hos partnern.</p>' : ''}
    <div class="goda-end">${S.picks.length ? '<button type="button" class="primary" data-goda="more">Visa andra förslag</button>' : ''}<button type="button" class="link" data-goda="restart">Börja om</button></div>`;
}
function offerHtml(o) {
  const { esc } = d, own = o.src === 'tur';
  const name = own ? o.name : esc(o.name), cls = own ? ' class="no-i18n"' : '';
  const meta = [o.city ? `<span class="no-i18n">📍 ${esc(o.city)}</span>` : '', o.mins ? `<span>${Number(o.mins)} min</span>` : '', o.price ? `<span class="no-i18n">${o.pay || priceOf(Number(o.price))}</span>` : '', o.alc ? '<span>Alkohol, åldersgräns gäller</span>' : '', o.adult ? '<span>Från 18 år</span>' : ''].filter(Boolean).join('<i> · </i>');
  const book = { partner: o.src, name: o.name, query: o.src === 'viator' ? `${o.q} ${o.city}` : `${o.name}, ${o.city}`, town: o.city, place: 'forslag', label: o.src === 'viator' ? 'Se tider och priser' : 'Sök rum' };
  const btn = o.src === 'tur' ? `<button type="button" class="go" data-goda="tour" data-id="${esc(o.id)}">Visa turen</button>`
    : o.src === 'spel' ? `<button type="button" class="go" data-goda="game" data-id="${esc(o.id)}">Visa spelet</button>` : d.bookBtn(book);
  return `<div class="card goda-offer"><span class="goda-ic" aria-hidden="true">${o.icon}</span><div><h2${cls}>${name}</h2>${meta ? `<p class="meta">${meta}</p>` : ''}<p${cls}>${esc(own ? String(o.desc).slice(0, 160) : o.desc)}</p>${btn}</div></div>`;
}

// ---------- Tryck ----------

function show() { d.setView('goda'); document.getElementById('goda-h')?.focus({ preventScroll: true }); }
function start() {
  Object.assign(S, { step: 0, ans: {}, picks: [] });
  S.seen.clear();
  show();
  // Turer till försäljning hämtas medan man svarar.
  d.paidTours().then((l) => { S.tours = l; }).catch(() => {});
}
function finish() { S.step = QUESTIONS.length; S.seen.clear(); pick(); show(); }
export function godaClick(el) {
  const a = el.dataset.goda;
  if (a === 'start' || a === 'restart') return start();
  if (a === 'back') { S.step--; return show(); }
  if (a === 'more') { pick(); return show(); }
  if (a === 'tour') return d.openTour(el.dataset.id);
  if (a === 'game') return d.openGame(el.dataset.id);
  if (a === 'ans') { S.ans[QUESTIONS[S.step][0]] = el.dataset.v; S.step++; return S.step < QUESTIONS.length ? show() : finish(); }
  if (a === 'surprise') {
    // Bara det som inte redan är besvarat slumpas, och helst så att det blir förslag.
    const all = candidates(), base = S.ans;
    for (let i = 0; i < 20; i++) {
      S.ans = { ...base };
      for (const [id, , opts] of QUESTIONS.slice(S.step)) S.ans[id] = opts[Math.floor(Math.random() * opts.length)][0];
      if (choose(all, S.ans).length) break;
    }
    return finish();
  }
}
