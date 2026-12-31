// Startsidans texter som bara behövs där. Stoppen är förkortade ur turen startgamlastan.
export default {
  ui: {"castle":"Le palais","map":"Carte simplifiée de Gamla Stan","of":"Étape {a} sur {b}","points":"{n} points","listen":"Écouter","stop":"Arrêter","right":"Exact","wrong":"Faux","next":"Aller à l’étape suivante","done":"Terminé ! Vous avez {n} points sur {m}.","six":"Le parcours complet compte six étapes.","full":"Faire tout le parcours dans l’appli","empty":"Votre titre","speech":"fr-FR","mark":"histoire."},
  facts: [
    ["Le garçon de fer, Stockholm","Le plus petit monument public de Suède mesure quinze centimètres. En hiver, quelqu’un lui tricote souvent un bonnet.","startgamlastan"],
    ["PUB, Stockholm","Au printemps 1917, Vladimir Lénine a acheté un costume ici, en rentrant en Russie.","startgarbo"],
    ["Feskekörka, Göteborg","On dirait une église, mais on y vend du poisson. Son nom, « l’église aux poissons », est une plaisanterie locale qui est restée.","startgoteborg"],
    ["Mårten Trotzigs gränd, Stockholm","La ruelle ne fait que 90 centimètres de large. Fermée au dix-neuvième siècle, elle n’a rouvert qu’en 1945.","startgamlastan"],
    ["Goldwasser, Gdansk","De minuscules paillettes d’or véritable flottent dans la célèbre liqueur de la ville.","startmatgdansk"],
    ["Le théâtre du palais, Drottningholm","L’ancien théâtre a pris feu en pleine représentation en 1762. L’actrice Marie Baptiste s’est précipitée sur scène pour donner l’alerte.","startdrottning"],
    ["Skansen Kronan, Göteborg","La couronne posée sur le toit en 1899 était si grande que quatorze personnes y tenaient.","startgoteborg"],
    ["La fontaine de Neptune, Gdansk","La statue a été coulée en 1615, mais l’eau n’a pu couler qu’en 1633.","startgdansk"],
    ["Le Pavillon chinois, Drottningholm","Un pavillon a été construit ici en secret, comme surprise pour l’anniversaire de la reine en 1753.","startdrottning"],
    ["Stortorget, Stockholm","Le boulet de canon dans le mur n’y a jamais été tiré. Un marchand de meubles l’a fait sceller en 1795.","startgamlastan"],
  ],
  stops: [
    {"name":"Stortorget","story":"Vous êtes sur la plus ancienne place de Stockholm. En novembre 1520, le Bain de sang de Stockholm a eu lieu ici. Le roi danois Christian Deux a fait exécuter près de cent personnes, dont des évêques et des nobles. Regardez vers l'angle de Skomakargatan. Un boulet de canon est encastré dans le mur. La légende dit qu'il a été tiré sur Christian quand Gustav Vasa assiégeait la ville.","q":"Comment le boulet de canon est-il arrivé dans le mur ?","o":["Gustav Vasa l'a tiré","Un marchand de meubles l'a fait sceller","Il est tombé d'une charrette"],"r":1},
    {"name":"Storkyrkan, la cathédrale","story":"Storkyrkan est la cathédrale de Stockholm. Selon la tradition, la première église a été bâtie ici en 1264, grâce aux dons de Birger Jarl. Des rois y ont été couronnés depuis le quatorzième siècle, et c'est ici que la messe a été célébrée en suédois pour la première fois.","q":"Quel animal saint Georges combat-il ?","o":["Un ours","Un lion","Un dragon"],"r":2},
    {"name":"Tyska kyrkan, l'Église allemande","story":"L’église s’appelle en fait Sainte-Gertrude. Au Moyen Âge, les marchands allemands avaient ici la maison de leur guilde, et aujourd'hui encore, la plupart des offices sont célébrés en allemand. L'ancien clocher a brûlé en octobre 1878. Le nouveau mesure 96 mètres, et le coq au sommet est le point le plus haut de Gamla Stan.","q":"De qui sainte Gertrude est-elle la patronne ?","o":["Des voyageurs","Des boulangers","Des forgerons"],"r":0},
    {"name":"Mårten Trotzigs gränd","story":"Voici la ruelle la plus étroite de Stockholm, large de seulement 90 centimètres. Mårten Trotzig était un marchand allemand arrivé en Suède en 1581, qui a acheté des maisons au bord de la ruelle. Au dix-neuvième siècle, elle a été fermée par des planches aux deux bouts, et elle n'a rouvert qu'en 1945.","q":"Combien de marches compte la ruelle ?","o":["16","36","56"],"r":1},
  ],
  ideas: [
    [["La maison de mon enfance","Enregistré avec votre propre voix"],["L’école","Question : quelle était ma meilleure matière ?"],["Le premier baiser","Une photo de l’époque"]],
    [["La Porte dorée","On forme les équipes"],["La fontaine de Neptune","Mission : imitez la statue en photo"],["La brasserie au bord de l’eau","Question : qui connaît le mieux le futur marié ?"]],
    [["La place","Trois réponses au choix, 10 points"],["La bibliothèque","Écrivez la réponse vous-même"],["Le café","La dernière question décide de tout"]],
    [["Le grand chêne","Indice : j’ai des racines mais je ne marche pas"],["Étape secrète","Visible une fois sur place"],["Le trésor","Vous seul savez où"]],
    [["Le vieux cimetière","Commencez à la nuit tombée"],["La maison vide","L’histoire démarre à l’arrivée"],["Le pont","Question : oserez-vous traverser ?"]],
    [["L’accueil","Un mot de bienvenue avec votre propre voix"],["La cuisine","Mission : trouver le café"],["Votre bureau","Question : qui est assis à côté ?"]],
  ],
  years: [
    "Greta Gustafsson naît le 18 septembre. La famille de cinq personnes vit dans une pièce avec cuisine à Södermalm.",
    "Elle a 14 ans et termine avec de bonnes notes. Aujourd’hui, la place à côté de l’école porte son nom.",
    "Elle débute comme vendeuse au rayon des chapeaux. La même année, elle obtient son premier rôle, dans un film publicitaire pour le magasin.",
    "Elle monte sur cette scène pour la première fois. En décembre, son nouveau nom est accepté : Garbo.",
  ],
};
