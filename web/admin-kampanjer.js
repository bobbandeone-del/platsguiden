// Fliken Kampanjer på adminsidan (admin.js laddar den). Här styr ägaren alla kampanjer: på och av, rabatt och datum.
// Reglerna finns i campaigns.js, en kopia av serverns fil. Servern (saveCampaigns) kontrollerar allt igen.
import { addDays, CALENDAR, dayOf, midnight, schedule, settingsOf, update, cut, MIN_PCT, MAX_PCT, MAX_LEN } from './campaigns.js';

const CSS = `
.kamp > * + * { margin-top: 28px; }
.kamp .panel :is(h2, h3) + p { margin-top: 6px; }
.kamp .panel { background: #fff; border-radius: 20px; padding: clamp(18px, 2.5vw, 28px); }
.kamp .now { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px 32px; }
.kamp .now p { margin-top: 4px; color: var(--soft); }
.kamp .sw { display: inline-flex; align-items: center; gap: 12px; font-weight: 700; min-height: 44px; cursor: pointer; }
.kamp .sw input { appearance: none; min-height: 0; padding: 0; border: 0; width: 52px; height: 30px; flex: none; margin: 0; border-radius: 30px; background: #9fb3b5; position: relative; cursor: pointer; transition: background .15s; }
.kamp .sw input::after { content: ""; position: absolute; inset: 3px auto 3px 3px; width: 24px; border-radius: 50%; background: #fff; transition: transform .15s; }
.kamp .sw input:checked { background: var(--teal); } .kamp .sw input:checked::after { transform: translateX(22px); }
.kamp .r { display: grid; grid-template-columns: minmax(200px, 1.1fr) minmax(290px, 1.5fr) 110px minmax(200px, 1.2fr); gap: 10px 24px; align-items: center; padding: 18px 0; border-top: 1px solid var(--line); }
.kamp .r:first-of-type { border-top: 0; }
.kamp .r.off .d, .kamp .r.off .p, .kamp .r.off .e { opacity: .55; }
.kamp .d { display: flex; align-items: center; gap: 8px; }
.kamp :is(.d, .p, .new) input { font: inherit; font-size: 16px; color: inherit; background: #fff; border: 1.5px solid #9fb3b5; border-radius: 10px; padding: 9px 10px 7px; min-height: 44px; }
.kamp .d input { width: 100%; max-width: 160px; } .kamp .p input { width: 72px; }
.kamp .e { font-size: 15px; line-height: 1.45; color: var(--soft); } .kamp .e b { color: var(--ink); }
.kamp .note { grid-column: 1 / -1; font-size: 15px; background: #fdf0d8; border-radius: 10px; padding: 10px 14px 8px; margin: 0; }
.kamp .new { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin-top: 16px; } .kamp .new label { font-weight: 650; font-size: 15px; } .kamp .new input { display: block; margin-top: 4px; }
.kamp .save { position: sticky; bottom: 0; background: var(--paper); padding: 14px 0; display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; } .kamp .save .msg { margin: 0; }
.kamp .ex + .small { margin: 8px 0 16px; }
.kamp .ex { display: flex; align-items: center; gap: 10px; margin-top: 12px; } .kamp .ex select { font: inherit; padding: 8px; min-height: 44px; border-radius: 10px; }
@media (max-width: 900px) { .kamp .r { grid-template-columns: 1fr auto; } .kamp .r .d, .kamp .r .e { grid-column: 1 / -1; } .kamp .r .p { grid-row: 1; grid-column: 2; } }`;

const ERR = { pct: `Rabatten ska vara ${MIN_PCT}–${MAX_PCT} procent.`, dates: `Kontrollera datumen. En kampanj kan vara högst ${MAX_LEN} dagar, och slutet måste komma efter starten.`, name: 'Ge den egna kampanjen ett namn.', own: 'Du kan ha högst 20 egna kampanjer.',
  running: 'En kampanj som pågår kan få högre rabatt men inte lägre. Stäng av den om du vill avsluta den.', changed: 'Kampanjerna har ändrats i en annan flik. Ladda om sidan och försök igen.', owner: 'Bara ägaren kan ändra kampanjerna.' };
const day = (ms, year = true) => new Date(ms).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'Europe/Stockholm' });
const kr = (ore) => `${(ore / 100).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kr`;
// Samma uppdelning som split() i firebase/functions/sales.js.
function shares(price, vat) { const total = price * 100, net = Math.round(total / (1 + vat)), creator = Math.round(net * 0.7); return { creator, me: net - creator }; }

