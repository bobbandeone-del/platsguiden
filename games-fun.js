// Gratisspelen där man gör något med telefonen: härmar, dansar, ritar, trycker. Ramen runt om (sidan före spelet,
// namn, Tillbaka, paus) ligger i games.js. Orden och uppdragen ligger i games/fun-{språk}.js, på alla appens språk.
// Inget här sparar något om dem som spelar, och inget skickas från telefonen.

const YOUNG = 'barn', OLD = 'vuxna';
const WHO = { title: 'Vilka spelar?', ages: true, of: [[YOUNG, 'Barn'], [OLD, 'Ungdomar och vuxna']] };
// ages: åldrarna i filtret. from: yngsta ålder som visas på raden.
export const FUN = [
  { id: 'djurkoren', icon: 'paw', name: 'Djurkören', desc: 'Djuren sjunger en liten melodi. Härma den, så blir den längre.', min: 1, max: 6, mins: 5, ages: [3, 7], from: 3,
    how: ['Lyssna och titta på vilka djur som sjunger.', 'Tryck på djuren i samma ordning.', 'Turas om, eller hjälps åt. Hur långt kommer ni?'] },
  { id: 'stoppdansen', icon: 'music', name: 'Stoppdansen', desc: 'Dansa när musiken spelar. När den tystnar står alla stilla på ett särskilt sätt.', min: 1, max: 12, mins: 10, ages: [3, 7], from: 3,
    how: ['Höj ljudet på telefonen och ställ den så att alla ser.', 'Dansa så länge musiken spelar.', 'När den tystnar visar telefonen vad ni ska vara. Stå helt stilla!'] },
  { id: 'bubblor', icon: 'target', name: 'Bubbeljakten', desc: 'Bubblor med djur stiger uppåt. Poppa bara det djur som visas.', min: 1, max: 4, mins: 5, ages: [3, 7], from: 3,
    how: ['Överst ser du vilket djur du ska leta efter.', 'Tryck på bubblorna med det djuret.', 'Djuret byts ibland, så titta upp då och då.'] },
  { id: 'paren', icon: 'lay', name: 'Hitta paren', desc: 'Vänd två kort i taget och kom ihåg var bilderna ligger.', min: 1, max: 4, mins: 10, ages: [3, 7, 13], from: 3, names: 'free',
    nameHint: 'Skriv namn om ni vill turas om och räkna par.', pick: { title: 'Hur många kort?', of: [['12', '12'], ['20', '20']] },
    how: ['Vänd två kort.', 'Är de lika får du behålla dem och fortsätta.', 'Annars vänds de tillbaka och det är nästa spelares tur.'] },
  { id: 'vadarjag', icon: 'me', name: 'Vad är jag?', desc: 'Håll telefonen mot pannan. De andra visar och förklarar ordet som du inte ser.', min: 2, max: 12, mins: 15, ages: [7, 13, 18], from: 7, pick: WHO,
    how: ['En håller telefonen mot pannan med skärmen utåt.', 'De andra visar eller förklarar ordet utan att säga det.', 'Böj telefonen neråt när det är rätt och uppåt för att hoppa över. Ni kan också trycka på knapparna.'] },
  { id: 'ritaordet', icon: 'pen', name: 'Rita ordet', desc: 'En ritar på skärmen och de andra gissar innan tiden är slut.', min: 2, max: 12, mins: 15, ages: [7, 13, 18], from: 7, pick: WHO,
    how: ['Den som ritar tittar på ordet i smyg.', 'Rita med fingret. Bokstäver och siffror är förbjudna.', 'Den som gissar rätt ritar nästa gång.'] },
  { id: 'hetpotatis', icon: 'bolt', name: 'Het potatis', desc: 'Säg något som passar och skicka vidare telefonen innan det smäller.', min: 3, max: 12, mins: 10, ages: [7, 13, 18], from: 7, pick: WHO,
    how: ['Telefonen visar ett ämne och börjar ticka.', 'Säg något som passar och ge telefonen till nästa.', 'Den som håller i telefonen när det smäller får en minuspoäng.'] },
  { id: 'blixten', icon: 'clock', name: 'Blixtfingret', desc: 'Lägg telefonen mellan er. Den som trycker först när blixten kommer tar poängen.', min: 2, max: 4, mins: 5, ages: [7, 13, 18], from: 7,
    pick: { title: 'Hur många är ni?', of: [['2', '2'], ['3', '3'], ['4', '4']] },
    how: ['Alla väljer en egen ruta på skärmen.', 'Vänta på blixten. Andra bilder är till för att luras.', 'Trycker du för tidigt är du ute den rundan. Först till fem vinner.'] },
  { id: 'fingret', icon: 'spark', name: 'Vem blir det?', desc: 'Alla sätter ett finger på skärmen. Telefonen väljer en, som får ett uppdrag.', min: 2, max: 5, mins: 10, ages: [7, 13, 18], from: 7, pick: WHO,
    how: ['Lägg telefonen på bordet.', 'Alla sätter ett finger på skärmen och håller kvar.', 'Den som telefonen väljer gör uppdraget. Ni får alltid säga nej och ta ett nytt.'] },
  { id: 'kanntiden', icon: 'bell', name: 'Känn tiden', desc: 'Stoppa klockan på exakt rätt sekund. Den försvinner efter en liten stund.', min: 2, max: 8, mins: 5, ages: [7, 13, 18], from: 7, names: 'need',
    how: ['Alla får samma mål, till exempel åtta sekunder.', 'Starta klockan. Efter två sekunder göms den.', 'Tryck på stopp när du tror att tiden är inne. Närmast vinner.'] },
];
export const isFun = (id) => FUN.some((g) => g.id === id);

