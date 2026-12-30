// Presenter, ångerrätt och bekräftelser för köpta turer. Vyerna visas av tours.js; reglerna finns i firebase/functions/sales.js.
//   ?present=<kod>   öppnar en present: givaren ser presentkortet, alla andra kan lösa in den

import { saveFile } from './tour-export.js?v=3';
import { priceOf, currency, cash } from './priser.js?v=1';
import { landField, landStop, termsLine, buyInfo } from './kop.js?v=1';

let c = null; // { T, x, store, esc, kr, user, salesOn, back, go, draw, run, openTour } från tours.js
export function initGifts(ctx) { c = ctx; }

export const REGRET_MS = 19 * 86400000; // 14 dagar plus helger, samma som REGRET_DAYS på servern
const LOOK = /^[a-f0-9]{24}$/;
const link = (code) => `${location.origin}${location.pathname}?present=${code}`;
const productPage = (id) => `${location.origin}${location.pathname}?sallskap=${id}`; // sällskapsspelen (games.js) har egna sidor
const day = (ms) => new Date(ms).toLocaleDateString(c.x.state.lang, { day: 'numeric', month: 'long', year: 'numeric' });
const time = (ms) => new Date(ms).toLocaleString(c.x.state.lang, { dateStyle: 'long', timeStyle: 'short' });
const mineGift = (g) => !!c.user() && g.buyer === c.user().uid;

// ---------- Ge bort ----------

export function giftOffer(t) {
  const { T, esc, user, salesOn } = c;
  if (!(t.src === 'market' && t.status === 'live' && t.price > 0) || t.inspect || !salesOn() || t.owner === user()?.uid) return '';
  if (T.giving !== t.id) return '<div class="card"><h2>🎁 Ge bort som present</h2><p class="meta">Du får ett presentkort att skicka eller skriva ut, med din egen hälsning.</p><button type="button" class="link" data-tur="give">Köp som present</button></div>';
  return `<div class="card"><h2>🎁 Ge bort som present</h2>${user() ? `<form data-turform="gift" class="own-form">
      <label>Till<input class="tur-in" name="to" maxlength="60" autocomplete="off"></label>
      <label>Från<input class="tur-in" name="from" maxlength="60" value="${esc(c.store.publicName())}"></label>
      <label>Hälsning<textarea class="tur-in" name="note" rows="3" maxlength="300"></textarea></label>
      <label class="tur-check"><input type="checkbox" name="ok"><span>Jag godkänner att ångerrätten upphör när mottagaren öppnar turen.</span></label>
      ${landField(T.sales)}<button class="primary">Köp och betala ${priceOf(t.price)}</button></form>
      <p class="meta"><span>Priset är med moms. Du betalar på Stripes säkra sida.</span> <span>Du kan ångra köpet i 14 dagar så länge mottagaren inte har öppnat turen.</span></p>${termsLine}
      ${T.sales.company ? `<p class="meta"><span>Säljare:</span> <span class="no-i18n">${esc(T.sales.company)}</span></p>` : ''}`
    : '<p>Logga in för att köpa en present.</p><button type="button" class="primary" data-acct="open">Logga in</button>'}</div>`;
}

// ---------- Presentkortet ----------

export async function openGift(code, paying = false) {
  const { T, go, draw, store } = c;
  T.gift = { code, loading: true };
  go('gift');
  // Stripe meddelar servern några sekunder efter betalningen.
  for (const s of paying ? [0, 2, 2, 3, 4, 6, 8, 12, 20] : [0]) {
    if (s) await new Promise((r) => setTimeout(r, s * 1000));
    if (T.gift?.code !== code) return;
    let g = null, error = false;
    try { g = await store.getGift(code); } catch { error = true; }
    if (T.gift?.code !== code) return;
    const waiting = paying && (!g || g.status === 'pending');
    T.gift = { code, data: g, error: error && !paying, waiting, loading: false };
    if (T.screen === 'gift') draw();
    if (!waiting) break;
  }
  const g = T.gift;
  if (g.data && mineGift(g.data)) drawQr();
}
const card = (g, code) => `<div class="tur-gift-card"><p class="tur-gift-bow" aria-hidden="true">🎁</p><p class="tur-gift-brand no-i18n">Storiway</p>
    ${g.to ? `<p class="meta"><span>Till</span> <b class="no-i18n">${c.esc(g.to)}</b></p>` : ''}<h1 class="no-i18n">${c.esc(g.title)}</h1>
    ${g.note ? `<p class="no-i18n tur-pre">${c.esc(g.note)}</p>` : ''}${g.from ? `<p class="meta"><span>Från</span> <b class="no-i18n">${c.esc(g.from)}</b></p>` : ''}
    ${code ? `<canvas id="tur-qr" class="tur-gift-qr" role="img" aria-label="QR-kod"></canvas><p class="meta">Skanna koden med mobilen eller öppna länken för att lösa in presenten.</p><p class="tur-gift-link no-i18n">${c.esc(link(code))}</p>` : ''}</div>`;
