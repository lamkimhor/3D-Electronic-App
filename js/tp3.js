// TP3-C lab (ITC): one ready-wired project per task of the handout, with a step-by-step guide beside the bench.
{
  const Lab = globalThis.Lab;
  const COL = { r: '#d3302f', k: '#23262a', y: '#e8b800', g: '#2e9e4f', b: '#2b6fd6', o: '#ee7a1a' };
  const P = (type, x, y, props = {}, rot = 0) => ({ type, x, y, rot, props });
  const v = (a, b) => `<i>${a}</i><sub>${b}</sub>`;
  const VGS = v('V', 'GS'), VOUT = v('V', 'out'), VIN = v('V', 'in'), IL = v('i', 'L'), RL = v('R', 'load'), FS = v('f', 's');
  // the scope time scale that shows whole periods for each frequency
  const TD = { 1: .2, 1000: 5e-4, 10000: 5e-5, 50000: 1e-5 };
  const fName = f => f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz';

  // ---- circuits. All tasks share the same places on the breadboard, so each task only adds parts. ----
  // FG COM is on the source rail (+), so OUT is measured from the source: 0 V = off, -10 V = on.
  const FG = (freq, on = 50, low = 10) => ({ wave: 'square', freq, vpp: low, offset: -low / 2, duty: 100 - on, on: true });
  const SC = o => ({ tdiv: 5e-4, v1: 20, v2: 20, p1: 2, p2: -.4, ac1: false, ac2: false, trig: 12, src: 'CH1', edge: 'rise', cur: '', idiv: .1, pi: -3.5, on1: true, on2: true, hp: 0, mode: 'auto', ...o });
  const gate = (vin, lim, fg, sc) => ({
    bb: P('board', 0, 0), ps: P('psu', -12, -4, { v: vin, lim }), fg: P('fgen', 6, -18, fg), sc: P('scope', 30, -20, sc),
    q1: P('pmos', 20, 5), r1: P('resistor', 16, 4, { r: 100 }), r2: P('resistor', 20, 3, { r: 10000 }),
  });
  const gateW = [['ps.+', 'T+2', 'r'], ['ps.-', 'T-3', 'k'], ['d23', 'T+23', 'r'], ['b25', 'T+26', 'r'], ['fg.OUT', 'a17', 'y'], ['fg.COM', 'T+19', 'r'], ['sc.GND', 'T-35', 'k']];
  const diode = { d1: P('diode', 17, 7, { kind: '1N5819' }) }, diodeW = [['a18', 'T-17', 'k']];
  const coil = l => ({ l1: P('inductor', 21, 6, { l }) });
  const capW = [['a27', 'T-28', 'k']], loadW = [['a30', 'T-29', 'k']];
  const make = (T, parts, wires) => {
    for (const [k, p] of Object.entries(parts)) p.id = k;
    const f = s => { const i = s.indexOf('.'); return i < 0 ? ['bb', s] : [s.slice(0, i), s.slice(i + 1)]; };
    return { parts: Object.values(parts), wires: wires.map((w, i) => ({ id: 'w' + i, a: f(w[0]), b: f(w[1]), color: COL[w[2]] })), code: `// TP3-C task ${T.no}: ${T.plain}\n// No code is needed. Follow the guide, and press Run.\nvoid setup() {}\nvoid loop() {}\n` };
  };

  const freqs = list => ({ label: `Frequency ${FS}`, key: 'freq', opts: list.map(f => [f, fName(f)]) });
  const duties = list => ({ label: 'MOSFET ON time <i>D</i>', key: 'on', opts: list.map(d => [d, d + ' %']) });
  const cur = (q, k) => q.I?.[k] ?? '–';

  const TASKS = [
    { no: '3.1', short: 'Gate signal', plain: 'check the gate signal', title: 'Check the gate signal',
      goal: `See how the function generator turns the P-MOSFET ON and OFF. There is no load yet.`,
      build: T => make(T, gate(24, .5, FG(1), SC({ tdiv: .2, trig: 19 })), [...gateW, ['sc.CH1', 'a21', 'y'], ['sc.CH2', 'T+37', 'b']]),
      steps: ['Look at the wires: <b>S</b> goes to +24 V. <b>G</b> goes to the generator through R1 = 100 Ω.', 'Find R2 = 10 kΩ between G and S. It keeps Q1 OFF when the generator is unplugged.', 'The generator COM is on the <b>source</b> (+24 V), not on ground.', 'Watch CH1 (yellow, gate) and CH2 (blue, source).'],
      ctl: [freqs([1, 1000])],
      read: q => [['Gate, high level', cur(q, 'CH1max')], ['Gate, low level', cur(q, 'CH1min')], [`${VGS} when ON`, q.vgs]],
      see: `The gate moves between 24 V (${VGS} = 0 V, Q1 is OFF) and about 14 V (${VGS} ≈ −10 V, Q1 is ON).`,
      report: 'Explain how the P-channel MOSFET turns ON and OFF.' },
    { no: '3.2.1', short: 'R load', plain: 'SW + Rload', title: `SW + ${RL}`,
      goal: `Find the gate voltage where Q1 starts to conduct.`,
      build: T => make(T, { ...gate(24, .5, FG(1), SC({ tdiv: .2, trig: 19 })), rl: P('resistor', 21, 6, { r: 100 }) }, [...gateW, ['a26', 'T-28', 'k'], ['sc.CH1', 'a21', 'y'], ['sc.CH2', 'a22', 'b']]),
      steps: ['Set the low level to −1 V. The load voltage stays at 0 V.', 'Press the next levels one by one. Stop when the load voltage (blue) appears.', 'Go back to −10 V so that Q1 is fully ON.', 'Compare 1 Hz with 1 kHz.'],
      ctl: [{ label: 'FG low level', key: 'low', opts: [1, 2, 3, 4, 6, 8, 10].map(x => [x, '−' + x + ' V']) }, freqs([1, 1000])],
      read: q => [[VGS + ', low level', q.vgs], ['Load voltage, max', cur(q, 'CH2max')]],
      see: `Below the threshold the load gets 0 V. Above it the load gets about 24 V pulses. The shape is the same at 1 Hz and 1 kHz because the load is only a resistor.`,
      note: 'The simulator switches suddenly at about 3 V. A real IRF4905 starts slowly, somewhere between −2 V and −4 V, so write the value you measure in the lab.',
      report: `${VGS} when conduction begins, and the 1 Hz and 1 kHz waveforms.` },
    { no: '3.2.2', short: 'R + L + D', plain: 'SW + Rload + L + D', title: `SW + ${RL} + <i>L</i> + <i>D</i>`,
      goal: 'See how the inductor smooths the current and how D1 carries it when Q1 is OFF.',
      build: T => make(T, { ...gate(24, .5, FG(1000), SC({ cur: 'l1' })), ...diode, ...coil(1e-3), rl: P('resistor', 25, 5, { r: 100 }) }, [...gateW, ...diodeW, ...loadW, ['sc.CH1', 'a22', 'y'], ['sc.CH2', 'b26', 'b']]),
      steps: ['Check D1: the stripe (cathode) is on SW and the anode is on ground. <b>Never run the inductor without D1.</b>', `Look at CH1 (yellow, SW), CH2 (blue, load) and the pink line (${IL}).`, 'Compare 1 Hz with 1 kHz.', 'Press 10 kHz and 50 kHz to see the current become a smooth triangle.'],
      ctl: [freqs([1, 1000, 10000, 50000])],
      read: q => [[`${IL}, average`, cur(q, 'Imean')], [`${IL}, peak to peak`, cur(q, 'Ivpp')], ['Load voltage, average', cur(q, 'CH2mean')]],
      see: `At 1 Hz and 1 kHz the current looks almost square, because <i>L</i>/<i>R</i> is only 10 µs. At 50 kHz it no longer falls to zero.`,
      why: `<b>Q1 ON:</b> +24 V → Q1 → L1 → ${RL} → return. <b>Q1 OFF:</b> L1 → ${RL} → return → D1 → back to L1.`,
      report: 'The waveforms, and the current path when Q1 is ON and OFF.' },
    { no: '3.2.3', short: '+ C', plain: 'SW + Rload + L + D + C', title: `SW + ${RL} + <i>L</i> + <i>D</i> + <i>C</i>`,
      goal: 'See how the capacitor makes the output voltage smooth.', idiv: { 1: 1, 1000: .5, 10000: .2, 50000: .1 },
      build: T => make(T, { ...gate(24, .5, FG(1000), SC({ cur: 'l1', idiv: .5, trig: 22.5 })), ...diode, ...coil(1e-3), c1: P('cap', 25, 7, { u: 10 }), rl: P('resistor', 25, 5, { r: 100 }) }, [...gateW, ...diodeW, ...capW, ...loadW, ['sc.CH1', 'a22', 'y'], ['sc.CH2', 'b26', 'b']]),
      steps: [`Check C1: the plus leg is on ${VOUT} and the minus leg is on ground.`, 'Compare the blue line at 1 Hz and at 1 kHz.', 'Press 10 kHz, then 50 kHz, and read the ripple each time.'],
      ctl: [freqs([1, 1000, 10000, 50000])],
      read: q => [[`${VOUT}, average`, cur(q, 'CH2mean')], [`Ripple Δ${VOUT}`, cur(q, 'CH2vpp')]],
      see: `At 1 Hz the output still goes up and down with the switch. At 50 kHz it is almost a flat line near 12.5 V.`,
      why: `At 1 kHz the average is about 21 V, not 12 V. The coil current stays at zero for a part of every cycle (discontinuous mode, DCM), so ${VOUT} = <i>D</i> × ${VIN} is not valid. At 50 kHz the current never stops (CCM), so the formula works.`,
      note: 'In the real lab, raise the frequency only if the gate waveform is clean and Q1 stays cool.',
      report: 'The effect of the capacitor on the output voltage ripple.' },
    { no: '3.2.4', short: 'Duty cycle', plain: 'PWM duty cycle and output', title: 'PWM duty cycle and output',
      goal: `Compare ${VOUT} with the ideal value ${VOUT} = <i>D</i> × ${VIN}.`,
      build: T => make(T, { ...gate(24, .5, FG(50000, 25), SC({ tdiv: 1e-5, cur: 'l1' })), ...diode, ...coil(1e-3), c1: P('cap', 25, 7, { u: 10 }), rl: P('resistor', 25, 5, { r: 100 }) }, [...gateW, ...diodeW, ...capW, ...loadW, ['sc.CH1', 'a22', 'y'], ['sc.CH2', 'b26', 'b']]),
      steps: ['Press 25 % and wait until the reading is steady.', 'Press <b>Save reading</b>.', 'Do the same for 50 % and 75 %.'],
      ctl: [duties([25, 50, 75])], table: [25, 50, 75],
      read: q => [[`${VOUT}, average`, cur(q, 'CH2mean')], [`Ripple Δ${VOUT}`, cur(q, 'CH2vpp')]],
      see: `The output follows <i>D</i> × ${VIN}, but here it is about 0.5 V higher than the ideal value.`,
      why: `R1 and the gate capacitance make Q1 turn OFF a little late, so the real ON time is slightly longer and ${VOUT} rises. The diode and the coil resistance pull ${VOUT} down, but less.`,
      note: 'Q1 is ON when the generator is LOW. The generator shows the HIGH time, so for <i>D</i> = 25 % you must set 75 % on it.',
      report: 'The duty cycle table. Use the values you measure on the real circuit in the "Measured" column.' },
    { no: '4–5', short: '5 V, 1 A design', plain: '12 V to 5 V, 1 A design', title: 'Design: 12 V to 5 V, 1 A',
      goal: `Test the calculated design at ${FS} = 50 kHz and check its efficiency.`,
      build: T => make(T, { ...gate(12, 2, FG(50000, 42), SC({ tdiv: 1e-5, v1: 10, v2: 5, p1: 1.6, p2: -1, trig: 6, cur: 'l1', idiv: .5, pi: -3.8 })), ...diode, ...coil(6.8e-4), c1: P('cap', 25, 7, { u: 10 }), rl: P('resistor', 25, 5, { r: 5 }) }, [...gateW, ...diodeW, ...capW, ...loadW, ['sc.CH1', 'a22', 'y'], ['sc.CH2', 'b26', 'b']]),
      calc: [`<i>D</i> = ${VOUT} / ${VIN} = 5 / 12 = 0.417`, `Δ${v('I', 'L')} = 10 % × 1 A = 0.1 A`, `<i>L</i> ≥ (12 − 5) × 0.417 / (50 kHz × 0.1 A) = 583 µH. Use <b>680 µH</b>.`, `Δ${VOUT} = 10 % × 5 V = 0.5 V`, `<i>C</i> ≥ 0.1 A / (8 × 50 kHz × 0.5 V) = 0.5 µF. Use <b>10 µF</b>, which gives less ripple.`, `${RL} = 5 V / 1 A = <b>5 Ω</b>, 10 W`],
      steps: ['Read the calculation, then look at the parts on the bench.', `Start with <i>D</i> = 42 %. ${VOUT} is a little below 5 V because of the losses.`, `Raise <i>D</i> until ${VOUT} is close to 5 V.`, 'Read the efficiency.'],
      ctl: [duties([42, 44, 46, 48])],
      read: q => [[`${VOUT}, average`, cur(q, 'CH2mean')], [`Ripple Δ${VOUT}`, cur(q, 'CH2vpp')], [`Current ripple Δ${v('I', 'L')}`, cur(q, 'Ivpp')], ['Load current', q.iout], ['Efficiency', q.eff]],
      see: `You need more than 41.7 % because the diode and the coil lose some voltage.`,
      note: 'The simulator does not include switching losses, so a real circuit has a lower efficiency. The PCB, the 3D view and the JLCPCB order are done in KiCad or EasyEDA, not here.',
      report: 'The design calculation and the simulation results. Fill the Section 5 table from the real circuit.' },
  ];
  for (const T of TASKS) Lab.EXAMPLES.push({ name: `TP3 ${T.no} ${T.plain}`, group: 'TP3-C buck converter lab', panel: 'scope', make: () => T.build(T) });
  const oldOne = Lab.EXAMPLES.find(e => e.name === 'Buck converter 12 V to 5 V (TP3-C)'); if (oldOne) oldOne.group = 'TP3-C buck converter lab';
  Lab.TP3 = TASKS;

  // ---- the guide ----------------------------------------------------------
  if (typeof document !== 'undefined') {
    const $ = s => document.querySelector(s), box = document.createElement('div'); box.id = 'guide'; box.hidden = true; $('#editor').before(box);
    const tog = document.createElement('button'); tog.id = 'guideTog'; tog.className = 'ghost'; tog.hidden = true; $('#edbar').append(tog);
    const fileL = $('#edbar .file'), subL = $('#edbar .sub'), codeB = $('#views [data-v=code]');
    let task = null, showCode = false, since = 0, saved = {}, pin = null, pout = null, lastT = 0;
    const app = () => Lab.app, part = id => app().st().parts.find(p => p.id === id);
    const state = () => { const q = part('fg')?.props; return q ? { freq: +q.freq, on: 100 - q.duty, low: -(q.offset - q.vpp / 2) } : {}; };

    function render() {
      const T = task; box.innerHTML = `<nav aria-label="TP3 tasks">${TASKS.map((t, i) => `<button data-task="${i}" ${t === T ? 'aria-current="step"' : ''}><b>${t.no}</b><span>${t.short}</span></button>`).join('')}</nav>
<h2>${T.title}</h2><p class="goal">${T.goal}</p>
${T.calc ? `<details open><summary>Calculation</summary><ul>${T.calc.map(s => `<li>${s}</li>`).join('')}</ul></details>` : ''}
<h3>Do this</h3><ol>${T.steps.map(s => `<li>${s}</li>`).join('')}</ol>
${T.ctl.map(c => `<div class="gset"><span>${c.label}</span><div role="group">${c.opts.map(([x, l]) => `<button data-set="${c.key}" data-val="${x}">${l}</button>`).join('')}</div></div>`).join('')}
<h3>Simulated readings <small id="gst" role="status"></small></h3><dl id="gread"></dl>
${T.table ? `<button id="gsave">Save reading</button><table><thead><tr><th><i>D</i></th><th>Ideal ${VOUT}</th><th>Simulated ${VOUT}</th><th>Ripple</th></tr></thead><tbody id="gtab"></tbody></table>` : ''}
<h3>What you should see</h3><p>${T.see}</p>${T.why ? `<h3>Why</h3><p>${T.why}</p>` : ''}${T.note ? `<p class="gnote">${T.note}</p>` : ''}
<h3>For your report</h3><p>${T.report}</p>`;
      box.scrollTop = 0; table(); marks();
    }
    function table() { const t = $('#gtab'); if (t) t.innerHTML = task.table.map(d => `<tr><td>${d} %</td><td>${24 * d / 100} V</td><td>${saved[d]?.[0] ?? '–'}</td><td>${saved[d]?.[1] ?? '–'}</td></tr>`).join(''); }
    function marks() { const s = state(); for (const b of box.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', Math.abs(s[b.dataset.set] - b.dataset.val) < .01); }
    function show() {
      const on = !!task; document.body.classList.toggle('guide', on && !showCode); tog.hidden = !on; box.hidden = !on || showCode; $('#editor').hidden = on && !showCode;
      fileL.textContent = on && !showCode ? 'TP3-C guide' : 'sketch.ino'; subL.hidden = on; tog.textContent = showCode ? 'Show guide' : 'Show code'; if (codeB) codeB.textContent = on ? 'Guide' : 'Code';
      if (!box.hidden) return; $('.CodeMirror')?.CodeMirror?.refresh();
    }
    // The guide belongs to the open project: the first line of its sketch names the task.
    function check() {
      if (!app()) return; const no = /^\/\/ TP3-C task ([^:]+):/.exec(app().st().code)?.[1], T = TASKS.find(t => t.no === no) || null;
      if (T !== task) { task = T; showCode = false; since = app().sim().t; pin = pout = null; if (T) render(); show(); if (T) { if (matchMedia('(max-width:600px)').matches) { document.body.classList.add('showcode'); app().views(); } if (Lab.inst.isOpen()) requestAnimationFrame(() => { app().fit(); Lab.inst.draw(); }); } }
    }
    function set(key, x) {
      const g = part('fg'), sc = part('sc'); if (!g) return; app().snap(); const q = g.props, s = state();
      if (key === 'low') { q.vpp = x; q.offset = -x / 2; if (sc) sc.props.trig = 24 - x / 2; }
      if (key === 'on') q.duty = 100 - x;
      if (key === 'freq') { q.freq = x; if (sc && TD[x]) sc.props.tdiv = TD[x]; if (sc && task.idiv) sc.props.idiv = task.idiv[x]; }
      app().changed(g, key === 'freq' && s.freq !== x); app().save(); if (!app().running()) app().run(); since = app().sim().t; pin = pout = null; Lab.scope.run(); Lab.inst.refresh(); app().panel(); marks();
    }
    function readings() {
      const q = {}, s = app().sim(), g = state();
      for (const m of Lab.scope.measure()) { const n = m.name.startsWith('I ') ? 'I' : m.name, o = Object.fromEntries(m.list); q.I ??= {}; Object.assign(q.I, { [n + 'max']: o.Max, [n + 'min']: o.Min, [n + 'mean']: o.Mean, [n + 'vpp']: o.Vpp ?? o.Ipp }); }
      const vin = part('ps')?.props.v ?? 0, lo = parseFloat(q.I?.CH1min); if (task.no < '3.2.2' && Number.isFinite(lo) && /\d V$/.test(q.I.CH1min)) q.vgs = (lo - vin).toFixed(2).replace('-', '−') + ' V';
      if (pin > 0) { q.eff = (pout / pin * 100).toFixed(0) + ' %'; q.iout = (s.cur(part('rl') || {}, 'i')).toFixed(2) + ' A'; }
      return q;
    }
    function update() {
      check(); if (!task || box.hidden) return; const s = app().sim(), run = app().running(), f = state().freq, need = f < 10 ? 2.2e6 / Math.min(1, f) : 25000, age = s.t < since ? (since = 0, s.t) : s.t - since, ok = run && age >= need;
      $('#gst').textContent = !run ? 'Press Run' : ok ? 'steady' : 'settling, please wait'; $('#gst').className = ok ? 'ok' : '';
      const ps = part('ps'), rl = part('rl'); if (ok && ps && rl && s.V) { const a = -s.cur(ps, 'i') * s.drop(ps, '+', '-'), b = s.cur(rl, 'i') ** 2 * rl.props.r; pin = pin === null ? a : pin + (a - pin) * .2; pout = pout === null ? b : pout + (b - pout) * .2; }
      const q = readings(); $('#gread').innerHTML = task.read(ok ? q : {}).map(([k, x]) => `<div><dt>${k}</dt><dd>${x ?? '–'}</dd></div>`).join('');
      const b = $('#gsave'); if (b) { b.disabled = !ok; b._q = ok ? [q.I?.CH2mean, q.I?.CH2vpp] : null; } marks();
    }
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.task) { const ex = $('#example'); ex.value = String(Lab.EXAMPLES.findIndex(x => x.name === `TP3 ${TASKS[b.dataset.task].no} ${TASKS[b.dataset.task].plain}`)); ex.onchange(); check(); box.querySelector('[aria-current]')?.focus(); }
      if (b.dataset.set) set(b.dataset.set, +b.dataset.val);
      if (b.id === 'gsave' && b._q) { const d = Math.round(state().on); if (task.table.includes(d)) { saved[d] = b._q; table(); } else $('#gst').textContent = 'Choose 25, 50 or 75 % first'; }
    });
    tog.onclick = () => { showCode = !showCode; show(); };
    new ResizeObserver(() => document.documentElement.style.setProperty('--hh', $('header').offsetHeight + 'px')).observe($('header'));
    setInterval(update, 250);
  }
}
