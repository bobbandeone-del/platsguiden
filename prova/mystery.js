import { applyMord } from './innehall/mord.js?v=1';

// Ett färdigt detektivspel som läggs ut runt spelaren. Det går att spela direkt och är samtidigt en mall att bygga om.
// Personerna är påhittade. Stegen är [namn, berättelse, föremål [sort, text], utmaning].
const SV = {
  title: 'Mordet på antikhandlaren',
  desc: 'Viktor Grahn hittas död en kväll. Tre personer hade skäl att vilja bli av med honom. Leta efter ledtrådar med kameran, läs lapparna och avgör vem som gjorde det. Passar från 12 år. Tar ungefär en halvtimme.',
  steps: [
    ['Fyndplatsen', 'Klockan är strax efter nio en mörk kväll. En hundägare har just ringt polisen. På marken framför dig ligger antikhandlaren Viktor Grahn. Teknikerna har lagt ett lakan över honom och gått för att hämta kaffe.\n\nDu har fem minuter på dig. Ta upp telefonen och undersök platsen.',
      [['body', 'Viktor Grahn, 61 år, antikhandlare. Hans armbandsur gick sönder i fallet och har stannat på 21.10.'], ['steps', 'Skoavtryck i storlek 45. Det vänstra är djupare än det högra, som om personen haltar.']],
      { type: 'quiz', q: 'När dog Viktor?', hint: 'Titta på hans armbandsur.', options: ['Klockan 20.10', 'Klockan 21.10', 'Klockan 22.10', ''], correct: 1 }],
    ['Vittnet', 'Någon såg vad som hände, men vågar inte prata med polisen. I stället har vittnet lämnat något här åt dig. Och mördaren verkar ha tappat något på flykten.',
      [['note', 'Någon i lång rock gick härifrån strax efter nio. Personen haltade. Fråga inte vem jag är.'], ['key', 'En nyckel med en lapp: Grahn & Falk Antik, lagret.']],
      { type: 'text', q: 'Vad heter Viktors kompanjon i efternamn?', hint: 'Det står på nyckeln.', answer: 'Falk' }],
    ['Mordvapnet', 'En joggare har sett något blänka i gräset. Teknikerna är inte här än, så rör ingenting. Leta noga, det kan finnas mer än ett bevis.',
      [['knife', 'En brevkniv från antikaffären. Den brukar ligga framme på disken, så alla som besöker affären kan ha tagit den.'], ['bottle', 'I flaskan ligger ett brev: Viktor, du har sålt mina kopior som äkta. Kommer det ut förlorar jag allt. Vi måste prata. I kväll.']],
      null],
    ['Avgörandet', 'Kommissarien har samlat de tre misstänkta.\n\nVera Lind är Viktors systerdotter och ärver allt. Hon har storlek 38 i skor.\n\nKonrad Falk är Viktors kompanjon och målar tavlor på fritiden. Han har storlek 45 och går med käpp sedan ett fall i vintras.\n\nInes Moreau är skådespelare och var skyldig Viktor pengar. Hon har storlek 45, men stod på scenen framför tvåhundra personer fram till klockan tio.\n\nLeta efter det sista beviset och peka sedan ut mördaren.',
      [['chest', 'Här låg den äkta tavlan gömd. På baksidan står: Viktor lurade oss båda. Kopian är min. K.F.']],
      { type: 'quiz', q: 'Vem mördade Viktor Grahn?', hint: 'Vem har storlek 45, haltar och saknar alibi?', options: ['Vera Lind', 'Konrad Falk', 'Ines Moreau', ''], correct: 1 }],
  ],
};
const EN = {
  title: 'The Antique Dealer Murder',
  desc: 'Viktor Grahn is found dead one evening. Three people had reason to want him gone. Search for clues with the camera, read the notes and decide who did it. For ages 12 and up. Takes about half an hour.',
  steps: [
    ['The scene', 'It is just after nine on a dark evening. A dog walker has called the police. On the ground in front of you lies the antique dealer Viktor Grahn. The technicians have covered him with a sheet and gone to get coffee.\n\nYou have five minutes. Raise your phone and examine the scene.',
      [['body', 'Viktor Grahn, 61, antique dealer. His wristwatch broke in the fall and stopped at 9:10 pm.'], ['steps', 'Shoe prints, European size 45. The left one is deeper than the right, as if the person limps.']],
      { type: 'quiz', q: 'When did Viktor die?', hint: 'Look at his wristwatch.', options: ['8:10 pm', '9:10 pm', '10:10 pm', ''], correct: 1 }],
    ['The witness', 'Someone saw what happened but is afraid to talk to the police. Instead the witness has left something here for you. And the murderer seems to have dropped something while running away.',
      [['note', 'Someone in a long coat left here just after nine. The person was limping. Do not ask who I am.'], ['key', 'A key with a tag: Grahn & Falk Antiques, storeroom.']],
      { type: 'text', q: 'What is the last name of Viktor\'s business partner?', hint: 'It is on the key.', answer: 'Falk' }],
    ['The weapon', 'A jogger has seen something glinting in the grass. The technicians are not here yet, so do not touch anything. Search carefully, there may be more than one piece of evidence.',
      [['knife', 'A letter opener from the antique shop. It usually lies on the counter, so anyone visiting the shop could have taken it.'], ['bottle', 'There is a letter in the bottle: Viktor, you sold my copies as originals. If it gets out I lose everything. We must talk. Tonight.']],
      null],
    ['The verdict', 'The inspector has gathered the three suspects.\n\nVera Lind is Viktor\'s niece and inherits everything. She wears size 38 shoes.\n\nKonrad Falk is Viktor\'s partner and paints in his spare time. He wears size 45 and has walked with a cane since a fall last winter.\n\nInes Moreau is an actor who owed Viktor money. She wears size 45, but was on stage in front of two hundred people until ten.\n\nFind the last piece of evidence, then name the murderer.',
      [['chest', 'The real painting was hidden here. On the back it says: Viktor fooled us both. The copy is mine. K.F.']],
      { type: 'quiz', q: 'Who murdered Viktor Grahn?', hint: 'Who wears size 45, limps and has no alibi?', options: ['Vera Lind', 'Konrad Falk', 'Ines Moreau', ''], correct: 1 }],
  ],
};

// Var stoppen hamnar: meter norrut och österut från spelaren. En runda på ungefär 400 meter.
const SPOTS = [[65, 25], [35, 120], [-60, 105], [-65, 5]];
// lat/lon null = stoppen får placeras på kartan för hand
// pack: spelets texter på ett annat språk (innehall/mord.js). Utan pack blir det svenska eller engelska.
export function mystery(lang, lat, lon, newId, pack = null) {
  const src = applyMord(lang === 'sv' ? SV : EN, pack);
  return { title: src.title, desc: src.desc, lang: pack || lang === 'sv' ? lang : 'en', types: ['spel', 'kul'],
    steps: src.steps.map(([name, story, items, ch], i) => ({
      id: newId(6), name, story, img: false, aud: false,
      lat: lat == null ? null : Math.round((lat + SPOTS[i][0] / 111320) * 1e6) / 1e6,
      lon: lat == null ? null : Math.round((lon + SPOTS[i][1] / (111320 * Math.max(0.05, Math.cos(lat * Math.PI / 180)))) * 1e6) / 1e6,
      ar: { cam: true, items: items.map(([k, text]) => ({ k, text, dir: null, dist: null })) },
      ch: ch && { pts: ch.type === 'quiz' && i === 3 ? 50 : 10, ...ch },
    })) };
}