export default async function view(el, { fb, call, esc, demo }) {
  let cfg = {}, vat = 0.25;
  if (demo) cfg = update(undefined, { on: true }, midnight('2027-02-01'));
  else {
    const { db, f } = fb, get = async (id) => (await f.getDoc(f.doc(db, 'config', id))).data();
    const [c, s] = await Promise.all([get('campaigns'), get('sales')]);
    cfg = c || {}; vat = s?.vat ?? 0.25;
  }
  // F = det som är ifyllt men inte sparat än.
  const form = () => ({ on: cfg.on === true, list: Object.fromEntries(settingsOf(cfg).map(({ id, on, pct, from, to }) => [id, { on, pct, ...(from ? { from, to } : {}) }])), own: structuredClone(cfg.own || []) });
  let F = form(), example = 99, msg = '', bad = false, dirty = false, busy = false;

  // Så blir kalendern om det ifyllda sparas nu.
  function preview() {
    const now = Date.now();
    try { const next = update(cfg, F, now); return { plan: schedule({ ...next, on: true }, now), error: '' }; } catch (e) { return { plan: null, error: ERR[e.reason] || 'Något är fel i kampanjerna.' }; }
  }
  // Datumfälten visar nästa gång kampanjen körs. Bara månad och dag sparas för de årliga.
  function nextDates(c) {
    const today = dayOf(Date.now()), y = Number(today.slice(0, 4));
    for (const yy of [y - 1, y, y + 1]) {
      const d = c.days ? c.days(yy) : [`${yy}-${c.from}`, `${c.to < c.from ? yy + 1 : yy}-${c.to}`];
      if (d[1] >= today) return d;
    }
    return ['', ''];
  }
  const rowHtml = (c, own, p) => {
    const [from, to] = own ? [c.from, c.to] : nextDates(c), next = p.plan?.find((a) => a.id === c.id && a.end > Date.now());
    const s = shares(cut(example, c.pct), vat), off = !c.on;
    const note = !off && next?.dropped ? `Körs inte ${day(next.wanted)}. Det måste gå 30 dagar efter den förra kampanjen, och då har den här hunnit ta slut.`
      : !off && next?.moved ? `Börjar ${day(next.start)} i stället för ${day(next.wanted, false)}, eftersom det måste gå 30 dagar efter den förra kampanjen.` : '';
    const at = `data-id="${esc(c.id)}"`;
    return `<div class="r ${off ? 'off' : ''}"><label class="sw"><input type="checkbox" role="switch" ${at} data-k="on" ${c.on ? 'checked' : ''}><span>${esc(c.name)}</span></label>
      <div class="d">${c.days ? `<span>${day(midnight(from), false)} – ${day(midnight(to))}<br><span class="small">Datumen räknas ut varje år</span></span>`
    : `<input type="date" ${at} data-k="from" value="${from}" aria-label="${esc(c.name)}, första dagen"><span>–</span><input type="date" ${at} data-k="to" value="${to}" aria-label="${esc(c.name)}, sista dagen">`}</div>
      <label class="p"><input type="number" inputmode="numeric" min="${MIN_PCT}" max="${MAX_PCT}" step="1" ${at} data-k="pct" value="${esc(c.pct ?? '')}" aria-label="${esc(c.name)}, rabatt i procent"> %</label>
      <div class="e">${Number.isInteger(c.pct) ? `Köparen betalar <b>${cut(example, c.pct)} kr</b><br>Kreatören ${kr(s.creator)}, du ${kr(s.me)}` : ''}${own ? `<br><button type="button" class="txtbtn" data-remove="${esc(c.id)}">Ta bort</button>` : ''}</div>
      ${note ? `<p class="note">${note}</p>` : ''}</div>`;
  };
  function status() {
    const now = Date.now(), plan = schedule(cfg, now).filter((c) => !c.dropped && c.end > now), c = plan[0];
    if (cfg.on !== true) return ['Kampanjerna är avstängda', 'Slå på dem, så startar och slutar de av sig själva enligt kalendern.'];
    if (!c) return ['Ingen kampanj är planerad', 'Slå på minst en i kalendern.'];
    return c.start <= now ? [`${c.name} pågår`, `${c.pct} % till och med ${day(c.end - 1)}. Den slutar av sig själv.`] : [`Nästa: ${c.name}`, `${c.pct} % från ${day(c.start)} till och med ${day(c.end - 1)}. Den startar av sig själv.`];
  }
  function draw() {
    const p = preview(), [h, sub] = status(), n = shares(example, vat), focus = document.activeElement?.dataset, sel = focus?.k ? `[data-k="${focus.k}"][data-id="${focus.id}"]` : '';
    el.innerHTML = `<style>${CSS}</style><div class="kamp">
      <div class="panel now"><div><h2>${esc(h)}</h2><p>${esc(sub)}</p></div>
        <label class="sw"><input type="checkbox" role="switch" data-k="master" data-id="" ${F.on ? 'checked' : ''}><span>Automatiska kampanjer</span></label></div>
      <div class="panel"><h3>Varje år</h3>
        <div class="ex"><label for="kamp-ex">Räkna på en tur som kostar</label><select id="kamp-ex">${[29, 49, 99, 199, 499].map((v) => `<option value="${v}" ${v === example ? 'selected' : ''}>${v} kr</option>`).join('')}</select></div>
        <p class="small">Utan kampanj: kreatören ${kr(n.creator)}, du ${kr(n.me)}. Momsen är borträknad, men inte Stripes avgift.</p>
        ${CALENDAR.map((c) => rowHtml({ ...c, ...F.list[c.id] }, false, p)).join('')}</div>
      <div class="panel"><h3>Egna kampanjer</h3><p class="small">Körs en gång, de datum du väljer.</p>
        ${F.own.map((c) => rowHtml(c, true, p)).join('')}
        <form class="new"><label>Namn<input name="name" maxlength="40" required placeholder="T.ex. Födelsedagsrea"></label><button class="btn line">Lägg till</button></form></div>
      <div class="panel"><h3>Det här gäller alltid</h3><p>Rabatten räknas på turens lägsta pris de senaste 30 dagarna, och det går minst 30 dagar mellan två kampanjer. En tur är bara med om kreatören har valt det och den har varit till salu i 30 dagar. Priset gäller alla köpare, även de som har valt att inte se erbjudanden.</p></div>
      <div class="save"><button type="button" class="btn dark" id="kamp-save" ${!dirty || p.error || busy ? 'disabled' : ''}>${busy ? 'Sparar…' : 'Spara ändringar'}</button>
        <p class="msg ${bad || p.error ? 'err' : ''}" role="status">${esc(p.error || msg || (dirty ? 'Ändringarna är inte sparade än.' : demo ? 'Exempel. Inget sparas här.' : ''))}</p></div></div>`;
    if (sel) el.querySelector(sel)?.focus();
  }

  el.onchange = (e) => {
    const { k, id } = e.target.dataset;
    if (e.target.id === 'kamp-ex') { example = Number(e.target.value); return draw(); }
    if (!k) return;
    msg = ''; bad = false; dirty = true;
    if (k === 'master') F.on = e.target.checked;
    else {
      const own = F.own.find((c) => c.id === id), c = own || F.list[id], v = e.target.value;
      if (k === 'on') c.on = e.target.checked;
      if (k === 'pct') c.pct = v === '' ? null : Number(v);
      if (k === 'from' || k === 'to') { if (v) c[k] = own ? v : v.slice(5); }
    }
    draw();
  };
  el.onsubmit = (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim(), from = addDays(dayOf(Date.now()), 1);
    if (!name) return;
    F.own.push({ id: Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join(''), name, from, to: addDays(from, 6), pct: 20, on: false });
    msg = ''; bad = false; dirty = true; draw();
  };
  el.onclick = async (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) { F.own = F.own.filter((c) => c.id !== rm.dataset.remove); msg = ''; dirty = true; return draw(); }
    if (e.target.id !== 'kamp-save' || busy) return;
    busy = true; draw();
    try {
      cfg = demo ? update(cfg, F, Date.now()) : await call('saveCampaigns', { ...F, at: cfg.at || 0 });
      F = form(); dirty = false; bad = false; msg = demo ? 'Så här ser det ut när det är sparat. Inget är ändrat på riktigt.' : 'Sparat.';
    } catch (err) { console.warn('Kampanjer', err); bad = true; msg = ERR[err?.reason || err?.message] || 'Det gick inte att spara. Kontrollera nätet och försök igen.'; }
    busy = false; draw();
  };
  draw();
}
