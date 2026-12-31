// Inbjudningar för testare: ägaren skapar en kod på adminsidan och skickar den som länk till sina vänner.
// Den som loggar in med koden får fri tillgång upp till en viss kostnad, precis som när ägaren lägger till en e-postadress (usage.js).
//
//   invites/{kod}     { kr, max, uses, uids, note, at, expires, off }   uses minskar aldrig, även om ett konto tas bort
//                     kr = vad varje person högst får kosta. Saknas det (inbjudningar från före 31 dec 2026) gäller TEST_KR
//   inviteTries/{uid} { day, n }   felaktiga koder i dag
//
// Samlingarna nämns inte i databasreglerna och är därför stängda för alla utom servern.
// Skydd: koden är slumpad och har tio tecken, ett konto får gissa fel tio gånger per dygn, varje kod gäller för ett bestämt
// antal personer och går ut av sig själv. Den som redan har fri tillgång använder ingen plats.
import { randomInt } from 'node:crypto';
import { fail, TEST_KR, TEST_MAX } from './usage.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // utan tecken som liknar varandra
export const MAX_USES = 50, OPEN_DAYS = 30, TRIES = 10;
const DAY = 86400000;
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

export function makeInvites({ db, usage, now = () => Date.now() }) {
  const ref = (code) => db.collection('invites').doc(code), tries = (uid) => db.collection('inviteTries').doc(uid);
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date(now()));

  async function create({ kr = TEST_KR, max, note }) {
    if (!Number.isInteger(kr) || kr < 1 || kr > TEST_MAX) fail('invalid-argument', 'kr');
    if (!Number.isInteger(max) || max < 1 || max > MAX_USES) fail('invalid-argument', 'max');
    const code = Array.from({ length: 10 }, () => ABC[randomInt(ABC.length)]).join('');
    await ref(code).create({ kr, max, uses: 0, uids: [], note: String(note || '').trim().slice(0, 60), at: now(), expires: now() + OPEN_DAYS * DAY, off: false });
    return code;
  }
  const close = (code) => ref(cleanCode(code) || '-').update({ off: true }).catch((e) => { if (e.code === 5) fail('not-found', 'code'); throw e; });
  // Nyast först. kr = vad varje person högst får kosta.
  const list = async () => (await db.collection('invites').orderBy('at', 'desc').limit(30).get()).docs
    .map((d) => ({ code: d.id, kr: TEST_KR, ...d.data() }));

  // Svarar { until }. Nekar med code (finns inte), tries, closed, full eller used (kontot har redan använt koden, och testet är avslutat).
  async function join(uid, typed) {
    const code = cleanCode(typed);
    const got = await db.runTransaction(async (tx) => {
      const t = (await tx.get(tries(uid))).data(), n = t?.day === today() ? t.n : 0;
      if (n >= TRIES) return { no: 'tries' };
      const a = (await tx.get(db.collection('access').doc(uid))).data();
      const i = code ? (await tx.get(ref(code))).data() : null;
      if (!i) { tx.set(tries(uid), { day: today(), n: n + 1 }); return { no: 'code' }; }
      if (a?.test > now()) return { until: a.test };
      // Platsen är redan tagen av samma konto: ge tillgången om den inte hann läggas in, annars är den slut.
      if (i.uids.includes(uid)) return (await tx.get(db.collection('grants').doc(`test_${uid}_${code}`))).exists ? { no: 'used' } : { kr: i.kr };
      if (i.off || i.expires <= now()) return { no: 'closed' };
      if (i.uses >= i.max) return { no: 'full' };
      tx.update(ref(code), { uses: i.uses + 1, uids: [...i.uids, uid] });
      return { kr: i.kr };
    });
    if (got.no) fail(got.no === 'code' ? 'not-found' : 'failed-precondition', got.no);
    if (got.until) return { until: got.until };
    await usage.giveTest(uid, got.kr, `test_${uid}_${code}`);
    return { until: (await db.collection('access').doc(uid).get()).data().test };
  }

  // Kontot tas bort. Platsen är fortfarande använd.
  async function forget(uid) {
    for (const d of (await db.collection('invites').where('uids', 'array-contains', uid).get()).docs) {
      await db.runTransaction(async (tx) => { const i = (await tx.get(d.ref)).data(); tx.update(d.ref, { uids: i.uids.filter((u) => u !== uid) }); });
    }
    await tries(uid).delete();
  }
  return { create, close, list, join, forget };
}
