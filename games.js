// Sällskapsspel från Storiway. Spelas var som helst. Listan ligger i fliken Upplev och spelen i appens vanliga yta (vyn 'spel').
//   games/free-{språk}.js          gratiskorten, på alla appens språk
//   products/{id}                  { title, price, total, status } i Firestore. Paketet heter allaspel
//   products/{id}/content/{språk}  { cards } de betalda korten, JSON. Läses av den som har öppnat sitt köp
// De betalda korten finns på svenska och engelska. Den betalda delen får aldrig läggas i repot (se firebase/spel/bygg.js).
// Vem sa det? ligger i games-quiz.js. Gratisspelen där man gör något med telefonen ligger i games-fun.js,
// och spökberättelserna i sagor.js.

import { priceOf, currency } from './priser.js?v=1';
import { landField, landStop, termsLine, buyInfo, useLang } from './kop.js?v=1';
import { tile } from './icons.js?v=2';
import { shortList } from './lists.js?v=2';
import { FUN, isFun, initFun, loadFun, funStart, funStop, funPause, funAct, funDown, funClick, funMounted, viewFun } from './games-fun.js?v=1';
import { SAGOR, isSaga, initSagor, loadSaga, sagaStart, sagaStop, sagaPause, sagaBack, sagaAct, sagaMounted, viewSagaPage, viewSaga } from './sagor.js?v=8';
import { initQuiz, quizView, quizAction, quizForm, quizStart, quizBack, quizLeave, quizInvite, quizStored, quizAccount, quizOngoing, quizFront, quizWasOpen } from './games-quiz.js?v=3';

let x = null; // { state, cloud, esc, render, setView, showList } från app.js
const esc = (s) => x.esc(s);
const user = () => x.cloud.account.user;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* fullt: spelet fungerar ändå */ } };
const rnd = (n) => Math.floor(Math.random() * n);
export const shuffle = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const BUNDLE = 'allaspel';
const CARDS = [
  { id: 'flaskan', ages: [13, 18], from: 13, icon: 'bottle', name: 'Snurra flaskan', desc: 'Jag har aldrig, fast flaskan bestämmer vem som får berätta.', min: 2, max: 12, mins: 30, who: ['vanner'], mood: ['skratt'], optional: true,
    levels: [['lugn', 'Lugn'], ['vass', 'Avslöjande'], ['vuxen', 'Vågad, från 18 år']],
    how: ['Lägg telefonen mitt i ringen och snurra.', 'Den som flaskan pekar på läser kortet högt.', 'Alla som har gjort det räcker upp handen. Läsaren väljer vem som ska berätta.'] },
  { id: 'vemsade', ages: [13, 18], from: 13, icon: 'msg', name: 'Vem sa det?', desc: 'Svara i smyg på frågor om dig själv. Sedan gissar alla vem som har skrivit vad.', min: 3, max: 12, mins: 40, who: ['vanner', 'familj'], mood: ['skratt', 'nytt'],
    levels: [['snall', 'Snäll'], ['vass', 'Avslöjande'], ['vuxen', 'Vågad, från 18 år']],
    how: ['Alla svarar på några frågor om sig själva utan att visa någon.', 'Svaren blandas och blir ett quiz.', 'Rätt gissning ger poäng. Lurar du de andra får du också poäng.'] },
  { id: 'forfesten', ages: [13, 18], from: 13, icon: 'party', name: 'Förfesten', desc: 'Uppdrag, dueller, röstningar och knäppa regler i en salig blandning.', min: 3, max: 12, mins: 45, who: ['vanner'], mood: ['skratt'],
    levels: [['bas', 'För alla'], ['vuxen', 'Vågad, från 18 år']],
    how: ['Skriv in alla som är med.', 'Läs kortet högt och gör som det står.', 'En regel gäller tills nästa regel kommer.'] },
  { id: 'dejten', ages: [18], from: 18, icon: 'heart', name: 'Dejten', desc: 'Frågor för två som går från lätta till djupa, med små uppdrag på vägen.', min: 2, max: 2, mins: 60, who: ['par'], mood: ['mysigt', 'nytt'],
    how: ['Turas om att läsa en fråga. Båda svarar.', 'Vill ni inte svara går det bra att byta kort.', 'Det finns inga rätta svar och ingen vinnare.'] },
  { id: 'vemljuger', ages: [7, 13, 18], from: 7, icon: 'mask', name: 'Vem ljuger?', desc: 'Alla får samma hemliga ord, utom en som måste låtsas.', min: 3, max: 12, mins: 20, who: ['vanner', 'familj'], mood: ['spanning', 'skratt'],
    how: ['Skicka runt telefonen. Alla ser samma ord, utom den som ljuger.', 'Säg ett ord var som visar att ni vet, utan att avslöja för mycket.', 'Rösta om vem som ljuger. Blir ljugaren avslöjad får den en chans att gissa ordet.'] },
];
// Ordningen i listan: gammalt och nytt blandat, så att det finns något för alla överst.
const ORDER = ['stoppdansen', 'vadarjag', 'flaskan', 'ritaordet', 'djurkoren', 'vemsade', 'fingret', 'hetpotatis', 'paren', 'blixten', 'bubblor', 'forfesten', 'vemljuger', 'kanntiden', 'dejten'];
export const GAMES = [...[...CARDS, ...FUN].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)), ...SAGOR];
// Filtret på ålder. 0 = alla.
const AGES = [[0, 'Alla åldrar'], [3, '3–6 år'], [7, '7–12 år'], [13, '13–17 år'], [18, 'Vuxna']];
const FROM = { 3: 'från 3 år', 7: 'från 7 år', 10: 'från 10 år', 13: 'från 13 år', 18: 'för vuxna' };
const game = (id) => GAMES.find((g) => g.id === id);

const S = { screen: 'list', id: '', names: read('spel-namn', []), pair: read('spel-par', []), levels: {}, picks: {}, age: read('spel-alder', 0), adult: false, askAdult: '', len: 1, msg: '', play: null, free: {}, paid: {}, sales: null, products: {}, buys: {}, agree: false, sure: false, waiting: '' };
let root = null, wake = null;
// Ett pågående spel som väntar medan man är någon annanstans i appen: { id, screen }.
let parked = null;