let c = null; // { P, el, draw, esc, shuffle, showing, lang } från games.js
let timers = [], raf = 0, off = [];
let hold = 0; // efter ett snabbt tryck: klicket som följer får inte träffa knappen som just dök upp
const texts = {};
export const initFun = (ctx) => { c = ctx; };
export async function loadFun(l) {
  if (texts[l]) { texts.now = texts[l]; return; }
  try { texts[l] = (await import(`./games/fun-${l}.js?v=1`)).default; } catch (e) { if (l === 'en') throw e; return loadFun('en'); }
  texts.now = texts[l];
}
const rnd = (n) => Math.floor(Math.random() * n);
const say = (s) => `<span class="no-i18n">${c.esc(s)}</span>`;
const vibrate = (p) => navigator.vibrate?.(p);
const $ = (q) => c.el()?.querySelector(q);
// Allt som händer om en stund hör till spelet som pågår. funStop slänger det.
function after(ms, fn) { const P = c.P(), id = setTimeout(() => { if (c.P() === P) fn(); }, ms); timers.push(id); }
function frames(fn) { const P = c.P(); let was = performance.now(); const go = (now) => { if (c.P() !== P) return; const dt = Math.min(now - was, 60); was = now; raf = requestAnimationFrame(go); fn(dt, now); }; raf = requestAnimationFrame(go); }
export function funStop() { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); raf = 0; off.forEach((f) => f()); off = []; hush(); }
// Drar ur en blandad hög, så att samma sak inte kommer igen förrän alla har visats.
const bags = {};
function take(key, list) { const k = `${c.lang()}:${key}`; if (!bags[k]?.length) bags[k] = c.shuffle(list.map((_, i) => i)); return list[bags[k].pop()]; }

// ---------- Ljud, gjort i telefonen ----------

let ac = null, tune = null;
function audio() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch { /* utan ljud */ } return ac; }
function tone(f, ms = 200, { type = 'sine', vol = 0.25, at = 0, to = 0, out = null } = {}) {
  if (!ac) return;
  const s = (at || ac.currentTime), e = s + ms / 1000, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, e);
  g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, e);
  o.connect(g).connect(out || ac.destination); o.start(s); o.stop(e + 0.02);
}
const good = () => { tone(660, 120); if (ac) tone(990, 200, { at: ac.currentTime + 0.1 }); };
const bad = () => tone(200, 260, { type: 'triangle', to: 130 });
function boom() { tone(140, 900, { type: 'sawtooth', vol: 0.4, to: 28 }); tone(70, 700, { type: 'square', vol: 0.25, to: 25 }); }
function hush() { if (tune) { try { tune.gain.gain.cancelScheduledValues(0); tune.gain.gain.value = 0; tune.gain.disconnect(); } catch { /* ok */ } clearInterval(tune.id); tune = null; } }
// En glad slinga med ny melodi varje gång: bas på slagen, melodi i pentatonisk skala.
function play() {
  hush();
  if (!audio()) return;
  const gain = ac.createGain(); gain.gain.value = 0.9; gain.connect(ac.destination);
  const scale = [523, 587, 659, 784, 880, 1047], bass = [[131, 175, 196, 131], [131, 110, 147, 196], [131, 196, 175, 196]][rnd(3)], step = 60 / (112 + rnd(30)) / 2;
  const tuneOf = () => { let at = rnd(6); return Array.from({ length: 16 }, (_, i) => { at = Math.max(0, Math.min(5, at + rnd(5) - 2)); return i % 2 && rnd(3) === 0 ? 0 : scale[at]; }); };
  const a = tuneOf(), b = tuneOf(), song = [...a, ...a, ...b, ...a];
  let i = 0, next = ac.currentTime + 0.05;
  const fill = () => { while (next < ac.currentTime + 0.35) { const n = song[i % song.length], low = bass[Math.floor(i / 4) % 4]; if (n) tone(n, step * 850, { type: 'triangle', vol: 0.2, at: next, out: gain }); tone(i % 2 ? low * 2 : low, step * 800, { type: 'square', vol: 0.07, at: next, out: gain }); if (i % 2) tone(6000, 30, { type: 'square', vol: 0.02, at: next, out: gain }); next += step; i++; } };
  tune = { gain, id: setInterval(fill, 100) }; fill();
}

