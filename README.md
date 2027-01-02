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
- Frågesportens inbyggda frågor ligger i `quizbank.js` (svenska) och `innehall/quiz-<språk>.js`.
- `rows`: skärmens texter, svenska → språket.
- `templates`: meningar med platser och siffror. Nyckeln är den engelska mallen i `PATTERNS`/`SPOKEN`.
- `words`: ord som känner igen slott, kyrkor med mera i titlar. `hear`: det man säger → svenska kommandon.

Ny text i appen: lägg en rad i `ROWS` i `i18n.js` och en rad under `rows` i varje fil i `lang/`, och höj `PACK_VERSION`.
Finns texten i `ROWS` men inte i språkets fil visas den på engelska. Finns den inte alls visas svenskan, så kontrollera alltid:
`npm i --no-save acorn acorn-walk && node tools/sprakkoll.mjs` (och `node tools/sprakkoll.mjs prova`). Texter som medvetet bara finns på svenska läggs i `tools/sprakkoll-undantag.txt`. Granskarens sidor finns på svenska, engelska och tyska (rader med `[sv en de]`), övriga språk visar engelska.
Språket väljs i `start.js`, innan sidan ritas: valet i appen, annars länkens `?sprak=`, annars telefonens språk. Det byts aldrig utan omladdning. Hemsidan har samma ordning i `web/start.js`.
Egennamn översätts aldrig. Text som saknas i ordlistan lämnas som den är, och `translate()` i `app.js` märker kända namn så att Google inte rör dem. Etablerade namn på andra språk kommer från källorna (`name:en`, Wikidata, Wikipedia). Element med bara ett namn ska ha klassen `no-i18n`.
Svenska beskrivningar läggs i `descSv` och översätts av `fromSwedish()` när det finns en Google-nyckel.
Artiklar och beskrivningar som bara finns på svenska visas inte på andra språk. Då står det att artikel saknas, med en länk till Googles översättning.
 Nytt språk: en rad i `LANGS` och en fil i `lang/`.

## Ikoner och korta listor
- `icons.js`: linjeikoner i en och samma stil, alltid med text bredvid. `kindIcon(sort, namn)` väljer ikon för en plats efter ord i sorten. Lägg inte emojier i texter som ska översättas.
- `lists.js`: `shortList` visar högst 10 rader (5 när sidan har flera listor), sedan Visa fler och Visa alla. `shortText` kortar lång text, `shortChips` kortar många val, och `fold` är en hopfälld avdelning. Använd dem för allt nytt som kan bli långt.
- Ska appen bläddra till något i en hopfälld avdelning: `reveal(element)` först.

## Körläget
`drive` i `app.js`. Kartan ligger bakom hela vyn (`driveMap`), knapparna i en panel längst ner. Berätta och Tyst delar plats. Medan appen berättar visas en bild och `#drive-scene` med svarsknappar (`setScene`, `closeScene`). `.dsc-gap` är den fria delen av kartan, som `sceneFit` lägger bilen och platsen i.
- Under körning föreslår reseguiden bara det som ligger framför bilen (`laneAt`): 80 till 320 sekunder bort i färdriktningen, eller längs rutten om bilen följer den. Läget kontrolleras igen före uppläsningen (`LEAD_LATE_S`), och frågan stängs när platsen är passerad (`dropPassed`). Platsen nämns kort, och berättelsen kommer vid "berätta mer". Till fots gäller det som ligger närmast, åt alla håll.
- Röstsvar på frågan "Vill du åka dit?": frågan sägs sist, eftersom mikrofonen öppnas först när rösten har tystnat. Hörs inget eller går svaret inte att förstå lyssnar appen en gång till. Ett nej (`saidNo`) bekräftas med rösten.
- Närmaste restaurang, rastplats, affär, mack, laddstolpe, toalett eller kafé: knapparna under "Närmaste" eller rösten (mikrofonen, "närmaste restaurang"). Valen, orden man kan säga och tolkningen av öppettider ligger i `near.js`, sökningen i `app.js` (`findNear`). Källan är OpenStreetMap, körtiden kommer från OSRM med bilens färdriktning. Under körning kommer det som ligger framför bilen först, det som är stängt vid framkomst sist bland dem, och det bakom bilen föreslås bara när inget annat finns. Google Places används inte, eftersom dess uppgifter inte får visas på en annan karta än Googles.
- Frågan "Vill du åka dit?" stängs 15 sekunder efter att appen har slutat prata och lyssna (`SCENE_ASK_MS`), annars 6 sekunder. "Berätta mer" börjar om nedräkningen. Tiden ska vara kortare än `GUIDE_PAUSE_MS`.
- Bilden kommer från platsens egen Wikipedia-artikel och visas bara om artikeln ligger högst 3 km från platsen (15 km för en ort). Annars visas bara kartan.

