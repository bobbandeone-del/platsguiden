#!/usr/bin/env python3
"""Bygger start.json: gratisturerna som appen har från början. Kör: python3 firebase/startturer/bygg.py

En granskare lägger upp dem i Firestore (market/{id} och market/{id}/content/main). Fakta kommer från Wikipedia
och ställenas egna sidor (december 2026), lägena från Wikipedia och OpenStreetMap. Öppettider står inte i turerna.
"""
import json
import math
import pathlib


# Teman, se THEMES i tours.js
THEMES = {'startgarbo': ['fotspar', 'musik'], 'startpiaf': ['fotspar', 'musik'], 'startdietrich': ['fotspar', 'musik'], 'startgardel': ['fotspar', 'musik'], 'startandersen': ['fotspar', 'historia'], 'startgustav': ['fotspar', 'historia'], 'startengelbrekt': ['fotspar', 'historia'], 'starthenrik': ['fotspar', 'historia'], 'startshakespeare': ['fotspar', 'historia'], 'startvictoria': ['fotspar', 'historia'], 'startnapoleon': ['fotspar', 'historia'], 'startantoinette': ['fotspar', 'historia'], 'startjeanne': ['fotspar', 'historia'], 'startcaesar': ['fotspar', 'historia'], 'startmichelangelo': ['fotspar', 'konst'], 'startdante': ['fotspar', 'historia'], 'startvivaldi': ['fotspar', 'musik'], 'startgaudi': ['fotspar', 'konst'], 'startgoya': ['fotspar', 'konst'], 'startmozart': ['fotspar', 'musik'], 'startsisi': ['fotspar', 'historia'], 'startkafka': ['fotspar', 'historia'], 'startrembrandt': ['fotspar', 'konst'], 'startsuleiman': ['fotspar', 'historia'], 'startsokrates': ['fotspar', 'historia'], 'startmaria': ['fotspar', 'historia'], 'starthamilton': ['fotspar', 'historia'], 'startshahjahan': ['fotspar', 'historia'], 'startryoma': ['fotspar', 'historia'], 'startgamlastan': ['historia'], 'startdrottning': ['historia', 'konst'], 'startgdansk': ['historia'], 'startgoteborg': ['historia'], 'startpubsthlm': ['mat', 'historia'], 'startmatgbg': ['mat'], 'startmatgdansk': ['mat']}

