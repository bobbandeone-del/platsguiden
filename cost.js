// Vad en utflykt kostar per person i inträden. Det finns ingen öppen källa med aktuella priser för alla ställen, så ordningen är:
// 1) uppgiften på kartan (OpenStreetMap: fee och charge), 2) ett vanligt pris för den sortens ställe, 3) okänt.
// Vanliga priser är uppskattade för en vuxen i Sverige (jan 2027) och ska alltid visas som "ca". Belopp räknas i kronor.

const FREE = /lekplats|badplats|strand|bibliotek|kyrka|ruin|fornborg|fornlämning|utsikt|nationalpark|naturreservat|^natur|vattenfall|fyr\b|monument|minnes|runsten|filmplats|butik|marknad|mejeri|biodlare|oljepress|hantverk|galleri|skatepark|fågeltorn|loppis|trädgård/i;
const USUAL = [
  [/höghöjd/i, 350], [/zipline/i, 300], [/trampolin/i, 200], [/laserspel/i, 160], [/paintball/i, 350], [/gokart/i, 250], [/escape/i, 280], [/klättring/i, 180], [/racket/i, 150], [/minigolf/i, 90],
  [/skidbacke/i, 400], [/spelhall/i, 150], [/gaming/i, 100], [/brädspel/i, 100], [/ridning/i, 400], [/kajak/i, 250], [/^spa$/i, 400], [/biograf/i, 150], [/teater/i, 350],
  [/nöjespark/i, 550], [/djurpark/i, 350], [/badland/i, 300], [/akvarium/i, 300], [/lekland/i, 200], [/friluftsmuseum/i, 150], [/muse/i, 180],
  [/bowling/i, 150], [/simhall/i, 130], [/isbana/i, 80], [/slott|borg|fästning|herrgård/i, 150], [/kloster/i, 80], [/bryggeri|vingård|destilleri/i, 250],
  [/restaurang/i, 180], [/pub/i, 120], [/kafé|glass/i, 80],
];
// Ungefärliga kurser. De används bara för att jämföra mot maxpriset och visa ett cirkabelopp.
const RATE = { SEK: 1, NOK: 1, DKK: 1.5, EUR: 11, USD: 10, GBP: 13, PLN: 2.6, CHF: 12, BRL: 2, CNY: 1.4, INR: 0.11 };
const SIGN = { kr: 'SEK', '€': 'EUR', euro: 'EUR', $: 'USD', '£': 'GBP', zł: 'PLN' };

// "150 SEK", "€12.50", "adult 120 SEK; child 60 SEK" → det högsta beloppet i kronor. Annars null.
export function readCharge(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/(€|\$|£)?\s*(\d+(?:[.,]\d{1,2})?)\s*([A-Z]{3}\b|kr\b|euro\b|zł|€|£)?/g)) {
    const code = m[1] || m[3], rate = RATE[SIGN[code] || code];
    if (rate) out.push(Number(m[2].replace(',', '.')) * rate);
  }
  return out.length ? Math.round(Math.max(...out)) : null;
}
// { sek, sure } eller null när priset är okänt. sure = uppgiften står på kartan.
export function costOf(x) {
  if (x.fee === 'no') return { sek: 0, sure: true };
  const charge = readCharge(x.charge);
  if (charge != null) return { sek: charge, sure: true };
  const kind = x.kind || '';
  if (x.fee !== 'yes' && (FREE.test(kind) || x.own)) return { sek: 0, sure: false };
  const usual = USUAL.find(([re]) => re.test(kind));
  return usual ? { sek: usual[1], sure: false } : null;
}
// Ryms stället? limit: 'free', högsta pris i kronor, eller 0 för ingen gräns. Okänt pris duger inte när allt ska vara gratis.
export const withinCost = (cost, limit, spent = 0) => (!limit ? true : limit === 'free' ? cost?.sek === 0 : spent + (cost?.sek || 0) <= limit);

export const COST_LEVELS = [100, 200, 300, 500];
// Jämna belopp i andra valutor, räknat från kronorna i COST_LEVELS.
const PER_100 = { SEK: 100, EUR: 10, USD: 10, PLN: 40, BRL: 50, CNY: 70, INR: 900 };
export const inMoney = (sek, code) => { const v = (sek * (PER_100[code] || 10)) / 100; return v < 20 ? Math.round(v) : Math.round(v / 5) * 5; };
export const toSek = (n, sign, code) => Math.round(n * (/^(kr|sek)/i.test(sign) ? 1 : /^(€|eur)/i.test(sign) ? 100 / PER_100.EUR : /^(\$|usd|doll)/i.test(sign) ? 100 / PER_100.USD : 100 / (PER_100[code] || 10)));

// Meningarna under förslaget. money skriver ett belopp i kronor i användarens valuta.
export function costNotes(stops, { money, kids = false, food = false }) {
  const costs = stops.map((x) => x.cost), sum = costs.reduce((a, c) => a + (c?.sek || 0), 0), unknown = costs.some((c) => !c);
  const out = [];
  if (sum) out.push(`Inträden: ca ${money(sum)} per person.`);
  else if (!unknown) out.push('Det ska inte kosta något inträde.');
  if (unknown) out.push('Något av ställena saknar prisuppgift.');
  if (sum && kids) out.push('Det gäller en vuxen, barn betalar ofta mindre.');
  if (food) out.push('Maten är inte medräknad.');
  out.push('Kolla priset innan ni åker.');
  return out;
}
