// Kartan som följer med en nedladdad tur. OpenStreetMaps kartbilder får inte sparas i förväg
// (operations.osmfoundation.org/policies/tiles), men kartans data är fri (ODbL). Därför hämtas gator, vatten och parker
// runt stoppen en gång från Overpass, och appen ritar kartan själv. Källan ska alltid stå på kartan: © OpenStreetMap.

const NEAR = 3; // km mellan två stopp: kortare än så hämtas alla gator emellan, annars bara de större vägarna
const R = 6371000, rad = Math.PI / 180;
const meters = (a, b) => R * Math.hypot((b[0] - a[0]) * rad, (b[1] - a[1]) * rad * Math.cos(a[0] * rad));
const at = (l) => l.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(',');

// pts = [[lat, lon], ...] i turens ordning
export function mapQuery(pts) {
  const runs = [[pts[0]]], far = [];
  for (let i = 1; i < pts.length; i++) {
    if (meters(pts[i - 1], pts[i]) / 1000 <= NEAR) runs.at(-1).push(pts[i]);
    else { far.push([pts[i - 1], pts[i]]); runs.push([pts[i]]); }
  }
  const ways = [], rels = [];
  for (const r of runs) {
    const a = `around:${r.length > 1 ? 350 : 500},${at(r)}`;
    ways.push(`way(${a})[highway][highway!~"^(proposed|construction|raceway|corridor)$"][footway!~"^(sidewalk|crossing)$"][service!~"^(parking_aisle|driveway)$"];`,
      `way(${a})[~"^(natural|waterway|leisure|railway)$"~"^(water|coastline|river|canal|park|garden|rail|tram)$"];`);
    rels.push(`rel(${a})[natural=water];`, `rel(${a})[leisure=park];`);
  }
  const km = far.reduce((s, [a, b]) => s + meters(a, b) / 1000, 0);
  const big = `^(motorway|trunk${km < 400 ? '|primary' : ''}${km < 80 ? '|secondary' : ''})$`;
  for (const l of far) ways.push(`way(around:${Math.round(Math.min(15000, Math.max(3000, meters(...l) * 0.15)))},${at(l)})[highway~"${big}"];`);
  // Stora vatten beskärs till området, annars följer hela Mälaren med.
  const lat = pts.map((p) => p[0]), lon = pts.map((p) => p[1]), m = 0.01, w = m / Math.cos(lat[0] * rad);
  const box = [Math.min(...lat) - m, Math.min(...lon) - w, Math.max(...lat) + m, Math.max(...lon) + w].map((v) => v.toFixed(4)).join(',');
  return `[out:json][timeout:60];(${ways.join('')});out tags geom;(${rels.join('')});out tags geom(${box});`;
}

// ---------- Från Overpass till en liten fil ----------

