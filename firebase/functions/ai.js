// Anropen till Google som kostar pengar: berättelser och svar (Gemini), röst och översättning.
// Instruktionerna till AI:n ligger här på servern, så att appen inte kan användas som en gratis AI för annat.
// Samma instruktioner finns i app.js för den som använder en egen nyckel. Ändra på båda ställena.
import { fail } from './usage.js';

const LANGS = { sv: 'svenska', en: 'engelska', de: 'tyska', es: 'spanska', pl: 'polska', zh: 'förenklad kinesiska', fr: 'franska', pt: 'brasiliansk portugisiska', hi: 'hindi', ar: 'arabiska' };
const STYLES = {
  berattelse: 'Gör om underlaget till en levande berättelse, som en engagerad guide som berättar i bilen. Börja med det mest spännande. Måla upp hur det kan ha sett ut eller känts.',
  barn: 'Berätta för barn mellan 6 och 10 år. Använd enkla ord och korta meningar, lyft fram det som är spännande, konstigt eller roligt, och avsluta gärna med en fråga till barnen i bilen.',
  nord: 'Berätta för någon som älskar historia. Ta med årtal, personer, orsaker och sammanhang som finns i underlaget, och förklara varför det var viktigt.',
};
const THEMES = { blandat: 'Blandat', trakten: 'Trakten', historia: 'Historia', natur: 'Natur och djur', mat: 'Mat', sport: 'Sport', musik: 'Musik, film och böcker' };

// Dollar per miljon tokens, in och ut. Listan provas i ordning.
const MODELS = [
  { name: 'gemini-2.5-flash-lite', in: 0.1, out: 0.4 },
  { name: 'gemini-3.5-flash-lite', in: 0.3, out: 2.5 },
];
const DEAREST = { in: Math.max(...MODELS.map((m) => m.in)), out: Math.max(...MODELS.map((m) => m.out)) };
const IMAGE_TOKENS = 3000; // väl tilltaget för en bild på högst 1024 punkter
// Dollar per miljon tecken
const voicePrice = (name) => (/Wavenet|Standard/.test(name) ? 4 : /Neural2/.test(name) ? 16 : /Chirp3-HD/.test(name) ? 30 : null);
const TRANSLATE_PRICE = 20;

const str = (v, max, reason) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : fail('invalid-argument', reason));
const own = (o, k, reason) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : fail('invalid-argument', reason));

function prompt(d) {
  const lang = own(LANGS, d?.lang, 'lang');
  if (d.kind === 'ask') return {
    system: `Du är Storiway, en reseguide som läses upp i bilen. Svara på ${lang} i 2–5 meningar, i talspråk utan listor, rubriker eller markdown. Bygg svaret på underlaget om platsen. Om underlaget inte räcker får du använda allmän kunskap men säg då att du är osäker. Hitta aldrig på årtal eller namn. Står det i underlaget att något inte är verifierat ska du säga det. Svara bara på sådant som rör platser, resor, historia, natur och kultur.`,
    text: `Underlag om platsen där användaren är:\n${str(d.context, 14000, 'context')}\n\nFråga: ${str(d.question, 500, 'question')}`, temperature: 0.4, max: 400,
  };
  if (d.kind === 'story') return {
    system: `Du är Storiway, en reseguide vars text läses upp i bilen. ${own(STYLES, d.style, 'style')} Skriv på ${lang}, ${d.len === 'lang' ? 'ungefär 200 ord' : 'ungefär 70 ord'}, i talspråk utan listor, rubriker eller markdown. Använd bara fakta som finns i underlaget. Hitta aldrig på årtal, namn eller händelser. Avstånd och riktningar får du ta med om de står i underlaget.`,
    text: `Underlag:\n${str(d.facts, 8000, 'facts')}`, temperature: 0.7, max: d.len === 'lang' ? 700 : 300,
  };
  if (d.kind === 'photo') {
    if (typeof d.image !== 'string' || d.image.length > 1400000 || !/^[A-Za-z0-9+/]+=*$/.test(d.image)) fail('invalid-argument', 'image');
    return {
      system: `Du är Storiway. Användaren har fotat något och undrar vad det är. Svara på ${lang} i 2–4 meningar, i talspråk utan listor eller markdown. Börja med vad det troligen är. Välj helst bland platserna i listan om bilden passar; annars beskriv vad du ser och säg att du är osäker. Hitta aldrig på namn eller årtal.`,
      text: str(d.context, 6000, 'context'), image: d.image, temperature: 0.3, max: 300,
    };
  }
  if (d.kind === 'quiz') {
    const theme = own(THEMES, d.theme, 'theme');
    return {
      system: `Du gör en frågesport som läses upp i en bil. ${d.level === 'barn' ? 'Frågorna är för barn mellan 6 och 10 år: enkla ord, korta frågor och roliga svarsalternativ.' : 'Frågorna är för vuxna: gärna lite kluriga, blanda svårt och lätt.'} ${d.theme === 'trakten' ? 'Tema: platsen och trakten. Bygg bara på underlaget.' : `Tema: ${theme}${d.theme === 'blandat' ? ' (blanda trakten, historia, natur, mat, sport och kultur)' : ''}. Koppla gärna till Sverige eller trakten i underlaget när det går. Använd bara välkända fakta som du är helt säker på.`} Gör 6 flervalsfrågor på ${lang}. Varje fråga har exakt tre korta svarsalternativ och ett rätt svar. Svara bara med JSON: [{"q":"fråga","options":["a","b","c"],"answer":0,"fact":"en mening som förklarar svaret"}]`,
      text: `Underlag:\n${str(d.context, 14000, 'context')}`, temperature: 0.8, max: 1500, json: true,
    };
  }
  fail('invalid-argument', 'kind');
}

