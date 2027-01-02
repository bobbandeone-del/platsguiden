// Saker att göra i Utflykt utöver sevärdheter: action, äventyr, sport, spel, djur, bad, scen, loppis och trädgårdar.
// Teman och vilka ställen som hör dit i OpenStreetMap. Används av app.js. Priserna ligger i cost.js, vädret i weather.js.
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const JUMP = svg('<circle cx="12" cy="4" r="2"/><path d="M12 7.500v5M12 8.500L7 5.500M12 8.500l5-3M12 12.500l-4 3M12 12.500l4 3M4 20c5-2.500 11-2.500 16 0"/>');
const ROPE = svg('<path d="M3 6l18 5M12 8.500v3"/><circle cx="12" cy="13.200" r="1.700"/><path d="M12 15l-2.500 5M12 15l2.500 5M4 3v18M20 8v13"/>');
const BALL = svg('<circle cx="12" cy="12" r="9"/><path d="M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3.200M16 11l4.600-1.600M14.500 15.500l2.800 4M9.500 15.500l-2.800 4M8 11L3.400 9.400"/>');
const PAD = svg('<path d="M7.500 7h9a5 5 0 0 1 4.900 4l.9 4.500a2.500 2.500 0 0 1-4.500 1.800L15.500 15h-7l-2.300 2.300a2.500 2.500 0 0 1-4.500-1.800L2.600 11a5 5 0 0 1 4.900-4zM8 9.500v3M6.500 11h3M15 11.800v.1M17.300 10v.1"/>');

// osm = söks på kartan, q = söks hos Google när kartan vet för lite (bara med egen nyckel).
export const FUN_THEMES = {
  action: { svg: JUMP, label: 'Action och lek', title: 'action och lek', fun: true, q: 'trampolinpark laser tag gokart',
    osm: ['[leisure~"^(trampoline_park|indoor_play|escape_game)$"]', '[sport~"laser_tag|paintball|karting|climbing_adventure"]', '[leisure][name~"laser ?(dome|game|tag)|jump ?yard|go-?kart|höghöjd|klätterpark",i]'] },
  aventyr: { svg: ROPE, label: 'Äventyr', title: 'äventyr', fun: true, q: 'höghöjdsbana klätterpark zipline',
    osm: ['[sport~"climbing"][leisure]', '[sport=climbing_adventure]', '[aerialway=zip_line]', '[name~"höghöjd|klätterpark|zip ?line|adventure park",i][~"^(leisure|tourism|sport|attraction)$"~"."]', '[amenity=boat_rental]', '[leisure=horse_riding]', '[sport~"paintball"]'] },
  sport: { svg: BALL, label: 'Sport', title: 'sport', fun: true, q: 'bowling padel klättring minigolf',
    osm: ['[leisure~"^(bowling_alley|ice_rink|miniature_golf)$"]', '[leisure=sports_centre][sport~"climbing|swimming|padel|badminton|table_tennis|squash"]', '[leisure=pitch][sport~"skateboard"]', '[landuse=winter_sports]'] },
  spel: { svg: PAD, label: 'Spel och LAN', title: 'spel och LAN', fun: true, q: 'gaming center arkadspel',
    osm: ['[leisure~"^(amusement_arcade|escape_game|bowling_alley)$"]', '[amenity=internet_cafe]', '[sport~"laser_tag|esports"]', '[board_games=yes]', '[name~"e-?sport|gaming|lan-?center",i][~"^(leisure|amenity|club)$"~"."]'] },
  djur: { ic: 'paw', label: 'Djur', title: 'djur', fun: true, q: 'djurpark 4H-gård',
    osm: ['[tourism~"^(zoo|aquarium)$"]', '[leisure~"^(horse_riding|bird_hide)$"]', '[name~"4H",i][~"^(tourism|leisure|amenity|landuse|place)$"~"."]'] },
  bad: { ic: 'swim', label: 'Bad och spa', title: 'bad och spa', fun: true, q: 'simhall äventyrsbad',
    osm: ['[leisure=sports_centre][sport~"swimming"]', '[leisure=sports_centre][name~"simhall|badhus",i]', '[leisure~"^(water_park|sauna|bathing_place)$"]', '[amenity~"^(spa|public_bath)$"]'] },
  scen: { ic: 'mask', label: 'Bio och teater', title: 'bio och teater', fun: true, q: 'biograf teater', osm: ['[amenity~"^(cinema|theatre)$"]'] },
  loppis: { ic: 'bag', label: 'Loppis och antikt', title: 'loppis och antikt', fun: true, q: 'loppis antikaffär', osm: ['[shop~"^(second_hand|antiques|charity)$"]'] },
  tradgard: { ic: 'tree', label: 'Trädgårdar', title: 'trädgårdar', fun: true, q: 'botanisk trädgård', osm: ['[leisure=garden][access!=private]'] },
};
// Ord i fri text, t.ex. "laserdome med barn". Svenska, engelska och tyska.
export const FUN_WORDS = [
  ['aventyr', /äventyr|höghöjd|klätt|zip ?line|linbana|kajak|paddla|kanot|\brida\b|ridning|adventure|climbing|kayak|abenteuer|kletter/],
  ['action', /trampolin|jump ?yard|laser|go-?kart|lekland|paintball|escape|action/],
  ['spel', /\blan\b|gaming|arkad|spelhall|brädspel|e-?sport|arcade|spielhalle/],
  ['sport', /\bsport(?!museum)|padel|bowl|skridsko|minigolf|badminton|skateboard|skidor|slalom/],
  ['bad', /simhall|badhus|äventyrsbad|\bspa\b|swimming|hallenbad/], ['djur', /\bdjur|\bzoo\b|animals|\btiere?\b/],
  ['scen', /\bbio\b|teater|cinema|theatre|\bkino\b/], ['loppis', /loppis|antikt|second ?hand|flea market|flohmarkt/], ['tradgard', /trädgård|garden|\bgärten/],
];

