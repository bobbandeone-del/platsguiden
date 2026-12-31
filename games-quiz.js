// Vem sa det? Alla svarar på frågor om sig själva, svaren blandas och de andra gissar vem som har skrivit vad.
// Två sätt: en telefon som skickas runt (inget sparas utanför telefonens minne), eller alla på sin egen telefon via ett quizrum:
//   quizrooms/{KOD}              det alla ser: spelare, frågan just nu, gissningar och poäng. Koden är inbjudan
//   quizrooms/{KOD}/secret/{id}  en spelares svar. Bara värden kan läsa dem, tills de visas i quizet
// Rummet slutar gälla efter ett dygn. Värden tar bort det när spelet är slut, och Firestore städar efter fältet expires (TTL).
// Värdens telefon sköter quizet. tv.html visar samma rum på en tv.

let x = null; // från games.js
const esc = (s) => x.esc(s);
const LIFE = 24 * 3600e3, PER = [2, 3, 4], KEY = 'spel-quiz';
export const CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const rand = (n, abc) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (b) => abc[b % abc.length]).join('');
const newCode = () => rand(6, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789');
const newPid = () => `p${rand(9, 'abcdefghjkmnpqrstuvwxyz23456789')}`;

// Q.mode: 'one' = en telefon. 'new', 'join' och 'room' = på nätet.
let Q = null;
export function initQuiz(ctx) { x = ctx; }

export const quizStored = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.at > Date.now() - LIFE ? s : null; } catch { return null; } };
const store = (s) => { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); };
const uid = () => x.cloud.account.user?.uid;

export function quizStart(mode, pool) {
  stop();
  Q = mode === 'one' ? { mode, step: 'names', pool, per: 3, names: [...x.names()], msg: '' } : { mode: 'new', pool, per: 3, msg: '' };
  x.draw(true);
}
// Ett quiz med namn eller svar, eller ett rum man är med i. Inte bara startsidan för det.
export const quizOngoing = () => !!Q && !Q.gone && (Q.mode === 'room' || (Q.mode === 'one' && !['names', 'end'].includes(Q.step)));
export function quizLeave() { quizFront(false); stop(); Q = null; }
export function quizBack() {
  // Mitt i ett quiz på en telefon skulle svaren försvinna, så då krävs två tryck.
  if (Q?.mode === 'one' && Q.step !== 'names' && Q.step !== 'end' && !Q.sure) { Q.sure = true; Q.msg = 'Tryck på tillbaka en gång till för att avsluta. Då försvinner svaren.'; return x.draw(); }
  quizEnd();
}
export function quizEnd() { const id = Q?.mode === 'room' ? 'list' : 'game'; quizLeave(); x.leave(id); }
const fail = (e) => { console.warn('Quiz', e); if (Q) { Q.busy = false; Q.msg = 'Det gick inte. Kontrollera nätet och försök igen.'; x.draw(); } };

// ---------- Gemensamt ----------

const stepsBar = (i, n) => `<div class="spel-bar" aria-hidden="true"><i style="width:${((i + 1) / n) * 100}%"></i></div>`;
const note = () => (Q.msg ? `<p class="spel-err" role="alert">${Q.msg}</p>` : '');
const perForm = () => `<div class="spel-box"><h2>Frågor per person</h2><div class="chips">${PER.map((n) => `<button type="button" class="chip ${Q.per === n ? 'on' : ''}" aria-pressed="${Q.per === n}" data-g="per" data-v="${n}">${n}</button>`).join('')}</div></div>`;
const answerForm = (q, i, n) => `${stepsBar(i, n)}<form data-gform="answer" class="spel-say big"><p class="spel-who"><span>Fråga</span> ${i + 1}/${n}</p><p class="spel-text no-i18n">${esc(q)}</p>
  <textarea name="answer" rows="3" maxlength="160" required placeholder="Ditt svar" aria-label="Ditt svar"></textarea><p class="meta">Skriv så att det inte är alltför lätt att gissa att det är du.</p>${note()}
  <button class="primary">${i + 1 < n ? 'Nästa fråga' : 'Klar'}</button><button type="button" class="link" data-g="other">Byt fråga</button></form>`;