// Dejten har egna namn, så att gänget från förfesten inte följer med dit.
const named = () => (S.id === 'dejten' ? S.pair : S.names);
const saveNames = () => { write('spel-namn', S.names); write('spel-par', S.pair); };

// ---------- Kort ----------

// Går språkets kort inte att hämta (utan nät) används de engelska, som alltid finns i telefonen.
const cardLang = () => (S.noFree === x.state.lang ? 'en' : x.state.lang);
const paidLang = () => (x.state.lang === 'sv' ? 'sv' : 'en');
const freeCards = async (l) => { S.free[l] ||= (await import(`./games/free-${l}.js?v=1`)).default; };
async function loadFree() {
  const l = x.state.lang;
  S.noFree = '';
  try { await freeCards(l); } catch (e) { if (['sv', 'en'].includes(l)) throw e; await freeCards('en'); S.noFree = l; }
}
const paidKey = (id) => `${id}:${paidLang()}`;
const paidStore = (id) => `spel-kort:${user()?.uid}:${paidKey(id)}`;
// Alla kort man har tillgång till: { lugn: [...], vass: [...] }. Gratiskorten först, så att numren i listan över visade kort håller.
export function deck(id) {
  const a = S.free[cardLang()]?.[id] || {}, b = S.paid[paidKey(id)] || {};
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, [...(a[k] || []), ...(b[k] || [])]]));
}
const owned = (id) => !!S.paid[paidKey(id)];
// Drar ett kort som inte har visats på länge. null = alla är slut (bara när man spelar med gratiskorten).
function drawCard(id, kinds) {
  const d = deck(id), free = S.free[cardLang()]?.[id] || {}, key = `spel-sedda:${id}`;
  let seen = read(key, []);
  const all = kinds.flatMap((k) => (d[k] || []).map((t, i) => ({ k, t, id: `${k}:${i}`, lang: i < (free[k]?.length || 0) ? cardLang() : paidLang() })));
  let left = all.filter((c) => !seen.includes(c.id));
  if (!left.length) {
    if (!owned(id) || !all.length) return null;
    seen = seen.filter((s) => !all.some((c) => c.id === s));
    left = all;
  }
  const c = left[rnd(left.length)];
  write(key, [...seen, c.id]);
  return c;
}
const forgetSeen = (id) => localStorage.removeItem(`spel-sedda:${id}`);

// ---------- Köp ----------

// Allt om köp är dolt tills config/sales finns i databasen. I testläge syns det bara för granskare.
const salesOn = () => typeof x.cloud.callServer === 'function' && (!!S.sales?.on || (!!S.sales?.test && x.cloud.account.admin));
const freeCount = (id) => Object.values(S.free[cardLang()]?.[id] || {}).flat().length;
async function loadShop() {
  if (S.shopBusy) return;
  S.shopBusy = true;
  try {
    const { db, f } = await x.cloud.connect();
    if (!S.sales) S.sales = (await f.getDoc(f.doc(db, 'config', 'sales'))).data() || {};
    if (salesOn()) {
      const s = await f.getDocs(f.query(f.collection(db, 'products'), f.where('status', '==', 'live')));
      S.products = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
    }
  } catch { /* utan nät eller innan försäljningen finns: bara gratiskorten */ }
  S.shopBusy = false;
  if (S.screen === 'game' || S.screen === 'end') draw();
}
async function loadBuy(id) {
  const u = user();
  if (!u) return null;
  if (!S.paid[paidKey(id)]) { const c = read(paidStore(id), null); if (c) S.paid[paidKey(id)] = c; }
  try {
    const { db, f } = await x.cloud.connect();
    const s = await f.getDocs(f.query(f.collection(db, 'purchases'), f.where('buyer', '==', u.uid)));
    if (user()?.uid !== u.uid) return null;
    S.buys = Object.fromEntries(s.docs.map((d) => d.data()).filter((b) => b.product).map((b) => [b.tour, b]));
    const open = S.buys[id]?.started || S.buys[BUNDLE]?.started || x.cloud.account.admin || x.cloud.account.tester;
    if (open) {
      const c = await f.getDoc(f.doc(db, 'products', id, 'content', paidLang()));
      if (c.exists()) { S.paid[paidKey(id)] = JSON.parse(c.data().cards); write(paidStore(id), S.paid[paidKey(id)]); }
    } else { delete S.paid[paidKey(id)]; localStorage.removeItem(paidStore(id)); } // ångrat köp
  } catch { /* utan nät gäller det som finns i telefonen */ }
  if (S.id === id && ['game', 'end'].includes(S.screen)) draw();
  return S.buys[id] || S.buys[BUNDLE] || null;
}
// Stripe meddelar servern några sekunder efter betalningen.
async function waitForBuy(id) {
  S.waiting = id; draw();
  for (const s of [0, 2, 2, 3, 4, 6, 8, 12, 20]) {
    await new Promise((r) => setTimeout(r, s * 1000));
    if (user() && S.sales) { await loadBuy(id === BUNDLE ? CARDS[0].id : id); if (S.buys[id]) break; }
  }
  S.waiting = ''; draw();
}
const REASONS = { bought: 'Du har redan köpt spelet.', closed: 'Spelet går inte att köpa just nu.', land: 'Försäljningen är inte öppen i ditt land än.', started: 'Spelet är redan öppnat, så köpet går inte att ångra.', late: 'Ångertiden på 14 dagar har gått ut.', consent: 'Kryssa i rutan först.' };
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  S.msg = '';
  try { await fn(); } catch (e) { console.warn('Spel', e); S.msg = REASONS[e?.reason] || 'Det gick inte. Kontrollera nätet och försök igen.'; draw(); }
  if (btn?.isConnected) btn.disabled = false;
}
const REGRET_MS = 19 * 864e5; // samma som på servern: 14 dagar plus helger
const purchase = (id) => S.buys[id] || S.buys[BUNDLE];
function shopPanel(id) {
  if (S.waiting) return '<div class="spel-box" role="status"><h2>Betalningen behandlas</h2><p class="meta">Korten låses upp här om en liten stund.</p></div>';
  const b = purchase(id), key = S.buys[id] ? id : BUNDLE;
  if (b && !b.started) return `<div class="spel-box"><h2>${b.gift ? 'Du har fått spelet i present' : 'Du har köpt spelet'}</h2>${b.gift ? '<p>Öppna det när det passar dig.</p>' : `<p>När du öppnar spelet får du alla kort direkt, och då kan du inte längre ångra köpet.</p><p class="meta">Är det något fel på innehållet kan du klaga även efter att du har öppnat det.</p>
      <label class="spel-check"><input type="checkbox" data-gbox="agree" ${S.agree ? 'checked' : ''}><span>Jag vill öppna spelet nu och godkänner att ångerrätten upphör.</span></label>`}
      <button type="button" class="primary" data-g="unlock" data-v="${key}">Öppna alla kort</button>
      ${!b.gift && b.sale && Date.now() - b.at < REGRET_MS ? (S.sure ? `<p><span>Konto:</span> <span class="no-i18n">${esc([user().name, user().email].filter((v, i, a) => v && a.indexOf(v) === i).join(', '))}</span></p><p>Du får tillbaka hela beloppet.</p><button type="button" class="link" data-g="regret" data-v="${key}">Bekräfta att du ångrar köpet</button>` : '<button type="button" class="link" data-g="regret-ask">Ångra köpet här</button>') : ''}</div>`;
  if (owned(id)) return '';
  const p = S.products[id], all = S.products[BUNDLE];
  if (!salesOn() || !p) return '';
  const row = (k, label, pr) => `<button type="button" class="${k === id ? 'primary' : 'link'}" data-g="buy" data-v="${k}"><span>${label}</span> <span class="no-i18n">${priceOf(pr)}</span></button>`;
  return `<div class="spel-box"><h2>Lås upp alla kort</h2><p><b>${p.total}</b> <span>kort i stället för</span> <b>${freeCount(id)}</b>. <span>Bara en i gänget behöver köpa.</span></p>
    ${user() ? `${landField(S.sales)}${row(id, 'Köp och betala', p.price)}${all ? row(BUNDLE, 'Köp alla fem spelen och betala', all.price) : ''}` : `<p class="spel-price no-i18n">${priceOf(p.price)}</p><button type="button" class="primary" data-g="login">Logga in för att köpa</button>`}
    <p class="meta"><span>Priset är med moms. Du betalar på Stripes säkra sida.</span> <span>Du kan ångra köpet i 14 dagar så länge du inte har öppnat spelet.</span></p>${termsLine}
    ${S.sales.company ? `<p class="meta"><span>Säljare:</span> <span class="no-i18n">${esc(S.sales.company)}</span></p>` : ''}</div>`;
}

