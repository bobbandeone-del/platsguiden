// Servern för adminsidan. En egen del (codebase "admin") som kan läggas upp för sig: "firebase deploy --only functions:admin".
// Den behöver inga hemligheter och rör varken Stripe eller Google-tjänsterna.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { error as logError } from 'firebase-functions/logger';
import { makeAdmin, AdminError } from './overview.js';
import { makeCount } from './count.js';

initializeApp();
const origins = process.env.FUNCTIONS_EMULATOR === 'true' ? true : ['https://storiway.com'];

// Översikten använder bara tidpunkterna. Namn och e-post skickas bara ut av adminAccounts, när ägaren fäller ut listan.
async function listUsers() {
  const out = [];
  let page;
  do {
    const r = await getAuth().listUsers(1000, page);
    for (const u of r.users) {
      const m = u.metadata;
      const created = Date.parse(m.creationTime);
      out.push({ uid: u.uid, name: u.displayName || '', email: u.email || '', created, seen: Math.max(created, Date.parse(m.lastSignInTime) || 0, Date.parse(m.lastRefreshTime) || 0) });
    }
    page = r.pageToken;
  } while (page);
  return out;
}

const admin = makeAdmin({ db: getFirestore(), listUsers });
const call = (fn) => onCall({ region: 'europe-north1', cors: origins, maxInstances: 2, timeoutSeconds: 60 }, async (r) => {
  if (!r.auth) throw new HttpsError('unauthenticated', 'login');
  try { await admin.guard(r.auth.uid); return await fn(r.data, r.auth.uid); } catch (e) {
    if (e instanceof AdminError) throw new HttpsError(e.code, e.reason);
    logError(e);
    throw new HttpsError('internal', 'error');
  }
});

export const adminOverview = call((d) => admin.overview({ test: d?.test === true }));
export const adminAccounts = call((d, uid) => admin.accounts(uid));
export const adminLedger = call((d) => admin.ledger(d));

// Appen säger till när den öppnas, och hur den används om man har sagt ja (rakna.js). Öppen för alla, även utan konto. IP-adressen läses inte och sparas inte här,
// men Google har den i serverns tekniska logg i 30 dagar, och det står i integritetspolicyn.
const counter = makeCount({ db: getFirestore(), inc: FieldValue.increment });
const appOrigins = process.env.FUNCTIONS_EMULATOR === 'true' ? true : ['https://bobbandeone-del.github.io', 'https://storiway.com'];
export const countOpen = onRequest({ region: 'europe-north1', cors: appOrigins, maxInstances: 1, timeoutSeconds: 10 }, async (req, res) => {
  if (req.method !== 'POST') return void res.status(405).end();
  try { res.status(await counter.hit((req.rawBody?.length ?? 0) > 6000 ? 'x' : req.rawBody?.toString('utf8') ?? '') ? 204 : 400).end(); } catch (e) { logError(e); res.status(500).end(); }
});
