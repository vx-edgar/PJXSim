#!/usr/bin/env node
// PJxSim connector for Claude: a local MCP server (stdio) that passes tool calls to the open PJxSim app.
// Plain Node, no dependencies. The app connects to it at http://127.0.0.1:<port> (never another address) when
// Settings → Claude connector is on, and every request must carry the secret key from ~/.pjxsim/connector.json.
// If another copy already holds the port (Claude Desktop and Claude Code both running), this copy relays to it.
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import nodePath from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { TOOLS, INSTRUCTIONS } from './tools.mjs';

const VERSION = '1.0.0';
const HOME = process.env.PJXSIM_HOME || nodePath.join(os.homedir(), '.pjxsim');
const PULL_WAIT = 20_000, CALL_WAIT = 180_000, SEEN = 8_000; // app counts as connected for SEEN ms after its last pull
const log = (...a) => process.stderr.write(`[pjxsim] ${a.join(' ')}\n`); // stdout is the MCP channel

// ---------- the key file: created once, owner-only
function loadConfig() {
  const file = nodePath.join(HOME, 'connector.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }
  const port = Number(process.env.PJXSIM_PORT) || cfg.port || 47321;
  if (typeof cfg.key !== 'string' || cfg.key.length < 32 || cfg.port !== port) {
    cfg = { port, key: typeof cfg.key === 'string' && cfg.key.length >= 32 ? cfg.key : crypto.randomBytes(24).toString('hex') };
    fs.mkdirSync(HOME, { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  }
  return { ...cfg, file };
}
const cfg = loadConfig();
const keyOk = (h) => {
  const got = Buffer.from(String(h ?? '').replace(/^Bearer /, '')), want = Buffer.from(cfg.key);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
};

// ---------- the bridge the app polls
const queue = [];            // commands waiting for the app: { id, tool, args }
const pending = new Map();   // id -> { resolve, timer }
let waiting = null;          // the app's open /pull: { res, timer }
let lastSeen = 0, nextId = 1;

function deliver() {
  if (!waiting || !queue.length) return;
  const { res, timer } = waiting; waiting = null; clearTimeout(timer);
  send(res, 200, queue.shift());
}
function toApp(tool, args) {
  return new Promise((resolve) => {
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); const i = queue.findIndex((c) => c.id === id); if (i >= 0) queue.splice(i, 1);
      resolve({ ok: false, error: lastSeen ? 'PJxSim did not answer in time (it may be busy, e.g. importing a large model).' : notConnected }); }, CALL_WAIT);
    pending.set(id, { resolve, timer });
    queue.push({ id, tool, args });
    deliver();
  });
}
const notConnected = 'PJxSim is not connected. Open PJxSim, then Settings → Claude connector → switch on "Let Claude use PJxSim".';

function cors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*'); // any page needs the key; the key is the lock
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Vary', 'Origin');
}
function send(res, code, body) {
  if (res.writableEnded) return;
  if (body === undefined) { res.writeHead(code); res.end(); return; }
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
const readBody = (req) => new Promise((resolve, reject) => {
  const parts = []; req.on('data', (c) => parts.push(c)); req.on('error', reject);
  req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch (e) { reject(e); } });
});

const server = http.createServer(async (req, res) => {
  cors(req, res);
  // DNS rebinding guard: only requests addressed to the loopback name
  const host = String(req.headers.host ?? '');
  if (host !== `127.0.0.1:${cfg.port}` && host !== `localhost:${cfg.port}`) return send(res, 403, { error: 'wrong host' });
  if (req.method === 'OPTIONS') return send(res, 204);
  if (!keyOk(req.headers.authorization)) return send(res, 401, { error: 'wrong or missing key' });
  const [url, query = ''] = req.url.split('?');
  try {
    if (req.method === 'GET' && url === '/pull') {
      lastSeen = Date.now();
      if (query.includes('hello')) return send(res, 204); // the app just switched on: answer at once so it shows "connected"
      if (waiting) { clearTimeout(waiting.timer); send(waiting.res, 204); } // a newer pull (e.g. a reloaded app) wins
      const me = { res, timer: setTimeout(() => { if (waiting === me) waiting = null; lastSeen = Date.now(); send(res, 204); }, PULL_WAIT) };
      waiting = me;
      req.on('close', () => { if (waiting === me) { clearTimeout(me.timer); waiting = null; } });
      return deliver();
    }
    if (req.method === 'POST' && url === '/reply') {
      const b = await readBody(req), p = pending.get(b.id);
      if (p) { clearTimeout(p.timer); pending.delete(b.id); p.resolve(b); }
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && url === '/call') { // a relaying copy of this server
      const b = await readBody(req);
      return send(res, 200, await callApp(b.tool, b.args));
    }
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 400, { error: String(e?.message ?? e) }); }
});

async function callApp(tool, args) {
  if (!(Date.now() - lastSeen < SEEN || waiting)) return { ok: false, error: notConnected };
  return toApp(tool, args);
}