// ---------- Vyer ----------

// Rubriken med Tillbaka, som på en tur. Appens sidhuvud och meny finns kvar runt om.
const head = (title, no = false) => `<div class="spel-head"><button type="button" class="link tur-back" data-g="back">‹ Tillbaka</button>${title ? `<b ${no ? 'class="no-i18n"' : ''}>${title}</b>` : ''}</div>`;
const people = (g) => (g.min === g.max ? g.min : `${g.min}–${g.max}`);
const facts = (g) => `${isSaga(g.id) ? '' : `<span class="no-i18n">${people(g)}</span> <span>personer</span> · `}<span>ungefär</span> <span class="no-i18n">${g.mins} min</span> · <span>${FROM[g.from]}</span>`;
const langNote = (id) => (['sv', 'en'].includes(x.state.lang) || !(owned(id) || (salesOn() && S.products[id])) ? '' : '<p class="meta">De betalda korten finns på svenska och engelska.</p>');
const msg = () => (S.msg ? `<p class="spel-err" role="alert">${S.msg}</p>` : '');

// Listan över spelen, se gamesCard.
function rows() {
  const st = quizStored(), row = (attrs, ic, name, text, more = '') => `<button type="button" class="item nofold spel-row1" ${attrs}>${tile(ic)}<span class="item-main"><b>${name}</b><span class="meta">${text}</span>${more ? `<span class="meta spel-facts">${more}</span>` : ''}</span></button>`;
  const list = (saga) => GAMES.filter((g) => isSaga(g.id) === saga && (!S.age || g.ages.includes(S.age))).map((g) => row(`data-games="play" data-id="${g.id}"`, g.icon, g.name, g.desc, facts(g)));
  return `<h3 class="spel-part">Spökberättelser</h3>${shortList(`saga-${S.age}`, list(true), 3)}<h3 class="spel-part">Spel</h3>${st ? row('data-games="quiz"', 'msg', 'Fortsätt quizet', 'Ni är mitt i Vem sa det?') : ''}${shortList(`spel-${S.age}`, list(false), 5)}`;
}
function namesForm(g) {
  const full = named().length >= g.max;
  return `<div class="spel-box"><h2>${g.optional || g.names === 'free' ? 'Vilka är med? (valfritt)' : 'Vilka är med?'}</h2>${g.nameHint ? `<p class="meta">${g.nameHint}</p>` : g.optional ? '<p class="meta">Utan namn pekar flaskan på den som sitter där. Skriver du namn, gör det i den ordning ni sitter.</p>' : ''}
    ${named().length ? `<ul class="spel-names">${named().map((n, i) => `<li><span class="no-i18n">${esc(n)}</span><button type="button" data-g="name-del" data-v="${i}" aria-label="Ta bort">✕</button></li>`).join('')}</ul>` : ''}
    ${full ? '' : '<form data-gform="name" class="spel-add"><input name="name" maxlength="20" autocomplete="off" enterkeyhint="done" placeholder="Skriv ett namn" aria-label="Skriv ett namn" required><button class="primary small">Lägg till</button></form>'}</div>`;
}
const chosen = (g) => S.levels[g.id] ||= g.levels.filter(([k]) => k !== 'vuxen').map(([k]) => k);
const levelsForm = (g) => `<div class="spel-box"><h2>Vilka kort?</h2><div class="chips">${g.levels.map(([k, l]) => { const on = chosen(g).includes(k); return `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-g="level" data-v="${k}">${l}</button>`; }).join('')}</div>
  ${S.askAdult ? '<p>Är alla som spelar 18 år eller äldre?</p><div class="spel-row"><button type="button" class="primary small" data-g="adult-yes">Ja, alla är det</button><button type="button" class="link inline" data-g="adult-no">Nej</button></div>' : ''}</div>`;
