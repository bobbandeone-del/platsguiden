// Kameraläget i spel: föremål i 3D som ligger på platsen när man tittar genom telefonen.
//   Bilden från kameran ligger underst och föremålen ritas ovanpå. Telefonens gyro och kompass styr vart man tittar.
//   Det fungerar i webbläsaren på både Android och iPhone, men telefonen vet inte hur man går: föremålen ligger
//   åt rätt håll och på fast avstånd, och man kan inte gå runt dem. Det kräver en riktig app (ARCore/ARKit).
//   Utan kamera eller gyro (t.ex. på dator) drar man med fingret eller musen för att se sig om.
//   Världen: -Z är norr, +X är öster, marken är y = 0.

let G = null; // three.js, hämtas först när det behövs
export const preloadAR = () => (G ? Promise.resolve(G) : import('./vendor/three/three.min.js?v=1').then((m) => (G = m)));

// [nyckel, namn, symbol, svävar]
export const AR_ITEMS = [
  ['body', 'Lik under lakan', '⚰️'], ['outline', 'Kritkontur', '🚷'], ['knife', 'Kniv', '🔪'], ['steps', 'Fotspår', '👣'],
  ['note', 'Lapp', '📝', true], ['photo', 'Ditt eget foto', '🖼️', true], ['key', 'Gammal nyckel', '🗝️', true], ['bottle', 'Flaskpost', '🍾'],
  ['chest', 'Skattkista', '🧰'], ['gem', 'Ädelsten', '💎', true], ['ghost', 'Spöke', '👻', true],
];
export const arItem = (k) => AR_ITEMS.find((a) => a[0] === k) || AR_ITEMS[0];
const floats = (k) => !!arItem(k)[3];

const EYE = 1.5, RAD = Math.PI / 180;
const wrap = (d) => ((d % 360) + 540) % 360 - 180; // -180..180

// ---------- Föremålen ----------