// ---------- Djurkören ----------

const CHOIR = [['🐮', 262, 'sawtooth'], ['🐸', 392, 'square'], ['🐷', 330, 'triangle'], ['🐥', 523, 'sine']];
function sing(i, ms = 380) {
  const b = $(`[data-g="f-sing"][data-v="${i}"]`);
  tone(CHOIR[i][1], ms, { type: CHOIR[i][2], vol: CHOIR[i][2] === 'sawtooth' || CHOIR[i][2] === 'square' ? 0.12 : 0.3 });
  b?.classList.add('lit'); after(ms - 60, () => b?.classList.remove('lit'));
}
function choirShow(more) {
  const P = c.P();
  if (more) P.seq.push(rnd(4));
  P.step = 'show'; P.pos = 0; c.draw();
  const gap = Math.max(420, 720 - P.seq.length * 25);
  P.seq.forEach((a, i) => after(700 + i * gap, () => sing(a, gap - 110)));
  after(700 + P.seq.length * gap, () => { P.step = 'play'; c.draw(); });
}
const viewChoir = (P) => {
  const n = P.seq.length;
  if (P.step === 'end') return result('🎶', n > 8 ? 'Vilken kör!' : 'Bra sjunget!', `<p><span>Så många djur i rad:</span> <b class="no-i18n">${n - 1}</b></p>`, 'Sjung igen');
  const line = { ready: 'Tryck på Börja när ni är redo.', show: 'Lyssna …', play: 'Nu är det er tur!', oops: 'Nästan! Lyssna en gång till.' }[P.step];
  return `<p class="spel-hint" aria-live="polite">${line}</p><div class="fun-choir ${P.step === 'play' ? '' : 'wait'}">${CHOIR.map(([e], i) => `<button type="button" class="no-i18n a${i}" data-g="f-sing" data-v="${i}">${e}</button>`).join('')}</div>
    <p class="fun-hearts no-i18n" role="img" aria-label="${P.lives}/3">${'❤️'.repeat(P.lives)}${'🤍'.repeat(3 - P.lives)}</p><div class="spel-foot">${P.step === 'ready' ? '<button type="button" class="primary" data-g="f-go">Börja</button>' : ''}</div>`;
};

// ---------- Stoppdansen ----------

const POSES = ['🦩', '🌳', '🦸', '🐻', '🤖', '🐸', '🗿', '🐒', '👑', '✈️', '🐈', '👻'];
function dance() {
  const P = c.P(); P.step = 'dance'; c.draw(); play();
  after(6000 + rnd(10000), () => { hush(); vibrate(120); const i = take('pose', POSES.map((_, k) => k)); P.pose = [POSES[i], texts.now.pose[i]]; P.step = 'freeze'; c.draw(); });
}
const viewDance = (P) => (P.step === 'freeze'
  ? `<div class="spel-say big fun-ice" aria-live="assertive"><p class="spel-who">Frys!</p><p class="fun-huge no-i18n" aria-hidden="true">${P.pose[0]}</p><p class="spel-text">${say(P.pose[1])}</p></div><div class="spel-foot"><button type="button" class="primary" data-g="f-go">Dansa vidare</button></div>`
  : `<div class="spel-say big">${P.step === 'dance' ? '<p class="fun-huge fun-dance no-i18n" aria-hidden="true">💃🕺</p><p class="spel-text">Dansa!</p>' : '<p class="fun-huge no-i18n" aria-hidden="true">🎵</p><p class="spel-text">Är alla redo?</p><p class="meta">Höj ljudet på telefonen.</p>'}</div><div class="spel-foot">${P.step === 'dance' ? '' : '<button type="button" class="primary" data-g="f-go">Starta musiken</button>'}</div>`);

// ---------- Bubbeljakten ----------

