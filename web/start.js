// Körs före sidan ritas: väljer språk och håller sidan dold tills texterna är på plats (se lang.js).
(function () {
  // Inloggningen kräver https, och bara den adressen är tillåten i Firebase.
  if (location.protocol === 'http:' && location.hostname === 'storiway.com') location.replace(location.href.replace('http:', 'https:'));
  var all = ['sv', 'en', 'de', 'es', 'pl', 'zh', 'fr', 'pt', 'hi', 'ar'], saved = null;
  try { saved = localStorage.getItem('web-lang'); } catch (e) { /* lagringen är avstängd */ }
  // Det besökaren valt i menyn gäller, annars det första av enhetens språk som finns här, annars engelska.
  var wish = [saved].concat(navigator.languages || [navigator.language]).map(function (l) { return String(l || '').slice(0, 2).toLowerCase(); });
  var lang = wish.filter(function (l) { return all.indexOf(l) >= 0; })[0] || 'en', html = document.documentElement;
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  html.dataset.lang = lang;
  if (lang === 'en') return; // engelska står redan i html-filerna
  html.className = 'wait';
  setTimeout(function () { html.className = ''; }, 2500); // visa engelskan om språkfilen inte kommer fram
}());
