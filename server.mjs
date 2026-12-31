// Runs the lab on your own computer and connects its Ask AI panel to GitHub Copilot.
// Start it with "npm start". It uses the Copilot account you are signed in with on this computer.
// It answers only this computer: do not put it on a public server, or strangers could use up your Copilot allowance.
import { createServer } from 'node:http';
import { readFile, mkdtemp } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CopilotClient } from '@github/copilot-sdk';

const PORT = Number(process.env.PORT) || 3000, ROOT = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
// Optional: use another AI service that speaks the OpenAI format instead of a Copilot account.
const provider = process.env.AI_BASE_URL ? { type: 'openai', baseUrl: process.env.AI_BASE_URL, apiKey: process.env.AI_API_KEY } : undefined;
const model = process.env.COPILOT_MODEL || undefined;

let starting = null;
function copilot() { // started at the first use, and tried again after a failure
  return starting ??= (async () => {
    // "empty" mode: Copilot gets no access to files, the shell or the web, only the lab's own tools
    const home = process.env.COPILOT_HOME, c = new CopilotClient({ mode: 'empty', logLevel: 'error', workingDirectory: await mkdtemp(join(tmpdir(), 'lab-')), baseDirectory: home || join(process.env.HOME || process.env.USERPROFILE || tmpdir(), '.copilot') });
    await c.start(); return c;
  })().catch(e => { starting = null; throw e; });
}
async function status() {
  try {
    const c = await copilot(); if (provider) return { ready: true };
    const a = await c.getAuthStatus(); if (a.isAuthenticated) return { ready: true, login: a.login };
    await c.stop().catch(() => {}); starting = null; // so a sign-in made later is noticed
    return { ready: false, why: 'login' };
  } catch (e) { console.error(e.message); return { ready: false, why: 'error', message: e.message }; }
}

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
async function body(req) { const parts = []; let n = 0; for await (const b of req) { n += b.length; if (n > 8e6) throw new Error('The question is too large'); parts.push(b); } return JSON.parse(Buffer.concat(parts).toString() || '{}'); }

const waiting = new Map(); // tool calls that the page is working on
async function ask(req, res) {
  const { prompt, tools = [] } = await body(req); if (typeof prompt !== 'string' || !prompt) return json(res, 400, { error: 'No question' });
  res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
  const send = o => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); }, mine = new Set(); let session = null, gone = false;
  const end = () => { for (const id of mine) { waiting.get(id)?.('The page was closed'); waiting.delete(id); } };
  res.on('close', () => { gone = true; end(); session?.abort().catch(() => {}); });
  try {
    const c = await copilot();
    session = await c.createSession({
      streaming: true, model, provider, availableTools: ['custom:*'],
      systemMessage: { mode: 'replace', content: 'You are the assistant inside a 3D electronics simulator for students. Follow the instructions in the message. Use only the tools you are given.' },
      onPermissionRequest: r => r.kind === 'custom-tool' ? { kind: 'approve-once' } : { kind: 'reject' },
      tools: tools.slice(0, 40).map(t => ({
        name: String(t.name), description: String(t.description || ''), parameters: t.inputSchema, skipPermission: true, defer: 'never',
        // the tool itself runs in the page: send the call there and wait for the result
        handler: args => new Promise(done => { const id = randomUUID(); mine.add(id); waiting.set(id, done); send({ type: 'tool', id, name: t.name, args }); }),
      })),
    });
    if (gone) return;
    await new Promise((done, fail) => {
      session.on('assistant.message_delta', e => send({ type: 'delta', text: e.data.deltaContent }));
      session.on('assistant.message', e => send({ type: 'message', text: e.data.content || '' }));
      session.on('session.error', e => fail(new Error(e.data.message)));
      session.on('session.idle', () => done()); res.on('close', done);
      session.send({ prompt }).catch(fail);
    });
    send({ type: 'done' });
  } catch (e) { console.error(e.message); send({ type: 'error', message: e.message }); }
  finally { end(); res.end(); session?.disconnect().catch(() => {}); }
}

createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return json(res, 403, { error: 'This server only answers this computer' });
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) {
      // other websites must not be able to use your Copilot through this server
      if (req.headers['x-lab'] !== '1' || (req.headers.origin && !HOSTS.has(new URL(req.headers.origin).host))) return json(res, 403, { error: 'Not allowed' });
      if (path === '/api/status') return json(res, 200, await status());
      if (path === '/api/ask' && req.method === 'POST') return await ask(req, res);
      if (path === '/api/tool' && req.method === 'POST') { const { id, result } = await body(req), done = waiting.get(id); waiting.delete(id); done?.(String(result)); return json(res, done ? 200 : 404, {}); }
      return json(res, 404, { error: 'Not found' });
    }
    const file = path === '/' ? 'index.html' : path.slice(1); if (!/^(index\.html|app\.css|js\/[\w-]+\.js)$/.test(file)) { res.writeHead(404); return res.end('Not found'); }
    const data = await readFile(join(ROOT, file)); res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' }); res.end(data);
  } catch (e) { if (!res.headersSent) json(res, 500, { error: e.message }); else res.end(); }
}).listen(PORT, '127.0.0.1', async () => {
  console.log(`3D electronics lab: open http://localhost:${PORT}`);
  const s = await status(); console.log(s.ready ? `Ask AI is ready${s.login ? ` (GitHub Copilot, ${s.login})` : ''}.` : s.why === 'login' ? 'Ask AI: sign in to GitHub Copilot first. Run: npm run login' : 'Ask AI could not start: ' + s.message);
});
