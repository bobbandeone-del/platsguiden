// Byggstenar och startmallar för den som skapar en upplevelse.
// Fliken Skapa och "Lägg till" ritas från listorna här. En ny byggsten eller mall är en ny rad.
//
// Ett steg ser likadant ut vilken byggsten det än kommer från:
//   { id, name, story, img, aud, lat, lon, free, ch, ar }
//   free: true = steget behöver ingen plats och kommer direkt efter det förra. Annars startar det när man är framme.
//   ch: högst en utmaning, se CHALLENGES.
//   ar: föremål som syns i kameran, se ar.js och arForm i tours.js.

// Utmaningarna. ch = { type, q, pts, hint } och dessutom:
//   quiz: options, correct · text: answer · number: answer, tol (hur nära som räcker) · order: options i rätt ordning
//   mission: secs (0 = ingen tidsgräns), photo (deltagarna tar en bild)
export const CHALLENGES = [['quiz', 'Välj rätt svar'], ['text', 'Skriv svaret'], ['number', 'Gissa siffran'], ['order', 'Rätt ordning'], ['mission', 'Uppdrag']];
export const MAX_ORDER = 6;
const list = (o, n) => Array.from({ length: n }, (_, i) => o?.[i] || '');
export function newChallenge(type, old = {}) {
  const c = { type, q: old.q || '', pts: old.pts || 10, hint: old.hint || '' };
  if (type === 'quiz') Object.assign(c, { options: list(old.options, 4), correct: old.correct || 0 });
  if (type === 'order') c.options = list(old.options, MAX_ORDER);
  if (type === 'text' || type === 'number') c.answer = old.answer || '';
  if (type === 'number') c.tol = old.tol || 0;
  if (type === 'mission') Object.assign(c, { secs: old.secs || 0, photo: !!old.photo });
  return c;
}

export const BLOCKS = [
  { k: 'story', icon: 'book', label: 'Berättelse', help: 'Text, bild eller din egen röst.', make: () => ({}) },
  { k: 'quiz', icon: 'quiz', label: 'Quizfråga', help: 'Två till fyra svar att välja mellan.', make: () => ({ ch: newChallenge('quiz') }) },
  { k: 'text', icon: 'lock', label: 'Gåta eller kod', help: 'Deltagarna skriver svaret själva.', make: () => ({ ch: newChallenge('text') }) },
  { k: 'number', icon: 'target', label: 'Gissa siffran', help: 'Ett årtal, ett antal eller en ålder. Du väljer hur nära som räcker.', make: () => ({ ch: newChallenge('number') }) },
  { k: 'order', icon: 'order', label: 'Rätt ordning', help: 'Händelser eller saker som ska sorteras.', make: () => ({ ch: newChallenge('order') }) },
  { k: 'mission', icon: 'flag', label: 'Uppdrag', help: 'Något att göra, gärna på tid.', make: () => ({ ch: newChallenge('mission') }) },
  { k: 'photo', icon: 'cam', label: 'Fotouppdrag', help: 'Deltagarna tar en bild. Alla bilder visas i slutet.', make: () => ({ ch: newChallenge('mission', { photo: true }) }) },
  { k: 'ar', icon: 'search', label: 'Föremål i kameran', help: 'Ett lik, en lapp eller en skatt som bara finns i telefonen.', make: () => ({}) },
];
// Vilken byggsten ett steg är. Räknas ut från innehållet, så att äldre turer också får rätt.
export const kindOf = (s) => (!s.ch ? (s.ar || s.k === 'ar' ? 'ar' : 'story') : s.ch.type === 'mission' && s.ch.photo ? 'photo' : s.ch.type);
export const blockOf = (s) => BLOCKS.find((b) => b.k === kindOf(s)) || BLOCKS[0];

