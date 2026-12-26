// Formuläret "Din sida" på kontosidan. Sparar i creators/{uid}, som visas på /k/{uid} (worker.js).
import { texts } from './delad-texter.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
async function square(file) {
  const b = await createImageBitmap(file), side = Math.min(b.width, b.height), n = Math.min(480, side);
  const c = document.createElement('canvas'); c.width = c.height = n;
  c.getContext('2d').drawImage(b, (b.width - side) / 2, (b.height - side) / 2, side, side, 0, 0, n, n);
  return c.toDataURL('image/jpeg', 0.8);
}

// el: tom behållare. fb: { db, f } från konto.js. live: om kreatören har en publicerad tur.
export async function profile(el, { fb, uid, live, lang }) {
  const t = texts(lang), { db, f } = fb, ref = f.doc(db, 'creators', uid);
  let d = { bio: '', link: '', img: '' };
  try { d = { ...d, ...(await f.getDoc(ref)).data() }; } catch { return; } // reglerna är inte publicerade än, eller inget nät
  let img = d.img;
  el.innerHTML = `<h2 class="sub" style="margin-bottom:18px">${t('myH')}</h2><form class="box">
    <p style="margin-bottom:20px">${t('myP')}${live ? '' : ` <b>${t('myWait')}</b>`}</p>
    <div class="row" style="justify-content:flex-start;margin-bottom:16px"><img alt="" width="96" height="96" style="border-radius:50%;object-fit:cover"><button class="txtbtn" type="button" data-a="pic"></button><button class="txtbtn" type="button" data-a="del">${t('picDel')}</button><input type="file" accept="image/*" hidden></div>
    <label>${t('bio')}<textarea name="bio" rows="4" maxlength="600" placeholder="${esc(t('bioEx'))}">${esc(d.bio)}</textarea></label>
    <label>${t('link')}<input name="link" type="text" inputmode="url" maxlength="200" placeholder="https://" value="${esc(d.link)}"></label>
    <button class="btn dark">${t('save')}</button>
    <p class="msg" role="status" hidden></p>
    ${live ? `<a class="txtbtn" href="/k/${encodeURIComponent(uid)}">${t('show')}</a>` : ''}</form>`;
  const form = el.querySelector('form'), pic = form.querySelector('img'), file = form.querySelector('[type=file]'), msg = form.querySelector('.msg');
  const [add, del] = form.querySelectorAll('[data-a]');
  const say = (k, bad) => { msg.hidden = false; msg.textContent = t(k); msg.className = bad ? 'msg err' : 'msg'; };
  const draw = () => { pic.hidden = del.hidden = !img; if (img) pic.src = img; add.textContent = t(img ? 'picNew' : 'pic'); };
  draw();
  add.onclick = () => file.click();
  del.onclick = () => { img = ''; draw(); };
  file.onchange = async () => { if (!file.files[0]) return; try { img = await square(file.files[0]); msg.hidden = true; draw(); } catch { say('errPic', true); } file.value = ''; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const bio = form.bio.value.trim(), link = form.link.value.trim();
    if (link && !(/^https:\/\/[^\s"<>]+$/.test(link) && URL.canParse(link))) return say('errLink', true);
    const b = form.querySelector('.btn'); b.disabled = true;
    try { await f.setDoc(ref, { bio, link, img, at: Date.now() }); say('saved'); } catch { say('err', true); }
    b.disabled = false;
  };
}
