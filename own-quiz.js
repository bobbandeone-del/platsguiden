// Egen frågesport: skriv egna frågor och svar i en enkel ruta (dialogen #own-quiz i index.html) och spela dem i Bilfrågesporten.
// En egen frågesport sparas som en vanlig egen upplevelse av typen Quiz (tours.js). Därför följer den med i kontot
// och går att dela, spela på flera telefoner och bygga ut med andra sorters frågor.

import { shortList } from './lists.js?v=1';

let x = null; // { esc, tr, heading, play, changed, confirmDelete, mine } från app.js. mine = ownQuiz i tours.js
let cur = null; // frågesporten i rutan. Sparas först när man har skrivit något
let shown = false; // de tomma fälten märks ut först när man försöker spela
let err = '';
const MAX = 40;
const $ = (s) => document.querySelector(s);
const esc = (s) => x.esc(s);

const right = (s) => s.ch.options[s.ch.correct].trim();
const wrongs = (s) => [...new Set(s.ch.options.filter((_, i) => i !== s.ch.correct).map((o) => o.trim()))].filter((o) => o && o !== right(s));
const ready = (s) => !!s.ch.q.trim() && !!right(s) && wrongs(s).length > 0;
const blank = (s) => !s.ch.q.trim() && !s.ch.options.some((o) => o.trim());
const count = (n) => (n === 1 ? '1 fråga' : `${n} frågor`);

// Rättssvaret hamnar på en slumpad plats, eftersom delade frågesporter visar svaren i den ordning de är sparade.
function question() {
  const s = x.mine.step();
  s.ch.correct = Math.floor(Math.random() * 4);
  return s;
}
// Frågorna i den form som Bilfrågesporten vill ha
const forPlay = (t) => t.steps.filter(ready).map((s) => {
  const options = [right(s), ...wrongs(s)];
  for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
  return { q: s.ch.q.trim(), options, answer: options.indexOf(right(s)), fact: '', own: true, lang: t.lang };
});

// ---------- Kortet under Bilfrågesporten ----------

export function ownQuizCard() {
  x.mine.sync().then((ok) => { if (ok) x.changed(); });
  const l = x.mine.all();
  return `<div class="card own-quiz">${x.heading('Egen frågesport', 'pen')}<p class="meta">Skriv egna frågor om familjen, kompisarna eller vad du vill. Appen läser upp dem och räknar poängen.</p>
    ${shortList('egna-quiz', l.map((t) => { const n = t.steps.filter(ready).length; return `<div class="oq-row"><div><b class="no-i18n">${esc(t.title.trim() || x.tr('Min frågesport'))}</b><span class="meta">${count(n)}</span></div>
      ${n ? `<button type="button" class="primary small" data-oq="play" data-id="${esc(t.id)}">Spela</button>` : ''}<button type="button" class="link inline" data-oq="edit" data-id="${esc(t.id)}">Ändra</button></div>`; }), 5)}
    <button type="button" class="${l.length ? 'link' : 'primary'}" data-oq="new">Gör en egen frågesport</button></div>`;
}

// ---------- Rutan ----------

function form() {
  const n = cur.steps.length;
  return `<label>Namn<input class="tur-in" data-oqf="title" maxlength="120" value="${esc(cur.title)}" placeholder="T.ex. Hur väl känner du mormor?"></label>
    ${cur.steps.map((s, i) => {
    const c = s.ch, bad = shown && !blank(s) && !ready(s);
    let w = 0;
    return `<fieldset class="oq-q ${bad ? 'bad' : ''}" data-q="${i}"><legend>Fråga ${i + 1}</legend>
      <textarea class="tur-in" rows="2" maxlength="500" data-oqf="q" placeholder="T.ex. Var föddes mormor?" aria-label="Frågan">${esc(c.q)}</textarea>
      <label class="oq-right">Rätt svar<input class="tur-in" maxlength="120" data-oqf="${c.correct}" value="${esc(c.options[c.correct])}"></label>
      <div class="oq-wrongs"><b>Fel svar</b>${c.options.map((o, j) => (j === c.correct ? '' : `<input class="tur-in" maxlength="120" data-oqf="${j}" value="${esc(o)}" aria-label="Fel svar" placeholder="${w++ ? 'Ett till (valfritt)' : 'Ett svar som är fel'}">`)).join('')}</div>
      ${n > 1 ? `<button type="button" class="link inline tur-del" data-oq="rm" data-i="${i}">Ta bort frågan</button>` : ''}</fieldset>`;
  }).join('')}
    ${n < MAX ? '<button type="button" class="link" data-oq="add">+ Lägg till en fråga</button>' : ''}
    <p class="meta err" role="alert" ${err ? '' : 'hidden'}>${err}</p>
    <button type="button" class="primary" data-oq="go">Spela</button>
    <div class="tur-row"><button type="button" class="link inline" data-oq="share">Dela med andra</button><button type="button" class="link inline" data-oq="more">Bilder och fler sorters frågor</button><button type="button" class="link inline tur-del" data-oq="del">Ta bort frågesporten</button></div>
    <p class="meta">Det du skriver sparas automatiskt. Bara du ser det tills du väljer att dela.</p>`;
}
function draw() { $('#own-quiz-body').innerHTML = form(); }