// Gratisspelens val, t.ex. barn eller vuxna. Förvalet följer åldern i filtret.
const picked = (g) => (S.picks[g.id] ||= g.pick.ages && S.age >= 13 ? g.pick.of[1][0] : g.pick.of[0][0]);
const pickForm = (g) => `<div class="spel-box"><h2>${g.pick.title}</h2><div class="chips">${g.pick.of.map(([k, l]) => { const on = picked(g) === k; return `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-g="pick" data-v="${k}">${l}</button>`; }).join('')}</div></div>`;
function viewFunGame(g) {
  const few = g.names === 'need' && named().length < g.min;
  return `${head('')}<div class="spel-body"><div class="spel-hero">${tile(g.icon)}<h1>${g.name}</h1><p>${g.desc}</p><p class="spel-facts">${facts(g)}</p></div>
    <ol class="spel-how">${g.how.map((h) => `<li>${h}</li>`).join('')}</ol>${g.pick ? pickForm(g) : ''}${g.names ? namesForm(g) : ''}${msg()}
    <button type="button" class="primary" data-g="start" ${few ? 'disabled' : ''}>Starta spelet</button>${few ? `<p class="meta"><span>Lägg till fler namn. Så många behövs:</span> ${g.min}</p>` : ''}
    <p class="meta">Gratis och utan konto.</p></div>`;
}
const LENS = [['En halvtimme', [3, 3, 2, 1]], ['En timme', [5, 6, 5, 3]], ['Hela kvällen', [9, 10, 9, 5]]];
function viewGame() {
  const g = game(S.id), quiz = g.id === 'vemsade';
  if (isFun(g.id)) return viewFunGame(g);
  if (isSaga(g.id)) return viewSagaPage(g, head, tile, facts, msg);
  // Det man har köpt men inte öppnat visas först.
  const first = S.waiting || (purchase(g.id) && !purchase(g.id).started);
  const n = named().length, few = !g.optional && !quiz && n < g.min;
  return `${head('')}<div class="spel-body spel-${g.id}"><div class="spel-hero">${tile(g.icon)}<h1>${g.name}</h1><p>${g.desc}</p><p class="spel-facts">${facts(g)}</p></div>${first ? shopPanel(g.id) : ''}
    <ol class="spel-how">${g.how.map((h) => `<li>${h}</li>`).join('')}</ol>${langNote(g.id)}
    ${g.levels ? levelsForm(g) : ''}
    ${g.id === 'dejten' ? `<div class="spel-box"><h2>Hur länge?</h2><div class="chips">${LENS.map(([l], i) => `<button type="button" class="chip ${S.len === i ? 'on' : ''}" aria-pressed="${S.len === i}" data-g="len" data-v="${i}">${l}</button>`).join('')}</div></div>` : ''}
    ${quiz ? '' : namesForm(g)}${msg()}
    ${quiz ? `<button type="button" class="primary" data-g="quiz-room">Alla på sin egen telefon</button><p class="meta">Bjud in med en kod. Frågorna kan visas på tv:n.</p><button type="button" class="link" data-g="quiz-one">Skicka runt en telefon</button>`
    : `<button type="button" class="primary" data-g="start" ${few ? 'disabled' : ''}>${owned(g.id) ? 'Starta spelet' : 'Prova gratis'}</button>${few ? `<p class="meta"><span>Lägg till fler namn. Så många behövs:</span> ${g.min}</p>` : ''}`}
    ${first ? '' : shopPanel(g.id)}
    <p class="meta">Spelen kommer från Storiway. Hoppa alltid över ett kort som någon inte vill svara på.</p></div>`;
}
function viewEnd() {
  const g = game(S.id), P = S.play;
  return `${head(g.name)}<div class="spel-body spel-${g.id} spel-center">${tile(g.icon)}
    ${P?.done ? '<h1>Det var alla kort för i kväll</h1><p>Hoppas att ni fick veta något nytt om varandra.</p>' : '<h1>Det var alla gratiskort</h1>'}
    ${!owned(g.id) && !shopPanel(g.id) ? '<p class="meta">Fler kort är på väg.</p>' : ''}${msg()}${shopPanel(g.id)}
    <button type="button" class="${shopPanel(g.id) ? 'link' : 'primary'}" data-g="again">Spela igen</button><button type="button" class="link" data-g="list">Välj ett annat spel</button></div>`;
}

// ---------- Snurra flaskan ----------

