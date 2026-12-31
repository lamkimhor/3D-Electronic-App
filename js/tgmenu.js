// The menu of the real Telegram bot: every command it understands, and the buttons under its messages.
{
  const Lab = globalThis.Lab, ph = Lab.phone, P = Lab.PARTS, $ = q => document.querySelector(q);
  const parts = () => Lab.app.st().parts, has = t => parts().some(p => p.type === t), cam = () => parts().find(p => p.type === 'espcam');
  const title = () => { const o = $('#example'); return o.value === '' ? 'My project' : o.selectedOptions[0].textContent; };
  // buttons are rows of [label, command]
  const say = (text, buttons) => { ph.nextButtons = buttons || null; ph.tgIn(text); ph.nextButtons = null; };
  const back = [['Menu', '/menu']];
  const presses = () => parts().filter(p => p.type === 'button');

  function menu(head) {
    const c = cam(), rows = [];
    if (c) rows.push([['Take a photo', '/photo'], [c._flash ? 'Flash off' : 'Flash on', c._flash ? '/flash off' : '/flash on'], ['What do you see?', '/look']], [['Red ball', '/see red'], ['Green ball', '/see green'], ['Blue ball', '/see blue']], [['Person', '/see person'], ['Nothing', '/see none'], [c.props.moves ? 'Stop moving' : 'Move it', c.props.moves ? '/move off' : '/move on']], [[watch ? 'Alerts off' : 'Alerts on', watch ? '/alert off' : '/alert on']]);
    if (has('feeder')) rows.push([['Feed the fish', '/feed'], ['Feeder status', '/status']], [['100 g', '/amount 100'], ['300 g', '/amount 300'], ['500 g', '/amount 500']]);
    if (presses().length) rows.push(presses().slice(0, 3).map((p, i, l) => [l.length > 1 ? `Press button ${i + 1}` : 'Press the button', '/press ' + (i + 1)]));
    rows.push([['Picture of the bench', '/bench'], ['Parts and values', '/parts']], [['Serial monitor', '/serial'], ['Circuit check', '/checks']], [['Choose a project', '/projects'], Lab.app.running() ? ['Stop', '/stop'] : ['Run', '/run']]);
    say(`${typeof head === 'string' && head ? head : '3D electronics lab'}\nProject: ${title()}\nThe simulation is ${Lab.app.running() ? 'running' : 'stopped'}.`, rows);
  }
  const HELP = `You can press the buttons in /menu, or type:

/photo - photo from the camera
/flash on, /flash off - camera light
/look - what the camera sees
/see red - put a ball in front: red, green, blue, person, none
/position 30 - move it, 0 is left and 100 is right
/distance 50 - how far away it is, in cm
/alert on - get a photo when the camera sees something new
/bench - picture of the 3D bench
/parts - all parts and their values
/set led1 color blue - change a setting of a part
/press 1 - press a button on the bench
/serial - last lines of the serial monitor
/say hello - send text to the board
/checks - problems in the circuit
/projects - choose a project
/run, /stop - start or stop

Fish feeder project: /feed, /status, /amount 300, /time 18:30`;

  // sent each time the lab comes online: the commands that work in this project, with the buttons
  ph.hello = () => {
    const l = [...(cam() ? ['/photo - take a photo', '/look - what the camera sees', '/flash on - camera light', '/alert on - photo when something new appears'] : []), ...(has('feeder') ? ['/feed - feed the fish', '/status - food left and next feeding', '/amount 300 - grams for one feeding', '/time 18:30 - set feeding time 3'] : []),
      ...(presses().length ? ['/press 1 - press a button'] : []), '/bench - picture of the 3D bench', '/parts - parts and values', '/projects - choose a project', '/menu - all buttons', '/help - all commands'];
    menu(`The 3D lab is online!\n\nCommands:\n${l.join('\n')}\n`);
  };

  // ---- alerts: a photo each time the camera sees something new --------------------
  let watch = false, seen = null, last = 0;
  setInterval(() => {
    if (!watch || !ph.live?.()) return; const c = cam(), s = Lab.app.sim(); if (!c || !c._online || !Lab.app.running()) return;
    const now = Lab.camera.found(c, s.t).see; if (now === seen || Date.now() - last < 4000) return; const was = seen; seen = now; if (was === null) return; last = Date.now();
    if (now === 'none') say('Alert: the camera sees nothing now.'); else ph.tgSend('/photo');
  }, 700);

  const PAGE = 8;
  function projects(page = 1) {
    const l = Lab.EXAMPLES, n = Math.ceil(l.length / PAGE), k = Math.min(n, Math.max(1, page | 0)), from = (k - 1) * PAGE;
    say(`Choose a project (page ${k} of ${n})`, [...l.slice(from, from + PAGE).map((e, i) => [[e.name.slice(0, 60), '/project ' + (from + i + 1)]]), [...(k > 1 ? [['Back', '/projects ' + (k - 1)]] : []), ...(k < n ? [['More', '/projects ' + (k + 1)]] : [])], back].filter(r => r.length));
  }
  function open(n) {
    const e = Lab.EXAMPLES[n - 1]; if (!e) return say('There is no project with that number.', [[['Choose a project', '/projects']]]);
    const ex = $('#example'); ex.value = String(n - 1); ex.onchange(); Lab.app.tab('phone'); ph.show('tg'); seen = null;
    say(`Opened: ${e.name}`, [[['Picture of the bench', '/bench'], ['Menu', '/menu']]]);
  }
  function bench() {
    const url = Lab.app.shot(); if (!url) return say('I could not take a picture of the bench.', [back]); const im = new Image();
    im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); ph.tgPhoto(c, title(), 'The bench: ' + title()); }; im.src = url;
  }
  function list() {
    const s = Lab.app.sim(), on = Lab.app.running() && s.V, l = parts().filter(p => !P[p.type].board).map(p => {
      const D = P[p.type]; let v = ''; try { v = on && D.live ? D.live(p, s) : on && D.read ? `${(Math.abs(s.cur(p, 'i')) * 1000).toFixed(1)} mA` : ''; } catch {}
      const set = (D.edit || []).map(e => `${e.k}=${typeof p.props[e.k] === 'number' ? +p.props[e.k].toPrecision(4) : p.props[e.k]}`).join(', '); return `${p.id}: ${D.name}${p.dead ? ' (damaged)' : ''}${v ? '\n   ' + v : ''}${set ? '\n   settings: ' + set : ''}`;
    });
    const out = []; let n = 0; for (const x of l) { if ((n += x.length + 1) > 3500) { out.push('…'); break; } out.push(x); } say(out.join('\n') || 'The bench is empty.', [back]);
  }
  const change = (p, k, v) => { p.props[k] = v; Lab.app.sim().changed(); Lab.app.save(); };
  const needCam = f => a => { const c = cam(); if (!c) return say('This project has no ESP32-CAM.', [[['Choose a project', '/projects']]]); f(c, a); };
  const number = (a, lo, hi) => { const n = parseFloat(a); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

  const DO = {
    menu: () => menu(), start: () => ph.hello(), help: () => say(HELP, [back]), projects: a => projects(+a || 1), project: a => open(+a), bench, parts: list,
    run: () => { Lab.app.run(); Lab.app.tab('phone'); ph.show('tg'); say(Lab.app.running() ? 'The simulation is running.' : 'It could not start. The sketch has a mistake: ' + (Lab.app.checks().at(-1) || ''), [back]); },
    stop: () => { Lab.app.stop(); say('The simulation is stopped.', [[['Run', '/run'], ['Menu', '/menu']]]); },
    serial: () => { const t = Lab.app.serial().replace(/\r/g, '').trimEnd().split('\n').slice(-12).join('\n'); say(t ? 'Serial monitor:\n' + t : 'The serial monitor is empty.', [[['Again', '/serial'], ['Menu', '/menu']]]); },
    say: a => { const m = Lab.app.sim().mcu; if (!a) return say('Write the text after the command, for example: /say hello'); if (!m) return say('Press Run first.', [[['Run', '/run']]]); m.R.Serial.rx += a + '\n'; say(`Sent to the board: ${a}`, [[['Serial monitor', '/serial']]]); },
    checks: () => { const l = Lab.app.checks(); say(l.length ? 'Circuit check:\n' + l.map(x => '• ' + x).join('\n') : 'No problems found.', [back]); },
    press: a => {
      const l = presses(), p = l[(+a || 1) - 1]; if (!p) return say(l.length ? `This project has ${l.length} button${l.length > 1 ? 's' : ''}.` : 'This project has no push button.', [back]); if (!Lab.app.running()) return say('Press Run first.', [[['Run', '/run']]]);
      p._down = true; Lab.app.sim().changed(); setTimeout(() => { p._down = false; Lab.app.sim().changed(); }, 400); say('Pressed.', [[['Press again', '/press ' + (+a || 1)], ['Menu', '/menu']]]);
    },
    set: a => {
      const [id, k, ...v] = a.split(/\s+/), p = parts().find(q => q.id.toLowerCase() === (id || '').toLowerCase()); if (!p) return say('Write a part from /parts, for example: /set led1 color blue', [[['Parts and values', '/parts']]]); if (!k || !v.length) return say(`Write the setting and its value, for example: /set ${p.id} ${P[p.type].edit?.[0]?.k || 'color'} …`, [[['Parts and values', '/parts']]]);
      try { Lab.app.snap(); const r = Lab.aiTools.setProp(p, k, v.join(' ')); Lab.app.changed(p, true); Lab.app.save(); say(`Changed ${p.id}: ${typeof r === 'string' ? r : v.join(' ')}`, [[['Picture of the bench', '/bench'], ['Menu', '/menu']]]); } catch (e) { say(e.message[0].toUpperCase() + e.message.slice(1), [[['Parts and values', '/parts']]]); }
    },
    look: needCam(() => Lab.camera.command('/camera', t => say(t, [[['Take a photo', '/photo'], ['Menu', '/menu']]]))),
    see: needCam((c, a) => { const k = { person: 'person', none: 'none', nothing: 'none', red: 'red', green: 'green', blue: 'blue' }[a.toLowerCase()]; if (!k) return say('Choose one:', [[['Red ball', '/see red'], ['Green ball', '/see green'], ['Blue ball', '/see blue']], [['Person', '/see person'], ['Nothing', '/see none']]]); change(c, 'see', k); say(k === 'none' ? 'There is nothing in front of the camera now.' : `In front of the camera: ${k === 'person' ? 'a person' : `a ${k} ball`}.`, [[['Take a photo', '/photo'], ['Menu', '/menu']]]); }),
    move: needCam((c, a) => { const on = !/off/i.test(a); if (!on) c.props.x = Lab.camera.scene(c, Lab.app.sim().t).x; change(c, 'moves', on); say(on ? 'It moves by itself.' : 'It stands still.', [[['Take a photo', '/photo'], ['Menu', '/menu']]]); }),
    position: needCam((c, a) => { const n = number(a, 0, 100); if (n === null) return say('Write a number from 0 (left) to 100 (right), for example: /position 30'); c.props.moves = false; change(c, 'x', n); say(`Position: ${n}%`, [[['Take a photo', '/photo'], ['Menu', '/menu']]]); }),
    distance: needCam((c, a) => { const n = number(a, 7, 200); if (n === null) return say('Write a distance from 7 to 200 cm, for example: /distance 50'); change(c, 'dist', n); say(`Distance: ${n} cm`, [[['Take a photo', '/photo'], ['Menu', '/menu']]]); }),
    alert: needCam((c, a) => { watch = !/off/i.test(a); seen = null; say(watch ? 'Alerts are on. I send a photo when the camera sees something new.' : 'Alerts are off.', [back]); }),
  };
  // the list Telegram shows behind its Menu button
  ph.commands = [['menu', 'All options, with buttons'], ['photo', 'Photo from the camera'], ['look', 'What the camera sees'], ['flash', 'Camera light on or off'], ['alert', 'Photo when something new appears: on or off'], ['bench', 'Picture of the 3D bench'], ['parts', 'Parts and their values'], ['projects', 'Choose a project'], ['press', 'Press a button on the bench'], ['serial', 'Serial monitor'], ['checks', 'Problems in the circuit'], ['run', 'Start the simulation'], ['stop', 'Stop the simulation'], ['feed', 'Fish feeder: feed now'], ['status', 'Status of the camera or feeder'], ['help', 'All commands you can type']];
  // true when the command was handled here; other commands go on to the camera or the Arduino
  ph.extra = text => {
    const m = /^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/.exec(text); if (!m) return false; const k = m[1].toLowerCase(), f = Object.hasOwn(DO, k) && DO[k];
    if (f) { f(m[2].trim()); return true; }
    if (/^(photo|flash|camera)$/.test(k) && !cam()) { say('This project has no ESP32-CAM.', [[['Choose a project', '/projects']]]); return true; }
    if (/^(photo|flash|camera|status)$/.test(k) && cam()) return false; if (has('nodemcu')) return false;
    if (k === 'status') { menu(''); return true; }
    say(/^(feed|amount|time)$/.test(k) ? 'That command is for the solar fish feeder project.' : `I don't know /${k}.`, [[['Menu', '/menu'], ['Help', '/help']]]); return true;
  };
}