export function openOwnQuiz(id) {
  const old = id && x.mine.get(id);
  cur = old || { ...x.mine.make(), steps: [question()] };
  shown = false; err = '';
  draw();
  const box = $('#own-quiz');
  if (!box.open) box.showModal();
  box.scrollTop = 0;
}
const empty = () => !cur.title.trim() && cur.steps.every(blank);
// Titel, frågor och svar kommer från rutan. Resten kan ha ändrats av sparningen i kontot under tiden.
function save() {
  const t = x.mine.get(cur.id);
  if (!t && empty()) return;
  cur = { ...cur, ...t, title: cur.title, desc: cur.desc, steps: cur.steps };
  x.mine.put(cur);
}
// Städar när rutan stängs, hur den än stängs: tomma frågor tas bort, och en frågesport utan innehåll sparas inte.
function finish() {
  if (!cur) return;
  const t = cur, stored = x.mine.get(t.id);
  if (empty()) { if (stored) x.mine.remove(stored); } else if (stored) {
    const steps = t.steps.filter((s) => !blank(s)), title = t.title.trim() ? t.title : x.tr('Min frågesport'), desc = t.desc.trim() ? t.desc : x.tr('En egen frågesport.');
    if (steps.length !== t.steps.length || title !== t.title || desc !== t.desc) { Object.assign(t, { steps: steps.length ? steps : t.steps, title, desc }); save(); }
  }
  cur = null;
  x.mine.refresh(t.id); x.changed();
}
function close() { finish(); $('#own-quiz').close(); }
// Falskt om något saknas. Då märks frågan ut och visas.
function check() {
  const bad = cur.steps.findIndex((s) => !blank(s) && !ready(s)), no = bad + 1;
  shown = true;
  err = bad >= 0 ? `Fråga ${no} behöver en fråga, ett rätt svar och minst ett fel svar.` : cur.steps.some(ready) ? '' : 'Skriv minst en fråga först.';
  if (!err) return true;
  draw();
  $(`#own-quiz [data-q="${Math.max(0, bad)}"]`)?.scrollIntoView({ block: 'center' });
  return false;
}
function play(t) { x.play({ id: t.id, title: t.title }, forPlay(t)); }

const ACTS = {
  new: () => openOwnQuiz(),
  edit: (b) => openOwnQuiz(b.dataset.id),
  play: (b) => { const t = x.mine.get(b.dataset.id); if (t) play(t); },
  add: () => { cur.steps.push(question()); err = ''; save(); draw(); const q = $(`#own-quiz [data-q="${cur.steps.length - 1}"]`); q.scrollIntoView({ block: 'center' }); q.querySelector('textarea').focus({ preventScroll: true }); },
  rm: (b) => { const i = Number(b.dataset.i); if (!blank(cur.steps[i]) && !x.confirmDelete(b)) return; cur.steps.splice(i, 1); err = ''; save(); draw(); },
  go: () => { if (!check()) return; const { id } = cur; close(); play(x.mine.get(id)); },
  share: () => { if (!check()) return; const { id } = cur; close(); x.mine.open(id); },
  more: () => { if (empty()) return void check(); const { id } = cur; close(); x.mine.edit(id); },
  del: (b) => {
    const t = x.mine.get(cur.id);
    if (t && !x.confirmDelete(b)) return;
    cur = null; $('#own-quiz').close();
    if (t) x.mine.remove(t).then(() => x.changed());
  },
};
export function initOwnQuiz(ctx) {
  x = ctx;
  const box = $('#own-quiz');
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-oq]'); if (b) ACTS[b.dataset.oq](b); });
  box.addEventListener('click', (e) => {
    const r = box.getBoundingClientRect(), outside = e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    if (outside || e.target.closest('[data-sheet-close]')) close();
  });
  box.addEventListener('close', finish);
  box.addEventListener('input', (e) => {
    const k = e.target.dataset.oqf;
    if (!k || !cur) return;
    if (k === 'title') cur.title = e.target.value;
    else { const c = cur.steps[Number(e.target.closest('[data-q]').dataset.q)].ch; if (k === 'q') c.q = e.target.value; else c.options[Number(k)] = e.target.value; }
    save();
  });
}
