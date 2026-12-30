// Vyerna för gruppspel: roller i skaparen, inbjudan, väntrummet och det som bara den egna rollen får se.
// Det som händer när man trycker ligger i tours.js, det som sparas i nätet i room-cloud.js.
//   t.roles = [{ id, icon, name, desc }]   t.players = { min, max }   t.mole = hemligt uppdrag till en slumpad spelare
//   steg.clues = { rollens id: text }

import { MAX_PLAYERS } from './room-cloud.js?v=9';

let x = null;
export function initRoom(ctx) { x = ctx; }
const esc = (s) => x.esc(s);
export const MAX_ROLES = 8;
// Färdiga roller att börja med. Namnet översätts till skaparens språk när rollen läggs till.
export const PRESETS = [['🩺', 'Läkare'], ['🔬', 'Tekniker'], ['👮', 'Polis'], ['📰', 'Journalist'], ['🧭', 'Vägvisare'], ['🔑', 'Låssmed'], ['📜', 'Historiker'], ['🔮', 'Spågumma']];
const ICONS = ['🩺', '🔬', '👮', '📰', '🧭', '🔑', '📜', '🔮', '🕵️', '🧙', '🧛', '👻', '🏴‍☠️', '👑', '⚔️', '🎭', '🎤', '🍳', '🤵', '👰', '👶', '🐶', '🚀', '⭐'];

const str = (v, n) => String(v ?? '').slice(0, n);
const int = (v, d) => (Number.isInteger(v) ? Math.min(MAX_PLAYERS, Math.max(2, v)) : d);
export const cleanRoles = (l) => (Array.isArray(l) ? l : []).filter((r) => /^[a-z0-9]{1,20}$/.test(r?.id)).slice(0, MAX_ROLES).map((r) => ({ id: r.id, icon: ICONS.includes(r.icon) ? r.icon : '⭐', name: str(r.name, 40), desc: str(r.desc, 300) }));
export const cleanPlayers = (p) => { const min = int(p?.min, 2); return { min, max: Math.max(min, int(p?.max, 8)) }; };
export const cleanClues = (c) => Object.fromEntries(Object.entries(c && typeof c === 'object' && !Array.isArray(c) ? c : {}).filter(([k, v]) => /^[a-z0-9]{1,20}$/.test(k) && v).slice(0, MAX_ROLES).map(([k, v]) => [k, str(v, 2000)]));
export const cluesOf = (s, roles) => roles.filter((r) => s.clues?.[r.id]?.trim()).map((r) => ({ ...r, text: s.clues[r.id] }));
const roleTag = (r) => `<span aria-hidden="true">${r.icon}</span> <span class="no-i18n">${esc(r.name)}</span>`;

// ---------- Skaparen ----------

