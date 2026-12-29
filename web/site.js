import { T, lang, num, example, prices } from './lang.js';
import { START, split, even } from './priser.js';
import { CONFIG } from './config.js';

const $ = (s) => document.querySelector(s);

// Räkneexemplet. Reglaget går mellan prisnivåerna i priser.js.
const priceEl = $('#price');
// Summan rullar fram till det nya beloppet.
let shown = 0, roll;
function rollTo(sum) {
  const from = shown, t0 = performance.now(), out = $('#total'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cancelAnimationFrame(roll);
  const f = (t) => { const k = still ? 1 : Math.max(0, Math.min(1, (t - t0) / 450)); shown = sum - (sum - from) * (1 - k) ** 3; out.textContent = example(Math.round(shown)); if (k < 1) roll = requestAnimationFrame(f); };
  f(t0);
}
function calc() {
  const price = prices[priceEl.value], sold = Number($('#sold').value), s = split(price, lang);
  const d = prices[0] < 20 ? 2 : 0; // små belopp behöver decimaler
  const you = Number(s.you.toFixed(d)), vat = Number(s.vat.toFixed(d)), fee = Number(s.fee.toFixed(d)), us = price - you - vat - fee; // delarna går alltid ihop
  priceEl.setAttribute('aria-valuetext', $('#priceOut').textContent = example(price));
  $('#soldOut').textContent = num(sold);
  rollTo(even(s.you * sold));
  $('#p1').textContent = example(you, d);
  $('#p2').textContent = example(us, d);
  $('#p3').textContent = example(vat, d);
  $('#p4').textContent = example(fee, d);
}
if (priceEl) {
  Object.assign(priceEl, { min: 0, max: prices.length - 1, step: 1, value: START });
  priceEl.addEventListener('input', calc);
  $('#sold').addEventListener('input', calc);
  calc();
}

// Anmälningar och förfrågningar hamnar bland rapporterna som granskaren läser i appen (reports i firestore.rules).
function sendForm(form, what, text, ok) {
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button'), msg = form.querySelector('.msg'), v = Object.fromEntries(new FormData(form));
    const s = (x, n) => ({ stringValue: String(x).trim().slice(0, n) }), n = (x) => ({ integerValue: String(x) });
    btn.disabled = true; msg.hidden = true;
    try {
      const r = await fetch(`https://firestore.googleapis.com/v1/projects/${CONFIG.projectId}/databases/(default)/documents/reports?key=${CONFIG.apiKey}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ fields: {
          text: s(text(v), 2000), what: s(what, 200), place: s('', 1), view: s('hemsida', 30),
          lat: n(0), lon: n(0), by: s('', 1), byName: s(v.name, 60), at: n(Date.now()), status: s('new', 9), app: s('webb', 20),
        } }),
      });
      if (!r.ok) throw new Error(r.status);
      form.reset();
      msg.className = 'msg'; msg.textContent = T(ok);
    } catch {
      msg.className = 'msg err'; msg.textContent = T('joinErr');
    }
    msg.hidden = false; btn.disabled = false;
  });
}
sendForm($('#join'), 'Intresse: partnerprogram', (v) => `${v.name}\n${v.email}\n\n${v.where}`, 'joinOk');
sendForm($('#ask'), 'Förfrågan: företag', (v) => `${v.what}\n${v.org}\n${v.name}\n${v.email}\n\n${v.text}`, 'bOk');
