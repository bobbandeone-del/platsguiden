// Appens texter på engelska och tyska. Svenska är grundspråket i koden; här översätts det som syns och hörs.
// Varje rad: [svenska, engelska, tyska]. Text som inte finns här visas på svenska, eller översätts med
// Google (om användaren har en egen nyckel).
const ROWS = [
  ['Ta bort', 'Remove', 'Entfernen'],
  ['Rensa resan', 'Clear trip', 'Reise löschen'],
  ['+ Övernattning', '+ Overnight stay', '+ Übernachtung'],
  ['Övernattning', 'Overnight stay', 'Übernachtung'],
  ['Var vill du sova? Ort eller hotell', 'Where do you want to sleep? Town or hotel', 'Wo möchtest du schlafen? Ort oder Hotel'],
  ['Sova', 'Sleep', 'Schlafen'],
  ['Lång resa', 'Long trip', 'Lange Reise'],
  ['Föreslå var', 'Suggest where', 'Vorschläge zeigen'],
  ['Så länge vill jag köra om dagen', 'How long I want to drive per day', 'So lange will ich pro Tag fahren'],
  ['Letar bra ställen att sova på…', 'Looking for good places to stay…', 'Suche gute Übernachtungsorte…'],
  ['Förslag på vägen', 'Suggestions on the way', 'Vorschläge unterwegs'],
  ['Jag hittade ingen lämplig ort. Skriv in en egen med + Övernattning.', 'I found no suitable town. Enter your own with + Overnight stay.', 'Ich habe keinen passenden Ort gefunden. Gib mit + Übernachtung selbst einen ein.'],
  ['Resan går att köra på en dag. Vill du ändå sova på vägen, tryck på + Övernattning och skriv var.', 'The trip can be driven in one day. If you still want to stay overnight, tap + Overnight stay and enter where.', 'Die Reise ist an einem Tag zu schaffen. Willst du trotzdem übernachten, tippe auf + Übernachtung und gib den Ort ein.'],
  ['Boenden där du ska vara', 'Places to stay where you are going', 'Unterkünfte an deinen Orten'],
  ['Data från OpenStreetMap, och från Google om du har en egen nyckel. Listan ordnas efter betyg och läge. Kontrollera pris och lediga rum innan du åker.', 'Data from OpenStreetMap, and from Google if you have your own key. The list is sorted by rating and location. Check prices and availability before you go.', 'Daten von OpenStreetMap und, mit eigenem Schlüssel, von Google. Sortiert nach Bewertung und Lage. Prüfe Preise und freie Zimmer vor der Fahrt.'],
  ['Visa boenden', 'Show places to stay', 'Unterkünfte zeigen'],
  ['Dölj boenden', 'Hide places to stay', 'Unterkünfte ausblenden'],
  ['Sov här', 'Sleep here', 'Hier schlafen'],
  ['✓ Sover här', '✓ Sleeping here', '✓ Hier schlafe ich'],
  ['Sök rum', 'Find a room', 'Zimmer suchen'],
  ['Webbplats', 'Website', 'Website'],
  ['Alla', 'All', 'Alle'],
  ['Hotell', 'Hotel', 'Hotel'], ['Motell', 'Motel', 'Motel'], ['Vandrarhem', 'Hostel', 'Hostel'], ['Värdshus', 'Inn', 'Gasthof'], ['Stugor', 'Cabins', 'Hütten'], ['Ställplats', 'Motorhome site', 'Stellplatz'],
  ['Vandrarhem och B&B', 'Hostels and B&Bs', 'Hostels und B&Bs'],
  ['Jag hittade inga sådana boenden där.', 'I found no places like that there.', 'Ich habe dort keine solchen Unterkünfte gefunden.'],
  ['Annons', 'Ad', 'Anzeige'],
  ['Sök biljetter', 'Find tickets', 'Tickets suchen'],
  ['Sök turer', 'Find tours', 'Touren suchen'],
  ['Sparat att boka', 'Saved to book', 'Zum Buchen gemerkt'],
  ['Listan väntar tills ni har stannat.', 'The list waits until you have stopped.', 'Die Liste wartet, bis ihr angehalten habt.'],
  ['Tryck på Jag har bokat när det är klart. Då kan du lägga in stoppet i resan och höra om platsen inför besöket.', 'Tap I have booked when it is done. Then you can add the stop to your trip and hear about the place before the visit.', 'Tippe auf Ich habe gebucht, wenn es erledigt ist. Dann kannst du den Stopp in die Reise aufnehmen und vor dem Besuch etwas über den Ort hören.'],
  ['Jag har bokat', 'I have booked', 'Ich habe gebucht'],
  ['Mina bokningar', 'My bookings', 'Meine Buchungen'],
  ['Biljett och tider finns i bekräftelsen från den du bokade hos.', 'Your ticket and times are in the confirmation from the company you booked with.', 'Ticket und Zeiten stehen in der Bestätigung des Anbieters, bei dem du gebucht hast.'],
  ['Sparat. Boka när ni har stannat.', 'Saved. Book when you have stopped.', 'Gemerkt. Bucht, wenn ihr angehalten habt.'],
  ['Knappar märkta', 'Buttons marked', 'Tasten mit der Kennzeichnung'],
  ['går till en partner, till exempel för biljetter. Bokar du där får Platsguiden provision. Det påverkar aldrig vad guiden berättar eller i vilken ordning platser visas. När du kör sparas bokningen till senare.', 'lead to a partner, for example for tickets. If you book there, Platsguiden earns a commission. It never affects what the guide tells you or the order places are shown in. While you drive, the booking is saved for later.', 'führen zu einem Partner, zum Beispiel für Tickets. Buchst du dort, erhält Platsguiden eine Provision. Das beeinflusst nie, was der Reiseführer erzählt oder in welcher Reihenfolge Orte erscheinen. Während der Fahrt wird die Buchung für später gemerkt.'],
  ['+ Anteckning', '+ Note', '+ Notiz'],
  ['+ Lägg till', '+ Add', '+ Hinzufügen'],
  ['+ Lägg till stopp', '+ Add stop', '+ Stopp hinzufügen'],
  ['+ Stopp', '+ Stop', '+ Stopp'],
  ['✓ Stopp', '✓ Stop', '✓ Stopp'],
  ['(CC BY-SA) och', '(CC BY-SA) and', '(CC BY-SA) und'],
  ['(betyg på matställen) och', '(restaurant ratings) and', '(Restaurantbewertungen) und'],
  ['(rösten),', '(the voice),', '(die Stimme),'],
  ['(översättning).', '(translation).', '(Übersetzung).'],
  [', kopiera nyckeln och klistra in den i rutan ovan. Under rutan ser du direkt om den fungerar.', ', copy the key and paste it into the box above. Below the box you will see right away whether it works.', ', kopiere den Schlüssel und füge ihn oben ein. Darunter siehst du sofort, ob er funktioniert.'],
  [', och tryck', ', and tap', ' und tippe auf'],
  ['. AI:n får bara använda det appen har hämtat, så den hittar inte på.', '. The AI may only use what the app has fetched, so it does not make things up.', '. Die KI darf nur verwenden, was die App abgerufen hat, und erfindet daher nichts.'],
  ['. Gjord för att vara lätt att använda i bilen.', '. Made to be easy to use in the car.', '. Gemacht für die einfache Bedienung im Auto.'],
  ['. Kartan visas med', '. The map uses', '. Die Karte nutzt'],
  ['. Under', '. Under', '. Unter'],
  ['1 tim', '1 hr', '1 Std.'], ['1,5 tim', '1.5 hrs', '1,5 Std.'], ['2 tim', '2 hrs', '2 Std.'], ['2,5 tim', '2.5 hrs', '2,5 Std.'], ['3 tim', '3 hrs', '3 Std.'],
  ['2,5 km', '2.5 km', '2,5 km'],
  [': naturlig röst, betyg på matställen och översättning av engelska texter. Gratiskvoten räcker för de flesta, så det kostar oftast 0 kr.', ': natural voice, restaurant ratings and translation of English texts. The free quota is enough for most people, so it usually costs nothing.', ': natürliche Stimme, Restaurantbewertungen und Übersetzung englischer Texte. Das Gratiskontingent reicht den meisten, daher kostet es meist nichts.'],
  [': svar på frågor du ställer med rösten. Ungefär 1–2 öre per fråga.', ': answers to questions you ask by voice. Costs a fraction of a cent per question.', ': Antworten auf Fragen, die du per Stimme stellst. Kostet Bruchteile eines Cents pro Frage.'],
  ['AI-nyckel', 'AI key', 'KI-Schlüssel'],
  ['AI-nyckeln kan inte låsas till appens webbadress, så dela den inte med någon. Inloggad sparas den i ditt konto, där bara du kan läsa den.', 'The AI key cannot be locked to the app’s web address, so do not share it. When signed in it is stored encrypted in your account, where only you can read it.', 'Der KI-Schlüssel lässt sich nicht an die Webadresse der App binden, teile ihn also nicht. Angemeldet wird er verschlüsselt in deinem Konto gespeichert, wo nur du ihn lesen kannst.'],
  ['AI-svar', 'AI answers', 'KI-Antworten'],
  ['AI-svar på frågor', 'AI answers to questions', 'KI-Antworten auf Fragen'],
  ['AI-svaren kostar lite, så projektet behöver betalning påslagen. Står det att du behöver det, tryck', 'AI answers cost a little, so the project needs billing turned on. If it says you need it, tap', 'KI-Antworten kosten etwas, daher muss für das Projekt die Abrechnung aktiviert sein. Wenn das verlangt wird, tippe auf'],
  ['Allt intressant', 'Everything interesting', 'Alles Interessante'],
  ['Använd min position igen', 'Use my location again', 'Wieder meinen Standort verwenden'],
  ['Appen behöver se din position. Den sparas inte och skickas bara till kart- och uppslagstjänsterna.', 'The app needs your location. It is not stored and is only sent to the map and reference services.', 'Die App braucht deinen Standort. Er wird nicht gespeichert und nur an die Karten- und Nachschlagedienste gesendet.'],
  ['Appen måste vara öppen för att reseguiden ska fungera. Den håller skärmen tänd. Om du byter till en annan app, till exempel Google Maps, pausar telefonen den tills du kommer tillbaka.', 'The app must stay open for the travel guide to work. It keeps the screen on. If you switch to another app, such as Google Maps, the phone pauses it until you come back.', 'Die App muss geöffnet bleiben, damit der Reiseführer funktioniert. Sie hält den Bildschirm an. Wechselst du zu einer anderen App, etwa Google Maps, pausiert das Telefon sie, bis du zurückkommst.'],
  ['Automatiskt', 'Automatic', 'Automatisch'],
  ['Av (telefonens röst)', 'Off (phone voice)', 'Aus (Telefonstimme)'],
  ['Av: bara knappar', 'Off: buttons only', 'Aus: nur Tasten'],
  ['Avbryt', 'Cancel', 'Abbrechen'],
  ['Azure-nyckel', 'Azure key', 'Azure-Schlüssel'],
  ['Badplats', 'Swimming spot', 'Badestelle'],
  ['Bara mina intressen', 'Only my interests', 'Nur meine Interessen'],
  ['Barn', 'Children', 'Kinder'],
  ['Barnvänligt', 'Child-friendly', 'Kinderfreundlich'],
  ['Berätta', 'Tell me', 'Erzähl'],
  ['Berättarstil', 'Storytelling style', 'Erzählstil'],
  ['Beskriv utflykten', 'Describe the outing', 'Beschreibe den Ausflug'],
  ['Bilfrågesport', 'Car quiz', 'Autoquiz'],
  ['Blandat', 'Mixed', 'Gemischt'],
  ['Börja utan att läsa upp', 'Start without reading aloud', 'Ohne Vorlesen starten'],
  ['Dela med vänner', 'Share with friends', 'Mit Freunden teilen'],
  ['Det du väljer här berättar appen hellre om, och reseguiden kan säga till bara om det.', 'The app prefers to tell you about what you pick here, and the travel guide can alert you only about it.', 'Darüber erzählt die App bevorzugt, und der Reiseführer kann nur dazu Bescheid geben.'],
  ['Det du väljer lyfts fram först, både här, längs vägen och i reseguiden.', 'What you choose is shown first, here, along the route and in the travel guide.', 'Was du wählst, wird zuerst gezeigt – hier, entlang der Route und im Reiseführer.'],
  ['Din fråga', 'Your question', 'Deine Frage'],
  ['Dina intressen', 'Your interests', 'Deine Interessen'],
  ['Ditt konto', 'Your account', 'Dein Konto'],
  ['Ditt namn', 'Your name', 'Dein Name'],
  ['Ditt namn (valfritt)', 'Your name (optional)', 'Dein Name (optional)'],
  ['Ditt namn när du delar platser', 'Your name when you share places', 'Dein Name beim Teilen von Orten'],
  ['Du får höra var du är, vad orten är känd för och vad som har hänt här.', 'You hear where you are, what the place is known for and what has happened here.', 'Du hörst, wo du bist, wofür der Ort bekannt ist und was hier geschehen ist.'],
  ['Du har inte gett appen tillåtelse att se din position. Du kan söka efter en plats under inställningar (⚙).', 'You have not allowed the app to see your location. You can search for a place in settings (⚙).', 'Du hast der App den Standortzugriff nicht erlaubt. Du kannst in den Einstellungen (⚙) nach einem Ort suchen.'],
  ['Du är nära', 'You are near', 'Du bist in der Nähe von'],
  ['E-post', 'Email', 'E-Mail'],
  ['Egna platser', 'Your own places', 'Eigene Orte'],
  ['En enkel skärm med fyra stora knappar:', 'A simple screen with four big buttons:', 'Ein einfacher Bildschirm mit vier großen Tasten:'],
  ['Engelska', 'English', 'Englisch'],
  ['Svenska', 'Swedish', 'Schwedisch'],
  ['Tyska', 'German', 'Deutsch'],
  ['Fakta, som vanligt', 'Facts, as usual', 'Fakten, wie gewohnt'],
  ['Finns i varje öppnat kort och här nedanför. Skicka en kort kommentar om något är fel, så rättar vi det.', 'Available in every opened card and below. Send a short comment if something is wrong and we will fix it.', 'In jeder geöffneten Karte und hier unten. Schick einen kurzen Kommentar, wenn etwas falsch ist, dann korrigieren wir es.'],
  ['Flikarna längst ner', 'The tabs at the bottom', 'Die Reiter unten'],
  ['Fråga', 'Ask', 'Fragen'],
  ['Fråga med rösten', 'Ask by voice', 'Per Stimme fragen'],
  ['Fråga något om platsen…', 'Ask something about the place…', 'Frag etwas über den Ort…'],
  ['Fråga om platsen', 'Ask about the place', 'Frag zum Ort'],
  ['Frågor som läses upp så att alla i bilen kan svara. Med en AI-nyckel blir det nya frågor varje gång.', 'Questions read aloud so everyone in the car can answer. With an AI key you get new questions every time.', 'Fragen werden vorgelesen, damit alle im Auto antworten können. Mit einem KI-Schlüssel gibt es jedes Mal neue Fragen.'],
  ['Frågor som läses upp så att alla i bilen kan svara. AI:n gör nya frågor varje gång.', 'Questions read aloud so everyone in the car can answer. The AI makes new questions every time.', 'Fragen werden vorgelesen, damit alle im Auto antworten können. Die KI erstellt jedes Mal neue Fragen.'],
  ['För barn', 'For children', 'Für Kinder'],
  ['För historienörden', 'For history buffs', 'Für Geschichtsfans'],
  ['För vem?', 'For whom?', 'Für wen?'],
  ['Gemini API-nyckel', 'Gemini API key', 'Gemini-API-Schlüssel'],
  ['Glömt lösenordet?', 'Forgot your password?', 'Passwort vergessen?'],
  ['Google API-nyckel', 'Google API key', 'Google-API-Schlüssel'],
  ['Google kräver det, men varje månad ingår en gratiskvot som räcker långt för en person (ungefär en miljon tecken uppläsning). Du får en fråga om det i nästa steg om det behövs.', 'Google requires it, but each month includes a free quota that goes a long way for one person (about a million characters of speech). You will be asked in the next step if needed.', 'Google verlangt das, aber jeden Monat gibt es ein Gratiskontingent, das für eine Person weit reicht (etwa eine Million Zeichen Sprachausgabe). Bei Bedarf wirst du im nächsten Schritt gefragt.'],
  ['Google-nyckel', 'Google key', 'Google-Schlüssel'],
  ['Gå till', 'Go to', 'Gehe zu'],
  ['Gör ett förslag', 'Make a suggestion', 'Vorschlag machen'],
  ['Gör förslag', 'Suggest', 'Vorschlagen'],
  ['Halvdag', 'Half day', 'Halber Tag'],
  ['Heldag', 'Full day', 'Ganzer Tag'],
  ['Historia', 'History', 'Geschichte'],
  ['Hitta hit', 'Directions', 'Route'],
  ['Kör hit', 'Drive here', 'Hinfahren'],
  ['Hitta laddstolpar', 'Find chargers', 'Ladestationen finden'],
  ['Hitta mat', 'Find food', 'Essen finden'],
  ['Hur många bor här?', 'How many people live here?', 'Wie viele Menschen wohnen hier?'],
  ['Hur nära', 'How close', 'Wie nah'],
  ['Hämta delade platser', 'Load shared places', 'Geteilte Orte laden'],
  ['Händelser och historiska platser i närheten. Tryck på ett kort för att läsa mer, eller på', 'Events and historic places nearby. Tap a card to read more, or', 'Ereignisse und historische Orte in der Nähe. Tippe auf eine Karte, um mehr zu lesen, oder auf'],
  ['Här', 'Here', 'Hier'],
  ['Hör historien om platsen du är på.', 'Hear the story of the place you are at.', 'Hör die Geschichte des Ortes, an dem du bist.'],
  ['Hör mer', 'Hear more', 'Mehr hören'],
  ['I närheten', 'Nearby', 'In der Nähe'],
  ['Inga evenemang hittades i närheten. Listan kommer från Visit Sweden, och alla regioner är inte anslutna ännu.', 'No events found nearby. The list comes from Visit Sweden, and not all regions are connected yet.', 'Keine Veranstaltungen in der Nähe gefunden. Die Liste stammt von Visit Sweden, und noch sind nicht alle Regionen angeschlossen.'],
  ['Inga nycklar eller konton behövs för att börja. Appen säger till om något blir bättre med en egen nyckel, till exempel en mer mänsklig röst.', 'No keys or accounts are needed to start. The app tells you when something gets better with your own key, such as a more human voice.', 'Zum Start brauchst du weder Schlüssel noch Konto. Die App sagt Bescheid, wenn etwas mit einem eigenen Schlüssel besser wird, etwa eine menschlichere Stimme.'],
  ['Inga sevärdheter hittades i närheten.', 'No sights found nearby.', 'Keine Sehenswürdigkeiten in der Nähe gefunden.'],
  ['Ingen AI-nyckel. Frågor besvaras med sökning i Wikipedia.', 'No AI key. Questions are answered by searching Wikipedia.', 'Kein KI-Schlüssel. Fragen werden per Wikipedia-Suche beantwortet.'],
  ['Starta Google Maps', 'Start Google Maps', 'Google Maps starten'],
  ['Tryck var som helst', 'Tap anywhere', 'Irgendwo tippen'],
  ['Jag hörde inget svar. Tryck på Åk dit, eller på 🎤 och säg ja.', 'I heard no answer. Tap Go there, or tap 🎤 and say yes.', 'Ich habe keine Antwort gehört. Tippe auf Hinfahren oder auf 🎤 und sag ja.'],
  ['Appen får inte använda mikrofonen. Tryck på 🎤 och välj Tillåt.', 'The app may not use the microphone. Tap 🎤 and choose Allow.', 'Die App darf das Mikrofon nicht nutzen. Tippe auf 🎤 und wähle Zulassen.'],
  ['Vad är det där?', 'What is that?', 'Was ist das?'],
  ['Fota en byggnad eller utsikt, så berättar appen vad det är. Eller peka med telefonen.', 'Take a photo of a building or view and the app tells you what it is. Or point with your phone.', 'Fotografiere ein Gebäude oder eine Aussicht, dann sagt dir die App, was es ist. Oder zeig mit dem Telefon darauf.'],
  ['Peka telefonen mot det du ser, så gissar appen vad det är utifrån riktningen. Med en AI-nyckel kan du också fota.', 'Point your phone at what you see and the app guesses what it is from the direction. With an AI key you can also take a photo.', 'Richte das Telefon auf das, was du siehst, dann errät die App es anhand der Richtung. Mit einem KI-Schlüssel kannst du auch fotografieren.'],
  ['🧭 Peka', '🧭 Point', '🧭 Zeigen'], ['📷 Fota', '📷 Photo', '📷 Foto'],
  ['Håll telefonen stilla och peka mot det du ser…', 'Hold the phone still and point at what you see…', 'Halte das Telefon still und zeig auf das, was du siehst…'],
  ['Tittar på bilden…', 'Looking at the photo…', 'Sehe mir das Foto an…'],
  ['Tryck på Var är jag? först, så vet jag var du står.', 'Tap Where am I? first so I know where you are.', 'Tippe zuerst auf Wo bin ich?, damit ich weiß, wo du bist.'],
  ['Telefonen ger ingen kompassriktning här. Prova att fota i stället, eller titta under Sevärt.', 'The phone gives no compass direction here. Try a photo instead, or look under Sights.', 'Das Telefon liefert hier keine Kompassrichtung. Versuch es mit einem Foto oder schau unter Sehenswert.'],
  ['Då och nu', 'Then and now', 'Damals und heute'],
  ['Gamla fotografier från trakten. Tryck på en bild för att se hur platsen ser ut i dag.', 'Old photographs from the area. Tap a picture to see what the place looks like today.', 'Alte Fotos aus der Gegend. Tippe auf ein Bild, um zu sehen, wie der Ort heute aussieht.'],
  ['Se platsen i dag', 'See the place today', 'Den Ort heute sehen'],
  ['Tema', 'Theme', 'Thema'], ['Allt', 'Everything', 'Alles'],
  ['🏰 Slott', '🏰 Castles', '🏰 Schlösser'], ['🪓 Vikingar och forntid', '🪓 Vikings and prehistory', '🪓 Wikinger und Vorzeit'], ['⛪ Kyrkor', '⛪ Churches', '⛪ Kirchen'], ['🌲 Natur', '🌲 Nature', '🌲 Natur'], ['🖼 Museer', '🖼 Museums', '🖼 Museen'], ['🎬 Filmplatser', '🎬 Film locations', '🎬 Drehorte'],
  ['Filmplats', 'Film location', 'Drehort'], ['Natur', 'Nature', 'Natur'],
  ['🎧 Starta ljudguiden', '🎧 Start the audio guide', '🎧 Audioguide starten'],
  ['Ljudguiden berättar om varje stopp när du kommer fram och säger sedan vart du ska gå. Låt appen vara öppen.', 'The audio guide tells you about each stop when you arrive and then says where to walk next. Keep the app open.', 'Der Audioguide erzählt bei jedem Stopp, sobald du ankommst, und sagt dann, wohin es weitergeht. Lass die App offen.'],
  ['🎧 Ljudguide', '🎧 Audio guide', '🎧 Audioguide'], ['Visa vägen', 'Show the way', 'Weg zeigen'], ['Jag är här', 'I am here', 'Ich bin da'], ['Hoppa över', 'Skip', 'Überspringen'], ['Avsluta ljudguiden', 'End the audio guide', 'Audioguide beenden'],
  ['Samla platser', 'Collect places', 'Orte sammeln'], ['sevärdheter', 'sights', 'Sehenswürdigkeiten'], ['orter', 'towns', 'Orte'], ['län', 'counties', 'Provinzen'], ['land', 'country', 'Land'], ['länder', 'countries', 'Länder'], ['Klart!', 'Done!', 'Geschafft!'],
  ['Var nära en sevärdhet så hamnar den här som en stämpel. Samla märken för slott, runstenar, kyrkor, län och mer.', 'Get close to a sight and it lands here as a stamp. Collect badges for castles, rune stones, churches, counties and more.', 'Sei in der Nähe einer Sehenswürdigkeit, dann landet sie hier als Stempel. Sammle Abzeichen für Schlösser, Runensteine, Kirchen, Provinzen und mehr.'],
  ['Första stämpeln', 'First stamp', 'Erster Stempel'], ['Upptäckare', 'Explorer', 'Entdecker'], ['Äventyrare', 'Adventurer', 'Abenteurer'], ['Slottsjägare', 'Castle hunter', 'Schlossjäger'], ['Runjägare', 'Rune hunter', 'Runenjäger'], ['Kyrkvandrare', 'Church walker', 'Kirchenwanderer'], ['Naturälskare', 'Nature lover', 'Naturfreund'], ['Museiråtta', 'Museum buff', 'Museumsfan'], ['Ortsamlare', 'Town collector', 'Ortesammler'], ['Långfärd', 'Long journey', 'Weite Reise'], ['Hela Sverige', 'All of Sweden', 'Ganz Schweden'], ['Världsresenär', 'Globetrotter', 'Weltenbummler'],
  ['Felrapporter', 'Problem reports', 'Fehlermeldungen'], ['🔔 Få en notis vid nya rapporter', '🔔 Get notified of new reports', '🔔 Bei neuen Meldungen benachrichtigen'],
  ['🔔 Du får en notis när en ny rapport kommer, så länge appen är öppen eller ligger i bakgrunden.', '🔔 You get a notification when a new report arrives, as long as the app is open or in the background.', '🔔 Du bekommst eine Benachrichtigung bei neuen Meldungen, solange die App offen ist oder im Hintergrund läuft.'],
  ['Ny version finns · tryck för att uppdatera', 'New version available · tap to update', 'Neue Version verfügbar · tippen zum Aktualisieren'],
  ['✓ Appen är uppdaterad till senaste versionen', '✓ The app is updated to the latest version', '✓ Die App ist auf dem neuesten Stand'],
  ['Ingen svensk röst hittades', 'No Swedish voice found', 'Keine schwedische Stimme gefunden'],
  ['Innehållsspråk', 'Language', 'Sprache'],
  ['Inställningar', 'Settings', 'Einstellungen'],
  ['Inställningar (⚙)', 'Settings (⚙)', 'Einstellungen (⚙)'],
  ['Intressen', 'Interests', 'Interessen'],
  ['Jag vill äta om', 'I want to eat in', 'Ich möchte essen in'],
  ['Jag vill stanna om', 'I want to stop in', 'Ich möchte anhalten in'],
  ['Karta', 'Map', 'Karte'],
  ['Karta och lista över sevärdheter runt dig.', 'Map and list of sights around you.', 'Karte und Liste der Sehenswürdigkeiten um dich herum.'],
  ['Klar', 'Done', 'Fertig'],
  ['Klistra in.', 'Paste it.', 'Einfügen.'],
  ['Knappar och lägen', 'Buttons and modes', 'Tasten und Modi'],
  ['Konto', 'Account', 'Konto'],
  ['Kopiera nyckeln och klistra in den i rutan ovan. Under rutan ser du direkt om den fungerar.', 'Copy the key and paste it into the box above. Below the box you will see right away whether it works.', 'Kopiere den Schlüssel und füge ihn oben ein. Darunter siehst du sofort, ob er funktioniert.'],
  ['Kort', 'Short', 'Kurz'],
  ['Kyrkor & kloster', 'Churches & monasteries', 'Kirchen & Klöster'],
  ['Källor:', 'Sources:', 'Quellen:'],
  ['Körläge', 'Car mode', 'Fahrmodus'],
  ['🚗 Körläge', '🚗 Car mode', '🚗 Fahrmodus'],
  ['Körläge · du är nära', 'Car mode · you are near', 'Fahrmodus · du bist bei'],
  ['Laddstolpe', 'Charger', 'Ladestation'],
  ['Lekplats', 'Playground', 'Spielplatz'],
  ['Levande berättelse', 'Lively story', 'Lebendige Erzählung'],
  ['Logga in', 'Sign in', 'Anmelden'],
  ['Logga ut', 'Sign out', 'Abmelden'],
  ['Logga in för att spara inställningar och dela platser med vänner. API-nycklarna sparas krypterade med en nyckelkod som bara du känner till.', 'Sign in to save settings and share places with friends. API keys are stored encrypted with a key code only you know.', 'Melde dich an, um Einstellungen zu speichern und Orte mit Freunden zu teilen. API-Schlüssel werden mit einem Code verschlüsselt, den nur du kennst.'],
  ['Logga in med Google', 'Sign in with Google', 'Mit Google anmelden'],
  ['Logga in med e-post i stället', 'Sign in with email instead', 'Stattdessen mit E-Mail anmelden'],
  ['Logga in ovan först, så sparas nycklarna i ditt konto. Då räcker det att klistra in dem en gång, till exempel på datorn, och sedan logga in i telefonen.', 'Sign in above first and the keys are saved in your account. Then you only need to paste them once, for example on a computer, and sign in on the phone.', 'Melde dich oben zuerst an, dann werden die Schlüssel in deinem Konto gespeichert. Du musst sie nur einmal einfügen, etwa am Computer, und dich dann am Telefon anmelden.'],
  ['Logga in så sparas dina nycklar och inställningar, och du kan dela platser med vänner. Utan konto fungerar allt annat som vanligt.', 'Sign in to save your keys and settings and share places with friends. Without an account everything else works as usual.', 'Melde dich an, um Schlüssel und Einstellungen zu speichern und Orte mit Freunden zu teilen. Ohne Konto funktioniert alles andere wie gewohnt.'],
  ['Logga in under ⚙ för att skapa en grupp, bjuda in vänner och se varandras platser, eller föreslå en plats som alla ska få se.', 'Sign in under ⚙ to create a group, invite friends and see each other’s places, or suggest a place for everyone to see.', 'Melde dich unter ⚙ an, um eine Gruppe zu erstellen, Freunde einzuladen und eure Orte zu sehen oder einen Ort für alle vorzuschlagen.'],
  ['Lägg in ett betalkort.', 'Add a payment card.', 'Hinterlege eine Zahlungskarte.'],
  ['Lägg in ett mål ovan så letar jag längs vägen i stället.', 'Enter a destination above and I will search along the route instead.', 'Gib oben ein Ziel ein, dann suche ich entlang der Route.'],
  ['Längd', 'Length', 'Länge'],
  ['Läs upp', 'Read aloud', 'Vorlesen'],
  ['Läs upp allt', 'Read everything', 'Alles vorlesen'],
  ['Läs upp automatiskt', 'Read aloud automatically', 'Automatisch vorlesen'],
  ['Läser upp', 'Reading', 'Liest vor'],
  ['Lång', 'Long', 'Lang'],
  ['Lås nyckeln', 'Lock the key', 'Schlüssel sperren'],
  ['Lösenord', 'Password', 'Passwort'],
  ['Lösenord (minst 6 tecken)', 'Password (at least 6 characters)', 'Passwort (mind. 6 Zeichen)'],
  ['Mat', 'Food', 'Essen'],
  ['Mat nära dig', 'Food near you', 'Essen in deiner Nähe'],
  ['Med en AI-nyckel gör appen om fakta om platsen till en berättelse i den stil du väljer, när du trycker', 'With an AI key the app turns facts about the place into a story in the style you choose when you tap', 'Mit einem KI-Schlüssel macht die App aus Fakten über den Ort eine Erzählung im gewählten Stil, wenn du tippst auf'],
  ['Med en Gemini-nyckel svarar en AI på det du frågar, skrivet eller med rösten, utifrån allt appen vet om platsen. Kostar ungefär 1–2 öre per fråga. Nyckeln sparas i telefonen, och krypterad i kontot om du har valt en nyckelkod.', 'With a Gemini key an AI answers what you ask, typed or spoken, based on everything the app knows about the place. Costs a fraction of a cent per question. The key is stored on the phone, and encrypted in your account if you have chosen a key code.', 'Mit einem Gemini-Schlüssel beantwortet eine KI deine Fragen, geschrieben oder gesprochen, anhand dessen, was die App über den Ort weiß. Kostet Bruchteile eines Cents pro Frage. Der Schlüssel liegt auf dem Telefon und verschlüsselt im Konto, wenn du einen Code gewählt hast.'],
  ['Med en Gemini-nyckel svarar en AI på dina frågor och kan berätta i olika stilar, till exempel för barn.', 'With a Gemini key an AI answers your questions and can tell stories in different styles, for example for children.', 'Mit einem Gemini-Schlüssel beantwortet eine KI deine Fragen und kann in verschiedenen Stilen erzählen, etwa für Kinder.'],
  ['Med en egen Google-nyckel läser appen upp med en mänsklig röst, visar betyg på matställen och översätter engelska texter. Nyckeln sparas i telefonen och skickas bara till Google. Är du inloggad kan den även sparas krypterad i ditt konto. Utan nyckel fungerar allt annat som vanligt, med telefonens egen röst.', 'With your own Google key the app reads aloud with a human voice, shows restaurant ratings and translates texts. The key is stored on the phone and only sent to Google. When signed in it can also be stored encrypted in your account. Without a key everything else works as usual, with the phone’s own voice.', 'Mit einem eigenen Google-Schlüssel liest die App mit menschlicher Stimme vor, zeigt Restaurantbewertungen und übersetzt Texte. Der Schlüssel liegt auf dem Telefon und geht nur an Google. Angemeldet kann er auch verschlüsselt im Konto liegen. Ohne Schlüssel funktioniert alles andere wie gewohnt, mit der Telefonstimme.'],
  ['Med rapporten skickas platsens namn och ungefärliga position, så att vi kan hitta felet.', 'The report includes the place name and approximate location so we can find the problem.', 'Mit der Meldung werden Ortsname und ungefähre Position gesendet, damit wir den Fehler finden.'],
  ['Min position', 'My location', 'Mein Standort'],
  ['Molnröst', 'Cloud voice', 'Cloud-Stimme'],
  ['Museer & konst', 'Museums & art', 'Museen & Kunst'],
  ['Musik, film och böcker', 'Music, film and books', 'Musik, Film und Bücher'],
  ['Mål', 'Destination', 'Ziel'],
  ['Namn när du delar', 'Name when sharing', 'Name beim Teilen'],
  ['Natur & utsikter', 'Nature & views', 'Natur & Aussichten'],
  ['Natur och djur', 'Nature and animals', 'Natur und Tiere'],
  ['Naturlig röst', 'Natural voice', 'Natürliche Stimme'],
  ['Nej', 'No', 'Nein'],
  ['Nej tack', 'No thanks', 'Nein danke'],
  ['Notis', 'Notification', 'Benachrichtigung'],
  ['Notis och uppläsning', 'Notification and voice', 'Benachrichtigung und Vorlesen'],
  ['Uppläsning', 'Read aloud', 'Vorlesen'],
  ['Nu', 'Now', 'Jetzt'],
  ['Ny betatestare? Börja här', 'New beta tester? Start here', 'Neu als Betatester? Hier starten'],
  ['Nyckel', 'Key', 'Schlüssel'],
  ['Nycklarna är dina egna och kopplade till ditt Google-konto, så ingen annan kan använda dem och du ser själv vad de kostar. Det tar ungefär 10 minuter och görs enklast på en dator. Följ guiderna under', 'The keys are your own and linked to your Google account, so nobody else can use them and you see what they cost. It takes about 10 minutes and is easiest on a computer. Follow the guides under', 'Die Schlüssel gehören dir und sind mit deinem Google-Konto verknüpft, niemand sonst kann sie nutzen, und du siehst die Kosten. Es dauert etwa 10 Minuten, am einfachsten am Computer. Folge den Anleitungen unter'],
  ['När grundades staden?', 'When was the town founded?', 'Wann wurde die Stadt gegründet?'],
  ['När guiden föreslår en plats', 'When the guide suggests a place', 'Wenn der Reiseführer einen Ort vorschlägt'],
  ['Något fel här? Rapportera', 'Something wrong here? Report it', 'Stimmt hier etwas nicht? Melden'],
  ['Om platsen du är på', 'About the place you are at', 'Über den Ort, an dem du bist'],
  ['Om platsen', 'About the place', 'Über den Ort'],
  ['Pauser nära dig', 'Breaks near you', 'Pausen in deiner Nähe'],
  ['Pauser', 'Breaks', 'Pausen'],
  ['Planera', 'Plan', 'Planen'],
  ['Planera resan', 'Plan the trip', 'Reise planen'],
  ['Platserna du besöker hamnar här av sig själva. Lägg till egna anteckningar och bilder, och dela dagboken när resan är slut.', 'The places you visit end up here automatically. Add your own notes and photos, and share the diary when the trip is over.', 'Besuchte Orte landen automatisch hier. Füge eigene Notizen und Fotos hinzu und teile das Tagebuch nach der Reise.'],
  ['Platsguiden berättar om platsen där du är, med hjälp av din position, Wikipedia, Wikidata och OpenStreetMap.', 'Platsguiden tells you about the place where you are, using your location, Wikipedia, Wikidata and OpenStreetMap.', 'Platsguiden erzählt dir vom Ort, an dem du bist – mithilfe deines Standorts, Wikipedia, Wikidata und OpenStreetMap.'],
  ['Platsguiden fungerar direkt, gratis och utan konto. Med två egna nycklar blir den mycket bättre:', 'Platsguiden works right away, free and without an account. With two keys of your own it gets much better:', 'Platsguiden funktioniert sofort, kostenlos und ohne Konto. Mit zwei eigenen Schlüsseln wird sie viel besser:'],
  ['Platsguiden är din reseguide i bilen och på promenaden. Ett tryck räcker, sedan berättar den.', 'Platsguiden is your travel guide in the car and on walks. One tap and it starts telling.', 'Platsguiden ist dein Reiseführer im Auto und beim Spaziergang. Ein Tipp genügt, dann erzählt sie.'],
  ['Prata med appen', 'Talk to the app', 'Mit der App sprechen'],
  ['Prova nu: var är jag?', 'Try now: where am I?', 'Jetzt testen: Wo bin ich?'],
  ['På gång i närheten', 'Happening nearby', 'Veranstaltungen in der Nähe'],
  ['Evenemang inom 4 mil, från Visit Sweden.', 'Events within 40 km, from Visit Sweden.', 'Veranstaltungen im Umkreis von 40 km, von Visit Sweden.'],
  ['På: säg "ja", "nej" eller "berätta mer"', 'On: say "yes", "no" or "tell me more"', 'An: sag „ja“, „nein“ oder „mehr“'],
  ['Rapportera fel', 'Report a problem', 'Fehler melden'],
  ['Rastplats', 'Rest area', 'Rastplatz'],
  ['Resa', 'Trip', 'Reise'],
  ['Resa till', 'Trip to', 'Reise nach'],
  ['Resan', 'The trip', 'Die Reise'],
  ['Resedagbok', 'Travel diary', 'Reisetagebuch'],
  ['Reseguide', 'Travel guide', 'Reiseführer'],
  ['Reseguide och körläge', 'Travel guide and car mode', 'Reiseführer und Fahrmodus'],
  ['Reseguiden', 'Travel guide', 'Reiseführer'],
  ['Reseguiden av', 'Guide off', 'Führer aus'],
  ['Reseguiden på', 'Guide on', 'Führer an'],
  ['Röst', 'Voice', 'Stimme'],
  ['Sevärt', 'Sights', 'Sehenswert'],
  ['Skapa ett projekt.', 'Create a project.', 'Erstelle ein Projekt.'],
  ['Skapa konto', 'Create account', 'Konto erstellen'],
  ['Skapa nyckeln.', 'Create the key.', 'Erstelle den Schlüssel.'],
  ['Skicka', 'Send', 'Senden'],
  ['Skicka synpunkt eller rapportera fel', 'Send feedback or report a problem', 'Feedback senden oder Fehler melden'],
  ['Skriv in vart du ska, och gärna stopp på vägen. Då visar jag sevärdheter och matställen längs rutten, och du kan öppna hela resan i Google Maps.', 'Enter where you are going, and any stops on the way. I will show sights and places to eat along the route, and you can open the whole trip in Google Maps.', 'Gib dein Ziel und gern Zwischenstopps ein. Ich zeige Sehenswürdigkeiten und Restaurants entlang der Route, und du kannst die ganze Reise in Google Maps öffnen.'],
  ['Skriv vart du ska. Appen visar sevärt, mat och pauser (laddning, toaletter, rastplatser) längs vägen.', 'Enter where you are going. The app shows sights, food and breaks (charging, toilets, rest areas) along the way.', 'Gib dein Ziel ein. Die App zeigt Sehenswertes, Essen und Pausen (Laden, Toiletten, Rastplätze) entlang der Strecke.'],
  ['Slag & försvar', 'Battles & defence', 'Schlachten & Festungen'],
  ['Slott & herrgårdar', 'Castles & manors', 'Schlösser & Herrenhäuser'],
  ['Sluta läsa upp', 'Stop reading', 'Vorlesen stoppen'],
  ['Slå på den när du kör. Appen säger då själv till när du närmar dig något intressant och frågar om du vill åka dit. Skärmen behöver vara tänd.', 'Turn it on while driving. The app then tells you when you approach something interesting and asks if you want to go there. The screen needs to stay on.', 'Schalte ihn beim Fahren ein. Die App meldet sich, wenn du dich etwas Interessantem näherst, und fragt, ob du hinfahren willst. Der Bildschirm muss an bleiben.'],
  ['Slå på tre tjänster.', 'Turn on three services.', 'Aktiviere drei Dienste.'],
  ['Spara sådant som inte finns i kartor och uppslagsverk, till exempel en gammal kvarngrund eller en historia du har hört. Platserna sparas bara i din telefon.', 'Save things that are not in maps or encyclopedias, such as an old mill foundation or a story you have heard. The places are only stored on your phone.', 'Speichere, was in keiner Karte steht, etwa ein altes Mühlenfundament oder eine Geschichte, die du gehört hast. Die Orte bleiben nur auf deinem Telefon.'],
  ['Sparar platsen bland dina favoriter.', 'Saves the place to your favourites.', 'Speichert den Ort in deinen Favoriten.'],
  ['Start', 'Start', 'Start'],
  ['Starta frågesporten', 'Start the quiz', 'Quiz starten'],
  ['Starta reseguiden på startsidan. Den säger till när du närmar dig något, både runt omkring dig och längs resan du har planerat.', 'Start the travel guide on the home screen. It tells you when you approach something, both around you and along your planned trip.', 'Starte den Reiseführer auf der Startseite. Er meldet sich, wenn du dich etwas näherst – in der Umgebung und entlang der geplanten Reise.'],
  ['Starta reseguiden – säger till om sevärt på vägen', 'Start the travel guide – tells you about sights on the way', 'Reiseführer starten – meldet Sehenswertes unterwegs'],
  ['Reseguiden är på · tryck för att stänga av', 'Travel guide is on · tap to turn off', 'Reiseführer ist an · tippen zum Ausschalten'],
  ['Startsidan. Den stora knappen', 'The home screen. The big button', 'Die Startseite. Die große Taste'],
  ['Stopp', 'Stop', 'Stopp'],
  ['Stopp på vägen, t.ex. Gränna', 'Stop on the way, e.g. Gränna', 'Zwischenstopp, z. B. Gränna'],
  ['Ställ en fråga om platsen, skriv eller prata. Där finns också bilfrågesporten med teman för barn och vuxna.', 'Ask a question about the place, typed or spoken. There is also the car quiz with themes for children and adults.', 'Stell eine Frage zum Ort, geschrieben oder gesprochen. Dort gibt es auch das Autoquiz mit Themen für Kinder und Erwachsene.'],
  ['Stäng', 'Close', 'Schließen'],
  ['Stäng körläget', 'Close car mode', 'Fahrmodus schließen'],
  ['Svara med rösten', 'Answer by voice', 'Per Stimme antworten'],
  ['Säg hur mycket tid ni har, så gör appen en runda med sevärt och mat som slutar där ni började.', 'Say how much time you have and the app plans a round trip with sights and food that ends where you started.', 'Sag, wie viel Zeit ihr habt, und die App plant eine Runde mit Sehenswertem und Essen, die am Ausgangspunkt endet.'],
  ['Säg hur mycket tid ni har, så gör appen en runda med sevärt som slutar där ni började.', 'Say how much time you have and the app plans a round trip with sights that ends where you started.', 'Sag, wie viel Zeit ihr habt, und die App plant eine Runde mit Sehenswertem, die am Ausgangspunkt endet.'],
  ['Säg till med', 'Alert by', 'Melden per'],
  ['Säg till om', 'Alert about', 'Melden bei'],
  ['Säger till om sevärt', 'Alerts you to sights', 'Meldet Sehenswertes'],
  ['Så fungerar appen', 'How the app works', 'So funktioniert die App'],
  ['Så skaffar du en AI-nyckel (ca 3 min)', 'How to get an AI key (about 3 min)', 'So bekommst du einen KI-Schlüssel (ca. 3 Min.)'],
  ['Så skaffar du en Google-nyckel (ca 5 min)', 'How to get a Google key (about 5 min)', 'So bekommst du einen Google-Schlüssel (ca. 5 Min.)'],
  ['Sök', 'Search', 'Suchen'],
  ['Sök plats', 'Search place', 'Ort suchen'],
  ['T.ex. Visby eller Rom', 'E.g. Visby or Rome', 'Z. B. Visby oder Rom'],
  ['T.ex. vi har tre timmar och två barn', 'E.g. we have three hours and two kids', 'Z. B. wir haben drei Stunden und zwei Kinder'],
  ['Ta bort nyckeln från telefonen', 'Remove the key from the phone', 'Schlüssel vom Telefon entfernen'],
  ['Telefonens röst', 'Phone voice', 'Telefonstimme'],
  ['Telefonens röst fungerar gratis. Med en egen Google-nyckel blir rösten mer mänsklig.', 'The phone voice is free. With your own Google key the voice becomes more human.', 'Die Telefonstimme ist kostenlos. Mit einem eigenen Google-Schlüssel klingt sie menschlicher.'],
  ['Tema', 'Theme', 'Thema'],
  ['Tips: på iPhone kan du ladda ner en bättre svensk röst under Inställningar › Hjälpmedel › Uppläst innehåll › Röster › Svenska (välj en "Förbättrad" eller "Premium"). På Android: installera Googles talmotor och svenska röstdata.', 'Tip: on iPhone you can download a better voice under Settings › Accessibility › Spoken Content › Voices (choose "Enhanced" or "Premium"). On Android: install Google’s speech engine and voice data.', 'Tipp: Auf dem iPhone kannst du unter Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen eine bessere Stimme laden („Erweitert“ oder „Premium“). Auf Android: Googles Sprachausgabe und Sprachdaten installieren.'],
  ['Tjänst', 'Service', 'Dienst'],
  ['Toalett', 'Toilet', 'Toilette'],
  ['Trakten', 'The area', 'Die Gegend'],
  ['Tryck', 'Tap', 'Tippe auf'],
  ['Tryck på "Var är jag?"', 'Tap "Where am I?"', 'Tippe auf „Wo bin ich?“'],
  ['Tryck på Berätta så läser jag upp om platsen. Starta reseguiden så säger jag till om sevärt på vägen.', 'Tap Tell me and I will read about the place. Start the travel guide and I will tell you about sights on the way.', 'Tippe auf Erzähl, dann lese ich über den Ort vor. Starte den Reiseführer, dann melde ich Sehenswertes unterwegs.'],
  ['Tryck på knappen så berättar jag om platsen du är på.', 'Tap the button and I will tell you about the place you are at.', 'Tippe auf die Taste, dann erzähle ich dir vom Ort, an dem du bist.'],
  ['Tryck på varje länk, se till att ditt projekt är valt högst upp och tryck', 'Tap each link, make sure your project is selected at the top, and tap', 'Tippe auf jeden Link, achte darauf, dass oben dein Projekt gewählt ist, und tippe auf'],
  ['Tyst', 'Quiet', 'Ruhe'],
  ['Under resan berättar appen själv om sevärt på vägen. Ett tryck på "Åk dit" så navigerar Google Maps dit.', 'During the trip the app tells you about sights on the way. Tap "Go there" and Google Maps navigates there.', 'Unterwegs erzählt die App von Sehenswertem. Ein Tipp auf „Hinfahren“, und Google Maps navigiert dorthin.'],
  ['Uppläsningen fungerade inte på den här telefonen.', 'Reading aloud did not work on this phone.', 'Vorlesen hat auf diesem Telefon nicht funktioniert.'],
  ['Utflykt', 'Outing', 'Ausflug'],
  ['Utflykt härifrån', 'Outing from here', 'Ausflug von hier'],
  ['Utforska en annan plats', 'Explore another place', 'Einen anderen Ort erkunden'],
  ['Vad finns att se?', 'What is there to see?', 'Was gibt es zu sehen?'],
  ['Vad gillar du?', 'What do you like?', 'Was magst du?'],
  ['Vad har hänt här?', 'What happened here?', 'Was ist hier passiert?'],
  ['Vad undrar du?', 'What do you wonder?', 'Was möchtest du wissen?'],
  ['Vad är fel? Till exempel fel fakta, fel plats, en konstig översättning eller något som inte fungerar.', 'What is wrong? For example wrong facts, wrong place, an odd translation or something that does not work.', 'Was ist falsch? Zum Beispiel falsche Fakten, falscher Ort, eine seltsame Übersetzung oder etwas, das nicht funktioniert.'],
  ['Valfritt', 'Optional', 'Optional'],
  ['Var är du?', 'Where are you?', 'Wo bist du?'],
  ['Var är jag?', 'Where am I?', 'Wo bin ich?'],
  ['Var är jag? Läs upp om platsen', 'Where am I? Read about the place', 'Wo bin ich? Über den Ort vorlesen'],
  ['Vart ska du? T.ex. Göteborg', 'Where are you going? E.g. Gothenburg', 'Wohin geht es? Z. B. Göteborg'],
  ['Vikingar & forntid', 'Vikings & prehistory', 'Wikinger & Vorzeit'],
  ['Vilken kommun hör jag till?', 'Which municipality am I in?', 'Zu welcher Gemeinde gehöre ich?'],
  ['Vill du ha koll på kostnaden kan du sätta en budget med varning under', 'To keep track of the cost, you can set a budget with an alert under', 'Um die Kosten im Blick zu behalten, kannst du ein Budget mit Warnung festlegen unter'],
  ['Vill du åka dit?', 'Want to go there?', 'Möchtest du hinfahren?'],
  ['Lägg till som stopp?', 'Add as a stop?', 'Als Stopp hinzufügen?'],
  ['Visa introduktionen igen', 'Show the introduction again', 'Einführung erneut zeigen'],
  ['Vuxna', 'Adults', 'Erwachsene'],
  ['Välj gärna några, så berättar appen hellre om sådant. Du kan ändra det sen.', 'Pick a few and the app will prefer telling you about them. You can change this later.', 'Wähle ein paar aus, dann erzählt die App bevorzugt davon. Du kannst es später ändern.'],
  ['Välj om den ska läsa upp, skicka en notis eller båda, och hur nära platserna ska vara.', 'Choose whether it reads aloud, sends a notification or both, and how close the places should be.', 'Wähle, ob er vorliest, eine Benachrichtigung sendet oder beides, und wie nah die Orte sein sollen.'],
  ['Välj röst', 'Choose voice', 'Stimme wählen'],
  ['Välkommen', 'Welcome', 'Willkommen'],
  ['eller', 'or', 'oder'],
  ['för att få det uppläst.', 'to have it read aloud.', ', um es vorlesen zu lassen.'],
  ['lägger till ett stopp, och hela rutten öppnas i Google Maps. Du kan också ladda ner resan så att den fungerar utan nät.', 'adds a stop, and the whole route opens in Google Maps. You can also download the trip so it works offline.', 'fügt einen Stopp hinzu, und die ganze Route öffnet sich in Google Maps. Du kannst die Reise auch herunterladen, damit sie offline funktioniert.'],
  ['läser upp var du är, ortens fakta och något som hänt i trakten. Längre ner finns egna platser, grupper och din resedagbok.', 'reads where you are, facts about the place and something that happened nearby. Further down are your own places, groups and your travel diary.', 'liest vor, wo du bist, Fakten zum Ort und etwas, das in der Gegend geschah. Weiter unten findest du eigene Orte, Gruppen und dein Reisetagebuch.'],
  ['nedan.', 'below.', 'unten.'],
  ['och', 'and', 'und'],
  ['och bocka i de tre tjänsterna ovan. Tryck', 'and tick the three services above. Tap', 'und hake die drei Dienste oben an. Tippe auf'],
  ['och följ stegen. Ett vanligt Gemini-abonnemang räknas inte här.', 'and follow the steps. A regular Gemini subscription does not count here.', 'und folge den Schritten. Ein normales Gemini-Abo zählt hier nicht.'],
  ['och logga in med ditt Google-konto. Ge projektet ett namn, till exempel', 'and sign in with your Google account. Give the project a name, for example', 'und melde dich mit deinem Google-Konto an. Gib dem Projekt einen Namen, zum Beispiel'],
  ['och logga in med samma Google-konto som ovan.', 'and sign in with the same Google account as above.', 'und melde dich mit demselben Google-Konto wie oben an.'],
  ['och lägg till', 'and add', 'und füge hinzu'],
  ['och välj', 'and choose', 'und wähle'],
  ['och välj ditt projekt (till exempel', 'and choose your project (for example', 'und wähle dein Projekt (zum Beispiel'],
  ['så att ingen annan kan använda den. Tryck på nyckelns namn. Under', 'so nobody else can use it. Tap the key’s name. Under', ', damit niemand sonst ihn nutzen kann. Tippe auf den Namen des Schlüssels. Unter'],
  ['välj', 'choose', 'wähle'],
  ['© OpenStreetMap-bidragsgivare', '© OpenStreetMap contributors', '© OpenStreetMap-Mitwirkende'],
  ['Ämnen', 'Topics', 'Themen'],
  ['Åk dit', 'Go there', 'Hinfahren'],
  ['Öppna', 'Open', 'Öffnen'],
  ['Öppna körläget', 'Open car mode', 'Fahrmodus öffnen'],
  ['Övrigt', 'Other', 'Sonstiges'],
  ['öppnar vägbeskrivningen i Google Maps.', 'opens directions in Google Maps.', 'öffnet die Route in Google Maps.'],
  ['☆ Stjärnan', '☆ The star', '☆ Der Stern'],
  ['🎤 Lyssnar: säg ja, nej eller berätta mer', '🎤 Listening: say yes, no or tell me more', '🎤 Ich höre zu: sag ja, nein oder mehr'],
  ['👧 Med barn', '👧 With kids', '👧 Mit Kindern'],
  ['🔊 Jämför röster (test för betatestare)', '🔊 Compare voices (beta test)', '🔊 Stimmen vergleichen (Betatest)'],
  ['🔊 Testa rösten', '🔊 Test the voice', '🔊 Stimme testen'],
  ['🚗 Bil', '🚗 Car', '🚗 Auto'],
  ['🚶 Promenad', '🚶 Walk', '🚶 Zu Fuß'],
  ['Om platsen du är på', 'About the place you are at', 'Über den Ort, an dem du bist'],
  ['Sluta läsa upp', 'Stop reading', 'Vorlesen stoppen'],
  ['Förslag', 'Suggestion', 'Vorschlag'],
  ['Visa ett annat förslag', 'Show another suggestion', 'Anderen Vorschlag zeigen'],
  ['Öppna i Google Maps', 'Open in Google Maps', 'In Google Maps öffnen'],
  ['Tillbaka', 'Back', 'Zurück'],
  ['Start nu', 'Start now', 'Jetzt starten'],
  ['Letar efter en bra tur…', 'Looking for a good tour…', 'Suche eine gute Tour…'],
  ['Mer info', 'More info', 'Mehr Infos'],
  ['Favoriter', 'Favourites', 'Favoriten'],
  ['Sevärdheter', 'Sights', 'Sehenswürdigkeiten'],
  ['Precis här', 'Right here', 'Genau hier'],
  ['Visste du?', 'Did you know?', 'Wusstest du?'],
  ['Orter runt omkring', 'Places around', 'Orte in der Umgebung'],
  ['Händelser i närheten', 'Events nearby', 'Ereignisse in der Nähe'],
  ['Mer i närheten', 'More nearby', 'Mehr in der Nähe'],
  ['Läs mer på Wikipedia', 'Read more on Wikipedia', 'Mehr auf Wikipedia lesen'],
  ['Tryck på Hör mer för en sammanfattning.', 'Tap Hear more for a summary.', 'Tippe auf Mehr hören für eine Zusammenfassung.'],
  ['Ett ögonblick…', 'One moment…', 'Einen Moment…'],
  ['Söker', 'Searching', 'Suche'],
  ['Platsen', 'The place', 'Der Ort'],
  ['Svar', 'Answer', 'Antwort'],
  ['invånare', 'inhabitants', 'Einwohner'],
  ['yta', 'area', 'Fläche'],
  ['grundad', 'founded', 'gegründet'],
  ['blev kommun', 'became municipality', 'Gemeinde seit'],
  ['över havet', 'above sea level', 'über dem Meer'],
  ['Kyrka', 'Church', 'Kirche'], ['Museum', 'Museum', 'Museum'], ['Slott/borg', 'Castle', 'Schloss/Burg'], ['Slott', 'Castle', 'Schloss'],
  ['Herrgård', 'Manor', 'Herrenhaus'], ['Ruin', 'Ruin', 'Ruine'], ['Fornlämning', 'Ancient monument', 'Bodendenkmal'], ['Utsiktsplats', 'Viewpoint', 'Aussichtspunkt'],
  ['Minnesmärke', 'Memorial', 'Denkmal'], ['Monument', 'Monument', 'Monument'], ['Konstverk', 'Artwork', 'Kunstwerk'], ['Sevärdhet', 'Sight', 'Sehenswürdigkeit'],
  ['Djurpark', 'Zoo', 'Zoo'], ['Nöjespark', 'Theme park', 'Freizeitpark'], ['Fästning', 'Fortress', 'Festung'], ['Kloster', 'Monastery', 'Kloster'],
  ['Restaurang', 'Restaurant', 'Restaurant'], ['Kafé', 'Café', 'Café'], ['Snabbmat', 'Fast food', 'Imbiss'], ['Glass', 'Ice cream', 'Eis'],
  ['Musik', 'Music', 'Musik'], ['Teater', 'Theatre', 'Theater'], ['Utställning', 'Exhibition', 'Ausstellung'], ['Konst', 'Art', 'Kunst'], ['Evenemang', 'Event', 'Veranstaltung'], ['Marknad', 'Market', 'Markt'],
  ['Egen plats', 'Own place', 'Eigener Ort'], ['Domkyrka', 'Cathedral', 'Dom'], ['Fyr', 'Lighthouse', 'Leuchtturm'], ['Vattenfall', 'Waterfall', 'Wasserfall'],
];