const ZOO = ['🐶', '🐱', '🐰', '🦊', '🐼', '🦁', '🐵', '🐧'];
function bubbles() {
  const P = c.P(); Object.assign(P, { step: 'go', hits: 0, left: 45000, want: rnd(8), streak: 0 }); c.draw();
  const box = $('.fun-sea'), list = []; let wait = 0, id = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.6 : 1;
  const down = (e) => {
    const b = e.target.closest('.fun-bubble'); if (!b) return; e.preventDefault();
    const o = list.find((a) => a.el === b); if (!o || o.gone) return;
    if (o.a !== P.want) { bad(); b.classList.remove('no'); b.getBoundingClientRect(); b.classList.add('no'); return; }
    o.gone = true; b.classList.add('pop'); tone(500 + rnd(500), 90, { to: 1400 }); setTimeout(() => b.remove(), 180);
    P.hits++; $('.fun-hits').textContent = P.hits;
    if (++P.streak >= 5) { P.streak = 0; P.want = (P.want + 1 + rnd(7)) % 8; const w = $('.fun-want'); w.textContent = ZOO[P.want]; good(); w.classList.remove('new'); w.getBoundingClientRect(); w.classList.add('new'); }
  };
  box.addEventListener('pointerdown', down);
  frames((dt) => {
    if (!box.isConnected) return;
    const w = box.clientWidth, h = box.clientHeight, size = 76;
    P.left -= dt; wait -= dt;
    if (P.left <= 0) { funStop(); P.step = 'end'; good(); return c.draw(true); }
    $('.spel-bar i').style.width = `${(P.left / 45000) * 100}%`;
    if (wait <= 0 && list.length < 9) {
      wait = 420 + rnd(380);
      const el = document.createElement('button'), a = rnd(5) < 2 || !list.some((o) => o.a === P.want) ? P.want : rnd(8);
      el.type = 'button'; el.className = `fun-bubble no-i18n b${id++ % 4}`; el.textContent = ZOO[a]; box.append(el);
      list.push({ el, a, x: rnd(Math.max(1, w - size)), y: h, v: (55 + rnd(55)) * calm, s: rnd(100) });
    }
    for (const o of list) { o.y -= (o.v * dt) / 1000; if (!o.gone) o.el.style.transform = `translate(${o.x + Math.sin((o.y + o.s) / 40) * 8}px,${o.y}px)`; }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].gone || list[i].y < -size) { if (!list[i].gone) list[i].el.remove(); list.splice(i, 1); }
  });
}
const viewBubbles = (P) => {
  if (P.step === 'end') return result('🫧', 'Bra poppat!', `<p><span>Så många bubblor:</span> <b class="no-i18n">${P.hits}</b></p>`, 'Poppa igen');
  if (P.step !== 'go') return start1('🫧', 'Redo att poppa?');
  return `<div class="spel-bar" aria-hidden="true"><i style="width:100%"></i></div><p class="fun-top"><span>Poppa</span> <b class="fun-want no-i18n">${ZOO[P.want]}</b> <b class="fun-hits no-i18n">0</b></p><div class="fun-sea"></div>`;
};

// ---------- Hitta paren ----------

const PAIRS = ['🍓', '🚀', '🐙', '🌈', '⚽', '🦋', '🍦', '🎸', '🐢', '🌻'];
function pairs(P) { const n = Number(P.pick) / 2, l = c.shuffle(PAIRS).slice(0, n); Object.assign(P, { step: 'go', cards: c.shuffle([...l, ...l]).map((e) => ({ e })), up: [], tries: 0, turn: 0, won: P.names.map(() => 0) }); }
function flip(v) {
  const P = c.P(), k = P.cards[v];
  if (P.up.length > 1 || k.up || k.done) return;
  audio(); k.up = true; P.up.push(k); tone(440, 80); c.draw();
  if (P.up.length < 2) return;
  P.tries++;
  const [a, b] = P.up, same = a.e === b.e;
  after(same ? 450 : 1100, () => {
    a.up = b.up = false; P.up = [];
    if (same) { a.done = b.done = true; P.won[P.turn]++; good(); if (P.cards.every((o) => o.done)) P.step = 'end'; } else P.turn = (P.turn + 1) % Math.max(1, P.names.length);
    c.draw();
  });
}
const viewPairs = (P) => {
  const many = P.names.length > 1;
  if (P.step === 'end') return result('🎉', 'Alla par är hittade!', many ? board(P.names.map((n, i) => [n, P.won[i]]).sort((a, b) => b[1] - a[1])) : `<p><span>Så många försök:</span> <b class="no-i18n">${P.tries}</b></p>`, 'Spela igen');
  return `${many ? `<p class="spel-hint"><b>${say(P.names[P.turn])}</b> <span class="no-i18n">(${P.won[P.turn]})</span></p>` : `<p class="spel-hint"><span>Försök:</span> <span class="no-i18n">${P.tries}</span></p>`}
    <div class="fun-pairs n${P.cards.length}">${P.cards.map((k, i) => `<button type="button" class="no-i18n ${k.done ? 'done' : k.up ? 'up' : ''}" data-g="f-flip" data-v="${i}" aria-label="${i + 1}${k.up || k.done ? ` ${k.e}` : ''}">${k.up || k.done ? k.e : ''}</button>`).join('')}</div>`;
};

// ---------- Vad är jag? ----------

