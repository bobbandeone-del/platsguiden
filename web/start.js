// Körs före sidan ritas: väljer språk och håller sidan dold tills texterna är på plats (se lang.js).
(function () {
  // Inloggningen kräver https, och bara den adressen är tillåten i Firebase.
  if (location.protocol === 'http:' && location.hostname === 'storiway.com') location.replace(location.href.replace('http:', 'https:'));
  var all = ['sv', 'en', 'de', 'es', 'pl', 'zh', 'fr', 'pt', 'hi', 'ar'], html = document.documentElement;
  var first = function (list) { return list.map(function (l) { return String(l || '').slice(0, 2).toLowerCase(); }).filter(function (l) { return all.indexOf(l) >= 0; })[0] || ''; };
  // Det besökaren har valt i menyn gäller, annars språket i länken (?sprak=sv), annars det första av enhetens språk som finns här, annars engelska.
  var own = first(navigator.languages || [navigator.language]) || 'en';
  var pick = function () {
    var saved = null, link = /[?&]sprak=([a-z]{2})(?=[&#]|$)/.exec(location.search);
    try { saved = localStorage.getItem('web-lang'); } catch (e) { /* lagringen är avstängd */ }
    return first([saved, link && link[1]]) || own;
  };
  var lang = pick();
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  html.dataset.lang = lang;
  html.dataset.own = own; // länkarna får ?sprak= när språket är ett annat än enhetens (lang.js)
  // Bakåtknappen kan visa en sparad kopia av sidan från innan språket byttes.
  addEventListener('pageshow', function (e) { if (e.persisted && pick() !== lang) location.reload(); });
  if (lang === 'en') return; // engelska står redan i html-filerna
  html.className = 'wait';
  document.title = 'Storiway'; // rubriken i fliken byts när texterna är här
  setTimeout(function () { html.className = ''; }, 6000); // visa engelskan om språkfilen inte kommer fram
}());
