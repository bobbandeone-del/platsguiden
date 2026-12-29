// Skapa en upplevelse: en fråga i taget. Allt som inte behövs för att komma igång ligger under "Fler val".
//   Svaren sparas direkt i ett vanligt utkast (tours.js), så inget går förlorat om man lämnar appen mitt i.
//   Efter sista frågan öppnas översikten, där man bygger vidare och kan ändra allt.
//   tours.js skickar in sina hjälpfunktioner via initMake(ctx). Under tiden är T.screen 'make' och E utkastet:
//   E.kind = mallen i blocks.js, E.step = vilken fråga man är på (från 1), E.page = steget i utkastet.
import { icon, row, iconChip } from './icons.js?v=96';
import { earnCard } from './blocks.js?v=96';

let c = null;
export const initMake = (ctx) => { c = ctx; };
let more = false; // Fler val på första frågan

const KINDS = [['tour', 'pin', 'Visa runt på en plats', 'En tur med stopp på kartan'], ['game', 'game', 'Göra ett spel eller en fest', 'Frågor, uppdrag och poäng'], ['life', 'mic', 'Berätta om ett liv', 'Kapitel, bilder och din röst']];
const MORE = [['quiz', 'quiz', 'Quiz'], ['hunt', 'chest', 'Skattjakt'], ['ghost', 'moon', 'Spökrunda'], ['party', 'cal', 'Svensexa eller möhippa'], ['roles', 'ppl', 'Spel med roller'], ['mystery', 'search', 'Detektivspel'], ['place', 'pin', 'En plats som saknas'], ['blank', 'plus', 'Börja tomt']];
// Den tredje frågan beror på vad man skapar. Quiz och "Börja tomt" behöver ingen.
const THIRD = { tour: 'where', hunt: 'where', ghost: 'where', game: 'how', party: 'how', life: 'whom' };
const FIRST = { game: 'Första uppdraget', party: 'Första frågan', quiz: 'Första frågan', life: 'Första kapitlet' };
const questions = (kind) => ['name', THIRD[kind], kind !== 'blank' && 'first', 'who'].filter(Boolean);

const title = (t) => `<h1 class="make-h1">${t}</h1>`;
const next = '<button type="button" class="primary make-next" data-tur="make-next">Nästa</button>';
const choice = (ic, label, sub, on, attrs) => `<button type="button" class="nav-row ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attrs}>${icon(ic)}<span class="nav-txt"><b>${label}</b>${sub ? `<span class="meta">${sub}</span>` : ''}</span></button>`;

// E är null på den första frågan, innan det finns något utkast.
export function viewMake(E) {
  const n = E ? questions(E.kind).length : 4, at = E ? E.step : 0;
  const head = `<button type="button" class="link tur-back" data-tur="make-prev">‹ Tillbaka</button><div class="make-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${n + 1}" aria-valuenow="${at + 1}"><i style="width:${Math.round(((at + 1) / (n + 1)) * 100)}%"></i></div>`;
  if (!E) return `${head}${title('Vad vill du göra?')}${earnCard(c.x.state.lang)}${KINDS.map(([k, ic, l, sub]) => row(ic, l, sub, `data-create="${k}"`)).join('')}
    <button type="button" class="link make-more" data-tur="make-more" aria-expanded="${more}">${more ? 'Färre val' : 'Fler val'}</button>
    ${more ? `<div class="chips">${MORE.map(([k, ic, l]) => iconChip(ic, l, false, `data-create="${k}"`)).join('')}</div>` : ''}`;
  const t = c.getMine(E.id), q = questions(E.kind)[at - 1];
  return head + { name: viewName, where: viewWhere, how: viewHow, whom: viewWhom, first: viewFirst, who: viewWho }[q](t, t.steps[0], E);
}
const viewName = (t) => `${title('Vad ska den heta?')}<form data-turform="make-next"><input class="tur-in" data-tf="title" maxlength="120" value="${c.esc(t.title)}" placeholder="Till exempel Min barndoms gata" aria-label="Namn" autocomplete="off">
    <button class="primary make-next">Nästa</button></form>`;
