# Storiway i bilen (Android Auto)

En liten Android-app som gör Storiway till en ljudapp på bilskärmen. Webbappen är kvar som förut och delar ingen kod med den här.

## Vad den gör
- **Berätta medan jag kör** (även vanliga spela-knappen): säger var du är, berättar om det som ligger närmast och
  fortsätter sedan av sig själv när du kör. Musiken pausas medan den pratar och kommer tillbaka efteråt.
- **Var är jag?** berättar en gång om platsen.
- **Nära dig** visar de tio närmaste platserna. Tryck på en för att höra om den.
- **Nästa** berättar om det som ligger näst närmast. **Föregående** läser om från början.

Fotot från platsens artikel visas som omslagsbild. Karta går inte att visa i en ljudapp.

Reglerna är desamma som i webbappen: det närmaste först, även små platser, svenska före engelska, och inget två gånger.
Källorna är Nominatim, Wikipedia, Wikidata och OpenStreetMap (Overpass). Appens egna texter finns bara på svenska än så länge.

## Röst
Telefonens bästa svenska röst används om inget annat är inställt. Med en egen nyckel till Google Cloud Text-to-Speech används
Googles naturliga röst. Nyckeln skrivs in i appen, sparas bara i telefonen och får aldrig ligga i koden. Nyckeln från webbappen
är låst till webbplatsen och fungerar inte här. Gör en egen, låst till appen `com.storiway.car` och fingeravtrycket som appen visar.

## Varför en ljudapp
Android Auto kör ljudappar som inte kommer från Google Play om *Okända källor* är påslaget i Android Autos utvecklarinställningar.
Appar gjorda med Car App Library (till exempel kategorin sevärdheter) måste installeras via Google Play.
Se https://developer.android.com/training/cars/testing.

## Bygga
Kräver Java 17 eller senare, Gradle 8.13 eller senare och Android SDK 36 (`ANDROID_HOME`).

    gradle testDebugUnitTest lintRelease assembleRelease

Signeringsnyckeln ligger inte i repot. Ange den med `STORIWAY_KEYSTORE` och `STORIWAY_KEYSTORE_PASSWORD`. Samma nyckel måste
användas varje gång, annars går en ny version inte att installera ovanpå den gamla. Höj `versionCode` i `app/build.gradle` för varje version.
