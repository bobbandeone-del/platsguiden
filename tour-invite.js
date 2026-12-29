// Vem får se det man har skapat: öppet för alla eller bara de man bjuder in.
//   Varje inbjudan är personlig. Skaparen skriver ett namn och skickar en länk som gäller en gång, för ett konto.
//   Skyddet sitter i firebase/firestore.rules (canRead, invites och guests), inte här.
//   tours.js skickar in sina hjälpfunktioner via initInvites(ctx) och lägger ihop actions och forms med sina egna.

let c = null; // { x, T, store, esc, user, draw, go, run, sendUrl, nameField, cardHtml, clean, measures, saveNow, purge, openTour, showResa, getMine, change }
const $ = (s) => document.querySelector(s);
const PENDING = 'tour-invite'; // inbjudan som väntar på att man loggar in (sessionStorage)

let L = null;       // skaparens lista: { id, list, error, name }
let pend = null;    // öppnad inbjudan: { id, code, info, bad, error }
let S = { uid: '', list: [], busy: false, at: 0 }; // det som andra har delat med mig

export const initInvites = (ctx) => { c = ctx; };
// Äldre turer har inget val sparat. De som redan är delade eller inskickade räknas som öppna.
export const audienceOf = (t) => t.audience || (t.shared || t.review !== 'none' ? 'open' : '');
const inviteUrl = (id, code) => `${location.origin}${location.pathname}?tur=${id}#bjud=${code}`;

// ---------- Skaparen ----------

const OPTIONS = [
  ['invited', '🔒', 'Bara de jag bjuder in', 'Välj det här om det handlar om en person som inte är känd, till exempel dig själv eller någon i familjen.'],
  ['open', '🌍', 'Öppet för alla', 'Du kan dela med en länk eller publicera, så att alla kan hitta det.'],
];
export function audienceField(t) {
  const cur = audienceOf(t);
  return `<fieldset class="tur-aud"><legend>Vem får se det?</legend>${OPTIONS.map(([k, icon, label, text]) => `<label class="tur-aud-opt ${cur === k ? 'on' : ''}"><input type="radio" name="tur-aud" data-turbox="audience" value="${k}" ${cur === k ? 'checked' : ''}>
      <span><b><span aria-hidden="true">${icon}</span> <span>${label}</span></b><span class="meta">${text}</span></span></label>`).join('')}
    ${cur ? '' : '<p class="meta">Tills du har valt är det bara du som ser det.</p>'}</fieldset>`;
}
export const audiencePanel = (t) => (t.review === 'blocked' ? '' : `<div class="card">${audienceField(t)}</div>`);

export async function setAudience(id, v) {
  const t = c.getMine(id);
  if (!t || audienceOf(t) === v) return;
  if (v === 'open') return c.change(id, { audience: 'open' });
  if (audienceOf(t) === 'open' && t.savedAt) {
    if (!c.user()) return c.x.toast('Logga in för att ändra vem som får se det.');
    await c.store.hideMarket(id); // den publicerade versionen först, så att det aldrig ser stängt ut medan det är öppet
  }
  await c.change(id, { audience: 'invited', shared: false, review: 'none', price: 0 });
  if (audienceOf(t) === 'open') c.x.toast('Nu är det bara du och de du bjuder in som ser det.');
}

async function loadList(id) {
  if (L?.id !== id) L = { id, list: null, name: '' };
  const l = L;
  try { l.list = await c.store.listInvites(id); l.error = false; } catch { l.error = true; }
  if (L === l) c.draw();
}
const row = (i) => `<li><span class="tur-inv-who"><b class="no-i18n">${c.esc(i.name)}</b><span class="meta">${i.uid ? `<span>Har tagit emot inbjudan</span>${i.byName && i.byName !== i.name ? ` <span class="no-i18n">(${c.esc(i.byName)})</span>` : ''}` : 'Väntar på svar'}</span></span>
    ${i.uid ? '' : `<button type="button" class="link inline" data-tur="inv-send" data-c="${c.esc(i.code)}">Skicka länken</button>`}<button type="button" class="link inline tur-del" data-tur="inv-del" data-c="${c.esc(i.code)}">Ta bort</button></li>`;