// Sorten visas i förslaget. Tiderna är ungefär hur länge man stannar, i minuter.
const KIND_MIN = { Trampolinpark: 90, Laserspel: 60, Paintball: 120, Gokart: 60, Lekland: 90, 'Escape room': 75, Höghöjdsbana: 120, Zipline: 60, Klättring: 90, Racketsport: 60, Bowling: 60, Isbana: 60,
  Simhall: 90, Badland: 90, Minigolf: 60, Skatepark: 45, Skidbacke: 150, Spelhall: 60, 'LAN och gaming': 90, Brädspelskafé: 90, Ridning: 75, Fågeltorn: 30, 'Båt och kajak': 90, Spa: 120, Biograf: 120, Teater: 120, Loppis: 30, Trädgård: 40 };
export const funMin = (kind) => KIND_MIN[kind] || 0;
export const isFun = (kind) => kind in KIND_MIN;
const BY_NAME = [[/höghöjd|klätterpark|treetop|klatrepark|kletterwald/i, 'Höghöjdsbana'], [/zip ?line/i, 'Zipline'], [/laser/i, 'Laserspel'], [/trampolin|jump ?yard|rush|bounce/i, 'Trampolinpark'], [/go-?kart|karting/i, 'Gokart'], [/paintball/i, 'Paintball'],
  [/escape/i, 'Escape room'], [/lekland|busfabrik/i, 'Lekland'], [/minigolf|äventyrsgolf/i, 'Minigolf'], [/bowling/i, 'Bowling'], [/padel|badminton|squash/i, 'Racketsport'], [/klätt|climbing|bould/i, 'Klättring'],
  [/e-?sport|gaming|\blan\b/i, 'LAN och gaming'], [/arkad|arcade/i, 'Spelhall'], [/simhall|badhus/i, 'Simhall'], [/\bspa\b/i, 'Spa'], [/biograf|cinema/i, 'Biograf'], [/teater|theatre/i, 'Teater'], [/loppis|antik|second hand/i, 'Loppis'], [/trädgård|garden/i, 'Trädgård'], [/djurpark|zoo|4h/i, 'Djurpark']];