const quote = (a) => `<p class="spel-ask no-i18n">${esc(a.q)}</p><p class="spel-text spel-quote no-i18n">${esc(a.t)}</p>`;
// score: [[namn, poäng]]
const board = (l) => { const s = [...l].sort((a, b) => b[1] - a[1]); return `<ol class="spel-board">${s.map(([n, p]) => `<li class="${p === s[0][1] && p > 0 ? 'top' : ''}"><span class="no-i18n">${esc(n)}</span><b>${p}</b></li>`).join('')}</ol>`; };
const pick = (used) => { const l = Q.pool.filter((q) => !used.includes(q)), from = l.length ? l : Q.pool; return from[Math.floor(Math.random() * from.length)]; };
const draft = () => { Q.mine = []; for (let i = 0; i < Q.per; i++) Q.mine.push({ q: pick([...(Q.used || []), ...Q.mine.map((a) => a.q)]), t: '' }); Q.a = 0; };

// ---------- En telefon ----------

function oneView() {
  const n = Q.names, a = Q.quiz?.[Q.i], all = a && n.length;
  if (Q.step === 'names') return `<div class="spel-box"><h2>Vilka är med?</h2>${n.length ? `<ul class="spel-names">${n.map((v, i) => `<li><span class="no-i18n">${esc(v)}</span><button type="button" data-g="q-del" data-v="${i}" aria-label="Ta bort">✕</button></li>`).join('')}</ul>` : ''}
      ${n.length < 12 ? '<form data-gform="who" class="spel-add"><input name="who" maxlength="20" autocomplete="off" placeholder="Skriv ett namn" aria-label="Skriv ett namn" required><button class="primary small">Lägg till</button></form>' : ''}</div>${perForm()}${note()}
      <button type="button" class="primary" data-g="one-go" ${n.length < 3 ? 'disabled' : ''}>Börja svara</button><p class="meta">${n.length < 3 ? 'Ni behöver vara minst tre.' : 'Svaren finns bara i den här telefonen och försvinner när ni är klara.'}</p>`;
  if (Q.step === 'pass') return `<div class="spel-say big"><p>Ge telefonen till</p><p class="spel-text no-i18n">${esc(n[Q.w])}</p><button type="button" class="primary" data-g="one-write">Jag är redo</button><p class="meta">Se till att ingen annan tittar.</p></div>${note()}`;
  if (Q.step === 'write') return answerForm(Q.mine[Q.a].q, Q.a, Q.per);
  if (Q.step === 'ready') return `<div class="spel-say big"><p class="spel-text">Alla har svarat</p><p>Lägg telefonen så att alla ser. Läs svaret högt, räkna till tre och peka på den ni tror har skrivit det.</p><button type="button" class="primary" data-g="one-quiz">Starta quizet</button></div>${note()}`;
  if (Q.step === 'guess') return `${stepsBar(Q.i, Q.quiz.length)}<div class="spel-say big"><p class="spel-who">Vem sa det?</p>${quote(a)}<p class="meta">Räkna till tre och peka. Du som skrev det pekar på någon annan.</p>${note()}<button type="button" class="primary" data-g="one-show">Visa vem det var</button></div>`;
  if (Q.step === 'reveal') return `${stepsBar(Q.i, Q.quiz.length)}<div class="spel-say big">${quote(a)}<p class="spel-who">Det var</p><p class="spel-text no-i18n">${esc(n[a.p])}</p></div>
      <div class="spel-box"><h2>Vilka pekade rätt?</h2><div class="chips">${all ? n.map((v, i) => (i === a.p ? '' : `<button type="button" class="chip ${Q.right.includes(i) ? 'on' : ''}" aria-pressed="${Q.right.includes(i)}" data-g="one-right" data-v="${i}"><span class="no-i18n">${esc(v)}</span></button>`)).join('') : ''}</div></div>${note()}
      <button type="button" class="primary" data-g="one-next">${Q.i + 1 < Q.quiz.length ? 'Nästa' : 'Visa resultatet'}</button>`;
  return `<div class="spel-center"><span class="spel-big" aria-hidden="true">🏆</span><h1>Resultatet</h1></div>${board(n.map((v, i) => [v, Q.score[i]]))}<button type="button" class="primary" data-g="one-again">Ny omgång</button><button type="button" class="link" data-g="q-quit">Avsluta</button>`;
}
function oneTurn() { draft(); Q.step = 'pass'; x.draw(true); }
function oneNext() {
  const a = Q.quiz[Q.i];
  for (const i of Q.right) Q.score[i]++;
  Q.score[a.p] += Q.names.length - 1 - Q.right.length; // ett poäng för var och en som blev lurad
  Q.right = []; Q.i++;
  Q.step = Q.i < Q.quiz.length ? 'guess' : 'end';
  if (Q.step === 'end') Q.quiz = null;
  x.draw(true);
}

