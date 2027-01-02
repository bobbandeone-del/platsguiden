// Den automatiska granskningen av platser. En egen del (codebase "places"): "firebase deploy --only functions:places".
// GEMINI_KEY ligger i Google Secret Manager och aldrig i koden.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import { error as logError } from 'firebase-functions/logger';
import { makeChecker } from './check.js';
import { makeReportChecker } from './reports.js';

initializeApp();
const KEY = defineSecret('GEMINI_KEY');
const verified = async (uid) => (await getAuth().getUser(uid)).emailVerified === true;

export const checkPlace = onDocumentCreated({ document: 'submissions/{id}', region: 'europe-north1', secrets: [KEY], maxInstances: 2, timeoutSeconds: 120 }, async (e) => {
  const checker = makeChecker({ db: getFirestore(), verified, key: () => KEY.value(), log: logError });
  // Går något fel ligger platsen kvar som 'pending', och då avgör en person.
  try { await checker.check(e.params.id); } catch (err) { logError(err); }
});

// Felrapporter. Går något fel ligger rapporten kvar som förut, utan omdöme.
export const checkReport = onDocumentCreated({ document: 'reports/{id}', region: 'europe-north1', secrets: [KEY], maxInstances: 1, timeoutSeconds: 300 }, async (e) => {
  try { await makeReportChecker({ db: getFirestore(), key: () => KEY.value(), log: logError }).check(e.params.id); } catch (err) { logError(err); }
});
