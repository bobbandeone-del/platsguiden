// Servern för försäljning av turer (se sales.js). Startas inte av webbappen; läggs upp med "firebase deploy --only functions".
// Hemligheterna ligger i Google Secret Manager och aldrig i koden: STRIPE_KEY, STRIPE_WEBHOOK och RESEND_KEY
// (mejltjänsten Resend). Sätt RESEND_KEY till "nej" så länge tjänsten inte finns, då skickas inga mejl.
import { getAuth } from 'firebase-admin/auth';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { error as logError } from 'firebase-functions/logger';
import Stripe from 'stripe';
import { makeSales, SalesError } from './sales.js';

initializeApp();
const KEY = defineSecret('STRIPE_KEY'), HOOK = defineSecret('STRIPE_WEBHOOK'), MAIL = defineSecret('RESEND_KEY');
const region = 'europe-north1';
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';
const appUrl = emulated ? 'http://127.0.0.1:8123/' : 'https://bobbandeone-del.github.io/platsguiden/';
const origins = emulated ? true : ['https://bobbandeone-del.github.io'];

// Samma id skickas bara en gång, även om svaret kom bort.
async function send({ id, from, to, subject, text }) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${MAIL.value()}`, 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ from, to: [to], subject, text }) });
  if (!r.ok) throw new Error(`Mejlet gick inte iväg: ${r.status}`);
}
const emailOf = async (uid) => (await getAuth().getUser(uid).catch((e) => { if (e.code === 'auth/user-not-found') return null; throw e; }))?.email || null;

let made = null;
function setup() {
  if (made) return made;
  // Bara i test: en låtsas-Stripe på den egna datorn.
  const fake = emulated && process.env.STRIPE_FAKE_PORT ? { host: '127.0.0.1', port: process.env.STRIPE_FAKE_PORT, protocol: 'http' } : {};
  const stripe = new Stripe(KEY.value(), { maxNetworkRetries: 2, ...fake });
  made = { stripe, sales: makeSales({ db: getFirestore(), stripe, appUrl, live: !KEY.value().includes('_test_'), emailOf, send: MAIL.value().startsWith('re_') ? send : null }) };
  return made;
}

// Bara inloggade. Fel som användaren kan göra något åt skickas som en kort orsak, övriga loggas.
const call = (fn) => onCall({ region, secrets: [KEY, MAIL], cors: origins, maxInstances: 5, timeoutSeconds: 120 }, async (r) => {
  if (!r.auth) throw new HttpsError('unauthenticated', 'login');
  try { return await fn(setup().sales, r.auth, r.data); } catch (e) {
    if (e instanceof SalesError) throw new HttpsError(e.code, e.reason);
    logError(e);
    throw new HttpsError('internal', 'error');
  }
});

export const buyTour = call((s, a, d) => s.checkout(a.uid, d));
export const openTour = call((s, a, d) => s.open(a.uid, d));
export const regretTour = call((s, a, d) => s.regret(a.uid, d));
export const redeemGift = call((s, a, d) => s.redeem(a.uid, d));
export const forgetMe = call((s, a) => s.forget(a.uid));
export const connectSeller = call((s, a, d) => s.connect(a.uid, a.token.email, d));
export const sellerEarnings = call((s, a) => s.earnings(a.uid));
export const stopTour = call((s, a, d) => s.stop(a.uid, d));

export const stripeEvents = onRequest({ region, secrets: [KEY, HOOK, MAIL], maxInstances: 5 }, async (req, res) => {
  let e;
  try { e = setup().stripe.webhooks.constructEvent(req.rawBody, req.headers['stripe-signature'], HOOK.value()); } catch { res.status(400).send('signature'); return; }
  // Vid fel svarar servern 500, och då skickar Stripe händelsen igen.
  try { await setup().sales.event(e); res.send('ok'); } catch (err) { logError(err); res.status(500).send('error'); }
});

// Cloud Scheduler finns inte i europe-north1, därför en annan region för just den här.
export const payCreators = onSchedule({ schedule: '0 6 * * *', timeZone: 'Europe/Stockholm', region: 'europe-west1', secrets: [KEY, MAIL], timeoutSeconds: 540, maxInstances: 1 }, async () => {
  await setup().sales.payout({ create: new Intl.DateTimeFormat('en', { day: 'numeric', timeZone: 'Europe/Stockholm' }).format(new Date()) === '1' });
});
