// Interaktiva spökberättelser. De ligger i samma lista som spelen (fliken Spel & Berättelser) och ritas i samma yta, se games.js.
// Här står hur delarna hänger ihop, bilderna, ljuden och det man gör. Texterna ligger i berattelser/{språk}.js.
// Rösten är inspelad i förväg (firebase/startturer/rost.js) och ligger i market/{id}/media. Saknas den läser telefonen upp.
// Allt är gratis, kräver inget konto och sparar bara i telefonen vilka slut man har hittat.
import { icon } from './icons.js?v=3';
import { marked, reveal, refollow } from './follow.js?v=1';
import { tellStory, storyVoice, unlockVoice } from './tours.js?v=62';

const SAGA_V = 3; // höj när en text eller ett ljud har gjorts om, annars spelas det gamla ur telefonens minne
const LANGS = ['sv', 'en', 'de', 'es', 'fr', 'pl', 'pt', 'zh', 'hi', 'ar'];

// Varje del: bild, ljud i bakgrunden, ljud när delen börjar, vad man gör sist och vart det leder.
//   pick: två knappar. vidare: går vidare av sig själv. knack: tryck n gånger. sok: ficklampa. tand: tänd stjärnor.
//   hall: håll fingret kvar i s sekunder, släpper man leder det till 'no'. slut: berättelsen är slut.
const NODES = {
  sagapim: {
    s1: ['rum', 'natt', '', 'knack', 's2', { n: 3, ic: 'chest' }], s2: ['garderob', 'natt', 'knarr', 'pick', ['s3a', 's3b']],
    s3a: ['hall', 'natt', 'klick', 'sok', 's4', { of: 'mossa' }], s3b: ['hall', 'natt', '', 'vidare', 's4'],
    s4: ['ogon', 'natt', '', 'pick', ['s5a', 's5b']], s5a: ['katt', 'natt', '', 'vidare', 's6'], s5b: ['katt', 'natt', '', 'vidare', 's6'],
    s6: ['vind', 'natt', '', 'tand', 's7', { n: 6 }], s7: ['stjarnor', 'natt', 'plim', 'slut'],
  },
  sagamuseet: {
    s1: ['tavla', 'sal', 'small', 'pick', ['s2a', 's2b']], s2a: ['skelett', 'sal', '', 'vidare', 's3'], s2b: ['riddare', 'sal', 'knarr', 'vidare', 's3'],
    s3: ['elvira', 'sal', '', 'sok', 's4', { of: 'klocka' }], s4: ['lykta', 'sal', 'plim', 'hall', 's5a', { s: 7, no: 's5b' }],
    s5a: ['lykta', 'sal', '', 'vidare', 's6'], s5b: ['lykta', 'sal', '', 'vidare', 's6'], s6: ['elvira', 'sal', '', 'pick', ['s7a', 's7b']],
    s7a: ['valp', 'sal', 'plim', 'slut'], s7b: ['valp', 'sal', '', 'slut'],
  },
  sagatrappan: {
    s1: ['trappa', 'vind', '', 'pick', ['steg', 's2b']], steg: ['trappa', 'vind', '', 'knack', 's2a', { n: 13, ic: 'feet', count: true }],
    s2a: ['tapet', 'klocka', '', 'vidare', 's3'], s2b: ['dorr', 'vind', '', 'vidare', 's3'], s3: ['tapet', 'klocka', '', 'pick', ['s4a', 's4b']],
    s4a: ['tapet', 'klocka', '', 'vidare', 's5'], s4b: ['tapet', 'klocka', '', 'vidare', 's5'], s5: ['ogon2', 'vind', 'steg', 'hall', 's6a', { s: 9, no: 's6b' }],
    s6a: ['trappa', 'vind', '', 'vidare', 's7'], s6b: ['trappa', 'vind', 'small', 'vidare', 's7'], s7: ['trappa', 'vind', '', 'pick', ['s8a', 's8b']],
    s8a: ['morgon0', '', '', 'slut'], s8b: ['morgon', '', '', 'slut'],
  },
  saganattbussen: {
    s1: ['gata', 'regn', 'broms', 'pick', ['s2a', 's2b']], s2a: ['buss', 'buss', '', 'vidare', 's3'], s2b: ['buss', 'buss', '', 'vidare', 's3'],
    s3: ['buss', 'buss', '', 'pick', ['s4a', 's4b']], s4a: ['buss', 'buss', '', 'vidare', 's5'], s4b: ['buss', 'buss', '', 'vidare', 's5'],
    s5: ['buss', 'buss', '', 'hall', 's6a', { s: 10, no: 's6b' }], s6a: ['ogon2', 'buss', '', 'vidare', 's7'], s6b: ['ogon2', 'buss', '', 'vidare', 's7'],
    s7: ['dorr', 'regn', 'broms', 'pick', ['s8a', 's8b']], s8a: ['dorr', 'regn', 'knarr', 'slut'], s8b: ['dorr', 'regn', '', 'slut'],
  },
  sagafyren: {
    s1: ['fyr0', 'hav', '', 'pick', ['s2a', 's2b']], s2a: ['radio0', 'hav', '', 'vidare', 's3'], s2b: ['fyr0', 'hav', '', 'vidare', 's3'],
    s3: ['radio', 'hav', 'radio', 'pick', ['s4a', 's4b']], s4a: ['radio', 'hav', 'radio', 'vidare', 's5'], s4b: ['radio', 'hav', 'radio', 'vidare', 's5'],
    s5: ['dorr', 'hav', 'knack', 'hall', 's6a', { s: 12, no: 's6b' }], s6a: ['dorr', 'hav', '', 'vidare', 's7'], s6b: ['dorr', 'hav', 'small', 'vidare', 's7'],
    s7: ['fyr', 'hav', '', 'pick', ['s8a', 's8b']], s8a: ['fyr0', 'hav', 'knarr', 'slut'], s8b: ['radio', 'hav', 'radio', 'slut'],
  },
};
// scare: hur läskig den är, 1 till 3. ages och from fungerar som för spelen.
export const SAGOR = [
  { id: 'sagapim', name: 'Spöket som var mörkrädd', desc: 'Lilla Pim måste hem till vinden, men det är så mörkt. Hjälp Pim att hitta vägen.', mins: 5, ages: [3, 7], from: 3, scare: 1 },
  { id: 'sagamuseet', name: 'Natten på museet', desc: 'Du blir inlåst, och en av tavlorna är tom. Någon har klivit ut.', mins: 7, ages: [7], from: 7, scare: 1 },
  { id: 'sagatrappan', name: 'Det trettonde trappsteget', desc: 'Mormors trappa har tolv steg. Men inte på natten.', mins: 7, ages: [7, 13], from: 10, scare: 2 },
  { id: 'saganattbussen', name: 'Nattbussen', desc: 'Sista bussen hem har inget nummer. Och ingen av de andra ska av.', mins: 7, ages: [13, 18], from: 13, scare: 3 },
  { id: 'sagafyren', name: 'Den som svarar', desc: 'En natt ensam i en släckt fyr. Klockan tre ropar någon på radion.', mins: 8, ages: [18], from: 18, scare: 3 },
].map((g) => ({ ...g, icon: 'ghost' }));
export const isSaga = (id) => id in NODES;
const saga = (id) => SAGOR.find((g) => g.id === id);
const ends = (id) => Object.entries(NODES[id]).filter(([, n]) => n[3] === 'slut').map(([k]) => k);

