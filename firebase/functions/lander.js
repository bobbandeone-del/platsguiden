// Länder där köparen får bo, kontrollerade 29 december 2026 mot landets egen skattemyndighet om inget annat står.
// Här behöver ett svenskt bolag inte registrera sig för moms förrän försäljningen dit når en gräns. Servern stannar i god
// tid innan (max, i kronor med moms, räknat på i år och förra året tillsammans; antal = antal köp).
// Länder som inte finns här är stängda. Lägg bara till ett land när regeln har en källa.
export const EU_LAND = ['at', 'be', 'bg', 'hr', 'cy', 'cz', 'dk', 'ee', 'fi', 'fr', 'de', 'gr', 'hu', 'ie', 'it', 'lv', 'lt', 'lu', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'si', 'es'];
export const OPEN = {
  se: { vat: 0.25 },
  // Svensk moms tills försäljningen till andra EU-länder är 99 680 kr utan moms tillsammans, se EU_LIMIT i sales.js.
  // skatteverket.se/…/troskelvardevidforsaljningtillickebeskattningsbarapersoneriandraeulander
  ...Object.fromEntries(EU_LAND.map((c) => [c, { vat: 0.25 }])),
  no: { vat: 0, max: 35000 },   // 50 000 NOK på tolv månader, merverdiavgiftsloven § 2-1
  us: { vat: 0, max: 600000, antal: 180 }, // delstaterna: minst 100 000 dollar, på flera håll även 200 köp. Källa: branschlistor
  au: { vat: 0, max: 300000 },  // 75 000 AUD på tolv månader, ato.gov.au
  nz: { vat: 0, max: 200000 },  // 60 000 NZD på tolv månader, ird.govt.nz
  sg: { vat: 0, max: 400000 },  // 100 000 SGD om året och 1 miljon SGD i hela världen, iras.gov.sg
  jp: { vat: 0, max: 350000 },  // 10 miljoner yen två år tidigare, nta.go.jp
  th: { vat: 0, max: 300000 },  // 1,8 miljoner baht om året, rd.go.th
  tw: { vat: 0, max: 100000 },  // 600 000 TWD om året, etax.nat.gov.tw
  za: { vat: 0, max: 700000 },  // 2,3 miljoner rand från 1 april 2026, sars.gov.za
  hk: { vat: 0 },               // ingen moms, fstb.gov.hk
};
// Kontrollerade och stängda: Storbritannien och Indien (registrering från första köpet), Schweiz och Liechtenstein (gränsen
// 100 000 franc gäller bolagets försäljning i hela världen), Kanada (Saskatchewan och Manitoba har ingen gräns), Brasilien (nya regler 2027).

// countries i config/sales: true = alla i listan, ['se', 'no'] = bara de, { se: 0.25 } = egna satser utan gräns. Saknas = null.
export function openLands(c) {
  const v = c?.countries;
  if (v === true) return OPEN;
  if (Array.isArray(v)) return Object.fromEntries(v.filter((k) => Object.hasOwn(OPEN, k)).map((k) => [k, OPEN[k]]));
  return v ? Object.fromEntries(Object.entries(v).map(([k, r]) => [k, typeof r === 'number' ? { vat: r } : r])) : null;
}
