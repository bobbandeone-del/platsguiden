// Köpvillkoren (del A) och villkoren för skapare (del B). Samma text visas på villkor.html och skickas i bekräftelsen
// till köparen. Ändras villkoren: ändra båda språken och höj TERMS. Skaparen godkänner en viss version.
// Rader: "# " rubrik, "## " underrubrik, "- " punkt, annars ett stycke.
export const TERMS = '2026-12-30';

// Uppgifterna som lagen kräver att köparen får se. Så länge något saknas går det inte att ta betalt med riktiga pengar.
export const FIRM = { name: 'HolsIT AB', org: '559253-2757', vat: 'SE559253275701', address: 'Småstuguvägen 8, 165 72 Hässelby', email: '', phone: '' };
export const firmReady = (f = FIRM) => ['name', 'org', 'vat', 'address', 'email', 'phone'].every((k) => f[k]);

const A = {
  sv: `# Köpvillkor
## 1. Vem du köper av
Säljare är {name}, organisationsnummer {org}, momsregistreringsnummer {vat}. {name} driver Storiway.
- Adress, även för klagomål: {address}
- E-post: {email}
- Telefon: {phone}
Turer och spel kan vara skapade av andra. Det är ändå {name} du har avtal med och som ansvarar för köpet.
## 2. Vad du köper
Du köper tillgång till digitalt innehåll i Storiway, till exempel en guidad tur eller ett spel. Språk, längd och beskrivning visas före köpet. Innehållet är för eget bruk.
- Utrustning: en telefon med en aktuell version av Chrome, Safari, Edge eller Firefox.
- Internet krävs vid köp, inloggning och öppning.
- Vissa delar behöver plats, kamera eller ljud. Säger du nej fungerar inte de delarna.
- För en tur gäller priset hela gruppen. Du kan bjuda in andra att spela samma omgång. Högst 12 personer kan vara med, dig inräknad, och en del turer har en lägre gräns som visas före köpet. De andra behöver varken köpa eller ha konto. Betalas köpet tillbaka avslutas spelet för alla.
- Köpet är knutet till ditt konto och kräver inloggning. Köpt innehåll kan inte laddas ner som en egen fil.
- Du har tillgång i minst 12 månader från att du öppnar innehållet. Det du inte har öppnat kan du öppna i minst 24 månader från köpet. Se punkt 8.
## 3. Pris och betalning
Priset visas före köpet, inklusive moms, i den valuta som hör till språket du använder. Du betalar det visade priset. Momsen följer reglerna för landet där du bor. Därför frågar vi efter ditt land, och landet måste vara rätt. Din bank kan ta en avgift om kortet har en annan valuta.
Du kan köpa om du bor i ett land där försäljningen är öppen. Länderna visas före köpet.
Betalningen sker hos Stripe. Storiway ser aldrig ditt kortnummer. Efter köpet får du ett mejl med bekräftelse, de här villkoren och ångerblanketten.
## 4. Så går köpet till
- Du öppnar innehållets sida och ser pris, beskrivning och ångerrätt.
- Du trycker på köpknappen, som visar beloppet.
- Du kontrollerar köpet på Stripes betalsida. Fram till att du betalar kan du gå tillbaka och ändra eller avbryta.
- Avtalet är klart när betalningen är godkänd. Köpet finns på ditt konto, oftast inom några sekunder. Du väljer själv när du öppnar det.
Avtalet ingås på svenska eller engelska. Vi sparar uppgifterna om köpet. Du hittar det bland dina köp i appen, och villkoren som gällde finns i mejlet.
## 5. Ångerrätt
Du har rätt att ångra köpet inom 14 dagar från dagen efter köpet, utan att ange skäl. Slutar tiden på en helg eller helgdag gäller nästa vardag.
Ångerrätten upphör när du öppnar innehållet. Innan det öppnas godkänner du att det levereras direkt och bekräftar att ångerrätten då upphör. Du får en bekräftelse på det. Du behöver bara godkänna en gång per köp. Är det fel på innehållet kan du klaga även efter att du har öppnat det, se punkt 7.
Så ångrar du i appen:
- Öppna köpet under Mina turer och tryck på Ångra köpet här.
- Kontrollera uppgifterna och tryck på Bekräfta att du ångrar köpet.
Funktionen finns där under hela ångertiden. Du får ett mejl med datum och klockslag.
Du kan också ångra dig på något annat tydligt sätt, till exempel med e-post till {email} eller brev till {address}. Du kan använda blanketten längst ner. Det räcker att du skickar meddelandet innan tiden har gått ut.
Vi betalar tillbaka hela beloppet till samma betalsätt inom 14 dagar från att vi fick veta att du ångrar dig. Det kostar inget.
## 6. Presenter
Den som köper en present får en kod att ge bort. Koden kan lösas in en gång och har inget slutdatum. När mottagaren har öppnat innehållet gäller tiden i punkt 8.
Givaren kan ångra köpet under ångertiden så länge innehållet inte är öppnat, även om koden är inlöst. Då försvinner presenten från mottagarens konto, och pengarna går till den som betalade. Givaren godkänner vid köpet att ångerrätten upphör när mottagaren öppnar innehållet.
## 7. Fel i innehållet
Innehållet är felaktigt om det inte stämmer med beskrivningen eller inte går att använda så som du har rätt att räkna med. Klaga till {email}, gärna så snart du märker felet.
- Vi rättar felet utan kostnad och inom rimlig tid.
- Rättas inte felet kan du få prisavdrag. Är felet inte litet kan du i stället häva köpet och få tillbaka pengarna inom 14 dagar.
- Du kan ha rätt till skadestånd enligt konsumentköplagen.
- Vi gör de uppdateringar som behövs för att innehållet ska fungera och vara säkert under tiden i punkt 2.
Vi ansvarar för fel som visar sig inom tre år från att du fick innehållet. Under hela den tid vi har lovat tillgång ansvarar vi också för att den fungerar.
Ett museum kan stänga, en väg byggas om eller öppettider ändras efter att turen gjordes. Det är i sig inte ett fel. Men var beskrivningen fel när du köpte, eller går turen inte längre att använda som utlovat, har du samma rättigheter som vid andra fel.
## 8. Om innehållet försvinner
Slutar skaparen har du kvar det du har köpt under tiden i punkt 2. För en present räknas de 24 månaderna från köpet.
Innehåll som strider mot lag kan vi behöva stänga direkt. Stängs något innan din tid har gått ut, eller innan du har kunnat öppna det, får du pengarna tillbaka. Du behåller dina övriga rättigheter enligt konsumentköplagen.
## 9. Säkerhet på plats
Följ trafikregler, skyltar och ägares anvisningar. Använd inte telefonen i handen när du kör. Barn ska ha sällskap av en vuxen där det behövs.
## 10. Ålder
Du måste vara 18 år för att köpa, eller ha målsmans tillstånd. Vissa spel är bara för vuxna, och det står i beskrivningen.
## 11. Ditt konto
- Du loggar in med ditt eget konto. Dela det inte med andra.
- Vid allvarligt missbruk, till exempel bedrägeri eller spridning av innehåll, får vi stänga av kontot. Du får veta varför och kan svara. Det påverkar inte dina rättigheter enligt lag för det du har köpt.
- Tar du själv bort kontot förlorar du tillgången till det du har köpt. Har du oöppnade köp med ångerrätt kvar kan du ångra dem först.
## 12. Personuppgifter
Hur vi hanterar dina uppgifter står i integritetspolicyn i appen. Uppgifter om köp sparas så länge bokföringslagen kräver, även om du tar bort ditt konto.
## 13. Tvist
Kontakta oss först. Kommer vi inte överens kan du vända dig till Allmänna reklamationsnämnden, Box 174, 101 23 Stockholm, www.arn.se, eller till domstol. Bor du i ett annat EU-land kan du få hjälp av konsumentcentret där. Svensk lag gäller, men det begränsar aldrig det skydd som tvingande lag i ditt hemland ger dig.
## 14. Ändringar
Villkoren som gällde när du köpte gäller för det köpet.
## Ångerblankett
Fyll i och skicka bara om du vill ångra köpet.
Till {name}, {address}, {email}
Jag meddelar att jag frånträder mitt köpeavtal om följande digitala innehåll: ……………
Köpt den: ……………
Mitt namn och min adress: ……………
Datum, och namnteckning om blanketten skickas på papper: ……………`,
  en: `# Terms of purchase
## 1. Who you buy from
The seller is {name}, Swedish company number {org}, VAT number {vat}. {name} runs Storiway.
- Address, also for complaints: {address}
- Email: {email}
- Phone: {phone}
Tours and games may be made by others. Your contract is still with {name}, which is responsible for the purchase.
## 2. What you buy
You buy access to digital content in Storiway, such as a guided tour or a game. Language, length and description are shown before you buy. The content is for personal use.
- Equipment: a phone with a current version of Chrome, Safari, Edge or Firefox.
- Internet access is needed to buy, sign in and open the content.
- Some parts need your location, camera or sound. If you say no, those parts will not work.
- For a tour, the price covers the whole group. You can invite others to play the same round. At most 12 people can take part, including you, and some tours have a lower limit that is shown before purchase. The others need neither to buy nor to have an account. If the purchase is refunded, the game ends for everyone.
- The purchase belongs to your account and requires you to sign in. Purchased content cannot be downloaded as a separate file.
- You have access for at least 12 months from when you open the content. Content you have not opened can be opened for at least 24 months after the purchase. See section 8.
## 3. Price and payment
The price is shown before you buy, including VAT, in the currency that belongs to the language you use. You pay the price shown. VAT follows the rules for the country where you live. That is why we ask for your country, and it must be correct. Your bank may charge a fee if your card uses another currency.
You can buy if you live in a country where sales are open. The countries are shown before you buy.
Payment takes place at Stripe. Storiway never sees your card number. After the purchase you get an email with a confirmation, these terms and the withdrawal form.
## 4. How the purchase works
- You open the content's page and see the price, description and right of withdrawal.
- You press the buy button, which shows the amount.
- You check the purchase on Stripe's payment page. Until you pay, you can go back and change or cancel.
- The contract is made when the payment is approved. The purchase appears in your account, usually within a few seconds. You decide when to open it.
The contract is made in Swedish or English. We save the details of the purchase. You find it among your purchases in the app, and the terms that applied are in the email.
## 5. Right of withdrawal
You have the right to withdraw from the purchase within 14 days, counted from the day after the purchase, without giving a reason. If the period ends on a weekend or public holiday, the next working day applies.
The right of withdrawal ends when you open the content. Before it opens, you agree that it is delivered at once and confirm that the right of withdrawal then ends. You get a confirmation of this. You only need to agree once per purchase. If something is wrong with the content you can complain even after opening it, see section 7.
How to withdraw in the app:
- Open the purchase under My tours and press Cancel the purchase here.
- Check the details and press Confirm that you cancel the purchase.
The function is available throughout the withdrawal period. You get an email with the date and time.
You can also withdraw in any other clear way, for example by email to {email} or by letter to {address}. You can use the form at the bottom. It is enough that you send the message before the period has ended.
We refund the full amount to the same payment method within 14 days of learning that you withdraw. It costs nothing.
## 6. Gifts
The buyer of a gift gets a code to give away. The code can be redeemed once and has no expiry date. Once the recipient has opened the content, the period in section 8 applies.
The giver can withdraw during the withdrawal period as long as the content has not been opened, even if the code has been redeemed. The gift then disappears from the recipient's account and the money goes back to the person who paid. When buying, the giver agrees that the right of withdrawal ends when the recipient opens the content.
## 7. Faults in the content
The content is faulty if it does not match the description or cannot be used as you have the right to expect. Complain to {email}, preferably as soon as you notice the fault.
- We correct the fault free of charge and within a reasonable time.
- If the fault is not corrected you can get a price reduction. If the fault is not minor you can instead cancel the purchase and get your money back within 14 days.
- You may be entitled to damages under the Swedish Consumer Sales Act.
- We make the updates needed for the content to work and be secure during the period in section 2.
We are responsible for faults that appear within three years of you receiving the content. For the whole time we have promised access, we are also responsible for the access working.
A museum may close, a road may be rebuilt or opening hours may change after the tour was made. That is not in itself a fault. But if the description was wrong when you bought it, or the tour can no longer be used as promised, you have the same rights as with other faults.
## 8. If content disappears
If the creator stops, you keep what you have bought for the period in section 2. For a gift, the 24 months are counted from the purchase.
We may need to close content that breaks the law at once. If something is closed before your time has ended, or before you have been able to open it, you get your money back. You keep your other rights under the Swedish Consumer Sales Act.
## 9. Safety on site
Follow traffic rules, signs and owners' instructions. Do not hold your phone while driving. Children should be with an adult where needed.
## 10. Age
You must be 18 to buy, or have a guardian's permission. Some games are only for adults, and the description says so.
## 11. Your account
- You sign in with your own account. Do not share it with others.
- In cases of serious misuse, such as fraud or spreading content, we may close the account. You will be told why and can reply. This does not affect your legal rights to what you have bought.
- If you delete the account yourself, you lose access to what you have bought. If you have unopened purchases that you can still withdraw from, you can do that first.
## 12. Personal data
The privacy policy in the app explains how we handle your data. Purchase details are kept as long as the Swedish Accounting Act requires, even if you delete your account.
## 13. Disputes
Contact us first. If we cannot agree, you can turn to the Swedish National Board for Consumer Disputes (ARN), Box 174, SE-101 23 Stockholm, www.arn.se, or to a court. If you live in another EU country, the European Consumer Centre there can help you. Swedish law applies, but it never limits the protection that mandatory law in your home country gives you.
## 14. Changes
The terms that applied when you bought apply to that purchase.
## Withdrawal form
Fill in and send only if you want to withdraw from the purchase.
To {name}, {address}, {email}
I hereby give notice that I withdraw from my contract for the following digital content: ……………
Bought on: ……………
My name and address: ……………
Date, and signature if the form is sent on paper: ……………`,
};

