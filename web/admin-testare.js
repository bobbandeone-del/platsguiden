// Rutan Testare i fliken Användare: fri tillgång i ett antal dagar för den som provar appen.
// Servern (testers i firebase/functions) kontrollerar att det är ägaren som ber, och räknar tiden och kostnaden.
const day = (t) => new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(t);
const WHY = { user: 'Det finns inget konto med den adressen. Be testaren skapa ett konto i appen först och kontrollera stavningen.', days: 'Välj mellan 1 och 60 dagar.' };

export default async function testers(el, { call, esc, demo, table }) {
  let list = [], note = '', err = '';
  // Två kolumner, så att knapparna syns även på telefonen.
  const row = (x) => [`${esc(x.email) || 'Utan e-post'}<br><span class="small" style="color:var(--soft)">till ${day(x.until)}<br>${Math.round(x.spent * 100)} % av kostnadsgränsen använd</span>`,
    `<button class="txtbtn" type="button" data-more="${esc(x.email)}">Förläng 7 dagar</button><br><button class="txtbtn" type="button" data-stop="${esc(x.uid)}">Avsluta</button>`];
  const draw = () => {
    el.innerHTML = `<h2>Testare</h2><p class="small">Testaren skapar ett konto i appen. Sedan får det fri tillgång här: naturlig röst, AI och alla betalda upplevelser från Storiway. Tiden tar slut av sig själv.</p>
      <form class="card add" id="give"><label>Testarens e-post<input name="email" type="email" required autocomplete="off"></label>
        <label>Antal dagar<input name="days" type="number" min="1" max="60" value="7" required></label><button class="btn dark">Ge tillgång</button>
        <p class="msg err" role="alert" style="margin:0" ${err ? '' : 'hidden'}>${esc(err)}</p><p class="msg" role="status" style="margin:0" ${note ? '' : 'hidden'}>${esc(note)}</p></form>
      <div class="card">${list.length ? `${table(['Testare', ''], list.map(row))}<p class="small" style="margin-top:14px;color:var(--soft)">Varje testare får kosta ungefär 10 kr i veckan hos Google. Därefter läser telefonens röst, men upplevelserna är öppna tills tiden är slut.</p>` : '<p style="color:var(--soft)">Ingen har fri tillgång just nu.</p>'}</div>`;
  };
  const run = async (body, done, btn) => {
    err = ''; note = '';
    if (demo) { err = 'Det här är exempelsidan, så inget sparas.'; return draw(); }
    btn.disabled = true;
    try { ({ list } = await call('testers', body)); note = done; } catch (e) { err = WHY[e.message] || 'Det gick inte. Försök igen.'; }
    const typed = err && body.do === 'give' ? body : null;
    draw();
    if (typed) { const f = el.querySelector('form'); f.email.value = typed.email; f.days.value = typed.days; }
  };
  el.onsubmit = (e) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.target, email = f.email.value.trim(), days = Number(f.days.value);
    run({ do: 'give', email, days }, `${email} har fått ${days} ${days === 1 ? 'dag' : 'dagar'}.`, f.querySelector('button'));
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-more],[data-stop]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.more) return run({ do: 'give', email: b.dataset.more, days: 7 }, `${b.dataset.more} har fått 7 dagar till.`, b);
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Avsluta nu?'; return; }
    run({ do: 'end', uid: b.dataset.stop }, 'Tillgången är avslutad.', b);
  };
  if (demo) list = [{ uid: 'a', email: 'alex@example.com', until: Date.now() + 5 * 86400000, spent: 0.18 }, { uid: 'b', email: 'kim@example.com', until: Date.now() + 2 * 86400000, spent: 0.64 }];
  else {
    try { ({ list } = await call('testers', { do: 'list' })); } catch { el.innerHTML = '<h2>Testare</h2><p style="color:var(--soft)">Går att använda när servern för röst och AI är upplagd.</p>'; return; }
  }
  draw();
}
