// Spelaren för appens uppläsning och inspelade röster på Android.
// Ljud som är längre än fem sekunder räknar Chrome som en ljudfil: telefonen visar en mediaruta och bilen flyttar ljudet till
// sin musikkanal, där det kan bli svagt eller helt tyst. Korta ljud läggs i stället ovanpå, som en vägvisning.
// Här spelas därför allt som korta ljud: ett tyst klipp på fyra sekunder går runt och håller telefonens ljud åt appen
// medan rösten spelas genom Web Audio. Rösten jämnas också ut, så att alla klipp hörs lika starkt.
// Spelaren har samma knappar och händelser som <audio>, så resten av appen märker ingen skillnad.

const RATE = 24000; // räcker för tal och håller nere minnet för långa inspelningar
const LEVEL = -20; // dB, samma styrka som Googles röst
const LINGER_MS = 1200; // så länge hålls ljudet kvar mellan två klipp

const ANDROID = /Android/.test(navigator.userAgent) && !!window.AudioContext;
export const makePlayer = () => (ANDROID ? new VoicePlayer() : new Audio());

let ctx = null, hold = null, letGo = 0, active = null;

function silence() {
  const n = RATE * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
// Tar telefonens ljud. Måste ske i ett tryck första gången, annars kastas NotAllowedError precis som för <audio>.
async function take() {
  clearTimeout(letGo);
  ctx ||= new AudioContext({ latencyHint: 'playback' });
  if (!hold) {
    hold = new Audio(silence());
    hold.loop = true;
    // Ett samtal eller en annan app tar ljudet: rösten väntar och fortsätter när ljudet kommer tillbaka.
    hold.onpause = () => { if (hold.mine) active?.halt(); };
    hold.onplay = () => { if (hold.mine && active?.halted) active.play().catch(() => {}); };
  }
  const resumed = ctx.state === 'running' ? null : Promise.race([ctx.resume(), new Promise((_, no) => setTimeout(() => no(new DOMException('not allowed', 'NotAllowedError')), 1500))]);
  const held = hold.paused ? hold.play() : null;
  hold.mine = true;
  await resumed; await held;
}
function release(ms) {
  clearTimeout(letGo);
  letGo = setTimeout(() => { if (active) return; hold.mine = false; hold.pause(); ctx.suspend().catch(() => {}); }, ms);
}

// Hur mycket klippet ska höjas eller sänkas. Tystnad räknas inte, och toppen får inte slå i taket.
export function gainFor(buf) {
  const size = Math.round(buf.sampleRate * 0.05);
  let sum = 0, n = 0, peak = 0;
  const d = buf.getChannelData(0);
  for (let i = 0; i + size <= d.length; i += size) {
    let e = 0;
    for (let k = i; k < i + size; k++) { const a = d[k]; e += a * a; if (a > peak) peak = a; else if (-a > peak) peak = -a; }
    e /= size;
    if (e > 1e-4) { sum += e; n++; }
  }
  if (!n) return 1;
  return Math.min(4, Math.max(0.25, 10 ** ((LEVEL - 10 * Math.log10(sum / n)) / 20)), 0.98 / peak);
}

class VoicePlayer extends EventTarget {
  dataset = {}; preload = 'auto';
  paused = true; ended = false; halted = false; error = null;
  onended = null; onerror = null; onloadedmetadata = null;
  #url = ''; #load = null; #buf = null; #gain = 1; #node = null; #at = 0; #from = 0; #tick = 0; #run = 0;

  get src() { return this.#url; }
  set src(url) {
    this.#stop();
    this.#url = url; this.#buf = null; this.#at = 0; this.ended = false; this.error = null; this.paused = true;
    const load = this.#load = (async () => {
      const buf = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch(url)).arrayBuffer());
      if (this.#load !== load) return;
      this.#buf = buf; this.#gain = gainFor(buf);
      this.onloadedmetadata?.();
    })();
    load.catch((e) => { if (this.#load === load) { this.error = e; this.onerror?.(e); } });
  }
  get duration() { return this.#buf ? this.#buf.duration : NaN; }
  get currentTime() { return this.#node ? Math.min(this.duration, this.#at + Math.max(0, ctx.currentTime - this.#from)) : this.#at; }
  set currentTime(t) {
    const going = !!this.#node;
    this.#stop();
    this.#at = Math.max(0, Math.min(t, this.duration || t)); this.ended = false;
    if (going) this.#start();
  }
  async play() {
    const run = ++this.#run;
    this.paused = false; this.halted = false;
    if (active && active !== this) active.pause();
    active = this;
    try {
      await take();
      await this.#load;
    } catch (e) { if (run === this.#run) this.pause(); throw e; }
    if (run !== this.#run || this.paused || !this.#buf) throw new DOMException('avbruten', 'AbortError');
    if (this.ended) { this.#at = 0; this.ended = false; }
    if (!this.#node) this.#start();
  }
  pause() { this.#run++; this.halted = false; this.#rest(); if (active === this) { active = null; release(300); } }
  // Pausad av telefonen, inte av appen.
  halt() { this.#run++; this.#rest(); this.halted = true; }
  #rest() { this.#at = this.currentTime; this.#stop(); this.paused = true; }
  #start() {
    const node = this.#node = ctx.createBufferSource(), vol = ctx.createGain();
    node.buffer = this.#buf; vol.gain.value = this.#gain;
    node.connect(vol).connect(ctx.destination);
    node.onended = () => {
      if (this.#node !== node) return;
      this.#at = this.duration; this.#stop(); this.paused = true; this.ended = true;
      if (active === this) { active = null; release(LINGER_MS); }
      this.onended?.();
    };
    this.#from = ctx.currentTime;
    node.start(0, this.#at);
    this.#tick = setInterval(() => { if (ctx.state === 'running') this.dispatchEvent(new Event('timeupdate')); }, 250);
  }
  #stop() {
    clearInterval(this.#tick);
    const node = this.#node;
    this.#node = null;
    if (node) { node.onended = null; try { node.stop(); } catch { /* redan slut */ } node.disconnect(); }
  }
}
