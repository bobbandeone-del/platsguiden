// Servern för försäljning av turer (sales.js) och för betald röst och AI (usage.js, ai.js). Startas inte av webbappen; läggs upp med "firebase deploy --only functions".
// Hemligheterna ligger i Google Secret Manager och aldrig i koden: STRIPE_KEY, STRIPE_WEBHOOK, GEMINI_KEY och RESEND_KEY
// (mejltjänsten Resend). Sätt RESEND_KEY till "nej" så länge tjänsten inte finns, då skickas inga mejl.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { error as logError } from 'firebase-functions/logger';
import { GoogleAuth } from 'google-auth-library';
import Stripe from 'stripe';
import { makeSales, SalesError } from './sales.js';
import { makeUsage, UsageError } from './usage.js';
import { makeAI } from './ai.js';
import { makeInvites } from './invites.js';
import { makePasses } from './passes.js';

initializeApp();
const KEY = defineSecret('STRIPE_KEY'), HOOK = defineSecret('STRIPE_WEBHOOK'), MAIL = defineSecret('RESEND_KEY');
const region = 'europe-north1';
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';
const appUrl = emulated ? 'http://127.0.0.1:8123/' : 'https://bobbandeone-del.github.io/platsguiden/';
const origins = emulated ? true : ['https://bobbandeone-del.github.io', 'https://storiway.com'];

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
  try { await setup().sales.event(e); await setupPasses().event(e); res.send('ok'); } catch (err) { logError(err); res.status(500).send('error'); }
});

// Cloud Scheduler finns inte i europe-north1, därför en annan region för just den här.
export const payCreators = onSchedule({ schedule: '0 6 * * *', timeZone: 'Europe/Stockholm', region: 'europe-west1', secrets: [KEY, MAIL], timeoutSeconds: 540, maxInstances: 1 }, async () => {
  const jobs = await Promise.allSettled([setupPasses().settle(), setup().sales.payout({ create: new Intl.DateTimeFormat('en', { day: 'numeric', timeZone: 'Europe/Stockholm' }).format(new Date()) === '1' })]);
  const failed = jobs.filter((j) => j.status === 'rejected').map((j) => j.reason);
  if (failed.length) throw new AggregateError(failed, 'Den dagliga körningen');
});

// ---------- Betald röst och AI ----------

const GEMINI = defineSecret('GEMINI_KEY');
let paid = null;
function setupPaid() {
  if (paid) return paid;
  const google = new GoogleAuth({ scopes: 'https://www.googleapis.com/auth/cloud-platform' });
  const usage = makeUsage({ db: getFirestore() }), invites = makeInvites({ db: getFirestore(), usage });
  // Bara i test: en låtsas-Google på den egna datorn.
  if (emulated && process.env.GOOGLE_FAKE_PORT) {
    const fake = (url, o) => fetch(`http://127.0.0.1:${process.env.GOOGLE_FAKE_PORT}/${url}`, o);
    return (paid = { usage, invites, ai: makeAI({ usage, key: () => 'x', token: async () => 'x', project: 'x', fetch: fake }) });
  }
  paid = { usage, invites, ai: makeAI({ usage, key: () => GEMINI.value(), token: () => google.getAccessToken(), project: process.env.GCLOUD_PROJECT }) };
  return paid;
}
const paidCall = (secrets, fn) => onCall({ region, secrets, cors: origins, maxInstances: 5, timeoutSeconds: 60 }, async (r) => {
  if (!r.auth) throw new HttpsError('unauthenticated', 'login');
  try { return await fn(setupPaid(), { uid: r.auth.uid, verified: r.auth.token.email_verified === true, email: r.auth.token.email }, r.data); } catch (e) {
    if (e instanceof UsageError) throw new HttpsError(e.code, e.reason);
    logError(e);
    throw new HttpsError('internal', 'error');
  }
});

export const aiText = paidCall([GEMINI], (s, u, d) => s.ai.generate(u, d));
export const aiSpeak = paidCall([], (s, u, d) => s.ai.speak(u, d));
export const aiTranslate = paidCall([], (s, u, d) => s.ai.translate(u, d));

// Respass och Premium. Använder samma Stripe-konto och samma webhook som turerna.
let passes = null;
function setupPasses() {
  const userExists = (uid) => getAuth().getUser(uid).then(() => true, (e) => { if (e.code === 'auth/user-not-found') return false; throw e; });
  return passes ||= makePasses({ db: getFirestore(), stripe: setup().stripe, usage: setupPaid().usage, appUrl, live: !KEY.value().includes('_test_'), userExists });
}
export const buyPass = paidCall([KEY], (s, u, d) => setupPasses().checkout(u, u.email, d));
export const managePass = paidCall([KEY], (s, u) => setupPasses().manage(u));
export const regretPass = paidCall([KEY], (s, u, d) => setupPasses().regret(u, d?.what));
export const forgetPass = paidCall([KEY], async (s, u) => { await s.invites.forget(u.uid); return setupPasses().forget(u); });

// När kontot tas bort och köp av respass inte är upplagda (annars forgetPass).
export const forgetAccess = paidCall([], async (s, u) => { await s.invites.forget(u.uid); await s.usage.forget(u.uid); return { ok: true }; });

// Testare med fri tillgång. Bara ägaren, från adminsidan (web/admin-testare.js):
// { do: 'list' }, { do: 'give', email, kr }, { do: 'end', uid }, { do: 'invite', kr, max, note } eller { do: 'close', code }.
// Svarar alltid med listorna över testare och inbjudningar.
export const testers = paidCall([], async (s, u, d) => {
  if ((await getFirestore().collection('admins').doc(u.uid).get()).data()?.owner !== true) throw new UsageError('permission-denied', 'owner');
  if (d?.do === 'give') {
    const to = await getAuth().getUserByEmail(String(d.email || '').trim()).catch((e) => { if (['auth/user-not-found', 'auth/invalid-email'].includes(e.code)) throw new UsageError('not-found', 'user'); throw e; });
    await s.usage.giveTest(to.uid, d.kr);
  } else if (d?.do === 'end') await s.usage.endTest(String(d.uid));
  else if (d?.do === 'close') await s.invites.close(d.code);
  const code = d?.do === 'invite' ? await s.invites.create(d) : undefined;
  const [list, invites] = [await s.usage.listTests(), await s.invites.list()];
  const uids = [...new Set([...list.map((x) => x.uid), ...invites.flatMap((i) => i.uids)])], email = {};
  for (let i = 0; i < uids.length; i += 100) for (const v of (await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })))).users) email[v.uid] = v.email || '';
  return { code, list: list.map((x) => ({ ...x, email: email[x.uid] || '' })), invites: invites.map(({ uids: who, ...i }) => ({ ...i, users: who.map((uid) => ({ uid, email: email[uid] || '' })) })) };
});

// Den som har fått en inbjudan löser in koden (testa.js i appen).
export const joinTest = paidCall([], (s, u, d) => s.invites.join(u.uid, d?.code));
