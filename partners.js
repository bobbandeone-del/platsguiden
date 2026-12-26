// Partner som betalar provision när någon bokar via en länk i appen.
//
// Regler som gäller alla partner:
// - Varje partnerlänk märks med ordet "Annons" (se bookBtn i app.js).
// - Partner påverkar aldrig vad guiden berättar eller hur platser sorteras. "Vad ska vi göra?" (goda.js) visar bara
//   sådant vi tjänar på, och det står vid förslagen.
// - En partner utan "tracking" är inte aktiv, och då visas ingen knapp.
//
// Lägg till en partner: en rad i PARTNERS med namn, tracking och url(b), där b är det som skickas till bookBtn (query, lat, lon …).
// Partner-id:t syns i varje länk och är alltså inte hemligt. API-nycklar får däremot aldrig ligga här.
export const PARTNERS = {
  viator: {
    name: 'Viator',
    // Kontots pid är P00340638. Slås på när kontot är verifierat hos Viator: fyll i pid, mcid och medium
    // ur en länk från Viators partnersida (före verifieringen ger länkarna ingen provision).
    tracking: null,
    campaignParam: 'campaign', // bara bokstäver, siffror och bindestreck
    url: (b) => `https://www.viator.com/searchResults/all?text=${encodeURIComponent(b.query)}`,
  },
  // Boenden: Stay22 skickar vidare till bokningssajter som Booking.com och Expedia.
  stay22: {
    name: 'Stay22',
    tracking: { aid: 'holsitab' }, // från Stay22 Hub
    campaignParam: 'campaign',
    // Utan b.hotel öppnas en sökning i orten.
    url: (b) => `https://www.stay22.com/allez/roam?${new URLSearchParams(b.hotel ? { lat: b.lat.toFixed(5), lng: b.lon.toFixed(5), hotelname: b.hotel, address: b.town } : { address: b.town })}`,
  },
};

// ?annonstest i adressen visar knapparna även för partner som inte är aktiva. De länkarna ger ingen provision.
const preview = new URLSearchParams(globalThis.location?.search || '').has('annonstest');

export const partnerOn = (id) => !!PARTNERS[id] && (preview || !!PARTNERS[id].tracking);

// Länk till partnern. b.place säger var i appen knappen sitter, så att det syns i partnerns statistik.
export function partnerUrl(id, b) {
  if (!partnerOn(id)) return '';
  const p = PARTNERS[id];
  const u = new URL(p.url(b));
  for (const [k, v] of Object.entries(p.tracking || {})) u.searchParams.set(k, v);
  if (p.tracking && p.campaignParam && b.place) u.searchParams.set(p.campaignParam, b.place.replace(/[^a-z0-9-]/gi, ''));
  return u.toString();
}
