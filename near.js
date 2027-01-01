// Närmaste restaurang, rastplats, affär med mera i körläget: vad som går att fråga efter, hur det känns igen
// i det man säger, och om stället är öppet när man kommer fram. Sökningen och rösten ligger i app.js (findNear).

// label: på knappen. kind: det som sägs. q: sökning i OpenStreetMap. km: hur långt bort sökningen går, steg för steg.
// say: orden på svenska, engelska och tyska. Övriga språk görs om till svenska i hear (lang/).
// Ikoner som bara finns här, i samma stil som i icons.js.
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const FUEL = svg('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M2.5 21h13M6.5 6.5h5v4h-5zM14 12h1.5a2 2 0 0 1 2 2v3a1.7 1.7 0 0 0 3.4 0V9.5L17.5 6"/>');
export const LESS = svg('<path d="M5 12h14"/>');
const TOWN = [2, 8, 30], ROAD = [15, 50];
export const NEAR = {
  mat: { ic: 'food', label: 'Mat', kind: 'Restaurang', q: ['[amenity~"^(restaurant|fast_food)$"][name]'], osm: 'amenity=restaurant', km: TOWN, hours: true,
    say: /restaurang|\bmatställe|hamburg|pizz|snabbmat|\blunch|\bmiddag\b|hungrig|(äta|lite|någon|hitta) mat\b|något att äta|restaurant|fast ?food|something to eat|\bhungry|hunger|etwas zu essen/i },
  rast: { ic: 'park', label: 'Rastplats', kind: 'Rastplats', q: ['[highway~"^(rest_area|services)$"]'], osm: 'q=rest+area', km: ROAD,
    say: /rastplats|rastställe|\brasta\b|rest (area|stop)|service area|rastplatz|raststätte|rasthof/i },
  affar: { ic: 'bag', label: 'Affär', kind: 'Affär', q: ['[shop~"^(supermarket|convenience|general)$"]'], osm: 'q=supermarket', km: TOWN, hours: true,
    say: /\baffär(en)?\b|mataffär|matbutik|livsmedel|närbutik|\bbutik(en)?\b|supermarket|grocery|convenience store|\bshop\b|\bstore\b|supermarkt|lebensmittel|\bladen\b/i },
  tanka: { svg: FUEL, label: 'Tanka', kind: 'Bensinmack', q: ['[amenity=fuel]'], osm: 'amenity=fuel', km: [5, 15, 40], hours: true,
    say: /\btanka\b|\bmack(en)?\b|bensin|diesel|gas station|petrol|\bfuel\b|tankstelle|\btanken\b/i },
  ladda: { ic: 'bolt', label: 'Ladda', kind: 'Laddstolpe', q: ['[amenity=charging_station]'], osm: 'amenity=charging_station', km: [5, 15, 40],
    say: /laddstolp|laddstation|laddare|ladda( bilen)?\b|charging|\bcharger|charge the car|ladesäule|ladestation|\baufladen\b/i },
  wc: { ic: 'wc', label: 'Toalett', kind: 'Toalett', q: ['[amenity=toilets]', '[highway~"^(rest_area|services)$"][toilets=yes]'], osm: 'amenity=toilets', km: TOWN,
    say: /toalett|\btoa\b|\bwc\b|kissa|kissnödig|toilet|restroom|bathroom|toilette/i },
  fika: { ic: 'cup', label: 'Kafé', kind: 'Kafé', q: ['[amenity=cafe][name]'], osm: 'amenity=cafe', km: TOWN, hours: true,
    say: /\bkafé|\bcafé|\bcafe\b|\bfika\b|\bkaffe\b|\bcoffee|\bkaffee/i },
};
export const NEAR_FIRST = ['mat', 'rast', 'affar'], NEAR_MORE = ['tanka', 'ladda', 'wc', 'fika'];

// "Närmaste restaurang", "var finns en mack", "jag behöver tanka". Ordet ensamt räcker också, men en fråga som
// "vem byggde restaurangen" är en fråga om platsen och inte en sökning.
const SEEK = /närm(a|e)?st|närheten|\bnära\b|hitta|\bsök|letar?\b|finns|ligger|behöver|måste|\bvill\b|\bska\b|hungrig|nödig|nästa|\bnear|closest|\bfind\b|\bvar kan\b|where('s| is| can)|\bneed\b|\bwant\b|hungry|nächst|\bnahe|\bfinde?\b|\bsuche\b|\bwo\b|brauche|möchte|hunger/i;
const ABOUT = /\b(vem|när|varför|historia\p{L}*|byggde\p{L}*|hette|who|when|why|history|wer|wann|warum|geschichte)(?!\p{L})/iu;
export function nearKind(text) {
  const t = String(text || '').trim();
  if (ABOUT.test(t) || (!SEEK.test(t) && t.split(/\s+/).length > 2)) return '';
  // Det ord som sägs först gäller: "närmaste mack med toalett" är en mack.
  return Object.keys(NEAR).map((k) => [k, t.search(NEAR[k].say)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] || '';
}

// Öppettider i OpenStreetMaps format, de vanliga formerna. Går de inte att tolka säkert blir svaret null: vet inte.
// Annars { open, until }, där until är "22:00" eller "" när det är öppet dygnet runt.
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export function openAt(hours, date) {
  const h = String(hours || '').trim();
  if (!h) return null;
  if (/^(Mo-Su\s+)?(24\/7|00:00-24:00)$/.test(h)) return { open: true, until: '' };
  const week = DAYS.map(() => []);
  for (const rule of h.replace(/(\d\d:\d\d)\s*,\s*(?=[A-Z])/g, '$1;').split(';').map((x) => x.trim()).filter(Boolean)) {
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)*)(off|closed|(?:\d?\d:\d\d\s*-\s*\d\d:\d\d\s*,?\s*)+)$/);
    if (!m) return null;
    const on = new Set();
    for (const part of m[1].split(',').map((x) => x.trim()).filter(Boolean)) {
      if (part === 'PH') continue; // appen vet inte när det är helgdag
      const [a, b = a] = part.split('-').map((x) => DAYS.indexOf(x.trim()));
      if (a < 0 || b < 0) return null;
      for (let i = a; ; i = (i + 1) % 7) { on.add(i); if (i === b) break; }
    }
    if (!m[1].trim()) DAYS.forEach((_, i) => on.add(i));
    const min = (x) => { const [a, b] = x.trim().split(':').map(Number); return a * 60 + b; };
    const spans = /^(off|closed)$/.test(m[2]) ? [] : m[2].split(',').filter((x) => x.trim()).map((x) => { const [a, b] = x.split('-').map(min); return [a, b <= a ? b + 1440 : b]; });
    for (const i of on) week[i] = spans;
  }
  const day = (date.getDay() + 6) % 7, now = date.getHours() * 60 + date.getMinutes();
  // Gårdagens tider räknas med: en krog som stänger klockan två är öppen efter midnatt.
  const hit = [...week[day].map(([a, b]) => [a, b]), ...week[(day + 6) % 7].map(([a, b]) => [a - 1440, b - 1440])].find(([a, b]) => now >= a && now < b);
  if (!hit) return { open: false, until: '' };
  const e = hit[1] % 1440;
  return { open: true, until: `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}` };
}