// Delar av text som byggs med siffror, t.ex. "om ca 12 min". [mönster, engelska, tyska]
const PATTERNS = [
  [/^till (.+)$/, 'to $1', 'nach $1'],
  [/^(\d+) tim$/, '$1 hrs', '$1 Std.'],
  [/^Om du kör (\d+) timmar om dagen behöver du sova (\d+) (?:natt|nätter) på vägen\.$/, 'If you drive $1 hours a day you need $2 overnight stay(s) on the way.', 'Wenn du $1 Stunden am Tag fährst, brauchst du unterwegs $2 Übernachtung(en).'],
  [/^efter ca (.+)$/, 'after about $1', 'nach ca. $1'],
  [/^(.+) från centrum$/, '$1 from the centre', '$1 vom Zentrum'],
  [/^Dag (\d+)$/, 'Day $1', 'Tag $1'],
  [/^Turer och aktiviteter i (.+)$/, 'Tours and activities in $1', 'Touren und Aktivitäten in $1'],
  [/^Turer i (.+)$/, 'Tours in $1', 'Touren in $1'],
  [/^Guidade turer och biljetter hos (.+?)\. Bokar du där får Platsguiden provision\.$/, 'Guided tours and tickets at $1. If you book there, Platsguiden earns a commission.', 'Geführte Touren und Tickets bei $1. Buchst du dort, erhält Platsguiden eine Provision.'],
  [/^(\d+) av (\d+) märken$/, '$1 of $2 badges', '$1 von $2 Abzeichen'],
  [/^(\d+) av (\d+)$/, '$1 of $2', '$1 von $2'],
  [/^Stopp (\d+) av (\d+)$/, 'Stop $1 of $2', 'Stopp $1 von $2'],
  [/^Visa mina stämplar \((\d+)\)$/, 'Show my stamps ($1)', 'Meine Stempel zeigen ($1)'],
  [/^Dölj stämplarna$/, 'Hide the stamps', 'Stempel ausblenden'],
  [/^🐞 (\d+) nya? felrapporte?r?$/, '🐞 $1 new report(s)', '🐞 $1 neue Meldung(en)'],
  [/^Nästa:$/, 'Next:', 'Nächster:'],
  [/^åt (norr|nordost|öster|sydost|söder|sydväst|väster|nordväst)$/, (m, d) => `to the ${({ norr: 'north', nordost: 'northeast', öster: 'east', sydost: 'southeast', söder: 'south', sydväst: 'southwest', väster: 'west', nordväst: 'northwest' })[d]}`, (m, d) => `Richtung ${({ norr: 'Norden', nordost: 'Nordosten', öster: 'Osten', sydost: 'Südosten', söder: 'Süden', sydväst: 'Südwesten', väster: 'Westen', nordväst: 'Nordwesten' })[d]}`],
  [/^Jag hörde: (.*)$/, 'I heard: $1', 'Ich habe gehört: $1'],
  [/^om ca (.+)$/, 'in about $1', 'in ca. $1'],
  [/^(\d+) min bilväg$/, '$1 min drive', '$1 Min. Fahrt'],
  [/^(\d+) min promenad$/, '$1 min walk', '$1 Min. zu Fuß'],
  [/^ca (\d\d:\d\d)$/, 'about $1', 'ca. $1'],
  [/^stanna (\d+) min$/, 'stay $1 min', '$1 Min. Aufenthalt'],
  [/^(.+) från vägen$/, '$1 from the road', '$1 von der Straße'],
  [/^(.+) bort$/, '$1 away', '$1 entfernt'],
  [/^Öppet (.+)$/, 'Open $1', 'Geöffnet $1'],
  [/^pågår till (.+)$/, 'until $1', 'bis $1'],
  [/^i dag(.*)$/, 'today$1', 'heute$1'],
  [/ kl (\d\d:\d\d)/, ' at $1', ' um $1'],
  [/^Gäller: (.+)$/, 'About: $1', 'Betrifft: $1'],
  [/^(\d+) sevärdheter$/, '$1 sights', '$1 Sehenswürdigkeiten'],
];

