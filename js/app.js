// The workbench: scene, mouse and touch, wiring, inspector, editor, run loop.
{
  const Lab = globalThis.Lab, THREE = globalThis.THREE, $ = s => document.querySelector(s), P = Lab.PARTS;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const KEY = 'electronics-lab-1', BOARD = 3.4;
  const WIRES = ['#d3302f', '#23262a', '#e8b800', '#2e9e4f', '#2b6fd6', '#ee7a1a', '#e9e9e4', '#8a4fc2'];
  let st = { parts: [], wires: [], code: '' }, sel = null, undo = [], redo = [], running = false, sim = new Lab.Sim(), nextId = 1, wireCol = 2, soundOn = true;
  let cm = null, probing = false, dirty = true, badLine = null;

  // ---- editor -------------------------------------------------------------
  const ta = $('#code');
  if (globalThis.CodeMirror) { cm = CodeMirror.fromTextArea(ta, { mode: 'text/x-c++src', lineNumbers: true, indentUnit: 2, tabSize: 2, extraKeys: { Tab: c => c.somethingSelected() ? c.indentSelection('add') : c.replaceSelection('  '), 'Ctrl-Enter': () => run(), 'Cmd-Enter': () => run() } }); cm.on('change', () => { st.code = cm.getValue(); mark(null); save(); }); }
  else ta.oninput = () => { st.code = ta.value; save(); };
  const setCode = c => { st.code = c; cm ? cm.setValue(c) : (ta.value = c); };
  const mark = l => { if (!cm) return; if (badLine !== null) cm.removeLineClass(badLine, 'background', 'bad'); badLine = null; if (l) { badLine = l - 1; cm.addLineClass(badLine, 'background', 'bad'); cm.scrollIntoView({ line: badLine, ch: 0 }, 60); } };

  // ---- state --------------------------------------------------------------
  const data = () => ({ parts: st.parts.map(({ id, type, x, y, rot, props }) => ({ id, type, x, y, rot, props: { ...props } })), wires: st.wires.map(w => ({ id: w.id, a: w.a, b: w.b, color: w.color })), code: st.code });
  let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data())); } catch {} }, 300); };
  const snap = () => { undo.push(JSON.stringify(data())); if (undo.length > 60) undo.shift(); redo = []; buttons(); };
  const buttons = () => { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; };
  const valid = d => {
    if (!d || !Array.isArray(d.parts) || !Array.isArray(d.wires)) throw new Error('This is not a saved project');
    const parts = d.parts.filter(p => Object.hasOwn(P, p.type)).map(p => ({ id: String(p.id), type: p.type, x: Math.round(+p.x) || 0, y: Math.round(+p.y) || 0, rot: (p.rot | 0) & 3, props: { ...P[p.type].props, ...p.props } }));
    const ok = q => { const p = parts.find(x => x.id === q?.[0]); return p && Object.hasOwn(P[p.type].pin, q[1]); };
    return { parts, wires: d.wires.filter(w => ok(w.a) && ok(w.b)).map((w, i) => ({ id: String(w.id ?? 'w' + i), a: w.a, b: w.b, color: /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : WIRES[2] })), code: String(d.code ?? '') };
  };
  function restore(d, keepCode) {
    const code = st.code; st = valid(d); if (keepCode) st.code = code; else setCode(st.code);
    for (const o of [...st.parts, ...st.wires]) nextId = Math.max(nextId, (+/\d+$/.exec(o.id)?.[0] || 0) + 1);
    select(null); sync(); save(); buttons();
  }
  const travel = (from, to) => { if (!from.length) return; to.push(JSON.stringify(data())); const d = JSON.parse(from.pop()); restore(d, true); };
  // Any structural change: redraw and rewire the simulation, which keeps running.
  function sync() { sim.load(st.parts, st.wires); if (sim.mcu && !sim.esp) sim.mcu = null; drawAll(); Lab.scope?.sync(); Lab.inst?.refresh(); const n = st.parts.filter(p => !P[p.type].board).length; $('#stats').textContent = `${n} part${n === 1 ? '' : 's'} · ${st.wires.length} wire${st.wires.length === 1 ? '' : 's'}`; }

  // ---- scene --------------------------------------------------------------
  const bench = $('#bench');
  let ren, scene, cam, ctl, partsG, wiresG, ray, hl, preview, selBox;
  const meshes = new Map(), wmesh = new Map();
  function setup3d() {
    ren = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); ren.outputEncoding = THREE.sRGBEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#454b51');
    // small studio for reflections on metal
    const pm = new THREE.PMREMGenerator(ren), env = new THREE.Scene(); env.background = new THREE.Color('#6b7076');
    for (const [x, y, z, s, c] of [[0, 9, 0, 8, 5], [9, 3, 4, 5, 2.2], [-9, 4, -3, 5, 1.6]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(s, .3, s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); if (!x) m.rotation.set(0, 0, 0); env.add(m); }
    scene.environment = pm.fromScene(env, .03).texture;
    scene.add(new THREE.HemisphereLight('#ffffff', '#6a6f76', .3));
    const sun = new THREE.DirectionalLight('#fff6e8', .8); sun.position.set(-5, 70, -25); sun.target.position.set(30, 0, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 50, bottom: -50, near: 5, far: 160 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; scene.add(sun, sun.target);
    const lin = c => new THREE.Color(c).convertSRGBToLinear(); const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: lin('#363b41'), roughness: .95, envMapIntensity: .4 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.02; floor.receiveShadow = true; scene.add(floor);
    const grid = new THREE.GridHelper(300, 60, lin('#596069'), lin('#596069')); grid.position.set(31, 0, 9); grid.material.transparent = true; grid.material.opacity = .55; scene.add(grid); scene.fog = new THREE.Fog(lin('#3f454b'), 130, 300);
    partsG = new THREE.Group(); wiresG = new THREE.Group(); scene.add(partsG, wiresG);
    hl = new THREE.InstancedMesh(new THREE.CylinderGeometry(.42, .42, .12, 12), new THREE.MeshBasicMaterial({ color: '#29c3ff', transparent: true, opacity: .85 }), 320); hl.count = 0; hl.frustumCulled = false; scene.add(hl);
    selBox = new THREE.BoxHelper(partsG, '#8fd0ff'); selBox.visible = false; scene.add(selBox);
    cam = new THREE.PerspectiveCamera(38, 1, 1, 600); ray = new THREE.Raycaster();
    ren.domElement.tabIndex = 0; ren.domElement.setAttribute('aria-label', '3D view of the circuit'); 
    ren.domElement.addEventListener('pointerdown', down); // before OrbitControls, so it can be switched off in time
    ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.maxPolarAngle = 1.5; ctl.minDistance = 12; ctl.maxDistance = 330; ctl.enableDamping = false; ctl.addEventListener('change', () => { dirty = true; });
    ren.domElement.addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); ren.domElement.addEventListener('pointerleave', () => hover(null));
    ren.domElement.addEventListener('dblclick', e => { const h = hit(e); if (h?.point && !h.pin) { ctl.target.copy(h.point); ctl.update(); } });
  }
  const size = () => { const w = bench.clientWidth, h = bench.clientHeight; if (!w || !h) return; ren.setPixelRatio(ui.sharp ? Math.min(2, devicePixelRatio) : 1); ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
  let lastView = 'angle';
  function view(kind) {
    if (kind === 'fit') kind = lastView; lastView = kind;
    const b = new THREE.Box3().setFromObject(partsG); if (b.isEmpty()) b.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(60, 3, 20));
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), t = Math.tan(cam.fov * Math.PI / 360), flat = { angle: .74, top: 1, front: .5 }[kind];
    const d = Math.min(290, Math.max((s.x / 2 + 1) / t / cam.aspect + (kind === 'top' ? 0 : s.z * .3), (s.z * flat / 2 + 3) / t + (kind === 'top' ? 2 : 6)));
    const v = { angle: [-.16, .8, .62], top: [0, 1, .001], front: [0, .42, .9] }[kind]; ctl.target.copy(c); cam.position.copy(c).add(new THREE.Vector3(...v).normalize().multiplyScalar(d)); ctl.update();
    // step back until every corner of the circuit is on the screen
    for (let i = 0, q = new THREE.Vector3(); i < 25; i++) { cam.updateMatrixWorld(); let m = 0; for (let k = 0; k < 8; k++) { q.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : 0, k & 4 ? b.max.z : b.min.z).project(cam); m = Math.max(m, Math.abs(q.x), Math.abs(q.y)); } if (m < 1.02 || cam.position.distanceTo(c) > 300) break; cam.position.sub(c).multiplyScalar(1.04).add(c); }
    ctl.update(); dirty = true;
  }

  // ---- drawing the state --------------------------------------------------
  const boards = () => st.parts.filter(p => P[p.type].board);
  const inRange = (b, x, y) => !b.rot ? x >= b.x - 1 && x <= b.x + P[b.type].cols && y >= b.y - 1 && y <= b.y + 18 : (() => { const xy = P[b.type].pins.map(q => Lab.pinXY(b, q)), X = xy.map(q => q[0]), Y = xy.map(q => q[1]); return x >= Math.min(...X) - 1 && x <= Math.max(...X) + 1 && y >= Math.min(...Y) - 1 && y <= Math.max(...Y) + 1; })();
  const elev = p => { if (P[p.type].board) return BOARD; if (P[p.type].noboard) return 0; return P[p.type].pins.some(q => { const [x, y] = Lab.pinXY(p, q); return boards().some(b => inRange(b, x, y)); }) ? BOARD : 0; };
  const pinPos = (p, n) => { const [x, y] = Lab.pinXY(p, P[p.type].pin[n]); return [x, elev(p) + (Lab.MODELS[p.type].top || 0), y]; };
  const wireEnd = q => pinPos(sim.byId.get(q[0]), q[1]);
  const free = o => o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material?.map && m.material.type !== 'SpriteMaterial') { m.material.map.dispose(); m.material.dispose(); } });
  const place = p => { const g = meshes.get(p.id).g; g.position.set(p.x, elev(p), p.y); g.rotation.y = -p.rot * Math.PI / 2; };
  function drawWire(w) { const o = wmesh.get(w.id); if (o) { wiresG.remove(o); free(o); } const g = Lab.wireMesh(wireEnd(w.a), wireEnd(w.b), w.color); g.userData.wire = w.id; wmesh.set(w.id, g); wiresG.add(g); }
  function drawAll() {
    if (!ren) return;
    for (const [id, m] of meshes) { const p = sim.byId.get(id); if (!p || m.key !== key(p)) { partsG.remove(m.g); free(m.g); meshes.delete(id); } }
    for (const p of st.parts) { if (!meshes.has(p.id)) { const g = new THREE.Group(), inner = Lab.MODELS[p.type].build(p); g.add(inner); g.userData.part = p.id; meshes.set(p.id, { g, inner, key: key(p) }); partsG.add(g); p._dirty = true; } place(p); Lab.MODELS[p.type].upd?.(meshes.get(p.id).inner, p, running ? sim : null, 0); }
    for (const [id, o] of wmesh) if (!st.wires.some(w => w.id === id)) { wiresG.remove(o); free(o); wmesh.delete(id); }
    st.wires.forEach(drawWire); outline(); dirty = true;
  }
  const key = p => p.type + (p.props.color || '') + (p.props.r || '') + (p.props.u ?? '') + (p.props.l ?? '') + (p.props.kind || '') + (p.dead ? 'x' : '');
  const outline = () => { const o = sel && (sel.part ? meshes.get(sel.part)?.g : wmesh.get(sel.wire)); selBox.visible = !!o; if (o) selBox.setFromObject(o); dirty = true; };
  function light(pins) { const m = new THREE.Matrix4(); hl.count = Math.min(320, pins.length); pins.slice(0, 320).forEach(([p, n], i) => { const [x, y, z] = pinPos(p, n); m.setPosition(x, y + .03, z); hl.setMatrixAt(i, m); }); hl.instanceMatrix.needsUpdate = true; dirty = true; }

  // ---- picking ------------------------------------------------------------
  const ndc = e => { const r = ren.domElement.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2, px: e.clientX - r.left, py: e.clientY - r.top, w: r.width, h: r.height }; };
  const onPlane = (e, y) => { ray.setFromCamera(ndc(e), cam); const v = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), v); };
  // -> {pin:[part,name], part, wire, act, point}
  function hit(e, noWires) {
    const n = ndc(e), reach = e.pointerType === 'touch' ? 20 : 9; ray.setFromCamera(n, cam);
    const h = ray.intersectObjects(noWires ? [partsG] : [partsG, wiresG], true).find(x => !x.object.userData.noPick); const out = { point: h?.point };
    let o = h?.object; if (o?.userData.act) out.act = o.userData.act;
    while (o && !o.userData.part && !o.userData.wire) o = o.parent;
    if (o?.userData.part) out.part = sim.byId.get(o.userData.part); if (o?.userData.wire) out.wire = o.userData.wire;
    if (out.act) return out;
    let best = reach; const v = new THREE.Vector3();
    for (const p of st.parts) {
      if (P[p.type].board) continue;
      for (const q of P[p.type].pins) { const [x, y, z] = pinPos(p, q.n); v.set(x, y, z); const far = v.distanceTo(cam.position); if (h && h.distance < far - 2.2 && out.part !== p) continue; v.project(cam); const d = Math.hypot((v.x + 1) / 2 * n.w - n.px, (1 - v.y) / 2 * n.h - n.py); if (d < best) { best = d; out.pin = [p, q.n]; } }
    }
    if (!out.pin) {
      const b = out.part && P[out.part.type].board ? out.part : null;
      const pt = b ? h.point : out.wire ? onPlane(e, BOARD) : null;
      if (pt && (!b || pt.y > BOARD - .3)) { let bd = b ? .5 : .32; for (const q of b ? [b] : boards()) for (const k of P[q.type].pins) { const [x, y] = Lab.pinXY(q, k), d = Math.max(Math.abs(x - pt.x), Math.abs(y - pt.z)); if (d < bd) { bd = d; out.pin = [q, k.n]; } } }
    }
    return out;
  }
  const pinName = ([p, n]) => P[p.type].board ? (n[1] === '+' || n[1] === '-' ? `${n[1]} rail` : n) : `${P[p.type].name} ${p.type === 'esp32' ? n.replace('GND2', 'GND').replace(/^D(?=\d)/, 'GPIO ') : n.replace(/^GND\d$/, 'GND').replace(/^([12])b$/, '$1')}`;
  const tip = $('#tip'); let hovKey = null;
  function hover(e) {
    const h = e && hit(e); 
    ren.domElement.style.cursor = h?.pin ? 'crosshair' : h?.act ? 'pointer' : h?.part ? 'grab' : 'default';
    if (!h?.pin) { tip.hidden = true; if (hovKey) { hovKey = null; light([]); } return; }
    const [p, n] = h.pin, k = p.id + '.' + n, net = sim.root(k);
    if (hovKey !== k) { hovKey = k; const l = []; for (const q of st.parts) for (const z of P[q.type].pins) if (sim.root(q.id + '.' + z.n) === net) l.push([q, z.n]); light(l); }
    const node = sim.node.get(net); let t = pinName(h.pin); if (running && node !== undefined && sim.V) t += `  ${sim.V[node].toFixed(2)} V`;
    tip.textContent = t; tip.hidden = false; const r = bench.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - r.left + 14, r.width - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(4, e.clientY - r.top - 34) + 'px';
  }

  // ---- pointer ------------------------------------------------------------
  let g = null; // current gesture
  const hint = s => { $('#hint').textContent = s || (probing ? 'Click a pin or hole to measure' : ''); };
  function down(e) {
    ren.domElement.focus({ preventScroll: true });
    if (g && g.kind !== 'wire') return;
    const h = e.button === 0 ? hit(e) : null; if (!h) return;
    const take = () => { ctl.enabled = false; try { ren.domElement.setPointerCapture(e.pointerId); } catch {} };
    if (probing && h.pin) { take(); addProbe(h.pin); g = { kind: 'none' }; return; }
    if (g?.kind === 'wire') { take(); if (h.pin) finish(h.pin); else cancelWire(); g ??= { kind: 'none' }; return; }
    if (h.act) {
      take(); select({ part: h.part.id });
      if (h.act === 'press') { h.part._down = true; sim.changed(); g = { kind: 'press', p: h.part }; }
      if (h.act.startsWith('toggle')) { const k = h.act.split(':')[1] || 'on'; snap(); h.part.props[k] = !h.part.props[k]; sim.changed(); save(); panel(); g = { kind: 'none' }; }
      const D = P[h.part.type];
      if (D.act?.[h.act]) { D.act[h.act](h.part); sim.changed(); live(); g = { kind: 'none' }; }
      if (h.act.startsWith('ir:')) { Lab.irKey(h.part, +h.act.slice(3)); live(); g = { kind: 'none' }; }
      if (h.act.startsWith('key:')) { h.part._key = +h.act.slice(4); sim.changed(); g = { kind: 'key', p: h.part }; live(); }
      if (h.act === 'stick') { snap(); g = { kind: 'stick', p: h.part, y: e.clientY, x: e.clientX }; }
      if (h.act === 'enc') { g = { kind: 'enc', p: h.part, y: e.clientY, x: e.clientX, n: 0, moved: false }; }
      if (h.act === 'knob') { snap(); g = { kind: 'knob', p: h.part, y: e.clientY, x: e.clientX, v: h.part.props.pos }; }
      dirty = true; return;
    }
    if (h.pin) { take(); g = { kind: 'wire', from: h.pin, sx: e.clientX, sy: e.clientY, held: true }; hint('Drag to another pin, or click it, to connect a wire. Esc cancels'); return; }
    if (h.part) { take(); select({ part: h.part.id }); startDrag(h.part, e); return; }
    if (h.wire) { take(); select({ wire: h.wire }); g = { kind: 'none' }; return; }
    g = { kind: 'orbit', sx: e.clientX, sy: e.clientY };
  }
  function startDrag(p, e, fresh) {
    const y = P[p.type].board ? 0 : BOARD, at = onPlane(e, y) || { x: p.x, z: p.y };
    const riders = P[p.type].board ? st.parts.filter(q => q !== p && !P[q.type].board && P[q.type].pins.some(k => inRange(p, ...Lab.pinXY(q, k)))) : [];
    g = { kind: 'drag', p, y, dx: fresh ? 0 : p.x - at.x, dz: fresh ? 0 : p.y - at.z, all: [p, ...riders], before: JSON.stringify(data()), fresh };
  }
  function move(e) {
    if (!g || g.kind === 'orbit') { if (!e.buttons) hover(e); return; }
    if (g.kind === 'drag') {
      const at = onPlane(e, g.y); if (!at) return; const x = Math.round(at.x + g.dx), y = Math.round(at.z + g.dz), dx = x - g.p.x, dy = y - g.p.y; if ((!dx && !dy) || Math.abs(x) > 140 || Math.abs(y) > 140) return;
      for (const p of g.all) { p.x += dx; p.y += dy; } g.moved = true; for (const p of g.all) place(p); const ids = new Set(g.all.map(p => p.id)); for (const w of st.wires) if (ids.has(w.a[0]) || ids.has(w.b[0])) drawWire(w); outline();
    } else if (g.kind === 'stick') { const q = g.p.props; q.x = Math.max(0, Math.min(100, Math.round(50 + (e.clientX - g.x) * .6))); q.y = Math.max(0, Math.min(100, Math.round(50 - (e.clientY - g.y) * .6))); sim.changed(); syncPanel(); dirty = true; }
    else if (g.kind === 'enc') { const n = Math.trunc(((e.clientX - g.x) - (e.clientY - g.y)) / 14); if (n !== g.n) { Lab.turnEncoder(g.p, n - g.n); g.n = n; g.moved = true; dirty = true; } }
    else if (g.kind === 'knob') { g.p.props.pos = Math.max(0, Math.min(100, Math.round(g.v + (g.y - e.clientY) * .5 + (e.clientX - g.x) * .5))); sim.changed(); syncPanel(); dirty = true; }
    else if (g.kind === 'wire') {
      hover(e); const h = hit(e, true); const a = pinPos(...g.from); let b; if (h.pin) b = pinPos(...h.pin); else { const q = onPlane(e, BOARD); b = q ? [q.x, BOARD, q.z] : a; }
      if (preview) { scene.remove(preview); free(preview); } preview = Lab.wireMesh(a, b, colorFor(g.from, h.pin)); preview.traverse(o => { o.userData.noPick = true; }); scene.add(preview); dirty = true;
    }
  }
  function up(e) {
    if (ctl) ctl.enabled = true; if (!g) return;
    if (g.kind === 'wire') { if (!g.held) return; g.held = false; if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 7) return; const h = e.type === 'pointerup' && hit(e, true); if (h?.pin) finish(h.pin); else cancelWire(); return; }
    if (g.kind === 'press') { g.p._down = false; sim.changed(); dirty = true; }
    if (g.kind === 'key') { g.p._key = null; sim.changed(); dirty = true; live(); }
    if (g.kind === 'stick') { g.p.props.x = g.p.props.y = 50; sim.changed(); syncPanel(); save(); dirty = true; }
    if (g.kind === 'enc' && !g.moved) { g.p._down = true; sim.changed(); const pp = g.p; setTimeout(() => { pp._down = false; sim.changed(); dirty = true; }, 250); }
    if (g.kind === 'orbit' && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) select(null);
    if (g.kind === 'knob') save();
    if (g.kind === 'drag' && !g.moved && !g.fresh && P[g.p.type].panel) { const p = g.p; g = null; Lab.inst.open(P[p.type].panel, p.id); return; }
    if (g.kind === 'drag') { if (g.moved || g.fresh) { if (!g.fresh) { undo.push(g.before); redo = []; buttons(); } sync(); save(); } }
    g = null;
  }
  const clearPreview = () => { if (preview) { scene.remove(preview); free(preview); preview = null; } dirty = true; };
  const cancelWire = () => { g = null; clearPreview(); hint(''); };
  function colorFor(a, b) {
    for (const q of [a, b]) { if (!q) continue; const [p, n] = q; if (/GND|^[TB]-|^-$/.test(n)) return WIRES[1]; if (/^(3V3|5V|VIN|VCC|12V|VMOT|VDD|\+)$|^[TB]\+/.test(n) && p.type !== 'buzzer') return WIRES[0]; }
    return WIRES[2 + wireCol % 6];
  }
  function finish(to) {
    const a = g.from, same = a[0] === to[0] && a[1] === to[1]; const c = colorFor(a, to); g = null; clearPreview(); hint(''); if (same) return;
    snap(); const w = { id: 'w' + nextId++, a: [a[0].id, a[1]], b: [to[0].id, to[1]], color: c }; if (WIRES.indexOf(c) > 1) wireCol++; st.wires.push(w); sync(); select({ wire: w.id }); save();
  }

  // ---- parts strip --------------------------------------------------------
  function addPart(type, x, y) {
    const other = P[type].one && st.parts.find(p => P[p.type].one); if (other) { hint(`The lab runs one board at a time. Delete the ${P[other.type].name} first`); setTimeout(hint, 3500); return null; }
    snap(); const p = { id: type + nextId++, type, x, y, rot: 0, props: { ...P[type].props } }; st.parts.push(p); sync(); select({ part: p.id }); save(); return p;
  }
  function freeSpot() { const b = new THREE.Box3().setFromObject(partsG); return b.isEmpty() ? [0, 4] : [Math.round(b.min.x + 4), Math.round(b.max.z + 4)]; }
  const GROUPS = [['Boards', 'Boards'], ['Power', 'Power'], ['Basics', 'Basic parts'], ['Switches', 'Buttons and controls'], ['Lights', 'Lights and displays'], ['Sensors', 'Sensors'], ['Sound', 'Sound'], ['Motors', 'Motors and drivers'], ['Tools', 'Measuring tools']];
  function strip() {
    ren.setPixelRatio(1); ren.setSize(156, 104); const c = new THREE.PerspectiveCamera(26, 1.5, .1, 500); [partsG, wiresG].forEach(o => { o.visible = false; });
    const bg = scene.background, fog = scene.fog; scene.fog = null; scene.background = new THREE.Color('#23272d'); const hide = scene.children.filter(o => o.type === 'GridHelper' || o.geometry?.type === 'PlaneGeometry'); hide.forEach(o => { o.visible = false; });
    const items = {};
    for (const type of Object.keys(P)) {
      try { const o = Lab.MODELS[type].build({ type, props: { ...P[type].props } }); scene.add(o); const b = new THREE.Box3(); o.traverse(m => { if (m.isMesh) b.expandByObject(m); }); const s = b.getBoundingSphere(new THREE.Sphere()); c.position.copy(s.center).add(new THREE.Vector3(-.35, .75, 1).normalize().multiplyScalar(s.radius / Math.sin(.225) * .86)); c.lookAt(s.center); ren.render(scene, c); items[type] = ren.domElement.toDataURL(); scene.remove(o); free(o); }
      catch (e) { console.error('model ' + type, e); }
    }
    scene.background = bg; scene.fog = fog; hide.forEach(o => { o.visible = true; }); partsG.visible = wiresG.visible = true;
    const html = q => { q = q.trim().toLowerCase(); const out = GROUPS.map(([g, title]) => { const list = Object.keys(P).filter(t => P[t].group === g && items[t] && (!q || (P[t].name + ' ' + P[t].info + ' ' + title).toLowerCase().includes(q))); return list.length ? `<h3>${esc(title)}</h3><div class="tiles">${list.map(t => `<button data-p="${t}" title="${esc(P[t].info)}"><img src="${items[t]}" alt="">${esc(P[t].name)}</button>`).join('')}</div>` : ''; }).join(''); $('#parts').innerHTML = out || '<p class="none">No part matches that name.</p>'; };
    html(''); $('#find').addEventListener('input', e => html(e.target.value));
    let d = null;
    $('#parts').addEventListener('pointerdown', e => { const b = e.target.closest('[data-p]'); if (b && e.button === 0) d = { type: b.dataset.p, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', e => {
      if (d && !d.p && e.pointerType !== 'touch' && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.go = true;
      if (d?.go && !d.p) { const r = bench.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const at = onPlane(e, BOARD); if (at) { d.p = addPart(d.type, Math.round(at.x), Math.round(at.z)); if (d.p) startDrag(d.p, e, true); else d = null; } } }
      if (d?.p) move(e);
    });
    addEventListener('pointerup', () => { const was = d; setTimeout(() => { d = null; }); if (was?.go) was.skip = true; });
    $('#parts').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b || d?.go) return; if (addPart(b.dataset.p, ...freeSpot())) view('angle'); });
  }

  // ---- inspector ----------------------------------------------------------
  function select(s) { sel = s; outline0(); panel(); }
  const outline0 = () => { if (ren) outline(); };
  function remove() {
    if (!sel) return; snap();
    if (sel.wire) st.wires = st.wires.filter(w => w.id !== sel.wire); else { st.parts = st.parts.filter(p => p.id !== sel.part); st.wires = st.wires.filter(w => w.a[0] !== sel.part && w.b[0] !== sel.part); }
    select(null); sync(); save();
  }
  function turn() { const p = sel?.part && sim.byId.get(sel.part); if (!p) return; snap(); p.rot = (p.rot + 1) & 3; sync(); save(); }
  const show = (e, v) => e.show ? e.show(v) : e.unit ? `${v} ${e.unit}` : v;
  function panel() {
    const el = $('#panel'), ip = sel?.part && sim.byId.get(sel.part); el.hidden = !sel || !!(ip && Lab.inst?.shows(ip)); if (el.hidden) return;
    if (sel.wire) { const w = st.wires.find(x => x.id === sel.wire); if (!w) return (el.hidden = true); const nm = q => pinName([sim.byId.get(q[0]), q[1]]); el.innerHTML = `<span class="tag">Jumper wire</span><h2>Wire</h2><p>${esc(nm(w.a))} to ${esc(nm(w.b))}</p><p class="live" id="live"></p><div class="rowb" style="margin-bottom:12px">${WIRES.map(c => `<button class="sw" data-c="${c}" style="background:${c}" aria-label="Wire colour ${c}" aria-pressed="${c === w.color}"></button>`).join('')}</div><div class="rowb"><button id="del" class="danger">Delete</button></div>`; }
    else {
      const p = sim.byId.get(sel.part); if (!p) return (el.hidden = true); const D = P[p.type];
      el.innerHTML = `<span class="tag">${esc((GROUPS.find(q => q[0] === D.group) || [, D.group])[1])}</span><h2>${esc(D.name)}</h2><p>${esc(D.info)}</p><p class="live" id="live"></p>` + (D.buttons ? `<div class="rowb" style="margin-bottom:10px">${D.buttons.map(([k, t]) => `<button data-act="${k}">${esc(t)}</button>`).join('')}</div>` : '') + (D.remote ? `<div class="remote">${Lab.IRKEYS.map(([t], i) => `<button data-ir="${i}" aria-label="Remote key ${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '') + (D.edit || []).map(e => { const v = p.props[e.k], id = 'e-' + e.k; return e.val ? `<label for="${id}">${e.label}<input type="text" class="num val" id="${id}" data-k="${e.k}" data-val="1" list="dl-${e.k}" value="${esc(show(e, v))}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="h-${e.k}"></label><datalist id="dl-${e.k}">${(e.sugg || []).map(o => `<option value="${esc(show(e, o))}">`).join('')}</datalist><p class="vhint" id="h-${e.k}" aria-live="polite">${esc(valHelp(e))}</p>` : e.opts ? `<label for="${id}">${e.label}<select id="${id}" data-k="${e.k}">${e.opts.map(o => `<option value="${o}" ${o === v ? 'selected' : ''}>${show(e, o)}</option>`).join('')}</select></label>` : e.bool ? `<label for="${id}"><input type="checkbox" id="${id}" data-k="${e.k}" ${v ? 'checked' : ''}>${e.label}</label>` : e.input ? `<label for="${id}">${e.label}<input type="number" class="num" id="${id}" data-k="${e.k}" min="${e.min}" max="${e.max}" step="any" value="${v}"></label>` : `<label for="${id}">${e.label}<output>${show(e, v)}</output><input type="range" id="${id}" data-k="${e.k}" min="${e.min}" max="${e.max}" step="${e.step}" value="${v}"></label>`; }).join('') + `<div class="rowb"><button id="rot">Rotate</button>${p.dead ? '<button id="fix">Replace part</button>' : ''}${D.panel ? '<button id="front">Open front panel</button>' : ''}<button id="del" class="danger">Delete</button></div>`;
    }
    live();
  }
  const VAL_EX = { F: '688u, 4.7n, 2200p, 1mF', 'Ω': '4k7, 1.5k, 2M2, 680', H: '1m, 470u, 2.2mH' };
  const valHelp = e => `Type any value, like ${VAL_EX[e.val.unit]}. A plain number means ${Lab.fmtVal(e.val.bare, e.val.unit).replace(/^1 /, '')}.`;
  function readVal(e, text) {
    const d = e.val, si = Lab.parseVal(text, d.unit, d.bare);
    if (!Number.isFinite(si) || si <= 0) return { err: `I can't read "${text.trim()}". Try ${VAL_EX[d.unit]}.` };
    const v = si / d.scale;
    if (v < d.min * .9999 || v > d.max * 1.0001) return { err: `Pick a value from ${Lab.fmtVal(d.min * d.scale, d.unit)} to ${Lab.fmtVal(d.max * d.scale, d.unit)}.` };
    return { v: +v.toPrecision(6) };
  }
  function previewVal(t) {
    const p = sel?.part && sim.byId.get(sel.part); if (!p) return; const e = P[p.type].edit.find(x => x.k === t.dataset.k), h = $('#h-' + e.k), r = readVal(e, t.value);
    t.setAttribute('aria-invalid', r.err ? 'true' : 'false'); h.classList.toggle('bad', !!r.err); h.textContent = !t.value.trim() ? valHelp(e) : r.err || `= ${show(e, r.v)}. Press Enter to use it.`;
  }
  function commitVal(t) {
    const p = sel?.part && sim.byId.get(sel.part); if (!p) return; const e = P[p.type].edit.find(x => x.k === t.dataset.k), h = $('#h-' + e.k);
    if (!t.value.trim()) { t.value = show(e, p.props[e.k]); h.classList.remove('bad'); h.textContent = valHelp(e); return; }
    const r = readVal(e, t.value); if (r.err) { h.classList.add('bad'); h.textContent = r.err; t.setAttribute('aria-invalid', 'true'); return; }
    if (r.v !== p.props[e.k]) { snap(); p.props[e.k] = r.v; sync(); save(); dirty = true; live(); }
    t.value = show(e, r.v); t.setAttribute('aria-invalid', 'false'); h.classList.remove('bad'); h.textContent = `Set to ${show(e, r.v)}.`;
  }
  function syncPanel() { const p = sel?.part && sim.byId.get(sel.part); if (p) for (const e of P[p.type].edit || []) { const i = $('#e-' + e.k); if (i?.dataset.val) { if (document.activeElement !== i) i.value = show(e, p.props[e.k]); } else if (i?.type === 'range') { i.value = p.props[e.k]; i.previousElementSibling.textContent = show(e, p.props[e.k]); } } }
  function live() {
    const l = $('#live'); if (!l || !sel) return; if (!running || !sim.V) { l.textContent = ''; return; }
    if (sel.wire) { const w = st.wires.find(x => x.id === sel.wire), n = w && sim.node.get(sim.root(w.a.join('.'))); l.textContent = n === undefined ? '' : `${sim.V[n].toFixed(2)} V`; return; }
    const p = sim.byId.get(sel.part), D = P[p.type]; if (p.dead) l.textContent = 'Damaged'; else if (D.live) l.textContent = D.live(p, sim); else if (D.read) { const [a, b] = D.pins, i = Math.abs(sim.cur(p, 'i')) * 1000; l.textContent = `${Math.abs(sim.drop(p, a.n, b.n)).toFixed(2)} V   ${i < .1 ? i.toFixed(3) : i.toFixed(1)} mA`; } else l.textContent = '';
  }
  let editing = null;
  $('#panel').addEventListener('input', e => {
    if (e.target.dataset.val) { previewVal(e.target); return; }
    const k = e.target.dataset.k, p = sel?.part && sim.byId.get(sel.part); if (!k || !p) return; if (editing !== e.target) { snap(); editing = e.target; }
    const d = P[p.type].edit.find(x => x.k === k), v = e.target.type === 'checkbox' ? e.target.checked : typeof d.opts?.[0] === 'string' ? e.target.value : +e.target.value; if (d.input) { if (!Number.isFinite(v)) return; p.props[k] = Math.max(d.min, Math.min(d.max, v)); } else p.props[k] = v; if (d.opts || d.rebuild) sync(); else sim.changed(); if (P[p.type].gen) drawAll(); syncPanel(); save(); dirty = true;
  });
  $('#panel').addEventListener('change', e => { editing = null; if (e.target.dataset.val) commitVal(e.target); });
  $('#panel').addEventListener('focusin', e => { if (e.target.dataset?.val) setTimeout(() => e.target.select(), 0); });
  $('#panel').addEventListener('keydown', e => { if (e.target.dataset?.val && e.key === 'Escape') { e.target.value = ''; commitVal(e.target); e.target.blur(); } });
  $('#panel').addEventListener('click', e => {
    const t = e.target, pa = sel?.part && sim.byId.get(sel.part); if (t.dataset.act && pa) { P[pa.type].act[t.dataset.act](pa); sim.changed(); dirty = true; live(); }
    if (t.dataset.ir && pa) { Lab.irKey(pa, +t.dataset.ir); dirty = true; live(); }
    if (t.id === 'del') remove(); if (t.id === 'rot') turn(); if (t.id === 'front') { const p = sim.byId.get(sel.part); Lab.inst.open(P[p.type].panel, p.id); } if (t.id === 'fix') { const p = sim.byId.get(sel.part); p.dead = false; sync(); panel(); }
    if (t.dataset.c) { snap(); st.wires.find(w => w.id === sel.wire).color = t.dataset.c; sync(); save(); panel(); }
  });

  // ---- messages, serial, scope --------------------------------------------
  const out = $('#out'); let buf = '', pend = false; const seen = new Set();
  const serial = s => { buf = (buf + s.replace(/\r/g, '')).slice(-12000); pend = true; };
  const flush = () => { if (!pend) return; pend = false; const end = out.scrollHeight - out.scrollTop - out.clientHeight < 40; out.textContent = buf; if (end) out.scrollTop = out.scrollHeight; };
  function log(kind, m) { if (seen.has(m)) return; seen.add(m); const li = document.createElement('li'); if (kind !== 'ok') li.className = kind === 'warn' ? '' : 'bad2'; li.textContent = m; $('#log').append(li); $('#tabs [data-t=checks]').textContent = `Checks (${seen.size})`; if (kind !== 'warn') tab('checks'); }
  const clearLog = () => { seen.clear(); $('#log').innerHTML = ''; $('#tabs [data-t=checks]').textContent = 'Checks'; };
  const tab = t => { if (t === 'scope') return Lab.inst.open('scope'); for (const b of $('#tabs').children) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); if (b.dataset.t !== 'scope') $('#' + b.dataset.t).hidden = !on; } if (probing) { probing = false; hint(''); } };
  $('#tabs').addEventListener('click', e => e.target.dataset.t && tab(e.target.dataset.t));
  $('#send').addEventListener('submit', e => { e.preventDefault(); if (sim.mcu) { sim.mcu.R.Serial.rx += $('#msg').value + '\n'; $('#msg').value = ''; } else { serial('Press Run first\n'); flush(); } });
  function addProbe(pin) { Lab.scope.addProbe(pin); probing = false; hint(''); Lab.inst.refresh(); }

  // ---- sound --------------------------------------------------------------
  let ac, osc, gain;
  function sound() {
    if (!ac) return; let f = 0;
    if (running && soundOn && sim.mcu) for (const p of st.parts) if (p.type === 'buzzer' && Math.abs(sim.cur(p, 'i')) > .001) for (const [k, q] of Object.entries(sim.mcu.pins)) if (q.freq && q.duty > 0 && q.duty < 1 && [sim.net(p, '+'), sim.net(p, '-')].some(n => sim.linked(n, sim.gpioNet(+k)))) f = q.freq;
    if (!f && running && soundOn) for (const p of st.parts) if (p.type === 'buzzer2' && !p.dead && sim.cur(p, 'i') > .004) f = 2300;
    if (f) osc.frequency.setValueAtTime(Math.max(20, Math.min(15000, f)), ac.currentTime); gain.gain.setTargetAtTime(f ? .05 : 0, ac.currentTime, .004);
  }

  // ---- run ----------------------------------------------------------------
  Lab.sfx = k => { if (!ac || !soundOn || k !== 'click') return; const o = ac.createOscillator(), v = ac.createGain(); o.type = 'square'; o.frequency.value = 180; v.gain.setValueAtTime(.08, ac.currentTime); v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .04); o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + .05); };
  const runBtn = on => { $('#run .lbl').textContent = on ? 'Stop' : 'Run'; $('#run .ico').textContent = on ? '■' : '▶'; $('#run').classList.toggle('on', on); };
  function stop() { running = false; sim.mcu = null; for (const p of st.parts) { p._down = false; p._key = null; } sound(); runBtn(false); $('#clock').textContent = ''; drawAll(); live(); }
  function run() {
    if (running) stop(); clearLog(); buf = ''; pend = true; mark(null); sim.t = 0; sim.V = null; sim.slow = 1; Lab.scope.reset();
    for (const p of st.parts) { p.dead = false; for (const k of Object.keys(p)) if (k[0] === '_' && k !== '_e') delete p[k]; p._lit = false; p._dirty = true; }
    if (soundOn && !ac) try { ac = new (window.AudioContext || webkitAudioContext)(); osc = ac.createOscillator(); gain = ac.createGain(); osc.type = 'square'; gain.gain.value = 0; osc.connect(gain).connect(ac.destination); osc.start(); } catch { ac = null; }
    sync();
    if (sim.esp) {
      try { Object.assign(Lab.api.CONSTS, Lab.BOARDS[sim.esp.type].consts); const fn = Lab.MCU.load(Lab.compile(st.code)); const m = new Lab.MCU(sim, { serial, warn: x => log('warn', x), crash: (x, l) => { log('bad', `The program stopped at line ${l}: ${x}`); mark(l); } }); m.start(fn); sim.mcu = m; }
      catch (e) { log('bad', e.line ? `Line ${e.line}: ${e.message}` : `The code could not start: ${e.message}`); mark(e.line); return; }
    }
    Lab.phone?.reset(); running = true; tab(['phone', 'ai'].find(k => !$('#' + k).hidden) || 'serial'); runBtn(true);
  }
  sim.onFault = (k, m) => { log(k === 'warn' ? 'warn' : 'bad', m); if (k === 'trip') tripped = true; }; let tripped = false;
  let last = 0, tick = 0, rate = 1;
  // browsers stop animation frames on hidden pages, so a small worker keeps time there and the lab goes on running
  function background() {
    let w; try { w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 40)'], { type: 'text/javascript' }))); } catch { return; }
    w.onmessage = () => { if (document.hidden && running) step(performance.now()); };
  }
  background();
  function loop(now) { requestAnimationFrame(loop); step(now); }
  function step(now) {
    const dt = Math.min(50, now - last || 16); last = now;
    if (running) {
      const t0 = sim.t; sim.frame(dt); rate += ((sim.t - t0) / 1000 / dt - rate) * .05;
      if (tripped) { tripped = false; stop(); }
      else { for (const p of st.parts) { const m = meshes.get(p.id); if (p.dead && !/x$/.test(m.key)) m.key += 'x', panel(); Lab.MODELS[p.type].upd?.(m.inner, p, sim, dt); } sound(); if (++tick % 6 === 0) { live(); $('#clock').textContent = sim.fast ? `${sim.t < 1e4 ? (sim.t / 1e3).toFixed(2) : (sim.t / 1e3).toFixed(1)} ms, slow motion` : `${(sim.t / 1e6).toFixed(1)} s${rate < .85 ? `, ${Math.round(rate * 100)}% speed` : ''}`; } if (Lab.inst?.isOpen() && tick % 2 === 0) Lab.inst.draw(); }
      dirty = true;
    }
    flush(); if (dirty && bench.clientWidth && !document.hidden) { dirty = false; for (const p of st.parts) if (!running && meshes.has(p.id)) Lab.MODELS[p.type].upd?.(meshes.get(p.id).inner, p, null, 0); const cd = cam.position.distanceTo(ctl.target); scene.fog.near = Math.max(130, cd * 1.15); scene.fog.far = Math.max(300, cd * 2.4); ren.render(scene, cam); }
  }

  // ---- buttons, dialogs, keys ---------------------------------------------
  $('#toolbtn').onclick = () => Lab.inst.isOpen() ? Lab.inst.close() : Lab.inst.open('scope');
  $('#run').onclick = () => running ? stop() : run();
  $('#undo').onclick = () => travel(undo, redo); $('#redo').onclick = () => travel(redo, undo);
  $('#cams').onclick = e => { const k = e.target.closest('[data-cam]')?.dataset.cam; if (k) view(k === 'fit' ? lastView : k); };

  // ---- layout and options -------------------------------------------------
  const UIKEY = 'lab3d.ui', UIDEF = { lib: true, side: true, full: false, sound: true, shadows: true, grid: true, sharp: true, stats: true, font: 14, wrap: false, refit: true };
  let ui = { ...UIDEF }; try { Object.assign(ui, JSON.parse(localStorage.getItem(UIKEY)) || {}); } catch {}
  const saveUI = () => { try { localStorage.setItem(UIKEY, JSON.stringify(ui)); } catch {} };
  const OPTS = [
    ['Layout', [['lib', 'Parts library on the left', 'Shortcut: [ key'], ['side', 'Code, serial, scope and AI on the right', 'Shortcut: ] key'], ['full', 'Full view: hide both sides to see the whole circuit', 'Shortcut: F key'], ['refit', 'Fit the circuit in view after changing the layout', '']]],
    ['3D bench', [['shadows', 'Shadows', 'Turn off for a faster bench on a slow computer'], ['grid', 'Floor grid', ''], ['sharp', 'Sharp graphics on high-resolution screens', 'Turn off for a faster bench'], ['stats', 'Part and wire count in the corner', '']]],
    ['Sound', [['sound', 'Buzzer and click sounds', '']]],
    ['Code editor', [['font', 'Text size', '', [12, 13, 14, 15, 16, 18]], ['wrap', 'Wrap long lines', '']]],
  ];
  function layout(refit) {
    const b = document.body, lib = ui.lib && !ui.full, side = ui.side && !ui.full;
    b.classList.toggle('nolib', !lib); b.classList.toggle('noside', !side); b.classList.toggle('full', ui.full);
    const set = (id, on, what) => { const e = $(id); if (!e) return; e.setAttribute('aria-pressed', on); if (what) e.setAttribute('aria-label', (on ? 'Hide ' : 'Show ') + what); };
    set('#tglLib', lib, 'parts library'); set('#tglSide', side, 'code and tools'); set('#tglFull', ui.full);
    $('#edgeL').setAttribute('aria-label', (lib ? 'Hide' : 'Show') + ' parts library'); $('#edgeL').firstElementChild.textContent = lib ? '‹' : '›';
    $('#edgeR').setAttribute('aria-label', (side ? 'Hide' : 'Show') + ' code and tools'); $('#edgeR').firstElementChild.textContent = side ? '›' : '‹';
    if (side) setTimeout(() => cm?.refresh(), 260);
    if (refit && ui.refit && ren) { let n = 0; const t = setInterval(() => { size(); view(lastView); if (++n > 5) clearInterval(t); }, 50); }
  }
  function applyUI() {
    soundOn = ui.sound; if (!soundOn && gain) try { gain.gain.value = 0; } catch {}
    if (ren) {
      ren.shadowMap.enabled = ui.shadows; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
      scene.children.forEach(o => { if (o.type === 'GridHelper') o.visible = ui.grid; });
      ren.setPixelRatio(ui.sharp ? Math.min(2, devicePixelRatio) : 1); size(); dirty = true;
    }
    $('#stats').classList.toggle('off', !ui.stats);
    document.documentElement.style.setProperty('--codefs', ui.font + 'px'); if (cm) { cm.setOption('lineWrapping', ui.wrap); cm.refresh(); }
    layout(false);
  }
  const toggle = (k, v = !ui[k]) => { ui[k] = v; if (k !== 'full' && v && ui.full && (k === 'lib' || k === 'side')) { ui.full = false; ui.lib = ui.side = false; ui[k] = true; } saveUI(); layout(k === 'full' || k === 'lib' || k === 'side'); optsSync(); };
  $('#tglLib').onclick = $('#edgeL').onclick = () => toggle('lib', !(ui.lib && !ui.full));
  $('#tglSide').onclick = $('#edgeR').onclick = () => toggle('side', !(ui.side && !ui.full));
  $('#tglFull').onclick = () => { if (!ui.full && !ui.lib && !ui.side) { ui.lib = ui.side = true; saveUI(); layout(true); optsSync(); return; } toggle('full'); };
  function optsHTML() {
    return OPTS.map(([h, list]) => `<section><h3>${h}</h3>` + list.map(([k, label, note, sizes]) => sizes ? `<label class="opt"><span><b>${label}</b>${note ? `<small>${note}</small>` : ''}</span><select data-o="${k}">${sizes.map(n => `<option value="${n}">${n} px</option>`).join('')}</select></label>` : `<label class="opt"><span><b>${label}</b>${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" role="switch" class="switch" data-o="${k}"></label>`).join('') + `</section>`).join('') + `<div class="rowb optfoot"><button id="optReset" class="ghost">Reset all options</button></div>`;
  }
  function optsSync() { for (const e of document.querySelectorAll('#optsBody [data-o]')) { const k = e.dataset.o; if (e.type === 'checkbox') e.checked = k === 'lib' ? ui.lib && !ui.full : k === 'side' ? ui.side && !ui.full : !!ui[k]; else e.value = ui[k]; } }
  $('#optsBody').innerHTML = optsHTML();
  $('#optsBody').addEventListener('change', e => { const k = e.target.dataset.o; if (!k) return; if (k === 'lib' || k === 'side' || k === 'full') toggle(k, e.target.checked); else { ui[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value; saveUI(); applyUI(); } });
  $('#optsBody').addEventListener('click', e => { if (e.target.id === 'optReset') { ui = { ...UIDEF }; saveUI(); applyUI(); layout(true); optsSync(); } });
  $('#optsbtn').onclick = () => { optsSync(); $('#opts').showModal(); };
  $('#optsClose').onclick = () => $('#opts').close();
  $('#opts').addEventListener('click', e => { if (e.target === $('#opts')) $('#opts').close(); });
  layout(false);
  const views = () => { const c = document.body.classList.contains('showcode'); for (const b of $('#views').children) b.setAttribute('aria-pressed', (b.dataset.v === 'code') === c); if (c) cm?.refresh(); };
  $('#views').onclick = e => { if (e.target.dataset.v) { document.body.classList.toggle('showcode', e.target.dataset.v === 'code'); views(); } };
  const dlg = $('#dlg'); $('#dlgClose').onclick = () => dlg.close();
  $('#help').onclick = () => { $('#dlgBody').innerHTML = `<h2>How to build a circuit</h2><ol><li>Pick a project at the top and press Run. Turn knobs by dragging them, and click buttons, switches and keys.</li><li>To add a part, drag it from the parts library on the left onto the breadboard. Its legs go into the holes. Type in the search box to find a part fast.</li><li>To add a wire, drag from one hole or pin to another. Holes that are already connected light up in blue.</li><li>Click a part or wire to change its value, rotate it or delete it. While the circuit runs, the panel shows live voltage and current.</li><li>Write Arduino code on the right, then press Run.</li><li>If something is wrong, open Circuit check. It explains what burnt and why. Or open Ask AI and ask about your circuit, your code or any part.</li></ol><p>Drag the empty bench to look around, right-drag or use two fingers to slide, and scroll to zoom. Keys: R rotates, Delete removes, Ctrl+Z undoes, Ctrl+Enter runs.</p><p>Libraries you can use: Wire, SPI, Adafruit_SSD1306, LiquidCrystal_I2C, ESP32Servo or Servo, DHT, Adafruit_NeoPixel, Stepper, Keypad, TM1637Display, IRremote, RTClib, Adafruit_MPU6050, MFRC522, WiFi, WebServer and BluetoothSerial. Wi-Fi and Bluetooth talk to a pretend phone in the Phone tab. The ESP32 can join LabWiFi with the password esp32lab.</p><p>To use an Arduino Uno instead of the ESP32, pick New Arduino Uno at the top, or delete the ESP32 and drag in the Uno.</p><p>The code runs in a simulator that follows Arduino rules, not in a copy of the chip. Other libraries are not included. Test on real hardware before you trust a design.</p>`; dlg.showModal(); };
  $('#file').onclick = () => {
    $('#dlgBody').innerHTML = `<h2>Save or load a project</h2><p>This browser remembers your last project. To keep a copy or send it to a friend, copy this text into a file. To open a project, paste its text here and press Load. <b>Copy for GitHub</b> gives the text for the file js/my-projects.js.</p><label class="sr" for="proj">Project text</label><textarea id="proj"></textarea><p id="msg2" role="status"></p><div class="rowb" style="margin-bottom:16px"><button id="cp">Copy project</button><button id="cg">Copy for GitHub</button><button id="ci">Copy Arduino code</button><button id="ld">Load</button></div>`;
    const t = $('#proj'), copy = async s => { try { await navigator.clipboard.writeText(s); $('#msg2').textContent = 'Copied'; } catch { t.value = s; t.select(); $('#msg2').textContent = 'Press Ctrl+C to copy the selected text'; } }; t.value = JSON.stringify(data());
    $('#cp').onclick = () => copy(JSON.stringify(data())); $('#cg').onclick = () => copy(`  { name: 'New project', project: ${JSON.stringify(data())} },\n`); $('#ci').onclick = () => copy(st.code); $('#ld').onclick = () => { try { const d = valid(JSON.parse(t.value)); stop(); snap(); restore(d); view('angle'); dlg.close(); } catch { $('#msg2').textContent = 'That text is not a complete project. Copy all of it and try again.'; } }; dlg.showModal();
  };
  // projects from js/my-projects.js; a mistake there never stops the rest of the lab
  { const L = globalThis.MY_PROJECTS, bad = []; if (!Array.isArray(L)) bad.push('js/my-projects.js has a typing mistake'); else L.forEach((e, i) => { const text = JSON.stringify(e?.project ?? null), make = () => valid(JSON.parse(text)); try { make(); Lab.EXAMPLES.push({ name: String(e.name || 'My project ' + (i + 1)), group: 'My own projects', make }); } catch { bad.push(`Project ${i + 1} in js/my-projects.js (${e?.name || 'no name'}) is not complete`); } }); if (bad.length) { console.error(bad.join('\n')); setTimeout(() => { hint(bad[0]); setTimeout(hint, 9000); }, 1500); } }
  const ex = $('#example'); ex.innerHTML = '<option value="">My project</option>' + (() => { const o = (e, i) => `<option value="${i}">${esc(e.name)}</option>`, gs = [...new Set(Lab.EXAMPLES.map(e => e.group).filter(Boolean))]; return gs.map(g => `<optgroup label="${esc(g)}">` + Lab.EXAMPLES.map((e, i) => e.group === g ? o(e, i) : '').join('') + '</optgroup>').join('') + Lab.EXAMPLES.map((e, i) => e.group ? '' : o(e, i)).join(''); })() + '<option value="new">New empty board (ESP32)</option><option value="newuno">New Arduino Uno</option><option value="newstm">New STM32 Blue Pill</option>';
  ex.onchange = () => { if (ex.value === '') return; const v = ex.value; stop(); snap(); const e = v === 'newstm' ? { parts: [{ id: 'bb', type: 'board', x: 0, y: 0 }, { id: 'stm', type: 'stm32', x: 1, y: 6 }], wires: [], code: '// The LED on PC13 lights when the pin is LOW\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(PC13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(PC13, LOW);\n  delay(500);\n  digitalWrite(PC13, HIGH);\n  delay(500);\n}\n' } : v === 'newuno' ? { parts: [{ id: 'bb', type: 'board', x: 0, y: 0 }, { id: 'uno', type: 'uno', x: 4, y: -26 }], wires: [], code: 'void setup() {\n  Serial.begin(9600);\n  Serial.println("Hello from the Uno");\n}\n\nvoid loop() {\n}\n' } : v === 'new' ? { parts: [{ id: 'bb', type: 'board', x: 0, y: 0 }, { id: 'esp', type: 'esp32', x: 1, y: 4 }], wires: [], code: 'void setup() {\n  Serial.begin(115200);\n  Serial.println("Hello");\n}\n\nvoid loop() {\n}\n' } : Lab.EXAMPLES[+v].make(); Lab.scope.clear(); restore(e); clearLog(); view('angle'); if (!/^new/.test(v)) { run(); const pn = Lab.EXAMPLES[+v].panel; if (pn) Lab.inst.open(pn); const ph = Lab.EXAMPLES[+v].phone; if (ph) { tab('phone'); Lab.phone?.show(ph); } } };
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select,.CodeMirror,dialog')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && k === 'z') { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); } else if (c && k === 'y') { e.preventDefault(); travel(redo, undo); } else if (c && k === 'enter') run();
    else if ((k === 'delete' || k === 'backspace') && sel) { e.preventDefault(); remove(); } else if (k === 'r' && !c) turn(); else if (k === '[' && !c) $('#tglLib').click(); else if (k === ']' && !c) $('#tglSide').click(); else if (k === 'f' && !c && !e.altKey) $('#tglFull').click(); else if (k === 'escape') { if (g?.kind === 'wire') cancelWire(); else { probing = false; hint(''); Lab.inst.refresh(); select(null); } }
  });

  function start(d) {
    try { setup3d(); } catch (e) { $('#loading').textContent = 'This browser cannot show 3D graphics. Turn on hardware acceleration (WebGL) in its settings, then open this page again.'; return; }
    let saved = d?.parts ? d : null; if (!saved) try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
    strip(); bench.prepend(ren.domElement); $('#loading').remove(); applyUI();
    let first = true; const ro = new ResizeObserver(() => { size(); if (first && bench.clientWidth) { first = false; view('angle'); } }); 
    try { restore(saved ? valid(saved) : Lab.EXAMPLES[0].make()); } catch { restore(Lab.EXAMPLES[0].make()); }
    $('#askbtn').onclick = () => { if (!(ui.side && !ui.full)) toggle('side', true); document.body.classList.add('showcode'); views(); tab('ai'); $('#q').focus(); };
    Lab.app = { snap, panel, views, fit: () => { size(); view('fit'); },
      // used by the AI assistant: apply a whole edited copy of the bench in one step, or go back to an earlier copy
      commit: (d, first) => { if (first) snap(); restore(d, true); }, revert: d => { snap(); restore(d); }, stop, nextId: () => nextId++,
      changed: (p, rebuild) => { if (rebuild) sync(); else sim.changed(); if (!running) Lab.MODELS[p.type].upd?.(meshes.get(p.id).inner, p, null, 0); dirty = true; },
      addWires: l => { snap(); for (const [a, b, color] of l) st.wires.push({ id: 'w' + nextId++, a, b, color }); sync(); save(); },
      // instruments stand in a row behind the circuit
      addTool: type => { const tools = st.parts.filter(p => P[p.type].panel), ys = st.parts.filter(p => !P[p.type].panel).flatMap(p => P[p.type].pins.map(q => Lab.pinXY(p, q)[1])), y = tools.length ? Math.min(...tools.map(p => p.y)) : Math.min(0, ...ys) - 8, x = tools.length ? Math.max(...tools.map(p => p.x + (p.type === 'scope' ? 20 : 12))) + 8 : type === 'scope' ? 26 : 6; const p = addPart(type, x, y); return p; },
      save, probing: () => probing, setProbing: on => { probing = on; hint(''); if (on) { document.body.classList.remove('showcode'); views(); } }, load: d => { stop(); restore(valid(d)); view('angle'); }, data, st: () => st, sim: () => sim, running: () => running, serial: () => buf, checks: () => [...seen], sel: () => sel, select: id => select(id ? { part: id } : null), setCode: c => { snap(); setCode(c); save(); }, tab, pinName, run, shot: () => { try { ren.render(scene, cam); return ren.domElement.toDataURL('image/jpeg', .85); } catch { return null; } } };
    if (!saved) ex.value = '0'; ro.observe(bench); requestAnimationFrame(loop); run(); Lab.debug = { sim: () => sim, st: () => st, pin: (id, n) => { const v = new THREE.Vector3(...pinPos(sim.byId.get(id), n)).project(cam), r = ren.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, proj: (id, x, y, z) => { const g = meshes.get(id).g, v = new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld).project(cam), r = ren.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, mesh: id => meshes.get(id)?.g, view, ui: () => ui };
  }
  const hot = window.claude?.hot; hot?.snapshot?.(() => data()); if (hot?.ready) hot.ready(start); else start(hot?.data);
}
