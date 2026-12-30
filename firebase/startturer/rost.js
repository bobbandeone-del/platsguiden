// Gör berättarrösterna till gratisturerna och till Storiways egna upplevelser: en påhittad AI-röst från Google (Gemini TTS) som läser med inlevelse.
// Rösten är aldrig en kopia av någon riktig person. Robert valde den mörka rösten Enceladus till allt (30 dec 2026).
// Körs i webbläsaren på appens sida, inloggad som granskare och med AI-nyckeln inlagd i appens inställningar:
//   const { voices } = await import('./firebase/startturer/rost.js'); await voices(['startgustav', 'swseansen'], ['sv', 'en']);
// Först skriver en textmodell regi till varje stycke (viskande, allvarligt, paus), sedan läses texten upp ordagrant och kontrolleras mot texten.
// Ljudet sparas en gång i market/{tur}/media/n_{språk}_{stopp}, så det kostar inget när någon lyssnar.
// Spökberättelserna i sagor.js: voices(SAGOR, ['sv', 'en']). Texterna ligger i berattelser/{språk}.js och är öppna, men rösten sparas på samma sätt.
// Går att köra igen: ljud som redan är gjort av samma text hoppas över, en ändrad text görs om av sig själv.
// Kostnad: ungefär 2,7 ljudtoken per tecken, 9 dollar per miljon token till och med 2026, sedan 18. maxTokens är en spärr per körning.
import * as cloud from '../../cloud.js?v=28';
import { splitMedia } from '../../tours-cloud.js?v=13';

