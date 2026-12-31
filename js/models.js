// 3D models. One world unit is one breadboard pitch (2.54 mm). Pins sit at y = 0 of each model.
{
  const Lab = globalThis.Lab;
  const T = () => globalThis.THREE;
  const lc = c => new (T().Color)(c).convertSRGBToLinear(); // materials work in linear light
  const mats = {};
  const mat = (c, o = {}) => { const k = c + JSON.stringify(o); return (mats[k] ??= new (T().MeshStandardMaterial)({ color: lc(c), roughness: .6, metalness: 0, ...o })); };
  const metal = (c = '#c9cdd2') => mat(c, { metalness: .85, roughness: .32 });
  const gold = () => metal('#d9a93a');
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new (T().Mesh)(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
  const box = (w, h, d, m, x, y, z) => mesh(new (T().BoxGeometry)(w, h, d), typeof m === 'string' ? mat(m) : m, x, y, z);
  const cyl = (r, h, m, x, y, z, r2 = r, seg = 28) => mesh(new (T().CylinderGeometry)(r2, r, h, seg), typeof m === 'string' ? mat(m) : m, x, y, z);
  // a turning knob on an instrument's front, with a coloured ring and a white pointer
  const knob3 = (G, x, y, r, ring) => { const a = cyl(r * 1.18, .2, mat(ring), x, 0, 0, r * 1.18, 28), k = cyl(r, .9, mat('#1d2024', { roughness: .4 }), x, 0, 0, r, 28); a.rotation.x = k.rotation.x = Math.PI / 2; a.position.set(x, y, 0); k.position.set(x, y, .4); G.add(a, k, box(r * .18, r * .7, .06, '#ffffff', x, y + r * .5, .88)); };
  // rounded slab lying flat, y is its bottom
  const slab = (x, z, w, d, h, m, y = 0, r = .4, holes = []) => {
    const s = new (T().Shape)();
    s.moveTo(x + r, -z); s.lineTo(x + w - r, -z); s.quadraticCurveTo(x + w, -z, x + w, -z - r); s.lineTo(x + w, -z - d + r); s.quadraticCurveTo(x + w, -z - d, x + w - r, -z - d);
    s.lineTo(x + r, -z - d); s.quadraticCurveTo(x, -z - d, x, -z - d + r); s.lineTo(x, -z - r); s.quadraticCurveTo(x, -z, x + r, -z);
    for (const [hx, hz, hr] of holes) { const p = new (T().Path)(); p.absarc(hx, -hz, hr, 0, Math.PI * 2, true); s.holes.push(p); }
    const g = new (T().ExtrudeGeometry)(s, { depth: h, bevelEnabled: false, curveSegments: 8 }); g.rotateX(-Math.PI / 2);
    return mesh(g, typeof m === 'string' ? mat(m) : m, 0, y, 0);
  };
  const tube = (pts, r, m) => mesh(new (T().TubeGeometry)(new (T().CatmullRomCurve3)(pts.map(p => new (T().Vector3)(...p)), false, 'catmullrom', .15), pts.length * 8, r, 8), m);
  const leg = (x, z, h, y = -1.2) => cyl(.12, h - y, metal(), x, (h + y) / 2, z, .12, 8);
  // printed surface: draw(ctx) works in grid units
  const print = (x, z, w, d, y, draw, px = 40) => {
    const c = document.createElement('canvas'); c.width = Math.min(4096, w * px); c.height = Math.min(2048, d * px);
    const g = c.getContext('2d'); g.scale(c.width / w, c.height / d); g.translate(-x, -z); draw(g);
    const t = new (T().CanvasTexture)(c); t.encoding = T().sRGBEncoding; t.anisotropy = 8;
    const o = new (T().Mesh)(new (T().PlaneGeometry)(w, d), new (T().MeshStandardMaterial)({ map: t, transparent: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2 }));
    o.rotation.x = -Math.PI / 2; o.position.set(x + w / 2, y, z + d / 2); o.receiveShadow = true; o.userData.canvas = c;
    return o;
  };
  const label = (g, s, x, y, size = .7, color = '#fff', rot = 0, align = 'center') => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(.05, .05); g.fillStyle = color; g.font = `600 ${size * 20}px Chivo, Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
  const short = (v, u) => Lab.fmtVal(v, u).replace(' ', '');
  const ceramicCode = u => { const pf = u * 1e6; if (pf < 10) return short(u * 1e-6, 'F').replace('F', ''); const e = Math.floor(Math.log10(pf)) - 1, d = Math.round(pf / 10 ** e); return d >= 100 ? String(Math.round(d / 10)) + (e + 1) : String(d) + e; };
  const header = (G, pins, h = 1) => { // black strip with gold pins, for modules
    const xs = pins.map(p => p.x), ys = pins.map(p => p.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    G.add(box(b - a + .95, .8, d - c + .95, '#1a1b1d', (a + b) / 2, h - .5, (c + d) / 2));
    for (const p of pins) G.add(box(.24, h + 2.4, .24, gold(), p.x, (h + 2.4) / 2 - 1.2, p.y));
  };
  let glowTex;
  const glow = (color, x, y, z, size) => {
    if (!glowTex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); glowTex = new (T().CanvasTexture)(c); }
    const s = new (T().Sprite)(new (T().SpriteMaterial)({ map: glowTex, color: lc(color), transparent: true, depthWrite: false, opacity: 0 }));
    s.position.set(x, y, z); s.scale.set(size, size, 1); s.userData.noPick = true; return s;
  };
  const LED = { red: '#ff2a1f', yellow: '#ffc400', green: '#1fe04a', blue: '#2a6bff', white: '#f4f6ff' };
  const dome = (color, x, y, r = .98) => {
    const m = new (T().MeshStandardMaterial)({ color: lc(color).multiplyScalar(color === '#eef0f2' ? 1 : .45), roughness: .18, transparent: true, opacity: .82, emissive: lc(color), emissiveIntensity: 0 });
    const G = new (T().Group)();
    G.add(mesh(new (T().CylinderGeometry)(r, r, 1.5, 32), m, x, y + .75, 0));
    G.add(mesh(new (T().SphereGeometry)(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m, x, y + 1.5, 0));
    G.add(mesh(new (T().CylinderGeometry)(r * 1.17, r * 1.17, .3, 32), m, x, y + .15, 0));
    G.userData.m = m; return G;
  };
  const lin = i => Math.min(1, Math.sqrt(Math.max(0, i) / .012)); // the eye compresses brightness

  const BANDS = ['#111', '#7a4521', '#d22', '#f07d16', '#f2cf1d', '#2c9a42', '#2456c9', '#7d3fb5', '#888', '#fff'];
  const lcdGlyph = (d, c) => c < 8 && d._cg?.[c] ? i => { let b = 0; for (let r = 0; r < 8; r++) if (d._cg[c][r] >> (4 - i) & 1) b |= 1 << r; return b; } : i => Lab.FONT[(c === 223 ? 248 : c) * 5 + i];

  const breadboard = cols => ({
    h: 3.4,
    build() {
      const G = new (T().Group)(), w = cols + 2, x0 = -1.5, R = Lab.BOARD_ROWS;
      G.add(slab(x0, -1.6, w, 20.2, 3.3, mat('#f1f0ea', { roughness: .5 }), -3.4, .35));
      G.add(print(x0, -1.6, w, 20.2, -.085, g => {
        g.fillStyle = '#d9d8d1'; g.fillRect(x0, 7.9, w, 1.2);
        g.fillStyle = '#c9c8c1'; g.fillRect(x0, 7.9, w, .12); g.fillRect(x0, 2.05, w, .06); g.fillRect(x0, 14.95, w, .06);
        const rail = (z, c) => { g.fillStyle = c; g.fillRect(.6, z, cols - 2.2, .14); };
        rail(-.85, '#d6322c'); rail(1.75, '#2857c4'); rail(15.2, '#d6322c'); rail(17.75, '#2857c4');
        for (const z of [0, 16]) for (const x of [-.4, cols - .6]) { label(g, '+', x, z, 1.1, '#d6322c'); label(g, '−', x, z + 1, 1.1, '#2857c4'); }
        for (const r of 'abcdefghij') { label(g, r, -.95, R[r], .7, '#6d6d68'); label(g, r, cols - .05, R[r], .7, '#6d6d68'); }
        for (let c = 1; c <= cols; c++) if (c === 1 || c % 5 === 0) { label(g, c, c - 1, 2.42, .55, '#6d6d68'); label(g, c, c - 1, 14.62 + .05, .5, '#6d6d68'); }
        for (const p of Lab.PARTS[cols > 40 ? 'board' : 'mini'].pins) { g.fillStyle = '#bdbcb4'; g.fillRect(p.x - .3, p.y - .3, .6, .6); g.fillStyle = '#26272a'; g.fillRect(p.x - .21, p.y - .21, .42, .42); }
      }, 60));
      return G;
    },
  });

  const M = Lab.MODELS = {
    board: breadboard(63), mini: breadboard(30),
    esp32: {
      top: 1.45,
      build() {
        const G = new (T().Group)(), pins = Lab.PARTS.esp32.pins, u = {};
        G.add(slab(-2.4, -.75, 18.6, 10.5, .5, mat('#17191c', { roughness: .45 }), .95, .5));
        for (const z of [0, 9]) G.add(box(14.9, .85, .95, '#101113', 7, .5, z));
        for (const p of pins) { G.add(box(.24, 2.8, .24, gold(), p.x, .25, p.y)); G.add(cyl(.32, .06, gold(), p.x, 1.48, p.y, .32, 12)); }
        G.add(print(-2.4, -.75, 18.6, 10.5, 1.46, g => {
          for (const p of pins) label(g, p.n.replace(/2$/, m => p.n === 'GND2' ? '' : m), p.x, p.y ? 7.55 : 1.45, .62, '#fff', -Math.PI / 2);
          label(g, 'ESP32', 2.9, 3.05, .8, '#fff'); label(g, 'EN', -.6, 1.75, .5); label(g, 'BOOT', -.6, 7.4, .5);
          g.strokeStyle = '#3c4148'; g.lineWidth = .09; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(1.6 + i * .4, 5.9); g.lineTo(4.5 + i * .3, 5.9 + i * .14); g.stroke(); }
        }, 70));
        G.add(slab(7.3, 2.15, 6.3, 5, .9, metal('#b9bdc2'), 1.45, .2)); // shield can
        G.add(print(7.3, 2.15, 6.3, 5, 2.37, g => { label(g, 'ESP-WROOM-32', 10.45, 3.6, .68, '#3b3f44'); label(g, 'Wi-Fi + BT', 10.45, 4.8, .5, '#3b3f44'); }));
        G.add(box(2.3, .12, 5, '#0c0d0e', 14.8, 1.5, 4.65));
        const z = [2.5, 2.5, 3.2, 3.2, 3.9, 3.9, 4.6, 4.6, 5.3, 5.3, 6, 6, 6.7]; const ant = z.map((v, i) => [i % 4 === 0 || i % 4 === 3 ? 14 : 15.6, 1.6, v]);
        for (let i = 1; i < ant.length; i++) { const a = ant[i - 1], b = ant[i]; G.add(box(Math.abs(b[0] - a[0]) + .14, .05, Math.abs(b[2] - a[2]) + .14, gold(), (a[0] + b[0]) / 2, 1.6, (a[2] + b[2]) / 2)); }
        G.add(box(2.5, 1.05, 3, metal(), -2, 1.95, 4.5)); G.add(box(.1, .6, 2.3, '#111', -3.27, 1.95, 4.5));
        G.add(box(2, .4, 2, '#0c0d0e', 4.4, 1.65, 4.6));
        for (const bz of [.75 + 2, 6.4]) { G.add(box(1.2, .5, 1.1, metal(), .1 - .7, 1.7, bz)); G.add(cyl(.32, .3, '#222', -.6, 2.05, bz)); }
        const led = (x, zz, c) => { const m = new (T().MeshStandardMaterial)({ color: lc('#999'), emissive: lc(c), emissiveIntensity: 0 }); G.add(mesh(new (T().BoxGeometry)(.65, .25, .4), m, x, 1.6, zz)); const s = glow(c, x, 1.9, zz, 3); G.add(s); return [m, s]; };
        u.pw = led(1.4, 4.1, '#ff2a1f'); u.d2 = led(1.4, 5.1, '#2a6bff'); G.userData = u; return G;
      },
      upd(G, p, s) {
        const set = ([m, g], v) => { m.emissiveIntensity = v * 1.4; g.material.opacity = v * .7; };
        set(G.userData.pw, s ? 1 : 0); const q = s?.mcu?.pins[2]; set(G.userData.d2, q?.mode === 1 ? lin((q.duty ?? q.val) * .012) : 0);
      },
    },
    led: {
      build(p) {
        const G = new (T().Group)(), c = LED[p.props.color], d = dome(c, .5, 1.1);
        G.add(leg(0, 0, 1.4), leg(1, 0, 1.4), d, box(.16, 1, .3, metal(), .25, 1.7, 0), box(.5, .9, .3, metal(), .75, 1.6, 0));
        const g = glow(c, .5, 2.4, 0, 9); G.add(g); G.userData = { m: d.userData.m, g }; return G;
      },
      upd(G, p, s) { const b = s && !p.dead ? lin(s.cur(p, 'i')) : 0, { m, g } = G.userData; m.emissiveIntensity = b * 1.5; m.opacity = .82 + .15 * b; g.material.opacity = b * .95; if (p.dead) m.color.set('#2a2523'); },
    },
    rgb: {
      build() { const G = new (T().Group)(), d = dome('#eef0f2', 1.5, 1.3, 1.1); for (let i = 0; i < 4; i++) G.add(tube([[i, -1.2, 0], [i, .5, 0], [1.1 + i * .27, 1.5, 0]], .1, metal())); const g = glow('#fff', 1.5, 2.8, 0, 9); G.add(d, g); G.userData = { m: d.userData.m, g }; return G; },
      upd(G, p, s) { const { m, g } = G.userData, v = ['R', 'G', 'B'].map(k => s && !p.dead ? lin(s.cur(p, k)) : 0), b = Math.max(...v); m.emissive.setRGB(...v.map(x => b ? x / b : 0)); g.material.color.copy(m.emissive); m.emissiveIntensity = b * 1.3; g.material.opacity = b * .9; if (p.dead) m.color.set('#2a2523'); },
    },
    neopixel: {
      top: 1, build() {
        const G = new (T().Group)(), px = []; G.add(slab(-.8, -1.2, 25, 4.4, .4, mat('#17191c'), .5, .4)); header(G, Lab.PARTS.neopixel.pins, .9);
        G.add(print(-.8, -1.2, 25, 4.4, .92, g => ['GND', '5V', 'DIN'].forEach((t, i) => label(g, t, 1.4, i, .6))));
        for (let i = 0; i < 8; i++) { const x = 4.2 + i * 2.7; G.add(box(2, .5, 2, '#f2f2ee', x, 1.1, 1)); const m = new (T().MeshStandardMaterial)({ color: lc('#e8e4cf'), emissive: '#000' }); G.add(cyl(.78, .06, m, x, 1.38, 1)); const g = glow('#fff', x, 1.8, 1, 6); G.add(g); px.push([m, g]); }
        G.userData = { px }; return G;
      },
      upd(G, p, s) { G.userData.px.forEach(([m, g], i) => { const c = s && !p.dead && p._c && s.supply(p) > 3 ? p._c[i] : [0, 0, 0], b = Math.max(...c); m.emissive.setRGB(...c.map(v => b ? v / b : 0)); m.emissiveIntensity = b ? .5 + Math.sqrt(b / 255) : 0; g.material.color.copy(m.emissive); g.material.opacity = Math.sqrt(b / 255) * .8; }); },
    },
    resistor: {
      build(p) {
        const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .5, 0], [.25, .72, 0], [3.75, .72, 0], [4, .5, 0], [4, -1.2, 0]], .1, metal()));
        const side = (r, h, c, x) => { const o = cyl(r, h, mat(c, { roughness: .4 }), x, .72, 0); o.rotation.z = Math.PI / 2; G.add(o); };
        side(.36, 2.2, '#d9bd8c', 2); side(.46, .5, '#d9bd8c', 1.05); side(.46, .5, '#d9bd8c', 2.95);
        let e = Math.floor(Math.log10(p.props.r)), d = Math.round(p.props.r / 10 ** (e - 1)); if (d >= 100) { e++; d = Math.round(d / 10); } d = String(d);
        [[BANDS[d[0]], 1.05, .475], [BANDS[d[1]], 1.6, .375], [e - 1 >= 0 ? BANDS[e - 1] : e - 1 === -1 ? '#c9a227' : '#c0c4c8', 2.05, .375], ['#c9a227', 2.95, .475]].forEach(([c, x, r]) => side(r, .2, c, x)); return G;
      },
    },
    diode: { build() { const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .5, 0], [.25, .72, 0], [3.75, .72, 0], [4, .5, 0], [4, -1.2, 0]], .12, metal())); const a = cyl(.5, 1.9, '#1b1c1e', 2, .72, 0), b = cyl(.515, .3, '#c8ccd0', 2.6, .72, 0); a.rotation.z = b.rotation.z = Math.PI / 2; G.add(a, b); return G; } },
    cap: { build(p) { const G = new (T().Group)(), m = mat('#20377a', { roughness: .4 }); G.add(leg(0, 0, .5), leg(1, 0, .5), cyl(1.25, 4, m, .5, 2.4, 0), cyl(1.1, .08, metal(), .5, 4.42, 0)); const s = mesh(new (T().CylinderGeometry)(1.262, 1.262, 3.9, 12, 1, true, Math.PI / 2 - .38, .76), mat('#c9d2e2'), .5, 2.4, 0); G.add(s); const t = print(0, 0, 1.1, 3.4, 0, g => label(g, short(p.props.u * 1e-6, 'F'), .55, 1.7, .62, '#e8edf5', -Math.PI / 2)); t.rotation.x = 0; t.position.set(.5, 2.35, 1.27); G.add(t); G.add(print(-.6, -.45, 2.2, .9, 4.47, g => label(g, short(p.props.u * 1e-6, 'F'), .5, 0, .5, '#2a3140'))); return G; } },
    button: {
      build() { const G = new (T().Group)(); for (const x of [0, 2]) for (const z of [0, 3]) G.add(leg(x, z, .5)); G.add(box(2.6, 1, 2.5, '#1b1c1e', 1, .6, 1.5), box(2.5, .12, 2.4, metal(), 1, 1.15, 1.5)); const c = cyl(.78, .9, '#d43a2f', 1, 1.6, 1.5); c.userData.act = 'press'; G.add(c); G.userData = { c }; return G; },
      upd(G, p) { G.userData.c.position.y = p._down || p.props.hold ? 1.3 : 1.6; },
    },
    slide: { build() { const G = new (T().Group)(); for (const x of [0, 1, 2]) G.add(leg(x, 0, .4)); G.add(box(3.6, 1.4, 1.7, metal('#aeb3b8'), 1, .95, 0), box(2.2, .06, .7, '#111', 1, 1.66, 0)); const l = box(.8, 1.4, .6, '#1b1c1e', .5, 2.1, 0); l.userData.act = 'toggle'; G.add(l); G.userData = { l }; return G; }, upd(G, p) { G.userData.l.position.x = p.props.on ? 1.5 : .5; } },
    pot: {
      build() { const G = new (T().Group)(); for (const x of [0, 2, 4]) G.add(tube([[x, -1.2, 0], [x, .3, 0], [x, .8, -.6]], .12, metal())); G.add(box(4.4, 1.9, 3.9, mat('#1f55c0', { roughness: .4 }), 2, 1.25, -2.3)); const k = new (T().Group)(); const body = cyl(1.55, 1.7, '#e9e9e5', 0, 0, 0, 1.4, 20), mk = box(.24, .06, 1.2, '#d43a2f', 0, .88, -.75); k.add(body, mk); k.position.set(2, 3.05, -2.3); k.traverse(o => { o.userData.act = 'knob'; }); G.add(k); G.userData = { k }; return G; },
      upd(G, p) { G.userData.k.rotation.y = (135 - p.props.pos * 2.7) * Math.PI / 180; },
    },
    ldr: { build() { const G = new (T().Group)(); G.add(leg(0, 0, 1.2), leg(2, 0, 1.2), cyl(1.25, .5, '#e3d9b8', 1, 1.4, 0), print(0, -1, 2, 2, 1.67, g => { g.strokeStyle = '#a8431f'; g.lineWidth = .13; g.beginPath(); for (let i = 0; i < 6; i++) { const z = -.62 + i * .25, w = Math.sqrt(.75 - z * z); g.lineTo(1 + (i % 2 ? w : -w), z); g.lineTo(1 + (i % 2 ? -w : w), z); } g.stroke(); }, 90)); return G; } },
    dht: { build() { const G = new (T().Group)(), m = mat('#f3f3ef'); for (let i = 0; i < 4; i++) G.add(leg(i, 0, .8)); G.add(box(5.8, 7.4, 2.2, m, 1.5, 4.4, -.2)); for (let i = 0; i < 8; i++) for (const x of [.1, 2.9]) G.add(box(2.1, .32, .06, '#3a3d40', x, 2.4 + i * .62, .92)); return G; } },
    sonar: {
      build() {
        const G = new (T().Group)(); for (let i = 0; i < 4; i++) G.add(tube([[i, -1.2, 0], [i, 1.4, 0]], .13, gold())); G.add(box(17.5, 7.6, .5, '#1c5aa8', 1.5, 4.9, 0), box(4, .8, .8, '#111', 1.5, 1.3, .1));
        for (const x of [-3.6, 6.6]) { const a = cyl(3.1, 4, metal(), x, 5.1, 2.2, 3.1, 40), b = cyl(2.6, .1, '#2b2e32', x, 5.1, 4.2, 2.6, 40), c = cyl(.9, .5, metal('#8b9096'), x, 5.1, 4.2); for (const o of [a, b, c]) { o.rotation.x = Math.PI / 2; G.add(o); } }
        const l = print(-7.2, 1, 17.4, 7.6, 0, g => { label(g, 'HC-SR04', 1.5, 2.2, .8); label(g, 'VCC TRIG ECHO GND', 1.5, 7.4, .5); }); l.rotation.x = 0; l.position.set(1.5, 4.9, .27); G.add(l); return G;
      },
    },
    pir: { top: 1, build() { const G = new (T().Group)(); G.add(slab(-4, -1, 10, 11.5, .5, mat('#1f7a45'), .5, .4)); header(G, Lab.PARTS.pir.pins, .9); G.add(box(7.5, 1, 7.5, '#f0f0ea', 1, 1.4, 5.5), mesh(new (T().SphereGeometry)(3.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fbfbf4', { roughness: .35, flatShading: true }), 1, 1.8, 5.5)); return G; } },
    buzzer: { build() { const G = new (T().Group)(); G.add(leg(0, 0, .6), leg(3, 0, .6), cyl(2.4, 3.2, mat('#17181a', { roughness: .4 }), 1.5, 2, 0, 2.4, 40), cyl(.5, .08, '#000', 1.5, 3.63, 0), print(-.9, -2.4, 4.8, 4.8, 3.615, g => label(g, '+', -.1, 0, 1.3))); return G; } },
    battery: { top: 3.8, build() { const G = new (T().Group)(); G.add(box(10.4, 6.8, 15, mat('#d6521c', { roughness: .4 }), 2.5, 3.5, 8.7), box(10.42, 6.82, 4.4, mat('#1d1f22', { roughness: .4 }), 2.5, 3.5, 3.2), cyl(1.1, 1.5, metal(), 0, 3.4, .3), cyl(1.5, 1.5, metal(), 5, 3.4, .3)); G.children.slice(2).forEach(o => { o.rotation.x = Math.PI / 2; }); G.add(print(-2.7, 1.2, 10.4, 15, 6.92, g => { label(g, '+', 0, 2.4, 2); label(g, '−', 5, 2.4, 2); label(g, 'BATTERY', 2.5, 10.5, 1.7); })); return G; } },
    oled: {
      top: 1.5, build() {
        const G = new (T().Group)(); G.add(slab(-5.5, -.9, 14, 12.4, .5, mat('#1b3f8f'), .8, .5, [[-4.7, -.1, .4], [7.7, -.1, .4], [-4.7, 10.7, .4], [7.7, 10.7, .4]])); header(G, Lab.PARTS.oled.pins, 1.2);
        G.add(print(-5.5, -.9, 14, 12.4, 1.32, g => ['GND', 'VCC', 'SCL', 'SDA'].forEach((t, i) => label(g, t, i, 1.15, .45)))); G.add(box(13.4, .5, 7.8, mat('#07080a', { roughness: .15 }), 1.5, 1.55, 6));
        return Object.assign(G, { userData: { scr: screen(G, 128, 64, 12.4, 6.2, 1.5, 1.83, 5.8) } });
      },
      upd(G, p, s) {
        const on = s && !p.dead && p._px && s.supply(p) > 2.8; const u = G.userData; if (!p._dirty && u.was === on) return; u.was = on; p._dirty = false;
        const g = u.scr.g, d = g.createImageData(128, 64); for (let i = 0; i < 8192; i++) { const v = on && (p._px[i] ^ (p._inv ? 1 : 0)); d.data.set(v ? [190, 230, 255, 255] : [6, 9, 14, 255], i * 4); } g.putImageData(d, 0, 0); u.scr.t.needsUpdate = true;
      },
    },
    lcd: {
      top: 1.5, build() {
        const G = new (T().Group)(); G.add(slab(-.9, -3.6, 32, 13.4, .5, mat('#1d6b3c'), .8, .4, [[.2, -2.6, .5], [30, -2.6, .5], [.2, 8.8, .5], [30, 8.8, .5]])); header(G, Lab.PARTS.lcd.pins, 1.2);
        G.add(print(-.9, -3.6, 32, 13.4, 1.32, g => ['GND', 'VCC', 'SDA', 'SCL'].forEach((t, i) => label(g, t, 1.4, i, .55)))); G.add(slab(2.6, -1.6, 28, 9.6, 2.2, mat('#1a1b1d', { roughness: .4 }), 1.3, .3)); G.add(box(25.8, .1, 7, '#0e1a4a', 16.6, 3.52, 3.2));
        return Object.assign(G, { userData: { scr: screen(G, 16 * 24 + 16, 2 * 38 + 14, 25.2, 6.4, 16.6, 3.6, 3.2) } });
      },
      upd(G, p, s) {
        const pow = s && !p.dead && s.supply(p) > 4.2, u = G.userData, key = `${!!pow}${p._lit}`; if (!p._dirty && u.was === key) return; u.was = key; p._dirty = false;
        const g = u.scr.g, lit = pow && p._lit; g.fillStyle = lit ? '#2450e6' : '#1a2a5c'; g.fillRect(0, 0, 400, 90);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) { const x = 8 + c * 24 + 1, y = 7 + r * 38 + 2, f = lcdGlyph(p, pow && p._tx ? p._tx[r][c] : 32); for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) { const on = f(i) >> j & 1; g.fillStyle = on ? (lit ? '#fff' : '#4a62a8') : lit ? '#2049d4' : '#182655'; g.fillRect(x + i * 4.2, y + j * 4.2, 3.7, 3.7); } }
        u.scr.t.needsUpdate = true;
      },
    },
    servo: {
      top: .9, build(p) {
        const G = new (T().Group)(), b = mat(p?.props?.kind === 'MG996R' ? '#1d1f23' : '#2456b8', { roughness: .35 }); header(G, Lab.PARTS.servo.pins, .8);
        [['#5b3a1c', 0], ['#c4302b', 1], ['#ee8a1a', 2]].forEach(([c, i]) => G.add(tube([[i, .5, .3], [i, .5, 2], [1 + (i - 1) * .35, .8, 4.5], [1 + (i - 1) * .35, 1.2, 6.5]], .17, mat(c))));
        G.add(box(9, 6.4, 4.7, b, 1, 3.2, 8.6), box(12.8, .8, 4.7, b, 1, 5, 8.6), cyl(2.3, 1.2, b, 3.1, 7, 8.6)); const h = new (T().Group)(), w = mat('#f4f4f0'); h.add(cyl(.95, .9, w, 0, 0, 0), box(6.2, .4, 1, w, 2.4, .2, 0), cyl(.4, .5, metal(), 0, .35, 0)); h.position.set(3.1, 8, 8.6); G.add(h); G.userData = { h }; return G;
      },
      upd(G, p, s, dt) {
        const g = s?.mcu && s.supply(p) > 4.2 && !p.dead ? Object.entries(s.mcu.pins).find(([k, q]) => q.servo != null && s.linked(s.net(p, 'SIG'), s.gpioNet(+k))) : null;
        p._a ??= 90; const to = g ? g[1].servo : p._a, st = 500 * dt / 1000, d = to - p._a; const mv = Math.abs(d) > 1; if (mv !== !!p._move) { p._move = mv; s?.changed(); } p._a += Math.max(-st, Math.min(st, d)); G.userData.h.rotation.y = p._a * Math.PI / 180;
      },
    },
  };
  // ---- added models -------------------------------------------------------
  const own = (c, o = {}) => new (T().MeshStandardMaterial)({ color: lc(c), roughness: .5, ...o }); // a material this part may change
  const lamp = (c, w, h, d, x, y, z, base = '#3a2a2a') => { const m = own(base, { emissive: lc(c), emissiveIntensity: 0, roughness: .35 }); return { o: mesh(new (T().BoxGeometry)(w, h, d), m, x, y, z), m }; };
  const setLamp = (l, b) => { l.m.emissiveIntensity = b * 1.6; };
  const pcb = (G, x, z, w, d, c, holes, y = .5, h = .45) => G.add(slab(x, z, w, d, h, mat(c, { roughness: .55 }), y, .35, holes));
  const terminal = (G, pins, y = .9, color = '#2a64c9') => { for (const p of pins) { G.add(box(2, 2, 2.2, mat(color, { roughness: .45 }), p.x, y + 1, p.y)); G.add(cyl(.55, .2, metal(), p.x, y + 2.05, p.y, .55, 14)); G.add(box(.9, .08, .2, '#6d7277', p.x, y + 2.17, p.y)); } };
  const vbox = (G, x, z, w, h, d, c, y = 0) => G.add(box(w, h, d, c, x, y + h / 2, z));
  const twoLegs = (G, a, b, h = 1) => G.add(leg(a, 0, h), leg(b, 0, h));
  const segDraw = (g, x, y, s, bits, on, off) => { // one 7-segment digit on a canvas, s = digit height
    const w = s * .5, t = s * .1, k = s * .08, P = { a: [x + t, y, w - 2 * t, t], b: [x + w - t + k, y + t, t, s / 2 - 1.5 * t], c: [x + w - t + k / 2, y + s / 2 + t / 2, t, s / 2 - 1.5 * t], d: [x + t, y + s - t, w - 2 * t, t], e: [x + k / 2, y + s / 2 + t / 2, t, s / 2 - 1.5 * t], f: [x + k, y + t, t, s / 2 - 1.5 * t], g: [x + t + k / 2, y + s / 2 - t / 2, w - 2 * t, t] };
    'abcdefg'.split('').forEach((n, i) => { g.fillStyle = bits >> i & 1 ? on : off; const [a, b, c, d] = P[n]; g.fillRect(a, b, c, d); });
    g.fillStyle = bits & 128 ? on : off; g.beginPath(); g.arc(x + w + t * 1.2, y + s - t / 2, t * .6, 0, 7); g.fill();
  };
  const lcdModel = (cols, rows, type) => ({
    top: 1.5, build() {
      const W = cols === 20 ? 38.6 : 32, D = cols === 20 ? 23.6 : 13.4, sw = cols * 24 + 16, sh = rows * 38 + 14;
      const G = new (T().Group)(); pcb(G, -.9, -3.6, W, D, '#1d6b3c', [[.2, -2.6, .5], [W - 2, -2.6, .5], [.2, D - 4.6, .5], [W - 2, D - 4.6, .5]], .8, .5); header(G, Lab.PARTS[type].pins, 1.2);
      G.add(print(-.9, -3.6, W, D, 1.32, g => ['GND', 'VCC', 'SDA', 'SCL'].forEach((t, i) => label(g, t, 1.4, i, .55))));
      const bw = W - 4, bd = D - 4.2, cx = -.9 + 2.6 + bw / 2 + .7, cz = -3.6 + 2 + bd / 2; G.add(slab(cx - bw / 2, cz - bd / 2, bw, bd, 2.2, mat('#1a1b1d', { roughness: .4 }), 1.3, .3));
      const fw = bw - 2.2, fd = bd - 2.4; G.add(box(fw + .6, .1, fd + .6, '#0e1a4a', cx, 3.52, cz));
      return Object.assign(G, { userData: { scr: screen(G, sw, sh, fw, fd, cx, 3.6, cz), sw, sh } });
    },
    upd(G, p, s) {
      const pow = s && !p.dead && s.supply(p) > 4.2, u = G.userData, key = `${!!pow}${p._lit}`; if (!p._dirty && u.was === key) return; u.was = key; p._dirty = false;
      const g = u.scr.g, lit = pow && p._lit; g.fillStyle = lit ? '#2450e6' : '#1a2a5c'; g.fillRect(0, 0, u.sw, u.sh);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = 8 + c * 24 + 1, y = 7 + r * 38 + 2, f = lcdGlyph(p, pow && p._tx?.[r] ? p._tx[r][c] : 32); for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) { const on = f(i) >> j & 1; g.fillStyle = on ? (lit ? '#fff' : '#4a62a8') : lit ? '#2049d4' : '#182655'; g.fillRect(x + i * 4.2, y + j * 4.2, 3.7, 3.7); } }
      u.scr.t.needsUpdate = true;
    },
  });
  const spinArm = (G, x, y, z, len, c = '#e8b800') => { const a = new (T().Group)(); a.add(cyl(.4, 1, metal(), 0, 0, 0, .4, 12), box(len, .35, .8, mat(c), len / 2 - .4, .5, 0), cyl(.6, .38, mat(c), 0, .5, 0)); a.position.set(x, y, z); G.add(a); return a; };
  const stepperLeds = (G, x, z) => ['A', 'B', 'C', 'D'].map((k, i) => { const l = lamp('#ff3020', .7, .35, .5, x + i * 1.4, 1.1, z); G.add(l.o); return l; });

  Object.assign(M, {
    inductor: {
      build(p) {
        const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .6, 0], [.5, 1, 0]], .1, metal()), tube([[4, -1.2, 0], [4, .6, 0], [3.5, 1, 0]], .1, metal()));
        const core = cyl(1.25, 2.6, mat('#1e1f22', { roughness: .5 }), 2, 1.9, 0, 1.25, 28); core.rotation.z = Math.PI / 2; G.add(core);
        const w = cyl(1.05, 2.1, mat('#c46a2b', { metalness: .6, roughness: .35 }), 2, 1.9, 0, 1.05, 28); w.rotation.z = Math.PI / 2; w.scale.set(1, 1, 1); G.add(w);
        for (const x of [.7, 3.3]) { const f = cyl(1.6, .35, mat('#1e1f22', { roughness: .5 }), x, 1.9, 0, 1.6, 28); f.rotation.z = Math.PI / 2; G.add(f); }
        for (let i = 0; i < 9; i++) { const r = new (T().Mesh)(new (T().TorusGeometry)(1.07, .07, 6, 24), mat('#d9843e', { metalness: .6, roughness: .3 })); r.position.set(1.1 + i * .225, 1.9, 0); r.rotation.y = Math.PI / 2; G.add(r); }
        const t = print(1, -.5, 2, 1, 3.18, g => label(g, short(p.props.l, 'H'), 2, 0, .62, '#f3f4f6')); G.add(t);
        return G;
      },
    },
    pmos: { build() { const G = new (T().Group)(); for (const x of [0, 1, 2]) G.add(leg(x, 0, 1.2)); G.add(box(4, 3.6, 1.8, '#17181a', 1, 2.9, 0)); const tab = slab(-1, -1.75, 4, 3, .5, metal('#c9cdd2'), 0, .1, [[1, -.4, .6]]); tab.rotation.x = Math.PI / 2; tab.position.set(0, 4.7 + 3, -.65); G.add(tab); const l = print(0, 0, 4, 3.6, 0, g => { label(g, 'IRF4905', 2, 1.1, .62, '#d8dadc'); label(g, 'P-ch', 2, 1.9, .5, '#ff9d8a'); label(g, 'G  D  S', 2, 2.7, .55, '#9aa0a6'); }); l.rotation.x = 0; l.position.set(1, 2.9, .91); G.add(l); return G; } },
    fgen: {
      top: 1.2, build() {
        const G = new (T().Group)(); G.add(box(16, 7, 12, mat('#2c3036', { roughness: .5 }), 3.5, 3.5, -6.4)); G.add(box(16.2, 7.2, .5, mat('#c3c8cd', { roughness: .5 }), 3.5, 3.6, -.35)); G.add(box(9, 3.6, .3, '#1b1e22', 1.4, 4.9, -.24));
        const c = document.createElement('canvas'); c.width = 300; c.height = 110; const t = new (T().CanvasTexture)(c); t.encoding = T().sRGBEncoding; const sc = new (T().Mesh)(new (T().PlaneGeometry)(8.4, 3.1), new (T().MeshBasicMaterial)({ map: t })); sc.position.set(1.4, 4.9, -.08); G.add(sc);
        for (const [x, y, cl] of [[7.2, 6.3, '#f4f5f6'], [8.8, 6.3, '#f4f5f6'], [10.4, 6.3, '#f4f5f6'], [7, 1.3, '#4fcf74']]) G.add(box(1.2, .7, .5, cl, x, y, -.05));
        knob3(G, 8.9, 4, 1.35, '#8d949b'); for (const x of [8.9, 10.7]) knob3(G, x, 1.3, .62, '#8d949b');
        for (const [x, cl] of [[0, '#d3302f'], [3, '#1b1c1e']]) { const o = cyl(.75, 1.2, metal('#c9cdd2'), x, 1.2, 0, .75, 18), r = cyl(.55, .3, mat(cl), x, 1.85, 0, .55, 18); G.add(o, r); }
        G.add(print(-4.5, -1, 16, 1.4, 3.6 + 3.65, g => { label(g, 'FUNCTION GENERATOR', 3.5, -.3, .7, '#c9cdd2'); }));
        const L = print(-1, 0, 5, 1.2, 0, g => { label(g, 'OUT', 0, .6, .55, '#b3261e'); label(g, 'COM', 3, .6, .55, '#1c2024'); }); L.rotation.x = 0; L.position.set(1.5, 2.55, -.08); G.add(L);
        G.userData = { g: c.getContext('2d'), t }; return G;
      },
      upd(G, p, s) {
        const u = G.userData, q = p.props, key = JSON.stringify(q) + !!s; if (u.was === key) return; u.was = key; const g = u.g;
        g.fillStyle = '#0d1a24'; g.fillRect(0, 0, 300, 110); g.fillStyle = q.on ? '#6fe3ff' : '#40606e'; g.font = '600 22px "JetBrains Mono", monospace'; g.textBaseline = 'top';
        const f = q.freq >= 1e6 ? q.freq / 1e6 + ' MHz' : q.freq >= 1e3 ? q.freq / 1e3 + ' kHz' : q.freq + ' Hz'; g.fillText(`${(Lab.WAVES[q.wave] || '').toUpperCase()}  ${f}`, 10, 10); g.font = '18px "JetBrains Mono", monospace'; g.fillText(`${q.vpp} Vpp  off ${q.offset} V`, 10, 44); g.fillText(q.wave === 'square' ? `duty ${q.duty}%   ${q.on ? 'OUT ON' : 'OUT OFF'}` : q.on ? 'OUT ON' : 'OUT OFF', 10, 72); u.t.needsUpdate = true;
      },
    },
    scope: {
      top: 1.2, build() {
        const G = new (T().Group)(); G.add(box(26, 14, 13, mat('#c8ccd1', { roughness: .55 }), 7, 7, -7)); G.add(box(26.2, 14.2, .6, mat('#c3c8cd', { roughness: .5 }), 7, 7.1, -.4)); G.add(box(15.4, 10, .3, '#1b1e22', 3.4, 8.4, -.24));
        const c = document.createElement('canvas'); c.width = 400; c.height = 250; const t = new (T().CanvasTexture)(c); t.encoding = T().sRGBEncoding; const sc = new (T().Mesh)(new (T().PlaneGeometry)(14.4, 9), new (T().MeshBasicMaterial)({ map: t })); sc.position.set(3.4, 8.4, -.08); G.add(sc);
        [['#e0b400', '#1ba6d6'], ['#e0b400', '#1ba6d6'], ['#5d6670', '#e0762a']].forEach((r, i) => r.forEach((cl, j) => knob3(G, 13.4 + j * 3.6, 11.6 - i * 3.1, i === 1 ? .8 : 1.1, cl))); [['#4fcf74', 12.6], ['#f4f5f6', 14.4], ['#3f6df0', 16.2], ['#f4f5f6', 18]].forEach(([cl, x]) => G.add(box(1.4, .8, .5, cl, x, 2.8, -.05)));
        for (const [x, cl] of [[0, '#ffd84a'], [4, '#4ad7ff'], [8, '#1b1c1e']]) { const o = cyl(.8, 1.2, metal('#c9cdd2'), x, 1.2, 0, .8, 18), r = cyl(.58, .3, mat(cl), x, 1.85, 0, .58, 18); G.add(o, r); }
        const L = print(-1, 0, 10, 1.2, 0, g => { label(g, 'CH1', 0, .6, .55, '#7a5c00'); label(g, 'CH2', 4, .6, .55, '#0b5f80'); label(g, 'GND', 8, .6, .55, '#1c2024'); }); L.rotation.x = 0; L.position.set(4, 2.65, -.08); G.add(L);
        G.add(print(-6, -13.5, 26, 13, 14.01, g => label(g, 'DIGITAL OSCILLOSCOPE  2CH', 7, -7, 1, '#6b7076')));
        G.userData = { g: c.getContext('2d'), t, n: 0 }; Lab.scope?.paint(G.userData.g, 400, 250, null); t.needsUpdate = true; return G;
      },
      upd(G, p, s) { const u = G.userData; if (!s || ++u.n % 8) return; Lab.scope?.paint(u.g, 400, 250, p); u.t.needsUpdate = true; },
    },
    irrecv: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1.4, -1.1, 4.8, 6, '#1c1d20'); header(G, Lab.PARTS.irrecv.pins, .9); G.add(print(-1.4, -1.1, 4.8, 6, .96, g => ['S', '−', '+'].forEach((t, i) => label(g, t, i, 1.2, .5))));
        G.add(box(2.6, 2.4, 2.2, '#121315', 1, 2.15, 3.4)); G.add(mesh(new (T().SphereGeometry)(.95, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#121315', { roughness: .25 }), 1, 3.35, 3.4));
        const led = lamp('#ff3020', .5, .3, .4, -.6, 1.1, 3.4); G.add(led.o);
        const rm = new (T().Group)(); rm.add(slab(0, 0, 8.6, 17, .8, mat('#17181b', { roughness: .5 }), 0, 1.2)); rm.add(box(8, .05, 2.6, mat('#9aa0a6', { metalness: .5 }), 4.3, .82, 1.7));
        Lab.IRKEYS.forEach(([t], i) => { const r = Math.floor(i / 3), c = i % 3, x = 1.6 + c * 2.7, z = 3.6 + r * 1.95; const k = new (T().Group)(); k.add(cyl(.8, .4, mat(r < 2 ? '#d23c31' : r === 2 ? '#2b6fd6' : '#f1f1ec', { roughness: .45 }), 0, 0, 0, .8, 18)); const l = print(-.8, -.8, 1.6, 1.6, .21, g => label(g, t, 0, 0, t.length > 2 ? .38 : .6, r < 3 ? '#fff' : '#222')); k.add(l); k.position.set(x, 1, z); k.traverse(o => { o.userData.act = 'ir:' + i; }); rm.add(k); });
        rm.position.set(6, 0, -2); rm.rotation.y = -.15; G.add(rm); G.userData = { led }; return G;
      },
      upd(G, p) { setLamp(G.userData.led, p._blink && performance.now() - p._blink < 160 ? 1 : 0); },
    },
    rtc: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1.6, -1.1, 15, 8.6, '#1c5aa8', [[-.8, 6.6, .45], [12.6, 6.6, .45]]); header(G, Lab.PARTS.rtc.pins, .9); G.add(print(-1.6, -1.1, 15, 8.6, .96, g => { ['GND', 'VCC', 'SDA', 'SCL'].forEach((t, i) => label(g, t, i, 1.3, .42, '#fff', -Math.PI / 2)); label(g, 'DS3231', 6.5, 1.2, .55); }));
        vbox(G, 6.3, 3.6, 3.2, .9, 3.2, '#141517', .95); G.add(cyl(3.1, .9, metal('#c3c7cc'), 9.6, 1.4, 4.2, 3.1, 36), cyl(2.9, .1, metal('#dfe2e5'), 9.6, 1.9, 4.2, 2.9, 36)); G.add(print(6.6, 1.2, 6, 6, 1.96, g => { label(g, 'CR2032', 9.6, 3.9, .6, '#555'); label(g, '3V', 9.6, 4.8, .55, '#555'); }));
        return G;
      },
    },
    mpu: {
      top: 1, build() {
        const G = new (T().Group)(); header(G, Lab.PARTS.mpu.pins, .9); const b = new (T().Group)(); b.position.set(3.5, 1, 3.5); G.add(b);
        b.add(slab(-4.6, -4.6, 9.2, 8.4, .45, mat('#1c5aa8', { roughness: .55 }), -.5, .35, [[-3.8, 2.8, .5], [3.8, 2.8, .5]])); b.add(box(1.8, .5, 1.8, '#141517', 0, .2, -.3));
        b.add(print(-4.6, -4.6, 9.2, 8.4, -.04, g => { ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'].forEach((t, i) => label(g, t, i - 3.5, -2.9, .36, '#fff', -Math.PI / 2)); label(g, 'GY-521', 0, 1.6, .6); g.strokeStyle = '#fff'; g.lineWidth = .1; g.beginPath(); g.moveTo(1.6, 2.8); g.lineTo(3.4, 2.8); g.moveTo(1.6, 2.8); g.lineTo(1.6, 1); g.stroke(); label(g, 'X', 3.7, 2.8, .45); label(g, 'Y', 1.6, .6, .45); }));
        G.userData = { b }; return G;
      },
      upd(G, p) { const b = G.userData.b, sh = p.props.shake && s ? (Math.random() - .5) * .08 : 0; b.rotation.x = p.props.pitch * Math.PI / 180 * .6 + sh; b.rotation.z = -p.props.roll * Math.PI / 180 * .6 + sh; b.rotation.y += p.props.spin * 1e-5; },
    },
    rfid: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -6.3, -1.1, 15.6, 23.6, '#1c5aa8', [[-5.3, 6, .6], [8.3, 6, .6], [-4.8, 20.8, .6], [7.8, 20.8, .6]]); header(G, Lab.PARTS.rfid.pins, .9);
        G.add(print(-6.3, -1.1, 15.6, 23.6, .96, g => { ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3.3V'].forEach((t, i) => label(g, t, i, 1.4, .36, '#fff', -Math.PI / 2)); g.strokeStyle = '#d9b44a'; g.lineWidth = .22; for (let i = 0; i < 4; i++) { const m = i * .7; g.strokeRect(-4.2 + m, 9 + m, 11.4 - 2 * m, 11.2 - 2 * m); } label(g, 'RC522', 1.5, 6, .7); }));
        vbox(G, 1.5, 5.2, 3.4, .6, 3.4, '#141517', .95); const led = lamp('#ff3020', .5, .3, .4, -4.5, 1.1, 3.4); G.add(led.o);
        const card = new (T().Group)(); card.add(slab(-4.3, -2.7, 8.6, 5.4, .2, mat('#f4f4f0', { roughness: .4 }), 0, .4)); card.add(print(-4.3, -2.7, 8.6, 5.4, .21, g => { label(g, 'RFID CARD', 0, -1.2, .6, '#2b6fd6'); label(g, 'DE AD BE EF', 0, .6, .5, '#555'); })); card.traverse(o => { o.userData.act = 'tap0'; });
        const fob = new (T().Group)(); fob.add(slab(-1.6, -2, 3.2, 4, .8, mat('#2557c8', { roughness: .35 }), 0, 1.4, [[0, -1.3, .45]])); fob.traverse(o => { o.userData.act = 'tap1'; });
        card.position.set(16, 0, 8); fob.position.set(16, 0, 16); G.add(card, fob); G.userData = { card, fob, led, home: [card.position.clone(), fob.position.clone()] }; return G;
      },
      upd(G, p, s) {
        const u = G.userData, t = p._tap ? Lab.TAGS.indexOf(p._tap) : -1; [u.card, u.fob].forEach((o, i) => { if (t === i) o.position.set(1.5, 3.2, 14.5); else o.position.copy(u.home[i]); });
        setLamp(u.led, s && !p.dead && s.supply(p) > 2.5 ? 1 : 0);
      },
    },
    uno: {
      top: 2.6, build() {
        const G = new (T().Group)(), P = Lab.PARTS.uno.pins; G.add(slab(-.6, -1.7, 27.6, 21.4, .6, mat('#1d6fa8', { roughness: .5 }), 0, .6, [[.9, 13.3, .5], [25.5, 1.1, .5], [25.5, 15.1, .5], [2.5, -.6, .5]]));
        for (const [a, b, z] of [[9, 16, 0], [18, 25, 0], [10, 17, 19], [19, 24, 19]]) G.add(box(b - a + 1, 2.2, 1, '#151618', (a + b) / 2, 1.7, z));
        for (const q of P) G.add(box(.4, .2, .4, '#3a3a3a', q.x, 2.85, q.y));
        G.add(box(4.8, 4.3, 4.6, metal('#b9bdc2'), -1.4, 2.75, 4.2)); G.add(box(5.6, 4.3, 3.6, '#18191b', -1.8, 2.75, 15.4));
        G.add(box(14, 1.4, 3.6, '#1b1c1e', 15.5, 1.3, 10.3)); for (let i = 0; i < 14; i++) for (const z of [8.4, 12.2]) G.add(box(.35, .8, .5, metal(), 9 + i, .8, z));
        G.add(box(2, .8, 2, '#1b1c1e', 6, 1, 5)); G.add(box(1.6, 1, 1.4, metal('#b9bdc2'), 2.4, 1.1, 1.4), cyl(.45, .5, '#d43a2f', 2.4, 1.8, 1.4));
        G.add(print(-.6, -1.7, 27.6, 21.4, .61, g => { P.forEach(q => label(g, q.n.replace(/^D/, '').replace(/^GND\d/, 'GND'), q.x, q.y ? 17.4 : 1.6, .34, '#fff', -Math.PI / 2)); label(g, 'UNO', 21, 6.5, 1.6); label(g, 'ARDUINO', 21, 8.3, .7); label(g, 'DIGITAL (PWM~)', 17, 2.9, .45); label(g, 'POWER', 14, 16.2, .45); label(g, 'ANALOG IN', 21.5, 16.2, .45); label(g, 'L', 7.4, 2.9, .45); label(g, 'ON', 24.5, 3.2, .45); }));
        const L = lamp('#ffb020', .7, .3, .45, 8, .8, 2.9), on = lamp('#22e05a', .7, .3, .45, 24.5, .8, 4.3); G.add(L.o, on.o); G.userData = { L, on }; return G;
      },
      upd(G, p, s) { setLamp(G.userData.on, s ? 1 : 0); const q = s?.mcu?.pins[13]; setLamp(G.userData.L, q?.mode === 1 ? lin((q.duty ?? q.val) * .012) : 0); },
    },
    lcd: lcdModel(16, 2, 'lcd'), lcd4: lcdModel(20, 4, 'lcd4'),
    ceramic: { build(p) { const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .6, 0], [.7, 1.4, 0]], .09, metal()), tube([[2, -1.2, 0], [2, .6, 0], [1.3, 1.4, 0]], .09, metal())); const d = cyl(1.15, .55, mat('#d8a43a', { roughness: .45 }), 1, 2.4, 0, 1.15, 28); d.rotation.x = Math.PI / 2; G.add(d); const l = print(0, 0, 2, 2, 0, g => label(g, ceramicCode(p.props.u), 1, 1, .8, '#3b2a10')); l.rotation.x = 0; l.position.set(1, 2.4, .29); G.add(l); return G; } },
    zener: { build() { const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .5, 0], [.25, .72, 0], [3.75, .72, 0], [4, .5, 0], [4, -1.2, 0]], .1, metal())); const a = cyl(.42, 1.7, mat('#e58a2a', { roughness: .15, transparent: true, opacity: .85 }), 2, .72, 0), b = cyl(.435, .25, '#1b1c1e', 2.6, .72, 0); a.rotation.z = b.rotation.z = Math.PI / 2; G.add(a, b); return G; } },
    thermistor: { build() { const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, .8, 0], [.85, 2.2, 0]], .08, metal()), tube([[2, -1.2, 0], [2, .8, 0], [1.15, 2.2, 0]], .08, metal())); G.add(mesh(new (T().SphereGeometry)(.75, 20, 14), mat('#2b2f63', { roughness: .3 }), 1, 2.6, 0)); return G; } },
    npn: to92('NPN', '2N2222'), pnp: to92('PNP', '2N2907'),
    mosfet: { build() { const G = new (T().Group)(); for (const x of [0, 1, 2]) G.add(leg(x, 0, 1.2)); G.add(box(4, 3.6, 1.8, '#17181a', 1, 2.9, 0)); const tab = slab(-1, -1.75, 4, 3, .5, metal('#c9cdd2'), 0, .1, [[1, -.4, .6]]); tab.rotation.x = Math.PI / 2; tab.position.set(0, 4.7 + 3, -.65); G.add(tab); const l = print(0, 0, 4, 3.6, 0, g => { label(g, 'IRLZ44N', 2, 1.2, .62, '#d8dadc'); label(g, 'G  D  S', 2, 2.6, .55, '#9aa0a6'); }); l.rotation.x = 0; l.position.set(1, 2.9, .91); G.add(l); return G; } },
    dip: {
      build() {
        const G = new (T().Group)(), L = []; for (let i = 0; i < 4; i++) G.add(leg(i, 0, .4), leg(i, 3, .4)); G.add(box(4.4, 1.3, 3.8, mat('#c8342c', { roughness: .4 }), 1.5, .95, 1.5)); G.add(print(-.7, -.4, 4.4, 3.8, 1.61, g => { label(g, 'ON', -.3, -.1, .55, '#fff', 0, 'left'); [1, 2, 3, 4].forEach((k, i) => label(g, k, i, 3.05, .55)); }));
        for (let i = 0; i < 4; i++) { G.add(box(.62, .1, 2, '#3b1512', i, 1.62, 1.5)); const l = box(.55, .5, .8, '#f4f4f0', i, 1.85, 1.5); l.userData.act = 'toggle:s' + (i + 1); G.add(l); L.push(l); }
        G.userData = { L }; return G;
      },
      upd(G, p) { G.userData.L.forEach((l, i) => { l.position.z = p.props['s' + (i + 1)] ? .95 : 2.05; }); },
    },
    tilt: { build() { const G = new (T().Group)(); twoLegs(G, 0, 2, .6); G.add(cyl(1.15, 3.2, mat('#202226', { roughness: .35 }), 1, 2.2, 0, 1.15, 24), cyl(1.2, .5, metal(), 1, .85, 0, 1.2, 24)); return G; } },
    joystick: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -4, -1.1, 12, 13.5, '#1c1d20', [[-3.1, 11.4, .5], [7.1, 11.4, .5], [-3.1, 2.4, .5], [7.1, 2.4, .5]]); header(G, Lab.PARTS.joystick.pins, .9);
        G.add(print(-4, -1.1, 12, 13.5, .96, g => ['GND', '+5V', 'VRx', 'VRy', 'SW'].forEach((t, i) => label(g, t, i, 1.25, .42, '#fff', -Math.PI / 2))));
        G.add(box(7, 3, 7, '#2c2e31', 2, 2.45, 7)); G.add(mesh(new (T().SphereGeometry)(2.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#3a3c40', { roughness: .4 }), 2, 3.9, 7));
        const st = new (T().Group)(); st.add(cyl(.55, 3, metal('#a7acb2'), 0, 1.5, 0, .55, 14), cyl(2, 1.4, mat('#2d2f33', { roughness: .7 }), 0, 3.6, 0, 1.8, 32), cyl(1.8, .3, mat('#2d2f33', { roughness: .7 }), 0, 4.35, 0, 1.3, 32)); st.position.set(2, 4.2, 7); st.traverse(o => { o.userData.act = 'stick'; }); G.add(st);
        G.userData = { st }; return G;
      },
      upd(G, p) { const st = G.userData.st, t = .45; st.rotation.z = -(p.props.x - 50) / 50 * t; st.rotation.x = -(p.props.y - 50) / 50 * t; st.position.y = p.props.press || p._down ? 3.9 : 4.2; },
    },
    encoder: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1.4, -1.1, 6.8, 8.4, '#1c5aa8', [[-.5, 6.6, .4], [4.5, 6.6, .4]]); header(G, Lab.PARTS.encoder.pins, .9);
        G.add(print(-1.4, -1.1, 6.8, 8.4, .96, g => ['GND', '+', 'SW', 'DT', 'CLK'].forEach((t, i) => label(g, t, i, 1.2, .4, '#fff', -Math.PI / 2))));
        G.add(box(5, 2.4, 5, metal('#b5b9be'), 2, 2.1, 4.2)); const k = new (T().Group)(); k.add(cyl(.95, 2, metal(), 0, 1, 0, .95, 16), cyl(2.3, 2.8, mat('#1f2023', { roughness: .55 }), 0, 3.2, 0, 2.2, 20), box(.3, .1, 1.6, '#e8e8e4', 0, 4.65, -1)); k.position.set(2, 3.3, 4.2); k.traverse(o => { o.userData.act = 'enc'; }); G.add(k);
        G.userData = { k }; return G;
      },
      upd(G, p) { G.userData.k.rotation.y = -(p._det || 0) * Math.PI / 10; G.userData.k.position.y = p._down ? 3 : 3.3; },
    },
    keypad: {
      top: .9, build() {
        const G = new (T().Group)(), K = [], x0 = 3.5 - 13.2, z0 = 7; header(G, Lab.PARTS.keypad.pins, .9);
        G.add(box(8.4, .25, 6, mat('#c9cfd6', { roughness: .5 }), 3.5, .7, 3.6)); for (let i = 0; i < 8; i++) G.add(box(.55, .03, 6, metal('#b98f3a'), i, .84, 3.6));
        G.add(slab(x0, z0, 26.4, 29.2, .45, mat('#16171a', { roughness: .6 }), .35, .9)); G.add(print(x0, z0, 26.4, 29.2, .81, g => { g.fillStyle = '#26282c'; g.fillRect(x0 + .7, z0 + .7, 25, 27.8); }));
        for (let i = 0; i < 16; i++) {
          const r = i >> 2, c = i & 3, x = x0 + 3.9 + c * 6.2, z = z0 + 4 + r * 7, ch = Lab.KEYS[i], col = /[A-D]/.test(ch) ? '#d53b30' : /[*#]/.test(ch) ? '#2b6fd6' : '#f1f1ec';
          const k = new (T().Group)(); k.add(box(4.8, .5, 5, mat(col, { roughness: .45 }), 0, 0, 0)); const l = print(-2.4, -2.5, 4.8, 5, .26, g => label(g, ch, 0, 0, 2.4, col === '#f1f1ec' ? '#222' : '#fff')); k.add(l); k.position.set(x, 1.1, z); k.traverse(o => { o.userData.act = 'key:' + i; }); G.add(k); K.push(k);
        }
        G.userData = { K }; return G;
      },
      upd(G, p) { G.userData.K.forEach((k, i) => { k.position.y = p._key === i ? .9 : 1.1; }); },
    },
    irsensor: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1.6, -1.1, 5.2, 12.5, '#1c5aa8', [[1, 5.2, .55]]); header(G, Lab.PARTS.irsensor.pins, .9); G.add(print(-1.6, -1.1, 5.2, 12.5, .96, g => ['OUT', 'GND', 'VCC'].forEach((t, i) => label(g, t, i, 1.3, .42, '#fff', -Math.PI / 2))));
        G.add(box(2.4, 1.4, 2.4, '#2a64c9', 1, 1.65, 3.2), cyl(.5, .3, '#e8e8e4', 1, 2.45, 3.2)); for (const [x, c] of [[0, '#d8e4ee'], [2, '#151618']]) { const o = cyl(.6, 2.2, mat(c, { roughness: .2, transparent: c !== '#151618', opacity: .85 }), x, 1.6, 10.6); o.rotation.x = Math.PI / 2; G.add(o, mesh(new (T().SphereGeometry)(.6, 14, 8), mat(c, { roughness: .2 }), x, 1.6, 11.7)); }
        const a = lamp('#ff3020', .6, .3, .45, -.6, 1.1, 7.4), b = lamp('#22e05a', .6, .3, .45, 2.6, 1.1, 7.4); G.add(a.o, b.o); G.userData = { a, b }; return G;
      },
      upd(G, p, s) { const on = s && !p.dead && s.supply(p) > 2.8; setLamp(G.userData.a, on ? 1 : 0); setLamp(G.userData.b, on && p.props.near ? 1 : 0); },
    },
    soil: {
      top: 1, build() {
        const G = new (T().Group)(), s = new (T().Shape)(); s.moveTo(-2.6, 1); s.lineTo(4.6, 1); s.lineTo(4.6, 33); s.lineTo(1, 37); s.lineTo(-2.6, 33); s.lineTo(-2.6, 1);
        const g = new (T().ExtrudeGeometry)(s, { depth: .45, bevelEnabled: false }); g.rotateX(Math.PI / 2); G.add(mesh(g, mat('#121315', { roughness: .5 }), 0, .95, 0)); G.add(box(7.2, .45, 2.2, '#121315', 1, .73, 0));
        header(G, Lab.PARTS.soil.pins, .9); G.add(box(5.6, .3, 4.6, '#f3f3ef', 1, 1.1, 4.6)); G.add(print(-2.6, 7.5, 7.2, 14, 1, g2 => { label(g2, 'Capacitive', 1, 9.5, .7); label(g2, 'Soil Moisture', 1, 10.6, .7); label(g2, 'Sensor v1.2', 1, 11.7, .7); }));
        G.add(box(5.2, .06, .5, '#ffffff', 1, 1, 26)); return G;
      },
    },
    gas: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -2.8, -1.1, 8.6, 13, '#1c5aa8', [[-1.9, 11, .45], [4.9, 11, .45]]); header(G, Lab.PARTS.gas.pins, .9); G.add(print(-2.8, -1.1, 8.6, 13, .96, g => ['VCC', 'GND', 'DO', 'AO'].forEach((t, i) => label(g, t, i, 1.3, .42, '#fff', -Math.PI / 2))));
        G.add(cyl(3.6, 2.4, mat('#a9adb2', { metalness: .6, roughness: .35 }), 1.5, 2.15, 6.9, 3.6, 36), cyl(3.1, .2, mat('#d7d9dc', { metalness: .4, roughness: .55, wireframe: false }), 1.5, 3.42, 6.9, 3.1, 36));
        G.add(print(-1.8, 3.6, 6.6, 6.6, 3.53, g => { g.strokeStyle = '#8d9298'; g.lineWidth = .08; for (let i = -1.5; i < 5; i += .35) { g.beginPath(); g.moveTo(i, 3.6); g.lineTo(i + 3, 10.2); g.stroke(); g.beginPath(); g.moveTo(i + 3, 3.6); g.lineTo(i, 10.2); g.stroke(); } }, 60));
        const a = lamp('#ff3020', .6, .3, .45, -1.6, 1.1, 2.8), b = lamp('#22e05a', .6, .3, .45, 4.6, 1.1, 2.8); G.add(a.o, b.o); G.userData = { a, b }; return G;
      },
      upd(G, p, s) { const on = s && !p.dead && s.supply(p) > 4; setLamp(G.userData.a, on ? 1 : 0); setLamp(G.userData.b, on && p.props.gas > 50 ? 1 : 0); },
    },
    buzzer2: { build() { const G = new (T().Group)(); G.add(leg(0, 0, .6), leg(3, 0, .6), cyl(2.4, 3.6, mat('#121315', { roughness: .45 }), 1.5, 2.2, 0, 2.4, 40), print(-.9, -2.4, 4.8, 4.8, 4.02, g => { g.fillStyle = '#f0f0ea'; g.beginPath(); g.arc(1.5, 0, 1.8, 0, 7); g.fill(); label(g, 'ACTIVE', 1.5, .1, .55, '#333'); label(g, '+', -.15, 0, 1.2); })); return G; } },
    motor: {
      build() {
        const G = new (T().Group)(); G.add(tube([[0, -1.2, 0], [0, 2.5, 0], [.4, 3.6, 2.4]], .1, mat('#c4302b')), tube([[3, -1.2, 0], [3, 2.5, 0], [2.6, 3.6, 2.4]], .1, mat('#23262a')));
        const can = cyl(3.9, 10, metal('#c7cbd0'), 1.5, 4.2, 7.5, 3.9, 40); can.rotation.x = Math.PI / 2; const cap = cyl(3.92, 1.2, mat('#e9e9e4'), 1.5, 4.2, 2.9, 3.92, 40); cap.rotation.x = Math.PI / 2; const sh = cyl(.35, 2.4, metal(), 1.5, 4.2, 13.6, .35, 10); sh.rotation.x = Math.PI / 2; G.add(can, cap, sh);
        const f = new (T().Group)(); for (let i = 0; i < 3; i++) { const b = box(1.3, 5, .25, mat(['#e8b800', '#d43a2f', '#2b6fd6'][i]), 0, 2.6, 0); const h = new (T().Group)(); b.rotation.y = .5; h.add(b); h.rotation.z = i * 2.094; f.add(h); } f.add(cyl(.8, 1, mat('#222'), 0, 0, 0)); f.children[3].rotation.x = Math.PI / 2; f.position.set(1.5, 4.2, 14.7); G.add(f);
        G.userData = { f }; return G;
      },
      upd(G, p, s, dt) { const v = s && !p.dead ? s.drop(p, '+', '-') : 0; p._rpm = v * 2000; G.userData.f.rotation.z -= Math.max(-1, Math.min(1, v / 5)) * (dt || 0) * .012; },
    },
    l298n: {
      top: 1.6, build() {
        const G = new (T().Group)(), P = Lab.PARTS.l298n.pin; pcb(G, -3.5, -1.5, 22, 18.5, '#c0302a', [[-2.6, -.6, .5], [17.6, -.6, .5], [-2.6, 16.1, .5], [17.6, 16.1, .5]]);
        terminal(G, ['OUT1', 'OUT2', 'OUT3', 'OUT4', '12V', 'GND', '5V'].map(k => ({ x: P[k].x, y: P[k].y })), .5); header(G, ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].map(k => P[k]), .9);
        vbox(G, 7.5, 5.5, 7, 1.6, 4, '#17181a', .95); for (let i = 0; i < 9; i++) G.add(box(.35, 8, 9, mat('#1d1e21', { metalness: .4, roughness: .45 }), 4.3 + i * .82, 6.5, 5.5)); G.add(box(7.2, 1, 9, mat('#1d1e21', { metalness: .4 }), 7.6, 2.6, 5.5));
        for (const x of [8, 13]) { G.add(box(.95, .9, 2.2, '#1a1a1a', x, 2.3, 15)); }
        G.add(print(-3.5, -1.5, 22, 18.5, .96, g => { label(g, 'L298N', 7.5, 11.6, .9); label(g, 'OUT1', -1, 1.5, .45); label(g, 'OUT2', -1, 6.5, .45); label(g, 'OUT3', 16, 1.5, .45); label(g, 'OUT4', 16, 6.5, .45); ['12V', 'GND', '5V'].forEach((t, i) => label(g, t, 1 + 2 * i, 13, .45)); ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].forEach((t, i) => label(g, t, 8 + i, 12.8, .36, '#fff', -Math.PI / 2)); }));
        const l = lamp('#ff3020', .6, .3, .45, 15, 1.1, 10); G.add(l.o); G.userData = { l }; return G;
      },
      upd(G, p, s) { setLamp(G.userData.l, s && !p.dead && s.drop(p, '12V', 'GND') > 6 ? 1 : 0); },
    },
    stepper: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1.6, -1.2, 13.8, 12.6, '#1f7a45', [[-.8, 10.6, .45], [11.4, 10.6, .45]]); header(G, Lab.PARTS.stepper.pins, .9);
        G.add(print(-1.6, -1.2, 13.8, 12.6, .96, g => { ['IN1', 'IN2', 'IN3', 'IN4'].forEach((t, i) => label(g, t, i, 1.3, .4, '#fff', -Math.PI / 2)); label(g, '−', 5, 1.2, .8); label(g, '+', 6, 1.2, .8); label(g, 'ULN2003', 3, 3.5, .5); }));
        vbox(G, 3, 5.4, 7.8, .9, 2.6, '#141517', .95); const L = stepperLeds(G, 1, 8.6); G.add(box(5.2, 2, 1.8, '#f0efe6', 9.2, 1.95, 5.4));
        const col = ['#2b6fd6', '#ff7ab8', '#e8b800', '#ee7a1a', '#d3302f']; col.forEach((c, i) => G.add(tube([[7.8 + i * .7, 2.4, 5.4], [7.8 + i * .7, 3.5, 5.4], [13 + i * .4, 3, 8], [18 + i * .3, 2.4, 9 + i * .2]], .13, mat(c))));
        G.add(cyl(5.5, 7.6, metal('#c3c7cc'), 23, 4.1, 8.5, 5.5, 40), cyl(5.6, 1.3, mat('#2353b5', { roughness: .4 }), 23, 8.4, 8.5, 5.6, 40), box(3.4, 3.2, 4, mat('#2353b5', { roughness: .4 }), 17.6, 2.6, 9.6), box(17, .25, 2, metal('#c3c7cc'), 23, .9, 8.5));
        G.add(cyl(1.7, .6, metal('#9ca1a6'), 23, 9.3, 5.4, 1.7, 24)); const a = spinArm(G, 23, 9.8, 5.4, 4.5); G.userData = { a, L }; return G;
      },
      upd(G, p) { G.userData.a.rotation.y = (p._steps || 0) / 4096 * Math.PI * 2; const b = p._pat || '0000'; G.userData.L.forEach((l, i) => setLamp(l, b[i] === '1' ? 1 : 0)); },
    },
    a4988: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -1, -1.4, 8, 7, '#5a2f8c'); header(G, Lab.PARTS.a4988.pins, .9);
        G.add(print(-1, -1.4, 8, 7, .96, g => { ['VMOT', 'GND', 'VDD', 'GND', 'STEP', 'DIR', 'EN'].forEach((t, i) => label(g, t, i, 1.4, .36, '#fff', -Math.PI / 2)); label(g, 'A4988', 3, 4.6, .55); }));
        for (let i = 0; i < 5; i++) G.add(box(.32, 2.2, 3.2, mat('#7c8188', { metalness: .7, roughness: .35 }), 1.7 + i * .7, 2.1, 3.6)); G.add(box(3.6, .4, 3.4, mat('#7c8188', { metalness: .7 }), 3.1, 1.15, 3.6));
        const col = ['#23262a', '#2e9e4f', '#d3302f', '#2b6fd6']; col.forEach((c, i) => G.add(tube([[6.3, 1.2, 1 + i * .5], [9, 1.5, 2 + i * .4], [11, 2, 7 + i * .3]], .14, mat(c))));
        G.add(box(16.5, 16.5, 16.5, mat('#1c1d20', { roughness: .45 }), 14, 8.3, 14), box(16.6, 3.4, 16.6, metal('#b5b9be'), 14, 12.9, 14), box(16.6, 3.4, 16.6, metal('#b5b9be'), 14, 3.6, 14));
        G.add(cyl(2.2, .8, metal('#9ca1a6'), 14, 16.9, 14, 2.2, 28)); const a = spinArm(G, 14, 17.3, 14, 6); G.userData = { a }; return G;
      },
      upd(G, p) { G.userData.a.rotation.y = (p._steps || 0) / 200 * Math.PI * 2; },
    },
    relay: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -3, -1.2, 9, 16, '#1c5aa8', [[-2.2, 6, .45], [5.2, 6, .45]]); header(G, Lab.PARTS.relay.pins.slice(0, 3), .9); terminal(G, Lab.PARTS.relay.pins.slice(3), .5);
        G.add(print(-3, -1.2, 9, 16, .96, g => { ['VCC', 'GND', 'IN'].forEach((t, i) => label(g, t, i, 1.3, .42, '#fff', -Math.PI / 2)); ['NO', 'COM', 'NC'].forEach((t, i) => label(g, t, -1 + 2 * i, 11, .45)); }));
        G.add(box(7.6, 6, 6.2, mat('#2353b5', { roughness: .35 }), 1.5, 3.95, 5.6)); G.add(print(-2.3, 2.5, 7.6, 6.2, 6.96, g => { label(g, 'SRD-05VDC', 1.5, 4.6, .55); label(g, '10A 250VAC', 1.5, 5.7, .45); label(g, 'SONGLE', 1.5, 7.3, .7); }));
        const pw = lamp('#ff3020', .6, .3, .45, 4.6, 1.1, 1.6), on = lamp('#22e05a', .6, .3, .45, -1.6, 1.1, 1.6); G.add(pw.o, on.o); G.userData = { pw, on }; return G;
      },
      upd(G, p, s) { const pw = s && !p.dead && s.supply(p) > 3; setLamp(G.userData.pw, pw ? 1 : 0); const c = !!(s && p._scoil); setLamp(G.userData.on, c ? 1 : 0); if (s && c !== !!p._click) { p._click = c; Lab.sfx?.('click'); } },
    },
    seg7: {
      build(p) {
        const G = new (T().Group)(), c = LED[p.props.color]; for (let i = 0; i < 5; i++) G.add(leg(i, 0, .5), leg(i, 6, .5)); G.add(box(5, 3, 7.5, mat('#e9e9e4', { roughness: .5 }), 2, 2, 3)); G.add(box(4.8, .1, 7.3, '#1b1c1e', 2, 3.52, 3));
        const S = {}, t = .5, w = 2.2, h = 2.3, cx = 1.85, cz = 3; const seg = (k, x, z, sw, sd) => { const l = lamp(c, sw, .12, sd, x, 3.6, z, '#2a2626'); G.add(l.o); S[k] = l; };
        seg('a', cx + .15, cz - h, w, t); seg('g', cx, cz, w, t); seg('d', cx - .15, cz + h, w, t); seg('b', cx + w / 2 + .15, cz - h / 2, t, h - .4); seg('c', cx + w / 2 - .05, cz + h / 2, t, h - .4); seg('f', cx - w / 2 + .05, cz - h / 2, t, h - .4); seg('e', cx - w / 2 - .15, cz + h / 2, t, h - .4); seg('dp', cx + w / 2 + .9, cz + h, .55, .55);
        G.userData = { S }; return G;
      },
      upd(G, p, s) { for (const k of Lab.SEGS) setLamp(G.userData.S[k], s && !p.dead ? lin(s.cur(p, k)) : 0); },
    },
    tm1637: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -7.4, -1.2, 17.8, 10.2, '#1c5aa8', [[-6.6, -.4, .45], [9.6, -.4, .45], [-6.6, 8.2, .45], [9.6, 8.2, .45]]); header(G, Lab.PARTS.tm1637.pins, .9);
        G.add(print(-7.4, -1.2, 17.8, 10.2, .96, g => ['CLK', 'DIO', 'VCC', 'GND'].forEach((t, i) => label(g, t, i, 1.3, .42, '#fff', -Math.PI / 2))));
        G.add(box(12.4, 3.2, 5.6, mat('#f1f1ec', { roughness: .5 }), 1.5, 2.55, 4.6)); const sc = screen(G, 256, 110, 12, 5.2, 1.5, 4.18, 4.6); G.userData = { sc }; return G;
      },
      upd(G, p, s) {
        const on = s && !p.dead && p._br >= 0 && s.supply(p) > 2.5, u = G.userData, key = on + String(p._seg) + p._br; if (u.was === key) return; u.was = key;
        const g = u.sc.g, b = .35 + .65 * ((p._br ?? 7) + 1) / 8; g.fillStyle = '#121214'; g.fillRect(0, 0, 256, 110); const onC = `rgba(255,${40 + 30 * b | 0},${30 * b | 0},${b})`;
        for (let i = 0; i < 4; i++) segDraw(g, 18 + i * 60 + (i > 1 ? 14 : 0), 15, 80, on ? (p._seg?.[i] || 0) & (i === 1 ? 127 : 255) : 0, onC, '#2a1c1c');
        g.fillStyle = on && p._seg?.[1] & 128 ? onC : '#2a1c1c'; for (const y of [40, 72]) { g.beginPath(); g.arc(136, y, 5, 0, 7); g.fill(); } u.sc.t.needsUpdate = true;
      },
    },
    multimeter: {
      top: 1.2, build() {
        const G = new (T().Group)(); G.add(slab(-4, -17, 11, 19.5, 2.2, mat('#f2c230', { roughness: .65 }), 0, 1.2)); G.add(slab(-3.2, -16.2, 9.4, 17.9, .3, mat('#2b2d31', { roughness: .6 }), 2.2, .8));
        const sc = screen(G, 180, 70, 7.4, 3, 1.5, 2.56, -13.4); G.add(box(7.9, .05, 3.5, '#9fb59b', 1.5, 2.53, -13.4));
        const d = new (T().Group)(); d.add(cyl(2.7, .7, mat('#1c1d20', { roughness: .5 }), 0, 0, 0, 2.7, 40), box(1, .5, 5, mat('#1c1d20'), 0, .5, 0), box(.25, .1, 2, '#f2f2ee', 0, .78, -1.4)); d.position.set(1.5, 2.85, -6.5); G.add(d);
        G.add(print(-3.2, -16.2, 9.4, 17.9, 2.51, g => { label(g, 'V', -1.6, -6.5, .8); label(g, 'mA', 1.5, -9.9, .8); label(g, 'Ω', 4.6, -6.5, .8); label(g, 'COM', 0, -1.7, .55); label(g, 'VΩmA', 3, -1.7, .5); }));
        for (const [x, c] of [[0, '#1c1d20'], [3, '#d3302f']]) G.add(cyl(.75, .4, mat(c), x, 2.62, 0, .75, 20), cyl(.35, .45, '#000', x, 2.65, 0, .35, 12));
        G.userData = { sc, d }; return G;
      },
      upd(G, p, s) { const u = G.userData; u.d.rotation.y = { V: .8, mA: 0, 'Ω': -.8 }[p.props.mode]; const t = s && !p.dead ? Lab.meter(p, s) : 'OFF'; if (u.was === t) return; u.was = t; const g = u.sc.g; g.fillStyle = '#a8c0a4'; g.fillRect(0, 0, 180, 70); g.fillStyle = '#1b2219'; g.font = '600 34px "JetBrains Mono", monospace'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(t, 172, 38); g.font = '600 13px Chivo, Arial'; g.textAlign = 'left'; g.fillText(p.props.mode === 'V' ? 'DC' : p.props.mode === 'mA' ? 'DC A' : 'OHM', 8, 13); u.sc.t.needsUpdate = true; },
    },
    psu: {
      top: 1.4, build() {
        const G = new (T().Group)(); G.add(slab(-5.5, -15, 14, 13.6, 8.2, mat('#33373d', { roughness: .5 }), 0, .6)); G.add(box(14, 8.2, .4, mat('#202327', { roughness: .5 }), 1.5, 4.1, -1.2));
        const mk = (x, y) => { const c = document.createElement('canvas'); c.width = 160; c.height = 60; const t = new (T().CanvasTexture)(c); t.encoding = T().sRGBEncoding; const o = new (T().Mesh)(new (T().PlaneGeometry)(5, 1.9), new (T().MeshBasicMaterial)({ map: t })); o.position.set(x, y, -.99); G.add(o); return { g: c.getContext('2d'), t }; };
        const dv = mk(-1.6, 6.6), da = mk(4.6, 6.6); for (const x of [-1.6, 4.6]) { const k = cyl(1, .9, mat('#1b1c1e', { roughness: .5 }), x, 3.6, -.6); k.rotation.x = Math.PI / 2; G.add(k); }
        for (const [x, c] of [[0, '#d3302f'], [3, '#1b1c1e']]) { G.add(cyl(.7, 1.4, mat(c, { roughness: .4 }), x, .7, 0, .7, 20), cyl(.45, .2, metal(), x, 1.45, 0, .45, 14)); }
        G.add(print(-5.5, -15, 14, 13.6, 8.21, g => { label(g, 'DC POWER SUPPLY', 1.5, -12, .8, '#c9cdd2'); label(g, '0–24 V  3 A', 1.5, -10.6, .6, '#9aa0a6'); })); G.userData = { dv, da }; return G;
      },
      upd(G, p, s) {
        const u = G.userData, v = s ? s.drop(p, '+', '-') : p.props.v, i = s ? Math.max(0, -s.cur(p, 'i')) : 0, key = v.toFixed(2) + i.toFixed(3) + !!p._cc; if (u.was === key) return; u.was = key;
        for (const [d, t, c] of [[u.dv, v.toFixed(2), '#ff4b3a'], [u.da, i.toFixed(3), p._cc ? '#ffd23a' : '#3aff7a']]) { d.g.fillStyle = '#0b0c0d'; d.g.fillRect(0, 0, 160, 60); d.g.fillStyle = c; d.g.font = '600 38px "JetBrains Mono", monospace'; d.g.textAlign = 'center'; d.g.textBaseline = 'middle'; d.g.fillText(t, 80, 32); d.t.needsUpdate = true; }
      },
    },
  });
  function to92(kind, code) {
    return {
      build() {
        const G = new (T().Group)(); for (const x of [0, 1, 2]) G.add(tube([[x, -1.2, 0], [x, .6, 0], [1 + (x - 1) * .5, 1.3, 0]], .08, metal()));
        const b = mesh(new (T().CylinderGeometry)(1.05, 1.05, 2.2, 24, 1, false, Math.PI / 2, Math.PI), mat('#17181a', { roughness: .4 }), 1, 2.4, 0); b.rotation.y = Math.PI; G.add(b, box(2.1, 2.2, .04, '#17181a', 1, 2.4, .0));
        const l = print(0, 0, 2.1, 2.2, 0, g => { label(g, code, 1.05, .8, .38, '#d8dadc'); label(g, kind, 1.05, 1.45, .4, '#9aa0a6'); label(g, 'E B C', 1.05, 1.95, .3, '#9aa0a6'); }); l.rotation.x = 0; l.position.set(1, 2.4, .03); G.add(l); return G;
      },
    };
  }
  function screen(G, w, h, W, H, x, y, z) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), t = new (T().CanvasTexture)(c); g.fillStyle = '#06090e'; g.fillRect(0, 0, w, h);
    t.encoding = T().sRGBEncoding; t.magFilter = T().NearestFilter; t.minFilter = T().LinearFilter; t.generateMipmaps = false;
    const o = new (T().Mesh)(new (T().PlaneGeometry)(W, H), new (T().MeshBasicMaterial)({ map: t })); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); G.add(o); return { g, t };
  }
  // jumper wire: straight ends in the holes, a smooth arch between them
  // ---- solar power, Arduino Mega and the fish feeder ----------------------------
  const face = (G, text, x, y, z, w, h, size, color = '#fff', sub) => { const l = print(-w / 2, -h / 2, w, h, 0, g => { label(g, text, 0, sub ? -h * .16 : 0, size, color); if (sub) label(g, sub, 0, h * .24, size * .6, color); }); l.rotation.x = 0; l.position.set(x, y, z); G.add(l); return l; };
  const lcdFace = (G, w, h, x, y, z, cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = new (T().CanvasTexture)(c); t.encoding = T().sRGBEncoding; const o = new (T().Mesh)(new (T().PlaneGeometry)(w, h), new (T().MeshBasicMaterial)({ map: t })); o.position.set(x, y, z); G.add(o); return { g: c.getContext('2d'), t, o }; };
  const sunCell = (W, H) => print(0, 0, W, H, 0, g => { g.fillStyle = '#0b1c3d'; g.fillRect(0, 0, W, H); const nx = Math.round(W / 4), ny = Math.round(H / 4), cw = W / nx, ch = H / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = g.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch); q.addColorStop(0, '#1d4a94'); q.addColorStop(1, '#12306a'); g.fillStyle = q; g.fillRect(i * cw + .12, j * ch + .12, cw - .24, ch - .24); g.fillStyle = 'rgba(205,220,240,.55)'; for (const k of [.33, .67]) g.fillRect(i * cw + cw * k, j * ch + .12, .07, ch - .24); } }, 24);
  const panelMesh = (W, H) => { const g = new (T().Group)(); g.add(box(W + .8, .7, H + .8, metal('#c3c8cd'), 0, 0, 0)); const f = sunCell(W, H); f.position.set(0, .37, 0); g.add(f); return g; };
  Object.assign(M, {
    mega: {
      top: 2.6, build() {
        const G = new (T().Group)(), P = Lab.PARTS.mega.pins; G.add(slab(-2, -1.7, 41, 22, .6, mat('#0e7886', { roughness: .5 }), 0, .6, [[1, 1, .5], [1, 18, .5], [34.6, 1.6, .5], [33.8, 18.9, .4]]));
        for (const [a, b, z] of [[7, 14, 0], [16, 23, 0], [25, 32, 0], [8, 14, 19], [16, 23, 19], [25, 32, 19]]) G.add(box(b - a + .95, 2.2, 1, '#151618', (a + b) / 2, 1.7, z)); G.add(box(1.95, 2.2, 17.95, '#151618', 36.5, 1.7, 9.5));
        for (const q of P) G.add(box(.4, .2, .4, '#3a3a3a', q.x, 2.85, q.y));
        G.add(box(4.8, 4.3, 4.6, metal('#b9bdc2'), -2.6, 2.75, 4.2), box(5.6, 4.3, 3.6, '#18191b', -2.8, 2.75, 15.4)); const chip = box(5.6, .7, 5.6, '#17181a', 20, 1, 9.6); G.add(chip); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) G.add(box(.18, .2, .6, metal(), 17.4 + i * .4, .8, 9.6 + s * 3), box(.6, .2, .18, metal(), 20 + s * 3, .8, 7 + i * .4));
        G.add(box(2, .8, 2, '#1b1c1e', 6, 1, 6), box(1.6, 1, 1.4, metal('#b9bdc2'), 31, 1.1, 10), cyl(.45, .5, '#d43a2f', 31, 1.8, 10));
        G.add(print(-2, -1.7, 41, 22, .61, g => { P.forEach(q => { if (q.x < 34) label(g, q.n.replace(/^D/, '').replace(/^GND\d/, 'GND'), q.x, q.y ? 17.5 : 1.5, .36, '#fff', -Math.PI / 2); else label(g, q.n.replace(/^D/, '').replace(/^GND\d/, 'G').replace(/^5V\d/, '5V'), q.x === 36 ? 35 : 38.35, q.y, .36); }); label(g, 'MEGA', 11.5, 9, 1.7); label(g, '2560', 11.5, 10.9, 1); label(g, 'ARDUINO', 11.5, 7.2, .7); label(g, 'PWM', 15, 3.1, .5); label(g, 'SERIAL', 28.5, 3.1, .5); label(g, 'POWER', 11, 15.9, .5); label(g, 'ANALOG IN', 24, 15.9, .5); label(g, 'DIGITAL', 34, 9.5, .5, '#fff', -Math.PI / 2); }));
        const L = lamp('#ffb020', .7, .3, .45, 8, .8, 4), on = lamp('#22e05a', .7, .3, .45, 31, .8, 5); G.add(L.o, on.o); G.userData = { L, on }; return G;
      },
      upd(G, p, s) { const up = s && Lab.PARTS.mega.on(p); setLamp(G.userData.on, up ? 1 : 0); const q = s?.mcu?.pins[13]; setLamp(G.userData.L, up && q?.mode === 1 ? lin((q.duty ?? q.val) * .012) : 0); },
    },
    nodemcu: {
      top: 1.2, build() {
        const G = new (T().Group)(), P = Lab.PARTS.nodemcu.pins; pcb(G, -2.6, -1, 19.6, 11, '#17191c', [[-1.9, -.3, .4], [-1.9, 9.3, .4], [16.3, -.3, .4], [16.3, 9.3, .4]], .8, .45);
        for (const y of [0, 9]) header(G, P.filter(q => q.y === y), .8);
        G.add(slab(8.4, 1.3, 8.4, 6.4, .5, mat('#24446e'), 1.25, .1), box(5, 1, 4.8, metal('#c9cdd2'), 11.6, 2.1, 4.5), box(2.6, 1, 3, metal('#b9bdc2'), -2.2, 1.7, 4.5)); G.add(box(1.6, .5, 1.6, '#17181a', 4.2, 1.5, 4.5)); for (const z of [1.7, 7.3]) G.add(box(1.2, .6, 1.2, metal('#c9cdd2'), .3, 1.5, z));
        G.add(print(9.2, 2.2, 5, 4.8, 2.62, g => { label(g, 'ESP8266MOD', 11.6, 4, .6, '#333'); label(g, 'AI-THINKER', 11.6, 5, .42, '#444'); }), print(-2.6, -1, 19.6, 11, 1.27, g => { P.forEach(q => label(g, q.n.replace(/(GND|RSV)\d|(3V3)[bc]/, '$1$2'), q.x, q.y ? 7.75 : 1.25, .3, '#fff', -Math.PI / 2)); label(g, 'NodeMCU', 4.6, 2.9, .55); }));
        const l = lamp('#2f8dff', .6, .3, .5, 7.4, 1.4, 4.5); G.add(l.o); G.userData = { l }; return G;
      },
      upd(G, p, s) { const b = s && p._pw; setLamp(G.userData.l, !b ? 0 : p._online ? (s.t - (p._blink ?? -1e9) < 4e5 ? (s.t / 6e4 & 1) : 1) : (s.t / 2.5e5 & 1)); },
    },
    solar: {
      top: 1.4, build() {
        const G = new (T().Group)(), q = panelMesh(26, 20); q.rotation.x = .5; q.position.set(1.5, 9.5, -14); G.add(q); for (const x of [-9, 12]) { G.add(box(.8, 13.6, .8, metal('#8f959b'), x, 6.8, -22), box(.8, 4.6, .8, metal('#8f959b'), x, 2.3, -6), box(.8, .8, 17, metal('#8f959b'), x, .4, -14)); }
        G.add(box(6, 1, 2.4, '#1b1c1e', 1.5, .5, -.4)); for (const [x, c] of [[0, '#d3302f'], [3, '#3a3d42']]) G.add(cyl(.6, .5, mat(c), x, 1.2, 0, .6, 18), tube([[x, 1, -.6], [x, 1, -3], [1.5, 6.5, -12]], .22, mat(c))); return G;
      },
    },
    charger: {
      top: 1.6, build() {
        const G = new (T().Group)(), P = Lab.PARTS.charger.pins; G.add(slab(-3, -14, 18.5, 15.6, 3.4, mat('#1d4f8f', { roughness: .45 }), 0, .8), slab(-1.6, -12.8, 15.7, 9.6, .3, mat('#22262b', { roughness: .4 }), 3.4, .5)); G.add(box(17, 1.7, 2.6, '#2b8a4f', 6.25, .85, 1)); for (const q of P) G.add(cyl(.6, .3, metal(), q.x, 1.7, 0, .6, 14));
        const c = lcdFace(G, 9.4, 5.6, 5, 3.76, -8.9, 240, 144); c.o.rotation.x = -Math.PI / 2; for (const x of [11.4, 13]) G.add(cyl(.55, .4, '#d6dade', x, 3.9, -9.6, .55, 18));
        G.add(print(-3, -4, 18.5, 5, 3.42, g => { ['PV +', 'PV −', 'BAT +', 'BAT −', 'LOAD +', 'LOAD −'].forEach((t, i) => label(g, t, i * 2.5, .6, .5)); label(g, 'SOLAR CHARGE CONTROLLER', 6.25, -1.9, .72); })); G.userData = { c }; return G;
      },
      upd(G, p, s) {
        const u = G.userData, v = s ? s.drop(p, 'BAT+', 'BAT-') : 0, i = s ? Math.max(0, s.cur(p, 'chg')) : 0, l = s && p._load ? Math.max(0, s.cur(p, 'ld')) : 0, k = [v.toFixed(1), i.toFixed(1), l.toFixed(1)].join(); if (u.k === k) return; u.k = k; const g = u.c.g; g.fillStyle = v > 8 ? '#9fc4dc' : '#5d6f79'; g.fillRect(0, 0, 240, 144); u.c.t.needsUpdate = true; if (v < 8) return;
        g.fillStyle = '#12202a'; g.font = '700 58px "JetBrains Mono", monospace'; g.textBaseline = 'middle'; g.fillText(v.toFixed(1) + 'V', 14, 48); g.font = '600 19px "JetBrains Mono", monospace'; g.fillText(`SUN ${i.toFixed(1)}A`, 14, 100); g.fillText(`OUT ${l.toFixed(1)}A`, 130, 100); g.font = '18px "JetBrains Mono", monospace'; g.fillText(i > .02 ? 'charging' : 'not charging', 14, 128);
      },
    },
    accu: { top: 15.4, build() { const G = new (T().Group)(); G.add(box(18, 13, 11, mat('#1c1e22', { roughness: .5 }), 4, 6.5, -2), box(18.2, 1.2, 11.2, mat('#2a2d32'), 4, 13.4, -2)); for (const [x, c] of [[0, '#d3302f'], [8, '#101113']]) G.add(box(2.4, .5, 2.4, mat(c), x, 14.2, 0), cyl(.5, .9, metal(), x, 14.8, 0, .5, 12)); const f = print(-7, -4, 14, 8, 0, g => { g.fillStyle = '#e6e8ea'; g.fillRect(-7, -4, 14, 8); g.fillStyle = '#c4302b'; g.fillRect(-7, -4, 14, 2.2); label(g, 'RECHARGEABLE', 0, -2.9, 1); label(g, '12 V  7 Ah', 0, .1, 2, '#1b1d20'); label(g, 'SEALED LEAD-ACID', 0, 2.4, .8, '#444'); }); f.rotation.x = 0; f.position.set(4, 6.4, 3.52); G.add(f); return G; } },
    buck: {
      top: 1.2, build() {
        const G = new (T().Group)(); pcb(G, -1.2, -1.4, 18.4, 8.8, '#1f56b0', [[2, 6.6, .4], [14, -.6, .4]]); for (const q of Lab.PARTS.buck.pins) G.add(cyl(.55, .1, gold(), q.x, 1, q.y, .55, 16));
        const cap = x => G.add(cyl(1.6, 3.2, metal('#c9cdd2'), x, 2.6, 3, 1.6, 30), box(3.5, .5, 3.5, '#1a1b1d', x, 1.2, 3)); cap(3); cap(13.4); G.add(box(4.6, 2.6, 4.6, '#2b2d31', 8.8, 2.3, 4.2), cyl(1.5, .1, mat('#7a4a22'), 8.8, 3.65, 4.2), box(3.4, 1.7, 3.2, '#17181a', 6.4, 1.8, -.2), box(3.6, 1.8, 1.8, '#2a55c8', 10.8, 1.9, -.4), cyl(.4, .4, gold(), 12, 2.9, -.4, .4, 12));
        G.add(print(-1.2, -1.4, 18.4, 8.8, .97, g => { label(g, 'IN+', 0, 1.1, .5); label(g, 'IN−', 0, 4.9, .5); label(g, 'OUT+', 15.9, 1.1, .5); label(g, 'OUT−', 15.9, 4.9, .5); label(g, 'LM2596', 6, 6.6, .55); })); const l = lamp('#ff3020', .6, .3, .45, 15, 1.1, 3); G.add(l.o); G.userData = { l }; return G;
      },
      upd(G, p, s) { setLamp(G.userData.l, s && p._pw && !p.dead ? 1 : 0); },
    },
    bts7960: {
      top: 1.7, build() {
        const G = new (T().Group)(), P = Lab.PARTS.bts7960.pins; pcb(G, -4.6, -20, 16.6, 21.2, '#1c4fa0', [[-3.8, .3, .5], [11.2, .3, .5], [-3.8, -15.2, .5], [11.2, -15.2, .5]]); header(G, P.slice(0, 8), .9); terminal(G, P.slice(8), .5, '#2f9e55');
        for (let i = 0; i < 8; i++) G.add(box(13, 3.4, .5, mat('#8d949b', { metalness: .6, roughness: .4 }), 3.7, 3.6, -14 + i * 1.25)); G.add(box(13.4, 1, 10, mat('#8d949b', { metalness: .6, roughness: .4 }), 3.7, 1.7, -9.6), cyl(1.5, 3.6, mat('#1f2430'), 9.6, 2.7, -2.7, 1.5, 24));
        G.add(print(-4.6, -20, 16.6, 21.2, .97, g => { P.slice(0, 8).forEach(q => label(g, q.n, q.x, -2, .42, '#fff', -Math.PI / 2)); P.slice(8).forEach(q => label(g, q.n.replace('-', '−'), q.x, -15.9, .75)); label(g, 'BTS7960  43A', 1.6, -3.9, .55); })); const l = lamp('#ff3020', .6, .3, .45, -3.2, 1.1, -2.5); G.add(l.o); G.userData = { l }; return G;
      },
      upd(G, p, s) { setLamp(G.userData.l, s && !p.dead && s.supply(p) > 3 ? 1 : 0); },
    },
    motor755: {
      top: 1.2, build() {
        const G = new (T().Group)(), h = (m, z, r, l) => { const o = cyl(r, l, m, 1.5, 6, z, r, 44); o.rotation.x = Math.PI / 2; return o; }; G.add(h(metal('#a9afb6'), -11, 5.4, 15), h(metal('#82888f'), -11, 5.7, 7), h(mat('#1a1b1d'), -3.2, 5, 1), h(metal(), -20.5, .7, 5)); G.add(box(9, 1.4, 12, '#3b4148', 1.5, .3, -11));
        for (const [x, c] of [[0, '#c4302b'], [3, '#23262a']]) G.add(tube([[x, 1, 0], [x, 1.6, -1.2], [x, 5, -2.8]], .24, mat(c)), cyl(.45, .5, metal(), x, 1, 0, .45, 12)); const f = new (T().Group)(); for (let i = 0; i < 4; i++) { const g = new (T().Group)(); g.add(box(1, 3.4, .3, i % 2 ? '#e8b800' : '#d43a2f', 0, 1.9, 0)); g.rotation.z = i * Math.PI / 2; f.add(g); } f.position.set(1.5, 6, -22.6); G.add(f); G.userData = { f }; return G;
      },
      upd(G, p, s, dt) { const v = s && !p.dead ? s.drop(p, '+', '-') : 0; G.userData.f.rotation.z += Math.max(-1, Math.min(1, v / 12)) * (dt || 0) * .014; },
    },
    feeder: {
      top: .8, build() {
        const G = new (T().Group)(), X = 8, Z = -14, steel = mat('#2b2f34', { roughness: .5, metalness: .3 }), blue = new (T().MeshStandardMaterial)({ color: lc('#1c3fd0'), roughness: .25, transparent: true, opacity: .62 });
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const l = tube([[X + i * 11, 0, Z + j * 11], [X + i * 8, 24, Z + j * 8]], .5, steel); G.add(l); } for (const y of [1, 24]) { const r = y === 1 ? 10.9 : 8; for (const s of [-1, 1]) G.add(box(2 * r, .8, .8, steel, X, y, Z + s * r), box(.8, .8, 2 * r, steel, X + s * r, y, Z)); }
        G.add(box(3.4, .7, 3.4, steel, 0, .3, -.6), cyl(.45, .5, metal(), 0, .6, 0, .45, 12), tube([[0, .4, -.6], [-2.6, .4, -2.6]], .3, steel));
        const tank = cyl(9, 19, blue, X, 34.5, Z, 9, 40); tank.castShadow = true; G.add(tank); for (const y of [25, 30, 39, 44]) G.add(cyl(9.25, .7, mat('#1733a8', { roughness: .35 }), X, y, Z, 9.25, 40)); G.add(cyl(8.2, 1.6, mat('#15171a'), X, 44.9, Z, 8.6, 40));
        const food = cyl(8.6, 1, mat('#a9713a', { roughness: .95 }), X, 26, Z, 8.6, 32); G.add(food); G.add(cyl(8.8, 7.5, metal('#aeb4ba'), X, 21, Z, 1.7, 36), cyl(1.7, 3, metal('#aeb4ba'), X, 15.8, Z, 1.7, 20));
        const gate = new (T().Group)(); gate.add(box(4.4, .35, 4.4, metal('#d9dcdf'), 2.1, 0, 0)); gate.position.set(X - 2.1, 14, Z); G.add(gate); G.add(box(2.6, 2.4, 1.6, '#1d1f23', X - 3.6, 15, Z));
        const disc = new (T().Group)(); disc.add(cyl(4.4, .35, metal('#c3c8cd'), 0, 0, 0, 4.4, 32)); for (let i = 0; i < 4; i++) { const v = box(4, 1, .3, metal('#9aa0a6'), 2.1, .6, 0), h = new (T().Group)(); h.add(v); h.rotation.y = i * Math.PI / 2; disc.add(h); } disc.position.set(X, 10.5, Z); G.add(disc, cyl(2.2, 5, metal('#a9afb6'), X, 7.4, Z, 2.2, 28), box(6, .6, 6, steel, X, 4.8, Z)); for (const s of [-1, 1]) G.add(box(.5, .6, 22, steel, X + s * 2.6, 4.5, Z));
        G.add(box(5.4, 9, 2, mat('#d9dcdf', { roughness: .5 }), X, 34, Z + 9.6)); face(G, 'CONTROL', X, 35, Z + 10.62, 5, 3, .8, '#33383e'); for (const x of [-1.6, 1.6]) { const e = cyl(1.1, 1.2, metal(), X + x - 3, 46, Z + 4, 1.1, 20); G.add(e); }
        G.add(box(1, 8, 1, steel, X, 49.5, Z)); const sp = panelMesh(18, 12); sp.rotation.x = .32; sp.position.set(X, 54, Z); G.add(sp);
        // the pond, with a black liner round the edge
        const px = 23, pz = -31, W = 52, D = 32; G.add(slab(px, pz, W, D, 2.6, mat('#17191b', { roughness: .7 }), 0, 3)); const water = slab(px + 1.6, pz + 1.6, W - 3.2, D - 3.2, .1, new (T().MeshStandardMaterial)({ color: lc('#1f7f78'), roughness: .12, metalness: .1, transparent: true, opacity: .78 }), 3.3, 2.4); G.add(slab(px + 1.6, pz + 1.6, W - 3.2, D - 3.2, .1, mat('#0b3a3c'), 2.62, 2.4), water);
        const fish = Array.from({ length: 7 }, (_, i) => { const f = new (T().Group)(), m = mat(['#ff8a1f', '#f2f2ee', '#ffb02e'][i % 3], { roughness: .4 }), b = mesh(new (T().SphereGeometry)(1, 16, 10), m); b.scale.set(1.9, .45, .75); const t = mesh(new (T().ConeGeometry)(.8, 1.3, 4), m, -2.2, 0, 0); t.rotation.z = -Math.PI / 2; t.scale.z = .35; f.add(b, t); f.position.y = 3.42; G.add(f); return { o: f, a: i * .9, x: px + 12 + i * 5, z: pz + 8 + (i * 7) % 17, h: i }; });
        const bits = Array.from({ length: 46 }, () => { const o = mesh(new (T().SphereGeometry)(.34, 6, 5), mat('#a9713a')); o.visible = false; o.castShadow = false; G.add(o); return { o, on: false }; });
        const pile = mesh(new (T().ConeGeometry)(1, 1, 20), mat('#a9713a', { roughness: .95 }), X, 11, Z); pile.visible = false; G.add(pile);
        G.userData = { food, gate, disc, fish, bits, pile, X, Z, px, pz, W, D, t: 0 }; return G;
      },
      upd(G, p, s, dt) {
        const u = G.userData, l = Math.max(.001, p.props.food / 100), k = (dt || 0) / 1000; u.food.scale.y = l * 18; u.food.position.y = 25.2 + l * 9; u.food.visible = l > .002; u.gate.rotation.y = s ? (p._gate || 0) * 1.5 : 0; if (!s) { for (const b of u.bits) { b.on = false; b.o.visible = false; } u.pile.visible = false; if (u.t) return; } u.t += k;
        const v = s ? p._spin || 0 : 0; u.disc.rotation.y -= Math.max(-1, Math.min(1, v / 8)) * k * 16; const h = Math.min(3.2, (p._pile || 0) * 1.4); u.pile.visible = h > .1; u.pile.scale.set(h, h, h); u.pile.position.y = 10.7 + h / 2;
        if (p._flow && Math.random() < .75) { const b = u.bits.find(q => !q.on); if (b) { const go = Math.abs(v) > 1.5; Object.assign(b, { on: true, rest: 0, vx: go ? 26 + Math.random() * 40 : 0, vz: go ? (Math.random() - .5) * 30 : 0, vy: go ? 14 + Math.random() * 10 : -2, go }); b.o.position.set(u.X + (go ? 4 : 0), go ? 11.5 : 14, u.Z); b.o.visible = true; } }
        let eat = null;
        for (const b of u.bits) if (b.on) { const o = b.o.position; if (!b.rest) { b.vy -= 45 * k; o.x += b.vx * k; o.y += b.vy * k; o.z += b.vz * k; if (o.y < (b.go ? 3.5 : 11.2)) { o.y = b.go ? 3.5 : 11.2; b.rest = u.t; o.z = Math.max(u.pz + 3, Math.min(u.pz + u.D - 3, o.z)); if (b.go) o.x = Math.max(u.px + 3, Math.min(u.px + u.W - 3, o.x)); } } else { if (b.go) eat ??= o; if (u.t - b.rest > (b.go ? 3 : .4)) { b.on = false; b.o.visible = false; } } }
        u.fish.forEach((f, i) => { const tx = eat ? eat.x + Math.cos(i) * 2.5 : u.px + u.W / 2 + Math.cos(u.t * .28 + i * 1.7) * (u.W / 2 - 6), tz = eat ? eat.z + Math.sin(i * 2) * 2.5 : u.pz + u.D / 2 + Math.sin(u.t * .4 + i * 2.3) * (u.D / 2 - 5), dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(d, (eat ? 13 : 6) * k); if (!u.go) { f.x = tx; f.z = tz; } else { f.x += dx / d * sp; f.z += dz / d * sp; } let e = Math.atan2(-dz, dx) - f.a; e = Math.atan2(Math.sin(e), Math.cos(e)); f.a += e * Math.min(1, k * 4); f.o.position.x = f.x; f.o.position.z = f.z; f.o.rotation.y = f.a + Math.sin(u.t * 9 + i) * .13; }); u.go = true;
      },
    },
  });
  Lab.kit = { mat, metal, gold, mesh, box, cyl, slab, tube, print, label, header, lamp, setLamp, pcb }; // for models in other files
  Lab.wireMesh = (a, b, color) => {
    const V3 = T().Vector3, G = new (T().Group)(), d = Math.hypot(a[0] - b[0], a[2] - b[2]), h = Math.max(a[1], b[1]) + Math.min(7, 1.2 + d * .13), L = (k, y) => new V3(a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k);
    const path = new (T().CatmullRomCurve3)([new V3(a[0], a[1] + .25, a[2]), new V3(a[0], a[1] + .9, a[2]), L(.14, h - (h - a[1]) * .22), L(.5, h), L(.86, h - (h - b[1]) * .22), new V3(b[0], b[1] + .9, b[2]), new V3(b[0], b[1] + .25, b[2])], false, 'centripetal');
    G.add(mesh(new (T().TubeGeometry)(path, 44, .23, 8), mat(color, { roughness: .45 })));
    for (const q of [a, b]) G.add(cyl(.27, .9, mat('#17181a'), q[0], q[1] + .5, q[2], .27, 10), cyl(.1, 1, metal(), q[0], q[1] - .2, q[2], .1, 6));
    return G;
  };
}