## Avstickare i Resa
Användaren väljer hur mycket extra körtid en avstickare får ta: nära vägen (2,5 km, eller 4 km på resor över 15 mil), 15 min, 30 min eller 1 timme.
Platserna hämtas från Wikidata i cirklar längs rutten, och den extra körtiden räknas av OSRM (från rutten till platsen och tillbaka, minus
tiden den biten ändå hade tagit). Svarar inte OSRM används en uppskattning efter avståndet. Reseguiden säger till ungefär åtta minuter innan
rutten är som närmast. Valet sparas i `detour` och följer med kontot. Mat och pauser söks fortfarande bara nära vägen.

## Utflykt
Rundan utgår från där användaren är, eller från en plats som skrivs in (`outWhere`, `outingStart` i `app.js`). Har man sökt fram en plats i appen föreslås den.
Ett förslag från en annan plats, eller ett sparat, visar tidsåtgång i stället för klockslag (`plan.later`). Sparade utflykter ligger i `outings`
i telefonen och följer med kontot. Hela förslaget sparas (högst 100), så det går att öppna utan ny sökning.
Förslaget följer vädret där utflykten börjar (`weather.js`, MET Norway, ingen nyckel, ska anges som källa). Bad utomhus föreslås bara när det är badsäsong, minst 20 °C
och uppehåll. Under 8 °C eller vid nederbörd kommer det som är inomhus först, och för barn hämtas simhallar, lekland, bowling, isbanor och bibliotek från kartan.
Saknas prognos gäller årstiden. "Hur långt får det vara dit?" (`outing.reach`) är längsta restid enkel väg och kontrolleras med OSRM.
"Får utflykten kosta pengar?" (`outing.free`, `outing.max` i kronor) gäller alla inträden tillsammans, per person och utan mat (`cost.js`). Priset kommer från kartan (`fee`, `charge`),
annars ett vanligt pris för den sortens ställe, alltid skrivet som "ca". Teman med saker att göra (action, äventyr, sport, spel, djur, bad, scen, loppis, trädgårdar) ligger i `fun.js`: sökningen på kartan, sorten, tiden och ikonen. Google söks bara när kartan ger färre än tre ställen och det finns en nyckel.
`outing.hours` 0 är ingen tidsgräns och `outing.single` ger en enda aktivitet.
Okända priser sägs rakt ut och tas inte med när allt ska vara gratis.
Vad en sida gör står direkt under rubriken, med `lead`.

## Upplevelser: byggstenar och mallar
Egen frågesport (`own-quiz.js`) är en enkel ruta för quiz med bara vanliga frågor. Den sparar en vanlig egen upplevelse (`my-tours`) och spelas i Bilfrågesporten under Fråga. Har quizet bilder, platser eller andra sorters frågor öppnas den stora skaparen i stället (`plainQuiz` i `tours.js`).

Länken `?skapa` (från Börja skapa på storiway.com) öppnar rutan Vad vill du skapa? direkt, utan konto. Frågan om position väntar tills den behövs (`startFromCreate` i `app.js`).