// Meningar i uppläsningen. Ordningen spelar roll: längre mönster först.
const DIRS = { norr: ['north', 'Norden'], nordost: ['northeast', 'Nordosten'], öster: ['east', 'Osten'], sydost: ['southeast', 'Südosten'], söder: ['south', 'Süden'], sydväst: ['southwest', 'Südwesten'], väster: ['west', 'Westen'], nordväst: ['northwest', 'Nordwesten'] };
const SPOKEN = [
  [/Om du kör (\d+) timmar om dagen behöver du sova (\d+) (?:natt|nätter) på vägen\. Förslag finns under Sova\./g, 'If you drive $1 hours a day you need $2 overnight stay(s) on the way. You will find suggestions under Sleep.', 'Wenn du $1 Stunden am Tag fährst, brauchst du unterwegs $2 Übernachtungen. Vorschläge findest du unter Schlafen.'],
  [/([\d,]+) (meter|kilometer) åt (norr|nordost|öster|sydost|söder|sydväst|väster|nordväst)/g, (m, n, u, d, lang) => (lang === 'de' ? `${n} ${u === 'meter' ? 'Meter' : 'Kilometer'} Richtung ${DIRS[d][1]}` : `${n.replace(',', '.')} ${u === 'meter' ? 'metres' : 'kilometres'} to the ${DIRS[d][0]}`)],
  [/Åt (norr|nordost|öster|sydost|söder|sydväst|väster|nordväst), /g, (m, d, lang) => (lang === 'de' ? `Richtung ${DIRS[d][1]}, ` : `To the ${DIRS[d][0]}, `)],
  [/ligger troligen ([^.]+)\./g, 'is probably $1.', 'liegt wahrscheinlich $1.'],
  [/, ([\d,]+ (?:meter|kilometer|metres|kilometres|Meter|Kilometer)) bort, /g, ', $1 away, ', ', $1 entfernt, '],
  [/Grattis! Du har fått märket ([^.]+)\./g, 'Congratulations! You earned the badge $1.', 'Glückwunsch! Du hast das Abzeichen $1 bekommen.'],
  [/Ljudguiden är igång\. Vi har (\d+) stopp\. Första stoppet är (.+?)\. Jag berättar när du är framme\./g, 'The audio guide is on. We have $1 stops. The first stop is $2. I will tell you when you get there.', 'Der Audioguide läuft. Wir haben $1 Stopps. Der erste Stopp ist $2. Ich erzähle, wenn du da bist.'],
  [/Nu är du framme vid (.+?)\. /g, 'You have arrived at $1. ', 'Du bist jetzt bei $1. '],
  [/När du är klar: nästa stopp är (.+?)\./g, 'When you are ready: the next stop is $1.', 'Wenn du so weit bist: der nächste Stopp ist $1.'],
  [/Det var sista stoppet\. Tack för promenaden!/g, 'That was the last stop. Thanks for the walk!', 'Das war der letzte Stopp. Danke für den Spaziergang!'],
  [/Här är en temaresa om /g, 'Here is a themed tour about ', 'Hier ist eine Thementour über '],
  [/Klart, (.+?) är tillagt som stopp\. Tryck på den stora knappen så startar Google Maps\./g, 'Done, $1 is added as a stop. Tap the big button to start Google Maps.', 'Erledigt, $1 ist als Stopp hinzugefügt. Tippe auf die große Taste, dann startet Google Maps.'],
  [/Okej\. Tryck på den stora knappen så startar Google Maps mot (.+?)\./g, 'Okay. Tap the big button to start Google Maps to $1.', 'Okay. Tippe auf die große Taste, dann startet Google Maps nach $1.'],
  [/Ett ögonblick, jag kollar var du är\./g, 'One moment, I am checking where you are.', 'Einen Moment, ich prüfe, wo du bist.'],
  [/Du är vid ([^,]+), i ([^.]+?)\. Platsen hör till ([^,.]+), i ([^.]+)\./g, 'You are at $1, in $2. This place belongs to $3, in $4.', 'Du bist bei $1, in $2. Der Ort gehört zu $3, in $4.'],
  [/Du är i ([^.]+?)\. Platsen hör till ([^,.]+), i ([^.]+)\./g, 'You are in $1. This place belongs to $2, in $3.', 'Du bist in $1. Der Ort gehört zu $2, in $3.'],
  [/Du är vid ([^,]+), i ([^.]+)\./g, 'You are at $1, in $2.', 'Du bist bei $1, in $2.'],
  [/Du är i ([^.]+)\./g, 'You are in $1.', 'Du bist in $1.'],
  [/Platsen hör till ([^(.]+?) \(([^)]+)\)\./g, 'This place belongs to $1 ($2).', 'Der Ort gehört zu $1 ($2).'],
  [/Platsen hör till ([^,.]+), i ([^.]+)\./g, 'This place belongs to $1, in $2.', 'Der Ort gehört zu $1, in $2.'],
  [/Platsen hör till ([^.]+)\./g, 'This place belongs to $1.', 'Der Ort gehört zu $1.'],
  [/I (.+?) bor ungefär ([\d\s ]+) personer \((\d{4})\)\./g, 'About $2 people live in $1 ($3).', 'In $1 leben etwa $2 Menschen ($3).'],
  [/Du är inte inne i någon tätort, men i ([^.]+)\./g, 'You are not in a town, but in $1.', 'Du bist in keinem Ort, aber in $1.'],
  [/Du är inte inne i någon tätort\./g, 'You are not in a town.', 'Du bist in keinem Ort.'],
  [/Närmaste stad är ([^,]+), ([^ ]+) km bort\./g, 'The nearest city is $1, $2 km away.', 'Die nächste Stadt ist $1, $2 km entfernt.'],
  [/Närmaste ort är ([^,]+), ([^ ]+) (km|m) bort\./g, 'The nearest town is $1, $2 $3 away.', 'Der nächste Ort ist $1, $2 $3 entfernt.'],
  [/I (.+?) bor ungefär ([\d\s ]+) personer, enligt siffror från (\d{4})\./g, 'About $2 people live in $1, according to figures from $3.', 'In $1 leben etwa $2 Menschen, laut Zahlen von $3.'],
  [/I (.+?) bor ungefär ([\d\s ]+) personer\./g, 'About $2 people live in $1.', 'In $1 leben etwa $2 Menschen.'],
  [/Precis där du står: /g, 'Right where you are: ', 'Genau dort, wo du stehst: '],
  [/I närheten finns (.+?)\./g, (m, a, lang) => (lang === 'de' ? `In der Nähe gibt es ${a.replace(/ och /g, ' und ')}.` : `Nearby you will find ${a.replace(/ och /g, ' and ')}.`)],
  [/Visste du det här om (.+?)\? /g, 'Did you know this about $1? ', 'Wusstest du das über $1? '],
  [/Historiska händelser i närheten\. /g, 'Historic events nearby. ', 'Historische Ereignisse in der Nähe. '],
  [/En historisk händelse i närheten\. /g, 'A historic event nearby. ', 'Ein historisches Ereignis in der Nähe. '],
  [/År ([^:]+): /g, 'In $1: ', 'Im Jahr $1: '],
  [/ kilometer härifrån/g, ' kilometres from here', ' Kilometer von hier'],
  [/ meter härifrån/g, ' metres from here', ' Meter von hier'],
  [/alldeles i närheten/g, 'very close by', 'ganz in der Nähe'],
  [/På din rutt: /g, 'On your route: ', 'Auf deiner Route: '],
  [/Här i närheten: /g, 'Nearby: ', 'In der Nähe: '],
  [/Nu kommer du till (.+?) i (.+?)\. /g, 'You are now arriving in $1 in $2. ', 'Du kommst jetzt nach $1 in $2. '],
  [/Nu kommer du till (.+?)\. /g, 'You are now arriving in $1. ', 'Du kommst jetzt nach $1. '],
  [/Vill du lägga till det som stopp\?/g, 'Do you want to add it as a stop?', 'Möchtest du es als Stopp hinzufügen?'],
  [/Vill du åka dit\? Säg ja eller nej\./g, 'Do you want to go there? Say yes or no.', 'Möchtest du hinfahren? Sag ja oder nein.'],
  [/Vill du åka dit\?/g, 'Do you want to go there?', 'Möchtest du hinfahren?'],
  [/Säg ja, nej eller berätta mer\./g, 'Say yes, no or tell me more.', 'Sag ja, nein oder mehr.'],
  [/Tryck på Åk dit\./g, 'Tap Go there.', 'Tippe auf Hinfahren.'],
  [/Det ligger (.+?)\./g, 'It is $1.', 'Es ist $1.'],
  [/Det var allt jag vet om (.+?)\. Tryck på Åk dit om du vill åka dit\./g, 'That is all I know about $1. Tap Go there if you want to go.', 'Das ist alles, was ich über $1 weiß. Tippe auf Hinfahren, wenn du hin willst.'],
  [/Jag hittade inte mer om (.+?)\./g, 'I found nothing more about $1.', 'Ich habe nichts weiter über $1 gefunden.'],
  [/Reseguiden är på\. Jag berättar när du närmar dig något intressant(, även längs din rutt)?\. Låt appen vara öppen med skärmen tänd\./g, (m, a, lang) => (lang === 'de' ? `Der Reiseführer ist an. Ich erzähle, wenn du dich etwas Interessantem näherst${a ? ', auch entlang deiner Route' : ''}. Lass die App mit eingeschaltetem Bildschirm offen.` : `The travel guide is on. I will tell you when you approach something interesting${a ? ', also along your route' : ''}. Keep the app open with the screen on.`)],
  [/Jag uppfattade inte det\. Säg till exempel ja, berätta mer eller var är jag\./g, 'I did not catch that. Say for example yes, tell me more or where am I.', 'Das habe ich nicht verstanden. Sag zum Beispiel ja, mehr oder wo bin ich.'],
  [/Här är sevärdheter i närheten\. /g, 'Here are sights nearby. ', 'Hier sind Sehenswürdigkeiten in der Nähe. '],
  [/, (\S+) kilometer bort\./g, ', $1 kilometres away.', ', $1 Kilometer entfernt.'],
  [/, (\S+) meter bort\./g, ', $1 metres away.', ', $1 Meter entfernt.'],
  [/Jag hittade inga sevärdheter i närheten\./g, 'I found no sights nearby.', 'Ich habe keine Sehenswürdigkeiten in der Nähe gefunden.'],
  [/På gång i närheten: /g, 'Happening nearby: ', 'In der Nähe los: '],
  [/(\d) meter\b/g, '$1 metres', '$1 Meter'],
  [/(\d) kilometer\b/g, '$1 kilometres', '$1 Kilometer'],
  [/Jag hittade inga evenemang i närheten just nu\./g, 'I found no events nearby right now.', 'Ich habe gerade keine Veranstaltungen in der Nähe gefunden.'],
];