let c = null; // { P, el, draw, esc, showing, lang, awake, isSpeaking, stopSpeaking } från games.js
export const initSagor = (ctx) => { c = ctx; };
const texts = {};
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* fullt */ } };
const opt = { listen: read('saga-lyssna', true), text: read('saga-text', true), sound: read('saga-ljud', true) };
const found = (id) => (read('saga-slut', {})[id] || []).filter((e) => ends(id).includes(e));
const textLang = () => (LANGS.includes(c.lang()) ? c.lang() : 'en');
export async function loadSaga(id) {
  const l = textLang();
  texts[l] ||= (await import(`./berattelser/${l}.js?v=${SAGA_V}`)).default;
  storyVoice(src(id, l), 's1').then((v) => { if (v && !narr.has(`${id}:${l}`)) { narr.add(`${id}:${l}`); c.draw(); } }); // första delen hämtas i förväg
}
const narr = new Set(); // berättelser som har inspelad röst
const src = (id, l) => ({ id, src: 'market', owner: 'startturer', lang: l, updatedAt: SAGA_V, saga: true });

// ---------- Ljud, gjort i telefonen ----------

let ac = null, bed = null, noise = null;
function audio() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}); } catch { /* utan ljud */ } return ac; }
function hiss() {
  if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; return n;
}
const band = (type, f, q = 1) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
// Bakgrunden: brus genom filter, som långsamt blir starkare och svagare. [sort, frekvens, Q, styrka, våg i sekunder, våg i styrka]
const BEDS = {
  natt: [['lowpass', 260, 1, 0.05, 9, 0.3]], sal: [['lowpass', 150, 2, 0.09, 13, 0.4]], klocka: [['lowpass', 150, 1, 0.06, 11, 0.3]],
  vind: [['bandpass', 420, 2.5, 0.1, 7, 0.8], ['lowpass', 160, 1, 0.05, 11, 0.4]], regn: [['highpass', 2600, 0.5, 0.016, 5, 0.2], ['lowpass', 300, 1, 0.03, 9, 0.3]],
  buss: [['lowpass', 95, 3, 0.22, 3, 0.2], ['highpass', 2800, 0.5, 0.01, 6, 0.3]], hav: [['lowpass', 480, 0.7, 0.09, 8, 0.85], ['lowpass', 120, 1, 0.07, 12, 0.4]],
};
function quiet() { if (!bed) return; const b = bed; bed = null; clearInterval(b.tick); try { b.out.gain.setTargetAtTime(0, ac.currentTime, 0.3); setTimeout(() => { b.stop.forEach((n) => n.stop()); b.out.disconnect(); }, 1500); } catch { /* redan tyst */ } }
function ambience(kind) {
  if (bed?.kind === kind) return;
  quiet();
  if (!kind || !opt.sound || !audio()) return;
  const out = ac.createGain(), stop = []; out.gain.value = 0; out.gain.setTargetAtTime(1, ac.currentTime, 1.2); out.connect(ac.destination);
  for (const [type, f, q, vol, secs, deep] of BEDS[kind]) {
    const n = hiss(), b = band(type, f, q), g = ac.createGain(), lfo = ac.createOscillator(), amt = ac.createGain();
    g.gain.value = vol; lfo.frequency.value = 1 / secs; amt.gain.value = vol * deep * 0.9; lfo.connect(amt).connect(g.gain);
    n.connect(b).connect(g).connect(out); n.start(); lfo.start(); stop.push(n, lfo);
  }
  bed = { kind, out, stop, tick: kind === 'klocka' ? setInterval(() => ac.state === 'running' && ping(1900, 25, 0.02, out), 1000) : 0 };
}
function ping(f, ms, vol, out = ac.destination, type = 'sine', at = 0, to = 0) {
  const s = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + ms / 1000);
  g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, s + ms / 1000);
  o.connect(g).connect(out); o.start(s); o.stop(s + ms / 1000 + 0.05);
}
function puff(f, q, ms, vol, at = 0, type = 'bandpass') {
  const s = at || ac.currentTime, n = hiss(), b = band(type, f, q), g = ac.createGain();
  g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + ms / 1000);
  n.connect(b).connect(g).connect(ac.destination); n.start(s); n.stop(s + ms / 1000 + 0.05);
}
const thump = (at = 0, vol = 0.5) => { ping(130, 130, vol, ac.destination, 'sine', at, 60); puff(700, 1, 40, vol * 0.4, at); };
// Gnissel: korta knäppar som kommer tätare och glesare, som ett gångjärn
const creak = (secs = 0.9, base = 330) => { let t = ac.currentTime; const end = t + secs, from = t; while (t < end) { const p = (t - from) / secs; puff(base + 260 * Math.sin(p * 3), 9, 26, 0.3, t); t += 0.017 + 0.03 * Math.abs(Math.sin(p * 5)); } };
const SFX = {
  knack: () => [0, 0.32, 0.64].forEach((d) => thump(ac.currentTime + d)),
  knarr: () => creak(1.1), klick: () => puff(2500, 2, 30, 0.3),
  plim: () => [1319, 1760, 2217].forEach((f, i) => ping(f, 900, 0.1, ac.destination, 'sine', ac.currentTime + i * 0.12)),
  small: () => { thump(0, 0.9); puff(180, 1, 700, 0.6, 0, 'lowpass'); }, steg: () => [0, 0.8, 1.6].forEach((d) => thump(ac.currentTime + d, 0.35)),
  broms: () => { ping(1900, 1000, 0.025, ac.destination, 'triangle', 0, 1300); puff(3000, 0.7, 900, 0.09, ac.currentTime + 1); },
  radio: () => { for (let i = 0; i < 14; i++) puff(1200 + Math.random() * 1500, 2, 50 + Math.random() * 120, 0.12, ac.currentTime + i * 0.09 + Math.random() * 0.05); },
};
const sfx = (k) => { if (k && opt.sound && audio()) try { SFX[k](); } catch { /* utan ljud */ } };

