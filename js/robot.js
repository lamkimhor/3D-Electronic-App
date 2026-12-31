// Line follower robot kit: STM32 Blue Pill, 5-channel line sensor, TB6612FNG, N20 motors, 2S LiPo, 3.3 V regulator,
// and the robot itself on a track. The robot follows the parts on the bench, so the wiring and the sketch really drive it.
{
  const Lab = globalThis.Lab, PARTS = Lab.PARTS, T = () => globalThis.THREE;
  const row = names => names.map((n, i) => ({ n, x: i, y: 0 }));
  const num = (k, label, min, max, step, unit) => ({ k, label, min, max, step, unit });
  const fail = (p, s, m) => { p.dead = true; s.onFault('bad', m, p); return true; };
  const R = r => ({ g: 1 / r }), V = (v, r) => ({ v, g: 1 / r });
  const isGnd = n => /^GND/.test(n);

  // ---- STM32F103C8T6 "Blue Pill" ---------------------------------------------
  // GPIO numbers: port A is 0 to 15, port B is 16 to 31, port C is 32 to 47
  const num32 = n => { const m = /^P([ABC])(\d+)$/.exec(n); return m ? 'ABC'.indexOf(m[1]) * 16 + +m[2] : undefined; };
  const name32 = g => 'P' + 'ABC'[g >> 4] + (g & 15);
  const pillTop = 'GND GND2 3V3 RST PB11 PB10 PB1 PB0 PA7 PA6 PA5 PA4 PA3 PA2 PA1 PA0 PC15 PC14 PC13 VBAT'.split(' ');
  const pillBot = 'PB12 PB13 PB14 PB15 PA8 PA9 PA10 PA11 PA12 PA15 PB3 PB4 PB5 PB6 PB7 PB8 PB9 5V GND3 3V3b'.split(' ');
  const pillPins = [...pillTop.map((n, i) => ({ n, x: i, y: 0 })), ...pillBot.map((n, i) => ({ n, x: i, y: 6 }))].map(q => ({ ...q, gpio: num32(q.n), g: isGnd(q.n) ? 'gnd' : /^3V3/.test(q.n) ? '3v3' : undefined }));
  const only33 = new Set(['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1', 'PB5', 'PC13', 'PC14', 'PC15']); // the other pins accept 5 V
  Lab.BOARDS.stm32 = {
    name: 'STM32 Blue Pill', v: 3.3, bits: 10, pull: 40e3, sda: num32('PB7'), scl: num32('PB6'), spi: { SCK: num32('PA5'), MOSI: num32('PA7'), MISO: num32('PA6') }, outIn: [],
    adc: ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1'].map(num32), pwm: ['PA0', 'PA1', 'PA2', 'PA3', 'PA6', 'PA7', 'PA8', 'PA9', 'PA10', 'PA11', 'PB0', 'PB1', 'PB6', 'PB7', 'PB8', 'PB9'].map(num32), pf: 1000, pin: 'pin', wifi: false, pinName: name32,
    uart: { 1: [num32('PA10'), num32('PA9')], 2: [num32('PA3'), num32('PA2')], 3: [num32('PB11'), num32('PB10')] },
    consts: { ...Object.fromEntries(pillPins.filter(q => q.gpio !== undefined).map(q => [q.n, q.gpio])), ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['A' + i, i])), SDA: num32('PB7'), SCL: num32('PB6'), LED_BUILTIN: num32('PC13'), SS: num32('PA4'), MOSI: num32('PA7'), MISO: num32('PA6'), SCK: num32('PA5') },
  };

  // ---- the track, in millimetres; the scene shows it at 1 unit = 8 mm -----------
  const MM = 8, TW = 720, TH = 480, WHEEL = 43, BASE = 100, AHEAD = 70, TAU = .06, RPM = 500;
  const CORNERS = [[100, 400, 80], [620, 400, 80], [620, 80, 80], [440, 80, 60], [440, 240, 60], [270, 240, 60], [270, 80, 0], [100, 80, 0]];
  const PATH = (() => {
    const out = [], n = CORNERS.length;
    CORNERS.forEach(([x, y, r], i) => {
      if (!r) return out.push([x, y]);
      const a = CORNERS[(i + n - 1) % n], b = CORNERS[(i + 1) % n], u = ([p, q]) => { const d = Math.hypot(p - x, q - y); return [(p - x) / d, (q - y) / d]; }, ua = u(a), ub = u(b);
      const cx = x + (ua[0] + ub[0]) * r, cy = y + (ua[1] + ub[1]) * r, a0 = Math.atan2(-ub[1], -ub[0]); let da = Math.atan2(-ua[1], -ua[0]) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      for (let k = 0; k <= 10; k++) out.push([cx + Math.cos(a0 + da * k / 10) * r, cy + Math.sin(a0 + da * k / 10) * r]);
    });
    return out;
  })();
  const LEN = []; let total = 0; PATH.forEach((p, i) => { LEN.push(total); const q = PATH[(i + 1) % PATH.length]; total += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  // distance to the centre of the line, and how far round the track that is
  const nearest = (x, y) => {
    let best = Infinity, at = 0;
    for (let i = 0; i < PATH.length; i++) { const a = PATH[i], b = PATH[(i + 1) % PATH.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), d = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); if (d < best) { best = d; at = LEN[i] + k * Math.sqrt(l2); } }
    return [best, at / total];
  };
  const home = p => { p._x = 230; p._y = 400; p._h = 0; p._vl = p._vr = 0; p._lost = 0; p._prog = null; p._lapT = null; };
  const motorOf = (s, side) => s.parts.find(q => q.type === 'n20' && q.props.side === side);
  const arrayOf = s => s.parts.find(q => q.type === 'line5');
  const sees = (p, s) => { // which of the five sensors are over black, left to right
    if (s?.parts.some(q => q.type === 'linebot')) return p._bits || [0, 0, 0, 0, 0];
    return [0, 1, 2, 3, 4].map(i => +(Math.abs((i - 2) * p.props.gap - p.props.pos) < 10));
  };

  const add = {
    stm32: {
      name: 'STM32 Blue Pill', group: 'Boards', pins: pillPins, props: { usb: true }, edit: [{ k: 'usb', label: 'USB cable plugged in', bool: true }], one: true, mcu: true, pw: ['5V', 'GND', 4.3], on: p => p.props.usb || p._pw > 0,
      info: 'STM32F103C8T6 board at 72 MHz with 3.3V pins, 20 mA each. Use pin names such as PA8 or PB12 in the sketch (Arduino core for STM32). PWM on PA0 to PA3, PA6 to PA11, PB0, PB1 and PB6 to PB9. analogRead works on PA0 to PA7, PB0 and PB1 and gives 0 to 1023. I2C on PB7 (SDA) and PB6 (SCL). The green LED is on PC13 and lights when PC13 is LOW. PA0 to PA7, PB0, PB1, PB5 and PC13 to PC15 are damaged by 5V. Without the USB cable it needs 5V on its 5V pin. The lab runs one board at a time.',
      els(p, n, push, { phase, mcu }) {
        const g = n('GND'), up = p.props.usb || p._pw > 0;
        if (p.props.usb) push('V', n('5V'), g, { ...V(5, .2), k: '5V' }); else push('R', n('5V'), g, { ...R(100), k: 'use' });
        if (up) push('V', n('3V3'), g, { ...V(3.3, .4), k: '3V3' });
        if (mcu && up) for (const q of pillPins) if (q.gpio !== undefined) { const [c, v] = mcu.drive(q.gpio, phase); if (c) push('V', n(q.n), g, { v, g: c, k: 'g' + q.gpio }); }
      },
      check(p, s) {
        const v5 = s.drop(p, '5V', 'GND'); if (v5 > 6 && !p.dead) return fail(p, s, `The STM32 board is damaged: ${v5.toFixed(1)}V on its 5V pin`);
        if (s.drop(p, '3V3', 'GND') > 4 && !p.dead) return fail(p, s, 'The STM32 board is damaged: more than 3.6V on its 3.3V pin');
        for (const k of ['5V', '3V3']) if (-s.cur(p, k) > .6) { s.onFault('trip', `Short circuit: ${k} is connected straight to GND, or it feeds too much. The lab switched off`, p); return false; }
        if (!p.props.usb && !p._pw && s.t > 5e5) s.onFault('warn', 'The STM32 board has no power. Connect 5V to its 5V pin, or plug in the USB cable', p);
        const m = s.mcu; if (!m) return false;
        for (const q of pillPins) {
          if (q.gpio === undefined || m.dead.has(q.gpio)) continue;
          const i = Math.abs(s.cur(p, 'g' + q.gpio)), v = s.drop(p, q.n, 'GND'), max = only33.has(q.n) ? 4 : 5.6;
          if (i > .05) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${(i * 1000).toFixed(0)} mA through one pin. Add a resistor`, p); return true; }
          if (v > max || v < -.6) { m.dead.add(q.gpio); s.onFault('bad', `Pin ${q.n} burnt out: ${v.toFixed(1)}V on a pin that takes ${max === 4 ? '3.3V' : '5V'} at most`, p); return true; }
          if (i > .025) s.onFault('warn', `Pin ${q.n} gives ${(i * 1000).toFixed(0)} mA. The limit is 25 mA`, p);
        }
        return false;
      },
      live: (p, s) => !s?.V ? '' : p.props.usb ? 'Powered by USB' : p._pw ? `Running on ${s.drop(p, '5V', 'GND').toFixed(2)} V` : 'No power',
    },
    line5: {
      name: 'Line sensor (5 x TCRT5000)', group: 'Sensors', noboard: true, pins: row(['VCC', 'GND', 'OUT1', 'OUT2', 'OUT3', 'OUT4', 'OUT5']), props: { pos: 0, gap: 15 },
      edit: [num('pos', 'Line position (left to right)', -45, 45, 1, 'mm'), num('gap', 'Distance between sensors', 8, 30, 1, 'mm')],
      info: 'Five infrared sensors in a row for a line follower. White floor reflects the light and black does not. An output is HIGH over black and LOW over white. OUT1 is the left sensor. HIGH gives the VCC voltage, so power it from 3.3V when it goes to an STM32 or an ESP32. Move the slider to slide a 20 mm line under it. With the line follower robot on the bench, it reads the track instead. If the sensors stand further apart than the line is wide, the line can hide between two of them and all outputs read LOW.',
      els(p, n, push, { sim }) { push('R', n('VCC'), n('GND'), { ...R(55), k: 'i' }); const b = sees(p, sim); for (let i = 0; i < 5; i++) push('R', n('OUT' + (i + 1)), b[i] && !p.dead ? n('VCC') : n('GND'), { ...R(1000), k: 'o' + i }); },
      check(p, s) { if (p.dead) return false; const v = s.drop(p, 'VCC', 'GND'); if (v < -1) return fail(p, s, 'The line sensor is damaged: VCC and GND are swapped'); if (v > 6) return fail(p, s, `The line sensor is damaged: ${v.toFixed(1)}V. It takes 3.3 to 5V`); return false; },
      live: (p, s) => { const b = sees(p, s), on = s?.V ? s.drop(p, 'VCC', 'GND') > 2.8 : true; return !on ? 'No power' : `Reads ${b.join(' ')}${b.some(x => x) ? '' : ' (no line seen)'}`; },
    },
    tb6612: {
      name: 'Motor driver TB6612FNG', group: 'Motors', pins: [...['VM', 'VCC', 'GND', 'AO1', 'AO2', 'BO2', 'BO1', 'GND2'].map((n, i) => ({ n, x: i, y: 0 })), ...['PWMA', 'AIN2', 'AIN1', 'STBY', 'BIN1', 'BIN2', 'PWMB', 'GND3'].map((n, i) => ({ n, x: i, y: 6 }))].map(q => ({ ...q, g: isGnd(q.n) ? 'gnd' : undefined })), props: {},
      info: 'A small driver for two DC motors, 1.2A each (3.2A for a moment). Motor power (4.5 to 13.5V) goes to VM and logic power (3.3 or 5V) to VCC. STBY must be HIGH or nothing turns. AIN1 HIGH and AIN2 LOW turns motor A forwards, and PWMA sets its speed. Both LOW lets it coast, both HIGH brakes. It loses much less voltage than an L298N. Place it across the middle gap of the breadboard.',
      els(p, n, push) {
        const g = n('GND'); push('R', n('VCC'), g, { ...R(3000), k: 'l' }); push('R', n('VM'), g, { ...R(20000), k: 'q' });
        for (const k of ['PWMA', 'AIN1', 'AIN2', 'STBY', 'BIN1', 'BIN2', 'PWMB']) push('R', n(k), g, { ...R(2e5), k: 'r' + k });
        if (p.dead) return;
        const H = k => [n(k), g, 1.5], L = k => [n(k), g, 1.5, 1], on = [H('STBY'), [n('VCC'), g, 2.5]], r = .25;
        for (const c of 'AB') for (const [o, x, y] of [[c + 'O1', c + 'IN1', c + 'IN2'], [c + 'O2', c + 'IN2', c + 'IN1']]) {
          push('S', n('VM'), n(o), { ...R(r), ctl: [...on, H(x), L(y), H('PWM' + c), [n('VM'), g, 2.5]], k: o + 'h' });
          push('S', n(o), g, { ...R(r), ctl: [...on, H(y)], k: o + 'l' }); // the other direction, or both HIGH: brake
          push('S', n(o), g, { ...R(r), ctl: [...on, H(x), L(y), L('PWM' + c)], k: o + 'b' }); // PWM LOW: brake between pulses
        }
      },
      check(p, s) {
        if (p.dead) return false; const vm = s.drop(p, 'VM', 'GND'), vcc = s.drop(p, 'VCC', 'GND');
        if (vm > 15) return fail(p, s, `The TB6612FNG is damaged: ${vm.toFixed(1)}V on VM. Its limit is 13.5V`); if (vcc > 6) return fail(p, s, `The TB6612FNG is damaged: ${vcc.toFixed(1)}V on VCC. Use 3.3 or 5V`); if (vm < -1 || vcc < -1) return fail(p, s, 'The TB6612FNG is damaged: its power is reversed');
        for (const c of 'AB') { const i = Math.max(Math.abs(s.cur(p, c + 'O1h')), Math.abs(s.cur(p, c + 'O2h'))); if (i > 3.2) return fail(p, s, `The TB6612FNG burnt out: ${i.toFixed(1)} A on motor ${c}`); if (i > 1.2) s.onFault('warn', `The TB6612FNG gives ${i.toFixed(1)} A to motor ${c}. Its limit is 1.2 A`, p); }
        return false;
      },
      live: (p, s) => { if (!s?.V) return ''; const d = (a, b) => { const v = s.drop(p, a, b); return Math.abs(v) < .2 ? 'stopped' : `${v > 0 ? 'forwards' : 'backwards'} at ${Math.abs(v).toFixed(1)} V`; }; return `VM ${s.drop(p, 'VM', 'GND').toFixed(1)} V. Motor A ${d('AO1', 'AO2')}, motor B ${d('BO1', 'BO2')}${s.drop(p, 'STBY', 'GND') < 1.5 ? '. STBY is LOW, so it sleeps' : ''}`; },
    },
    n20: {
      name: 'N20 gear motor (6 V)', group: 'Motors', noboard: true, pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: { side: 'left' }, edit: [{ k: 'side', label: 'Wheel of the robot', opts: ['left', 'right'], show: v => v === 'left' ? 'Left wheel' : 'Right wheel' }],
      info: `A small geared motor with a wheel, ${RPM} rpm at 6V. Turn it with a motor driver such as the TB6612FNG, never from a GPIO pin. On an 8V battery, keep the PWM under about 70% so its average voltage stays near 6V. The line follower robot uses the one marked left for its left wheel and the one marked right for its right wheel.`,
      els(p, n, push) { push('R', n('+'), n('-'), { ...R(45), k: 'i' }); },
      check(p, s) { if (p.dead) return false; const v = Math.abs(s.drop(p, '+', '-')); if (v > 13) return fail(p, s, `The N20 motor burnt out: ${v.toFixed(1)}V`); if (v > 7.2) s.onFault('warn', `An N20 motor gets ${v.toFixed(1)}V on average, but it is made for 6V. Lower the PWM`, p); return false; },
      live: (p, s) => s?.V ? `${s.drop(p, '+', '-').toFixed(2)} V, ${(Math.abs(s.cur(p, 'i')) * 1000).toFixed(0)} mA, about ${Math.round(Math.abs(s.drop(p, '+', '-')) / 6 * RPM)} rpm` : '',
    },
    lipo: {
      name: 'LiPo battery 2S', group: 'Power', ref: '-', noboard: true, pins: [{ n: '+', x: 0, y: 0 }, { n: '-', x: 3, y: 0 }], props: { charge: 80 }, edit: [num('charge', 'Charge', 0, 100, 1, '%')],
      info: 'Two lithium cells in series: 7.4V nominal, 8.4V full and about 6.6V when empty. It can give a lot of current, so a short is dangerous. Use a step-down converter to make 5V for the board and the servo. Stop using a real one at 3.3V per cell. The charge does not fall by itself here.',
      els(p, n, push) { push('V', n('+'), n('-'), { ...V(6.6 + 1.8 * p.props.charge / 100, .04), k: 'i' }); },
      check(p, s) { if (-s.cur(p, 'i') > 30) s.onFault('trip', 'The LiPo battery is shorted. A real one can catch fire, so the lab switched off', p); else if (p.props.charge < 5) s.onFault('warn', 'The LiPo battery is almost empty. Charge a real one before it falls below 3.3V per cell', p); return false; },
      live: (p, s) => s?.V ? `${s.drop(p, '+', '-').toFixed(2)} V, giving ${Math.max(0, -s.cur(p, 'i')).toFixed(2)} A` : `${p.props.charge}% charged`,
    },
    ams1117: {
      name: '3.3 V regulator AMS1117', group: 'Power', pw: ['VIN', 'GND', 3], pins: row(['VIN', 'GND', 'OUT']), props: {},
      info: 'Turns 5V into a steady 3.3V for sensors and logic, up to 0.8A. It needs at least about 4.5V on VIN and turns the extra voltage into heat.',
      els(p, n, push) { const g = n('GND'); push('R', n('VIN'), g, { g: p._gin || 1e-3, k: 'in' }); if (p._pw && !p.dead) push('V', n('OUT'), g, { v: Math.max(0, Math.min(3.3, p._pw - 1.1)), g: 10, k: 'out' }); },
      check(p, s) {
        if (p.dead) return false; const vin = s.drop(p, 'VIN', 'GND'), io = Math.max(0, -s.cur(p, 'out')); if (vin < -1) return fail(p, s, 'The AMS1117 is damaged: VIN and GND are swapped'); if (vin > 15) return fail(p, s, `The AMS1117 is damaged: ${vin.toFixed(1)}V. Its limit is 15V`);
        if (io > 1.2) s.onFault('trip', 'The 3.3V regulator output is shorted. The lab switched off', p); else if (io > .8) s.onFault('warn', `The AMS1117 gives ${io.toFixed(2)} A. Its limit is 0.8 A`, p);
        const want = vin > 1 ? Math.max(1e-3, (io + .005) / vin) : 1e-3, was = p._gin || 1e-3; if (Math.abs(want - was) / was > .05) { p._gin = want; return true; } return false;
      },
      live: (p, s) => s?.V ? `In ${s.drop(p, 'VIN', 'GND').toFixed(2)} V, out ${s.drop(p, 'OUT', 'GND').toFixed(2)} V, ${(Math.max(0, -s.cur(p, 'out')) * 1000).toFixed(0)} mA` : '',
    },
    linebot: {
      name: 'Line follower robot and track', group: 'Motors', noboard: true, step: 5, pins: [{ n: 'GND', x: 0, y: 0 }], props: { width: 20 }, edit: [{ ...num('width', 'Line width', 10, 30, 1, 'mm'), rebuild: true }],
      info: 'The robot itself, on a track with curves and two sharp corners. It follows the parts on your bench: the two N20 motors turn its wheels, the line sensor reads the track under it, and a servo closes its gripper. Your sketch has to steer it. You do not wire it. The GND pin is the metal frame, which you can leave empty.',
      act: { home }, buttons: [['home', 'Put it back at the start']],
      check(p, s) {
        if (p._x === undefined) home(p);
        const dt = Math.max(0, Math.min(.05, (s.t - (p._tp ?? s.t)) / 1e6)); p._tp = s.t;
        const goal = side => { const m = motorOf(s, side); return m && !m.dead ? s.drop(m, '+', '-') / 6 * RPM / 60 * Math.PI * WHEEL : 0; }, k = 1 - Math.exp(-dt / TAU);
        p._vl += (goal('left') - p._vl) * k; p._vr += (goal('right') - p._vr) * k;
        const v = (p._vl + p._vr) / 2; p._h += (p._vl - p._vr) / BASE * dt; p._x += Math.cos(p._h) * v * dt; p._y += Math.sin(p._h) * v * dt;
        const x = Math.max(75, Math.min(TW - 75, p._x)), y = Math.max(65, Math.min(TH - 65, p._y)); if (x !== p._x || y !== p._y) { p._x = x; p._y = y; if (Math.abs(v) > 5) s.onFault('warn', 'The robot reached the edge of the track. Press "Put it back at the start"', p); }
        const sv = s.parts.find(q => q.type === 'servo'), a = sv && Lab.servoGoal(sv, s); if (a != null) p._grip = a;
        // laps, counted by how far round the track the robot is
        const at = nearest(p._x, p._y)[1]; if (p._prog != null) { if (p._prog > .85 && at < .15) { if (p._lapT != null) { p._laps = (p._laps || 0) + 1; p._last = (s.t - p._lapT) / 1e6; } p._lapT = s.t; } else if (p._prog < .15 && at > .85) p._lapT = null; } else if (at < .3) p._lapT = s.t; p._prog = at;
        const ar = arrayOf(s); if (!ar) return false;
        const c = Math.cos(p._h), d = Math.sin(p._h), bits = [0, 1, 2, 3, 4].map(i => { const o = (i - 2) * ar.props.gap; return +(nearest(p._x + c * AHEAD - d * o, p._y + d * AHEAD + c * o)[0] < p.props.width / 2); });
        if (bits.some(b => b) || Math.abs(v) < 5) p._lost = 0; else { p._lost += dt; if (p._lost > 2) s.onFault('warn', 'The robot lost the line for more than 2 seconds. Check the sensor wires, the motor direction and the search part of the sketch', p); }
        const was = ar._bits; ar._bits = bits; return !was || bits.some((b, i) => b !== was[i]);
      },
      live: (p, s) => !s?.V || p._x === undefined ? '' : `${Math.abs((p._vl + p._vr) / 2000).toFixed(2)} m/s, laps ${p._laps || 0}${p._last ? `, last lap ${p._last.toFixed(1)} s` : ''}`,
    },
  };
  for (const [k, d] of Object.entries(add)) { d.type = k; d.pin = Object.fromEntries(d.pins.map(q => [q.n, q])); PARTS[k] = d; }

  // ---- 3D models ------------------------------------------------------------
  const { mat, metal, gold, mesh, box, cyl, slab, tube, print, label, header, lamp, setLamp, pcb } = Lab.kit;
  const up = '#fff', V90 = -Math.PI / 2;
  const wheel = (r, w) => { const g = new (T().Group)(), a = cyl(r, w, mat('#17181a', { roughness: .85 }), 0, 0, 0, r, 32), b = cyl(r * .68, w * 1.04, mat('#e8b800', { roughness: .5 }), 0, 0, 0, r * .68, 28); g.add(a, b); for (let i = 0; i < 5; i++) { const h = new (T().Group)(); h.add(box(r * .2, w * 1.1, r * .5, '#23262a', 0, 0, r * .38)); h.rotation.y = i * Math.PI * .4; g.add(h); } return g; };
  Object.assign(Lab.MODELS, {
    stm32: {
      top: 1.45, build() {
        const G = new (T().Group)(); G.add(slab(-1, -1.5, 21, 9, .5, mat('#1d5fb8', { roughness: .45 }), .95, .4));
        for (const y of [0, 6]) header(G, pillPins.filter(q => q.y === y), .9);
        for (const q of pillPins) G.add(cyl(.3, .06, gold(), q.x, 1.48, q.y, .3, 12));
        const chip = box(2.75, .5, 2.75, '#17181a', 10, 1.7, 3); chip.rotation.y = Math.PI / 4; G.add(chip); for (let s = 0; s < 4; s++) for (let i = 0; i < 8; i++) { const h = new (T().Group)(); h.add(box(.13, .12, .35, metal(), -1.05 + i * .3, 1.55, 1.5)); h.rotation.y = Math.PI / 4 + s * Math.PI / 2; h.position.set(10, 0, 3); G.add(h); }
        G.add(box(2.4, 1, 3, metal(), -.6, 1.95, 3), box(.1, .6, 2.3, '#111', -1.83, 1.95, 3), box(1.8, .5, .8, metal('#b9bdc2'), 13.6, 1.7, 3.2), box(1.1, .6, 1.1, metal('#c9cdd2'), 3.6, 1.7, 3), cyl(.35, .3, '#f2f2ee', 3.6, 2.1, 3));
        for (const [x, z] of [[5.6, 2.2], [7, 2.2]]) G.add(box(1.2, .55, .7, '#e8b800', x, 1.72, z), box(.4, .6, .4, '#17181a', x + .15, 2.1, z)); for (const z of [1.5, 2.5, 3.5, 4.5]) G.add(box(1.6, .24, .24, gold(), 20.2, 1.75, z)); G.add(box(.8, .7, 4, '#1a1b1d', 19.2, 1.75, 3));
        G.add(print(-1, -1.5, 21, 9, 1.46, g => { pillPins.forEach(q => label(g, isGnd(q.n) ? 'G' : q.n.replace(/^P(?=[ABC])/, '').replace('3V3b', '3.3').replace('3V3', '3.3').replace('RST', 'R').replace('VBAT', 'VB'), q.x, q.y ? 5.1 : .95, .46, up)); label(g, 'STM32F103', 16.3, 2.6, .55); label(g, 'PC13', 16.2, 4.3, .4); label(g, 'PWR', 14.1, 4.6, .4); }, 60));
        const pw = lamp('#ff3020', .6, .3, .4, 13, 1.6, 4.5), l = lamp('#22e05a', .6, .3, .4, 17.6, 1.6, 4.3); G.add(pw.o, l.o); G.userData = { pw, l }; return G;
      },
      upd(G, p, s) { const on = s && PARTS.stm32.on(p) && !p.dead, q = s?.mcu?.pins[num32('PC13')]; setLamp(G.userData.pw, on ? 1 : 0); setLamp(G.userData.l, on && q?.mode === 1 ? 1 - (q.duty ?? q.val) : 0); },
    },
    line5: {
      top: 1, build() {
        const G = new (T().Group)(); pcb(G, -8, -1, 22, 8.6, '#17191c', [[-7, .1, .45], [13, .1, .45]]); header(G, PARTS.line5.pins, .9); const L = [];
        for (let i = 0; i < 5; i++) { const x = -5 + i * 4; G.add(box(2.6, 1.7, 2.3, '#101113', x, 1.8, 5.4), cyl(.55, .3, mat('#7f9fe8', { roughness: .15 }), x - .62, 2.7, 5.4, .55, 18), cyl(.55, .3, mat('#1a1114', { roughness: .15 }), x + .62, 2.7, 5.4, .55, 18)); const l = lamp('#ff3020', .8, .3, .5, x, 1.1, 3.4); G.add(l.o); L.push(l); }
        G.add(print(-8, -1, 22, 8.6, .96, g => { ['VCC', 'GND', 'OUT1', 'OUT2', 'OUT3', 'OUT4', 'OUT5'].forEach((t, i) => label(g, t, i, 1.65, .42, up, V90)); label(g, 'LEFT', -5, 1.6, .5); label(g, 'RIGHT', 11, 1.6, .5); }, 60)); G.userData = { L }; return G;
      },
      upd(G, p, s) { const on = s && !p.dead && s.drop(p, 'VCC', 'GND') > 2.8, b = on ? sees(p, s) : []; G.userData.L.forEach((l, i) => setLamp(l, b[i] ? 1 : 0)); },
    },
    tb6612: {
      top: 1.45, build() {
        const G = new (T().Group)(), P = PARTS.tb6612.pins; G.add(slab(-.8, -.9, 8.6, 7.8, .5, mat('#b3262a', { roughness: .45 }), .95, .25)); for (const y of [0, 6]) header(G, P.filter(q => q.y === y), .9); for (const q of P) G.add(cyl(.3, .06, gold(), q.x, 1.48, q.y, .3, 12));
        G.add(box(2.2, .45, 2.6, '#17181a', 3.3, 1.7, 3), box(.9, .5, .5, '#b08d5a', 5.7, 1.7, 2.5), box(.9, .5, .5, '#b08d5a', 5.7, 1.7, 3.6)); for (let i = 0; i < 8; i++) for (const x of [-1.25, 1.25]) G.add(box(.35, .12, .14, metal(), 3.3 + x, 1.53, 2 + i * .29));
        G.add(print(-.8, -.9, 8.6, 7.8, 1.46, g => { P.forEach(q => label(g, q.n.replace(/^GND\d/, 'GND'), q.x, q.y ? 5 : 1, .36, up, V90)); }, 90)); return G;
      },
    },
    n20: {
      top: 1, build(p) {
        const G = new (T().Group)(); for (const [x, c] of [[0, '#c4302b'], [3, '#23262a']]) G.add(cyl(.45, .5, metal(), x, 1, 0, .45, 12), tube([[x, 1, 0], [x, 1.6, -1.4], [1.5 + (x - 1.5) * .6, 5, -3.2]], .2, mat(c)));
        const h = (m, z, r, l) => { const o = cyl(r, l, m, 1.5, 5.4, z, r, 32); o.rotation.x = Math.PI / 2; return o; }; G.add(h(metal('#c3c7cc'), -6.2, 2.1, 5.8), h(mat('#e9e9e4'), -3.1, 1.9, .6), box(4.6, 4, 3.6, metal('#d2a63c'), 1.5, 5.4, -11), h(metal(), -14, .55, 3), box(5.4, 3.4, 8, mat('#23272c'), 1.5, 1.7, -8.4));
        const w = wheel(5, 2.6), f = new (T().Group)(); w.rotation.x = Math.PI / 2; f.add(w); f.position.set(1.5, 5.4, -15.2); G.add(f); const t = print(-1.2, -11, 5.4, 4, 7.46, g => label(g, p?.props?.side === 'right' ? 'RIGHT' : 'LEFT', 1.5, -9, 1, '#2b2417')); G.add(t); G.userData = { f }; return G;
      },
      upd(G, p, s, dt) { const v = s && !p.dead ? s.drop(p, '+', '-') : 0; G.userData.f.rotation.z -= Math.max(-1, Math.min(1, v / 6)) * (dt || 0) * .013; },
    },
    lipo: { top: 1.2, build() { const G = new (T().Group)(); G.add(slab(-6, -15, 15, 11, 5, mat('#1f56c4', { roughness: .35 }), 0, .8)); for (const [x, c] of [[0, '#d3302f'], [3, '#17181a']]) G.add(cyl(.5, .6, metal(), x, 1, 0, .5, 12), tube([[x, 1, 0], [x, 1.4, -1.4], [x, 2.6, -4.2]], .28, mat(c))); G.add(print(-6, -15, 15, 11, 5.02, g => { g.fillStyle = '#e8ebef'; g.fillRect(-6, -11.8, 15, 4.8); label(g, 'LiPo 2S', 1.5, -10.4, 1.7, '#15326e'); label(g, '7.4 V  1000 mAh', 1.5, -8.4, 1, '#333'); })); return G; } },
    ams1117: { top: 1, build() { const G = new (T().Group)(); pcb(G, -1.2, -1, 4.4, 7.4, '#1c5aa8'); header(G, PARTS.ams1117.pins, .9); G.add(box(2.6, .7, 1.4, '#17181a', 1, 1.3, 4), box(1.3, .15, .7, metal(), 1, 1.03, 5.1), box(.8, .5, .5, '#b08d5a', -.1, 1.2, 2.6), box(.8, .5, .5, '#b08d5a', 2.1, 1.2, 2.6)); G.add(print(-1.2, -1, 4.4, 7.4, .96, g => ['VIN', 'GND', '3.3V'].forEach((t, i) => label(g, t, i, 1.4, .4, up, V90)), 70)); return G; } },
    linebot: {
      top: .8, build(p) {
        const G = new (T().Group)(), ox = 5, oz = -TH / MM - 3, W = (p?.props?.width ?? 20) / MM; G.add(box(3.4, .7, 3.4, '#2b2f34', 0, .3, -.6), cyl(.45, .5, metal(), 0, .6, 0, .45, 12), box(TW / MM + 1.6, .5, TH / MM + 1.6, '#8a6a45', ox + TW / MM / 2, .25, oz + TH / MM / 2));
        G.add(print(ox, oz, TW / MM, TH / MM, .53, g => {
          g.fillStyle = '#eceae2'; g.fillRect(ox, oz, TW / MM, TH / MM); g.strokeStyle = '#0c0d0e'; g.lineWidth = W; g.lineJoin = 'miter'; g.beginPath(); PATH.forEach(([x, y]) => g.lineTo(ox + x / MM, oz + y / MM)); g.closePath(); g.stroke();
          for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#c4302b' : '#fff'; if (Math.abs(j - 2.5) > 1.2) g.fillRect(ox + 200 / MM + i, oz + 400 / MM + (j - 3) * 1.2, 1, 1.2); } label(g, 'START', ox + 205 / MM, oz + 445 / MM, 1.7, '#5a5d61');
        }, 22));
        const B = new (T().Group)(), deck = mat('#1f6fd0', { roughness: .4 }); B.add(slab(-4.5, -4.2, 15, 8.4, .5, deck, 2.4, 1.6), slab(-3, -2.6, 6, 5.2, 1.7, mat('#e8b800', { roughness: .4 }), 3.4, .4), box(5, .4, 2.6, '#1d5fb8', 6, 3.6, 0), box(1.2, .4, 1.2, '#17181a', 6, 3.9, 0), box(1, .5, 8.6, '#17191c', AHEAD / MM, 1.4, 0), box(.5, 1.2, 2, metal(), AHEAD / MM, 2, 0), mesh(new (T().SphereGeometry)(.95, 18, 12), metal(), -3.4, .95, 0));
        const wl = wheel(WHEEL / MM / 2, 1.5), wr = wheel(WHEEL / MM / 2, 1.5), hold = (w, z) => { const h = new (T().Group)(); w.rotation.set(0, 0, 0); h.add(w); h.rotation.x = Math.PI / 2; h.position.set(0, WHEEL / MM / 2, z); B.add(h); }; hold(wl, -BASE / MM / 2); hold(wr, BASE / MM / 2);
        const L = [0, 1, 2, 3, 4].map(i => { const l = lamp('#ff3020', .7, .35, .7, AHEAD / MM, 1.85, (i - 2) * 1.7); B.add(l.o); return l; });
        const claw = z => { const h = new (T().Group)(); h.add(box(4, .6, .6, '#ee7a1a', 1.9, 0, 0), box(.6, .6, 1.3, '#ee7a1a', 3.8, 0, z > 0 ? -.4 : .4)); h.position.set(10, 3.3, z); B.add(h); return h; }, cl = claw(-1.1), cr = claw(1.1); B.add(box(1.6, 1.4, 3, '#2456b8', 9.4, 3.5, 0));
        B.position.y = .5; G.add(B); G.userData = { B, wl, wr, L, cl, cr, ox, oz }; return G;
      },
      upd(G, p, s, dt) {
        const u = G.userData, x = p._x ?? 230, y = p._y ?? 400, h = p._h ?? 0; u.B.position.set(u.ox + x / MM, .55, u.oz + y / MM); u.B.rotation.y = -h; const k = (dt || 0) / 1000 / (WHEEL / 2); if (s) { u.wl.rotation.y -= (p._vl || 0) * k; u.wr.rotation.y -= (p._vr || 0) * k; }
        const a = Math.max(0, Math.min(1, ((p._grip ?? 60) - 10) / 80)) * .75; u._a = (u._a ?? a) + (a - (u._a ?? a)) * Math.min(1, (dt || 0) / 150); u.cl.rotation.y = u._a; u.cr.rotation.y = -u._a;
        const ar = s && arrayOf(s), on = ar && !ar.dead && s.drop(ar, 'VCC', 'GND') > 2.8; u.L.forEach((l, i) => setLamp(l, on && ar._bits?.[i] ? 1 : 0));
      },
    },
  });

  // ---- ready-made project -----------------------------------------------------
  const C = { r: '#d3302f', k: '#23262a', y: '#e8b800', g: '#2e9e4f', b: '#2b6fd6', o: '#ee7a1a', w: '#e9e9e4', p: '#8a4fc2' };
  const SKETCH = `// Line follower robot: STM32F103C8T6 + TB6612FNG + 5 IR sensors
#include <Servo.h>

// OUT1 (left) to OUT5 (right). HIGH = black line
const int SENSOR[5] = {PB11, PB12, PB13, PB14, PB15};

const int PWMA = PA8;    // left motor speed  (TIM1 CH1)
const int AIN1 = PB6;
const int AIN2 = PB7;
const int PWMB = PA9;    // right motor speed (TIM1 CH2)
const int BIN1 = PB8;
const int BIN2 = PB9;
const int STBY = PB10;
const int GRIPPER = PA6; // servo signal

// ---- tune these ----
float Kp = 38.0;
float Ki = 0.0;
float Kd = 0.7;
int baseSpeed = 75;            // 0 to 255
const int MAX_SPEED = 180;     // about 70 %: keeps 6 V motors safe on 2S
const int STEP_MS = 5;

Servo gripper;
int s[5];
float lastError = 0;           // the last error with the line in view
float previous = 0;
float integral = 0;
unsigned long lastPrint = 0;

float readError() {
  int sum = 0;
  int count = 0;
  for (int i = 0; i < 5; i++) {
    s[i] = digitalRead(SENSOR[i]);
    if (s[i] == HIGH) {
      sum += i - 2;            // weights -2 -1 0 1 2
      count++;
    }
  }
  if (count == 0) {            // line lost: keep turning to the side it left
    if (lastError > 0) return 4.0;
    if (lastError < 0) return -4.0;
    return 0;
  }
  lastError = (float)sum / count;
  return lastError;
}

void setMotor(int pwm, int in1, int in2, int speed) {
  speed = constrain(speed, -MAX_SPEED, MAX_SPEED);
  digitalWrite(in1, speed >= 0 ? HIGH : LOW);
  digitalWrite(in2, speed >= 0 ? LOW : HIGH);
  analogWrite(pwm, abs(speed));
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 5; i++) pinMode(SENSOR[i], INPUT);
  pinMode(PWMA, OUTPUT);
  pinMode(AIN1, OUTPUT);
  pinMode(AIN2, OUTPUT);
  pinMode(PWMB, OUTPUT);
  pinMode(BIN1, OUTPUT);
  pinMode(BIN2, OUTPUT);
  pinMode(STBY, OUTPUT);
  gripper.attach(GRIPPER);
  gripper.write(90);           // open
  delay(700);
  gripper.write(10);           // closed
  delay(500);
  digitalWrite(STBY, HIGH);    // wake the motor driver
  Serial.println("Line follower ready");
}

void loop() {
  float dt = STEP_MS / 1000.0;
  float error = readError();
  integral = constrain(integral + error * dt, -1.0, 1.0);
  float derivative = (error - previous) / dt;
  previous = error;

  float u = Kp * error + Ki * integral + Kd * derivative;
  setMotor(PWMA, AIN1, AIN2, (int)(baseSpeed + u));   // left
  setMotor(PWMB, BIN1, BIN2, (int)(baseSpeed - u));   // right

  if (millis() - lastPrint > 250) {
    lastPrint = millis();
    Serial.print("Sensors ");
    for (int i = 0; i < 5; i++) Serial.print(s[i]);
    Serial.print("  error ");
    Serial.println(error);
  }
  delay(STEP_MS);
}
`;
  Lab.ROBOT = { nearest, PATH };
  Lab.EXAMPLES.splice(1, 0, { name: 'Line follower robot (STM32 + TB6612FNG)', make: () => ({
    parts: [
      ['bb', 'board', 0, 0], ['stm', 'stm32', 1, 6, { usb: false }], ['drv', 'tb6612', 27, 6], ['reg', 'ams1117', 41, 5], ['servo', 'servo', 52, 25],
      ['line', 'line5', 8, 24], ['bat', 'lipo', -14, 4, { charge: 80 }], ['buck', 'buck', -26, 14, { vout: 5 }], ['ml', 'n20', 71, 10, { side: 'left' }], ['mr', 'n20', 80, 10, { side: 'right' }], ['bot', 'linebot', -16, -14],
    ].map(([id, type, x, y, props]) => ({ id, type, x, y, rot: 0, props: { ...props } })),
    wires: [
      // power: battery to the driver and the 5V converter, 5V on the top rail, 3.3V on the bottom rail
      ['bat.+', 'buck.IN+', 'r'], ['bat.-', 'buck.IN-', 'k'], ['bat.+', 'a28', 'r'], ['buck.OUT+', 'T+2', 'r'], ['buck.OUT-', 'T-2', 'k'],
      ['a2', 'T-3', 'k'], ['j19', 'T+20', 'r'], ['a30', 'T-29', 'k'], ['a42', 'T+41', 'r'], ['a43', 'T-43', 'k'], ['a44', 'B+44', 'o'], ['T-46', 'B-46', 'k'], ['a29', 'B+29', 'o'],
      // left motor on channel A, right motor on channel B
      ['a31', 'ml.+', 'r'], ['a32', 'ml.-', 'k'], ['a34', 'mr.+', 'r'], ['a33', 'mr.-', 'k'],
      ['j6', 'j28', 'y'], ['j16', 'j29', 'g'], ['j15', 'j30', 'g'], ['a7', 'j31', 'w'], ['j17', 'j32', 'b'], ['j18', 'j33', 'b'], ['j7', 'j34', 'y'],
      ['line.VCC', 'B+8', 'o'], ['line.GND', 'B-9', 'k'], ['line.OUT1', 'a6', 'p'], ['line.OUT2', 'j2', 'p'], ['line.OUT3', 'j3', 'p'], ['line.OUT4', 'j4', 'p'], ['line.OUT5', 'j5', 'p'],
      ['servo.GND', 'B-52', 'k'], ['servo.VCC', 'T+53', 'r'], ['servo.SIG', 'a11', 'y'],
    ].map(([a, b, c], i) => { const f = q => { const k = q.indexOf('.'); return k < 0 ? ['bb', q] : [q.slice(0, k), q.slice(k + 1)]; }; return { id: 'w' + i, a: f(a), b: f(b), color: C[c] }; }),
    code: SKETCH,
  }) });
}
