// AI:ns genomgång av turer (check.js). En egen del (codebase "review"): "firebase deploy --only functions:review".
// GEMINI_KEY ligger i Google Secret Manager och aldrig i koden.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { error as logError } from 'firebase-functions/logger';
import { makeCheck, CheckError } from './check.js';

initializeApp();
const KEY = defineSecret('GEMINI_KEY');
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';
const origins = emulated ? true : ['https://bobbandeone-del.github.io'];
const audioUrl = emulated ? 'http://127.0.0.1:8787/ljud' : 'https://storiway.com/ljud';
// Bara i test: en låtsas-Google på den egna datorn.
const fake = emulated && process.env.GOOGLE_FAKE_PORT;
const get = fake ? (url, o) => fetch(url.startsWith('https://generativelanguage') ? `http://127.0.0.1:${fake}/gemini` : url, o) : fetch;

let made = null;
const setup = () => (made ||= makeCheck({ db: getFirestore(), key: () => KEY.value(), audioUrl, fetch: get, log: logError }));
const call = (fn) => onCall({ region: 'europe-north1', secrets: [KEY], cors: origins, maxInstances: 4, concurrency: 4, memory: '1GiB', timeoutSeconds: 540 }, async (r) => {
  if (!r.auth) throw new HttpsError('unauthenticated', 'login');
  try { return await fn(setup(), r.auth.uid, r.data, r.rawRequest.headers.authorization); } catch (e) {
    if (e instanceof CheckError) throw new HttpsError(e.code, e.reason);
    logError(e);
    throw new HttpsError('internal', 'error');
  }
});

export const checkTour = call((c, uid, d, auth) => c.check(uid, d, auth));
export const clearTour = call((c, uid, d) => c.clear(uid, d));
export const forgetCheck = call((c, uid, d) => c.forget(uid, d));