const BOTTLE = '<svg viewBox="0 0 80 240" aria-hidden="true"><defs><linearGradient id="spel-glas" x1="0" x2="1"><stop offset="0" stop-color="#0c5a43"/><stop offset=".35" stop-color="#3fae83"/><stop offset=".6" stop-color="#16795a"/><stop offset="1" stop-color="#073b2c"/></linearGradient></defs><rect x="29" y="2" width="22" height="16" rx="4" fill="#e9b44c"/><path d="M31 18h18v52c0 16 21 22 21 48v104c0 9-5 14-14 14H24c-9 0-14-5-14-14V118c0-26 21-32 21-48z" fill="url(#spel-glas)"/><path d="M10 142h60v52H10z" fill="#f7efdc"/><path d="M40 152l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#c2412d"/><path d="M20 118c1-10 6-16 10-21" stroke="#fff" stroke-opacity=".55" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
// Början på meningen som korten avslutar
const NEVER = { sv: 'Jag har aldrig', en: 'Never have I ever', de: 'Ich habe noch nie', es: 'Yo nunca', pl: 'Nigdy nie zdarzyło mi się', zh: '我从来没有', fr: 'Je n’ai jamais', pt: 'Eu nunca', hi: 'मैंने कभी ऐसा नहीं किया:', ar: 'لم يسبق لي أن' };
function viewBottle() {
  const P = S.play, n = P.names.length;
  const seats = P.names.map((a, i) => { const v = (i / n) * 2 * Math.PI; return `<li class="no-i18n ${P.card && P.at === i ? 'on' : ''}" style="left:${50 + 43 * Math.sin(v)}%;top:${50 - 43 * Math.cos(v)}%">${esc(a)}</li>`; }).join('');
  return `${head('Snurra flaskan')}<div class="spel-body spel-flaskan spel-play"><div class="spel-table ${P.card ? 'small' : ''}">${n ? `<ul>${seats}</ul>` : ''}<button type="button" class="spel-bottle" data-g="spin" aria-label="Snurra flaskan" style="transform:translate(-50%,-50%) rotate(${P.deg}deg)">${BOTTLE}</button></div>
    ${P.card ? `<div class="spel-say" aria-live="polite">${n ? `<p class="spel-who no-i18n">${esc(P.names[P.at])}</p>` : '<p class="spel-who">Du som flaskan pekar på</p>'}<p class="spel-text no-i18n"><small>${NEVER[P.card.lang]}</small>${esc(P.card.t)}</p><p class="meta">Läs högt. Alla som har gjort det räcker upp handen, och du väljer vem som ska berätta.</p></div>
      <div class="spel-foot"><button type="button" class="primary" data-g="spin">Snurra igen</button><button type="button" class="link" data-g="swap">Byt kort</button></div>`
    : `<div class="spel-foot"><p class="spel-hint">${P.spinning ? '&nbsp;' : 'Tryck på flaskan'}</p></div>`}</div>`;
}
function spin() {
  const P = S.play;
  if (P.spinning) return;
  const card = drawCard('flaskan', P.kinds);
  if (!card) return end();
  const n = P.names.length;
  let at = n ? rnd(n) : 0;
  if (n > 2 && at === P.at) at = (at + 1 + rnd(n - 1)) % n; // inte samma person två gånger i rad
  const target = n ? (at / n) * 360 : rnd(360);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const turn = (calm ? 0 : 4 + rnd(3)) * 360 + (((target - P.deg) % 360) + 360) % 360;
  P.card = null; P.spinning = true; draw();
  const el = root.querySelector('.spel-bottle'), ms = calm ? 300 : 3200;
  P.deg += turn;
  el.getBoundingClientRect(); // så att webbläsaren ser startläget
  el.style.transition = `transform ${ms}ms cubic-bezier(.12,.75,.12,1)`;
  el.style.transform = `translate(-50%,-50%) rotate(${P.deg}deg)`;
  setTimeout(() => { if (S.play !== P) return; P.spinning = false; P.at = at; P.card = card; navigator.vibrate?.(60); draw(); }, ms + 250);
}

// ---------- Förfesten ----------

const KINDS = { U: 'Uppdrag', T: 'Peka på tre', H: 'Hellre', R: 'Ny regel', D: 'Duell' };
const HELP = { T: 'Räkna till tre och peka allihop. Den som flest pekar på får försvara sig.', H: 'Välj sida samtidigt. De som är färre får förklara sig.', R: 'Regeln gäller tills nästa regel kommer.', D: 'Förloraren drar nästa kort.' };
function nextParty() {
  const P = S.play;
  // Sorterna blandas med vikter. Är en sort slut provas de andra.
  const bag = P.levels.includes('bas') ? shuffle(['U', 'U', 'U', 'T', 'T', 'T', 'H', 'H', 'D', 'R']) : [];
  const order = P.levels.includes('vuxen') ? (bag.length && rnd(3) ? [...bag, 'vuxen'] : ['vuxen', ...bag]) : bag;
  let c = null;
  for (const k of [...new Set(order)]) { c = drawCard('forfesten', [k]); if (c) break; }
  if (!c) return end();
  let kind = c.k, text = c.t;
  if (kind === 'vuxen') [kind, text] = [text.slice(0, 1), text.slice(2)];
  P.turn = (P.turn + 1) % P.names.length;
  const others = P.names.filter((_, i) => i !== P.turn), a = P.names[P.turn], b = others[rnd(others.length)];
  text = text.replaceAll('{a}', () => a).replaceAll('{b}', () => b);
  if (kind === 'R') P.rule = text;
  P.card = { kind, text };
  draw();
}
function viewParty() {
  const { card: c, rule } = S.play;
  return `${head('Förfesten')}<div class="spel-body spel-forfesten spel-play"><div class="spel-say big spel-k${c.kind}" aria-live="polite"><p class="spel-who">${KINDS[c.kind]}</p>
      ${c.kind === 'H' ? `<div class="spel-or">${c.text.split(' / ').map((o) => `<p class="spel-text no-i18n">${esc(o)}</p>`).join('<span>eller</span>')}</div>` : `<p class="spel-text no-i18n">${esc(c.text)}</p>`}
      ${HELP[c.kind] ? `<p class="meta">${HELP[c.kind]}</p>` : ''}</div>
    ${rule && c.kind !== 'R' ? `<p class="spel-rule"><span>Regel just nu:</span> <span class="no-i18n">${esc(rule)}</span></p>` : ''}
    <div class="spel-foot"><button type="button" class="primary" data-g="next">Nästa kort</button></div></div>`;
}

// ---------- Dejten ----------

