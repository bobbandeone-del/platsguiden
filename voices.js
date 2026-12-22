// Jämför röster: Google (molnet, kräver nyckel), telefonens röst, Piper och Supertonic 3 (gratis, körs i telefonen).
const $ = (s) => document.querySelector(s);
const text = () => $('#text').value.trim();
const setStatus = (id, t, err = false) => { const el = $(`#st-${id}`); el.textContent = t; el.classList.toggle('err', err); };
let player = null;
function play(url) {
  player?.pause();
  player = new Audio(url);
  return player.play();
}

// ---------- Google ----------
async function google() {
  const key = localStorage.getItem('google-key');
  if (!key) throw new Error('Ingen Google-nyckel i appen. Lägg in den under ⚙, eller hoppa över den här rösten.');
  const voice = localStorage.getItem('google-voice') || '';
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { text: text() }, voice: voice ? { languageCode: voice.slice(0, 5), name: voice } : { languageCode: 'sv-SE' }, audioConfig: { audioEncoding: 'MP3' } }),
  });
  if (!r.ok) throw new Error(r.status === 403 ? 'Nyckeln godtogs inte.' : `Fel ${r.status} från Google.`);
  const { audioContent } = await r.json();
  const bytes = Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
  await play(URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })));
  return voice ? `Spelar ${voice}.` : 'Spelar.';
}

// ---------- Telefonens röst ----------
function deviceVoices() {
  const vs = (speechSynthesis?.getVoices() || []).filter((v) => /^sv/i.test(v.lang));
  $('#device-voice').innerHTML = vs.length ? vs.map((v, i) => `<option value="${i}">${v.name.replace(/[<>&"]/g, '')}</option>`).join('') : '<option value="">Standard</option>';
  return vs;
}
if ('speechSynthesis' in window) { deviceVoices(); speechSynthesis.onvoiceschanged = deviceVoices; }
async function device() {
  if (!('speechSynthesis' in window)) throw new Error('Telefonen har ingen inbyggd röst för webben.');
  player?.pause();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text());
  u.lang = 'sv-SE';
  const v = deviceVoices()[Number($('#device-voice').value)];
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return v ? `Spelar ${v.name}.` : 'Spelar.';
}

// ---------- Piper ----------
let piperLib = null;
async function piper() {
  const t0 = performance.now();
  setStatus('piper', 'Hämtar talmotorn…');
  piperLib ||= await import('https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/+esm');
  const voiceId = 'sv_SE-nst-medium';
  const stored = await piperLib.stored().catch(() => []);
  if (!stored.includes(voiceId)) {
    await piperLib.download(voiceId, (p) => { if (p?.total) setStatus('piper', `Laddar ner rösten… ${Math.round((p.loaded / p.total) * 100)} %`); });
  }
  setStatus('piper', 'Skapar ljudet…');
  const t1 = performance.now();
  const wav = await piperLib.predict({ text: text(), voiceId });
  await play(URL.createObjectURL(wav));
  return `Spelar. Ljudet tog ${((performance.now() - t1) / 1000).toFixed(1)} s att skapa${stored.includes(voiceId) ? '' : ` (med nedladdning ${((performance.now() - t0) / 1000).toFixed(0)} s)`}.`;
}

// ---------- Supertonic 3 ----------
const ST_BASE = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/main';
let st = null;
async function supertonic() {
  const helper = await import('./vendor/supertonic/helper.js');
  if (!st) {
    setStatus('supertonic', 'Laddar ner modellen (cirka 400 MB)…');
    const progress = (name, i, n) => setStatus('supertonic', `Laddar del ${i} av ${n}…`);
    let res;
    try { res = await helper.loadTextToSpeech(`${ST_BASE}/onnx`, { executionProviders: ['webgpu'] }, progress); }
    catch { res = await helper.loadTextToSpeech(`${ST_BASE}/onnx`, { executionProviders: ['wasm'] }, progress); }
    st = res.textToSpeech;
  }
  const voice = $('#st-voice').value;
  const style = await helper.loadVoiceStyle([`${ST_BASE}/voice_styles/${voice}.json`]);
  setStatus('supertonic', 'Skapar ljudet…');
  const t1 = performance.now();
  const { wav, duration } = await st.call(text(), 'sv', style, 8, 1.05, 0.3, (s, n) => setStatus('supertonic', `Skapar ljudet… ${s}/${n}`));
  const out = wav.slice(0, Math.floor(st.sampleRate * duration[0]));
  await play(URL.createObjectURL(new Blob([helper.writeWavFile(out, st.sampleRate)], { type: 'audio/wav' })));
  return `Spelar. Ljudet tog ${((performance.now() - t1) / 1000).toFixed(1)} s att skapa.`;
}

const ENGINES = { google, device, piper, supertonic };
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-play]');
  if (!b) return;
  const id = b.dataset.play;
  if (!text()) return setStatus(id, 'Skriv en text först.', true);
  b.disabled = true;
  try { setStatus(id, await ENGINES[id]()); }
  catch (err) { setStatus(id, err?.message || 'Det gick inte.', true); console.error(err); }
  finally { b.disabled = false; }
});

// ---------- Betyg ----------
const GRADES = [['1', 'Dålig'], ['2', 'Okej'], ['3', 'Bra'], ['4', 'Mycket bra']];
const NAMES = { google: 'Google', device: 'Telefonens röst', piper: 'Piper', supertonic: 'Supertonic 3' };
const votes = JSON.parse(localStorage.getItem('voice-votes') || '{}');
function drawVotes() {
  document.querySelectorAll('.card[data-engine]').forEach((c) => {
    const id = c.dataset.engine;
    let v = c.querySelector('.vote');
    if (!v) { v = document.createElement('div'); v.className = 'vote'; c.appendChild(v); }
    v.innerHTML = GRADES.map(([n, l]) => `<button class="ghost ${votes[id] === n ? 'on' : ''}" data-vote="${id}" data-n="${n}">${l}</button>`).join('');
  });
  const done = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  $('#result').textContent = done.length ? done.map(([id, n]) => `${NAMES[id]}: ${GRADES[n - 1][1].toLowerCase()}`).join(' · ') : 'Inga betyg ännu.';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vote]');
  if (!b) return;
  votes[b.dataset.vote] = b.dataset.n;
  localStorage.setItem('voice-votes', JSON.stringify(votes));
  drawVotes();
});
drawVotes();
