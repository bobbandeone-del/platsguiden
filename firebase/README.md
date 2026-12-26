# Server och försäljning

`firestore.rules` är databasens regler. `functions/` är servern för att köpa och sälja turer:

- `sales.js`: all logik (priser, köp, ånger, återbetalning, utbetalning). Beskrivning överst i filen.
- `index.js`: kopplar logiken till Firebase och Stripe.
- `test/`: `npm install`, starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test`.

Försäljningen är avstängd så länge dokumentet `config/sales` inte finns i databasen. Då syns inget av den i appen.

## Slå på försäljningen

Gör allt i Stripes testläge först. Har appen flyttat till storiway.com: byt `appUrl` och lägg till adressen i `origins` i `functions/index.js` innan steg 3. Tillåt inte adressen förrän domänen är vår.

1. Skapa ett Stripe-konto för företaget och slå på Connect som marknadsplats. Ställ Stripes egna utbetalningar till företaget på manuella, annars kan pengarna till skaparna ta slut på kontot innan de skickas.
2. Lägg `STRIPE_KEY` (hemlig nyckel) i Google Secret Manager. Skriv aldrig in den i koden.
3. Kör `firebase deploy --only functions --project platsguiden` i den här mappen.
4. Skapa en webhook i Stripe till adressen för `stripeEvents`, med händelserna `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created` och `charge.dispute.closed`. Lägg dess hemlighet som `STRIPE_WEBHOOK` och kör steg 3 igen.
5. Slå på kvitton via e-post i Stripe för köp och återbetalningar.
6. Publicera `firestore.rules`.
7. Skapa `config/sales` i databasen: `test: true`, `on: false`, `vat: 0.25`, `company: "Företagets namn, org.nr och e-post"`. Nu ser bara granskare försäljningen.
8. Prova ett köp, en ånger och en skapare med Stripes testkort.
9. Byt till de riktiga nycklarna, ta bort testköpen i `purchases` och sätt `on: true`.

Innan `on: true` ska momsen, köpvillkoren och ångerrätten vara kontrollerade av någon som kan reglerna. `vat` ska vara den momssats som faktiskt gäller, och 0 om företaget är momsbefriat. Servern räknar med samma sats för alla köpare.