// ---------- Quizrummet i databasen ----------

const db = async (code, ...path) => { const { db: d, f } = await x.cloud.connect(); return [f, f.doc(d, 'quizrooms', code, ...path), d]; };
async function patch(p) { const [f, r] = await db(Q.code); await f.updateDoc(r, p); }
async function dropRoom(code) {
  const [f, r, d] = await db(code);
  for (const s of (await f.getDocs(f.collection(d, 'quizrooms', code, 'secret'))).docs) await f.deleteDoc(s.ref);
  await f.deleteDoc(r);
}
export async function dropMyRooms() {
  const { db: d, f } = await x.cloud.connect();
  for (const s of (await f.getDocs(f.query(f.collection(d, 'quizrooms'), f.where('host', '==', uid())))).docs) await dropRoom(s.id);
}
async function createRoom(name) {
  await dropMyRooms().catch(() => {});
  const pid = newPid(), { f } = await x.cloud.connect();
  const expires = f.Timestamp.fromMillis(Date.now() + LIFE);
  const room = { host: uid(), hostPid: pid, expires, lang: x.cardLang(), per: Q.per, pool: x.shuffle(Q.pool).slice(0, 60), phase: 'lobby', players: { [pid]: { name, at: Date.now(), done: false } }, i: 0, n: 0, now: null, who: '', guess: {}, score: {} };
  // Är koden upptagen nekar reglerna, och då provas en ny.
  for (let k = 0; ; k++) {
    const code = newCode(), [, r] = await db(code);
    try { await f.setDoc(r, room); return { code, pid }; } catch (e) { if (k > 3 || e.code !== 'permission-denied') throw e; }
  }
}
let unsub = null, gen = 0;
function stop() { gen++; unsub?.(); unsub = null; }
async function enter(code, pid) {
  stop();
  const mine = gen;
  store({ code, pid, at: Date.now(), on: true });
  Q = { mode: 'room', code, pid, room: null, msg: '', per: 3, pool: [] };
  x.draw(true);
  const [f, r] = await db(code);
  if (mine !== gen) return;
  unsub = f.onSnapshot(r, (s) => { if (mine === gen) got(s.exists() ? s.data() : null); }, () => { if (mine === gen) got(null); });
  qr(code);
}
// Efter en omladdning blir värden inloggad först en stund senare.
export function quizAccount() { if (Q?.room) got(Q.room); else if (Q) x.draw(); }
const isHost = () => !!uid() && Q.room?.host === uid();
function got(room) {
  const before = Q.room;
  if (!room) { store(null); stop(); Q.gone = true; Q.room = null; return x.draw(true); }
  Q.room = room; Q.pool = room.pool; Q.per = room.per;
  if (!room.players[Q.pid]) { store(null); stop(); Q.gone = true; Q.room = null; return x.draw(true); } // borttagen av värden
  // Ny omgång eller första gången: dra frågor. Skriver man just nu ritas inget om.
  if (room.phase === 'write' && !room.players[Q.pid].done && (!Q.mine || before?.phase !== 'write')) draft();
  const newStep = before?.phase !== room.phase || before?.i !== room.i;
  if (newStep) Q.pick = room.guess[Q.pid] || '';
  if (isHost() && room.phase === 'guess' && Object.keys(room.players).every((p) => room.guess[p])) reveal();
  x.draw(newStep);
}
const players = () => Object.entries(Q.room.players).sort((a, b) => a[1].at - b[1].at);