const mat = (color, o = {}) => new G.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function mesh(geo, m, x = 0, y = 0, z = 0) {
  const a = new G.Mesh(geo, m); a.position.set(x, y, z); a.castShadow = true; a.receiveShadow = true; return a;
}
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new G.CanvasTexture(c); t.colorSpace = G.SRGBColorSpace; t.anisotropy = 8; return t;
}
// En målad yta som ligger på marken
function decal(w, d, px, paint) {
  const m = new G.Mesh(new G.PlaneGeometry(w, d), new G.MeshBasicMaterial({ map: canvasTex(px, Math.round(px * d / w), paint), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.006; return m;
}
// Numrerad skylt som polisen ställer ut
function marker(n, x, z) {
  const g = new G.Group();
  const tex = canvasTex(128, 128, (c) => { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#111'; c.font = '800 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 64, 70); });
  const m = new G.MeshStandardMaterial({ map: tex, roughness: 0.7, side: G.DoubleSide });
  for (const s of [1, -1]) { const p = mesh(new G.PlaneGeometry(0.17, 0.19), m, 0, 0.09, s * 0.035); p.rotation.x = -s * 0.36; if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  g.position.set(x, 0, z); return g;
}
function wrapText(c, text, max) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    // Språk utan mellanslag bryts var som helst
    for (const w of para.includes(' ') ? para.split(/(?<= )/) : [...para]) { if (line && c.measureText(line + w).width > max) { out.push(line); line = w; } else line += w; }
    out.push(line);
  }
  return out;
}

const BUILD = {
  body() {
    const g = new G.Group();
    // Kroppen är några runda former; lakanet är en yta som sjunker ner över dem.
    const parts = [[-0.86, 0, -0.8, 0, 0.13], [-0.6, 0, -0.1, 0, 0.21], [-0.1, 0, 0.1, 0, 0.18], [0.1, 0.09, 0.95, 0.17, 0.1], [0.1, -0.09, 0.95, -0.13, 0.1], [-0.55, 0.24, 0, 0.36, 0.075], [-0.55, -0.24, -0.05, -0.27, 0.075]];
    const height = (x, z) => {
      let sum = 0;
      for (const [x1, z1, x2, z2, r] of parts) {
        const dx = x2 - x1, dz = z2 - z1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz)));
        const u = Math.hypot(x - x1 - t * dx, z - z1 - t * dz) / r;
        const h = r * 1.45 * (u < 1 ? Math.sqrt(1 - 0.8 * u * u) : 0.447 * Math.exp(-(u - 1) * 2.8));
        sum += h ** 6;
      }
      const fold = 0.007 * Math.sin(x * 19 + z * 31) + 0.006 * Math.sin(z * 47 - x * 13) + 0.004 * Math.sin(x * 61 + Math.sin(z * 23) * 2);
      return Math.max(0.004, sum ** (1 / 6) + fold * Math.min(1, sum ** (1 / 6) * 14));
    };
    const geo = new G.PlaneGeometry(2.25, 1.15, 120, 64); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), z = p.getZ(i);
      const ex = Math.abs(x) / 1.125, ez = Math.abs(z) / 0.575;
      if (ex > 0.99 || ez > 0.99) { x *= 1 + 0.02 * Math.sin(z * 17); z *= 1 + 0.05 * Math.sin(x * 11 + 1); }
      p.setXYZ(i, x, height(x, z), z);
    }
    geo.computeVertexNormals();
    g.add(mesh(geo, mat('#aeaba3', { roughness: 0.95, side: G.DoubleSide })));
    for (const z of [0.17, -0.13]) { const s = mesh(new G.CapsuleGeometry(0.05, 0.13, 6, 14), mat('#231a16', { roughness: 0.35 }), 1.16, 0.1, z); s.rotation.z = -0.25; g.add(s); }
    g.add(marker(1, -0.5, 0.78), marker(2, 0.75, 0.66));
    g.rotation.y = 0.45;
    return g;
  },
  outline() {
    const g = new G.Group();
    g.add(decal(2, 1.3, 1024, (c, w) => {
      const s = w / 200;
      c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round';
      // En figur av tjocka streck; insidan suddas så att bara kanten blir kvar.
      const limbs = [['M30 62h1', 25], ['M42 63L58 64', 11], ['M62 66L106 70', 31], ['M62 56L50 34L68 18', 13], ['M66 78L82 102L66 116', 13], ['M106 66L146 50L184 62', 16], ['M106 76L148 88L186 84', 16], ['M186 62l3-9', 11], ['M188 84l3 9', 11]];
      const figure = (grow) => { for (const [d, t] of limbs) { c.lineWidth = t + grow; c.stroke(new Path2D(d)); } };
      c.strokeStyle = '#fff'; figure(3);
      c.globalCompositeOperation = 'destination-out'; figure(-3);
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.5)';
      for (let i = 0; i < 1500; i++) c.fillRect(Math.random() * 200, Math.random() * 130, 0.8, 0.8); // kritan är ojämn
    }));
    g.add(marker(1, -0.75, 0.6), marker(2, 0.65, 0.55), marker(3, 0.15, -0.62));
    return g;
  },
  knife() {
    const g = new G.Group(), k = new G.Group();
    g.add(decal(0.9, 0.6, 512, (c, w, h) => {
      c.fillStyle = 'rgba(120,8,12,.88)';
      for (const [x, y, r] of [[0.36, 0.5, 0.13], [0.45, 0.42, 0.1], [0.3, 0.58, 0.08], [0.62, 0.3, 0.025], [0.68, 0.24, 0.014], [0.2, 0.75, 0.02], [0.55, 0.68, 0.03], [0.74, 0.42, 0.011]]) { c.beginPath(); c.ellipse(x * w, y * h, r * w, r * w * 0.85, x * 5, 0, 7); c.fill(); }
    }));
    const s = new G.Shape(); s.moveTo(0, -0.025); s.lineTo(0.3, -0.025); s.quadraticCurveTo(0.4, -0.01, 0.42, 0.03); s.lineTo(0, 0.03); s.closePath();
    const steel = mat('#dfe5ea', { metalness: 0.85, roughness: 0.22 });
    const blade = mesh(new G.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003 }), steel);
    const grip = mesh(new G.CapsuleGeometry(0.024, 0.15, 6, 14), mat('#2b1b12', { roughness: 0.45 }), -0.1, 0.002, 0.004); grip.rotation.z = Math.PI / 2;
    const guard = mesh(new G.BoxGeometry(0.014, 0.085, 0.034), steel, 0, 0.002, 0.004);
    k.add(blade, grip, guard); k.rotation.x = -Math.PI / 2; k.position.y = 0.03; k.rotation.z = 0.5; k.scale.setScalar(1.35);
    g.add(k, marker(3, 0.52, 0.12));
    return g;
  },
  steps() {
    const g = new G.Group();
    g.add(decal(1.1, 2.6, 512, (c, w, h) => {
      c.fillStyle = 'rgba(35,20,14,.85)';
      for (let i = 0; i < 6; i++) {
        c.save(); c.translate(w * (i % 2 ? 0.66 : 0.38) + Math.sin(i) * 12, h * (0.92 - i * 0.165)); c.rotate((i % 2 ? 1 : -1) * 0.12); c.globalAlpha = 1 - i * 0.1;
        c.beginPath(); c.ellipse(0, -34, 27, 44, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, 42, 21, 25, 0, 0, 7); c.fill();
        c.globalCompositeOperation = 'destination-out'; for (let j = -66; j < 62; j += 14) c.fillRect(-30, j, 60, 4);
        c.restore();
      }
    }));
    return g;
  },
  note({ text }) {
    const geo = new G.PlaneGeometry(0.62, 0.78, 16, 20), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.05 * Math.sin(y * 4) * x + 0.35 * Math.max(0, x + y - 0.42) ** 1.5 + 0.02 * Math.cos(y * 6)); }
    geo.computeVertexNormals();
    const tex = canvasTex(620, 780, (c, w, h) => {
      const bg = c.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, 520); bg.addColorStop(0, '#fbf1d3'); bg.addColorStop(1, '#d9bf86'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(120,90,40,.22)'; for (const y of [260, 520]) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 5); c.stroke(); }
      c.fillStyle = '#2c2433'; c.textBaseline = 'middle';
      let size = 62, lines = [];
      for (; size > 20; size -= 4) { c.font = `${size}px "Bradley Hand","Segoe Print","Noteworthy","Dancing Script",cursive`; lines = wrapText(c, text || '…', w - 100); if (lines.length * size * 1.3 < h - 110) break; }
      lines.forEach((l, i) => c.fillText(l, 50, h / 2 + (i - (lines.length - 1) / 2) * size * 1.3));
    });
    const g = new G.Group(); g.add(mesh(geo, new G.MeshStandardMaterial({ map: tex, roughness: 0.9, side: G.DoubleSide }), 0, 1.25, 0)); g.userData.sway = 0.18; return g;
  },
  photo({ photo }) {
    const g = new G.Group(), f = new G.Group();
    f.add(mesh(new G.BoxGeometry(0.8, 0.94, 0.02), mat('#fbfaf6', { roughness: 0.8 })));
    const m = new G.MeshBasicMaterial({ color: '#7d8a90' });
    const pic = new G.Mesh(new G.PlaneGeometry(0.7, 0.7), m); pic.position.set(0, 0.07, 0.012); f.add(pic);
    if (photo) new G.TextureLoader().load(photo, (t) => { // fyller rutan utan att bilden trycks ihop
      const r = t.image.width / t.image.height; t.colorSpace = G.SRGBColorSpace;
      t.repeat.set(Math.min(1, 1 / r), Math.min(1, r)); t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2);
      m.map = t; m.color.set('#fff'); m.needsUpdate = true;
    });
    f.position.y = 1.25; f.rotation.z = -0.05; g.add(f); g.userData.sway = 0.15; return g;
  },
  key() {
    const g = new G.Group(), k = new G.Group(), gold = mat('#e2ad3b', { metalness: 0.9, roughness: 0.25 });
    k.add(mesh(new G.TorusGeometry(0.11, 0.024, 12, 32), gold, 0, 0.3, 0), mesh(new G.CylinderGeometry(0.022, 0.022, 0.42, 14), gold, 0, -0.02, 0), mesh(new G.TorusGeometry(0.03, 0.012, 8, 20), gold, 0, 0.17, 0));
    for (const [y, w] of [[-0.19, 0.1], [-0.12, 0.075]]) k.add(mesh(new G.BoxGeometry(w, 0.035, 0.025), gold, w / 2 + 0.015, y, 0));
    k.children[2].rotation.x = Math.PI / 2; k.rotation.z = 0.25; k.position.y = 1.1; g.add(k); g.userData.spin = 1.1; return g;
  },
  bottle() {
    const g = new G.Group(), b = new G.Group();
    const prof = [[0, 0], [0.1, 0], [0.115, 0.03], [0.115, 0.3], [0.09, 0.38], [0.042, 0.45], [0.038, 0.58], [0.048, 0.6], [0.048, 0.62]].map(([x, y]) => new G.Vector2(x, y));
    b.add(mesh(new G.LatheGeometry(prof, 36), mat('#2f8f62', { transparent: true, opacity: 0.48, roughness: 0.08, metalness: 0.1, side: G.DoubleSide, depthWrite: false })));
    b.add(mesh(new G.CylinderGeometry(0.035, 0.034, 0.09, 16), mat('#a87547', { roughness: 0.95 }), 0, 0.63, 0));
    const roll = mesh(new G.CylinderGeometry(0.045, 0.045, 0.27, 18), mat('#f1dfb0', { roughness: 0.9 }), 0.01, 0.17, 0); roll.rotation.z = 0.12; b.add(roll, mesh(new G.TorusGeometry(0.046, 0.007, 8, 20), mat('#b3271e'), 0.01, 0.17, 0));
    b.children[3].rotation.x = Math.PI / 2;
    b.rotation.z = 1.36; b.rotation.y = 0.5; b.position.set(0.28, 0.12, 0); b.scale.setScalar(1.3); g.add(b); return g;
  },
  chest() {
    const g = new G.Group();
    const wood = new G.MeshStandardMaterial({ roughness: 0.75, map: canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#7a4a22'; c.fillRect(0, 0, w, h); for (let i = 0; i < 170; i++) { c.fillStyle = `rgba(${i % 2 ? '40,20,5' : '190,130,70'},.13)`; c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); } c.fillStyle = 'rgba(20,10,2,.75)'; for (const y of [42, 85]) c.fillRect(0, y, w, 3); }) });
    const iron = mat('#c79a3a', { metalness: 0.8, roughness: 0.35 });
    const W = 0.8, H = 0.36, D = 0.5, t = 0.03;
    for (const [w, h, d, x, y, z] of [[W, H, t, 0, H / 2, D / 2], [W, H, t, 0, H / 2, -D / 2], [t, H, D, W / 2, H / 2, 0], [t, H, D, -W / 2, H / 2, 0], [W, t, D, 0, t / 2, 0]]) g.add(mesh(new G.BoxGeometry(w, h, d), wood, x, y, z));
    const lid = new G.Group(); lid.position.set(0, H, -D / 2);
    const top = mesh(new G.CylinderGeometry(D / 2 + 0.015, D / 2 + 0.015, W + 0.03, 28, 1, false, 0, Math.PI), wood, 0, 0, D / 2); top.rotation.z = Math.PI / 2; top.scale.x = 0.75; wood.side = G.DoubleSide; lid.add(top);
    for (const x of [-0.27, 0.27]) {
      const band = mesh(new G.TorusGeometry(D / 2 + 0.018, 0.022, 8, 28, Math.PI), iron, x, 0, D / 2); band.rotation.y = Math.PI / 2; band.scale.y = 0.75; lid.add(band);
      g.add(mesh(new G.BoxGeometry(0.05, H, 0.012), iron, x, H / 2, D / 2 + 0.02));
    }
    g.add(mesh(new G.BoxGeometry(0.12, 0.13, 0.03), iron, 0, H - 0.06, D / 2 + 0.03), lid);
    const gold = mat('#ffc93c', { metalness: 0.75, roughness: 0.3, emissive: '#7a4a00', emissiveIntensity: 0.5 }), coin = new G.CylinderGeometry(0.045, 0.045, 0.01, 18);
    for (let i = 0; i < 70; i++) { const a = i * 2.4, r = Math.sqrt(i / 70); const c = mesh(coin, gold, Math.cos(a) * r * 0.33, 0.3 - r * r * 0.07 + (i % 3) * 0.012, Math.sin(a) * r * 0.19); c.rotation.set(Math.sin(i * 7) * 0.7, 0, Math.cos(i * 5) * 0.7); g.add(c); }
    const glow = new G.PointLight('#ffce6b', 0, 3); glow.position.set(0, 0.55, 0.1); g.add(glow);
    g.userData.open = (k) => { lid.rotation.x = -1.9 * k; glow.intensity = 3 * k; };
    g.rotation.y = 0.35; return g;
  },
  gem() {
    const g = new G.Group();
    const m = mesh(new G.OctahedronGeometry(0.2), mat('#35d0f0', { roughness: 0.05, metalness: 0.25, emissive: '#0a6f96', emissiveIntensity: 0.6, flatShading: true, transparent: true, opacity: 0.92 }), 0, 1.05, 0); m.scale.y = 1.35;
    g.add(m); g.userData.spin = 1.4; return g;
  },
  ghost() {
    const g = new G.Group();
    const prof = []; for (let i = 0; i <= 26; i++) { const t = i / 26; prof.push(new G.Vector2(t < 0.42 ? 0.3 * Math.sin((t / 0.42) * Math.PI / 2) : 0.3 + (t - 0.42) * 0.17, 1 - (t < 0.42 ? 0.3 * (1 - Math.cos((t / 0.42) * Math.PI / 2)) : 0.3 + (t - 0.42) * 1.15))); }
    const geo = new G.LatheGeometry(prof.reverse(), 56), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.max(0, 0.6 - y) * 0.35, s = 1 + k * Math.sin(Math.atan2(z, x) * 7); p.setXYZ(i, x * s, y, z * s); }
    geo.computeVertexNormals();
    g.add(mesh(geo, mat('#f3f8ff', { transparent: true, opacity: 0.86, side: G.DoubleSide, emissive: '#8fb4ff', emissiveIntensity: 0.28 })));
    const eye = new G.MeshBasicMaterial({ color: '#10131f' });
    for (const [x, y, sx, sy] of [[-0.09, 0.76, 0.034, 0.05], [0.09, 0.76, 0.034, 0.05], [0, 0.62, 0.045, 0.065]]) { const e = new G.Mesh(new G.SphereGeometry(1, 18, 14), eye); e.scale.set(sx, sy, 0.02); e.position.set(x, y, Math.sqrt(Math.max(0, 0.092 - x * x)) + (y < 0.7 ? 0.02 : -0.012)); g.add(e); }
    g.children.forEach((c) => { c.position.y += 0.45; }); g.userData.sway = 0.35; g.userData.bob = 0.09; return g;
  },
};

