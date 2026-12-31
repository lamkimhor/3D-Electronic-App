// Front panels of the bench instruments: the oscilloscope and the function generator, with knobs, buttons and screens.
{
  const Lab = globalThis.Lab, S = Lab.scope, $ = s => document.querySelector(s), P = Lab.PARTS;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const dock = $('#dock'); let open = null, tries = 0, timer = 0, cursor = null;
  const gens = () => Lab.app.st().parts.filter(p => p.type === 'fgen'); let genId = null;
  const gen = () => gens().find(p => p.id === genId) || gens()[0];
  const step = (list, v, d) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(S.near(list, v)) + d))];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => Math.round(v * 1e6) / 1e6;
  const ch = n => S.chans().find(c => c.id === n);
  const unit = () => { const c = S.cfg(), s = S.chans().find(x => x.name === c.src); return s ? S.get(s, 'div', 1) : 1; };

  // ---- knobs: turn by dragging, scrolling, arrow keys, or the + and - buttons ------------
  const chKnobs = i => ({
    ['v' + i]: { label: 'Volts/div', turn: d => { S.cfg()['v' + i] = step(S.VDIV, S.cfg()['v' + i], d); }, show: () => S.fmtDiv(S.cfg()['v' + i]), pos: () => S.VDIV.indexOf(S.near(S.VDIV, S.cfg()['v' + i])) / 13 },
    ['p' + i]: { label: 'Position', turn: d => { S.cfg()['p' + i] = r1(clamp(S.cfg()['p' + i] + d * .2, -8, 8)); }, show: () => (+S.cfg()['p' + i]).toFixed(1) + ' div', pos: () => (S.cfg()['p' + i] + 8) / 16, zero: () => { S.cfg()['p' + i] = 0; } },
  });
  const f = () => gen()?.props.freq || 1000;
  const KN = {
    ...chKnobs(1), ...chKnobs(2),
    tdiv: { label: 'Time/div', turn: d => { S.cfg().tdiv = step(S.TDIV, S.cfg().tdiv, d); }, show: () => S.fmtT(S.cfg().tdiv), pos: () => S.TDIV.indexOf(S.near(S.TDIV, S.cfg().tdiv)) / 18 },
    hp: { label: 'Position', turn: d => { S.cfg().hp = r1(clamp((+S.cfg().hp || 0) + d * .2, -4.5, 4.5)); }, show: () => (+S.cfg().hp || 0).toFixed(1) + ' div', pos: () => ((+S.cfg().hp || 0) + 4.5) / 9, zero: () => { S.cfg().hp = 0; } },
    trig: { label: 'Level', turn: d => { S.cfg().trig = r1((+S.cfg().trig || 0) + d * unit() / 10); }, show: () => S.fmtV(+S.cfg().trig || 0, S.chans().find(x => x.name === S.cfg().src)?.unit), pos: () => .5 + Math.atan((+S.cfg().trig || 0) / unit() / 3) / Math.PI, zero: () => { S.cfg().trig = 0; } },
    freq: { label: 'Frequency', gen: true, rebuild: true, turn: d => { const v = f(), e = 10 ** (Math.floor(Math.log10(v * (d < 0 ? .99999 : 1.00001))) - 1); gen().props.freq = +clamp(v + d * e, .1, 1e6).toPrecision(6); }, show: () => S.fmtF(f()), pos: () => (Math.log10(f()) + 1) / 7, unit: 'Hz' },
    vpp: { label: 'Amplitude', gen: true, turn: d => { gen().props.vpp = r1(clamp(Math.round((gen().props.vpp + d * .1) * 1e3) / 1e3, 0, 20)); }, show: () => gen().props.vpp.toFixed(2) + ' Vpp', pos: () => gen().props.vpp / 20, unit: 'Vpp' },
    offset: { label: 'Offset', gen: true, turn: d => { gen().props.offset = r1(clamp(Math.round((gen().props.offset + d * .1) * 1e3) / 1e3, -10, 10)); }, show: () => gen().props.offset.toFixed(2) + ' V', pos: () => (gen().props.offset + 10) / 20, zero: () => { gen().props.offset = 0; }, unit: 'V' },
    duty: { label: 'Duty', gen: true, turn: d => { gen().props.duty = clamp(Math.round(gen().props.duty + d), 1, 99); }, show: () => gen().props.duty + ' %', pos: () => gen().props.duty / 100, zero: () => { gen().props.duty = 50; }, unit: '%' },
  };
  const knob = (k, cls = '') => `<div class="kn ${cls}"><span class="kl">${KN[k].label}</span><div class="kr"><button data-turn="-1" data-kn="${k}" aria-label="${KN[k].label} down">−</button><div class="knob" role="slider" tabindex="0" data-knob="${k}" aria-label="${KN[k].label}"><i></i></div><button data-turn="1" data-kn="${k}" aria-label="${KN[k].label} up">+</button></div>${KN[k].unit ? `<label class="kv"><span class="sr">${KN[k].label} value</span><input id="gv-${k}" data-gv="${k}" inputmode="decimal" autocomplete="off" spellcheck="false"><span>${KN[k].unit}</span></label>` : `<output data-out="${k}"></output>`}</div>`;
  function changed(k) { const g = KN[k]?.gen; if (g) Lab.app.changed(gen(), !!KN[k].rebuild); Lab.app.save(); values(); draw(); }
  function turn(k, d) { if (KN[k].gen && !gen()) return; KN[k].turn(d); changed(k); }

  // ---- the two faces ----------------------------------------------------------------------
  const WAVEICON = { sine: 'M2 10Q7 -4 12 10T22 10', square: 'M2 15V4h10v12h10V4', triangle: 'M2 14L7 4L17 16L22 8', saw: 'M2 15L12 4V16L22 5', noise: 'M2 10l2-5 2 9 2-7 2 4 2-8 2 11 2-6 2 3 2-6 2 5', dc: 'M2 7h20' };
  $('#scope').innerHTML = `<div class="face scf">
    <div class="tube"><canvas id="wave" role="img" aria-label="Oscilloscope screen"></canvas><div id="scmeas"></div></div>
    <div class="ctl">
      <div class="keys"><button id="scrun" class="k run">Run/Stop</button><button id="scone" class="k">Single</button><button id="scauto" class="k auto">Auto set</button><button id="scwire" class="k">Connect probe</button></div>
      <div class="sec" style="--c:#e0b400"><h3>CH1</h3>${knob('v1')}${knob('p1')}<div class="keys two"><button class="k" data-ch="1" data-w="on">CH1</button><button class="k" data-ch="1" data-w="ac">DC</button></div></div>
      <div class="sec" style="--c:#1ba6d6"><h3>CH2</h3>${knob('v2')}${knob('p2')}<div class="keys two"><button class="k" data-ch="2" data-w="on">CH2</button><button class="k" data-ch="2" data-w="ac">DC</button></div></div>
      <div class="sec" style="--c:#5d6670"><h3>Horizontal</h3>${knob('tdiv')}${knob('hp')}<div class="keys two"><button class="k" id="scprobe">Extra probe</button></div></div>
      <div class="sec" style="--c:#e0762a"><h3>Trigger</h3>${knob('trig')}<label class="pick"><span>Source</span><select id="scsrc"></select></label><label class="pick"><span>Current</span><select id="sccur"></select></label><div class="keys two"><button class="k" id="scedge">Rising</button><button class="k" id="scmode">Auto</button></div></div>
      <div id="scch"></div>
    </div></div>`;
  $('#gen').innerHTML = `<div class="face gnf">
    <div class="tube lcd"><div class="lcdtop"><b id="gnwave"></b><span id="gnstate"></span></div><div id="gnfreq"></div><div id="gnline"></div><canvas id="gnview" role="img" aria-label="Shape of the output signal"></canvas></div>
    <div class="ctl">
      <div class="keys waves">${Object.entries(Lab.WAVES).map(([k, n]) => `<button class="k" data-wave="${k}"><svg viewBox="0 0 24 20" aria-hidden="true"><path d="${WAVEICON[k] || WAVEICON.dc}"/></svg>${n}</button>`).join('')}</div>
      <div class="knobs4">${knob('freq', 'bigk')}${knob('vpp')}${knob('offset')}${knob('duty')}</div>
      <div class="keys ranges" aria-label="Frequency range">${[1, 10, 100, 1e3, 1e4, 1e5, 1e6].map(v => `<button class="k" data-range="${v}">${v >= 1e6 ? '1 MHz' : v >= 1e3 ? v / 1e3 + ' kHz' : v + ' Hz'}</button>`).join('')}</div>
      <div class="keys"><button class="k out" id="gnout">Output</button><button class="k auto" id="gnscope">See it on the oscilloscope</button><label class="pick" id="gnpickl"><span>Generator</span><select id="gnpick"></select></label></div>
      <p id="gnnote"></p>
    </div></div>`;

  // ---- keeping the panels in step with the settings ------------------------------------------
  function values() {
    if (!open) return;
    for (const el of dock.querySelectorAll(`#${open} [data-knob]`)) { const k = el.dataset.knob, K = KN[k]; if (K.gen && !gen()) continue; const t = K.show(); el.style.setProperty('--a', (-135 + 270 * clamp(K.pos(), 0, 1)) + 'deg'); el.setAttribute('aria-valuetext', t); el.setAttribute('aria-valuenow', Math.round(K.pos() * 100)); const o = dock.querySelector(`[data-out="${k}"]`); if (o) o.textContent = t; const i = $('#gv-' + k); if (i && document.activeElement !== i) i.value = gen().props[k]; }
    if (open === 'scope') {
      const c = S.cfg(), live = !S.held(); $('#scrun').classList.toggle('lit', live); $('#scrun').classList.toggle('red', !live); $('#scone').classList.toggle('lit', S.armed());
      for (const b of dock.querySelectorAll('[data-ch]')) { const on = b.dataset.w === 'on' ? c['on' + b.dataset.ch] !== false : c['ac' + b.dataset.ch]; b.setAttribute('aria-pressed', !!on); if (b.dataset.w === 'ac') b.textContent = on ? 'AC' : 'DC'; else b.classList.toggle('lit', on && !!ch('CH' + b.dataset.ch) && S.connected(ch('CH' + b.dataset.ch))); }
      $('#scedge').textContent = c.edge === 'fall' ? 'Falling ↓' : 'Rising ↑'; $('#scmode').textContent = c.mode === 'normal' ? 'Normal' : 'Auto'; const pr = Lab.app.probing(); $('#scprobe').textContent = pr ? 'Click a pin' : 'Extra probe'; $('#scprobe').classList.toggle('lit', pr);
    } else {
      const q = gen()?.props; if (!q) return; for (const b of dock.querySelectorAll('[data-wave]')) { b.classList.toggle('lit', b.dataset.wave === q.wave); b.setAttribute('aria-pressed', b.dataset.wave === q.wave); }
      $('#gnout').classList.toggle('lit', !!q.on); $('#gnout').textContent = q.on ? 'Output on' : 'Output off'; $('#gnwave').textContent = Lab.WAVES[q.wave] || ''; $('#gnstate').textContent = q.on ? 'OUTPUT ON' : 'OUTPUT OFF'; $('#gnstate').className = q.on ? 'on' : '';
      $('#gnfreq').textContent = q.wave === 'dc' ? S.fmtV(q.offset) : q.wave === 'noise' ? 'Noise' : S.fmtF(q.freq); $('#gnline').textContent = q.wave === 'dc' ? 'Constant voltage' : `${q.vpp} Vpp   offset ${q.offset} V${q.wave === 'square' ? `   duty ${q.duty} %` : ''}`;
      const id = gen().id, wired = n => Lab.app.st().wires.some(w => [w.a, w.b].some(e => e[0] === id && e[1] === n)); $('#gnnote').textContent = !wired('OUT') || !wired('COM') ? 'Wire OUT to your circuit and COM to its ground.' : Lab.app.sim().esp && q.wave !== 'dc' && (q.offset + q.vpp / 2 > 3.6 || q.offset - q.vpp / 2 < -.4) ? `The output goes from ${r1(q.offset - q.vpp / 2)} V to ${r1(q.offset + q.vpp / 2)} V. An ESP32 pin only accepts 0 to 3.3 V.` : 'Fast signals run in slow motion so you can follow them.';
    }
  }
  function refresh() {
    if (!open) return; const parts = Lab.app.st().parts; if (open === 'gen' && !gen()) return close(); if (open === 'scope') {
      const c = S.cfg(), cs = S.chans(), cur = parts.filter(p => { const D = P[p.type]; return (D.read === 'i' || p.type === 'inductor' || p.type === 'motor') && !D.board; });
      $('#scsrc').innerHTML = cs.map(x => `<option value="${esc(x.name)}" ${x.name === c.src ? 'selected' : ''}>${esc(x.id === 'I' ? 'Current' : x.name)}</option>`).join(''); $('#sccur').innerHTML = '<option value="">none</option>' + cur.map(p => `<option value="${esc(p.id)}" ${p.id === c.cur ? 'selected' : ''}>${esc(P[p.type].name)} (${esc(p.id)})</option>`).join('');
      $('#scch').innerHTML = cs.map((x, i) => x.obj || x.id === 'I' ? `<div class="scrow" data-i="${i}"><span class="dot" style="background:${x.color}"></span><span class="nm">${esc(x.name)}</span><select data-k="div" aria-label="Scale per division">${S.VDIV.map(v => `<option value="${v}" ${v === S.get(x, 'div', 1) ? 'selected' : ''}>${S.fmtDiv(v, x.unit)}/div</option>`).join('')}</select><label>Pos <input data-k="pos" type="number" step="0.5" value="${+S.get(x, 'pos', 0)}"></label>${x.obj ? '<button data-x="1" aria-label="Remove probe">×</button>' : ''}</div>` : '').join('');
    } else { const l = gens(); $('#gnpickl').hidden = l.length < 2; $('#gnpick').innerHTML = l.map((p, i) => `<option value="${esc(p.id)}" ${p === gen() ? 'selected' : ''}>${i + 1}</option>`).join(''); }
    values(); draw();
  }
  const fit = c => { const w = c.clientWidth, h = c.clientHeight, r = Math.min(2, devicePixelRatio); if (!w || !h) return null; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return [g, w, h]; };
  let n = 0;
  function draw() {
    if (open === 'scope') {
      const a = fit($('#wave')); if (!a) return; const [g, w, h] = a, v = S.paint(g, w, h, null);
      if (cursor && v.win) { const x = clamp(cursor[0], 0, w), t = v.win.t0 + x / w * v.W * 1e6, rows = [[S.fmtT((t - v.win.tc) * 1e-6), '#fff'], ...S.shown().filter(c => c.n).map(c => { const q = S.valueAt(c, t); return [q === null ? '' : S.fmtV(q, c.unit), c.color]; })].filter(q => q[0]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(x + .5, v.top); g.lineTo(x + .5, v.top + v.H); g.stroke(); const bx = x > w - 110 ? x - 98 : x + 8; g.fillStyle = 'rgba(20,24,28,.92)'; g.fillRect(bx, v.top + 14, 90, rows.length * 18 + 8); rows.forEach(([s, c], i) => { g.fillStyle = c; g.fillText(s, bx + 8, v.top + 27 + i * 18); }); }
      if (n++ % 5 === 0) $('#scmeas').innerHTML = S.measure().slice(0, 4).map(m => `<div style="--c:${m.color}"><b>${esc(m.name)}</b>${m.list.map(([k, s]) => `<span><small>${k}</small> ${s}</span>`).join('')}</div>`).join('');
    } else if (open === 'gen' && gen()) {
      const a = fit($('#gnview')); if (!a) return; const [g, w, h] = a, q = gen().props, fn = P.fgen.shape(q), lim = Math.max(Math.abs(q.offset) + q.vpp / 2, .1) * 1.15, Y = v => h / 2 - v / lim * h / 2; g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(150,215,235,.35)'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]);
      g.strokeStyle = q.on ? '#7fe7ff' : '#3f6f7e'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath(); for (let x = 0; x <= w; x++) { const v = Y(fn((x / w * 2.5) / q.freq)); x ? g.lineTo(x, v) : g.moveTo(x, v); } g.stroke(); g.fillStyle = 'rgba(190,235,248,.85)'; g.font = '13px "JetBrains Mono", Consolas, monospace'; g.fillText('0 V', 4, Math.max(12, Y(0) - 5));
    }
  }

  // ---- connecting the scope by itself ----------------------------------------------------------
  const wired = (id, pin) => Lab.app.st().wires.some(w => [w.a, w.b].some(q => q[0] === id && (!pin || q[1] === pin)));
  function target() { // the most interesting signal on the bench, and the ground that goes with it
    const st = Lab.app.st(), sim = Lab.app.sim(), g = st.parts.find(p => p.type === 'fgen'), b = sim.esp, ps = st.parts.find(p => P[p.type].pin['-'] && P[p.type].pin['+'] && P[p.type].group === 'Power'), gnd = b ? [b.id, 'GND'] : ps ? [ps.id, '-'] : null;
    if (g) return { sig: [g.id, 'OUT'], gnd: gnd && wired(g.id, 'COM') ? gnd : [g.id, 'COM'], name: 'the function generator' };
    if (b) {
      const pins = Object.entries(sim.mcu?.pins || {}).filter(([, p]) => p.mode === 1).map(([k, p]) => ({ k: +k, s: (p.duty > 0 && p.duty < 1 && p.servo == null ? 1e6 : p.servo != null ? 5e5 : 0) + Math.min(1e5, p.tog || 0) })).sort((x, y) => y.s - x.s), pin = pins[0] && P[b.type].pins.find(q => q.gpio === pins[0].k);
      return pin ? { sig: [b.id, pin.n], gnd, name: Lab.app.pinName([b, pin.n]) } : { sig: [b.id, P[b.type].pins.find(q => /^3V3$/.test(q.n))?.n || P[b.type].pins[0].n], gnd, name: 'the 3.3 V supply' };
    }
    return ps ? { sig: [ps.id, '+'], gnd, name: P[ps.type].name } : null;
  }
  function connect() {
    const sp = S.part(); if (!sp) return; const t = target(); if (!t) return say('Add a board, a battery or a function generator first. Then press Connect probe.');
    const list = []; const pin = !wired(sp.id, 'CH1') ? 'CH1' : !wired(sp.id, 'CH2') ? 'CH2' : null; if (!pin) return say('CH1 and CH2 are both in use. Delete one of their wires first.');
    list.push([[sp.id, pin], t.sig, pin === 'CH1' ? '#e8b800' : '#2b6fd6']); if (!wired(sp.id, 'GND')) list.push([[sp.id, 'GND'], t.gnd, '#23262a']); Lab.app.addWires(list); say(`${pin} is now connected to ${t.name}.`); soon();
  }
  const soon = () => { clearTimeout(timer); tries = 0; const go = () => { if (open !== 'scope') return; const ok = S.autoset(); draw(); if (!ok && ++tries < 5) timer = setTimeout(go, 700); }; timer = setTimeout(go, 700); };
  let sayT; const say = s => { $('#dockmsg').textContent = s; clearTimeout(sayT); sayT = setTimeout(() => { $('#dockmsg').textContent = ''; }, 7000); };

  // ---- opening and closing ---------------------------------------------------------------------
  function openPanel(which, id) {
    const A = Lab.app; if (id && which === 'gen') genId = id; const was = open; let added = false;
    if (which === 'scope' && !S.part()) added = !!A.addTool('scope'); if (which === 'gen' && !gen()) added = !!A.addTool('fgen');
    open = which; dock.hidden = false; $('#scope').hidden = which !== 'scope'; $('#gen').hidden = which !== 'gen'; for (const b of dock.querySelectorAll('[data-inst]')) b.setAttribute('aria-selected', b.dataset.inst === which);
    document.body.classList.remove('showcode'); A.views(); if (!A.running()) A.run(); refresh(); A.panel(); if (!was || added) requestAnimationFrame(() => A.fit());
    if (which === 'scope') { const sp = S.part(); if (sp && !wired(sp.id, 'CH1') && !wired(sp.id, 'CH2') && !S.manual().length) { clearTimeout(timer); timer = setTimeout(() => { if (open === 'scope' && S.part() && !wired(S.part().id, 'CH1')) connect(); }, 450); } else if (sp && (wired(sp.id, 'CH1') || wired(sp.id, 'CH2')) && !wired(sp.id, 'GND')) say('Connect the GND pin of the oscilloscope to the ground of your circuit.'); }
  }
  function close() { open = null; dock.hidden = true; document.body.classList.remove('bigdock'); $('#dockbig').textContent = 'Larger'; clearTimeout(timer); if (Lab.app.probing()) Lab.app.setProbing(false); Lab.app.panel(); requestAnimationFrame(() => Lab.app.fit()); }

  // ---- events --------------------------------------------------------------------------------
  let kd = null;
  dock.addEventListener('pointerdown', e => { const k = e.target.closest('[data-knob]'); if (!k || e.button) return; e.preventDefault(); k.focus(); k.setPointerCapture(e.pointerId); kd = { k: k.dataset.knob, x: e.clientX, y: e.clientY, n: 0 }; if (KN[kd.k].gen) Lab.app.snap(); });
  dock.addEventListener('pointermove', e => { if (kd) { const n = Math.trunc(((e.clientX - kd.x) - (e.clientY - kd.y)) / 9); if (n !== kd.n) { const d = Math.sign(n - kd.n); while (kd.n !== n) { KN[kd.k].turn(d); kd.n += d; } changed(kd.k); } } else if (e.target.id === 'wave') { const r = e.target.getBoundingClientRect(); cursor = [e.clientX - r.left, e.clientY - r.top]; if (S.held() || !Lab.app.running()) draw(); } else if (cursor) cursor = null; });
  for (const t of ['pointerup', 'pointercancel']) dock.addEventListener(t, () => { kd = null; }); dock.addEventListener('pointerleave', () => { cursor = null; });
  dock.addEventListener('wheel', e => { const k = e.target.closest('[data-knob]'); if (!k) return; e.preventDefault(); turn(k.dataset.knob, e.deltaY < 0 ? 1 : -1); }, { passive: false });
  dock.addEventListener('dblclick', e => { const k = e.target.closest('[data-knob]')?.dataset.knob; if (k && KN[k].zero) { KN[k].zero(); changed(k); } });
  dock.addEventListener('keydown', e => { const k = e.target.dataset?.knob; if (k) { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); for (let i = 0; i < Math.abs(d); i++) KN[k].turn(Math.sign(d)); changed(k); } } if (e.target.dataset?.gv && e.key === 'Enter') e.target.blur(); if (e.key === 'Escape' && !Lab.app.probing()) { e.stopPropagation(); close(); } });
  dock.addEventListener('change', e => {
    const t = e.target, c = S.cfg();
    if (t.id === 'scsrc') { c.src = t.value; Lab.app.save(); refresh(); } if (t.id === 'sccur') { c.cur = t.value; S.sync(); Lab.app.save(); } if (t.id === 'gnpick') { genId = t.value; refresh(); }
    if (t.dataset.k) { S.set(S.chans()[+t.closest('.scrow').dataset.i], t.dataset.k, +t.value); draw(); }
    if (t.dataset.gv && gen()) { const m = /^\s*(-?[\d.,]+(?:e-?\d+)?)\s*([kKmM])?/.exec(t.value), k = t.dataset.gv, lim = { freq: [.1, 1e6], vpp: [0, 20], offset: [-10, 10], duty: [1, 99] }[k], v = m ? parseFloat(m[1].replace(',', '.')) * ({ k: 1e3, K: 1e3, M: 1e6, m: k === 'freq' ? 1e6 : 1e-3 }[m[2]] || 1) : NaN; if (Number.isFinite(v)) { Lab.app.snap(); gen().props[k] = clamp(v, ...lim); t.value = gen().props[k]; changed(k); } else { t.value = gen().props[k]; say('Type a number, for example 1.5k or 2500.'); } }
  });
  dock.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const c = S.cfg(), d = t.dataset;
    if (d.inst) return openPanel(d.inst); if (d.kn) return turn(d.kn, +d.turn);
    if (t.id === 'dockx') return close(); if (t.id === 'dockbig') { t.textContent = document.body.classList.toggle('bigdock') ? 'Smaller' : 'Larger'; requestAnimationFrame(draw); return; }
    if (t.id === 'scrun') { if (!Lab.app.running()) { Lab.app.run(); S.run(); } else S.held() ? S.run() : S.stop(); } if (t.id === 'scone') { if (!Lab.app.running()) Lab.app.run(); S.single(); } if (t.id === 'scauto') { S.run(); if (!Lab.app.running()) Lab.app.run(); if (!S.autoset()) soon(); } if (t.id === 'scwire') return connect();
    if (d.ch && d.w === 'on' && ch('CH' + d.ch) && !S.connected(ch('CH' + d.ch))) return say(`Wire the CH${d.ch} pin to a point in your circuit first, or press Connect probe.`);
    if (d.ch) { const k = d.w + d.ch; c[k] = d.w === 'on' ? c[k] === false : !c[k]; Lab.app.save(); } if (t.id === 'scedge') { c.edge = c.edge === 'fall' ? 'rise' : 'fall'; Lab.app.save(); } if (t.id === 'scmode') { c.mode = c.mode === 'normal' ? 'auto' : 'normal'; Lab.app.save(); } if (t.id === 'scprobe') Lab.app.setProbing(!Lab.app.probing()); if (d.x) return S.removeProbe(S.chans()[+t.closest('.scrow').dataset.i]);
    if (gen() && (d.wave || d.range || t.id === 'gnout')) { Lab.app.snap(); const q = gen().props; if (d.wave) q.wave = d.wave; if (d.range) q.freq = +d.range; if (t.id === 'gnout') q.on = !q.on; Lab.app.changed(gen(), true); Lab.app.save(); }
    if (t.id === 'gnscope') { const id = gen().id; openPanel('scope'); if (wired(S.part()?.id)) { const cs = S.chans().filter(x => /^CH/.test(x.id)), sim = Lab.app.sim(), on = cs.some(x => sim.root(x.key) === sim.root(id + '.OUT')); if (!on) connect(); else soon(); } return; }
    values(); draw();
  });
  new ResizeObserver(() => draw()).observe(dock);

  Lab.inst = { open: openPanel, close, refresh, draw, shows: p => !!open && (p.type === 'scope' ? open === 'scope' : p.type === 'fgen' && open === 'gen'), isOpen: () => open };
}
