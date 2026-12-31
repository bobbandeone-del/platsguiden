// Det levande på startsidan: staden, provturen, byggaren och Garbos år. Texterna ligger i hem/<kod>.js.
import { T, lang, num, withLang } from './lang.js';
import { APP } from './config.js';
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const X = await import(`./hem/${lang}.js`).catch(() => import('./hem/en.js')).then((m) => m.default), ui = X.ui;
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => num(v[k])), tour = (id) => withLang(`${APP}?tur=${id}`);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

const h1 = $('h1'); h1.innerHTML = h1.innerHTML.replace(ui.mark, (m) => `<em>${m}</em>`);

// ---------- Staden som berättar. Uppgifterna kommer från turerna i appen. ----------
const stage = $('.stage'), say = $('.say'), houses = $$('.stage .b');
let fact = 0, house = houses[14];
function tell(h) {
  houses.forEach((x) => x.classList.toggle('on', x === h)); house = h;
  const [name, text, id] = X.facts[fact++ % X.facts.length];
  $('b', say).textContent = name; $('p', say).textContent = text; $('a', say).href = tour(id);
  place(); restart(say, 'pop');
}
function place() {
  const s = stage.getBoundingClientRect(), r = house.getBoundingClientRect(), w = say.offsetWidth, mid = r.left - s.left + r.width / 2;
  const x = Math.max(16, Math.min(s.width - w - 16, mid - w / 2)), y = Math.max(x > 760 ? -240 : 0, r.top - s.top - say.offsetHeight - 24);
  say.style.transform = `translate(${x}px, ${y}px)`; say.style.setProperty('--tip', `${Math.max(28, Math.min(w - 28, mid - x))}px`);
}
houses.forEach((h) => h.addEventListener('click', () => tell(h)));
$('#more').addEventListener('click', () => { // nästa hus som syns i bild
  const seen = houses.filter((h) => { const r = h.getBoundingClientRect(); return r.left > 10 && r.right < innerWidth - 10; });
  tell(seen[(seen.indexOf(house) + 3) % seen.length]);
});
if (!still) {
  let mid = null;
  const measure = () => { mid = houses.map((h) => { const r = h.getBoundingClientRect(); return r.left + r.width / 2; }); };
  $('.stage svg').addEventListener('pointermove', (e) => { if (!mid) measure(); houses.forEach((h, i) => { const d = Math.abs(e.clientX - mid[i]); h.style.setProperty('--p', d < 230 ? 1 + 0.26 * Math.cos((d / 230) * Math.PI / 2) : 1); }); });
  $('.stage svg').addEventListener('pointerleave', () => houses.forEach((h) => h.style.setProperty('--p', 1)));
  addEventListener('resize', () => { mid = null; });
}
addEventListener('resize', place);
say.hidden = false;
tell(innerWidth < 700 ? houses[12] : houses[17]); document.fonts?.ready.then(place);

