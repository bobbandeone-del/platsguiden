// Koppling till Firebase för de sidor på storiway.com där man är inloggad.
import { CONFIG } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
export async function connect(lang) {
  const [appM, a, f] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${SDK}/firebase-${m}.js`)));
  const app = appM.initializeApp(CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  auth.languageCode = lang;
  // Bara för test på utvecklarens dator, precis som i cloud.js.
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !!localStorage.getItem('fb-emu');
  if (local) {
    a.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    f.connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
  return { auth, db, a, f, local };
}