export function rolesForm(t) {
  const roles = t.roles || [], p = cleanPlayers(t.players);
  const pick = (k, v) => `<select data-turbox="players" data-k="${k}">${Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 2).map((n) => `<option ${n === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  return `<div class="card tur-form" id="tur-roles"><h2>Spela med olika roller</h2><p class="meta">Valfritt. Alla får egna ledtrådar eller uppgifter i sin telefon och måste samarbeta. Du skriver vad varje roll ser inne i varje del.</p>
    ${roles.map((r, i) => `<div class="tur-role"><div class="tur-opt"><select data-tf="roles.${i}.icon" aria-label="Symbol">${ICONS.map((a) => `<option ${a === r.icon ? 'selected' : ''}>${a}</option>`).join('')}</select><input class="tur-in" data-tf="roles.${i}.name" maxlength="40" value="${esc(r.name)}" placeholder="Rollens namn" aria-label="Rollens namn"></div>
      <input class="tur-in" data-tf="roles.${i}.desc" maxlength="300" value="${esc(r.desc)}" placeholder="Vad gör rollen?" aria-label="Vad gör rollen?"><button type="button" class="link inline tur-del" data-tur="role-del" data-v="${esc(r.id)}">Ta bort rollen</button></div>`).join('')}
    ${roles.length < MAX_ROLES ? `<fieldset><legend>Lägg till en roll</legend><div class="chips">${PRESETS.filter(([ic]) => !roles.some((r) => r.icon === ic)).map(([ic, l]) => `<button type="button" class="chip" data-tur="role-add" data-v="${ic}"><span aria-hidden="true">${ic}</span> <span>${l}</span></button>`).join('')}<button type="button" class="chip" data-tur="role-add" data-v="">+ Egen roll</button></div></fieldset>` : ''}
    ${roles.length ? `<fieldset><legend>Hur många kan spela?</legend><div class="tur-filters"><label>Minst${pick('min', p.min)}</label><label>Högst${pick('max', p.max)}</label></div></fieldset>
      <p class="meta tur-help">Är spelarna färre än rollerna får någon två roller. Är de fler delar några på samma.</p>
      <label>Hemlig förrädare (valfritt)<textarea class="tur-in" rows="3" data-tf="mole" maxlength="600" placeholder="T.ex. Du hjälper tjuven. Försök få de andra att välja fel.">${esc(t.mole)}</textarea></label>
      <p class="meta tur-help">En slumpad spelare får det här uppdraget i hemlighet. Den som startar spelet väljer om det ska vara med.</p>` : ''}</div>`;
}
export function cluesForm(t, s) {
  if (!t.roles?.length) return '';
  return `<div class="card tur-form"><h2>Bara för en roll</h2><p class="meta">Skriv en ledtråd eller uppgift. Bara den som har rollen ser texten. Lämna tomt om rollen inte ska få något här.</p>
    ${t.roles.map((r) => `<label>${roleTag(r)}<textarea class="tur-in" rows="3" data-tf="clues.${esc(r.id)}" maxlength="2000">${esc(s.clues?.[r.id])}</textarea></label>`).join('')}</div>`;
}
export const inspectClues = (t, s) => cluesOf(s, t.roles || []).map((c) => `<p class="meta"><b>${roleTag(c)}:</b> <span class="no-i18n tur-pre">${esc(c.text)}</span></p>`).join('');

// ---------- Innan spelet ----------

export const roleList = (t) => (t.roles?.length ? `<div class="tur-rolelist"><h2>Rollerna</h2>${t.roles.map((r) => `<div class="tur-rolerow"><span class="create-ic" aria-hidden="true">${r.icon}</span><span class="no-i18n"><b>${esc(r.name)}</b><span class="meta">${esc(r.desc)}</span></span></div>`).join('')}</div>` : '');

// R = { t, size, mole, busy, code, name, room }
export function viewNew(R, name) {
  const { t } = R, p = t.roles?.length ? cleanPlayers(t.players) : { min: 2, max: MAX_PLAYERS };
  return `<div class="card tur-form"><p class="eyebrow">Spela tillsammans</p><h1 class="no-i18n">${esc(t.title)}</h1>
    <p>Alla spelar på sin egen telefon. Du bjuder in med en länk eller en QR-kod. De andra behöver inget konto.</p>
    <form data-turform="room-new"><fieldset><legend>Hur många är ni, med dig?</legend><div class="chips">${Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i).map((n) => `<button type="button" class="chip ${R.size === n ? 'on' : ''}" aria-pressed="${R.size === n}" data-tur="room-size" data-v="${n}">${n}</button>`).join('')}</div></fieldset>
      <label>Ditt namn<input class="tur-in" name="name" maxlength="30" required autocomplete="nickname" value="${esc(name)}"></label>
      ${t.mole?.trim() ? `<label class="tur-check"><input type="checkbox" data-turbox="room-mole" ${R.mole ? 'checked' : ''} ${R.size < MOLE_MIN ? 'disabled' : ''}><span><b>Med en hemlig förrädare</b><br>En av er får i smyg uppdraget att lura de andra. Kräver minst fyra spelare.</span></label>` : ''}
      <button class="primary" ${R.busy ? 'disabled' : ''}>${R.busy ? 'Gör i ordning spelet…' : 'Bjud in spelarna'}</button></form></div>`;
}
export function viewJoin(R, name) {
  if (R.busy) return '<div class="card"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div></div>';
  if (R.error) return '<div class="card"><h2>Kunde inte öppna inbjudan</h2><p class="meta">Kontrollera nätet och försök igen.</p><button type="button" class="primary" data-tur="room-retry">Försök igen</button></div>';
  if (!R.room) return '<div class="card"><h2>Spelet finns inte längre</h2><p class="meta">Inbjudan har gått ut eller så är spelet slut. Be om en ny länk.</p></div>';
  const n = Object.keys(R.room.players).length, full = n >= R.room.size;
  return `<div class="card tur-form"><p class="eyebrow">Du är inbjuden</p><h1 class="no-i18n">${esc(R.room.title)}</h1>
    <p class="no-i18n">${Object.values(R.room.players).map((p) => esc(p.name)).join(', ')}</p>
    ${full ? '<p>Spelet är fullt. Be den som bjöd in dig att skapa ett nytt spel för fler.</p>' : `<p>Skriv ditt namn och gå med. Du behöver inget konto.</p><form data-turform="room-join"><label>Ditt namn<input class="tur-in" name="name" maxlength="30" required autocomplete="nickname" value="${esc(name)}"></label><button class="primary">Gå med</button></form>`}</div>`;
}
// me = { code, pid, host }, r = rummet
// prep: listan över det som ska förberedas (prep.js)
export function viewLobby(me, r, tour, prep = '') {
  const list = Object.entries(r.players).sort((a, b) => a[1].at - b[1].at), roles = tour.roles;
  const want = r.players[me.pid]?.want;
  const taken = (id) => list.filter(([, p]) => p.want === id), allTaken = roles.every((o) => taken(o.id).length);
  const left = r.size - list.length;
  return `${me.host && left > 0 ? `<div class="card tur-invite"><h2>Bjud in de andra</h2><div class="tur-qr" id="tur-qr" role="img" aria-label="QR-kod med inbjudan"></div><p class="meta">Låt de andra rikta kameran mot koden, eller skicka länken.</p><button type="button" class="primary" data-tur="room-link">Skicka länken</button></div>` : ''}${prep}
    <div class="card"><p class="eyebrow">Väntrum</p><h1 class="no-i18n">${esc(tour.title)}</h1><p><b><span>${list.length} av ${r.size} är med</span></b></p>
      <ul class="tur-players">${list.map(([pid, p]) => { const role = roles.find((o) => o.id === p.want); return `<li><span class="no-i18n">${esc(p.name)}</span>${pid === me.pid ? '<span class="badge">Du</span>' : ''}${role ? `<span class="meta">${roleTag(role)}</span>` : ''}${me.host && pid !== me.pid ? `<button type="button" class="link inline" data-tur="room-kick" data-v="${esc(pid)}">Ta bort</button>` : ''}</li>`; }).join('')}</ul>
      ${me.host ? `<button type="button" class="primary" data-tur="room-start" ${list.length < 2 ? 'disabled' : ''}>Starta spelet</button><p class="meta">${list.length < 2 ? 'Du kan starta när minst en till har gått med.' : left > 0 ? 'Alla har inte kommit än. Den som kommer senare kan gå med ändå.' : 'Alla är här.'}</p>` : '<p class="meta" role="status">Spelet börjar när värden trycker på start.</p>'}</div>
    ${roles.length ? `<div class="card"><h2>Vem vill du vara?</h2><p class="meta">Välj själv eller låt appen dela ut rollerna när ni startar.</p>${roles.map((o) => { const by = taken(o.id).filter(([p]) => p !== me.pid), off = by.length && !allTaken; return `<button type="button" class="create-opt ${want === o.id ? 'on' : ''}" aria-pressed="${want === o.id}" data-tur="room-role" data-v="${esc(o.id)}" ${off ? 'disabled' : ''}><span class="create-ic" aria-hidden="true">${o.icon}</span><span class="no-i18n"><b>${esc(o.name)}</b><span class="meta">${by.length ? by.map(([, p]) => esc(p.name)).join(', ') : esc(o.desc)}</span></span></button>`; }).join('')}</div>` : ''}`;
}

// ---------- Under spelet ----------

// Det som bara den här telefonen visar. Utan rum (när man provar själv) visas alla rollers texter.
export function cluePanel(tour, s, room, me, tr) {
  const roles = tour.roles || [], all = cluesOf(s, roles), mine = room ? room.cast[me.pid] || [] : roles.map((r) => r.id);
  const list = all.filter((c) => mine.includes(c.id));
  if (!list.length) return room && all.length ? '<div class="card tur-clue"><p>Du har ingen egen ledtråd här. Fråga de andra vad de vet.</p></div>' : '';
  return `<div class="card tur-clue"><p class="eyebrow">${room ? 'Bara du ser det här' : 'I gruppspelet ser varje roll bara sin egen text'}</p>${list.map((c) => `<h2>${roleTag(c)}</h2><p class="no-i18n tur-pre tur-story">${esc(tr?.[c.id] || c.text)}</p>`).join('')}${room ? '<p class="meta">Berätta för de andra med egna ord, men visa inte skärmen.</p>' : ''}</div>`;
}
export const MOLE_MIN = 4; // färre än så: alla ledtrådar behövs, en förrädare gör gåtan olöslig
export const molePanel = (tour, room, me) => (room?.mole && room.mole === me.pid ? `<details class="card tur-clue"><summary>Hemligt uppdrag, öppna när ingen ser</summary><p class="no-i18n tur-pre">${esc(tour.mole)}</p></details>` : room?.mole ? '<details class="card tur-clue"><summary>Hemligt uppdrag, öppna när ingen ser</summary><p>Du är inte förrädaren. Men någon annan är det.</p></details>' : '');
export function teamPanel(tour, room, me) {
  const roles = (pid) => (room.cast[pid] || []).map((id) => tour.roles.find((r) => r.id === id)).filter(Boolean);
  return `<details class="card" id="tur-team"><summary>Vilka är med?</summary><ul class="tur-players">${Object.entries(room.players).sort((a, b) => a[1].at - b[1].at).map(([pid, p]) => `<li><span class="no-i18n">${esc(p.name)}</span>${pid === me.pid ? '<span class="badge">Du</span>' : ''}<span class="meta">${roles(pid).map(roleTag).join(', ')}</span>${pid !== me.pid ? `<button type="button" class="link inline" data-tur="room-kick" data-v="${esc(pid)}">Har gått hem</button>` : ''}</li>`).join('')}</ul>
    ${tour.roles.length ? '<p class="meta">Har någon gått hem eller fått slut på batteriet? Då tar en annan spelare över rollen.</p>' : ''}
    ${Object.keys(room.players).length < room.size ? '<button type="button" class="link" data-tur="room-link">Bjud in en till</button>' : ''}</details>`;
}
export const moleReveal = (room) => (!room?.mole ? '' : room.players[room.mole] ? `<p class="tur-mole"><span>Förrädaren var</span> <b class="no-i18n">${esc(room.players[room.mole].name)}</b></p>` : '<p>Förrädaren gick hem innan spelet var slut.</p>');

// ---------- QR-kod ----------

let qr = null;
export async function qrSvg(text) {
  qr ||= (await import('./vendor/qrcode/qrcode.js')).default;
  const q = qr(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}
