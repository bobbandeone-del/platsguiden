import { T, num, money } from './lang.js';
import { CONFIG } from './config.js';

const $ = (s) => document.querySelector(s);

// Räkneexemplet. Samma uppdelning som split() i firebase/functions/sales.js.
const VAT = 0.25, SHARE = 0.7;
function calc() {
  const price = Number($('#price').value), sold = Number($('#sold').value);
  const net = price / (1 + VAT), you = Math.round(net * SHARE * 100) / 100;
  $('#priceOut').textContent = money(price);
  $('#soldOut').textContent = num(sold);
  $('#total').textContent = money(you * sold);
  $('#p1').textContent = money(you, 2);
  $('#p2').textContent = money(net - you, 2);
  $('#p3').textContent = money(price - net, 2);
}
if ($('#price')) {
  $('#price').addEventListener('input', calc);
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
