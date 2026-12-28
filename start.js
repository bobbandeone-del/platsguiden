// Körs innan sidan ritas: väljer språk och håller sidan dold tills texterna är på rätt språk.
// Texterna i html-filerna är svenska, så utan det här syns svenska en stund på alla andra språk.
// Används av appen, ta-bort-konto.html och integritet.html, så att alla väljer på samma sätt.
(function () {
  var all = ['sv', 'en', 'de', 'es', 'pl', 'zh', 'fr', 'pt', 'hi', 'ar']; // samma som LANGS i i18n.js
  var has = function (l) { return all.indexOf(l) >= 0; };
  var read = function (store, k) { try { return window[store].getItem(k) || ''; } catch (e) { return ''; } };
  // 1. Det man har valt i appen. 2. Länken från storiway.com (?sprak=de), som gäller medan fliken är öppen. 3. Telefonens språk.
  window.pickLang = function () {
    var own = read('localStorage', 'lang');
    if (has(own)) return own;
    var m = /[?&]sprak=([a-z]{2})(?=[&#]|$)/.exec(location.search), link = m && has(m[1]) ? m[1] : '';
    if (link) try { sessionStorage.setItem('link-lang', link); } catch (e) { /* lagringen är avstängd */ }
    link = link || read('sessionStorage', 'link-lang');
    if (has(link)) return link;
    // Nordiska telefoner får svenska och övriga som appen inte har engelska.
    var nav = String((navigator.languages && navigator.languages[0]) || navigator.language || 'sv').slice(0, 2).toLowerCase();
    return ['nb', 'nn', 'no', 'da', 'fi'].indexOf(nav) >= 0 ? 'sv' : has(nav) ? nav : 'en';
  };
  var html = document.documentElement, lang = window.pickLang();
  window.showPage = function () { html.classList.remove('wait'); };
  if (lang === 'sv') return;
  html.lang = lang;
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  html.classList.add('wait');
  setTimeout(window.showPage, 15000); // hellre svenska än en tom sida om något har gått fel
}());
