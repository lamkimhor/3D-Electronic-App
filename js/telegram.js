// Connects the Telegram chat of the lab to a real Telegram bot. It works when the lab is opened from your own computer.
// The bot token stays in this browser and is sent only to api.telegram.org.
{
  const Lab = globalThis.Lab, ph = Lab.phone, KEY = 'lab-telegram', $ = q => document.querySelector(q);
  const box = document.createElement('details'); box.id = 'tgreal';
  box.innerHTML = `<summary>My real Telegram bot: <b id="tgrs">off</b></summary>
    <form id="tgrf"><label class="sr" for="tgtoken">Bot token from BotFather</label><input id="tgtoken" type="password" placeholder="Paste the token from @BotFather" autocomplete="off" spellcheck="false"><button id="tgrb">Connect</button></form>
    <label class="tgrem"><input type="checkbox" id="tgrem" checked> Connect by itself every time I open the lab</label><p id="tgrm" role="status"></p>`;
  $('#tgst').after(box); $('#tgfake')?.remove();
  let bot = null, code = '', stopper = null, queue = [], sending = false;
  const state = (s, on) => { $('#tgrs').textContent = s; $('#tgrs').classList.toggle('on', !!on); }, msg = t => { $('#tgrm').textContent = t; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // plain form posts, which Telegram accepts straight from a web page
  async function api(b, method, data = {}, signal) {
    // Telegram refuses an empty form, so a call without data is a plain GET; only photos need a multipart form
    const all = Object.entries(data), form = all.some(([, v]) => v instanceof Blob), f = form ? new FormData() : new URLSearchParams(); for (const [k, v] of all) v instanceof Blob ? f.append(k, v, 'photo.jpg') : f.append(k, String(v));
    let res, r; try { res = await fetch(`https://api.telegram.org/bot${b.token}/${method}`, all.length ? { method: 'POST', body: f, signal } : { signal }); } catch (e) { const stop = e.name === 'AbortError'; throw Object.assign(new Error(stop ? 'stopped' : 'This computer cannot reach api.telegram.org. Check the internet, or try another Wi-Fi.'), { net: !stop, stopped: stop }); }
    try { r = await res.json(); } catch (e) { const stop = e.name === 'AbortError'; throw Object.assign(new Error(stop ? 'stopped' : `Telegram gave an answer I cannot read (${res.status}).`), { net: !stop, stopped: stop }); }
    if (!r.ok) throw Object.assign(new Error(r.description || 'Telegram refused the request'), { status: r.error_code, after: r.parameters?.retry_after }); return r.result;
  }
  const remember = () => { try { if (bot && $('#tgrem').checked) localStorage.setItem(KEY, JSON.stringify({ token: bot.token, id: bot.id, chat: bot.chat })); else localStorage.removeItem(KEY); } catch {} };
  const pairText = () => { code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000); state('waiting for you'); msg(`In Telegram, open @${bot.name}, press Start, and send this number: ${code}`); };

  // answers wait in a line, so Telegram never gets too many at once
  function push(m) { if (!bot?.chat) return; if (queue.length > 15) queue.shift(); queue.push(m); pump(); }
  async function pump() {
    if (sending) return; sending = true;
    while (queue.length && bot?.chat) {
      const b = bot, m = queue[0];
      try { if (m.blob) await api(b, 'sendPhoto', { chat_id: b.chat, photo: m.blob, caption: m.text, ...keys(m.buttons) }); else await api(b, 'sendMessage', { chat_id: b.chat, text: m.text.slice(0, 4000), ...keys(m.buttons) }); queue.shift(); await wait(350); }
      catch (e) { if (e.after) await wait(e.after * 1000); else if (e.net && (m.tries = (m.tries || 0) + 1) < 4) await wait(2000); else { queue.shift(); if (bot === b) msg(e.message); } }
    }
    sending = false;
  }
  const keys = l => l ? { reply_markup: JSON.stringify({ inline_keyboard: l.map(r => r.map(([text, data]) => ({ text, callback_data: data }))) }) } : {};
  // while a bot is connected, ask the computer not to go to sleep (this works while the page is on the screen)
  let awake = null; const stay = async () => { if (!bot?.chat || document.hidden || awake) return; try { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } catch {} };
  document.addEventListener('visibilitychange', stay); setInterval(stay, 15000);
  ph.live = () => !!bot?.chat;
  ph.onBot = ({ text, photo, buttons = ph.nextButtons }) => { if (!bot?.chat) return; if (photo) photo.toBlob(blob => push(blob ? { blob, text, buttons } : { text, buttons }), 'image/jpeg', .9); else push({ text, buttons }); };
  // say hello when the lab has started, so that the first command already works
  async function hello(b) {
    for (let i = 0; i < 40; i++) { const l = Lab.app?.running() ? Lab.app.st().parts.filter(p => p.type === 'espcam' || p.type === 'nodemcu') : null; if (l?.every(p => p._online || p.dead || (i > 12 && !p._pw))) break; await wait(300); }
    if (bot === b) ph.hello?.();
  }
  const ready = b => { hello(b); state(`connected to @${b.name}`, true); msg(''); box.open = false; $('#tgkeys').hidden = true; api(b, 'setMyCommands', { commands: JSON.stringify(ph.commands.map(([command, description]) => ({ command, description }))) }).catch(() => {}); };

  async function listen(b) {
    let next = -1, first = true, bad = 0; // -1 skips messages from before the lab was connected
    while (bot === b) {
      try {
        const l = await api(b, 'getUpdates', { offset: next, timeout: first ? 0 : 25, allowed_updates: '["message","callback_query"]' }, stopper.signal); if (bot !== b) return; bad = 0;
        for (const u of l) {
          next = u.update_id + 1; const q = u.callback_query, chat = (u.message || q?.message)?.chat?.id, text = (q ? q.data : u.message?.text)?.trim(); if (first || !chat) continue;
          if (q && chat === b.chat) api(b, 'answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); // stops the loading mark on the button
          if (!text) { if (chat === b.chat && !q) push({ text: 'I can read only text. Send /menu to see what I can do.' }); continue; }
          if (chat === b.chat) { ph.tgSend(text); }
          else if (!b.chat && text === code) { b.chat = chat; remember(); ready(b); }
          else if (!b.chat) { b.wrong = (b.wrong || 0) + 1; if (b.wrong > 10) { b.wrong = 0; pairText(); } }
        }
        if (first) { first = false; if (next < 0) next = 0; }
      } catch (e) {
        if (e.stopped || bot !== b) return;
        if (e.status === 401 || e.status === 404) { off(); return msg('Telegram does not accept this token any more. Copy a new one from @BotFather.'); }
        if (e.status === 409) msg(/webhook/i.test(e.message) ? 'This bot already sends its messages to a website (a webhook). Make a new bot for the lab.' : 'Another program or lab page is using this bot. Close it and wait a moment.');
        else if (++bad > 1) msg(e.message); await wait(e.after ? e.after * 1000 : 3000);
      }
    }
  }
  function off() { stopper?.abort(); $('#tgkeys').hidden = false; bot = null; queue = []; awake?.release().catch(() => {}); state('off'); $('#tgrb').textContent = 'Connect'; $('#tgtoken').disabled = false; }
  async function on(token, saved) {
    token = token.trim(); if (!/^\d+:[\w-]{20,}$/.test(token)) return msg('That is not a bot token. It looks like 123456789:ABC… and comes from @BotFather.');
    $('#tgrb').disabled = true; state('connecting…'); msg('');
    try {
      const b = { token }, me = await api(b, 'getMe'); Object.assign(b, { name: me.username, id: me.id }); if (saved?.chat && saved.id === me.id) b.chat = saved.chat;
      bot = b; stopper = new AbortController(); $('#tgtoken').value = ''; $('#tgtoken').disabled = true; $('#tgrb').textContent = 'Disconnect';
      if (b.chat) { ready(b); } else { box.open = true; pairText(); } remember(); listen(b);
    } catch (e) { state('off'); msg(e.status === 401 || e.status === 404 ? 'Telegram does not know this token. Copy it again from @BotFather.' : e.message); }
    $('#tgrb').disabled = false;
  }
  $('#tgrf').addEventListener('submit', e => { e.preventDefault(); if (bot) { off(); try { localStorage.removeItem(KEY); } catch {} msg('Disconnected. The token is forgotten.'); } else on($('#tgtoken').value); });
  $('#tgrem').onchange = remember;
  let old = null; try { old = JSON.parse(localStorage.getItem(KEY)); } catch {} if (old?.token) { $('#tgrem').checked = true; on(old.token, old); }
}