// Lysande ring på marken, så att man ser att det finns något att trycka på
function beacon() {
  const g = new G.Group();
  const ring = new G.Mesh(new G.RingGeometry(0.965, 1, 64), new G.MeshBasicMaterial({ color: '#ffd76a', transparent: true, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
  const beam = new G.Mesh(new G.CylinderGeometry(0.85, 0.95, 0.7, 40, 1, true), new G.MeshBasicMaterial({ transparent: true, depthWrite: false, side: G.DoubleSide, blending: G.AdditiveBlending, map: canvasTex(4, 128, (c) => { const l = c.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,205,90,0)'); l.addColorStop(1, 'rgba(255,205,90,.3)'); c.fillStyle = l; c.fillRect(0, 0, 4, 128); }) })); beam.position.y = 0.35;
  g.add(ring, beam); g.userData.ring = ring; return g;
}

// ---------- Vart telefonen pekar ----------

// Riktningen (0 = norr, 90 = öster) för en kamera med vridningen q. Pekar den nästan rakt ner eller upp används överkanten.
function bearingOf(q) {
  const d = new G.Vector3(0, 0, -1).applyQuaternion(q);
  if (Math.abs(d.y) > 0.8) { const s = d.y < 0 ? 1 : -1; d.set(0, 1, 0).applyQuaternion(q).multiplyScalar(s); }
  return (Math.atan2(d.x, -d.z) / RAD + 360) % 360;
}
function deviceQuat(e, out) {
  const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD;
  out.setFromEuler(new G.Euler(e.beta * RAD, e.alpha * RAD, -e.gamma * RAD, 'YXZ'));
  out.multiply(new G.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
  return out.multiply(new G.Quaternion().setFromAxisAngle(new G.Vector3(0, 0, 1), -angle));
}
// Gyrot är jämnt men vet inte var norr är; kompassen vet det men hoppar. Därför styr gyrot,
// och skillnaden mot kompassen mäts under den första sekunden och ligger sedan fast så att föremålen inte glider.
function makeSensor() {
  const S = { q: null, off: 0, compass: false, settled: false, stop() {} };
  let rel = null, sx = 0, sy = 0, n = 0;
  const sample = (diff) => {
    if (S.settled) return;
    sx += Math.cos(diff * RAD); sy += Math.sin(diff * RAD); n++;
    S.off = Math.atan2(sy, sx) / RAD; S.compass = true;
    if (n >= 40) S.settled = true;
  };
  const onRel = (e) => {
    if (e.alpha == null || e.beta == null) return;
    if (e.absolute && e.webkitCompassHeading == null) return onAbs(e);
    rel = deviceQuat(e, rel || new G.Quaternion()); S.q = rel;
    const h = e.webkitCompassHeading; // iPhone: riktningen för telefonens överkant, osäker när den står rakt upp
    if (h != null && h >= 0 && e.beta > 5 && e.beta < 80) sample(h - bearingOf(rel));
  };
  const abs = new G.Quaternion();
  const onAbs = (e) => {
    if (e.alpha == null || e.beta == null) return;
    deviceQuat(e, abs);
    if (rel) sample(bearingOf(abs) - bearingOf(rel)); else { S.q = abs; S.compass = true; if (++n >= 40) { S.settled = true; } }
  };
  // Kommer gyrot igång först efter kompassen ska mätningen börja om.
  const first = (e) => { if (!rel && S.q === abs && !e.absolute && e.alpha != null) { sx = sy = n = 0; S.settled = false; } onRel(e); };
  window.addEventListener('deviceorientation', first);
  window.addEventListener('deviceorientationabsolute', onAbs);
  S.stop = () => { window.removeEventListener('deviceorientation', first); window.removeEventListener('deviceorientationabsolute', onAbs); };
  return S;
}

let audio = null;
function chime() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
    [523, 659, 784, 1047].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.55); });
  } catch { /* utan ljud */ }
  navigator.vibrate?.([40, 60, 90]);
}

// ---------- Själva kameraläget ----------

let isOpen = false;
export const arOpen = () => isOpen;

// Måste anropas direkt i ett tryck, annars får iPhone inte fråga om gyrot.
//   items: [{ k, text, dir, dist }]   dir = riktning i grader eller null (då sprids föremålen ut runt spelaren)
//   place: numret på föremålet som ska placeras. Svaret blir då { dir, dist }, annars null.
//   photo: bilden till föremålet photo, eller ett löfte om den
//   found: numren som redan är hittade. onFound(i) anropas för varje nytt.
export async function openAR({ items, place = -1, found = [], photo = null, onFound = () => {} }) {
  if (isOpen) return null;
  isOpen = true;
  const placing = place >= 0;
  // Båda frågorna ställs innan något annat väntas in.
  const motion = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' ? DeviceOrientationEvent.requestPermission().catch(() => 'denied') : Promise.resolve('');
  const cam = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }).catch(() => null) : Promise.resolve(null);

  const box = document.createElement('dialog');
  box.className = 'ar'; box.setAttribute('aria-label', 'Kameraläge');
  box.innerHTML = `<video playsinline muted autoplay></video><canvas></canvas>
    <div class="ar-top"><button type="button" class="ar-home" data-home aria-label="Storiway, till startsidan"><img src="icons/storiway.svg" alt="" width="42" height="42"></button><span class="ar-count" aria-live="polite"></span><button type="button" class="ar-x" aria-label="Stäng">✕</button></div>
    <div class="ar-turn" hidden><span aria-hidden="true"></span></div>
    <p class="ar-msg">Startar kameran…</p>
    <div class="ar-card" hidden aria-live="polite"><b></b><p class="no-i18n"></p><button type="button" class="primary"></button></div>`;
  document.body.append(box); box.showModal();
  const $ = (s) => box.querySelector(s);
  const video = $('video'), msg = $('.ar-msg'), card = $('.ar-card'), turn = $('.ar-turn');
  let done, stream = null, sensor = null, renderer = null, raf = 0, closed = false;
  const result = new Promise((ok) => { done = ok; });
  const close = (v = null) => {
    if (closed) return;
    closed = true; isOpen = false;
    cancelAnimationFrame(raf); sensor?.stop(); stream?.getTracks().forEach((a) => a.stop());
    window.removeEventListener('resize', size); document.removeEventListener('visibilitychange', wake);
    if (renderer) { scene?.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); renderer.dispose(); renderer.forceContextLoss(); }
    if (box.open) box.close(); box.remove(); done(v);
  };
  let scene = null, camera = null;
  const size = () => { if (!renderer) return; const w = box.clientWidth, h = box.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = h > w ? 62 : 42; camera.updateProjectionMatrix(); };
  const wake = () => { if (document.visibilityState === 'visible') video.play().catch(() => {}); };
  box.addEventListener('close', () => close()); // Escape eller Androids bakåtknapp
  $('.ar-x').addEventListener('click', () => close());

  // Kameran kan svara efter att man har stängt; då ska den släckas igen.
  const camReady = cam.then((s) => { if (closed) { s?.getTracks().forEach((a) => a.stop()); return; } stream = s; if (s) { video.srcObject = s; video.play().catch(() => {}); } else box.classList.add('nocam'); });
  try { await preloadAR(); } catch { msg.textContent = 'Kameraläget kunde inte hämtas. Kontrollera nätet.'; return result; }
  await motion;
  if (closed) return result;
  sensor = makeSensor();
  await camReady;
  const pic = await photo;
  if (closed) return result;

  try { renderer = new G.WebGLRenderer({ canvas: $('canvas'), alpha: true, antialias: true }); } catch { msg.textContent = 'Telefonen klarar inte att visa föremålen.'; return result; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = G.PCFShadowMap;
  scene = new G.Scene(); camera = new G.PerspectiveCamera(62, 1, 0.05, 60); camera.position.y = EYE;
  scene.add(new G.HemisphereLight('#eaf3ff', '#8a7f70', 0.8));
  const sun = new G.DirectionalLight('#fff2dc', 1.9); sun.position.set(-4, 8, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 22 }); scene.add(sun);
  const env = canvasTex(64, 32, (c) => { const l = c.createLinearGradient(0, 0, 0, 32); l.addColorStop(0, '#dff0ff'); l.addColorStop(0.48, '#ffffff'); l.addColorStop(0.52, '#6d675e'); l.addColorStop(1, '#3b3731'); c.fillStyle = l; c.fillRect(0, 0, 64, 32); }); env.mapping = G.EquirectangularReflectionMapping; scene.environment = env; scene.environmentIntensity = 0.5;
  const ground = new G.Mesh(new G.PlaneGeometry(40, 40), new G.ShadowMaterial({ opacity: 0.38 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  size(); window.addEventListener('resize', size); document.addEventListener('visibilitychange', wake);

  const had = new Set(found);
  const objs = items.map((it, i) => {
    const g = new G.Group(), inner = (BUILD[it.k] || BUILD.note)({ text: it.text, photo: pic });
    const b = beacon(); const r = { body: 1.25, outline: 1.2, steps: 1.2, knife: 0.6 }[it.k] || 0.5; b.scale.set(r, 1, r); b.visible = !had.has(i) || i === place;
    const hit = new G.Mesh(new G.SphereGeometry(1, 12, 8), new G.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); hit.scale.set(Math.max(0.5, r * 0.95), floats(it.k) ? 0.95 : 0.45, Math.max(0.5, r * 0.7)); hit.position.y = floats(it.k) ? 0.85 : 0.2; hit.userData.i = i;
    g.add(inner, b, hit); scene.add(g);
    const o = { it, i, g, inner, b, hit, open: had.has(i) ? 1 : 0, bearing: 0, dist: 3 };
    inner.userData.open?.(o.open);
    return o;
  });
  const put = (o, bearing, dist) => { o.bearing = bearing; o.dist = dist; o.g.position.set(Math.sin(bearing * RAD) * dist, 0, -Math.cos(bearing * RAD) * dist); o.g.rotation.y = -bearing * RAD; };
  const view = new G.Quaternion(); // vart man tittar just nu
  const drag = { yaw: 0, pitch: -14 };
  const look = () => {
    if (sensor.q) return view.setFromAxisAngle(new G.Vector3(0, 1, 0), -sensor.off * RAD).multiply(sensor.q);
    return view.setFromEuler(new G.Euler(drag.pitch * RAD, -drag.yaw * RAD, 0, 'YXZ'));
  };
  // Föremål med en riktning ligger åt det hållet. Finns ingen kompass behåller de sina lägen i förhållande till varandra.
  function layout() {
    look();
    const start = bearingOf(view), first = items.find((a) => a.dir != null)?.dir ?? 0;
    const free = [38, -70, 115, -140, 175];
    objs.forEach((o) => { if (o.i === place) return; const { dir, dist } = o.it; put(o, dir == null ? start + free[o.i % 5] : sensor.compass ? dir : start + 25 + dir - first, dist || (floats(o.it.k) ? 2.4 : ['body', 'outline'].includes(o.it.k) ? 3.8 : 3.1)); });
  }
  await new Promise((ok) => setTimeout(ok, 350)); // gyrot hinner svara
  if (closed) return result;
  layout();
  let compassLaid = sensor.compass && sensor.settled;

  const help = (t) => { msg.textContent = t; msg.hidden = !t; };
  const base = () => (sensor.q ? '' : 'Dra med fingret för att se dig om.');
  const count = () => { $('.ar-count').textContent = placing ? '' : `${had.size} av ${items.length} hittade`; };
  count();
  help(placing ? 'Sikta mot marken där föremålet ska ligga.' : base() || (stream ? 'Se dig om. Akta dig för trafiken.' : 'Kameran är avstängd, men du kan leta ändå.'));
  if (!placing) setTimeout(() => { if (!closed && card.hidden) help(base()); }, 6000);
  const btn = card.querySelector('button');
  if (placing) {
    card.hidden = false; card.classList.add('slim'); btn.textContent = 'Placera här';
    btn.addEventListener('click', () => { const o = objs[place]; close({ dir: sensor.compass ? Math.round((o.bearing + 360) % 360) : null, dist: Math.round(o.dist * 10) / 10 }); });
  } else btn.addEventListener('click', () => { if (had.size >= items.length) return close(); card.hidden = true; help(base()); });

  function open(o) {
    const fresh = !had.has(o.i);
    had.add(o.i); o.b.visible = false; o.opening = true;
    card.querySelector('b').textContent = arItem(o.it.k)[1];
    const p = card.querySelector('p'); p.textContent = o.it.text; p.hidden = !o.it.text;
    btn.textContent = had.size >= items.length ? 'Alla hittade. Fortsätt' : 'Leta vidare';
    card.hidden = false; help(''); count();
    if (fresh) { chime(); onFound(o.i); }
  }
  // Tryck på ett föremål, eller dra för att se sig om när gyro saknas
  const ray = new G.Raycaster(); let down = null;
  const canvas = $('canvas');
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, yaw: drag.yaw, pitch: drag.pitch, far: false }; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 10) down.far = true; if (!sensor.q) { drag.yaw = down.yaw - dx * 0.22; drag.pitch = Math.max(-80, Math.min(60, down.pitch + dy * 0.18)); } });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerup', (e) => {
    const tap = down && !down.far; down = null;
    if (!tap || placing) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new G.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const h = ray.intersectObjects(objs.map((o) => o.hit))[0];
    if (h) open(objs[h.object.userData.i]);
  });

  const aim = new G.Vector3(), v = new G.Vector3(), floor = new G.Plane(new G.Vector3(0, 1, 0), 0);
  const t0 = performance.now(); let last = t0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const t = (now - t0) / 1000, dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    look();
    if (sensor.q) camera.quaternion.slerp(view, 1 - Math.exp(-dt * 18)); else camera.quaternion.copy(view);
    if (!compassLaid && sensor.settled) { compassLaid = true; camera.quaternion.copy(view); layout(); }
    camera.updateMatrixWorld();
    if (placing) {
      const b = bearingOf(camera.quaternion);
      ray.setFromCamera(new G.Vector2(0, 0), camera);
      const hit = ray.ray.intersectPlane(floor, aim);
      put(objs[place], b, Math.max(1.6, Math.min(7, hit ? Math.hypot(aim.x, aim.z) : 7)));
    }
    let next = null;
    for (const o of objs) {
      const u = o.inner.userData;
      if (u.spin) o.inner.rotation.y = t * u.spin;
      if (u.sway) o.inner.rotation.y = Math.sin(t * 0.9 + o.i) * u.sway;
      if (floats(o.it.k)) o.inner.position.y = Math.sin(t * 1.7 + o.i) * (u.bob || 0.035);
      if (o.opening && o.open < 1 && u.open) { o.open = Math.min(1, o.open + dt * 1.6); u.open(1 - (1 - o.open) ** 3); }
      const s = 1 + 0.06 * Math.sin(t * 3); o.b.userData.ring.scale.setScalar(s); o.b.userData.ring.material.opacity = 0.65 + 0.3 * Math.sin(t * 3);
      if (!had.has(o.i)) { const d = wrap(o.bearing - bearingOf(camera.quaternion)); if (!next || Math.abs(d) < Math.abs(next.d)) next = { d, o }; }
    }
    // Pil åt det håll där närmaste ohittade föremål ligger, när det inte syns
    let arrow = '';
    if (next && !placing && card.hidden) {
      v.set(next.o.g.position.x, floats(next.o.it.k) ? 1.1 : 0.1, next.o.g.position.z).project(camera);
      const seen = v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.9;
      if (!seen) arrow = Math.abs(next.d) > 24 ? (next.d > 0 ? 'right' : 'left') : (camera.getWorldDirection(aim).y * next.o.dist + EYE > (floats(next.o.it.k) ? 1.1 : 0.1) ? 'down' : 'up');
    }
    turn.hidden = !arrow; if (arrow) turn.dataset.d = arrow;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  box.dataset.ready = '1';
  return result;
}
