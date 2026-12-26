// Tv-sidan till Vem sa det? (games-quiz.js). Läser quizrummet med koden och visar frågan, gissningarna och poängen.
// Skriven i gammal javascript och utan Firebase-biblioteket, eftersom webbläsare i tv-apparater ofta är många år gamla.
// Den bara läser, varannan sekund, och skickar ingenting.
(function () {
  var KEY = 'AIzaSyDRUTwYG2q8vElpTHCpLyisRjr2CSRdCzc'; // samma öppna webbnyckel som i cloud.js
  var emu = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.localStorage && localStorage.getItem('fb-emu');
  var API = (emu ? 'http://127.0.0.1:8085' : 'https://firestore.googleapis.com') + '/v1/projects/platsguiden/databases/(default)/documents/quizrooms/';
  // Ordning: kod, gå med, visa, scanna eller skriv koden, svarar, klara, vem sa det, har gissat, det var, resultat, slut, fel kod, nät
  var TEXT = {
    sv: ['Skriv koden från telefonen', 'Vem sa det?', 'Visa', 'Rikta mobilkameran mot koden för att gå med', 'Svara på frågorna i telefonen', 'Klara', 'Vem sa det?', 'Har gissat', 'Det var', 'Resultatet', 'Quizet är avslutat', 'Hittade inget quiz med den koden.', 'Ingen kontakt med nätet. Försöker igen.'],
    en: ['Enter the code from the phone', 'Who said it?', 'Show', 'Point your phone camera at the code to join', 'Answer the questions on your phone', 'Done', 'Who said it?', 'Guessed', 'It was', 'The results', 'The quiz has ended', 'No quiz found with that code.', 'No connection. Trying again.'],
    de: ['Gib den Code vom Handy ein', 'Wer hat das gesagt?', 'Anzeigen', 'Richte die Handykamera auf den Code, um mitzumachen', 'Beantwortet die Fragen auf dem Handy', 'Fertig', 'Wer hat das gesagt?', 'Getippt haben', 'Es war', 'Das Ergebnis', 'Das Quiz ist beendet', 'Kein Quiz mit diesem Code gefunden.', 'Keine Verbindung. Neuer Versuch.'],
    es: ['Escribe el código del teléfono', '¿Quién lo dijo?', 'Mostrar', 'Apunta con la cámara del móvil al código para unirte', 'Responded a las preguntas en el móvil', 'Listos', '¿Quién lo dijo?', 'Han votado', 'Fue', 'El resultado', 'El quiz ha terminado', 'No hay ningún quiz con ese código.', 'Sin conexión. Reintentando.'],
    pl: ['Wpisz kod z telefonu', 'Kto to powiedział?', 'Pokaż', 'Skieruj aparat telefonu na kod, aby dołączyć', 'Odpowiedzcie na pytania w telefonie', 'Gotowi', 'Kto to powiedział?', 'Zgadło', 'To był(a)', 'Wyniki', 'Quiz się zakończył', 'Nie znaleziono quizu z tym kodem.', 'Brak połączenia. Próbuję ponownie.'],
    fr: ['Saisissez le code du téléphone', 'Qui a dit ça ?', 'Afficher', "Visez le code avec l'appareil photo pour participer", 'Répondez aux questions sur le téléphone', 'Terminé', 'Qui a dit ça ?', 'Ont voté', "C'était", 'Les résultats', 'Le quiz est terminé', 'Aucun quiz trouvé avec ce code.', 'Pas de connexion. Nouvel essai.'],
    pt: ['Digite o código do celular', 'Quem disse isso?', 'Mostrar', 'Aponte a câmera do celular para o código para entrar', 'Respondam às perguntas no celular', 'Prontos', 'Quem disse isso?', 'Já votaram', 'Foi', 'O resultado', 'O quiz terminou', 'Nenhum quiz encontrado com esse código.', 'Sem conexão. Tentando de novo.'],
    zh: ['输入手机上的代码', '这是谁说的？', '显示', '用手机相机对准二维码加入', '请在手机上回答问题', '已完成', '这是谁说的？', '已猜', '答案是', '结果', '问答已结束', '找不到该代码的问答。', '没有网络连接，正在重试。'],
    hi: ['फ़ोन पर दिखा कोड लिखें', 'यह किसने कहा?', 'दिखाएँ', 'शामिल होने के लिए फ़ोन का कैमरा कोड पर रखें', 'अपने फ़ोन पर सवालों के जवाब दें', 'पूरे हुए', 'यह किसने कहा?', 'अनुमान लगाया', 'यह थे', 'नतीजे', 'क्विज़ समाप्त हो गया', 'इस कोड वाला कोई क्विज़ नहीं मिला।', 'कनेक्शन नहीं है। फिर कोशिश हो रही है।'],
    ar: ['أدخل الرمز الظاهر على الهاتف', 'من قال ذلك؟', 'عرض', 'وجّه كاميرا الهاتف نحو الرمز للانضمام', 'أجيبوا عن الأسئلة على الهاتف', 'انتهى', 'من قال ذلك؟', 'خمّنوا', 'كان', 'النتائج', 'انتهى الاختبار', 'لم يُعثر على اختبار بهذا الرمز.', 'لا يوجد اتصال. تجري إعادة المحاولة.']
  };
  var lang = (navigator.language || 'en').slice(0, 2).toLowerCase(), t = TEXT[lang] || TEXT.en;
  document.documentElement.lang = TEXT[lang] ? lang : 'en';
  if (lang === 'ar') document.documentElement.dir = 'rtl';
  var el = document.getElementById('tv'), code = '', timer = 0, last = '', seen = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // Firestores REST-svar { stringValue: 'a' } blir vanliga värden.
  function plain(v) {
    var k, o, a, i;
    if (!v) return null;
    if ('mapValue' in v) { o = {}; for (k in (v.mapValue.fields || {})) o[k] = plain(v.mapValue.fields[k]); return o; }
    if ('arrayValue' in v) { a = []; for (i = 0; i < (v.arrayValue.values || []).length; i++) a.push(plain(v.arrayValue.values[i])); return a; }
    if ('integerValue' in v) return Number(v.integerValue);
    if ('nullValue' in v) return null;
    for (k in v) return v[k];
  }
  function put(html) { if (html !== last) { last = html; el.innerHTML = html; return true; } return false; }
  function ask(msg) {
    clearTimeout(timer); code = ''; seen = false;
    put('<h1>' + t[1] + '</h1><p>' + t[0] + '</p><form><input maxlength="6" autocomplete="off" autocapitalize="characters" aria-label="' + t[0] + '"><br><button>' + t[2] + '</button></form><p class="hot" role="alert">' + (msg || '') + '</p>');
    var f = el.querySelector('form'), i = el.querySelector('input');
    i.focus();
    f.onsubmit = function (e) { e.preventDefault(); open(i.value); };
  }
  function open(c) {
    c = String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) return ask(t[11]);
    code = c; last = ''; load();
  }
  function load() {
    var r = new XMLHttpRequest(), mine = code;
    r.open('GET', API + mine + '?key=' + KEY);
    r.timeout = 10000;
    r.onload = function () {
      if (mine !== code) return;
      // 403: rummet har gått ut. 404: det finns inte.
      if (r.status === 404 || r.status === 403) { if (!seen) return ask(t[11]); put('<h1>' + t[10] + '</h1>'); return; }
      if (r.status !== 200) return again(10000);
      seen = true;
      show(plain({ mapValue: { fields: JSON.parse(r.responseText).fields } }));
      again(2000);
    };
    r.onerror = r.ontimeout = function () { if (mine !== code) return; if (!seen) put('<p>' + t[12] + '</p>'); again(5000); };
    r.send();
  }
  function again(ms) { clearTimeout(timer); timer = setTimeout(load, ms); }

  function show(r) {
    var ids = [], k, i, n = 0, html = '';
    for (k in r.players) ids.push(k);
    ids.sort(function (a, b) { return r.players[a].at - r.players[b].at; });
    function names(on) { var h = '<p class="names">'; for (i = 0; i < ids.length; i++) h += '<span class="' + (on(ids[i]) ? 'on' : '') + '">' + esc(r.players[ids[i]].name) + '</span>'; return h + '</p>'; }
    function board() {
      var l = ids.slice().sort(function (a, b) { return (r.score[b] || 0) - (r.score[a] || 0); }), top = r.score[l[0]] || 0, h = '<ol>';
      for (i = 0; i < l.length && i < 8; i++) { var p = r.score[l[i]] || 0; h += '<li class="' + (p && p === top ? 'on' : '') + '"><span>' + esc(r.players[l[i]].name) + '</span><span>' + p + '</span></li>'; }
      return h + '</ol>';
    }
    var step = '<p class="hot">' + (r.i + 1) + '/' + r.n + '</p>', quote = r.now ? '<p class="soft">' + esc(r.now.q) + '</p><p class="big">”' + esc(r.now.t) + '”</p>' : '';
    if (r.phase === 'lobby') html = '<h1>' + t[1] + '</h1><div class="cols"><div id="qr"></div><div><p>' + t[3] + '</p><p class="code">' + esc(code) + '</p></div></div>' + names(function () { return true; });
    else if (r.phase === 'write') {
      for (i = 0; i < ids.length; i++) if (r.players[ids[i]].done) n++;
      html = '<h1>' + t[4] + '</h1><p>' + t[5] + ': ' + n + '/' + ids.length + '</p>' + names(function (p) { return r.players[p].done; });
    } else if (r.phase === 'guess') {
      for (i = 0; i < ids.length; i++) if (r.guess[ids[i]]) n++;
      html = step + quote + '<p class="hot">' + t[6] + '</p>' + names(function () { return false; }) + '<p class="soft">' + t[7] + ': ' + n + '/' + ids.length + '</p>';
    } else if (r.phase === 'reveal') html = step + quote + '<p class="soft">' + t[8] + '</p><p class="big hot">' + esc((r.players[r.who] || {}).name) + '</p>' + board();
    else html = '<h1>🏆 ' + t[9] + '</h1>' + board();
    if (put(html) && r.phase === 'lobby') qr();
  }
  // QR-koden ritas av en nyare modul. Klarar tv:n inte det räcker koden i text.
  function qr() {
    var url = location.href.replace(/tv\.html.*/, '') + '?quiz=' + code;
    window.spelQr = function (make) { var q = make(0, 'M'), box = document.getElementById('qr'); q.addData(url); q.make(); if (box) box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); };
    var s = document.createElement('script');
    s.type = 'module';
    s.textContent = 'import make from "./vendor/qrcode/qrcode.js"; window.spelQr(make);';
    document.body.appendChild(s);
  }

  var m = /[?&]kod=([A-Za-z0-9]{6})/.exec(location.search);
  if (m) open(m[1]); else ask('');
})();
