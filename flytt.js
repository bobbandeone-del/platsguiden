// Flytten från den gamla adressen till storiway.com. Laddas först i index.html och gör inget på storiway.com.
// Den som har sparat något på gamla adressen får flytta med det (flytt.html). Alla andra skickas direkt vidare.
(() => {
  const MOVE_ON = false; // slås på när storiway.com är igång
  if (!MOVE_ON || location.hostname !== 'bobbandeone-del.github.io' || !navigator.onLine) return;
  let has = false, later = false;
  try {
    has = !localStorage.getItem('moved') && ['welcomed', 'cloud-uid', 'google-key', 'ai-key', 'favs', 'own-pois', 'my-tours', 'visits'].some((k) => localStorage.getItem(k));
    later = !!sessionStorage.getItem('flytt-visad');
    // Frågan visas en gång per besök. Det hindrar också en rundgång om nätet försvinner på vägen.
    if (has) sessionStorage.setItem('flytt-visad', '1');
  } catch { /* lagringen är avstängd: inget att flytta */ }
  if (has && later) return;
  location.replace((has ? 'flytt.html' : 'https://storiway.com/') + location.search);
})();