`blocks.js` innehåller byggstenarna (berättelse, quizfråga, gåta, gissa siffran, rätt ordning, uppdrag, fotouppdrag) och startmallarna.
Ett steg med `free: true` behöver ingen plats och kommer direkt efter det förra. Ny byggsten eller mall: en ny rad i listan.
Typ (vad det är) och tema (vad det handlar om) står i `TYPES` och `THEMES` i `tours.js`. Nya texter översätts som vanligt (se Språk).
Utflyktsdagar: typen `utflykt` (mallen `dayout`) är en vanlig upplevelse där berättelsen är valfri och varje stopp har `stay`, minuter man stannar. Delning, granskning och betyg är desamma som för allt annat, så databasreglerna är oförändrade. `dayCard` i `tours.js` ritar kortet på sidan Utflykt, `dayPlan` dagens lista, och `dayFromPlan` gör om ett förslag (startplatsen följer inte med, den kan vara ens hem).
Idolers fotspår: temat `fotspar` lyfts fram med `idolCard` i `blocks.js` (startsidan och överst bland upplevelserna) och har mallen `idol`. På hemsidan ligger det i avsnittet `#idol` på `index.html` och `create.html` (texterna börjar på `id` i `web/lang/`). Skriv aldrig att en levande känd person är med förrän det stämmer. Turen `startgarbo` handlar om Greta Garbo och är Storiways egen, med fakta från Wikipedia. `startpiaf`, `startdietrich`, `startgardel` och `startandersen` är byggda på samma sätt. Turer om döda personer är gratis, bygger på fakta och har varken deras bilder, sångtexter eller röst. Kontrollera landets regler innan en ny person läggs till, och hoppa över den vars dödsbo är känt för att stämma.
Svaret på varje fråga ska ha berättats på samma stopp eller tidigare. I gratisturerna visas frågan först när berättelsen är uppläst (`waits` och `askAfter` i `tours.js`).
Berättarröster: fältet `narr` på en gratistur eller en av Storiways egna upplevelser betyder att det finns färdigt ljud, läst med inlevelse av en påhittad AI-röst (Gemini TTS, rösten Enceladus). `firebase/startturer/rost.js` skriver regi, gör ljudet en gång per språk, kontrollerar det mot texten och sparar det i `market/{tur}/media/n_{språk}_{stopp}`. Finns inget ljud läser appen upp texten som vanligt. I ett gruppspel läser värdens telefon. Går värden hem tar den som har varit med längst över (`leads` i `tours.js`), och värdens telefon lägger resten av ljudet i rummet (`leaveClips`). Appen skriver alltid ut att rösten är en påhittad AI-röst. Har en text ändrats: kör `rost.js` igen för turen, bara det som är ändrat görs om. Betalda texter och deras ljud får aldrig läggas i repot. `tools/lamejs` (LGPL) gör mp3-filerna och används inte av appen.
Förberedelser: `prep.js` säger vad man behöver ta fram innan man börjar (`NEEDS`, upplevelsens id och nycklar ur `ITEMS`). Listan visas på upplevelsens sida, innan turen startar och i väntrummet. Skriv bara det som verkligen krävs och avslöja inget av handlingen, filen är öppen.
Hoppa tillbaka 10 sekunder (`speechBack` i `app.js`): inspelat ljud och molnrösten spolas, telefonens röst börjar om från en mening ungefär så långt bak.

Avsluta: allt som pågår (turer, spel, spökberättelser, frågesport, ljudguiden) har samma runda knapp överst till höger, `endBtn` i `icons.js`. Raden `.end-row` står kvar när man rullar. Nya lägen använder samma knapp och frågar med `askQuit` om något försvinner.

Tillbaka en sida (`prevStep` i `tours.js`): svaren sparas per del, så poängen räknas en gång. I gruppspel går rummets `i` bara framåt enligt databasreglerna, därför ligger sidan man tittar tillbaka på i fältet `hint` (se `lookOf` och `lookCode`).
När gratisturerna i `start.json` ändras, till exempel deras teman, ska de läggas upp på nytt med `publicera.js`.