const SECONDS = 60;
function headUp() {
  const P = c.P(); let n = 3;
  P.step = 'count'; P.list = []; P.n = n; c.draw(); tone(440, 120);
  const tick = () => { if (--n) { P.n = n; c.draw(); tone(440, 120); after(1000, tick); } else headGo(); };
  after(1000, tick);
}
function headGo() {
  const P = c.P(); P.step = 'go'; P.end = performance.now() + SECONDS * 1000; P.word = take(`ord-${P.pick}`, texts.now.ord[P.pick]); good(); c.draw();
  // Lutningen: hur mycket skärmen är vänd uppåt (1) eller neråt (-1). Telefonen måste rätas upp mellan orden.
  let ready = false;
  const tilt = (e) => { if (e.beta == null) return; const up = Math.cos(e.beta * Math.PI / 180) * Math.cos(e.gamma * Math.PI / 180); if (Math.abs(up) < 0.35) ready = true; else if (ready && Math.abs(up) > 0.72) { ready = false; answer(up < 0); } };
  addEventListener('deviceorientation', tilt); off.push(() => removeEventListener('deviceorientation', tilt));
  countdown(SECONDS, () => { P.step = 'sum'; vibrate([80, 60, 80]); bad(); c.draw(true); });
}
function answer(ok) {
  const P = c.P(); if (P?.step !== 'go') return;
  P.list.push([P.word, ok]); if (ok) { good(); vibrate(60); } else tone(260, 120);
  P.word = take(`ord-${P.pick}`, texts.now.ord[P.pick]); c.draw();
}
// Nedräkning med siffra i .fun-clock. Sista fem sekunderna hörs.
function countdown(sec, done) {
  const P = c.P(), end = performance.now() + sec * 1000; let was = sec;
  P.left = sec;
  const tick = () => { P.left = Math.max(0, Math.ceil((end - performance.now()) / 1000)); const el = $('.fun-clock'); if (el) el.textContent = P.left; if (P.left <= 0) return done(); if (P.left < 6 && P.left !== was) tone(880, 60); was = P.left; after(200, tick); };
  after(200, tick);
}
const viewHead = (P) => {
  if (P.step === 'count') return `<div class="spel-say big"><p>Håll telefonen mot pannan</p><p class="fun-huge no-i18n">${P.n}</p></div>`;
  if (P.step === 'go') return `<p class="fun-clock no-i18n">${P.left}</p><div class="spel-say big"><p class="spel-text fun-word">${say(P.word)}</p></div><div class="fun-two"><button type="button" class="fun-no" data-g="f-pass">Hoppa över</button><button type="button" class="fun-yes" data-g="f-right">Rätt!</button></div>`;
  if (P.step === 'sum') return result('👏', 'Tiden är slut!', `<p><span>Antal rätt:</span> <b class="no-i18n">${P.list.filter(([, ok]) => ok).length}</b></p><ul class="fun-words">${P.list.map(([w, ok]) => `<li class="${ok ? 'ok' : ''} no-i18n">${ok ? '✓' : '–'} ${c.esc(w)}</li>`).join('')}</ul>`, 'Nästa spelare');
  return start1('🤔', 'Vem ska gissa?', 'Börja', 'Håll telefonen mot pannan när nedräkningen börjar.');
};

// ---------- Rita ordet ----------

const INKS = ['#1c1c1e', '#d63a2f', '#1f6fd1', '#1e8a4c', '#e59a12'];
function sketch() {
  const P = c.P(); P.step = 'draw'; c.draw(true);
  const el = $('canvas'), box = el.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1);
  el.width = box.width * r; el.height = box.height * r;
  const g = el.getContext('2d'); g.scale(r, r); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INKS[0];
  P.g = g; let on = null, last = null;
  // Ytan kan ha flyttats eller ändrat storlek sedan den ritades.
  const at = (e) => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) * box.width / b.width, (e.clientY - b.top) * box.height / b.height]; };
  el.addEventListener('pointerdown', (e) => { if (on != null) return; e.preventDefault(); on = e.pointerId; el.setPointerCapture(on); last = at(e); g.beginPath(); g.moveTo(...last); g.lineTo(last[0] + 0.1, last[1]); g.stroke(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId !== on) return; for (const q of e.getCoalescedEvents?.() || [e]) { const p = at(q); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; } });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, (e) => { if (e.pointerId === on) on = null; });
  countdown(90, () => { P.step = 'sum'; P.ok = false; bad(); vibrate(200); c.draw(true); });
}
const viewDraw = (P) => {
  if (P.step === 'see') return `<div class="spel-say big"><p class="spel-who">Rita det här</p><p class="spel-text">${say(P.word)}</p></div><div class="spel-foot"><button type="button" class="primary" data-g="f-draw">Börja rita</button><button type="button" class="link" data-g="f-word">Byt ord</button></div>`;
  if (P.step === 'draw') return `<div class="fun-inks"><span class="fun-clock no-i18n">${P.left ?? 90}</span>${INKS.map((k, i) => `<button type="button" class="no-i18n ${i ? '' : 'on'}" style="--ink-c:${k}" data-g="f-ink" data-v="${i}" aria-label="${i + 1}"></button>`).join('')}<button type="button" class="link inline" data-g="f-clear">Rensa</button></div><canvas class="fun-paper"></canvas><div class="spel-foot"><button type="button" class="primary" data-g="f-right">Någon gissade rätt!</button></div>`;
  if (P.step === 'sum') return result(P.ok ? '🎉' : '⏰', P.ok ? 'Rätt gissat!' : 'Tiden är slut!', `<p>Ordet var</p><p class="spel-text">${say(P.word)}</p>`, 'Nästa som ritar');
  return `<div class="spel-say big"><p class="fun-huge no-i18n" aria-hidden="true">✏️</p><p class="spel-text">Ge telefonen till den som ska rita</p><p class="meta">Se till att ingen annan tittar.</p></div><div class="spel-foot"><button type="button" class="primary" data-g="f-go">Visa ordet</button></div>`;
};