// steps: [byggsten, tillägg till steget]. ch i tillägget läggs ihop med byggstenens. Texterna översätts till skaparens språk.
export const TEMPLATES = [
  { k: 'tour', icon: 'play', label: 'Guidad tur', help: 'Visa runt i en stad, längs en stig eller i ditt eget kvarter.', types: ['guide'], steps: [['story']] },
  { k: 'dayout', icon: 'cal', label: 'Utflyktsdag', help: 'En hel dag med ställen du gillar: saker att göra, mat och sevärdheter.', types: ['utflykt'], mode: 'drive', steps: [['story']] },
  { k: 'idol', icon: 'feet', label: 'I en idols fotspår', help: 'Platserna som formade någon du beundrar. Eller ditt eget liv, om det är dig de följer.', types: ['guide'], themes: ['fotspar'],
    steps: ['Barndomen', 'Där drömmen började', 'Genombrottet', 'Platsen som fansen vill se'].map((name) => ['story', { name }]) },
  { k: 'quiz', icon: 'quiz', label: 'Quiz', help: 'Skriv egna frågor och svar, för festen, bilen eller soffan.', types: ['quiz'],
    steps: [['quiz', { free: true }], ['number', { free: true }], ['order', { free: true }]] },
  { k: 'life', icon: 'book', label: 'Ditt eget liv', help: 'Kapitel med bilder och din egen röst. Berätta om dig, familjen eller någon du minns.', types: ['berattelse'], themes: ['liv'], audience: 'invited',
    steps: ['Där allt började', 'Barndomen', 'Kärleken', 'Det som förändrade allt', 'I dag'].map((name) => ['story', { free: true, name }]) },
  { k: 'party', icon: 'party', label: 'Svensexa, möhippa eller fest', help: 'Uppdrag, foton och frågor om huvudpersonen. Spela i lag, var ni vill.', types: ['spel'], themes: ['fest'],
    steps: [['quiz', { free: true, ch: { q: 'Hur träffades paret?' } }], ['photo', { free: true, ch: { q: 'Ta en gruppbild där alla härmar huvudpersonen' } }],
      ['mission', { free: true, ch: { q: 'Nämn tio saker som huvudpersonen älskar', secs: 60 } }], ['number', { free: true, ch: { q: 'Vilket år träffades paret?', tol: 1 } }],
      ['mission', { free: true, ch: { q: 'Håll ett kort tal för huvudpersonen', pts: 20 } }]] },
  { k: 'hunt', icon: 'chest', label: 'Skattjakt', help: 'Gömda platser och gåtor. Deltagarna ser bara riktning och avstånd.', types: ['skattjakt'], secret: true, steps: [['text'], ['text'], ['text']] },
  // Hela spelet finns i mystery.js och läggs ut runt den som skapar det (createMystery i tours.js).
  { k: 'mystery', icon: 'search', label: 'Ett färdigt detektivspel', help: 'Läggs ut runt dig på en gång. Leta efter ledtrådar med kameran, eller ändra det till ditt eget.', types: ['spel'], themes: ['brott'], steps: [] },
  { k: 'ghost', icon: 'ghost', label: 'Spökrunda', help: 'Kusliga berättelser på platserna där det hände. Bäst efter mörkrets inbrott.', types: ['guide'], themes: ['spok'],
    steps: [['story'], ['mission', { ch: { q: 'Blunda och var helt tysta. Vad hör ni?', secs: 30 } }], ['story']] },
  { k: 'roles', icon: 'mask', label: 'Gruppspel med roller', help: 'Alla får olika ledtrådar i sin egen telefon. Du får ett färdigt mordfall att spela eller bygga om.', types: ['spel'], themes: ['brott'], ready: true, steps: [] },
  { k: 'blank', icon: 'spark', label: 'Något helt eget', help: 'Börja tomt och blanda byggstenarna som du vill.', types: ['upplevelse'], steps: [] },
];
export function buildSteps(tpl, newStep, tr) {
  return tpl.steps.map(([k, extra = {}]) => {
    const made = BLOCKS.find((b) => b.k === k).make();
    const { ch, ...rest } = extra;
    const s = { ...newStep(), k, ...made, ...rest };
    if (s.name) s.name = tr(s.name);
    if (ch) s.ch = { ...s.ch, ...ch, q: tr(ch.q) };
    return s;
  });
}

// "1 912", "3,5" och "3.5" är alla tal. Även siffror från arabiska, hindi- och kinesiska tangentbord räknas.
const digits = (s) => s.normalize('NFKC').replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f]/g, (d) => (d.charCodeAt(0) - (d < '\u0966' ? 0x660 : 0x966)) & 15).replace('\u066b', '.');
export const toNumber = (v) => { const s = digits(String(v ?? '')).replace(/[\s\u00a0]/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
export const closeEnough = (given, c) => Math.abs(toNumber(given) - toNumber(c.answer)) <= (c.tol || 0) + 1e-9;
const filled = (c) => c.options.map((o, i) => [o.trim(), i]).filter(([o]) => o);
export const orderItems = (c) => filled(c).map(([, i]) => i);
export const rightOrder = (picked, c) => orderItems(c).every((i, n) => picked[n] != null && c.options[picked[n]].trim() === c.options[i].trim());
export function shuffled(c) {
  const a = orderItems(c);
  for (let n = 0; n < 20; n++) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (!rightOrder(a, c)) break;
  }
  return a;
}
export function challengeReady(c) {
  if (!c.q.trim()) return false;
  if (c.type === 'quiz') return filled(c).length >= 2 && !!c.options[c.correct]?.trim();
  if (c.type === 'order') return filled(c).length >= 2;
  if (c.type === 'text') return !!c.answer.trim();
  if (c.type === 'number') return Number.isFinite(toNumber(c.answer));
  return true;
}

// Skapa och tjäna pengar. Visas på startsidan (med knappen), i Skapa eget och i rutan "Vad vill du skapa?".
// Försäljningen är inte öppen: ändra texterna här, i välkomsten och i hjälpen (index.html) när den öppnar.
export const earnCard = (lang, button) => `<section class="earn"><h2>Tjäna pengar på det du kan berätta</h2>
    <p>Skapa en tur, ett spel eller en berättelse. När försäljningen öppnar sätter du priset, och hälften av det som är kvar efter moms och kortavgift går till dig.</p>
    <div class="earn-row">${button ? '<button type="button" class="primary" data-earn="create">Börja skapa</button>' : ''}<a href="https://storiway.com/create?sprak=${lang}#earn" target="_blank" rel="noopener">Räkna på vad du kan tjäna</a></div></section>`;

// Idolers fotspår. Visas på startsidan och överst bland upplevelserna. Skriv aldrig att en viss levande person är med förrän det stämmer.
export const idolCard = (lang, ic, on = false) => `<section class="idol"><span class="idol-ic" aria-hidden="true">${ic}</span><h2>Gå i dina idolers fotspår</h2>
    <p>Se platserna där de växte upp, slog igenom och blev dem du beundrar. Du får höra berättelsen på plats.</p>
    <div class="earn-row"><button type="button" class="primary" data-tur="${on ? 'idol-off' : 'idol'}">${on ? 'Visa alla upplevelser' : 'Visa fotspåren'}</button><a href="https://storiway.com/create?sprak=${lang}#idol" target="_blank" rel="noopener">Är du själv känd? Berätta själv</a></div></section>`;
