// Bygger sällskapsspelens kort. Kör: node firebase/spel/bygg.js <kort.txt>
// Källan (kort.txt) innehåller de betalda korten och ligger därför INTE i det här repot, som är publikt. Den finns i projektets filer: spel/kort.txt.
//   games/free-sv.js och free-en.js   gratiskorten, som följer med appen
//   spel.json bredvid källan          resten, som publicera.js lägger i Firestore
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('Ange sökvägen till kort.txt'); process.exit(1); }
const free = { sv: {}, en: {} }, paid = {};
let game = '', deck = '';
readFileSync(src, 'utf8').split('\n').forEach((raw, n) => {
  const line = raw.trim();
  if (!line || line.startsWith('//')) return;
  if (line.startsWith('#')) { [game, deck] = line.slice(1).trim().split('.'); return; }
  const open = line.startsWith('*'), pair = line.replace(/^\*\s*/, '').split(' = ');
  if (pair.length !== 2 || !game) throw new Error(`Rad ${n + 1}: ska vara "svenska = engelska"`);
  paid[game] ||= { total: 0, sv: {}, en: {} };
  paid[game].total++;
  ['sv', 'en'].forEach((l, i) => ((open ? free[l][game] ||= {} : paid[game][l])[deck] ||= []).push(pair[i].trim()));
});
const out = join(dirname(fileURLToPath(import.meta.url)), '../../games');
for (const l of ['sv', 'en']) writeFileSync(join(out, `free-${l}.js`), `// Gratiskorten. Skapad av firebase/spel/bygg.js, ändra i källan.\nexport default ${JSON.stringify(free[l], null, 1)};\n`);
writeFileSync(join(dirname(src), 'spel.json'), JSON.stringify(paid));
for (const [g, p] of Object.entries(paid)) console.log(g, 'totalt', p.total, 'gratis', Object.values(free.sv[g]).flat().length);
