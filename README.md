# Storiway (första version)

En PWA på svenska som utgår från var du är och berättar om platsen.

## Vad den gör
- **Var är jag?** Hämtar din position (GPS) och tar reda på gata, stadsdel, ort, kommun, län och land.
  Är du utanför en tätort säger den vilken ort som är närmast och hur långt bort den ligger.
- **Ämnen att välja:** Översikt, Historia, Händelser, Sevärdheter, Befolkning, I närheten och Fråga.
- **Historiska händelser** inom 3 mil (slag, olyckor, kända händelser med datum) från Wikidata.
- **Sevärdheter** inom 2,5 km (utökas till 10 km om det är glest) från OpenStreetMap, med karta. Det närmaste visas först, även små platser
  som uddar, parker och bad inom 1,5 km. Saknar platsen egen artikel hämtas stycket som nämner den i en artikel intill.
- **Fråga om platsen** genom att skriva eller prata (mikrofon där webbläsaren stöder det).
- **Lyssna:** varje kort kan läsas upp med telefonens inbyggda röst.
- Uppdaterar automatiskt när du har förflyttat dig mer än 1 km. Du kan också söka fram en annan plats.
- Fungerar i hela världen. Svenska källor först, engelska Wikipedia som reserv där svenska saknas.

## Språk
Svenska är grundspråket i koden. `i18n.js` innehåller språklistan (`LANGS`), engelska och tyska, och motorn som översätter.
Övriga språk har en egen fil i `lang/`, som bara hämtas när språket används:
- `rows`: skärmens texter, svenska → språket.
- `templates`: meningar med platser och siffror. Nyckeln är den engelska mallen i `PATTERNS`/`SPOKEN`.
- `words`: ord som känner igen slott, kyrkor med mera i titlar. `hear`: det man säger → svenska kommandon.

Ny text i appen: lägg en rad i `ROWS` i `i18n.js` och en rad under `rows` i varje fil i `lang/`, och höj `PACK_VERSION`.
Saknas en text visas den på engelska. Nytt språk: en rad i `LANGS` och en fil i `lang/`.

## Upplev landet
`lands.js` innehåller färdiga förslag per land (mat, dryck, traditioner, att göra, historia) med Wikidata-id. `land.js` visar dem och hämtar
bilder och texter. Länder som saknas i `lands.js` får förslag från Wikidata. På andra språk än svenska visas Wikipedias texter.
Nytt förslag: en rad i `lands.js` (formatet står överst i filen), och höj `?v=` för filen i `land.js` och `sw.js`.

## Källor (alla gratis och öppna, inga API-nycklar)
OpenStreetMap Nominatim och Overpass, Wikipedia, Wikidata.

## Antaganden i den här versionen
- **Frågor besvaras utan AI.** Appen letar i texterna den hämtat om platsen och söker på Wikipedia.
  Riktiga AI-svar (t.ex. via Claude) kräver en betald API-nyckel och en liten server, och läggs till först om du vill.
- Nominatims gratistjänst tål bara låg trafik (ungefär 1 anrop per sekund). Räcker för test, men vid
  många användare behövs en egen eller betald geokodningstjänst.
- Mat och aktiviteter är inte med än.

## Prova lokalt
PWA:er måste köras via https eller localhost (positionen fungerar inte från en lokal fil).
```
cd platsguiden
python -m http.server 8080
```
Öppna http://localhost:8080. Testa en annan plats utan GPS: http://localhost:8080/?lat=48.8584&lon=2.2945

För att installera på mobilen behöver appen ligga på en https-adress (t.ex. GitHub Pages eller Netlify, båda gratis).

## Turer

Användare skapar egna turer och spel (Resa › Turer). Koden ligger i `tours.js` (vyer), `tours-cloud.js` (Firestore) och `tours.css`. Datamodellen och behörigheterna beskrivs i `tours-cloud.js` och `firebase/firestore.rules`. Reglerna måste publiceras i Firebase-konsolen när filen ändras.

Gratisturerna från början ligger i `firebase/startturer/`: ändra i `bygg.py`, kör den och lägg upp med `publicera.js` (se kommentaren i filen).

### Kameraspel (AR)

Ett stopp kan ha föremål i `ar: { cam, items: [{ k, text, dir, dist }] }`: `k` är sorten (listan `AR_ITEMS` i `ar.js`), `dir` riktningen i grader från norr och `dist` avståndet i meter. `cam: false` visar dem som kort i stället. `ar.js` sköter kameran, gyrot och 3D-föremålen, som är ritade i kod. `mystery.js` är det färdiga detektivspelet. Nytt föremål: en rad i `AR_ITEMS`, en funktion i `BUILD` och namnet i `i18n.js` och `lang/`. three.js ligger i `vendor/three` och hämtas först när ett kameraspel öppnas.

## Integritet och borttagning av konto

- `integritet.html` är integritetspolicyn, på svenska och engelska. Den ska ändras när appen börjar spara något nytt eller använder en ny tjänst.
- `ta-bort-konto.html` tar bort kontot och allt som hör till det, både från appen (Inställningar › Ditt konto) och direkt på webben. Google Play kräver båda vägarna.
- Raderingen görs av `deleteAccount` i `cloud.js`. Sparas något nytt om användaren i Firestore ska det läggas till i `eraseData`, och användaren måste få ta bort det enligt `firebase/firestore.rules`.

## Hemsidan (web/)

`web/` är säljsidan för storiway.com och kreatörernas kontosida. Den är fristående från appen men använder samma Firebase-konton.

- `index.html` och `lang.js`: svensk text ligger i html-filen, engelsk i `lang.js`. Ändra båda.
- `konto.html` och `konto.js`: inloggning, turer, status, betyg och intäkter. `konto.html#exempel` visar påhittade uppgifter.
- `config.js`: Firebase och appens adress. Adressen står även i html-filerna.
- Räkneexemplet i `site.js` ska stämma med `split()` i `firebase/functions/sales.js`. När försäljningen öppnar: ändra texterna som säger att den är stängd.
- Intresseanmälningar för partner sparas i `reports` och läses av granskaren i appen.
- Kräver att webbadressen finns i Firebase Authorized domains och på webbnyckelns lista.