// ---------- Prova en tur: fyra av stoppen ur Gamla stan på en timme ----------
const NAMES = ['Stortorget', 'Storkyrkan', 'Tyska kyrkan', 'Mårten Trotzigs gränd'], AT = [[59.325, 18.07056], [59.32583, 18.07028], [59.32412, 18.07169], [59.32289, 18.07267]], STOPS = X.stops, MAX = STOPS.length * 10;
const xy = ([lat, lon]) => [(lon - 18.0715) * 56800 * .92 + 300, (59.3243 - lat) * 111320 * .92 + 300];
const ISLAND = [[59.3252, 18.0652], [59.3266, 18.0672], [59.3277, 18.0702], [59.3273, 18.0738], [59.3259, 18.0752], [59.3243, 18.0766], [59.3226, 18.0768], [59.3212, 18.0748], [59.3208, 18.0722], [59.3221, 18.0703], [59.3236, 18.0675]].map(xy);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = ISLAND.length;
const shore = `M${mid(ISLAND[n - 1], ISLAND[0])}` + ISLAND.map((p, i) => `Q${p} ${mid(p, ISLAND[(i + 1) % n])}`).join('') + 'Z';
const pts = AT.map(xy), blocks = [];
for (let y = 60; y < 580; y += 46) for (let x = 40; x < 580; x += 58) blocks.push(`<rect x="${x + (y % 3) * 8}" y="${y}" width="${40 + (x * 7 + y) % 12}" height="${28 + (x + y * 3) % 10}" rx="6"/>`);
const [cx, cy] = xy([59.3268, 18.0717]);
$('.map').innerHTML = `<svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMid meet" role="group" aria-label="${ui.map}">
  <defs><clipPath id="isl"><path d="${shore}"/></clipPath></defs>
  <path d="${shore}" fill="none" stroke="#5fc0cd" stroke-width="26" opacity=".5"/><path d="${shore}" fill="#fbf1dc"/>
  <g clip-path="url(#isl)"><g fill="#f2ddb5" transform="rotate(-14 300 300)">${blocks.join('')}</g></g>
  <rect x="${cx - 48}" y="${cy - 34}" width="96" height="68" rx="6" fill="#e6b877"/><rect x="${cx - 24}" y="${cy - 16}" width="48" height="32" rx="4" fill="#fbf1dc"/><text class="name" x="${cx + 56}" y="${cy + 6}" font-size="15">${ui.castle}</text>
  <path d="M${pts.join('L')}" fill="none" stroke="#0f5c6e" stroke-width="5" stroke-dasharray="3 11" stroke-linecap="round"/>
  ${pts.map(([x, y], i) => `<g class="pin" data-i="${i}" role="button" tabindex="0" aria-label="${i + 1}. ${STOPS[i].name}" transform="translate(${x} ${y})"><circle r="21"/><text y="8">${i + 1}</text></g>`).join('')}
  <circle class="pulse" r="26"/><g class="me"><circle r="9" fill="#a8321f" stroke="#fff" stroke-width="4"/></g><text class="name now2"></text></svg><span class="wat" aria-hidden="true">${ui.map}</span><div class="bits"></div>`;