// ---------- Het potatis ----------

function potato() {
  const P = c.P(), long = 14000 + rnd(24000), t0 = performance.now(); P.step = 'go'; P.topic = take(`amne-${P.pick}`, texts.now.amne[P.pick]); c.draw();
  const tick = () => { const left = 1 - (performance.now() - t0) / long; if (left <= 0) { P.step = 'boom'; boom(); vibrate([300, 80, 300]); return c.draw(); } tone(left < 0.3 ? 1000 : 760, 40, { type: 'square', vol: 0.1 }); after(240 + 760 * left, tick); };
  after(500, tick);
}
const viewPotato = (P) => {
  if (P.step === 'go') return `<div class="spel-say big" aria-live="polite"><p class="fun-huge fun-shake no-i18n" aria-hidden="true">🥔</p><p class="spel-text">${say(P.topic)}</p><p class="meta">Säg något som passar och skicka vidare!</p></div>`;
  if (P.step === 'boom') return result('💥', 'Pang!', '<p>Den som håller i telefonen får en minuspoäng.</p>', 'Ny runda');
  return start1('🥔', 'Sätt er i en ring', 'Börja', 'Ämnet visas när ni trycker på Börja.');
};

// ---------- Blixtfingret ----------

const LURES = ['🥕', '🐌', '🍌', '🎈', '🌂', '🧦'];
function strike() {
  const P = c.P(); P.step = 'wait'; P.sign = ''; P.out = []; P.won = -1; c.draw();
  let lures = rnd(4);
  const next = () => after(900 + rnd(1900), () => { if (lures-- > 0) { P.sign = LURES[rnd(LURES.length)]; tone(300, 60); c.draw(); after(800, () => { P.sign = ''; c.draw(); next(); }); } else { P.sign = '⚡'; P.step = 'hit'; tone(1200, 90, { type: 'square', vol: 0.12 }); c.draw(); } });
  next();
}
function slam(i) {
  const P = c.P();
  if (!['wait', 'hit'].includes(P.step) || P.out.includes(i)) return;
  if (P.step === 'wait') { P.out.push(i); bad(); c.draw(); if (P.out.length === P.score.length) { funStop(); after(1100, strike); } return; }
  P.won = i; P.score[i]++; good(); vibrate(60);
  if (P.score[i] >= 5) { P.step = 'end'; return c.draw(); }
  P.step = 'point'; c.draw(); after(1500, strike);
}
const viewStrike = (P) => {
  const n = P.score.length;
  if (P.step === 'ready') return start1('⚡', 'Lägg telefonen mellan er', 'Börja');
  return `<div class="fun-zones n${n}">${P.score.map((s, i) => `<button type="button" class="z${i} ${i < Math.floor(n / 2) ? 'turned' : ''} ${P.out.includes(i) ? 'out' : ''} ${P.won === i ? 'won' : ''}" data-zone="${i}"><span class="fun-sign no-i18n">${P.step === 'end' ? (P.won === i ? '🏆' : '👏') : P.won === i ? '⭐' : P.sign}</span>${P.out.includes(i) ? '<small>För tidigt!</small>' : ''}<b class="no-i18n">${s}</b></button>`).join('')}</div>${P.step === 'end' ? '<div class="spel-foot"><button type="button" class="primary" data-g="f-over">Spela igen</button></div>' : ''}`;
};

// ---------- Vem blir det? ----------

