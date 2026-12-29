// Prisnivåerna i varje valuta. Se priser.js i appen. Servern bestämmer vad som dras, appen visar bara samma tabell.
const EUR = ['EUR', [3, 4, 5, 6, 7, 8, 9, 12, 15, 19, 25, 29, 39, 49]], USD = ['USD', EUR[1]];
export const PRICES = {
  sv: ['SEK', [29, 39, 49, 59, 69, 79, 99, 129, 149, 199, 249, 299, 399, 499]],
  en: USD, ar: USD, de: EUR, es: EUR, fr: EUR,
  pl: ['PLN', [12, 15, 19, 25, 29, 35, 39, 49, 59, 79, 99, 119, 159, 199]],
  pt: ['BRL', [15, 19, 25, 29, 35, 39, 49, 65, 79, 99, 129, 149, 199, 249]],
  zh: ['CNY', [18, 28, 38, 45, 48, 58, 68, 88, 98, 138, 168, 198, 268, 348]],
  hi: ['INR', [199, 249, 299, 349, 399, 499, 599, 799, 999, 1299, 1499, 1999, 2499, 2999]],
};
const BY_CURRENCY = Object.fromEntries(Object.values(PRICES).map(([c, l]) => [c.toLowerCase(), l]));
// Priset i köparens valuta, eller undefined om nivån eller valutan inte finns.
export const priceIn = (sek, currency) => (Object.hasOwn(BY_CURRENCY, currency) ? BY_CURRENCY[currency][PRICES.sv[1].indexOf(sek)] : undefined);
