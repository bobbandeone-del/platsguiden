// Körs mot Firestore-emulatorn: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { makeCheck } from '../check.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Kör bara mot emulatorn: sätt FIRESTORE_EMULATOR_HOST');
const projectId = 'demo-review';
initializeApp({ projectId });
const db = getFirestore(), T = 'tur123abc';
const get = async (path) => (await db.doc(path).get()).data();
const reason = (r) => (e) => e.reason === r;
let c, sent, answer, status, audio;
const good = { safe: true, reasons: [], where: '', text: 'Hej' };
const web = async (url, o) => {
  if (url.startsWith('https://ljud.test')) { audio.push([url, o.headers.authorization]); return new Response(Buffer.from('LJUD'), { headers: { 'content-type': 'audio/mp4' } }); }
  const b = JSON.parse(o.body); sent.push(b.contents[0].parts);
  const a = answer(b.contents[0].parts[0].text);
  if (status !== 200) return { ok: false, status };
  return { ok: true, status: 200, json: async () => a.raw || { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(a) }] } }] } };
};
const step = (id, over = {}) => ({ id, name: `Stopp ${id}`, story: 'Här låg ett torg.', img: false, aud: false, ch: null, ...over });
const save = (over = {}) => db.doc(`tours/${T}`).set({ title: 'Gamla stan', desc: 'En runda', owner: 'anna', ownerName: 'Anna', shared: true, review: 'none', updatedAt: 1, steps: [step('a'), step('b')], ...over });
const run = (uid = 'anna') => c.check(uid, { tour: T }, 'Bearer x');

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  sent = []; audio = []; status = 200; answer = () => good;
  c = makeCheck({ db, key: () => 'k', audioUrl: 'https://ljud.test', fetch: web });
  await db.doc('config/check').set({ on: true, dayCalls: 50, perUser: 20 });
  await save();
});

test('avstängd: inget skickas', async () => {
  await db.doc('config/check').delete();
  assert.deepEqual(await run(), { off: true }); assert.equal(sent.length, 0);
});
test('en ren tur släpps, och bara det som ändrats gås igenom igen', async () => {
  assert.equal((await run()).ok, true); assert.equal(sent.length, 3);
  assert.equal((await get(`tourchecks/${T}`)).updatedAt, 1);
  await save({ updatedAt: 2, steps: [step('a'), step('b', { story: 'Ny text' })] });
  assert.equal((await run()).ok, true); assert.equal(sent.length, 4); assert.equal((await get(`tourchecks/${T}`)).updatedAt, 2);
  await save({ updatedAt: 3, steps: [step('a')] }); await run();
  assert.equal(await get(`tourchecks/${T}/steps/b`), undefined);
});
test('ljud i delar, ljud i R2 och bild skickas med, och utskriften sparas', async () => {
  await save({ steps: [step('a', { aud: true, img: true }), step('b', { aud: true })] });
  const m = (id, data) => db.doc(`tours/${T}/media/${id}`).set({ data });
  await m('a_img', 'data:image/jpeg;base64,QUJD');
  await m('a_aud', 'parts:2:xy'); await m('a_aud_1', 'xy|data:audio/webm;codecs=opus;base64,QU'); await m('a_aud_2', 'xy|JD');
  await m('b_aud', `r2:anna/${T}/b-1`);
  assert.equal((await run()).ok, true);
  const a = sent.find((p) => p[0].text.includes('Stopp a')), b = sent.find((p) => p[0].text.includes('Stopp b'));
  assert.deepEqual(a.slice(1).map((p) => p.inline_data), [{ mime_type: 'image/jpeg', data: 'QUJD' }, { mime_type: 'audio/webm', data: 'QUJD' }]);
  assert.deepEqual(b[1].inline_data, { mime_type: 'audio/mp4', data: Buffer.from('LJUD').toString('base64') });
  assert.deepEqual(audio, [[`https://ljud.test/tours/${T}/b_aud`, 'Bearer x']]);
  assert.equal((await get(`tourchecks/${T}/steps/a`)).text, 'Hej');
});
test('anmärkning håller inne turen tills en granskare släpper den', async () => {
  answer = (x) => (x.includes('Stopp b') ? { safe: false, reasons: ['threat', 'påhittad'], where: '0:12', text: '' } : good);
  const r = await run(); assert.equal(r.ok, false); assert.deepEqual(r.reasons, { b: ['threat'] });
  await assert.rejects(c.clear('anna', { tour: T, updatedAt: 1 }), reason('admin'));
  await db.doc('admins/robert').set({});
  await assert.rejects(c.clear('robert', { tour: T, updatedAt: 9 }), reason('changed'));
  await c.clear('robert', { tour: T, updatedAt: 1 });
  assert.equal((await get(`tourchecks/${T}`)).ok, true);
  // Oförändrat steg som en person har godkänt stoppas inte igen, men ny text gör det.
  await save({ updatedAt: 2, title: 'Nytt namn' }); assert.equal((await run()).ok, true);
  await save({ updatedAt: 3, steps: [step('b', { story: 'Ändrat' })] }); assert.equal((await run()).ok, false);
});
test('osäkert utan orsak, stoppat av Google, fel hos Google och saknat ljud släpper aldrig igenom', async () => {
  answer = () => ({ ...good, safe: false }); assert.deepEqual((await run()).reasons.a, ['other']);
  await save({ title: 'B' }); answer = () => ({ raw: { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } } }); assert.deepEqual((await run()).reasons.card, ['other']);
  await save({ title: 'C' }); answer = () => ({ raw: { candidates: [{ finishReason: 'MAX_TOKENS' }] } }); const r = await run(); assert.deepEqual(r.reasons.card, ['no_ai']); assert.equal(r.retry, true);
  status = 429; answer = () => good; assert.equal((await run()).ok, false);
  status = 200; await save({ title: 'D', steps: [step('z', { aud: true })] }); assert.deepEqual((await run()).reasons, { z: ['no_ai'] });
});
test('taken gäller, och nästa försök fortsätter där det tog slut', async () => {
  await db.doc('config/check').set({ on: true, dayCalls: 50, perUser: 2 });
  const r = await run(); assert.equal(r.ok, false); assert.equal(sent.length, 2); assert.equal(Object.values(r.reasons).flat()[0], 'limit');
  await db.doc('config/check').set({ on: true, dayCalls: 50, perUser: 9 });
  assert.equal((await run()).ok, true); assert.equal(sent.length, 3);
});
test('ändras turen under tiden sparas inget resultat', async () => {
  answer = () => good; const p = run(); await new Promise((r) => setTimeout(r, 5));
  let done = false; answer = (x) => { if (!done) { done = true; } return good; };
  await db.doc(`tours/${T}`).update({ updatedAt: 7 });
  await p.then(async () => assert.equal((await get(`tourchecks/${T}`)).updatedAt, 7), (e) => assert.equal(e.reason, 'changed'));
});
test('fel person, privat tur, avgiften märks som använd, och glömska', async () => {
  await assert.rejects(run('bo'), reason('tour'));
  await save({ shared: false }); await assert.rejects(run(), reason('state'));
  await save(); await db.doc(`audiofees/${T}`).set({ owner: 'anna' }); await run(); assert.equal((await get(`audiofees/${T}`)).used, true);
  await c.forget('bo', { tour: T }); assert.ok(await get(`tourchecks/${T}`));
  await c.forget('anna', {}); assert.equal(await get(`tourchecks/${T}`), undefined); assert.equal(await get(`tourchecks/${T}/steps/a`), undefined);
});