export function viewGift() {
  const { T, back, user } = c, s = T.gift, g = s?.data;
  const h = back('list');
  if (!s || s.loading) return `${h}<div class="card"><div class="skeleton"></div></div>`;
  if (s.waiting) return `${h}<div class="card"><h2>Betalningen behandlas</h2><p class="meta">Presentkortet visas här om en liten stund.</p><button type="button" class="link" data-tur="gift-open" data-id="${s.code}">Uppdatera</button></div>`;
  if (s.error) return `${h}<div class="card"><p>Kunde inte hämta presenten. Kontrollera nätet.</p><button type="button" class="link" data-tur="gift-open" data-id="${s.code}">Försök igen</button></div>`;
  if (!g || !['ready', 'redeemed'].includes(g.status)) return `${h}<div class="card"><h2>Presenten går inte att använda</h2><p class="meta">Länken kan vara fel, eller så har köpet ångrats.</p></div>`;
  if (mineGift(g)) {
    const open = g.status === 'ready';
    return `${h}<div class="card">${card(g, open ? s.code : '')}</div><div class="card"><h2>${open ? 'Presenten är klar att ge bort' : 'Presenten är inlöst'}</h2>
      ${open ? '<p class="meta">Bara den som har länken eller koden kan lösa in presenten, och den fungerar en gång.</p><button type="button" class="primary" data-tur="gift-share">Skicka presenten</button><button type="button" class="link" data-tur="gift-print">Skriv ut presentkortet</button>' : `<p class="meta">${g.startedAt ? 'Mottagaren har öppnat presenten.' : 'Mottagaren har inte öppnat presenten än.'}</p>`}
      ${canRegret(g) ? regretBox({ title: g.title, at: g.at, gift: s.code }) : ''}</div>`;
  }
  return `${h}<div class="card">${card(g, '')}</div><div class="card">${g.status === 'redeemed' ? '<h2>Presenten är inlöst</h2><p class="meta">Har du löst in den finns den under Mina turer.</p><button type="button" class="link" data-tur="mina">Mina turer</button>'
    : user() ? '<h2>Du har fått en present!</h2><p class="meta">Presenten sparas i ditt konto, och du öppnar den när det passar dig.</p><button type="button" class="primary" data-tur="gift-redeem">Lös in presenten</button>'
      : '<h2>Du har fått en present!</h2><p class="meta">Logga in eller skapa ett gratis konto, så sparas presenten där.</p><button type="button" class="primary" data-acct="open">Logga in</button>'}</div>`;
}
async function drawQr() {
  const el = document.querySelector('#tur-qr');
  if (!el || el.dataset.done) return;
  el.dataset.done = '1';
  try { const { generate } = await import('./vendor/lean-qr/lean-qr.js'); generate(link(c.T.gift.code)).toCanvas(el); } catch { el.hidden = true; }
}
export function afterRender() { if (c?.T.screen === 'gift') drawQr(); }

// ---------- Ånger ----------

export const canRegret = (b) => !b.startedAt && !b.started && Date.now() - b.at < REGRET_MS;
// Lagen kräver en tydlig ångerfunktion i två steg: välja att ångra, och sedan bekräfta med köpets uppgifter framför sig.
export function regretBox(b) {
  const { T, esc, user } = c, key = b.gift || b.tour;
  if (T.regretting !== key) return `<button type="button" class="link" data-tur="regret-ask" data-id="${esc(key)}">Ångra köpet här</button>`;
  return `<div class="tur-regret"><h3>Ångra köpet</h3><p><b class="no-i18n">${esc(b.title)}</b><br><span class="meta"><span>Köpt</span> <span class="no-i18n">${esc(day(b.at))}</span></span><br><span class="meta"><span>Konto:</span> <span class="no-i18n">${esc([user().name, user().email].filter((v, i, a) => v && a.indexOf(v) === i).join(', '))}</span></span></p>
    <p class="meta">Du får tillbaka hela beloppet till kortet du betalade med. Du behöver inte ange något skäl.</p>
    ${b.gift ? '<p class="meta">Mottagaren kan då inte längre använda presenten.</p>' : ''}
    <button type="button" class="primary" data-tur="regret" ${b.gift ? `data-gift="${esc(b.gift)}"` : ''}>Bekräfta att du ångrar köpet</button><button type="button" class="link" data-tur="regret-stop">Avbryt</button></div>`;
}

// ---------- Bekräftelser ----------

