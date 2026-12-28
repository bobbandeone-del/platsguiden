// Ladda ner en egen berättelse eller tur som en zip-fil som klarar sig utan appen och utan internet.
//   START.html   hela berättelsen på en sida, med bilder och ljud inbakade
//   text.txt     samma text utan formatering
//   audio/ och images/   inspelningarna och bilderna var för sig, i samma format som de sparades
//   data.json    alla uppgifter i ett format som andra program kan läsa
// Bara enkel html utan skript, så att filen går att öppna även om många år.

// Större än så bakas inte ljud och bilder in, då blir sidan för tung för en telefon. Den pekar på mapparna i stället.
const INLINE_MAX = 40e6;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
const enc = new TextEncoder();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pause = () => new Promise((ok) => setTimeout(ok));

// Namn som fungerar i Windows, Mac, Android och iPhone.
export const fileName = (s, fallback) => String(s || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 50).trim() || fallback;

function decode(data) {
  const m = /^data:((?:image|audio)\/[\w.+-]+)(?:;[\w=.,-]+)*;base64,/.exec(data);
  if (!m) return null;
  try {
    const bin = atob(data.slice(m[0].length)), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { type: m[1], ext: EXT[m[1]] || m[1].split('/')[1].replace(/[^a-z0-9]/g, ''), bytes, src: `data:${m[1]};base64,${data.slice(m[0].length)}` };
  } catch { return null; }
}

// ---------- Zip utan komprimering (ljud och bilder är redan komprimerade) ----------

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
// files: [{ name, chunks: [Uint8Array] }]
export async function makeZip(files, date = new Date()) {
  const out = [], dir = [];
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  let at = 0;
  for (const { name, chunks } of files) {
    let crc = -1, size = 0;
    for (const c of chunks) { size += c.length; for (let i = 0; i < c.length; i++) crc = CRC[(crc ^ c[i]) & 255] ^ (crc >>> 8); await pause(); }
    const path = enc.encode(name);
    const common = [20, 0x800, 0, time, day]; // 0x800 = namnen är UTF-8
    const head = new DataView(new ArrayBuffer(30)), cen = new DataView(new ArrayBuffer(46));
    const fill = (v, o) => { common.forEach((n, i) => v.setUint16(o + i * 2, n, true)); v.setUint32(o + 10, (crc ^ -1) >>> 0, true); v.setUint32(o + 14, size, true); v.setUint32(o + 18, size, true); v.setUint16(o + 22, path.length, true); };
    head.setUint32(0, 0x04034b50, true); fill(head, 4);
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); fill(cen, 6); cen.setUint32(42, at, true);
    out.push(head, path, ...chunks); dir.push(cen, path);
    at += 30 + path.length + size;
  }
  const end = new DataView(new ArrayBuffer(22)), len = dir.reduce((a, b) => a + b.byteLength, 0);
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, len, true); end.setUint32(16, at, true);
  return new Blob([...out, ...dir, end], { type: 'application/zip' });
}

// ---------- Innehållet ----------

const CSS = `body{margin:0;background:#f6f1e7;color:#22313a;font:19px/1.6 Georgia,serif}main{max-width:720px;margin:0 auto;padding:32px 20px 60px}
h1{font-size:38px;line-height:1.15;margin:0 0 10px}h2{font-size:27px;line-height:1.25;margin:0 0 12px}.p{white-space:pre-line;overflow-wrap:anywhere}
section{border-top:1px solid #d5cbb8;margin-top:36px;padding-top:32px}img{display:block;max-width:100%;border-radius:12px;margin:0 0 16px}audio{display:block;width:100%;margin:16px 0}
.m{color:#5d6a70;font:15px/1.5 system-ui,sans-serif}.q{background:#fff;border-radius:12px;padding:16px 18px;margin-top:16px}a{color:#0f5c6e}
@media print{body{background:#fff}audio{display:none}section{break-inside:avoid-page}}`;

const answerOf = (c) => (c.type === 'quiz' ? c.options?.[c.correct] : c.type === 'order' ? c.options?.filter((o) => o?.trim()).join(' → ') : c.answer) || '';
const placeOf = (s) => (!s.free && Number.isFinite(s.lat) && Number.isFinite(s.lon) ? `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}` : '');

// Hämtar allt som hör till turen. missing: namnen på det som skulle finnas men inte gick att hämta.
export async function collect(tour, getMedia, tr) {
  const media = {}, missing = [];
  for (const [i, s] of tour.steps.entries()) for (const kind of ['img', 'aud']) {
    if (!s[kind]) continue;
    const v = await getMedia(s.id, kind), d = v && decode(v);
    if (d) media[`${s.id}_${kind}`] = d;
    else missing.push(`${i + 1}. ${s.name ? `${s.name}: ` : ''}${tr(kind === 'img' ? 'Bild' : 'Inspelning')}`);
  }
  return { media, missing };
}

