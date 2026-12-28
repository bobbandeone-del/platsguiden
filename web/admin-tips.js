// Förslagen på adminsidan. Fasta regler på de riktiga siffrorna. Gränserna finns för att inte ge råd på för lite underlag.
//   level: now = något står still, soon = värt att göra snart, idea = förslag
const kr = (ore) => `${Math.round(ore / 100).toLocaleString('sv-SE')} kr`;
const pct = (x) => `${Math.round(x * 100)} %`;
const DAY = 86400000;
const some = (n, one, more) => `${n} ${n === 1 ? one : more}`;

// d = svaret från adminOverview, year = summan för de senaste tolv månaderna (sums i admin.js)
export function tips(d, year) {
  const out = [], add = (level, title, why) => out.push({ level, title, why });
  const { users, tours } = d, open = d.state.sales === 'open';
  const rated = (t) => t.sum / t.count;

  if (d.stuck.n) add('now', 'Kontrollera utbetalningarna till skaparna', `${some(d.stuck.n, 'utbetalning', 'utbetalningar')} på ${kr(d.stuck.amount)} har inte gått igenom på mer än tre dagar. Titta om det finns pengar på Stripe-kontot.`);
  if (d.disputes) add('now', 'Svara på bestridda köp hos Stripe', `${some(d.disputes, 'köpare har', 'köpare har')} bestridit sin betalning hos banken. Svarar du inte förlorar du ofta pengarna.`);

  if (year.api > 0 && year.passes > 0 && year.api > year.passes * 0.4) add('soon', 'Sänk potten eller höj priset på Premium', `Röst och AI kostade ${kr(year.api)} medan respass och Premium gav ${kr(year.passes)}. Det är ${pct(year.api / year.passes)} av intäkten.`);
  if (year.sold >= 20 && year.backs / (year.sold + year.backs) > 0.1) add('soon', 'Ta reda på varför köp ångras', `${pct(year.backs / (year.sold + year.backs))} av köpen har betalats tillbaka. Läs betygen på de turer det gäller och se om beskrivningen lovar för mycket.`);
  if (year.out > year.in && year.out > 0) {
    const [name, sum] = Object.entries(year.costs).sort((a, b) => b[1] - a[1])[0];
    add('soon', 'Utgifterna är större än intäkterna', `Senaste tolv månaderna gick det ut ${kr(year.out)} och kom in ${kr(year.in)}. Den största posten är ${name.toLowerCase()}, ${kr(sum)}.`);
  }
  for (const t of tours.filter((x) => x.price > 0 && x.count >= 3 && rated(x) < 3.5).slice(0, 2)) add('soon', `Hjälp skaparen att förbättra ”${t.title}”`, `Turen kostar ${t.price} kr men har ${rated(t).toFixed(1).replace('.', ',')} i betyg av ${t.count}. Vänta med att göra reklam för den.`);

  if (open) for (const t of tours.filter((x) => x.price > 0 && !x.sold && x.at < d.at - 60 * DAY).slice(0, 2)) add('idea', `Prova lägre pris eller kampanj för ”${t.title}”`, `Den har legat ute i ${Math.floor((d.at - t.at) / DAY)} dagar för ${t.price} kr utan att sälja.`);
  for (const t of tours.filter((x) => !x.price && x.count >= 5 && rated(x) >= 4.5).slice(0, 2)) add('idea', `Föreslå skaparen att ta betalt för ”${t.title}”`, `Den är gratis och har ${rated(t).toFixed(1).replace('.', ',')} i betyg av ${t.count}.${open ? '' : ' Det går först när försäljningen har öppnat.'}`);
  const top = d.creators[0], sold = d.creators.reduce((a, c) => a + c.sold, 0);
  if (sold >= 20 && top.sold / sold > 0.5) add('idea', 'Värva fler skapare', `${top.name || 'En skapare'} står för ${pct(top.sold / sold)} av de sålda turerna. Slutar den personen försvinner det mesta av försäljningen.`);
  if (users.total >= 20 && users.active30 / users.total < 0.25) add('idea', 'Få tillbaka dem som har slutat', `Bara ${users.active30} av ${users.total} med konto har använt appen de senaste 30 dagarna.`);
  if (users.prev30 >= 10 && users.new30 < users.prev30 * 0.7) add('idea', 'Färre nya användare än förut', `${users.new30} nya konton de senaste 30 dagarna, mot ${users.prev30} de 30 dagarna innan.`);
  const { saknas = 0, battre = 0, fel = 0 } = d.inbox.reports;
  if (saknas + battre + fel >= 5) add('idea', fel >= saknas + battre ? 'Rätta fel före nya funktioner' : 'Bygg det som användarna ber om', `Olästa synpunkter: ${some(fel, 'fel', 'fel')}, ${saknas} om sådant som saknas och ${battre} om sådant som kan bli bättre.`);
  if (!d.ledger.some((r) => r.kind === 'out')) add('idea', 'Lägg in dina fasta utgifter', 'Domän, reklam och bokföring syns inte av sig själva. Lägg in dem under Ekonomi, så blir resultatet rätt.');
  return out;
}