function touchPad() {
  const pad = $('.fun-pad'), P = c.P(); if (!pad) return;
  const on = new Map(); let turn = 0;
  const place = (o, e) => { const b = pad.getBoundingClientRect(); o.style.transform = `translate(${e.clientX - b.left}px,${e.clientY - b.top}px)`; };
  const again = () => { const mine = ++turn; pad.classList.toggle('held', on.size > 1); if (on.size > 1) after(2200, () => { if (mine === turn) choose(); }); };
  const choose = () => {
    const l = [...on.values()], w = l[rnd(l.length)]; turn++; P.done = true;
    l.forEach((o) => o.classList.add(o === w ? 'win' : 'lose')); good(); vibrate(150);
    after(1300, () => { P.card = take(`uppdrag-${P.pick}`, texts.now.uppdrag[P.pick]); P.step = 'card'; c.draw(); });
  };
  pad.addEventListener('pointerdown', (e) => { if (P.done) return; e.preventDefault(); audio(); const o = document.createElement('i'); o.className = `f${on.size % 5}`; pad.append(o); place(o, e); on.set(e.pointerId, o); try { pad.setPointerCapture(e.pointerId); } catch { /* ok */ } tone(330 + on.size * 70, 90); again(); });
  pad.addEventListener('pointermove', (e) => { const o = on.get(e.pointerId); if (o) place(o, e); });
  for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, (e) => { const o = on.get(e.pointerId); if (!o || P.done) return; o.remove(); on.delete(e.pointerId); again(); });
}
const viewFinger = (P) => (P.step === 'card'
  ? `<div class="spel-say big" aria-live="polite"><p class="spel-who">Du blev vald!</p><p class="spel-text">${say(P.card)}</p></div><div class="spel-foot"><button type="button" class="primary" data-g="f-go">Välj en ny</button><button type="button" class="link" data-g="f-card">Byt uppdrag</button></div>`
  : `<div class="fun-pad"><p>Sätt varsitt finger här och håll kvar</p></div><p class="meta">Behöver en pekskärm och minst två fingrar.</p>`);

// ---------- Känn tiden ----------