// ---------- one owner of the port; other copies relay
let mode = 'starting';
function listen() {
  return new Promise((resolve) => {
    const onErr = (e) => { server.off('listening', onOk); resolve(e.code === 'EADDRINUSE' ? 'relay' : (log('cannot listen:', e.message), 'relay')); };
    const onOk = () => { server.off('error', onErr); resolve('owner'); };
    server.once('error', onErr); server.once('listening', onOk);
    server.listen(cfg.port, '127.0.0.1');
  });
}
function relay(tool, args) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ tool, args });
    const r = http.request({ host: '127.0.0.1', port: cfg.port, path: '/call', method: 'POST',
      headers: { Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, (res) => {
      const parts = []; res.on('data', (c) => parts.push(c));
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { reject(e); } });
    });
    r.on('error', reject); r.end(body);
  });
}
async function run(tool, args) {
  if (mode === 'relay') {
    try { return await relay(tool, args); }
    catch { mode = await listen(); if (mode === 'relay') return { ok: false, error: 'Could not reach the other PJxSim connector.' }; }
  }
  return callApp(tool, args);
}

// ---------- files: the server reads and writes them, so the app needs no file access
const expand = (p) => nodePath.resolve(String(p).replace(/^~(?=$|[\\/])/, os.homedir()));
function filePath(p, ext) {
  if (typeof p !== 'string' || !p.trim()) throw new Error('path is required');
  if (!/^~|^[\\/]|^[A-Za-z]:[\\/]/.test(p.trim())) throw new Error('give an absolute path (or one starting with ~)');
  let out = expand(p.trim());
  const low = out.toLowerCase(), json = ext === '.pjx.json';
  if (ext && !low.endsWith(ext) && !(json && low.endsWith('.json'))) out += json && low.endsWith('.pjx') ? '.json' : ext;
  return out;
}

const TOOL = new Map(TOOLS.map((t) => [t.name, t]));
async function callTool(name, args = {}) {
  const t = TOOL.get(name);
  if (!t) throw new Error(`unknown tool ${name}`);
  let target;
  const appArgs = { ...args };
  if (t.file === 'read-text' || t.file === 'read-base64') {
    target = filePath(args.path);
    const buf = fs.readFileSync(target);
    appArgs.name = nodePath.basename(target);
    const text = t.file === 'read-text' && !buf.subarray(0, 15).equals(Buffer.from('PJxSim package ')); // a project with models is a package, not text
    appArgs[text ? 'text' : 'base64'] = buf.toString(text ? 'utf8' : 'base64');
  }
  if (t.file === 'write') {
    target = filePath(args.path, t.ext);
    if (fs.existsSync(target) && !args.overwrite) throw new Error(`${target} already exists: pass overwrite: true to replace it`);
    if (!fs.existsSync(nodePath.dirname(target))) throw new Error(`folder ${nodePath.dirname(target)} does not exist`);
  }
  const r = await run(name, appArgs);
  if (!r.ok) return { content: [{ type: 'text', text: r.error ?? 'failed' }], isError: true };
  let result = r.result ?? {};
  if (t.file === 'write') {
    if (typeof result.text !== 'string') throw new Error('the app returned no file content');
    fs.writeFileSync(target, result.text);
    const { text, ...rest } = result;
    result = { ...rest, saved: target, bytes: Buffer.byteLength(text) };
  }
  if (result.image) {
    const { image, mimeType, ...rest } = result;
    return { content: [{ type: 'image', data: image, mimeType: mimeType ?? 'image/png' }, { type: 'text', text: JSON.stringify(rest) }] };
  }
  return { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }] };
}

// ---------- MCP over stdio: one JSON-RPC message per line
const reply = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
async function handle(m) {
  if (m.id === undefined) return; // notifications (initialized, cancelled): nothing to answer
  try {
    switch (m.method) {
      case 'initialize':
        return reply({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} },
          serverInfo: { name: 'pjxsim', title: 'PJxSim', version: VERSION }, instructions: INSTRUCTIONS } });
      case 'ping': return reply({ id: m.id, result: {} });
      case 'tools/list': return reply({ id: m.id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
      case 'tools/call':
        try { return reply({ id: m.id, result: await callTool(m.params?.name, m.params?.arguments ?? {}) }); }
        catch (e) { return reply({ id: m.id, result: { content: [{ type: 'text', text: String(e?.message ?? e) }], isError: true } }); }
      default: return reply({ id: m.id, error: { code: -32601, message: `method not found: ${m.method}` } });
    }
  } catch (e) { reply({ id: m.id, error: { code: -32603, message: String(e?.message ?? e) } }); }
}

mode = await listen();
log(mode === 'owner' ? `listening on 127.0.0.1:${cfg.port}, key in ${cfg.file}` : `port ${cfg.port} in use: relaying to it`);
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => { if (!line.trim()) return; let m; try { m = JSON.parse(line); } catch { return reply({ id: null, error: { code: -32700, message: 'parse error' } }); } handle(m); });
rl.on('close', () => process.exit(0));