// ---------- Gången ----------

let timers = [], seat = 0, watch = 0;
const later = (ms, fn) => { const P = c.P(), id = setTimeout(() => { if (c.P() === P) fn(); }, ms); timers.push(id); };
function clear() { timers.forEach(clearTimeout); timers = []; clearInterval(watch); watch = 0; seat++; }
export function sagaStop() { clear(); quiet(); if (c.P()?.saga) c.stopSpeaking(); }
// Man går till en annan flik i appen: berättelsen väntar och delen börjar om när man kommer tillbaka.
export function sagaPause() { sagaStop(); const P = c.P(); if (P) { P.paused = true; } }
const node = (P) => NODES[P.saga][P.at];
export const sagaDone = () => node(c.P())[3] === 'slut';
const story = (P) => texts[P.lang][P.saga];
export function sagaStart(id) {
  const P = c.P(); Object.assign(P, { saga: id, lang: textLang(), at: 's1', way: 1, back: [] });
  unlockVoice(); audio(); enter();
}
function go(at) { const P = c.P(); P.back.push(P.at); P.at = at; P.way++; unlockVoice(); enter(); }
// En sida tillbaka, längs den väg man själv valde. Backar man till ett val syns knapparna direkt, medan delen läses upp igen.
export function sagaBack() {
  const P = c.P(); if (!P?.saga || !P.back.length || Date.now() - P.since < 600) return;
  P.at = P.back.pop(); P.way++; unlockVoice(); enter(node(P)[3] === 'pick');
}
function enter(again = false) {
  clear();
  const P = c.P(), n = node(P), me = seat;
  Object.assign(P, { since: Date.now(), ready: again || !opt.listen || !story(P).t[P.at], telling: opt.listen && !!story(P).t[P.at], stopped: false, paused: false, n: 0, hold: 0 });
  c.stopSpeaking(); ambience(n[1]); sfx(n[2]);
  if (n[3] === 'slut') { const all = read('saga-slut', {}); all[P.saga] = [...new Set([...found(P.saga), P.at])]; write('saga-slut', all); }
  c.draw(true);
  if (opt.listen && story(P).t[P.at]) later(n[2] ? 1500 : 350, () => { if (me === seat) tell(); });
}
// Läser upp delen. När rösten är klar visas valen. Rösten till de delar som kan komma sedan hämtas under tiden.
function tell() {
  const P = c.P(), n = node(P), me = seat, s = src(P.saga, P.lang);
  tellStory(s, { id: P.at, name: saga(P.saga).name, story: story(P).t[P.at] });
  let heard = false, silent = 0, tick = 0;
  clearInterval(watch);
  watch = setInterval(() => {
    if (me !== seat || c.P() !== P) return clearInterval(watch);
    tick++;
    if (c.isSpeaking()) { if (!heard) [n[4], n[5]?.no].flat().filter((k) => k && story(P).t[k]).forEach((k) => storyVoice(s, k)); heard = true; silent = 0; } else silent++;
    if (heard ? silent < 2 : tick < 40) return; // 16 sekunder utan ljud: rösten kom aldrig igång, då visas texten
    clearInterval(watch);
    if (!heard) P.mute = true;
    const auto = heard && !P.ready && n[3] === 'vidare' && !P.stopped;
    P.stopped = P.telling = false; P.ready = true; c.draw();
    if (opt.text && heard) reveal(c.el().querySelector('.saga-text ~ .saga-do') || c.el().querySelector('.spel-foot')); // det man ska göra ligger under texten
    if (auto) later(1100, () => { if (me === seat) go(n[4]); });
  }, 400);
}
// Trycker man på Stopp i spelaren ska berättelsen inte gå vidare av sig själv.
document.addEventListener('click', (e) => { if (e.target.closest?.('#player-stop') && c?.P()?.saga) c.P().stopped = true; }, true);

export function sagaAct(k, v) {
  const P = c.P(), n = P?.saga ? node(P) : null;
  if (k === 's-mode') { opt.listen = v === '1'; write('saga-lyssna', opt.listen); return c.draw(); }
  if (!n) return;
  if (['s-go', 's-now', 's-again'].includes(k) && Date.now() - P.since < 600) return; // ett dubbeltryck får inte träffa nästa del
  if (k === 's-back') return sagaBack();
  if (k === 's-go') return go(n[3] === 'pick' ? n[4][Number(v)] : n[4]);
  if (k === 's-again') { P.at = 's1'; P.way = 1; P.back = []; unlockVoice(); return enter(); }
  if (k === 's-hear') { unlockVoice(); P.stopped = false; if (P.paused) return enter(); clear(); P.telling = true; c.el().querySelector('.saga')?.classList.add('telling'); return tell(); }
  if (k === 's-now') { P.ready = true; P.telling = false; clearInterval(watch); c.stopSpeaking(); return c.draw(); }
  if (k === 's-text') { opt.text = !opt.text; write('saga-text', opt.text); return c.draw(); }
  if (k === 's-sound') { opt.sound = !opt.sound; write('saga-ljud', opt.sound); if (opt.sound) ambience(n[1]); else quiet(); return c.draw(); }
  if (k === 's-tap') {
    P.n++; navigator.vibrate?.(30);
    if (opt.sound && audio()) { if (n[5].count) { thump(0, 0.3); creak(0.35, 260 + P.n * 14); } else thump(); }
    if (P.n >= n[5].n) { P.ready = false; c.draw(); return later(700, () => go(n[4])); }
    return c.draw();
  }
}

// ---------- Vyer ----------

