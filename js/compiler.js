// Arduino C++ (a practical subset) -> JavaScript generator functions.
// Types are tracked while parsing, so integer division, overflow, char and String behave as on the chip.
(globalThis.Lab ??= {}).compile = (() => {
  class CompileError extends Error {
    constructor(msg, line) { super(msg); this.line = line; }
  }
  const QUAL = new Set('const static volatile inline constexpr extern IRAM_ATTR PROGMEM register'.split(' '));
  const BASE = {
    int: 'int', long: 'int', short: 'i16', char: 'char', bool: 'bool', boolean: 'bool', byte: 'u8', float: 'float',
    double: 'float', void: 'void', String: 'String', auto: 'auto', word: 'u16', size_t: 'uint', uint8_t: 'u8',
    int8_t: 'i8', uint16_t: 'u16', int16_t: 'i16', uint32_t: 'uint', int32_t: 'int', uint64_t: 'i64', int64_t: 'i64',
  };
  const INTS = new Set(['int', 'uint', 'i8', 'u8', 'i16', 'u16', 'i64', 'bool', 'char']);
  const SIZE = { i8: 1, u8: 1, char: 1, bool: 1, i16: 2, u16: 2, i64: 8, cstr: 4, String: 16 };
  const HEADERS = /^(Arduino|Wire|SPI|Adafruit_GFX|Adafruit_SSD1306|LiquidCrystal_I2C|ESP32Servo|Servo|DHT|Adafruit_Sensor|Adafruit_NeoPixel|Stepper|Keypad|TM1637Display|IRremote|RTClib|Adafruit_MPU6050|MFRC522|WiFi|WebServer|WiFiClient|BluetoothSerial|SoftwareSerial|math|stdio|string|stdlib|stdint)\.hp?p?$/;
  const isNum = t => INTS.has(t) || t === 'float';
  const isText = t => t === 'String' || t === 'cstr' || t === '[]char';

  function tokenize(src) {
    const T = [], defs = {};
    let i = 0, line = 1;
    const re = {
      num: /0[xX][0-9a-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fFuUlL]*/y,
      id: /[A-Za-z_]\w*/y,
      op: /<<=|>>=|\+\+|--|&&|\|\||<<|>>|[<>=!+\-*\/%&|^]=|->|::|[{}()\[\];,.?:~!<>=+\-*\/%&|^]/y,
    };
    const esc = c => ({ n: '\n', t: '\t', r: '\r', 0: '\0', '\\': '\\', "'": "'", '"': '"' })[c] ?? c;
    const take = r => { r.lastIndex = i; const m = r.exec(src); if (m) i += m[0].length; return m && m[0]; };
    const one = out => {
      const c = src[i];
      let m;
      if (c === '"') {
        let s = ''; i++;
        while (src[i] !== '"') {
          if (i >= src.length || src[i] === '\n') throw new CompileError('This text is missing its closing " mark', line);
          if (src[i] === '\\') {
            i++;
            const hx = /^x([0-9a-fA-F]{1,2})/.exec(src.slice(i, i + 3)), oc = /^[0-7]{1,3}/.exec(src.slice(i, i + 3));
            if (hx) { s += String.fromCharCode(parseInt(hx[1], 16)); i += hx[0].length; }
            else if (oc) { s += String.fromCharCode(parseInt(oc[0], 8)); i += oc[0].length; }
            else s += esc(src[i++]);
          } else s += src[i++];
        }
        i++;
        const p = out[out.length - 1];
        if (p && p.k === 'str') p.v += s; else out.push({ k: 'str', v: s, line });
      } else if (c === "'") {
        i++; let ch = src[i++]; if (ch === '\\') ch = esc(src[i++]);
        if (src[i] !== "'") throw new CompileError("A character in ' ' must be a single letter. Use \" \" for text", line);
        i++; out.push({ k: 'char', v: ch.charCodeAt(0), line });
      } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
        m = take(re.num);
        const hex = /^0[xXbB]/.test(m), isF = !hex && /[.eEfF]/.test(m);
        const clean = m.replace(hex ? /[uUlL]+$/ : /[fFuUlL]+$/, '');
        let v = isF ? parseFloat(clean) : Number(clean);
        if (!hex && !isF && /^0\d+$/.test(clean)) v = parseInt(clean, 8);
        out.push({ k: 'num', v, t: isF ? 'float' : (/[uU]/.test(m) || v > 2147483647 ? (v > 4294967295 ? 'i64' : 'uint') : 'int'), line });
      } else if ((m = take(re.id))) {
        if (Object.hasOwn(defs, m)) for (const d of defs[m]) out.push({ ...d, line });
        else out.push({ k: 'id', v: m, line });
      } else if ((m = take(re.op))) out.push({ k: 'op', v: m, line });
      else throw new CompileError(`Unexpected character "${c}"`, line);
    };
    let bol = true;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { line++; i++; bol = true; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') {
        const e = src.indexOf('*/', i + 2);
        if (e < 0) throw new CompileError('This /* comment is never closed', line);
        line += src.slice(i, e).split('\n').length - 1; i = e + 2; continue;
      }
      if (c === '#' && bol) {
        let e = src.indexOf('\n', i); if (e < 0) e = src.length;
        const d = src.slice(i, e);
        let m;
        if ((m = /^#\s*include\s*[<"]([^>"]+)[>"]/.exec(d))) {
          if (!HEADERS.test(m[1])) throw new CompileError(`The library ${m[1]} is not available in this simulator`, line);
          i = e;
        } else if ((m = /^#\s*define\s+(\w+)(\()?/.exec(d))) {
          if (m[2]) throw new CompileError('#define with parameters is not supported. Write a function instead', line);
          i += m[0].length;
          const out = [];
          while (i < e) {
            if (/\s/.test(src[i])) { i++; continue; }
            if (src[i] === '/' && src[i + 1] === '/') break;
            one(out);
          }
          defs[m[1]] = out; i = e;
        } else if (/^#\s*pragma/.test(d)) i = e;
        else throw new CompileError(`${d.trim().split(/\s/)[0]} is not supported`, line);
        continue;
      }
      bol = false; one(T);
    }
    T.push({ k: 'eof', v: 'end of file', line });
    return T;
  }

  return function compile(src) {
    const T = tokenize(src), { BUILTINS, CONSTS, CLASSES, METHOD_TYPES } = Lab.api;
    let p = 0, uid = 0, retType = 'void';
    const structs = {}, enums = new Set(), funcs = {}, statics = [], scopes = [{}];
    const OBJ = { Serial: 'Serial', Wire: 'Wire', ...Lab.api.OBJS };

    const err = (m, t = T[p]) => { throw new CompileError(m, t.line); };
    const is = v => T[p].v === v && (T[p].k === 'op' || T[p].k === 'id');
    const eat = v => is(v) && (p++, true);
    const need = v => {
      if (!is(v)) {
        const prev = T[p - 1] || T[p];
        if (v === ';') err('A semicolon ; is missing here', prev);
        err(`Expected "${v}" but found "${T[p].v}"`);
      }
      p++;
    };
    const ident = () => { if (T[p].k !== 'id') err(`Expected a name but found "${T[p].v}"`); return T[p++].v; };
    const find = n => { for (let i = scopes.length - 1; i >= 0; i--) if (Object.hasOwn(scopes[i], n)) return scopes[i][n]; };
    const isTypeName = v => Object.hasOwn(BASE, v) || v === 'unsigned' || v === 'signed' || v === 'struct' || Object.hasOwn(structs, v) || enums.has(v) || Object.hasOwn(CLASSES, v);
    const atType = () => {
      if (T[p].k !== 'id') return false;
      if (QUAL.has(T[p].v)) return true;
      return isTypeName(T[p].v) && !(T[p + 1].v === '(' && T[p + 1].k === 'op') && !(T[p + 1].v === '.' && T[p + 1].k === 'op');
    };
    // -> {t, stat}
    function type() {
      let stat = false, t = null, uns = false, sgn = false;
      for (;;) {
        const v = T[p].v;
        if (T[p].k !== 'id') break;
        if (QUAL.has(v)) { if (v === 'static') stat = true; p++; continue; }
        if (v === 'unsigned') { uns = true; p++; continue; }
        if (v === 'signed') { sgn = true; p++; continue; }
        if (v === 'struct') { p++; continue; }
        if (t === null || (/^(int|long|char|short|double)$/.test(v) && /^(int|i16)$/.test(t))) {
          if (Object.hasOwn(BASE, v)) { t = (t === 'i16' && v === 'int') ? 'i16' : BASE[v]; p++; continue; }
          if (t === null && Object.hasOwn(structs, v)) { t = 'struct:' + v; p++; continue; }
          if (t === null && enums.has(v)) { t = 'int'; p++; continue; }
          if (t === null && Object.hasOwn(CLASSES, v)) { t = 'obj:' + v; p++; continue; }
        }
        break;
      }
      if (t === null) { if (uns || sgn) t = 'int'; else err(`"${T[p].v}" is not a known type`); }
      if (uns) t = { int: 'uint', i16: 'u16', char: 'u8' }[t] || t;
      while (T[p].k === 'id' && QUAL.has(T[p].v)) p++;
      return { t, stat };
    }
    function stars(t) {
      let ref = false;
      while (is('*') || is('&') || is('const')) {
        if (is('*')) t = t === 'char' ? 'cstr' : /^(obj|struct)/.test(t) ? t : '[]' + t;
        if (is('&')) ref = true;
        p++;
      }
      return { t, ref };
    }

    const wrap = (t, c) => {
      switch (t) {
        case 'int': return `((${c})|0)`;
        case 'uint': return `((${c})>>>0)`;
        case 'u8': return `((${c})&255)`;
        case 'i8': return `((${c})<<24>>24)`;
        case 'u16': return `((${c})&65535)`;
        case 'i16': return `((${c})<<16>>16)`;
        case 'char': return `((${c})&255)`;
        case 'i64': return `Math.trunc(${c})`;
        case 'bool': return `((${c})?1:0)`;
        default: return c;
      }
    };
    const text = e => e.t === 'String' || e.t === 'cstr' ? e.c : e.t === '[]char' ? `R.cs(${e.c})` : `R.fmt(${e.c},"${e.t}")`;
    function conv(t, e, tok) {
      if (t === 'auto' || t === 'any' || e.t === 'any') return e.c;
      if (t === 'String') return text(e);
      if (t === 'cstr') { if (isText(e.t)) return text(e); if (e.c === '0') return '""'; err('Text was expected here', tok); }
      if (isNum(t)) {
        if (!isNum(e.t)) err(isText(e.t) ? `Cannot turn text into ${t}. For a String use .toInt()` : `Cannot use ${e.t.replace(/^\w+:/, '')} as a number`, tok);
        return t === e.t ? e.c : wrap(t, e.c);
      }
      if (/^struct/.test(t)) return `R.copy(${e.c})`;
      return e.c;
    }
    function arith(op, a, b, tok) {
      if (op === '+' && (a.t === 'String' || b.t === 'String')) return { c: `(${text(a)}+${text(b)})`, t: 'String' };
      if (/^([<>]=?|[!=]=)$/.test(op)) {
        if (isText(a.t) && isText(b.t)) return { c: `(${text(a)}${op}${text(b)}?1:0)`, t: 'bool' };
        return { c: `(${a.c}${op}${b.c}?1:0)`, t: 'bool' };
      }
      if ((!isNum(a.t) && a.t !== 'any') || (!isNum(b.t) && b.t !== 'any')) err(`"${op}" does not work between these two values${isText(a.t) || isText(b.t) ? '. Wrap the text in String(...)' : ''}`, tok);
      const fl = a.t === 'float' || b.t === 'float';
      if (/^(%|<<|>>|&|\||\^)$/.test(op) && fl) err(`"${op}" only works on whole numbers`, tok);
      if (fl) return { c: `(${a.c}${op}${b.c})`, t: 'float' };
      const t = a.t === 'i64' || b.t === 'i64' ? 'i64' : a.t === 'uint' || (b.t === 'uint' && !/<<|>>/.test(op)) ? 'uint' : 'int';
      if (op === '/') return { c: wrap(t, `R.div(${a.c},${b.c})`), t };
      if (op === '%') return { c: wrap(t, `R.mod(${a.c},${b.c})`), t };
      if (op === '*' && t !== 'i64') return { c: wrap(t, `Math.imul(${a.c},${b.c})`), t };
      if (op === '>>' && t === 'uint') return { c: `(${a.c}>>>${b.c})`, t };
      return { c: wrap(t, `${a.c}${op}${b.c}`), t };
    }

    const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
    function expr() { let e = assign(); while (eat(',')) { const b = assign(); e = { c: `(${e.c},${b.c})`, t: b.t }; } return e; }
    function assign() {
      const tok = T[p], l = ternary();
      if (T[p].k === 'op' && /^(=|[+\-*\/%&|^]=|<<=|>>=)$/.test(T[p].v)) {
        const op = T[p++].v;
        if (!l.lv) err('The left side of = cannot be changed', tok);
        const r = assign();
        const v = op === '=' ? r : arith(op.slice(0, -1), l, r, tok);
        return { c: `(${l.c}=${conv(l.t, v, tok)})`, t: l.t };
      }
      return l;
    }
    function ternary() {
      const c = binary(1);
      if (!eat('?')) return c;
      const a = assign(); need(':'); const b = assign();
      if (isText(a.t) || isText(b.t)) return { c: `(${c.c}?${text(a)}:${text(b)})`, t: a.t === 'String' || b.t === 'String' ? 'String' : 'cstr' };
      return { c: `(${c.c}?${a.c}:${b.c})`, t: a.t === 'float' || b.t === 'float' ? 'float' : a.t };
    }
    function binary(min) {
      let a = unary();
      for (;;) {
        const tok = T[p], pr = tok.k === 'op' ? PREC[tok.v] : 0;
        if (!pr || pr < min) return a;
        p++;
        const b = binary(pr + 1);
        a = tok.v === '&&' || tok.v === '||' ? { c: `(${a.c}${tok.v}${b.c}?1:0)`, t: 'bool' } : arith(tok.v, a, b, tok);
      }
    }
    const step = (e, d) => wrap(e.t, `${e.c}${d}1`);
    function unary() {
      const tok = T[p];
      if (tok.k === 'op') {
        if (eat('!')) { const e = unary(); return { c: `(${e.c}?0:1)`, t: 'bool' }; }
        if (eat('-')) { const e = unary(); if (!isNum(e.t)) err('Only numbers can be negated', tok); return { c: e.t === 'float' ? `(-${e.c})` : wrap(e.t === 'uint' ? 'uint' : 'int', `-${e.c}`), t: e.t === 'float' || e.t === 'uint' ? e.t : 'int' }; }
        if (eat('+')) return unary();
        if (eat('~')) { const e = unary(); return { c: wrap(e.t === 'uint' ? 'uint' : 'int', `~${e.c}`), t: e.t === 'uint' ? 'uint' : 'int' }; }
        if (is('++') || is('--')) {
          const d = T[p++].v[0], e = unary();
          if (!e.lv) err('This cannot be changed', tok);
          return { c: `(${e.c}=${step(e, d)})`, t: e.t };
        }
        if (eat('&')) { const e = unary(); if (isNum(e.t)) err('Pointers to single variables are not supported. Use a global variable', tok); return e; }
        if (is('*')) err('Reading through a pointer (*) is not supported. Use array[index]', tok);
        if (is('(')) {
          const save = p; p++;
          if (atType() || (T[p].k === 'id' && isTypeName(T[p].v) && T[p + 1].v === ')')) {
            const { t } = stars(type().t);
            if (eat(')')) { const e = unary(); return { c: conv(t, e, tok), t }; }
          }
          p = save;
        }
      }
      return postfix();
    }
    function args() {
      const a = [];
      if (!eat(')')) { do a.push(assign()); while (eat(',')); need(')'); }
      return a;
    }
    const PRINT = new Set(['print', 'println']);
    function method(o, name, tok) {
      const a = args();
      if (o.t === 'String' || o.t === 'cstr' || o.t === '[]char') {
        const S = Lab.api.STR;
        if (!Object.hasOwn(S, name)) err(`String has no function called ${name}`, tok);
        const code = `R.STR.${name}(${[text(o), ...a.map(x => isText(x.t) || x.t === 'char' ? text(x) : x.c)].join(',')})`;
        if (S[name].mut) { if (!o.lv) err(`${name}() needs a String variable`, tok); return { c: `(${o.c}=${code})`, t: 'String' }; }
        return { c: code, t: S[name].t || 'int' };
      }
      if (!o.t.startsWith('obj:')) err(`This value has no function called ${name}`, tok);
      const cls = o.t.slice(4), C = Lab.api.ALL[cls];
      if (typeof C.prototype[name] !== 'function') err(`${cls} has no function called ${name} in this simulator`, tok);
      let list;
      if (PRINT.has(name)) list = a.length ? [`R.fmt(${a[0].t === '[]char' ? `R.cs(${a[0].c})` : a[0].c},"${a[0].t === '[]char' ? 'cstr' : a[0].t}"${a[1] ? ',' + a[1].c : ''})`] : ['""'];
      else if (name === 'write' && (cls === 'Serial' || C.prototype.print) && a.length === 1 && isNum(a[0].t)) list = [`String.fromCharCode(${a[0].c})`];
      else list = a.map(x => isText(x.t) ? text(x) : x.c);
      const call = `${o.c}.${name}(${list.join(',')})`;
      return { c: C.prototype[name].constructor.name === 'GeneratorFunction' ? `(yield* ${call})` : call, t: METHOD_TYPES[name] || 'int' };
    }
    function callFn(name, tok) {
      if (Object.hasOwn(funcs, name)) {
        const f = funcs[name], a = args();
        if (a.length > f.params.length || a.length < f.params.filter(q => !q.def).length) err(`${name}() takes ${f.params.length} value${f.params.length === 1 ? '' : 's'}, but ${a.length} given`, tok);
        return { c: `(yield* $${name}(${a.map((x, i) => conv(f.params[i].t, x, tok)).join(',')}))`, t: f.t };
      }
      const v = T[p - 2] && find(name);
      if (v) err(`${name} is a variable, not a function`, tok);
      if (name === 'delay' || name === 'delayMicroseconds') {
        const a = args(); if (a.length !== 1) err(`${name}() takes one value`, tok);
        return { c: `(R.wait(${a[0].c}${name === 'delay' ? '*1000' : ''}),yield)`, t: 'void' };
      }
      if (Object.hasOwn(CLASSES, name)) { const a = args(); return { c: `new R.ALL.${name}(R${a.map(x => ',' + (isText(x.t) ? text(x) : x.c)).join('')})`, t: 'obj:' + name }; }
      if (name === 'String') { const a = args(); return { c: a.length ? (a[1] ? `R.fmt(${a[0].c},"${a[0].t}",${a[1].c})` : text(a[0])) : '""', t: 'String' }; }
      if (name === 'F') { const a = args(); return a[0]; }
      if (name === 'sprintf' || name === 'snprintf') {
        const a = args(), n = name === 'sprintf' ? 1 : 2;
        if (a.length <= n || a[0].t !== '[]char') err(`${name}() needs a char array first, such as char buf[20]`, tok);
        return { c: `R.toBuf(${a[0].c},${n === 2 ? a[1].c : a[0].c + '.length'},R.sprintf(${a.slice(n).map(x => isText(x.t) ? text(x) : x.c).join(',')}))`, t: 'int' };
      }
      if (/^(min|max|constrain|abs|sq)$/.test(name)) {
        const a = args(), t = a.some(x => x.t === 'float') ? 'float' : a.some(x => x.t === 'uint') && name !== 'abs' ? 'uint' : 'int';
        if (a.length !== { min: 2, max: 2, constrain: 3, abs: 1, sq: 1 }[name]) err(`Wrong number of values for ${name}()`, tok);
        return { c: `R.${name}(${a.map(x => x.c).join(',')})`, t };
      }
      if (Object.hasOwn(BASE, name)) { const a = args(); if (a.length !== 1) err('One value expected', tok); return { c: conv(BASE[name], a[0], tok), t: BASE[name] }; }
      if (Object.hasOwn(BUILTINS, name)) {
        const a = args(), n = BUILTINS[name];
        return { c: `R.${name}(${a.map(x => isText(x.t) ? text(x) : x.c).join(',')})`, t: n };
      }
      err(`The function ${name}() was not found. Check the spelling and capitals`, tok);
    }
    function postfix() {
      const tok = T[p++];
      let e;
      if (tok.k === 'num') e = { c: tok.v < 0 ? `(${tok.v})` : String(tok.v), t: tok.t };
      else if (tok.k === 'str') e = { c: JSON.stringify(tok.v), t: 'cstr' };
      else if (tok.k === 'char') e = { c: String(tok.v), t: 'char' };
      else if (tok.v === '(' && tok.k === 'op') { e = expr(); need(')'); }
      else if (tok.v === '{' && tok.k === 'op') err('A { list } can only be used when a variable is created', tok);
      else if (tok.k === 'id') {
        const n = tok.v;
        if (n === '__DATE__' || n === '__TIME__') { const d = new Date(), z = v => String(v).padStart(2, '0'); e = { c: JSON.stringify(n === '__DATE__' ? `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${d.getFullYear()}` : `${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`), t: 'cstr' }; }
        else if (n === 'sizeof') {
          need('(');
          if (atType() || isTypeName(T[p].v)) { const { t } = stars(type().t); need(')'); e = { c: String(SIZE[t] || 4), t: 'uint' }; }
          else { const x = expr(); need(')'); let t = x.t, c = '1'; while (t.startsWith('[]')) { c = `${c}*${x.c}.length`; t = t.slice(2); break; } let inner = t, extra = x.c + '[0]'; while (inner.startsWith('[]')) { c += `*${extra}.length`; extra += '[0]'; inner = inner.slice(2); } e = { c: `(${c}*${SIZE[inner] || 4})`, t: 'uint' }; }
        } else if (is('(') && !find(n)) { p++; e = callFn(n, tok); }
        else {
          const v = find(n);
          if (v) e = { c: v.c, t: v.t, lv: !v.konst };
          else if (Object.hasOwn(OBJ, n)) e = { c: `R.${n}`, t: 'obj:' + OBJ[n] };
          else if (Object.hasOwn(funcs, n)) e = { c: `$${n}`, t: 'fn' };
          else if (Object.hasOwn(CONSTS, n)) e = { c: `(${CONSTS[n]})`, t: Number.isInteger(CONSTS[n]) ? 'int' : 'float' };
          else err(`"${n}" is not declared. Check the spelling and capitals`, tok);
        }
      } else err(`Did not expect "${tok.v}" here`, tok);
      for (;;) {
        const t = T[p];
        if (t.k !== 'op') return e;
        if (eat('[')) {
          const i = expr(); need(']');
          if (e.t === 'cstr' || e.t === 'String') e = { c: `(${e.c}.charCodeAt(${i.c})||0)`, t: 'char' };
          else if (e.t.startsWith('[]')) e = { c: `${e.c}[R.ix(${e.c},${i.c})]`, t: e.t.slice(2), lv: true };
          else err('Only arrays and text can be indexed with [ ]', t);
        } else if (is('.') || is('->')) {
          p++; const n = ident();
          if (eat('(')) e = method(e, n, t);
          else {
            if (e.t.startsWith('obj:')) { const C = Lab.api.ALL[e.t.slice(4)], f = C?.FIELDS?.[n]; if (!f) err(`${e.t.slice(4)} has no field called ${n} in this simulator`, t); e = { c: `${e.c}.${n}`, t: f, lv: true }; continue; }
            if (!e.t.startsWith('struct:')) err(`This value has no field called ${n}`, t);
            const f = structs[e.t.slice(7)].find(q => q.n === n);
            if (!f) err(`${e.t.slice(7)} has no field called ${n}`, t);
            e = { c: `${e.c}.${n}`, t: f.t, lv: true };
          }
        } else if (is('++') || is('--')) {
          const d = T[p++].v[0];
          if (!e.lv) err('This cannot be changed', t);
          e = { c: `(${e.c}=${step(e, d)},${wrap(e.t, `${e.c}${d === '+' ? '-' : '+'}1`)})`, t: e.t };
        } else return e;
      }
    }

    function zero(t) {
      if (isNum(t)) return '0';
      if (t === 'String' || t === 'cstr') return '""';
      if (t.startsWith('struct:')) return `{${structs[t.slice(7)].map(f => `${f.n}:${f.dims.length ? arrZero(f.dims, f.t) : zero(f.t)}`).join(',')}}`;
      return '0';
    }
    const arrZero = (dims, t) => {
      const inner = t.slice(2);
      return `Array.from({length:${dims[0]}},()=>${dims.length > 1 ? arrZero(dims.slice(1), inner) : zero(inner)})`;
    };
    function init(t, dims) { // initialiser after "=" or directly at "{"
      const tok = T[p];
      if (t.startsWith('[]')) {
        const it = t.slice(2);
        if (it === 'char' && tok.k === 'str') { p++; return `R.chars(${JSON.stringify(tok.v)},${dims[0] || tok.v.length + 1})`; }
        if (!is('{')) { const e = assign(); if (e.t !== t && e.t !== 'any') err('An array needs a { list } of values', tok); return e.c; }
        p++;
        const list = [];
        while (!eat('}')) { list.push(init(it, dims.slice(1))); if (!eat(',')) { need('}'); break; } }
        if (dims[0]) return `R.pad([${list.join(',')}],${dims[0]},()=>${dims.length > 1 ? arrZero(dims.slice(1), it) : zero(it)})`;
        return `[${list.join(',')}]`;
      }
      if (is('{')) {
        p++;
        if (t.startsWith('struct:')) {
          const fs = structs[t.slice(7)], out = [];
          let i = 0;
          while (!eat('}')) { const f = fs[i++]; if (!f) err('Too many values for this struct', tok); out.push(`${f.n}:${init(f.t, f.dims)}`); if (!eat(',')) { need('}'); break; } }
          return `Object.assign(${zero(t)},{${out.join(',')}})`;
        }
        if (eat('}')) return zero(t);
        const v = init(t, []); need('}'); return v;
      }
      const e = assign();
      if (t === 'auto') return e;
      return conv(t, e, tok);
    }
    function dimsOf() { const d = []; while (eat('[')) { d.push(is(']') ? 0 : expr().c); need(']'); } return d; }

    // Declarations. Returns JS. top: hoisted to the module scope.
    function decl(ty, first) {
      const out = [];
      for (;;) {
        let t = ty.t, name, tok;
        if (first) ({ t, name, tok } = first), first = null;
        else { ({ t } = stars(ty.t)); tok = T[p]; name = ident(); }
        const dims = dimsOf();
        for (let i = 0; i < dims.length; i++) t = '[]' + t;
        const scope = scopes[scopes.length - 1];
        if (Object.hasOwn(scope, name)) err(`${name} is declared twice`, tok);
        if (t === 'void') err('A variable cannot be void', tok);
        const js = ty.stat && scopes.length > 1 ? `$${name}$${++uid}` : '$' + name;
        let v;
        if (t.startsWith('obj:')) {
          let a = [];
          if (eat('(')) a = args(); else if (eat('=')) { const e = assign(); if (e.t !== t) err('Wrong value for this object', tok); v = e.c; }
          v ??= `new R.ALL.${t.slice(4)}(R${a.map(x => ',' + (isText(x.t) ? text(x) : x.c)).join('')})`;
        } else if (eat('=') || is('{')) {
          const r = init(t, dims);
          if (typeof r === 'object') { t = r.t; v = r.c; } else v = r;
        } else if (is('(')) { p++; const e = assign(); need(')'); v = conv(t, e, tok); }
        else v = dims.length ? arrZero(dims.map((d, i) => d || err('Give this array a size', tok)), t) : zero(t);
        scope[name] = { t, c: js };
        if (ty.stat && scopes.length > 1) statics.push(`let ${js}=${v};`);
        else out.push(`let ${js}=${v};`);
        if (!eat(',')) break;
      }
      need(';');
      return out.join('');
    }

    const TICK = 'if((M.t+=.2)>M.lim)yield;';
    function body() { scopes.push({}); const s = stmt(); scopes.pop(); return s; }
    function block() { need('{'); scopes.push({}); let s = ''; while (!is('}')) { if (T[p].k === 'eof') err('A closing } is missing'); s += stmt() + '\n'; } p++; scopes.pop(); return `{${s}}`; }
    function cond() { need('('); const e = expr(); need(')'); if (e.t === 'void') err('This has no value to test'); return e.c; }
    function stmt() {
      const tok = T[p], L = `M.l=${tok.line};`;
      if (is('{')) return block();
      if (eat(';')) return ';';
      if (tok.k === 'id') switch (tok.v) {
        case 'if': { p++; const c = cond(), a = body(); return `${L}if(${c}){${a}}${eat('else') ? `else{${body()}}` : ''}`; }
        case 'while': { p++; const c = cond(); return `${L}while(${c}){${TICK}${body()}}`; }
        case 'do': { p++; const b = body(); need('while'); const c = cond(); need(';'); return `do{${TICK}${b}}while(${c});`; }
        case 'for': {
          p++; need('('); scopes.push({});
          let a = '';
          if (atType()) a = decl(type()); else if (!eat(';')) { a = expr().c + ';'; need(';'); }
          const c = is(';') ? '1' : expr().c; need(';');
          const s = is(')') ? '' : expr().c; need(')');
          const b = body(); scopes.pop();
          return `${L}{${a}for(;${c};${s}){${TICK}${b}}}`;
        }
        case 'switch': {
          p++; const c = cond(); need('{'); scopes.push({});
          let s = '';
          while (!eat('}')) {
            if (T[p].k === 'eof') err('A closing } is missing');
            if (eat('case')) { s += `case ${ternary().c}:`; need(':'); } else if (eat('default')) { need(':'); s += 'default:'; } else s += stmt();
          }
          scopes.pop(); return `${L}switch(${c}){${s}}`;
        }
        case 'break': case 'continue': p++; need(';'); return tok.v + ';';
        case 'return': {
          p++;
          if (eat(';')) return 'return 0;';
          const e = expr(); need(';');
          if (retType === 'void') { if (e.t === 'void') return `${e.c};return 0;`; err('This function is void, so it cannot return a value', tok); }
          return `${L}return ${conv(retType, e, tok)};`;
        }
        case 'goto': case 'try': case 'template': case 'class': case 'using': err(`"${tok.v}" is not supported in this simulator`);
      }
      if (atType()) return L + decl(type());
      const e = expr(); need(';');
      return `${L}${e.c};`;
    }
    function params() {
      const ps = [];
      if (eat(')')) return ps;
      if (is('void') && T[p + 1].v === ')') { p += 2; return ps; }
      do {
        const tok = T[p]; let { t, ref } = stars(type().t);
        const n = T[p].k === 'id' ? ident() : '_' + ps.length;
        if (eat('[')) { if (!is(']')) expr(); need(']'); t = '[]' + t; }
        if (ref && (isNum(t) || t === 'String')) {
          // const String& is harmless; a writable reference is not
          let k = p, konst = false; while (T[--k] !== tok); konst = tok.v === 'const';
          if (!konst) err('Reference parameters (&) are not supported. Return the value or use a global', tok);
        }
        let def; if (eat('=')) def = conv(t, assign(), tok);
        ps.push({ n, t, def });
      } while (eat(','));
      need(')');
      return ps;
    }
    function skipBlock() { let d = 0; do { if (is('{')) d++; if (is('}')) d--; if (T[p].k === 'eof') err('A closing } is missing'); p++; } while (d); }
    function aggregates() { // struct and enum at the top level
      if (is('enum')) {
        p++; if (is('class')) p++;
        const n = T[p].k === 'id' ? ident() : null; if (n) enums.add(n);
        if (eat(':')) type();
        need('{'); let base = '-1', k = 0, s = '';
        while (!eat('}')) {
          const e = ident(); if (eat('=')) { base = ternary().c; k = 0; } else k++;
          scopes[0][e] = { t: 'int', c: `(${base}+${k})`, konst: true };
          if (!eat(',')) { need('}'); break; }
        }
        need(';'); return true;
      }
      if (is('struct') && T[p + 2].v === '{') {
        p++; const n = ident(); structs[n] = []; need('{');
        while (!eat('}')) {
          const b = type();
          do { let { t } = stars(b.t); const f = ident(), dims = dimsOf(); dims.forEach(() => { t = '[]' + t; }); structs[n].push({ n: f, t, dims }); } while (eat(','));
          need(';');
        }
        need(';'); return true;
      }
      return false;
    }

    // pass 1: collect signatures so functions can be used before they are written
    while (T[p].k !== 'eof') {
      const save = p;
      try {
        if (aggregates()) continue;
        const { t } = stars(type().t);
        if (T[p].k === 'id' && T[p + 1].v === '(') {
          const name = ident(); p++;
          if (!t.startsWith('obj:') && !(T[p].k === 'num' || T[p].k === 'str')) {
            const ps = params();
            if (is('{') || is(';')) { if (!funcs[name] || is('{')) { if (funcs[name]?.done) err(`${name}() is written twice`); funcs[name] = { t, params: ps, done: is('{') }; } if (is('{')) skipBlock(); else p++; continue; }
          }
        }
        while (!is(';') && T[p].k !== 'eof') { if (is('{')) skipBlock(); else p++; }
        p++;
      } catch (e) {
        if (!(e instanceof CompileError)) throw e;
        if (/written twice|Reference|closing/.test(e.message)) throw e;
        p = save; while (T[p].k !== 'eof' && !is(';') && !is('{')) p++;
        if (is('{')) skipBlock(); else if (T[p].k !== 'eof') p++;
      }
    }
    // pass 2: generate
    p = 0; for (const k in structs) delete structs[k]; scopes[0] = {};
    let js = '', fjs = '';
    while (T[p].k !== 'eof') {
      if (eat(';') || aggregates()) continue;
      if (!isTypeName(T[p].v) && !QUAL.has(T[p].v)) err(T[p].v === '}' ? 'There is one closing } too many' : `"${T[p].v}" cannot be here. Code must be inside a function such as setup() or loop()`);
      const ty = type(), { t } = stars(ty.t), tok = T[p], name = ident();
      if (is('(') && Object.hasOwn(funcs, name)) {
        p++; const ps = params();
        if (eat(';')) continue;
        scopes.push({}); retType = t;
        for (const q of ps) scopes[1][q.n] = { t: q.t, c: '$' + q.n };
        const b = block(); scopes.pop();
        fjs += `function* $${name}(${ps.map(q => '$' + q.n + (q.def ? '=' + q.def : '')).join(',')}){${b}return ${zero(t)};}\n`;
        continue;
      }
      js += `M.l=${tok.line};` + decl({ t, stat: false }, { t, name, tok }) + '\n';
    }
    for (const f of ['setup', 'loop']) if (!funcs[f]?.done) throw new CompileError(`The sketch needs a ${f}() function`, 1);
    // Globals live in the generator so initialisers may call anything the runtime offers.
    return `return function*(R,M){"use strict";\n${js}${statics.join('\n')}\n${fjs}yield* $setup();for(;;){yield* $loop();if((M.t+=1)>M.lim)yield;}}`;
  };
})();