// Bara värden: samlar svaren, blandar och visar det första.
async function begin() {
  const [f, , d] = await db(Q.code);
  const docs = (await f.getDocs(f.collection(d, 'quizrooms', Q.code, 'secret'))).docs;
  const list = x.shuffle(docs.filter((s) => s.id !== 'order' && Q.room.players[s.id]).flatMap((s) => s.data().a.map((a) => ({ p: s.id, q: String(a.q), t: String(a.t) }))));
  if (!list.length) throw new Error('inga svar');
  await f.setDoc(f.doc(d, 'quizrooms', Q.code, 'secret', 'order'), { list, expires: Q.room.expires });
  Q.list = list;
  await patch({ phase: 'guess', i: 0, n: list.length, now: { q: list[0].q, t: list[0].t }, who: '', guess: {} });
}
async function order() {
  if (!Q.list) { const [f, r] = await db(Q.code, 'secret', 'order'); Q.list = (await f.getDoc(r)).data().list; }
  return Q.list;
}
let revealing = -1;
async function reveal() {
  const { i } = Q.room, key = `${Q.code}:${i}`;
  if (revealing === key || Q.room.phase !== 'guess') return;
  revealing = key;
  try {
    const { p } = (await order())[i], { guess, score, players: all } = Q.room, s = { ...score };
    for (const [g, v] of Object.entries(guess)) if (g !== p && all[g]) { const w = v === p ? g : p; s[w] = (s[w] || 0) + 1; }
    await patch({ phase: 'reveal', who: p, score: s });
  } catch (e) { revealing = -1; fail(e); }
}
async function next() {
  const l = await order(), i = Q.room.i + 1;
  if (i >= l.length) return patch({ phase: 'end', now: null, who: '' });
  return patch({ phase: 'guess', i, now: { q: l[i].q, t: l[i].t }, who: '', guess: {} });
}
async function again() {
  const [f, , d] = await db(Q.code);
  for (const s of (await f.getDocs(f.collection(d, 'quizrooms', Q.code, 'secret'))).docs) await f.deleteDoc(s.ref);
  Q.list = null; revealing = -1;
  const p = Object.fromEntries(Object.entries(Q.room.players).map(([k, v]) => [k, { ...v, done: false }]));
  await patch({ phase: 'write', players: p, i: 0, n: 0, now: null, who: '', guess: {}, score: {} });
}
async function send() {
  const [f, r] = await db(Q.code, 'secret', Q.pid);
  await f.setDoc(r, { a: Q.mine.map(({ q, t }) => ({ q, t })), expires: Q.room.expires });
  await patch({ [`players.${Q.pid}.done`]: true });
}

// ---------- Vyer på nätet ----------