// Visas när turen är stängd. Är den öppen visas bara de som redan är inbjudna.
export function invitePanel(t, closed) {
  if (!t.savedAt && !closed) return '';
  if (L?.id !== t.id) { L = { id: t.id, list: t.savedAt ? null : [], name: '' }; if (t.savedAt) setTimeout(() => loadList(t.id)); }
  if (!closed && !L.list?.length) return '';
  const list = L.list?.length ? `<ul class="tur-inv">${L.list.map(row).join('')}</ul>`
    : L.error ? '<p class="meta err">Kunde inte hämta de inbjudna. Kontrollera nätet.</p><button type="button" class="link" data-tur="inv-load">Försök igen</button>'
      : L.list ? '' : '<p class="meta">Hämtar…</p>';
  if (!closed) return `<div class="card"><h2>Inbjudna</h2><p class="meta">De du har bjudit in kan fortfarande se det.</p>${list}</div>`;
  return `<div class="card"><h2>Bjud in</h2><p class="meta">Skriv vem du bjuder in och skicka länken till den personen. Varje länk gäller en person, som loggar in med ett eget konto.</p>
    ${c.store.publicName() ? '' : c.nameField()}
    <form data-turform="invite" class="tur-search"><input class="tur-in" name="n" id="tur-inv-name" maxlength="60" autocomplete="off" placeholder="T.ex. mormor" aria-label="Vem vill du bjuda in?" value="${c.esc(L.name)}"><button class="primary small">Bjud in</button></form>
    ${list}
    <p class="meta">Den du tar bort kan inte öppna det igen, men kan ha sparat något själv. Dina ändringar syns direkt för de inbjudna.</p></div>`;
}

// ---------- Den som är inbjuden ----------

export function openInvite(id, code) {
  pend = { id, code };
  sessionStorage.setItem(PENDING, JSON.stringify(pend));
  c.T.tab = 'hitta'; c.showResa(); c.go('invite');
  loadInvite();
}
// Inloggningen kan ha laddat om sidan. Då fortsätter inbjudan där den var.
export function resumeInvite() {
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem(PENDING)); } catch { /* ingen */ }
  if (!p?.id || !p.code) return false;
  openInvite(p.id, p.code);
  return true;
}
const endInvite = () => { pend = null; sessionStorage.removeItem(PENDING); };
const finish = (id) => { endInvite(); S.at = 0; c.openTour(id); };
async function loadInvite() {
  const p = pend;
  if (!p || !c.user() || p.busy) return;
  if (c.getMine(p.id)) { endInvite(); c.T.tab = 'mina'; return c.openTour(p.id); } // skaparen provar sin egen länk
  p.busy = true; p.error = false;
  try {
    const i = await c.store.getInvite(p.id, p.code);
    if (pend !== p) return;
    if (i?.uid && i.uid === c.user().uid) return finish(p.id);
    if (i && !i.uid) p.info = i; else p.bad = true;
  } catch { p.error = true; } finally { p.busy = false; }
  if (pend === p && c.T.screen === 'invite') c.draw();
}
export function viewInvite() {
  const p = pend, wrap = (h) => `<button type="button" class="link tur-back" data-tur="inv-close">‹ Tillbaka</button><div class="card">${h}</div>`;
  if (!p) return wrap('<h2>Inbjudan är stängd</h2>');
  if (p.bad) return wrap('<h1>Inbjudan gäller inte</h1><p>Länken har redan använts eller tagits bort. Be den som bjöd in dig om en ny.</p>');
  if (p.error) return wrap('<p>Kunde inte hämta inbjudan. Kontrollera nätet.</p><button type="button" class="primary" data-tur="inv-retry">Försök igen</button>');
  if (!c.x.cloud.account.ready) return wrap('<p class="meta">Ansluter till ditt konto…</p>');
  if (!c.user()) return wrap('<h1>🔒 <span>Du är inbjuden</span></h1><p>Någon vill dela något med dig som bara inbjudna får se. Logga in för att öppna det. Kontot är gratis.</p><button type="button" class="primary" data-acct="open">Logga in</button>');
  if (!p.info) return wrap('<div class="skeleton"></div><div class="skeleton" style="width:70%"></div>');
  return wrap(`<h1>🔒 <span>Du är inbjuden</span></h1>${p.info.from ? `<p><span>Inbjudan kommer från</span> <b class="no-i18n">${c.esc(p.info.from)}</b></p>` : ''}
    <p>Bara inbjudna får se det här. Länken gäller bara dig, så skicka den inte vidare.</p>${c.nameField()}
    <button type="button" class="primary" data-tur="inv-accept">Öppna</button><p class="meta">Den som bjöd in dig ser ditt namn och att du har öppnat inbjudan.</p>`);
}

