// Ägarens sida för kända personer: skapa koden, godkänn efter videosamtalet, dra tillbaka. Bara på svenska.
// Reglerna släpper bara in den som har admins/{uid}.owner = true.
import { connect } from './fb.js';

const main = document.getElementById('main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (ms) => new Date(ms).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' });
const DAYS = 7;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const nice = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;

let fb, list = [];
const doc = (...p) => fb.f.doc(fb.db, ...p);

async function load() {
  const { f, db } = fb;
  const [asks, sure] = await Promise.all(['verify', 'verified'].map((c) => f.getDocs(f.collection(db, c))));
  const names = new Map(sure.docs.map((d) => [d.id, d.data()]));
  list = await Promise.all(asks.docs.map(async (d) => ({ ...d.data(), uid: d.id, sure: names.get(d.id), secret: (await f.getDoc(doc('verify', d.id, 'secret', 'code'))).data() })));
  // Den som är verifierad men har tagit bort sin ansökan ska ändå gå att dra tillbaka.
  for (const [uid, v] of names) if (!list.some((p) => p.uid === uid)) list.push({ uid, name: v.name, sure: v });
}

const LABEL = { new: ['pending', 'Ny'], sent: ['', 'Väntar på koden'], code: ['pending', 'Rätt kod, videosamtal kvar'], no: ['bad', 'Nekad'] };
function item(p) {
  const [cls, label] = p.sure ? ['live', 'Verifierad'] : LABEL[p.status] || ['', 'Inte verifierad'];
  const sent = p.secret && p.secret.at?.isEqual?.(p.at) ? p.secret : null;
  const search = `https://www.google.com/search?q=${encodeURIComponent(`${p.name} officiell webbplats`)}`;
  let h = `<div class="item kand" data-uid="${esc(p.uid)}"><div><h3>${esc(p.name)}</h3><p><span class="state ${cls}">${label}</span>${p.sure ? `sedan ${day(p.sure.at)}` : p.at ? `ansökte ${day(p.at.toMillis())}` : ''}</p>`;
  if (p.link) h += `<p>Länk i ansökan: <a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer nofollow">${esc(p.link)}</a></p>`;
  if (p.contact) h += `<p>Kontakt i ansökan: ${esc(p.contact)}</p>`;
  if (sent) h += `<p>Koden skickades till: ${esc(sent.to)}</p>`;
  if (p.sure) h += '<button class="txtbtn" type="button" data-do="revoke">Dra tillbaka</button>';
  else {
    if (['new', 'sent', 'no'].includes(p.status)) {
      if (p.status === 'sent' && sent) h += `<p>Kod: <strong class="kod">${nice(sent.code)}</strong> Gäller till ${day(sent.expires.toMillis())}. Använda försök: ${p.tries} av 5.</p>
        <textarea readonly rows="5" aria-label="Meddelande att skicka">${esc(message(p, sent.code))}</textarea>`;
      h += `<p class="note"><b>Leta upp kanalen själv.</b> Uppgifterna i ansökan kan vara falska. <a href="${esc(search)}" target="_blank" rel="noopener">Sök efter ${esc(p.name)}</a></p>
        <form data-do="code"><label>Vart skickar du koden?<input name="to" required maxlength="200" placeholder="T.ex. agenturens e-post eller ett känt konto" value="${esc(sent?.to)}"></label><button class="btn dark">${p.status === 'sent' ? 'Skapa en ny kod' : 'Skapa kod'}</button></form>`;
    }
    if (p.status === 'code') h += `<form data-do="approve"><label class="ok"><input type="checkbox" required> Jag har haft ett videosamtal och det är ${esc(p.name)} själv</label>
        <label class="ok"><input type="checkbox" required> Personen har skriftligt godkänt att namn, bild och röst används</label><button class="btn dark">Godkänn som ${esc(p.name)}</button></form>`;
    if (p.status !== 'no') h += '<button class="txtbtn" type="button" data-do="no">Neka</button>';
  }
  return `${h}</div></div>`;
}
const message = (p, code) => `Hej! Någon har ansökt om att berätta som ${p.name} på Storiway. Om det stämmer, logga in på storiway.com/konto.html#verifiera och skriv in koden ${nice(code)}. Den gäller i ${DAYS} dagar.\n\nOm ni inte känner till ansökan, lämna inte ut koden och svara gärna på det här meddelandet.`;

