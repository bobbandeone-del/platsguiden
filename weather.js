// Vädret och årstiden på platsen, och vilka utflyktsmål som passar då. Används av Utflykt i app.js.
// Källa: MET Norway (api.met.no), hela världen, gratis och utan nyckel. Licens CC BY 4.0, så källan ska stå vid vädret.
// Positionen avrundas till ungefär en kilometer innan den skickas.

const SWIM_TEMP = 20; // så varmt ska det bli innan bad utomhus föreslås
const COLD_TEMP = 8;
export const weatherUrl = (lat, lon) => `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;

// Prognosen för de närmaste timmarna: { now, max, wet } eller null om den saknas eller är för gammal.
export function readForecast(data, hours, at = Date.now()) {
  const list = (data?.properties?.timeseries || []).map((x) => ({ t: Date.parse(x.time), temp: x.data?.instant?.details?.air_temperature, rain: x.data?.next_1_hours?.details?.precipitation_amount ?? (x.data?.next_6_hours?.details?.precipitation_amount ?? 0) / 6 }))
    .filter((x) => Number.isFinite(x.temp) && x.t > at - 3600000 && x.t <= at + hours * 3600000);
  if (!list.length) return null;
  const wetHours = list.filter((x) => x.rain >= 0.2).length;
  return { now: Math.round(list[0].temp) || 0, max: Math.round(Math.max(...list.map((x) => x.temp))) || 0, wet: wetHours >= Math.max(1, list.length / 3) };
}

// Månaden räknad som på norra halvklotet (0 = januari).
const northMonth = (lat, month) => (lat >= 0 ? month : (month + 6) % 12);
export function swimSeason(lat, month) {
  const a = Math.abs(lat), m = northMonth(lat, month);
  return a < 30 || (a < 45 ? m >= 4 && m <= 8 : m >= 5 && m <= 7);
}
export const coldSeason = (lat, month) => { const m = northMonth(lat, month); return Math.abs(lat) > 40 && (m < 3 || m > 9); };

// Vad vädret betyder för förslagen. Utan prognos gäller årstiden.
export function conditions(wx, lat, date = new Date()) {
  const month = date.getMonth(), cold = wx ? wx.max < COLD_TEMP : coldSeason(lat, month), wet = !!wx?.wet;
  return { wx, cold, wet, winter: cold || coldSeason(lat, month), bad: cold || wet, swim: swimSeason(lat, month) && !wet && (!wx || wx.max >= SWIM_TEMP) };
}

const BATH_KIND = /badplats|strand|beach|bathing/i;
const BATH_NAME = /badplats|havsbad|strandbad|friluftsbad|utomhusbad|badstrand|badvik|(^|\s)beach$/i;
const SWIM_HALL = /simhall|badhus|äventyrsbad/i;
export const isOutdoorBath = (x) => !x.indoor && !SWIM_HALL.test(`${x.kind || ''} ${x.name || ''}`) && (BATH_KIND.test(x.kind || '') || BATH_NAME.test(x.name || '') || x.kind === 'Badland');
const INDOOR = /museum|akvarium|aquarium|simhall|badhus|badland|lekland|bowling|isbana|bibliotek|galleri|gallery|library|trampolin|laserspel|escape|spelhall|gaming|brädspel|biograf|teater|^spa$|klättring|racket/i;
export const isIndoor = (x) => !!x.indoor || (INDOOR.test(x.kind || '') && !/friluft|open.air/i.test(x.kind || ''));
const OUTDOOR = /lekplats|djurpark|nöjespark|friluftsmuseum|nationalpark|naturreservat|vattenfall|utsikt|fornborg|fornlämning|ruin/i;

// Passar platsen alls? Nöjesparker är oftast stängda när det är kallt.
export const fitsWeather = (x, c) => (c.swim || !isOutdoorBath(x)) && !(c.cold && !x.indoor && /nöjespark|amusement|theme park|minigolf|höghöjd|zipline|båt och kajak/i.test(x.kind || '')) && (c.winter || x.kind !== 'Skidbacke');
export const weatherScore = (x, c) => (!c.bad ? 0 : isIndoor(x) ? 2.5 : OUTDOOR.test(x.kind || '') ? -2 : 0);

// Saker att göra inomhus med barn. De hämtas bara när det är kallt eller blött.
export const INDOOR_KINDS = ['Simhall', 'Badland', 'Lekland', 'Bowling', 'Isbana', 'Bibliotek'];
export const indoorQuery = (lat, lon, km) => {
  const near = (max) => `nwr(around:${Math.round(Math.min(km, max) * 1000)},${lat},${lon})`;
  return `${near(15)}[leisure~"^(indoor_play|trampoline_park|bowling_alley|ice_rink)$"][name];
    ${near(15)}[leisure=sports_centre][sport~"swimming"][name];
    ${near(15)}[leisure=sports_centre][name~"simhall|badhus",i];
    ${near(5)}[amenity=library][name];`;
};
export const SWIM_HALLS = ['[leisure=sports_centre][sport~"swimming"]', '[leisure=sports_centre][name~"simhall|badhus",i]', '[leisure=water_park]'];
export const tagIndoor = (t) => /^(yes|room|area)$/.test(t.indoor || '') || (!!t.building && t.building !== 'no');
export function indoorKind(t) {
  if (/^(indoor_play|trampoline_park)$/.test(t.leisure || '')) return 'Lekland';
  if (t.leisure === 'bowling_alley') return 'Bowling';
  if (t.leisure === 'ice_rink') return 'Isbana';
  if (t.leisure === 'sports_centre' && (/swimming/.test(t.sport || '') || SWIM_HALL.test(t.name || ''))) return 'Simhall';
  return t.amenity === 'library' ? 'Bibliotek' : '';
}

// Meningarna som visas och läses upp vid förslaget. theme: ett tema är valt, halls: bad söktes men simhallar visas.
export function weatherNotes(c, { later = false, theme = false, inside = false, halls = false } = {}) {
  const out = [c.wx ? (later ? `Det närmaste dygnet blir det som mest ${c.wx.max} °C.` : `Just nu är det ${c.wx.now} °C.`) : 'Jag kunde inte hämta vädret och gick efter årstiden.'];
  if (c.wet) out.push('Regn eller snö väntas.');
  if (halls) out.push('Det är inget badväder, så jag letade efter simhallar i stället.');
  else if (c.bad && !(theme && inside)) out.push(theme ? 'Klä er efter vädret.' : 'Därför föreslår jag helst sådant som är inomhus, och inga badplatser.');
  return out;
}
