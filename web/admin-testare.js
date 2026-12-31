// Rutan Testare i fliken Användare: fri tillgång upp till en viss kostnad för den som provar appen, med inbjudan eller e-postadress.
// Servern (testers i firebase/functions) kontrollerar att det är ägaren som ber, och räknar platserna och kostnaden.
import { APP } from './config.js';

const date = (t) => new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long' }).format(t);
const WHY = { user: 'Det finns inget konto med den adressen. Be testaren skapa ett konto i appen först och kontrollera stavningen, eller skicka en inbjudan.', kr: 'Välj mellan 1 och 50 kr.', max: 'Välj mellan 1 och 50 personer.' };
const KR = 20; // samma som TEST_KR i firebase/functions/usage.js
const kr = (n) => `${new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 }).format(n)} kr`;
const spaced = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;
const linkOf = (code) => `${APP}#testa=${code}`;
// Brödtexten går att ändra på sidan och sparas i webbläsaren. Kostnadsgränsen, länk och kod läggs alltid till sist, så att de blir rätt.
const INTRO = `Hej!

Du är utvald att testa Storiway innan alla andra. Appen är under betatestning, och allt från Storiway är gratis för dig under testet.

Det finns något för olika tillfällen. Prova gärna:
• Berättelser om platsen där du är, till fots eller i bilen
• Upplevelser med gåtor och uppdrag, ensam eller i grupp
• Resor och utflykter med stopp längs vägen
• Enkla spel för både barn och vuxna
• Interaktiva berättelser för barn
• Skapa en egen tur

Eftersom det är ett test kan något krångla. Berätta gärna för mig vad du tycker och vad som inte fungerar.`;
const KEY = 'invite-text';
const intro = () => { try { return localStorage.getItem(KEY) || INTRO; } catch { return INTRO; } };
const keep = (t) => { try { if (t.trim() && t !== INTRO) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* lagringen är avstängd */ } };
const steps = (i) => `Så här gör du:
1. Öppna länken i Chrome eller Safari:
${i.code ? linkOf(i.code) : '(länken till inbjudan)'}
2. Logga in. Kontot är gratis.

Frågar appen efter en kod är den ${i.code ? spaced(i.code) : '(koden)'}.

Bra att veta: naturlig röst, AI och översättning kostar pengar för mig varje gång de används, så varje testare har en gräns på ${i.kr} kr. När den är nådd stängs just de sakerna av för dig. Allt annat fortsätter att fungera, och du behöver aldrig betala något.

Platserna är begränsade, så skicka inte länken vidare.`;

