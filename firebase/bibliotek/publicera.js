// Lägger in Storiways eget bibliotek från en fil. Körs i appen av en granskare (Mina, "Storiways bibliotek att granska").
// Filen innehåller betalda texter och får ALDRIG ligga i den här mappen eller någon annanstans i repot. Den finns i projektets mapp.
// Nya upplevelser läggs in dolda. Körs filen igen byts texterna ut, men status, betyg och datum behålls.
import * as cloud from '../../cloud.js?v=29';

const OWNER = 'storiway'; // inget riktigt konto: servern räknar köpen som Storiways egna
const ID = /^[a-z0-9]{6,20}$/;
// fil = { v: 1, tours: [{ id, card, main: [steg], texts: { en: {...} }, media: { 's1_snd': 'data:...' } }] }
export async function importLibrary(file, progress = () => {}) {
  const data = JSON.parse(await file.text());
  if (data.v !== 1 || !Array.isArray(data.tours) || !data.tours.every((t) => ID.test(t.id) && t.card?.title && Array.isArray(t.main))) throw Object.assign(new Error('file'), { code: 'file' });
  const { db, f } = await cloud.connect();
  let n = 0;
  for (const t of data.tours) {
    const ref = f.doc(db, 'market', t.id);
    const before = (await f.getDoc(ref)).data();
    if (before && before.owner !== OWNER) throw Object.assign(new Error('taken'), { code: 'taken' });
    for (const [m, v] of Object.entries(t.media || {})) await f.setDoc(f.doc(ref, 'media', m), { data: v, at: Date.now() });
    await f.runTransaction(db, async (tx) => {
      const old = (await tx.get(ref)).data() || {};
      tx.set(ref, { ...t.card, owner: OWNER, ownerName: 'Storiway', status: old.status || 'hidden', at: old.at || Date.now(), updatedAt: Date.now(), ratingSum: old.ratingSum || 0, ratingCount: old.ratingCount || 0, ...(old.pics ? { pics: old.pics } : {}) });
      tx.set(f.doc(ref, 'content', 'main'), { steps: t.main });
      for (const [l, v] of Object.entries(t.texts)) tx.set(f.doc(ref, 'content', l), { ...v, at: Date.now() });
    });
    progress(++n, data.tours.length);
  }
  return n;
}
