// Priset i köparens valuta. En tur har en prisnivå, sparad som priset i kronor (29, 39 ... 499). Samma nivå har ett eget jämnt
// belopp i varje valuta. Tabellen finns på tre ställen som måste vara lika (testas i firebase/functions/test): här,
// firebase/functions/priser.js (som bestämmer vad som dras) och web/priser.js (hemsidan).
const EUR = ['EUR', [3, 4, 5, 6, 7, 8, 9, 12, 15, 19, 25, 29, 39, 49]], USD = ['USD', EUR[1]];
export const PRICES = {
  sv: ['SEK', [29, 39, 49, 59, 69, 79, 99, 129, 149, 199, 249, 299, 399, 499]],
  en: USD, ar: USD, de: EUR, es: EUR, fr: EUR,
  pl: ['PLN', [12, 15, 19, 25, 29, 35, 39, 49, 59, 79, 99, 119, 159, 199]],
  pt: ['BRL', [15, 19, 25, 29, 35, 39, 49, 65, 79, 99, 129, 149, 199, 249]],
  zh: ['CNY', [18, 25, 32, 38, 45, 52, 65, 85, 98, 128, 158, 198, 258, 318]],
  hi: ['INR', [249, 349, 449, 549, 649, 749, 899, 1199, 1349, 1799, 2249, 2699, 3599, 4499]],
};
const LOCALE = { sv: 'sv-SE', en: 'en-GB', pt: 'pt-BR', zh: 'zh-CN', ar: 'ar-u-nu-latn' }, SHARE = 0.5;
let lang = () => 'sv';
export const usePrices = (fn) => { lang = fn; };
const mine = () => PRICES[lang()] || PRICES.en;
export const levels = PRICES.sv[1];
export const currency = () => mine()[0];
export const cash = (n, code = currency()) => new Intl.NumberFormat(LOCALE[lang()] || lang(), { style: 'currency', currency: code, currencyDisplay: code === 'SEK' ? 'symbol' : 'narrowSymbol', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
// Priset i språkets valuta. Ett pris mellan två nivåer finns inte på riktigt, men visas då som nivån under.
const amount = (sek) => mine()[1][Math.max(0, levels.findLastIndex((l) => l <= sek))];
// Ett belopp i kronor, ungefär i språkets valuta. Räknat från nivån 99 kr.
export const about = (sek) => (currency() === 'SEK' ? cash(sek) : `${cash(Math.round(amount(99) * sek / 99))} (${cash(sek, 'SEK')})`);
export const priceOf = (sek) => cash(amount(sek));
// Skaparens del av ett köp: hälften efter moms och kortavgift, samma som split() i firebase/functions/sales.js. Det är ungefär,
// eftersom kortavgiften beror på kortet och skaparen får sin del av de kronor som kommer in när Stripe har växlat.
export const creatorGets = (sek, vat = 0.25) => { const p = amount(sek), fee = p * 0.015 + 1.8 * p / sek; return cash(Math.round((p / (1 + vat) - fee) * SHARE * 100) / 100); };