function viewWhere(t, s, E) {
  const on = c.placed(s);
  return `${title('Var börjar turen?')}${choice('pin', 'Här där jag är', '', false, 'data-tur="here"')}
    ${E.map || on ? `<div class="card tur-form"><form data-turform="place" class="tur-search"><input class="tur-in" id="tur-place" value="${c.esc(E.q || '')}" type="search" enterkeyhint="search" placeholder="Sök plats eller adress" aria-label="Sök plats eller adress"><button class="primary small">Sök</button></form>
      <div id="tur-results">${E.found || ''}</div><p class="meta">Sök, eller tryck på kartan där stoppet är. Dra nålen för att finjustera.</p><div class="tur-map-slot"></div>
      ${on ? `<label>Stoppets namn<input class="tur-in" data-tf="name" maxlength="120" value="${c.esc(s.name)}" placeholder="T.ex. Neptunusfontänen"></label>` : ''}</div>`
    : choice('trip', 'Välj på kartan', '', false, 'data-tur="make-map"')}${next}`;
}
const viewHow = (t, s, E) => `${title('Hur spelar man?')}${choice('me', 'På en telefon', 'Alla spelar tillsammans', E.group === false, 'data-tur="make-group" data-v=""')}
    ${choice('ppl', 'Var och en på sin telefon', 'Du bjuder in med en länk när spelet är klart', E.group, 'data-tur="make-group" data-v="1"')}
    ${E.group ? `<details class="tur-more" data-fold="roles" ${E.fold?.roles ?? t.roles?.length ? 'open' : ''}><summary>Ge spelarna roller</summary>${c.room.rolesForm(t)}</details>` : ''}${next}`;
const viewWhom = (t, s, E) => `${title('Vem handlar det om?')}${choice('me', 'Mig själv', '', E.whom === 'me', 'data-tur="make-whom" data-v="me"')}${choice('ppl', 'Någon jag känner', '', E.whom === 'other', 'data-tur="make-whom" data-v="other"')}
    ${E.whom === 'other' ? '<p class="meta">Fråga personen innan du delar berättelsen med andra.</p>' : ''}${next}`;
function viewFirst(t, s, E) {
  if (!s) return next;
  const head = title(FIRST[E.kind] || 'Första stoppet');
  // I ett spel är själva uppdraget eller frågan det viktiga, i en tur är det berättelsen.
  if (s.k && s.k !== 'story') return `${head}${c.challengeForm(s, true)}${next}`;
  const img = s.img ? `<img class="tur-cover" data-tmedia="${c.esc(s.id)}" alt="" hidden>` : '';
  const write = E.write || s.story.trim();
  return `${head}${s.free ? `<label class="make-label">Rubrik<input class="tur-in" data-tf="name" maxlength="120" value="${c.esc(s.name)}" placeholder="T.ex. Sommaren 1987"></label>` : ''}
    ${E.rec ? '<button type="button" class="nav-row on" data-tur="rec"><span class="nav-txt"><b>■ Sluta spela in</b><span class="meta" id="tur-rec-t">0:00</span></span></button>'
    : choice('mic', s.aud ? 'Spela in på nytt' : 'Spela in', s.aud ? 'Din inspelning är sparad' : 'Berätta med din egen röst', s.aud, 'data-tur="rec"')}
    ${write ? `<textarea class="tur-in" rows="7" data-tf="story" maxlength="6000" aria-label="Berättelsen" placeholder="Skriv som om du berättar för en vän.">${c.esc(s.story)}</textarea><p class="meta">Texten läses upp. Skriv som du pratar, gärna under en minut.</p>`
    : choice('pen', 'Skriv', 'Appen läser upp texten', false, 'data-tur="make-write"')}
    ${img}<button type="button" class="link make-more" data-tur="make-extra" aria-expanded="${!!E.extra}">${E.extra ? 'Färre val' : 'Fler val'}</button>
    ${E.extra ? `<div class="chips">${iconChip('img', 'Bild', s.img, 'data-tur="photo"')}${iconChip('quiz', 'Fråga med poäng', s.ch, `data-tur="ch" data-v="${s.ch ? '' : 'quiz'}"`)}${iconChip('cam', 'Föremål i kameran', s.ar, 'data-tur="ar-pick"')}${iconChip('file', 'Färdig ljudfil', false, 'data-tur="aud-file"')}</div>` : ''}
    ${s.ch ? c.challengeForm(s, true) : ''}${s.ar || E.arPick ? c.arForm(s) : ''}${next}`;
}
const viewWho = (t) => `<div class="make-who">${c.invites.audienceField(t)}</div><button type="button" class="primary make-next" data-tur="make-next">Klar</button>`;

function step(d) {
  const E = c.E;
  c.stopRec(true); c.stopClip(); E.arPick = false;
  if (E.step + d > questions(E.kind).length) return c.openEditor(E.id);
  E.step += d; c.go('make');
}
export const makeActions = {
  'make-more': () => { more = !more; c.draw(); },
  'make-next': () => step(1),
  'make-prev': () => {
    if (!c.E) return c.exitMake();
    if (c.E.step > 1) return step(-1);
    c.discard(); c.go('make');
  },
  'make-map': () => { c.E.map = true; c.draw(); },
  'make-group': (b) => { c.E.group = !!b.dataset.v; c.draw(); },
  'make-whom': (b) => { c.E.whom = b.dataset.v; c.draw(); },
  'make-write': () => { c.E.write = true; c.draw(); document.querySelector('[data-tf="story"]')?.focus(); },
  'make-extra': () => { c.E.extra = !c.E.extra; c.draw(); },
};
export const makeForms = { 'make-next': () => step(1) };
