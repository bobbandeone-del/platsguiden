// Letar efter svenska texter i koden som saknar översättning.
//   npm i --no-save acorn acorn-walk
//   node tools/sprakkoll.mjs [mapp] [språk ...]      t.ex. node tools/sprakkoll.mjs . es fr
// Utan språk kontrolleras alla. Avslutas med felkod om något saknas. Texter som medvetet bara finns på svenska
// (frågor till AI:n, sökord) står i tools/sprakkoll-undantag.txt, en per rad. Rader som börjar med [sv en de] ska finnas på de språken.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const dir = path.resolve(process.argv[2] || '.');
const only = process.argv.slice(3);
const HOLE = '\u0001', MAX = 48;
const SKIP = /^(i18n|lands|sw|voices|quizbank|tv|ar|mystery|rollspel)\.js$/; // de sista har egna texter per språk
const SWEDISH = /[åäöÅÄÖ]|(?<![\p{L}\p{N}_-])(och|det|att|som|med|till|inte|finns|kan|har|du|en|ett|av|om|din|ditt|alla|visa|ta|bort|platsen?|ingen|inga|mer|lyssna|spara|starta|bara|den|nu|kommer|kl|ny|nya|tur|turen|spel|dela|dag|dagar|sida|logga|bild|bilder|plats|platser|ljud|namn|val|priset?|skicka|klart?|kopiera|avbryt|namnet|sparat|skriv|leta|senare|igen)(?![\p{L}\p{N}_-])/iu;
// Ord och tecken som bara kan vara svenska, för att hitta meningar som är översatta till hälften.
const SURE = /[åäöÅÄÖ]|(?<!\p{L})(och|att|inte|finns|ett|ingen|inga|platsen|turen)(?!\p{L})/iu;
const lines = fs.readFileSync(new URL('./sprakkoll-undantag.txt', import.meta.url), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
const PART = '[sv en de] '; // granskarens sidor: ska finnas på engelska och tyska, övriga språk visar engelska
const allowed = new Set(lines.filter((x) => !x.startsWith(PART))), allowedPart = new Set(lines.filter((x) => x.startsWith(PART)).map((x) => x.slice(PART.length)));

// i18n.js är en modul för webbläsaren: kopiera den så att Node läser den som modul.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sprak-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
fs.copyFileSync(path.join(dir, 'i18n.js'), path.join(tmp, 'i18n.js'));
fs.cpSync(path.join(dir, 'lang'), path.join(tmp, 'lang'), { recursive: true });
globalThis.document = { documentElement: {} };
const i18n = await import(path.join(tmp, 'i18n.js'));

// Alla utseenden en text kan få: villkor ger båda grenarna, övriga uttryck blir ett hål.
function variants(n) {
  if (!n) return [HOLE];
  if (n.type === 'Literal') return [typeof n.value === 'string' ? n.value : HOLE];
  if (n.type === 'ConditionalExpression') return [...variants(n.consequent), ...variants(n.alternate)].slice(0, MAX);
  if (n.type === 'LogicalExpression') return n.operator === '&&' ? variants(n.right) : [...variants(n.left), ...variants(n.right)].slice(0, MAX);
  if (n.type === 'BinaryExpression' && n.operator === '+') return cross([variants(n.left), variants(n.right)]);
  if (n.type === 'TemplateLiteral') return cross(n.quasis.flatMap((q, i) => (i < n.expressions.length ? [[q.value.cooked], variants(n.expressions[i])] : [[q.value.cooked]])));
  return [HOLE];
}
// Varje variant förekommer minst en gång, men inte alla kombinationer om de blir för många.
function cross(parts) {
  const total = parts.reduce((a, p) => a * p.length, 1);
  if (total <= MAX) return parts.reduce((acc, p) => acc.flatMap((a) => p.map((x) => a + x)), ['']);
  const n = Math.max(...parts.map((p) => p.length));
  return Array.from({ length: n * 2 }, (_, i) => parts.map((p) => p[(i < n ? i : i * 7 + 3) % p.length]).join(''));
}

const texts = new Map();
function add(s, at, shown = false) {
  s = s.replace(/\s+/g, ' ').trim();
  const bare = s.replaceAll(HOLE, ' ').trim();
  if (!/\p{L}{2}/u.test(bare) || !(shown ? /^\p{Lu}\p{Ll}/u.test(bare) : SWEDISH.test(bare)) || /^[#.[]\S|^data-|^https?:/.test(s) || /^[a-z]+(-[a-z]+)+$/.test(s)) return;
  if (!texts.has(s)) texts.set(s, at);
}
function split(s, at) {
  if (!/<\/?[a-z!]/i.test(s)) return add(s, at);
  s = s.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '').replace(/<(\w+)[^>]*\bno-i18n\b[^>]*>[^<]*<\/\1>/g, '');
  for (const m of s.matchAll(/(?:placeholder|aria-label|title)="([^"]*)"/g)) add(m[1], at);
  // Text mellan taggar syns på skärmen. Den kontrolleras även när den inte ser svensk ut, t.ex. "Granskare".
  for (const p of s.split(/<[^>]*>/)) add(p, at, at.includes(':'));
}
for (const f of fs.readdirSync(dir).sort()) {
  const file = path.join(dir, f);
  if (/^(index|app)\.html$/.test(f)) split(fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<body/, '<body'), f);
  if (!f.endsWith('.js') || SKIP.test(f)) continue;
  const ast = acorn.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const inner = new Set(); // delar av en större text kontrolleras där de används
  walk.full(ast, (n) => {
    if (n.type === 'TemplateLiteral') n.expressions.forEach(function mark(e) {
      if (e.type === 'Literal' || e.type === 'TemplateLiteral') inner.add(e);
      if (e.type === 'ConditionalExpression') [e.consequent, e.alternate].forEach(mark);
      if (e.type === 'LogicalExpression') [e.left, e.right].forEach(mark);
      if (e.type === 'TemplateLiteral') e.expressions.forEach(mark);
    });
    if (n.type === 'CallExpression' && n.callee.object?.name === 'console') n.arguments.forEach((a) => inner.add(a));
  });
  walk.full(ast, (n) => {
    if ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral') {
      if (!inner.has(n)) variants(n).forEach((v) => split(v, `${f}:${n.loc.start.line}`));
    }
  });
}

const FILL = ['', '3', 'Lund', '1,2 km', '12', '2 timmar', '1450', 'norr'];
const left = new Map();
let bad = 0;
for (const l of only.length ? only : Object.keys(i18n.LANGS).filter((x) => x !== 'sv')) {
  await i18n.loadLang(l); i18n.setLang(l);
  const missing = [];
  for (const [s, at] of texts) {
    const show = s.replaceAll(HOLE, '{}');
    if (allowed.has(show) || (allowedPart.has(show) && !['en', 'de'].includes(l))) continue;
    const tries = s.includes(HOLE) ? FILL.map((v) => s.replaceAll(HOLE, v)) : [s];
    // Klart om någon utfyllnad blir helt översatt. final = false: engelska räknas inte som översatt.
    const done = tries.some((x) => { const r = i18n.t(x, false); return r !== x && !SURE.test(l === 'de' ? r.replace(/[äö]/gi, '') : r); });
    if (!done) missing.push(`${at}\t${show}`);
  }
  bad += missing.length;
  const key = missing.join('\n');
  left.set(key, [...(left.get(key) || []), l]);
}
for (const [list, langs] of left) console.log(`${langs.join(', ')}: ${list ? `${list.split('\n').length} saknas\n${list}` : 'allt översatt'}`);
fs.rmSync(tmp, { recursive: true });
process.exit(bad ? 1 : 0);
