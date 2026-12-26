import { L, lang } from './lang.js';
import { CONFIG } from './config.js';

const $ = (s) => document.querySelector(s);
document.title = L('Storiway: gör din stad till en upplevelse', 'Storiway: turn your city into an experience');
if (lang === 'en') { $('#shot').src = 'img/app-en.webp'; $('#shot').alt = 'The Storiway app showing that you are at Stortorget in Stockholm'; }

// Räkneexemplet. Samma uppdelning som split() i firebase/functions/sales.js.
const kr = (n, d = 0) => new Intl.NumberFormat(L('sv-SE', 'en-GB'), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const money = (n, d) => L(`${kr(n, d)}\u00a0kr`, `SEK\u00a0${kr(n, d)}`);
const VAT = 0.25, SHARE = 0.7;
function calc() {
  const price = Number($('#price').value), sold = Number($('#sold').value);
  const net = price / (1 + VAT), you = Math.round(net * SHARE * 100) / 100;
  $('#priceOut').textContent = money(price);
  $('#soldOut').textContent = sold;
  $('#total').textContent = money(you * sold);
  $('#p1').textContent = money(you, 2);
  $('#p2').textContent = money(net - you, 2);
  $('#p3').textContent = money(price - net, 2);
}
$('#price').addEventListener('input', calc);
$('#sold').addEventListener('input', calc);
calc();

// Intresseanmälan hamnar bland rapporterna som granskaren läser i appen (reports i firestore.rules).
$('#join').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button'), msg = $('#joinMsg'), v = Object.fromEntries(new FormData(f));
  const s = (x, n) => ({ stringValue: String(x).trim().slice(0, n) }), n = (x) => ({ integerValue: String(x) });
  btn.disabled = true; msg.hidden = true;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${CONFIG.projectId}/databases/(default)/documents/reports?key=${CONFIG.apiKey}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fields: {
        text: s(`${v.name}\n${v.email}\n\n${v.where}`, 2000), what: s('Intresse: partnerprogram', 200), place: s('', 1), view: s('hemsida', 30),
        lat: n(0), lon: n(0), by: s('', 1), byName: s(v.name, 60), at: n(Date.now()), status: s('new', 9), app: s('webb', 20),
      } }),
    });
    if (!r.ok) throw new Error(r.status);
    f.reset();
    msg.className = 'msg'; msg.textContent = L('Tack! Vi hör av oss när villkoren är klara.', 'Thank you! We will get in touch when the terms are ready.');
  } catch {
    msg.className = 'msg err'; msg.textContent = L('Det gick inte att skicka. Kontrollera nätet och försök igen.', 'Could not send. Check your connection and try again.');
  }
  msg.hidden = false; btn.disabled = false;
});
