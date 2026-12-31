// Användarnas platser: märkningen som säger om uppgifterna är bekräftade, och granskarens kö.
// Själva granskningen görs på servern (firebase/places). Fälten check, sources, todo och auto beskrivs där.

import { shortList } from './lists.js?v=2';
let x = null; // { esc, mapsUrl } från app.js
export function initPlaces(ctx) { x = ctx; }

export const TIP = 'Inte verifierat tips';
export const checked = (o) => o.check === 'source';
// Nämns inte i uppräkningar där bara namnet läses upp, eftersom förbehållet då inte kommer med.
export const unproven = (o) => o.src === 'public' && !checked(o);
export const checkLabel = (o) => (checked(o) ? 'Verifierad' : 'Inte verifierad');

// Sägs före berättelsen överallt där den läses upp eller skickas vidare, så att ingen tror att det är ett faktum.
const caveat = (name) => `Berättelsen om ${String(name).replace(/[.!?]+/g, '')} kommer från en användare och är inte verifierad.`;
const CAVEAT = /Berättelsen om [^.!?]+ kommer från en användare och är inte verifierad\./g;
// AI:n skriver om texten och kan tappa bort förbehållet. Därför tas det undan först och läggs till efteråt.
export const splitCaveats = (text) => [text.replace(CAVEAT, '').replace(/ {2,}/g, ' '), [...new Set(text.match(CAVEAT) || [])].join(' ')];

// Platsen som resten av appen ser den. raw = texten utan förbehåll, för kort som redan har märket.
export function forApp(o) {
  if (checked(o)) return { ...o, kind: 'Verifierat tips', raw: o.desc || '' };
  return { ...o, kind: TIP, raw: o.desc || '', desc: [caveat(o.name), o.desc].filter(Boolean).join(' ') };
}

const link = (s) => {
  const label = [s.title, s.name].filter(Boolean).join(' – ');
  return /^https?:\/\//.test(s.url || '') ? `<a class="no-i18n" href="${x.esc(s.url)}" target="_blank" rel="noopener">${x.esc(label)}</a>` : `<span class="no-i18n">${x.esc(label)}</span>`;
};
export function sourcesHtml(o) {
  const list = (o.sources || []).map(link).join(', ');
  if (checked(o)) return `<p class="meta place-src"><span>${o.checkedBy === 'auto' ? 'Uppgifterna är automatiskt jämförda med:' : 'Uppgifterna är kontrollerade mot:'}</span> ${list}</p>`;
  return list ? `<p class="meta place-src"><span>Platsen finns i:</span> ${list}. <span>Berättelsen är inte bekräftad.</span></p>` : '<p class="meta place-src">Ingen källa har bekräftat uppgifterna än.</p>';
}

// Den som har skickat in ser var platsen är i kedjan.
export function submissionState(sub) {
  if (!sub) return '';
  if (sub.status === 'approved') return `alla ser den · ${checkLabel(sub)}`;
  if (sub.status === 'rejected') return 'visas inte för alla';
  return sub.auto ? 'väntar på att en granskare tittar' : 'kontrolleras';
}

// ---------- Granskarens kö ----------

const WHY = {
  off: 'Automatisk publicering är avstängd', no_ai: 'AI:n kunde inte svara', limit: 'Dagens gräns är nådd', unverified_user: 'Användarens e-post är inte bekräftad',
  contact: 'Kontaktuppgifter', link: 'Länk i texten', hate: 'Hat', threat: 'Hot', sexual: 'Sexuellt innehåll', private_person: 'Pekar ut en privatperson',
  accusation: 'Anklagelse', dangerous_place: 'Farlig eller förbjuden plats', advert: 'Reklam', nonsense: 'Nonsens', other: 'Oklart',
};
function queueItem(s) {
  const wait = s.status === 'pending', a = s.auto, id = x.esc(s.id);
  const btn = (act, label, main) => `<button type="button" class="${main ? 'primary small' : 'link inline'}" data-rev="${act}" data-id="${id}">${label}</button>`;
  return `<div class="item nofold place-rev"><div class="item-main"><h3 class="no-i18n">${x.esc(s.name)}</h3>
    <div class="meta"><span>från</span> <span class="no-i18n">${x.esc(s.byName || '–')}</span> · <a href="${x.esc(x.mapsUrl(s.lat, s.lon))}" target="_blank" rel="noopener">visa på kartan</a> · <a href="https://www.google.com/search?q=${encodeURIComponent(s.name)}" target="_blank" rel="noopener">sök på nätet</a></div>
    ${s.desc ? `<p class="no-i18n">${x.esc(s.desc)}</p>` : ''}${s.how ? `<p class="meta"><b>Så vet användaren det:</b> <span class="no-i18n">${x.esc(s.how)}</span></p>` : ''}
    ${a?.reasons?.length ? `<p class="meta"><b>Därför avgör du:</b> ${a.reasons.map((r) => `<span>${WHY[r] || WHY.other}</span>`).join(', ')}</p>` : ''}
    ${a ? sourcesHtml(s) : ''}${a?.missed?.length ? `<p class="meta"><span>Svarade inte:</span> <span class="no-i18n">${a.missed.map(x.esc).join(', ')}</span></p>` : ''}
    <input type="text" class="rev-note" maxlength="300" aria-label="${wait ? 'Skäl' : 'Källa: en länk, en bok eller ett arkiv'}" placeholder="${wait ? 'Skäl om du avslår. Användaren ser det.' : 'Källa: en länk, en bok eller ett arkiv'}"></div>
    <div class="item-actions">${wait ? btn('release', 'Visa för alla', true) + btn('reject', 'Avslå') : btn('confirm', 'Bekräfta med källan', true) + btn('leave', 'Går inte att bekräfta') + btn('reject', 'Ta bort för alla')}</div></div>`;
}
export function queueCard({ list, loading, error }) {
  const wait = (list || []).filter((s) => s.status === 'pending'), facts = (list || []).filter((s) => s.status === 'approved');
  const part = (key, title, about, items) => (items.length ? `<h3 class="rev-head"><span>${title}</span> <span class="badge">${items.length}</span></h3><p class="meta">${about}</p>${shortList(key, items.map(queueItem), 5)}` : '');
  return `<div class="card" id="places-queue"><div class="card-head"><h2>Platser att granska</h2><button type="button" class="link inline" data-rev="load">${list ? 'Uppdatera' : 'Visa'}</button></div>
    ${loading ? '<p class="meta">Hämtar…</p>' : ''}${error ? `<p class="meta err">${x.esc(error)}</p>` : ''}
    ${part('ko-visa', 'Får den visas?', 'De här syns inte förrän du har bestämt dig. Att något inte går att bekräfta är inget skäl att avslå.', wait)}
    ${part('ko-kolla', 'Stämmer det?', 'De här syns redan för alla, märkta Inte verifierad. Ta dem när du har tid.', facts)}
    ${list && !list.length ? '<p class="meta">Inget väntar.</p>' : ''}${list ? '' : '<p class="meta">Här hamnar det som inte går att avgöra automatiskt.</p>'}</div>`;
}
