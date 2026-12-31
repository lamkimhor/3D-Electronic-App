// The ESP32 side: pins, clock, Arduino core functions, and the libraries the sketch can include.
{
  const Lab = globalThis.Lab;
  const FONT = Lab.FONT;
  // what differs between the boards the lab can run
  Lab.BOARDS = {
    esp32: { name: 'ESP32', v: 3.3, bits: 12, pull: 45e3, sda: 21, scl: 22, spi: { SCK: 18, MOSI: 23, MISO: 19 }, outIn: [34, 35, 36, 39], adc: [32, 33, 34, 35, 36, 39, 0, 2, 4, 12, 13, 14, 15, 25, 26, 27], pin: 'GPIO', wifi: true,
      consts: { A0: 36, A3: 39, A4: 32, A5: 33, A6: 34, A7: 35, SDA: 21, SCL: 22, LED_BUILTIN: 2, SS: 5, MOSI: 23, MISO: 19, SCK: 18 } },
    uno: { name: 'Arduino Uno', v: 5, bits: 10, pull: 35e3, sda: 18, scl: 19, spi: { SCK: 13, MOSI: 11, MISO: 12 }, outIn: [], adc: [14, 15, 16, 17, 18, 19], pwm: [3, 5, 6, 9, 10, 11], pin: 'pin', wifi: false,
      consts: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21, SDA: 18, SCL: 19, LED_BUILTIN: 13, SS: 10, MOSI: 11, MISO: 12, SCK: 13 } },
    mega: { name: 'Arduino Mega', v: 5, bits: 10, pull: 35e3, sda: 20, scl: 21, spi: { SCK: 52, MOSI: 51, MISO: 50 }, outIn: [], adc: Array.from({ length: 16 }, (_, i) => 54 + i), pwm: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46], pin: 'pin', wifi: false, uart: { 1: [19, 18], 2: [17, 16], 3: [15, 14] },
      consts: { ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['A' + i, 54 + i])), SDA: 20, SCL: 21, LED_BUILTIN: 13, SS: 53, MOSI: 51, MISO: 50, SCK: 52 } },
  };
  Lab.BOARDS.esp32.uart = { 2: [16, 17] };
  const str = v => String(v ?? '');
  const fmt = (v, t, o) => {
    if (t === 'char') return String.fromCharCode(v);
    if (typeof v === 'string') return v;
    if (t === 'float') return Number.isNaN(v) ? 'nan' : !Number.isFinite(v) ? (v < 0 ? '-inf' : 'inf') : Number(v).toFixed(o ?? 2);
    if (o === 16 || o === 2 || o === 8) return (v >>> 0).toString(o).toUpperCase();
    return str(v);
  };
  const cs = a => { let s = ''; for (const c of a) { if (!c) break; s += String.fromCharCode(c); } return s; };
  const sprintf = (f, ...a) => {
    let i = 0;
    return f.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?(?:hh|h|ll|l|z)?([diuscfFeEgxXop%])/g, (m, fl, w, pr, c) => {
      if (c === '%') return '%';
      if (w === '*') w = a[i++];
      let v = a[i++], s;
      if (c === 's') { s = str(v); if (pr !== undefined) s = s.slice(0, +pr); }
      else if (c === 'c') s = String.fromCharCode(v);
      else if (/[fF]/.test(c)) s = Number.isNaN(+v) ? 'nan' : (+v).toFixed(pr ?? 6);
      else if (/[eE]/.test(c)) s = (+v).toExponential(pr ?? 6);
      else if (c === 'g') s = String(+v);
      else if (/[xXp]/.test(c)) { s = (v >>> 0).toString(16); if (c === 'X') s = s.toUpperCase(); }
      else if (c === 'o') s = (v >>> 0).toString(8);
      else s = String(c === 'u' && v < 0 ? v >>> 0 : Math.trunc(v));
      if (fl.includes('+') && v >= 0 && /[dife]/.test(c)) s = '+' + s;
      w = +w || 0;
      if (fl.includes('-')) return s.padEnd(w);
      if (fl.includes('0') && !/[sc]/.test(c)) { const neg = /^[+-]/.test(s) ? s[0] : ''; return neg + s.slice(neg.length).padStart(w - neg.length, '0'); }
      return s.padStart(w);
    });
  };
  const mut = f => Object.assign(f, { mut: true }), txt = f => Object.assign(f, { t: 'String' }), flt = f => Object.assign(f, { t: 'float' });
  const STR = {
    length: s => s.length, charAt: Object.assign((s, i) => s.charCodeAt(i) || 0, { t: 'char' }),
    substring: txt((s, a, b) => s.substring(a, b)), c_str: txt(s => s),
    indexOf: (s, x, f) => s.indexOf(x, f), lastIndexOf: (s, x) => s.lastIndexOf(x),
    toInt: s => (parseInt(s, 10) || 0) | 0, toFloat: flt(s => parseFloat(s) || 0),
    equals: (s, x) => +(s === x), equalsIgnoreCase: (s, x) => +(s.toLowerCase() === x.toLowerCase()),
    startsWith: (s, x) => +s.startsWith(x), endsWith: (s, x) => +s.endsWith(x), isEmpty: s => +!s, compareTo: (s, x) => (s < x ? -1 : +(s > x)),
    trim: mut(s => s.trim()), toUpperCase: mut(s => s.toUpperCase()), toLowerCase: mut(s => s.toLowerCase()),
    replace: mut((s, a, b) => s.split(a).join(b)), remove: mut((s, i, n) => s.slice(0, i) + (n === undefined ? '' : s.slice(i + n))),
    concat: mut((s, x) => s + str(x)), toString: txt(s => s),
  };

  class Print {
    println(s = '') { this.print(s); this.print('\r\n'); }
    printf(...a) { this.print(sprintf(...a)); }
    write(s) { this.print(s); }
    flush() {}
  }
  class HardwareSerial extends Print {
    constructor(R) { super(); this.R = R; this.on = false; this.rx = ''; }
    begin(b) { this.on = true; this.baud = b; }
    end() { this.on = false; }
    print(s) { s = str(s); if (this.on) { this.R.M.t += s.length * 1e7 / (this.baud || 115200) / 40; this.R.out(s); } }
    available() { return this.rx.length; }
    read() { if (!this.rx) return -1; const c = this.rx.charCodeAt(0); this.rx = this.rx.slice(1); return c; }
    peek() { return this.rx ? this.rx.charCodeAt(0) : -1; }
    readString() { const s = this.rx; this.rx = ''; return s; }
    readStringUntil(c) { const i = this.rx.indexOf(typeof c === 'number' ? String.fromCharCode(c) : c), s = i < 0 ? this.rx : this.rx.slice(0, i); this.rx = i < 0 ? '' : this.rx.slice(i + 1); return s; }
    parseInt() { const m = /-?\d+/.exec(this.rx); this.rx = m ? this.rx.slice(m.index + m[0].length) : ''; return m ? +m[0] | 0 : 0; }
    parseFloat() { const m = /-?\d*\.?\d+/.exec(this.rx); this.rx = m ? this.rx.slice(m.index + m[0].length) : ''; return m ? +m[0] : 0; }
    setTimeout() {}
  }
  // A second serial port. What it sends reaches a NodeMCU when the wires go TX to RX.
  class SerialPort extends HardwareSerial {
    constructor(R, rx, tx, n) { super(R); Object.assign(this, { prx: rx, ptx: tx, n, buf: '' }); (R.ports ??= []).push(this); }
    begin(b, cfg, rx, tx) {
      if (rx !== undefined && tx !== undefined) { this.prx = rx; this.ptx = tx; }
      if (this.prx === undefined) { this.R.warn('uart' + this.n, `The ${this.R.B.name} has no Serial${this.n}`); return; }
      this.baud = b || 9600; this.on = true; this.R.drive(this.ptx, { val: 1, duty: null });
    }
    peer() { const s = this.R.sim; return s.parts.find(d => { const u = Lab.PARTS[d.type].uart; return u && !d.dead && s.linked(s.net(d, u.rx), s.gpioNet(this.ptx)); }); }
    print(s) {
      s = str(s); if (!this.on) return; this.R.M.t += s.length * 1e7 / this.baud / 4; this.buf += s; const l = this.buf.split('\n'); this.buf = l.pop(); if (!l.length) return;
      const d = this.peer(); if (!d) return this.R.warn('nm' + this.n, `Serial${this.n ?? ''} sends on ${this.R.B.pin} ${this.ptx}, but no NodeMCU or ESP32-CAM has its RX pin there`); const u = Lab.PARTS[d.type].uart;
      if (this.R.sim.volts(this.R.sim.nodeOf(d, u.pw)) < 4) return this.R.warn('nmp', `The ${u.name} has no power. Connect 5V to its ${u.pw} pin and GND to GND`);
      if (d.props.baud !== this.baud) return this.R.warn('nmb', `The ${u.name} talks at ${d.props.baud} baud, but the sketch uses ${this.baud}. Make them the same`);
      for (const x of l) if (x.trim()) (d._out ??= []).push(x.replace(/\r$/, ''));
    }
  }
  class SoftwareSerial extends SerialPort { constructor(R, rx, tx) { super(R, rx, tx); } }
  class TwoWire {
    constructor(R) { this.R = R; this.sda = R.B.sda; this.scl = R.B.scl; }
    begin(a, b) { if (a !== undefined && b !== undefined) { this.sda = a; this.scl = b; } return 1; }
    setClock() {} setPins(a, b) { this.sda = a; this.scl = b; return 1; }
    beginTransmission(a) { this.a = a; }
    write() { return 1; }
    endTransmission() { this.R.M.t += 100; return this.R.i2c(this.a) ? 0 : 2; }
  }

  class Adafruit_SSD1306 extends Print {
    constructor(R, w = 128, h = 64) { super(); Object.assign(this, { R, w, h, x: 0, y: 0, sz: 1, c: 1, bg: -1, wrap: 1, rot: 0, buf: new Uint8Array(w * h) }); }
    begin(v, a = 0x3C) { this.a = a; const d = this.R.i2c(a, 'oled'); this.ok = !!d; if (d) { this.dev = d; } else this.R.warn('i2c' + a, `No OLED answered at address 0x${a.toString(16).toUpperCase()}. Check VCC, GND, SDA (GPIO ${this.R.Wire.sda}) and SCL (GPIO ${this.R.Wire.scl})`); return +this.ok; }
    display() { this.R.M.t += 12000; const d = this.R.i2c(this.a, 'oled'); if (d && this.ok) { d._px = this.buf.slice(); d._inv = this.inv; d._dirty = true; } }
    clearDisplay() { this.buf.fill(0); }
    invertDisplay(i) { this.inv = !!i; if (this.dev) { this.dev._inv = this.inv; this.dev._dirty = true; } }
    dim() {} cp437() {} setTextWrap(w) { this.wrap = w; }
    setRotation(r) { this.rot = r & 3; }
    width() { return this.rot & 1 ? this.h : this.w; } height() { return this.rot & 1 ? this.w : this.h; }
    setTextSize(s) { this.sz = Math.max(1, s | 0); } setTextColor(c, b = -1) { this.c = c; this.bg = b; } setCursor(x, y) { this.x = x | 0; this.y = y | 0; }
    getCursorX() { return this.x; } getCursorY() { return this.y; }
    drawPixel(x, y, c) {
      x |= 0; y |= 0; const { w, h } = this;
      if (this.rot === 1) [x, y] = [w - 1 - y, x]; else if (this.rot === 2) [x, y] = [w - 1 - x, h - 1 - y]; else if (this.rot === 3) [x, y] = [y, h - 1 - x];
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = y * w + x; this.buf[i] = c === 2 ? 1 - this.buf[i] : c ? 1 : 0;
    }
    print(s) {
      for (const ch of str(s)) {
        if (ch === '\n') { this.x = 0; this.y += 8 * this.sz; continue; }
        if (ch === '\r') continue;
        if (this.wrap && this.x + 6 * this.sz > this.width()) { this.x = 0; this.y += 8 * this.sz; }
        const k = (ch === '°' ? 248 : ch.charCodeAt(0) & 255) * 5;
        for (let i = 0; i < 6; i++) { const b = i < 5 ? FONT[k + i] : 0; for (let j = 0; j < 8; j++) { const on = b >> j & 1; if (on) this.fillRect(this.x + i * this.sz, this.y + j * this.sz, this.sz, this.sz, this.c); else if (this.bg >= 0) this.fillRect(this.x + i * this.sz, this.y + j * this.sz, this.sz, this.sz, this.bg); } }
        this.x += 6 * this.sz;
      }
    }
    fillScreen(c) { this.fillRect(0, 0, this.width(), this.height(), c); }
    fillRect(x, y, w, h, c) { x |= 0; y |= 0; w = Math.min(w | 0, 300); h = Math.min(h | 0, 300); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.drawPixel(x + i, y + j, c); }
    drawFastHLine(x, y, w, c) { this.fillRect(x, y, w, 1, c); } drawFastVLine(x, y, h, c) { this.fillRect(x, y, 1, h, c); }
    drawRect(x, y, w, h, c) { this.fillRect(x, y, w, 1, c); this.fillRect(x, y + h - 1, w, 1, c); this.fillRect(x, y + 1, 1, h - 2, c); this.fillRect(x + w - 1, y + 1, 1, h - 2, c); }
    drawLine(a, b, x, y, c) { a |= 0; b |= 0; x |= 0; y |= 0; const dx = Math.abs(x - a), dy = -Math.abs(y - b), sx = a < x ? 1 : -1, sy = b < y ? 1 : -1; let e = dx + dy; for (let n = 0; n < 2000; n++) { this.drawPixel(a, b, c); if (a === x && b === y) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; a += sx; } if (e2 <= dx) { e += dx; b += sy; } } }
    round(x0, y0, w, h, r, c, fill) { // shared by circles and rounded rectangles
      r = Math.min(r | 0, w >> 1, h >> 1);
      const inside = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return false; const cx = x < r ? r : x > w - 1 - r ? w - 1 - r : x, cy = y < r ? r : y > h - 1 - r ? h - 1 - r : y; return (x - cx) ** 2 + (y - cy) ** 2 <= (r + .4) ** 2; };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y) && (fill || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) this.drawPixel(x0 + x, y0 + y, c);
    }
    drawCircle(x, y, r, c) { this.round((x | 0) - r, (y | 0) - r, 2 * r + 1, 2 * r + 1, r, c); } fillCircle(x, y, r, c) { this.round((x | 0) - r, (y | 0) - r, 2 * r + 1, 2 * r + 1, r, c, 1); }
    drawRoundRect(x, y, w, h, r, c) { this.round(x | 0, y | 0, w | 0, h | 0, r, c); } fillRoundRect(x, y, w, h, r, c) { this.round(x | 0, y | 0, w | 0, h | 0, r, c, 1); }
    drawTriangle(a, b, c, d, e, f, k) { this.drawLine(a, b, c, d, k); this.drawLine(c, d, e, f, k); this.drawLine(e, f, a, b, k); }
    fillTriangle(a, b, c, d, e, f, k) { const s = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry); for (let y = Math.min(b, d, f) | 0; y <= Math.max(b, d, f); y++) for (let x = Math.min(a, c, e) | 0; x <= Math.max(a, c, e); x++) { const u = s(x, y, a, b, c, d), v = s(x, y, c, d, e, f), w = s(x, y, e, f, a, b); if (!((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0))) this.drawPixel(x, y, k); } }
    drawBitmap(x, y, m, w, h, c) { const bw = (w + 7) >> 3; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (m[j * bw + (i >> 3)] & (128 >> (i & 7))) this.drawPixel(x + i, y + j, c); }
  }
  class LiquidCrystal_I2C extends Print {
    constructor(R, a = 0x27, c = 16, r = 2) { super(); Object.assign(this, { R, a, c, r, x: 0, y: 0, lit: false, g: {} }); this.m = Array.from({ length: r }, () => Array(40).fill(32)); }
    init() { const d = this.R.i2c(this.a, 'lcd'); this.ok = !!d; if (!d) this.R.warn('i2c' + this.a, `No LCD answered at address 0x${this.a.toString(16).toUpperCase()}. Check VCC (needs 5V from VIN), GND, SDA and SCL`); this.push(); }
    begin() { this.init(); }
    push() { this.R.M.t += 300; const d = this.ok && this.R.i2c(this.a, 'lcd'); if (d) { d._tx = this.m.map(r => r.slice(0, 20)); d._lit = this.lit; d._cg = this.g; d._dirty = true; } }
    backlight() { this.lit = true; this.push(); } noBacklight() { this.lit = false; this.push(); }
    clear() { this.R.M.t += 1700; this.m.forEach(r => r.fill(32)); this.x = this.y = 0; this.push(); } home() { this.x = this.y = 0; }
    setCursor(x, y) { this.x = x | 0; this.y = Math.min(this.r - 1, Math.max(0, y | 0)); }
    createChar(n, a) { this.g[n & 7] = a.slice(0, 8); this.push(); }
    print(s) { for (const ch of str(s)) { if (ch === '\n' || ch === '\r') continue; if (this.x >= 0 && this.x < 40) this.m[this.y][this.x] = ch === '°' ? 223 : ch.charCodeAt(0) & 255; this.x++; } this.push(); }
    cursor() {} noCursor() {} blink() {} noBlink() {} display() {} noDisplay() {}
  }
  class Servo {
    constructor(R) { this.R = R; this.v = 90; }
    attach(p) { this.p = p; this.set(); return 1; } attached() { return +(this.p !== undefined); } setPeriodHertz() {}
    set() { if (this.p !== undefined) this.R.drive(this.p, { servo: this.v, duty: (544 + this.v / 180 * 1856) / 20000, pf: 50 }); }
    write(v) { this.v = v > 200 ? (v - 544) / 1856 * 180 : v; this.v = Math.max(0, Math.min(180, this.v)); this.set(); }
    writeMicroseconds(u) { this.v = Math.max(0, Math.min(180, (u - 544) / 1856 * 180)); this.set(); }
    read() { return Math.round(this.v); } detach() { if (this.p !== undefined) this.R.drive(this.p, { servo: null, duty: null, val: 0 }); this.p = undefined; }
  }
  class DHT {
    constructor(R, p) { this.R = R; this.p = p; }
    begin() {}
    get(k) { this.R.M.t += 2500; const d = this.R.sim.deviceOn('dht', 'DATA', this.p); if (!d || this.R.sim.supply(d) < 2.8) { this.R.warn('dht', `No answer from a DHT22 on GPIO ${this.p}. Check its power and data wires`); return NaN; } return Math.round((d.props[k] + (Math.random() - .5) * .2) * 10) / 10; }
    readTemperature(f) { const t = this.get('temp'); return f ? t * 1.8 + 32 : t; } readHumidity() { return this.get('hum'); }
    computeHeatIndex(t, h, f = 1) { if (!f) t = t * 1.8 + 32; let i = .5 * (t + 61 + (t - 68) * 1.2 + h * .094); if (i > 79) i = -42.379 + 2.04901523 * t + 10.14333127 * h - .22475541 * t * h - .00683783 * t * t - .05481717 * h * h + .00122874 * t * t * h + .00085282 * t * h * h - .00000199 * t * t * h * h; return f ? i : (i - 32) / 1.8; }
  }
  class Adafruit_NeoPixel {
    constructor(R, n = 8, p = 5) { Object.assign(this, { R, n, p, b: 255, px: new Uint32Array(n) }); }
    begin() {} setBrightness(b) { this.b = b & 255; } clear() { this.px.fill(0); } numPixels() { return this.n; }
    Color(r, g, b) { return ((r & 255) << 16 | (g & 255) << 8 | b & 255) >>> 0; }
    ColorHSV(h, s = 255, v = 255) { h = (h & 65535) / 65536 * 6; const f = k => { const x = (k + h) % 6; return Math.round(v * (1 - s / 255 * Math.max(0, Math.min(1, x, 4 - x)))); }; return this.Color(f(5), f(3), f(1)); }
    gamma32(c) { const g = v => Math.round((v / 255) ** 2.6 * 255); return this.Color(g(c >> 16 & 255), g(c >> 8 & 255), g(c & 255)); }
    setPixelColor(i, r, g, b) { if (i >= 0 && i < this.n) this.px[i] = g === undefined ? r : this.Color(r, g, b); } getPixelColor(i) { return this.px[i] || 0; }
    fill(c, a = 0, n = this.n) { for (let i = a; i < a + (n || this.n); i++) this.setPixelColor(i, c); }
    show() {
      this.R.M.t += 30 * this.n + 60;
      const d = this.R.sim.deviceOn('neopixel', 'DIN', this.p);
      if (!d) return this.R.warn('neo', `No NeoPixel strip has its DIN on GPIO ${this.p}`);
      if (this.R.sim.supply(d) < 3) return this.R.warn('neo', 'The NeoPixel strip has no power');
      d._c = Array.from({ length: 8 }, (_, i) => { const c = this.px[i] || 0; return [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => v * this.b / 255); });
      this.R.sim.changed();
    }
  }

  class Stepper {
    constructor(R, n, a, b, c, d) { Object.assign(this, { R, n: n || 2048, p: [a, b, c, d].filter(x => x !== undefined), us: 6e7 / (n || 2048) / 10, k: 0 }); for (const g of this.p) R.pinMode(g, 1); }
    setSpeed(rpm) { this.us = 6e7 / this.n / Math.max(.01, rpm); }
    *step(n) { const d = n > 0 ? 1 : -1; for (let i = 0; i < Math.abs(n | 0); i++) { this.R.wait(this.us); yield; this.k = (this.k + d + 4) % 4; const b = [[1, 0, 1, 0], [0, 1, 1, 0], [0, 1, 0, 1], [1, 0, 0, 1]][this.k]; if (this.p.length === 2) { this.R.digitalWrite(this.p[0], [0, 1, 1, 0][this.k]); this.R.digitalWrite(this.p[1], [1, 1, 0, 0][this.k]); } else this.p.forEach((g, j) => this.R.digitalWrite(g, b[j])); } }
  }
  class Keypad {
    constructor(R, map, rows, cols, nr, nc) { Object.assign(this, { R, map, rows: rows.slice(0, nr || rows.length), cols: cols.slice(0, nc || cols.length), last: 0, hold: 0 }); for (const g of this.rows) R.pinMode(g, 2); for (const g of this.cols) R.pinMode(g, 2); }
    scan() {
      const s = this.R.sim;
      for (const d of s.parts) {
        if (d.type !== 'keypad' || d._key == null) continue;
        const ri = this.rows.findIndex(g => s.linked(s.net(d, 'R' + (1 + (d._key >> 2))), s.gpioNet(g))), ci = this.cols.findIndex(g => s.linked(s.net(d, 'C' + (1 + (d._key & 3))), s.gpioNet(g)));
        if (ri >= 0 && ci >= 0) return this.map[ri]?.[ci] || 0;
        this.R.warn('keypad', 'A key is pressed, but its row or column wire does not reach the pins given to Keypad');
      }
      return 0;
    }
    getKey() { this.R.M.t += 200; const k = this.scan(), out = k && k !== this.last ? k : 0; this.last = k; return out; }
    isPressed(c) { return +(this.scan() === c); }
    *waitForKey() { for (;;) { const k = this.getKey(); if (k) return k; this.R.wait(5000); yield; } }
    setDebounceTime() {} setHoldTime() {}
  }
  const DIG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f, 0x77, 0x7c, 0x39, 0x5e, 0x79, 0x71];
  class TM1637Display {
    constructor(R, clk, dio) { Object.assign(this, { R, clk, dio, b: 7, on: true, m: [0, 0, 0, 0] }); }
    dev() {
      const s = this.R.sim, d = s.deviceOn('tm1637', 'CLK', this.clk);
      if (!d || !s.linked(s.net(d, 'DIO'), s.gpioNet(this.dio))) { this.R.warn('tm', `No TM1637 display has CLK on GPIO ${this.clk} and DIO on GPIO ${this.dio}`); return null; }
      if (s.supply(d) < 2.5) { this.R.warn('tmp', 'The TM1637 display has no power. Connect VCC and GND'); return null; }
      return d;
    }
    push() { this.R.M.t += 400; const d = this.dev(); if (d) { d._seg = this.m.slice(); d._br = this.on ? this.b : -1; d._dirty = true; this.R.sim.changed(); } }
    setBrightness(b, on = 1) { this.b = b & 7; this.on = !!on; this.push(); }
    setSegments(a, len = 4, pos = 0) { for (let i = 0; i < len && pos + i < 4; i++) this.m[pos + i] = (a[i] || 0) & 255; this.push(); }
    clear() { this.m.fill(0); this.push(); }
    encodeDigit(d) { return DIG[d & 15]; }
    showNumberDec(n, lz = 0, len = 4, pos = 0) { this.showNumberDecEx(n, 0, lz, len, pos); }
    showNumberHexEx(n, dots = 0, lz = 0, len = 4, pos = 0) { this.num(n, dots, lz, len, pos, 16); }
    showNumberDecEx(n, dots = 0, lz = 0, len = 4, pos = 0) { this.num(n, dots, lz, len, pos, 10); }
    num(n, dots, lz, len, pos, base) {
      const neg = n < 0 && base === 10; let v = Math.abs(n | 0); const d = Array(len).fill(0);
      for (let i = len - 1; i >= 0; i--) { d[i] = v || lz || i === len - 1 ? DIG[v % base] : 0; v = Math.floor(v / base); }
      if (neg) { const k = d.findIndex(x => x); if (k > 0) d[k - 1] = 0x40; }
      for (let i = 0; i < len; i++) if (dots & (0x80 >> i)) d[i] |= 0x80;
      this.setSegments(d, len, pos);
    }
  }

  // ---- IR remote (IRremote v4 IrReceiver, and the older IRrecv + decode_results) ----
  const rev8 = v => { let r = 0; for (let i = 0; i < 8; i++) if (v >> i & 1) r |= 128 >> i; return r; };
  class IRData { static FIELDS = { command: 'int', address: 'int', decodedRawData: 'uint', protocol: 'int', flags: 'int', numberOfBits: 'int' }; constructor() { Object.assign(this, { command: 0, address: 0, decodedRawData: 0, protocol: 0, flags: 0, numberOfBits: 0 }); } }
  class decode_results { static FIELDS = { value: 'uint', decode_type: 'int', bits: 'int' }; constructor() { Object.assign(this, { value: 0, decode_type: 0, bits: 0 }); } }
  class IRrecv {
    static FIELDS = { decodedIRData: 'obj:IRData' };
    constructor(R, pin) { Object.assign(this, { R, pin, decodedIRData: new IRData() }); }
    begin(pin) { if (pin !== undefined) this.pin = pin; this.dev(); } enableIRIn() { this.dev(); } start() {} enableLEDFeedback() {}
    dev() {
      const s = this.R.sim, d = this.pin === undefined ? null : s.deviceOn('irrecv', 'OUT', this.pin);
      if (!d) { this.R.warn('ir', `No IR receiver has its OUT pin on ${this.R.B.pin} ${this.pin}`); return null; }
      if (s.supply(d) < 2.5) { this.R.warn('irp', 'The IR receiver has no power. Connect VCC and GND'); return null; }
      return d;
    }
    decode(res) {
      this.R.M.t += 40; const d = this.dev(); if (!d?._irq?.length) return 0;
      const c = d._irq.shift(), r = rev8(c);
      Object.assign(this.decodedIRData, { command: c, address: 0, decodedRawData: ((~c & 255) << 24 | c << 16 | 0xFF00) >>> 0, protocol: 8, flags: 0, numberOfBits: 32 });
      if (res) Object.assign(res, { value: (0xFF0000 | r << 8 | (~r & 255)) >>> 0, decode_type: 3, bits: 32 });
      return 1;
    }
    resume() {} stop() {}
    printIRResultShort(o) { const d = this.decodedIRData; (o || this.R.Serial).println(`Protocol=NEC Address=0x0 Command=0x${d.command.toString(16).toUpperCase()} Raw-Data=0x${d.decodedRawData.toString(16).toUpperCase()} 32 bits LSB first`); }
  }
  // ---- real-time clock (RTClib) ------------------------------------------
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  class DateTime {
    constructor(R, a = 0, b, c, d = 0, e = 0, f = 0) {
      if (typeof a === 'string') { const [m, dd, y] = a.trim().split(/\s+/), [h, mi, se] = String(b || '0:0:0').split(':').map(Number); this.ms = Date.UTC(+y, MON.indexOf(m), +dd, h, mi, se); }
      else if (b === undefined) this.ms = (a >>> 0) * 1000;
      else this.ms = Date.UTC(a < 100 ? 2000 + a : a, b - 1, c, d, e, f);
    }
    get dt() { return new Date(this.ms); }
    year() { return this.dt.getUTCFullYear(); } month() { return this.dt.getUTCMonth() + 1; } day() { return this.dt.getUTCDate(); }
    hour() { return this.dt.getUTCHours(); } minute() { return this.dt.getUTCMinutes(); } second() { return this.dt.getUTCSeconds(); }
    dayOfTheWeek() { return this.dt.getUTCDay(); } unixtime() { return Math.floor(this.ms / 1000) >>> 0; } secondstime() { return Math.floor(this.ms / 1000 - 946684800) >>> 0; }
    timestamp() { return this.dt.toISOString().slice(0, 19); } isValid() { return 1; }
  }
  class RTC_DS3231 {
    constructor(R) { this.R = R; }
    dev() { const d = this.R.i2c(0x68, 'rtc'); if (!d) this.R.warn('rtc', `No clock module answered at address 0x68. Check VCC, GND, SDA (${this.R.B.pin} ${this.R.Wire.sda}) and SCL (${this.R.B.pin} ${this.R.Wire.scl})`); return d; }
    begin() { return +!!this.dev(); }
    clock(d) { if (d._t0 == null) { const n = new Date(); d._t0 = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds()); d._s0 = this.R.M.t; } return d._t0 + (this.R.M.t - d._s0) / 1000; }
    now() { this.R.M.t += 300; const d = this.dev(), t = new DateTime(this.R); t.ms = d ? Math.floor(this.clock(d) / 1000) * 1000 : 0; return t; }
    adjust(t) { const d = this.dev(); if (d) { d._t0 = t.ms; d._s0 = this.R.M.t; d._dirty = true; } }
    lostPower() { return 0; } isrunning() { return 1; }
    getTemperature() { const d = this.dev(); return d ? Math.round(d.props.temp * 4) / 4 : 0; }
  }
  class RTC_DS1307 extends RTC_DS3231 {}
  // ---- motion sensor (Adafruit_MPU6050) -------------------------------------
  class Vec3 { static FIELDS = { x: 'float', y: 'float', z: 'float', roll: 'float', pitch: 'float', heading: 'float' }; constructor() { Object.assign(this, { x: 0, y: 0, z: 0, roll: 0, pitch: 0, heading: 0 }); } }
  class sensors_event_t { static FIELDS = { acceleration: 'obj:Vec3', gyro: 'obj:Vec3', temperature: 'float', timestamp: 'int' }; constructor() { this.acceleration = new Vec3(); this.gyro = new Vec3(); this.temperature = 0; this.timestamp = 0; } }
  class Adafruit_MPU6050 {
    constructor(R) { this.R = R; this.a = 0x68; }
    dev() { const d = this.R.i2c(this.a, 'mpu'); if (!d) this.R.warn('mpu', `No MPU6050 answered at address 0x${this.a.toString(16)}. Check VCC, GND, SDA (${this.R.B.pin} ${this.R.Wire.sda}) and SCL (${this.R.B.pin} ${this.R.Wire.scl})`); return d; }
    begin(a = 0x68) { this.a = a; return +!!this.dev(); }
    setAccelerometerRange() {} setGyroRange() {} setFilterBandwidth() {} setSampleRateDivisor() {} enableSleep() {} enableCycle() {}
    getAccelerometerRange() { return 0; } getGyroRange() { return 0; } getFilterBandwidth() { return 0; }
    getEvent(a, g, t) {
      this.R.M.t += 900; const d = this.dev(), n = () => (Math.random() - .5) * .04; if (!d) return 0;
      const r = d.props.roll * Math.PI / 180, pi = d.props.pitch * Math.PI / 180, G = 9.80665, sh = d.props.shake ? 6 : 0, j = () => (Math.random() - .5) * sh;
      if (a) Object.assign(a.acceleration, { x: -G * Math.sin(pi) + n() + j(), y: G * Math.sin(r) * Math.cos(pi) + n() + j(), z: G * Math.cos(r) * Math.cos(pi) + n() + j() });
      if (g) Object.assign(g.gyro, { x: n() / 4, y: n() / 4, z: d.props.spin * Math.PI / 180 + n() / 4 });
      if (t) t.temperature = d.props.temp + n() * 5;
      return 1;
    }
  }
  // ---- RFID reader (MFRC522) -----------------------------------------------
  class Uid { static FIELDS = { size: 'u8', uidByte: '[]u8', sak: 'u8' }; constructor() { Object.assign(this, { size: 0, uidByte: Array(10).fill(0), sak: 0 }); } }
  class SPIClass { constructor(R) { this.R = R; } begin() {} end() {} beginTransaction() {} endTransaction() {} transfer(v) { return v & 255; } setFrequency() {} }
  class MFRC522 {
    static FIELDS = { uid: 'obj:Uid' };
    constructor(R, ss, rst) { Object.assign(this, { R, ss: ss ?? R.B.consts.SS, rst, uid: new Uid() }); }
    dev() {
      const R = this.R, s = R.sim, d = s.deviceOn('rfid', 'SDA', this.ss);
      if (!d) { R.warn('rfid', `No RFID reader has its SDA pin on ${R.B.pin} ${this.ss}`); return null; }
      for (const [k, g] of Object.entries(R.B.spi)) if (!s.linked(s.net(d, k), s.gpioNet(g))) { R.warn('rfid' + k, `The RFID reader's ${k} pin must go to ${R.B.pin} ${g}`); return null; }
      if (s.supply(d) < 2.5 || d.dead) { R.warn('rfidp', 'The RFID reader has no power. Connect its 3.3V pin and GND'); return null; }
      return d;
    }
    PCD_Init() { this.R.M.t += 50000; this.dev(); } PCD_DumpVersionToSerial() { this.R.Serial.println(this.dev() ? 'Firmware Version: 0x92 = v2.0' : 'Firmware Version: 0x0 = (unknown)'); }
    PCD_SetAntennaGain() {} PICC_HaltA() { this.cur = null; } PCD_StopCrypto1() {} PCD_PerformSelfTest() { return 1; }
    PICC_IsNewCardPresent() { this.R.M.t += 400; const d = this.dev(); if (!d?._tap || d._seen) return 0; d._seen = true; this.cur = d._tap; return 1; }
    PICC_ReadCardSerial() { if (!this.cur) return 0; this.uid.size = this.cur.uid.length; this.uid.uidByte = [...this.cur.uid, ...Array(10 - this.cur.uid.length).fill(0)]; this.uid.sak = this.cur.sak; return 1; }
    PICC_GetType(sak) { return sak; } PICC_GetTypeName(t) { return t === 8 ? 'MIFARE 1KB' : 'MIFARE Ultralight'; }
  }
  // ---- Wi-Fi, web server and Bluetooth (simulated on a phone panel) --------
  const NETS = Lab.NETS = [{ ssid: 'LabWiFi', pass: 'esp32lab', rssi: -48 }, { ssid: 'School_WiFi', pass: 'learn1234', rssi: -63 }, { ssid: 'Cafe_Free', pass: '', rssi: -77 }];
  class WiFiClass {
    constructor(R) { Object.assign(this, { R, st: 6, ssid: '', t: 0 }); }
    ok() { if (this.R.B.wifi) return true; this.R.warn('nowifi', `The ${this.R.B.name} has no Wi-Fi. Use an ESP32 for Wi-Fi projects`); return false; }
    mode() { return 1; } setHostname() { return 1; } setSleep() {} persistent() {} setAutoReconnect() {}
    begin(ssid = '', pass = '') { if (!this.ok()) { this.st = 1; return 1; } const n = NETS.find(x => x.ssid === ssid); this.want = n && n.pass === String(pass) ? n : null; this.why = !n ? 1 : this.want ? 3 : 4; this.ssid = ssid; this.t = this.R.M.t + 1.6e6; this.st = 6; return this.st; }
    status() { this.R.M.t += 100; if (this.t && this.R.M.t >= this.t) { this.t = 0; this.st = this.why; if (this.st === 1) this.R.warn('ssid', `No Wi-Fi network is called "${this.ssid}". The networks here are ${NETS.map(n => n.ssid).join(', ')}`); if (this.st === 4) this.R.warn('wpass', `Wrong password for ${this.ssid}. Look in the Phone tab for the password`); } return this.st; }
    isConnected() { return +(this.status() === 3); } disconnect() { this.st = 6; this.t = 0; return 1; } reconnect() { return 1; }
    localIP() { return this.st === 3 ? '192.168.1.42' : '0.0.0.0'; } gatewayIP() { return '192.168.1.1'; } subnetMask() { return '255.255.255.0'; } dnsIP() { return '192.168.1.1'; }
    macAddress() { return '24:6F:28:A1:B2:C3'; } getHostname() { return 'esp32-lab'; }
    SSID(i) { return i === undefined ? (this.st === 3 ? this.ssid : '') : NETS[i]?.ssid ?? ''; } RSSI(i) { return i === undefined ? (this.st === 3 ? this.want.rssi : 0) : NETS[i]?.rssi ?? 0; } encryptionType(i) { return NETS[i]?.pass ? 3 : 0; }
    scanNetworks() { if (!this.ok()) return 0; this.R.M.t += 2.2e6; return NETS.length; } scanDelete() {}
    softAP(ssid) { if (!this.ok()) return 0; this.ap = ssid; this.st = 3; return 1; } softAPIP() { return '192.168.4.1'; }
  }
  class WebServer {
    constructor(R, port = 80) { Object.assign(this, { R, port, routes: {}, q: [] }); R.web = this; }
    on(path, a, b) { this.routes[path] = typeof a === 'function' ? a : b; } onNotFound(f) { this.nf = f; }
    begin() { if (this.R.WiFi.ok()) this.up = true; } close() { this.up = false; } stop() { this.up = false; }
    *handleClient() { this.R.M.t += 30; const r = this.q.shift(); if (!r) return; this.req = r; const h = this.routes[r.path] || this.nf; if (h) yield* h(); if (!r.done) this.send(h ? 500 : 404, 'text/plain', h ? 'The handler did not call server.send()' : 'Not found: ' + r.path); }
    send(code, type = 'text/plain', body = '') { const r = this.req; if (r && !r.done) { r.done = true; r.res({ code, type, body: String(body) }); } }
    sendHeader() {} setContentLength() {} sendContent(s) { this.send(200, 'text/html', s); }
    arg(n) { return typeof n === 'number' ? Object.values(this.req?.args || {})[n] ?? '' : this.req?.args?.[n] ?? ''; } hasArg(n) { return +Object.hasOwn(this.req?.args || {}, n); } args() { return Object.keys(this.req?.args || {}).length; } argName(i) { return Object.keys(this.req?.args || {})[i] ?? ''; }
    uri() { return this.req?.path ?? ''; } method() { return 1; } client() { return 0; }
  }
  class BluetoothSerial extends HardwareSerial {
    constructor(R) { super(R); R.bt = this; }
    begin(name = 'ESP32') { if (!this.R.B.wifi) { this.R.warn('nobt', `The ${this.R.B.name} has no Bluetooth. Use an ESP32 for Bluetooth projects`); return 0; } this.on = true; this.name = name; Lab.phone?.bt?.(name); return 1; }
    print(s) { s = str(s); if (this.on) { this.R.M.t += s.length * 80; Lab.phone?.btOut?.(s); } }
    hasClient() { return +!!Lab.phone?.btLinked; } connected() { return this.hasClient(); } end() { this.on = false; } isReady() { return +this.on; }
  }

  const CONSTS = {
    HIGH: 1, LOW: 0, true: 1, false: 0, NULL: 0, nullptr: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3, LED_BUILTIN: 2, RISING: 1, FALLING: 2, CHANGE: 3, ONLOW: 4, ONHIGH: 5,
    A0: 36, A3: 39, A4: 32, A5: 33, A6: 34, A7: 35, SDA: 21, SCL: 22, PI: Math.PI, TWO_PI: 2 * Math.PI, HALF_PI: Math.PI / 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI, M_PI: Math.PI, NAN: NaN,
    HEX: 16, DEC: 10, BIN: 2, OCT: 8, SERIAL_8N1: 0x800001c, SSD1306_SWITCHCAPVCC: 2, SSD1306_EXTERNALVCC: 1, SSD1306_WHITE: 1, SSD1306_BLACK: 0, SSD1306_INVERSE: 2, WHITE: 1, BLACK: 0, INVERSE: 2,
    DHT11: 11, DHT22: 22, NO_KEY: 0, ENABLE_LED_FEEDBACK: 1, DISABLE_LED_FEEDBACK: 0, USE_DEFAULT_FEEDBACK_LED_PIN: 0, NEC: 8, WL_IDLE_STATUS: 0, WL_NO_SSID_AVAIL: 1, WL_SCAN_COMPLETED: 2, WL_CONNECTED: 3, WL_CONNECT_FAILED: 4, WL_CONNECTION_LOST: 5, WL_DISCONNECTED: 6, WIFI_STA: 1, WIFI_AP: 2, WIFI_AP_STA: 3, WIFI_AUTH_OPEN: 0, HTTP_GET: 1, HTTP_POST: 2, HTTP_ANY: 0, MPU6050_RANGE_2_G: 0, MPU6050_RANGE_4_G: 1, MPU6050_RANGE_8_G: 2, MPU6050_RANGE_16_G: 3, MPU6050_RANGE_250_DEG: 0, MPU6050_RANGE_500_DEG: 1, MPU6050_RANGE_1000_DEG: 2, MPU6050_RANGE_2000_DEG: 3, MPU6050_BAND_260_HZ: 0, MPU6050_BAND_184_HZ: 1, MPU6050_BAND_94_HZ: 2, MPU6050_BAND_44_HZ: 3, MPU6050_BAND_21_HZ: 4, MPU6050_BAND_10_HZ: 5, MPU6050_BAND_5_HZ: 6, SPI_MODE0: 0, MSBFIRST: 1, LSBFIRST: 0, SEG_A: 1, SEG_B: 2, SEG_C: 4, SEG_D: 8, SEG_E: 16, SEG_F: 32, SEG_G: 64, SEG_DP: 128, AM2302: 22, NEO_GRB: 0, NEO_RGB: 0, NEO_KHZ800: 0, NEO_KHZ400: 0, ADC_11db: 3, ADC_0db: 0, INT_MAX: 2147483647, SERIAL_8N1: 0,
  };
  const TYPES = 'void pinMode digitalWrite analogWrite tone noTone ledcSetup ledcAttachPin ledcAttach ledcWrite ledcWriteTone ledcDetach analogReadResolution analogSetAttenuation attachInterrupt detachInterrupt randomSeed yield noInterrupts interrupts|int digitalRead analogRead analogReadMilliVolts digitalPinToInterrupt map random strlen strcmp atoi isDigit isAlpha isSpace bitRead|uint millis micros pulseIn esp_random round32|float sin cos tan asin acos atan atan2 sqrt pow exp log log10 floor ceil round fabs fmod atof radians degrees|int lround makeKeymap|bool isnan isinf';
  const BUILTINS = {};
  for (const g of TYPES.split('|')) { const [t, ...n] = g.split(' '); for (const k of n) BUILTINS[k] = t; }
  const CLASSES = { Adafruit_SSD1306, LiquidCrystal_I2C, Servo, DHT, Adafruit_NeoPixel, Stepper, Keypad, TM1637Display, IRrecv, decode_results, DateTime, RTC_DS3231, RTC_DS1307, Adafruit_MPU6050, sensors_event_t, MFRC522, WebServer, BluetoothSerial, SoftwareSerial };
  const ALL = { ...CLASSES, Serial: HardwareSerial, SerialPort, Wire: TwoWire, SPIClass, WiFiClass, IRData, Vec3, Uid };
  const OBJS = { Serial1: 'SerialPort', Serial2: 'SerialPort', Serial3: 'SerialPort', SPI: 'SPIClass', WiFi: 'WiFiClass', IrReceiver: 'IRrecv' };
  const METHOD_TYPES = { readTemperature: 'float', readHumidity: 'float', computeHeatIndex: 'float', parseFloat: 'float', readString: 'String', readStringUntil: 'String', Color: 'uint', ColorHSV: 'uint', gamma32: 'uint', getPixelColor: 'uint', begin: 'bool', now: 'obj:DateTime', timestamp: 'String', unixtime: 'uint', getTemperature: 'float', decode: 'bool', PICC_IsNewCardPresent: 'bool', PICC_ReadCardSerial: 'bool', PICC_GetTypeName: 'String', localIP: 'String', gatewayIP: 'String', subnetMask: 'String', dnsIP: 'String', macAddress: 'String', SSID: 'String', getHostname: 'String', softAPIP: 'String', arg: 'String', uri: 'String', argName: 'String', getKey: 'char', waitForKey: 'char', print: 'void', println: 'void', printf: 'void' };
  Lab.api = { CONSTS, BUILTINS, CLASSES, ALL, OBJS, METHOD_TYPES, STR };

  class MCU {
    constructor(sim, io) {
      this.sim = sim; this.io = io; this.B = Lab.BOARDS[sim.esp?.type] || Lab.BOARDS.esp32; this.M = { t: sim.t, lim: 0, l: 0 }; this.pins = {}; this.led = {}; this.isr = {}; this.stopped = false; this.bits = this.B.bits; this.dead = new Set();
      this.R = this.runtime();
    }
    get t() { return this.M.t; }
    pin(g) { return (this.pins[g] ??= { mode: 0, val: 0, duty: null, freq: 0, servo: null }); }
    // The compiled sketch becomes a function through new Function, or an inline script where eval is not allowed.
    static load(code) {
      try { return new Function(code)(); } catch (e) {
        if (!(e instanceof EvalError)) throw e;
        const s = document.createElement('script'); s.textContent = `Lab._fn=(()=>{${code}})()`; document.head.append(s); s.remove();
        const f = Lab._fn; Lab._fn = null; if (!f) throw new Error('This browser blocked the sketch from starting'); return f;
      }
    }
    start(fn) { this.fn = fn; this.gen = fn(this.R, this.M); }
    runTo(target, sim) {
      const t0 = performance.now(), M = this.M, e = this.sim.esp, on = Lab.PARTS[e?.type]?.on;
      // a board without power does nothing, and starts from the top when the power comes back
      if (on && !on(e)) { if (!this.off) { this.off = true; this.pins = {}; this.led = {}; this.isr = {}; sim.pinsChanged(); } M.t = target; return; }
      if (this.off) { this.off = false; this.stopped = false; M.t = Math.max(M.t, sim.t); for (const p of this.R.ports || []) p.on = false; this.start(this.fn); }
      this.ints(target);
      try {
        while (!this.stopped && M.t < target) {
          if (performance.now() - t0 > 14) break; // keep the page smooth; simulated time slows down instead
          M.lim = Math.min(target, M.t + 400);
          if (this.gen.next().done) this.stopped = true;
        }
      } catch (e) { this.stopped = true; this.io.crash(e instanceof RangeError ? 'Stack overflow: a function keeps calling itself' : e.message, M.l); }
      for (const p of Object.values(this.pins)) if (p.end && target >= p.end) { p.end = 0; sim.commit(p.endAt = Math.min(target, M.t)); p.duty = null; p.freq = 0; p.val = 0; sim.pinsChanged(); }
    }
    ints(now) {
      for (const [g, h] of Object.entries(this.isr)) {
        const v = this.level(+g), was = h.v; h.v = v;
        if (v === was || (h.mode === 1 && !v) || (h.mode === 2 && v)) continue;
        const M = this.M, keep = M.t; M.t = Math.min(M.t, now); M.lim = Infinity;
        try { const it = h.fn(); let n = 0; while (!it.next().done && n++ < 1000); } catch (e) { this.stopped = true; this.io.crash(e.message, M.l); }
        M.t = Math.max(keep, M.t);
      }
    }
    pinKey() { let s = ''; for (const g in this.pins) { const p = this.pins[g]; s += `${g}${p.mode}${p.val}${p.duty ?? ''},`; } return s; }
    duties() { const d = new Set(); for (const g in this.pins) { const p = this.pins[g]; if (p.mode === 1 && p.duty > 0 && p.duty < 1) d.add(p.duty); } return [...d].sort((a, b) => a - b); }
    // Electrical view of one GPIO: [conductance, voltage]
    drive(g, phase) {
      const p = this.pins[g];
      if (!p || this.dead.has(g)) return [0, 0];
      if (p.mode === 1) return [1 / 25, (p.duty !== null ? p.duty > (this.wall != null ? (this.wall * (p.pf || 1000)) % 1 : phase) : p.val) ? this.B.v : 0];
      if (p.mode === 2) return [1 / this.B.pull, this.B.v];
      if (p.mode === 3) return [1 / this.B.pull, 0];
      return [0, 0];
    }
    node(g) { const pin = this.sim.esp && Lab.PARTS[this.sim.esp.type].pins.find(q => q.gpio === g); return pin ? this.sim.nodeOf(this.sim.esp, pin.n) : -1; }
    floating(g) {
      const p = this.pin(g), n = this.node(g);
      if (p.mode !== 0 || n < 0) return false;
      if (!this.sim.sol) this.sim.solve(1e-5);
      return !this.sim.sol.E.some(e => (e.a === n || e.b === n) && e.a !== e.b && (e.t === 'C' || (e.t === 'D' ? e.on : e.g > 0)));
    }
    read(g) { if (this.sim.hasCap) this.sim.commit(this.M.t); const v = this.sim.volts(this.node(g)); return this.dead.has(g) || Number.isNaN(v) ? 0 : v; }
    level(g) {
      if (this.floating(g)) { this.R.warn('float' + g, `${this.B.pin} ${g} is floating, so it reads random values. Use INPUT_PULLUP or add a resistor`); return +(Math.random() < .5); }
      const p = this.pin(g), v = this.read(g);
      return +(p.mode === 1 && p.duty !== null ? Math.random() < p.duty : v > this.B.v / 2);
    }
    runtime() {
      const mcu = this, { M, sim, io } = this, seen = new Set();
      const B = mcu.B, OUT_ONLY_IN = new Set(B.outIn);
      const set = (g, o) => {
        g |= 0;
        if (!Lab.PARTS[sim.esp.type].pins.some(q => q.gpio === g)) { R.warn('nopin' + g, `This ${B.name} board has no ${B.pin} ${g}`); return; }
        const p = mcu.pin(g);
        let diff = false; for (const k in o) if (p[k] !== o[k]) diff = true;
        if (!diff) return;
        sim.commit(M.t); if (o.val !== undefined && o.val !== p.val) p.tog = (p.tog || 0) + 1; Object.assign(p, o); sim.pinsChanged();
      };
      const out = (g, o) => { if (OUT_ONLY_IN.has(g)) { R.warn('inonly' + g, `GPIO ${g} is input only and cannot drive anything`); return; } p0(g, o); };
      const p0 = (g, o) => set(g, { mode: 1, ...o });
      const rnd = Math.random;
      const R = {
        M, sim, B, ALL, STR, fmt, cs, sprintf,
        out: s => io.serial(s),
        warn: (id, m) => { if (!seen.has(id)) { seen.add(id); if (B.pinName) m = m.replace(/Use A0 to A\d+/, 'Use PA0 to PA7, PB0 or PB1').replace(/(GPIO|\b[Pp]in|pinMode\()( ?)(\d+(?:, \d+)*(?: or \d+)?)/g, (_, w, sp, l) => (w === 'GPIO' ? 'Pin' : w) + sp + l.replace(/\d+/g, g => B.pinName(+g))); io.warn(m); } },
        i2c: (a, type) => {
          M.t += 20;
          const sda = sim.gpioNet(R.Wire.sda), scl = sim.gpioNet(R.Wire.scl);
          const I2C = { oled: [0x3C, 2.8], lcd: [0x27, 4.2], lcd4: [0x27, 4.2], rtc: [0x68, 2.3], mpu: [0x68, 2.3] };
          return sim.parts.find(d => I2C[d.type] && !d.dead && (!type || d.type.startsWith(type)) && I2C[d.type][0] === a && sda && scl && sim.net(d, 'SDA') === sda && sim.net(d, 'SCL') === scl && sim.supply(d) > I2C[d.type][1] && sim.nodeOf(d, 'GND') === 0);
        },
        drive: (g, o) => out(g, o),
        wait: us => { M.t += Math.max(0, us); },
        ix: (a, i) => { i |= 0; if (i < 0 || i >= a.length) throw new Error(`Array index ${i} is outside the array (size ${a.length})`); return i; },
        div: (a, b) => { if (b === 0) throw new Error('Division by zero'); return Math.trunc(a / b); }, mod: (a, b) => { if (b === 0) throw new Error('Division by zero'); return a % b; },
        copy: o => structuredClone(o), pad: (a, n, z) => { while (a.length < n) a.push(z()); return a; }, chars: (s, n) => Array.from({ length: n }, (_, i) => s.charCodeAt(i) || 0),
        toBuf: (b, n, s) => { const m = Math.min(n, b.length) - 1; for (let i = 0; i < b.length; i++) b[i] = i < m ? s.charCodeAt(i) || 0 : 0; return s.length; },
        pinMode: (g, m) => { M.t += 1; if ((m === 2 || m === 3) && OUT_ONLY_IN.has(g)) { R.warn('nopull' + g, `GPIO ${g} has no internal pull-up or pull-down resistor`); m = 0; } if (m === 1) out(g, { duty: null, val: mcu.pin(g).val }); else set(g, { mode: m, duty: null }); },
        digitalWrite: (g, v) => {
          M.t += .2; const p = mcu.pin(g);
          if (p.mode !== 1) { R.warn('mode' + g, `GPIO ${g} was written before pinMode(${g}, OUTPUT)`); set(g, { val: v ? 1 : 0 }); return; }
          set(g, { val: v ? 1 : 0, duty: null, freq: 0 });
        },
        digitalRead: g => { M.t += .2; return mcu.level(g | 0); },
        analogRead: g => {
          M.t += 60; g |= 0; if (!B.wifi && g >= 0 && g < B.adc.length && !B.adc.includes(g)) g += B.adc[0];
          if (!B.adc.includes(g)) { R.warn('adc' + g, !B.wifi ? `Pin ${g} has no analog input. Use A0 to A${B.adc.length - 1}` : `GPIO ${g} has no analog input. Use GPIO 32 to 39`); return 0; }
          const max = 2 ** mcu.bits - 1;
          if (mcu.floating(g)) { R.warn('float' + g, `GPIO ${g} is floating, so analogRead gives random values`); return Math.floor(rnd() * max * .4); }
          const v = mcu.read(g) / B.v * max;
          return Math.max(0, Math.min(max, Math.round(v + (v > 2 && v < max - 2 ? (rnd() - .5) * 6 : 0))));
        },
        analogReadMilliVolts: g => Math.round(R.analogRead(g) / (2 ** mcu.bits - 1) * B.v * 1000),
        analogReadResolution: b => { mcu.bits = b; }, analogSetAttenuation() {},
        analogWrite: (g, v) => { M.t += 2; if (B.pwm && !B.pwm.includes(g)) { R.warn('pwm' + g, `Pin ${g} has no PWM, so analogWrite only switches it fully on or off. Use pin ${B.pwm.slice(0, -1).join(', ')} or ${B.pwm.at(-1)}`); out(g, { duty: null, val: v >= 128 ? 1 : 0, freq: 0 }); return; } out(g, { duty: Math.max(0, Math.min(255, v)) / 255, freq: 0, pf: B.pf || B.pwm ? B.pf || (g === 5 || g === 6 ? 980 : 490) : 1000 }); },
        ledcSetup: (c, f, b) => { mcu.led[c] = { ...mcu.led[c], f, b }; }, ledcAttachPin: (g, c) => { (mcu.led[c] ??= { f: 5000, b: 8 }).g = g; out(g, { duty: 0 }); },
        ledcAttach: (g, f, b) => { mcu.led['p' + g] = { f, b, g }; out(g, { duty: 0 }); },
        ledcDetach: g => { delete mcu.led['p' + g]; },
        ledcWrite: (c, v) => { const l = mcu.led['p' + c] || mcu.led[c]; if (l?.g === undefined) { R.warn('ledc', 'ledcWrite was called before the pin was attached'); return; } out(l.g, { duty: Math.max(0, Math.min(1, v / 2 ** l.b)), freq: l.f <= 5000 ? l.f : 0, pf: l.f }); },
        ledcWriteTone: (c, f) => { const l = mcu.led['p' + c] || mcu.led[c]; if (l?.g !== undefined) out(l.g, { duty: f ? .5 : 0, freq: f, pf: f || 1000 }); },
        tone: (g, f, d) => { out(g, { duty: .5, freq: f, pf: f }); mcu.pin(g).end = d ? M.t + d * 1000 : 0; }, noTone: g => { out(g, { duty: null, val: 0, freq: 0 }); },
        attachInterrupt: (g, fn, mode) => { mcu.isr[g] = { fn, mode, v: mcu.level(g) }; }, detachInterrupt: g => { delete mcu.isr[g]; }, digitalPinToInterrupt: g => g, noInterrupts() {}, interrupts() {}, yield() {},
        pulseIn: (g, v, to = 1e6) => {
          const d = sim.deviceOn('sonar', 'ECHO', g);
          if (!d || !d._trig || M.t - d._trig > 5e4) { M.t += to; return 0; }
          d._trig = 0;
          const us = d.props.dist * 58.2; M.t += 450 + us; return us > to ? 0 : Math.round(us + (rnd() - .5) * 8);
        },
        millis: () => Math.floor(M.t / 1000) >>> 0, micros: () => { M.t += .1; return Math.floor(M.t) >>> 0; },
        map: (x, a, b, c, d) => { if (a === b) throw new Error('map() needs two different input limits'); return Math.trunc((x - a) * (d - c) / (b - a)) + c | 0; },
        constrain: (x, a, b) => (x < a ? a : x > b ? b : x), min: Math.min, max: Math.max, abs: Math.abs, sq: x => x * x,
        random: (a, b) => { if (b === undefined) { b = a; a = 0; } return b <= a ? a : a + Math.floor(rnd() * (b - a)); }, randomSeed() {}, esp_random: () => Math.floor(rnd() * 2 ** 32) >>> 0,
        makeKeymap: a => a, strlen: s => s.length, strcmp: (a, b) => (a < b ? -1 : +(a > b)), atoi: s => parseInt(s, 10) | 0, atof: s => parseFloat(s) || 0,
        isDigit: c => +(c > 47 && c < 58), isAlpha: c => +/[a-z]/i.test(String.fromCharCode(c)), isSpace: c => +(c === 32 || (c > 8 && c < 14)), bitRead: (v, b) => v >> b & 1,
        isnan: v => +Number.isNaN(v), isinf: v => +(Math.abs(v) === Infinity), fabs: Math.abs, fmod: (a, b) => a % b, radians: d => d * Math.PI / 180, degrees: r => r * 180 / Math.PI, lround: v => Math.sign(v) * Math.round(Math.abs(v)), round: v => Math.sign(v) * Math.round(Math.abs(v)),
      };
      for (const k of 'sin cos tan asin acos atan atan2 sqrt pow exp log log10 floor ceil'.split(' ')) R[k] = Math[k];
      const dw = R.digitalWrite, SEQ = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001'];
      const lv = (d, k) => { const n = sim.net(d, k); if (!n) return -1; for (const q in mcu.pins) if (mcu.pins[q].mode === 1 && sim.linked(n, sim.gpioNet(+q))) return mcu.pins[q].val; return -1; };
      const steppers = (g, was, v) => {
        for (const d of sim.parts) {
          if (d.type === 'stepper') {
            if (!['IN1', 'IN2', 'IN3', 'IN4'].some(k => sim.linked(sim.net(d, k), sim.gpioNet(g)))) continue;
            const b = ['IN1', 'IN2', 'IN3', 'IN4'].map(k => +(lv(d, k) === 1)).join(''); d._pat = b;
            if (sim.supply(d) < 3.5) { R.warn('stp', 'The stepper driver has no power. Connect its VCC to 5V (VIN) and GND to GND'); continue; }
            const i = SEQ.indexOf(b); if (i < 0) continue;
            if (d._idx != null) { const k = ((i - d._idx + 12) % 8) - 4; if (k > -4) d._steps = (d._steps || 0) + k; }
            d._idx = i;
          } else if (d.type === 'a4988' && was === 0 && v && sim.linked(sim.net(d, 'STEP'), sim.gpioNet(g))) {
            const vv = k => sim.volts(sim.nodeOf(d, k)) - sim.volts(sim.nodeOf(d, 'GND'));
            if (vv('VDD') < 2.5) { R.warn('a49', 'The A4988 has no logic power. Connect VDD to 3.3V or 5V'); continue; }
            if (vv('VMOT') < 7) { R.warn('a49m', 'The A4988 has no motor power. Connect 8 to 35 V to VMOT, such as a 12 V battery'); continue; }
            if (lv(d, 'EN') === 1) continue;
            d._steps = (d._steps || 0) + (lv(d, 'DIR') === 1 ? 1 : -1);
          }
        }
      };
      R.digitalWrite = (g, v) => { const was = mcu.pin(g).val; dw(g, v); if (was !== (v ? 1 : 0)) steppers(g, was, v); if (was && !v) { const d = sim.deviceOn('sonar', 'TRIG', g); if (d) { if (sim.supply(d) > 4.2) d._trig = M.t; else R.warn('sonar', 'The HC-SR04 needs 5V on VCC. Connect it to VIN'); } } };
      R.Serial = new HardwareSerial(R); R.Wire = new TwoWire(R); R.SPI = new SPIClass(R); R.WiFi = new WiFiClass(R); R.IrReceiver = new IRrecv(R); for (const n of [1, 2, 3]) R['Serial' + n] = new SerialPort(R, ...(B.uart?.[n] || [undefined, undefined]), n);
      return R;
    }
  }
  Lab.MCU = MCU;
}