// key() ger Gemini-nyckeln, token() en åtkomsttoken för serverns eget konto (röst och översättning behöver ingen nyckel).
export function makeAI({ usage, key, token, project, fetch: get = fetch }) {
  // Svarar Google med en felkod har anropet inte kostat något (refused). Vid avbrott är det okänt.
  async function google(url, headers, body, ms) {
    const r = await get(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw Object.assign(new Error(`Google ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`), { refused: true, status: r.status });
    return r.json();
  }
  const auth = async () => {
    try { return { authorization: `Bearer ${await token()}`, 'x-goog-user-project': project }; } catch (e) { throw Object.assign(e, { refused: true }); }
  };

  async function generate(user, d) {
    const p = prompt(d), { rate } = await usage.config();
    const kr = (tokIn, tokOut, m) => tokIn * m.in * rate + tokOut * m.out * rate; // dollar per miljon = miljondels dollar per token
    const parts = [{ text: p.text }, ...(p.image ? [{ inline_data: { mime_type: 'image/jpeg', data: p.image } }] : [])];
    const body = {
      systemInstruction: { parts: [{ text: p.system }] }, contents: [{ role: 'user', parts }],
      generationConfig: { temperature: p.temperature, maxOutputTokens: p.max, ...(p.json ? { responseMimeType: 'application/json' } : {}) },
    };
    const tokIn = Buffer.byteLength(p.system + p.text) / 2 + (p.image ? IMAGE_TOKENS : 0);
    return usage.spend(user, { kind: d.kind === 'story' && d.len !== 'lang' ? 'story' : 'other', cost: Math.ceil(kr(tokIn, p.max, DEAREST)) }, async () => {
      for (const [i, m] of MODELS.entries()) {
        let res;
        try { res = await google(`https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent`, { 'x-goog-api-key': key() }, body, 25000); } catch (e) {
          if (e.status === 404 && i < MODELS.length - 1) continue; // modellen har tagits bort
          throw e;
        }
        const u = res.usageMetadata || {};
        const cost = u.totalTokenCount ? kr(u.promptTokenCount || 0, (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), m) : kr(tokIn, p.max, m);
        const text = (res.candidates?.[0]?.content?.parts || []).map((x) => (x.thought ? '' : x.text || '')).join('').trim();
        // Provet får läsa upp berättelsen, plus lite till för platsens namn och frågan efteråt.
        return { text, cost, speech: text ? Math.ceil(text.length * 1.2) + 100 : 0 };
      }
    });
  }

  // Billigaste rösten för språket: WaveNet, annars Standard. En dyrare röst används bara om den står i config/premium.
  const voices = new Map();
  async function voiceFor(lang, cfg) {
    const chosen = cfg.voices?.[lang];
    if (chosen) return chosen;
    if (!voices.has(lang)) {
      const all = (await google(`https://texttospeech.googleapis.com/v1/voices?languageCode=${lang}`, await auth(), null, 8000)).voices || [];
      const pick = (re) => all.filter((v) => re.test(v.name) && v.languageCodes.includes(lang)).sort((a, b) => (b.ssmlGender === 'FEMALE') - (a.ssmlGender === 'FEMALE') || a.name.localeCompare(b.name))[0];
      const v = pick(/Wavenet/) || pick(/Standard/);
      if (!v) fail('invalid-argument', 'lang');
      voices.set(lang, v.name);
    }
    return voices.get(lang);
  }
  async function speak(user, d) {
    const text = typeof d?.text === 'string' ? d.text.trim() : '';
    if (!text || Buffer.byteLength(text) > 4900) fail('invalid-argument', 'text');
    if (!/^[a-z]{2,3}-[A-Z]{2}$/.test(d.lang)) fail('invalid-argument', 'lang');
    const cfg = await usage.config(), name = await voiceFor(d.lang, cfg), price = voicePrice(name);
    if (!price) throw new Error(`okänt pris för rösten ${name}`);
    const chars = [...text].length, cost = Math.ceil(chars * price * cfg.rate);
    return usage.spend(user, { kind: 'speak', cost, chars: text.length }, async () => {
      const r = await google('https://texttospeech.googleapis.com/v1/text:synthesize', await auth(), { input: { text }, voice: { languageCode: d.lang, name }, audioConfig: { audioEncoding: 'MP3' } }, 12000);
      return { audio: r.audioContent, cost };
    });
  }

  // html: egennamn är märkta så att Google inte översätter dem. Märkningen räknas som tecken även hos Google.
  async function translate(user, d) {
    const texts = d?.texts, code = /^[a-z]{2}(-[A-Z]{2})?$/;
    if (!Array.isArray(texts) || !texts.length || texts.length > 100 || !texts.every((t) => typeof t === 'string' && t)) fail('invalid-argument', 'texts');
    if (!code.test(d.source) || !code.test(d.target)) fail('invalid-argument', 'lang');
    const chars = texts.reduce((a, t) => a + [...t].length, 0);
    if (chars > 12000) fail('invalid-argument', 'texts');
    const cost = Math.ceil(chars * TRANSLATE_PRICE * (await usage.config()).rate);
    return usage.spend(user, { kind: 'other', cost }, async () => {
      const r = await google('https://translation.googleapis.com/language/translate/v2', await auth(), { q: texts, source: d.source, target: d.target, format: d.html === true ? 'html' : 'text' }, 15000);
      return { texts: r.data.translations.map((t) => t.translatedText), cost };
    });
  }

  return { generate, speak, translate };
}