## Prova fritt, logga in för mer
Allt går att prova utan konto. Konto krävs för att spara (favoriter, dagbok, egna platser, utflykter), skapa mer än en upplevelse, köpa, dela, betygsätta och starta gruppspel. Den som bjuds in till ett gruppspel behöver inget konto. `login.js` visar rutan och gör klart det man höll på med efter inloggningen: `gate('save', fn)`. Det som redan finns i telefonen ska alltid gå att öppna, ändra och ta bort. Utan nät sparas det i telefonen så länge. Nya saker som sparas ska gå genom `gate`. Betyg går att sätta först när man har varit i mål (`tours-done` i telefonen). I ett gruppspel får alla sätta betyg på en gratis upplevelse, men bara köparen på en som kostar. Databasen vet inte om någon har varit i mål, så den kan inte neka det.
`rakna.js` räknar hur många som använder appen och vad som används, se `firebase/ADMIN.md`.

## Vad ska vi göra?
`goda.js` ställer tre frågor och ger tre förslag (dejt, vänner, familj, ensam). Där visas bara sådant som ger intäkter: Viator, Stay22,
turer till försäljning och sällskapsspelen. Det står alltid vid förslagen. Raden syns överst bland turerna först när Viator, spelen eller
turförsäljningen är påslagen. Förhandsvisa med `?annonstest`.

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

### Gruppspel med roller

En grupp spelar samma upplevelse på var sin telefon, och varje roll ser egna ledtrådar.

- `room.js` är vyerna, `room-cloud.js` spelrummet i Firestore (`rooms/{kod}`) och hur rollerna delas ut. Det som händer när man trycker ligger under "Gruppspel" i `tours.js`.
- Bara värden behöver konto. Inbjudan är länken `?spel=kod`. Värdens telefon lägger en kopia av spelet i rummet, så gästerna behöver inte ha tillgång till (eller ha köpt) originalet.
- Rummet i nätet styr: en telefon ändrar det, och alla följer efter i `followRoom`. Reglerna i `firebase/firestore.rules` ser till att spelet bara går framåt och att ett svar inte kan ändras.
- `rollspel.js` är det färdiga mordfallet. Det skapas från mallen "Gruppspel med roller" i `blocks.js`.

### Öppet för alla eller bara för inbjudna

Skaparen väljer vem som får se en tur (`audience`: `''` = inte valt, `invited` eller `open`). Koden ligger i `tour-invite.js`.

- En inbjudan är personlig: `tours/{id}/invites/{kod}` gäller en gång, och den som tar emot den blir `tours/{id}/guests/{uid}`. Länken är `?tur={id}#bjud={kod}`. Koden står efter `#`, så den skickas aldrig till webbservern.
- Skyddet sitter i `firebase/firestore.rules` (`canRead`) och gäller text, bild och ljud. En stängd tur kan inte delas med öppen länk, skickas in för granskning eller säljas.
- Granskaren kan inte läsa utkast eller stängda turer. En stängd tur kan stoppas efter en anmälan, och går först då att läsa.

### Följ med i texten

`follow.js` markerar meningen som läses upp och rullar sidan när den inte syns. Vyn skriver texten med `marked()` i ett element med `data-follow="{stegets id}"`.
- Ljudfilerna har inga tider. `align` räknar ut i telefonen när varje mening börjar, genom att passa ihop meningarnas längd med pauserna i ljudet. Inget behöver läsas in på nytt. Jämfört med en taligenkänning på riktiga klipp på tio språk (31 dec 2026) låg 95 procent av meningarna inom en sekund. Störst fel blir det där många mycket korta meningar följer på varandra.
- Stämmer inte ljudets längd med texten, till exempel när en skapare talar fritt, markeras inget.
- Appens egna röster säger själva hur långt de har kommit (`spokenAt` i `app.js`), annars räknas det ut från tiden.
- Rullar man själv bort från texten slutar appen följa med tills meningen som läses syns igen.

### Kör utan internet

