// Lägger in bilder på de riktiga platserna och personerna i Storiways egna turer. Bilderna kommer från Wikimedia Commons och är fria att använda.
// Körs i webbläsaren på appens sida, inloggad som granskare:
//   const { pictures } = await import('./firebase/startturer/bilder.js'); await pictures();
// Listan i bilder.json gäller gratisturerna: { tur: { stopp: [{ k, y, n, f, by, l, lu }] } }, högst två per stopp.
//   k: now (nyare bild), then (äldre), who (person), art (konstverk). y: år. n: namn. f: filens namn på Commons. by: fotograf. l och lu: licensen.
// Listan för de betalda avslöjar innehåll och får ALDRIG ligga i repot. Den finns i projektets mapp och skickas in: pictures(lista).
// Går att köra igen: bilder som redan är inlagda hoppas över. En tur som inte finns i listan rörs inte.
import * as cloud from '../../cloud.js?v=28';

const API = 'https://commons.wikimedia.org/w/api.php?origin=*&action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|mime&iiurlwidth=960&titles=';
const SIDE = 960, MAX = 260000; // tecken i databasen, ungefär 190 kB
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function get(url) {
  for (let n = 0; ; n++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r;
    if ((r && r.status !== 429 && r.status < 500) || n > 4) throw new Error(`${r?.status || 'nät'} ${url.slice(0, 120)}`);
    await wait(5000 * (n + 1)); // Wikimedia vill att man tar det lugnt
  }
}
export async function shrink(file) {
  const page = (await (await get(API + encodeURIComponent(`File:${file}`))).json()).query?.pages?.[0];
  const src = page?.imageinfo?.[0]?.thumburl;
  if (!src) throw new Error(`Finns inte: ${file}`);
  const bmp = await createImageBitmap(await (await get(src)).blob());
  for (let side = SIDE, q = 0.8; ; q > 0.6 ? q -= 0.1 : side *= 0.85) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', q);
    if (data.length <= MAX) return data;
  }
}
export async function pictures(list, only) {
  const all = list || await (await fetch(new URL('bilder.json', import.meta.url), { cache: 'no-store' })).json();
  const { db, f } = await cloud.connect(), out = { klara: [], fel: [] };
  for (const [id, steps] of Object.entries(all)) {
    if (only && !only.includes(id)) continue;
    const ref = f.doc(db, 'market', id), info = f.doc(ref, 'content', 'bilder');
    try {
      const card = await f.getDoc(ref);
      if (!card.exists()) throw new Error('Turen finns inte');
      const main = (await f.getDoc(f.doc(ref, 'content', 'main'))).data().steps, had = (await f.getDoc(info)).data()?.steps || {}, now = {};
      let changed = false;
      for (const [s, pics] of Object.entries(steps)) {
        if (!main.some((a) => a.id === s)) throw new Error(`Stoppet ${s} finns inte`);
        now[s] = pics.slice(0, 2);
        for (const [i, p] of now[s].entries()) {
          if (had[s]?.[i]?.f === p.f) continue;
          await f.setDoc(f.doc(ref, 'media', `${s}_b${i}`), { data: await shrink(p.f), at: Date.now() });
          changed = true; await wait(400);
        }
      }
      const flat = (o) => Object.keys(o).sort().map((s) => o[s].map((p) => [p.k, p.y, p.n, p.f, p.by, p.l, p.lu].join('|')).join()).join(';');
      const count = Object.values(now).flat().length;
      // Antalet på turen jämförs också, om en tidigare körning avbröts mitt i.
      if (changed || flat(had) !== flat(now) || card.data().pics !== count) {
        await f.setDoc(info, { steps: now, at: Date.now() });
        // Nytt updatedAt gör att den som har laddat ner turen får veta att det finns en ny version.
        await f.updateDoc(ref, { pics: count, updatedAt: Date.now() });
        for (const [s, a] of Object.entries(had)) for (let i = now[s]?.length || 0; i < a.length; i++) await f.deleteDoc(f.doc(ref, 'media', `${s}_b${i}`));
      }
      out.klara.push(id); console.log('Bilder', id, `${out.klara.length}/${Object.keys(all).length}`);
    } catch (e) { out.fel.push(`${id}: ${e.message}`); console.warn('Bilder', id, e.message); }
  }
  return out;
}