const lines = (r) => [
  ...(r.kind === 'regret' ? ['Du har ångrat köpet.', 'Hela beloppet betalas tillbaka till kortet du betalade med.'] : ['Du har öppnat det du köpte.', 'Du godkände att innehållet levererades direkt och att ångerrätten därmed upphörde.', 'Är det något fel på innehållet kan du klaga även efter att du har öppnat det.']),
];
const rows = (r) => [['Köp', r.title], ['Belopp', r.charged ? cash(r.charged.amount / 100, r.charged.currency.toUpperCase()) : c.kr(r.total)], ['Köpt', time(r.boughtAt)], [r.kind === 'regret' ? 'Ångrat' : 'Öppnad', time(r.at)], ['Köpnummer', r.sale], ...(c.T.sales?.company ? [['Säljare', c.T.sales.company]] : [])];
export function viewReceipt() {
  const { T, esc, back } = c, r = T.receipt;
  if (!r) return back('list');
  return `${back('list')}<div class="card"><h2>Bekräftelse</h2>${lines(r).map((l) => `<p>${l}</p>`).join('')}
    <table class="tur-table">${rows(r).map(([k, v]) => `<tr><td>${k}</td><td class="no-i18n">${esc(v)}</td></tr>`).join('')}</table>
    <button type="button" class="primary" data-tur="receipt-save">Ladda ner bekräftelsen</button><p class="meta">Bekräftelsen finns också kvar under Mina turer.</p></div>`;
}
const receiptFile = (r) => { const t = c.x.tr; return new File(['\ufeff', ['Storiway', t('Bekräftelse'), '', ...lines(r).map((l) => t(l)), '', ...rows(r).map(([k, v]) => `${t(k)}: ${v}`)].join('\r\n')], `storiway-${r.kind === 'regret' ? 'anger' : 'oppnad'}-${new Date(r.at).toISOString().slice(0, 10)}.txt`, { type: 'text/plain' }); };

// Under Mina turer
export function boughtCards() {
  const { T, esc } = c;
  const row = (icon, title, sub, attrs) => `<button type="button" class="tur-card" ${attrs}><span class="tur-ph" aria-hidden="true">${icon}</span><span class="tur-txt"><b class="no-i18n">${esc(title)}</b><span class="meta">${sub}</span></span></button>`;
  let h = '';
  if (T.bought?.length) h += `<div class="card"><h2>Köpta turer</h2>${T.bought.map((b) => row(b.gift ? '🎁' : '🎟️', b.title, b.started ? 'Öppnad' : 'Inte öppnad än', `data-tur="${b.product ? 'product' : 'open'}" data-id="${esc(b.tour)}"`)).join('')}</div>`;
  const gifts = (T.gifts || []).filter((g) => g.status !== 'pending');
  if (gifts.length) h += `<div class="card"><h2>Presenter du har köpt</h2>${gifts.map((g) => row('🎁', g.to ? `${g.title} → ${g.to}` : g.title, { ready: 'Inte inlöst än', redeemed: 'Inlöst', refunded: 'Ångrat' }[g.status], `data-tur="gift-open" data-id="${esc(g.id)}" ${g.status === 'refunded' ? 'disabled' : ''}`)).join('')}</div>`;
  if (T.receipts?.length) h += `<div class="card"><h2>Bekräftelser</h2>${T.receipts.map((r, i) => row('🧾', r.title, r.kind === 'regret' ? 'Ångrat köp' : 'Öppnad', `data-tur="receipt" data-i="${i}"`)).join('')}</div>`;
  return h;
}

// ---------- Tryck ----------

export const giftActions = {
  product: (b) => { location.href = productPage(b.dataset.id); },
  give: () => { c.T.giving = c.T.open.id; c.draw(); },
  'gift-open': (b) => openGift(b.dataset.id),
  'gift-share': async () => {
    const { code, data } = c.T.gift, url = link(code);
    if (navigator.share) { try { await navigator.share({ title: data.title, text: c.x.tr('Du har fått en present!'), url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); c.x.toast('Länken är kopierad.'); } catch { window.prompt(c.x.tr('Kopiera länken och skicka den:'), url); }
  },
  'gift-print': () => window.print(),
  'gift-redeem': (b) => c.run(b, async () => { const { tour, product } = await c.store.redeemGift(c.T.gift.code); c.T.mineAt = 0; if (product) { location.href = productPage(tour); return; } c.x.toast('Presenten är inlöst.'); await c.openTour(tour); }),
  'regret-ask': (b) => { c.T.regretting = b.dataset.id; c.draw(); },
  'regret-stop': () => { c.T.regretting = ''; c.draw(); },
  regret: (b) => c.run(b, async () => {
    const { T } = c, gift = b.dataset.gift;
    const { receipt } = await c.store.regretTour(gift ? { gift } : { tour: T.open.id });
    T.regretting = ''; T.bought = null; T.mineAt = 0;
    c.go('receipt', { receipt });
  }),
  receipt: (b) => c.go('receipt', { receipt: c.T.receipts[Number(b.dataset.i)] }),
  'receipt-save': (b) => c.run(b, () => saveFile(receiptFile(c.T.receipt))),
};
export const giftForms = {
  gift: (f) => {
    if (!f.ok.checked) return c.x.toast('Kryssa i rutan först.');
    const stop = landStop(c.T.sales);
    if (stop) return c.x.toast(stop);
    return c.run(f.querySelector('.primary'), async () => { location.href = (await c.store.giveTour(c.T.open.id, { to: f.to.value, from: f.from.value, note: f.note.value, consent: true }, currency(), buyInfo(c.T.sales))).url; });
  },
};
export function giftFromLink(q) {
  const code = q.get('present');
  if (!LOOK.test(code || '')) return false;
  openGift(code, q.get('kop') === 'klar');
  return true;
}