`tour-offline.js` laddar ner en hel upplevelse: texten på det valda språket, bilder, ljud och karta. Allt ligger i IndexedDB (`off:`, `kar:` och samma bild- och ljudnycklar som annars).
- Vad som följer med styrs av `mediaOf` i `tours.js`. Nytt ljud eller nya bilder på ett steg läggs till där. Höj `updatedAt` på turen när innehållet ändras, annars får den som har laddat ner den inte veta det.
- Rätten att ladda ner är rätten att läsa stegen i databasen. En betald eller stängd tur hör till kontot (`by`). Nekar databasen läsningen när det finns nät, till exempel efter ett återköp, tas kopian bort.
- OpenStreetMaps kartbilder får inte sparas i förväg. `tour-map.js` hämtar därför kartans data runt stoppen från Overpass och ritar kartan själv, under de vanliga kartbilderna. Källan ska alltid stå på kartan.
- Gruppspel på var sin telefon kräver nät.

### Bilder på riktiga platser och personer

Storiways egna turer visar högst två bilder per stopp: platsen nu, hur den såg ut förr eller personen som berättelsen handlar om. Bilderna syns först när man är framme. Finns det två byter man med knapparna till vänster och höger.
- Bilderna kommer från Wikimedia Commons. Bara fria licenser används, och fotograf, licens och källa står alltid under bilden. Hellre ingen bild än fel bild.
- En bild får inte avslöja svaret på en fråga. Undvik konstverk av nu levande eller nyligen avlidna konstnärer, och privata hem.
- `firebase/startturer/bilder.js` hämtar, förminskar och sparar bilderna. Listan för gratisturerna är `bilder.json`. Listan för de betalda avslöjar innehåll och får aldrig ligga i repot.
- Bildtexterna ligger i `market/{tur}/content/bilder` och bilderna i `media/{stopp}_b0` och `_b1`. Turens `pics` är antalet, och utan det läser appen inte bildtexterna. De ligger skilda från texterna, så att de blir kvar när en tur läggs in på nytt.

**Utkast.** En egen tur sparas medan man skriver. Lämnar man skaparen med "Klar" och något saknas (`problems`) får man välja att spara utkastet, fortsätta eller kasta det. En helt tom tur sparas aldrig (`isEmpty`). Utkast som inte är klara märks "Utkast, inte klart".

**Språk.** `tour-lang.js` visar en tur på det språk man har valt, eller appens språk, om det finns en översättning. Översatta turer märks alltid med att det kan bli lite fel, och man kan byta till originalet på turens sida.
- Gratisturerna har färdiga texter i `innehall/turer-<språk>.js`, i samma ordning som stegen i `bygg.py`. Ändras en tur ska den ändras i alla nio filerna. Turens namn och stad står också i `web/lang/*.js` (hemsidan).
- Andras turer översätts av en granskare: öppna den publicerade turen och tryck på Översätt till alla språk. Det görs med granskarens Google-nyckel. Godkänns en ändring av turen måste den översättas igen.
- Mordspelen har sina texter i `innehall/mord-<språk>.js` (svenska och engelska ligger i spelens egna filer). `innehall/mord.js` lägger dem ovanpå originalet.
- `node tools/innehallskoll.mjs` kontrollerar att turer, gratiskort, mordspel och frågesport har samma uppbyggnad på alla språk.
- Höj `?v=` i `import()` i `tour-lang.js`, `games.js` eller `app.js` när en språkfil ändras.

### Ladda ner och bevara

Skaparen kan ladda ner sin egen berättelse eller tur som en zip-fil (`tour-export.js`). Den fungerar utan appen och utan internet: `START.html` med bilder och ljud inbakade, `text.txt`, originalfilerna i `audio/` och `images/`, och `data.json`. Sidan har inga skript, för att gå att öppna även om många år. Är innehållet större än ungefär 40 MB pekar sidan på mapparna i stället. Får ett steg nya fält ska de läggas till i `buildZip`.

## Platser från användare

