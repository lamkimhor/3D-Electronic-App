// Connects the Ask AI panel to GitHub Copilot through server.mjs, which runs on the student's own computer.
{
  const Lab = globalThis.Lab, H = { 'x-lab': '1', 'content-type': 'application/json' };
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const HELP = {
    site: 'Ask AI uses GitHub Copilot, and it only works when you run the lab on your own computer:\n\n1. Download this project from GitHub and install Node.js.\n2. Open a terminal in the project folder and run `npm install`\n3. Run `npm run login` and sign in to GitHub.\n4. Run `npm start` and open `http://localhost:3000`',
    login: 'You are not signed in to GitHub Copilot yet. Open a terminal in the project folder, run `npm run login`, then ask again.',
    server: 'I cannot reach the helper program. Open a terminal in the project folder, run `npm start`, then reload this page.',
  };
  const fail = m => Object.assign(new Error(m), { code: 'not_configured' });
  const post = (url, o, signal) => fetch(url, { method: 'POST', headers: H, body: JSON.stringify(o), signal });

  async function sample(msgs, opts = {}) {
    if (!local) throw fail(HELP.site);
    let s; try { s = await (await fetch('/api/status', { headers: H, signal: opts.signal })).json(); } catch (e) { if (e.name === 'AbortError') throw e; throw fail(HELP.server); }
    if (!s.ready) throw fail(s.why === 'login' ? HELP.login : `GitHub Copilot could not start: ${s.message}`);
    const old = msgs.slice(0, -1).map(m => `${m.role === 'user' ? 'Student' : 'You'}: ${m.content}`).join('\n\n');
    const prompt = (old ? `EARLIER IN THIS CHAT:\n${old}\n\n` : '') + msgs.at(-1).content, tools = opts.tools || [];
    const res = await post('/api/ask', { prompt, tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }, opts.signal);
    if (!res.ok) throw fail(HELP.server);
    let all = '', part = '', buf = '', ended = false; const join = () => [all, part].filter(Boolean).join('\n\n'), rd = res.body.getReader(), dec = new TextDecoder();
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) {
        if (!l) continue; const e = JSON.parse(l);
        if (e.type === 'delta') { part += e.text; opts.onText?.({ text: join() }); }
        else if (e.type === 'message') { part = ''; if (e.text) { all = [all, e.text].filter(Boolean).join('\n\n'); opts.onText?.({ text: all }); } }
        else if (e.type === 'tool') { let result; try { const t = tools.find(t => t.name === e.name); if (!t) throw new Error('no such tool'); result = JSON.stringify(await t.execute(e.args || {})); } catch (x) { result = 'Error: ' + x.message; } await post('/api/tool', { id: e.id, result: result ?? 'done' }, opts.signal); }
        else if (e.type === 'error') throw Object.assign(new Error(`GitHub Copilot answered: ${e.message}`), { code: 'server', text: join() });
        else if (e.type === 'done') ended = true;
      }
    }
    if (!ended) throw Object.assign(fail(HELP.server), { text: join() });
    return { text: join() };
  }
  Lab.copilot = { sample };
  // on the website there is no Copilot helper, so Ask AI is hidden there
  if (!local && !globalThis.claude) for (const e of document.querySelectorAll('#askbtn, #tabs [data-t=ai]')) e.hidden = true;
}
