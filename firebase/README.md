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

Texterna om rabatter bygger på 7 a § prisinformationslagen. Regeringen har föreslagit att den bara ska gälla varor från 1 mars 2027 (prop. 2026/27:14). Marknadsföringslagen gäller även därefter, så `GAP` och lägsta priset ska inte tas bort utan att någon som kan reglerna har sagt ja.
