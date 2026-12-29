// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"Zamek","map":"Uproszczona mapa Gamla Stan","of":"Przystanek {a} z {b}","points":"Punkty: {n}","listen":"Posłuchaj","stop":"Zatrzymaj","right":"Dobrze","wrong":"Źle","next":"Idź do następnego przystanku","done":"Gotowe! Twoje punkty: {n} z {m}.","six":"Cała trasa ma sześć przystanków.","full":"Przejdź całą trasę w aplikacji","empty":"Twój tytuł","speech":"pl-PL","mark":"historię."},
  facts: [
    ["Żelazny Chłopiec, Sztokholm","Najmniejszy pomnik publiczny w Szwecji ma piętnaście centymetrów. Zimą ktoś zwykle robi mu na drutach czapkę.","startgamlastan"],
    ["PUB, Sztokholm","Wiosną 1917 roku Włodzimierz Lenin kupił tu garnitur w drodze do Rosji.","startgarbo"],
    ["Feskekörka, Göteborg","Wygląda jak kościół, ale sprzedaje się tu ryby. Nazwa „rybny kościół” to miejscowy żart, który się przyjął.","startgoteborg"],
    ["Mårten Trotzigs gränd, Sztokholm","Zaułek ma tylko 90 centymetrów szerokości. W XIX wieku go zamknięto, a otwarto ponownie dopiero w 1945 roku.","startgamlastan"],
    ["Goldwasser, Gdańsk","W słynnym likierze z tego miasta pływają małe płatki prawdziwego złota.","startmatgdansk"],
    ["Teatr pałacowy, Drottningholm","Poprzedni teatr zapalił się w 1762 roku w środku przedstawienia. Aktorka Marie Baptiste wybiegła na scenę i wszczęła alarm.","startdrottning"],
    ["Skansen Kronan, Göteborg","Korona, którą umieszczono na dachu w 1899 roku, była tak duża, że mieściło się w niej czternaście osób.","startgoteborg"],
    ["Fontanna Neptuna, Gdańsk","Posąg odlano w 1615 roku, ale woda popłynęła dopiero w 1633.","startgdansk"],
    ["Pawilon Chiński, Drottningholm","W tajemnicy zbudowano tu pawilon, jako niespodziankę na urodziny królowej w 1753 roku.","startdrottning"],
    ["Stortorget, Sztokholm","Kuli armatniej w ścianie nikt tam nie wystrzelił. W 1795 roku kazał ją wmurować handlarz meblami.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Stoisz na najstarszym rynku Sztokholmu. W listopadzie 1520 roku doszło tu do sztokholmskiej krwawej łaźni. Duński król Chrystian Drugi kazał stracić blisko sto osób, wśród nich biskupów i szlachtę. Spójrz w stronę rogu przy Skomakargatan. W ścianie tkwi kula armatnia. Legenda mówi, że wystrzelono ją w Chrystiana, gdy Gustaw Waza oblegał miasto.","q":"Skąd wzięła się kula armatnia w ścianie domu?","o":["Wystrzelił ją Gustaw Waza","Wmurował ją handlarz meblami","Spadła z wozu"],"r":1},
    {"name":"Storkyrkan, katedra","story":"Storkyrkan to katedra w Sztokholmie. Według tradycji pierwszy kościół zbudowano tu w 1264 roku dzięki darom Birgera Jarla. Od XIV wieku koronowano tu królów, i to tutaj po raz pierwszy odprawiono mszę po szwedzku.","q":"Z jakim zwierzęciem walczy Święty Jerzy?","o":["Z niedźwiedziem","Z lwem","Ze smokiem"],"r":2},
    {"name":"Tyska kyrkan, Kościół Niemiecki","story":"Kościół nosi właściwie wezwanie Świętej Gertrudy. W średniowieczu niemieccy kupcy mieli tu swój dom gildii, a do dziś większość nabożeństw odprawia się po niemiecku. Stara wieża spłonęła w październiku 1878 roku. Nowa ma 96 metrów, a kogut na szczycie to najwyższy punkt Gamla Stan.","q":"Czyją patronką jest Święta Gertruda?","o":["Podróżnych","Piekarzy","Kowali"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"To najwęższy zaułek Sztokholmu, ma tylko 90 centymetrów szerokości. Mårten Trotzig był niemieckim kupcem, który przybył do Szwecji w 1581 roku i kupił domy przy zaułku. W XIX wieku zamknięto go deskami z obu stron i otwarto ponownie dopiero w 1945 roku.","q":"Ile stopni ma zaułek?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["Dom mojego dzieciństwa","Nagrane twoim własnym głosem"],["Szkoła","Pytanie: jaki był mój najlepszy przedmiot?"],["Pierwszy pocałunek","Zdjęcie z tamtych lat"]],
    [["Złota Brama","Podział na drużyny"],["Fontanna Neptuna","Zadanie: zróbcie zdjęcie w pozie posągu"],["Browar nad wodą","Pytanie: kto najlepiej zna pana młodego?"]],
    [["Rynek","Trzy odpowiedzi do wyboru, 10 punktów"],["Biblioteka","Wpisz odpowiedź samodzielnie"],["Kawiarnia","Rozstrzyga ostatnie pytanie"]],
    [["Wielki dąb","Wskazówka: mam korzenie, ale nie chodzę"],["Tajny przystanek","Pojawia się po dotarciu na miejsce"],["Skarb","Tylko ty wiesz, gdzie jest"]],
    [["Stary cmentarz","Zacznijcie po zmroku"],["Pusty dom","Historia zaczyna się po dotarciu na miejsce"],["Most","Pytanie: odważycie się przejść?"]],
    [["Recepcja","Powitanie twoim własnym głosem"],["Kuchnia","Zadanie: znajdź kawę"],["Twoje biurko","Pytanie: kto siedzi obok?"]],
  ],
  years: [
    "18 września rodzi się Greta Gustafsson. Pięcioosobowa rodzina mieszka w jednym pokoju z kuchnią na Södermalmie.",
    "Ma 14 lat i kończy szkołę z dobrymi ocenami. Dziś plac obok szkoły nosi jej imię.",
    "Zaczyna jako ekspedientka w dziale kapeluszy. W tym samym roku dostaje pierwszą rolę, w filmie reklamowym domu towarowego.",
    "Po raz pierwszy staje na tej scenie. W grudniu zatwierdzono jej nowe nazwisko: Garbo.",
  ],
};
