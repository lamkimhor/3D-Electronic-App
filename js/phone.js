// Phone tab: a pretend phone on the lab Wi-Fi. It opens pages served by the ESP32 and talks to it over Bluetooth.
{
  const Lab = globalThis.Lab, $ = s => document.querySelector(s);
  const frame = $('#page'), wst = $('#wifist'), bst = $('#btst'), bout = $('#btout');
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  $('#nets').innerHTML = Lab.NETS.map(n => `<li><b>${esc(n.ssid)}</b>${n.pass ? `, password <code>${esc(n.pass)}</code>` : ', open (no password)'}</li>`).join('');
  const R = () => Lab.app?.running() && Lab.app.sim().mcu?.R;
  const show = html => { frame.srcdoc = html; };
  const note = (t, sub = '') => show(`<body style="font:15px system-ui,sans-serif;color:#555;padding:24px;text-align:center"><p style="font-size:34px;margin:10px">📶</p><p><b>${esc(t)}</b></p><p>${esc(sub)}</p></body>`);
  note('Phone browser', 'Run a sketch that joins the Wi-Fi and starts a web server, then press Go.');

  let pending = null;
  function go(addr) {
    const r = R(); $('#url').value = addr;
    if (!r) return note('Press Run first', 'The ESP32 has to be running to answer.');
    let u; try { u = new URL(/^https?:\/\//.test(addr) ? addr : 'http://' + addr); } catch { return note('That address is not valid'); }
    const ip = r.WiFi.ap ? '192.168.4.1' : r.WiFi.localIP();
    if (r.WiFi.st !== 3) return note('The ESP32 is not on Wi-Fi yet', 'Its sketch needs WiFi.begin("LabWiFi", "esp32lab") and to wait for WL_CONNECTED.');
    if (u.hostname !== ip && u.hostname !== 'esp32-lab.local') return note(`Nothing answered at ${u.hostname}`, `The ESP32 has the address ${ip}.`);
    if (!r.web?.up) return note('No web server is running', 'Create a WebServer server(80), add server.on(...) routes and call server.begin().');
    const args = Object.fromEntries(u.searchParams), req = { path: u.pathname || '/', args, res: x => { clearTimeout(pending); pending = null; const html = /html/i.test(x.type) ? x.body : `<pre style="font:14px monospace;white-space:pre-wrap;padding:12px">${esc(x.body)}</pre>`; show(x.code >= 400 ? `<p style="font:600 14px system-ui;color:#b33;padding:8px 12px;margin:0;background:#fee">Error ${x.code}</p>` + html : html); } };
    r.web.q.push(req); frame.srcdoc = '<body style="font:15px system-ui;color:#777;padding:24px">Loading…</body>';
    clearTimeout(pending); pending = setTimeout(() => { if (!req.done) note('The ESP32 did not answer', 'loop() has to call server.handleClient() often.'); }, 6000);
  }
  // links and forms inside the page go back to the ESP32 (the page itself runs no scripts)
  frame.addEventListener('load', () => {
    const d = frame.contentDocument; if (!d) return; const base = $('#url').value;
    d.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (!a) return; e.preventDefault(); try { go(new URL(a.getAttribute('href'), base).href); } catch {} });
    d.addEventListener('submit', e => { e.preventDefault(); const f = e.target, u = new URL(f.getAttribute('action') || '', base); for (const [k, v] of new FormData(f)) u.searchParams.set(k, v); if (e.submitter?.name) u.searchParams.set(e.submitter.name, e.submitter.value); go(u.href); });
  });
  $('#urlf').addEventListener('submit', e => { e.preventDefault(); go($('#url').value.trim()); });
  $('#phtabs').onclick = e => { const k = e.target.dataset.ph; if (!k) return; for (const b of $('#phtabs').children) b.setAttribute('aria-pressed', b.dataset.ph === k); for (const x of ['web', 'bt', 'tg', 'cam']) $('#ph-' + x).hidden = k !== x; };

  // Bluetooth terminal
  let name = '';
  const ph = Lab.phone = {
    btLinked: false,
    bt(n) { name = n; ph.btLinked = false; status(); },
    btOut(s) { bout.textContent = (bout.textContent + s.replace(/\r/g, '')).slice(-6000); bout.scrollTop = bout.scrollHeight; },
    show(k) { $(`#phtabs [data-ph=${k}]`)?.click(); },
    onBot: null, // set by telegram.js to copy the bot's answers to a real chat
    live: null, // telegram.js: true while a real chat is connected
    tgSend: m => tgSend(m, 0, true), // a message that came from the real chat
    tgIn(s) { bubble(s, 'in'); }, // a line from the Arduino, passed on by the NodeMCU
    tgPhoto(c, name, caption) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Photo: ' + name); c.className = 'tg in pic'; add(c); ph.onBot?.({ photo: c, text: caption || 'Photo from the ESP32-CAM: ' + name, buttons: caption ? null : [[['Again', '/photo'], ['Menu', '/menu']]] }); },
    reset() { $('#tgchat').textContent = ''; name = ''; ph.btLinked = false; bout.textContent = ''; status(); note('Phone browser', 'Run a sketch that joins the Wi-Fi and starts a web server, then press Go.'); },
  };
  // Telegram chat: messages travel phone -> NodeMCU -> the serial port its TX is wired to
  const add = b => { const c = $('#tgchat'); c.append(b); while (c.children.length > 80) c.firstChild.remove(); c.scrollTop = c.scrollHeight; };
  function bubble(s, who) { const b = document.createElement('p'); b.className = 'tg ' + who; b.textContent = s.split(' | ').join('\n'); add(b); if (who !== 'out') ph.onBot?.({ text: b.textContent }); }
  const node = () => { const s = Lab.app?.sim(); return Lab.app?.running() ? s.parts.find(p => p.type === 'nodemcu' && !p.dead) : null; };
  function tgSend(m, tries = 0, real = false) {
    m = m.trim(); if (!m) return; if (!tries) bubble(m, 'out'); const s = Lab.app.sim(), d = node(), say = t => bubble(t, 'note');
    if (!tries && ph.live?.() && ph.extra?.(m)) return; // the menu of the real bot
    if (!tries && ph.live?.() && m[0] !== '/') { if (!real) ph.onBot({ text: m }); if (!d) return; } // ordinary text is a chat between the lab and the real phone
    if (!Lab.app.running()) return say('Press Run in the lab first.'); if (!tries && Lab.camera?.command(m, t => bubble(t, 'in'))) return; if (!d) return say('Add a NodeMCU ESP8266 or an ESP32-CAM to the bench. They connect your project to Telegram.'); if (!d._pw) return say('The NodeMCU has no power. Wire 5V to its VIN pin and GND to GND.'); if (!d._online && tries < 60) { if (!tries) say('Waiting for the NodeMCU to join the Wi-Fi…'); setTimeout(() => tgSend(m, tries + 1, real), 300); return; } // keep the message until it is online
    const ports = s.mcu?.R.ports || [], q = ports.find(q => q.on && s.linked(s.net(d, 'TX'), s.gpioNet(q.prx)));
    if (!q) return say('The message reached the NodeMCU, but its TX pin does not lead to a serial RX pin that the sketch has started (for example Serial1.begin(9600)).'); if (q.baud !== d.props.baud) return say(`The NodeMCU talks at ${d.props.baud} baud, but the sketch uses ${q.baud}.`); q.rx += m + '\n'; d._blink = s.t;
  }
  let keys = '';
  function quick(cam, nd) { const l = [...(cam ? ['/photo', '/flash'] : []), ...(cam && !nd ? ['/status'] : ['/feed', '/status', '/amount 300', '/time 18:30'])]; if (keys !== (keys = l.join())) $('#tgkeys').innerHTML = l.map(t => `<button type="button">${t}</button>`).join(''); }
  $('#tgkeys').onclick = e => { if (e.target.tagName === 'BUTTON') tgSend(e.target.textContent); };
  $('#tgf').addEventListener('submit', e => { e.preventDefault(); tgSend($('#tgmsg').value); $('#tgmsg').value = ''; });
  function status() {
    const nd = node(), cam = Lab.app?.sim().parts.find(p => p.type === 'espcam'); quick(cam, Lab.app?.sim().parts.some(p => p.type === 'nodemcu')); $('#tgst').textContent = !Lab.app?.running() ? 'Press Run first.' : cam && !nd ? (cam._online ? 'Camera bot, online' : cam._pw ? 'The camera is starting…' : 'The camera has no power.') : !nd ? 'No NodeMCU or ESP32-CAM on the bench.' : !nd._pw ? 'The NodeMCU has no power.' : nd._online ? 'Fish feeder bot, online' : 'The NodeMCU is joining the Wi-Fi…'; $('#tgst').classList.toggle('ok', !!(nd || cam)?._online);
    const r = R(), on = r?.bt?.on;
    bst.textContent = !r ? 'Press Run first.' : !on ? 'The sketch has not started Bluetooth yet (SerialBT.begin("name")).' : ph.btLinked ? `Connected to ${name}` : `${name} is ready to pair.`;
    $('#btlink').textContent = ph.btLinked ? 'Disconnect' : `Connect${on ? ' to ' + name : ''}`; $('#btlink').disabled = !on;
    const w = r?.WiFi; wst.textContent = !r ? 'ESP32 not running' : w.st === 3 ? `ESP32 on ${w.ap ? 'its own hotspot ' + w.ap : w.ssid}, address ${w.ap ? '192.168.4.1' : w.localIP()}` : w.t ? `ESP32 joining ${w.ssid}…` : 'ESP32 not on Wi-Fi';
    wst.classList.toggle('ok', w?.st === 3);
  }
  setInterval(() => { if (!$('#phone').hidden) status(); if (!R()) ph.btLinked = false; }, 400);
  $('#btlink').onclick = () => { if (!R()?.bt?.on) return; ph.btLinked = !ph.btLinked; ph.btOut(ph.btLinked ? `[Connected to ${name}]\n` : '[Disconnected]\n'); status(); };
  $('#btsend').addEventListener('submit', e => { e.preventDefault(); const r = R(), m = $('#btmsg').value; if (!r?.bt?.on || !ph.btLinked) { ph.btOut('[Connect first]\n'); return; } r.bt.rx += m + '\n'; ph.btOut('> ' + m + '\n'); $('#btmsg').value = ''; });
}
