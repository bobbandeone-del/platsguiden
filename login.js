// Rutan "Logga in" (#login i index.html). Man får prova allt utan konto, men för att spara och skapa behövs ett (Roberts val 30 dec 2026).
// Man loggar in först när man sparar, och det man höll på med görs klart direkt efter inloggningen, så att inget arbete går förlorat.
// Det som redan ligger i telefonen finns kvar även utan konto, och går att öppna, ändra och ta bort.
import { used } from './rakna.js?v=2';
let x = null, why = 'plain', then = null, mail = false, note = '';
const $ = (s) => document.querySelector(s);
const WHY = {
  plain: ['Logga in', 'Kontot är gratis.'],
  test: ['Du får testa allt gratis', 'Logga in, så öppnas naturlig röst, AI och alla betalda upplevelser. Kontot är gratis och du behöver inget kort.'],
  save: ['Logga in för att spara', 'Kontot är gratis, och det du sparar följer med om du byter telefon. Det du nyss gjorde sparas så fort du är inne.'],
  draft: ['Spara det i ditt konto', 'Det du har skapat ligger kvar i den här telefonen. Logga in så sparas det också i ditt konto, som är gratis.'],
  more: ['Logga in för att skapa mer', 'Det du redan har skapat ligger kvar och följer med till kontot. Kontot är gratis.'],
};

// Kör fn direkt om man har ett konto, annars efter inloggningen. Utan nät går det inte att logga in, och då sparas det i telefonen så länge.
export function gate(reason, go) {
  const fn = () => { if (reason === 'save') used('f.sparat'); return go(); };
  if (x.cloud.savedIn() !== 'phone' || navigator.onLine === false) return fn();
  return askLogin(reason, fn);
}
export function askLogin(reason = 'plain', fn = null) {
  used('f.inlogg');
  why = reason; then = fn; mail = false; note = '';
  x.cloud.account.error = '';
  draw();
  if (!$('#login').open) $('#login').showModal();
}
function draw() {
  const [title, text] = WHY[why], err = x.cloud.account.error || note;
  $('#login-title').textContent = title;
  const old = { mail: $('#login-email')?.value || '', pass: $('#login-pass')?.value || '' };
  $('#login-body').innerHTML = `<p>${text}</p>${err ? `<p class="meta err" role="alert">${x.esc(err)}</p>` : ''}
    <button type="button" class="primary" data-login="google">Logga in med Google</button>
    ${mail ? `<form id="login-form" class="login-form" autocomplete="on">
      <input id="login-email" type="email" autocomplete="username" placeholder="E-post" aria-label="E-post" required value="${x.esc(old.mail)}">
      <input id="login-pass" type="password" autocomplete="current-password" placeholder="Lösenord (minst 6 tecken)" aria-label="Lösenord" required minlength="6" value="${x.esc(old.pass)}">
      <div class="trip-buttons"><button type="submit" class="primary small">Logga in</button><button type="button" class="link inline" data-login="new">Skapa konto</button></div>
      <button type="button" class="link inline" data-login="reset">Glömt lösenordet?</button></form>`
    : ''}
    <div class="login-row">${mail ? '' : '<button type="button" class="link inline" data-login="mail">Använd e-post i stället</button>'}<button type="button" class="link inline" data-sheet-close>Inte nu</button></div>`;
}
// Kontot har ändrats. Sant om rutan är uppe och man inte är inne än: då ska appen inte ritas om, för då töms formuläret bakom.
export function loginChanged() {
  const box = $('#login');
  if (!box?.open) return false;
  if (!x.cloud.account.user) { draw(); return true; }
  return false;
}
// Efter att appen har ritats om med kontot: stäng och gör klart det man höll på med.
export function loginDone() {
  const box = $('#login');
  if (!box?.open || !x.cloud.account.user) return;
  const fn = then;
  used('f.konto');
  then = null; box.close(); fn?.();
}
async function wait(b, fn) {
  b.disabled = true; note = '';
  try { await fn(); } finally { if ($('#login').open && !x.cloud.account.user) draw(); }
}
export function initLogin(ctx) {
  x = ctx;
  const box = $('#login');
  box.addEventListener('close', () => { then = null; $('#login-body').innerHTML = ''; });
  box.addEventListener('submit', (e) => { e.preventDefault(); wait(e.submitter || e.target.querySelector('.primary'), () => x.cloud.signInEmail($('#login-email').value.trim(), $('#login-pass').value, false)); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-login]'), a = b?.dataset.login;
    if (!a) return;
    if (a === 'google') return void wait(b, () => x.cloud.signInGoogle(true));
    if (a === 'mail') { mail = true; draw(); return void $('#login-email').focus(); }
    if (a === 'new') { if ($('#login-form').reportValidity()) wait(b, () => x.cloud.signInEmail($('#login-email').value.trim(), $('#login-pass').value, true)); return; }
    const to = $('#login-email').value.trim();
    if (!to) return void $('#login-email').focus();
    wait(b, async () => { if (await x.cloud.resetPassword(to)) note = `Vi har skickat ett mejl till ${to} så att du kan välja ett nytt lösenord.`; });
  });
}
