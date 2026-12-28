// Inbyggda frågor per tema, så att frågesporten fungerar även utan AI-nyckel.
// Format: [fråga, rätt svar, fel svar, fel svar, förklaring]
export const QUIZ_BANK = {
  historia: {
    barn: [
      ['Vad kallades sjöfararna från Norden som reste långt för omkring tusen år sedan?', 'Vikingar', 'Riddare', 'Pirater från Karibien', 'Vikingarna reste med skepp både för att handla och plundra.'],
      ['Vad bodde kungar och drottningar ofta i förr?', 'Slott', 'Fyrar', 'Väderkvarnar', 'Många kungar bodde i slott, som Stockholms slott.'],
      ['Vad skrev man med runor på?', 'Stenar', 'Papper från affären', 'Datorer', 'Runstenar är stenar med inristad runskrift, och Sverige har flest i världen.'],
      ['Vilket djur drog vagnar och plogar förr i tiden?', 'Häst', 'Katt', 'Kanin', 'Hästar och oxar var bondens viktigaste hjälp.'],
      ['Vad heter Sveriges huvudstad?', 'Stockholm', 'Göteborg', 'Malmö', 'Stockholm är huvudstad, och där bor kungen.'],
      ['Vad hade riddare på sig för att skydda sig?', 'Rustning', 'Regnjacka', 'Flytväst', 'Rustningar var gjorda av metall.'],
    ],
    vuxna: [
      ['Vilket år blev Gustav Vasa kung av Sverige?', '1523', '1397', '1611', 'Gustav Vasa valdes till kung den 6 juni 1523, numera nationaldagen.'],
      ['Vad hette unionen mellan Sverige, Danmark och Norge som bildades 1397?', 'Kalmarunionen', 'Hansan', 'Westfaliska freden', 'Kalmarunionen bildades i Kalmar 1397.'],
      ['Vilket år förlorade Sverige Finland till Ryssland?', '1809', '1721', '1905', 'Efter finska kriget 1808–1809 blev Finland ett ryskt storfurstendöme.'],
      ['Vilken svensk kung stupade i slaget vid Lützen 1632?', 'Gustav II Adolf', 'Karl XII', 'Gustav III', 'Gustav II Adolf dog i slaget vid Lützen under trettioåriga kriget.'],
      ['Vilket år upplöstes unionen mellan Sverige och Norge?', '1905', '1814', '1945', 'Unionen upplöstes fredligt 1905.'],
      ['Vilket regalskepp sjönk på sin jungfrufärd 1628 och står nu på museum i Stockholm?', 'Vasa', 'Kronan', 'Svärdet', 'Vasa sjönk i Stockholms hamn och bärgades 1961.'],
      ['Vilken kung mördades på en maskeradbal på Operan 1792?', 'Gustav III', 'Karl XI', 'Erik XIV', 'Gustav III sköts på maskeradbalen i mars 1792 och dog två veckor senare.'],
      ['När fick kvinnor i Sverige rösta i riksdagsval för första gången?', '1921', '1866', '1945', 'Det första riksdagsvalet med allmän rösträtt för kvinnor hölls 1921.'],
    ],
  },
  natur: {
    barn: [
      ['Vilket är Sveriges största landdjur?', 'Älg', 'Räv', 'Hare', 'En stor älgtjur kan väga över 500 kilo.'],
      ['Vad äter en igelkott helst?', 'Insekter och maskar', 'Gräs', 'Glass', 'Igelkottar äter skalbaggar, maskar och sniglar.'],
      ['Vilken fågel säger "ho-ho" på natten?', 'Uggla', 'Kråka', 'Mås', 'Ugglor är aktiva på natten.'],
      ['Vad gör björnen på vintern?', 'Sover i ett ide', 'Flyttar söderut', 'Bygger snögubbar', 'Björnen går i ide och vilar hela vintern.'],
      ['Hur många ben har en spindel?', 'Åtta', 'Sex', 'Tio', 'Spindlar har åtta ben, insekter har sex.'],
      ['Vilket träd har kottar och barr?', 'Gran', 'Björk', 'Ek', 'Granar och tallar är barrträd.'],
    ],
    vuxna: [
      ['Vilket är Sveriges största sjö?', 'Vänern', 'Vättern', 'Mälaren', 'Vänern är Sveriges och EU:s största sjö.'],
      ['Vilket är Sveriges högsta berg?', 'Kebnekaise', 'Sarektjåkkå', 'Åreskutan', 'Kebnekaise ligger i Lappland.'],
      ['Vilken av dessa nationalparker bildades redan 1909?', 'Abisko', 'Tyresta', 'Kosterhavet', 'Abisko var en av Sveriges första nationalparker 1909. Tyresta kom 1993 och Kosterhavet 2009.'],
      ['Vilken är Sveriges näst största sjö?', 'Vättern', 'Mälaren', 'Storsjön', 'Vättern är näst störst efter Vänern.'],
      ['Hur många landskap har Sverige?', '25', '21', '29', 'Sverige har 25 landskap och 21 län.'],
      ['Vilken älv rinner genom Göteborg?', 'Göta älv', 'Dalälven', 'Ljusnan', 'Göta älv rinner från Vänern ut i Kattegatt vid Göteborg.'],
      ['Vilken är Sveriges största ö?', 'Gotland', 'Öland', 'Orust', 'Gotland är cirka 3 000 kvadratkilometer.'],
    ],
  },
  mat: {
    barn: [
      ['Vad äter många svenskar på fredagar?', 'Tacos', 'Sushi till frukost', 'Glass till middag', 'Fredagstacos har blivit en svensk tradition.'],
      ['Vad brukar man äta på kanelbullens dag?', 'Kanelbullar', 'Pannkakor', 'Pizza', 'Kanelbullens dag firas den 4 oktober.'],
      ['Vilken bär plockar man ofta i skogen på sensommaren?', 'Blåbär', 'Bananer', 'Ananas', 'Blåbär växer i svenska skogar.'],
      ['Vad görs pannkakor av?', 'Mjöl, mjölk och ägg', 'Potatis och fisk', 'Choklad och vatten', 'Pannkakssmet är mjöl, mjölk och ägg.'],
      ['Vad äter man ofta med köttbullar i Sverige?', 'Lingonsylt', 'Ketchup på glass', 'Senap på tårta', 'Köttbullar med potatis, sås och lingon är en klassiker.'],
    ],
    vuxna: [
      ['Vilken dag äter man traditionellt semlor?', 'Fettisdagen', 'Midsommarafton', 'Lucia', 'Fettisdagen infaller dagen före askonsdagen.'],
      ['Vad är surströmming?', 'Fermenterad strömming', 'Rökt lax', 'Inlagd sill i senap', 'Surströmming är jäst östersjösill, mest känd från Norrland.'],
      ['Var kommer polkagrisen ifrån?', 'Gränna', 'Ystad', 'Mora', 'Polkagrisen uppfanns i Gränna på 1850-talet.'],
      ['Vad är kroppkakor fyllda med?', 'Fläsk', 'Ost', 'Svamp', 'Kroppkakor är potatisbullar med fläskfyllning, kända från Öland och Småland.'],
      ['Vilken ost kommer från Västerbotten?', 'Västerbottensost', 'Grevé', 'Herrgårdsost', 'Västerbottensost görs i Burträsk.'],
      ['Vad heter den saffransbakade bullen som äts kring lucia?', 'Lussekatt', 'Semla', 'Wienerbröd', 'Lussekatter bakas med saffran.'],
    ],
  },
  sport: {
    barn: [
      ['Hur många spelare har ett fotbollslag på planen?', 'Elva', 'Fem', 'Tjugo', 'Ett lag har elva spelare inklusive målvakten.'],
      ['Vad spelar man ishockey med?', 'Puck och klubba', 'Boll och racket', 'Pil och båge', 'I ishockey slår man pucken med en klubba.'],
      ['Vad behöver man för att åka längdskidor?', 'Snö', 'Sand', 'Vatten', 'Längdskidor åker man på snö.'],
      ['Hur ofta är det olympiska sommarspel?', 'Vart fjärde år', 'Varje år', 'Vart tionde år', 'Sommar-OS hålls vart fjärde år.'],
      ['Vilken färg har medaljen för första plats?', 'Guld', 'Silver', 'Brons', 'Vinnaren får guld.'],
    ],
    vuxna: [
      ['Hur lång är Vasaloppet?', '90 km', '42 km', '120 km', 'Vasaloppet går 90 kilometer mellan Sälen och Mora.'],
      ['Vilket år arrangerade Sverige fotbolls-VM för herrar?', '1958', '1974', '1994', 'Sverige var värdland 1958 och tog silver.'],
      ['I vilken sport var Björn Borg världsetta?', 'Tennis', 'Golf', 'Bordtennis', 'Björn Borg vann Wimbledon fem år i rad.'],
      ['Vilken stad hade olympiska sommarspel 1912?', 'Stockholm', 'Göteborg', 'Malmö', 'Stockholmsolympiaden hölls 1912.'],
      ['Vad heter det långa skridskoloppet på naturis mellan Uppsala och Stockholm?', 'Vikingarännet', 'Vasaloppet', 'Vansbrosimningen', 'Vikingarännet åks när isen bär, ofta förbi Sigtuna.'],
      ['Vem gjorde alla fyra målen, bland annat en cykelspark, när Sverige slog England med 4–2 år 2012?', 'Zlatan Ibrahimović', 'Henrik Larsson', 'Fredrik Ljungberg', 'Cykelsparken fick FIFA:s pris för årets mål.'],
    ],
  },
  musik: {
    barn: [
      ['Vilken grupp sjöng "Waterloo"?', 'ABBA', 'The Beatles', 'Roxette', 'ABBA vann Eurovision med Waterloo 1974.'],
      ['Vem skrev böckerna om Pippi Långstrump?', 'Astrid Lindgren', 'Elsa Beskow', 'Selma Lagerlöf', 'Astrid Lindgren skrev om Pippi, Emil och många fler.'],
      ['Vilket instrument har vita och svarta tangenter?', 'Piano', 'Trumma', 'Gitarr', 'Pianot har 88 tangenter.'],
      ['Var bor Emil i Lönneberga?', 'Katthult', 'Bullerbyn', 'Villa Villekulla', 'Emil bor på gården Katthult.'],
      ['Vem flög med Nils Holgersson över Sverige?', 'Gåsen Mårten', 'Ugglan Hoa', 'Draken Puff', 'Nils reste på gåskarlen Mårtens rygg.'],
    ],
    vuxna: [
      ['Vilket år vann ABBA Eurovision med Waterloo?', '1974', '1980', '1969', 'ABBA vann i Brighton 1974.'],
      ['Vilken svensk artist sjöng "Euphoria" som vann Eurovision 2012?', 'Loreen', 'Carola', 'Måns Zelmerlöw', 'Loreen vann 2012 och igen 2023 med Tattoo.'],
      ['Vilken svensk regissör gjorde "Det sjunde inseglet"?', 'Ingmar Bergman', 'Lasse Hallström', 'Bo Widerberg', 'Filmen kom 1957.'],
      ['Från vilken stad kommer Roxette?', 'Halmstad', 'Göteborg', 'Umeå', 'Per Gessle och Marie Fredriksson startade Roxette i Halmstad.'],
      ['Vem skrev romanen "Nils Holgerssons underbara resa genom Sverige"?', 'Selma Lagerlöf', 'Astrid Lindgren', 'August Strindberg', 'Boken kom 1906–1907. Lagerlöf fick Nobelpriset 1909.'],
      ['Vilken svensk DJ låg bakom låten "Levels"?', 'Avicii', 'Alesso', 'Axwell', 'Avicii släppte Levels 2011.'],
    ],
  },
};
export const QUIZ_THEMES = [
  ['trakten', 'Trakten'], ['historia', 'Historia'], ['natur', 'Natur och djur'], ['mat', 'Mat'], ['sport', 'Sport'], ['musik', 'Musik, film och böcker'], ['blandat', 'Blandat'],
];
