// Service worker: appens skal fungerar offline, och senast hämtade platsdata sparas.
const SHELL = 'platsguiden-shell-v114';
const DATA = 'platsguiden-data-v1';
const FILES = ['./', 'index.html', 'start.js?v=2', 'styles.css?v=50', 'tours.css?v=19', 'tours.js?v=32', 'own-quiz.js?v=3', 'tour-invite.js?v=2', 'ar.js?v=1', 'mystery.js?v=1', 'innehall/mord.js?v=1', 'blocks.js?v=10', 'tour-lang.js?v=15', 'vendor/qrcode/qrcode.js', 'rollspel.js?v=1', 'room-cloud.js?v=6', 'room.js?v=6', 'tour-export.js?v=3', 'tour-audio.js?v=1', 'tours-cloud.js?v=13', 'tours-gift.js?v=4', 'priser.js?v=1', 'kop.js?v=1', 'firebase/functions/villkor.js?v=1', 'firebase/functions/lander.js?v=1', 'villkor.html', 'vendor/lean-qr/lean-qr.js', 'games.css?v=1', 'games.js?v=7', 'games-quiz.js?v=1', 'games/free-sv.js?v=1', 'games/free-en.js?v=1', 'places.js?v=4', 'app.js?v=109', 'icons.js?v=2', 'lists.js?v=2', 'i18n.js?v=54', 'land.js?v=5', 'lands.js?v=1', 'partners.js?v=4', 'goda.js?v=2', 'cloud.js?v=25', 'quizbank.js?v=1', 'manifest.webmanifest', 'icons/storiway.svg', 'icons/storiway-192.png', 'icons/storiway-512.png', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css'];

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
  if (/(^|\.)(firestore|identitytoolkit|securetoken)\.googleapis\.com$|cloudfunctions\.net$|firebaseapp\.com$|apis\.google\.com$/.test(url.hostname)) return;
  if (req.mode === 'navigate') {
    // Själva sidan: alltid nätet först, så att nya versioner syns direkt. Sparad kopia om du är offline.
    // Bara startsidan sparas som './', annars skulle en annan sida (voices.html) visas i stället för appen utan nät.
    const home = url.origin === location.origin && /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => { if (home && res.ok) { const c = res.clone(); caches.open(SHELL).then((ca) => ca.put('./', c)); } return res; }).catch(() => caches.match('./')));
    return;
  }
  if (url.origin === location.origin) {
    // Appens egna filer: cache först, uppdatera i bakgrunden.
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req, { cache: 'no-cache' }).then((res) => { caches.open(SHELL).then((c) => c.put(req, res.clone())); return res; }).catch(() => hit);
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
