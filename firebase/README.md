# Servern

`firestore.rules` är databasens regler. `functions/` är servern för att köpa och sälja turer, och för betald röst och AI:

- `sales.js`: all logik (priser, köp, ånger, återbetalning, utbetalning). Beskrivning överst i filen.
- `usage.js`: vem som får använda röst och AI, kostnadspott per kund, prov och dagstak. Beskrivning överst i filen.
- `ai.js`: anropen till Gemini, Text-to-Speech och Translation, med priser.
- `index.js`: kopplar logiken till Firebase, Stripe och Google.
- `test/`: `npm install`, starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test`.

Försäljningen är avstängd så länge dokumentet `config/sales` inte finns i databasen. Då syns inget av den i appen.

## Slå på försäljningen

Gör allt i Stripes testläge först. Har appen fått en ny adress: byt `appUrl` och lägg till adressen i `origins` i `functions/index.js` innan steg 3. Tillåt bara adresser som är våra.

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

## Slå på betald röst och AI

Avstängt så länge dokumentet `config/premium` inte finns i databasen. Då används egna nycklar precis som förut.

Firebase-projektet måste ha betalplanen Blaze för att köra servern, och Google-kontot måste ha saldo. Slå inte på automatisk påfyllning.

1. Slå på Gemini API, Text-to-Speech API och Cloud Translation API i projektet.
2. Lägg `GEMINI_KEY` i Google Secret Manager. Använd en egen nyckel för servern. Röst och översättning behöver ingen nyckel, de går via serverns eget konto, som behöver rollen Service Usage Consumer.
3. Sätt kvoter hos Google för Text-to-Speech och Translation, och ett månadstak för Gemini i AI Studio. De skyddar om något är fel i servern.
4. Kör `firebase deploy --only functions --project platsguiden`. `STRIPE_KEY` och `STRIPE_WEBHOOK` måste finnas om försäljningen läggs upp samtidigt. Annars: `--only functions:aiText,functions:aiSpeak,functions:aiTranslate,functions:giveAccess`.
5. Publicera `firestore.rules`.
6. Skapa `config/premium`: `test: true`, `on: false`, `dayCap: 50`, `trialCap: 100`, `rate: 12` (kronor per dollar, räkna högt). Nu fungerar det bara för granskare och för dem som har fått tillgång.
7. Ge testare tillgång, inloggad som granskare, i webbläsarens konsol på appens sida: `(await import('./cloud.js?v=12')).callServer('giveAccess', { email: '…', plan: 'month' })`.
8. Jämför `meter` i databasen med Googles faktura efter några dagar. Priserna i `ai.js` måste stämma.
9. Sätt `on: true` när betalning finns. Då får alla inloggade med bekräftad e-post fem provberättelser.

Betalning är inte byggd. När den byggs ska `index.js` anropa `grant(uid, plan, session.id)` i `usage.js` för betalda sessioner med `metadata.kind = 'pass'`, och återbetalningar, tvister och abonnemangets förnyelse måste hanteras.