function draw(note = '') {
  const rank = (p) => (p.sure ? 3 : { code: 0, new: 1, sent: 2 }[p.status] ?? 4);
  const at = (p) => p.at?.toMillis() ?? 0;
  list.sort((a, b) => rank(a) - rank(b) || at(a) - at(b));
  main.innerHTML = `<h1>Kända personer</h1><p class="lead" style="margin:16px 0 28px">Ingen får märket Verifierad förrän du har godkänt personen här.</p>
    <p class="msg err" role="alert" ${note ? '' : 'hidden'}>${esc(note)}</p><div class="list">${list.map(item).join('') || '<div class="empty"><h3>Inga ansökningar än</h3><p>Personen ansöker på storiway.com/konto.html#verifiera.</p></div>'}</div>`;
}

const ACT = {
  async code(p, form) {
    const { f, db } = fb, b = f.writeBatch(db);
    b.set(doc('verify', p.uid, 'secret', 'code'), { code: newCode(), to: form.to.value.trim(), at: p.at, sentAt: Date.now(), expires: f.Timestamp.fromMillis(Date.now() + DAYS * 86400000) });
    b.update(doc('verify', p.uid), { status: 'sent', tries: 0, answer: '' });
    await b.commit();
  },
  async approve(p) {
    await fb.f.setDoc(doc('verified', p.uid), { name: p.name, at: Date.now() });
    await fb.f.updateDoc(doc('verify', p.uid), { status: 'approved' });
  },
  async no(p) { if (confirm(`Neka ${p.name}?`)) await fb.f.updateDoc(doc('verify', p.uid), { status: 'no' }); },
  // Märket försvinner, och de publicerade turerna stoppas, eftersom de ligger i personens namn.
  async revoke(p) {
    const { f, db } = fb;
    if (!confirm(`Dra tillbaka märket för ${p.name}? Personens publicerade turer stoppas samtidigt.`)) return;
    const tours = (await f.getDocs(f.query(f.collection(db, 'market'), f.where('owner', '==', p.uid)))).docs.filter((d) => ['live', 'hidden'].includes(d.data().status));
    for (const d of tours) await f.updateDoc(d.ref, { status: 'blocked' });
    await f.deleteDoc(doc('verified', p.uid));
    if (p.status) await f.updateDoc(doc('verify', p.uid), { status: 'no' });
  },
};
async function act(el, name) {
  const p = list.find((x) => x.uid === el.closest('[data-uid]').dataset.uid);
  main.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  let note = '';
  try { await ACT[name](p, el); } catch (e) { console.error(e); note = 'Det gick inte. Personen kan ha ändrat sin ansökan. Titta igenom den igen.'; }
  try { await load(); } catch { note = 'Kunde inte hämta listan. Kontrollera nätet och ladda om sidan.'; }
  draw(note);
}
main.addEventListener('submit', (e) => { e.preventDefault(); act(e.target, e.target.dataset.do); });
main.addEventListener('click', (e) => { const b = e.target.closest('button[data-do]'); if (b) act(b, b.dataset.do); });

const say = (h, p) => { main.innerHTML = `<h1>${h}</h1><p class="lead" style="margin:16px 0 24px">${p}</p>`; };
try {
  fb = await connect('sv');
  fb.a.onAuthStateChanged(fb.auth, async (user) => {
    if (!user) return say('Logga in först', 'Logga in på <a href="konto.html">kontosidan</a> med ditt ägarkonto och kom sedan tillbaka hit.');
    try { await load(); draw(); } catch (e) { if (e.code === 'permission-denied') say('Sidan är bara för ägaren', `Du är inloggad som ${esc(user.email)}.`); else say('Kunde inte hämta listan', 'Kontrollera nätet och ladda om sidan.'); }
  });
} catch { say('Kunde inte hämta listan', 'Kontrollera nätet och ladda om sidan.'); }