// Sorter: 0 motorväg, 1 större väg, 2 gata, 3 gång- och cykelväg, 4 vatten (yta), 5 vatten (linje), 6 park, 7 spår
const ROAD = { motorway: 0, trunk: 0, motorway_link: 0, trunk_link: 0, primary: 1, secondary: 1, primary_link: 1, secondary_link: 1, footway: 3, path: 3, cycleway: 3, steps: 3, track: 3, bridleway: 3, pedestrian: 2 };
function kindOf(t) {
  if (t.highway) return ROAD[t.highway] ?? 2;
  if (t.natural === 'water') return 4;
  if (t.natural === 'coastline' || t.waterway) return 5;
  return t.railway ? 7 : 6;
}
// Tar bort punkter som inte syns (Douglas-Peucker). tol i meter.
function thin(l, tol) {
  if (l.length < 3) return l;
  const keep = new Uint8Array(l.length), stack = [[0, l.length - 1]], k = Math.cos(l[0][0] * rad);
  keep[0] = keep[l.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), ay = l[a][0], ax = l[a][1] * k, dy = l[b][0] - ay, dx = l[b][1] * k - ax, d2 = dx * dx + dy * dy;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const py = l[i][0] - ay, px = l[i][1] * k - ax, u = d2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / d2)) : 0;
      const d = Math.hypot(px - u * dx, py - u * dy) * rad * R;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return l.filter((_, i) => keep[i]);
}
// Delarna av en strandlinje ligger var för sig i svaret. Här fogas de ihop, så att vattnet kan fyllas när linjen går runt.
function join(lines) {
  const key = (p) => `${p[0]},${p[1]}`, left = lines.map((l) => l.slice()), out = [];
  while (left.length) {
    let l = left.pop();
    for (let i = 0; i < left.length && key(l[0]) !== key(l.at(-1)); i++) {
      const o = left[i], end = key(l.at(-1)), start = key(l[0]);
      if (key(o[0]) === end) l = [...l, ...o.slice(1)];
      else if (key(o.at(-1)) === end) l = [...l, ...o.reverse().slice(1)];
      else if (key(o.at(-1)) === start) l = [...o, ...l.slice(1)];
      else if (key(o[0]) === start) l = [...o.reverse(), ...l.slice(1)];
      else continue;
      left.splice(i, 1); i = -1;
    }
    out.push(l);
  }
  return out;
}
// geom har null där linjen ligger utanför området
function split(geom) {
  const out = [[]];
  for (const p of geom || []) if (p) out.at(-1).push([p.lat, p.lon]); else if (out.at(-1).length) out.push([]);
  return out.filter((l) => l.length > 1);
}
// Svaret från Overpass => [[sort, namn, [lat, lon, dlat, dlon, ...]], ...] i hundratusendels grader
export function packMap(res) {
  const out = [], seen = new Set();
  const add = (kind, name, line) => {
    const closed = line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1];
    let k = kind;
    if (k === 4 && !closed) k = 5; // vattnet går ut ur området: rita stranden
    if (k === 6 && !closed) return;
    const l = thin(line, k <= 1 ? 6 : 2.5), n = [];
    if (l.length < 2) return;
    let y = 0, x = 0;
    for (const p of l) { const a = Math.round(p[0] * 1e5), b = Math.round(p[1] * 1e5); n.push(a - y, b - x); y = a; x = b; }
    out.push([k, name, n]);
  };
  for (const el of res.elements || []) {
    const id = `${el.type}${el.id}`, t = el.tags || {};
    if (seen.has(id) || t.tunnel === 'yes' || t['area:highway']) continue;
    seen.add(id);
    const kind = kindOf(t), name = String(t.highway || kind === 6 ? t.name || '' : '').slice(0, 60);
    if (el.type === 'way') for (const l of split(el.geometry)) add(kind, name, l);
    else if (el.type === 'relation') for (const l of join((el.members || []).filter((m) => m.type === 'way' && m.role !== 'inner').flatMap((m) => split(m.geometry)))) add(kind, name, l);
  }
  return out;
}

// ---------- Ritningen ----------

const COLOR = { ground: '#f3f0e8', water: '#a8d1e6', shore: '#7fb6d2', park: '#d3e6c4', rail: '#a3a3a3', path: '#a88f6e', edge: '#d3c8b6', road: '#ffffff', big: '#fbe3a4', motor: '#f3b45f', text: '#3b3a36' };
const WIDTH = { 0: [1.6, 9], 1: [1.2, 8], 2: [0.6, 6], 3: [0.5, 1.6] }; // bredd i pixlar vid zoom 11 och 17
const widthOf = (k, z) => { const [a, b] = WIDTH[k]; return Math.max(0.5, a * (b / a) ** ((z - 11) / 6)); };
const SIZE = 256, FONT = '600 11px system-ui, sans-serif';

// Från grader till världskartans koordinater 0..1 (Web Mercator), samma som kartbilderna använder.
function unpack(items) {
  return items.map(([k, name, n]) => {
    const pts = new Float64Array(n.length);
    let y = 0, x = 0, x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let i = 0; i < n.length; i += 2) {
      y += n[i]; x += n[i + 1];
      const s = Math.sin(y / 1e5 * rad), px = x / 1e5 / 360 + 0.5, py = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
      pts[i] = px; pts[i + 1] = py;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { k, name, pts, x0, y0, x1, y1 };
  });
}

