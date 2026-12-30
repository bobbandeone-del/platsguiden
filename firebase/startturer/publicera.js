// Lägger upp turerna i start.json som granskade gratisturer. Körs i webbläsaren på appens sida, inloggad som granskare:
//   const { publish } = await import('./firebase/startturer/publicera.js'); await publish('Namnet som visas som skapare');
// Bara några av turerna: await publish('Namnet', ['startpiaf', 'startdietrich']); De andra rörs då inte.
// Går att köra igen: betyg och status behålls, texterna byts ut.
import * as cloud from '../../cloud.js?v=27';

const OWNER = 'startturer'; // inget riktigt konto, så att alla kan sätta betyg
const rad = (g) => (g * Math.PI) / 180;
function km(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
// Samma beräkning som measures() i tours.js
function card(t) {
  let d = 0;
  for (let i = 1; i < t.steps.length; i++) d += km(t.steps[i - 1], t.steps[i]) * 1.25;
  const mins = Math.max(5, Math.round((d / 4.5 * 60 + t.steps.length * 5) / 5) * 5);
  return { title: t.title, desc: t.desc, types: t.types, themes: t.themes, mode: 'walk', secret: false, lang: 'sv', city: t.city, country: t.country, ...(t.narr ? { narr: t.narr } : {}), price: 0, thumb: '',
    km: Math.round(d * 10) / 10, mins, stops: t.steps.length, games: t.steps.filter((s) => s.ch).length, lat: t.steps[0].lat, lon: t.steps[0].lon };
}
export async function publish(ownerName, only) {
  const all = await (await fetch(new URL('start.json', import.meta.url), { cache: 'no-store' })).json();
  const tours = only ? all.filter((t) => only.includes(t.id)) : all;
  const { db, f } = await cloud.connect();
  for (const t of tours) {
    const ref = f.doc(db, 'market', t.id);
    await f.runTransaction(db, async (tx) => {
      const old = (await tx.get(ref)).data() || {};
      tx.set(ref, { ...card(t), owner: OWNER, ownerName, status: old.status || 'live', at: old.at || Date.now(), updatedAt: Date.now(), ratingSum: old.ratingSum || 0, ratingCount: old.ratingCount || 0, ...(old.pics ? { pics: old.pics } : {}) });
      tx.set(f.doc(db, 'market', t.id, 'content', 'main'), { steps: t.steps });
    });
  }
  return tours.map((t) => t.id);
}
