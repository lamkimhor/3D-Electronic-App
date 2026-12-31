// Oscilloscope engine: channels (CH1, CH2, a current probe, extra probes), trigger, measurements and the picture on the screen.
// The knobs and buttons live in instruments.js.
{
  const Lab = globalThis.Lab, MASK = (1 << 18) - 1;
  const TDIV = [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, .01, .02, .05, .1, .2, .5, 1];
  const VDIV = [.001, .002, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20];
  const COL = { CH1: '#ffd84a', CH2: '#4ad7ff', I: '#ff8ad0' }, MCOL = ['#9be86b', '#ffa24a', '#c9a6ff', '#ff6b6b'];
  const fmtT = s => { const a = Math.abs(s), f = (v, u) => +v.toPrecision(3) + ' ' + u; return a >= 1 || a === 0 ? f(s, 's') : a >= 1e-3 ? f(s * 1e3, 'ms') : f(s * 1e6, 'µs'); };
  const fmtV = (v, u = 'V') => { const a = Math.abs(v); return a >= .9995 || a < 5e-7 ? v.toFixed(2) + ' ' + u : a >= 1e-3 ? (v * 1e3).toFixed(a >= .1 ? 0 : 1) + ' m' + u : (v * 1e6).toFixed(0) + ' µ' + u; };
  const fmtDiv = (v, u = 'V') => v >= 1 ? v + ' ' + u : +(v * 1e3).toPrecision(3) + ' m' + u;
  const fmtF = f => f >= 1e6 ? (f / 1e6).toFixed(3) + ' MHz' : f >= 1e3 ? (f / 1e3).toFixed(2) + ' kHz' : f.toFixed(f < 10 ? 2 : 1) + ' Hz';
  const DEF = { ...Lab.PARTS.scope.props };
  let loose = { ...DEF }, manual = [], hold = null, armed = false, normal = null, state = '', chans = [], keep = new Map(), painted = false;
  const app = () => Lab.app, sim = () => app()?.sim();
  const part = () => app()?.st().parts.find(p => p.type === 'scope');
  const cfg = () => part()?.props || loose;
  const near = (list, v) => list.reduce((a, x) => Math.abs(Math.log(x / v)) < Math.abs(Math.log(a / v)) ? x : a);

  // which channels exist now; their sample buffers are kept while their source stays the same
  function sync() {
    const s = sim(); if (!s) return; const c = cfg(), sp = part(), out = [];
    const reuse = (id, o) => { const old = keep.get(id); const ch = old && old.src === o.src ? Object.assign(old, o) : { ...o, id }; out.push(ch); return ch; };
    if (sp) for (const [n, i] of [['CH1', 1], ['CH2', 2]]) reuse(n, { name: n, src: sp.id + n, key: sp.id + '.' + n, ref: sp.id + '.GND', color: COL[n], dk: 'v' + i, pk: 'p' + i, ak: 'ac' + i, ok: 'on' + i });
    const cp = c.cur && s.byId?.get(c.cur);
    if (cp) reuse('I', { name: 'I ' + Lab.PARTS[cp.type].name, src: 'I' + cp.id, part: cp.id, k: 'i', sign: 1, color: COL.I, dk: 'idiv', pk: 'pi', unit: 'A' });
    manual.forEach((m, i) => reuse('M' + i, { name: m.name, src: m.key, key: m.key, color: MCOL[i % 4], obj: m }));
    keep = new Map(out.map(ch => [ch.id, ch])); chans = out; s.probes = chans; Lab.inst?.refresh();
  }
  const KEYS = { div: 'dk', pos: 'pk', ac: 'ak', on: 'ok' };
  const get = (ch, k, d) => ch.obj ? (ch.obj[k] ?? d) : cfg()[ch[KEYS[k]]] ?? d;
  const set = (ch, k, v) => { if (ch.obj) ch.obj[k] = v; else { const key = ch[KEYS[k]]; if (key) cfg()[key] = v; } app()?.save?.(); };
  const shown = () => { const on = chans.filter(ch => get(ch, 'on', true)), l = on.filter(ch => ch.obj || ch.unit || connected(ch)); return l.length ? l : on.slice(0, 1); }; // a channel with no wire is left off the screen

  // ---- reading the ring buffers -------------------------------------------
  const first = ch => Math.max(0, (ch.n || 0) - MASK);
  const tAt = (ch, i) => ch.T[i & MASK], mid = (ch, i) => (ch.lo[i & MASK] + ch.hi[i & MASK]) / 2;
  const find = (ch, t) => { let a = first(ch), b = (ch.n || 0) - 1; if (b < a) return -1; while (a < b) { const m = (a + b) >> 1; if (tAt(ch, m) < t) a = m + 1; else b = m; } return a; };
  const lastT = () => { const l = chans.filter(ch => ch.n); return l.length ? Math.max(...l.map(ch => tAt(ch, ch.n - 1))) : null; };
  const srcCh = () => { const c = cfg(); return chans.find(ch => ch.name === c.src || ch.id === c.src) || chans[0]; };
  // Where the screen starts. The trigger moment sits at the centre, moved by the horizontal position.
  function windowOf(W) {
    const c = cfg(), hp = Math.max(-4.5, Math.min(4.5, +c.hp || 0)), left = W * 1e6 * (.5 + hp / 10), at = (t, trig) => ({ t0: t - left, tc: t, trig });
    if (hold) return at(hold.tc, hold.trig);
    const last = lastT(); if (last === null) return null;
    const src = srcCh();
    if (src?.n) {
      const lvl = +c.trig || 0, rise = c.edge !== 'fall', end = find(src, last - (W * 1e6 - left)), old = c.mode === 'normal' ? -Infinity : last - Math.max(3.5 * W * 1e6, 60000), lim = Math.max(first(src) + 1, end - 120000);
      for (let i = Math.min(end, src.n - 1); i > lim; i--) {
        if (tAt(src, i) < old) break;
        const a = mid(src, i - 1), b = mid(src, i);
        if (rise ? a < lvl && b >= lvl : a > lvl && b <= lvl) {
          const ta = tAt(src, i - 1), t = ta + (tAt(src, i) - ta) * (lvl - a) / (b - a); if (t - left < tAt(src, first(src)) - W * 2e5 && c.mode !== 'normal') break;
          normal = { tc: t };
          return at(t, true);
        }
      }
    }
    if (c.mode === 'normal') return normal ? at(normal.tc, false) : null;
    return { ...at(last - (W * 1e6 - left), false) };
  }
  // Samples are not evenly spaced, so every average is weighted by time.
  function stats(ch, t0, t1) {
    if (!ch.n) return null; let i = find(ch, t0); if (i < 0) return null;
    let mn = Infinity, mx = -Infinity, sum = 0, sq = 0, T = 0; const from = i;
    for (; i < ch.n && tAt(ch, i) <= t1; i++) {
      const lo = ch.lo[i & MASK], hi = ch.hi[i & MASK]; if (lo < mn) mn = lo; if (hi > mx) mx = hi;
      if (i > from) { const d = tAt(ch, i) - tAt(ch, i - 1), a = mid(ch, i - 1), b = mid(ch, i); T += d; sum += d * (a + b) / 2; sq += d * (a * a + a * b + b * b) / 3; }
    }
    const end = i; if (end === from) return null; const mean = T ? sum / T : mid(ch, from), rms = Math.sqrt(Math.max(0, T ? sq / T : mean * mean));
    const m = (mn + mx) / 2, hy = (mx - mn) * .12, up = [], dn = []; let hiNow = null, tm = 0;
    if (mx - mn > 2e-3) for (let j = from; j < end; j++) {
      const v = mid(ch, j), t = tAt(ch, j); if (j > from) { const a = mid(ch, j - 1); if ((a < m) !== (v < m)) tm = tAt(ch, j - 1) + (t - tAt(ch, j - 1)) * (m - a) / (v - a); }
      if (v > m + hy) { if (hiNow === false) up.push(tm); hiNow = true; } else if (v < m - hy) { if (hiNow === true) dn.push(tm); hiNow = false; }
    }
    const f = up.length > 1 ? (up.length - 1) / ((up.at(-1) - up[0]) * 1e-6) : 0; let duty = null;
    if (f) { let on = 0; for (let k = 0; k + 1 < up.length; k++) { const d = dn.find(x => x > up[k]); if (d !== undefined) on += Math.min(d, up[k + 1]) - up[k]; } duty = on / (up.at(-1) - up[0]) * 100; }
    return { mean, mn, mx, rms, f, duty, edges: up.length };
  }

  // Auto set: find the time and voltage scales that show a few clean periods.
  function autoset() {
    const c = cfg(), last = lastT(); if (last === null) return false; hold = null; const s = sim(); s.recOff = false;
    const list = chans.filter(ch => !ch.unit && !ch.obj && ch.n), live = list.map(ch => [ch, stats(ch, last - 1.5e6, last)]).filter(([ch, q]) => q && connected(ch));
    if (!live.length) return false;
    const moving = live.filter(([, q]) => q.mx - q.mn > .02), [src] = moving[0] || live[0]; let found = null;
    if (moving.length) for (const t of TDIV) { const q = stats(src, last - t * 1e7, last); if (q && q.edges >= 3) { found = t; break; } }
    const st = found ? stats(src, last - found * 1e7, last) : null;
    for (const [ch] of live) set(ch, 'on', true);
    c.tdiv = found ? near(TDIV, Math.max(TDIV[0], 3 / st.f / 10)) : moving.length ? .2 : .001; if (found && c.tdiv * 10 * st.f < 1.8) c.tdiv = TDIV[Math.min(TDIV.length - 1, TDIV.indexOf(c.tdiv) + 1)];
    const room = live.length > 1 ? 3 : 5.6;
    live.forEach(([ch, q], i) => {
      if (found) q = stats(ch, last - Math.max(found, c.tdiv) * 1e7, last) || q; const lo = Math.min(q.mn, 0), hi = Math.max(q.mx, 0), small = q.mx - q.mn > .02 && q.mx - q.mn < (hi - lo) / 8, a = small ? q.mn : lo, b = small ? q.mx : hi;
      const div = VDIV.find(v => (b - a) / v <= room) || 20; set(ch, 'ac', small); set(ch, 'div', div); const centre = live.length > 1 ? (i ? -2 : 2) : 0; set(ch, 'pos', Math.round((centre - (small ? 0 : (a + b) / 2) / div) * 5) / 5);
    });
    const q = stats(src, last - c.tdiv * 1e7, last) || live[0][1]; Object.assign(c, { src: src.name, edge: 'rise', hp: 0, mode: 'auto', trig: +((q.mn + q.mx) / 2).toPrecision(3) });
    app().save(); Lab.inst?.refresh(); return !!found || !moving.length;
  }
  const connected = ch => { const st = app().st(), id = ch.key.split('.')[0]; return st.wires.some(w => [w.a, w.b].some(q => q[0] === id && q[1] === ch.name)); };

  // ---- drawing (the front panel and the 3D scope's screen) ---------------------
  function paint(g, w, h, onlyPart) {
    const c = cfg(), W = c.tdiv * 10, win = sim() && chans.length ? windowOf(W) : null, big = !onlyPart, fs = big ? (w < 430 ? 11 : 13) : 14;
    if (armed && win?.trig && win.tc > armed) { armed = false; hold = { tc: win.tc, trig: true }; sim().recOff = true; Lab.inst?.refresh(); }
    const run = app()?.running?.(); state = hold ? 'Stop' : !run ? 'Off' : armed ? 'Armed' : win?.trig ? "Trig'd" : c.mode === 'normal' ? 'Wait' : 'Auto';
    g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h);
    const top = fs + 11, bot = fs + 11, H = h - top - bot, dx = w / 10, dy = H / 8, px = v => Math.round(v) + .5;
    g.font = `600 ${fs}px "JetBrains Mono", Consolas, monospace`; g.textBaseline = 'middle'; g.lineWidth = 1;
    // graticule: dotted divisions, solid centre lines with tick marks
    g.strokeStyle = 'rgba(170,190,200,.30)'; g.setLineDash([1, 4]); g.beginPath();
    for (let i = 1; i < 10; i++) if (i !== 5) { g.moveTo(px(i * dx), top); g.lineTo(px(i * dx), top + H); }
    for (let j = 1; j < 8; j++) if (j !== 4) { g.moveTo(0, px(top + j * dy)); g.lineTo(w, px(top + j * dy)); }
    g.stroke(); g.setLineDash([]); g.strokeStyle = 'rgba(170,190,200,.42)'; g.beginPath();
    g.rect(.5, top + .5, w - 1, H - 1); g.moveTo(px(w / 2), top); g.lineTo(px(w / 2), top + H); g.moveTo(0, px(top + H / 2)); g.lineTo(w, px(top + H / 2));
    for (let i = 0; i <= 50; i++) { g.moveTo(px(i * dx / 5), top + H / 2 - 3); g.lineTo(px(i * dx / 5), top + H / 2 + 3); }
    for (let j = 0; j <= 40; j++) { g.moveTo(w / 2 - 3, px(top + j * dy / 5)); g.lineTo(w / 2 + 3, px(top + j * dy / 5)); }
    g.stroke();
    const show = shown().filter(ch => big || !ch.obj), bases = new Map();
    g.save(); g.beginPath(); g.rect(0, top, w, H); g.clip(); g.lineJoin = 'round';
    if (win) for (const ch of show) {
      if (!ch.n) continue; const div = get(ch, 'div', 1), pos = get(ch, 'pos', 0), t0 = win.t0, t1 = t0 + W * 1e6;
      const base = get(ch, 'ac', false) ? stats(ch, t0, t1)?.mean || 0 : 0, Y = v => top + H / 2 - ((v - base) / div + pos) * dy; bases.set(ch, Y(base));
      let i = find(ch, t0); if (i < 0) continue; i = Math.max(first(ch), i - 1);
      // one column per pixel keeps the lowest, highest and last value, as a real screen does
      const col = []; let cur = null;
      for (; i < ch.n; i++) {
        const x = (tAt(ch, i) - t0) / (W * 1e6) * w, lo = ch.lo[i & MASK], hi = ch.hi[i & MASK], cx = Math.round(x), v = (lo + hi) / 2;
        if (cur && cur[0] === cx) { if (lo < cur[1]) cur[1] = lo; if (hi > cur[2]) cur[2] = hi; cur[4] = v; } else col.push(cur = [cx, lo, hi, v, v]);
        if (x > w + 2) break;
      }
      const line = () => { g.beginPath(); col.forEach(([x, lo, hi, a, b], k) => { if (k) g.lineTo(x, Y(a)); else g.moveTo(x, Y(a)); if (hi > lo) { g.lineTo(x, Y(hi)); g.lineTo(x, Y(lo)); g.lineTo(x, Y(b)); } }); g.stroke(); };
      g.strokeStyle = ch.color; g.globalAlpha = .22; g.lineWidth = 5; line(); g.globalAlpha = 1; g.lineWidth = big ? 1.8 : 2.4; line();
    }
    g.restore();
    // ground markers on the left, trigger level on the right, trigger moment on top
    const tag = (x, y, d, color, s) => { y = Math.max(top + 8, Math.min(top + H - 8, y)); g.fillStyle = color; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + d * 15, y - 7); g.lineTo(x + d * 21, y); g.lineTo(x + d * 15, y + 7); g.lineTo(x, y + 7); g.fill(); g.fillStyle = '#101214'; g.textAlign = 'center'; g.fillText(s, x + d * 8, y + 1); g.textAlign = 'left'; };
    for (const ch of show) { const y = bases.get(ch) ?? top + H / 2 - get(ch, 'pos', 0) * dy; tag(0, y, 1, ch.color, ch.obj ? 'P' : ch.id === 'I' ? 'I' : ch.id[2]); }
    const sc = srcCh();
    if (sc && show.includes(sc)) { const y = bases.has(sc) ? top + H / 2 - ((c.trig - (get(sc, 'ac', false) && win ? stats(sc, win.t0, win.t0 + W * 1e6)?.mean || 0 : 0)) / get(sc, 'div', 1) + get(sc, 'pos', 0)) * dy : top + H / 2; tag(w, y, -1, '#ff9d4a', 'T'); g.strokeStyle = 'rgba(255,157,74,.35)'; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]); }
    const tx = w * (.5 + (+c.hp || 0) / 10); g.fillStyle = '#ff9d4a'; g.beginPath(); g.moveTo(tx - 6, top); g.lineTo(tx + 6, top); g.lineTo(tx, top + 9); g.fill();
    // status line
    const yt = top / 2; g.fillStyle = state === "Trig'd" ? '#5fe08a' : state === 'Stop' || state === 'Off' ? '#ff7a6b' : '#f3c14b'; g.fillText(state, 8, yt); g.fillStyle = '#dfe6ea';
    const mt = `M ${fmtT(c.tdiv)}`; g.textAlign = 'center'; g.fillText(mt, w / 2, yt); const u = sc?.unit || 'V'; g.textAlign = 'right'; g.fillStyle = '#ff9d4a'; g.fillText(`${w > 380 ? 'Trig ' + (sc ? sc.obj ? 'P' : sc.id : '') + ' ' : ''}${c.edge === 'fall' ? '↓' : '↑'} ${fmtV(+c.trig || 0, u)}`, w - 8, yt); g.textAlign = 'left';
    let x = 8; for (const ch of show) { const s = `${ch.obj ? 'P' : ch.id} ${fmtDiv(get(ch, 'div', 1), ch.unit || 'V')}${get(ch, 'ac', false) ? ' AC' : ''}`, tw = g.measureText(s).width; if (x + tw > w) break; g.fillStyle = ch.color; g.fillText(s, x, h - bot / 2); x += tw + 16; }
    const note = !chans.length ? 'No probe connected' : !run && !chans.some(ch => ch.n) ? 'Press Run to see the graph' : c.mode === 'normal' && !win ? 'Waiting for a trigger' : '';
    if (note) { g.font = `600 ${fs + 3}px Chivo, Arial, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#e8eef0'; g.fillText(note, w / 2, top + H * .32); g.textAlign = 'left'; }
    return { win, top, H, dy, W };
  }
  function measure() {
    const W = cfg().tdiv * 10, win = chans.length && sim() ? windowOf(W) : null; if (!win) return [];
    return shown().map(ch => { const s = stats(ch, win.t0, win.t0 + W * 1e6), u = ch.unit || 'V'; if (s && !s.f) { const q = stats(ch, win.t0 - W * 1.5e6, win.t0 + W * 1e6); if (q?.f) { s.f = q.f; s.duty = q.duty; } } return s && { name: ch.name, color: ch.color, list: [['Vpp', fmtV(s.mx - s.mn, u)], ['Freq', s.f ? fmtF(s.f) : '–'], ['Period', s.f ? fmtT(1 / s.f) : '–'], ['Duty', s.duty !== null ? s.duty.toFixed(0) + ' %' : '–'], ['Max', fmtV(s.mx, u)], ['Min', fmtV(s.mn, u)], ['Mean', fmtV(s.mean, u)], ['RMS', fmtV(s.rms, u)]].map(([k, v]) => [ch.unit ? k.replace('Vpp', 'Ipp') : k, v]) }; }).filter(Boolean);
  }
  // voltage under the pointer, for the read-out on the screen
  function valueAt(ch, t) { const i = find(ch, t); return i < 0 ? null : (Math.abs(tAt(ch, i) - t) > cfg().tdiv * 5e6 ? null : mid(ch, i > first(ch) && tAt(ch, i) > t ? i - 1 : i)); }

  Lab.scope = {
    TDIV, VDIV, fmtT, fmtV, fmtDiv, fmtF, paint, sync, cfg, part, get, set, near, autoset, measure, valueAt, windowOf, connected, shown,
    chans: () => chans, manual: () => manual, removeProbe(ch) { manual = manual.filter(m => m !== ch.obj); sync(); },
    held: () => !!hold, armed: () => !!armed,
    run() { hold = null; armed = false; normal = null; if (sim()) sim().recOff = false; },
    stop() { const win = windowOf(cfg().tdiv * 10); armed = false; if (win) { hold = { tc: win.tc, trig: win.trig }; sim().recOff = true; } },
    single() { hold = null; sim().recOff = false; armed = lastT() ?? 1e-9; armed = Math.max(armed, 1e-9); },
    addProbe([p, n]) { const key = p.id + '.' + n; if (!manual.some(m => m.key === key) && manual.length < 4) manual.push({ key, name: Lab.app.pinName([p, n]), div: 1, pos: 0, ac: false }); sync(); },
    reset() { hold = null; armed = false; normal = null; if (sim()) sim().recOff = false; for (const ch of chans) ch.n = 0; },
    clear() { manual = []; hold = null; armed = false; normal = null; if (sim()) sim().recOff = false; loose = { ...DEF }; keep = new Map(); sync(); },
  };
}