# Påhittad berättarröst (Google Chirp 3: HD) per tur. Den härmar aldrig personens riktiga röst. Ljudet görs med rost.js.
NARR = {'startgustav': 'Algieba', 'startengelbrekt': 'Orus', 'starthenrik': 'Alnilam', 'startshakespeare': 'Sadachbia', 'startvictoria': 'Gacrux', 'startnapoleon': 'Fenrir', 'startantoinette': 'Despina', 'startjeanne': 'Zephyr', 'startcaesar': 'Charon', 'startmichelangelo': 'Algenib', 'startdante': 'Enceladus', 'startvivaldi': 'Zubenelgenubi', 'startgaudi': 'Umbriel', 'startgoya': 'Rasalgethi', 'startmozart': 'Puck', 'startsisi': 'Vindemiatrix', 'startkafka': 'Iapetus', 'startrembrandt': 'Schedar', 'startsuleiman': 'Sadaltager', 'startsokrates': 'Achird', 'startmaria': 'Sulafat', 'starthamilton': 'Fenrir', 'startshahjahan': 'Algieba', 'startryoma': 'Orus'}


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

    ('startpiaf', 'I Édith Piafs fotspår', 'Paris', 'Frankrike', ['guide'],
     'Från trappan i Belleville där legenden börjar till torget som bär hennes namn. Fem stopp i östra Paris om flickan som sjöng på gatan och blev Frankrikes röst. Drygt fyra kilometer till fots.', [
        ('72 rue de Belleville', 48.87351, 2.38379, 'Titta efter minnestavlan på huset. Den berättar att Édith Piaf föddes på trappan här den 19 december 1915, i största fattigdom.\n\nDet är en fin historia, men den stämmer nog inte. I födelseboken står det att hon föddes på sjukhuset Tenon, som du kommer till senare på promenaden.\n\nFattigdomen var däremot verklig. Édith följde med sin pappa på turné från ungefär sju års ålder, och när hon var omkring nio sjöng hon på gatorna.',
         quiz('Var föddes Édith Piaf enligt födelseboken?', ['På trappan här', 'På ett sjukhus', 'I en teater'], 1, 'Du kommer dit senare i dag.')),
        ('Musée Édith Piaf', 48.86624, 2.38174, 'I det här huset bodde Édith i ungefär ett år 1933. Nu finns ett litet privat museum i en av lägenheterna, med hennes klänning, skor, brev och porslin. Man måste boka tid för att komma in.\n\nTvå år senare, hösten 1935, sjöng hon i ett gathörn nära Triumfbågen. Krogägaren Louis Leplée stannade och lyssnade. Han gav henne arbete på sin kabaré och ett nytt namn: La Môme Piaf. Piaf är slang för sparv. Hon var bara 1,47 meter lång.',
         text('Vilken fågel har Piaf fått sitt namn efter?', 'sparv, en sparv, sparven, gråsparv', 'En liten brun fågel som är vanlig i städer.', 10)),
        ('Père-Lachaise', 48.85968, 2.39891, 'Édith Piaf dog i oktober 1963, bara 47 år gammal. Kyrkan sa nej till en religiös begravning, men Paris kom ändå. Omkring en halv miljon människor följde henne hit.\n\nGraven ligger i avdelning 97, vid gången Avenue Transversale nummer 3. Det brukar ligga blommor på den.\n\nGå tyst här, och lyssna gärna på en av hennes sånger i hörlurar innan du går vidare.',
         quiz('Ungefär hur många följde Édith Piaf till graven?', ['Femhundra', 'Femtiotusen', 'En halv miljon'], 2, 'Hela Paris verkade vara där.')),
        ('Hôpital Tenon', 48.86636, 2.40151, 'Här är sjukhuset som står i födelseboken. Adressen var rue de la Chine 4, drygt en kilometer från trappan i Belleville.\n\nVarför berättas då den andra historien? Kanske för att den passar henne så bra. Édith Piaf sjöng om kärlek och olycka så att folk trodde på varje ord.\n\n1945 skrev hon texten till sin mest kända sång, La Vie en rose. Louiguy gjorde musiken, och skivan kom två år senare.',
         quiz('Vad gjorde Édith Piaf till sången La Vie en rose?', ['Hon skrev texten', 'Hon ritade omslaget', 'Hon spelade piano'], 0, 'Musiken gjorde Louiguy.')),
        ('Place Édith Piaf', 48.86491, 2.40513, 'Promenaden slutar på hennes eget torg. Statyn är gjord av Lisbeth Delisle och kom på plats 2003, fyrtio år efter att Édith Piaf dog.\n\nFlickan som sjöng för småmynt på gatan har nu ett torg några minuter från sjukhuset där hon föddes. Slå dig ner på ett kafé, och skåla för sparven.',
         mission('Nynna på en sång av Édith Piaf bredvid statyn. Känner någon igen den?'))]),

    ('startdietrich', 'I Marlene Dietrichs fotspår', 'Berlin', 'Tyskland', ['guide'],
     'Från födelsehuset i Schöneberg till gatan där hon blev världsstjärna på en kväll. Fyra stopp om flickan som sa nej till nazisterna. Omkring en mil, så ta cykeln. De tre sista stoppen ligger också nära tunnelbanans linje U9.', [
        ('Leberstraße 65', 52.48086, 13.36159, 'Här föddes Marie Magdalene Dietrich den 27 december 1901. Pappa var polis, och mammans familj gjorde klockor. När hon var omkring elva år satte hon ihop sina två förnamn till ett nytt: Marlene.\n\nHon drömde om att bli konsertviolinist, men en skadad handled satte stopp för det. I stället blev det revyer och film.\n\nMinnestavlan på huset sattes upp 1992, samma år som hon dog.',
         quiz('Hur fick hon namnet Marlene?', ['En regissör hittade på det', 'Hon satte ihop sina två förnamn', 'Hon ärvde det av mormor'], 1, 'Säg Marie Magdalene snabbt.')),
        ('Friedhof Stubenrauchstraße', 52.47639, 13.32278, 'Marlene Dietrich dog i Paris den 6 maj 1992, 90 år gammal. I sitt testamente bad hon att få komma hem till Berlin. Tio dagar senare kördes kistan genom staden, och folk kastade blommor på den.\n\nHon ligger nära sin mamma. På stenen står en rad ur en dikt av Theodor Körner. Den betyder ungefär: Här står jag vid mina dagars gräns.\n\nÄven fotografen Helmut Newton är begravd på den här kyrkogården.',
         quiz('Var ville Marlene Dietrich bli begravd?', ['I Hollywood', 'I Paris', 'I Berlin'], 2, 'Hon ville hem.')),
        ('Titania-Palast', 52.46386, 13.32717, 'Biografen öppnade 1928. I maj 1960 stod Marlene Dietrich på scenen här, hemma i Berlin för första gången på många år.\n\nHon hade sagt nej till nazisterna, blivit amerikansk medborgare och sjungit för de allierade soldaterna under kriget. En del tyskar såg henne som en förrädare. Utanför stod det Marlene, go home på plakaten. Inne i salongen satt 1 800 personer, och hon fick komma in arton gånger för att ta emot applåderna.\n\nHuset är fortfarande biograf.',
         quiz('För vilka sjöng Marlene Dietrich under kriget?', ['De allierade soldaterna', 'Den tyska armén', 'Ingen, hon hade slutat'], 0, 'Hon hade blivit amerikansk medborgare.')),
        ('Kurfürstendamm 12', 52.50447, 13.3332, 'Här låg biografen Gloria-Palast. Den 1 april 1930 hade filmen Den blå ängeln premiär, med Marlene Dietrich som sångerskan Lola Lola. Publiken jublade. Samma kväll lämnade hon Berlin för Hollywood.\n\nBiografen brann under kriget, byggdes upp igen och revs till slut 2018.\n\nVill du se mer? Vid Potsdamer Platz ligger Marlene-Dietrich-Platz, som fick sitt namn 1997. Fem år senare blev hon hedersmedborgare i Berlin.',
         text('Vad hette filmen som gjorde henne till stjärna?', 'Den blå ängeln, Blå ängeln, Der blaue Engel, The Blue Angel', 'En färg och en figur med vingar.'))]),

    ('startgardel', 'I Carlos Gardels fotspår', 'Buenos Aires', 'Argentina', ['guide'],
     'Tangons störste sångare och kvarteren där han hörde hemma. Fyra stopp i Abasto och ett på kyrkogården Chacarita, dit tunnelbanans linje B går. Omkring sju kilometer, varav det mesta med tunnelbana om du vill.', [
        ('Museo Casa Carlos Gardel', -34.60167, -58.40781, 'Här bodde Carlos Gardel tillsammans med sin mamma Berta. Han köpte huset 1926, och de flyttade in året därpå.\n\nCarlos föddes i Toulouse i Frankrike 1890 och hette egentligen Charles Romuald Gardès. Han var två år när mamman tog honom med på båten till Buenos Aires. Där försörjde hon dem genom att stryka kläder.\n\nMamman bodde i huset under sina sista år och dog 1943. Sedan 2003 är det museum.',
         quiz('Var föddes Carlos Gardel?', ['I Buenos Aires', 'I Toulouse', 'I Madrid'], 1, 'Han hette Charles från början.')),
        ('Pasaje Zelaya', -34.60186, -58.40881, 'På den här lilla gatan har konstnären Marino Santa María gjort Gardels ansikte i starka färger. Han kallar bilderna sin popgardel, efter Andy Warhols popkonst.\n\nGardel började med att sjunga på barer och privata fester. 1917 spelade han in Mi noche triste, som räknas som den första sjungna tangon av det nya slaget. Skivan såldes i tiotusen exemplar, och tangon fick en röst.',
         mission('Hitta den Gardel som du tycker bäst om, och ställ dig bredvid med samma leende.')),
        ('Pasaje Carlos Gardel', -34.60333, -58.41, 'Statyn i hörnet är gjord av Mariano Pagés och invigdes 2000. Den är 2,4 meter hög.\n\nGardel kallades El Morocho del Abasto, den mörkhårige från Abasto. Ett annat smeknamn var El Mudo, den stumme. Det var ett skämt om stadens mest kända röst.\n\nLängre in på gatan ligger restaurangen Esquina Carlos Gardel. Förr hette den Chanta Cuatro, och Gardel brukade gå dit med sina vänner.',
         quiz('Vilket smeknamn på sångaren var ett skämt?', ['Den stumme', 'Den långe', 'Den sovande'], 0, 'Han var ju känd för sin röst.')),
        ('Abasto', -34.60406, -58.41062, 'Det stora huset var stadens saluhall för frukt och grönt. Marknaden öppnade 1893, och den mäktiga byggnaden du ser invigdes i mars 1934.\n\nGardel fick aldrig se den färdig. Han lämnade Argentina för sista gången i november 1933, för att sjunga och filma utomlands.\n\nMarknaden stängde 1984. Sedan 1998 är huset köpcentrum. Härifrån tar du tunnelbanans linje B, från stationen Carlos Gardel till Federico Lacroze.',
         quiz('Vad var huset från början?', ['En saluhall', 'En opera', 'En järnvägsstation'], 0, 'Här såldes frukt och grönsaker.')),
        ('Chacarita', -34.59085, -58.45487, 'Den 24 juni 1935 krockade två flygplan på flygplatsen i Medellín i Colombia. Carlos Gardel dog, mitt i karriären. Hela Latinamerika sörjde.\n\nHans grav har en staty i smoking, gjord av Manuel de Llano. På årsdagarna sätter beundrare en tänd cigarett mellan statyns fingrar och sjunger för honom.\n\nI Argentina finns ett uttryck för den som klagar förgäves: gå och sjung det för Gardel.',
         text('Vad brukar beundrarna sätta mellan statyns fingrar?', 'cigarett, en cigarett, en tänd cigarett, cigaretten', 'Den är tänd.', 10))]),

    ('startandersen', 'I H.C. Andersens fotspår', 'Köpenhamn', 'Danmark', ['guide'],
     'Sagornas Köpenhamn, från Rådhuspladsen till huset i Nyhavn där de första sagorna skrevs. Fem stopp för både barn och vuxna. Ungefär tre och en halv kilometer.', [
        ('Rådhuspladsen', 55.67531, 12.56912, 'Här sitter H.C. Andersen i brons, gjord av Henry Luckow-Nielsen. Statyn kom på plats 1965. Gatan han sitter vid heter H.C. Andersens Boulevard och fick sitt namn 1955, 150 år efter att han föddes.\n\nHans Christian föddes i Odense 1805. Pappan dog tidigt, och mamman var tvätterska. När han var 14 år gav han sig av till Köpenhamn på egen hand, för att bli berömd.',
         mission('Sätt dig hos H.C. Andersen och berätta en saga på tre meningar för honom.')),
        ('Rundetårn', 55.68136, 12.57579, 'Rundetårn byggdes på 1600-talet av kung Christian den fjärde, för att man skulle kunna studera stjärnorna. Inne i tornet går en bred gång i spiral, sju och ett halvt varv, nästan hela vägen upp.\n\nI sagan Elddonet vaktar tre hundar en skatt. Den största har ögon som är lika stora som Rundetårn. Titta upp, och försök tänka dig den hunden.',
         text('I vilken saga finns hunden med ögon stora som Rundetårn?', 'Elddonet, Fyrtøjet, Fyrtöjet, The Tinderbox, Tinderbox', 'Man gjorde upp eld med det.')),
        ('Kongens Have', 55.68561, 12.58161, 'Den här statyn planerades medan H.C. Andersen ännu levde. Konstnären August Saabye visade en skiss med barn tätt omkring honom.\n\nH.C. Andersen blev arg. I juni 1875 sa han till Saabye att han inte hade barn på ryggen, i knät eller på benen. Han ville inte bara ses som barnens författare.\n\nHan dog två månader senare. Statyn avtäcktes 1880, och barnen är borta.',
         quiz('Vad ville H.C. Andersen inte ha med på statyn?', ['Sin hatt', 'En bok', 'Barn'], 2, 'De klättrade på honom i skissen.')),
        ('Det Kongelige Teater', 55.67903, 12.58643, 'Hit ville den fjortonårige Hans Christian. Han kom in på teatern tack vare sin vackra sångröst, men snart kom målbrottet. Då sa någon på teatern att han var en poet. Det tog han på allvar.\n\nTeaterns direktör Jonas Collin såg till att han fick gå i skola, och kungen betalade en del av kostnaden.\n\nHuset du ser är från 1874. Den gamla teatern låg också här vid torget.',
         quiz('Varför kunde han inte fortsätta sjunga på teatern?', ['Han kom i målbrottet', 'Han blev kung', 'Teatern brann'], 0, 'Det händer många i den åldern.')),
        ('Nyhavn 20', 55.67953, 12.5905, 'Här hyrde H.C. Andersen två rum från 1834 till 1838. I det här huset skrev han sina första sagor. De kom ut i maj 1835, och bland dem fanns Elddonet och Prinsessan på ärten.\n\nHan bodde också i nummer 67 på andra sidan vattnet, och mot slutet av livet i nummer 18.\n\nInför sin begravning ville han att musiken skulle passa små steg, eftersom de flesta som gick efter honom skulle vara barn. Graven finns på Assistens Kirkegård.',
         quiz('Varför skulle begravningsmusiken passa små steg?', ['Gatan var smal', 'Många barn skulle gå med', 'Det var halt ute'], 1, 'Vilka tyckte mest om hans sagor?'))]),

    ('startgustav', 'I Gustav III:s fotspår', 'Stockholm', 'Sverige', ['guide'],
     'Teaterkungen som blev skjuten på maskerad. Fyra stopp i centrala Stockholm om kungen som gav Sverige en opera och en akademi, och som fick betala med livet.', [
        ('Börshuset', 59.32527, 18.07055, 'Kung Gustav den tredje älskade ord, teater och fest. 1786 grundade han Svenska Akademien, som skulle vårda det svenska språket. Den har 18 ledamöter som väljs på livstid.\n\nAkademien håller till här i Börshuset vid Stortorget. Det är den som utser vem som får Nobelpriset i litteratur.',
         quiz('Hur många ledamöter har Svenska Akademien?', ['12', '18', '25'], 1)),
        ('Gustav III:s staty', 59.32675, 18.07497, 'Här vid vattnet står kungen i brons. Statyn är gjord av Johan Tobias Sergel och avtäcktes i januari 1808, nästan sexton år efter att kungen dog.\n\n1772 tog Gustav makten från riksdagen i en kupp utan blodspillan. Många gillade honom, men adeln blev allt argare.',
         quiz('Vem gjorde statyn?', ['Carl Larsson', 'Johan Tobias Sergel', 'Anders Zorn'], 1)),
        ('Kungliga Operan', 59.32972, 18.07056, 'Gustav den tredje grundade operan 1773. Den 16 mars 1792 var det maskeradbal i det gamla operahuset, som låg på samma plats.\n\nUnder middagen fick kungen ett varningsbrev utan namn. Han gick på balen ändå. Där omringades han av män i mask, och Jacob Johan Anckarström sköt honom i ryggen. Kungen dog tretton dagar senare.',
         quiz('Hur blev kungen varnad?', ['Av en spåkvinna', 'Av en hund', 'Av ett brev utan namn'], 2)),
        ('Riddarholmskyrkan', 59.32472, 18.06472, 'I den här kyrkan ligger de flesta av Sveriges kungar, och här vilar även Gustav den tredje.\n\nMordet blev känt i hela Europa. Den italienske tonsättaren Giuseppe Verdi gjorde en opera av historien, Maskeradbalen. Kungen som älskade teater blev själv en roll på scenen. Det hade han nog tyckt om.',
         mission('Hitta på en egen maskeradmask och beskriv den för någon.'))]),

    ('startengelbrekt', 'I Engelbrekts fotspår', 'Örebro', 'Sverige', ['guide'],
     'Mannen som ledde ett uppror mot kungen och blev en hjälte. Tre korta stopp i centrala Örebro, perfekt för en fikapromenad.', [
        ('Engelbrekts staty', 59.2721, 15.2131, 'På Stortorget står Engelbrekt Engelbrektsson, gjord i brons av Carl Gustaf Qvarnström. Statyn avtäcktes 1865.\n\nEngelbrekt kom från gruvtrakterna. Där var folk trötta på höga skatter och på kung Eriks fogdar. Fogden Jösse Eriksson i Västerås var särskilt hatad. 1434 ledde Engelbrekt gruvarbetare och bönder i ett uppror som spred sig över hela landet.',
         quiz('Vilka följde Engelbrekt först?', ['Gruvarbetare och bönder', 'Riddare och biskopar', 'Sjömän och fiskare'], 0)),
        ('Örebro slott', 59.27389, 15.21528, 'Det äldsta i slottet är ett försvarstorn från medeltiden. Under upproret fick Engelbrekt hand om slottet.\n\n1435 valdes han till rikets hövitsman, landets högsta befälhavare, vid ett möte i Arboga. Mötet brukar kallas Sveriges första riksdag. Men de rika herrarna ville ha makten själva, och de sköt honom åt sidan.',
         quiz('Var hölls mötet 1435?', ['Örebro', 'Arboga', 'Stockholm'], 1)),
        ('Sankt Nikolai kyrka', 59.2722, 15.2114, 'Våren 1436 kallades Engelbrekt till Stockholm. Han var sjuk och reste med båt från slottet. Den 4 maj gjorde han en paus på en holme i sjön Hjälmaren. Där dödades han av adelsmannen Måns Bengtsson.\n\nHan begravdes här i kyrkan. Folk vallfärdade till graven och trodde att den kunde göra sjuka friska. Holmen heter i dag Engelbrektsholmen.',
         quiz('Vilken sjö hände det i?', ['Vättern', 'Mälaren', 'Hjälmaren'], 2))]),

    ('starthenrik', 'I Henrik VIII:s fotspår', 'London', 'Storbritannien', ['guide'],
     'Kungen med sex fruar, egen kyrka och hett humör. Fyra stopp från Charterhouse till Towern i London, drygt fyra kilometer.', [
        ('Charterhouse', 51.5215, -0.1001, 'Här låg ett kloster, grundat 1371. När Henrik den åttonde gjorde sig själv till kyrkans överhuvud vägrade munkarna att gå med på det.\n\nKlostrets ledare, John Houghton, avrättades 1535. Två år senare stängdes klostret. Kungen lät stänga kloster i hela England och tog deras pengar och mark.',
         quiz('Vad vägrade munkarna att godkänna?', ['Kungens bröllopsklänning', 'Kungen som kyrkans överhuvud', 'En ny kalender'], 1)),
        ('St Bartholomew\'s Hospital', 51.5182, -0.1007, 'Titta upp ovanför porten. Där står Henrik den åttonde. Porten är från 1702, och det här är Londons enda staty av honom utomhus.\n\nSjukhuset grundades redan 1123. När kungen stängde klostren förlorade det sina inkomster. Till slut lät han sjukhuset leva vidare, och därför fick han en hedersplats över porten.',
         quiz('När grundades sjukhuset?', ['1123', '1702', '1901'], 0)),
        ('Blackfriars', 51.5124, -0.1033, 'Här låg ett stort kloster där en ovanlig rättegång hölls 1529. Kungen ville bli av med sin första fru, Katarina av Aragonien, för att hon inte hade fött någon son som överlevde.\n\nKatarina föll på knä framför honom och bad om rättvisa. Sedan gick hon ut och vägrade att komma tillbaka. Påven sa nej, så Henrik bröt med påven och gifte om sig ändå.',
         quiz('Vem var Henriks första fru?', ['Anne Boleyn', 'Jane Seymour', 'Katarina av Aragonien'], 2)),
        ('Tower of London', 51.50806, -0.07611, 'Anne Boleyn, fru nummer två, bodde här i Towern före sin kröning 1533. Tre år senare kom hon tillbaka som fånge. Den 19 maj 1536 halshöggs hon med svärd.\n\nÄven Catherine Howard, fru nummer fem, avrättades här. Bara den sjätte, Catherine Parr, var fortfarande gift med Henrik när han dog 1547. Henrik hade alltså sex fruar.',
         quiz('Hur många fruar hade Henrik den åttonde?', ['Tre', 'Sex', 'Åtta'], 1))]),

    ('startshakespeare', 'I Shakespeares fotspår', 'London', 'Storbritannien', ['guide'],
     'Teater, öl och kanoner vid Themsen. Fyra stopp i Southwark, där London gick på teater när Shakespeare levde. En dryg kilometer.', [
        ('The George Inn', 51.50418, -0.09002, 'Innan London fick riktiga teatrar spelades pjäser ofta på gården till värdshus. Publiken stod på marken eller tittade från balkongerna.\n\nThe George är det sista värdshuset i London med sådana balkonger. Huset byggdes upp efter en brand 1676, så Shakespeare har inte druckit öl i just det här huset. Men han kan ha gått förbi föregångaren.',
         quiz('Var spelades pjäser förr?', ['I tunnelbanan', 'På värdshusens gårdar', 'På båtar'], 1)),
        ('Southwark Cathedral', 51.50611, -0.08972, 'Det här var kyrkan för skådespelarna på södra sidan av Themsen. Williams yngre bror Edmund, som också var skådespelare, begravdes här 1607.\n\nInne i kyrkan finns ett minnesmärke över William Shakespeare och ett fönster med figurer ur hans pjäser. Själv ligger han i sin hemstad Stratford.',
         quiz('Vem ligger begravd här?', ['Williams far', 'Williams fru', 'Williams bror'], 2)),
        ('The Rose', 51.5072, -0.09547, 'Teatern The Rose byggdes 1587. Här spelades två av Shakespeares tidigaste pjäser, Titus Andronicus och första delen av Henrik den sjätte.\n\nTeatern glömdes bort. 1989, när ett kontorshus skulle byggas, hittade man resterna i marken. Skådespelare och publik protesterade för att rädda dem, och de finns kvar under huset.',
         quiz('Vad skulle byggas när resterna hittades?', ['Ett kontorshus', 'Ett slott', 'Ett zoo'], 0)),
        ('Shakespeare\'s Globe', 51.50806, -0.09722, 'Den första Globe byggdes 1599 ungefär 230 meter härifrån. 1613 sköt man med en kanon under en föreställning. Taket av halm tog eld, och teatern brann ner.\n\nSkådespelaren Sam Wanamaker kämpade i många år för att bygga upp den igen. Den nya teatern öppnade 1997. Den ser ut som på Shakespeares tid, med öppet tak.',
         mission('Säg en replik med hög röst, som om du stod på scenen.'))]),

    ('startvictoria', 'I drottning Victorias fotspår', 'London', 'Storbritannien', ['guide'],
     'Prinsessan som väcktes en morgon och var drottning. Fyra stopp i London om makt, kärlek och 63 år på tronen. Drygt fyra kilometer.', [
        ('Kensington Palace', 51.50528, -0.18833, 'Här föddes Victoria den 24 maj 1819, och här växte hon upp under sträng uppsikt. Hon fick inte ens sova i ett eget rum.\n\nTidigt på morgonen den 20 juni 1837 väcktes hon. Hennes farbror kungen var död. Victoria var 18 år och drottning.',
         quiz('Hur gammal var Victoria när hon blev drottning?', ['12 år', '18 år', '30 år'], 1)),
        ('Albert Memorial', 51.50241, -0.17774, 'Victoria gifte sig med sin kusin Albert 1840. De fick nio barn. När Albert dog 1861, bara 42 år gammal, slutade världen nästan för henne. Hon bar svarta sorgkläder resten av livet.\n\nHon lät resa det här minnesmärket. Det är 54 meter högt, och mitt i sitter Albert.',
         quiz('Hur många barn fick Victoria och Albert?', ['Två', 'Fem', 'Nio'], 2)),
        ('Royal Albert Hall', 51.5011, -0.1774, 'Konserthuset mitt emot är också ett minne av Albert. Victoria öppnade det 1871. Det sägs att hon var så rörd att hon inte kunde hålla talet själv, så hennes son fick göra det.\n\nSedan 1941 hålls konserterna The Proms här varje sommar.',
         quiz('Vilka konserter hålls här varje sommar?', ['The Proms', 'The Kings', 'The Jubilee'], 0)),
        ('Victoria Memorial', 51.50185, -0.14065, 'Framför Buckingham Palace sitter Victoria i vit marmor. Hon var den första regenten som hade slottet som sitt hem i London.\n\nHon regerade i 63 år och 216 dagar, längre än någon före henne. Rekordet stod sig till 2015, då Elizabeth den andra gick om. Minnesmärket avtäcktes 1911.',
         mission('Vinka som en drottning till någon som går förbi.'))]),

    ('startnapoleon', 'I Napoleons fotspår', 'Paris', 'Frankrike', ['guide'],
     'Från skolbänken till kejsartronen och graven. Fyra stopp i Paris om den lille korpralen som ville ha hela Europa. Drygt sex kilometer.', [
        ('Place Vendôme', 48.8675, 2.32944, 'Högst upp på pelaren står Napoleon, klädd som en romersk kejsare. Han lät resa pelaren efter segern vid Austerlitz 1805. Den är klädd med brons från fiendens kanoner.\n\n1871 drog upprorsmän ner hela pelaren. Några år senare restes den igen.',
         quiz('Vad är pelaren klädd med?', ['Guld från Egypten', 'Brons från kanoner', 'Marmor från Rom'], 1)),
        ('Triumfbågen', 48.87378, 2.29503, 'Napoleon beställde Triumfbågen 1806 för att hylla sina soldater. Den tog trettio år att bygga, så han fick aldrig se den färdig.\n\nMen han kom hit till slut. I december 1840 fördes hans kista genom bågen, nitton år efter att han dog. På väggarna står namnen på hans generaler och segrar.',
         quiz('Fick Napoleon se bågen färdig?', ['Ja, 1806', 'Ja, 1815', 'Nej'], 2)),
        ('École Militaire', 48.8525, 2.30361, 'Hösten 1784 började en 15-årig pojke från Korsika här på militärskolan. Han pratade franska med stark brytning och var duktig i matematik.\n\nNapoleon gjorde klart utbildningen på ett år. Han slutade som nummer 42 av 58. Tjugo år senare var han kejsare.',
         quiz('Vilken plats fick Napoleon i klassen?', ['1 av 58', '42 av 58', '58 av 58'], 1)),
        ('Les Invalides', 48.855, 2.3125, 'Napoleon dog 1821 på ön Sankt Helena, långt ute i Atlanten, som britternas fånge. Nitton år senare fördes han hem.\n\nHan ligger under den gyllene kupolen i en stor röd sten, i flera kistor inuti varandra. Och nej, han var inte särskilt kort. Han var omkring 168 centimeter, ungefär som andra män på den tiden.',
         quiz('På vilken ö dog Napoleon?', ['Korsika', 'Elba', 'Sankt Helena'], 2))]),

    ('startantoinette', 'I Marie-Antoinettes fotspår', 'Paris', 'Frankrike', ['guide'],
     'Prinsessan från Wien som blev Frankrikes sista drottning före revolutionen. Fyra stopp genom Paris, knappt fyra kilometer.', [
        ('Conciergerie', 48.8564, 2.3456, 'Här satt Marie-Antoinette fängslad från augusti 1793. Hon vaktades dag och natt. Rättegången tog två dagar, och domen var nog bestämd från början.\n\nHon var 37 år gammal. En gång hade hon haft tusentals rum i Versailles. Nu hade hon en cell.',
         quiz('Var hade hon bott tidigare?', ['I Versailles', 'I ett kloster', 'På en båt'], 0)),
        ('Tuilerierna', 48.86222, 2.3325, 'Här låg ett slott som brann 1871. I oktober 1789 tvingade folket kungafamiljen att flytta hit från Versailles.\n\nEn natt i juni 1791 smet de ut, förklädda. De kom ända till Varennes i östra Frankrike innan någon kände igen kungen. Sedan fördes de tillbaka till Paris.',
         quiz('Var blev de upptäckta?', ['I Wien', 'I Varennes', 'I Marseille'], 1)),
        ('Place de la Concorde', 48.86563, 2.32124, 'Den 16 oktober 1793 kördes Marie-Antoinette hit i en öppen kärra. Det sägs att hon råkade trampa på bödelns fot och bad om ursäkt. Det var bland det sista hon sa.\n\nOch orden om att folket kunde äta kakor? Det finns inget bevis för att hon någonsin sa dem.',
         quiz('Vad vet vi om orden om kakorna?', ['Hon skrev dem i ett brev', 'Hon ropade dem här', 'Det finns inget bevis för dem'], 2)),
        ('Chapelle expiatoire', 48.87375, 2.32303, 'Marie-Antoinette och hennes man Ludvig den sextonde begravdes på en liten kyrkogård här. En granne lade märke till platsen och vaktade den.\n\n1815 flyttades de till kungarnas kyrka i Saint-Denis. Ludvigs bror, som då var kung, lät bygga kapellet här till deras minne. Det är en av de lugnaste platserna i Paris.',
         mission('Sätt dig en minut i parken utan att säga något. Vad hör du?'))]),

    ('startjeanne', 'I Jeanne d\'Arcs fotspår', 'Rouen', 'Frankrike', ['guide'],
     'Bondflickan som ledde en armé och dömdes i Rouen. Fyra stopp i den gamla staden, ungefär två kilometer.', [
        ('Donjon de Rouen', 49.44645, 1.09413, 'Tornet är det enda som finns kvar av slottet där Jeanne d\'Arc satt fången från december 1430. Hon satt i ett annat torn, som är borta nu.\n\nMen hon har varit här. Den 9 maj 1431 visade domarna henne tortyrredskapen. Hon svarade att hon ändå inte skulle säga något annat. De lät henne vara.',
         quiz('Vad visade domarna henne här?', ['En krona', 'Tortyrredskap', 'En karta'], 1)),
        ('Abbatiale Saint-Ouen', 49.44252, 1.09974, 'Jeanne var ungefär 19 år. Hon sa att hon hörde röster från himlen, som bad henne att rädda Frankrike. Det kallade domarna för kätteri.\n\nDen 24 maj 1431 stod hon på kyrkogården här, framför en stor folkmassa. Hon hotades med bålet och skrev under att hon ångrade sig. Några dagar senare tog hon tillbaka det.',
         quiz('Vad gjorde Jeanne några dagar senare?', ['Tog tillbaka sin ånger', 'Flydde till England', 'Gifte sig'], 0)),
        ('Historial Jeanne d\'Arc', 49.44047, 1.09586, 'Det här var ärkebiskopens palats. 25 år efter Jeannes död prövades hennes fall igen. Hennes egen mor hade krävt det.\n\nI juli 1456 lästes den nya domen upp här: den gamla rättegången var full av fel och gällde inte längre. Jeanne var oskyldig. I dag finns ett museum om henne här.',
         quiz('Vem krävde en ny rättegång?', ['Hennes häst', 'Englands kung', 'Hennes mor'], 2)),
        ('Place du Vieux-Marché', 49.44292, 1.08839, 'Här på torget brändes Jeanne d\'Arc på bål den 30 maj 1431. Ett högt kors visar platsen.\n\nBredvid står en modern kyrka från 1979, med tak som liknar lågor eller ett skepp. Den har gamla glasfönster från 1500-talet. 1920 blev Jeanne helgon.',
         quiz('När blev Jeanne helgon?', ['1431', '1789', '1920'], 2))]),

    ('startcaesar', 'I Julius Caesars fotspår', 'Rom', 'Italien', ['guide'],
     'Makt, svek och 23 knivhugg. Fyra stopp i Rom, från torget Caesar byggde till platsen där han dog. Knappt två kilometer.', [
        ('Foro di Cesare', 41.89401, 12.48494, 'Det gamla torget i Rom hade blivit för trångt. Caesar byggde ett nytt, bredvid det gamla, och öppnade det 46 före Kristus.\n\nMitt på stod ett tempel för gudinnan Venus. Caesar sa att hans familj var släkt med henne. Det var ett smart sätt att säga att han själv var lite av en gud.',
         quiz('Vilken gudinna sa Caesar att han var släkt med?', ['Diana', 'Venus', 'Minerva'], 1)),
        ('Curia Julia', 41.8929, 12.4854, 'Här möttes senaten, de mäktiga männen i Rom. Caesar började bygga huset 44 före Kristus men hann inte bli klar. Hans arvinge Augustus gjorde färdigt det.\n\nHuset står kvar för att det gjordes om till kyrka på sexhundratalet. Caesar gjorde också om kalendern till 365 dagar med skottår. Juli har fått sitt namn efter honom.',
         quiz('Vilken månad har namn efter Caesar?', ['Mars', 'Juli', 'Oktober'], 1)),
        ('Tempio del Divo Giulio', 41.89194, 12.48625, 'Efter mordet bars Caesars kropp hit till torget. Folket blev utom sig. De byggde ett bål av bänkar och bord och brände honom på plats.\n\nSenare restes ett tempel här, för nu räknades Caesar som en gud. Fortfarande lägger människor blommor här, särskilt den 15 mars.',
         quiz('Vad lägger människor här i dag?', ['Blommor', 'Svärd', 'Bröd'], 0)),
        ('Largo di Torre Argentina', 41.89528, 12.47694, 'Den 15 mars år 44 före Kristus samlades senaten här, i en sal vid Pompejus teater. Omkring sextio män var med i sammansvärjningen. En av dem var Brutus, som Caesar litade på.\n\nCaesar fick 23 knivhugg. I dag bor det katter bland ruinerna.',
         quiz('Hur många knivhugg fick Caesar?', ['3', '13', '23'], 2))]),

    ('startmichelangelo', 'I Michelangelos fotspår', 'Rom', 'Italien', ['guide'],
     'Han sa att han var skulptör, men påvarna ville ha allt. Fyra stopp i Rom, från badhus till Peterskyrkan. Drygt sex kilometer.', [
        ('Santa Maria degli Angeli', 41.90306, 12.49694, 'Utifrån ser det ut som en ruin, och det är det också. Här låg kejsar Diocletianus enorma badhus.\n\nMichelangelo var över 85 år när han fick i uppdrag att göra en kyrka av det. Han lät de gamla romerska valven stå kvar. Gå in och titta upp, så ser du hur stort badhuset var.',
         quiz('Vad var kyrkan från början?', ['Ett stall', 'Ett badhus', 'En teater'], 1)),
        ('San Pietro in Vincoli', 41.89389, 12.49306, 'Här sitter Moses, en av Michelangelos mest kända skulpturer. Den gjordes till påven Julius den andres grav.\n\nVarför har Moses horn? Det beror troligen på en gammal översättning av Bibeln. Där det kan ha stått att hans ansikte strålade, stod det i stället att han hade horn.',
         quiz('Varför har Moses horn?', ['Han var viking', 'Det var ett skämt', 'På grund av en översättning'], 2)),
        ('Piazza del Campidoglio', 41.89333, 12.48278, 'Påven ville ha ett torg som gjorde intryck. Michelangelo ritade allt: den breda trappan, husens fasader och det stjärnformade mönstret i marken.\n\nHan fick aldrig se det färdigt. Mönstret lades först 1940. I mitten står en kopia av kejsar Marcus Aurelius till häst. Originalet finns i museet bredvid.',
         quiz('När lades mönstret i marken?', ['1540', '1640', '1940'], 2)),
        ('Peterskyrkan', 41.90222, 12.45333, 'Till höger när du kommer in finns Pietà, Maria med den döde Jesus. Michelangelo var omkring 24 år när han gjorde den. Det är det enda verk han signerade.\n\nNär han var över 70 fick han ansvaret för hela kyrkan. Han ritade den stora kupolen men dog 1564, innan den var klar.',
         quiz('Hur gammal var Michelangelo när han gjorde Pietà?', ['Omkring 24 år', 'Omkring 50 år', 'Omkring 80 år'], 0))]),

    ('startdante', 'I Dantes fotspår', 'Florens', 'Italien', ['guide'],
     'Poeten som skickade sina fiender till helvetet, på papper. Fyra stopp i Florens, drygt en kilometer.', [
        ('Battistero di San Giovanni', 43.7731, 11.255, 'I den här åttakantiga byggnaden döptes Dante Alighieri på 1260-talet. Titta upp i taket: där finns en jättelik bild av domedagen, med en djävul som äter människor.\n\nBilden gjordes när Dante levde. Kanske tänkte han på den när han skrev om helvetet i Den gudomliga komedin.',
         quiz('Vad gör djävulen i taket?', ['Dansar', 'Äter människor', 'Spelar luta'], 1)),
        ('Museo Casa di Dante', 43.77109, 11.25705, 'Dante växte upp i de här kvarteren. Huset är byggt i början av 1900-talet för att se ut som på hans tid, och nu är det museum.\n\nAlldeles intill ligger den lilla kyrkan Santa Margherita. Det sägs att Dante mötte Beatrice här. Han älskade henne hela livet, men hon gifte sig med en annan. I hans bok visar hon vägen i paradiset.',
         quiz('Vad hette Dantes stora kärlek?', ['Laura', 'Beatrice', 'Giulia'], 1)),
        ('Palazzo Vecchio', 43.7694, 11.2561, 'Dante var också politiker. 1302 tog hans fiender makten i Florens. Han dömdes att lämna staden, och kom han tillbaka skulle han brännas.\n\nHan fick aldrig se Florens igen. Först 2008, efter mer än 700 år, röstade stadens politiker för att ta tillbaka domen. Här inne finns en mask som länge troddes vara Dantes dödsmask.',
         quiz('När ville Florens ta tillbaka domen?', ['1321', '1865', '2008'], 2)),
        ('Santa Croce', 43.76842, 11.26272, 'Utanför kyrkan står Dante, och inne finns hans stora grav. Men den är tom.\n\nDante dog 1321 i Ravenna och ligger kvar där. Florens har bett att få honom tillbaka, men Ravenna säger nej. En gång gömde munkarna till och med benen. Florens skickar i stället olja till lampan vid hans grav.',
         quiz('Var ligger Dante begravd?', ['Ravenna', 'Florens', 'Venedig'], 0))]),

    ('startvivaldi', 'I Vivaldis fotspår', 'Venedig', 'Italien', ['guide'],
     'Den rödhårige prästen som skrev De fyra årstiderna. Fyra stopp i Venedig, från dopkyrkan till operan. Knappt två kilometer.', [
        ('San Giovanni in Bragora', 45.4344, 12.347, 'Antonio Vivaldi föddes i Venedig den 4 mars 1678. Han var så svag att barnmorskan döpte honom direkt hemma. Två månader senare gjordes dopet klart här i kyrkan.\n\nHan utbildade sig till präst. För sitt röda hår fick han smeknamnet Il Prete Rosso, den röde prästen.',
         quiz('Varför kallades han den röde prästen?', ['Han hade röda skor', 'Han hade rött hår', 'Han drack rött vin'], 1)),
        ('Ospedale della Pietà', 45.4341, 12.3446, 'Pietà var ett hem för övergivna flickor. Vivaldi började undervisa här 1703, och han skrev massor av musik för dem.\n\nFlickorna blev så skickliga att folk reste från hela Europa för att höra dem. De spelade bakom galler, så att publiken bara anade dem. Kyrkan som står här nu blev klar efter Vivaldis död.',
         quiz('Var satt flickorna när de spelade?', ['På taket', 'I en båt', 'Bakom galler'], 2)),
        ('Basilica di San Marco', 45.43444, 12.33972, 'Vivaldis pappa var först barberare. Sedan fick han arbete som violinist här i Markuskyrkan. Det var han som lärde Antonio att spela.\n\nTillsammans spelade far och son runt om i staden. Antonio blev en av Europas bästa på violin. De fyra årstiderna trycktes 1725.',
         quiz('Vad arbetade pappan med först?', ['Barberare', 'Bagare', 'Gondoljär'], 0)),
        ('Campo Sant\'Angelo', 45.4339, 12.3321, 'Nere vid Canal Grande låg teatern Sant\'Angelo. Här visade Vivaldi många av sina operor från omkring 1715 och framåt. Han skrev musiken och skötte affärerna.\n\nSedan ändrades modet. Vivaldi flyttade till Wien, där han dog fattig 1741. Hans musik glömdes bort i nästan 200 år. I dag är den spelad över hela världen.',
         mission('Nynna på den årstid du tycker bäst om. Kan någon gissa vilken?'))]),

    ('startgaudi', 'I Gaudís fotspår', 'Barcelona', 'Spanien', ['guide'],
     'Hus som drakar, tak som vågor och en kyrka som tar över hundra år. Fyra stopp i Barcelona, drygt fyra kilometer.', [
        ('Plaça Reial', 41.38, 2.175, 'Titta på lyktorna närmast fontänen. De har sex armar och en hjälm på toppen. Antoni Gaudí ritade dem 1879, när han nyss hade blivit arkitekt. Det var hans första uppdrag från staden.\n\nNär han tog examen ska skolans chef ha undrat om de gav papperet till en tok eller ett geni.',
         quiz('Vad finns på toppen av lyktorna?', ['En hjälm', 'En fisk', 'En klocka'], 0)),
        ('Casa Batlló', 41.39158, 2.16492, 'Gaudí byggde om huset i början av 1900-talet. Balkongerna liknar masker, pelarna ser ut som ben, och taket har fjäll som en drake.\n\nMånga tror att det handlar om Sankt Göran som dödar draken. Gaudí själv förklarade det aldrig. Vad ser du?',
         quiz('Vad liknar taket?', ['En båt', 'En drake', 'En hatt'], 1)),
        ('Casa Milà', 41.39528, 2.16167, 'Grannarna skrattade åt huset och kallade det La Pedrera, stenbrottet. Namnet blev kvar.\n\nHuset byggdes 1906 till 1912 och har knappt en enda rak linje. Skorstenarna på taket ser ut som krigare i hjälm. Det blev det sista bostadshuset Gaudí ritade.',
         quiz('Vad betyder La Pedrera?', ['Slottet', 'Vågen', 'Stenbrottet'], 2)),
        ('Sagrada Família', 41.40369, 2.17433, 'Gaudí tog över bygget 1883 och arbetade här i över fyrtio år. När någon klagade på att det tog tid ska han ha svarat att hans kund inte hade bråttom. Han menade Gud.\n\nI juni 1926 blev han påkörd av en spårvagn. Han var så enkelt klädd att folk trodde att han var tiggare. Han dog tre dagar senare och ligger begravd här i kyrkan.',
         quiz('Vad blev Gaudí påkörd av?', ['En häst', 'En spårvagn', 'En cykel'], 1))]),

    ('startgoya', 'I Goyas fotspår', 'Madrid', 'Spanien', ['guide'],
     'Från kungens porträtt till mörka drömmar. Fyra stopp i Madrid om målaren som blev döv och såg allt. Drygt fem kilometer.', [
        ('Museo del Prado', 40.4139, -3.6922, 'Här finns fler av Francisco Goyas målningar än någon annanstans. Leta efter Tredje maj 1808, där soldater skjuter män i en mörk natt.\n\nSök också upp de svarta målningarna. Goya målade dem direkt på väggarna hemma i sitt hus, när han var gammal. Han visade dem nog aldrig för publik.',
         quiz('Var målade Goya de svarta målningarna?', ['På väggarna hemma', 'I en kyrka', 'På ett skepp'], 0)),
        ('Real Academia de San Fernando', 40.4178, -3.7007, 'Som ung sökte Goya in till konstakademien två gånger. Han fick nej båda gångerna.\n\nHan gav inte upp. 1780 blev han invald, och senare fick han leda undervisningen i måleri. I dag hänger flera av hans tavlor här på museet, bland annat Sardinens begravning.',
         quiz('Hur många gånger fick Goya nej?', ['En', 'Två', 'Tio'], 1)),
        ('San Francisco el Grande', 40.4105, -3.7144, 'Den här kyrkan har en av Spaniens största kupoler. På 1780-talet fick Goya måla en av altartavlorna, tillsammans med andra kända målare. Det var en tävling om vem som var bäst.\n\nTitta noga på folket i tavlan, till höger. Mannen som ser ut mot dig sägs vara Goya själv.',
         quiz('Vem finns med i tavlan?', ['Kungens hund', 'Picasso', 'Goya själv'], 2)),
        ('San Antonio de la Florida', 40.42536, -3.7256, 'Goya målade taket i kapellet 1798. Då hade han varit döv i flera år efter en svår sjukdom. I stället för änglar i kupolen målade han vanliga Madridbor.\n\nHär ligger han begravd, men utan huvud. När graven i Bordeaux öppnades var skallen borta. Svaret från Madrid lär ha varit: Skicka Goya, med eller utan huvud.',
         quiz('Vad saknas i graven?', ['Händerna', 'Huvudet', 'Målarpenslarna'], 1))]),

    ('startmozart', 'I Mozarts fotspår', 'Salzburg', 'Österrike', ['guide'],
     'Underbarnet som ville bort från sin hemstad. Fyra stopp i Salzburg, en dryg kilometer.', [
        ('Mozart-Wohnhaus', 47.80265, 13.04377, 'Familjen Mozart flyttade hit 1773, när Wolfgang var 17 år. Här fanns gott om plats för musik, gäster och sällskapsspel.\n\nHuset skadades svårt av en bomb 1944 och byggdes senare upp igen. Nu är det museum. 1781 bröt Mozart med sin chef, ärkebiskopen, och stannade i Wien. Han blev bokstavligen utsparkad.',
         quiz('Vem var Mozarts chef?', ['Kejsaren', 'Ärkebiskopen', 'Borgmästaren'], 1)),
        ('Mozarts Geburtshaus', 47.8, 13.04333, 'I det gula huset på Getreidegasse 9 föddes Mozart den 27 januari 1756. Han var nummer sju av barnen, men bara han och systern Nannerl blev vuxna.\n\nHan komponerade redan som femåring. När han var sex år spelade han för kejsarinnan i Wien. Hans lilla barnviolin finns kvar här.',
         quiz('Vad finns kvar i huset?', ['Hans säng', 'Hans häst', 'Hans barnviolin'], 2)),
        ('Salzburger Dom', 47.79778, 13.04694, 'Dagen efter att Mozart föddes bars han hit för att döpas. Dopfunten finns kvar till vänster när du kommer in.\n\nHan fick det långa namnet Joannes Chrysostomus Wolfgangus Theophilus. Senare arbetade han här som organist, och flera av hans mässor skrevs för domkyrkan.',
         quiz('Vad arbetade Mozart som här?', ['Organist', 'Kock', 'Klockringare'], 0)),
        ('Mozartplatz', 47.79887, 13.04781, 'Statyn avtäcktes 1842. Två av Mozarts söner var där och såg den.\n\nNär man grävde för statyn hittade man golv från romartiden, så invigningen fick vänta ett år. Mozart dog 1791, bara 35 år gammal. Då hade han skrivit över 600 verk.',
         quiz('Vad hittade man under platsen?', ['En skatt av guld', 'Golv från romartiden', 'En gammal violin'], 1))]),

    ('startsisi', 'I kejsarinnan Sisis fotspår', 'Wien', 'Österrike', ['guide'],
     'Bröllop, frihetslängtan och långt, långt hår. Fyra stopp i Wien om kejsarinnan Elisabeth. En dryg kilometer.', [
        ('Augustinerkirche', 48.20572, 16.36722, 'Elisabeth, som kallades Sisi, var 16 år när hon gifte sig här den 24 april 1854. Brudgummen var kejsar Franz Joseph.\n\nDet var tänkt att han skulle gifta sig med hennes storasyster. Men han blev kär i Sisi i stället. Hon var van vid att rida och springa fritt. Nu väntade ett liv med stränga regler.',
         quiz('Vem skulle kejsaren ha gift sig med?', ['Hennes kusin', 'En skådespelerska', 'Hennes storasyster'], 2)),
        ('Hofburg', 48.20639, 16.36528, 'Här i slottet hade Sisi ett eget gymnastikrum, med ringar och stänger. Hovet blev chockat.\n\nHennes hår nådde nästan till golvet och tog flera timmar att sköta varje dag. Medan frisören arbetade lärde sig Sisi språk, bland annat ungerska och grekiska. I dag finns ett Sisimuseum här.',
         quiz('Vad gjorde Sisi medan håret sköttes?', ['Lärde sig språk', 'Sov', 'Spelade kort'], 0)),
        ('Volksgarten', 48.20806, 16.36111, 'I den lugnaste änden av parken sitter Sisi i vit marmor. Minnesmärket invigdes 1907.\n\nSisi älskade att resa och var sällan hemma i Wien. I Ungern var hon mycket omtyckt. 1867 kröntes hon till drottning där. Runt henne i parken blommar rosor hela sommaren.',
         quiz('I vilket land kröntes hon till drottning?', ['Italien', 'Ungern', 'Spanien'], 1)),
        ('Kaisergruft', 48.20556, 16.36972, 'I september 1898 gick Sisi vid sjön i Genève. En italiensk anarkist, Luigi Lucheni, stack henne i hjärtat med en slipad fil. Hon reste sig och gick ombord på båten innan hon föll ihop. Hon dog i Genève samma dag.\n\nHon ligger här bland Habsburgs kejsare, bredvid sin man och sin son Rudolf. Det finns nästan alltid blommor på hennes kista.',
         quiz('I vilken stad dog Sisi?', ['Genève', 'Wien', 'Budapest'], 0))]),

    ('startkafka', 'I Franz Kafkas fotspår', 'Prag', 'Tjeckien', ['guide'],
     'Försäkringsmannen som skrev om nätterna. Fyra stopp i Prag, från gamla torget till borgen. Drygt fyra kilometer.', [
        ('Staroměstské náměstí', 50.0875, 14.4214, 'Franz Kafka föddes den 3 juli 1883 i ett hus precis vid torget. Nästan hela sitt liv bodde han bara några minuter härifrån.\n\nHans pappa hade en affär i det rosa och vita palatset Kinský, där Franz också gick i skolan. Pappan var stark och högljudd. Franz var tyst och skrev i stället.',
         quiz('Vad hade Kafkas pappa?', ['En cirkus', 'En affär', 'Ett bryggeri'], 1)),
        ('Hlava Franze Kafky', 50.08166, 14.42082, 'Kafkas ansikte är nästan elva meter högt och består av 42 lager som snurrar åt olika håll. Ibland passar allt ihop, ibland faller det isär. David Černý gjorde skulpturen 2014.\n\nKafka arbetade på ett försäkringsbolag i närheten. Han utredde olyckor på fabriker på dagen och skrev på natten.',
         quiz('Hur många lager har huvudet?', ['12', '42', '100'], 1)),
        ('Muzeum Franze Kafky', 50.088, 14.41, 'I museet finns brev, dagböcker och första utgåvor. I Förvandlingen vaknar en man och har blivit en stor insekt. Kafka ville inte att insekten skulle ritas på omslaget.\n\nHan bad sin vän Max Brod att bränna allt som var opublicerat. Brod vägrade. Tack vare honom kan vi läsa Processen och Slottet.',
         quiz('Vad bad Kafka sin vän att göra?', ['Bränna texterna', 'Sälja texterna', 'Översätta texterna'], 0)),
        ('Zlatá ulička', 50.0922, 14.4039, 'Den lilla blå stugan med nummer 22 hyrdes av Kafkas syster Ottla. Vintern 1916 till 1917 kom Franz hit på kvällarna för att få vara i fred. Här skrev han flera noveller.\n\nKafka dog 1924, bara 40 år gammal. Då var han nästan okänd. I dag har han till och med fått ett eget ord: kafkaartad. Det kostar inträde till gränden på dagen.',
         mission('Hitta det minsta huset i gränden. Vad skulle du skriva där?'))]),

    ('startrembrandt', 'I Rembrandts fotspår', 'Amsterdam', 'Nederländerna', ['guide'],
     'Rik, berömd och sedan pank. Fyra stopp i Amsterdam om målaren som fångade ljuset. Knappt tre kilometer.', [
        ('Museum Het Rembrandthuis', 52.3694, 4.90129, '1639 köpte Rembrandt det här stora huset. Han var stadens mest omtyckta målare, men huset var alldeles för dyrt.\n\nHär målade han Nattvakten 1642. Han samlade på allt möjligt: snäckor, svärd och konst. 1656 var pengarna slut, och allt såldes. Listan över sakerna finns kvar, och därför vet museet hur det såg ut.',
         quiz('Varför vet man hur huset såg ut?', ['Det finns foton', 'Det finns en lista över sakerna', 'En granne filmade'], 1)),
        ('De Waag', 52.37278, 4.90028, 'Den gamla stadsporten är från 1400-talet. Senare hade stadens kirurger sitt rum här uppe.\n\n1632 målade den unge Rembrandt deras lektion: doktor Tulp visar musklerna i en död mans arm. Mannen var en tjuv som nyss hade avrättats. Tavlan gjorde Rembrandt berömd och hänger i dag i Haag.',
         quiz('Vad visar doktor Tulp på tavlan?', ['Ett skelett av en häst', 'En ny hatt', 'Musklerna i en arm'], 2)),
        ('Rembrandtplein', 52.36611, 4.89667, 'Här var det smörmarknad förr. Statyn av Rembrandt sattes upp 1852 och är en av stadens äldsta. Torget fick hans namn 1876.\n\nRembrandt målade och ritade sig själv nästan hundra gånger, från ung och kaxig till gammal och trött. Det var lite som dagens selfies, fast det tog längre tid.',
         quiz('Vad såldes på torget förr?', ['Smör', 'Tulpaner', 'Diamanter'], 0)),
        ('Westerkerk', 52.37444, 4.88361, 'Rembrandt dog den 4 oktober 1669 och begravdes här i en hyrd grav. Han hade överlevt både sin Hendrickje och sin son Titus.\n\nEfter tjugo år togs graven bort, som man gjorde med fattiga på den tiden. Ingen vet exakt var han låg. En sten på väggen minner om honom.',
         mission('Ta en selfie och försök se lika allvarlig ut som Rembrandt.'))]),

    ('startsuleiman', 'I Süleyman den stores fotspår', 'Istanbul', 'Turkiet', ['guide'],
     'Sultanen som styrde över tre världsdelar och skrev kärleksdikter. Fyra stopp i Istanbul, drygt tre kilometer.', [
        ('Topkapı Sarayı', 41.013, 28.984, 'Härifrån styrde Süleyman ett rike som sträckte sig över Europa, Asien och Afrika. Han blev sultan 1520 och regerade i 46 år, längre än någon annan osmansk sultan.\n\nI Europa kallades han den store. Hemma kallas han lagstiftaren, för att han ordnade rikets lagar.',
         quiz('Vad kallas han i Turkiet?', ['Sjöfararen', 'Lagstiftaren', 'Trädgårdsmästaren'], 1)),
        ('İbrahim Paşa Sarayı', 41.00583, 28.97444, 'Ibrahim var Süleymans bästa vän. Han kom till hovet som slav och blev storvesir, näst mäktigast i riket. Det här stora palatset blev hans.\n\nMen makt är farligt. En natt i mars 1536 ströps Ibrahim på sultanens order, efter att de hade ätit middag tillsammans. I dag är huset museum för turkisk och islamisk konst.',
         quiz('Vad är huset i dag?', ['Ett hotell', 'En skola', 'Ett museum'], 2)),
        ('Şehzade Camii', 41.01381, 28.95717, 'Süleymans son Mehmed dog 1543, bara omkring 21 år gammal. Sultanen sörjde djupt och lät bygga den här moskén till hans minne. Namnet betyder prinsens moské.\n\nArkitekten hette Mimar Sinan. Han kallade senare moskén för sitt verk som lärling. Han byggde hundratals hus till.',
         quiz('Vad betyder namnet Şehzade?', ['Prinsen', 'Stjärnan', 'Havet'], 0)),
        ('Süleymaniye Camii', 41.01611, 28.96389, 'Sinan byggde Süleymans egen moské på 1550-talet, högt över staden. Här fanns även skolor, sjukhus och ett kök för fattiga.\n\nSüleyman dog 1566 under ett krig i Ungern. Hans död hölls hemlig i veckor, så att soldaterna inte skulle ge upp. Han ligger begravd här, nära sin hustru Hürrem, som han skrev kärleksdikter till.',
         quiz('Varför hölls hans död hemlig?', ['För att spara pengar', 'För att soldaterna inte skulle ge upp', 'För att ingen frågade'], 1))]),

    ('startsokrates', 'I Sokrates fotspår', 'Aten', 'Grekland', ['guide'],
     'Mannen som aldrig slutade fråga varför. Fyra stopp i Aten, från teatern till torget. Drygt två kilometer.', [
        ('Théatro tou Dionýsou', 37.97059, 23.72763, 'År 423 före Kristus visades en komedi här som hette Molnen. Den drev med Sokrates, som hängde i en korg och funderade på konstiga saker.\n\nDet sägs att Sokrates satt i publiken och ställde sig upp, så att alla kunde jämföra honom med skådespelaren. Själv skrev han aldrig någon bok. Det mesta vi vet kommer från hans elev Platon.',
         quiz('Hur många böcker skrev Sokrates?', ['Inga', 'Tio', 'Hundra'], 0)),
        ('Filakí tou Sokráti', 37.96935, 23.72074, 'Grottorna kallas Sokrates fängelse. Men det är nog bara en sägen. Det riktiga fängelset låg troligen nere vid torget.\n\nUnder andra världskriget gömde man skatter från Akropolis här och murade igen öppningen. Så platsen har en egen, sann hemlighet.',
         quiz('Vad gömdes här under kriget?', ['Vin och ost', 'Flygplan', 'Skatter från Akropolis'], 2)),
        ('Pnýka', 37.97154, 23.71938, 'På den här kullen möttes Atens män för att rösta om lagar och krig. Vem som helst av dem fick kliva upp på stenen och tala. Kvinnor och slavar fick inte vara med.\n\nSokrates själv gillade inte politik. Han gick hellre runt och ställde frågor. Hans mor var barnmorska, och han sa att han gjorde samma sak, fast med tankar.',
         quiz('Vad arbetade Sokrates mor som?', ['Lärare', 'Barnmorska', 'Vävare'], 1)),
        ('Archaía Agorá', 37.97471, 23.72249, 'Här på torget pratade Sokrates med alla, från skomakare till generaler. Till slut tröttnade några på frågorna. 399 före Kristus dömdes han till döden för att han skadade ungdomen och inte trodde på stadens gudar.\n\nHans vänner ville hjälpa honom att fly. Han sa nej, drack giftet och pratade lugnt till slutet.',
         mission('Ställ frågan varför tre gånger i rad till någon. Vad fick du veta?'))]),

    ('startmaria', 'I Maria Stuarts fotspår', 'Edinburgh', 'Storbritannien', ['guide'],
     'Drottning när hon var sex dagar gammal, och sedan gick det mesta fel. Fyra stopp längs Royal Mile i Edinburgh, knappt två kilometer.', [
        ('Edinburgh Castle', 55.94869, -3.20043, 'Maria Stuart blev Skottlands drottning när hon var sex dagar gammal. Hon växte upp i Frankrike och kom hem som 18-årig änka.\n\nI ett litet rum här i slottet födde hon sin son Jakob den 19 juni 1566. Han blev kung över både Skottland och England. Maria själv fick aldrig se honom växa upp.',
         quiz('Hur gammal var Maria när hon blev drottning?', ['Sex dagar', 'Sex år', 'Sexton år'], 0)),
        ('St Giles\' Cathedral', 55.94948, -3.19087, 'Här predikade John Knox, ledaren för den nya protestantiska kyrkan i Skottland. Maria var katolik, och Knox talade hårt mot henne från predikstolen.\n\nHon kallade honom till sig flera gånger för att prata. Det sägs att hon grät av ilska. Ingen av dem gav sig. Det var religionen de var oense om.',
         quiz('Vad var Maria och Knox oense om?', ['Maten', 'Vädret', 'Religionen'], 2)),
        ('John Knox House', 55.95065, -3.1851, 'Huset är ett av de äldsta på gatan. Det sägs att Knox bodde här, men det är osäkert.\n\nSäkert är att James Mossman bodde här. Han var guldsmed åt Maria och stod på hennes sida även när det gick illa för henne. Det kostade honom livet 1573.',
         quiz('Vad arbetade James Mossman som?', ['Bagare', 'Guldsmed', 'Präst'], 1)),
        ('Palace of Holyroodhouse', 55.95269, -3.17161, 'En kväll i mars 1566 åt Maria middag här med sin sekreterare och vän David Rizzio. Hennes svartsjuke man, lord Darnley, stormade in med beväpnade män. De släpade ut Rizzio och knivhögg honom. Maria var gravid i sjätte månaden.\n\nÅret därpå mördades Darnley. Maria flydde till England, satt fången i 19 år och halshöggs 1587.',
         quiz('Vem var David Rizzio?', ['Marias sekreterare', 'Marias bror', 'Marias läkare'], 0))]),

    ('starthamilton', 'I Alexander Hamiltons fotspår', 'New York', 'USA', ['guide'],
     'Föräldralös från Karibien, sedan med och skapade USA:s ekonomi. Fyra stopp på södra Manhattan, drygt en kilometer.', [
        ('The Battery', 40.70279, -74.01577, 'Alexander Hamilton kom till New York som tonåring från Karibien. Han var fattig och föräldralös men skrev så bra att folk samlade in pengar till hans studier.\n\nI augusti 1775, mitt i natten, hjälpte han till att släpa bort britternas kanoner härifrån, medan ett krigsfartyg sköt mot dem. Kanonerna behövdes i kriget för självständighet.',
         quiz('Vad tog Hamilton och hans vänner?', ['Segel', 'Kanoner', 'Guld'], 1)),
        ('Fraunces Tavern', 40.70339, -74.01134, 'I december 1783 tog general George Washington farväl av sina officerare i det här värdshuset. Hamilton hade varit en av hans närmaste medarbetare i kriget.\n\nDen 4 juli 1804 var det fest här. Både Hamilton och hans rival Aaron Burr var med. Hamilton lär ha sjungit, men Burr var tyst. En vecka senare möttes de med pistoler.',
         quiz('Vem var Hamiltons rival?', ['George Washington', 'Thomas Edison', 'Aaron Burr'], 2)),
        ('Federal Hall', 40.70732, -74.01026, '1789 svor George Washington eden här som USA:s första president. Han gjorde Hamilton till landets första finansminister.\n\nLandet var nytt och hade stora skulder. Hamilton fick delstaterna att dela på dem och skapade en nationell bank. Huset som står här nu är från 1842.',
         quiz('Vad blev Hamilton?', ['Finansminister', 'President', 'Borgmästare'], 0)),
        ('Trinity Church', 40.70805, -74.0122, 'Hamilton och Burr duellerade den 11 juli 1804 på andra sidan floden, i New Jersey. Hamilton träffades och dog dagen efter. Hans äldste son hade dött i en duell nästan på samma plats tre år tidigare.\n\nGraven ligger på södra sidan av kyrkogården. Bredvid vilar hans fru Eliza. Hon levde femtio år till och var med och startade ett barnhem.',
         quiz('Vad var Eliza med och startade?', ['En bank', 'Ett barnhem', 'En teater'], 1))]),

    ('startshahjahan', 'I Shah Jahans fotspår', 'Agra', 'Indien', ['guide'],
     'Kejsaren som byggde världens mest kända kärleksgåva. Tre stopp i Agra, drygt tre kilometer. Kom tidigt på morgonen, då är det svalare.', [
        ('Jama Masjid', 27.18206, 78.01619, 'Shah Jahan var stormogul, kejsare över en stor del av Indien, från 1628. Den här moskén byggdes av hans äldsta dotter Jahanara, som blev en av rikets mäktigaste kvinnor.\n\nNär hennes mor dog var Jahanara bara 17 år. Hon tog över som hovets första dam och hjälpte sin far genom sorgen.',
         quiz('Vem lät bygga moskén?', ['Shah Jahans kock', 'Shah Jahans dotter', 'En engelsk kung'], 1)),
        ('Agra Fort', 27.17954, 78.0211, 'Här bodde kejsaren, bakom murar av röd sandsten. Shah Jahan lade till palats av vit marmor.\n\n1658 tog hans son Aurangzeb makten och låste in sin egen far här. Shah Jahan levde som fånge i åtta år. Från fortet kunde han se Taj Mahal på andra sidan flodkröken. Jahanara stannade hos honom till slutet.',
         quiz('Vem låste in Shah Jahan?', ['Hans son', 'Hans bror', 'Hans fiender i Persien'], 0)),
        ('Taj Mahal', 27.17501, 78.0421, 'Mumtaz Mahal var Shah Jahans älskade hustru. Hon dog 1631, när hon födde deras fjortonde barn. Då lät han bygga den här graven av vit marmor. Omkring 20 000 människor arbetade med den.\n\nAllt är exakt likadant på båda sidor, utom en sak: Shah Jahans egen kista. Den ställdes bredvid hennes 1666. Taj Mahal är stängt på fredagar.',
         quiz('Vad är det enda som inte är lika på båda sidor?', ['Trädgården', 'Tornen', 'Shah Jahans kista'], 2))]),

    ('startryoma', 'I Sakamoto Ryōmas fotspår', 'Kyoto', 'Japan', ['guide'],
     'Samurajen som ville ha ett nytt Japan. Tre stopp i Kyoto, knappt tre kilometer, från gatan där han dödades till graven på kullen.', [
        ('Ōmiya', 35.00559, 135.76909, 'Här på den livliga gatan låg affären Ōmiya, som sålde sojasås. En sten visar platsen. Sakamoto Ryōma gömde sig på övervåningen.\n\nDen 10 december 1867 knackade några män på. De dödade både Ryōma och hans vän Nakaoka Shintarō. Ryōma var 31 år. Enligt den gamla kalendern var det hans födelsedag. Ingen vet säkert vilka som gjorde det.',
         quiz('Vad sålde affären Ōmiya?', ['Svärd', 'Sojasås', 'Paraplyer'], 1)),
        ('Maruyama-kōen', 35.00376, 135.78147, 'I parken står Ryōma och Nakaoka i brons. Ryōma var en samuraj av låg rang som ville öppna Japan mot världen.\n\nHan hjälpte två områden som var fiender, Satsuma och Chōshū, att gå samman. Tillsammans blev de starka nog att få bort shogunen, som hade styrt landet. Året efter Ryōmas död fick kejsaren makten igen.',
         quiz('Vad fick Ryōma två fiender att göra?', ['Dansa', 'Byta namn', 'Gå samman'], 2)),
        ('Ryōzen Gokoku-jinja', 34.99953, 135.78325, 'Uppe på kullen ligger Ryōma och Nakaoka sida vid sida, med utsikt över Kyoto. Besökare lämnar hälsningar till honom här.\n\nÅret innan han dog räddades han av Oryō, som arbetade på ett värdshus. Hon såg fienden komma, sprang rakt ur badet och varnade honom. De gifte sig, och deras resa efteråt brukar kallas Japans första bröllopsresa.',
         quiz('Vad gjorde Oryō när hon såg fienden?', ['Varnade Ryōma', 'Gömde sig', 'Ringde polisen'], 0))]),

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
         quiz('Vad har det funnits i huset?', ['Hattaffär', 'Fängelse', 'Simhall'], 0, 'Man har den på huvudet.'))]),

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
        out.append({'id': tid, 'title': title, 'desc': desc, 'types': types, 'themes': THEMES[tid], 'city': city, 'country': country, **({'narr': NARR[tid]} if tid in NARR else {}), 'steps': steps})
    return out


if __name__ == '__main__':
    tours = build()
    path = pathlib.Path(__file__).with_name('start.json')
    path.write_text(json.dumps(tours, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    for t in tours:
        s = t['steps']
        print(t['id'], len(s), 'stopp', round(sum(dist_km(a, b) for a, b in zip(s, s[1:])), 2), 'km fågelvägen')
