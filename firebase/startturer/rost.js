// Gör gratisturernas berättarröster: påhittade AI-röster från Google (Chirp 3: HD), aldrig en kopia av personens egen röst.
// Körs i webbläsaren på appens sida, inloggad som granskare och med Google-nyckeln inlagd i appens inställningar, EFTER publicera.js:
//   const { voices } = await import('./firebase/startturer/rost.js'); await voices(['startgustav'], ['sv', 'en']);
// Ljudet sparas en gång i market/{tur}/media/n_{språk}_{stopp}, så det kostar inget när någon lyssnar.
// Går att köra igen: det som redan finns hoppas över, om inte force är satt. Kör med force (och steps, till exempel ['s4']) när en text har ändrats.
// Google har 1 miljon tecken gratis i månaden, sedan 30 dollar per miljon (december 2026). Alla turer på tio språk är ungefär 200 000 tecken.
import * as cloud from '../../cloud.js?v=26';
import { splitMedia } from '../../tours-cloud.js?v=12';

const CODES = { sv: 'sv-SE', en: 'en-GB', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', pl: 'pl-PL', pt: 'pt-BR', zh: 'cmn-CN', hi: 'hi-IN', ar: 'ar-XA' };
export const LANGS = Object.keys(CODES);

async function speak(text, lang, voice) {
  const key = localStorage.getItem('google-key');
  if (!key) throw new Error('Ingen Google-nyckel i appen');
  for (let n = 0; ; n++) {
    const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text }, voice: { languageCode: CODES[lang], name: `${CODES[lang]}-Chirp3-HD-${voice}` }, audioConfig: { audioEncoding: 'MP3' } }) });
    if (r.ok) return `data:audio/mpeg;base64,${(await r.json()).audioContent}`;
    if ((r.status !== 429 && r.status < 500) || n > 4) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    await new Promise((ok) => setTimeout(ok, 5000 * (n + 1)));
  }
}

export async function voices(ids, langs = LANGS, { force = false, steps = null, progress = () => {} } = {}) {
  const all = await (await fetch(new URL('start.json', import.meta.url), { cache: 'no-store' })).json();
  const { db, f } = await cloud.connect();
  const out = { made: 0, kept: 0, chars: 0, errors: [] };
  const jobs = [];
  for (const l of langs) {
    const pack = l === 'sv' ? null : (await import(`../../innehall/turer-${l}.js?rost=${Date.now()}`)).default;
    for (const t of all.filter((a) => a.narr && ids.includes(a.id))) t.steps.forEach((s, i) => (!steps || steps.includes(s.id)) && jobs.push({ t, l, id: `n_${l}_${s.id}`, text: pack ? pack[t.id][4][i][1] : s.story }));
  }
  const work = async () => {
    for (let j; (j = jobs.shift());) {
      try {
        const ref = (id) => f.doc(db, 'market', j.t.id, 'media', id);
        if (!force && (await f.getDoc(ref(j.id))).exists()) out.kept++;
        else {
          for (const p of splitMedia({ id: j.id, data: await speak(j.text, j.l, j.t.narr) })) await f.setDoc(ref(p.id), { data: p.data });
          out.made++; out.chars += j.text.length;
        }
      } catch (e) { out.errors.push(`${j.t.id} ${j.id} ${e.message}`); }
      progress(out, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
  return out;
}
