// Valutan och prisnivåerna för varje språk. Varje rad är satt för sig med jämna belopp, inte omräknad från kronor,
// men samma nivå är ungefär lika mycket värd överallt, så att det inte lönar sig att byta språk för att köpa.
// Nivåerna motsvarar varandra: den sjunde är 99 kr, 9 $, 9 € och så vidare. En tur sparar nivån i kronor.
// Samma tabell finns i appen och på servern (PR 17) och måste vara lika. Riktiga intäkter på kontosidan är i kronor (money i lang.js).
const EUR = ['EUR', [3, 4, 5, 6, 7, 8, 9, 12, 15, 19, 25, 29, 39, 49]], USD = ['USD', EUR[1]];
export const PRICES = {
  sv: ['SEK', [29, 39, 49, 59, 69, 79, 99, 129, 149, 199, 249, 299, 399, 499]],
  en: USD, ar: USD, de: EUR, es: EUR, fr: EUR,
  pl: ['PLN', [12, 15, 19, 25, 29, 35, 39, 49, 59, 79, 99, 119, 159, 199]],
  pt: ['BRL', [15, 19, 25, 29, 35, 39, 49, 65, 79, 99, 129, 149, 199, 249]],
  zh: ['CNY', [18, 25, 32, 38, 45, 52, 65, 85, 98, 128, 158, 198, 258, 318]],
  hi: ['INR', [249, 349, 449, 549, 649, 749, 899, 1199, 1349, 1799, 2249, 2699, 3599, 4499]],
};
export const START = 6; // nivån som visas först
// Skaparen och Storiway delar lika på det som är kvar efter moms och kortavgift, som i firebase/functions/sales.js.
// Kortavgiften är ungefärlig: Stripes pris i Sverige (dec 2026), 1,80 kr plus en andel av priset. Andelen är 1,5 % för EU-kort,
// 3,15 % för andra kort och 2 % till vid växling till kronor. Exemplen räknar med växling när priset inte är i kronor.
const VAT = 0.25, SHARE = 0.5, FEE = { SEK: 0.015, EUR: 0.035 }, OTHER = 0.0515, FIXED = 1.8;
export const split = (price, lang) => {
  const [currency, levels] = PRICES[lang], sek = PRICES.sv[1][levels.indexOf(price)];
  const net = price / (1 + VAT), fee = price * ((FEE[currency] ?? OTHER) + FIXED / sek), you = Math.floor((net - fee) * SHARE * 100) / 100;
  return { you, us: net - fee - you, vat: price - net, fee };
};
// Summor i exemplen rundas nedåt till två siffror: 2 217 blir 2 200. Då lovar de aldrig för mycket.
export const even = (n) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.floor(n / p) * p; };

const LOCALE = { sv: 'sv-SE', en: 'en-GB', pt: 'pt-BR', zh: 'zh-CN', ar: 'ar-u-nu-latn' };
export const locale = (lang) => LOCALE[lang] || lang;
export const cash = (lang, currency) => (n, d = 0) => new Intl.NumberFormat(locale(lang), { style: 'currency', currency, currencyDisplay: currency === 'SEK' ? 'symbol' : 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
// En turs pris (nivån i kronor) i språkets valuta. Ett pris mellan två nivåer visas som nivån under, som i appen.
export const priceOf = (sek, lang) => cash(lang, PRICES[lang][0])(PRICES[lang][1][Math.max(0, PRICES.sv[1].findLastIndex((l) => l <= sek))]);
