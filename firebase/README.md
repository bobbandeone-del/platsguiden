# Server och försäljning

`firestore.rules` är databasens regler. `functions/` är servern för att köpa och sälja turer:

- `sales.js`: all logik (priser, köp, ånger, återbetalning, utbetalning). Beskrivning överst i filen.
- `index.js`: kopplar logiken till Firebase och Stripe.
- `test/`: `npm install`, starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test`.

Försäljningen är avstängd så länge dokumentet `config/sales` inte finns i databasen. Då syns inget av den i appen.

## Ångerrätt och presenter

- Köparen får hela beloppet tillbaka så länge turen inte är öppnad. Appen säger 14 dagar, servern släpper igenom 19 eftersom fristen räknas från dagen efter köpet och flyttas till nästa vardag. Pengarna till skaparen bokas tidigast efter 20 dagar, och efter 60 dagar vid en ny skapares tre första utbetalningar (Roberts val 29 december 2026, mot risken att en olaglig tur redan är utbetald).
- Samtycket till att ångerrätten upphör ges när turen öppnas och sparas i `receipts`, liksom bekräftelsen på ånger. Köparen kan ladda ner dem. De skickas även med mejl (`mejl.js`, tjänsten Resend). Varje mejl sparas i `mails` tills det är skickat och provas igen varje dag.
- En present godkänns av givaren vid köpet, och bara givaren kan ångra den. Skaparen får sin del när ångertiden har gått även om presenten inte är inlöst (Stripe håller pengar i högst 90 dagar). Presenten har inget slutdatum.

- Tar skaparen bort sitt konto finns köpta turer kvar för köparna, dolda och utan namn. De raderas när alla köpare har haft dem öppna i minst 365 dagar. Det som inte är öppnat eller inlöst finns kvar tills det händer. Skaparens sista pengar betalas ut utan minsta gräns.
- Stoppar en granskare en tur hålls kreatörens pengar för den inne, och ingen kan köpa eller öppna den. Granskaren väljer om alla köp ska betalas tillbaka (då försvinner turen för köparna). Kreatörens andra turer och pengarna för dem påverkas inte. Det sköts av `stopTour`, och det som inte hinns med tas i den dagliga körningen. Är pengar redan utbetalda dras de av på kreatörens kommande försäljning. Säljer hen inget mer står företaget för dem.
- Tillfälligt tak: en skapare får högst 990 kr per kalenderår, räknat på det som betalas ut (`CAP` i `sales.js`). När nästa köp skulle gå över taket pausas försäljningen av den turen. Skapare med land USA, Kanada, Australien eller Singapore har inget tak (`CAP_FREE`). Ändra utan ny kod: sätt `cap` (kronor, 0 = inget tak) eller `capFree` (lista med landskoder) i `config/sales`.
- Häv ett stopp: ta bort `stops/{tur}` i Firestore (eller anropa `stopTour` med `release: true`), och sätt turens `status` till `live`. Återbetalda köp kommer inte tillbaka.

Köpvillkoren och villkoren för skapare finns i `functions/villkor.js` och visas på `villkor.html`. De ligger också i mejlet till köparen. Ändras de: ändra båda språken och höj `TERMS`. Skaparen godkänner en viss version, och den sparas.

## Priser och valutor

- En tur har en av 14 prisnivåer. Den sparas i kronor (29–499), och varje nivå har ett eget jämnt belopp i dollar, euro, zloty, real, yuan och rupier. Appens språk avgör valutan. Tabellen finns i `priser.js`, `firebase/functions/priser.js` och `web/priser.js`; ett test kontrollerar att de är lika. Ändras kronorna måste även listan i `firestore.rules` ändras.
- Stripe växlar till kronor. Skaparen får hälften av det som faktiskt kom in, efter moms och Stripes kortavgift (50/50, Roberts val 29 december 2026), så en ändrad kurs kan aldrig göra att vi betalar ut mer än vi fått. `sales` är alltid i kronor. Vad köparen betalade står i `charged`.
- Är växlingen inte klar när köpet kommer in får köparen turen ändå. Raden märks `settling` och räknas klart i den dagliga körningen, innan något betalas ut.
- Stripe-kontot får bara ha ett bankkonto i kronor. Sätts pengar in i en annan valuta stannar de köpen som `settling` och felet syns i loggen.
- Alla får byta språk när som helst, och då byts även valutan. Därför är beloppen satta så att samma nivå är ungefär lika mycket värd i alla valutor (0,9–1,17 av kronpriset, testas). Kontrollera kurserna i testet någon gång i halvåret. Pris efter land är medvetet valt bort: EU:s regler om geoblockering (2018/302) gör det känsligt att ge olika villkor efter var köparen bor.

## Land och moms

- Köparen väljer landet där hen bor. `countries` i `config/sales` säger vilka länder som är öppna och momssatsen: `{ se: 0.25, de: 0.25 }`. Alla andra får veta att försäljningen inte är öppen där. Land, kortets land och Stripes adress sparas på raden i `sales`.
- Andra EU-länder får ha svensk moms så länge försäljningen dit är högst 99 680 kr utan moms, i år och förra året. Servern stannar vid 95 000 kr (`EU_LIMIT`). Efter anslutning till OSS: sätt `oss: true` och varje lands egen momssats.
- Länder utanför EU har egna gränser och regler. Öppna dem ett i taget när det är klart vad som gäller.

## Slå på försäljningen

Gör allt i Stripes testläge först. Har appen fått en ny adress: byt `appUrl` och lägg till adressen i `origins` i `functions/index.js` innan steg 3. Tillåt bara adresser som är våra.

1. Skapa ett Stripe-konto för företaget och slå på Connect som marknadsplats. Ställ Stripes egna utbetalningar till företaget på manuella, annars kan pengarna till skaparna ta slut på kontot innan de skickas.
2. Lägg `STRIPE_KEY` (hemlig nyckel) i Google Secret Manager. Skapa också `RESEND_KEY` där: nyckeln från mejltjänsten Resend, eller ordet `nej` tills den finns. Skriv aldrig in den i koden.
3. Kör `firebase deploy --only functions:default --project platsguiden` i den här mappen.
4. Skapa en webhook i Stripe till adressen för `stripeEvents`, med händelserna `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created` och `charge.dispute.closed`. Lägg dess hemlighet som `STRIPE_WEBHOOK` och kör steg 3 igen.
5. Slå på kvitton via e-post i Stripe för köp och återbetalningar.
6. Publicera `firestore.rules`. Gör det innan appen med den här koden publiceras, annars misslyckas "Ta bort mitt konto".
7. Skapa `config/sales` i databasen: `test: true`, `on: false`, `vat: 0.25`, `company: "Företagets namn, org.nr och e-post"`. Nu ser bara granskare försäljningen.
8. Prova ett köp, en ånger och en skapare med Stripes testkort.
9. Byt till de riktiga nycklarna, ta bort testköpen i `purchases` och sätt `on: true`.

Med riktiga nycklar säger servern nej till alla köp tills det här finns: `countries` och `mailFrom` (till exempel `Storiway <kop@storiway.com>`) i `config/sales`, en riktig `RESEND_KEY`, och alla uppgifter i `FIRM` i `functions/villkor.js`.

Innan `on: true` ska momsen, köpvillkoren och ångerrätten vara kontrollerade av någon som kan reglerna.

## Avgift för egen inspelad röst och AI:ns genomgång

- `functions/audio.js`: avgiften (149 kr per tur) för att dela eller publicera en tur med egen inspelad röst. Granskare och verifierade kända personer (`verified/{uid}`) betalar inget, och en granskare kan bjuda andra. Den som betalar ser priset i sitt språks valuta. Bara avgiften för att dela med länk eller publicera tas ut: personliga inbjudningar är gratis och gås inte igenom av AI:n.
- `review/check.js`: Gemini går igenom text, bilder och ljud innan någon annan kan öppna en delad eller inskickad tur. AI:n kan bara hålla inne en tur. En person avgör.
- `../web/ljud.js`: ljudet i Cloudflare R2. Vem som får lyssna avgörs av reglerna i databasen.

Allt är avstängt så länge `config/audio` och `config/check` inte finns i databasen.

**Före sammanslagning till `main`:** hinken `storiway-ljud` i Cloudflare R2, med jurisdiktionen EU och utan öppen åtkomst, är skapad 29 december 2026. Ta inte bort den, då misslyckas utläggningen av hela storiway.com. Publicera `firestore.rules`, annars misslyckas "Ta bort mitt konto".

Slå på i den här ordningen:

1. Gör steg 1 till 5 under "Slå på försäljningen", om de inte är gjorda. Avgiften använder samma nycklar och samma webhook.
2. Lägg `GEMINI_KEY` i Google Secret Manager och kör `firebase deploy --only functions:review --project platsguiden`.
3. Skapa `config/check`: `on: true`, `dayCalls: 500`, `perUser: 80`. Ett stopp är ett anrop. Prova med en tur som är bra och en som ska fastna, med ljud från både Android och iPhone.
4. Skapa `config/audio`: `test: true`, `on: false`, `store: true`, `fee: 149`, `vat: 0.25`, `company: "Företagets namn, org.nr och e-post"`. Nu ser bara granskare avgiften. `store` lägger nytt ljud i R2 för alla.
5. Ge turer med egen röst som redan är delade eller publicerade ett dokument `audiofees/{tur}` med `owner`, `free: true` och `at`, annars slutar de att gå att öppna. Granskaren kan göra det i appen med "Bjud på avgiften".
6. Sätt `on: true` i `config/audio`.

När `config/check` slås på går redan delade länkar inte att öppna för andra förrän skaparen har låtit AI:n gå igenom turen. Knappen finns på turens sida.

Bra att veta:

- Reglerna jämför turens `updatedAt`. Den som ändrar appens kod kan byta en bild eller ett ljud utan att ändra den, och då gäller den gamla genomgången. Anmälningar är skyddet mot det. En inskickad tur granskas alltid av en person.
- Stoppar du en betald tur betalas avgiften inte tillbaka av sig själv. Gör det i Stripe.
- En skapare kan skicka in samma tur flera gånger utan ny avgift.
- `fee` måste vara en av prisnivåerna i `functions/priser.js`.
- Den som startar ett gruppspel lägger en kopia av ljudet i spelrummet. Där tas ingen avgift ut, men ett rum har få platser och gäller i sju dagar.
- Inspelningar som redan ligger i Firestore flyttas inte. De fungerar som förut.

Innan `on: true` ska en jurist ha läst villkoren. Momsen på avgiften räknas med samma sats (`vat`) för alla, medan turerna räknas efter köparens land. Det måste redas ut innan kreatörer utanför Sverige kan betala avgiften. Texten om att skaparen ansvarar tar inte bort vårt eget ansvar: enligt EU:s förordning om digitala tjänster (DSA) måste vi ta bort olagligt innehåll när vi får veta det, och kunna ta emot anmälningar.
