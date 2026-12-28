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

## Testa

Starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test` i `places/`.

Finns `functions` eller `admin` också i `firebase.json` ska alla posterna vara kvar vid sammanslagning.