const PHASES = { latt: 'Lätt', nyfiken: 'Nyfiken', djup: 'Djup', uppdrag: 'Gör tillsammans' };
function startDate(P) {
  const [a, b, c, u] = LENS[S.len][1], plan = [...Array(a).fill('latt'), ...Array(b).fill('nyfiken'), ...Array(c).fill('djup')];
  for (let i = u; i > 0; i--) plan.splice(Math.round((plan.length * i) / (u + 1)), 0, 'uppdrag');
  Object.assign(P, { plan, i: -1, turn: rnd(2) });
}
function nextDate(swap) {
  const P = S.play;
  if (!swap) { P.i++; P.turn = 1 - P.turn; }
  // Är en fas slut i gratiskorten går vi vidare till nästa.
  while (P.i < P.plan.length) {
    const c = drawCard('dejten', [P.plan[P.i]]);
    if (c) { P.card = c; return draw(); }
    if (swap) { S.msg = 'Det finns inga fler kort av den sorten.'; return draw(); }
    P.i++;
  }
  P.done = owned('dejten');
  end();
}
function viewDate() {
  const P = S.play, k = P.card.k;
  return `${head('Dejten')}<div class="spel-body spel-dejten spel-play"><div class="spel-bar" aria-hidden="true"><i style="width:${((P.i + 1) / P.plan.length) * 100}%"></i></div>
    <div class="spel-say big" aria-live="polite"><p class="spel-who">${PHASES[k]}</p><p class="spel-text no-i18n">${esc(P.card.t)}</p>
    ${k === 'uppdrag' ? '' : `<p class="meta"><b class="no-i18n">${esc(P.names[P.turn])}</b> <span>läser och svarar först.</span></p>`}</div>${msg()}
    <div class="spel-foot"><button type="button" class="primary" data-g="next">Nästa kort</button><button type="button" class="link" data-g="swap">Byt kort</button></div></div>`;
}

// ---------- Vem ljuger? ----------

function dealLiar() {
  const P = S.play, c = drawCard('vemljuger', ['ord']);
  if (!c) return end();
  const [cat, word] = c.t.split('|');
  Object.assign(P, { cat, word, liar: rnd(P.names.length), first: rnd(P.names.length), i: 0, step: 'pass' });
  draw();
}
function viewLiar() {
  const P = S.play, me = P.names[P.i];
  const body = {
    pass: () => `<p>Ge telefonen till</p><p class="spel-text no-i18n">${esc(me)}</p><button type="button" class="primary" data-g="show">Visa mitt ord</button><p class="meta">Se till att ingen annan tittar.</p>`,
    see: () => (P.i === P.liar ? `<p class="spel-who">Du ljuger</p><p class="spel-text">Du vet inte ordet</p><p><span>Ledtråd:</span> <b class="no-i18n">${esc(P.cat)}</b></p><p class="meta">Låtsas att du vet och försök lista ut ordet.</p>` : `<p class="spel-who">Det hemliga ordet</p><p class="spel-text no-i18n">${esc(P.word)}</p><p class="meta">En av er vet inte ordet. Avslöja inte för mycket.</p>`) + '<button type="button" class="primary" data-g="hide">Dölj och skicka vidare</button>',
    talk: () => `<p class="spel-who">Prata</p><p class="spel-text">Säg ett ord var</p><p><b class="no-i18n">${esc(P.names[P.first])}</b> <span>börjar. Gå två varv och rösta sedan om vem som ljuger.</span></p><button type="button" class="primary" data-g="reveal">Visa vem som ljög</button>`,
    end: () => `<p class="spel-who">Ljugaren var</p><p class="spel-text no-i18n">${esc(P.names[P.liar])}</p><p><span>Ordet var</span> <b class="no-i18n">${esc(P.word)}</b></p><button type="button" class="primary" data-g="next">Ny runda</button>`,
  }[P.step]();
  return `${head('Vem ljuger?')}<div class="spel-body spel-vemljuger spel-play"><div class="spel-say big" aria-live="polite">${body}</div></div>`;
}

// ---------- Spelets gång ----------

function start() {
  const g = game(S.id), names = named().slice(0, g.max);
  if (isFun(g.id)) {
    if (g.names === 'need' && names.length < g.min) return;
    parked = null; quizLeave(); S.play = { names: g.names ? names : [], pick: g.pick ? picked(g) : '' }; S.screen = 'play'; S.msg = '';
    awake();
    return funStart(g.id);
  }
  if (isSaga(g.id)) {
    parked = null; quizLeave(); S.play = { names: [] }; S.screen = 'play'; S.msg = '';
    awake();
    return sagaStart(g.id);
  }
  if (!g.optional && names.length < g.min) return;
  if (g.levels && !chosen(g).length) { S.msg = 'Välj minst en sorts kort.'; return draw(); }
  parked = null; quizLeave();
  const P = S.play = { names, kinds: g.levels ? chosen(g) : [], levels: g.levels ? chosen(g) : [], deg: 0, at: -1, turn: -1, card: null, rule: '' };
  S.screen = 'play'; S.msg = '';
  awake();
  if (g.id === 'flaskan') return draw(true);
  if (g.id === 'forfesten') return nextParty();
  if (g.id === 'dejten') { startDate(P); return nextDate(); }
  dealLiar();
}
function end() { S.screen = 'end'; draw(true); }
const sleep = () => { wake?.release?.().catch(() => {}); wake = null; };
function quit() { funStop(); if (S.play?.saga) sagaStop(); S.play = null; parked = null; sleep(); }
const PLAY = { flaskan: viewBottle, forfesten: viewParty, dejten: viewDate, vemljuger: viewLiar };