const secs = (ms) => new Intl.NumberFormat(c.lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(ms / 1000);
function clockGo() {
  const P = c.P(); P.step = 'run'; P.t0 = performance.now(); c.draw(); tone(660, 100);
  frames(() => { const ms = performance.now() - P.t0, el = $('.fun-time'); if (el) el.textContent = ms < 2000 ? secs(ms) : '?'; });
}
function clockStop() { const P = c.P(); if (P.step !== 'run' || performance.now() - P.t0 < 400) return; P.times[P.i] = performance.now() - P.t0; funStop(); good(); vibrate(40); P.step = 'stopped'; c.draw(); }
const viewClock = (P) => {
  const goal = `<p><span>Målet är</span> <b class="no-i18n">${P.goal} s</b></p>`;
  if (P.step === 'sum') return `<div class="spel-say big">${goal}<p class="spel-who">Närmast</p><p class="spel-text">${say(P.rank[0][0])}</p>${board(P.rank.map(([n, ms]) => [n, secs(ms)]), true)}</div><div class="spel-foot"><button type="button" class="primary" data-g="f-over">Ny runda</button></div>`;
  if (P.step === 'stopped') return `<div class="spel-say big">${goal}<p class="fun-time no-i18n">${secs(P.times[P.i])}</p></div><div class="spel-foot"><button type="button" class="primary" data-g="f-next">${P.i + 1 < P.names.length ? 'Nästa spelare' : 'Visa vem som var närmast'}</button></div>`;
  return `<div class="spel-say big"><p class="spel-who">${say(P.names[P.i])}</p>${goal}<p class="fun-time no-i18n">${secs(0)}</p></div><div class="spel-foot">${P.step === 'run' ? '<button type="button" class="primary fun-stop" data-stop>Stopp!</button>' : '<button type="button" class="primary" data-g="f-go">Starta klockan</button>'}</div>`;
};

// ---------- Gemensamt ----------

const start1 = (emo, title, btn = 'Börja', note = '') => `<div class="spel-say big"><p class="fun-huge no-i18n" aria-hidden="true">${emo}</p><p class="spel-text">${title}</p>${note ? `<p class="meta">${note}</p>` : ''}</div><div class="spel-foot"><button type="button" class="primary" data-g="f-go">${btn}</button></div>`;
const result = (emo, title, body, btn) => `<div class="spel-say big" aria-live="polite"><p class="fun-huge no-i18n" aria-hidden="true">${emo}</p><p class="spel-text">${title}</p>${body}</div><div class="spel-foot"><button type="button" class="primary" data-g="f-over">${btn}</button></div>`;
const board = (l, first) => `<ol class="spel-board">${l.map(([n, v], i) => `<li class="${first ? (i ? '' : 'top') : v === l[0][1] && v ? 'top' : ''}">${say(n)}<b class="no-i18n">${v}</b></li>`).join('')}</ol>`;
const newGoal = (P) => Object.assign(P, { step: 'ready', i: 0, times: [], goal: 5 + rnd(8) });
// make: läget från början. go: Börja. view: det som visas. mounted: körs när det har ritats.
const G = {
  djurkoren: { make: (P) => Object.assign(P, { seq: [], lives: 3, step: 'ready' }), go: () => choirShow(true), view: viewChoir },
  stoppdansen: { make: (P) => { P.step = 'ready'; }, go: dance, view: viewDance },
  bubblor: { make: (P) => { P.step = 'ready'; }, go: bubbles, view: viewBubbles },
  paren: { make: pairs, view: viewPairs },
  vadarjag: { make: (P) => { P.step = 'ready'; }, view: viewHead,
    go: () => { const ask = window.DeviceOrientationEvent?.requestPermission; if (ask) ask.call(DeviceOrientationEvent).catch(() => {}).then(() => { if (c.showing() && c.P()?.step === 'ready') headUp(); }); else headUp(); } },
  ritaordet: { make: (P) => { P.step = 'ready'; }, go: () => { const P = c.P(); P.word = take(`ord-${P.pick}`, texts.now.ord[P.pick]); P.step = 'see'; c.draw(); }, view: viewDraw },
  hetpotatis: { make: (P) => { P.step = 'ready'; }, go: potato, view: viewPotato },
  blixten: { make: (P) => Object.assign(P, { step: 'ready', score: Array(Number(P.pick)).fill(0), out: [], won: -1, sign: '' }), go: strike, view: viewStrike },
  fingret: { make: (P) => Object.assign(P, { step: 'pad', done: false }), go: () => { Object.assign(c.P(), { step: 'pad', done: false }); c.draw(); }, view: viewFinger, mounted: (P) => { if (P.step === 'pad') touchPad(); } },
  kanntiden: { make: newGoal, go: clockGo, view: viewClock },
};
export function funStart(id) { funStop(); audio(); const P = c.P(); P.fun = id; G[id].make(P); c.draw(true); }
export const viewFun = (id) => G[id].view(c.P());
export const funMounted = () => { const P = c.P(); if (P?.fun) G[P.fun].mounted?.(P); };
// Man går till en annan flik eller släcker telefonen: rundan som pågick börjar om när man kommer tillbaka, poängen är kvar.
export function funPause() {
  const P = c.P(); funStop(); if (!P?.fun) return;
  if (P.fun === 'djurkoren' && P.step !== 'end') { P.seq = P.seq.slice(0, -1); P.step = 'ready'; }
  else if (P.fun === 'paren') { if (P.step === 'go') { P.up.forEach((k) => { k.up = false; }); P.up = []; if (P.cards.every((k) => k.done)) P.step = 'end'; } }
  else if (P.fun === 'fingret') { if (P.step === 'pad') P.done = false; }
  else if (!['end', 'sum', 'card', 'stopped', 'boom', 'freeze', 'see'].includes(P.step)) P.step = 'ready';
}
const A = {
  'f-go': () => { audio(); const P = c.P(); funStop(); G[P.fun].go(); },
  'f-over': () => funStart(c.P().fun),
  'f-sing': (v) => {
    const P = c.P(); if (P.step !== 'play') return;
    sing(Number(v), 260);
    if (P.seq[P.pos] !== Number(v)) { P.lives--; bad(); P.step = P.lives ? 'oops' : 'end'; return after(350, () => { c.draw(); if (P.lives) after(1100, () => choirShow(false)); }); }
    if (++P.pos === P.seq.length) { P.step = 'wait'; after(500, () => { good(); choirShow(true); }); }
  },
  'f-flip': (v) => flip(Number(v)),
  'f-right': () => { const P = c.P(); if (P.fun === 'vadarjag') return answer(true); funStop(); P.ok = true; P.step = 'sum'; good(); c.draw(true); },
  'f-pass': () => answer(false),
  'f-draw': sketch,
  'f-word': () => G.ritaordet.go(),
  'f-ink': (v, b) => { c.P().g.strokeStyle = INKS[v]; b.parentElement.querySelectorAll('.on').forEach((o) => o.classList.remove('on')); b.classList.add('on'); },
  'f-clear': () => { const el = $('canvas'); c.P().g.clearRect(0, 0, el.width, el.height); },
  'f-card': () => { const P = c.P(); P.card = take(`uppdrag-${P.pick}`, texts.now.uppdrag[P.pick]); c.draw(); },
  'f-next': () => { const P = c.P(); if (++P.i < P.names.length) P.step = 'ready'; else { P.rank = P.names.map((n, i) => [n, P.times[i]]).sort((a, b) => Math.abs(a[1] - P.goal * 1000) - Math.abs(b[1] - P.goal * 1000)); P.step = 'sum'; } c.draw(true); },
};
export const funAct = (k, v, b) => { if (performance.now() > hold) A[k]?.(v, b); };
// Där det gäller att vara snabb räknas trycket när fingret landar.
export function funDown(e) {
  const z = e.target.closest('[data-zone]'); if (z) { e.preventDefault(); const was = c.P().step; slam(Number(z.dataset.zone)); if (was !== 'end' && c.P().step === 'end') hold = performance.now() + 700; return; }
  if (e.target.closest('[data-stop]')) { e.preventDefault(); clockStop(); hold = performance.now() + 500; }
}
// Tangentbord och skärmläsare ger bara ett klick.
export function funClick(e) { if (e.detail === 0) funDown(e); }
