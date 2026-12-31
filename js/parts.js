// Every part: its pins (in 2.54 mm steps), electrical model, editable properties, and failure rules.
{
  const Lab = globalThis.Lab;
  const VF = { red: 1.85, yellow: 2.0, green: 2.15, blue: 2.95, white: 2.95 };
  const row = (names, dx = 1, dy = 0) => names.map((n, i) => ({ n, x: i * dx, y: i * dy }));
  const R = r => ({ g: r > 0 ? 1 / r : 0 });
  const V = (v, r) => ({ v, g: 1 / r });

  const top = 'VIN GND D13 D12 D14 D27 D26 D25 D33 D32 D35 D34 VN VP EN'.split(' ');
  const bot = '3V3 GND2 D15 D2 D4 RX2 TX2 D5 D18 D19 D21 RX0 TX0 D22 D23'.split(' ');
  const special = { VN: 39, VP: 36, RX2: 16, TX2: 17, RX0: 3, TX0: 1 };
  const gpio = n => /^D\d/.test(n) ? +n.slice(1) : special[n];
  const espPins = [...top.map((n, i) => ({ n, x: i, y: 0 })), ...bot.map((n, i) => ({ n, x: i, y: 9 }))].map(p => ({ ...p, gpio: gpio(p.n), g: /^GND/.test(p.n) ? 'gnd' : undefined }));

  Lab.BOARD_ROWS = { 'T+': 0, 'T-': 1, a: 3, b: 4, c: 5, d: 6, e: 7, f: 10, g: 11, h: 12, i: 13, j: 14, 'B+': 16, 'B-': 17 };
  const board = cols => {
    const pins = [];
    for (const [r, y] of Object.entries(Lab.BOARD_ROWS)) for (let c = 1; c <= cols; c++) {
      const rail = r.length === 2;
      if (rail && (c % 6 === 0 || c < 2 || c > cols - 1)) continue;
      pins.push({ n: r + c, x: c - 1, y, g: rail ? r : (y < 9 ? 'u' : 'l') + c });
    }
    return pins;
  };
  const module = (p, n, push, ohm) => push('R', n('VCC'), n('GND'), { ...R(ohm), k: 'i' });
  const overV = max => (p, s) => {
    const v = s.drop(p, 'VCC', 'GND');
    if (p.dead) return false;
    if (v < -1) return fail(p, s, `${name(p)}: power is reversed (VCC and GND are swapped). The part is damaged`);
    if (v > max) return fail(p, s, `${name(p)}: ${v.toFixed(1)}V is too much for this part. It is damaged`);
    return false;
  };
  const name = p => Lab.PARTS[p.type].name;
  const fail = (p, s, m) => { p.dead = true; s.onFault('bad', m, p); return true; };
  const num = (k, label, min, max, step, unit) => ({ k, label, min, max, step, unit });
  const COLORS = ['red', 'yellow', 'green', 'blue', 'white'];
  const DIODES = { '1N4148': { vf: .62, rs: 1.2, max: .5, label: '1N4148 (small signal)' }, '1N4007': { vf: .65, rs: .5, max: 2, label: '1N4007 (rectifier)' }, '1N5819': { vf: .3, rs: .12, max: 3, label: '1N5819 (Schottky)' } };
  const WAVES = { square: 'Square', sine: 'Sine', triangle: 'Triangle', saw: 'Sawtooth', noise: 'Noise', dc: 'DC' };
  const wave = q => { const lo = q.offset - q.vpp / 2, hi = q.offset + q.vpp / 2, f = Math.max(1e-3, +q.freq || 1), d = Math.min(.99, Math.max(.01, q.duty / 100)); const fn = ts => { if (!q.on) return 0; let ph = ts * f; ph -= Math.floor(ph + 1e-7); if (ph < 0) ph = 0; switch (q.wave) { case 'noise': return lo + (hi - lo) * (Math.random() + Math.random() + Math.random()) / 3; case 'square': return ph < d - 1e-7 ? hi : lo; case 'sine': return q.offset + q.vpp / 2 * Math.sin(2 * Math.PI * ph); case 'triangle': return ph < .5 ? lo + (hi - lo) * 2 * ph : hi - (hi - lo) * (2 * ph - 1); case 'saw': return lo + (hi - lo) * ph; default: return q.offset; } }; fn.sharp = q.wave === 'square' || q.wave === 'saw' ? q.vpp * .4 || 0 : 0; return fn; };

  // Type any value: 688u, 4.7nF, 0.1µ, 2200p, 1mF, 4k7, 2M2, 1meg, 2.2mH, 470uH
  const PRE = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9, R: 1 };
  const UNIT_RE = { F: /(farads?|f)$/i, H: /(henr(y|ies)|h)$/i, 'Ω': /(Ω|ω|ohms?)$/i };
  function parseVal(str, unit, bare) {
    let s = String(str).trim().replace(/\s+/g, '').replace(/μ/g, 'µ').replace(/,/g, '.'); const hadUnit = UNIT_RE[unit].test(s); s = s.replace(UNIT_RE[unit], '').replace(/meg$/i, 'M');
    let m = s.match(/^(\d+)([pnuµmkKMGR])(\d+)$/);
    if (m) return m[2] === 'R' && unit !== 'Ω' ? NaN : parseFloat(m[1] + '.' + m[3]) * PRE[m[2]];
    m = s.match(/^((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([pnuµmkKMGR])?$/);
    if (!m) return NaN;
    const v = parseFloat(m[1]);
    return !m[2] ? (hadUnit || /e/i.test(m[1]) ? v : v * bare) : m[2] === 'R' && unit !== 'Ω' ? NaN : v * PRE[m[2]];
  }
  function fmtVal(v, unit) {
    if (!Number.isFinite(v)) return '';
    const L = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
    const [d, p] = L.find(([d]) => Math.abs(v) >= d * .9995) || L[L.length - 1];
    return +(v / d).toPrecision(4) + ' ' + p + unit;
  }
  // val: bare = what a plain number means, scale = what the stored prop is in (µF props store microfarads)
  const valEdit = (k, label, unit, scale, bare, min, max, sugg) => ({ k, label, val: { unit, scale, bare, min, max }, sugg, show: v => fmtVal(v * scale, unit) });
  Lab.parseVal = parseVal; Lab.fmtVal = fmtVal;
  const henry = v => v >= 1e-3 ? +(v * 1e3).toPrecision(3) + ' mH' : +(v * 1e6).toPrecision(3) + ' µH';
  Lab.WAVES = WAVES; Lab.henry = henry;
  const SEGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'], KEYS = '123A456B789C*0#D';
  const ntc = t => 1e4 * Math.exp(3950 * (1 / (t + 273.15) - 1 / 298.15));
  const popcount = v => { let c = 0; for (; v; v &= v - 1) c++; return c; };
  const dirOf = (s, p, a, b) => { const v = s ? s.drop(p, a, b) : 0; return v > 1 ? 'forwards' : v < -1 ? 'backwards' : 'stopped'; };
  const turn = (p, d) => { p._q = [...(p._q || []), ...(d > 0 ? [[1, 0], [1, 1], [0, 1], [0, 0]] : [[0, 1], [1, 1], [1, 0], [0, 0]])]; p._det = (p._det || 0) + d; };
  const ohms = r => r >= 1e6 ? (r / 1e6).toFixed(2) + ' MΩ' : r >= 1e3 ? (r / 1e3).toFixed(2) + ' kΩ' : r.toFixed(1) + ' Ω';
  const meter = (p, s) => {
    if (!s || !s.V) return '';
    const m = p.props.mode, v = s.drop(p, 'V', 'COM'), i = s.cur(p, 'i');
    if (m === 'V') return v.toFixed(Math.abs(v) < 10 ? 3 : 2) + ' V';
    if (m === 'mA') return (i * 1000).toFixed(Math.abs(i) < .1 ? 2 : 1) + ' mA';
    const r = -i > 1e-9 ? v / -i : Infinity; return r > 2e7 || r < 0 ? 'OL' : ohms(r);
  };
  const IRKEYS = [['CH-', 0x45], ['CH', 0x46], ['CH+', 0x47], ['|<<', 0x44], ['>>|', 0x40], ['>||', 0x43], ['−', 0x07], ['+', 0x15], ['EQ', 0x09], ['0', 0x16], ['100+', 0x19], ['200+', 0x0D], ['1', 0x0C], ['2', 0x18], ['3', 0x5E], ['4', 0x08], ['5', 0x1C], ['6', 0x5A], ['7', 0x42], ['8', 0x52], ['9', 0x4A]];
  const TAGS = [{ uid: [0xDE, 0xAD, 0xBE, 0xEF], sak: 8, name: 'white card' }, { uid: [0x12, 0x34, 0x56, 0x78], sak: 8, name: 'blue fob' }];
  const tap = (p, i) => { clearTimeout(p._tt); p._tap = TAGS[i]; p._seen = false; p._dirty = true; p._tt = setTimeout(() => { p._tap = null; p._dirty = true; }, 1600); };
  const ir = (p, i) => { (p._irq ??= []).push(IRKEYS[i][1]); p._last = i; p._blink = performance.now(); };
  // Arduino Uno headers: digital pins along the top edge, power and analog along the bottom
  const unoPins = [
    ...['AREF', 'GND3', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'].map((n, i) => ({ n, x: 9 + i, y: 0 })), ...['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'].map((n, i) => ({ n, x: 18 + i, y: 0 })),
    ...['IOREF', 'RESET', '3V3', '5V', 'GND', 'GND2', 'VIN'].map((n, i) => ({ n, x: 11 + i, y: 19 })), ...['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map((n, i) => ({ n, x: 19 + i, y: 19 })),
  ].map(q => ({ ...q, gpio: /^D\d/.test(q.n) ? +q.n.slice(1) : /^A\d/.test(q.n) ? 14 + +q.n[1] : undefined, g: /^GND/.test(q.n) ? 'gnd' : undefined }));
  // Arduino Mega 2560: the Uno edge, more serial and analog pins, and the double header 22 to 53 on the right
  const megaPins = [
    ...['AREF', 'GND3', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'].map((n, i) => ({ n, x: 7 + i, y: 0 })), ...['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'].map((n, i) => ({ n, x: 16 + i, y: 0 })), ...['D14', 'D15', 'D16', 'D17', 'D18', 'D19', 'D20', 'D21'].map((n, i) => ({ n, x: 25 + i, y: 0 })),
    ...['IOREF', 'RESET', '3V3', '5V', 'GND', 'GND2', 'VIN'].map((n, i) => ({ n, x: 8 + i, y: 19 })), ...Array.from({ length: 16 }, (_, i) => ({ n: 'A' + i, x: 16 + i + (i > 7 ? 1 : 0), y: 19 })),
    { n: '5V2', x: 36, y: 1 }, { n: '5V3', x: 37, y: 1 }, ...Array.from({ length: 32 }, (_, i) => ({ n: 'D' + (22 + i), x: 36 + i % 2, y: 2 + (i >> 1) })), { n: 'GND4', x: 36, y: 18 }, { n: 'GND5', x: 37, y: 18 },
  ].map(q => ({ ...q, gpio: /^D\d/.test(q.n) ? +q.n.slice(1) : /^A\d/.test(q.n) ? 54 + +q.n.slice(1) : undefined, g: /^GND/.test(q.n) ? 'gnd' : /^5V/.test(q.n) ? '5v' : undefined }));
  const nodeTop = 'A0 RSV RSV2 SD3 SD2 SD1 CMD SD0 CLK GND 3V3 EN RST GND2 VIN'.split(' '), nodeBot = 'D0 D1 D2 D3 D4 3V3b GND3 D5 D6 D7 D8 RX TX GND4 3V3c'.split(' ');
  const nodePins = [...nodeTop.map((n, i) => ({ n, x: i, y: 0 })), ...nodeBot.map((n, i) => ({ n, x: i, y: 9 }))].map(q => ({ ...q, g: /^GND/.test(q.n) ? 'gnd' : /^3V3/.test(q.n) ? '3v3' : undefined }));
  // the angle a servo is told to hold, or null when nothing drives it
  const servoGoal = Lab.servoGoal = (p, s) => { const q = s?.mcu && !p.dead && s.supply(p) > 4.2 ? Object.entries(s.mcu.pins).find(([k, q]) => q.servo != null && s.linked(s.net(p, 'SIG'), s.gpioNet(+k))) : null; return q ? q[1].servo : null; };
  const TANK = 20; // kg of food in a full tank
  Lab.IRKEYS = IRKEYS; Lab.TAGS = TAGS; Lab.irKey = ir;
  Lab.KEYS = KEYS; Lab.SEGS = SEGS; Lab.meter = meter; Lab.turnEncoder = turn;

  Lab.PARTS = {
    esp32: {
      name: 'ESP32 DevKit', group: 'Boards', pins: espPins, props: {}, one: true,
      info: 'Runs your sketch. GPIO pins give 3.3V, and at most 40 mA each. GPIO 34, 35, 36 and 39 are inputs only.',
      mcu: true,
      els(p, n, push, { phase, mcu }) {
        const g = n('GND');
        push('V', n('3V3'), g, { ...V(3.3, .15), k: '3V3' }); push('V', n('VIN'), g, { ...V(5, .15), k: 'VIN' });
        for (const q of espPins) if (q.gpio !== undefined) { const [c, v] = mcu ? mcu.drive(q.gpio, phase) : [0, 0]; push('V', n(q.n), g, { v, g: c, k: 'g' + q.gpio }); }
      },
      check(p, s) {
        for (const k of ['3V3', 'VIN']) { const i = -s.cur(p, k); if (i > .9) { s.onFault('trip', `Short circuit: ${k} is connected straight to GND (${i > 10 ? 'over 10' : i.toFixed(1)} A). The USB power switched off`, p); return false; } }
        const m = s.mcu; if (!m) return false;
        for (const q of espPins) {
          if (q.gpio === undefined || m.dead.has(q.gpio)) continue;
          const i = Math.abs(s.cur(p, 'g' + q.gpio)), v = s.drop(p, q.n, 'GND');
          if (i > .08) { m.dead.add(q.gpio); s.onFault('bad', `GPIO ${q.gpio} burnt out: ${(i * 1000).toFixed(0)} mA through one pin. Add a resistor`, p); return true; }
          if (v > 3.9 || v < -.6) { m.dead.add(q.gpio); s.onFault('bad', `GPIO ${q.gpio} burnt out: ${v.toFixed(1)}V on a 3.3V pin`, p); return true; }
          if (i > .04) s.onFault('warn', `GPIO ${q.gpio} gives ${(i * 1000).toFixed(0)} mA. The limit is 40 mA`, p);
        }
        return false;
      },
    },
    board: { name: 'Breadboard', group: 'Boards', board: true, pins: board(63), cols: 63, props: {}, info: 'The 5 holes in each short column are connected. The long + and - rails run the full length. The gap in the middle separates the two halves.' },
    mini: { name: 'Half breadboard', group: 'Boards', board: true, pins: board(30), cols: 30, props: {}, info: 'Same as the full breadboard, with 30 columns.' },
    battery: {
      name: 'Battery', group: 'Power', ref: '-', pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 5, y: 0 }], props: { v: 9 }, edit: [num('v', 'Voltage', 1.5, 12, .5, 'V')],
      info: 'A power source with a small internal resistance, like a real one.',
      els(p, n, push) { push('V', n('+'), n('-'), { ...V(p.props.v, 1), k: 'i' }); },
      check(p, s) { const i = -s.cur(p, 'i'); if (i > 1.2) s.onFault('warn', `The battery is shorted: ${i.toFixed(1)} A. A real one would get hot`, p); return false; },
    },
    led: {
      name: 'LED', group: 'Lights', pins: row(['A', 'K']), props: { color: 'red' }, edit: [{ k: 'color', label: 'Colour', opts: COLORS }],
      info: 'A (long leg) goes to plus, K (short leg) goes to GND. Always use a resistor of 220 to 1000 ohm.',
      els(p, n, push) { push('D', n('A'), n('K'), { vf: VF[p.props.color], rs: 12, k: 'i', open: p.dead }); },
      check(p, s) {
        const i = s.cur(p, 'i'); if (p.dead) return false;
        if (i > .06) return fail(p, s, `The ${p.props.color} LED burnt out at ${(i * 1000).toFixed(0)} mA. Add a 220 ohm resistor in series`);
        if (i > .025) s.onFault('warn', `The ${p.props.color} LED takes ${(i * 1000).toFixed(0)} mA. 20 mA is the limit, so use a larger resistor`, p);
        return false;
      },
      read: 'i',
    },
    rgb: {
      name: 'RGB LED', group: 'Lights', pins: row(['R', 'K', 'G', 'B']), props: {}, info: 'Three LEDs in one, with a shared K (GND) leg. Each colour leg needs its own resistor.',
      els(p, n, push) { for (const [k, v] of [['R', 1.85], ['G', 2.8], ['B', 2.95]]) push('D', n(k), n('K'), { vf: v, rs: 12, k, open: p.dead }); },
      check(p, s) { return !p.dead && ['R', 'G', 'B'].some(k => s.cur(p, k) > .06) ? fail(p, s, 'The RGB LED burnt out. Give each colour its own resistor') : false; },
    },
    neopixel: {
      name: 'NeoPixel strip', group: 'Lights', pins: row(['GND', 'VCC', 'DIN'], 0, 1), props: {}, info: '8 colour LEDs controlled by one data pin. Library: Adafruit_NeoPixel.',
      els(p, n, push) { const s = (p._c || []).flat().reduce((a, b) => a + b, 0) / 255 * .012 + .006; module(p, n, push, 5 / s); }, check: overV(6),
    },
    resistor: { name: 'Resistor', group: 'Basics', pins: [{ n: '1', x: 0, y: 0 }, { n: '2', x: 4, y: 0 }], props: { r: 220 }, edit: [valEdit('r', 'Resistance', 'Ω', 1, 1, .01, 1e8, [1, 2.2, 4.7, 10, 22, 47, 68, 100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 22000, 47000, 100000, 220000, 470000, 1000000])], info: 'Limits current. It works in both directions, and the colour bands show its value.', els(p, n, push) { push('R', n('1'), n('2'), { ...R(p.props.r), k: 'i' }); }, read: 'i' },
    cap: { name: 'Capacitor', group: 'Basics', cap: true, pins: row(['+', '-']), props: { u: 1000 }, edit: [valEdit('u', 'Capacitance', 'F', 1e-6, 1e-6, 1e-6, 1e6, [1, 4.7, 10, 22, 47, 100, 220, 470, 1000, 2200, 4700])], info: 'Electrolytic capacitor: it stores charge and smooths voltage. The leg by the pale stripe is minus.', els(p, n, push) { push('C', n('+'), n('-'), { c: p.props.u * 1e-6, k: 'i' }); }, check(p, s) { if (s.drop(p, '+', '-') < -1.5) s.onFault('warn', 'The capacitor is backwards. A real one can burst', p); return false; }, read: 'i' },
    diode: { name: 'Diode', group: 'Basics', pins: [{ n: 'A', x: 0, y: 0 }, { n: 'K', x: 4, y: 0 }], props: { kind: '1N4007' }, edit: [{ k: 'kind', label: 'Type', opts: Object.keys(DIODES), show: v => DIODES[v].label }], info: 'Lets current flow from A to K only. The stripe marks K. The 1N5819 is a Schottky diode: it drops only about 0.3 V and switches fast, so it suits switching power supplies.', els(p, n, push) { const d = DIODES[p.props.kind] || DIODES['1N4007']; push('D', n('A'), n('K'), { vf: d.vf, rs: d.rs, k: 'i', open: p.dead }); }, check(p, s) { const d = DIODES[p.props.kind] || DIODES['1N4007']; return !p.dead && s.cur(p, 'i') > d.max ? fail(p, s, `The ${p.props.kind} diode burnt out: more than ${d.max} A`) : false; }, read: 'i' },
    button: { name: 'Push button', group: 'Switches', pins: [{ n: '1', x: 0, y: 0, g: 'a' }, { n: '2', x: 2, y: 0, g: 'b' }, { n: '1b', x: 0, y: 3, g: 'a' }, { n: '2b', x: 2, y: 3, g: 'b' }], props: {}, edit: [{ k: 'hold', label: 'Keep it pressed', bool: true }], info: 'Click its cap to press it. Place it across the middle gap. The left legs connect to the right legs while it is pressed.', els(p, n, push) { push('R', n('1'), n('2'), { ...R(p._down || p.props.hold ? .05 : 0), k: 'i' }); } },
    slide: { name: 'Slide switch', group: 'Switches', pins: row(['1', '2', '3']), props: { on: false }, edit: [{ k: 'on', label: 'Switched to pin 3', bool: true }], info: 'Click the lever to move it. The middle pin connects to pin 1 or to pin 3.', els(p, n, push) { push('R', n('2'), n('1'), { ...R(p.props.on ? 0 : .05), k: 'a' }); push('R', n('2'), n('3'), { ...R(p.props.on ? .05 : 0), k: 'b' }); } },
    pot: { name: 'Potentiometer', group: 'Switches', pins: row(['GND', 'SIG', 'VCC'], 2), props: { pos: 60 }, edit: [num('pos', 'Knob', 0, 100, 1, '%')], info: 'A 10 kΩ knob. Drag the knob up or down to turn it. SIG gives a voltage between GND and VCC.', els(p, n, push) { const x = p.props.pos / 100; push('R', n('SIG'), n('GND'), { ...R(20 + 9960 * x), k: 'a' }); push('R', n('VCC'), n('SIG'), { ...R(20 + 9960 * (1 - x)), k: 'b' }); } },
    ldr: { name: 'Light sensor', group: 'Sensors', pins: row(['1', '2'], 2), props: { light: 50 }, edit: [num('light', 'Light', 0, 100, 1, '%')], info: 'Its resistance falls in bright light. Use it with a 10 kΩ resistor.', els(p, n, push) { push('R', n('1'), n('2'), { ...R(2e5 * 10 ** (-p.props.light / 33)), k: 'i' }); } },
    dht: { name: 'DHT22', group: 'Sensors', pins: row(['VCC', 'DATA', 'NC', 'GND']), props: { temp: 24, hum: 55 }, edit: [num('temp', 'Temperature', -20, 60, .5, '°C'), num('hum', 'Humidity', 0, 100, 1, '%')], info: 'Temperature and humidity sensor. Library: DHT.', els(p, n, push) { module(p, n, push, 3300); }, check: overV(6) },
    sonar: { name: 'HC-SR04', group: 'Sensors', pins: row(['VCC', 'TRIG', 'ECHO', 'GND']), props: { dist: 40 }, edit: [num('dist', 'Distance', 2, 300, 1, 'cm')], info: 'Ultrasonic distance sensor for 5V. Its ECHO pin gives 5V, so real circuits divide it with two resistors.', els(p, n, push) { module(p, n, push, 330); }, check: overV(6) },
    pir: { name: 'Motion sensor', group: 'Sensors', pw: ['VCC', 'GND', 4.2], pins: row(['VCC', 'OUT', 'GND']), props: { motion: false }, edit: [{ k: 'motion', label: 'Motion in the room', bool: true }], info: 'OUT is HIGH while something moves. It needs 5V.', els(p, n, push, { sim }) { module(p, n, push, 5000); push('V', n('OUT'), n('GND'), { v: p.props.motion && p._pw ? 3.3 : 0, g: 1e-3, k: 'o' }); }, check: overV(13) },
    oled: { name: 'OLED screen', group: 'Lights', pins: row(['GND', 'VCC', 'SCL', 'SDA']), props: {}, info: '128 x 64 pixels, I2C address 0x3C. SDA goes to GPIO 21, SCL to GPIO 22. Library: Adafruit_SSD1306.', els(p, n, push) { module(p, n, push, 220); }, check: overV(6) },
    lcd: { name: 'LCD 16x2', group: 'Lights', pins: row(['GND', 'VCC', 'SDA', 'SCL'], 0, 1), props: {}, info: 'Two lines of 16 letters, I2C address 0x27. VCC needs 5V. Library: LiquidCrystal_I2C.', els(p, n, push) { module(p, n, push, 200); }, check: overV(6) },
    buzzer: { name: 'Passive buzzer', group: 'Sound', pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: {}, info: 'Passive buzzer. Use tone(pin, frequency) to play a note.', els(p, n, push) { push('R', n('+'), n('-'), { ...R(330), k: 'i' }); }, read: 'i' },
    servo: { name: 'Servo motor', group: 'Motors', pins: row(['GND', 'VCC', 'SIG']), props: { kind: 'SG90' }, edit: [{ k: 'kind', label: 'Type', opts: ['SG90', 'MG996R'], show: v => v === 'SG90' ? 'SG90 (small, blue)' : 'MG996R (strong, metal gears)', rebuild: true }], info: 'Turns to an angle from 0 to 180. VCC needs 5V. Library: ESP32Servo.', els(p, n, push) { module(p, n, push, p._move ? (p.props.kind === 'MG996R' ? 10 : 40) : 600); }, check: overV(7) },
    // ---- added parts ------------------------------------------------------
    irrecv: {
      name: 'IR receiver + remote', group: 'Sensors', pins: row(['OUT', 'GND', 'VCC']), props: {}, info: 'VS1838B infrared receiver with a 21-key remote. Click a key on the remote, here or in 3D, to send its code. Library: IRremote (IrReceiver.decode). Works on 3.3V or 5V.',
      els(p, n, push) { module(p, n, push, 5000); push('R', n('OUT'), n('VCC'), { ...R(2e4), k: 'o' }); }, check: overV(6),
      remote: true, live: p => p._last != null ? `Last key: ${IRKEYS[p._last][0]} (command 0x${IRKEYS[p._last][1].toString(16).toUpperCase().padStart(2, '0')})` : 'Click a key on the remote',
    },
    rtc: { name: 'Clock module DS3231', group: 'Sensors', pins: row(['GND', 'VCC', 'SDA', 'SCL']), props: { temp: 24 }, edit: [num('temp', 'Room temperature', -10, 50, .5, '°C')], info: 'Real-time clock with a coin battery, I2C address 0x68. It starts at your computer\'s time each time you press Run. Library: RTClib (RTC_DS3231, rtc.now()).', els(p, n, push) { module(p, n, push, 3300); }, check: overV(6) },
    mpu: {
      name: 'MPU6050 motion sensor', group: 'Sensors', pins: row(['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT']), props: { roll: 0, pitch: 0, spin: 0, shake: false, temp: 25 },
      edit: [num('roll', 'Tilt left or right (roll)', -90, 90, 1, '°'), num('pitch', 'Tilt forwards or back (pitch)', -90, 90, 1, '°'), num('spin', 'Turning speed', -250, 250, 5, '°/s'), { k: 'shake', label: 'Shake it', bool: true }, num('temp', 'Temperature', -10, 50, .5, '°C')],
      info: 'GY-521 accelerometer and gyroscope, I2C address 0x68. Move the sliders to tilt it and the board tilts too. Library: Adafruit_MPU6050 (getEvent).', els(p, n, push) { module(p, n, push, 1200); }, check: overV(6),
    },
    rfid: {
      name: 'RFID reader RC522', group: 'Sensors', pins: row(['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', 'VCC']), props: {}, info: 'Reads 13.56 MHz cards and key fobs over SPI. VCC is 3.3V only: 5V damages it. On an ESP32: SDA to GPIO 5, SCK 18, MOSI 23, MISO 19. Click the card or the fob to hold it over the reader. Library: MFRC522.',
      els(p, n, push) { module(p, n, push, 250); for (const k of ['SDA', 'SCK', 'MOSI', 'RST']) push('R', n(k), n('GND'), { ...R(1e5), k: 'r' + k }); }, check: overV(3.9),
      act: { tap0: p => tap(p, 0), tap1: p => tap(p, 1) }, buttons: [['tap0', 'Hold the white card'], ['tap1', 'Hold the blue fob']],
      live: p => p._tap ? `Card ${p._tap.uid.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')} is over the reader` : 'No card over the reader',
    },
    uno: {
      name: 'Arduino Uno', group: 'Boards', pins: unoPins, props: {}, one: true, mcu: true, noboard: true,
      info: 'The classic Arduino Uno R3: 5V pins, 20 mA per pin (40 mA at most), A0 to A5 read 0 to 1023, PWM on pins 3, 5, 6, 9, 10 and 11, I2C on A4 (SDA) and A5 (SCL). The lab runs one board at a time, so remove the ESP32 first.',
      els(p, n, push, { phase, mcu }) {
        const g = n('GND'); push('V', n('5V'), g, { ...V(5, .2), k: '5V' }); push('V', n('3V3'), g, { ...V(3.3, 1), k: '3V3' }); push('V', n('VIN'), g, { ...V(4.6, .4), k: 'VIN' });
        for (const q of unoPins) if (q.gpio !== undefined) { const [c, v] = mcu ? mcu.drive(q.gpio, phase) : [0, 0]; push('V', n(q.n), g, { v, g: c, k: 'g' + q.gpio }); }
      },
      check(p, s) {
        for (const k of ['5V', '3V3', 'VIN']) { const i = -s.cur(p, k); if (i > .6) { s.onFault('trip', `Short circuit: ${k} is connected straight to GND. The USB fuse cut the power`, p); return false; } }
        const m = s.mcu; if (!m) return false;
        for (const q of unoPins) {
          if (q.gpio === undefined || m.dead.has(q.gpio)) continue;
          const i = Math.abs(s.cur(p, 'g' + q.gpio)), v = s.drop(p, q.n, 'GND');
          if (i > .06) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${(i * 1000).toFixed(0)} mA through one pin. Add a resistor`, p); return true; }
          if (v > 5.6 || v < -.6) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${v.toFixed(1)}V on a 5V pin`, p); return true; }
          if (i > .03) s.onFault('warn', `Pin ${q.n} gives ${(i * 1000).toFixed(0)} mA. Keep it under 20 mA`, p);
        }
        return false;
      },
    },
    inductor: {
      name: 'Inductor', group: 'Basics', cap: true, pins: [{ n: '1', x: 0, y: 0 }, { n: '2', x: 4, y: 0 }], props: { l: 1e-3 }, edit: [valEdit('l', 'Inductance', 'H', 1, 1e-3, 1e-7, 10, [1e-5, 4.7e-5, 1e-4, 2.2e-4, 4.7e-4, 1e-3, 2.2e-3, 4.7e-3, 1e-2])],
      info: 'A coil that resists changes in current: the current through it can only rise or fall gradually. Used in buck and boost converters and filters. Its wire adds a small resistance.',
      els(p, n, push) { push('L', n('1'), n('2'), { l: p.props.l, r: Math.min(.05 + p.props.l * 600, 100), k: 'i' }); },
      check(p, s) { const i = Math.abs(s.cur(p, 'i')); if (i > 2.5 && !p.dead) return fail(p, s, `The inductor overheated: ${i.toFixed(1)} A. Its wire is rated for about 2 A`); return false; },
      live: (p, s) => `${henry(p.props.l)}, ${(s.cur(p, 'i') * 1000).toFixed(1)} mA average, ${s.drop(p, '1', '2').toFixed(3)} V average`,
    },
    pmos: {
      name: 'P-MOSFET IRF4905', group: 'Basics', cap: true, pins: row(['G', 'D', 'S']), props: {}, info: 'P-channel power MOSFET for switching the plus side. S goes to plus. It turns on when G is pulled 4 to 10 V below S, and turns off when G is at the S voltage. Add a 10 kΩ resistor from G to S to keep it off. Gate limit ±20 V.',
      els(p, n, push) { push('C', n('G'), n('S'), { c: 3.4e-9, k: 'g' }); push('R', n('G'), n('S'), { g: 1e-8, k: 'gl' }); push('S', n('S'), n('D'), { g: 50, ctl: [[n('S'), n('G'), 3]], k: 'i' }); push('D', n('D'), n('S'), { vf: .8, rs: .05, k: 'body' }); },
      check(p, s) { if (p.dead) return false; const v = s.drop(p, 'G', 'S'); if (Math.abs(v) > 20) return fail(p, s, `The MOSFET gate broke down: ${v.toFixed(0)} V between G and S. The limit is 20 V`); if (s.cur(p, 'i') > 40) return fail(p, s, 'The MOSFET burnt out: more than 40 A'); return false; },
      live: (p, s) => `${s.cur(p, 'i') > .001 ? 'Switching' : 'Off'}, gate ${s.drop(p, 'G', 'S').toFixed(2)} V average, S to D ${(Math.max(0, s.cur(p, 'i')) * 1000).toFixed(1)} mA average`,
    },
    fgen: {
      shape: q => wave({ ...q, on: true }), panel: 'gen',
      name: 'Function generator', group: 'Tools', ref: 'COM', gen: true, pins: [{ n: 'OUT', x: 0, y: 0 }, { n: 'COM', x: 3, y: 0 }], props: { wave: 'square', freq: 1000, vpp: 5, offset: 2.5, duty: 50, on: true },
      edit: [{ k: 'wave', label: 'Wave', opts: Object.keys(WAVES), show: v => WAVES[v], rebuild: true }, { k: 'freq', label: 'Frequency (Hz)', input: true, min: .1, max: 1e6, rebuild: true }, { k: 'vpp', label: 'Amplitude (V peak to peak)', input: true, min: 0, max: 20 }, { k: 'offset', label: 'Offset (V)', input: true, min: -10, max: 10 }, num('duty', 'Duty cycle (square)', 1, 99, 1, '%'), { k: 'on', label: 'Output on', bool: true }],
      info: 'Makes a square, sine, triangle or sawtooth voltage between OUT and COM, with a 50 Ω output. A square wave goes from offset − Vpp/2 to offset + Vpp/2. Click it to open its front panel. Fast waves run in slow motion so you can follow them on the oscilloscope.',
      els(p, n, push, { t }) { const w = wave(p.props); push('V', n('OUT'), n('COM'), { v: w(t), wave: w, g: 1 / 50, k: 'i' }); },
      live: (p, s) => `${WAVES[p.props.wave]}, ${p.props.freq >= 1000 ? p.props.freq / 1000 + ' kHz' : p.props.freq + ' Hz'}, ${p.props.offset - p.props.vpp / 2} V to ${p.props.offset + p.props.vpp / 2} V`,
    },
    scope: {
      panel: 'scope',
      name: 'Oscilloscope', group: 'Tools', ref: 'GND', pins: [{ n: 'CH1', x: 0, y: 0 }, { n: 'CH2', x: 4, y: 0 }, { n: 'GND', x: 8, y: 0 }], props: { tdiv: 1e-3, v1: 1, v2: 1, p1: 0, p2: 0, ac1: false, ac2: false, trig: 1, src: 'CH1', edge: 'rise', cur: '', idiv: .05, pi: 0, on1: true, on2: true, hp: 0, mode: 'auto' },
      info: 'A two-channel oscilloscope. Click it to open its front panel. Wire CH1 and CH2 to the points you want to see and GND to ground, or press Connect probe. Auto set finds a good scale. It can also show the current through a part.',
      els(p, n, push) { push('R', n('CH1'), n('GND'), { g: 1e-6, k: 'c1' }); push('R', n('CH2'), n('GND'), { g: 1e-6, k: 'c2' }); },
    },
    ceramic: { name: 'Ceramic capacitor', group: 'Basics', cap: true, pins: row(['1', '2'], 2), props: { u: .1 }, edit: [valEdit('u', 'Capacitance', 'F', 1e-6, 1e-9, 1e-6, 1e6, [.001, .01, .1, .47])], info: 'A small capacitor with no + or − side. 100 nF (marked 104) is used next to chips to smooth their power.', els(p, n, push) { push('C', n('1'), n('2'), { c: p.props.u * 1e-6, k: 'i' }); }, read: 'i' },
    zener: { name: 'Zener diode', group: 'Basics', pins: [{ n: 'A', x: 0, y: 0 }, { n: 'K', x: 4, y: 0 }], props: { vz: 5.1 }, edit: [{ k: 'vz', label: 'Zener voltage', opts: [3.3, 4.7, 5.1, 9.1, 12], show: v => v + ' V' }], info: 'Used backwards (K to plus) with a resistor, it holds the voltage at its zener value. Forwards it works like a normal diode.', els(p, n, push) { push('D', n('A'), n('K'), { vf: .7, rs: .5, k: 'f', open: p.dead }); push('D', n('K'), n('A'), { vf: p.props.vz, rs: 2, k: 'z', open: p.dead }); }, check(p, s) { const w = Math.abs(s.cur(p, 'z')) * p.props.vz + Math.abs(s.cur(p, 'f')) * .7; return !p.dead && w > .6 ? fail(p, s, `The zener diode burnt out: ${w.toFixed(1)} W. It handles 0.5 W, so use a larger resistor`) : false; }, live: (p, s) => `${s.drop(p, 'K', 'A').toFixed(2)} V across, ${(Math.abs(s.cur(p, 'z') + s.cur(p, 'f')) * 1000).toFixed(1)} mA` },
    thermistor: { name: 'Thermistor (NTC)', group: 'Sensors', pins: row(['1', '2'], 2), props: { temp: 25 }, edit: [num('temp', 'Temperature', -20, 100, 1, '°C')], info: 'A 10 kΩ NTC thermistor: its resistance falls as it warms up (B = 3950). Use it with a 10 kΩ resistor as a divider and read it with analogRead.', els(p, n, push) { push('R', n('1'), n('2'), { ...R(ntc(p.props.temp)), k: 'i' }); }, live: p => `${(ntc(p.props.temp) / 1000).toFixed(2)} kΩ at ${p.props.temp} °C` },
    npn: {
      name: 'NPN transistor', group: 'Basics', pins: row(['E', 'B', 'C']), props: {}, info: '2N2222 / BC547 style, used as a switch. Legs E B C with the flat side facing you. Put a 1 kΩ resistor on B. Current flows from C to E while B is about 0.7 V above E.',
      els(p, n, push) { push('D', n('B'), n('E'), { vf: .68, rs: 40, k: 'be', open: p.dead }); push('S', n('C'), n('E'), { g: 1 / 1.5, vf: .08, ctl: [[n('B'), n('E'), .6]], k: 'i' }); },
      check(p, s) { if (p.dead) return false; if (s.cur(p, 'be') > .05) return fail(p, s, 'The transistor burnt out: too much current into its B leg. Put a 1 kΩ resistor in series with B'); if (s.cur(p, 'i') > .8) return fail(p, s, `The transistor burnt out: ${s.cur(p, 'i').toFixed(1)} A from C to E. It handles 0.6 A`); return false; },
      live: (p, s) => `${s.cur(p, 'i') > .001 ? 'On' : 'Off'}, C to E ${(Math.max(0, s.cur(p, 'i')) * 1000).toFixed(1)} mA, into B ${(Math.max(0, s.cur(p, 'be')) * 1000).toFixed(2)} mA`,
    },
    pnp: {
      name: 'PNP transistor', group: 'Basics', pins: row(['E', 'B', 'C']), props: {}, info: '2N2907 / BC557 style switch for the plus side. E goes to plus. It turns on when B is pulled about 0.7 V below E, through a 1 kΩ resistor.',
      els(p, n, push) { push('D', n('E'), n('B'), { vf: .68, rs: 40, k: 'be', open: p.dead }); push('S', n('E'), n('C'), { g: 1 / 1.5, vf: .08, ctl: [[n('E'), n('B'), .6]], k: 'i' }); },
      check(p, s) { if (p.dead) return false; if (s.cur(p, 'be') > .05) return fail(p, s, 'The transistor burnt out: too much current from its B leg. Put a 1 kΩ resistor in series with B'); if (s.cur(p, 'i') > .8) return fail(p, s, 'The transistor burnt out: more than 0.6 A from E to C'); return false; },
      live: (p, s) => `${s.cur(p, 'i') > .001 ? 'On' : 'Off'}, E to C ${(Math.max(0, s.cur(p, 'i')) * 1000).toFixed(1)} mA`,
    },
    mosfet: {
      name: 'N-MOSFET', group: 'Basics', pins: row(['G', 'D', 'S']), props: {}, info: 'IRLZ44N logic-level MOSFET for big loads such as motors and LED strips. Legs G D S. It switches D to S on when G is more than about 2 V above S. Add a 10 kΩ resistor from G to S so it stays off when the pin floats.',
      els(p, n, push) { push('R', n('G'), n('S'), { g: 1e-8, k: 'g' }); push('S', n('D'), n('S'), { g: 40, ctl: [[n('G'), n('S'), 2]], k: 'i' }); push('D', n('S'), n('D'), { vf: .8, rs: .2, k: 'body' }); },
      check(p, s) { if (p.dead) return false; const v = s.drop(p, 'G', 'S'); if (Math.abs(v) > 20) return fail(p, s, `The MOSFET is damaged: ${v.toFixed(0)} V on its gate. The limit is 20 V`); if (s.cur(p, 'i') > 40) return fail(p, s, 'The MOSFET burnt out: more than 40 A'); return false; },
      live: (p, s) => `${s.cur(p, 'i') > .001 ? 'On' : 'Off'}, gate ${s.drop(p, 'G', 'S').toFixed(2)} V, D to S ${(Math.max(0, s.cur(p, 'i')) * 1000).toFixed(0)} mA`,
    },
    dip: {
      name: 'DIP switch (4)', group: 'Switches', pins: [...[1, 2, 3, 4].map((k, i) => ({ n: String(k), x: i, y: 3, g: 's' + k + 'a' })), ...[1, 2, 3, 4].map((k, i) => ({ n: k + 'b', x: i, y: 0, g: 's' + k + 'b' }))], props: { s1: false, s2: false, s3: false, s4: false },
      edit: [1, 2, 3, 4].map(k => ({ k: 's' + k, label: `Switch ${k} on`, bool: true })), info: 'Four small switches. Place it across the middle gap. Click a lever to flip it. When switch 1 is on, pin 1 connects to the pin opposite it.',
      els(p, n, push) { for (const k of [1, 2, 3, 4]) push('R', n(String(k)), n(k + 'b'), { ...R(p.props['s' + k] ? .05 : 0), k: 's' + k }); },
    },
    tilt: { name: 'Tilt switch', group: 'Switches', pins: row(['1', '2'], 2), props: { tilt: false }, edit: [{ k: 'tilt', label: 'Tilted over', bool: true }], info: 'A metal ball inside closes the switch while it stands upright. Tilt it and the switch opens.', els(p, n, push) { push('R', n('1'), n('2'), { ...R(p.props.tilt ? 0 : .2), k: 'i' }); } },
    joystick: {
      name: 'Joystick', group: 'Switches', pins: row(['GND', 'VCC', 'VRX', 'VRY', 'SW']), props: { x: 50, y: 50, press: false }, edit: [num('x', 'X (left to right)', 0, 100, 1, '%'), num('y', 'Y (down to up)', 0, 100, 1, '%'), { k: 'press', label: 'Press the stick', bool: true }],
      info: 'Two 10 kΩ knobs and a button. VRX and VRY give about half of VCC at rest. SW connects to GND when you press the stick, so use INPUT_PULLUP. Drag the stick to move it.',
      els(p, n, push) { for (const [k, v] of [['VRX', p.props.x], ['VRY', p.props.y]]) { const x = v / 100; push('R', n(k), n('GND'), { ...R(20 + 9960 * x), k: k + 'a' }); push('R', n('VCC'), n(k), { ...R(20 + 9960 * (1 - x)), k: k + 'b' }); } push('R', n('SW'), n('GND'), { ...R(p.props.press || p._down ? .05 : 0), k: 'sw' }); },
    },
    encoder: {
      name: 'Rotary encoder', group: 'Switches', pins: row(['GND', 'VCC', 'SW', 'DT', 'CLK']), props: {}, info: 'KY-040 knob that clicks round without end. Each click sends pulses on CLK and DT, and their order tells the direction. SW connects to GND when pressed. Drag the knob, or use the buttons below.',
      els(p, n, push) { const [a, b] = p._ph || [0, 0]; push('R', n('VCC'), n('CLK'), { ...R(1e4), k: 'pa' }); push('R', n('VCC'), n('DT'), { ...R(1e4), k: 'pb' }); push('R', n('CLK'), n('GND'), { ...R(a ? .05 : 0), k: 'a' }); push('R', n('DT'), n('GND'), { ...R(b ? .05 : 0), k: 'b' }); push('R', n('SW'), n('GND'), { ...R(p._down ? .05 : 0), k: 'sw' }); },
      check(p) { if (!p._q?.length) return false; p._ph = p._q.shift(); return true; },
      act: { left: p => turn(p, -1), right: p => turn(p, 1) }, buttons: [['left', 'Turn left'], ['right', 'Turn right']],
    },
    keypad: {
      name: 'Keypad 4x4', group: 'Switches', pins: row(['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4']), props: {}, info: 'A membrane keypad with 4 rows and 4 columns. A pressed key connects its row wire to its column wire. Click a key to press it. Library: Keypad.',
      els(p, n, push) { if (p._key != null) push('R', n('R' + (1 + (p._key >> 2))), n('C' + (1 + (p._key & 3))), { g: 1 / 80, k: 'k' }); },
      live: p => p._key != null ? `Key ${KEYS[p._key]} is pressed` : 'No key pressed',
    },
    irsensor: {
      name: 'IR obstacle sensor', group: 'Sensors', pins: row(['OUT', 'GND', 'VCC']), props: { near: false }, edit: [{ k: 'near', label: 'Something in front', bool: true }], info: 'FC-51 module. OUT goes LOW when something is 2 to 30 cm in front of it. OUT gives the VCC voltage, so power it from 3.3V when OUT goes to an ESP32 pin.',
      els(p, n, push) { module(p, n, push, 330); push('R', n('OUT'), p.props.near && !p.dead ? n('GND') : n('VCC'), { ...R(p.props.near ? 100 : 1e4), k: 'o' }); }, check: overV(6),
    },
    soil: {
      name: 'Soil moisture sensor', group: 'Sensors', pw: ['VCC', 'GND', 3], pins: row(['GND', 'VCC', 'AOUT']), props: { wet: 40 }, edit: [num('wet', 'Moisture', 0, 100, 1, '%')], info: 'Capacitive soil sensor. AOUT gives about 2.9 V in dry soil and about 1.2 V in wet soil. Read it with analogRead.',
      els(p, n, push, { sim }) { module(p, n, push, 680); const ok = p._pw && !p.dead; push('V', n('AOUT'), n('GND'), { v: ok ? 2.9 - 1.7 * p.props.wet / 100 : 0, g: 1e-3, k: 'o' }); }, check: overV(6),
    },
    gas: {
      name: 'Gas sensor MQ-2', group: 'Sensors', pw: ['VCC', 'GND', 4], pins: row(['VCC', 'GND', 'DO', 'AO']), props: { gas: 10 }, edit: [num('gas', 'Smoke or gas', 0, 100, 1, '%')], info: 'Detects smoke and flammable gas. It needs 5V and warms up with about 150 mA. AO rises with more gas, up to nearly 5 V, so divide it with two resistors before an ESP32 pin. DO goes LOW above its threshold (here 50%), and is pulled up to VCC otherwise, so it needs a divider too.',
      els(p, n, push, { sim }) { module(p, n, push, 33); const vcc = p._pw || 0, on = vcc > 4 && !p.dead; push('V', n('AO'), n('GND'), { v: on ? vcc * (.08 + .82 * p.props.gas / 100) : 0, g: 1e-3, k: 'o' }); push('R', n('DO'), on && p.props.gas > 50 ? n('GND') : n('VCC'), { ...R(on && p.props.gas > 50 ? 100 : 1e4), k: 'd' }); }, check: overV(6),
    },
    buzzer2: { name: 'Active buzzer', group: 'Sound', pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: {}, info: 'Beeps by itself when it gets power: digitalWrite(pin, HIGH) is enough. The longer leg is +.', els(p, n, push) { push('D', n('+'), n('-'), { vf: .6, rs: 110, k: 'i', open: p.dead }); }, read: 'i' },
    motor: {
      name: 'DC motor', group: 'Motors', pins: row(['+', '-'], 3), props: {}, info: 'A small hobby motor (3 to 6 V, up to 250 mA). A GPIO pin cannot power it: switch it with a transistor, a MOSFET or a motor driver, and add a diode across it.',
      els(p, n, push) { push('R', n('+'), n('-'), { ...R(p._stall ? 4 : 18), k: 'i' }); },
      check(p, s) { const i = Math.abs(s.cur(p, 'i')); if (i > 1.5 && !p.dead) return fail(p, s, 'The motor burnt out: more than 1.5 A'); return false; },
      live: (p, s) => `${s.drop(p, '+', '-').toFixed(2)} V, ${(Math.abs(s.cur(p, 'i')) * 1000).toFixed(0)} mA, about ${Math.round(Math.abs(p._rpm || 0))} rpm`,
    },
    l298n: {
      name: 'L298N motor driver', group: 'Motors', pw: ['12V', 'GND', 7], pins: [{ n: 'OUT1', x: -2, y: 3 }, { n: 'OUT2', x: -2, y: 5 }, { n: 'OUT3', x: 17, y: 3 }, { n: 'OUT4', x: 17, y: 5 }, { n: '12V', x: 1, y: 15 }, { n: 'GND', x: 3, y: 15 }, { n: '5V', x: 5, y: 15 }, ...['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].map((k, i) => ({ n: k, x: 8 + i, y: 15 }))],
      props: { jumper: true }, edit: [{ k: 'jumper', label: 'ENA and ENB jumpers on (always enabled)', bool: true }],
      info: 'Drives two DC motors forwards and backwards. Motor power (6 to 12 V) goes to 12V and GND, and the ESP32 GND must join that GND too. IN1 HIGH and IN2 LOW turns motor A one way. With the jumpers off, PWM on ENA sets its speed. It loses about 2 V.',
      els(p, n, push, { sim }) {
        const g = n('GND'); push('R', n('12V'), g, { ...R(1500), k: 'q' });
        if (p._pw) push('V', n('5V'), g, { v: 5, g: 2, k: 'reg' });
        for (const k of ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB']) push('R', n(k), g, { ...R(47e3), k: 'r' + k });
        for (const [o, i, e] of [['OUT1', 'IN1', 'ENA'], ['OUT2', 'IN2', 'ENA'], ['OUT3', 'IN3', 'ENB'], ['OUT4', 'IN4', 'ENB']]) {
          const en = p.props.jumper || p.dead ? [] : [[n(e), g, 1.5]], off = p.dead ? [[g, g, 1]] : [];
          push('S', n('12V'), n(o), { g: 1 / .8, vf: 1, ctl: [[n(i), g, 1.5], ...en, ...off], k: o + 'h' }); push('S', n(o), g, { g: 1 / .8, vf: 1, ctl: [[n(i), g, 1.5, 1], ...en, ...off], k: o + 'l' });
        }
      },
      check(p, s) { if (p.dead) return false; const v = s.drop(p, '12V', 'GND'); if (v > 36) return fail(p, s, `The L298N is damaged: ${v.toFixed(0)} V. Its limit is 35 V`); const i = ['OUT1', 'OUT2', 'OUT3', 'OUT4'].reduce((a, o) => a + Math.abs(s.cur(p, o + 'h')), 0); if (i > 4) return fail(p, s, 'The L298N overheated: more than 2 A per motor'); return false; },
      live: (p, s) => `Motor power ${s.drop(p, '12V', 'GND').toFixed(1)} V. Motor A ${dirOf(s, p, 'OUT1', 'OUT2')}, motor B ${dirOf(s, p, 'OUT3', 'OUT4')}`,
    },
    stepper: {
      name: 'Stepper motor + ULN2003', group: 'Motors', pins: [...['IN1', 'IN2', 'IN3', 'IN4'].map((k, i) => ({ n: k, x: i, y: 0 })), { n: 'GND', x: 5, y: 0 }, { n: 'VCC', x: 6, y: 0 }], props: {},
      info: '28BYJ-48 geared stepper with its ULN2003 driver board. It needs 5V on VCC. 2048 steps make one turn. Library: Stepper, with the pins in the order IN1, IN3, IN2, IN4.',
      els(p, n, push) { const g = n('GND'); for (const k of ['IN1', 'IN2', 'IN3', 'IN4']) { push('R', n(k), g, { ...R(2700), k: 'r' + k }); push('S', n('VCC'), g, { g: 1 / 50, ctl: [[n(k), g, 1.5], [n('VCC'), g, 3]], k: 'c' + k }); } },
      check: overV(13), live: p => `Shaft at ${(((p._steps || 0) / 4096 * 360) % 360 + 360) % 360 | 0}°, ${((p._steps || 0) / 4096).toFixed(2)} turns`,
    },
    a4988: {
      name: 'Stepper motor + A4988', group: 'Motors', pins: row(['VMOT', 'GND', 'VDD', 'GND2', 'STEP', 'DIR', 'EN']).map(q => ({ ...q, g: /^GND/.test(q.n) ? 'gnd' : undefined })), props: {},
      info: 'NEMA 17 stepper with an A4988 driver: 200 steps make one turn. Motor power (8 to 35 V) goes to VMOT, logic power (3.3 or 5 V) to VDD. Each LOW to HIGH pulse on STEP moves one step, DIR sets the direction, and EN is LOW (or not connected) to run.',
      els(p, n, push) { const g = n('GND'); push('R', n('VDD'), g, { ...R(1200), k: 'l' }); push('R', n('VMOT'), g, { ...R(p._en === false ? 5000 : 26), k: 'm' }); for (const k of ['STEP', 'DIR', 'EN']) push('R', n(k), g, { ...R(1e5), k: 'r' + k }); },
      check(p, s) { if (p.dead) return false; if (s.drop(p, 'VMOT', 'GND') > 36) return fail(p, s, 'The A4988 is damaged: VMOT is above 35 V'); if (s.drop(p, 'VDD', 'GND') > 5.6) return fail(p, s, 'The A4988 is damaged: VDD is above 5.5 V'); return false; },
      live: p => `Shaft at ${(((p._steps || 0) / 200 * 360) % 360 + 360) % 360 | 0}°, ${((p._steps || 0) / 200).toFixed(2)} turns`,
    },
    relay: {
      name: 'Relay module', group: 'Motors', pins: [...row(['VCC', 'GND', 'IN']), { n: 'NO', x: -1, y: 13 }, { n: 'COM', x: 1, y: 13 }, { n: 'NC', x: 3, y: 13 }], props: {},
      info: 'A switch worked by a magnet coil, for lamps, pumps and other loads with their own power. VCC needs 5V. When IN is HIGH, the coil clicks on and COM connects to NO. When IN is LOW, COM connects to NC.',
      els(p, n, push) { const g = n('GND'), on = p.dead ? [[g, g, 1]] : [], c = [[n('IN'), g, 1.5], [n('VCC'), g, 3.5], ...on]; push('R', n('IN'), g, { ...R(2200), k: 'in' }); push('R', n('VCC'), g, { ...R(2e3), k: 'led' }); push('S', n('VCC'), g, { g: 1 / 70, ctl: c, k: 'coil' }); push('S', n('COM'), n('NO'), { g: 20, ctl: c, k: 'no' }); push('S', n('COM'), n('NC'), { g: 20, any: true, ctl: c.map(q => [...q.slice(0, 3), 1]), k: 'nc' }); },
      check(p, s) { if (p.dead) return false; if (s.drop(p, 'VCC', 'GND') > 7) return fail(p, s, 'The relay coil burnt out: VCC is above 6 V'); if (Math.abs(s.cur(p, 'no')) + Math.abs(s.cur(p, 'nc')) > 10) return fail(p, s, 'The relay contacts welded: more than 10 A'); return false; },
      live: p => p._scoil ? 'Coil on: COM connects to NO' : 'Coil off: COM connects to NC',
    },
    seg7: {
      name: '7-segment display', group: 'Lights', pins: [...['g', 'f', 'COM', 'a', 'b'].map((k, i) => ({ n: k, x: i, y: 0, g: k === 'COM' ? 'com' : undefined })), ...['e', 'd', 'COM2', 'c', 'dp'].map((k, i) => ({ n: k, x: i, y: 6, g: k === 'COM2' ? 'com' : undefined }))],
      props: { kind: 'cathode', color: 'red' }, edit: [{ k: 'kind', label: 'Type', opts: ['cathode', 'anode'], show: v => v === 'cathode' ? 'Common cathode (COM to GND)' : 'Common anode (COM to plus)' }, { k: 'color', label: 'Colour', opts: ['red', 'green', 'blue', 'white'] }],
      info: 'Eight LEDs (a to g and the dot) in one digit, with a shared COM leg. Each segment needs its own 220 Ω resistor. Place it across the middle gap of the breadboard.',
      els(p, n, push) { for (const k of SEGS) { const [a, b] = p.props.kind === 'anode' ? [n('COM'), n(k)] : [n(k), n('COM')]; push('D', a, b, { vf: VF[p.props.color], rs: 15, k, open: p.dead }); } },
      check(p, s) { return !p.dead && SEGS.some(k => s.cur(p, k) > .05) ? fail(p, s, 'A segment of the display burnt out. Give each segment a 220 Ω resistor') : false; },
    },
    tm1637: { name: '4-digit display TM1637', group: 'Lights', pins: row(['CLK', 'DIO', 'VCC', 'GND']), props: {}, info: 'Four digits and a colon, run by two wires. It works on 3.3V or 5V. Library: TM1637Display.', els(p, n, push) { const b = (p._seg || []).reduce((a, v) => a + popcount(v), 0); module(p, n, push, 5 / (.004 + b * .0012 * ((p._br ?? 7) + 1) / 8)); }, check: overV(6) },
    lcd4: { name: 'LCD 20x4', group: 'Lights', pins: row(['GND', 'VCC', 'SDA', 'SCL'], 0, 1), props: {}, info: 'Four lines of 20 letters, I2C address 0x27. VCC needs 5V. Library: LiquidCrystal_I2C, created as lcd(0x27, 20, 4).', els(p, n, push) { module(p, n, push, 160); }, check: overV(6) },
    multimeter: {
      name: 'Multimeter', group: 'Tools', pins: [{ n: 'COM', x: 0, y: 0 }, { n: 'V', x: 3, y: 0 }], props: { mode: 'V' }, edit: [{ k: 'mode', label: 'Measure', opts: ['V', 'mA', 'Ω'], show: v => ({ V: 'Voltage (V)', mA: 'Current (mA), in series', 'Ω': 'Resistance (Ω), power off' })[v] }],
      info: 'Connect COM and the red V socket with two wires. For voltage, touch two points. For current, break the circuit and put the meter in the gap. For resistance, measure a part with no power on it.',
      els(p, n, push) { const a = n('V'), b = n('COM'), m = p.props.mode; if (m === 'V') push('R', a, b, { g: 1e-7, k: 'i' }); else if (m === 'mA') push('R', a, b, { g: 10, k: 'i' }); else push('V', a, b, { v: .5, g: 1e-3, k: 'i' }); },
      check(p, s) { if (p.props.mode === 'mA' && Math.abs(s.cur(p, 'i')) > 10 && !p.dead) return fail(p, s, 'The multimeter fuse blew: more than 10 A. In current mode it must be in series, never across a battery'); return false; },
      live: (p, s) => meter(p, s),
    },
    psu: {
      name: 'Bench power supply', group: 'Power', ref: '-', pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: { v: 5, lim: 1 }, edit: [num('v', 'Voltage', 0, 24, .1, 'V'), num('lim', 'Current limit', .1, 3, .1, 'A')],
      info: 'An adjustable power supply with a current limit, like on a lab bench. If the circuit tries to draw more than the limit, the voltage drops to hold the current there.',
      els(p, n, push) { const cc = p._cc; push('V', n('+'), n('-'), cc ? { v: cc.v, g: cc.g, k: 'i' } : { ...V(p.props.v, .02), k: 'i' }); },
      check(p, s) {
        const i = -s.cur(p, 'i'), lim = p.props.lim, v = s.drop(p, '+', '-'), rl = Math.max(1e-3, v / Math.max(1e-6, i));
        if (!p._cc) { if (i <= lim * 1.01) return false; s.onFault('warn', `The power supply reached its ${lim} A limit, so it lowered the voltage`, p); }
        else if (lim * rl >= p.props.v) { p._cc = null; return true; }
        else if (Math.abs(rl - p._cc.rl) / p._cc.rl < .02) return false;
        p._cc = { rl, v: lim * (rl + 200), g: 1 / 200 }; return true;
      },
      live: (p, s) => `${s.drop(p, '+', '-').toFixed(2)} V, ${(-s.cur(p, 'i')).toFixed(3)} A${p._cc ? ' (current limit)' : ''}`,
    },
    // ---- solar power and the fish feeder ----------------------------------
    mega: {
      name: 'Arduino Mega 2560', group: 'Boards', pins: megaPins, props: { usb: true }, edit: [{ k: 'usb', label: 'USB cable plugged in', bool: true }], one: true, mcu: true, noboard: true, pw: ['5V', 'GND', 4.3], on: p => p.props.usb || p._pw > 0,
      info: 'A big Arduino with 54 digital pins and 16 analog pins, all 5V. PWM on pins 2 to 13 and 44 to 46. I2C on 20 (SDA) and 21 (SCL). It has extra serial ports: Serial1 on 19 (RX) and 18 (TX), Serial2 on 17 and 16, Serial3 on 15 and 14. Without the USB cable it needs 5V on its 5V pin or 7 to 12V on VIN. The lab runs one board at a time.',
      els(p, n, push, { phase, mcu }) {
        const g = n('GND'), up = p.props.usb || p._pw > 0;
        if (p.props.usb) push('V', n('5V'), g, { ...V(5, .2), k: '5V' }); else { if (p._reg) push('V', n('5V'), g, { ...V(5, .3), k: '5V' }); push('R', n('5V'), g, { ...R(70), k: 'use' }); }
        push('R', n('VIN'), g, { ...R(p._reg ? 150 : 2e4), k: 'VIN' }); if (up) push('V', n('3V3'), g, { ...V(3.3, 1), k: '3V3' });
        if (mcu && up) for (const q of megaPins) if (q.gpio !== undefined) { const [c, v] = mcu.drive(q.gpio, phase); if (c) push('V', n(q.n), g, { v, g: c, k: 'g' + q.gpio }); }
      },
      check(p, s) {
        const vin = s.drop(p, 'VIN', 'GND'), reg = !p.props.usb && vin > 6.8; if (reg !== !!p._reg) { p._reg = reg; return true; }
        if (vin > 20 && !p.dead) return fail(p, s, `The Mega is damaged: ${vin.toFixed(0)}V on VIN. Use 7 to 12V`);
        const v5 = s.drop(p, '5V', 'GND'); if (v5 > 6 && !p.dead) return fail(p, s, `The Mega is damaged: ${v5.toFixed(1)}V on its 5V pin`);
        for (const k of ['5V', '3V3']) if (-s.cur(p, k) > .6) { s.onFault('trip', `Short circuit: ${k} is connected straight to GND. The USB fuse cut the power`, p); return false; }
        if (!p.props.usb && !p._pw && s.t > 5e5) s.onFault('warn', 'The Arduino Mega has no power. Connect 5V to its 5V pin, or plug in the USB cable', p);
        const m = s.mcu; if (!m) return false;
        for (const q of megaPins) {
          if (q.gpio === undefined || m.dead.has(q.gpio)) continue;
          const i = Math.abs(s.cur(p, 'g' + q.gpio)), v = s.drop(p, q.n, 'GND');
          if (i > .06) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${(i * 1000).toFixed(0)} mA through one pin. Add a resistor`, p); return true; }
          if (v > 5.8 || v < -.6) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${v.toFixed(1)}V on a 5V pin`, p); return true; }
          if (i > .03) s.onFault('warn', `Pin ${q.n} gives ${(i * 1000).toFixed(0)} mA. Keep it under 20 mA`, p);
        }
        return false;
      },
      live: (p, s) => !s?.V ? '' : p.props.usb ? 'Powered by USB' : p._pw ? `Running on ${s.drop(p, '5V', 'GND').toFixed(2)} V` : 'No power',
    },
    nodemcu: {
      name: 'NodeMCU ESP8266 (Telegram)', group: 'Boards', pins: nodePins, pw: ['VIN', 'GND', 4], uart: { rx: 'RX', pw: 'VIN', name: 'NodeMCU' }, props: { baud: 9600 }, edit: [{ k: 'baud', label: 'Serial speed (baud)', opts: [9600, 19200, 38400, 115200] }],
      info: 'A Wi-Fi board with a ready-made program inside, so you do not write code for it. It passes messages between your Arduino and the Telegram chat in the Phone tab. Each line your Arduino prints to it becomes one chat message, and each message you send arrives as one line. Wire VIN to 5V, GND, its TX to an Arduino RX pin, and its RX to an Arduino TX pin through a divider (1 kΩ and 2 kΩ), because RX accepts only 3.3V.',
      els(p, n, push) { const g = n('GND'); push('R', n('VIN'), g, { ...R(60), k: 'i' }); push('R', n('RX'), g, { ...R(2e5), k: 'rx' }); if (p._pw && !p.dead) { push('V', n('3V3'), g, { ...V(3.3, .3), k: '3V3' }); push('V', n('TX'), g, { ...V(3.3, 50), k: 'tx' }); } },
      check(p, s) {
        if (p.dead) return false; const v = s.drop(p, 'VIN', 'GND'); if (v > 10) return fail(p, s, `The NodeMCU is damaged: ${v.toFixed(0)}V on VIN. Use 5V`);
        if (s.drop(p, 'RX', 'GND') > 3.9) s.onFault('warn', 'The NodeMCU RX pin gets 5V, but it is made for 3.3V. Put 1 kΩ in series and 2 kΩ from RX to GND', p);
        if (!p._pw) { p._t0 = null; p._online = false; return false; }
        p._t0 ??= s.t; const on = s.t - p._t0 > 2.5e6; if (on && !p._online) { p._online = true; }
        if (on && p._out?.length) for (const m of p._out.splice(0)) { p._blink = s.t; Lab.phone?.tgIn?.(m); }
        return false;
      },
      live: (p, s) => !s?.V ? '' : !p._pw ? 'No power' : p._online ? 'Online: Telegram is ready' : 'Joining the Wi-Fi…',
    },
    solar: {
      name: 'Solar panel 20 W', group: 'Power', ref: '-', noboard: true, pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: { sun: 80 }, edit: [num('sun', 'Sunlight', 0, 100, 1, '%')],
      info: 'A 12V class solar panel: about 21V with nothing connected and up to 1.2A in full sun. Its voltage moves a lot, so connect it to a solar charge controller, never straight to a battery or an Arduino.',
      els(p, n, push) { const i = 1.2 * p.props.sun / 100; push('V', n('+'), n('-'), { v: i * 1e4, g: 1e-4, k: 'i' }); push('D', n('+'), n('-'), { vf: 20.2, rs: 1, k: 'cl' }); },
      live: (p, s) => { if (!s?.V) return ''; const v = s.drop(p, '+', '-'), i = Math.max(0, -s.cur(p, 'i') - Math.max(0, s.cur(p, 'cl'))); return `${v.toFixed(1)} V, ${i.toFixed(2)} A, ${(v * i).toFixed(1)} W`; },
    },
    charger: {
      name: 'Solar charge controller', group: 'Power', noboard: true, pins: ['PV+', 'PV-', 'BAT+', 'BAT-', 'LOAD+', 'LOAD-'].map((n, i) => ({ n, x: i * 2.5, y: 0, g: n.endsWith('-') ? 'neg' : undefined })), props: { load: true }, edit: [{ k: 'load', label: 'Load output on', bool: true }],
      info: 'Charges a 12V battery from a solar panel and feeds your circuit from the LOAD terminals. It stops charging when the battery is full, and cuts the load when the battery is almost empty (10%). Connect the battery first, then the panel, then the load.',
      acc: (p, s) => s.parts.find(q => ['accu', 'battery', 'psu'].includes(q.type) && s.net(q, '+') === s.net(p, 'BAT+')),
      els(p, n, push, { sim }) {
        const a = Lab.PARTS.charger.acc(p, sim), c = a?.props.charge ?? 50; p._chg = !!a && c < 100; p._load = !!a && c > 10 && p.props.load && !p.dead;
        push('R', n('BAT+'), n('BAT-'), { ...R(1200), k: 'self' }); push('R', n('PV+'), n('PV-'), { ...R(1e5), k: 'pv' });
        if (p._chg && !p.dead) push('D', n('PV+'), n('BAT+'), { vf: .3, rs: .05, k: 'chg' }); if (p._load) push('R', n('BAT+'), n('LOAD+'), { g: 40, k: 'ld' });
      },
      check(p, s) {
        if (p.dead) return false; if (s.drop(p, 'PV+', 'PV-') > 5 && !Lab.PARTS.charger.acc(p, s)) s.onFault('warn', 'The charge controller has no battery. Connect a 12V battery to BAT+ and BAT-', p);
        if (Math.abs(s.cur(p, 'ld')) > 15) return fail(p, s, 'The charge controller burnt out: more than 15 A on the load output'); return false;
      },
      live: (p, s) => s?.V ? `Battery ${s.drop(p, 'BAT+', 'BAT-').toFixed(1)} V, solar charge ${Math.max(0, s.cur(p, 'chg')).toFixed(2)} A, load ${p._load ? Math.max(0, s.cur(p, 'ld')).toFixed(2) + ' A' : 'off'}` : '',
    },
    accu: {
      name: 'Battery 12 V 7 Ah (accu)', group: 'Power', ref: '-', noboard: true, pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 8, y: 0 }], props: { charge: 75 }, edit: [num('charge', 'Charge', 0, 100, 1, '%')],
      info: 'A sealed lead-acid battery, as used in alarms and solar projects. Its voltage goes from about 11.7V when empty to 12.9V when full. It can give a lot of current, so never short it. The charge slider sets how full it is; it does not move by itself, because a real charge takes hours.',
      els(p, n, push) { push('V', n('+'), n('-'), { ...V(11.7 + 1.2 * p.props.charge / 100, .05), k: 'i' }); },
      check(p, s) { if (-s.cur(p, 'i') > 40) s.onFault('trip', 'The 12V battery is shorted. A real one would melt the wire, so the lab switched off', p); return false; },
      live: (p, s) => { if (!s?.V) return `${p.props.charge}% charged`; const i = s.cur(p, 'i'); return `${s.drop(p, '+', '-').toFixed(2)} V, ${i > .005 ? `charging with ${i.toFixed(2)} A` : `giving ${Math.max(0, -i).toFixed(2)} A`}`; },
    },
    buck: {
      name: 'Step-down LM2596', group: 'Power', noboard: true, pw: ['IN+', 'IN-', 3.5], pins: [{ n: 'IN+', x: 0, y: 0 }, { n: 'IN-', x: 0, y: 6, g: 'neg' }, { n: 'OUT+', x: 16, y: 0 }, { n: 'OUT-', x: 16, y: 6, g: 'neg' }], props: { vout: 5 }, edit: [num('vout', 'Output voltage (screw)', 1.5, 24, .1, 'V')],
      info: 'Turns a higher voltage, such as 12V, into a lower one, such as 5V, without wasting much power. On a real one you turn the small brass screw and measure the output before you connect anything. Up to 3A.',
      els(p, n, push) { const g = n('IN-'); push('R', n('IN+'), g, { g: p._gin || 1e-3, k: 'in' }); if (p._pw && !p.dead) push('V', n('OUT+'), g, { v: Math.max(0, Math.min(p.props.vout, p._pw - 1.3)), g: 30, k: 'out' }); },
      check(p, s) {
        if (p.dead) return false; const vin = s.drop(p, 'IN+', 'IN-'); if (vin < -1) return fail(p, s, 'The LM2596 is damaged: IN+ and IN- are swapped'); if (vin > 41) return fail(p, s, `The LM2596 is damaged: ${vin.toFixed(0)}V. Its limit is 40V`);
        const io = -s.cur(p, 'out'); if (io > 3.2) s.onFault('warn', `The LM2596 gives ${io.toFixed(1)} A. Its limit is 3 A`, p);
        const want = vin > 3 ? Math.max(1e-3, Math.min(5, (Math.max(0, io) * s.drop(p, 'OUT+', 'OUT-') / .88 + .06) / (vin * vin))) : 1e-3, was = p._gin || 1e-3; if (Math.abs(want - was) / was > .05) { p._gin = want; return true; } return false;
      },
      live: (p, s) => s?.V ? `In ${s.drop(p, 'IN+', 'IN-').toFixed(1)} V, out ${s.drop(p, 'OUT+', 'OUT-').toFixed(2)} V, ${Math.max(0, -s.cur(p, 'out')).toFixed(2)} A` : '',
    },
    bts7960: {
      name: 'Motor driver BTS7960', group: 'Motors', noboard: true, pins: [...['RPWM', 'LPWM', 'R_EN', 'L_EN', 'R_IS', 'L_IS', 'VCC', 'GND'].map((n, i) => ({ n, x: i, y: 0, g: n === 'GND' ? 'gnd' : undefined })), ...['B-', 'B+', 'M+', 'M-'].map((n, i) => ({ n, x: -2 + i * 3.7, y: -18, g: n === 'B-' ? 'gnd' : undefined }))], props: {},
      info: 'A strong driver for one DC motor: 6 to 27V and up to 43A. Motor power goes to B+ and B-, the motor to M+ and M-. VCC needs 5V. Set R_EN and L_EN HIGH, then use analogWrite on RPWM to turn one way or on LPWM to turn the other way. R_IS and L_IS can stay empty.',
      els(p, n, push) {
        const g = n('GND'), on = [n('VCC'), g, 3]; push('R', n('B+'), g, { ...R(5000), k: 'q' }); push('R', n('VCC'), g, { ...R(1000), k: 'l' }); for (const k of ['RPWM', 'LPWM', 'R_EN', 'L_EN']) push('R', n(k), g, { ...R(1e4), k: 'r' + k });
        if (!p.dead) for (const [o, i, e] of [['M+', 'RPWM', 'R_EN'], ['M-', 'LPWM', 'L_EN']]) { push('S', n('B+'), n(o), { g: 40, ctl: [[n(i), g, 2], [n(e), g, 2], on], k: o + 'h' }); push('S', n(o), g, { g: 40, ctl: [[n(i), g, 2, 1], [n(e), g, 2], on], k: o + 'l' }); }
      },
      check(p, s) { if (p.dead) return false; if (s.drop(p, 'B+', 'GND') > 28) return fail(p, s, 'The BTS7960 is damaged: more than 27V on B+'); if (s.drop(p, 'VCC', 'GND') > 6) return fail(p, s, 'The BTS7960 is damaged: VCC takes 5V only'); if (Math.abs(s.cur(p, 'M+h')) > 43 || Math.abs(s.cur(p, 'M-h')) > 43) return fail(p, s, 'The BTS7960 burnt out: more than 43 A'); return false; },
      live: (p, s) => s?.V ? `Motor power ${s.drop(p, 'B+', 'GND').toFixed(1)} V, motor ${dirOf(s, p, 'M+', 'M-')}` : '',
    },
    motor755: {
      name: 'DC motor 755 (12 V, 80 W)', group: 'Motors', noboard: true, pins: row(['+', '-'], 3), props: {}, info: 'A strong 12 to 24V motor for pumps, drills and spreaders. It takes several amps, so use a driver such as the BTS7960, never an Arduino pin.',
      els(p, n, push) { push('R', n('+'), n('-'), { ...R(5), k: 'i' }); },
      check(p, s) { return !p.dead && Math.abs(s.drop(p, '+', '-')) > 30 ? fail(p, s, 'The motor burnt out: more than 24V') : false; },
      live: (p, s) => s?.V ? `${s.drop(p, '+', '-').toFixed(1)} V, ${Math.abs(s.cur(p, 'i')).toFixed(2)} A, about ${Math.round(Math.abs(s.drop(p, '+', '-')) * 375)} rpm` : '',
    },
    feeder: {
      name: 'Fish feeder and pond', group: 'Motors', noboard: true, pins: [{ n: 'GND', x: 0, y: 0 }], props: { food: 80 }, edit: [num('food', 'Food in the tank', 0, 100, 1, '%')],
      info: 'The machine itself: a food tank on legs next to a fish pond. It follows the parts on your bench: a servo opens the gate under the tank, a DC motor spins the plate that throws the food, and the HC-SR04 sensor in the lid measures how far down the food is. You do not wire it. The GND pin is the metal frame, which you can leave empty.',
      check(p, s) {
        const dt = Math.max(0, Math.min(.2, (s.t - (p._tp ?? s.t)) / 1e6)); p._tp = s.t; const sv = s.parts.find(q => q.type === 'servo'), m = s.parts.find(q => q.type === 'motor755') || s.parts.find(q => q.type === 'motor'), so = s.parts.find(q => q.type === 'sonar');
        const a = sv && Lab.servoGoal(sv, s); if (a != null) p._gate = Math.max(0, Math.min(1, (a - 5) / 80)); p._spin = m && !m.dead ? s.drop(m, '+', '-') : 0;
        const kg = Math.min(p.props.food / 100 * TANK, .25 * dt * (p._gate || 0)); p._flow = kg > 0;
        if (kg > 0) { p.props.food = Math.max(0, p.props.food - kg / TANK * 100); if (Math.abs(p._spin) > 1.5) p._fed = (p._fed || 0) + kg; else { p._pile = (p._pile || 0) + kg; if (p._pile > .06) s.onFault('warn', 'Food falls out, but the motor is not spinning, so it does not reach the pond', p); } }
        if (so) so.props.dist = Math.round(50 + (100 - p.props.food) * 5) / 10; return false;
      },
      act: { fill: p => { p.props.food = 100; } }, buttons: [['fill', 'Fill the tank']],
      live: p => `${(p.props.food / 100 * TANK).toFixed(1)} kg of food left, gate ${p._gate > .05 ? 'open' : 'closed'}, fish got ${Math.round((p._fed || 0) * 1000)} g`,
    },
  };
  for (const [k, d] of Object.entries(Lab.PARTS)) { d.type = k; d.pin = Object.fromEntries(d.pins.map(q => [q.n, q])); }
}