let Layer = null;
// Ett lager för Leaflet. Ligger under OpenStreetMaps kartbilder, så det syns bara där de saknas.
export function mapLayer(L) {
  Layer ||= L.GridLayer.extend({
    setMap(items) { this.items = items?.length ? unpack(items) : null; this.names = {}; this.redraw(); return this; },
    // Gatunamnen placeras för hela kartan på en gång, så att de hänger ihop över rutornas kanter.
    labels(z, ctx) {
      if (this.names[z]) return this.names[z];
      const out = [], scale = SIZE * 2 ** z;
      ctx.font = FONT;
      for (const k of [0, 1, 2, 6, 3]) for (const it of this.items) {
        if (it.k !== k || !it.name || z < (k <= 1 ? 13 : k === 3 ? 17 : 15)) continue;
        const w = ctx.measureText(it.name).width;
        let best = 0, x = 0, y = 0, a = 0;
        if (k === 6) { if ((it.x1 - it.x0) * scale > w) { best = w; x = (it.x0 + it.x1) / 2 * scale; y = (it.y0 + it.y1) / 2 * scale; } } else for (let i = 2; i < it.pts.length; i += 2) {
          const ax = it.pts[i - 2] * scale, ay = it.pts[i - 1] * scale, bx = it.pts[i] * scale, by = it.pts[i + 1] * scale, d = Math.hypot(bx - ax, by - ay);
          if (d > best) { best = d; x = (ax + bx) / 2; y = (ay + by) / 2; a = Math.atan2(by - ay, bx - ax); }
        }
        if (best < w * 0.75) continue;
        if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
        const hw = Math.abs(Math.cos(a)) * w / 2 + 8, hh = Math.abs(Math.sin(a)) * w / 2 + 8;
        if (out.some((o) => (o.name === it.name && Math.hypot(o.x - x, o.y - y) < 260) || (Math.abs(o.x - x) < o.hw + hw && Math.abs(o.y - y) < o.hh + hh))) continue;
        out.push({ name: it.name, x, y, a, hw, hh });
      }
      return (this.names[z] = out);
    },
    createTile({ x, y, z }) {
      const c = document.createElement('canvas'), dpr = Math.min(3, window.devicePixelRatio || 1);
      c.width = c.height = SIZE * dpr;
      if (!this.items) return c;
      const g = c.getContext('2d'), n = 2 ** z, scale = SIZE * n, m = 12 / scale;
      g.scale(dpr, dpr);
      g.fillStyle = COLOR.ground; g.fillRect(0, 0, SIZE, SIZE);
      const here = this.items.filter((i) => i.x1 > x / n - m && i.x0 < (x + 1) / n + m && i.y1 > y / n - m && i.y0 < (y + 1) / n + m);
      const path = (kinds) => { g.beginPath(); for (const i of here) if (kinds.includes(i.k)) for (let j = 0; j < i.pts.length; j += 2) g[j ? 'lineTo' : 'moveTo'](i.pts[j] * scale - x * SIZE, i.pts[j + 1] * scale - y * SIZE); };
      const line = (kinds, color, w, dash = []) => { path(kinds); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
      g.lineJoin = 'round'; g.lineCap = 'round';
      path([6]); g.fillStyle = COLOR.park; g.fill();
      path([4]); g.fillStyle = COLOR.water; g.fill();
      line([4], COLOR.shore, 1); line([5], COLOR.shore, z > 14 ? 3 : 2);
      g.lineCap = 'butt'; line([7], COLOR.rail, z > 14 ? 2 : 1, [6, 3]); g.lineCap = 'round';
      if (z >= 14) line([3], COLOR.path, widthOf(3, z), [4, 3]);
      const roads = [[2, COLOR.road], [1, COLOR.big], [0, COLOR.motor]].filter(([k]) => k < 2 || z >= 12);
      for (const [k] of roads) line([k], COLOR.edge, widthOf(k, z) + 2);
      for (const [k, color] of roads) line([k], color, widthOf(k, z));
      g.setLineDash([]); g.textAlign = 'center'; g.textBaseline = 'middle';
      const names = this.labels(z, g);
      g.font = FONT;
      for (const l of names) {
        const px = l.x - x * SIZE, py = l.y - y * SIZE;
        if (px < -l.hw || px > SIZE + l.hw || py < -l.hh || py > SIZE + l.hh) continue;
        g.save(); g.translate(px, py); g.rotate(l.a);
        g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.strokeText(l.name, 0, 0);
        g.fillStyle = COLOR.text; g.fillText(l.name, 0, 0); g.restore();
      }
      return c;
    },
  });
  return new Layer({ maxZoom: 19, className: 'tur-own-map' });
}
