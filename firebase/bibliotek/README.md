# Storiways eget bibliotek

Upplevelser som Storiway själv gör, betalda och gratis. Ägaren i Firestore är `storiway` (inget riktigt konto). De märks "Storiway" i appen. Det som andra skapar märks "Storiway Creator".

**Betalda texter får aldrig ligga i repot**, som är öppet. De finns bara i Firestore (`market/{id}/content`, låst tills någon har köpt) och i projektets mapp (`bibliotek/`, med källor, byggskript och den färdiga filen `bibliotek.json`).

1. Bygg filen med `bygg.mjs` i projektets mapp. Den kontrollerar längder, språk, svar och priser.
2. Logga in som granskare i appen, gå till Skapa eget och tryck på "Lägg in upplevelser från en fil".
3. Nya upplevelser ligger dolda tills granskaren godkänner dem. Läggs filen in igen byts texterna, men status och betyg står kvar.

Riktiga ljud ligger som `market/{id}/media/{steg}_snd`, och texten i stegets fält `snd` visar källa och licens.