const B = {
  sv: `# Villkor för dig som säljer
## 1. Avtalet
Avtalet är mellan dig och {name}. Du gör innehållet på eget initiativ. {name} beställer det inte och bestämmer inte ämne, arbetssätt eller tid. Det du får betalt för är rätten att sälja ett färdigt verk, alltså en licens. Ersättningen är royalty, inte lön, och avtalet är varken en anställning eller ett uppdrag.
Du ger {name} rätt att visa och sälja ditt innehåll i Storiway i eget namn. Du äger innehållet, och rätten är inte exklusiv. Rätten omfattar även att:
- anpassa innehållet tekniskt, till exempel storlek och format
- översätta det och läsa upp det med AI och datorröst. Lyssnaren får veta det
- använda korta utdrag, bilder och ljud för att marknadsföra ditt innehåll och Storiway
- låta den som har köpt innehållet fortsätta använda det efter att avtalet har upphört, så länge som köpvillkoren lovar
Ditt namn visas vid innehållet. Tar du bort ditt konto godkänner du att innehållet visas utan namn för dem som redan har köpt det. Du måste vara 18 år för att sälja.
## 2. Pris och andel
Du väljer en prisnivå. Från priset dras först köparens moms och Stripes kortavgift för köpet. Du får 50 % av det som är kvar, och {name} får 50 %.
Exempel: en tur för 99 kr, betald med ett vanligt EU-kort, ger dig ungefär 38 kr. Kortavgiften är högre för vissa kort. Vid köp i en annan valuta räknas din del på de kronor som kommer in efter växlingen. {name} kan ha rabattkampanjer. Då räknas din del på det pris som köparen betalar.
## 3. Tillfälligt tak
Tills skattereglerna är utredda kan du få högst 990 kr per kalenderår. Taket räknas på din andel, när den betalas ut. Pengar som väntar på utbetalning räknas med. När nästa köp skulle gå över taket pausas försäljningen. De som redan har köpt behåller tillgången, och du kan alltid lägga upp gratis innehåll. Hinner ett köp ändå gå över taket betalas den delen ut nästa kalenderår.
Taket gäller inte om du bor i USA, Kanada, Australien eller Singapore. Du får veta det innan taket ändras eller tas bort.
## 4. Utbetalning
Pengarna betalas ut den första i månaden via Stripe när du har tjänat minst 300 kr. Köp från de senaste 20 dagarna kommer med nästa gång. För nya skapare är tiden 60 dagar vid de tre första utbetalningarna.
Stripe kontrollerar vem du är innan något betalas ut. Du behöver ett godkänt konto hos Stripe i ett land som det går att betala ut till. Listan visas i appen. Saknas något ligger pengarna kvar tills det är klart.
## 5. Ånger, återbetalning och bestridda köp
Du får ingen andel för köp som betalas tillbaka. Bestrider köparen betalningen hos sin bank hålls andelen inne tills banken har bestämt sig. Förlorar {name} ärendet räknas köpet som återbetalat. Köp som är bedrägliga ger ingen andel.
Är andelen redan utbetald dras den av på dina kommande utbetalningar. Stripes avgift för ett återbetalt köp dras inte från dig. Finns inget att dra av kan {name} kräva tillbaka din andel, med minst 30 dagars betalningstid.
## 6. Ditt ansvar
- Du har gjort innehållet själv eller har rätt att använda text, bild, musik och röst.
- Innehållet är sant så långt du vet, följer lagen och utger sig inte för att komma från någon annan.
- Du rättar fel senast inom 14 dagar när du får veta om dem. Gäller felet säkerhet rättar du det direkt.
Bryter du mot detta ersätter du den skada som {name} faktiskt får, till exempel ersättning till den som äger en bild. Är du privatperson gäller det bara om du har varit vårdslös, och högst 10 000 kr. Den gränsen gäller inte vid uppsåt eller grov vårdslöshet. Du betalar aldrig samma sak två gånger.
## 7. Granskning och regler för innehåll
Allt granskas före publicering. Innehållet ska:
- följa lagen och inte göra intrång i någon annans rättigheter
- inte hota, hetsa eller lämna ut privatpersoner
- inte leda till farliga eller förbjudna platser
- stämma med beskrivningen
Automatiska verktyg kan användas som hjälp, men en människa beslutar om att neka eller stoppa. Vem som helst kan anmäla olagligt innehåll i appen eller till {email}. Samma adress är kontakten för myndigheter och användare enligt EU:s förordning om digitala tjänster, på svenska eller engelska.
Innehåll sorteras i första hand efter avstånd, och efter språk, typ och tema som användaren väljer. Du ser antal köp, din andel, betyg och omdömen, men inte vilka köparna är.
## 8. Otillåtet innehåll
{name} får stoppa ett innehåll och hålla inne pengar för det när det finns befogad misstanke om brott eller intrång i någon annans rättigheter, eller när innehållet väsentligt bryter mot de här villkoren. Bara pengar från det innehållet hålls inne. Dina andra turer säljs och betalas ut som vanligt.
Pengarna hålls inne i högst 30 dagar. Tiden får förlängas bara av ett konkret skäl: ett ärende hos myndighet, domstol eller bank, eller ett krav från någon som säger sig äga rättigheterna.
Du får ett mejl om vad som har gjorts och varför. Du kan svara inom 14 dagar och begära ny prövning genom att svara till {email}. Du kan också vända dig till domstol.
- Var innehållet tillåtet öppnas det igen, och din andel betalas ut vid nästa ordinarie utbetalning.
- Var det inte tillåtet får köparna pengarna tillbaka, och du får ingen andel för de köpen. Avdrag och krav görs enligt punkt 5.
## 9. Skatt
Du redovisar själv din inkomst och betalar själv den skatt och de egenavgifter som gäller där du bor. {name} lämnar de uppgifter till Skatteverket som lagen kräver.
Just nu kan bara den som inte är momsregistrerad sälja. Företag med moms kan börja sälja när fakturorna till dem är klara.
## 10. Avsluta och ändringar
Du kan när som helst sluta sälja. {name} kan säga upp avtalet med minst 30 dagars varsel med e-post, och skälet anges. Vid väsentligt avtalsbrott eller brott får avtalet avslutas direkt. De som har köpt behåller tillgången.
Pengar du har tjänat betalas ut även under 300 kr när du slutar, när väntetiden har gått och om de inte hålls inne enligt punkt 8. Taket i punkt 3 gäller även då.
Ändras villkoren får du veta det minst 30 dagar innan. Du kan då säga upp avtalet.
## 11. Lag och tvist
Svensk lag gäller. En tvist avgörs av svensk allmän domstol. Är du konsument i förhållande till {name} gäller även det skydd som tvingande lag ger dig.`,
  en: `# Terms for sellers
## 1. The agreement
The agreement is between you and {name}. You make the content on your own initiative. {name} does not commission it and does not decide the subject, how you work or when. What you are paid for is the right to sell a finished work, that is, a licence. The payment is a royalty, not a salary, and the agreement is neither employment nor an assignment.
You give {name} the right to show and sell your content in Storiway in its own name. You own the content, and the right is not exclusive. The right also covers:
- technical adjustments, such as size and format
- translating it and reading it aloud with AI and a computer voice. Listeners are told
- using short extracts, images and sound to market your content and Storiway
- letting buyers continue to use the content after the agreement has ended, for as long as the terms of purchase promise
Your name is shown with the content. If you delete your account, you agree that the content is shown without a name to those who have already bought it. You must be 18 to sell.
## 2. Price and share
You choose a price level. The buyer's VAT and Stripe's card fee for the purchase are deducted first. You get 50% of what is left, and {name} gets 50%.
Example: a tour for SEK 99, paid with an ordinary EU card, gives you about SEK 38. The card fee is higher for some cards. For purchases in another currency, your share is based on the Swedish kronor received after conversion. {name} may run discount campaigns. Your share is then based on the price the buyer pays.
## 3. Temporary cap
Until the tax rules have been sorted out, you can receive at most SEK 990 per calendar year. The cap applies to your share, when it is paid out. Money waiting to be paid out is included. When the next purchase would go over the cap, sales are paused. Those who have already bought keep their access, and you can always publish free content. If a purchase still goes over the cap, that part is paid out the next calendar year.
The cap does not apply if you live in the USA, Canada, Australia or Singapore. You will be told before the cap is changed or removed.
## 4. Payouts
Money is paid out on the first of the month through Stripe once you have earned at least SEK 300. Purchases from the last 20 days are included next time. For new creators the period is 60 days for the first three payouts.
Stripe checks who you are before anything is paid out. You need an approved Stripe account in a country that can be paid out to. The list is shown in the app. If something is missing, the money stays until it is in place.
## 5. Withdrawals, refunds and disputed purchases
You get no share for purchases that are refunded. If the buyer disputes the payment with their bank, your share is held until the bank has decided. If {name} loses the case, the purchase counts as refunded. Fraudulent purchases give no share.
If your share has already been paid out, it is deducted from your future payouts. Stripe's fee for a refunded purchase is not deducted from you. If there is nothing to deduct from, {name} can demand your share back, with at least 30 days to pay.
## 6. Your responsibility
- You have made the content yourself or have the right to use the text, images, music and voices.
- The content is true as far as you know, follows the law and does not pretend to come from someone else.
- You correct faults within 14 days of being told about them. If a fault concerns safety, you correct it at once.
If you break this, you compensate {name} for its actual loss, such as compensation to the owner of an image. If you are a private individual this only applies if you have been negligent, and up to SEK 10,000. That limit does not apply to intent or gross negligence. You never pay for the same thing twice.
## 7. Review and content rules
Everything is reviewed before publication. The content must:
- follow the law and not infringe anyone else's rights
- not threaten, incite hatred or expose private individuals
- not lead to dangerous or forbidden places
- match the description
Automatic tools may be used to help, but a person decides whether to refuse or stop content. Anyone can report illegal content in the app or to {email}. The same address is the contact point for authorities and users under the EU Digital Services Act, in Swedish or English.
Content is sorted mainly by distance, and by the language, type and theme the user chooses. You see the number of purchases, your share, ratings and reviews, but not who the buyers are.
## 8. Content that is not allowed
{name} may stop content and hold money for it when there is a well-founded suspicion of crime or infringement of someone else's rights, or when the content seriously breaks these terms. Only money from that content is held. Your other tours are sold and paid out as usual.
Money is held for at most 30 days. The period may be extended only for a specific reason: a case with an authority, court or bank, or a claim from someone who says they own the rights.
You get an email saying what has been done and why. You can reply within 14 days and ask for a new review by writing to {email}. You can also go to court.
- If the content was allowed it is opened again, and your share is paid out with the next regular payout.
- If it was not allowed, buyers get their money back and you get no share for those purchases. Deductions and claims follow section 5.
## 9. Tax
You declare your own income and pay the tax and social contributions that apply where you live. {name} gives the Swedish Tax Agency the information the law requires.
For now, only those who are not registered for VAT can sell. VAT-registered businesses can start selling when invoicing for them is ready.
## 10. Ending and changes
You can stop selling at any time. {name} can end the agreement with at least 30 days' notice by email, giving the reason. In case of a serious breach or crime, the agreement may end at once. Those who have bought keep their access.
When you stop, money you have earned is paid out even below SEK 300, once the waiting period has passed and unless it is held under section 8. The cap in section 3 still applies.
If the terms change you will be told at least 30 days in advance. You can then end the agreement.
## 11. Law and disputes
Swedish law applies. Disputes are settled by Swedish general courts. If you are a consumer in relation to {name}, the protection of mandatory law also applies.`,
};

const fill = (text, f = FIRM) => text.replace(/\{(\w+)\}/g, (_, k) => f[k] || '[…]');
export const buyerTerms = (lang, firm) => fill(A[lang === 'sv' ? 'sv' : 'en'], firm);
export const sellerTerms = (lang, firm) => fill(B[lang === 'sv' ? 'sv' : 'en'], firm);
export const plain = (text) => text.replace(/^#+ (.+)$/gm, (_, t) => `\n${t.toUpperCase()}`).trim();