// Spelen ritas i appens vanliga yta (#view), med samma bakgrund, sidhuvud och meny som resten. Vyn heter 'spel'.
const showing = () => !!root?.isConnected && x.state.view === 'spel';
export function draw(top = false) {
  if (!showing()) return;
  const html = S.screen === 'game' ? viewGame() : S.screen === 'end' ? viewEnd() : S.screen === 'quiz' ? quizView(head) : S.screen === 'play' ? (isFun(S.id) ? `${head(game(S.id).name)}<div class="spel-body spel-play fun-${S.id}">${viewFun(S.id)}</div>` : isSaga(S.id) ? `${head(game(S.id).name)}<div class="spel-body spel-play">${viewSaga()}</div>` : PLAY[S.id]()) : '';
  // Det man håller på att skriva får inte försvinna när något ändras i bakgrunden.
  const typed = [...root.querySelectorAll('input[name],textarea[name]')].map((el) => ({ name: el.name, value: el.value, on: el === document.activeElement, a: el.selectionStart, b: el.selectionEnd }));
  const page = root.parentElement, y = page.scrollTop;
  root.innerHTML = html;
  page.scrollTop = top ? 0 : y;
  if (S.screen === 'play' && isFun(S.id)) funMounted();
  if (S.screen === 'play' && isSaga(S.id)) sagaMounted();
  for (const t of typed) {
    const el = root.querySelector(`[name="${t.name}"]`);
    if (!el) continue;
    el.value = t.value;
    if (t.on) { el.focus({ preventScroll: true }); el.setSelectionRange(t.a, t.b); }
  }
}
const awake = () => navigator.wakeLock?.request('screen').then((l) => { if (S.play && showing()) { sleep(); wake = l; } else l.release().catch(() => {}); }).catch(() => {});
function build() {
  root = document.createElement('div');
  root.id = 'games'; root.className = 'spel';
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b && !b.disabled) act(b.dataset.g, b.dataset.v, b); });
  const fun = (fn) => (e) => { if (S.screen === 'play' && isFun(S.id)) fn(e); };
  root.addEventListener('pointerdown', fun(funDown)); root.addEventListener('click', fun(funClick));
  root.addEventListener('change', (e) => { if (e.target.dataset.gbox === 'agree') S.agree = e.target.checked; });
  root.addEventListener('submit', (e) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.target;
    if (f.dataset.gform !== 'name') return quizForm(f);
    const n = f.elements.name.value.trim().slice(0, 20), g = game(S.id);
    if (!n || named().length >= g.max) return;
    if (named().some((a) => a.toLowerCase() === n.toLowerCase())) { S.msg = 'Namnet finns redan.'; return draw(); }
    named().push(n); saveNames(); S.msg = ''; f.reset(); draw();
    root.querySelector('[name="name"]')?.focus({ preventScroll: true });
  });
  // Telefonens bakåtknapp går ett steg tillbaka i spelet i stället för att stänga appen.
  addEventListener('popstate', () => { stepped = false; if (!showing()) return; if (S.play?.saga && S.play.back.length) sagaBack(); else act('back'); if (showing()) step(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.play && showing() && isFun(S.id)) { funPause(); draw(); } if (document.visibilityState === 'visible' && S.play && showing()) awake(); });
}
let stepped = false;
function step() { if (!stepped) { stepped = true; history.pushState(null, ''); } }
// Körs av setView i app.js när vyn 'spel' visas.
export function mountGames(page) {
  if (S.screen === 'list') return x.showList(); // efter en omladdning finns inget spel att visa
  if (!root) build();
  page.classList.add('spel-on'); page.replaceChildren(root); step(); draw(true);
}
function show() { if (showing()) draw(true); else x.setView('spel'); }
async function openPage(id) {
  S.id = id; S.screen = 'game'; S.msg = ''; S.agree = S.sure = false; S.askAdult = '';
  show();
  await (isSaga(id) ? loadSaga(id) : isFun(id) ? loadFun(x.state.lang) : loadFree()).catch(() => { S.msg = isSaga(id) ? 'Kunde inte hämta berättelsen. Kontrollera nätet och försök igen.' : 'Kunde inte hämta korten. Kontrollera nätet och försök igen.'; });
  draw();
  if (isFun(id) || isSaga(id)) return;
  if (!S.sales) loadShop();
  if (user()) loadBuy(id);
}

// Tillbaka till Spel & Berättelser i fliken Upplev.
function toList() { S.screen = 'list'; x.showList(); }

const ACTS = {
  open: (v) => openPage(v),
  list: () => { quit(); toList(); },
  back: () => {
    S.msg = '';
    if (S.screen === 'quiz') return quizBack();
    if (S.screen === 'game') return toList();
    quit(); S.screen = 'game'; draw(true);
  },
  'name-del': (v) => { named().splice(Number(v), 1); saveNames(); draw(); },
  level: (v) => {
    const g = game(S.id), l = chosen(g);
    if (v === 'vuxen' && !l.includes(v) && !S.adult) { S.askAdult = v; return draw(); }
    S.levels[g.id] = l.includes(v) ? l.filter((k) => k !== v) : [...l, v]; S.msg = ''; draw();
  },
  'adult-yes': () => { S.adult = true; S.askAdult = ''; S.levels[S.id].push('vuxen'); draw(); },
  'adult-no': () => { S.askAdult = ''; draw(); },
  pick: (v) => { S.picks[S.id] = v; draw(); },
  len: (v) => { S.len = Number(v); draw(); },
  start,
  again: () => { forgetSeen(S.id); if (S.id === 'vemsade') { S.screen = 'game'; return draw(true); } start(); },
  spin,
  next: () => { S.msg = ''; ({ forfesten: nextParty, dejten: nextDate, vemljuger: dealLiar })[S.id](); },
  swap: () => { S.msg = ''; if (S.id === 'dejten') return nextDate(true); const c = drawCard('flaskan', S.play.kinds); if (!c) return end(); S.play.card = c; draw(); },
  show: () => { S.play.step = 'see'; draw(); },
  hide: () => { const P = S.play; P.i++; P.step = P.i < P.names.length ? 'pass' : 'talk'; draw(); },
  reveal: () => { S.play.step = 'end'; draw(); },
  login: () => { document.querySelector('#btn-settings')?.click(); const a = document.querySelector('#account'); a?.closest('details')?.setAttribute('open', ''); a?.scrollIntoView({ block: 'start' }); },
  buy: (v, b) => { const stop = landStop(S.sales); if (stop) { S.msg = stop; return draw(); } return run(b, async () => { location.href = (await x.cloud.callServer('buyTour', { ...buyInfo(S.sales), product: v, currency: currency().toLowerCase() })).url; }); },
  unlock: (v, b) => { if (!S.agree && !purchase(S.id)?.gift) { S.msg = REASONS.consent; return draw(); } return run(b, async () => { await x.cloud.callServer('openTour', { tour: v, consent: S.agree }); await loadBuy(S.id); draw(); }); },
  'regret-ask': () => { S.sure = true; draw(); },
  regret: (v, b) => run(b, async () => { await x.cloud.callServer('regretTour', { tour: v }); S.sure = false; await loadBuy(S.id); S.msg = 'Köpet är ångrat. Pengarna kommer tillbaka till ditt kort inom några dagar.'; draw(); }),
  'quiz-room': () => quizGo('room'),
  'quiz-one': () => quizGo('one'),
};
function quizGo(mode) {
  if (!chosen(game('vemsade')).length) { S.msg = 'Välj minst en sorts kort.'; return draw(); }
  const d = deck('vemsade');
  quit();
  S.screen = 'quiz'; S.msg = '';
  quizStart(mode, chosen(game('vemsade')).flatMap((k) => d[k] || []));
}
function act(k, v, b) { if (k.startsWith('s-')) return sagaAct(k, v); if (k.startsWith('f-')) { if (S.play?.fun) funAct(k, v, b); return; } if (ACTS[k]) return ACTS[k](v, b); if (S.screen === 'quiz') quizAction(k, v, b); }