const inviteUrl = () => `${location.origin}${location.pathname}?quiz=${Q.code}`;
const tvUrl = () => `${location.host}${location.pathname.replace(/index\.html$/, '')}tv.html`;
async function qr(code) {
  try {
    const make = (await import('./vendor/qrcode/qrcode.js')).default, q = make(0, 'M');
    q.addData(inviteUrl()); q.make();
    if (Q?.code === code) { Q.qr = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); x.draw(); }
  } catch { /* koden går att skriva in ändå */ }
}
function newView() {
  if (!uid()) return `<div class="spel-box"><h2>Logga in först</h2><p>Du som startar quizet behöver ett gratis konto. De du bjuder in behöver inget.</p><button type="button" class="primary" data-g="login">Logga in</button><button type="button" class="link" data-g="q-one">Skicka runt en telefon i stället</button></div>`;
  return `<form data-gform="room" class="spel-form"><div class="spel-box"><h2>Ditt namn</h2><input name="me" maxlength="20" required autocomplete="nickname" value="${esc(Q.name || '')}" aria-label="Ditt namn"></div>${perForm()}${note()}<button class="primary" ${Q.busy ? 'disabled' : ''}>Skapa inbjudan</button></form>`;
}
function joinView() {
  return `<div class="spel-center"><span class="spel-big" aria-hidden="true">💬</span><h1>Du är inbjuden</h1><p>Svara på några frågor om dig själv. Sedan gissar alla vem som har skrivit vad.</p></div>
    <form data-gform="join" class="spel-form"><div class="spel-box"><h2>Ditt namn</h2><input name="me" maxlength="20" required autocomplete="nickname" value="${esc(Q.name || '')}" aria-label="Ditt namn"></div>${note()}<button class="primary" ${Q.busy ? 'disabled' : ''}>Gå med</button></form>
    <p class="meta">Du behöver inget konto. Svaren visas för dem som är med och tas bort när quizet avslutas, senast efter några dagar.</p>`;
}
const tvBox = () => `<details class="spel-box" ${Q.tv ? 'open' : ''}><summary data-g="tv">Visa på tv</summary><p>Öppna den här adressen i tv:ns webbläsare, eller på en dator som är kopplad till tv:n, och skriv in koden.</p><p class="spel-url no-i18n">${esc(tvUrl())}</p><p class="spel-code no-i18n">${Q.code}</p><p class="meta">Har tv:n ingen webbläsare? Öppna adressen på en annan telefon eller dator och spegla skärmen till tv:n.</p></details>`;
function lobby() {
  const l = players(), host = isHost();
  return `${host ? `<div class="spel-box spel-center"><h2>Bjud in de andra</h2><div class="spel-qr" role="img" aria-label="QR-kod med inbjudan">${Q.qr || ''}</div><p class="spel-code no-i18n">${Q.code}</p><button type="button" class="primary" data-g="invite">Skicka länken</button>${Q.copied ? '<p class="meta" role="status">Länken är kopierad.</p>' : ''}</div>${tvBox()}` : '<div class="spel-center"><span class="spel-big" aria-hidden="true">👋</span><h1>Du är med!</h1><p role="status">Snart börjar det. Ha telefonen framme.</p></div>'}
    <div class="spel-box"><h2>Med hittills</h2><ul class="spel-names">${l.map(([p, v]) => `<li><span class="no-i18n">${esc(v.name)}</span>${host && p !== Q.pid ? `<button type="button" data-g="kick" data-v="${esc(p)}" aria-label="Ta bort">✕</button>` : ''}</li>`).join('')}</ul></div>${note()}
    ${host ? `<button type="button" class="primary" data-g="write" ${l.length < 3 ? 'disabled' : ''}>Börja svara</button>${l.length < 3 ? '<p class="meta">Ni behöver vara minst tre.</p>' : ''}` : ''}`;
}
function roomView() {
  if (Q.gone) return `<div class="spel-center"><span class="spel-big" aria-hidden="true">👋</span><h1>Quizet är avslutat</h1><p>Be om en ny inbjudan om ni vill spela igen.</p></div><button type="button" class="primary" data-g="q-quit">Till spelen</button>`;
  const r = Q.room;
  if (!r) return `<p role="status">Ansluter…</p>${note()}`;
  const l = players(), host = isHost(), names = r.players;
  if (r.phase === 'lobby') return lobby();
  if (r.phase === 'write') {
    if (!names[Q.pid].done) return answerForm(Q.mine[Q.a].q, Q.a, Q.per);
    const done = l.filter(([, v]) => v.done).length;
    return `<div class="spel-center"><span class="spel-big" aria-hidden="true">✍️</span><h1>Dina svar är inne</h1><p role="status"><span>Klara:</span> <b>${done}/${l.length}</b></p></div>
      <div class="spel-box"><ul class="spel-names">${l.map(([p, v]) => `<li class="${v.done ? 'done' : ''}"><span class="no-i18n">${v.done ? '✓ ' : ''}${esc(v.name)}</span>${host && p !== Q.pid && !v.done ? `<button type="button" data-g="kick" data-v="${esc(p)}" aria-label="Ta bort">✕</button>` : ''}</li>`).join('')}</ul></div>${note()}
      ${host ? `<button type="button" class="primary" data-g="begin" ${done < 2 ? 'disabled' : ''}>Starta quizet</button>${done < l.length ? '<p class="meta">Alla är inte klara än. Startar du nu är deras svar inte med.</p>' : ''}${tvBox()}` : '<p class="meta">Quizet börjar när alla är klara.</p>'}`;
  }
  if (r.phase === 'guess') return `${stepsBar(r.i, r.n)}<div class="spel-say">${quote(r.now)}</div><h2 class="spel-q">Vem sa det?</h2><div class="spel-opts">${l.map(([p, v]) => `<button type="button" class="${Q.pick === p ? 'on' : ''}" aria-pressed="${Q.pick === p}" data-g="guess" data-v="${esc(p)}"><span class="no-i18n">${esc(v.name)}</span></button>`).join('')}</div>
      <p class="meta" role="status"><span>Har gissat:</span> <b>${l.filter(([p]) => r.guess[p]).length}/${l.length}</b>. <span>Är svaret ditt eget? Gissa på vem som helst och håll masken.</span></p>${note()}${host ? '<button type="button" class="link" data-g="q-show">Visa svaret nu</button>' : ''}`;
  if (r.phase === 'reveal') {
    const g = r.guess[Q.pid], own = r.who === Q.pid, fooled = l.filter(([p]) => p !== r.who && r.guess[p] && r.guess[p] !== r.who).length;
    return `${stepsBar(r.i, r.n)}<div class="spel-say big">${quote(r.now)}<p class="spel-who">Det var</p><p class="spel-text no-i18n">${esc(names[r.who]?.name || '?')}</p>
      <p><b>${own ? (fooled ? 'Du lurade någon!' : 'Alla genomskådade dig.') : g === r.who ? 'Rätt gissat!' : g ? 'Du blev lurad.' : 'Du hann inte gissa.'}</b> <span class="no-i18n">+${own ? fooled : g === r.who ? 1 : 0}</span></p></div>
      ${board(l.map(([p, v]) => [v.name, r.score[p] || 0]))}${note()}${host ? `<button type="button" class="primary" data-g="q-next">${r.i + 1 < r.n ? 'Nästa' : 'Visa resultatet'}</button>` : '<p class="meta">Snart kommer nästa.</p>'}`;
  }
  return `<div class="spel-center"><span class="spel-big" aria-hidden="true">🏆</span><h1>Resultatet</h1></div>${board(l.map(([p, v]) => [v.name, r.score[p] || 0]))}${note()}${host ? '<button type="button" class="primary" data-g="again-room">Ny omgång</button><button type="button" class="link" data-g="q-end">Avsluta och ta bort svaren</button>' : '<p class="meta">Tack för spelet!</p><button type="button" class="link" data-g="q-quit">Avsluta</button>'}`;
}
// Ett rum lämnar man med Tillbaka: det finns kvar i listan. På en telefon försvinner svaren, så där avslutar man.
export function quizView(head, playHead) {
  const v = !Q ? '' : Q.mode === 'one' ? oneView() : Q.mode === 'new' ? newView() : Q.mode === 'join' ? joinView() : roomView();
  return `${(Q?.mode === 'one' && quizOngoing() ? playHead : head)('Vem sa det?')}<div class="spel-body spel-vemsade ${Q?.mode === 'one' && Q.step === 'write' ? 'spel-play' : ''}">${v}</div>`;
}

