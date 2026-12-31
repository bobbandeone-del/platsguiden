# Adminsidan

`storiway.com/admin` (filerna `web/admin*`) visar användare, försäljning, intäkter, utgifter, kampanjer och förslag. Prova utan inloggning: `storiway.com/admin#exempel`, med påhittade siffror.

Siffrorna kommer från servern i `admin/`. Den är en egen del (codebase `admin`), så att den kan läggas upp utan försäljningsservern och utan hemligheter. Den läser det som försäljningsservern skriver och visar nollor tills dess. Webbläsaren har ingen egen läsrätt till siffrorna: `firestore.rules` nekar `sales`, `passes`, `payouts`, `meter` och `ledger`.

## Lägga upp

1. Ägarens dokument under `admins` ska ha `owner: true` (boolean). Klart sedan 26 dec 2026. Granskare utan fältet kommer inte in.
2. Kör `npm install` i `admin/` och sedan `firebase deploy --only functions:admin --project platsguiden` i den här mappen.
3. Logga in på `storiway.com/admin`.

## Hur många som använder appen

Funktionen `countOpen` (`admin/count.js`) räknar öppningar och personer i `stats`. Telefonens del är `rakna.js` i appen. Rutan "Så många använder appen" i fliken Användare visar dem.

- Alla öppningar räknas utan att något läses eller sparas i telefonen. Personer räknas bara om de har svarat ja i appen, eftersom 9 kap. 28 § lagen om elektronisk kommunikation kräver samtycke för att spara något i telefonen för statistik.
- Den som har sagt ja skickar också hur länge appen användes och vad som användes (`used` i `rakna.js`). Servern tar bara emot nycklarna i `KEYS` och `TOUR`, och summerar per månad i `stats/u_ÅÅÅÅ-MM`. En ny sak att mäta kräver ett anrop till `used`, en nyckel på servern och ett namn i `web/admin.js`. Är det mer än frågan i appen täcker måste folk få frågan igen (`YES`). Lägg upp servern före appen.
- `costs` i `overview.js` visar vad röst och AI har kostat per konto den här månaden, ur `access`. Bara belopp, aldrig vem.
- Samla aldrig in id, IP-adress eller plats här. Ändras något ska `integritet.html` ändras samtidigt (svenska, engelska, datum).
- `firestore.rules` behöver ingen ändring: `stats` finns inte där och är därför stängd för alla utom servern.

## Vilka konton som finns

`adminAccounts` ger namn, e-post och land för varje konto när ägaren fäller ut listan i fliken Användare. Landet sparas av appen i `users/{uid}.country` (`saveCountry` i `cloud.js`), och `storiway.com/land` (`web/worker.js`) talar om vilket det är. Visa aldrig kostnad eller användning i listan. Kostnaden var för sig visas först när minst `MIN_USERS` har kostat något.

## Testare

Rutan Testare i fliken Användare (`web/admin-testare.js`) använder funktionen `testers` på servern för röst och AI. Koden till den finns i PR 25 (`firebase/functions`) och är inte sammanslagen med main. Rutan säger till om servern saknas.

Inbjudningar: ägaren skapar en kod och skickar länken `#testa=kod`. Appen (`testa.js`) löser in den med funktionen `joinTest`. Koden gäller i 30 dagar och för högst 50 personer. Varje person får kosta högst 20 kr (går att ändra per inbjudan), sedan stängs röst, AI och översättning av. Upplevelserna är öppna tills ägaren avslutar, dock högst ett år. Allt sparas i samlingen `invites`, som bara servern når.

## Testa

Starta Firestore-emulatorn och kör `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test` i `admin/`.

## När något ändras

- Nya fält eller lägen i `sales` eller `passes`: ändra `admin/overview.js`.
- Kortavgiften är uppskattad (`cardFee`). Provision från partner och fasta utgifter skrivs in på sidan och sparas i `ledger`.
- Förslagen är fasta regler i `web/admin-tips.js`.