const dict = { en: new Map(), de: new Map() };
for (const [sv, en, de] of ROWS) { dict.en.set(sv, en); dict.de.set(sv, de); }
export const UI_LANGS = { sv: 'Svenska', en: 'English', de: 'Deutsch' };

let current = 'sv';
let fallback = null; // (texter, språk) => Promise<översättningar>, via Google om nyckel finns
const cache = new Map();
export function setLang(l, fb) { current = UI_LANGS[l] ? l : 'sv'; fallback = fb || null; document.documentElement.lang = current; }
export const lang = () => current;

// Översätt en enskild sträng (det som syns på skärmen).
export function t(s) {
  if (current === 'sv' || !s) return s;
  const trimmed = s.trim();
  if (!trimmed) return s;
  const d = dict[current];
  const hit = d.get(trimmed);
  if (hit != null) return s.replace(trimmed, hit);
  // Sammansatta metarader: "Kyrka · 1,2 km bort · om ca 5 min"
  if (trimmed.includes(' · ')) return s.replace(trimmed, trimmed.split(' · ').map((p) => t(p)).join(' · '));
  for (const row of PATTERNS) {
    const re = row[0];
    if (!re.test(trimmed)) continue;
    const rep = current === 'en' ? row[1] : row[2];
    return s.replace(trimmed, trimmed.replace(re, (...m) => (typeof rep === 'function' ? rep(...m) : rep.replace(/\$(\d)/g, (_, i) => t(m[Number(i)])))));
  }
  const c = cache.get(`${current}:${trimmed}`);
  if (c) return s.replace(trimmed, c);
  if (trimmed.length > 15) { const sp = applySpoken(trimmed); if (sp !== trimmed) return s.replace(trimmed, sp); }
  return s;
}

