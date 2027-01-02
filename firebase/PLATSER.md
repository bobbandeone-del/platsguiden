# Automatisk granskning av platser

Användare kan lägga till platser som inte är kända. Servern i `places/` granskar varje inskickad plats och svarar på två skilda frågor:

1. **Är den olämplig eller farlig?** Bara det kan hindra att den visas. Regler (kontaktuppgifter, länkar) och Gemini bedömer texten. Vid minsta tvekan, eller om AI:n inte svarar, avgör en granskare.
2. **Stämmer uppgifterna?** Det hindrar aldrig. Platsen söks i OpenStreetMap, Wikipedia, Wikidata och Riksantikvarieämbetets register. Den märks `Verifierad` bara om berättelsen har ordagrant stöd i en källa som visas, annars `Inte verifierad`.

Granskaren ser kön i appen, under grupperna på Här: "Får den visas?" (syns inte än) och "Stämmer det?" (syns redan, märkt Inte verifierad). Fälten beskrivs överst i `places/check.js`.

## Lägga upp

Utan servern fungerar inskick som förut: allt väntar på en granskare.

1. Publicera `firestore.rules`. Den gamla appen fungerar med de nya reglerna.
2. Lägg `GEMINI_KEY` i Google Secret Manager (samma som för `functions/`).
3. Kör `npm install` i `places/` och sedan `firebase deploy --only functions:places --project platsguiden` i den här mappen. Nu söks källorna, men inget släpps ut automatiskt.
4. Skapa `config/places` med `on: true` för att släppa ut det som bedöms ofarligt. Ta bort fältet för att stänga av igen.

Kostnad: ett Gemini-anrop per plats. `dayCalls` (200) och `perUser` (10) i `config/places` är högsta antal per dygn. När gränsen är nådd går platserna till granskaren. Google-kontot måste ha saldo, annars gör allt det.

## Felrapporter

`checkReport` i samma del kontrollerar varje ny felrapport (typen 🐞 Fel, inte önskemål eller turer). Omdömet visas under rapporten i appen. Siffror om orten (invånare, yta, årtal, höjd) jämförs med Wikidata utan AI. Andra uppgifter jämförs med Wikipedia och kräver ett ordagrant citat. Fel i själva appen går till en person.

Ett fel rättas bara när både Wikidata och OpenStreetMap säger emot appen. Då skrivs `config/corrections`, och appen läser det rätta området från och med nästa gång listan hämtas (högst sex timmar). Ta bort raden i `use` för att ångra.

Slå på med `reports: true` i `config/places`, och `fix: true` för att låta den rätta. Högst `reportCalls` (50) rapporter per dygn. Ett till två korta Gemini-anrop per rapport. Inga ändringar i `firestore.rules` behövs.

## Testa

Starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test` i `places/`.

Finns `functions` eller `admin` också i `firebase.json` ska alla posterna vara kvar vid sammanslagning.
