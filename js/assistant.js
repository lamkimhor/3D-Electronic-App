// Ask AI: a chat panel that sends Claude the live state of the bench (parts, wiring, code, serial, circuit check).
{
  const Lab = globalThis.Lab, $ = s => document.querySelector(s);
  const chat = $('#chat'), q = $('#q'), go = $('#askgo');
  let sample = null, limits = {}, busy = null, hist = [];
  const CHIPS = ['Explain my circuit', 'Why is something not working?', 'Add an LED with a resistor to D25', 'Check my code for mistakes', 'Build me a project'];

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const scroll = () => { chat.scrollTop = chat.scrollHeight; };
  const note = t => { const m = el('div', 'msg note', t); chat.append(m); scroll(); return m; };
  note('Ask me about your circuit, your code or any part, or ask me to build something, like "add a 688u capacitor between T+ and T-". I can add, wire and change parts on the bench, and you can undo my changes.');
  $('#chips').innerHTML = CHIPS.map(c => `<button type="button">${c}</button>`).join('');
  $('#chips').onclick = e => { if (e.target.tagName === 'BUTTON' && !busy) { q.value = e.target.textContent; ask(); } };

  // the page can ask Claude only where the platform allows it
  const avail = globalThis.claude?.use?.('sample') || Promise.resolve(Lab.copilot?.sample); // Claude inside claude.ai, GitHub Copilot everywhere else
  let off = !avail;
  if (avail) avail.then(async s => { sample = s; if (!s) { off = true; return; } try { limits = (await s.limits?.()) || {}; } catch {} }).catch(() => { off = true; });

  // ---- what Claude gets to see -------------------------------------------
  function state() {
    const A = Lab.app; if (!A) return 'The bench has not loaded yet.';
    const st = A.st(), sim = A.sim(), P = Lab.PARTS, run = A.running() && sim.V;
    const fmt = v => typeof v === 'number' ? +v.toFixed(3) : v;
    const lines = ['PARTS ON THE BENCH:'];
    for (const p of st.parts) {
      const D = P[p.type], props = Object.entries(p.props || {}).map(([k, v]) => `${k}=${fmt(v)}`).join(', ');
      let extra = ''; if (run && !D.board) { try { extra = D.live ? D.live(p, sim) : D.read ? `${Math.abs(sim.drop(p, D.pins[0].n, D.pins[1].n)).toFixed(2)} V, ${(Math.abs(sim.cur(p, 'i')) * 1000).toFixed(1)} mA` : ''; } catch {} }
      lines.push(`- ${p.id}: ${D.name}${props ? ` (${props})` : ''}${p.dead ? ' [BURNT/DAMAGED]' : ''}${extra ? ` | live: ${extra}` : ''}`);
    }
    // connections, as nets of part pins (breadboard strips and wires already merged)
    const nets = new Map();
    for (const p of st.parts) { if (P[p.type].board) continue; for (const pin of P[p.type].pins) { const r = sim.root(p.id + '.' + pin.n); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(`${p.id}.${pin.n}`); } }
    const joined = [...nets.entries()].filter(([, v]) => v.length > 1);
    lines.push('', 'CONNECTIONS (each line is one electrically connected node; breadboard strips and wires are already taken into account):');
    for (const [r, v] of joined) { const n = sim.node.get(r); lines.push(`- ${v.join(' = ')}${run && n !== undefined ? `  (${sim.V[n].toFixed(2)} V)` : ''}`); }
    const esp = st.parts.find(p => Lab.PARTS[p.type].mcu)?.id, lone = [...nets.values()].filter(v => v.length === 1).map(v => v[0]).filter(x => x.split('.')[0] !== esp);
    if (lone.length) lines.push('', 'PINS NOT CONNECTED TO ANYTHING: ' + lone.join(', '));
    lines.push('', `SIMULATION: ${A.running() ? `running, ${(sim.t / 1e6).toFixed(1)} s` : 'stopped'}`);
    const sel = A.sel(); if (sel?.part) lines.push(`SELECTED PART: ${sel.part}`);
    const ch = A.checks(); lines.push('', 'CIRCUIT CHECK MESSAGES:', ...(ch.length ? ch.map(c => '- ' + c) : ['- none']));
    const ser = A.serial().slice(-1500); lines.push('', 'SERIAL MONITOR (last lines):', ser.trim() ? ser : '(empty)');
    lines.push('', 'SKETCH (Arduino C++):', '```cpp', st.code, '```');
    return lines.join('\n');
  }
  const RULES = `You are the built-in helper of a browser "3D electronics lab", a simulator like Tinkercad Circuits or Wokwi. The student builds circuits on a 3D breadboard around one ESP32 DevKit, Arduino or STM32 Blue Pill and writes Arduino C++ that runs in a simulator.
Answer the student's question using the live lab state below. Be friendly, clear and concise. Use concrete numbers (volts, mA, ohms) and the exact part ids and pin names from the lab (for example led3.A or esp.D25, where esp32 pins D25 means GPIO 25).
ESP32 facts: GPIO pins give 3.3 V and at most 40 mA; GPIO 34, 35, 36 and 39 are input only; VIN gives 5 V from USB; analogRead gives 0 to 4095; I2C is SDA GPIO 21 and SCL GPIO 22.
The board is usually an ESP32, but it can be an Arduino Uno (5 V pins, analogRead 0 to 1023, PWM on 3, 5, 6, 9, 10, 11, I2C on A4/A5) or an Arduino Mega 2560 (54 digital pins, I2C on 20 SDA and 21 SCL, Serial1 on RX 19 and TX 18, no power unless its USB setting is on or 5V reaches its 5V pin). It can also be an STM32F103 Blue Pill (type stm32, 3.3 V pins, pin names such as PA8 and PB12 in Arduino C++, not HAL; PWM on PA0-PA3, PA6-PA11, PB0, PB1, PB6-PB9; analogRead 0 to 1023 on PA0-PA7, PB0, PB1; LED on PC13 is on when LOW). The linebot part is a line follower robot on a track and needs no wires: the n20 motors marked left and right turn its wheels, line5 (OUT1 left to OUT5 right, HIGH = black) reads the track, and a servo moves its gripper; steer it with v_left = base + u and v_right = base - u where a positive error means the line is on the right. The espcam part (ESP32-CAM) is a ready-made camera, not a programmable board: 5 times a second it sends a line like "red 40 28" (red, green, blue, person or none; position 0 to 100; size in %) from U0T, and it accepts FLASH ON, FLASH OFF and PHOTO on U0R; wire 5V, GND, U0T to the board's RX (ESP32 GPIO 16, STM32 PA10) and U0R to its TX (GPIO 17, PA9). The NodeMCU part is a ready-made Telegram bridge, not a programmable board: each line printed to the serial port wired to it becomes a chat message in the Phone tab, and chat messages arrive as lines. The feeder part needs no wires: it follows the servo, DC motor and HC-SR04 on the bench; the parts list below shows which. The simulator supports these libraries only: Wire, SPI, Adafruit_GFX, Adafruit_SSD1306, LiquidCrystal_I2C, ESP32Servo or Servo, DHT, Adafruit_NeoPixel, Stepper, Keypad, TM1637Display, IRremote (IrReceiver), RTClib (RTC_DS3231), Adafruit_MPU6050, MFRC522, WiFi, WebServer and BluetoothSerial. Wi-Fi and Bluetooth are simulated with a pretend phone in the Phone tab: the Wi-Fi networks are LabWiFi (password esp32lab), School_WiFi (learn1234) and Cafe_Free (open), and the ESP32 gets the address 192.168.1.42.
Parts available (type key and name): ${Lab.aiTools ? Lab.aiTools.types() : Object.values(Lab.PARTS).map(d => d.name).join(', ')}.
BREADBOARD: holes are named row + column, like e12. Rows a-e are the top half and rows f-j the bottom half; columns run 1-63 (1-30 on the half breadboard). The 5 holes a-e of one column are connected together, and so are f-j of one column; the middle gap separates the halves. The rails T+ and T- (top) and B+ and B- (bottom) each run the whole length; rail holes exist at columns 2-62 except 6, 12, 18 and so on. Legs in the same 5-hole strip are connected. Check the CONNECTIONS in the live state to see what each rail is really connected to (for example T+ to esp.3V3 and T- to esp.GND) before using it.
YOU CAN BUILD ON THE BENCH with tools. When the student asks you to add, place, wire, change, move or remove parts, or to build a circuit, do it with the tools instead of only describing it: part_info for a part's pin names and settings, add_part (leave "at" out so the lab picks free holes, unless the student names a hole), connect for each wire (a pin like led1.A or esp.D25, or a hole like e12 or T+20), set_value for values such as "688u" or "4k7", then run and look to check that it works and nothing is wrong. Afterwards tell the student in a few short lines what you built, with part ids and holes. Do not remove or rewire anything the student did not ask about. Only use parts from the list; if something is missing, say so and offer the closest part. The student can undo all your changes with one button.
If you write code, give one complete sketch in a single \`\`\`cpp block that compiles with those libraries. If you explain wiring, list each wire as "from pin -> to pin". If you are not sure, say so. Keep answers short unless the student asks for detail.`;

  // ---- showing answers -----------------------------------------------------
  function inline(parent, text) {
    const re = /(`[^`]+`|\*\*[^*]+\*\*)/g; let i = 0, m;
    while ((m = re.exec(text))) { if (m.index > i) parent.append(text.slice(i, m.index)); const t = m[0]; parent.append(t[0] === '`' ? el('code', '', t.slice(1, -1)) : el('strong', '', t.slice(2, -2))); i = m.index + t.length; }
    if (i < text.length) parent.append(text.slice(i));
  }
  function render(box, text, done) {
    box.replaceChildren(); const parts = text.split(/```/);
    parts.forEach((seg, k) => {
      if (k % 2) {
        const nl = seg.indexOf('\n'), code = (nl >= 0 ? seg.slice(nl + 1) : seg).replace(/\s+$/, '') + '\n'; box.append(el('pre', '', code));
        if (done && /void\s+setup\s*\(/.test(code)) { const b = el('button', 'use', 'Put this code in the editor'); b.type = 'button'; b.onclick = () => { Lab.app.setCode(code); b.textContent = 'Done. Press Run to try it'; b.disabled = true; }; box.append(b); }
      } else for (const para of seg.split(/\n{2,}/)) { if (!para.trim()) continue; const p = el('p'); para.split('\n').forEach((ln, j) => { if (j) p.append(el('br')); inline(p, ln); }); box.append(p); }
    });
    if (!text) box.append(el('span', 'wait', 'Thinking…'));
  }
  const toBlob = url => { const [h, b64] = url.split(','), bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: /:(.*?);/.exec(h)[1] }); };

  async function ask() {
    const text = q.value.trim(); if (!text || busy) return;
    q.value = ''; $('#chips').hidden = true; chat.append(el('div', 'msg me', text)); const box = el('div', 'msg bot'); chat.append(box); render(box, ''); scroll();
    if (off || !sample) { await new Promise(r => setTimeout(r, avail && !sample && !off ? 1500 : 0)); }
    if (off || !sample) { render(box, 'The AI assistant is not available in this view. Open this page in Claude to use it.', true); return; }
    const msgs = [...hist.slice(-8), { role: 'user', content: `${RULES}\n\nLIVE LAB STATE:\n${state()}\n\nSTUDENT'S MESSAGE: ${text}` }];
    const acts = el('ul', 'acts'); acts.hidden = true; chat.insertBefore(acts, box); const done = [];
    const AT = Lab.aiTools; AT?.begin((t, bad) => { if (!bad) done.push(t); acts.hidden = false; acts.append(el('li', bad ? 'bad' : '', t)); scroll(); });
    const opts = { modelTier: 'default', onText: ({ text: t }) => { render(box, t); scroll(); } };
    if (AT) opts.tools = AT.tools(); else opts.cache = false;
    if (limits.images) { const shot = Lab.app?.shot(); if (shot) opts.images = [toBlob(shot)]; }
    busy = new AbortController(); opts.signal = busy.signal; go.textContent = 'Stop';
    try {
      const r = await sample(msgs, opts); render(box, r.text || (done.length ? 'Done.' : ''), true);
      hist.push({ role: 'user', content: text }, { role: 'assistant', content: (r.text || '') + (done.length ? `\n[Changes I made on the bench: ${done.join('; ')}]` : '') });
    } catch (e) {
      const t = ['not_configured', 'password', 'network', 'server'].includes(e?.code) ? e.message : e?.code === 'not_granted' ? 'Ask AI is switched off for this page, so I could not answer.' : e?.code === 'rate_limited' ? 'Too many questions in a short time. Please wait a minute and ask again.' : e?.name === 'AbortError' || busy?.signal.aborted ? (e?.text ? e.text + '\n\n(Stopped.)' : 'Stopped.') : `Something went wrong: ${e?.message || e}`;
      render(box, e?.text && e?.code !== 'not_granted' && !busy?.signal.aborted ? e.text + '\n\n' + t : t, true); if (e?.code === 'not_granted') off = true;
    } finally {
      busy = null; go.textContent = 'Ask';
      if (AT?.changed()) { const old = AT.snapshot(), u = el('button', 'use undo', 'Undo these changes'); u.type = 'button'; u.onclick = () => { Lab.app.revert(old); u.textContent = 'Changes undone'; u.disabled = true; }; acts.after(u); }
      scroll();
    }
  }
  $('#askf').addEventListener('submit', e => { e.preventDefault(); if (busy) busy.abort(); else ask(); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!busy) ask(); } });
  Lab.askState = state;
}