export function sharedPanel() {
  const u = c.user();
  if (!u) return '';
  if (S.uid !== u.uid) S = { uid: u.uid, list: [], busy: false, at: 0 };
  if (!S.at && !S.busy) setTimeout(loadShared);
  return S.list.length ? `<div class="card"><h2>Delat med dig</h2>${S.list.map((t) => c.cardHtml(t, null, '<span class="badge tur-invited">Bara inbjudna</span>')).join('')}</div>` : '';
}
async function loadShared() {
  const s = S;
  if (s.busy || !c.user()) return;
  s.busy = true;
  let changed = false;
  try {
    const { list, gone } = await c.store.invitedTours();
    if (S !== s) return;
    s.list = list.map((t) => { const n = c.clean(t); return { ...n, ...c.measures(n) }; });
    gone.forEach(c.purge);
    changed = list.length + gone.length > 0;
  } catch { /* visas nästa gång det finns nät */ }
  s.busy = false; s.at = Date.now();
  if (S === s && changed && c.T.screen === 'list' && c.T.tab === 'hitta') c.draw();
}
// Turen går inte att öppna längre: ta bort kopian av bild och ljud i telefonen.
export function lost(id) { if (S.list.some((t) => t.id === id)) S.list = S.list.filter((t) => t.id !== id); c.purge(id); }

export function onAccount() {
  if (!c.user()) { S = { uid: '', list: [], busy: false, at: 0 }; L = null; }
  if (!pend || c.T.screen !== 'invite') return;
  if (c.user()) { if ($('#settings')?.open) $('#settings').close(); if (!pend.info && !pend.bad) loadInvite(); }
  c.draw();
}

export const actions = {
  'inv-load': () => { L.error = false; loadList(L.id); c.draw(); },
  'inv-send': (b) => c.sendUrl(inviteUrl(L.id, b.dataset.c), c.T.open.title),
  'inv-del': (b) => {
    const i = L.list?.find((a) => a.code === b.dataset.c);
    if (!i || !c.x.confirmDelete(b)) return;
    return c.run(b, async () => { const { id } = L; await c.store.removeInvite(id, i.code); await loadList(id); });
  },
  'inv-close': () => { endInvite(); c.go('list'); },
  'inv-retry': () => { pend.error = false; c.draw(); loadInvite(); },
  'inv-accept': (b) => {
    if (!c.store.publicName()) return c.x.toast('Skriv ditt namn först.');
    const p = pend;
    return c.run(b, async () => {
      try { await c.store.acceptInvite(p.id, p.code); } catch (e) { if (e.code !== 'permission-denied') throw e; p.info = null; p.bad = true; return c.draw(); }
      finish(p.id);
    });
  },
  'inv-leave': (b) => {
    if (!c.x.confirmDelete(b)) return;
    return c.run(b, async () => { const { id } = c.T.open; await c.store.leaveTour(id); lost(id); c.go('list'); });
  },
};
export const forms = {
  invite: (f) => {
    const name = f.n.value.trim(), t = c.T.open;
    if (!name) return c.x.toast('Skriv vem du vill bjuda in.');
    if (!c.store.publicName()) return c.x.toast('Skriv ditt namn först.');
    return c.run(f.querySelector('.primary'), async () => {
      await c.saveNow(t.id);
      const code = await c.store.createInvite(t.id, name);
      if (L?.id === t.id) L.name = '';
      await loadList(t.id);
      await c.sendUrl(inviteUrl(t.id, code), t.title);
    });
  },
};
export const onInput = (el) => { if (el.id === 'tur-inv-name' && L) L.name = el.value; };