export const LANGS = ['sv', 'en', 'de', 'es', 'fr', 'pl', 'pt', 'zh', 'hi', 'ar'];
export const VOICE = 'Enceladus';
const MOOD = { sagapim: 'A cosy bedtime story for a three-year-old: warm, gentle and safe, never scary', sagamuseet: 'An exciting but kind ghost adventure for children' }; // hjälper regin
export const SAGOR = ['sagapim', 'sagamuseet', 'sagatrappan', 'saganattbussen', 'sagafyren'];
const API = 'https://generativelanguage.googleapis.com/v1beta/models/', TTS = 'gemini-3.8-flash-tts', HEAR = 'gemini-3.5-flash-lite', DIRECT = 'gemini-3.8-flash';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function gemini(model, body) {
  const key = localStorage.getItem('ai-key');
  if (!key) throw new Error('Ingen AI-nyckel i appen');
  for (let n = 0; ; n++) {
    const r = await fetch(`${API}${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok) return j;
    const msg = j?.error?.message || 'inget svar';
    // Slut på saldo eller dagsgräns: ingen idé att försöka igen
    if (r && (r.status === 402 || /per ?day|prepa|credit|billing/i.test(msg + JSON.stringify(j?.error?.details || '')))) throw Object.assign(new Error(`${r.status} ${msg.slice(0, 200)}`), { stop: true });
    if ((r && r.status !== 429 && r.status < 500) || n > 5) throw new Error(`${r?.status} ${msg.slice(0, 200)}`);
    await wait(6000 * (n + 1));
  }
}
const textOf = (j) => (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');

// ---------- Regi ----------
const TAG = /<(short pause|long pause|breath|sigh)>/g;
const bare = (s) => s.replace(TAG, ' ').replace(/\s+/g, ' ').trim();
const RULES = `You are the director of an audiobook with one narrator. The narrator reads a story to people who are playing a game, telling stories around a table, driving or standing at a historic place.
Split the text into 1 to 8 consecutive segments, with a new segment only where the delivery should change. For each segment write "style": 3 to 12 English words about delivery (tone, pace, emotion), for example "whispering, frightened, very slow" or "warm and amused, brisk".
Follow the content: horror is hushed and slow, jokes and pub games are playful and lively, facts are clear and engaged, practical instructions are clear and calm. Quoted speech may be coloured by the character. Real victims are treated with respect. Describe only the delivery, never the voice itself (no "dark", "breathy", "deep", "male") and no accent. Never overact, and always stay easy to understand outdoors: use whispering only for short passages.
Copy the text EXACTLY, every character and in order, into "text". You may only add these tags, sparingly, where they help: <short pause> <long pause> <breath> <sigh>.
Answer with JSON: [{"text": "...", "style": "..."}]`;
export async function direct(text, title) {
  for (let n = 0; n < 3; n++) {
    try {
      const j = await gemini(DIRECT, { systemInstruction: { parts: [{ text: RULES }] }, contents: [{ role: 'user', parts: [{ text: `Title: ${title}\n\nText:\n${text}` }] }], generationConfig: { responseMimeType: 'application/json' } });
      const segs = JSON.parse(textOf(j)).filter((s) => bare(s.text || ''));
      if (segs.length && bare(segs.map((s) => s.text).join(' ')) === bare(text)) return segs.map((s) => ({ text: s.text, style: String(s.style || '').slice(0, 120) }));
    } catch (e) { if (e.stop) throw e; }
  }
  return text.split(/\n\s*\n/).filter((p) => p.trim()).map((p) => ({ text: p, style: '' })); // hellre utan regi än med fel text
}

// ---------- Ljud ----------
let lame;
const RATE = 24000; // samma som rösten
const b64bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
function wav(b64) {
  const raw = b64bytes(b64), dv = new DataView(raw.buffer);
  let p = 12, rate = RATE, from = 44, len = raw.length - 44;
  while (p + 8 <= raw.length) {
    const id = String.fromCharCode(...raw.subarray(p, p + 4)), n = dv.getUint32(p + 4, true);
    if (id === 'fmt ') rate = dv.getUint32(p + 12, true);
    if (id === 'data') { from = p + 8; len = Math.min(n, raw.length - from); break; }
    p += 8 + n + (n % 2);
  }
  if (rate !== RATE) throw new Error(`Oväntad ljudfrekvens ${rate}`);
  return level(new Int16Array(raw.buffer.slice(from, from + len - (len % 2))), 3680);
}
// Samma ljudstyrka i alla klipp: medelnivån räknas på det som inte är tystnad, och topparna får aldrig klippa.
function level(pcm, target) {
  let sum = 0, cnt = 0, peak = 1;
  for (let i = 0; i + 1200 <= pcm.length; i += 1200) {
    let e = 0;
    for (let k = i; k < i + 1200; k++) { e += pcm[k] ** 2; const a = Math.abs(pcm[k]); if (a > peak) peak = a; }
    if (e / 1200 > 160 ** 2) { sum += e; cnt += 1200; }
  }
  const gain = Math.min(target / Math.sqrt(sum / Math.max(1, cnt) || 1), 27500 / peak);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(pcm[i] * gain);
  return pcm;
}
// Ett riktigt ljud (räven, isberget) som spelas mitt i berättelsen
async function decode(data) {
  const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(b64bytes(data.split(',')[1]).buffer), c = new OfflineAudioContext(1, Math.ceil(a.duration * RATE), RATE), n = c.createBufferSource();
  n.buffer = a; n.connect(c.destination); n.start();
  return level(Int16Array.from((await c.startRendering()).getChannelData(0), (v) => Math.max(-1, Math.min(1, v)) * 32767), 3000);
}
const silence = (secs) => new Int16Array(Math.round(secs * RATE));
const join = (list) => { const o = new Int16Array(list.reduce((n, a) => n + a.length, 0)); let p = 0; for (const a of list) { o.set(a, p); p += a.length; } return o; };
async function mp3(pcm) {
  lame ||= await import('../../tools/lamejs/lamejs.js');
  const enc = new lame.Mp3Encoder(1, RATE, 64), out = [];
  for (let i = 0; i < pcm.length; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(new Uint8Array(b)); }
  const end = enc.flush(); if (end.length) out.push(new Uint8Array(end));
  return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result.replace(/^data:[^,]*,/, 'data:audio/mpeg;base64,')); f.readAsDataURL(new Blob(out)); });
}

// ---------- Pauser där man ska göra något ----------
// Appen stannar själv efter varje del. Här står ställena mitt i en del: efter vilken mening (räknat från 0 i den svenska texten)
// och hur många sekunders tystnad, eller 'snd' när stoppets riktiga ljud ska spelas upp just där. Bara nummer, inga texter: de är betalda.
const PAUSES = {
  swseansen: { s1: [[0, 6], [1, 6], [2, 5], [3, 3]], s4: [[1, 12]] },
  swdejten: { s1: [[0, 5], [1, 8]] },
  swlagereld: { s1: [[1, 'snd']], s3: [[0, 'snd']], s7: [[0, 'snd']] },
  swljuden: { s2: [[1, 'snd']], s4: [[1, 'snd']], s5: [[3, 'snd']], s6: [[0, 6], [1, 'snd']] },
  swsvensexa: { s1: [[6, 20]], s12: [[0, 5]] },
  swmohippa: { s9: [[2, 8]] },
  swkrakowsven: { s9: [[5, 10]] },
  swgdansksven: { s8: [[0, 8]] },
  swdublin: { s7: [[7, 12]] },
  swripper: { s4: [[1, 8]] },
  swsalem: { s5: [[4, 15]] },
  swtiveden: { s4: [[1, 4], [4, 12]], s7: [[0, 10]] },
  startpiaf: { s1: [[0, 4]] }, starthenrik: { s2: [[0, 4]] }, startdante: { s1: [[1, 6]] }, startgaudi: { s1: [[0, 4]] }, startgoya: { s1: [[2, 10]], s3: [[3, 6]] },
  startgamlastan: { s1: [[3, 5]], s3: [[0, 10]], s6: [[3, 8]] }, startmatgbg: { s3: [[3, 5]] }, startmatgdansk: { s4: [[0, 6]] },
};
export const sentences = (s) => s.match(/[\s\S]+?(?:[.!?…。！？।؟]+["”»“’」』]*(?=\s|$|[\u3400-\u9fff“「])|$)/g)?.filter((a) => a.trim()) || [];
// Delar texten vid pauserna. En översättning kan ha andra meningar, då får modellen peka ut samma ställe.
export async function cut(text, sv, marks) {
  if (!marks) return [{ text, then: 0 }];
  const a = sentences(sv), b = sentences(text), at = [];
  for (const [i, then] of marks) {
    let end = -1;
    if (a.length === b.length) end = b.slice(0, i + 1).join('').length;
    else {
      const j = JSON.parse(textOf(await gemini(DIRECT, { contents: [{ role: 'user', parts: [{ text: `The numbered sentences are a translation of the Swedish text. Which number ends at the same place in the story as this Swedish sentence: "${a[i].trim()}"? Answer with JSON: {"n": number}\n\nSwedish:\n${sv}\n\nTranslation:\n${b.map((t, n) => `${n}: ${t.trim()}`).join('\n')}` }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } })));
      if (!(j.n >= 0 && j.n < b.length)) throw new Error('hittar inte pausen');
      end = b.slice(0, j.n + 1).join('').length;
    }
    if (end <= (at.at(-1)?.end || 0)) throw new Error('pauserna ligger i fel ordning');
    at.push({ end, then });
  }
  let from = 0; const out = at.map((m) => { const t = text.slice(from, m.end).trim(); from = m.end; return { text: t, then: m.then }; });
  const rest = text.slice(from).trim(); if (rest) out.push({ text: rest, then: 0 });
  return out;
}

// ---------- Kontroll ----------
const norm = (s) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');
// Hur stor del av textens bokstavspar som hörs i ljudet, och tvärtom. Siffror räknas inte, de kan skrivas på två sätt.
export function likeness(a, b) {
  const grams = (s) => { const m = new Map(), t = norm(s); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  const x = grams(a), y = grams(b); let same = 0, n = 0;
  for (const [g, c] of x) { same += Math.min(c, y.get(g) || 0); n += c; } for (const c of y.values()) n += c;
  return n ? (2 * same) / n : 0;
}
// Kinesiska, hindi och arabiska: namn med latinska bokstäver hörs på många sätt och skrivs om, så bara språkets egen skrift jämförs.
const SCRIPTS = [[/[^\p{Script=Han}]/gu, 'simplified Chinese characters (Mandarin)'], [/[^\p{Script=Devanagari}]/gu, 'Hindi in Devanagari script'], [/[^\p{Script=Arabic}]|\p{M}/gu, 'Arabic in Arabic script']];
async function check(b64, text) {
  const [not, script] = SCRIPTS.find(([re]) => text.replace(re, '').length > text.length * 0.3) || [/(?!)/g, 'its own language and script'];
  let best = 0;
  for (const model of [HEAR, DIRECT]) { // hör den snabba modellen fel får den bättre lyssna innan ljudet görs om
    const j = await gemini(model, { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/mpeg', data: b64 } }, { text: `Transcribe the speech verbatim in ${script}. Only the spoken words, no timestamps or comments.` }] }], generationConfig: { temperature: 0 } });
    best = Math.max(best, likeness(text.replace(not, ''), textOf(j).replace(not, '')));
    if (best >= 0.93) break;
  }
  return best;
}

// Rösten kan tystna mitt i, ibland i tjugo sekunder. Längsta tystnaden i sekunder, och ljudet med tystnader kortade till högst max sekunder.
export function quiet(pcm, max = 2.5, rate = RATE) {
  const w = Math.round(rate / 20), keep = []; let run = 0, longest = 0;
  for (let i = 0; i < pcm.length; i += w) {
    const part = pcm.subarray(i, i + w); let e = 0; for (const v of part) e += v * v;
    run = Math.sqrt(e / part.length) < 160 ? run + w / rate : 0;
    longest = Math.max(longest, run);
    if (run <= max) keep.push(part);
  }
  return { longest, pcm: longest > max ? join(keep) : pcm };
}

async function piece(text, title) {
  let segs = await direct(text, title), best = null, tokens = 0;
  const tries = text.length < 60 ? 6 : 3; // korta rader är svårare att höra rätt på
  for (let n = 0; n < tries && !(best?.like >= (n < 2 ? 0.93 : 0.85)); n++) {
    if (n === 2) segs = await direct(text, title); // ny regi om det har gått fel två gånger
    const j = await gemini(TTS, { contents: [{ role: 'user', parts: segs.map((s) => ({ text: s.text, ...(s.style ? { speech_metadata: { style: s.style } } : {}) })) }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: VOICE } } } });
    tokens += j.usageMetadata?.candidatesTokenCount || 0;
    const a = (j.candidates?.[0]?.content?.parts || []).filter((p) => p.inlineData);
    if (a.length !== 1) continue;
    const raw = quiet(wav(a[0].inlineData.data)), { pcm } = raw, heard = await check((await mp3(pcm)).split(',')[1], text) - (raw.longest > 4 ? 0.1 : 0); // en lång tystnad kan dölja ord som saknas, gör om
    // Ett enda ord går inte att höra säkert utan sammanhang. Då räcker det att längden är rimlig.
    const like = norm(text).length < 12 && pcm.length < 4 * RATE ? Math.max(heard, 0.95) : heard;
    if (!best || like > best.like) best = { pcm, like, segs };
  }
  if (!best) throw new Error('Inget ljud');
  return { ...best, tokens };
}
// parts från cut(). snd är stoppets riktiga ljud, om något ska spelas mitt i.
export async function read(parts, title, snd = '') {
  const got = [], pcm = [];
  for (const p of typeof parts === 'string' ? [{ text: parts, then: 0 }] : parts) {
    const r = await piece(p.text, title); got.push(r); pcm.push(r.pcm);
    if (p.then === 'snd') { if (!snd) throw new Error('det riktiga ljudet saknas'); pcm.push(silence(0.6), await decode(snd), silence(0.8)); } else if (p.then) pcm.push(silence(p.then));
  }
  const all = join(pcm);
  return { data: await mp3(all), secs: all.length / RATE, like: Math.min(...got.map((r) => r.like)), tokens: got.reduce((n, r) => n + r.tokens, 0), segs: got.flatMap((r) => r.segs) };
}

const mark = async (text) => `g1-${VOICE}-${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('')}`;

export async function voices(ids, langs = LANGS, { force = false, steps = null, maxTokens = 100000, workers = 4, progress = () => {} } = {}) {
  const all = await (await fetch(new URL('start.json', import.meta.url), { cache: 'no-store' })).json();
  const { db, f } = await cloud.connect();
  const out = { made: 0, kept: 0, tokens: 0, secs: 0, weak: [], errors: [], stopped: '' }, jobs = [], touched = new Set();
  for (const l of langs) {
    const pack = l === 'sv' ? null : (await import(`../../innehall/turer-${l}.js?rost=${Date.now()}`)).default;
    const sagor = ids.some((id) => SAGOR.includes(id)) ? (await import(`../../berattelser/${l}.js?rost=${Date.now()}`).catch(() => ({}))).default : null;
    for (const id of ids) {
      const add = (title, sid, text, sv) => text?.trim() && (!steps || steps.includes(sid)) && jobs.push({ t: id, sid, id: `n_${l}_${sid}`, title, text: text.trim(), sv: (sv || text).trim(), marks: PAUSES[id]?.[sid] });
      if (SAGOR.includes(id)) {
        if (!sagor) { out.errors.push(`${id} saknas på ${l}`); continue; }
        // Kortet behövs för att alla ska få läsa ljudet. kind 'saga' gör att det inte visas bland turerna.
        const card = f.doc(db, 'market', id);
        if (!(await f.getDoc(card)).exists()) await f.setDoc(card, { kind: 'saga', title: id, desc: '', steps: 0, owner: 'sagor', ownerName: 'Storiway', status: 'live', price: 0, lang: 'sv', at: Date.now(), updatedAt: Date.now(), ratingSum: 0, ratingCount: 0 });
        for (const [sid, text] of Object.entries(sagor[id].t)) add(MOOD[id] || 'A ghost story', sid, text);
        continue;
      }
      const t = all.find((a) => a.id === id);
      if (t) { t.steps.forEach((s, i) => add(t.title, s.id, pack ? pack[id]?.[4][i][1] : s.story)); continue; }
      // Storiways egna: texterna finns bara i databasen, aldrig i repot
      const get = async (c) => (await f.getDoc(f.doc(db, 'market', id, 'content', c))).data();
      const main = await get('main'), tr = l === 'sv' ? null : (await get(l)) || (await get(`rost_${l}`)); // rost_{språk}: bara berättelserna, innan frågorna är översatta
      if (!main) { out.errors.push(`${id} finns inte`); continue; }
      if (l === 'sv' || tr) main.steps.forEach((s, i) => add(id, s.id, tr ? (tr.steps.find((a) => a.id === s.id) || (tr.steps[i]?.id ? null : tr.steps[i]))?.story : s.story, s.story));
    }
  }
  const stored = async (t, id) => {
    const one = async (k) => (await f.getDoc(f.doc(db, 'market', t, 'media', k))).data()?.data || '', head = await one(id), n = Number(/^parts:(\d+):/.exec(head)?.[1] || 0);
    return n ? (await Promise.all(Array.from({ length: n }, (_, i) => one(`${id}_${i + 1}`)))).map((p) => p.slice(p.indexOf('|') + 1)).join('') : head;
  };
  const total = jobs.length;
  const work = async () => {
    for (let j; !out.stopped && (j = jobs.shift());) {
      try {
        const ref = (id) => f.doc(db, 'market', j.t, 'media', id), v = await mark(j.text + (j.marks ? JSON.stringify(j.marks) : ''));
        if (!force && (await f.getDoc(ref(j.id))).data()?.v === v) out.kept++;
        else {
          const snd = j.marks?.some((m) => m[1] === 'snd') ? await stored(j.t, `${j.sid}_snd`) : '';
          const r = await read(await cut(j.text, j.sv, j.marks), j.title, snd);
          out.tokens += r.tokens; out.secs += r.secs;
          if (r.like < 0.93) out.weak.push(`${j.t} ${j.id} ${r.like.toFixed(2)}`);
          // Under 0,8 är något fel: då behålls det som fanns, annars läser telefonens röst
          if (r.like < 0.8) throw new Error(`stämmer inte med texten (${r.like.toFixed(2)})`);
          for (const p of splitMedia({ id: j.id, data: r.data })) await f.setDoc(ref(p.id), { data: p.data, v, segs: JSON.stringify(r.segs) });
          out.made++; touched.add(j.t);
          if (out.tokens >= maxTokens) out.stopped = 'maxTokens';
        }
      } catch (e) { out.errors.push(`${j.t} ${j.id} ${e.message}`); if (e.stop) out.stopped = e.message; }
      progress(out, jobs.length, total);
    }
  };
  await Promise.all(Array.from({ length: workers }, work));
  // Kortet säger att turen har berättarröst, och nedladdade turer ser att det finns något nytt
  for (const id of touched) await f.updateDoc(f.doc(db, 'market', id), { narr: VOICE, updatedAt: Date.now() });
  return out;
}
