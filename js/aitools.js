// Tools the Ask AI assistant can call to build on the bench: add, move, wire, set values, remove, write code, run.
// Every change goes through Lab.app.commit, so one press of Undo (or the chat's Undo button) takes it back.
{
  const Lab = globalThis.Lab, P = Lab.PARTS;
  const COLORS = { red: '#d3302f', black: '#23262a', yellow: '#e8b800', green: '#2e9e4f', blue: '#2b6fd6', orange: '#ee7a1a', white: '#e9e9e4', purple: '#8a4fc2' };
  const HOLE = /^(T\+|T-|B\+|B-|[a-j])(\d{1,2})$/;
  const fmtV = (v, d) => typeof v === 'number' ? +v.toPrecision(6) : v;

  let started = false, before = null, onAct = () => {};
  const begin = cb => { started = false; before = null; onAct = cb || (() => {}); };
  const changed = () => started;
  const undoAll = () => { if (before) Lab.app.revert(before); };

  // ---- reading the bench ---------------------------------------------------
  const cur = () => JSON.parse(JSON.stringify(Lab.app.data()));
  const boardOf = d => d.parts.find(p => p.type === 'board') || d.parts.find(p => P[p.type].board);
  const findType = t => { if (!t) return null; t = String(t).trim(); if (P[t]) return t; const low = t.toLowerCase(); return Object.keys(P).find(k => k.toLowerCase() === low || P[k].name.toLowerCase() === low) || Object.keys(P).find(k => P[k].name.toLowerCase().includes(low)) || null; };
  const findPin = (type, n) => { const pins = P[type].pin; if (Object.hasOwn(pins, n)) return n; const low = String(n).toLowerCase(); return Object.keys(pins).find(k => k.toLowerCase() === low) || null; };
  // where each board hole is, and which part pins sit in it
  function holes(d) {
    const b = boardOf(d), at = new Map(), name = new Map(), group = new Map();
    if (b) for (const q of P[b.type].pins) { const k = Lab.pinXY(b, q).join(); name.set(k, q.n); group.set(k, q.g); }
    for (const p of d.parts) { if (P[p.type].board) continue; for (const q of P[p.type].pins) { const k = Lab.pinXY(p, q).join(); if (name.has(k)) at.set(k, `${p.id}.${q.n}`); } }
    return { b, at, name, group };
  }
  const holeXY = (b, h) => { const q = b && P[b.type].pin[h]; return q ? Lab.pinXY(b, q) : null; };
  function pinHoles(d, p) {
    const H = holes(d); return P[p.type].pins.map(q => { const k = Lab.pinXY(p, q).join(); return `${q.n}→${H.name.get(k) || 'off the board'}`; });
  }
  // the ground a part covers, from its 3D model, so new parts never sit on top of others
  const FP = {}, rotXY = (x, y, r) => r === 1 ? [-y, x] : r === 2 ? [-x, -y] : r === 3 ? [y, -x] : [x, y];
  function footprint(p) {
    let f = FP[p.type];
    if (!f) { f = [0, 0, 0, 0]; try { const g = Lab.MODELS[p.type].build({ type: p.type, props: { ...P[p.type].props, ...p.props } }), b = new THREE.Box3().setFromObject(g); if (!b.isEmpty()) f = [b.min.x, b.min.z, b.max.x, b.max.z]; g.traverse(o => { o.geometry?.dispose?.(); }); } catch {} for (const q of P[p.type].pins) { f[0] = Math.min(f[0], q.x); f[1] = Math.min(f[1], q.y); f[2] = Math.max(f[2], q.x); f[3] = Math.max(f[3], q.y); } FP[p.type] = f; }
    const c = [rotXY(f[0], f[1], p.rot || 0), rotXY(f[2], f[3], p.rot || 0)];
    return [p.x + Math.min(c[0][0], c[1][0]), p.y + Math.min(c[0][1], c[1][1]), p.x + Math.max(c[0][0], c[1][0]), p.y + Math.max(c[0][1], c[1][1])];
  }
  const overlaps = (a, b, m = .15) => a[0] < b[2] - m && b[0] < a[2] - m && a[1] < b[3] - m && b[1] < a[3] - m;
  const blocked = (d, p) => { const f = footprint(p); return d.parts.find(q => q.id !== p.id && !P[q.type].board && overlaps(f, footprint(q))); };
  // strips used by other parts' pins (a strip is a 5-hole column half or a rail)
  function usedGroups(d, skip) {
    const H = holes(d), used = new Map();
    for (const p of d.parts) { if (P[p.type].board || p.id === skip) continue; for (const q of P[p.type].pins) { const k = Lab.pinXY(p, q).join(); if (H.group.has(k)) used.set(H.group.get(k), `${p.id}.${q.n}`); } }
    return used;
  }
  // try to put the part's first pin in hole h with rotation r: returns {x,y,ok,why}
  function fit(d, p, b, h, r, strict) {
    const xy = holeXY(b, h); if (!xy) return { ok: false, why: `there is no hole ${h}` };
    const q0 = P[p.type].pins[0], probe = { ...p, x: 0, y: 0, rot: r }, [ox, oy] = Lab.pinXY(probe, q0), x = xy[0] - ox, y = xy[1] - oy, test = { ...p, x, y, rot: r };
    const H = holes(d), used = usedGroups(d, p.id), mine = new Map(); let why = '';
    for (const q of P[p.type].pins) {
      const k = Lab.pinXY(test, q).join(), g = H.group.get(k), hn = H.name.get(k);
      if (!hn) { if (strict) return { ok: false, why: 'some legs would be off the board' }; continue; }
      if (strict && /^[TB][+-]$/.test(g)) return { ok: false, why: 'a leg would land on a power rail' };
      if (mine.has(g) && (!q.g || q.g !== mine.get(g).g)) { if (strict) return { ok: false, why: 'two legs would share one strip' }; why ||= `legs ${mine.get(g).n} and ${q.n} share one strip, so they are shorted`; }
      if (used.has(g)) { if (strict) return { ok: false, why: `that strip is used by ${used.get(g)}` }; why ||= `${hn} shares its strip with ${used.get(g)}, so they are connected`; }
      mine.set(g, q);
    }
    const hit = blocked(d, test); if (hit) { if (strict) return { ok: false, why: `it would sit on ${hit.id}` }; why ||= `it overlaps ${hit.id}`; }
    return { ok: true, x, y, rot: r, why };
  }
  function autoPlace(d, p) {
    const b = boardOf(d), D = P[p.type];
    const module = D.pins.length >= 3 && new Set(D.pins.map(q => q.y)).size === 1 && footprint({ ...p, x: 0, y: 0 }).every((v, i) => i % 2 ? Math.abs(v) < 40 : true) && (footprint({ ...p, x: 0, y: 0 })[3] - footprint({ ...p, x: 0, y: 0 })[1] > 4);
    if (b && !D.board && !D.noboard && !D.panel && !D.mcu && !module) {
      const cols = P[b.type].cols, rows = D.pins.length > 2 && D.pins.some(q => q.y >= 3) ? ['e', 'd', 'c'] : ['e', 'd', 'c', 'b', 'a', 'f', 'g', 'h', 'i', 'j'];
      for (const r of [p.rot || 0, ...[0, 1, 2, 3].filter(k => k !== (p.rot || 0))]) for (const row of rows) for (let c = 1; c <= cols; c++) {
        const f = fit(d, p, b, row + c, r, true); if (f.ok) return f;
      }
    }
    // off the board: in free space below everything else
    let maxY = -Infinity, minX = Infinity; for (const q of d.parts) { if (P[q.type].panel) continue; const f = footprint(q); maxY = Math.max(maxY, f[3]); minX = Math.min(minX, f[0]); }
    if (!Number.isFinite(maxY)) return { ok: true, x: 0, y: 0, rot: p.rot || 0, off: true };
    const f0 = footprint({ ...p, x: 0, y: 0 });
    for (let dy = 0; dy < 60; dy += 2) for (let x = Math.round(minX + 1); x < minX + 70; x += 2) { const y = Math.round(maxY + 3 - f0[1] + dy), t = { ...p, x, y }; if (!blocked(d, t)) return { ok: true, x, y, rot: p.rot || 0, off: true }; }
    return { ok: true, x: Math.round(minX + 1), y: Math.round(maxY + 3 - f0[1]), rot: p.rot || 0, off: true };
  }
  const newId = (d, type) => { const base = { resistor: 'r', cap: 'c', ceramic: 'c', inductor: 'l', diode: 'd', led: 'led', button: 'btn' }[type] || type; for (let i = 1; ; i++) if (!d.parts.some(p => p.id === base + i) && !d.wires.some(w => w.id === base + i)) return base + i; };
  function endpoint(d, s) {
    s = String(s || '').trim(); const b = boardOf(d);
    const m = HOLE.exec(s.replace(/^(bb|board|breadboard)\./i, '')); if (m && b && P[b.type].pin[s.replace(/^(bb|board|breadboard)\./i, '')]) return [b.id, s.replace(/^(bb|board|breadboard)\./i, '')];
    const i = s.indexOf('.'); if (i < 0) throw new Error(`"${s}" is not a pin. Use partId.PIN (like led1.A) or a breadboard hole (like e12 or T+5)`);
    const id = s.slice(0, i), p = d.parts.find(x => x.id === id || x.id.toLowerCase() === id.toLowerCase()); if (!p) throw new Error(`there is no part "${id}" on the bench`);
    const n = findPin(p.type, s.slice(i + 1)); if (!n) throw new Error(`${p.id} (${P[p.type].name}) has no pin "${s.slice(i + 1)}". Its pins are ${P[p.type].pins.map(q => q.n).join(', ')}`);
    return [p.id, n];
  }
  // value from text, using the part's own settings
  function setProp(p, key, value) {
    const D = P[p.type], e = (D.edit || []).find(x => x.k === key) || (!key && (D.edit || [])[0]) || (D.edit || []).find(x => x.label.toLowerCase().includes(String(key).toLowerCase()));
    if (!e) throw new Error(`${P[p.type].name} has no setting "${key}". Its settings are ${(D.edit || []).map(x => x.k + ' (' + x.label + ')').join(', ') || 'none'}`);
    let v;
    if (e.val) { const si = Lab.parseVal(String(value), e.val.unit, e.val.bare); if (!Number.isFinite(si) || si <= 0) throw new Error(`cannot read "${value}" as a ${e.label.toLowerCase()}`); v = +(si / e.val.scale).toPrecision(6); if (v < e.val.min * .9999 || v > e.val.max * 1.0001) throw new Error(`${e.label} must be ${Lab.fmtVal(e.val.min * e.val.scale, e.val.unit)} to ${Lab.fmtVal(e.val.max * e.val.scale, e.val.unit)}`); }
    else if (e.opts) { const s = String(value).toLowerCase(); v = e.opts.find(o => String(o).toLowerCase() === s || String(e.show ? e.show(o) : o).toLowerCase() === s) ?? e.opts.find(o => String(e.show ? e.show(o) : o).toLowerCase().includes(s)); if (v === undefined) throw new Error(`${e.label} can be ${e.opts.map(o => e.show ? e.show(o) : o).join(', ')}`); }
    else if (e.bool) v = value === true || /^(true|on|yes|1)$/i.test(String(value));
    else { v = parseFloat(value); if (!Number.isFinite(v)) throw new Error(`${e.label} needs a number`); v = Math.max(e.min, Math.min(e.max, v)); }
    p.props[e.k] = v; return `${e.label} ${e.show ? e.show(v) : e.unit ? v + ' ' + e.unit : v}`;
  }
  // first commit of a question takes one undo snapshot; later ones in the same answer join it
  const apply = (d, act) => { const first = !started; if (first) { before = cur(); started = true; } Lab.app.commit(d, first); onAct(act); };

  function partInfo(t) {
    const type = findType(t); if (!type) throw new Error(`no part called "${t}". Parts: ${Object.keys(P).join(', ')}`);
    const D = P[type];
    return { type, name: D.name, info: D.info, pins: D.pins.map(q => q.n), legSpacing: D.pins.map(q => `${q.n}@(${q.x},${q.y})`).join(' '), goesOnBreadboard: !D.board && !D.noboard && !D.panel && !D.mcu,
      settings: (D.edit || []).map(e => ({ prop: e.k, label: e.label, ...(e.val ? { type: 'value', unit: e.val.unit, examples: ({ F: '688u, 4.7n, 100p', H: '1m, 470u', 'Ω': '220, 4k7, 1M' })[e.val.unit] } : e.opts ? { options: e.opts.map(o => e.show ? e.show(o) : o) } : e.bool ? { type: 'on/off' } : { min: e.min, max: e.max, unit: e.unit }) })), defaults: D.props };
  }

  const T = [
    { name: 'part_info', description: 'Look up a part type: its exact type key, pin names, how its legs are spaced, and its settings with allowed values. Call this before adding or wiring a part you have not used yet in this chat.',
      inputSchema: { type: 'object', properties: { type: { type: 'string', description: 'Part type key or name, e.g. "cap", "Capacitor", "led", "oled"' } }, required: ['type'] },
      execute: ({ type }) => partInfo(type) },
    { name: 'look', description: 'Read the bench now: every part with its settings and which breadboard hole each leg is in, every wire, the connected nets with voltages if running, circuit warnings and serial output. Use it after building to check your work.',
      inputSchema: { type: 'object', properties: {} },
      execute: () => { const d = cur(), lines = d.parts.filter(p => !P[p.type].board).map(p => `${p.id} (${P[p.type].name}): ${pinHoles(d, p).join(', ')}`); return { legs: lines.join('\n'), state: Lab.askState().slice(0, 7000) }; } },
    { name: 'add_part', description: 'Add a part to the bench. Give "at" to put its first leg in a breadboard hole (like "e20"); leave "at" out and the lab picks free holes that touch nothing else. Modules, boards and instruments go beside the breadboard and are wired by pin name. Returns the new part id and which hole each leg landed in.',
      inputSchema: { type: 'object', properties: { type: { type: 'string', description: 'Part type key from part_info, e.g. "cap", "resistor", "led"' }, at: { type: 'string', description: 'Optional hole for the first leg, e.g. "e20" (rows a-j, columns 1-63)' }, rotate: { type: 'integer', description: 'Optional quarter turns 0-3' }, settings: { type: 'object', description: 'Optional settings, e.g. {"u":"688u"} for a capacitor, {"r":"4k7"} for a resistor, {"color":"red"} for an LED', additionalProperties: true }, id: { type: 'string', description: 'Optional short id, e.g. "c2"' } }, required: ['type'] },
      execute: ({ type, at, rotate, settings, id }) => {
        const t = findType(type); if (!t) throw new Error(`no part type "${type}". Use part_info to find it`);
        const d = cur(), D = P[t]; if (D.one && d.parts.some(p => P[p.type].one)) throw new Error('the lab runs one controller board at a time; this bench already has one');
        if (D.board && d.parts.some(p => P[p.type].board)) throw new Error('there is already a breadboard');
        const p = { id: id && !d.parts.some(q => q.id === id) && /^[A-Za-z][\w-]{0,15}$/.test(id) ? id : newId(d, t), type: t, x: 0, y: 0, rot: (rotate | 0) & 3, props: { ...D.props } };
        const done = []; for (const [k, v] of Object.entries(settings || {})) done.push(setProp(p, k, v));
        let f, warn = '';
        if (D.panel && !at) { const tools = d.parts.filter(q => P[q.type].panel), ys = d.parts.filter(q => !P[q.type].panel).flatMap(q => P[q.type].pins.map(k => Lab.pinXY(q, k)[1])); f = { x: tools.length ? Math.max(...tools.map(q => q.x + (q.type === 'scope' ? 20 : 12))) + 8 : t === 'scope' ? 26 : 6, y: tools.length ? Math.min(...tools.map(q => q.y)) : Math.min(0, ...ys) - 8, rot: 0, off: true }; }
        else if (at) { const b = boardOf(d); f = fit(d, p, b, String(at).trim(), p.rot, false); if (!f.ok) throw new Error(f.why); warn = f.why; }
        else f = autoPlace(d, p);
        Object.assign(p, { x: Math.round(f.x), y: Math.round(f.y), rot: f.rot ?? p.rot }); d.parts.push(p);
        const legs = pinHoles(d, p), act = `Added ${D.name} ${p.id}${done.length ? ` (${done.join(', ')})` : ''}${f.off ? ' beside the breadboard' : ` at ${legs.map(s => s.split('→')[1]).join(', ')}`}`;
        apply(d, act); return { id: p.id, legs, ...(warn ? { warning: warn } : {}), settings: done };
      } },
    { name: 'connect', description: 'Add a jumper wire between two points. A point is a part pin "partId.PIN" (like "esp.D25", "c1.+", "lcd.SDA") or a breadboard hole like "e20", or a rail hole like "T+5", "T-5", "B+5", "B-5" (rails have no holes at columns 6, 12, 18 ...).',
      inputSchema: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, color: { type: 'string', description: 'red, black, yellow, green, blue, orange, white or purple' } }, required: ['from', 'to'] },
      execute: ({ from, to, color }) => {
        const d = cur(), a = endpoint(d, from), b = endpoint(d, to); if (a.join() === b.join()) throw new Error('both ends are the same point');
        if (d.wires.some(w => (w.a.join() === a.join() && w.b.join() === b.join()) || (w.a.join() === b.join() && w.b.join() === a.join()))) return { note: 'that wire is already there' };
        const nm0 = e => String(e[1]), gnd = e => /^(gnd|-|k|vss|com)$/i.test(nm0(e)) || /^[TB]-/.test(nm0(e)), pwr = e => /^(vcc|vin|3v3|5v|\+|vdd)$/i.test(nm0(e)) || /^[TB]\+/.test(nm0(e));
        const c = COLORS[String(color || '').toLowerCase()] || (gnd(a) || gnd(b) ? COLORS.black : pwr(a) || pwr(b) ? COLORS.red : [COLORS.yellow, COLORS.green, COLORS.blue, COLORS.orange][d.wires.length % 4]);
        const w = { id: 'w' + Lab.app.nextId(), a, b, color: c }; d.wires.push(w);
        const nm = e => e[0] === boardOf(d)?.id ? e[1] : e.join('.');
        apply(d, `Wired ${nm(a)} to ${nm(b)}`); return { wire: w.id, from: nm(a), to: nm(b) };
      } },
    { name: 'set_value', description: 'Change a part setting, e.g. a capacitor to "688u", a resistor to "4k7", an LED color, a battery voltage. Use part_info to see a part\'s settings.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, setting: { type: 'string', description: 'Setting key from part_info, e.g. "u", "r", "l", "v", "color". Leave out for the main value.' }, value: { type: ['string', 'number', 'boolean'] } }, required: ['id', 'value'] },
      execute: ({ id, setting, value }) => { const d = cur(), p = d.parts.find(x => x.id === id); if (!p) throw new Error(`no part "${id}"`); const s = setProp(p, setting, value); apply(d, `Set ${p.id} ${s}`); return { id, set: s }; } },
    { name: 'move_part', description: 'Move a part so its first leg sits in a breadboard hole, optionally turning it.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, at: { type: 'string' }, rotate: { type: 'integer' } }, required: ['id', 'at'] },
      execute: ({ id, at, rotate }) => { const d = cur(), p = d.parts.find(x => x.id === id); if (!p) throw new Error(`no part "${id}"`); if (rotate !== undefined) p.rot = (rotate | 0) & 3; const f = fit(d, p, boardOf(d), String(at).trim(), p.rot, false); if (!f.ok) throw new Error(f.why); Object.assign(p, { x: f.x, y: f.y }); apply(d, `Moved ${p.id} to ${at}`); return { id, legs: pinHoles(d, p), ...(f.why ? { warning: f.why } : {}) }; } },
    { name: 'remove', description: 'Remove a part (and its wires) or a wire, by id. Only remove what the student asked for or what you added by mistake.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      execute: ({ id }) => { const d = cur(), p = d.parts.find(x => x.id === id); if (p) { if (P[p.type].board) throw new Error('the breadboard cannot be removed this way'); d.parts = d.parts.filter(x => x !== p); d.wires = d.wires.filter(w => w.a[0] !== id && w.b[0] !== id); apply(d, `Removed ${P[p.type].name} ${id}`); return { removed: id }; } const w = d.wires.find(x => x.id === id); if (!w) throw new Error(`nothing called "${id}"`); d.wires = d.wires.filter(x => x !== w); apply(d, `Removed wire ${id}`); return { removed: id }; } },
    { name: 'set_code', description: 'Replace the Arduino sketch in the editor with complete code. Only when the student asks for code or the circuit needs new code to work.',
      inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] },
      execute: ({ code }) => { if (!started) { before = cur(); started = true; } Lab.app.setCode(String(code)); onAct('Wrote new code in the editor'); return { ok: true, lines: String(code).split('\n').length }; } },
    { name: 'run', description: 'Start (restart) or stop the simulation. Start it after building so the student can see it work, and so look can report voltages.',
      inputSchema: { type: 'object', properties: { on: { type: 'boolean' } }, required: ['on'] },
      execute: ({ on }) => { if (on) Lab.app.run(); else Lab.app.stop(); onAct(on ? 'Started the simulation' : 'Stopped the simulation'); return { running: Lab.app.running() }; } },
  ];
  // wrap: tool errors go back to Claude as text, so it can fix the call
  const tools = () => T.map(t => ({ ...t, execute: async input => { try { return t.execute(input || {}); } catch (e) { throw e; } } }));
  Lab.aiTools = { tools, setProp, begin, changed, undoAll, snapshot: () => before, types: () => Object.keys(P).map(k => `${k} (${P[k].name})`).join(', ') };
}
