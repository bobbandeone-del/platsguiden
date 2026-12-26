// Sidan där man tar bort sitt konto. Nås från inställningarna i appen och direkt på webben (krävs av Google Play),
// så den fungerar även för den som inte har appen kvar. Själva raderingen görs i cloud.js (deleteAccount).
import * as cloud from './cloud.js?v=12';
import * as i18n from './i18n.js?v=22';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let busy = false, done = false;

function draw() {
  if (busy) return;
  const a = cloud.account, u = a.user;
  const err = a.error ? `<p class="err" role="alert">${esc(a.error)}</p>` : '';
  $('#what').hidden = done;
  $('#info').hidden = done;
  if (done) {
    $('#box').innerHTML = '<h1>Ditt konto är borttaget</h1><p>Allt som var sparat i kontot är raderat. Du kan fortsätta använda Storiway utan konto.</p>';
  } else if (!a.ready) {
    $('#box').innerHTML = '<p>Ansluter till ditt konto…</p>';
  } else if (!u) {
    $('#box').innerHTML = `<p>Logga in med kontot du vill ta bort.</p>${err}
      <button type="button" id="google">Logga in med Google</button>
      <details id="mail"><summary>Logga in med e-post i stället</summary>
        <form id="login"><input id="email" type="email" autocomplete="username" placeholder="E-post" aria-label="E-post" required>
        <input id="pass" type="password" autocomplete="current-password" placeholder="Lösenord" aria-label="Lösenord" required>
        <button type="submit">Logga in</button></form></details>`;
  } else {
    $('#box').innerHTML = `<p><span>Du är inloggad som</span> <b class="no-i18n">${esc(u.email || u.name)}</b></p>
      ${a.admin ? '<p class="err">Du är granskare. Finns ingen annan granskare kan nya platser och turer inte godkännas när kontot är borta.</p>' : ''}
      <form id="delete">
        <label class="check"><input id="local" type="checkbox"><span>Ta också bort allt som Storiway har sparat i den här telefonen, till exempel dagboken, bilder och nycklar. Annars finns det kvar här.</span></label>
        ${u.google ? '' : '<input id="pass" type="password" autocomplete="current-password" placeholder="Skriv ditt lösenord" aria-label="Skriv ditt lösenord" required>'}
        ${err}
        <button type="submit" class="danger">Ta bort kontot för alltid</button>
      </form>
      <button type="button" class="plain" id="out">Logga ut</button>`;
  }
}

$('#box').addEventListener('click', async (e) => {
  if (e.target.id === 'google') { e.target.disabled = true; await cloud.signInGoogle(); draw(); }
  if (e.target.id === 'out') { cloud.account.error = ''; await cloud.signOutCloud(); }
});
$('#box').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('[type=submit]');
  if (e.target.id === 'login') {
    btn.disabled = true;
    await cloud.signInEmail($('#email').value.trim(), $('#pass').value, false);
    draw();
    if ($('#mail')) $('#mail').open = true;
    return;
  }
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1'; btn.textContent = 'Tryck igen för att ta bort allt';
    setTimeout(() => { if (btn.isConnected && !busy) { delete btn.dataset.armed; btn.textContent = 'Ta bort kontot för alltid'; } }, 5000);
    return;
  }
  const uid = cloud.account.user.uid, local = $('#local').checked;
  busy = true;
  $('#box [role=alert]')?.remove();
  $('#delete').querySelectorAll('input, button').forEach((x) => { x.disabled = true; });
  $('#out').disabled = true;
  btn.textContent = 'Tar bort kontot…';
  done = await cloud.deleteAccount($('#pass')?.value || '');
  if (done) await (local ? clearPhone() : detachPhone(uid)).catch((x) => console.warn('Telefonens data', x));
  busy = false;
  draw();
  scrollTo(0, 0);
});

// Tömmer allt appen har sparat i telefonen. Bara språkvalet får vara kvar.
async function clearPhone() {
  const lang = localStorage.getItem('lang');
  localStorage.clear(); sessionStorage.clear();
  if (lang) localStorage.setItem('lang', lang);
  for (const [name, store] of [['platsguiden', 'photos'], ['platsguiden-turer', 'media']]) {
    // Samma version och innehåll som i app.js och tours.js. Databasen töms i stället för att raderas, eftersom det väntar på andra flikar.
    const db = await new Promise((ok, fail) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(store);
      r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
    });
    await new Promise((ok, fail) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).clear(); t.oncomplete = ok; t.onerror = () => fail(t.error); });
    db.close();
  }
  if ('caches' in window) for (const k of await caches.keys()) if (!k.includes('-shell-')) await caches.delete(k);
}
// Det som blir kvar i telefonen ska inte längre höra till kontot, så att det kan sparas i ett nytt konto.
async function detachPhone(uid) {
  const edit = (k, fn) => { const l = JSON.parse(localStorage.getItem(k) || 'null'); if (Array.isArray(l)) localStorage.setItem(k, JSON.stringify(l.map(fn))); };
  edit('own-pois', ({ submitted, ...p }) => p);
  edit('my-tours', (t) => (t.by !== uid ? t : { ...t, by: undefined, savedAt: 0, shared: false, review: 'none', note: '',
    dirty: (t.steps || []).flatMap((s) => ['img', 'aud'].filter((k) => s[k]).map((k) => `${s.id}_${k}`)) }));
}

// Samma språkval som i appen (resolveLang i app.js).
const nav = (navigator.languages?.[0] || navigator.language || 'sv').slice(0, 2).toLowerCase();
const saved = localStorage.getItem('lang');
const lang = i18n.LANGS[saved] ? saved : ['nb', 'nn', 'no', 'da', 'fi'].includes(nav) ? 'sv' : i18n.LANGS[nav] ? nav : 'en';
await i18n.loadLang(lang);
i18n.setLang(lang);
i18n.watchDom();
draw();
cloud.openAccountOnly(draw);