const card = $('.card'), pins = $$('.map .pin'), me = $('.me'), pulse = $('.pulse'), label = $('.now2'), synth = window.speechSynthesis;
// Rösten på sidans språk. null = enheten kan inte läsa upp språket, undefined = listan är inte hämtad än.
const voice = () => { const all = synth?.getVoices(); return !synth ? null : all.length ? all.find((v) => v.lang.toLowerCase().startsWith(lang)) || null : undefined; };
let at = 0, score = 0, gone = STOPS.map(() => null), walk;
const spot = ([x, y]) => { me.setAttribute('transform', `translate(${x + 24} ${y + 20})`); pulse.setAttribute('cx', x); pulse.setAttribute('cy', y); };
function go(i, first) {
  synth?.cancel(); const from = pts[at], to = pts[i]; at = i;
  pins.forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('done', gone[k] !== null && k !== i); });
  label.textContent = NAMES[i]; const far = to[0] > 340; label.setAttribute('text-anchor', far ? 'end' : 'start'); label.setAttribute('x', to[0] + (far ? -36 : 36)); label.setAttribute('y', to[1] - 20);
  cancelAnimationFrame(walk);
  if (first || still) spot(to); else { const t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / 900), e = k * k * (3 - 2 * k); spot([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]); if (k < 1) walk = requestAnimationFrame(f); }; walk = requestAnimationFrame(f); }
  draw();
  // På smala skärmar ligger kartan ovanför texten: visa den igen, så att promenaden syns.
  const top = $('.map').getBoundingClientRect().top - $('.top').offsetHeight - 12;
  if (!first && top < -60) scrollBy({ top, behavior: still ? 'auto' : 'smooth' });
}
function draw() {
  const s = STOPS[at], a = gone[at], left = gone.indexOf(null);
  card.innerHTML = `<div class="row"><span>${fill(ui.of, { a: at + 1, b: STOPS.length })}</span><span class="pts">${fill(ui.points, { n: score })}</span></div><h3>${s.name}</h3><p>${s.story}</p>
    ${voice() !== null ? `<button class="hear" type="button"><span class="wave" aria-hidden="true">${[10, 18, 24, 14, 20, 9].map((h, k) => `<i style="--h:${h}px;--k:${k}"></i>`).join('')}</span><span>${ui.listen}</span></button>` : '<br>'}
    <div class="quiz"><b>${s.q}</b>${s.o.map((o, k) => `<button class="opt ${a === null ? '' : k === s.r ? 'right' : k === a ? 'wrong' : ''}" type="button" data-k="${k}" ${a === null ? '' : 'disabled'}><span>${o}</span><span>${a === null ? '' : k === s.r ? ui.right : k === a ? ui.wrong : ''}</span></button>`).join('')}
    ${a === null ? '' : left >= 0 ? `<button class="btn next" type="button">${ui.next}</button>` : `<p style="margin:10px 0" role="status"><strong>${fill(ui.done, { n: score, m: MAX })}</strong> ${ui.six}</p><a class="btn next" href="${tour('startgamlastan')}">${ui.full}</a>`}</div>`;
  const hear = $('.hear', card);
  if (hear) hear.onclick = () => {
    if (hear.classList.contains('on')) { synth.cancel(); return; }
    synth.cancel(); const u = new SpeechSynthesisUtterance(`${s.name}. ${s.story}`); u.lang = ui.speech; const v = voice(); if (v) u.voice = v;
    const on = (b) => { hear.classList.toggle('on', b); hear.lastElementChild.textContent = b ? ui.stop : ui.listen; };
    u.onend = u.onerror = () => on(false); on(true); synth.speak(u);
  };
  $$('.opt', card).forEach((b) => { b.onclick = () => {
    const k = Number(b.dataset.k); gone[at] = k; if (k === s.r) score += 10; synth?.cancel(); draw();
    if (k === s.r) restart($('.pts', card), 'up');
    if (!gone.includes(null) && !still) $('.bits').innerHTML = Array.from({ length: 46 }, (_, j) => `<i style="left:${(j * 37) % 100}%;background:${['#f0a53a', '#fff', '#8fd0d8', '#a8321f'][j % 4]};--d:${1.4 + (j % 7) * .25}s;--x:${(j % 9) * 14 - 56}px"></i>`).join('');
    $('.next', card)?.focus({ preventScroll: true });
  }; });
  const nx = $('button.next', card); if (nx) nx.onclick = () => go(gone.indexOf(null));
}
pins.forEach((p, i) => { p.onclick = () => go(i); p.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(i); } }; });
go(0, true);
synth?.addEventListener?.('voiceschanged', () => { if (voice() === null && $('.hear', card)) $('.hear', card).remove(); });

// ---------- Bygg din egen ----------
const board = $('.board'), title = $('#title'), chips = $$('.chip');
function idea(i, swing = true) {
  const name = T(`i${i + 1}h`); chips.forEach((c, k) => c.setAttribute('aria-pressed', k === i));
  title.value = name; $('h3', board).textContent = name; $('p', board).textContent = T(`i${i + 1}p`);
  $('ol', board).innerHTML = X.ideas[i].map(([a, b], k) => `<li style="--k:${k}">${a}<small>${b}</small></li>`).join('');
  if (swing) restart(board, 'swing');
}
chips.forEach((c, i) => c.addEventListener('click', () => idea(i)));
title.addEventListener('input', () => { $('h3', board).textContent = title.value.trim() || ui.empty; });
idea(0, false);

// ---------- Garbo ----------
const YEARS = [1905, 1919, 1920, 1923];
const when = $('.when'), ys = $$('.years button'); let y = 1905, yr;
function year(i, first) {
  const to = YEARS[i], h = T(`idr${i + 1}`), p = X.years[i]; ys.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('h3', when).textContent = h; $('p', when).textContent = p; if (!first) restart(when, 'pop');
  cancelAnimationFrame(yr); const out = $('strong', when), step = () => { if (y !== to) { y += Math.sign(to - y); out.textContent = y; yr = requestAnimationFrame(step); } }; if (still) { y = to; } out.textContent = y; step();
}
ys.forEach((b, i) => b.addEventListener('click', () => year(i))); year(0, true);

// ---------- Tona in vid skroll ----------
if (!still && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('show'); e.target.classList.remove('hide'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('main section:not(.hero) :is(h2, .lead, .door, .demo2, .chip, .board, .calc, .box)').forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('hide'); io.observe(el); } });
}
