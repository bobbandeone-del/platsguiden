// Mejlen till köpare och skapare. Svenska till den som har appen på svenska, annars engelska.
import { buyerTerms, plain, FIRM, TERMS } from './villkor.js';

const when = (ms, lang) => new Date(ms).toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Stockholm' });
const money = (d, lang) => { const c = d.charged || { amount: d.total, currency: 'sek' }; return new Intl.NumberFormat(lang === 'sv' ? 'sv-SE' : 'en-GB', { style: 'currency', currency: c.currency.toUpperCase() }).format(c.amount / 100); };
const T = {
  sv: {
    details: (d) => `Köp: ${d.title}\nBelopp: ${money(d, 'sv')}, inklusive moms${d.vat ? ` ${money({ total: d.vat }, 'sv')}` : ''}\nKöpt: ${when(d.boughtAt, 'sv')}\nKöpnummer: ${d.sale}`,
    order: (d) => [`Ditt köp: ${d.title}`, `Tack för ditt köp.\n\n${T.sv.details(d)}\n\n${d.gift ? `Presentkortet finns här: ${d.url}\nDu har godkänt att ångerrätten upphör när mottagaren öppnar presenten. ` : `Öppna det här: ${d.url}\n`}Du kan ångra köpet i 14 dagar så länge innehållet inte är öppnat. Det gör du på samma sida.`],
    start: (d) => [`Du har öppnat ${d.title}`, `Du öppnade det du köpte ${when(d.at, 'sv')}. Du godkände att innehållet levererades direkt och att ångerrätten därmed upphörde.\n\n${T.sv.details(d)}\n\nÄr det något fel på innehållet kan du klaga även efter att du har öppnat det.`],
    regret: (d) => [`Du har ångrat köpet av ${d.title}`, `Vi tog emot din ånger ${when(d.at, 'sv')}. Hela beloppet betalas tillbaka till samma betalsätt.\n\n${T.sv.details(d)}`],
    stop: (d) => [`Din tur är stoppad: ${d.title}`, `Turen går inte längre att köpa eller öppna, från ${when(d.at, 'sv')}.\n\nSkäl: ${d.reason}\n\n${d.refund ? 'Köparna får pengarna tillbaka, och du får ingen andel för de köpen.' : 'Din andel för turen hålls inne medan det utreds, i högst 30 dagar.'} Dina andra turer påverkas inte.\n\nBeslutet är fattat av en människa. Tycker du att det är fel kan du svara inom 14 dagar till ${FIRM.email} och begära ny prövning. Du kan också vända dig till domstol. Se punkt 8 i villkoren för dig som säljer.`],
    cap: (d) => ['Du har nått taket för i år', `Du har nått det tillfälliga taket på ${d.limit / 100} kr per kalenderår. Därför är försäljningen pausad för: ${d.titles.join(', ')}.\n\nPengarna du har tjänat betalas ut som vanligt. De som redan har köpt behåller tillgången, och du kan alltid lägga upp gratis turer.`],
    terms: 'KÖPVILLKOREN SOM GÄLLER FÖR DITT KÖP, VERSION',
  },
  en: {
    details: (d) => `Purchase: ${d.title}\nAmount: ${money(d, 'en')}, including VAT${d.vat ? ` ${money({ total: d.vat }, 'en')}` : ''}\nBought: ${when(d.boughtAt, 'en')} (Swedish time)\nPurchase number: ${d.sale}`,
    order: (d) => [`Your purchase: ${d.title}`, `Thank you for your purchase.\n\n${T.en.details(d)}\n\n${d.gift ? `The gift card is here: ${d.url}\nYou have agreed that the right of withdrawal ends when the recipient opens the gift. ` : `Open it here: ${d.url}\n`}You can withdraw from the purchase for 14 days as long as the content has not been opened. You do that on the same page.`],
    start: (d) => [`You have opened ${d.title}`, `You opened your purchase on ${when(d.at, 'en')} (Swedish time). You agreed that the content was delivered at once and that the right of withdrawal ended.\n\n${T.en.details(d)}\n\nIf something is wrong with the content you can complain even after opening it.`],
    regret: (d) => [`You have withdrawn from the purchase of ${d.title}`, `We received your withdrawal on ${when(d.at, 'en')} (Swedish time). The full amount is refunded to the same payment method.\n\n${T.en.details(d)}`],
    stop: (d) => [`Your tour has been stopped: ${d.title}`, `The tour can no longer be bought or opened, from ${when(d.at, 'en')} (Swedish time).\n\nReason: ${d.reason}\n\n${d.refund ? 'Buyers get their money back, and you get no share for those purchases.' : 'Your share for the tour is held while this is investigated, for at most 30 days.'} Your other tours are not affected.\n\nThe decision was made by a person. If you think it is wrong you can reply within 14 days to ${FIRM.email} and ask for a new review. You can also go to court. See section 8 of the terms for sellers.`],
    cap: (d) => ['You have reached this year\'s cap', `You have reached the temporary cap of SEK ${d.limit / 100} per calendar year. Sales are therefore paused for: ${d.titles.join(', ')}.\n\nThe money you have earned is paid out as usual. Those who have already bought keep their access, and you can always publish free tours.`],
    terms: 'THE TERMS THAT APPLY TO YOUR PURCHASE, VERSION',
  },
};
export function letter(kind, lang, data) {
  const l = lang === 'sv' ? 'sv' : 'en', [subject, body] = T[l][kind](data);
  const foot = `${FIRM.name}, ${[FIRM.org, FIRM.address, FIRM.email, FIRM.phone].filter(Boolean).join(', ')}`;
  return { subject, text: `${body}\n\nStoriway\n${foot}${kind === 'order' ? `\n\n\n${T[l].terms} ${TERMS}\n\n${plain(buyerTerms(l))}` : ''}\n` };
}
