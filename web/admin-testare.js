// Rutan Testare i fliken Användare: fri tillgång i ett antal dagar för den som provar appen, med inbjudan eller e-postadress.
// Servern (testers i firebase/functions) kontrollerar att det är ägaren som ber, och räknar tiden, platserna och kostnaden.
import { APP } from './config.js';

const day = (t) => new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(t);
const date = (t) => new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'long' }).format(t);
const WHY = { user: 'Det finns inget konto med den adressen. Be testaren skapa ett konto i appen först och kontrollera stavningen, eller skicka en inbjudan.', days: 'Välj mellan 1 och 60 dagar.', max: 'Välj mellan 1 och 50 personer.' };
const pot = (days) => Math.min(40, Math.ceil(days * 10 / 7)); // samma som testPot i firebase/functions/usage.js
const days = (n) => `${n} ${n === 1 ? 'dag' : 'dagar'}`;
const spaced = (code) => `${code.slice(0, 5)}-${code.slice(5)}`;
const linkOf = (code) => `${APP}#testa=${code}`;
// Brödtexten går att ändra på sidan och sparas i webbläsaren. Dagar, länk och kod läggs alltid till sist, så att de blir rätt.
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

Sedan är allt öppet i ${days(i.days)}, räknat från att du loggar in. Frågar appen efter en kod är den ${i.code ? spaced(i.code) : '(koden)'}. Platserna är begränsade, så skicka inte länken vidare.`;

export default async function testers(el, { call, esc, demo, table }) {
  let list = [], invites = [], note = '', err = '', at = '', text = demo ? INTRO : intro();
  const textOf = (i) => `${text.trim() || INTRO}\n\n${steps(i)}`;
  const latest = () => invites.find((i) => !stateOf(i)) || { days: 7 };
  const soft = (t) => `<span class="small" style="color:var(--soft)">${t}</span>`;
  const msg = (where) => (at === where ? `<p class="msg err" role="alert" style="margin:0" ${err ? '' : 'hidden'}>${esc(err)}</p><p class="msg" role="status" style="margin:0" ${note ? '' : 'hidden'}>${esc(note)}</p>` : '');
  // Två kolumner, så att knapparna syns även på telefonen.
  const row = (x) => [`${esc(x.email) || 'Utan e-post'}<br>${soft(`till ${day(x.until)}<br>${Math.round(x.spent * 100)} % av kostnadsgränsen använd`)}`,
    `<button class="txtbtn" type="button" data-more="${esc(x.email)}">Förläng 7 dagar</button><br><button class="txtbtn" type="button" data-stop="${esc(x.uid)}">Avsluta</button>`];
  const stateOf = (i) => (i.off ? 'Avstängd' : i.uses >= i.max ? 'Alla platser är tagna' : i.expires <= Date.now() ? 'Har gått ut' : '');
  const invite = (i) => {
    const s = stateOf(i), gone = i.uses - i.users.length;
    const who = [...i.users.map((u) => esc(u.email) || 'Utan e-post'), ...(gone > 0 ? [`${gone} som har tagit bort sitt konto`] : [])];
    return [`<b>${esc(i.note) || 'Inbjudan'}</b><br><span style="font-family:ui-monospace,monospace">${spaced(i.code)}</span><br>${soft(`${days(i.days)} per person, ${i.uses} av ${i.max} platser använda<br>${s || `Går att använda till ${date(i.expires)}`}${who.length ? `<br>Använd av: ${who.join(', ')}` : ''}`)}`,
      s ? '' : `<button class="txtbtn" type="button" data-send="${i.code}">Skicka</button><br><button class="txtbtn" type="button" data-copy="${i.code}">Kopiera</button><br><button class="txtbtn" type="button" data-close="${i.code}">Stäng av</button>`];
  };
  const cost = (d, m) => (d >= 1 && d <= 60 && m >= 1 && m <= 50 ? `Varje person kan kosta högst ${pot(d)} kr, alltså högst ${pot(d) * m} kr för hela inbjudan.` : '');
  const draw = () => {
    const open = el.querySelector('.itext')?.open ?? true;
    el.innerHTML = `<h2>Bjud in testare</h2><p class="small">Skapa en inbjudan och skicka den till dina vänner. De öppnar länken och loggar in, och då öppnas allt gratis: naturlig röst, AI och alla betalda upplevelser från Storiway. Tiden räknas från att var och en loggar in och tar slut av sig själv.</p>
      <form class="card add" id="invite"><label>Vilka är den till? (valfritt)<input name="note" maxlength="60" autocomplete="off" placeholder="T.ex. Kompisar"></label>
        <label>Dagar per person<input name="days" type="number" min="1" max="60" value="7" required></label><label>Hur många får använda den?<input name="max" type="number" min="1" max="50" value="10" required></label>
        <p class="small" id="cost" style="margin:0;grid-column:1/-1">${cost(7, 10)}</p><button class="btn dark">Skapa inbjudan</button>${msg('invite')}</form>
      ${invites.length ? `<div class="card">${table(['Inbjudan', ''], invites.map(invite))}<p class="small" style="margin-top:14px;color:var(--soft)">Den som har länken kan använda den tills platserna är slut, så skicka den bara till dem du vill bjuda in. När du stänger av en inbjudan kommer inga nya in, men de som redan är med är kvar. Dem avslutar du här nedanför.</p></div>` : ''}
      <details class="card itext"${open ? ' open' : ''}><summary>Texten som skickas med inbjudan</summary>
        <label>Din hälsning, som du kan ändra<textarea id="itext" rows="17" maxlength="3000">${esc(text)}</textarea></label>
        <button class="txtbtn" type="button" data-reset ${text === INTRO ? 'hidden' : ''}>Återställ texten</button>
        <p class="small" style="margin-top:14px;font-weight:650">Läggs till automatiskt</p><p class="small" style="white-space:pre-line;overflow-wrap:anywhere;color:var(--soft)">${esc(steps(latest()))}</p></details>
      <h2 style="margin-top:36px">Testare just nu</h2>
      <div class="card">${list.length ? `${table(['Testare', ''], list.map(row))}<p class="small" style="margin-top:14px;color:var(--soft)">Varje testare får kosta ungefär 10 kr i veckan hos Google, högst 40 kr. Därefter läser telefonens röst, men upplevelserna är öppna tills tiden är slut.</p>` : '<p style="color:var(--soft)">Ingen har fri tillgång just nu.</p>'}</div>
      <form class="card add" id="give"><label>Lägg till en som redan har konto<input name="email" type="email" required autocomplete="off" placeholder="E-post"></label>
        <label>Antal dagar<input name="days" type="number" min="1" max="60" value="7" required></label><button class="btn dark">Ge tillgång</button>${msg('give')}</form>`;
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
    const f = e.target.closest('#invite'); if (f) f.querySelector('#cost').textContent = cost(Number(f.days.value), Number(f.max.value));
  };
  el.onsubmit = (e) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.target, btn = f.querySelector('button'), n = Number(f.days.value);
    if (f.id === 'invite') return run({ do: 'invite', days: n, max: Number(f.max.value), note: f.note.value.trim() }, 'Inbjudan är klar. Tryck på Skicka eller Kopiera här nedanför.', btn, 'invite');
    const email = f.email.value.trim();
    run({ do: 'give', email, days: n }, `${email} har fått ${days(n)}.`, btn);
  };
  el.onclick = (e) => {
    if (e.target.closest('[data-reset]')) { e.stopPropagation(); text = INTRO; if (!demo) keep(text); return draw(); }
    const b = e.target.closest('[data-more],[data-stop],[data-send],[data-copy],[data-close]');
    if (!b) return;
    e.stopPropagation();
    const i = invites.find((v) => v.code === (b.dataset.send || b.dataset.copy));
    if (b.dataset.copy) return copy(i);
    if (b.dataset.send) return navigator.share ? navigator.share({ text: textOf(i) }).catch((x) => { if (x.name !== 'AbortError') copy(i); }) : copy(i);
    if (b.dataset.more) return run({ do: 'give', email: b.dataset.more, days: 7 }, `${b.dataset.more} har fått 7 dagar till.`, b);
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = b.dataset.close ? 'Stäng av nu?' : 'Avsluta nu?'; return; }
    if (b.dataset.close) return run({ do: 'close', code: b.dataset.close }, 'Inbjudan är avstängd.', b, 'invite');
    run({ do: 'end', uid: b.dataset.stop }, 'Tillgången är avslutad.', b);
  };
  if (demo) {
    list = [{ uid: 'a', email: 'alex@example.com', until: Date.now() + 5 * 86400000, spent: 0.18 }, { uid: 'b', email: 'kim@example.com', until: Date.now() + 2 * 86400000, spent: 0.64 }];
    invites = [{ code: 'EXEMPEL234', note: 'Kompisar', days: 7, max: 10, uses: 2, expires: Date.now() + 20 * 86400000, off: false, users: [{ uid: 'a', email: 'alex@example.com' }, { uid: 'b', email: 'kim@example.com' }] }];
  } else {
    try { ({ list, invites = [] } = await call('testers', { do: 'list' })); } catch { el.innerHTML = '<h2>Testare</h2><p style="color:var(--soft)">Går att använda när servern för röst och AI är upplagd.</p>'; return; }
  }
  draw();
}
