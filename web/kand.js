// "Är du en känd person?" på kontosidan. Ansökan sparas i verify/{uid}. Robert skickar en kod till den officiella kanalen
// från verifiera.html, personen skriver in den här, och efter ett videosamtal får kontot märket (verified/{uid}).
import { texts } from './delad-texter.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TRIES = 5; // samma som i firestore.rules

export async function known(el, { fb, uid, lang }) {
  const t = texts(lang), { db, f } = fb, ref = f.doc(db, 'verify', uid);
  let d, sure;
  const load = async () => { [d, sure] = (await Promise.all([f.getDoc(ref), f.getDoc(f.doc(db, 'verified', uid))])).map((s) => s.data()); };
  try { await load(); } catch { return; } // reglerna är inte publicerade än, eller inget nät

  const form = () => `<p>${t('vP')}</p><form>
    <label>${t('vName')}<input name="name" required maxlength="60"></label>
    <label>${t('vLink')}<input name="link" type="url" inputmode="url" required maxlength="200" pattern="https://.+" title="${esc(t('errLink'))}" placeholder="https://"></label>
    <label>${t('vCon')}<input name="contact" maxlength="200"></label>
    <button class="btn dark">${t('vSend')}</button></form>`;
  const code = () => (d.tries >= TRIES ? `<p>${t('vFull')}</p>` : `<p>${t('vSent')}</p><form>
    <label>${t('vCode')}<input name="code" required maxlength="20" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" dir="ltr"></label>
    <button class="btn dark">${t('vCheck')}</button></form>`);
  function draw(note = '') {
    const body = sure ? `<p>${esc(t('vDone', sure.name))}</p>` : !d ? form() : d.status === 'sent' ? code() : `<p>${t({ code: 'vOk', approved: 'vOk', no: 'vNo' }[d.status] || 'vNew')}</p>`;
    el.innerHTML = `<details class="box" id="verifiera" ${d || sure || note || location.hash === '#verifiera' ? 'open' : ''}><summary><h2>${t('vH')}</h2></summary>${body}
      <p class="msg err" role="alert" ${note ? '' : 'hidden'}>${esc(note)}</p>
      ${d && !sure ? `<button class="txtbtn" type="button">${t('vDel')}</button>` : ''}</details>`;
    const fm = el.querySelector('form'), del = el.querySelector('.txtbtn');
    if (fm) fm.onsubmit = (e) => { e.preventDefault(); run(d ? () => check(fm.code.value) : () => apply(fm)); };
    if (del) del.onclick = () => run(async () => { await f.deleteDoc(f.doc(ref, 'secret', 'code')); await f.deleteDoc(ref); });
  }
  // Vid fel ligger det man har skrivit kvar.
  async function run(fn) {
    el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { const note = await fn(); await load(); draw(note); } catch {
      const m = el.querySelector('.msg'); m.textContent = t('vErr'); m.hidden = false;
      el.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  }
  const apply = (fm) => f.setDoc(ref, { name: fm.name.value.trim(), link: fm.link.value.trim(), contact: fm.contact.value.trim(), at: f.serverTimestamp(), status: 'new', tries: 0, answer: '' });
  // Försöket räknas innan man får veta om koden är rätt, se reglerna.
  async function check(v) {
    const tries = (await f.getDoc(ref)).data().tries + 1;
    await f.updateDoc(ref, { answer: v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20), tries });
    try { await f.updateDoc(ref, { status: 'code' }); } catch (e) { if (e.code !== 'permission-denied') throw e; return tries < TRIES ? t('vWrong', TRIES - tries) : ''; }
  }
  draw();
  if (location.hash === '#verifiera') el.scrollIntoView();
}
