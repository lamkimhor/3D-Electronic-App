// ESP32-CAM: a camera board with a ready-made program that finds a coloured ball or a person and reports it over serial.
// It works next to any board of the lab. The Phone tab shows its picture.
{
  const Lab = globalThis.Lab, PARTS = Lab.PARTS, T = () => globalThis.THREE;
  const V = (v, r) => ({ v, g: 1 / r }), R = r => ({ g: 1 / r });
  const num = (k, label, min, max, step, unit) => ({ k, label, min, max, step, unit });
  const fail = (p, s, m) => { p.dead = true; s.onFault('bad', m, p); return true; };
  const pins = [...'5V GND IO12 IO13 IO15 IO14 IO2 IO4'.split(' ').map((n, i) => ({ n, x: i, y: 0 })), ...'3V3 IO16 IO0 GND2 VCC U0R U0T GND3'.split(' ').map((n, i) => ({ n, x: i, y: 9 }))].map(q => ({ ...q, g: /^GND/.test(q.n) ? 'gnd' : /^(3V3|VCC)$/.test(q.n) ? '3v3' : undefined }));
  const THINGS = { red: 'Red ball', green: 'Green ball', blue: 'Blue ball', person: 'Person', none: 'Nothing' };
  const HEX = { red: '#e0332b', green: '#23a94b', blue: '#2b62e0', person: '#d99a6c' };

  // where the object is now: x 0 (left) to 100 (right), and how much of the picture it fills
  const scene = (p, t) => { const q = p.props, x = q.moves ? 50 + 42 * Math.sin((t || 0) / 1e6 * .9) : q.x, size = Math.max(2, Math.min(95, Math.round((q.see === 'person' ? 2500 : 700) / q.dist))); return { see: q.see, x: Math.round(x), size }; };
  const found = (p, t) => { const o = scene(p, t); return o.see === 'none' || o.size < 4 ? { see: 'none', x: 0, size: 0 } : o; };
  const uartOf = (p, s) => (s.mcu?.R.ports || []).find(q => q.on && s.linked(s.net(p, 'U0T'), s.gpioNet(q.prx)));
  const photo = (p, s) => { p._shots = (p._shots || 0) + 1; p._white = s.t; (p._roll ??= []).push(found(p, s.t)); if (p._roll.length > 6) p._roll.shift(); if (Lab.phone?.tgPhoto) Lab.phone.tgPhoto(Lab.camera.shot(p._roll.at(-1)), THINGS[p._roll.at(-1).see]); return p._shots; };

  const cam = PARTS.espcam = {
    name: 'ESP32-CAM (GC2145 camera)', group: 'Boards', pins, pw: ['5V', 'GND', 4.4], uart: { rx: 'U0R', pw: '5V', name: 'ESP32-CAM' }, props: { see: 'red', x: 50, dist: 25, moves: true, baud: 9600 },
    edit: [{ k: 'see', label: 'In front of the camera', opts: Object.keys(THINGS), show: v => THINGS[v] }, { k: 'moves', label: 'It moves by itself', bool: true }, num('x', 'Position (left to right)', 0, 100, 1, '%'), num('dist', 'Distance', 7, 200, 1, 'cm'), { k: 'baud', label: 'Serial speed (baud)', opts: [9600, 19200, 38400, 115200] }],
    info: 'A small camera board. Here it has a ready-made program: it looks for a red, green or blue ball or a person, and 5 times a second it sends one line such as "red 40 28": what it sees, the position from 0 (left) to 100 (right), and the size in %. "none 0 0" means nothing. Wire 5V, GND, U0T to the RX pin of your ESP32 or STM32, and U0R to its TX pin. Your board can send FLASH ON, FLASH OFF or PHOTO. See the picture in the Phone tab, under Camera.',
    els(p, n, push) {
      const g = n('GND'), up = p._pw && !p.dead; push('R', n('5V'), g, { ...R(up ? (p._flash ? 16 : 28) : 200), k: 'i' }); push('R', n('U0R'), g, { ...R(2e5), k: 'rx' });
      if (up) { push('V', n('3V3'), g, { ...V(3.3, .4), k: '3V3' }); push('V', n('U0T'), g, { ...V(3.3, 50), k: 'tx' }); }
    },
    check(p, s) {
      if (p.dead) return false; const v = s.drop(p, '5V', 'GND'); if (v > 6.5) return fail(p, s, `The ESP32-CAM is damaged: ${v.toFixed(0)}V on its 5V pin`); if (v < -1) return fail(p, s, 'The ESP32-CAM is damaged: 5V and GND are swapped');
      if (!p._pw) {
        if (s.t > 5e5 && s.drop(p, '3V3', 'GND') > 3) s.onFault('warn', 'The ESP32-CAM gets only 3.3V. The camera needs more power: use its 5V pin', p);
        p._t0 = null; p._online = false; p._flash = false; p._out = null; return false;
      }
      if (s.net(p, 'IO0') === s.net(p, 'GND')) { p._online = false; p._t0 = s.t; s.onFault('warn', 'IO0 of the ESP32-CAM is connected to GND. That is only for uploading a program, so the camera does not start. Remove that wire', p); return false; }
      p._t0 ??= s.t; if (s.t - p._t0 < 1.5e6) return false; p._online = true; let again = false; const port = uartOf(p, s), ok = port && port.baud === p.props.baud;
      if (port && !ok) s.onFault('warn', `The ESP32-CAM talks at ${p.props.baud} baud, but the sketch uses ${port.baud}. Make them the same`, p);
      const say = m => { if (ok && port.rx.length < 240) port.rx += m + '\n'; };
      for (const m of p._out?.splice(0) || []) { const c = m.trim().toUpperCase(); if (c === 'FLASH ON' || c === 'FLASH OFF') { p._flash = c === 'FLASH ON'; again = true; } else if (c === 'PHOTO') photo(p, s); }
      if (s.t - (p._sent ?? -1e9) >= 2e5) { p._sent = s.t; const f = found(p, s.t); p._line = `${f.see} ${f.x} ${f.size}`; say(p._line); }
      return again;
    },
    act: { photo: () => { const s = Lab.app?.sim(), p = s?.parts.find(q => q.type === 'espcam' && q._online); if (p) photo(p, s); } }, buttons: [['photo', 'Take a photo']],
    live: (p, s) => !s?.V ? '' : !p._pw ? 'No power on the 5V pin' : !p._online ? 'Starting the camera…' : `Sends: ${p._line || ''}${p._flash ? ', flash on' : ''}${p._shots ? `, ${p._shots} photo${p._shots > 1 ? 's' : ''}` : ''}`,
  };
  cam.type = 'espcam'; cam.pin = Object.fromEntries(pins.map(q => [q.n, q])); Lab.camera = { scene, found };

  // ---- 3D model --------------------------------------------------------------------
  if (Lab.MODELS) Lab.MODELS.espcam = {
    top: 1.2, build() {
      const X = T(), G = new X.Group(), col = c => new X.Color(c).convertSRGBToLinear(), mat = (c, o = {}) => new X.MeshStandardMaterial({ color: col(c), roughness: .55, ...o }), steel = () => mat('#cfd3d7', { metalness: .85, roughness: .3 });
      const put = (g, m, x, y, z) => { const o = new X.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; }, box = (w, h, d, m, x, y, z) => put(new X.BoxGeometry(w, h, d), m, x, y, z), cyl = (r, h, m, x, y, z, r2 = r) => put(new X.CylinderGeometry(r2, r, h, 32), m, x, y, z);
      const blk = mat('#1b1d20'), gold = mat('#d9a93a', { metalness: .85, roughness: .32 }); box(16.2, .5, 10.8, mat('#2a2c30'), 6.6, 1, 4.5);
      for (const y of [0, 9]) { box(8, .8, .95, blk, 3.5, .4, y); for (const q of pins) if (q.y === y) box(.24, 3, .24, gold, q.x, .3, y); }
      box(6, .5, 5.8, steel(), 1.9, 1.5, 4.5); // SD card slot, with the camera on top
      box(3.4, 1.5, 3.4, blk, 1.6, 2.5, 4.5); cyl(1.5, 1.3, mat('#17181a', { roughness: .3 }), 1.6, 3.8, 4.5); cyl(1.15, .1, mat('#3a3d42'), 1.6, 4.5, 4.5); cyl(.55, .12, mat('#e0457a', { roughness: .1 }), 1.6, 4.54, 4.5);
      box(4.4, .08, 3, mat('#24262a'), 5, 1.95, 4.5).rotation.z = -.1; box(1.7, .7, 7, mat('#e9e4d6'), 8, 1.6, 4.5); box(.5, .3, 6.6, mat('#3a2f28'), 8.6, 2, 4.5);
      const led = box(1, .4, 1, mat('#f3e27a', { emissive: col('#fff6c8'), emissiveIntensity: 0 }), 9.6, 1.45, 8.6), red = box(.5, .25, .35, mat('#4a1512', { emissive: col('#ff3020'), emissiveIntensity: 0 }), 10.6, 1.4, 1);
      for (let i = 0; i < 6; i++) box(.45, .3, .7, blk, 10.4 + (i % 3) * .8, 1.4, 3 + (i > 2 ? 1.6 : 0)); box(1.3, .4, 1.3, blk, 6.2, 1.45, 1.2);
      const c = document.createElement('canvas'); c.width = 810; c.height = 540; const g = c.getContext('2d'); g.scale(50, 50); g.translate(1.5, .9); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = (s, x, y, size, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(.05, .05); g.font = `600 ${size * 20}px Chivo, Arial, sans-serif`; g.fillText(s, 0, 0); g.restore(); };
      for (const q of pins) text(q.n.replace(/^GND\d/, 'GND'), q.x, q.y ? 7.75 : 1.25, .36, -Math.PI / 2); text('ESP32-CAM', 13.2, 4.5, 1.25, -Math.PI / 2);
      const tx = new X.CanvasTexture(c); tx.encoding = X.sRGBEncoding; tx.anisotropy = 8; const pr = put(new X.PlaneGeometry(16.2, 10.8), new X.MeshStandardMaterial({ map: tx, transparent: true, roughness: .7 }), 6.6, 1.27, 4.5); pr.rotation.x = -Math.PI / 2; pr.castShadow = false;
      // the thing in front of the lens: only there while the lab runs
      const thing = new X.Group(), m = mat('#e0332b', { roughness: .3 }), ball = new X.Mesh(new X.SphereGeometry(1.7, 28, 18), m), body = new X.Mesh(new X.CylinderGeometry(.9, 1.3, 3, 20), mat('#3565c9')), head = new X.Mesh(new X.SphereGeometry(.95, 20, 14), mat(HEX.person)); body.position.y = 1.5; head.position.y = 3.8;
      const person = new X.Group(); person.add(body, head); thing.add(ball, person); thing.traverse(o => { o.castShadow = true; o.userData.noPick = true; }); thing.visible = false; G.userData = { led, red, thing, ball, person, m, col };
      G.userData.add = () => { if (!thing.parent) G.add(thing); }; return G;
    },
    upd(G, p, s) {
      const u = G.userData, up = s && p._online; u.led.material.emissiveIntensity = up && (p._flash || s.t - (p._white ?? -1e9) < 1.5e5) ? 2.2 : 0; u.red.material.emissiveIntensity = s && p._pw ? 1.4 : 0;
      const o = s && scene(p, s.t), on = !!s && o.see !== 'none'; if (on) { u.add(); u.ball.visible = o.see !== 'person'; u.person.visible = !u.ball.visible; if (HEX[o.see]) u.m.color.copy(u.col(HEX[o.see])); u.thing.position.set(1.6 + (o.x - 50) / 50 * (3 + p.props.dist * .05), 8 + p.props.dist * .06, 4.5); } u.thing.visible = on;
    },
  };

  // ---- the two test projects -----------------------------------------------------------
  const C = { r: '#d3302f', k: '#23262a', y: '#e8b800', g: '#2e9e4f', b: '#2b6fd6', o: '#ee7a1a', p: '#8a4fc2' };
  const make = (parts, wires, code) => () => ({ parts: parts.map(([id, type, x, y, props]) => ({ id, type, x, y, rot: 0, props: { ...props } })), wires: wires.map(([a, b, c], i) => { const f = q => { const k = q.indexOf('.'); return k < 0 ? ['bb', q] : [q.slice(0, k), q.slice(k + 1)]; }; return { id: 'w' + i, a: f(a), b: f(b), color: C[c] }; }), code: code.trim() + '\n' });
  const READ = String.raw`
// Reads one line from the camera, for example "red 40 28"
bool readCamera() {
  if (!CAM.available()) return false;
  String line = CAM.readStringUntil('\n');
  line.trim();
  int a = line.indexOf(' ');
  int b = line.lastIndexOf(' ');
  if (a < 0 || b <= a) return false;
  what = line.substring(0, a);              // red, green, blue, person or none
  position = line.substring(a + 1, b).toInt();  // 0 = left, 100 = right
  size = line.substring(b + 1).toInt();         // % of the picture
  return true;
}
`;
  const i = Lab.EXAMPLES.findIndex(e => /^Line follower/.test(e.name)) + 1;
  Lab.EXAMPLES.splice(i, 0, { name: 'ESP32-CAM test with ESP32: servo follows the ball', phone: 'cam', make: make([
    ['bb', 'board', 0, 0], ['esp', 'esp32', 1, 4], ['cam', 'espcam', 22, 4, { see: 'red', moves: true, dist: 25 }], ['oled', 'oled', 21, 21], ['servo', 'servo', 54, 22],
  ], [['a2', 'T+2', 'r'], ['a3', 'T-3', 'k'], ['j2', 'B+2', 'r'], ['j3', 'B-3', 'k'],
    ['a23', 'T+23', 'r'], ['a24', 'T-25', 'k'], ['j29', 'j7', 'y'], ['j28', 'j8', 'g'],
    ['B-19', 'oled.GND', 'k'], ['B+22', 'oled.VCC', 'r'], ['j15', 'oled.SCL', 'y'], ['j12', 'oled.SDA', 'g'], ['T-55', 'servo.GND', 'k'], ['T+56', 'servo.VCC', 'r'], ['a4', 'servo.SIG', 'o']], String.raw`
// ESP32-CAM test with an ESP32
// The camera finds the ball. The servo turns to follow it.
// Wires: camera U0T -> GPIO 16 (RX2), camera U0R -> GPIO 17 (TX2), 5V, GND
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ESP32Servo.h>

#define CAM Serial2
Adafruit_SSD1306 display(128, 64, &Wire, -1);
Servo servo;

String what = "none";
int position = 0;
int size = 0;
` + READ + String.raw`
void showOled() {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("ESP32-CAM sees:");
  display.setTextSize(2);
  display.setCursor(0, 14);
  display.print(what);
  display.drawRect(0, 40, 128, 14, SSD1306_WHITE);
  if (what != "none") display.fillRect(map(position, 0, 100, 2, 116), 42, 10, 10, SSD1306_WHITE);
  display.display();
}

void setup() {
  Serial.begin(115200);
  CAM.begin(9600, SERIAL_8N1, 16, 17);
  servo.attach(13);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  Serial.println("Waiting for the camera...");
}

void loop() {
  if (readCamera()) {
    Serial.println(what + "  position " + String(position) + "  size " + String(size));
    if (what != "none") servo.write(map(position, 0, 100, 160, 20));
    showOled();
  }
  delay(10);
}`) }, { name: 'ESP32-CAM test with STM32: colour lamps', phone: 'cam', make: make([
    ['bb', 'board', 0, 0], ['stm', 'stm32', 1, 6, { usb: true }], ['cam', 'espcam', 26, 4, { see: 'green', moves: false, x: 50, dist: 25 }], ['r1', 'resistor', 44, 5, { r: 220 }], ['red', 'led', 48, 4, { color: 'red' }], ['r2', 'resistor', 51, 5, { r: 220 }], ['green', 'led', 55, 4, { color: 'green' }], ['r3', 'resistor', 44, 12, { r: 100 }], ['blue', 'led', 48, 13, { color: 'blue' }], ['btn', 'button', 52, 7],
  ], [['j19', 'T+20', 'r'], ['a2', 'T-3', 'k'], ['a27', 'T+27', 'r'], ['a28', 'T-28', 'k'], ['j33', 'j8', 'y'], ['j32', 'j7', 'g'],
    ['j2', 'a45', 'r'], ['a50', 'T-50', 'k'], ['j3', 'a52', 'g'], ['a57', 'T-57', 'k'], ['j4', 'j45', 'b'], ['j50', 'B-50', 'k'], ['T-46', 'B-46', 'k'], ['j5', 'j53', 'p'], ['j55', 'B-55', 'k']], String.raw`
// ESP32-CAM test with an STM32 Blue Pill
// The lamp with the colour of the ball turns on. The button takes a photo.
// Wires: camera U0T -> PA10 (RX1), camera U0R -> PA9 (TX1), 5V, GND
#define CAM Serial1
#define RED_LED PB12
#define GREEN_LED PB13
#define BLUE_LED PB14
#define BUTTON PB15

String what = "none";
int position = 0;
int size = 0;
int lastButton = HIGH;
` + READ + String.raw`
void setup() {
  Serial.begin(115200);
  CAM.begin(9600);
  pinMode(RED_LED, OUTPUT);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(BLUE_LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.println("Waiting for the camera...");
}

void loop() {
  if (readCamera()) {
    digitalWrite(RED_LED, what == "red");
    digitalWrite(GREEN_LED, what == "green");
    digitalWrite(BLUE_LED, what == "blue");
    Serial.println(what + "  position " + String(position) + "  size " + String(size));
  }

  int button = digitalRead(BUTTON);
  if (button == LOW && lastButton == HIGH) {
    CAM.println("PHOTO");
    Serial.println("Photo!");
  }
  lastButton = button;
  delay(10);
}`) });

  // paints what the camera sees
  function draw(g, w, h, o, flash, label) {
    const k = flash ? 1.25 : 1, sh = (c, f = k) => { const n = parseInt(c.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, Math.round(v * f))).join()})`; };
    let q = g.createLinearGradient(0, 0, 0, h * .7); q.addColorStop(0, sh('#8f9ba3')); q.addColorStop(1, sh('#b9c0c2')); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = sh('#7a6a58'); g.fillRect(0, h * .7, w, h * .3); g.fillStyle = sh('#5f5245'); for (let i = -4; i < 9; i++) { g.beginPath(); g.moveTo(w / 2 + (i - 2) * w * .1, h * .7); g.lineTo(w / 2 + (i - 2) * w * .3, h); g.lineTo(w / 2 + (i - 2) * w * .3 + 2, h); g.fill(); } g.fillStyle = sh('#cfe3ee'); g.fillRect(w * .68, h * .12, w * .2, h * .3);
    if (o.see === 'none') return; const d = Math.max(4, o.size / 100 * h * 1.1), x = o.x / 100 * w; let bx, by, bw, bh;
    if (o.see === 'person') { const H = Math.min(d, h * .9), y = h * .97 - H; g.fillStyle = sh('#3565c9'); g.beginPath(); g.ellipse(x, y + H * .72, H * .24, H * .42, 0, 0, 7); g.fill(); g.fillStyle = sh(HEX.person); g.beginPath(); g.arc(x, y + H * .17, H * .16, 0, 7); g.fill(); [bx, by, bw, bh] = [x - H * .26, y, H * .52, H]; }
    else { const r = d / 2, y = h * .6; q = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); q.addColorStop(0, sh(HEX[o.see], k * 1.7)); q.addColorStop(1, sh(HEX[o.see])); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y + r, r, r * .2, 0, 0, 7); g.fill(); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); [bx, by, bw, bh] = [x - r, y - r, 2 * r, 2 * r]; }
    if (label && o.size >= 4) { g.strokeStyle = '#ffe14a'; g.lineWidth = 2; g.strokeRect(bx - 3, by - 3, bw + 6, bh + 6); g.font = '600 13px Chivo, Arial, sans-serif'; const s = `${o.see} ${o.x} ${o.size}`, tw = g.measureText(s).width + 10, lx = Math.max(0, Math.min(w - tw, bx - 3)), ly = Math.max(0, by - 23); g.fillStyle = '#ffe14a'; g.fillRect(lx, ly, tw, 19); g.fillStyle = '#1a1b1d'; g.textBaseline = 'middle'; g.fillText(s, lx + 5, ly + 10); }
  }
  Lab.camera.shot = o => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; draw(c.getContext('2d'), 640, 480, o, true); return c; };
  // Telegram commands that the camera answers by itself, because it has its own Wi-Fi. A photo reaches the chat through Lab.phone.tgPhoto.
  Lab.camera.command = (text, say) => {
    const s = Lab.app.sim(), p = s.parts.find(q => q.type === 'espcam'), c = text.trim().toLowerCase().replace(/@\w+/, ''); if (!p) return false;
    const known = /^\/(photo|flash( on| off)?|camera)$/.test(c), alone = !s.parts.some(q => q.type === 'nodemcu'); if (!known && !alone) return false;
    if (p.dead) say('The camera is damaged.'); else if (!p._pw) say('The camera has no power. Wire its 5V and GND pins.'); else if (!p._online) say('The camera is still starting. Try again in 2 seconds.');
    else if (c === '/photo') photo(p, s);
    else if (/^\/flash/.test(c)) { p._flash = c.endsWith(' on') || (!c.endsWith(' off') && !p._flash); s.changed(); say(p._flash ? 'Flash is on.' : 'Flash is off.'); }
    else if (c === '/status' || c === '/camera') { const f = found(p, s.t); say(f.see === 'none' ? 'I see nothing.' : `I see: ${THINGS[f.see].toLowerCase()} | Position: ${f.x}% from the left | Size: ${f.size}% of the picture`); }
    else say('Commands: /photo | /flash | /status'); return true;
  };

  // ---- the picture in the Phone tab -----------------------------------------------------
  const $ = q => document.querySelector(q); if ($('#ph-cam')) ui();
  function ui() {
    const cv = $('#camview'), roll = $('#camroll'), box = $('#camset'); let shots = -1, was = '';
    const get = () => { const s = Lab.app?.sim(); return [s?.parts.find(p => p.type === 'espcam'), s]; };
    $('#camsee').innerHTML = Object.entries(THINGS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
    function tick() {
      if ($('#ph-cam').hidden || $('#phone').hidden) return; const [p, s] = get(), run = Lab.app?.running(), on = run && p?._online, st = $('#camst');
      st.textContent = !p ? 'No ESP32-CAM on the bench.' : !run ? 'Press Run first.' : p.dead ? 'The camera is damaged.' : !p._pw ? 'The camera has no power. Wire its 5V and GND pins.' : on ? 'Camera online' : 'Starting the camera…'; st.classList.toggle('ok', !!on); box.disabled = !p; $('#camshot').disabled = $('#camflash').disabled = !on;
      const g = cv.getContext('2d'), w = cv.width, h = cv.height; if (on) { draw(g, w, h, scene(p, s.t), p._flash || s.t - (p._white ?? -1e9) < 1.5e5, true); } else { g.fillStyle = '#0b0d0f'; g.fillRect(0, 0, w, h); g.fillStyle = '#8b949c'; g.font = '600 15px Chivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('No picture', w / 2, h / 2); g.textAlign = 'left'; }
      if (!p) return; const key = JSON.stringify(p.props); if (key !== was) { was = key; const q = p.props; $('#camsee').value = q.see; $('#cammove').checked = q.moves; for (const [i, k] of [['#camx', 'x'], ['#camd', 'dist']]) if (document.activeElement !== $(i)) $(i).value = q[k]; $('#camx').disabled = q.moves; }
      $('#camflash').textContent = p._flash ? 'Flash off' : 'Flash on';
      if ((p._shots || 0) !== shots) { shots = p._shots || 0; roll.replaceChildren(...(p._roll || []).slice().reverse().map((o, i) => { const c = document.createElement('canvas'); c.width = 96; c.height = 72; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Photo ' + (shots - i)); draw(c.getContext('2d'), 96, 72, o, true); return c; })); }
    }
    setInterval(tick, 80);
    const set = (k, v) => { const [p] = get(); if (!p) return; p.props[k] = v; Lab.app.save?.(); };
    $('#camsee').onchange = e => set('see', e.target.value); $('#cammove').onchange = e => { const [p, s] = get(); if (p && !e.target.checked) p.props.x = scene(p, s.t).x; set('moves', e.target.checked); };
    $('#camx').oninput = e => set('x', +e.target.value); $('#camd').oninput = e => set('dist', +e.target.value);
    $('#camshot').onclick = () => { const [p, s] = get(); if (p?._online) photo(p, s); }; $('#camflash').onclick = () => { const [p, s] = get(); if (p?._online) { p._flash = !p._flash; s.changed(); } };
  }
}