const scare = (g) => `<p class="saga-scare"><span>Så läskig är den:</span> <span class="no-i18n" role="img" aria-label="${g.scare}/3">${'👻'.repeat(g.scare)}<i>${'👻'.repeat(3 - g.scare)}</i></span></p>`;
export function viewSagaPage(g, head, tile, facts, msg) {
  const got = found(g.id).length, all = ends(g.id).length, l = textLang();
  return `${head('')}<div class="spel-body"><div class="spel-hero">${tile(g.icon)}<h1>${g.name}</h1><p>${g.desc}</p><p class="spel-facts">${facts(g)}</p>${scare(g)}</div>
    <ol class="spel-how"><li>Sätt er bekvämt och släck gärna lampan.</li><li>Lyssna på berättelsen.</li><li>Ibland får ni välja vad som händer, eller göra något på skärmen.</li></ol>
    <div class="spel-box"><h2>Hur vill ni ha den?</h2><div class="chips">${[['1', 'Lyssna'], ['0', 'Läs själv']].map(([k, t]) => `<button type="button" class="chip ${opt.listen === (k === '1') ? 'on' : ''}" aria-pressed="${opt.listen === (k === '1')}" data-g="s-mode" data-v="${k}">${t}</button>`).join('')}</div></div>
    ${l === c.lang() ? '' : '<p class="meta">Berättelsen finns på svenska och engelska än så länge.</p>'}${msg()}
    <button type="button" class="primary" data-g="start" ${texts[l] ? '' : 'disabled'}>Börja berättelsen</button>
    ${got && all > 1 ? `<p class="meta"><span>Slut ni har hittat:</span> <span class="no-i18n">${got}/${all}</span></p>` : ''}
    <p class="meta"><span>Gratis och utan konto.</span> <span>Berättelsen är påhittad.</span>${narr.has(`${g.id}:${l}`) ? ' <span>Berättarrösten är en påhittad AI-röst.</span>' : ''}</p></div>`;
}
export function viewSaga() {
  const P = c.P(), n = node(P), T = story(P), text = T.t[P.at], v = T.v[P.at], show = !opt.listen || opt.text || P.mute;
  const tools = [text && opt.listen && !P.mute ? `<button type="button" class="link inline" data-g="s-text">${opt.text ? 'Dölj texten' : 'Visa texten'}</button>` : '',
    text && opt.listen && P.ready ? '<button type="button" class="link inline" data-g="s-hear">Hör igen</button>' : '',
    `<button type="button" class="link inline" data-g="s-sound">${opt.sound ? 'Stäng av bakgrundsljudet' : 'Sätt på bakgrundsljudet'}</button>`].join('');
  // Ficklampan och stjärnorna får bildens plats, så att allt ryms på skärmen. Läser man själv kommer de efter texten.
  const act = P.ready && ['sok', 'tand', 'hall'].includes(n[3]);
  const pic = `<div class="saga-pic">${scene(n[0])}</div>`, task = act ? `<p class="saga-do no-i18n">${c.esc(v)}</p>${board(n)}` : '';
  return `<div class="saga ${P.telling ? 'telling' : ''}" dir="auto">${act && !show ? task : pic}
    ${text && show ? `<div class="saga-text no-i18n" lang="${P.lang}" data-follow="${P.at}">${marked(text.trim())}</div>${task}` : ''}
    <div class="spel-foot">${P.paused ? '<button type="button" class="primary" data-g="s-hear">Fortsätt berättelsen</button>' : foot(n, P, v)}${P.back.length ? '<button type="button" class="saga-back" data-g="s-back">‹ <span>Tillbaka en sida</span></button>' : ''}<div class="saga-tools">${tools}</div></div></div>`;
}
function foot(n, P, v) {
  const e = c.esc;
  if (!P.ready) return n[3] === 'knack' && P.n ? tapper(n, P, v) : '<button type="button" class="link" data-g="s-now">Hoppa fram</button>';
  if (n[3] === 'pick') return `<div class="saga-val">${v.map((t, i) => `<button type="button" class="primary no-i18n" data-g="s-go" data-v="${i}">${e(t)}</button>`).join('')}</div>`;
  if (n[3] === 'vidare') return '<button type="button" class="primary" data-g="s-go">Fortsätt</button>';
  if (n[3] === 'knack') return tapper(n, P, v);
  if (n[3] === 'slut') { const got = found(P.saga).length, all = ends(P.saga).length; return `<div class="saga-end"><h2>Slut</h2>${all > 1 ? `<p class="meta"><span>Slut ni har hittat:</span> <span class="no-i18n">${got}/${all}</span></p>` : ''}${got < all ? '<p>Det finns ett slut till. Välj annorlunda nästa gång.</p>' : ''}</div><button type="button" class="primary" data-g="s-again">Berätta igen</button><button type="button" class="link" data-g="list">Välj en annan berättelse</button>`; }
  return `<button type="button" class="link" data-g="s-go">Hoppa över</button>`; // för den som inte kan hålla eller peka
}
const tapper = (n, P, v) => `<p class="saga-do no-i18n">${c.esc(v)}</p><button type="button" class="saga-tap" data-g="s-tap" aria-label="${c.esc(v)}" ${P.ready ? '' : 'disabled'}>${n[5].count && P.n ? `<b class="no-i18n">${P.n}</b>` : icon(n[5].ic)}</button>${n[5].count ? '' : `<p class="saga-dots" aria-hidden="true">${Array.from({ length: n[5].n }, (_, i) => `<i class="${i < P.n ? 'on' : ''}"></i>`).join('')}</p>`}`;

// ---------- Det man gör på skärmen ----------

