// Servern för adminsidan. En egen del (codebase "admin") som kan läggas upp för sig: "firebase deploy --only functions:admin".
// Den behöver inga hemligheter och rör varken Stripe eller Google-tjänsterna.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { error as logError } from 'firebase-functions/logger';
import { makeAdmin, AdminError } from './overview.js';

initializeApp();
const origins = process.env.FUNCTIONS_EMULATOR === 'true' ? true : ['https://storiway.com'];

// Bara tidpunkterna behövs, aldrig namn eller e-post.
async function listUsers() {
  const out = [];
  let page;
  do {
    const r = await getAuth().listUsers(1000, page);
    for (const { metadata: m } of r.users) {
      const created = Date.parse(m.creationTime);
      out.push({ created, seen: Math.max(created, Date.parse(m.lastSignInTime) || 0, Date.parse(m.lastRefreshTime) || 0) });
    }
    page = r.pageToken;
  } while (page);
  return out;
}

const admin = makeAdmin({ db: getFirestore(), listUsers });
const call = (fn) => onCall({ region: 'europe-north1', cors: origins, maxInstances: 2, timeoutSeconds: 60 }, async (r) => {
  if (!r.auth) throw new HttpsError('unauthenticated', 'login');
  try { await admin.guard(r.auth.uid); return await fn(r.data); } catch (e) {
    if (e instanceof AdminError) throw new HttpsError(e.code, e.reason);
    logError(e);
    throw new HttpsError('internal', 'error');
  }
});

export const adminOverview = call((d) => admin.overview({ test: d?.test === true }));
export const adminLedger = call((d) => admin.ledger(d));
