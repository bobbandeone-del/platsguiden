// Det man behöver ta fram innan man börjar. Visas på upplevelsens sida, innan turen startar och i gruppspelets väntrum.
// Listorna bygger på vad som står i upplevelserna. Skriv bara sådant som verkligen behövs, och avslöja inget av handlingen:
// filen är öppen och listan syns innan man har köpt. Nya texter översätts som vanligt (se Språk i README).

const ITEMS = {
  phone: 'En laddad telefon till var och en',
  paper: 'Papper och penna',
  write: 'Något att skriva på, till exempel papper eller telefonen',
  toast: 'Något att skåla i, med eller utan alkohol',
  partner: 'Numret till den blivande, som får några frågor under spelet',
  craft: 'Folie, snöre och annat småpyssel',
  treasure: 'En skatt, till exempel något gott, som en vuxen gömmer i eller vid en säng',
  floor: 'Fri golvyta att springa och hoppa på',
  table: 'Ett bord som alla får plats runt',
  dark: 'Ett rum som går att göra mörkt',
  candle: 'Ett ljus i en stadig hållare, eller ett batteriljus',
  lamp: 'En liten lampa att tända när ni letar med kameran',
  fire: 'En lägereld, där det är tillåtet att elda',
  water: 'Vatten att släcka elden med',
  sound: 'Hörlurar eller en bra högtalare',
  slow: 'En långsam låt att dansa till',
  passenger: 'En passagerare som sköter telefonen, aldrig föraren',
  bars: 'Välj ut barerna ni ska gå till',
  open: 'Kolla öppettiderna samma dag',
  coin: 'Ett mynt',
  bag: 'Var sin väska, gärna med något att klä ut sig med',
  zloty: 'Upp till 50 zloty till en souvenir',
  tips: 'Lite kontanter till gatumusiker',
  day: 'Tid att gå medan det är ljust',
  shoes: 'Bra skor för en bit i skogen',
  entry: 'Pengar till inträdet',
  bike: 'Cykel, eller biljett till tunnelbanan',
  pack: 'Karta, vatten, mat, varma kläder och ficklampa',
  tent: 'Tält, om ni ska sova över',
  rules: 'Kolla parkens regler och om det är eldningsförbud',
  offline: 'Ladda ner upplevelsen hemma, för mottagningen är dålig',
  home: 'Säg till någon hemma var ni ska och när ni kommer tillbaka',
};
const NEEDS = {
  swnattaget: 'paper', swkuppen: 'paper', swubaten: 'paper', swringen: 'craft toast partner', swpirat: 'treasure floor',
  swseansen: 'table dark candle lamp paper', swlagereld: 'fire water', swljuden: 'sound paper', swdejten: 'paper slow', swbaksatet: 'passenger',
  swpubgolf: 'bars paper coin', swsvensexa: 'paper toast partner', swmohippa: 'paper bag toast partner',
  swgdansksven: 'open paper partner', swkrakowsven: 'open paper zloty', swgdanskol: 'open', swkrakowol: 'open', swpragol: 'open paper', swdublin: 'open paper',
  swedinburgh: 'write', swsthlmmord: 'write', swsalem: 'day', swneworleans: 'day write tips', swadalen: 'shoes', swjamtland: 'open write',
  swtiveden: 'pack tent offline rules home', swbarrunda: 'bars',
  startdietrich: 'bike', startkafka: 'entry', startdrottning: 'open', startpubsthlm: 'open', startmatgbg: 'open', startmatgdansk: 'open',
};
// Förstör överraskningen för barnen: visas bara för den som startar, med en varning.
const SECRET = ['treasure'];

const got = new Set(); // det man har bockat av, så länge appen är öppen
export function tick(key, on) { if (on) got.add(key); else got.delete(key); }

// id: upplevelsens id, även när gruppen spelar en kopia. phones: alla spelar på var sin telefon. guest: inbjuden i ett gruppspel.
function needs(id, { phones = false, guest = false } = {}) {
  const l = (Object.hasOwn(NEEDS, id) ? NEEDS[id].split(' ') : []).filter((k) => !guest || !SECRET.includes(k));
  return phones ? ['phone', ...l] : l;
}
export const hasPrep = (id) => needs(id).length > 0;
export function prepCard(id, opt = {}) {
  id = /^[a-z0-9]{1,40}$/.test(id) ? id : 'x'; // i ett gruppspel kommer den från rummet i nätet
  const l = needs(id, opt);
  if (!l.length) return '';
  return `<div class="card tur-prep"><h2>Förbered innan ni börjar</h2>${l.some((k) => SECRET.includes(k)) ? '<p class="tur-own">Till den vuxna: visa inte listan för barnen.</p>' : ''}
    ${l.map((k) => `<label class="tur-check"><input type="checkbox" data-turbox="prep" value="${id}:${k}" ${got.has(`${id}:${k}`) ? 'checked' : ''}><span>${ITEMS[k]}</span></label>`).join('')}
    <p class="meta">${opt.guest ? 'Hjälps åt medan ni väntar. Spelet börjar när värden trycker på start.' : 'Ta den tid ni behöver. Inget läses upp förrän ni startar.'}</p></div>`;
}
