// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"The palace","map":"Simplified map of Gamla Stan","of":"Stop {a} of {b}","points":"{n} points","listen":"Listen","stop":"Stop","right":"Correct","wrong":"Wrong","next":"Go to the next stop","done":"Done! You got {n} of {m} points.","six":"The full tour has six stops.","full":"Take the full tour in the app","empty":"Your title","speech":"en-GB","mark":"story."},
  facts: [
    ["The Iron Boy, Stockholm","Sweden's smallest public monument is fifteen centimetres tall. In winter, someone usually knits him a hat.","startgamlastan"],
    ["PUB, Stockholm","In the spring of 1917, Vladimir Lenin bought a suit here on his way home to Russia.","startgarbo"],
    ["Feskekörka, Gothenburg","It looks like a church, but it sells fish. The name, \"the fish church\", is a local joke that stuck.","startgoteborg"],
    ["Mårten Trotzigs gränd, Stockholm","The alley is only 90 centimetres wide. It was closed off in the 19th century and did not open again until 1945.","startgamlastan"],
    ["Goldwasser, Gdansk","Tiny flakes of real gold float in the city's famous liqueur.","startmatgdansk"],
    ["The palace theatre, Drottningholm","The previous theatre caught fire in the middle of a performance in 1762. The actress Marie Baptiste rushed on stage and raised the alarm.","startdrottning"],
    ["Skansen Kronan, Gothenburg","The crown put on the roof in 1899 was so big that fourteen people could fit inside it.","startgoteborg"],
    ["Neptune's Fountain, Gdansk","The statue was cast in 1615, but the water could not flow until 1633.","startgdansk"],
    ["The Chinese Pavilion, Drottningholm","A pavilion was built here in secret, as a surprise for the queen's birthday in 1753.","startdrottning"],
    ["Stortorget, Stockholm","The cannonball in the wall was never fired there. A furniture dealer had it built in, in 1795.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"You are standing in Stockholm's oldest square. In November 1520 the Stockholm Bloodbath took place here. The Danish king Christian the Second had close to a hundred people executed, among them bishops and noblemen. Look towards the corner by Skomakargatan. There is a cannonball set in the wall. Legend says it was fired at Christian when Gustav Vasa besieged the city.","q":"How did the cannonball end up in the wall?","o":["Gustav Vasa fired it there","A furniture dealer had it built in","It fell off a cart"],"r":1},
    {"name":"Storkyrkan, the cathedral","story":"Storkyrkan is Stockholm's cathedral. According to tradition the first church here was built in 1264, thanks to gifts from Birger Jarl. Kings have been crowned here since the 14th century, and this is where mass was celebrated in Swedish for the first time.","q":"Which animal is Saint George fighting?","o":["A bear","A lion","A dragon"],"r":2},
    {"name":"Tyska kyrkan, the German Church","story":"The church is really called Saint Gertrude's. In the Middle Ages the German merchants had their guild house on this spot, and to this day most of the services are held in German. The old tower burned down in October 1878. The new one is 96 metres high, and the rooster at the top is the highest point in Gamla Stan.","q":"Who is Saint Gertrude the patron saint of?","o":["Travellers","Bakers","Blacksmiths"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"This is the narrowest alley in Stockholm, only 90 centimetres wide. Mårten Trotzig was a German merchant who came to Sweden in 1581 and bought houses by the alley. In the 19th century it was closed off with boards at both ends, and it was not opened again until 1945.","q":"How many steps does the alley have?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["The house I grew up in","Recorded in your own voice"],["My school","Question: what was my best subject?"],["The first kiss","A picture from back then"]],
    [["The Golden Gate","Time to pick teams"],["Neptune's Fountain","Mission: copy the statue in a photo"],["The brewery by the water","Question: who knows the groom best?"]],
    [["The square","Three answers to choose from, 10 points"],["The library","Type the answer yourself"],["The café","The final question decides it"]],
    [["The big oak","Clue: I have roots but cannot walk"],["Secret stop","Shown when they get there"],["The treasure","Only you know where"]],
    [["The old churchyard","Start when it gets dark"],["The empty house","The story starts when you arrive"],["The bridge","Question: do you dare to cross?"]],
    [["Reception","Welcome them in your own voice"],["The kitchen","Mission: find the coffee"],["Your desk","Question: who sits next to you?"]],
  ],
  years: [
    "Greta Gustafsson is born on 18 September. The family of five lives in one room and a kitchen on Södermalm.",
    "She is 14 and leaves school with good marks. Today the square next to the school bears her name.",
    "She starts as an assistant in the hat department. The same year she gets her first film role, in an advert for the store.",
    "She steps on stage here for the first time. In December her new surname is approved: Garbo.",
  ],
};
