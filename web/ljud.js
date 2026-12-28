// Turernas inspelade röst i Cloudflare R2 (bindningen AUDIO). Uppspelning därifrån kostar ingenting, hur många som än lyssnar.
//   GET    /ljud/{tours|market}/{tur}/{steg}_aud   hämtar ljudet
//   PUT    /ljud/{tur}/{steg}_aud                  sparar ett klipp i den inloggades mapp och svarar med dess nyckel
//   DELETE /ljud/{tur}                             tar bort turens ljud, utom det som en publicerad tur fortfarande använder
//   DELETE /ljud                                   tar bort allt ljud på kontot
//
// Workern bestämmer aldrig själv vem som får lyssna. I Firestore ligger "r2:{nyckel}" där ljudet låg förut, och den som får läsa
// det dokumentet enligt firestore.rules får ljudet. Nyckeln är {uid}/{tur}/{steg}-{slump}, och turen i nyckeln måste stämma med
// adressen, så att ingen kan peka på någon annans ljud från en egen tur.
import { CONFIG, APP } from './config.js';

const MAX_FILE = 8e6, MAX_USER = 200e6; // byte
const TYPES = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/webm', 'audio/ogg'];
const TOUR = '[a-z0-9]{6,20}', MID = '[a-z0-9]{1,20}_aud';

class Stop extends Error { constructor(status) { super(String(status)); this.status = status; } }
const root = (env) => `${env.FIRESTORE || 'https://firestore.googleapis.com'}/v1/projects/${CONFIG.projectId}/databases/(default)/documents`;

// Läser som användaren själv. Ger texten i fältet data, eller null om dokumentet saknas eller inte får läsas.
async function pointer(env, auth, ...path) {
  const r = await fetch(`${root(env)}/${path.map(encodeURIComponent).join('/')}`, { headers: auth ? { authorization: auth } : {} });
  if (r.status === 404 || r.status === 403) return null;
  if (r.status === 401) throw new Stop(401);
  if (!r.ok) throw new Error(`Firestore ${r.status}`);
  return (await r.json()).fields?.data?.stringValue || null;
}
// Firestore kontrollerar inloggningen. Bara kontot självt får läsa users/{uid}, så ett svar betyder att uid stämmer.
async function whoIs(env, auth) {
  let uid = '';
  try { uid = JSON.parse(atob(auth.slice(7).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch { throw new Stop(401); }
  if (typeof uid !== 'string' || !/^[A-Za-z0-9]{6,128}$/.test(uid)) throw new Stop(401);
  const r = await fetch(`${root(env)}/users/${uid}?mask.fieldPaths=none`, { headers: { authorization: auth } });
  if (r.status !== 200 && r.status !== 404) throw r.status === 401 || r.status === 403 ? new Stop(401) : new Error(`Firestore ${r.status}`);
  return uid;
}
async function list(env, prefix) {
  const out = [];
  for (let cursor; ;) {
    const r = await env.AUDIO.list({ prefix, cursor });
    out.push(...r.objects);
    if (!r.truncated) return out;
    cursor = r.cursor;
  }
}
const drop = async (env, keys) => { for (let i = 0; i < keys.length; i += 1000) await env.AUDIO.delete(keys.slice(i, i + 1000)); };
// De klipp för turen som ingen av skaparens två versioner använder längre.
async function unused(env, auth, uid, tour, objects) {
  const mids = [...new Set(objects.map((o) => `${o.key.split('/')[2].split('-')[0]}_aud`))], used = new Set();
  await Promise.all(mids.flatMap((m) => ['tours', 'market'].map(async (c) => { const p = await pointer(env, auth, c, tour, 'media', m); if (p?.startsWith('r2:')) used.add(p.slice(3)); })));
  return objects.filter((o) => !used.has(o.key)).map((o) => o.key);
}

async function read(env, auth, col, tour, mid) {
  const p = await pointer(env, auth, col, tour, 'media', mid);
  const key = p?.startsWith('r2:') ? p.slice(3) : '';
  if (key.split('/')[1] !== tour) throw new Stop(404);
  const o = await env.AUDIO.get(key);
  if (!o) throw new Stop(404);
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'audio/mpeg', 'content-length': String(o.size), 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
}
async function save(env, auth, req, tour, mid) {
  const type = (req.headers.get('content-type') || '').split(';')[0], size = Number(req.headers.get('content-length'));
  if (!TYPES.includes(type)) throw new Stop(415);
  if (!(size > 0)) throw new Stop(411);
  if (size > MAX_FILE) throw new Stop(413);
  const uid = await whoIs(env, auth);
  let all = await list(env, `${uid}/`);
  const old = await unused(env, auth, uid, tour, all.filter((o) => o.key.startsWith(`${uid}/${tour}/${mid.slice(0, -4)}-`)));
  if (old.length) { await drop(env, old); all = all.filter((o) => !old.includes(o.key)); }
  if (all.reduce((a, o) => a + o.size, 0) + size > MAX_USER) throw new Stop(507);
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_FILE) throw new Stop(413);
  const key = `${uid}/${tour}/${mid.slice(0, -4)}-${crypto.randomUUID()}`;
  await env.AUDIO.put(key, body, { httpMetadata: { contentType: type } });
  return Response.json({ key });
}

export async function audio(req, env) {
  const url = new URL(req.url), origin = req.headers.get('origin') || '';
  const ok = [new URL(APP).origin, 'https://storiway.com', ...(env.TEST_ORIGIN ? [env.TEST_ORIGIN] : [])].includes(origin);
  const cors = ok ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const auth = /^Bearer \S+$/.test(req.headers.get('authorization') || '') ? req.headers.get('authorization') : '';
  let res;
  try {
    if (!env.AUDIO) throw new Stop(503); // lagringen är inte påslagen
    const get = new RegExp(`^/ljud/(tours|market)/(${TOUR})/(${MID})$`).exec(url.pathname);
    const put = new RegExp(`^/ljud/(${TOUR})/(${MID})$`).exec(url.pathname);
    const del = new RegExp(`^/ljud(?:/(${TOUR}))?$`).exec(url.pathname);
    if (req.method === 'GET' && get) res = await read(env, auth, ...get.slice(1));
    else if (!auth) throw new Stop(401);
    else if (req.method === 'PUT' && put) res = await save(env, auth, req, ...put.slice(1));
    else if (req.method === 'DELETE' && del) {
      const uid = await whoIs(env, auth), all = await list(env, del[1] ? `${uid}/${del[1]}/` : `${uid}/`);
      await drop(env, del[1] ? await unused(env, auth, uid, del[1], all) : all.map((o) => o.key));
      res = new Response(null, { status: 204 });
    } else throw new Stop(404);
  } catch (e) {
    if (!(e instanceof Stop)) console.error(e);
    res = new Response(null, { status: e.status || 502 });
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
  return out;
}