// ---------- Tryck och formulär ----------

// on = quizet låg framme. Laddas appen om då (telefonen gör det ibland när skärmen har släckts) öppnas quizet igen av sig självt.
export function quizFront(on) { const s = quizStored(); if (s && Q?.mode === 'room' && Q.code === s.code) store({ ...s, on }); }
export const quizWasOpen = () => { const s = quizStored(); return !!s?.on && Date.now() - s.at < 6 * 36e5; };
// Utan kod: fortsätt det sparade quizet. Med kod: gå med, eller tillbaka in om man redan är med.
export async function quizInvite(code) {
  const s = quizStored();
  if (s && (!code || s.code === code)) return enter(s.code, s.pid).catch(fail);
  stop();
  Q = { mode: 'join', code, msg: '', name: '' };
  if (!CODE.test(code)) Q = { mode: 'room', gone: true };
  x.draw(true);
}
const go = async (b, fn) => { if (b) b.disabled = true; Q.msg = ''; try { await fn(); } catch (e) { fail(e); } if (b?.isConnected) b.disabled = false; };
const ACTS = {
  per: (v) => { Q.per = Number(v); x.draw(); },
  other: () => { Q.mine[Q.a].q = pick([...(Q.used || []), ...Q.mine.map((a) => a.q)]); x.draw(); },
  'q-quit': () => { if (Q.mode === 'room') store(null); quizLeave(); x.leave('list'); },
  'q-one': () => quizStart('one', Q.pool),
  'q-del': (v) => { Q.names.splice(Number(v), 1); x.setNames(Q.names); x.draw(); },
  'one-go': () => { Q.score = Q.names.map(() => 0); Q.all = []; Q.used = []; Q.w = 0; Q.right = []; oneTurn(); },
  'one-write': () => { Q.step = 'write'; Q.sure = false; Q.msg = ''; x.draw(true); },
  'one-quiz': () => { Q.quiz = x.shuffle(Q.all); Q.all = []; Q.i = 0; Q.step = 'guess'; Q.sure = false; Q.msg = ''; x.draw(true); },
  'one-show': () => { Q.step = 'reveal'; Q.sure = false; Q.msg = ''; x.draw(true); },
  'one-right': (v) => { const i = Number(v); Q.right = Q.right.includes(i) ? Q.right.filter((r) => r !== i) : [...Q.right, i]; x.draw(); },
  'one-next': oneNext,
  'one-again': () => { const used = Q.used; ACTS['one-go'](); Q.used = used; draft(); x.draw(true); },
  tv: () => { Q.tv = !Q.tv; },
  invite: async () => {
    const url = inviteUrl();
    if (navigator.share) return navigator.share({ url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); Q.copied = true; x.draw(); } catch { /* koden och QR-koden finns kvar */ }
  },
  kick: (v, b) => go(b, async () => { const { f } = await x.cloud.connect(); await patch({ [`players.${v}`]: f.deleteField() }); }),
  write: (v, b) => go(b, () => patch({ phase: 'write' })),
  begin: (v, b) => go(b, begin),
  guess: (v) => { const was = Q.pick; Q.pick = v; x.draw(); patch({ [`guess.${Q.pid}`]: v }).catch((e) => { Q.pick = was; fail(e); }); },
  'q-show': () => reveal(),
  'q-next': (v, b) => go(b, next),
  'again-room': (v, b) => go(b, again),
  'q-end': (v, b) => go(b, async () => { const { code } = Q; stop(); await dropRoom(code); store(null); quizLeave(); x.leave('list'); }),
};
export function quizAction(k, v, b) { if (Q) ACTS[k]?.(v, b); }

