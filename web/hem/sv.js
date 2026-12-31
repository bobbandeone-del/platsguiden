// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"Slottet","map":"Förenklad karta över Gamla stan","of":"Stopp {a} av {b}","points":"{n} poäng","listen":"Lyssna","stop":"Stoppa","right":"Rätt","wrong":"Fel","next":"Gå till nästa stopp","done":"Klart! Du fick {n} av {m} poäng.","six":"Hela turen har sex stopp.","full":"Gå hela turen i appen","empty":"Din titel","speech":"sv-SE","mark":"berättelse."},
  facts: [
    ["Järnpojken, Stockholm","Sveriges minsta offentliga monument är femton centimeter högt. På vintern brukar någon ha stickat en mössa åt honom.","startgamlastan"],
    ["PUB, Stockholm","Våren 1917 köpte Vladimir Lenin en kostym här, på väg hem till Ryssland.","startgarbo"],
    ["Feskekörka, Göteborg","Det ser ut som en kyrka, men här säljs fisk. Namnet är ett göteborgsskämt som blev kvar.","startgoteborg"],
    ["Mårten Trotzigs gränd, Stockholm","Gränden är bara 90 centimeter bred. På 1800-talet stängdes den, och den öppnades inte igen förrän 1945.","startgamlastan"],
    ["Goldwasser, Gdansk","I stadens berömda likör flyter små flagor av äkta guld.","startmatgdansk"],
    ["Slottsteatern, Drottningholm","Den förra teatern brann mitt under en föreställning 1762. Skådespelaren Marie Baptiste rusade ut på scenen och slog larm.","startdrottning"],
    ["Skansen Kronan, Göteborg","Kronan på taket från 1899 var så stor att fjorton personer rymdes i den.","startgoteborg"],
    ["Neptunusfontänen, Gdansk","Statyn göts 1615, men vattnet kunde inte rinna förrän 1633.","startgdansk"],
    ["Kina slott, Drottningholm","En paviljong byggdes i hemlighet, som överraskning på drottningens födelsedag 1753.","startdrottning"],
    ["Stortorget, Stockholm","Kanonkulan i husväggen sköts aldrig dit. En möbelhandlare lät mura in den 1795.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Du står på Stockholms äldsta torg. I november 1520 ägde Stockholms blodbad rum här. Den danske kungen Kristian den andre lät avrätta uppemot hundra personer, bland dem biskopar och adelsmän. Titta mot hörnet vid Skomakargatan. Där sitter en kanonkula inmurad i väggen. Sägnen säger att den sköts mot Kristian när Gustav Vasa belägrade staden.","q":"Hur hamnade kanonkulan i husväggen?","o":["Den sköts dit av Gustav Vasa","En möbelhandlare murade in den","Den föll från en vagn"],"r":1},
    {"name":"Storkyrkan","story":"Storkyrkan är Stockholms domkyrka. Enligt traditionen byggdes den första kyrkan här 1264, tack vare gåvor från Birger jarl. Här har kungar krönts sedan 1300-talet, och här firades mässan på svenska för första gången.","q":"Vilket djur slåss Sankt Göran mot?","o":["En björn","Ett lejon","En drake"],"r":2},
    {"name":"Tyska kyrkan","story":"Kyrkan heter egentligen Sankta Gertrud. På medeltiden hade de tyska köpmännen sitt gilleshus på samma plats, och ännu i dag hålls de flesta gudstjänsterna på tyska. Det gamla tornet brann ner i oktober 1878. Det nya är 96 meter högt, och tuppen i toppen är Gamla stans högsta punkt.","q":"Vem är Sankta Gertrud skyddshelgon för?","o":["Resande","Bagare","Smeder"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"Det här är Stockholms smalaste gränd, bara 90 centimeter bred. Mårten Trotzig var en tysk köpman som kom till Sverige 1581 och köpte hus vid gränden. På 1800-talet stängdes den med plank i båda ändar, och den öppnades inte igen förrän 1945.","q":"Hur många trappsteg har gränden?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["Huset jag växte upp i","Inspelat med din egen röst"],["Skolan","Fråga: vilket var mitt bästa ämne?"],["Den första kyssen","En bild från då"]],
    [["Gyllene porten","Lagen delas in"],["Neptunusfontänen","Uppdrag: härma statyn på bild"],["Bryggeriet vid vattnet","Fråga: vem känner brudgummen bäst?"]],
    [["Torget","Tre svar att välja på, 10 poäng"],["Biblioteket","Skriv svaret själv"],["Kaféet","Slutfrågan avgör"]],
    [["Stora eken","Ledtråd: jag har rötter men kan inte gå"],["Hemligt stopp","Visas när de är framme"],["Skatten","Bara du vet var"]],
    [["Gamla kyrkogården","Börja när det har blivit mörkt"],["Huset som står tomt","Berättelsen startar när man är framme"],["Bron","Fråga: vågar ni gå över?"]],
    [["Receptionen","Välkomna med din egen röst"],["Köket","Uppdrag: hitta kaffet"],["Ditt skrivbord","Fråga: vem sitter bredvid?"]],
  ],
  years: [
    "Greta Gustafsson föds den 18 september. Familjen på fem personer bor i ett rum och kök på Söder.",
    "Hon är 14 år och slutar med goda betyg. I dag bär torget bredvid skolan hennes namn.",
    "Hon börjar som biträde på hattavdelningen. Samma år får hon sin första filmroll, i en reklamfilm för varuhuset.",
    "Hon står på scenen här för första gången. I december godkänns hennes nya efternamn: Garbo.",
  ],
};