const HAT = '<svg viewBox="0 0 60 60"><path d="M10 42c0-17 9-27 20-27s20 10 20 27z" fill="#d8332a"/><rect x="6" y="40" width="48" height="11" rx="5.500" fill="#f3e9df"/><circle cx="30" cy="12" r="7" fill="#f3e9df"/></svg>';
const BELL = '<svg viewBox="0 0 60 60"><path d="M30 8c11 0 15 9 15 19 0 9 3 12 6 15H9c3-3 6-6 6-15C15 17 19 8 30 8z" fill="#dfe6ee"/><path d="M22 14c-3 4-3 9-3 15" stroke="#fff" stroke-width="3" fill="none"/><circle cx="30" cy="47" r="5" fill="#aeb9c5"/><circle cx="30" cy="6" r="4" fill="none" stroke="#dfe6ee" stroke-width="2.500"/></svg>';
const THINGS = { mossa: [HAT, ['👟', '🧥', '☂️', '🧤', '👢', '🎒', '🧦']], klocka: [BELL, ['🏺', '🗿', '📜', '🖼️', '🕯️', '🪑', '⚱️']] };
let spots = []; // platserna i rutan, blandade en gång per del
function board(n) {
  if (n[3] === 'sok') {
    const [goal, junk] = THINGS[n[5].of], P = c.P();
    if (spots.key !== `${P.saga}${P.way}`) { spots = [[8, 6], [42, 4], [74, 9], [10, 38], [44, 36], [76, 40], [14, 70], [70, 72]].map((a) => [a, Math.random()]).sort((a, b) => a[1] - b[1]).map(([a]) => a); spots.key = `${P.saga}${P.way}`; }
    return `<div class="saga-dark lit no-i18n">${junk.map((j, i) => `<span style="left:${spots[i][0]}%;top:${spots[i][1]}%">${j}</span>`).join('')}<button type="button" class="saga-goal" aria-label="★" style="left:${spots[7][0]}%;top:${spots[7][1]}%">${goal}</button><i class="saga-night"></i></div>`;
  }
  if (n[3] === 'tand') return `<div class="saga-sky">${[[14, 20], [38, 44], [60, 14], [82, 36], [24, 72], [68, 70], [48, 82]].slice(0, n[5].n).map(([a, b], i) => `<button type="button" class="saga-star" aria-label="★ ${i + 1}" style="left:${a}%;top:${b}%"><svg viewBox="0 0 24 24"><path d="M12 1.500l3 7 7.500.700-5.700 5 1.700 7.400L12 17.700l-6.500 3.900 1.700-7.400-5.700-5L9 8.500z"/></svg></button>`).join('')}</div>`;
  return `<div class="saga-hold" role="button" tabindex="0" aria-label="${c.esc(story(c.P()).v[c.P().at])}"><i></i><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="saga-ring" cx="60" cy="60" r="52" pathLength="100"/></svg>${icon('target')}</div>`;
}
// Körs efter varje ritning
export function sagaMounted() {
  refollow();
  const P = c.P(), root = c.el(); if (!P?.saga || !P.ready || P.paused) return;
  const n = node(P), me = seat, on = () => me === seat && c.P() === P;
  if (n[3] === 'sok') {
    const box = root.querySelector('.saga-dark'), night = box.querySelector('.saga-night'), goal = box.querySelector('.saga-goal');
    const move = (e) => { const r = box.getBoundingClientRect(), a = e.clientX - r.left, b = e.clientY - r.top; night.style.setProperty('--x', `${a}px`); night.style.setProperty('--y', `${b}px`); box.classList.add('lit'); };
    box.addEventListener('pointerdown', move); box.addEventListener('pointermove', move);
    goal.addEventListener('focus', () => { if (goal.matches(':focus-visible')) box.classList.add('all'); });
    // Ligger det rätta under fingret är det hittat, både när man lyser runt och när man trycker.
    const hit = (e) => { if (!on() || goal.classList.contains('won')) return; const r = goal.getBoundingClientRect(); if (e.type === 'click' || Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.42) { goal.classList.add('won'); box.classList.add('all'); sfx('plim'); navigator.vibrate?.(60); later(1300, () => { if (on()) go(n[4]); }); } };
    goal.addEventListener('click', hit); box.addEventListener('pointerdown', hit); box.addEventListener('pointermove', hit);
  }
  if (n[3] === 'tand') {
    const box = root.querySelector('.saga-sky'); let k = 0;
    box.addEventListener('click', (e) => { const b = e.target.closest('.saga-star'); if (!b || b.classList.contains('on') || !on()) return; b.classList.add('on'); if (opt.sound && audio()) ping([1047, 1175, 1319, 1568, 1760, 2093, 2349][k], 900, 0.16); if (++k === n[5].n) later(1200, () => { if (on()) go(n[4]); }); });
  }
  if (n[3] === 'hall') {
    const pad = root.querySelector('.saga-hold'), ring = pad.querySelector('.saga-ring'), ms = n[5].s * 1000; let t0 = 0, beat = 0, raf = 0;
    const step = () => { if (!on() || !pad.isConnected || !t0) return; const p = (performance.now() - t0) / ms; ring.style.strokeDashoffset = 100 - Math.min(1, p) * 100; if (p >= 1) return end(true); if (performance.now() > beat) { beat = performance.now() + 900 - 380 * p; if (opt.sound && audio()) { thump(0, 0.3); thump(ac.currentTime + 0.18, 0.2); } navigator.vibrate?.([35, 120, 25]); } raf = requestAnimationFrame(step); };
    const start = (e) => { if (t0 || !on()) return; e.preventDefault(); if (e.pointerId != null) try { pad.setPointerCapture(e.pointerId); } catch { /* ok */ } t0 = performance.now(); beat = 0; pad.classList.add('on'); step(); };
    const end = (won) => { if (!t0) return; const long = performance.now() - t0; t0 = 0; cancelAnimationFrame(raf); pad.classList.remove('on'); if (!on()) return; if (won) return go(n[4]); if (long < 700) { ring.style.strokeDashoffset = 100; return; } go(n[5].no); }; // ett snabbt tryck räknas inte som att släppa
    pad.addEventListener('pointerdown', start); ['pointerup', 'pointercancel'].forEach((k) => pad.addEventListener(k, () => end(false)));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    pad.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') start(e); }); pad.addEventListener('keyup', () => end(false));
  }
}

// ---------- Bilder ----------

