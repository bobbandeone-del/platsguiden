// Lägger upp sällskapsspelens betalda kort och priser i Firestore. Klistra in i konsolen på appens sida, inloggad som granskare.
// Välj spel.json (skapad av bygg.js) i rutan som öppnas. Priserna är i hela kronor med moms och måste vara godkända av Robert.
(async () => {
  const PRICES = { flaskan: 29, forfesten: 39, dejten: 39, vemljuger: 29, vemsade: 39 };
  const NAMES = { flaskan: 'Snurra flaskan', forfesten: 'Förfesten', dejten: 'Dejten', vemljuger: 'Vem ljuger?', vemsade: 'Vem sa det?' };
  const BUNDLE = { id: 'allaspel', title: 'Alla sällskapsspel', price: 99 };
  const file = await new Promise((ok) => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' }); i.onchange = () => ok(i.files[0]); i.click(); });
  const games = JSON.parse(await file.text());
  const { connect } = await import(document.querySelector('script[src^="app.js"]').src.replace(/app\.js.*/, performance.getEntriesByType('resource').map((r) => r.name.match(/cloud\.js\?v=\d+/)?.[0]).find((n) => n)));
  const { db, f } = await connect();
  for (const [id, g] of Object.entries(games)) {
    for (const l of ['sv', 'en']) await f.setDoc(f.doc(db, 'products', id, 'content', l), { cards: JSON.stringify(g[l]) });
    await f.setDoc(f.doc(db, 'products', id), { title: `Storiway: ${NAMES[id]}`, price: PRICES[id], total: g.total, status: 'live' });
  }
  await f.setDoc(f.doc(db, 'products', BUNDLE.id), { title: `Storiway: ${BUNDLE.title}`, price: BUNDLE.price, status: 'live' });
  console.log('Klart');
})();
