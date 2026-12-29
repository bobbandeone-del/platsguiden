#!/usr/bin/env python3
"""Bygger start.json: gratisturerna som appen har från början. Kör: python3 firebase/startturer/bygg.py

En granskare lägger upp dem i Firestore (market/{id} och market/{id}/content/main). Fakta kommer från Wikipedia
och ställenas egna sidor (december 2026), lägena från Wikipedia och OpenStreetMap. Öppettider står inte i turerna.
"""
import json
import math
import pathlib


# Teman, se THEMES i tours.js
THEMES = {'startgarbo': ['fotspar', 'musik'], 'startgamlastan': ['historia'], 'startdrottning': ['historia', 'konst'], 'startgdansk': ['historia'], 'startgoteborg': ['historia'], 'startpubsthlm': ['mat', 'historia'], 'startmatgbg': ['mat'], 'startmatgdansk': ['mat']}

def quiz(q, options, correct, hint='', pts=10):
    return {'type': 'quiz', 'q': q, 'hint': hint, 'answer': '', 'pts': pts, 'correct': correct, 'options': options}


def text(q, answer, hint='', pts=20):
    return {'type': 'text', 'q': q, 'hint': hint, 'answer': answer, 'pts': pts, 'correct': 0, 'options': []}


def mission(q, pts=10):
    return {'type': 'mission', 'q': q, 'hint': '', 'answer': '', 'pts': pts, 'correct': 0, 'options': []}