export default async function testers(el, { call, esc, demo, table }) {
  let list = [], invites = [], note = '', err = '', at = '', text = demo ? INTRO : intro();
  const textOf = (i) => `${text.trim() || INTRO}\n\n${steps(i)}`;
  const latest = () => invites.find((i) => !stateOf(i)) || { kr: KR };
  const soft = (t) => `<span class="small" style="color:var(--soft)">${t}</span>`;
  const msg = (where) => (at === where ? `<p class="msg err" role="alert" style="margin:0" ${err ? '' : 'hidden'}>${esc(err)}</p><p class="msg" role="status" style="margin:0" ${note ? '' : 'hidden'}>${esc(note)}</p>` : '');
  // Två kolumner, så att knapparna syns även på telefonen.
  const row = (x) => [`${esc(x.email) || 'Utan e-post'}<br>${soft(x.spent >= 0.99 ? 'Kostnadsgränsen är nådd. Röst och AI är avstängda.' : `${kr(x.left)} kvar, ${Math.round(x.spent * 100)} % använt`)}`,
    `<button class="txtbtn" type="button" data-more="${esc(x.email)}">Fyll på 20 kr</button><br><button class="txtbtn" type="button" data-stop="${esc(x.uid)}">Avsluta</button>`];
  const stateOf = (i) => (i.off ? 'Avstängd' : i.uses >= i.max ? 'Alla platser är tagna' : i.expires <= Date.now() ? 'Har gått ut' : '');
  const invite = (i) => {
    const s = stateOf(i), gone = i.uses - i.users.length;
    const who = [...i.users.map((u) => esc(u.email) || 'Utan e-post'), ...(gone > 0 ? [`${gone} som har tagit bort sitt konto`] : [])];
    return [`<b>${esc(i.note) || 'Inbjudan'}</b><br><span style="font-family:ui-monospace,monospace">${spaced(i.code)}</span><br>${soft(`Högst ${kr(i.kr)} per person, ${i.uses} av ${i.max} platser använda<br>${s || `Går att använda till ${date(i.expires)}`}${who.length ? `<br>Använd av: ${who.join(', ')}` : ''}`)}`,
      s ? '' : `<button class="txtbtn" type="button" data-send="${i.code}">Skicka</button><br><button class="txtbtn" type="button" data-copy="${i.code}">Kopiera</button><br><button class="txtbtn" type="button" data-close="${i.code}">Stäng av</button>`];
  };
  const cost = (k, m) => (k >= 1 && k <= 50 && m >= 1 && m <= 50 ? `Hela inbjudan kan kosta dig högst ${kr(k * m)}.` : '');
  const draw = () => {
    const open = el.querySelector('.itext')?.open ?? true;
    el.innerHTML = `<h2>Bjud in testare</h2><p class="small">Skapa en inbjudan och skicka den till dina vänner. De öppnar länken och loggar in, och då öppnas allt gratis: naturlig röst, AI och alla betalda upplevelser från Storiway. När en person har nått kostnadsgränsen stängs röst, AI och översättning av för den personen. Allt som inte kostar dig något fortsätter att fungera.</p>
      <form class="card add" id="invite"><label>Vilka är den till? (valfritt)<input name="note" maxlength="60" autocomplete="off" placeholder="T.ex. Kompisar"></label>
        <label>Högsta kostnad per person, kr<input name="kr" type="number" min="1" max="50" value="${KR}" required></label><label>Hur många får använda den?<input name="max" type="number" min="1" max="50" value="10" required></label>
        <p class="small" id="cost" style="margin:0;grid-column:1/-1">${cost(KR, 10)}</p><button class="btn dark">Skapa inbjudan</button>${msg('invite')}</form>
      ${invites.length ? `<div class="card">${table(['Inbjudan', ''], invites.map(invite))}<p class="small" style="margin-top:14px;color:var(--soft)">Den som har länken kan använda den tills platserna är slut, så skicka den bara till dem du vill bjuda in. När du stänger av en inbjudan kommer inga nya in, men de som redan är med är kvar. Dem avslutar du här nedanför.</p></div>` : ''}
      <details class="card itext"${open ? ' open' : ''}><summary>Texten som skickas med inbjudan</summary>
        <label>Din hälsning, som du kan ändra<textarea id="itext" rows="17" maxlength="3000">${esc(text)}</textarea></label>
        <button class="txtbtn" type="button" data-reset ${text === INTRO ? 'hidden' : ''}>Återställ texten</button>
        <p class="small" style="margin-top:14px;font-weight:650">Läggs till automatiskt</p><p class="small" style="white-space:pre-line;overflow-wrap:anywhere;color:var(--soft)">${esc(steps(latest()))}</p></details>
      <h2 style="margin-top:36px">Testare just nu</h2>
      <div class="card">${list.length ? `${table(['Testare', ''], list.map(row))}<p class="small" style="margin-top:14px;color:var(--soft)">När gränsen är nådd stängs röst, AI och översättning av, men upplevelserna är öppna tills du trycker på Avsluta, dock högst ett år.</p>` : '<p style="color:var(--soft)">Ingen har fri tillgång just nu.</p>'}</div>
      <form class="card add" id="give"><label>Lägg till en som redan har konto<input name="email" type="email" required autocomplete="off" placeholder="E-post"></label>
        <label>Högsta kostnad, kr<input name="kr" type="number" min="1" max="50" value="${KR}" required></label><button class="btn dark">Ge tillgång</button>${msg('give')}</form>`;
  };
  const run = async (body, done, btn, where = 'give') => {
    err = ''; note = ''; at = where;
    if (demo) { err = 'Det här är exempelsidan, så inget sparas.'; return draw(); }
    btn.disabled = true;
    const form = btn.closest('form'), typed = form && Object.fromEntries(new FormData(form));
    let r = null;
    try { r = await call('testers', body); ({ list, invites = [] } = r); note = done; } catch (e) { err = WHY[e.message] || 'Det gick inte. Försök igen.'; }
    draw();
    if (err && typed) for (const [k, v] of Object.entries(typed)) el.querySelector(`#${form.id}`)[k].value = v;
    return r;
  };
  const tell = (t) => { at = 'invite'; err = ''; note = t; draw(); };
  const copy = async (i) => { try { await navigator.clipboard.writeText(textOf(i)); tell('Inbjudan är kopierad. Klistra in den i ett sms eller mejl.'); } catch { window.prompt('Kopiera inbjudan:', textOf(i)); } };
  el.oninput = (e) => {
    if (e.target.id === 'itext') { text = e.target.value; if (!demo) keep(text); el.querySelector('[data-reset]').hidden = text === INTRO; return; }
    const f = e.target.closest('#invite'); if (f) f.querySelector('#cost').textContent = cost(Number(f.kr.value), Number(f.max.value));
  };
  el.onsubmit = (e) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.target, btn = f.querySelector('button'), n = Number(f.kr.value);
    if (f.id === 'invite') return run({ do: 'invite', kr: n, max: Number(f.max.value), note: f.note.value.trim() }, 'Inbjudan är klar. Tryck på Skicka eller Kopiera här nedanför.', btn, 'invite');
    const email = f.email.value.trim();
    run({ do: 'give', email, kr: n }, `${email} har fått tillgång för högst ${kr(n)}.`, btn);
  };
  el.onclick = (e) => {
    if (e.target.closest('[data-reset]')) { e.stopPropagation(); text = INTRO; if (!demo) keep(text); return draw(); }
    const b = e.target.closest('[data-more],[data-stop],[data-send],[data-copy],[data-close]');
    if (!b) return;
    e.stopPropagation();
    const i = invites.find((v) => v.code === (b.dataset.send || b.dataset.copy));
    if (b.dataset.copy) return copy(i);
    if (b.dataset.send) return navigator.share ? navigator.share({ text: textOf(i) }).catch((x) => { if (x.name !== 'AbortError') copy(i); }) : copy(i);
    if (b.dataset.more) return run({ do: 'give', email: b.dataset.more, kr: KR }, `${b.dataset.more} har fått 20 kr till.`, b);
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = b.dataset.close ? 'Stäng av nu?' : 'Avsluta nu?'; return; }
    if (b.dataset.close) return run({ do: 'close', code: b.dataset.close }, 'Inbjudan är avstängd.', b, 'invite');
    run({ do: 'end', uid: b.dataset.stop }, 'Tillgången är avslutad.', b);
  };
  if (demo) {
    list = [{ uid: 'a', email: 'alex@example.com', until: Date.now() + 5 * 86400000, spent: 0.18, left: 16.4 }, { uid: 'b', email: 'kim@example.com', until: Date.now() + 2 * 86400000, spent: 1, left: 0 }];
    invites = [{ code: 'EXEMPEL234', note: 'Kompisar', kr: KR, max: 10, uses: 2, expires: Date.now() + 20 * 86400000, off: false, users: [{ uid: 'a', email: 'alex@example.com' }, { uid: 'b', email: 'kim@example.com' }] }];
  } else {
    try { ({ list, invites = [] } = await call('testers', { do: 'list' })); } catch { el.innerHTML = '<h2>Testare</h2><p style="color:var(--soft)">Går att använda när servern för röst och AI är upplagd.</p>'; return; }
  }
  draw();
}
