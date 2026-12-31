// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"O palácio","map":"Mapa simplificado de Gamla Stan","of":"Parada {a} de {b}","points":"{n} pontos","listen":"Ouvir","stop":"Parar","right":"Certo","wrong":"Errado","next":"Ir para a próxima parada","done":"Pronto! Você fez {n} de {m} pontos.","six":"O passeio completo tem seis paradas.","full":"Fazer o passeio completo no app","empty":"Seu título","speech":"pt-BR","mark":"história."},
  facts: [
    ["O menino de ferro, Estocolmo","O menor monumento público da Suécia tem quinze centímetros. No inverno, alguém costuma tricotar um gorro para ele.","startgamlastan"],
    ["PUB, Estocolmo","Na primavera de 1917, Vladimir Lênin comprou um terno aqui, a caminho da Rússia.","startgarbo"],
    ["Feskekörka, Gotemburgo","Parece uma igreja, mas aqui se vende peixe. O nome, “igreja do peixe”, é uma piada local que pegou.","startgoteborg"],
    ["Mårten Trotzigs gränd, Estocolmo","O beco tem só 90 centímetros de largura. Foi fechado no século 19 e só reabriu em 1945.","startgamlastan"],
    ["Goldwasser, Gdansk","No famoso licor da cidade flutuam pequenas lâminas de ouro de verdade.","startmatgdansk"],
    ["O teatro do palácio, Drottningholm","O teatro anterior pegou fogo no meio de uma apresentação em 1762. A atriz Marie Baptiste correu para o palco e deu o alarme.","startdrottning"],
    ["Skansen Kronan, Gotemburgo","A coroa colocada no telhado em 1899 era tão grande que cabiam catorze pessoas dentro dela.","startgoteborg"],
    ["A fonte de Netuno, Gdansk","A estátua foi fundida em 1615, mas a água só pôde correr em 1633.","startgdansk"],
    ["O Pavilhão Chinês, Drottningholm","Um pavilhão foi construído aqui em segredo, como surpresa para o aniversário da rainha em 1753.","startdrottning"],
    ["Stortorget, Estocolmo","A bala de canhão na parede nunca foi disparada ali. Um comerciante de móveis mandou embuti-la em 1795.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Você está na praça mais antiga de Estocolmo. Em novembro de 1520 aconteceu aqui o Banho de Sangue de Estocolmo. O rei dinamarquês Cristiano Segundo mandou executar quase cem pessoas, entre elas bispos e nobres. Olhe para a esquina da Skomakargatan. Há uma bala de canhão embutida na parede. A lenda diz que ela foi disparada contra Cristiano quando Gustavo Vasa cercava a cidade.","q":"Como a bala de canhão foi parar na parede?","o":["Gustavo Vasa a disparou","Um comerciante de móveis mandou embutir","Ela caiu de uma carroça"],"r":1},
    {"name":"Storkyrkan, a catedral","story":"Storkyrkan é a catedral de Estocolmo. Segundo a tradição, a primeira igreja foi construída aqui em 1264, graças a doações de Birger Jarl. Reis foram coroados aqui desde o século 14, e foi aqui que a missa foi celebrada em sueco pela primeira vez.","q":"Contra qual animal São Jorge luta?","o":["Um urso","Um leão","Um dragão"],"r":2},
    {"name":"Tyska kyrkan, a Igreja Alemã","story":"A igreja se chama na verdade Santa Gertrudes. Na Idade Média, os comerciantes alemães tinham aqui a casa de sua guilda, e até hoje a maioria dos cultos é em alemão. A torre antiga pegou fogo em outubro de 1878. A nova tem 96 metros, e o galo no topo é o ponto mais alto de Gamla Stan.","q":"De quem Santa Gertrudes é padroeira?","o":["Dos viajantes","Dos padeiros","Dos ferreiros"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"Este é o beco mais estreito de Estocolmo, com apenas 90 centímetros de largura. Mårten Trotzig foi um comerciante alemão que chegou à Suécia em 1581 e comprou casas ao lado do beco. No século 19 ele foi fechado com tábuas nas duas pontas, e só foi reaberto em 1945.","q":"Quantos degraus tem o beco?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["A casa onde cresci","Gravado com a sua própria voz"],["A escola","Pergunta: qual era a minha melhor matéria?"],["O primeiro beijo","Uma foto daquela época"]],
    [["O Portão Dourado","Hora de formar as equipes"],["A fonte de Netuno","Missão: imitem a estátua em uma foto"],["A cervejaria à beira da água","Pergunta: quem conhece melhor o noivo?"]],
    [["A praça","Três respostas para escolher, 10 pontos"],["A biblioteca","Escreva você a resposta"],["O café","A última pergunta decide"]],
    [["O grande carvalho","Pista: tenho raízes, mas não ando"],["Parada secreta","Aparece quando eles chegam"],["O tesouro","Só você sabe onde está"]],
    [["O cemitério antigo","Comecem quando escurecer"],["A casa vazia","A história começa na chegada"],["A ponte","Pergunta: vocês têm coragem de atravessar?"]],
    [["A recepção","Dê as boas-vindas com a sua própria voz"],["A cozinha","Missão: encontrar o café"],["Sua mesa","Pergunta: quem senta ao lado?"]],
  ],
  years: [
    "Greta Gustafsson nasce em 18 de setembro. A família de cinco pessoas mora em um quarto com cozinha em Södermalm.",
    "Ela tem 14 anos e termina com boas notas. Hoje a praça ao lado da escola leva o nome dela.",
    "Ela começa como atendente na seção de chapéus. No mesmo ano consegue o primeiro papel, em um filme publicitário da loja.",
    "Ela sobe neste palco pela primeira vez. Em dezembro, seu novo sobrenome é aprovado: Garbo.",
  ],
};