// ---------- För resten av appen ----------

export function initGames(ctx) {
  x = ctx;
  initFun({ P: () => S.play, el: () => root, draw, esc, shuffle, showing, lang: () => x.state.lang });
  initSagor({ P: () => S.play, el: () => root, draw, esc, showing, lang: () => x.state.lang, isSpeaking: ctx.isSpeaking, stopSpeaking: ctx.stopSpeaking });
  initQuiz({ ...ctx, draw, shuffle, names: () => S.names, setNames: (l) => { S.names = l; write('spel-namn', l); }, cardLang,
    leave: (screen) => { S.id = 'vemsade'; if (screen === 'list') return toList(); S.screen = screen; draw(true); }, login: ACTS.login });
}
export function openGame(id) { if (game(id)) openPage(id); else toList(); }
// Körs när man går till en annan flik eller startsidan. Ett pågående spel väntar tills man trycker Fortsätt, eller tills appen stängs.
export function parkGame() {
  if (S.screen === 'play' || (S.screen === 'quiz' && quizOngoing())) { parked = { id: S.screen === 'quiz' ? 'vemsade' : S.id, screen: S.screen }; quizFront(false); sleep(); if (S.play?.fun) funPause(); if (S.play?.saga) sagaPause(); }
  else if (!parked) dropGame();
  S.screen = 'list';
  document.querySelector('#view').classList.remove('spel-on');
}
export function resumeGame() {
  if (!parked) return toList();
  S.id = parked.id; S.screen = parked.screen; S.msg = ''; parked = null;
  quizFront(true);
  show();
  if (S.play) awake();
}
export const parkedCard = () => (parked ? `<div class="card tur-resume"><h2>${game(parked.id).name}</h2><p class="meta">Du är mitt i den här.</p><div class="tur-row"><button type="button" class="primary small" data-games="resume">Fortsätt</button><button type="button" class="link inline" data-games="quit">Avsluta</button></div></div>` : '');
export function dropGame() { quit(); quizLeave(); }
// Ett spel pågår: då laddas appen inte om för en ny version.
export const gamesBusy = () => showing() || !!parked;
// Listan under Spel & Berättelser i fliken Upplev.
export const gamesCard = () => `<div class="card" id="spel-kort"><h2>Spel & Berättelser</h2><p class="meta">Spel och spökberättelser för barn och vuxna, var ni än är.</p><h3 class="spel-age" id="spel-age">Hur gamla är ni?</h3><div class="chips" role="group" aria-labelledby="spel-age">${AGES.map(([k, l]) => `<button type="button" class="chip ${S.age === k ? 'on' : ''}" aria-pressed="${S.age === k}" data-games="age" data-id="${k}">${l}</button>`).join('')}</div>${rows()}</div>`;
// Tryck på något med data-games någonstans i appen
export function gamesTap(b, askQuit) {
  const a = b.dataset.games;
  if (a === 'play') openPage(b.dataset.id);
  else if (a === 'quiz') { parked = null; S.id = 'vemsade'; S.screen = 'quiz'; quizInvite(); show(); }
  else if (a === 'age') { S.age = Number(b.dataset.id); S.picks = {}; write('spel-alder', S.age); x.render(); }
  else if (a === 'resume') resumeGame();
  else if (a === 'quit') askQuit(() => { dropGame(); x.render(); });
}
// Till guiden "Vad ska vi göra?": bara det som går att köpa just nu.
export const guideGames = () => (salesOn() ? CARDS.filter((g) => S.products[g.id]).map((g) => ({ id: g.id, name: g.name, desc: g.desc, price: S.products[g.id].price, mins: g.mins, who: g.who, mood: g.mood, adult: false })) : []);
export const loadGameShop = loadShop;
export function gamesAccount() { if (!showing()) return; if (S.screen === 'game') { if (isFun(S.id) || isSaga(S.id)) return; loadShop(); loadBuy(S.id); } else if (S.screen === 'quiz') quizAccount(); }
// ?sallskap=<spel> öppnar ett spel (även efter köp), ?quiz=<kod> är en inbjudan till Vem sa det?
export function gamesFromLink() {
  const q = new URLSearchParams(location.search), id = q.get('sallskap'), code = q.get('quiz');
  if (!id && !code) { if (!quizWasOpen()) return false; S.id = 'vemsade'; S.screen = 'quiz'; quizInvite(); show(); return true; }
  history.replaceState(null, '', location.pathname);
  if (code) { S.id = 'vemsade'; S.screen = 'quiz'; quizInvite(code.toUpperCase()); show(); return true; }
  openGame(id === BUNDLE ? CARDS[0].id : id);
  if (q.get('kop') === 'klar') waitForBuy(id);
  return true;
}
