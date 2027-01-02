// Service worker: appens skal fungerar offline, och senast hämtade platsdata sparas.
const SHELL = 'platsguiden-shell-v168';
const DATA = 'platsguiden-data-v1';
const FILES = ['./', 'index.html', 'start.js?v=2', 'styles.css?v=65', 'tours.css?v=31', 'tours.js?v=62', 'own-quiz.js?v=5', 'tour-invite.js?v=1', 'ar.js?v=2', 'mystery.js?v=1', 'innehall/mord.js?v=1', 'blocks.js?v=13', 'tour-lang.js?v=20', 'priser.js?v=1', 'vendor/qrcode/qrcode.js', 'rollspel.js?v=1', 'room-cloud.js?v=8', 'room.js?v=10', 'prep.js?v=1', 'tour-export.js?v=3', 'tour-offline.js?v=1', 'tour-map.js?v=1', 'tour-audio.js?v=1', 'follow.js?v=1', 'tours-cloud.js?v=13', 'games.css?v=8', 'games.js?v=24', 'games-fun.js?v=1', 'sagor.js?v=14', 'games/fun-sv.js?v=1', 'games/fun-en.js?v=1', 'games-quiz.js?v=4', 'games/free-sv.js?v=1', 'games/free-en.js?v=1', 'places.js?v=5', 'near.js?v=1', 'weather.js?v=2', 'cost.js?v=2', 'fun.js?v=1', 'app.js?v=161', 'player.js?v=1', 'login.js?v=3', 'testa.js?v=2', 'rakna.js?v=2', 'icons.js?v=3', 'lists.js?v=3', 'i18n.js?v=94', 'land.js?v=6', 'lands.js?v=1', 'partners.js?v=4', 'goda.js?v=1', 'cloud.js?v=29', 'quizbank.js?v=1', 'manifest.webmanifest', 'icons/storiway.svg', 'icons/storiway-192.png', 'icons/storiway-512.png', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Konto och delning (Firebase) ska alltid gå direkt mot nätet.
  if (/(^|\.)(firestore|identitytoolkit|securetoken)\.googleapis\.com$|firebaseapp\.com$|apis\.google\.com$/.test(url.hostname)) return;
  if (url.origin !== location.origin && /^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return; // testdatabasen (fb-emu)
  if (url.hostname === 'storiway.com' && url.pathname === '/land') return; // landet ska inte sparas i telefonen (cloud.js)
  if (req.mode === 'navigate') {
    // Själva sidan: alltid nätet först, så att nya versioner syns direkt. Sparad kopia om du är offline.
    // Bara startsidan sparas som './', annars skulle en annan sida (voices.html) visas i stället för appen utan nät.
    const home = url.origin === location.origin && /\/(index\.html)?$/.test(url.pathname);
    const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (home && res.ok) { const c = res.clone(); caches.open(SHELL).then((ca) => ca.put('./', c)); } return res; });
    // Finns det en strimma täckning kan nätet hänga länge. Då startar appen från telefonen efter fem sekunder.
    const slow = home ? new Promise((ok) => { setTimeout(ok, 5000); }).then(() => caches.match('./')).then((hit) => hit || net) : net;
    e.respondWith(Promise.race([net, slow]).catch(() => caches.match('./')));
    return;
  }
  if (url.origin === location.origin) {
    // Appens egna filer: cache först, uppdatera i bakgrunden.
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) { const c = res.clone(); caches.open(SHELL).then((ca) => ca.put(req, c)); } return res; })
        // Utan nät duger en äldre version, t.ex. av språkfilen som följde med en nedladdad upplevelse (tour-offline.js).
        .catch(async () => hit || await caches.match(req, { ignoreSearch: true }) || Response.error());
      return hit || net;
    }));
    return;
  }
  // Externa källor: nätet först, sparad kopia om du är offline.
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(DATA).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req)));
});

// Tryck på en notis från reseguiden. "Åk dit" öppnar Google Maps med bara den platsen,
// annars öppnas appen, som läser upp texten och visar frågan "Vill du åka dit?".
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { text, offer, go, report } = e.notification.data || {};
  if (report) { e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./')))); return; }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const c = list[0];
    if (e.action === 'go' && go) {
      if (c) c.postMessage({ type: 'went', offer });
      return self.clients.openWindow(go);
    }
    if (c) { c.postMessage({ type: 'speak', text, offer }); return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