// tr = översätter appens egna ord, lang = språket de visas på. Skaparens texter lämnas orörda.
export async function buildZip(tour, { media, missing }, { author, tr, lang, rtl, now = new Date() }) {
  const inline = Object.values(media).reduce((a, m) => a + m.src.length, 0) < INLINE_MAX;
  const date = (d) => new Date(d).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  const title = tour.title.trim() || tr('Min berättelse');
  const facts = [author && [tr('Berättad av'), author], [tour.city, tour.country].some(Boolean) && [tr('Plats'), [tour.city, tour.country].filter(Boolean).join(', ')],
    [tr('Senast ändrad'), date(tour.updatedAt || now)], [tr('Nedladdad'), date(now)]].filter(Boolean);
  const about = [tr('Den här kopian är din egen och fungerar utan appen och utan internet. Storiway sparar den inte åt dig. Förvara den på minst två ställen och flytta med den när du byter dator eller telefon.'),
    tr('I mapparna audio och images ligger inspelningarna och bilderna var för sig.')];
  const files = [], html = [], txt = [title, '', ...facts.map(([k, v]) => `${k}: ${v}`)];
  const add = (s) => html.push(enc.encode(s));
  add(`<!DOCTYPE html>
<html lang="${esc(lang)}"${rtl ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>
<h1 dir="auto">${esc(title)}</h1>
<p class="m">${facts.map(([k, v]) => `${esc(k)}: <bdi>${esc(v)}</bdi>`).join('<br>')}</p>
<p class="p" dir="auto">${esc(tour.desc)}</p>
`);
  if (tour.desc) txt.push('', tour.desc);
  const steps = [];
  for (const [i, s] of tour.steps.entries()) {
    const nr = String(i + 1).padStart(2, '0'), base = `${nr} ${fileName(s.name, '')}`.trim();
    const put = (kind, dir) => {
      const m = media[`${s.id}_${kind}`];
      if (!m) return null;
      const name = `${dir}/${base}.${m.ext}`;
      files.push({ name, chunks: [m.bytes] });
      return { name, src: inline ? m.src : name.split('/').map(encodeURIComponent).join('/') };
    };
    const img = put('img', 'images'), aud = put('aud', 'audio'), pos = placeOf(s), c = s.ch, ans = c ? answerOf(c) : '';
    const clues = [...(s.ar?.items || []).map((a) => a?.text), ...(tour.roles || []).map((r) => s.clues?.[r.id]?.trim() && `${r.name}: ${s.clues[r.id].trim()}`)].filter(Boolean);
    add(`<section><h2 dir="auto">${i + 1}. ${esc(s.name)}</h2>\n`);
    if (img) add(`<img alt="" src="${img.src}">\n`);
    if (aud) add(`<audio controls preload="metadata" src="${aud.src}"></audio>\n`);
    if (s.story) add(`<p class="p" dir="auto">${esc(s.story)}</p>\n`);
    if (clues.length) add(`<ul>${clues.map((a) => `<li dir="auto">${esc(a)}</li>`).join('')}</ul>\n`);
    if (c) add(`<div class="q"><p class="p" dir="auto"><b>${esc(c.q)}</b></p>${c.type === 'quiz' ? `<ul>${(c.options || []).filter((o) => o?.trim()).map((o) => `<li dir="auto">${esc(o)}</li>`).join('')}</ul>` : ''}${ans ? `<details><summary>${esc(tr('Visa svaret'))}</summary><p dir="auto">${esc(ans)}</p></details>` : ''}</div>\n`);
    if (pos) add(`<p class="m">${esc(tr('Plats'))}: <a href="https://www.openstreetmap.org/?mlat=${s.lat}&amp;mlon=${s.lon}#map=17/${s.lat}/${s.lon}" rel="noopener"><bdi>${pos}</bdi></a></p>\n`);
    add('</section>\n');
    txt.push('', '', `${i + 1}. ${s.name}`, ...(pos ? [`${tr('Plats')}: ${pos}`] : []), ...(img ? [`${tr('Bild')}: ${img.name}`] : []), ...(aud ? [`${tr('Inspelning')}: ${aud.name}`] : []),
      ...(s.story ? ['', s.story] : []), ...clues.map((a) => `- ${a}`), ...(c ? ['', c.q, ...(c.type === 'quiz' ? (c.options || []).filter((o) => o?.trim()).map((o) => `- ${o}`) : []), ...(ans ? [`${tr('Rätt svar:')} ${ans}`] : [])] : []));
    steps.push({ name: s.name, story: s.story, ...(pos ? { lat: s.lat, lon: s.lon } : {}), image: img?.name || null, audio: aud?.name || null, challenge: c || null, ...(clues.length ? { clues } : {}) });
    await pause();
  }
  const gone = missing.length ? [tr('Det här saknas i kopian:'), ...missing.map((m) => `- ${m}`)] : [];
  add(`<section class="m">${about.map((a) => `<p>${esc(a)}</p>`).join('')}${gone.length ? `<p class="p">${esc(gone.join('\n'))}</p>` : ''}</section>\n</main></body></html>\n`);
  txt.push('', '', '---', ...about, ...gone);
  const data = { format: 'storiway-export', version: 1, exportedAt: now.toISOString(), title: tour.title, description: tour.desc, author, language: tour.lang, types: tour.types, themes: tour.themes || [], roles: tour.roles || [], city: tour.city || '', country: tour.country || '', updatedAt: new Date(tour.updatedAt || now).toISOString(), missing, chapters: steps };
  const folder = fileName(title, 'Storiway');
  const all = [{ name: 'START.html', chunks: html }, { name: 'text.txt', chunks: [enc.encode(`\ufeff${txt.join('\r\n').replace(/\r?\n/g, '\r\n')}\r\n`)] }, { name: 'data.json', chunks: [enc.encode(JSON.stringify(data, null, 2))] }, ...files];
  return new File([await makeZip(all.map((f) => ({ ...f, name: `${folder}/${f.name}` })), now)], `${folder}.zip`, { type: 'application/zip' });
}

// iPhone sparar säkrast via delningsrutan (Spara i Filer). Övriga får en vanlig nedladdning.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const needsTap = IOS;
export async function saveFile(file) {
  if (IOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