const SV_HINT = /[åäöÅÄÖ]|\b(och|är|det|att|för|som|med|till|från|inte|finns|kan|har|du|jag|på)\b/;
const pending = new Set();
let pendingTimer = 0;
function queueFallback(text) {
  if (!fallback || cache.has(`${current}:${text}`) || text.length < 3 || !SV_HINT.test(text)) return;
  pending.add(text);
  clearTimeout(pendingTimer);
  pendingTimer = setTimeout(async () => {
    const list = [...pending].slice(0, 80);
    list.forEach((x) => pending.delete(x));
    try {
      const out = await fallback(list, current);
      list.forEach((x, i) => out[i] && cache.set(`${current}:${x}`, out[i]));
      translateTree(document.body);
    } catch { /* visa svenska */ }
  }, 300);
}

const done = new Set(); // redan översatta texter, så att de inte skickas till Google igen
const ATTRS = ['placeholder', 'aria-label', 'title'];
const SKIP = 'script,style,textarea,input,.no-i18n,[contenteditable]';
export function translateTree(root) {
  if (current === 'sv' || !root) return;
  if (root.nodeType === 3) return translateText(root);
  if (root.nodeType !== 1 || root.closest?.('.no-i18n')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = root;
  do {
    if (n.nodeType === 3) translateText(n);
    else if (n.nodeType === 1) {
      for (const a of ATTRS) {
        const v = n.getAttribute(a);
        if (v) { const tv = t(v); if (tv !== v) n.setAttribute(a, tv); }
      }
    }
  } while ((n = w.nextNode()));
}
function translateText(node) {
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  const v = node.nodeValue;
  if (done.has(v)) return;
  const tv = t(v);
  if (tv !== v) { done.add(tv); node.nodeValue = tv; }
  else if (fallback && v.trim().length > 2 && !p.closest('.answer,.more-box,.item-main p,.belongs-src')) queueFallback(v.trim());
}

let observer = null;
export function watchDom() {
  if (observer || current === 'sv') return;
  translateTree(document.documentElement);
  observer = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') translateText(m.target);
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); const tv = v && t(v); if (tv && tv !== v) m.target.setAttribute(m.attributeName, tv); }
      else m.addedNodes.forEach((n) => translateTree(n));
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

export function applySpoken(text) {
  let out = text;
  for (const [re, en, de] of SPOKEN) {
    const rep = current === 'en' ? en : (de ?? en);
    out = out.replace(re, typeof rep === 'function' ? (...m) => rep(...m.slice(0, -2), current) : rep);
  }
  return out;
}

// Uppläsning: kända meningar översätts här; resten (om Google-nyckel finns) via Google.
export async function tSpoken(text) {
  if (current === 'sv' || !text) return text;
  let out = applySpoken(text);
  if (fallback && SV_HINT.test(out)) {
    // Översätt bara de meningar som fortfarande ser svenska ut.
    const parts = out.match(/[^.!?]+[.!?]*\s*/g) || [out];
    const sv = parts.filter((p) => /[åäöÅÄÖ]|\b(och|är|det|att|för|som|med|till|från|inte|finns|har|du|jag)\b/.test(p));
    if (sv.length) {
      try {
        const tr = await fallback(sv.map((p) => p.trim()), current);
        let i = 0;
        out = parts.map((p) => (sv.includes(p) ? `${tr[i++] || p} ` : p)).join('');
      } catch { /* läs som det är */ }
    }
  }
  return out;
}
