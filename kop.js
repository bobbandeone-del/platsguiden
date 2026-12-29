// Det som köp av turer (tours.js), presenter (tours-gift.js) och sällskapsspel (games.js) har gemensamt:
// landet där köparen bor, och länken till köpvillkoren. Vilka länder som är öppna står i config/sales.
import { TERMS } from './firebase/functions/villkor.js?v=1';
import { openLands } from './firebase/functions/lander.js?v=1';

export { TERMS };
let lang = () => 'sv';
export const useLang = (fn) => { lang = fn; };
const ELSE = 'xx';
const name = (c) => { try { return new Intl.DisplayNames([lang()], { type: 'region' }).of(c.toUpperCase()); } catch { return c.toUpperCase(); } };
const saved = () => { try { return localStorage.getItem('buy-land'); } catch { return null; } };
const open = (sales) => Object.keys(openLands(sales) || {}).sort((a, b) => name(a).localeCompare(name(b), lang()));
// Telefonens land är bara ett förslag. Köparen ser det och kan ändra.
const guess = (sales) => { const c = (navigator.language || '').split('-')[1]?.toLowerCase(); return open(sales).includes(c) ? c : ''; };
export const buyLand = (sales) => saved() ?? guess(sales);

export function landField(sales) {
  const all = open(sales), now = buyLand(sales);
  if (!all.length) return '';
  return `<label>Land där du bor<select class="tur-in" data-land><option value="">Välj land</option>${all.map((c) => `<option class="no-i18n" value="${c}" ${c === now ? 'selected' : ''}>${name(c)}</option>`).join('')}<option value="${ELSE}" ${now === ELSE ? 'selected' : ''}>Annat land</option></select></label>`;
}
// Texten att visa om köpet inte kan göras härifrån, annars tomt.
export function landStop(sales) {
  if (!open(sales).length) return '';
  const c = buyLand(sales);
  return !c ? 'Välj landet där du bor först.' : open(sales).includes(c) ? '' : 'Försäljningen är inte öppen i ditt land än.';
}
export const termsLine = '<p class="meta"><span>När du köper godkänner du köpvillkoren.</span> <a href="villkor.html" target="_blank" rel="noopener">Läs köpvillkoren</a></p>';
export const buyInfo = (sales) => ({ land: buyLand(sales), lang: lang() });

document.addEventListener('change', (e) => { if (e.target.matches?.('[data-land]')) try { localStorage['buy-land'] = e.target.value; } catch { /* lagringen är avstängd */ } });