TOURS = [
    ('startgarbo', 'I Greta Garbos fotspår', 'Stockholm', 'Sverige', ['guide'],
     'Från lägenheten på Söder till scenen på Dramaten. Fem stopp där Greta Gustafsson blev Greta Garbo, med berättelser och frågor. Ungefär fem kilometer till fots, och tunnelbanan går en bra bit av vägen.', [
        ('Blekingegatan 32', 59.31022, 18.07378, 'Här på Söder växte Greta Gustafsson upp. Hon föddes den 18 september 1905, och familjen på fem personer bodde i ett rum och kök på Blekingegatan 32. Pappa arbetade på renhållningen, och mamma sydde ibland för att dryga ut kassan.\n\nHuset du ser är inte det ursprungliga. Det revs på 1970-talet, och det nya stod klart 1981. Ägaren skrev till Greta Garbo och frågade om det fick heta Garbohuset. Något svar kom aldrig.\n\nLeta efter bysten av henne på husets hörn, mot Tjurbergsgatan.',
         quiz('Vad svarade Greta Garbo när ägaren ville döpa huset efter henne?', ['Ja, gärna', 'Hon svarade aldrig', 'Nej tack'], 1, 'Hon var känd för att vara skygg.')),
        ('Greta Garbos torg', 59.31127, 18.08198, 'Skolan intill är Katarina södra skola. Här gick Greta tills hon var 14 år, och hon slutade 1919 med goda betyg.\n\n1992 bestämde staden att torget skulle bära hennes namn. Skulpturen av Thomas Qvarsebo skänktes till staden den 18 september 2005, på dagen hundra år efter att hon föddes.',
         mission('Ställ dig bredvid Garbo och gör din mest mystiska min. Ta en bild.')),
        ('Katarina kyrka', 59.31705, 18.0779, 'Greta konfirmerades här 1920. Det var en svår tid för familjen. Pappa hade dött i spanska sjukan när hon var 14, och hon hade börjat arbeta på Ekengrens frisersalong på Götgatan.\n\nDär fick hon sin chans. En av kunderna var Kristian Bergström, vars pappa ägde varuhuset PUB. Han erbjöd henne ett arbete där.\n\nKyrkan är återuppbyggd. Den brann natten till den 17 maj 1990, drygt en månad efter att Greta Garbo hade dött i New York.',
         quiz('Var träffade Greta mannen som erbjöd henne arbete på PUB?', ['I kyrkan', 'På frisersalongen', 'På bion'], 1, 'Han var kund där.')),
        ('PUB vid Hötorget', 59.33444, 18.06111, 'Här låg varuhuset PUB. I juli 1920 började Greta som biträde på hattavdelningen. Snart var hon fotomodell i varuhusets annonser, och samma år var hon med i en reklamfilm för PUB. Det var hennes första filmroll.\n\nTvå år senare sa hon upp sig för att spela i farsen Luffar-Petter och gå på Dramatens elevskola.\n\nGreta var inte det enda kända namnet som gick genom dörrarna. Våren 1917 köpte Vladimir Lenin en kostym här, på väg hem till Ryssland.',
         text('Vad sålde Greta på PUB?', 'hattar, hatt, en hatt, hattarna', 'Man har dem på huvudet.', 10)),
        ('Dramaten', 59.33295, 18.0766, 'Här slutar promenaden, och här började karriären. Greta gick på Dramatens elevskola från 1922 till 1924 och stod på scenen här för första gången i april 1923.\n\nRegissören Mauritz Stiller gav henne en roll i filmen Gösta Berlings saga. Den 4 december 1923 godkändes hennes nya efternamn, Garbo. Några år senare var hon en av världens största filmstjärnor.\n\n1941 kom hennes sista film. Sedan slutade hon.\n\nHennes grav finns på Skogskyrkogården, en tur med tunnelbanan härifrån. Det enda som står på stenen är hennes namnteckning.',
         quiz('Vad står det på hennes gravsten?', ['Hela hennes livshistoria', 'Bara hennes namnteckning', 'Namnen på hennes filmer'], 1, 'Hon talade inte gärna om sig själv.'))]),

    ('startgamlastan', 'Gamla stan på en timme', 'Stockholm', 'Sverige', ['guide', 'kul'],
     'Från torget där blodbadet ägde rum till stadens smalaste gränd. Sex stopp med berättelser och frågor. Lätt promenad med trappor i en av gränderna.', [
        ('Stortorget', 59.325, 18.07056, 'Du står på Stockholms äldsta torg. I november 1520 ägde Stockholms blodbad rum här. Den danske kungen Kristian den andre lät avrätta uppemot hundra personer, bland dem biskopar och adelsmän.\n\nTitta mot hörnet vid Skomakargatan. Där sitter en kanonkula inmurad i väggen. Sägnen säger att den sköts mot Kristian när Gustav Vasa belägrade staden. Sanningen är att en möbelhandlare lät mura in den när han byggde sitt hus 1795.\n\nMitt på torget står Stortorgsbrunnen, ritad av Erik Palmstedt 1778.',
         quiz('Hur hamnade kanonkulan i husväggen?', ['Den sköts dit av Gustav Vasa', 'En möbelhandlare murade in den', 'Den föll från en vagn'], 1, 'Sägnen och sanningen är inte samma sak.')),
        ('Storkyrkan', 59.32583, 18.07028, 'Storkyrkan är Stockholms domkyrka. Enligt traditionen byggdes den första kyrkan här 1264, tack vare gåvor från Birger jarl. Här har kungar krönts sedan 1300-talet, och här firades mässan på svenska för första gången.\n\nInne i kyrkan finns två berömda konstverk: Bernt Notkes medeltida skulptur Sankt Göran och draken, och Vädersolstavlan. Det kan kosta inträde att gå in.',
         text('Vilket djur slåss Sankt Göran mot?', 'draken, en drake, drake', 'Det sprutar eld i sagorna.', 10)),
        ('Järnpojken', 59.32556, 18.07222, 'Gå in på den lilla gården bakom Finska kyrkan, Bollhustäppan. Där sitter Järnpojken, som också kallas Pojke som tittar på månen. Han är bara femton centimeter hög och känd som Sveriges minsta offentliga monument.\n\nKonstnären heter Liss Eriksson och skulpturen kom på plats 1967. Många klappar pojken på huvudet för att få tur, och på vintern brukar någon ha stickat en mössa åt honom.',
         mission('Hitta Järnpojken och klappa honom på huvudet. Vad har han på sig i dag?')),
        ('Tyska kyrkan', 59.32412, 18.07169, 'Kyrkan heter egentligen Sankta Gertrud, efter de resandes skyddshelgon. På medeltiden hade de tyska köpmännen sitt gilleshus på samma plats, och ännu i dag hålls de flesta gudstjänsterna på tyska.\n\nDet gamla tornet brann ner i oktober 1878. Det nya är 96 meter högt, och tuppen i toppen är Gamla stans högsta punkt.',
         quiz('Vem är Sankta Gertrud skyddshelgon för?', ['Bagare', 'Resande', 'Smeder'], 1, 'Du är kanske en själv i dag.')),
        ('Mårten Trotzigs gränd', 59.32289, 18.07267, 'Det här är Stockholms smalaste gränd, bara 90 centimeter bred. Den har 36 trappsteg och går från Prästgatan ner till Västerlånggatan.\n\nMårten Trotzig var en tysk köpman som kom till Sverige 1581 och köpte hus vid gränden. På 1800-talet stängdes den med plank i båda ändar, och den öppnades inte igen förrän 1945.',
         quiz('Hur många trappsteg har gränden?', ['16', '36', '56'], 1, 'Gå och räkna!')),
        ('Järntorget', 59.32274, 18.07307, 'Järntorget är Stockholms näst äldsta torg. Här vägdes och såldes järnet, som var landets viktigaste exportvara. Stadens våg stod här ända till 1662.\n\nLeta efter mannen i basker och solglasögon med noter i handen. Det är Evert Taube, skulpterad av Karl-Göte Bejemark och på plats sedan 1985. Han ser ut att vara på väg till sitt stamställe Den Gyldene Freden, ett kvarter bort.',
         mission('Ta en bild tillsammans med Evert Taube.'))]),

    ('startdrottning', 'Drottningholm: slott, teater och park', 'Drottningholm', 'Sverige', ['guide'],
     'En promenad genom Sveriges första världsarv: slottet, 1700-talsteatern, barockparken och Kina slott. Parken går att promenera i. Husen har egna öppettider och inträden.', [
        ('Drottningholms slott', 59.32167, 17.88694, 'Välkommen till Drottningholm på Lovön. Änkedrottning Hedvig Eleonora köpte slottet 1661, och i slutet av samma år brann det ner. Året därpå började hon bygga det slott du ser nu, med Nicodemus Tessin den äldre som arkitekt. Hans son tog sedan över.\n\n1991 blev slottsområdet Sveriges första världsarv på Unescos lista. Slottskyrkan ligger i det norra tornet.',
         quiz('Vad hände samma år som Hedvig Eleonora köpte slottet?', ['Det brann ner', 'Hon gifte sig där', 'Det blev museum'], 0, 'Det var därför hon behövde bygga nytt.')),
        ('Slottsteatern', 59.32307, 17.88509, 'Det här är världens bäst bevarade 1700-talsteater. Den förra teatern på platsen brann ner mitt under en föreställning den 25 augusti 1762. Skådespelaren Marie Baptiste rusade ut på scenen och slog larm.\n\nMaskineriet under scenen kan byta dekor inför öppen ridå. Det finns falluckor, rörliga vågor och apparater som låter som vind och åska. På sommaren spelas opera här.',
         quiz('Vad kan teaterns gamla maskiner låta som?', ['Fågelsång', 'Vind och åska', 'Kyrkklockor'], 1, 'Tänk oväder.')),
        ('Barockträdgården', 59.32046, 17.88036, 'Du är i den franska barockträdgården, ritad av Nicodemus Tessin den yngre. Allt är rakt, klippt och symmetriskt, precis som modet krävde.\n\nBronsskulpturerna är gjorda av Adriaen de Vries, en av de främsta skulptörerna i norra Europa under renässansen. Många av dem togs som krigsbyte på 1600-talet, i Prag och i Danmark.',
         mission('Ställ dig mitt i gången och se om vänster och höger sida är spegelbilder av varandra.')),
        ('Kina slott', 59.31714, 17.87888, 'Den 24 juli 1753 fick drottning Lovisa Ulrika en överraskning på sin födelsedag. Kung Adolf Fredrik hade i hemlighet låtit bygga en paviljong i kinesisk stil.\n\nSlottet du ser nu ersatte paviljongen och stod klart 1769. Arkitekten hette Carl Fredrik Adelcrantz. Det visar mest hur Europa drömde om Kina på den tiden.',
         quiz('Vad var det första Kina slott?', ['En födelsedagspresent', 'Ett tehus för handelsmän', 'En gåva från Kinas kejsare'], 0, 'Det var en överraskning i juli.')),
        ('Engelska parken', 59.32318, 17.87737, 'Känn skillnaden mot barockträdgården. Här slingrar sig stigarna, och träden får växa fritt. Det var Gustav den tredje som lät anlägga den engelska parken, med Fredrik Magnus Piper som arkitekt.\n\nTanken var att naturen skulle se orörd ut, fast varje utsikt är planerad. Avsluta gärna med en stund på en bänk innan du går tillbaka mot slottet.',
         quiz('Vem lät anlägga den engelska parken?', ['Karl den tolfte', 'Gustav den tredje', 'Oscar den andre'], 1, 'Han älskade också teater.'))]),

    ('startgdansk', 'Gdansk i Neptunus spår', 'Gdansk', 'Polen', ['guide', 'kul'],
     'Klassisk promenad genom Huvudstaden, från Gyllene porten till den medeltida kranen vid floden. Sex stopp med berättelser och frågor.', [
        ('Gyllene porten', 54.34972, 18.64806, 'Här börjar den gamla kungavägen genom Gdansk. Gyllene porten byggdes 1612 till 1614 efter ritningar av Abraham van den Blocke, och ersatte en gotisk port från 1200-talet.\n\nFigurerna på taket visar en god medborgares egenskaper, bland annat fred, frihet, rikedom och ryktbarhet. På porten står det på latin att små stater växer genom enighet, och att stora faller genom oenighet.',
         quiz('Vad får små stater att växa, enligt texten på porten?', ['Guld', 'Enighet', 'Höga murar'], 1, 'Motsatsen till bråk.')),
        ('Rådhuset', 54.34889, 18.65264, 'Du ser rådhusets smala torn på långt håll. Huset är i dag museum över stadens historia.\n\nGatan framför dig vidgar sig till Långa torget, Długi Targ. Här bodde de rikaste köpmännen, och här red de polska kungarna in när de besökte staden. En stor del av Gdansk förstördes i andra världskriget och byggdes sedan upp igen, hus för hus.',
         mission('Leta upp den finaste husfasaden på gatan och berätta varför du valde den.')),
        ('Neptunusfontänen', 54.34855, 18.65323, 'Havsguden Neptunus är Gdansks mest kända invånare. Statyn göts i brons 1615, men fontänen kunde inte tas i bruk förrän 1633. Ombyggnader, problem med vattentrycket och krig mellan Polen och Sverige kom emellan.\n\nUnder andra världskriget flyttades fontänen från staden. Den 22 juli 1957 började vattnet rinna igen.',
         quiz('Vilket land krigade Polen mot när fontänen försenades?', ['Danmark', 'Sverige', 'Frankrike'], 1, 'Du kanske kommer därifrån.')),
        ('Artushovet', 54.34889, 18.65361, 'Bakom Neptunus ligger Artushovet, uppkallat efter kung Artur och riddarna kring runda bordet. Det var inga riddare som höll till här, utan stadens köpmän och skeppsredare. De satt i brödraskap som kallades bänkar, och varje bänk hade sin egen krets.\n\nDen ljusa fasaden är från 1617 och ritad av samme van den Blocke som ritade Gyllene porten. I dag är huset museum.',
         text('Vilken sagokung har huset fått sitt namn efter?', 'Artur, kung Artur, Arthur, king Arthur, Artus', 'Han hade ett runt bord.', 10)),
        ('Mariakyrkan', 54.34975, 18.65369, 'Mariakyrkan är en av världens största tegelkyrkor, drygt 105 meter lång. Den blev klar 1502 och kallas stadens krona.\n\nInne finns ett astronomiskt ur från 1460-talet, byggt av Hans Düringer. När kyrkan brann i slutet av andra världskriget blev det så hett att en del av teglet smälte. Uret är återskapat efter kriget.\n\nPå andra sidan kyrkan börjar Mariacka, en vacker gata som leder ner mot floden.',
         quiz('Vad är kyrkan byggd av?', ['Marmor', 'Tegel', 'Trä'], 1, 'Titta på färgen.')),
        ('Kranen', 54.35056, 18.6575, 'Den stora mörka byggnaden vid floden Motława heter Żuraw och är en hamnkran från medeltiden. Den stod färdig 1444, efter att en äldre kran hade brunnit ner.\n\nKranen lyfte tunga laster till och från fartygen och var samtidigt en stadsport mot floden. Här slutar turen. Fortsätt gärna längs kajen.',
         quiz('Vad var kranen mer än en kran?', ['En stadsport', 'En kyrka', 'Ett fängelse'], 0, 'Titta på öppningen i mitten.'))]),

    ('startgoteborg', 'Göteborg från kungen till kronan', 'Göteborg', 'Sverige', ['guide', 'kul'],
     'Från torget där kungen pekar ut staden, förbi Feskekörka och Haga, upp till Skansen Kronan. Fem stopp. Sista biten går brant uppför.', [
        ('Gustaf Adolfs torg', 57.70711, 11.96681, 'Mitt på torget står Göteborgs grundare, kung Gustav den andre Adolf, och pekar. Han ska ha sagt: Här ska staden ligga!\n\nStatyn är gjord av Bengt Erland Fogelberg och avtäcktes 1854. Den är Göteborgs äldsta offentliga konstverk. Runt torget ligger Rådhuset, Börsen och Stadshuset, så här har staden styrts i flera hundra år.',
         mission('Ställ dig som kungen och peka ut platsen där du vill ha din egen stad.')),
        ('Kronhuset', 57.70786, 11.96365, 'Det stora röda tegelhuset byggdes 1643 till 1654 som förråd för kanoner, vapen och spannmål. Det är ett av stadens äldsta hus.\n\nI januari 1660 samlade Karl den tionde Gustav riksdagen här. Kungen dog hastigt under mötet, och hans fyraårige son blev kung. I de gula husen runt gården, Kronhusbodarna, har hantverkare haft sina verkstäder.',
         quiz('Hur gammal var prinsen som blev kung 1660?', ['4 år', '14 år', '24 år'], 0, 'Han hade nog hellre lekt.')),
        ('Feskekörka', 57.701, 11.9578, 'Det ser ut som en kyrka, men här säljs fisk. Feskekörka invigdes den 1 november 1874 och ritades av stadsarkitekten Victor von Gegerfelt. Han hämtade idéer från norska stavkyrkor och gotiska stenkyrkor.\n\nInne finns inga pelare, så att det skulle bli gott om plats för fiskhandlarna. Namnet är ett göteborgsskämt som blev kvar. Huset öppnade igen 2024 efter en lång renovering.',
         quiz('Vad såldes i Feskekörka när den öppnade?', ['Ljus', 'Fisk', 'Biblar'], 1, 'Säg namnet högt.')),
        ('Haga Nygata', 57.69866, 11.95524, 'Haga är Göteborgs gamla förstad. Drottning Kristina bestämde 1647 att den skulle anläggas. Många av husen är landshövdingehus, där bottenvåningen är av sten och de två övre av trä.\n\nPå 1960- och 70-talen skulle mycket rivas. Folk protesterade och ockuperade hus, och en del av trähusen räddades. I dag är gatan full av kaféer och små butiker.',
         quiz('Vad är nedersta våningen i ett landshövdingehus byggd av?', ['Sten', 'Trä', 'Glas'], 0, 'Knacka på väggen.')),
        ('Skansen Kronan', 57.69601, 11.95534, 'Bra kämpat uppför backen! Fästningen byggdes 1687 till 1689 efter ritningar av Erik Dahlbergh. Murarna är sju meter tjocka.\n\nPå taket sitter en förgylld krona. Den från 1899 var så stor att fjorton personer rymdes i den. 1854 var skansen fängelse, med nästan tvåhundra fångar från Karlstens fästning. Vänd dig om och njut av utsikten över staden.',
         quiz('Hur tjocka är murarna?', ['1 meter', '3 meter', '7 meter'], 2, 'Tjockare än du tror.'))]),

    ('startpubsthlm', 'Stockholms klassiska krogar', 'Stockholm', 'Sverige', ['upplevelse', 'kul'],
     'En pubrunda från 1700-talets Gamla stan till ölhallarna på Söder. Fem klassiska ställen med historier till varje glas. Kolla öppettiderna innan ni går, ta er tid och drick vatten emellan. Rundan är lika rolig utan alkohol.', [
        ('Den Gyldene Freden', 59.32313, 18.0738, 'Ni börjar på en av världens äldsta restauranger som har legat på samma plats hela tiden. Den Gyldene Freden öppnade 1722.\n\nKonstnären Anders Zorn köpte huset 1919, rustade upp det och testamenterade det till Svenska Akademien, som fortfarande äger det. Evert Taube hade sitt eget bord här. Bellman har också varit gäst.',
         quiz('Vem äger Den Gyldene Freden?', ['Kungen', 'Svenska Akademien', 'Stockholms stad'], 1, 'De delar också ut ett känt pris.')),
        ('Zum Franziskaner', 59.3224, 18.07415, 'Nere vid Skeppsbron ligger Zum Franziskaner, som öppnade 1889 och har funnits på den här adressen sedan 1910. Titta på den gamla inredningen.\n\nMaten är svensk och tysk husmanskost, till exempel wienerschnitzel och kåldolmar. Ölen kommer mest från små, fristående bryggerier.',
         mission('Fråga personalen vilken öl eller alkoholfri dryck de själva skulle välja, och prova den.')),
        ('Akkurat', 59.31981, 18.06885, 'Nu är ni på Söder. Akkurat på Hornsgatan har funnits sedan 1990-talet och är känt för sitt stora utbud av öl och maltwhisky. Musslorna är en klassiker på menyn.',
         mission('Skåla med någon ni inte kände innan ni kom hit.')),
        ('Kvarnen', 59.31483, 18.07423, 'Kvarnen öppnade omkring 1908 och hette då Grå Kvarn. 1955 blev den bayersk ölhall och fick sitt nuvarande namn. På 1920- till 40-talen kostade en hel måltid 60 öre.\n\nHär serveras svensk husmanskost, och köttbullarna rullas för hand. När Hammarby spelar match brukar det vara fullt med grönvita halsdukar.',
         quiz('Vad kostade en hel måltid på Kvarnen på 1920-talet?', ['6 öre', '60 öre', '6 kronor'], 1, 'Mindre än en krona.')),
        ('Pelikan', 59.31057, 18.07617, 'Sista stoppet är Pelikan på Blekingegatan. Det öppnade 1904 under namnet Port Arthur och serverade enkel mat och dryck till arbetarna på Söder. I slutet av 1960-talet fick det namnet Pelikan.\n\nSalen har kvar mycket av känslan från början av 1900-talet. Tack för i kväll, och ta er hem tryggt!',
         text('Vad hette Pelikan när det öppnade?', 'Port Arthur, Port Artur', 'Det låter som en hamn.'))]),

    ('startmatgbg', 'Smaka på Göteborg', 'Göteborg', 'Sverige', ['upplevelse'],
     'En liten matrunda på tre stopp: saluhallen, fiskkyrkan och Hagas jättebullar. Kom hungrig, och kolla öppettiderna innan du går.', [
        ('Stora Saluhallen', 57.70356, 11.96787, 'Stora Saluhallen vid Kungstorget byggdes 1888 till 1889 efter ritningar av Hans Hedlund. Från början fanns här 89 stånd.\n\nGå ett varv innan du bestämmer dig. Välj något litet att smaka på, till exempel en ost, en korv eller något bakat.',
         mission('Köp en smakbit av något du aldrig har ätit förut.')),
        ('Feskekörka', 57.701, 11.9578, 'I Feskekörka har det sålts fisk sedan 1874. Här finns både fiskdiskar och restauranger. Vill du äta västkustskt väljer du räkor, ostron eller en räkmacka.\n\nHummern kallas havets svarta guld. På västkusten börjar hummerfisket den första måndagen efter den 20 september.',
         quiz('Vad kallas hummern på västkusten?', ['Havets svarta guld', 'Klippans kung', 'Sjöns röda ros'], 0, 'En dyr metall.')),
        ('Café Husaren', 57.69838, 11.95975, 'Dags för fika! Café Husaren på Haga Nygata är känt för Hagabullen, en kanelbulle som är stor som en tallrik. Dela gärna.\n\nTitta upp. Taket av glas och stuckatur är från 1896. Genom åren har här legat en skoaffär, en bank, en hattaffär och ett apotek.',
         quiz('Vilken av de här verksamheterna har inte legat i huset?', ['Hattaffär', 'Apotek', 'Biograf'], 2, 'Berättelsen nämner två av dem.'))]),

    ('startmatgdansk', 'Gdansk: pierogi, guldlikör och öl', 'Gdansk', 'Polen', ['upplevelse', 'kul'],
     'Ät dig genom Gdansk: saluhallen, piroger, likören med guldflagor och ett bryggeri i ett gammalt spannmålsmagasin vid vattnet. Fyra stopp. Kolla öppettiderna innan du går.', [
        ('Pierogarnia Mandu', 54.35375, 18.64672, 'Börja med Polens nationalrätt. Pierogi är små degknyten som kokas eller steks. På Mandu finns både klassiska och ovanliga fyllningar, veganska sorter och söta piroger till efterrätt.\n\nBeställ ett par sorter och dela, så orkar ni med resten av rundan.',
         mission('Smaka på en fyllning som du aldrig har provat.')),
        ('Hala Targowa', 54.35277, 18.65203, 'Den gamla saluhallen öppnade igen i augusti 2026 efter en stor renovering. Här finns matstånd, butiker och restauranger.\n\nGlöm inte källaren. Under hallen har arkeologer hittat rester av en kyrka från 1100-talet.',
         quiz('Vad har man hittat under saluhallen?', ['Ett vikingaskepp', 'Rester av en kyrka', 'En guldgruva'], 1, 'Den är från 1100-talet.')),
        ('Goldwasser', 54.35012, 18.65713, 'Vid kajen Długie Pobrzeże ligger restaurangen Goldwasser, med samma namn som stadens berömda likör. I den flyter små flagor av äkta guld. Drycken började tillverkas av holländaren Ambrosius Vermeulen, som blev borgare i Gdansk 1598.\n\nEn sägen berättar att folk kastade guldmynt i Neptunusfontänen, och att Neptunus slog sönder dem till flagor med sin treudd.',
         quiz('Vad flyter i likören?', ['Silverkulor', 'Guldflagor', 'Bärnsten'], 1, 'Det hörs på namnet.')),
        ('Brovarnia', 54.34917, 18.66048, 'Gå över till andra sidan vattnet. Brovarnia ligger i ett gammalt spannmålsmagasin på Szafarnia och brygger sin egen öl på plats. Den mörka ölen har vunnit pris.\n\nPå menyn finns rejäl polsk mat, till exempel fläsklägg och anka på Gdanskvis. Smacznego, som man säger här: smaklig måltid!',
         text('Vad säger man på polska i stället för smaklig måltid?', 'Smacznego', 'Lyssna på slutet av berättelsen en gång till.'))]),
]


def dist_km(a, b):
    lat1, lat2 = math.radians(a['lat']), math.radians(b['lat'])
    d = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(math.radians(b['lon'] - a['lon']) / 2) ** 2
    return 12742 * math.asin(math.sqrt(d))


def build():
    out = []
    for tid, title, city, country, types, desc, stops in TOURS:
        steps = [{'id': f's{i}', 'name': n, 'lat': lat, 'lon': lon, 'story': story, 'img': False, 'aud': False, 'ch': ch}
                 for i, (n, lat, lon, story, ch) in enumerate(stops, 1)]
        out.append({'id': tid, 'title': title, 'desc': desc, 'types': types, 'themes': THEMES[tid], 'city': city, 'country': country, 'steps': steps})
    return out


if __name__ == '__main__':
    tours = build()
    path = pathlib.Path(__file__).with_name('start.json')
    path.write_text(json.dumps(tours, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    for t in tours:
        s = t['steps']
        print(t['id'], len(s), 'stopp', round(sum(dist_km(a, b) for a, b in zip(s, s[1:])), 2), 'km fågelvägen')