Egna platser kan visas för alla. De granskas automatiskt på servern, se `firebase/PLATSER.md`. Märkningen och granskarens kö ligger i `places.js`. Allt som läser upp en sådan plats ska ha med förbehållet från `forApp`, och listor med bara namn ska hoppa över `unproven`.

## Sällskapsspel

Fem kortspel från Storiway (`games.js`, `games.css`): Snurra flaskan, Vem sa det?, Förfesten, Dejten och Vem ljuger?. Listan ligger i kortet "Spel & Berättelser" i fliken Upplev, och spelen ritas i appens vanliga yta (vyn `spel` i `app.js`) med samma bakgrund, sidhuvud och meny. Lägg dem inte i en egen helskärm (Roberts önskan 30 dec 2026). Länken `?sallskap=<id>` öppnar ett spel.

- Tio gratisspel där man gör något med telefonen ligger i `games-fun.js`: Djurkören, Stoppdansen, Bubbeljakten, Hitta paren, Vad är jag?, Rita ordet, Het potatis, Blixtfingret, Vem blir det? och Känn tiden. Orden ligger i `games/fun-<språk>.js`, på alla tio språk (kontrolleras av `tools/innehallskoll.mjs`). De kräver inget konto och sparar bara namn som man själv skriver in, i telefonen. Ljudet görs i telefonen.
- Listan filtreras på ålder med fältet `ages` på varje spel (`GAMES` i `games.js`), och `from` är åldern som visas på raden.
- Fem interaktiva spökberättelser ligger i `sagor.js`: bilder, bakgrundsljud, vad man gör och vart varje del leder (`NODES`). Texterna ligger i `berattelser/<språk>.js` med samma delar på alla språk (`LANGS` i `sagor.js` säger vilka som finns). Rösten görs med `voices(SAGOR, [språk])` i `firebase/startturer/rost.js`. Ändras en text: gör om rösten och höj `SAGA_V`. Knappen Tillbaka en sida, och telefonens bakåtknapp, följer vägen man själv valde (`P.back`). Kort i `market` med `kind: 'saga'` bär bara ljudet och visas inte bland turerna.
- Gratiskorten ligger i `games/`. **De betalda korten får inte läggas i repot**, som är publikt. Källan `kort.txt` finns i projektets filer. `firebase/spel/bygg.js` delar upp den och `firebase/spel/publicera.js` lägger de betalda korten och priserna i Firestore (`products`).
- Köpen använder servern för turer (`buyTour` med `product`). Allt om köp är dolt tills `config/sales` finns.
- Ägaren (`admins/{uid}` med fältet `owner: true`, sätts bara i Firebase-konsolen) har alla kort utan köp. Reglerna stänger korten för alla andra, även vanliga granskare.
- Gratiskorten finns på alla tio språk (`games/free-<språk>.js`). Svenska och engelska skapas av `bygg.js`, övriga skrivs för hand i samma ordning. De betalda korten finns på svenska och engelska, och övriga språk får de engelska.
- Vem sa det? (`games-quiz.js`) går att spela på en telefon eller på var sin via `quizrooms/{kod}` (`?quiz=<kod>`). `tv.html` visar frågorna på en tv.
- Före publicering: publicera `firebase/firestore.rules`, och slå på TTL i Firestore för fältet `expires` i samlingarna `quizrooms` och `secret`. Integritetspolicyn lovar att svaren raderas automatiskt.

### Kameraspel (AR)

Ett stopp kan ha föremål i `ar: { cam, items: [{ k, text, dir, dist }] }`: `k` är sorten (listan `AR_ITEMS` i `ar.js`), `dir` riktningen i grader från norr och `dist` avståndet i meter. `cam: false` visar dem som kort i stället. `ar.js` sköter kameran, gyrot och 3D-föremålen, som är ritade i kod. `mystery.js` är det färdiga detektivspelet. Texterna översätts med turen i `tour-lang.js` (fältet `extra`). Nytt föremål: en rad i `AR_ITEMS`, en funktion i `BUILD` och namnet i `i18n.js` och `lang/`. three.js ligger i `vendor/three` och hämtas först när ett kameraspel öppnas.