const moon = (a = 290, b = 48, r = 22) => `<circle cx="${a}" cy="${b}" r="${r * 1.9}" fill="#f6e7b0" opacity=".12"/><circle cx="${a}" cy="${b}" r="${r}" fill="#f6e7b0"/>`;
const stars = (n, up = 90) => Array.from({ length: n }, (_, i) => `<circle class="${i % 3 ? '' : 'tw'}" cx="${(i * 97 + 23) % 360}" cy="${(i * 53 + 11) % up}" r="${1 + (i % 3) * 0.5}" fill="#fff" opacity=".8"/>`).join('');
const eyes = (a, b, r, col, gap = 2.6) => `<g class="blink" style="transform-origin:${a}px ${b}px" fill="${col}"><circle cx="${a - (r * gap) / 2}" cy="${b}" r="${r}"/><circle cx="${a + (r * gap) / 2}" cy="${b}" r="${r}"/></g>`;
const ghost = (a, b, k, hat = '') => `<g class="float"><g transform="translate(${a} ${b}) scale(${k})"><path d="M-22 34V-4a22 22 0 0 1 44 0v38l-7-7-7.500 7-7.500-7-7.500 7-7.500-7z" fill="#f4f6fb"/><circle cx="-8" cy="-3" r="3.500" fill="#26304a"/><circle cx="8" cy="-3" r="3.500" fill="#26304a"/><ellipse cx="0" cy="8" rx="3" ry="4" fill="#26304a"/>${hat}</g></g>`;
const RED = '<path d="M-20-10c0-14 9-22 20-22s20 8 20 22z" fill="#d8332a"/><rect x="-23" y="-13" width="46" height="8" rx="4" fill="#f3e9df"/><circle cx="0" cy="-34" r="6" fill="#f3e9df"/>';
const SOCK = '<path d="M-14-20c2-12 26-14 27-2 0 6 10 8 16 14-8 8-18 0-24-6z" fill="#e59a3a"/><path d="M-8-26l5 10M2-29l3 11" stroke="#fff" stroke-width="3"/>';
const win = (a, b, w, h) => `<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="4" fill="#33508a"/><circle cx="${a + w * 0.65}" cy="${b + h * 0.35}" r="${w * 0.17}" fill="#f6e7b0"/><path d="M${a + w / 2} ${b}v${h}M${a} ${b + h / 2}h${w}" stroke="#101a33" stroke-width="4"/>`;
const steps = (n, col) => Array.from({ length: n }, (_, i) => `<path d="M${70 + i * 17} ${200 - i * 15}h${290 - i * 17}v-15h-${290 - i * 17}z" fill="${col}" opacity="${1 - i * 0.075}"/>`).join('');
const flowers = Array.from({ length: 40 }, (_, i) => `<g transform="translate(${(i % 10) * 38 + (Math.floor(i / 10) % 2) * 19} ${Math.floor(i / 10) * 40 + 14})" fill="#4f7ac7"><circle cx="0" cy="-5" r="4"/><circle cx="5" cy="1" r="4"/><circle cx="-5" cy="1" r="4"/><circle r="2.500" fill="#f2d675"/></g>`).join('');
const house = (lit) => `<rect y="150" width="360" height="50" fill="#0c2a3d"/><path d="M0 158q30-8 60 0t60 0 60 0 60 0 60 0 60 0" stroke="#2b5d78" stroke-width="2" fill="none"/><path d="M130 175q50-34 110 0z" fill="#0a1420"/>${lit ? '<g class="beam"><path d="M185 52L360 4v90z" fill="#fff3c4" opacity=".5"/><path d="M185 52L0 20v62z" fill="#fff3c4" opacity=".28"/></g>' : ''}<path d="M172 162l5-98h16l5 98z" fill="#d9d4c8"/><path d="M174.500 120h21l1.500 20h-24z" fill="#a83c32"/><rect x="175" y="44" width="20" height="20" fill="${lit ? '#fff3c4' : '#1b2733'}"/><path d="M172 44h26l-13-14z" fill="#a83c32"/>`;
const frame = (inner) => `<rect width="360" height="200" fill="#2a2036"/><path d="M0 172h360v28H0z" fill="#1a1322"/><rect x="112" y="16" width="136" height="146" fill="#c99a3c"/><rect x="122" y="26" width="116" height="126" fill="#4b5d52"/><rect x="134" y="38" width="40" height="52" fill="#9fc0c9"/><path d="M174 34q14 30 0 62" stroke="#7b2f3a" stroke-width="10" fill="none"/>${inner}`;
const girl = '<path d="M176 152c2-36 12-46 26-46s24 12 26 46z" fill="#3a6ec2"/><circle cx="202" cy="86" r="16" fill="#eccdb2"/><path d="M184 90c-4-26 40-28 36 0 0-14-10-16-18-16s-18 2-18 16z" fill="#6b4426"/><path d="M190 122q-18 4-26-4" stroke="#eccdb2" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="196" cy="87" r="2" fill="#222"/><circle cx="208" cy="87" r="2" fill="#222"/>';
const radio = (on) => `<rect width="360" height="200" fill="#121b26"/><rect x="60" y="14" width="240" height="70" fill="#0c2a3d"/>${on ? '<path class="beam" d="M60 40l240-22v52z" fill="#fff3c4" opacity=".35"/>' : ''}<path d="M180 14v70" stroke="#2c3b4c" stroke-width="6"/><rect y="156" width="360" height="44" fill="#3a2a1e"/><rect x="104" y="98" width="152" height="60" rx="6" fill="#4b5661"/><circle cx="138" cy="128" r="18" fill="#2a323a"/><path d="M126 120h24M124 128h28M126 136h24" stroke="#4b5661" stroke-width="3"/><rect x="170" y="110" width="70" height="16" fill="${on ? '#d7e8c0' : '#2a323a'}"/><path d="M200 110v16" stroke="#c33" stroke-width="2"/><circle cx="182" cy="142" r="7" fill="#2a323a"/><circle cx="206" cy="142" r="7" fill="#2a323a"/><circle class="${on ? 'tw' : ''}" cx="232" cy="142" r="5" fill="${on ? '#58e07a' : '#28402f'}"/>`;
const morning = (photo) => `<rect width="360" height="200" fill="#f1dcae"/><rect x="36" y="22" width="90" height="82" fill="#cfe7f2"/><circle cx="96" cy="50" r="16" fill="#ffd76a"/><path d="M81 22v82M36 63h90" stroke="#fff" stroke-width="5"/><path d="M0 164h360v36H0z" fill="#b98a5a"/><rect x="210" y="112" width="120" height="60" fill="#8a5f3e"/><path d="M210 132h120M210 152h120" stroke="#6b472d" stroke-width="3"/>${photo}<path d="M300 112V88" stroke="#4d7a45" stroke-width="3"/><circle cx="300" cy="82" r="8" fill="#d8564a"/>`;
const SCENES = {
  rum: () => `<rect width="360" height="200" fill="#1d2a4d"/>${win(40, 26, 80, 84)}<rect x="236" y="30" width="92" height="140" rx="4" fill="#6a4630"/><path d="M282 30v140" stroke="#3f281a" stroke-width="3"/><circle cx="276" cy="104" r="3" fill="#e5c070"/><circle cx="288" cy="104" r="3" fill="#e5c070"/><path d="M0 170h360v30H0z" fill="#141d38"/><rect x="24" y="142" width="170" height="38" rx="10" fill="#d96b5f"/><rect x="24" y="130" width="50" height="24" rx="10" fill="#f3efe6"/>`,
  garderob: () => `<rect width="360" height="200" fill="#1d2a4d"/><rect x="90" y="12" width="180" height="170" rx="6" fill="#6a4630"/><rect x="104" y="24" width="152" height="148" fill="#22150e"/><path d="M104 40h152" stroke="#a88" stroke-width="3"/><path d="M116 42h26v66h-26zM222 42h24v72h-24z" fill="#4e8a78"/><path d="M146 42h20v58h-20zM198 42h20v50h-20z" fill="#b7793f"/><path d="M90 12L52 34v158l38-10z" fill="#7d5439"/>${ghost(180, 130, 1, SOCK)}<path d="M0 182h360v18H0z" fill="#141d38"/>`,
  hall: () => `<rect width="360" height="200" fill="#26304f"/><path d="M30 34h300" stroke="#7d5439" stroke-width="7"/>${[50, 112, 174, 236].map((a, i) => `<path d="M${a + 24} 36q-26 8-24 34v72h52V70q0-26-28-34z" fill="${['#486b8c', '#7a4a5d', '#55704f', '#8a6a3b'][i]}"/>`).join('')}<path d="M0 172h360v28H0z" fill="#141a30"/><path d="M60 172c0-14 14-10 26 0zM100 172c0-14 14-10 26 0z" fill="#b34d3c"/>${ghost(312, 120, 0.7, SOCK)}`,
  ogon: () => `<rect width="360" height="200" fill="#0f1730"/>${steps(9, '#33406b')}${eyes(262, 44, 8, '#7dea8a')}${ghost(48, 140, 0.75, RED)}`,
  katt: () => `<rect width="360" height="200" fill="#1a2445"/>${steps(9, '#33406b')}<path d="M176 128c-6-30 6-46 24-46s30 14 26 46z" fill="#2b2b35"/><circle cx="196" cy="74" r="19" fill="#2b2b35"/><path d="M180 66l-2-20 14 10zM212 66l2-20-14 10z" fill="#2b2b35"/><path d="M224 122q24-20 10-52" stroke="#2b2b35" stroke-width="9" stroke-linecap="round" fill="none"/>${eyes(196, 73, 4.500, '#7dea8a', 3.500)}${ghost(100, 118, 0.85, RED)}`,
  vind: () => `<rect width="360" height="200" fill="#3a2b2a"/><path d="M0 0h360v40L180-30 0 40z" fill="#241a1a"/><circle cx="180" cy="92" r="66" fill="#182650"/><path d="M180 26v132M114 92h132" stroke="#241a1a" stroke-width="5"/><path d="M0 172h360v28H0z" fill="#1c1414"/><rect x="24" y="136" width="66" height="38" rx="6" fill="#7d5439"/><path d="M24 152h66" stroke="#e5c070" stroke-width="3"/>${ghost(150, 126, 1.150)}${ghost(218, 142, 0.7, RED)}`,
  stjarnor: () => `<rect width="360" height="200" fill="#182650"/>${stars(46, 170)}${moon()}<path d="M0 200v-40l70-34 70 34v40z" fill="#0c1430"/><rect x="54" y="150" width="30" height="26" fill="#f6d98a"/>${ghost(69, 164, 0.3, RED)}`,
  tavla: () => `${frame('<path d="M184 152v-34h36v34M184 118V92M220 118V92" stroke="#6b4426" stroke-width="6" fill="none"/>')}<path d="M0 0h40L150 200H20z" fill="#cfe0ff" opacity=".07"/>${[[150, 180], [178, 190], [214, 182], [246, 191], [282, 184], [318, 193]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="8" ry="3.500" fill="#4d8bea"/>`).join('')}`,
  elvira: () => frame(girl),
  valp: () => frame(`${girl}<ellipse cx="172" cy="128" rx="15" ry="10" fill="#f6f3ea"/><circle cx="160" cy="116" r="9" fill="#f6f3ea"/><path d="M154 109l-5 11 7 1zM166 109l5 10-6 2z" fill="#b9a58a"/><circle cx="157" cy="115" r="1.500" fill="#222"/><circle cx="163" cy="115" r="1.500" fill="#222"/><circle cx="160" cy="119" r="1.800" fill="#222"/><circle cx="162" cy="127" r="3" fill="#dfe6ee"/>`),
  skelett: () => `<rect width="360" height="200" fill="#1f2536"/><path d="M0 178h360v22H0z" fill="#141826"/><g class="sway"><path d="M60 0v66M290 0v60" stroke="#55607a" stroke-width="2"/><path d="M40 78q130-46 280 0" stroke="#e6e0d0" stroke-width="9" fill="none" stroke-linecap="round"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${110 + i * 17} ${58 + Math.abs(i - 5) * 0.8}q-8 26 4 ${46 - Math.abs(i - 4) * 4}" stroke="#e6e0d0" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('')}<path d="M44 66q-34 10-34 34 40 14 76-16z" fill="#e6e0d0"/><circle cx="52" cy="84" r="5" fill="#1f2536"/><g transform="translate(116 -36) scale(.62)">${girl}</g></g>`,
  riddare: () => `<rect width="360" height="200" fill="#2a2036"/><path d="M0 178h360v22H0z" fill="#1a1322"/>${win(30, 20, 60, 96)}<path d="M146 186v-72q0-18 34-18t34 18v72z" fill="#8a93a3"/><path d="M180 98v88M150 130h60" stroke="#5b6474" stroke-width="3"/><path d="M154 60q0-34 26-34t26 34v32h-52z" fill="#a3adbd"/><rect x="156" y="58" width="48" height="10" fill="#12151c"/>${eyes(180, 63, 3, '#bfe3ff', 6)}<path d="M180 28q16-24 34-8-20 0-28 14z" fill="#b34d3c"/><path d="M244 24v160" stroke="#8a93a3" stroke-width="5"/><path d="M244 10l9 24h-18z" fill="#cfd6e2"/>`,
  lykta: () => `<rect width="360" height="200" fill="#17121f"/><circle class="glow" cx="226" cy="118" r="96" fill="#f2b84b" opacity=".2"/><circle cx="226" cy="118" r="46" fill="#f2b84b" opacity=".25"/><path d="M0 178h360v22H0z" fill="#0f0b15"/><g opacity=".82"><path d="M262 178V96q4-20 26-20t26 20v82z" fill="#33405c"/><circle cx="288" cy="56" r="17" fill="#d9c0a5"/><path d="M268 50h40l-4-14h-32z" fill="#33405c"/><path d="M277 64q11 8 22 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M264 104l-36-6" stroke="#33405c" stroke-width="10" stroke-linecap="round"/></g><path d="M216 104h20v28h-20z" fill="#ffe08a"/><path d="M212 100h28M212 134h28M226 100v-8" stroke="#6b5a3a" stroke-width="4"/>`,
  trappa: () => `<rect width="360" height="200" fill="#1c1a24"/>${steps(12, '#5a4a45')}<path d="M70 150L258 0" stroke="#7d5f4a" stroke-width="6"/><path d="M262 0h98v24h-98z" fill="#f2b84b" opacity=".12"/>`,
  tapet: () => `<rect width="360" height="200" fill="#cfd4c4"/>${flowers}<rect width="360" height="200" fill="#1a1420" opacity=".5"/><circle class="glow" cx="120" cy="136" r="84" fill="#f2b84b" opacity=".28"/><path d="M0 176h360v24H0z" fill="#33241d"/><path d="M110 120h20v32h-20z" fill="#ffe08a"/><path d="M106 116h28M106 154h28M120 116v-10" stroke="#4a3728" stroke-width="4"/><circle cx="270" cy="60" r="26" fill="#f1e8d3"/><circle cx="270" cy="60" r="26" fill="none" stroke="#5a3c28" stroke-width="6"/><path d="M270 60V44M270 60l-12 6" stroke="#222" stroke-width="3" stroke-linecap="round"/><path d="M162 176v-34q0-10 14-10t14 10v34z" fill="#5b4a3c"/><path d="M169 134v20M183 134v20" stroke="#2b211a" stroke-width="3"/><circle cx="176" cy="118" r="12" fill="#e6c7a8"/><path d="M164 116q2-14 12-13t12 13q-12-8-24 0z" fill="#4a3322"/>`,
  dorr: () => `<rect width="360" height="200" fill="#15161f"/><path d="M0 182h360v18H0z" fill="#0c0d13"/><rect x="124" y="14" width="112" height="170" fill="#050509"/>${eyes(200, 76, 3.500, '#e8e8f0', 5)}<path d="M124 14l66 12v170l-66-12z" fill="#4d3c33"/><path d="M134 32l46 9v50l-46-6zM134 100l46 6v60l-46-8z" fill="none" stroke="#33261f" stroke-width="3"/><circle cx="180" cy="108" r="4" fill="#c9a45a"/>`,
  ogon2: () => `<rect width="360" height="200" fill="#08080d"/>${[[70, 60, 4], [150, 104, 6], [246, 52, 5], [300, 126, 7], [110, 156, 5], [212, 160, 4]].map(([a, b, r], i) => `<g style="--d:${i * 0.7}s">${eyes(a, b, r, '#dfe4ee', 3.400)}</g>`).join('')}`,
  morgon0: () => morning(''), morgon: () => morning('<rect x="236" y="62" width="40" height="50" fill="#6b472d"/><rect x="241" y="67" width="30" height="40" fill="#d8cfbf"/><path d="M248 107V94q0-6 8-6t8 6v13z" fill="#7d7467"/><circle cx="256" cy="81" r="6" fill="#a89c8a"/>'),
  gata: () => `<rect width="360" height="200" fill="#10141f"/><path d="M0 160h360v40H0z" fill="#1c212e"/><path d="M52 160V40h30" stroke="#444e60" stroke-width="5" fill="none"/><path class="glow" d="M70 42h24l26 118H44z" fill="#f2d98a" opacity=".22"/><rect x="150" y="62" width="190" height="96" rx="10" fill="#33507a"/>${[162, 206, 250].map((a) => `<rect x="${a}" y="86" width="38" height="32" fill="#f3e2a6"/>`).join('')}<path d="M216 118v-14q0-8 8-8t8 8v14z" fill="#2a2a33"/><rect x="296" y="82" width="34" height="74" fill="#1d2f4a"/><rect x="162" y="68" width="44" height="13" fill="#0c0c10"/><ellipse cx="184" cy="74.500" rx="4" ry="4.500" fill="none" stroke="#ffb43a" stroke-width="2"/><circle cx="188" cy="160" r="14" fill="#08090d"/><circle cx="296" cy="160" r="14" fill="#08090d"/>${rain}`,
  buss: () => `<rect width="360" height="200" fill="#232c3b"/><rect y="24" width="360" height="82" fill="#070a10"/>${[90, 180, 270].map((a) => `<path d="M${a} 24v82" stroke="#3b485c" stroke-width="7"/>`).join('')}<path d="M0 16h360" stroke="#e59a3a" stroke-width="4"/>${[20, 110, 200, 290].map((a, i) => `<path d="M${a + 8} 128V${i === 1 ? 96 : 92}q0-14 16-14t16 14v36z" fill="${i === 1 ? '#070a10' : '#3d4454'}" opacity="${i === 1 ? 0 : 1}"/><rect x="${a}" y="118" width="50" height="82" rx="9" fill="#345a9c"/>`).join('')}<path d="M150 0v200" stroke="#e5c04a" stroke-width="5"/><circle cx="150" cy="96" r="9" fill="#222"/><circle class="tw" cx="150" cy="96" r="6" fill="#ff4b3a"/>`,
  fyr0: () => `<rect width="360" height="200" fill="#1a2a40"/>${stars(18)}${moon(60, 40, 14)}${house(false)}`,
  fyr: () => `<rect width="360" height="200" fill="#0a1220"/>${house(true)}${Array.from({ length: 16 }, (_, i) => `<path d="M${(i * 47 + 12) % 350} ${174 + (i % 4) * 7}v-9q0-4 3-4t3 4v9z" fill="#c9d6e6" opacity=".55"/>`).join('')}`,
  radio0: () => radio(false), radio: () => radio(true),
};
const rain = Array.from({ length: 34 }, (_, i) => `<path d="M${(i * 61) % 360} ${(i * 37) % 190}l-3 12" stroke="#9fb6d6" stroke-width="1.300" opacity=".5"/>`).join('');
const scene = (k) => `<svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[k]()}</svg>`;
