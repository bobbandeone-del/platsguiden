// Inloggningen kräver https, och bara den adressen är tillåten i Firebase.
if (location.protocol === 'http:' && location.hostname === 'storiway.com') location.replace(location.href.replace('http:', 'https:'));
// Språk på hemsidan: svenska står i HTML-filerna, engelska här. L(svenska, engelska) används i skripten.
const saved = () => { try { return localStorage.getItem('web-lang'); } catch { return null; } };
export const lang = saved() || ((navigator.languages || []).some((l) => /^sv\b/i.test(l)) ? 'sv' : 'en');
export const L = (sv, en) => (lang === 'sv' ? sv : en);

const EN = {
  nMake: 'Create', nEarn: 'Earn', nThe: 'The app', nLogin: 'Log in', nApp: 'Open the app', nPriv: 'Privacy', nContact: 'Contact',
  h1: 'Turn your city into an experience.',
  lead: 'Storiway tells the story of the place you are in. Now you can tell it yourself: create tours, games and treasure hunts that others follow on their phones. When sales open, you get 70% of the price after VAT.',
  cta1: 'Start creating for free', cta2: 'Try the app',
  mh: 'From idea to finished tour, right on your phone', mc: 'Create your first tour',
  s1h: 'Place your stops', s1p: 'Search for a place or tap the map. Tours can be on foot or by car.',
  s2h: 'Tell the story', s2p: 'Write it, and the app reads it aloud at each stop. Or record your own voice.',
  s3h: 'Turn it into a game', s3p: 'Add questions, missions and points. In a treasure hunt, the next stop is a secret.',
  s4h: 'Send it in', s4p: 'We review the tour before everyone can see it. After that it can collect ratings and reviews.',
  eh: 'You make the tour. You get the biggest share.',
  ep: 'From every purchase, 70% of the price after VAT goes to you. Storiway takes 30% and pays the card fee out of its share.',
  ep2: '<b>Sales have not opened yet.</b> Create and publish for free now, collect ratings, and set a price when they do.',
  cp: 'Price of the tour', cs: 'Sold per month', cy: 'To you per month', c1: 'You, per sale', c3: 'VAT',
  cn: 'Example with 25% VAT, before your own tax. It is not a promise of how much a tour will sell.',
  th: 'The first tours are already out', tp: 'Walk one and see how it feels. They are free and in Swedish. Then it is your turn: the city walk, the pub crawl, the stag do or the birthday treasure hunt.',
  stops: 'stops', oh: 'Your tour', op: 'Your city, up to 40 stops',
  ah: 'A travel guide that knows where you are', ap: 'The app is where your tours are discovered. Anyone who opens it hears about the place they are standing in, anywhere in the world.', ac: 'Open the app',
  f1h: 'Where am I?', f1p: 'One tap, and the app tells you about the place: what happened here and what it is known for.',
  f2h: 'Along for the drive', f2p: 'The travel guide speaks up about sights along the road, while you keep your eyes on it.',
  f3h: 'Plan the trip', f3p: 'Pick a start and a destination, get ideas for stops and open the route in Google Maps.',
  f4h: 'Tours and games', f4p: 'Follow a tour someone else has made, alone or in teams with points.',
  f5h: 'Ten languages', f5p: 'Including English, Swedish, German, Spanish, Polish and Arabic.',
  f6h: 'Nothing to download', f6p: 'The app opens right in the browser. Add it to your home screen if you like.',
  ph: 'Want to tell others about Storiway?',
  pp: 'We are looking into a partner programme for bloggers, travel channels, hotels and tourist offices, with a reward when someone buys through your link. The terms are not ready. Tell us you are interested, and we will get in touch when there is something to say yes or no to.',
  fn: 'Name', fe: 'Email', fw: 'Where do you reach your audience?', fs: 'Register interest', fp: 'We only use these details to reply to you about the partner programme.',
  qh: 'Common questions',
  q1: 'When can I start charging?', a1: 'Sales are built but not open yet. You can create, share and publish for free today. When they open, you decide whether a tour should cost anything.',
  q2: 'What does it cost to create?', a2: 'Nothing. We charge no fee for creating or publishing. Storiway only gets its share when someone buys.',
  q3: 'How will I get paid?', a3: 'The plan is one payout a month to your bank account through the payment service Stripe, once you have earned at least SEK 300. The exact terms are shown before you set a price. You are responsible for tax on what you earn.',
  q4: 'Who can see my tour?', a4: 'Only you, until you share a link or send the tour in for review. Once it is approved, everyone can find it in the app. You can hide it again whenever you like.',
  q5: 'Do I have to be a guide?', a5: 'No. It is enough that you know something about a place and want to tell it. The facts must be right, and pictures and texts must be your own or ones you are allowed to use.',
};

document.documentElement.lang = lang;
if (lang === 'en') {
  for (const el of document.querySelectorAll('[data-t]')) if (EN[el.dataset.t]) el.innerHTML = EN[el.dataset.t]; // bara våra egna texter
}
const b = document.getElementById('lang');
b.textContent = L('EN', 'SV');
b.setAttribute('aria-label', L('Switch to English', 'Byt till svenska'));
b.addEventListener('click', () => { try { localStorage.setItem('web-lang', L('en', 'sv')); } catch { /* lagringen är avstängd */ } location.reload(); });
