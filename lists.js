// Korta listor och hopfällda avdelningar. Samma regel i hela appen:
//   En lista visar högst 10 rader (5 om sidan har flera listor), sedan väljer man Visa fler eller Visa alla.
//   Det som inte är sidans huvudsak ligger hopfällt bakom en rubrik med ikon.
// Allt finns i sidan från början, så inget ritas om när man trycker och det man har öppnat ligger kvar.
import { icon } from './icons.js?v=1';

const open = new Map(); // nyckel → hur många grupper som visas
const folds = new Map(); // nyckel → öppen eller stängd

// Man börjar om med korta listor när man byter sida.
export const resetLists = () => open.clear();

const buttons = (shown, total, n) => {
  if (shown >= total) return total > 1 ? '<button type="button" class="link inline" data-ll="less">Visa färre</button>' : '';
  return `${total - shown > 1 ? '<button type="button" class="link inline" data-ll="more">Visa fler</button>' : ''}<button type="button" class="link inline" data-ll="all"><span>Visa alla</span>${n ? ` <span class="no-i18n">(${n})</span>` : ''}</button>`;
};
// rows = färdig html per rad. key = listans namn, unikt på sidan.
export function shortList(key, rows, size = 10) {
  if (rows.length <= size) return rows.join('');
  const total = Math.ceil(rows.length / size), shown = Math.min(open.get(key) || 1, total);
  const parts = Array.from({ length: total }, (_, i) => `<div class="ll-part" ${i < shown ? '' : 'hidden'}>${rows.slice(i * size, (i + 1) * size).join('')}</div>`);
  return `<div class="ll" data-key="${key}" data-n="${rows.length}">${parts.join('')}<div class="ll-btns">${buttons(shown, total, rows.length)}</div></div>`;
}
// Lång text: början syns, resten kommer med Läs mer.
export function shortText(key, paras, size = 2) {
  if (paras.length <= size + 1) return paras.join('');
  const on = open.get(key) > 1;
  return `<div class="ll" data-key="${key}" data-text><div class="ll-part">${paras.slice(0, size).join('')}</div><div class="ll-part" ${on ? '' : 'hidden'}>${paras.slice(size).join('')}</div><div class="ll-btns">${textButton(on)}</div></div>`;
}
const textButton = (on) => (on ? '<button type="button" class="link inline" data-ll="less">Visa mindre</button>' : '<button type="button" class="link inline" data-ll="all">Läs mer</button>');
// Många val i rad: de första och de valda syns alltid. items = [html, vald].
export function shortChips(key, items, size = 6) {
  if (items.length <= size + 1) return items.map(([h]) => h).join('');
  const on = open.get(key) > 1, first = items.filter(([, sel], i) => i < size || sel), rest = items.filter(([, sel], i) => i >= size && !sel);
  return `<span class="ll ll-chips" data-key="${key}" data-chips><span class="ll-part">${first.map(([h]) => h).join('')}</span><span class="ll-part" ${on ? '' : 'hidden'}>${rest.map(([h]) => h).join('')}</span><span class="ll-btns">${chipButton(on)}</span></span>`;
}
const chipButton = (on) => `<button type="button" class="chip ll-chip" data-ll="${on ? 'less' : 'all'}" aria-expanded="${on}">${on ? 'Visa färre' : 'Visa fler'}</button>`;

function press(btn) {
  const box = btn.closest('.ll'), parts = [...box.querySelectorAll(':scope > .ll-part')], total = parts.length;
  const was = parts.filter((p) => !p.hidden).length, a = btn.dataset.ll;
  const now = a === 'less' ? 1 : a === 'all' ? total : Math.min(was + 1, total);
  parts.forEach((p, i) => { p.hidden = i >= now; });
  open.set(box.dataset.key, now);
  const btns = box.querySelector(':scope > .ll-btns');
  btns.innerHTML = 'text' in box.dataset ? textButton(now > 1) : 'chips' in box.dataset ? chipButton(now > 1) : buttons(now, total, Number(box.dataset.n));
  (btns.querySelector(`[data-ll="${a}"]`) || btns.querySelector('button'))?.focus({ preventScroll: true });
  // När listan blir kort igen ska man se var den börjar, inte hamna långt ner på sidan.
  if (a === 'less' && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
}

// En hopfälld avdelning med ikon. force = öppen oavsett, t.ex. medan man fyller i ett formulär i den.
export function fold(key, ic, title, body, { note = '', force = false, start = false } = {}) {
  const on = force || (folds.get(key) ?? start);
  return `<details class="card fold" data-fold="${key}" ${on ? 'open' : ''}><summary>${icon(ic)}<span class="fold-t"><b>${title}</b>${note ? `<span class="meta">${note}</span>` : ''}</span></summary><div class="fold-body">${body}</div></details>`;
}
// Öppnar avdelningarna som något ligger i, så att det går att bläddra dit.
export function reveal(el) {
  for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  return el;
}

document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-ll]'); if (b) press(b); });
document.addEventListener('toggle', (e) => { if (e.target.matches?.('details[data-fold]')) folds.set(e.target.dataset.fold, e.target.open); }, true);