## Storiway-ikonen leder hem

Allt med attributet `data-home` går till startsidan (`goHome` i `app.js`). Nya helskärmslägen ska ha en sådan ikon. En tur eller ett sällskapsspel som pågår visas överst på startsidan med Fortsätt (`resumeCard` i `tours.js`, `parkedCard` i `games.js`, som också ligger överst på Upplevelser). Spelet finns bara kvar tills appen stängs eller laddas om.

När man lämnar en tur, med ikonen eller en flik, pausas den helt (`pausePlay` i `tours.js`): uppläsning, klocka, positionsbevakning och kopplingen till ett gruppspel stannar tills man trycker Fortsätt.

## Förslag på fliken Här

`hereCard` i `tours.js` föreslår publicerade upplevelser där man är, det närmaste först och högst 30 km bort. Finns inget i närheten visas de som går att göra var som helst. Betalda upplevelser visas bara för den som kan öppna dem (`canOpen`), så att förslaget aldrig leder till ett köp som inte går. `hereSentence` nämner den närmaste, högst 2 km bort, sist i det som läses upp efter Var är jag?.

## Integritet och borttagning av konto

- `integritet.html` är integritetspolicyn, på svenska och engelska. Den ska ändras när appen börjar spara något nytt eller använder en ny tjänst.
- `ta-bort-konto.html` tar bort kontot och allt som hör till det, både från appen (Inställningar › Ditt konto) och direkt på webben. Google Play kräver båda vägarna.
- Raderingen görs av `deleteAccount` i `cloud.js`. Sparas något nytt om användaren i Firestore ska det läggas till i `eraseData`, och användaren måste få ta bort det enligt `firebase/firestore.rules`.

## Hemsidan (web/)

`web/` är säljsidan för storiway.com och kreatörernas kontosida. Den är fristående från appen men använder samma Firebase-konton.

- `index.html` har två vägar in: `explore.html` för den som vill uppleva och `create.html` för den som vill skapa. Partneranmälan ligger på startsidan.
- `business.html` är företagssidan. Förfrågningar sparas i `reports` som "Förfrågan: företag". `/foretag` leder dit (`_redirects`). När rollspelen är släppta: ändra texten "På gång" (`bn`, `bnp`) på alla språk.
- Tio språk, med engelska som grund. Engelskan står i html-filerna (`data-t`) och alla tio språk i `lang/<kod>.js`. Ändras en text ska den ändras i alla, och engelskan även i html-filen. Översättningarna är inte granskade av modersmålstalare.
- `start.js` väljer språk: det valda i menyn, annars det första av enhetens språk som finns, annars engelska. `lang.js` fyller i texterna.
- `img/app-<kod>.webp`, `img/skapa-<kod>.webp` och `img/lag-<kod>.webp` är skärmbilder av appen på varje språk.
- `konto.html` och `konto.js`: inloggning, det man skapat, status, betyg och intäkter. `konto.html#exempel` visar påhittade uppgifter.
- Kända personer: ansökan görs på `konto.html#verifiera` (`kand.js`) och sparas i `verify/{uid}`. Ägaren skapar koden och godkänner på `verifiera.html`, och då skapas `verified/{uid}` med namnet. Finns det dokumentet visas märket och namnet därifrån, i appen (`verifiedName` i `tours-cloud.js`) och på `/t/` och `/k/`. Kräver `owner = true` i `admins/{uid}`.
- `config.js`: Firebase och appens adress. Adressen står även i html-filerna.
- Räkneexemplet i `site.js` ska stämma med `split()` i `firebase/functions/sales.js`. När försäljningen öppnar: ändra texterna som säger att den är stängd.
- Intresseanmälningar för partner sparas i `reports` och läses av granskaren i appen.
- Kräver att webbadressen finns i Firebase Authorized domains och på webbnyckelns lista.

## Adminsidan

`web/admin.html` visar ägarens siffror, förslag och kampanjer. Se `firebase/ADMIN.md`.