export const kindByName = (s) => BY_NAME.find(([re]) => re.test(s))?.[1] || '';
export function funKind(t) {
  const sport = t.sport || '', has = (re) => re.test(sport);
  const L = { trampoline_park: 'Trampolinpark', indoor_play: 'Lekland', escape_game: 'Escape room', bowling_alley: 'Bowling', ice_rink: 'Isbana', miniature_golf: 'Minigolf', amusement_arcade: 'Spelhall', horse_riding: 'Ridning', bird_hide: 'Fågeltorn', water_park: 'Badland', sauna: 'Spa', garden: 'Trädgård', bathing_place: 'Badplats' }[t.leisure];
  if (has(/climbing_adventure/) || (t.leisure || t.tourism || t.attraction || sport) && /höghöjd|klätterpark|adventure park/i.test(t.name || '')) return 'Höghöjdsbana';
  if (t.aerialway === 'zip_line') return 'Zipline';
  if (has(/laser_tag/)) return 'Laserspel';
  if (has(/paintball/)) return 'Paintball';
  if (has(/karting/)) return 'Gokart';
  if (L) return L;
  if (t.tourism === 'zoo') return 'Djurpark';
  if (t.tourism === 'aquarium') return 'Akvarium';
  if (t.amenity === 'internet_cafe' || has(/esports/)) return 'LAN och gaming';
  if (t.board_games === 'yes') return 'Brädspelskafé';
  if (t.amenity === 'boat_rental') return 'Båt och kajak';
  if (/^(spa|public_bath)$/.test(t.amenity || '')) return 'Spa';
  if (t.amenity === 'cinema') return 'Biograf';
  if (t.amenity === 'theatre') return 'Teater';
  if (/^(second_hand|antiques|charity)$/.test(t.shop || '')) return 'Loppis';
  if (t.landuse === 'winter_sports') return 'Skidbacke';
  if (t.leisure === 'pitch' && has(/skateboard/)) return 'Skatepark';
  if (t.leisure && (has(/swimming/) || /simhall|badhus/i.test(t.name || ''))) return 'Simhall';
  if (t.leisure && has(/climbing/)) return 'Klättring';
  if (t.leisure && has(/padel|badminton|squash|table_tennis/)) return 'Racketsport';
  // Ställen som bara känns igen på namnet, t.ex. Laserdome utan sport på kartan. Föreningar och vanliga planer hoppas över.
  return (t.leisure && t.leisure !== 'pitch') || t.club ? BY_NAME.slice(0, 7).concat(BY_NAME.slice(12, 13)).find(([re]) => re.test(t.name || ''))?.[1] || '' : '';
}
// Det som inte passar när barn är med.
export const notForKids = (x) => /^(Spa|Paintball)$/.test(x.kind || '');
// Ställen där det ofta är fullt.
export const shouldBook = (x) => /^(Trampolinpark|Laserspel|Paintball|Gokart|Escape room|Höghöjdsbana|Zipline|Klättring|Racketsport|Ridning|Spa|Båt och kajak|Bowling|Teater)$/.test(x.kind || '');
// För "Allt" med barn: roliga ställen som annars aldrig skulle komma med, eftersom de inte är sevärdheter.
export const funQuery = (lat, lon, km) => { const at = `nwr(around:${Math.round(Math.min(km, 15) * 1000)},${lat},${lon})`; return `${at}[leisure~"^(trampoline_park|indoor_play|miniature_golf)$"][name];
    ${at}[sport~"laser_tag|climbing_adventure"][name];
    ${at}[leisure=sports_centre][sport~"climbing"][name];`; };
const ICONS = { Trampolinpark: JUMP, Laserspel: JUMP, Paintball: JUMP, Gokart: JUMP, Lekland: JUMP, 'Escape room': JUMP, Höghöjdsbana: ROPE, Zipline: ROPE, Klättring: ROPE, Racketsport: BALL, Bowling: BALL, Isbana: BALL, Minigolf: BALL, Skatepark: BALL, Skidbacke: BALL, Spelhall: PAD, 'LAN och gaming': PAD, Brädspelskafé: PAD };
const NAMED = { Ridning: 'paw', Fågeltorn: 'eye', 'Båt och kajak': 'ship', Spa: 'swim', Badland: 'swim', Loppis: 'bag', Trädgård: 'tree', Bibliotek: 'book', Biograf: 'film', Teater: 'mask' };
export const funIcon = (kind, icon) => ICONS[kind] || (NAMED[kind] ? icon(NAMED[kind]) : '');
