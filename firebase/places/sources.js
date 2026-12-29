// Letar efter platsen i öppna källor, alla gratis och utan nyckel. Varje källa söks för sig, så att en som inte svarar bara hoppas över.
//   same: källan har något med samma namn på samma ställe. text: det källan skriver, för att jämföra med berättelsen.
const UA = 'Storiway/1.0 (+https://storiway.com)';
const NEAR = 300; // meter
const MAX_TEXT = 1500;

export const norm = (s) => String(s).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
// Ord som inte säger vilken plats det är
const VAGUE = new Set('gamla gammal nya stora lilla den det de en ett och i på vid the old new big little of at in and der die das alte neue el la los las le les vieja viejo'.split(' '));
export const nameWords = (name) => norm(name).split(' ').filter((w) => (w.length > 1 || /\p{Script=Han}/u.test(w)) && !VAGUE.has(w));
export function sameName(a, b) {
  const [x, y] = [nameWords(a), nameWords(b)].sort((p, q) => p.length - q.length);
  if (!x.length || !x.some((w) => w.length >= 4 || /[^\p{Script=Latin}\p{N}]/u.test(w))) return false;
  return x.every((w) => y.includes(w));
}
export function metres(a, b, c, d) {
  const r = Math.PI / 180, s = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(s));
}
const plain = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// Styckena som nämner platsen, annars början av artikeln
function passage(text, name) {
  const paras = String(text || '').split('\n').filter((x) => x.length > 40 && !/^=/.test(x)), words = nameWords(name);
  const hit = paras.filter((x) => { const t = norm(x); return words.length && words.every((w) => t.includes(w)); });
  return (hit.length ? hit : paras.slice(0, 2)).join('\n').slice(0, MAX_TEXT);
}

