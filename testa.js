// Inbjudan att testa allt gratis: länken ./#testa=kod från ägaren (web/admin-testare.js), eller koden skriven under ⚙.
// Koden löses in på servern (joinTest i firebase/functions) så fort man är inloggad. Den ligger efter # så att den aldrig skickas
// till webbservern, och sparas i telefonen tills den är inlöst, så att inget går förlorat om inloggningen laddar om sidan.
const KEY = 'test-code';
const $ = (s) => document.querySelector(s);
const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
const WHY = {
  code: 'Koden finns inte. Kontrollera att du har skrivit den rätt.',
  closed: 'Inbjudan gäller inte längre. Be om en ny.',
  full: 'Alla platser i inbjudan är tagna. Be om en ny.',
  used: 'Du har redan använt den här koden. Be om en ny.',
  tries: 'Du har skrivit fel kod för många gånger. Försök igen i morgon.',
};
let x = null, fresh = false, busy = false;
const pending = () => clean(localStorage.getItem(KEY));

function show(title, text, button) {
  $('#testa-title').textContent = title;
  $('#testa-body').innerHTML = `<p>${text}</p>${button ? `<button type="button" class="primary" data-sheet-close>${button}</button>` : ''}`;
  if (!$('#testa').open) $('#testa').showModal();
}
// Kostnadsgränsen är nådd (app.js avgör när).
export const testSpent = () => show('Din testbudget är slut', 'Tack för att du testar! Naturlig röst, AI och översättning kostar pengar för oss, så de är nu avstängda för dig.</p><p>Allt annat fungerar som vanligt: upplevelser, resor, spel och berättelser. Det som läses upp direkt i appen läses av telefonens egen röst.', 'Fortsätt');
async function redeem() {
  if (busy) return;
  busy = true; fresh = false;
  show('Öppnar allt för dig…', 'Det tar några sekunder.');
  try {
    await x.cloud.callServer('joinTest', { code: pending() });
    localStorage.removeItem(KEY);
    await x.opened();
    if (x.spent()) testSpent();
    else show('Allt är öppet för dig', 'Du får testa allt i Storiway gratis: naturlig röst, AI och alla betalda upplevelser.</p><p class="meta">Naturlig röst, AI och översättning kostar pengar för oss, så de stängs av när din testbudget är slut. Allt annat fortsätter att fungera.', 'Börja');
  } catch (e) {
    if (WHY[e.reason]) { if (e.reason !== 'tries') localStorage.removeItem(KEY); show('Koden gick inte att använda', WHY[e.reason], 'Stäng'); }
    else show('Det gick inte just nu', 'Kontrollera nätet och öppna länken en gång till, eller skriv koden under ⚙.', 'Stäng');
  }
  busy = false;
}
// Kontot har ändrats eller blivit klart. En ny kod löses in direkt, annars frågar appen efter inloggning en gång.
export function testChanged() {
  const a = x.cloud.account;
  if (!pending()) return;
  if (a.user) { if (a.ready) redeem(); return; }
  if (fresh && x.cloud.savedIn() === 'phone') { fresh = false; x.askLogin('test'); }
}
function take(code) {
  if (!code) return;
  localStorage.setItem(KEY, code); fresh = true;
  testChanged();
}
function fromLink() {
  const m = /^#testa=([A-Za-z0-9-]{4,24})$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  take(clean(m[1]));
}
export const testForm = () => `<details class="howto" id="testa-box"><summary>Har du fått en kod?</summary><form id="testa-form" class="vault-form"><input id="testa-code" type="text" class="no-i18n" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" aria-label="Koden" required value="${pending()}"><button type="submit" class="primary small">Använd koden</button></form></details>`;
// ctx: { cloud, askLogin, spent, opened }. opened hämtar kontots tillgång på nytt och ritar om.
export function initTesta(ctx) {
  x = ctx;
  addEventListener('hashchange', fromLink);
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'testa-form') return;
    e.preventDefault();
    const code = clean($('#testa-code').value);
    $('#settings').close();
    take(code);
  });
  fromLink();
}
