// Följ med i texten: meningen som läses upp markeras, och sidan rullar av sig själv när den inte syns.
// Vyn skriver texten med marked() i ett element med data-follow="{stegets id}". Uppläsningen startar followClip (inspelat ljud)
// eller followVoice (appens egna röster). Ljudfilerna har inga tider, så de räknas ut i telefonen: meningarna passas ihop med pauserna i ljudet.

// ---------- Meningar ----------

const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const END = /[\s\S]+?(?:[.!?…。！？।؟]+["”»“’」』)\]]*(?=\s|$|[\u3400-\u9fff“「])|\n|$)/g;
const weight = (s) => [...s].reduce((n, c) => n + (/[\p{L}\p{M}]/u.test(c) ? 1 : /\p{N}/u.test(c) ? 4 : 0), 0); // en siffra tar längre tid att säga än en bokstav
// Bitarna är tillsammans exakt texten. "H.C. Andersen" och "t.ex. en" delas inte.
export function sentences(text) {
  const out = [];
  for (const p of String(text || '').match(END) || []) {
    const last = out.at(-1);
    if (last && !/\n\s*$/.test(last) && (!weight(p) || /^\s*[\p{Ll}\p{N}]/u.test(p) || /(^|[\s.])\p{Lu}[\p{Ll}]?\.\s*$/u.test(last)) || (last && !weight(p)) || (last && !weight(last))) out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}
const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const marked = (text) => sentences(text).map((s, i) => `${s.match(/^\s*/)[0]}<span data-line="${i}">${s.trimStart().replace(/[&<>"']/g, (c) => HTML[c])}</span>`).join('');

// ---------- När varje mening börjar i ljudet ----------

const RATE = 8000, HOP = 160, STEP = HOP / RATE; // 20 ms
const decode = async (blob) => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
export const secondsOf = async (blob) => (await decode(blob)).duration;
async function loudness(blob) {
  const a = await decode(blob), d = a.getChannelData(0), out = new Float32Array(Math.floor(d.length / HOP));
  for (let i = 0; i < out.length; i++) { let e = 0; for (let k = i * HOP; k < (i + 1) * HOP; k++) e += d[k] * d[k]; out[i] = Math.sqrt(e / HOP); }
  return out;
}
// Ger tiden då varje mening börjar, eller null om ljudet inte kan vara den här texten uppläst.
// extra: sekunder av ett annat ljud (räven, isberget) som kan ligga mitt i.
export function align(rms, parts, extra = 0) {
  const n = parts.length, w = parts.map((p) => Math.max(1, weight(p))), total = w.reduce((a, b) => a + b, 0);
  const loud = [...rms].filter((v) => v > 0.003).sort((a, b) => a - b), floor = (loud[Math.floor(loud.length / 2)] || 0) * 0.12;
  if (!floor) return null;
  // Pauser: [börjar, slutar, hur mycket tal som hörts innan]
  const gaps = []; let said = 0, from = -1, first = -1;
  for (let i = 0; i <= rms.length; i++) {
    if (i < rms.length && rms[i] <= floor) { if (from < 0) from = i; continue; }
    if (first < 0) first = i; else if (from >= 0 && i < rms.length && i - from >= 6) gaps.push([from, i, said]);
    from = -1; if (i < rms.length) said++;
  }
  const speech = said * STEP - extra, perSec = total / speech, cjk = CJK.test(parts.join(''));
  if (!(speech > 0) || perSec < (cjk ? 2 : 6) || perSec > (cjk ? 9 : 26)) return null;
  if (n === 1) return [first * STEP];
  // Varje meningsslut läggs i en paus så att meningarna får rimlig längd. Långa pauser är troligare meningsslut än korta, mest vid nytt stycke.
  // Talen är utprovade mot en taligenkänning på 50 riktiga klipp på tio språk (31 dec 2026).
  const base = Math.min(0.15, speech / n / 3), unit = (speech - base * n) / total, X = Math.round(extra / STEP), G = gaps.length;
  const long = gaps.map(([a, b]) => 1.6 * Math.log2(Math.min(1.2, (b - a) * STEP) / 0.12)), prize = parts.map((p, k) => (/\n\s*$/.test(p) || /^\s*\n/.test(parts[k + 1] || '') ? 2 : 1));
  const miss = (len, i) => { const want = base + w[i] * unit, off = (len * STEP - want) / (0.2 + 0.3 * want); return off * off; };
  // best[k][g]: kostnaden när mening k slutar i paus g. Andra tabellen: det andra ljudet har redan spelats.
  const none = () => Array.from({ length: 2 }, () => new Float64Array(G).fill(Infinity));
  let prev = null; const back = [];
  for (let k = 0; k < n - 1; k++) {
    const now = none(), way = [new Int32Array(G).fill(-1), new Int32Array(G).fill(-1)];
    for (let g = k; g < G; g++) for (const u of X ? [0, 1] : [0]) for (const v of u ? [0, 1] : [0]) { // v: spelat före meningen, u: spelat när den är slut
      const skip = u && !v ? X : 0;
      if (!k) { if (!v) { const c = miss(gaps[g][2] - skip, 0) - prize[0] * long[g]; if (c < now[u][g]) { now[u][g] = c; way[u][g] = 0; } } continue; }
      for (let h = g - 1; h >= 0; h--) {
        if (prev[v][h] === Infinity) continue;
        const c = prev[v][h] + miss(gaps[g][2] - gaps[h][2] - skip, k) - prize[k] * long[g];
        if (c < now[u][g]) { now[u][g] = c; way[u][g] = h * 2 + v; }
      }
    }
    prev = now; back.push(way);
  }
  let g = -1, u = 0, low = Infinity;
  for (let h = 0; h < G; h++) for (const v of X ? [0, 1] : [0]) { const c = prev[v][h] + miss(said - gaps[h][2] - (v ? 0 : X), n - 1); if (c < low) { low = c; g = h; u = v; } }
  if (g < 0) return spread();
  const at = new Array(n);
  for (let k = n - 1; k > 0; k--) { at[k] = gaps[g][1] * STEP; const b = back[k - 1][u][g]; g = b >> 1; u = b & 1; }
  at[0] = first * STEP;
  return at;
  // Färre pauser än meningar: fördela efter längd
  function spread() { let c = 0, i = 0, heard = 0; return w.map((v) => { const goal = c * speech / total / STEP; c += v; while (i < rms.length && heard < goal) if (rms[i++] > floor) heard++; return i * STEP; }); }
}

// ---------- Markera och rulla ----------

let cur = null; // { id, n: antal meningar, spot: () => mening i det upplästa, -1 = inget, null = vet inte än }
let timer = 0, held = false, touchedAt = 0, seen = '';
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
export function stopFollow() { cur = null; clearInterval(timer); timer = 0; clear(); }
const clear = (but = null) => document.querySelectorAll('[data-line].on').forEach((el) => { if (el !== but) el.classList.remove('on'); });
function begin(job) { stopFollow(); cur = job; held = false; seen = ''; timer = setInterval(tick, 200); }

export async function followClip(audio, blob, id, text, extra = () => 0) {
  const parts = sentences(text), job = { id, parts, spot: () => null };
  begin(job);
  try {
    const at = align(await loudness(blob), parts, await extra());
    if (cur !== job) return;
    if (!at) return stopFollow();
    job.spot = () => {
      if (audio.ended) return -1;
      const t = audio.currentTime + 0.1; let i = 0;
      while (i + 1 < at.length && at[i + 1] <= t) i++;
      return i;
    };
  } catch { if (cur === job) stopFollow(); } // ljudet spelas ändå, bara utan markering
}
// ends: var varje mening slutar i det som sägs. at(): hur långt rösten har kommit, null innan den har börjat, -1 när den är klar.
export function followVoice(id, text, ends, at) {
  begin({ id, parts: sentences(text), spot: () => { const c = at(); if (c == null || c < 0) return c; return c >= ends.at(-1) ? -1 : ends.findIndex((e) => c < e); } });
}

// Vyn har ritats om: markera direkt, så att det inte blinkar.
export const refollow = () => { if (cur) tick(); };
function tick() {
  const i = cur.spot();
  if (i == null) return;
  const box = document.querySelector(`[data-follow="${CSS.escape(cur.id)}"]`), lines = box ? [...box.querySelectorAll('[data-line]')] : [];
  if (i < 0 || !lines.length) return clear();
  const el = lines.length === cur.parts.length ? lines[i] : lines[twin(i, lines)]; // texten på skärmen kan vara översatt
  if (!el.classList.contains('on')) { clear(el); el.classList.add('on'); }
  scrollTo(el);
}
function twin(i, lines) {
  const len = (a) => a.reduce((n, s) => n + s.length, 0), all = lines.map((l) => l.textContent);
  const goal = (len(cur.parts.slice(0, i)) + cur.parts[i].length / 2) / len(cur.parts) * len(all);
  let c = 0; const k = all.findIndex((s) => (c += s.length) > goal);
  return k < 0 ? lines.length - 1 : k;
}
// Har man själv rullat bort från texten rullar appen inte tillbaka. Den följer med igen när meningen som läses syns.
for (const e of ['touchmove', 'wheel', 'pointerdown', 'keydown']) document.addEventListener(e, () => { touchedAt = Date.now(); if (e === 'touchmove' || e === 'wheel') held = true; }, { passive: true, capture: true });
function scrollTo(el) {
  if (Date.now() - touchedAt < 1200 || document.querySelector('dialog[open]')) return;
  const page = scroller(el), r = el.getBoundingClientRect(), { top, bottom } = free(page, el);
  const fits = r.height < bottom - top, shown = fits ? r.top >= top && r.bottom <= bottom : r.top >= top && r.top < top + (bottom - top) / 2;
  if (shown) { held = false; seen = el.dataset.line; return; }
  if (held) { if (r.bottom > top && r.top < bottom) held = false; return; }
  if (seen === el.dataset.line) return; // en gång per mening
  // Första meningen rullas bara fram så att den syns, så att bilden ovanför också får plats. Sedan läggs meningen en bit från toppen.
  const by = !seen && fits ? (r.top < top ? r.top - top : r.bottom - bottom) : r.top - top - (fits ? Math.min((bottom - top) * 0.2, bottom - top - r.height) : 0);
  seen = el.dataset.line;
  page.scrollBy({ top: by, behavior: smooth() });
}
// Den del av sidan som inte ligger bakom spelaren, menyn längst ner eller en fast rad överst.
function free(page, el) {
  const box = page.getBoundingClientRect(), over = ['#player', '#tabs'].map((q) => document.querySelector(q)?.getBoundingClientRect()).filter((b) => b?.height).map((b) => b.top);
  let bar = 0;
  for (let a = el; a && a !== page; a = a.parentElement) for (let b = a.previousElementSibling; b; b = b.previousElementSibling) if (getComputedStyle(b).position === 'sticky') bar = Math.max(bar, b.offsetHeight);
  return { top: Math.max(0, box.top) + bar + 12, bottom: Math.min(innerHeight, box.bottom, ...over) - 12 };
}
// Rullar fram något under texten när berättelsen är klar, om man har följt med ända dit.
export function reveal(el) {
  if (!el || held || Date.now() - touchedAt < 1200) return;
  const page = scroller(el), r = el.getBoundingClientRect(), { top, bottom } = free(page, el);
  if (r.bottom > bottom) page.scrollBy({ top: Math.min(r.bottom - bottom, r.top - top), behavior: smooth() });
}
function scroller(el) {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return document.scrollingElement;
}