export async function findSources(p, { fetch: get = fetch, wait = 3000 }) {
  // Gratistjänsterna är ofta tillfälligt upptagna, så varje anrop får ett försök till.
  const load = async (url, opt = {}, again = true) => {
    try {
      const r = await get(url, { signal: AbortSignal.timeout(20000), ...opt, headers: { 'user-agent': UA, ...opt.headers } });
      if (!r.ok) throw new Error(`${r.status}`);
      return r;
    } catch (e) { if (!again) throw e; await new Promise((ok) => setTimeout(ok, wait)); return load(url, opt, false); }
  };
  const json = async (...a) => (await load(...a)).json();
  const at = `${p.lat}|${p.lon}`;
  const swedish = p.lat > 55 && p.lat < 69.2 && p.lon > 10.5 && p.lon < 24.3;

  const finders = {
    OpenStreetMap: async () => {
      const q = `[out:json][timeout:15];nwr(around:${NEAR},${p.lat},${p.lon})[name];out tags center 200;`;
      const res = await json('https://overpass-api.de/api/interpreter', { method: 'POST', body: `data=${encodeURIComponent(q)}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
      if (res.remark && !res.elements?.length) throw new Error('timeout');
      // En gata eller busshållplats som heter som platsen visar inte att platsen finns.
      const e = (res.elements || []).find((x) => !x.tags.highway && !x.tags.public_transport && !x.tags.route && [x.tags.name, x.tags.old_name, x.tags.alt_name].some((n) => n && sameName(n, p.name)));
      return e ? [{ title: e.tags.name, url: `https://www.openstreetmap.org/${e.type}/${e.id}`, same: true, text: '' }] : [];
    },
    Wikipedia: async () => {
      const out = [];
      for (const lang of swedish ? ['sv'] : ['en']) {
        const api = `https://${lang}.wikipedia.org/w/api.php?format=json&formatversion=2&action=query`;
        const near = (await json(`${api}&list=geosearch&gscoord=${encodeURIComponent(at)}&gsradius=1000&gslimit=20`)).query?.geosearch || [];
        const pick = near.map((x) => ({ ...x, same: x.dist <= NEAR && sameName(x.title, p.name) })).sort((a, b) => b.same - a.same || a.dist - b.dist).slice(0, 3);
        for (const x of pick) {
          const page = (await json(`${api}&prop=extracts&explaintext=1&pageids=${x.pageid}`)).query?.pages?.[0];
          out.push({ title: x.title, url: `https://${lang}.wikipedia.org/?curid=${x.pageid}`, same: x.same, text: passage(page?.extract, p.name) });
        }
      }
      return out;
    },
    Wikidata: async () => {
      const api = 'https://www.wikidata.org/w/api.php?format=json&formatversion=2&action=';
      const ids = ((await json(`${api}query&list=geosearch&gscoord=${encodeURIComponent(at)}&gsradius=${NEAR}&gslimit=50`)).query?.geosearch || []).map((x) => x.title).filter((x) => /^Q\d+$/.test(x));
      if (!ids.length) return [];
      const ent = Object.values((await json(`${api}wbgetentities&props=labels|aliases&ids=${ids.join('|')}`)).entities || {});
      const names = (e) => [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].map((x) => x.value);
      const e = ent.find((x) => names(x).some((n) => sameName(n, p.name)));
      return e ? [{ title: names(e).find((n) => sameName(n, p.name)), url: `https://www.wikidata.org/wiki/${e.id}`, same: true, text: '' }] : [];
    },
  };
  // Riksantikvarieämbetets register över fornlämningar och byggnader (K-samsök). Lämningar heter oftast bara sin sort, till exempel "Kvarn".
  if (swedish) finders.Riksantikvarieämbetet = async () => {
    const dy = NEAR / 111320, dx = dy / Math.cos((p.lat * Math.PI) / 180), n = (x) => x.toFixed(5);
    const query = `boundingBox=/WGS84 "${n(p.lon - dx)} ${n(p.lat - dy)} ${n(p.lon + dx)} ${n(p.lat + dy)}" AND (itemType="Kulturlämning" OR itemType="Bebyggelse - byggnad")`;
    const xml = await (await load(`https://www.kulturarvsdata.se/ksamsok/api?${new URLSearchParams({ method: 'search', version: '1.1', hitsPerPage: '100', recordSchema: 'presentation', query })}`)).text();
    if (!xml.includes('<totalHits>')) throw new Error('svar');
    return xml.split('<pres:item ').slice(1).map((x) => {
      const tag = (t) => plain(x.match(new RegExp(`<pres:${t}>([\\s\\S]*?)</pres:${t}>`))?.[1] || '').replace(/^null$/, '');
      const [lon, lat] = (x.match(/<gml:coordinates[^>]*>([\d.]+),([\d.]+)/) || []).slice(1).map(Number);
      const label = tag('itemLabel'), dist = lat ? metres(p.lat, p.lon, lat, lon) : NEAR, mine = nameWords(p.name), its = nameWords(label);
      const kind = dist <= 100 && its.length > 0 && its.every((w) => w.length >= 4 && mine.some((m) => m.startsWith(w)));
      const id = tag('idLabel'), url = (x.match(/format="HTML">([^<]+)</) || [])[1] || tag('entityUri');
      return { title: [label, id].filter(Boolean).join(', '), url: url.replace(/^http:/, 'https:'), same: dist <= NEAR && (kind || sameName(label, p.name)), text: tag('description').slice(0, MAX_TEXT), dist };
    }).filter((x) => x.url && (x.same || (x.text && x.dist <= 100))).sort((a, b) => b.same - a.same || a.dist - b.dist).slice(0, 3).map(({ dist, ...x }) => x);
  };
  const names = Object.keys(finders), res = await Promise.allSettled(names.map((n) => finders[n]()));
  return {
    sources: res.flatMap((r, i) => (r.status === 'fulfilled' ? r.value.map((s) => ({ name: names[i], ...s })) : [])).sort((a, b) => b.same - a.same),
    missed: names.filter((_, i) => res[i].status === 'rejected'),
  };
}
