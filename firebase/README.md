# Server och försäljning

`firestore.rules` är databasens regler. `functions/` är servern för att köpa och sälja turer:

- `sales.js`: all logik (priser, köp, ånger, återbetalning, utbetalning). Beskrivning överst i filen.
- `campaigns.js`: automatiska kampanjer (kalender, lägsta pris 30 dagar, pris i kampanj). Finns i tre likadana kopior: här, i appen och i `web/`. Ändra här, kopiera till de andra och kör testerna.
- `index.js`: kopplar logiken till Firebase och Stripe.
- `test/`: `npm install`, starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test`.

Försäljningen är avstängd så länge dokumentet `config/sales` inte finns i databasen. Då syns inget av den i appen.

## Ångerrätt och presenter

- Köparen får hela beloppet tillbaka så länge turen inte är öppnad. Appen säger 14 dagar, servern släpper igenom 19 eftersom fristen räknas från dagen efter köpet och flyttas till nästa vardag. Pengarna till skaparen bokas tidigast efter 20 dagar.
- Samtycket till att ångerrätten upphör ges när turen öppnas och sparas i `receipts`, liksom bekräftelsen på ånger. Köparen kan ladda ner dem. De skickas inte med e-post, eftersom servern inte har någon e-posttjänst.
- En present godkänns av givaren vid köpet, och bara givaren kan ångra den. Skaparen får sin del när ångertiden har gått även om presenten inte är inlöst (Stripe håller pengar i högst 90 dagar). Presenten har inget slutdatum.

Att avgöra innan `on: true`: räcker nedladdade bekräftelser, eller måste de skickas med e-post? Vem har ångerrätten till en inlöst present? Vad händer med köpta turer och presenter när skaparen tar bort sitt konto? I dag försvinner innehållet. `integritet.html` ska också beskriva köp, presenter och Stripe.

## Priser och valutor

- En tur har en av 14 prisnivåer. Den sparas i kronor (29–499), och varje nivå har ett eget jämnt belopp i dollar, euro, zloty, real, yuan och rupier. Appens språk avgör valutan. Tabellen finns i `priser.js`, `firebase/functions/priser.js` och `web/priser.js`; ett test kontrollerar att de är lika. Ändras kronorna måste även listan i `firestore.rules` ändras.
- Stripe växlar till kronor. Skaparen får 70 % efter moms av det som faktiskt kom in, så en ändrad kurs kan aldrig göra att vi betalar ut mer än vi fått. `sales` är alltid i kronor. Vad köparen betalade står i `charged`.
- Är växlingen inte klar när köpet kommer in får köparen turen ändå. Raden märks `settling` och räknas klart i den dagliga körningen, innan något betalas ut.
- Stripe-kontot får bara ha ett bankkonto i kronor. Sätts pengar in i en annan valuta stannar de köpen som `settling` och felet syns i loggen.
- Alla får byta språk när som helst, och då byts även valutan. Därför är beloppen satta så att samma nivå är ungefär lika mycket värd i alla valutor (0,9–1,17 av kronpriset, testas). Kontrollera kurserna i testet någon gång i halvåret. Pris efter land är medvetet valt bort: EU:s regler om geoblockering (2018/302) gör det känsligt att ge olika villkor efter var köparen bor.

## Slå på försäljningen

Gör allt i Stripes testläge först. Har appen fått en ny adress: byt `appUrl` och lägg till adressen i `origins` i `functions/index.js` innan steg 3. Tillåt bara adresser som är våra.

1. Skapa ett Stripe-konto för företaget och slå på Connect som marknadsplats. Ställ Stripes egna utbetalningar till företaget på manuella, annars kan pengarna till skaparna ta slut på kontot innan de skickas.
2. Lägg `STRIPE_KEY` (hemlig nyckel) i Google Secret Manager. Skriv aldrig in den i koden.
3. Kör `firebase deploy --only functions:default --project platsguiden` i den här mappen.
4. Skapa en webhook i Stripe till adressen för `stripeEvents`, med händelserna `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created` och `charge.dispute.closed`. Lägg dess hemlighet som `STRIPE_WEBHOOK` och kör steg 3 igen.
5. Slå på kvitton via e-post i Stripe för köp och återbetalningar.
6. Publicera `firestore.rules`. Gör det innan appen med den här koden publiceras, annars misslyckas "Ta bort mitt konto".
7. Skapa `config/sales` i databasen: `test: true`, `on: false`, `vat: 0.25`, `company: "Företagets namn, org.nr och e-post"`. Nu ser bara granskare försäljningen.
8. Prova ett köp, en ånger och en skapare med Stripes testkort.
9. Byt till de riktiga nycklarna, ta bort testköpen i `purchases` och sätt `on: true`.

Innan `on: true` ska momsen, köpvillkoren och ångerrätten vara kontrollerade av någon som kan reglerna. `vat` ska vara den momssats som faktiskt gäller, och 0 om företaget är momsbefriat. Servern räknar med samma sats för alla köpare.

## Kampanjer

Ägaren styr kampanjerna på adminsidan (`web/admin-kampanjer.js`), som sparar i `config/campaigns` via `saveCampaigns`. Det kräver `owner: true` i `admins/{uid}`, satt i konsolen. Finns inte dokumentet, eller är `on` falskt, har alla turer sitt vanliga pris.

Kampanjer startar och slutar enligt klockan, utan något schemalagt jobb. Appen och servern räknar ut samma sak ur samma fil, och servern bestämmer alltid priset.

Rabatten räknas på köparens belopp i köparens valuta och avrundas nedåt: kronor och belopp från 100 till hela, andra valutor till tiondelar (5 $ med 25 % blir 3,70 $), så att rabatten blir ungefär lika stor i alla valutor. `expect` i `buyTour` är det beloppet. `full` i `sales` är ordinarie pris i öre enligt nivån i kronor, medan `total` är det som Stripe satte in.

Texterna om rabatter bygger på 7 a § prisinformationslagen. Regeringen har föreslagit att den bara ska gälla varor från 1 mars 2027 (prop. 2026/27:14). Marknadsföringslagen gäller även därefter, så `GAP` och lägsta priset ska inte tas bort utan att någon som kan reglerna har sagt ja.
