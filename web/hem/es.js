// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"El palacio","map":"Mapa simplificado de Gamla Stan","of":"Parada {a} de {b}","points":"{n} puntos","listen":"Escuchar","stop":"Parar","right":"Correcto","wrong":"Incorrecto","next":"Ir a la siguiente parada","done":"¡Listo! Has conseguido {n} de {m} puntos.","six":"La ruta completa tiene seis paradas.","full":"Hacer la ruta completa en la app","empty":"Tu título","speech":"es-ES","mark":"historia."},
  facts: [
    ["El niño de hierro, Estocolmo","El monumento público más pequeño de Suecia mide quince centímetros. En invierno, alguien suele tejerle un gorro.","startgamlastan"],
    ["PUB, Estocolmo","En la primavera de 1917, Vladímir Lenin compró aquí un traje de camino a Rusia.","startgarbo"],
    ["Feskekörka, Gotemburgo","Parece una iglesia, pero aquí se vende pescado. El nombre, «la iglesia del pescado», es una broma local que se quedó.","startgoteborg"],
    ["Mårten Trotzigs gränd, Estocolmo","La callejuela mide solo 90 centímetros de ancho. La cerraron en el siglo XIX y no se volvió a abrir hasta 1945.","startgamlastan"],
    ["Goldwasser, Gdansk","En el famoso licor de la ciudad flotan pequeñas láminas de oro de verdad.","startmatgdansk"],
    ["El teatro del palacio, Drottningholm","El teatro anterior se incendió en plena función en 1762. La actriz Marie Baptiste salió corriendo al escenario y dio la alarma.","startdrottning"],
    ["Skansen Kronan, Gotemburgo","La corona que se puso en el tejado en 1899 era tan grande que dentro cabían catorce personas.","startgoteborg"],
    ["La fuente de Neptuno, Gdansk","La estatua se fundió en 1615, pero el agua no pudo correr hasta 1633.","startgdansk"],
    ["El Pabellón Chino, Drottningholm","Aquí se construyó en secreto un pabellón, como sorpresa para el cumpleaños de la reina en 1753.","startdrottning"],
    ["Stortorget, Estocolmo","La bala de cañón de la pared nunca se disparó. Un comerciante de muebles la hizo colocar en 1795.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Estás en la plaza más antigua de Estocolmo. En noviembre de 1520 tuvo lugar aquí el Baño de Sangre de Estocolmo. El rey danés Cristián Segundo mandó ejecutar a casi cien personas, entre ellas obispos y nobles. Mira hacia la esquina de Skomakargatan. En la pared hay una bala de cañón incrustada. La leyenda dice que la dispararon contra Cristián cuando Gustavo Vasa sitiaba la ciudad.","q":"¿Cómo llegó la bala de cañón a la pared?","o":["La disparó Gustavo Vasa","La hizo colocar un comerciante de muebles","Se cayó de un carro"],"r":1},
    {"name":"Storkyrkan, la catedral","story":"Storkyrkan es la catedral de Estocolmo. Según la tradición, la primera iglesia se construyó aquí en 1264, gracias a las donaciones de Birger Jarl. Aquí se han coronado reyes desde el siglo XIV, y aquí se celebró la misa en sueco por primera vez.","q":"¿Contra qué animal lucha san Jorge?","o":["Un oso","Un león","Un dragón"],"r":2},
    {"name":"Tyska kyrkan, la Iglesia Alemana","story":"La iglesia se llama en realidad Santa Gertrudis. En la Edad Media los comerciantes alemanes tenían aquí la casa de su gremio, y todavía hoy la mayoría de los oficios se celebran en alemán. La torre antigua se quemó en octubre de 1878. La nueva mide 96 metros, y el gallo de la punta es el punto más alto de Gamla Stan.","q":"¿De quiénes es patrona santa Gertrudis?","o":["De los viajeros","De los panaderos","De los herreros"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"Esta es la callejuela más estrecha de Estocolmo, de solo 90 centímetros de ancho. Mårten Trotzig era un comerciante alemán que llegó a Suecia en 1581 y compró casas junto a la callejuela. En el siglo XIX la cerraron con tablas por los dos lados, y no se volvió a abrir hasta 1945.","q":"¿Cuántos escalones tiene la callejuela?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["La casa donde crecí","Grabado con tu propia voz"],["El colegio","Pregunta: ¿cuál era mi mejor asignatura?"],["El primer beso","Una foto de entonces"]],
    [["La Puerta Dorada","Se forman los equipos"],["La fuente de Neptuno","Misión: imitad la estatua en una foto"],["La cervecería junto al agua","Pregunta: ¿quién conoce mejor al novio?"]],
    [["La plaza","Tres respuestas para elegir, 10 puntos"],["La biblioteca","Escribe tú la respuesta"],["La cafetería","La última pregunta decide"]],
    [["El gran roble","Pista: tengo raíces pero no puedo andar"],["Parada secreta","Aparece cuando llegan"],["El tesoro","Solo tú sabes dónde está"]],
    [["El cementerio antiguo","Empezad cuando oscurezca"],["La casa vacía","La historia empieza al llegar"],["El puente","Pregunta: ¿os atrevéis a cruzar?"]],
    [["La recepción","Da la bienvenida con tu propia voz"],["La cocina","Misión: encuentra el café"],["Tu mesa","Pregunta: ¿quién se sienta al lado?"]],
  ],
  years: [
    "Greta Gustafsson nace el 18 de septiembre. La familia, de cinco personas, vive en una habitación con cocina en Södermalm.",
    "Tiene 14 años y termina con buenas notas. Hoy la plaza junto a la escuela lleva su nombre.",
    "Empieza como dependienta en la sección de sombreros. Ese mismo año consigue su primer papel, en una película publicitaria de los almacenes.",
    "Sube a este escenario por primera vez. En diciembre se aprueba su nuevo apellido: Garbo.",
  ],
};
