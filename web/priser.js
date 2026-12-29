// Valutan och prisnivåerna för varje språk. Varje rad är satt för sig med jämna belopp, inte omräknad från kronor.
// Nivåerna motsvarar varandra: den sjunde är 99 kr, 9 $, 9 € och så vidare. Används i exemplen, inte vid köp.
// Riktiga intäkter på kontosidan är i kronor (money i lang.js), eftersom köpen än så länge är byggda i kronor.
const EUR = ['EUR', [3, 4, 5, 6, 7, 8, 9, 12, 15, 19, 25, 29, 39, 49]], USD = ['USD', EUR[1]];
export const PRICES = {
  sv: ['SEK', [29, 39, 49, 59, 69, 79, 99, 129, 149, 199, 249, 299, 399, 499]],
  en: USD, ar: USD, de: EUR, es: EUR, fr: EUR,
  pl: ['PLN', [12, 15, 19, 25, 29, 35, 39, 49, 59, 79, 99, 119, 159, 199]],
  pt: ['BRL', [15, 19, 25, 29, 35, 39, 49, 65, 79, 99, 129, 149, 199, 249]],
  zh: ['CNY', [18, 28, 38, 45, 48, 58, 68, 88, 98, 138, 168, 198, 268, 348]],
  hi: ['INR', [199, 249, 299, 349, 399, 499, 599, 799, 999, 1299, 1499, 1999, 2499, 2999]],
};
export const START = 6; // nivån som visas först
// Skaparens del av priset, samma uppdelning som split() i firebase/functions/sales.js.
const VAT = 0.25, SHARE = 0.7;
export const split = (price) => { const net = price / (1 + VAT), you = Math.round(net * SHARE * 100) / 100; return { you, us: net - you, vat: price - net }; };
// Summor i exemplen rundas nedåt till två siffror: 2 217 blir 2 200. Då lovar de aldrig för mycket.
export const even = (n) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.floor(n / p) * p; };
