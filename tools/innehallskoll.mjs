// Kontrollerar att gratisinnehållet har samma uppbyggnad på alla språk. Kör: node tools/innehallskoll.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LANGS = ['en', 'de', 'es', 'fr', 'pl', 'pt', 'zh', 'hi', 'ar'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'innehall-'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
for (const d of ['innehall', 'games', 'berattelser']) fs.cpSync(d, path.join(tmp, d), { recursive: true });
fs.cpSync('web/lang', path.join(tmp, 'web'), { recursive: true });
fs.copyFileSync('quizbank.js', path.join(tmp, 'quizbank.js'));
const load = async (f) => { try { return (await import(path.join(tmp, f))).default; } catch (e) { bad(`${f}: ${e.message.split('\n')[0]}`); return null; } };
let errors = 0;
const bad = (m) => { errors++; console.log(m); };
const digits = (s) => (String(s).match(/\d+/g) || []).filter((n) => n.length > 2 && !/^(\d{3}0|000)$/.test(n)) // jämna årtal skrivs ofta som århundraden och årtionden
  .sort().join(' ');

// Turerna: samma antal stopp, alternativ och rätt gränser (se cleanStep i tours.js). Årtalen ska vara desamma.
const start = JSON.parse(fs.readFileSync('firebase/startturer/start.json', 'utf8'));
for (const l of LANGS) {
  const p = await load(`innehall/turer-${l}.js`);
  if (!p) continue;
  for (const t of start) {
    const x = p[t.id], at = `turer-${l} ${t.id}`;
    if (!x) { bad(`${at}: saknas`); continue; }
    if (x[0].length > 120 || x[4].length !== t.steps.length) bad(`${at}: titel eller antal stopp`);
    t.steps.forEach((s, i) => {
      const [name, story, q, hint, ans] = x[4][i], w = `${at} ${s.id}`;
      if (!name || name.length > 120 || !story || !q || (s.ch.hint && !hint) || hint.length > 200) bad(`${w}: text saknas eller är för lång`);
      if (s.ch.type === 'quiz' ? !Array.isArray(ans) || ans.length !== s.ch.options.length || new Set(ans).size !== ans.length : s.ch.type === 'text' ? typeof ans !== 'string' || !ans : ans != null) bad(`${w}: svaren`);
      if (digits(s.story) !== digits(story)) bad(`${w}: siffror ${digits(s.story)} / ${digits(story)}`);
    });
  }
}
// Hemsidan (web/explore.html) visar turernas namn och stad. De ska vara desamma som i appen.
for (const l of ['sv', ...LANGS]) {
  const w = await load(`web/${l}.js`), p = l === 'sv' ? Object.fromEntries(start.map((t) => [t.id, [t.title, , t.city]])) : await load(`innehall/turer-${l}.js`);
  if (w && p) for (const t of start) if (w.tours?.[t.id]?.[0] !== p[t.id]?.[0] || w.tours[t.id][1] !== p[t.id][2]) bad(`web/lang/${l}.js ${t.id}: annat namn än i appen`);
}
// Spelkorten: lika många i varje lek, och samma platshållare
const sv = await load('games/free-sv.js');
for (const l of LANGS) {
  const p = await load(`games/free-${l}.js`);
  if (p) for (const [g, decks] of Object.entries(sv)) for (const [d, cards] of Object.entries(decks)) {
    const o = p[g]?.[d] || [], at = `free-${l} ${g}.${d}`;
    if (o.length !== cards.length) { bad(`${at}: ${o.length} kort, ska vara ${cards.length}`); continue; }
    cards.forEach((c, i) => { for (const m of ['{a}', '{b}', ' / ', '|']) if (c.includes(m) !== o[i].includes(m)) bad(`${at} ${i + 1}: ${m}`); if (/^[A-Z]\|/.test(c) && c[0] !== o[i][0]) bad(`${at} ${i + 1}: typ`); });
  }
}
// Gratisspelen: samma antal ord, ämnen och uppdrag, inget tomt och inget två gånger i samma lista
const lists = (o, at = '') => (Array.isArray(o) ? [[at, o]] : Object.entries(o).flatMap(([k, v]) => lists(v, `${at}.${k}`)));
const fun = lists(await load('games/fun-sv.js'));
for (const l of ['sv', ...LANGS]) {
  const p = await load(`games/fun-${l}.js`); if (!p) continue;
  const o = Object.fromEntries(lists(p));
  for (const [k, v] of fun) if (o[k]?.length !== v.length || o[k].some((s) => !s) || new Set(o[k]).size !== v.length) bad(`fun-${l}${k}: antal, tomt eller dubblett`);
}
// Spökberättelserna: samma delar och samma val på alla språk som finns, och alla delar i sagor.js har text och leder vidare till något slut
const NODES = new Function(`return ${fs.readFileSync('sagor.js', 'utf8').match(/const NODES = (\{[\s\S]*?\n\});/)[1]}`)();
const tales = await load('berattelser/sv.js'), shape = (o) => JSON.stringify(Object.entries(o).map(([id, { t, v }]) => [id, Object.keys(t).sort(), Object.entries(v).map(([k, a]) => [k, Array.isArray(a) ? a.length : 1]).sort()]).sort());
for (const [id, nodes] of Object.entries(NODES)) {
  const seen = new Set(), walk = (k) => { if (seen.has(k)) return; seen.add(k); const n = nodes[k]; if (!n) return bad(`sagor ${id}.${k}: finns inte`); if (n[3] === 'slut') return; [n[4], n[5]?.no].flat().filter(Boolean).forEach(walk); };
  walk('s1');
  for (const [k, n] of Object.entries(nodes)) {
    if (!seen.has(k)) bad(`sagor ${id}.${k}: går inte att nå`);
    if (!tales[id].t[k] && n[3] !== 'knack') bad(`sagor ${id}.${k}: text saknas`);
    if ((n[3] === 'pick') !== Array.isArray(tales[id].v[k]) || (['knack', 'sok', 'tand', 'hall'].includes(n[3]) && !tales[id].v[k])) bad(`sagor ${id}.${k}: val eller uppmaning`);
  }
}
for (const f of fs.readdirSync('berattelser')) { const o = await load(`berattelser/${f}`); if (o && shape(o) !== shape(tales)) bad(`berattelser/${f}: andra delar än på svenska`); if (o && Object.values(o).some((a) => [...Object.values(a.t), ...Object.values(a.v).flat()].some((x) => !x?.trim()))) bad(`berattelser/${f}: tom text`); }
// Frågesporten
const { QUIZ_BANK } = await import(path.join(tmp, 'quizbank.js'));
for (const l of LANGS) {
  const p = await load(`innehall/quiz-${l}.js`);
  if (p) for (const [t, levels] of Object.entries(QUIZ_BANK)) for (const [lv, rows] of Object.entries(levels)) {
    const o = p[t]?.[lv] || [], at = `quiz-${l} ${t}.${lv}`;
    if (o.length !== rows.length) { bad(`${at}: ${o.length} frågor, ska vara ${rows.length}`); continue; }
    o.forEach((r, i) => { if (r.length !== 5 || r.some((c) => !c) || new Set(r.slice(1, 4)).size !== 3) bad(`${at} ${i + 1}: fel form`); if (digits(rows[i].join(' ')) !== digits(r.join(' '))) bad(`${at} ${i + 1}: siffror ${digits(rows[i].join(' '))} / ${digits(r.join(' '))}`); });
  }
}
// Mordspelen: antal steg, föremål, roller och svar enligt mystery.js och rollspel.js
const MORD = { mystery: [[2, 4], [2, 'text'], [2, null], [1, 4]], rolegame: [[4, 4], [4, 4], [4, 4], [4, 'text'], [4, 4]] };
for (const l of LANGS.filter((a) => a !== 'en')) {
  const p = await load(`innehall/mord-${l}.js`);
  if (p) for (const [g, shape] of Object.entries(MORD)) {
    const o = p[g], at = `mord-${l} ${g}`;
    if (!o?.title || !o.desc || o.steps.length !== shape.length) { bad(`${at}: titel eller antal steg`); continue; }
    if (g === 'rolegame' && (!o.mole || o.roles.length !== 4 || o.roles.some((r) => r.length !== 2 || !r[0] || !r[1]))) bad(`${at}: roller`);
    shape.forEach(([n, kind], i) => {
      const [name, story, texts, q, hint, ans] = o.steps[i], w = `${at} ${i + 1}`;
      if (!name || !story || texts.length !== n || texts.some((a) => !a)) bad(`${w}: text eller föremål saknas`);
      if (kind === null ? q != null : !q || !hint || (kind === 'text' ? typeof ans !== 'string' || !ans : !Array.isArray(ans) || ans.length !== kind || new Set(ans).size !== kind)) bad(`${w}: frågan eller svaren`);
    });
  }
}
console.log(errors ? `${errors} fel` : 'Allt stämmer');
process.exit(errors ? 1 : 0);
