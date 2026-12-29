// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"Das Schloss","map":"Vereinfachte Karte von Gamla Stan","of":"Stopp {a} von {b}","points":"{n} Punkte","listen":"Anhören","stop":"Stoppen","right":"Richtig","wrong":"Falsch","next":"Weiter zum nächsten Stopp","done":"Geschafft! Du hast {n} von {m} Punkten.","six":"Die ganze Tour hat sechs Stopps.","full":"Die ganze Tour in der App machen","empty":"Dein Titel","speech":"de-DE","mark":"Geschichte."},
  facts: [
    ["Der Eisenjunge, Stockholm","Schwedens kleinstes öffentliches Denkmal ist fünfzehn Zentimeter hoch. Im Winter strickt ihm meistens jemand eine Mütze.","startgamlastan"],
    ["PUB, Stockholm","Im Frühjahr 1917 kaufte Wladimir Lenin hier einen Anzug, auf dem Heimweg nach Russland.","startgarbo"],
    ["Feskekörka, Göteborg","Sie sieht aus wie eine Kirche, aber hier wird Fisch verkauft. Der Name „Fischkirche“ ist ein Göteborger Scherz, der geblieben ist.","startgoteborg"],
    ["Mårten Trotzigs gränd, Stockholm","Die Gasse ist nur 90 Zentimeter breit. Im 19. Jahrhundert wurde sie verschlossen und erst 1945 wieder geöffnet.","startgamlastan"],
    ["Goldwasser, Danzig","Im berühmten Likör der Stadt schwimmen kleine Flocken aus echtem Gold.","startmatgdansk"],
    ["Das Schlosstheater, Drottningholm","Das frühere Theater geriet 1762 mitten in einer Vorstellung in Brand. Die Schauspielerin Marie Baptiste stürzte auf die Bühne und schlug Alarm.","startdrottning"],
    ["Skansen Kronan, Göteborg","Die Krone, die 1899 aufs Dach kam, war so groß, dass vierzehn Personen hineinpassten.","startgoteborg"],
    ["Der Neptunbrunnen, Danzig","Die Statue wurde 1615 gegossen, aber das Wasser floss erst 1633.","startgdansk"],
    ["Das Chinesische Schloss, Drottningholm","Hier entstand heimlich ein Pavillon, als Überraschung zum Geburtstag der Königin 1753.","startdrottning"],
    ["Stortorget, Stockholm","Die Kanonenkugel in der Hauswand wurde nie dorthin geschossen. Ein Möbelhändler ließ sie 1795 einmauern.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Du stehst auf dem ältesten Platz Stockholms. Im November 1520 fand hier das Stockholmer Blutbad statt. Der dänische König Christian der Zweite ließ fast hundert Menschen hinrichten, darunter Bischöfe und Adlige. Schau zur Ecke an der Skomakargatan. Dort steckt eine Kanonenkugel in der Wand. Die Sage erzählt, sie sei auf Christian abgefeuert worden, als Gustav Wasa die Stadt belagerte.","q":"Wie kam die Kanonenkugel in die Hauswand?","o":["Gustav Wasa hat sie dorthin geschossen","Ein Möbelhändler ließ sie einmauern","Sie fiel von einem Wagen"],"r":1},
    {"name":"Storkyrkan, der Dom","story":"Die Storkyrkan ist der Dom von Stockholm. Der Überlieferung nach wurde die erste Kirche hier 1264 gebaut, dank Spenden von Birger Jarl. Seit dem 14. Jahrhundert wurden hier Könige gekrönt, und hier wurde zum ersten Mal die Messe auf Schwedisch gefeiert.","q":"Gegen welches Tier kämpft Sankt Georg?","o":["Einen Bären","Einen Löwen","Einen Drachen"],"r":2},
    {"name":"Tyska kyrkan, die Deutsche Kirche","story":"Die Kirche heißt eigentlich Sankt Gertrud. Im Mittelalter hatten die deutschen Kaufleute hier ihr Gildehaus, und bis heute werden die meisten Gottesdienste auf Deutsch gehalten. Der alte Turm brannte im Oktober 1878 ab. Der neue ist 96 Meter hoch, und der Hahn auf der Spitze ist der höchste Punkt von Gamla Stan.","q":"Wessen Schutzheilige ist Sankt Gertrud?","o":["Der Reisenden","Der Bäcker","Der Schmiede"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"Das ist die engste Gasse Stockholms, nur 90 Zentimeter breit. Mårten Trotzig war ein deutscher Kaufmann, der 1581 nach Schweden kam und Häuser an der Gasse kaufte. Im 19. Jahrhundert wurde sie an beiden Enden mit Brettern verschlossen und erst 1945 wieder geöffnet.","q":"Wie viele Stufen hat die Gasse?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["Das Haus meiner Kindheit","Mit deiner eigenen Stimme aufgenommen"],["Die Schule","Frage: Was war mein bestes Fach?"],["Der erste Kuss","Ein Bild von damals"]],
    [["Das Goldene Tor","Die Teams werden eingeteilt"],["Der Neptunbrunnen","Aufgabe: Macht die Statue auf einem Foto nach"],["Die Brauerei am Wasser","Frage: Wer kennt den Bräutigam am besten?"]],
    [["Der Marktplatz","Drei Antworten zur Wahl, 10 Punkte"],["Die Bibliothek","Die Antwort selbst eintippen"],["Das Café","Die letzte Frage entscheidet"]],
    [["Die große Eiche","Hinweis: Ich habe Wurzeln, kann aber nicht laufen"],["Geheimer Stopp","Erscheint, wenn sie da sind"],["Der Schatz","Nur du weißt, wo er liegt"]],
    [["Der alte Friedhof","Fangt an, wenn es dunkel wird"],["Das leere Haus","Die Geschichte startet bei der Ankunft"],["Die Brücke","Frage: Traut ihr euch hinüber?"]],
    [["Der Empfang","Begrüße alle mit deiner eigenen Stimme"],["Die Küche","Aufgabe: Finde den Kaffee"],["Dein Schreibtisch","Frage: Wer sitzt neben dir?"]],
  ],
  years: [
    "Greta Gustafsson wird am 18. September geboren. Die fünfköpfige Familie wohnt in einem Zimmer mit Küche auf Södermalm.",
    "Sie ist 14 und geht mit guten Noten ab. Heute trägt der Platz neben der Schule ihren Namen.",
    "Sie fängt als Verkäuferin in der Hutabteilung an. Im selben Jahr bekommt sie ihre erste Filmrolle, in einem Werbefilm für das Kaufhaus.",
    "Sie steht hier zum ersten Mal auf der Bühne. Im Dezember wird ihr neuer Nachname genehmigt: Garbo.",
  ],
};
