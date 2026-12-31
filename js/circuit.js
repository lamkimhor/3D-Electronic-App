// Electrical simulation: nets, nodal analysis with diodes and capacitors, PWM phases, and averaged readings.
{
  const Lab = (globalThis.Lab ??= {});
  const rot = (x, y, r) => r === 1 ? [-y, x] : r === 2 ? [-x, -y] : r === 3 ? [y, -x] : [x, y];
  Lab.pinXY = (part, pin) => { const [x, y] = rot(pin.x, pin.y, part.rot || 0); return [part.x + x, part.y + y]; };

  class Sim {
    constructor() { this.parts = []; this.wires = []; this.mcu = null; this.t = 0; this.probes = []; this.slow = 1; this.onFault = () => {}; }

    load(parts, wires) {
      for (const p of parts) p.props = { ...Lab.PARTS[p.type].props, ...p.props };
      this.parts = parts; this.wires = wires;
      this.byId = new Map(parts.map(p => [p.id, p]));
      this.esp = parts.find(p => Lab.PARTS[p.type].mcu) || null;
      this.rebuild();
    }

    // Join everything that touches: board strips, legs in holes, wires, and pins shorted inside a part.
    rebuild() {
      const up = new Map(), root = k => { let r = k; while (up.get(r) !== r) r = up.get(r); while (up.get(k) !== r) { const n = up.get(k); up.set(k, r); k = n; } return r; };
      const add = k => { if (!up.has(k)) up.set(k, k); };
      const join = (a, b) => { a = root(a); b = root(b); if (a !== b) up.set(a, b); };
      const holes = new Map();
      for (const p of this.parts) {
        const D = Lab.PARTS[p.type];
        for (const pin of D.pins) {
          const k = p.id + '.' + pin.n;
          add(k);
          if (pin.g) { add(p.id + '#' + pin.g); join(k, p.id + '#' + pin.g); }
          if (D.board) holes.set(Lab.pinXY(p, pin).join(), k);
        }
      }
      for (const p of this.parts) if (!Lab.PARTS[p.type].board && !Lab.PARTS[p.type].noboard) for (const pin of Lab.PARTS[p.type].pins) {
        const h = holes.get(Lab.pinXY(p, pin).join());
        if (h) join(p.id + '.' + pin.n, h);
      }
      for (const w of this.wires) {
        const a = w.a.join('.'), b = w.b.join('.');
        if (up.has(a) && up.has(b)) join(a, b);
      }
      this.root = root; this.up = up;
      // number only the nets a component can drive
      this.node = new Map();
      const gp = this.parts.find(p => Lab.PARTS[p.type].ref), ref = this.esp ? this.esp.id + '.GND' : gp ? gp.id + '.' + Lab.PARTS[gp.type].ref : null;
      if (ref) this.node.set(root(ref), 0);
      for (const p of this.parts) {
        if (Lab.PARTS[p.type].board) continue;
        for (const pin of Lab.PARTS[p.type].pins) { const r = root(p.id + '.' + pin.n); if (!this.node.has(r)) this.node.set(r, this.node.size); }
      }
      this.n = Math.max(1, this.node.size);
      this.hasCap = this.parts.some(p => Lab.PARTS[p.type].cap);
      // a function generator needs real time steps: a fraction of its period
      const gens = this.parts.filter(p => Lab.PARTS[p.type].gen);
      this.fast = gens.length > 0; this.h = Math.max(.05, Math.min(100, ...gens.map(p => 1e6 / Math.max(1e-3, +p.props.freq || 1) / 64)));
      if (this.fast) this.hasCap = true;
      this.V = null; this.I = null; this.E = null; // averages from the old wiring no longer apply
      this.changed();
    }
    // A knob moved, a button was pressed, or a part failed: previous solutions no longer hold.
    changed() { this._pf = null; this.cache = new Map(); this.sol = null; this._fe = null; this.accI = null; this.accV = null; this.accT = 0; }

    net(part, pin) { const k = part.id + '.' + pin; return this.up.has(k) ? this.root(k) : null; }
    nodeOf(part, pin) { return this.node.get(this.net(part, pin)) ?? -1; }

    elements(phase, ts = this.t * 1e-6) {
      const E = [];
      for (const p of this.parts) {
        const f = Lab.PARTS[p.type].els;
        if (!f) continue;
        const n = name => this.nodeOf(p, name);
        const start = E.length;
        f(p, n, (t, a, b, o) => E.push({ t, a, b, p, ...o }), { phase, mcu: this.mcu, sim: this, t: ts });
        p._e = [start, E.length];
      }
      return E;
    }

    solveOnce(E, dt) {
      // leave out nodes that nothing drives: they stay at 0 V, and the matrix stays small
      const full = this.n, map = new Int32Array(full).fill(-1); let n = 1; map[0] = 0;
      const use = k => { if (map[k] < 0) map[k] = n++; };
      for (const e of E) { if (!((e.t === 'R' || e.t === 'V') && !e.g)) { use(e.a); use(e.b); } if (e.t === 'S') for (const c of e.ctl) { use(c[0]); use(c[1]); } }
      const G = new Float64Array(n * n), J = new Float64Array(n), X = new Float64Array(n), V = new Float64Array(full);
      const st = (a, b, g, i) => { // conductance a-b plus current i pushed into a, out of b
        a = map[a]; b = map[b]; G[a * n + a] += g; G[b * n + b] += g; G[a * n + b] -= g; G[b * n + a] -= g; J[a] += i; J[b] -= i;
      };
      const D = E.filter(e => e.t === 'D'), S = E.filter(e => e.t === 'S');
      for (const d of D) d.on = d.p['_on' + d.k] || false;
      for (const w of S) w.on = w.p['_s' + w.k] || false;
      const base = () => {
        G.fill(0); J.fill(0);
        for (let i = 0; i < n; i++) G[i * n + i] = 1e-9;
        for (const e of E) {
          if (e.a === e.b || (!e.g && (e.t === 'R' || e.t === 'V'))) continue;
          if (e.t === 'R') st(e.a, e.b, e.g, 0);
          else if (e.t === 'V') st(e.a, e.b, e.g, e.g * e.v);
          else if (e.t === 'C') st(e.a, e.b, e.c / dt, e.c / dt * (e.p['_vc' + e.k] || 0));
          else if (e.t === 'L') { const g = 1 / (e.r + e.l / dt); st(e.a, e.b, g, -g * e.l / dt * (e.p['_il' + e.k] || 0)); }
          else if (e.t === 'D' && e.on) st(e.a, e.b, 1 / e.rs, e.vf / e.rs);
          else if (e.t === 'S' && e.on) st(e.a, e.b, e.g, e.g * (e.vf || 0));
        }
      };
      for (let it = 0; it < 40; it++) {
        base();
        // Gaussian elimination, node 0 is the reference
        for (let c = 1; c < n; c++) {
          let m = c;
          for (let r = c + 1; r < n; r++) if (Math.abs(G[r * n + c]) > Math.abs(G[m * n + c])) m = r;
          if (m !== c) { for (let k = c; k < n; k++) { const t = G[c * n + k]; G[c * n + k] = G[m * n + k]; G[m * n + k] = t; } const t = J[c]; J[c] = J[m]; J[m] = t; }
          const d = G[c * n + c];
          for (let r = c + 1; r < n; r++) {
            const f = G[r * n + c] / d;
            if (f) { for (let k = c; k < n; k++) G[r * n + k] -= f * G[c * n + k]; J[r] -= f * J[c]; }
          }
        }
        for (let r = n - 1; r > 0; r--) { let s = J[r]; for (let k = r + 1; k < n; k++) s -= G[r * n + k] * X[k]; X[r] = s / G[r * n + r]; }
        for (let i = 0; i < full; i++) V[i] = map[i] > 0 ? X[map[i]] : 0;
        let worst = null, w = 0, flips = 0;
        for (const d of D) {
          if (d.open) continue;
          const over = V[d.a] - V[d.b] - d.vf;
          if (d.on ? over < -1e-9 : over > 1e-9) { flips++; if (it < 8) d.on = !d.on; else if (Math.abs(over) > w) { w = Math.abs(over); worst = d; } }
        }
        // switches (transistors, relays, drivers) follow the voltages on their control pins
        for (const q of S) {
          const test = ([x, y, thr, inv]) => (V[x] - V[y] > thr) !== !!inv, want = q.any ? q.ctl.some(test) : q.ctl.every(test);
          if (want !== q.on) { flips++; if (it < 8) q.on = want; else if (!worst) worst = q; }
        }
        if (!flips) break;
        if (worst) worst.on = !worst.on;
      }
      const I = new Float64Array(E.length);
      E.forEach((e, i) => {
        const v = V[e.a] - V[e.b];
        I[i] = e.a === e.b ? (e.t === 'V' ? -e.g * e.v : 0) : e.t === 'R' ? v * e.g : e.t === 'V' ? (v - e.v) * e.g : e.t === 'C' ? (v - (e.p['_vc' + e.k] || 0)) * e.c / dt : e.t === 'L' ? (v + e.l / dt * (e.p['_il' + e.k] || 0)) / (e.r + e.l / dt) : e.t === 'S' ? (e.on ? (v - (e.vf || 0)) * e.g : 0) : e.on ? (v - e.vf) / e.rs : 0;
        if (e.t === 'C') e._vn = v;
      });
      for (const d of D) d.p['_on' + d.k] = d.on;
      for (const q of S) q.p['_s' + q.k] = q.on;
      return { V, I };
    }

    // PWM is solved exactly: once per distinct on/off combination, weighted by how long it lasts.
    solve(dt = 1e-3) {
      const key = this.mcu ? this.mcu.pinKey() : '';
      if (!this.hasCap && this.cache.has(key)) return (this.sol = this.cache.get(key));
      const duties = this.mcu ? this.mcu.duties() : [];
      const cuts = [0, ...duties, 1];
      let V = null, I = null, lo, hi, E; const ph = [];
      for (let i = 0; i + 1 < cuts.length; i++) {
        const w = cuts[i + 1] - cuts[i];
        E = this.elements(cuts[i]);
        const s = this.solveOnce(E, Math.max(1e-7, dt * w));
        if (this.hasCap && !this.fast) this.store(E, s);
        if (duties.length) ph.push([cuts[i], cuts[i + 1], s.V, s.I]);
        if (!lo) { lo = s.V.slice(); hi = s.V.slice(); } else if (w > 0) s.V.forEach((v, k) => { if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; });
        if (!V) { V = s.V.map(v => v * w); I = s.I.map(v => v * w); } else { s.V.forEach((v, k) => (V[k] += v * w)); s.I.forEach((v, k) => (I[k] += v * w)); }
      }
      this.sol = { V, I, E, key, lo, hi, ph };
      if (!this.hasCap) { if (this.cache.size > 400) this.cache.clear(); this.cache.set(key, this.sol); }
      return this.sol;
    }

    // energy kept between time steps: capacitor voltages and inductor currents
    store(E, s) { E.forEach((e, i) => { if (e.t === 'C') e.p['_vc' + e.k] = Math.max(-1e4, Math.min(1e4, e._vn)); else if (e.t === 'L') e.p['_il' + e.k] = Math.max(-1e3, Math.min(1e3, s.I[i])); }); }
    // one channel sample for the oscilloscope (a ring buffer per channel)
    put(c, t, a, b) {
      if (!c.T) { c.T = new Float64Array(1 << 18); c.lo = new Float32Array(1 << 18); c.hi = new Float32Array(1 << 18); c.n = 0; }
      const k = c.n++ & ((1 << 18) - 1); c.T[k] = t; c.lo[k] = a; c.hi[k] = b;
    }
    // Draw every PWM pulse as it would look on a real scope: each phase of the solution at its own moment.
    recordPwm(a, b, s, ownStep) {
      if (this.recOff) return;
      for (const c of this.probes) {
        const val = (V, I) => { if (c.part) { const p = this.byId.get(c.part); let v = 0; if (p?._e) for (let i = p._e[0]; i < p._e[1]; i++) if (this.E0?.[i]?.k === c.k) v = I[i] || 0; return v * (c.sign || 1); } const x = this.node.get(this.root(c.key)), y = c.ref ? this.node.get(this.root(c.ref)) : 0; return x === undefined || y === undefined ? null : V[x] - V[y]; };
        const vs = s.ph.map(q => val(q[2], q[3])); if (vs[0] === null) continue;
        const P = ownStep ? b - a : 1e6 / this.pwmOf(c), off = ownStep ? a : 0;
        if ((b - a) / P > 500 || !(P > 0)) { const lo = Math.min(...vs), hi = Math.max(...vs); this.put(c, a, lo, hi); this.put(c, b, lo, hi); continue; }
        for (let k = Math.floor((a - off) / P + 1e-9); off + k * P < b - 1e-9; k++) s.ph.forEach(([c0, c1], i) => { const x0 = Math.max(a, off + (k + c0) * P), x1 = Math.min(b, off + (k + c1) * P); if (x1 > x0) { this.put(c, x0, vs[i], vs[i]); this.put(c, x1, vs[i], vs[i]); } });
      }
    }
    // PWM frequency behind a channel: the pin on its net if there is one, else any pin doing PWM.
    pwmOf(c) {
      this._pf ??= new Map(); const id = c.key || c.part; if (this._pf.has(id)) return this._pf.get(id);
      const on = Object.entries(this.mcu?.pins || {}).filter(([, p]) => p.mode === 1 && p.duty > 0 && p.duty < 1), net = c.key && this.root(c.key);
      const f = (on.find(([g]) => net && this.linked(net, this.gpioNet(+g))) || on[0])?.[1].pf || 1000; this._pf.set(id, f); return f;
    }
    record(t, lo, hi, I) {
      if (this.recOff) return;
      for (const c of this.probes) {
        let a, b;
        if (c.part) { const p = this.byId.get(c.part); if (!p?._e) continue; let v = 0; for (let i = p._e[0]; i < p._e[1]; i++) if (this.E0?.[i]?.k === c.k) v = I[i] || 0; a = b = v * (c.sign || 1); }
        else { const x = this.node.get(this.root(c.key)), y = c.ref ? this.node.get(this.root(c.ref)) : 0; if (x === undefined || y === undefined) continue; a = lo[x] - (y ? hi[y] : 0); b = hi[x] - (y ? lo[y] : 0); if (!y) { a = lo[x]; b = hi[x]; } }
        this.put(c, t, a, b);
      }
    }
    // Small steps through switching circuits, slowed down so the page stays smooth.
    stepFast(t) {
      let E = this._fe, last = null;
      const h = this.h;
      while (this.t + h <= t + 1e-9) {
        const tm = Math.round((this.t + h) / h) * h, ts = tm * 1e-6, pwm = this.mcu && this.mcu.duties().length;
        if (!E || pwm) { if (pwm) this.mcu.wall = ts; E = this._fe = this.elements(0, ts); if (pwm) this.mcu.wall = null; this.E0 = E; }
        let jump = false; for (const e of E) if (e.wave) { const v = e.wave(ts); if (e.wave.sharp && Math.abs(v - e.v) > e.wave.sharp) jump = true; e.v = v; }
        // a square or sawtooth edge is instant: record the moment right after it, before any capacitor has charged
        if (jump && this.probes.length) { const q = this.solveOnce(E, h * 1e-9); this.record(this.t + h * 1e-3, q.V, q.V, q.I); }
        const s = this.solveOnce(E, h * 1e-6); this.store(E, s);
        if (!this.accI || this.accI.length !== s.I.length) { this.accI = new Float64Array(s.I.length); this.accV = new Float64Array(this.n); this.accT = 0; }
        for (let i = 0; i < s.I.length; i++) this.accI[i] += s.I[i] * h;
        for (let i = 0; i < this.n; i++) this.accV[i] += s.V[i] * h;
        this.accT += h; this.t = tm; last = s;
        if (this.probes.length) this.record(tm, s.V, s.V, s.I);
      }
      if (last) this.sol = { V: last.V, I: last.I, E, key: '', lo: last.V, hi: last.V };
    }

    // Bring the circuit up to time t (microseconds) with the present pin states.
    commit(t, force) {
      if (this.fast) return this.stepFast(t);
      const dt = t - this.t;
      if (dt <= 0 || (this.hasCap && dt < 50 && !force)) return;
      this.t = t;
      let left = dt; const pwm = this.probes.length && this.mcu?.duties().length, own = pwm && this.hasCap, hp = own ? Math.max(dt / 60, 1e6 / Math.max(...Object.values(this.mcu.pins).map(p => p.duty > 0 && p.duty < 1 ? p.pf || 1000 : 1))) : Infinity;
      do {
        const h = this.hasCap ? Math.min(left, hp, Math.max(500, dt / 40)) : left;
        const s = !this.hasCap && this.sol ? this.sol : this.solve(h * 1e-6);
        if (!this.accI || this.accI.length !== s.I.length) { this.accI = new Float64Array(s.I.length); this.accV = new Float64Array(this.n); this.accT = 0; }
        for (let i = 0; i < s.I.length; i++) this.accI[i] += s.I[i] * h;
        for (let i = 0; i < this.n; i++) this.accV[i] += s.V[i] * h;
        this.accT += h; left -= h;
        if (pwm && s.ph.length) { this.E0 = s.E; this.recordPwm(t - left - h, t - left, s, own); } else if (this.probes.length) { this.E0 = s.E; this.record(t - left - h, s.lo, s.hi, s.I); this.record(t - left, s.lo, s.hi, s.I); }
      } while (left > 0.5);
    }
    pinsChanged() { this._pf = null; this.sol = null; this._fe = null; }
    volts(node) { if (node < 0) return NaN; if (!this.sol) this.solve(1e-5); return this.sol.V[node]; }

    // Advance by dt milliseconds and publish averages for drawing.
    frame(dtMs) {
      // a moving machine with sensors needs finer steps than one screen frame
      const step = this.fast ? 0 : Math.min(...this.parts.map(p => Lab.PARTS[p.type].step || Infinity));
      if (step > 0 && step < dtMs) { const n = Math.ceil(dtMs / step), t0 = performance.now(); let r; for (let i = 0; i < n && (!i || performance.now() - t0 < 25); i++) r = this.advance(dtMs / n); return r; }
      return this.advance(dtMs);
    }
    advance(dtMs) {
      const t0 = performance.now(), target = this.t + (this.fast ? Math.max(this.h * 4, dtMs * 1000 * this.slow) : dtMs * 1000);
      if (this.mcu) this.mcu.runTo(target, this);
      const reached = this.mcu && this.mcu.t < target && !this.mcu.stopped ? this.mcu.t : target;
      this.commit(reached, true);
      if (this.fast) { const el = performance.now() - t0; this.slow = Math.min(1, Math.max(1e-6, this.slow * (el > 12 ? .7 : el < 6 ? 1.25 : 1))); }
      if (!this.sol) this.solve(1e-4);
      const T = this.accT || 1;
      this.I = this.accI && this.accT ? this.accI.map(i => i / T) : this.sol.I;
      this.V = this.accV && this.accT ? this.accV.map(v => v / T) : this.sol.V;
      this.E = this.sol.E; this.accI = null; this.accT = 0;
      let blown = false;
      for (const p of this.parts) {
        const D = Lab.PARTS[p.type], c = D.check; if (c && c(p, this)) blown = true;
        if (D.pw) { const v = this.drop(p, D.pw[0], D.pw[1]), on = v > D.pw[2], was = p._pw || 0; if (on !== was > 0 || (on && Math.abs(v - was) > .15)) { p._pw = on ? v : 0; blown = true; } }
      }
      if (blown) this.changed();
      return reached;
    }
    // helpers for parts
    cur(p, k) { if (this.E && p._e) for (let i = p._e[0]; i < p._e[1]; i++) if (this.E[i]?.k === k) return this.I[i] || 0; return 0; }
    drop(p, a, b) { const x = this.nodeOf(p, a), y = this.nodeOf(p, b), v = this.V && x >= 0 && y >= 0 ? this.V[x] - this.V[y] : 0; return Number.isFinite(v) ? v : 0; }
    supply(p) { if (!this.sol) this.solve(1e-5); const v = this.sol.V[this.nodeOf(p, 'VCC')] - this.sol.V[this.nodeOf(p, 'GND')]; return Number.isFinite(v) ? v : 0; }
    // Same net, or joined through one series resistor (level dividers, data-line resistors).
    linked(a, b) {
      if (!a || !b) return false;
      if (a === b) return true;
      return this.parts.some(r => { if (r.type !== 'resistor') return false; const x = this.net(r, '1'), y = this.net(r, '2'); return (x === a && y === b) || (x === b && y === a); });
    }
    deviceOn(type, pin, gpio) { const n = this.gpioNet(gpio); return n && this.parts.find(p => p.type === type && this.linked(this.net(p, pin), n)); }
    gpioNet(g) { const pin = this.esp && Lab.PARTS[this.esp.type].pins.find(q => q.gpio === g); return pin ? this.net(this.esp, pin.n) : null; }
  }
  Lab.Sim = Sim;
}