export function quizForm(form) {
  if (!Q) return;
  const kind = form.dataset.gform;
  if (kind === 'who') {
    const n = form.elements.who.value.trim();
    if (!n) return;
    if (Q.names.some((a) => a.toLowerCase() === n.toLowerCase())) { Q.msg = 'Namnet finns redan.'; return x.draw(); }
    Q.names.push(n); Q.msg = ''; x.setNames(Q.names); form.reset(); x.draw();
    document.querySelector('#games [name="who"]')?.focus({ preventScroll: true });
    return;
  }
  if (kind === 'answer') {
    const t = form.elements.answer.value.trim();
    if (!t || Q.busy) return;
    Q.mine[Q.a].t = t; form.reset();
    if (Q.a + 1 < Q.per) { Q.a++; return x.draw(true); }
    if (Q.mode === 'one') {
      Q.all.push(...Q.mine.map((a) => ({ ...a, p: Q.w }))); Q.used.push(...Q.mine.map((a) => a.q)); Q.mine = null; Q.w++;
      if (Q.w < Q.names.length) return oneTurn();
      Q.step = 'ready'; return x.draw(true);
    }
    Q.busy = true;
    return void send().then(() => { Q.busy = false; }).catch((e) => { fail(e); const el = document.querySelector('#games [name="answer"]'); if (el) el.value = t; });
  }
  const name = form.elements.me.value.trim().slice(0, 20);
  if (!name || Q.busy) return;
  Q.name = name; Q.busy = true; Q.msg = ''; x.draw();
  if (kind === 'room') return void createRoom(name).then(({ code, pid }) => enter(code, pid)).catch(fail);
  join(name).catch(fail);
}
async function join(name) {
  const { code } = Q, pid = newPid(), [f, r] = await db(code);
  let room = null;
  try { room = (await f.getDoc(r)).data(); } catch (e) { if (e.code !== 'permission-denied') throw e; }
  const no = (msg) => { Q.busy = false; Q.msg = msg; x.draw(); };
  if (!room) { Q = { mode: 'room', gone: true }; return x.draw(true); }
  if (!['lobby', 'write'].includes(room.phase)) return no('Quizet har redan börjat. Du kan gå med i nästa omgång.');
  if (Object.keys(room.players).length >= 12) return no('Quizet är fullt.');
  if (Object.values(room.players).some((p) => p.name.toLowerCase() === name.toLowerCase())) return no('Namnet är upptaget. Välj ett annat.');
  await f.updateDoc(r, { [`players.${pid}`]: { name, at: Date.now(), done: false } });
  await enter(code, pid);
}
