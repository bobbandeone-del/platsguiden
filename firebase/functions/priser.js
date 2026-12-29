// Prisnivåerna i varje valuta. Se priser.js i appen. Servern bestämmer vad som dras, appen visar bara samma tabell.
const EUR = ['EUR', [3, 4, 5, 6, 7, 8, 9, 12, 15, 19, 25, 29, 39, 49]], USD = ['USD', EUR[1]];
export const PRICES = {
  sv: ['SEK', [29, 39, 49, 59, 69, 79, 99, 129, 149, 199, 249, 299, 399, 499]],
  en: USD, ar: USD, de: EUR, es: EUR, fr: EUR,
  pl: ['PLN', [12, 15, 19, 25, 29, 35, 39, 49, 59, 79, 99, 119, 159, 199]],
  pt: ['BRL', [15, 19, 25, 29, 35, 39, 49, 65, 79, 99, 129, 149, 199, 249]],
  zh: ['CNY', [18, 25, 32, 38, 45, 52, 65, 85, 98, 128, 158, 198, 258, 318]],
  hi: ['INR', [249, 349, 449, 549, 649, 749, 899, 1199, 1349, 1799, 2249, 2699, 3599, 4499]],
};
const BY_CURRENCY = Object.fromEntries(Object.values(PRICES).map(([c, l]) => [c.toLowerCase(), l]));
// Priset i köparens valuta, eller undefined om nivån eller valutan inte finns.
export const priceIn = (sek, currency) => (Object.hasOwn(BY_CURRENCY, currency) ? BY_CURRENCY[currency][PRICES.sv[1].indexOf(sek)] : undefined);
