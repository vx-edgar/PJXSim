// The Claude connector server (connector/server.mjs): MCP over stdio, the key, the loopback bridge, files and relaying.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { TOOLS } from '../connector/tools.mjs';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pjxsim-conn-'));
const PORT = 40000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;

function startServer() {
  const proc = spawn(process.execPath, ['connector/server.mjs'], { env: { ...process.env, PJXSIM_HOME: HOME, PJXSIM_PORT: String(PORT) }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map<number, (m: any) => void>();
  readline.createInterface({ input: proc.stdout! }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
  let n = 1;
  const rpc = (method: string, params?: unknown) => new Promise<any>((resolve) => { const id = n++; waiting.set(id, resolve); proc.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const ready = new Promise<void>((resolve) => proc.stderr!.on('data', (d) => { if (/listening|relaying/.test(String(d))) resolve(); }));
  return { proc, rpc, ready };
}
const key = () => JSON.parse(fs.readFileSync(path.join(HOME, 'connector.json'), 'utf8')).key as string;
const auth = () => ({ Authorization: `Bearer ${key()}` });
// a stand-in for the app: answer the next tool call with fn(tool, args)
async function appAnswers(fn: (tool: string, args: any) => unknown) {
  for (;;) {
    const r = await fetch(`${BASE}/pull`, { headers: auth() });
    if (r.status !== 200) continue;
    const cmd = await r.json();
    await fetch(`${BASE}/reply`, { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id: cmd.id, ok: true, result: fn(cmd.tool, cmd.args) }) });
    return cmd;
  }
}

let a: ReturnType<typeof startServer>;
beforeAll(async () => { a = startServer(); await a.ready; });
afterAll(() => { a.proc.kill(); });

describe('connector server', () => {
  it('speaks MCP and lists every tool', async () => {
    const init = await a.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    expect(init.result.serverInfo.name).toBe('pjxsim');
    expect(init.result.capabilities.tools).toBeTruthy();
    const list = await a.rpc('tools/list');
    expect(list.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name));
    expect((await a.rpc('nope')).error.code).toBe(-32601);
  });

  it('the Claude Desktop bundle lists the same tools', () => {
    const m = JSON.parse(fs.readFileSync('connector/manifest.json', 'utf8'));
    expect(m.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name));
    expect(m.server.entry_point).toBe('server.mjs');
  });

  it('writes an owner-only key file', () => {
    expect(key()).toMatch(/^[0-9a-f]{48}$/);
    if (process.platform !== 'win32') expect(fs.statSync(path.join(HOME, 'connector.json')).mode & 0o077).toBe(0);
  });

  it('refuses requests without the key or to another host name', async () => {
    expect((await fetch(`${BASE}/pull`)).status).toBe(401);
    expect((await fetch(`${BASE}/pull`, { headers: { Authorization: 'Bearer 00' } })).status).toBe(401);
    const http = await import('node:http');
    const status = await new Promise((resolve) => http.get({ host: '127.0.0.1', port: PORT, path: '/pull', headers: { ...auth(), Host: 'evil.example:80' } }, (r) => resolve(r.statusCode)));
    expect(status).toBe(403);
  });

  it('says how to connect when the app is not there', async () => {
    const r = await a.rpc('tools/call', { name: 'get_project', arguments: {} });
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].text).toMatch(/Claude connector/);
  });

  it('passes a call to the app and its answer back', async () => {
    expect((await fetch(`${BASE}/pull?hello=1`, { headers: auth() })).status).toBe(204);
    const [r, cmd] = await Promise.all([a.rpc('tools/call', { name: 'get_project', arguments: {} }), appAnswers(() => ({ name: 'Test show' }))]);
    expect(cmd.tool).toBe('get_project');
    expect(JSON.parse(r.result.content[0].text).name).toBe('Test show');
  });

  it('writes saved files itself and will not overwrite unasked', async () => {
    const file = path.join(HOME, 'show');
    const [r] = await Promise.all([a.rpc('tools/call', { name: 'save_project', arguments: { path: file } }), appAnswers(() => ({ text: '{"schemaVersion":2}' }))]);
    expect(JSON.parse(r.result.content[0].text).saved).toBe(`${file}.pjx.json`);
    expect(fs.readFileSync(`${file}.pjx.json`, 'utf8')).toBe('{"schemaVersion":2}');
    const again = await a.rpc('tools/call', { name: 'save_project', arguments: { path: `${file}.pjx.json` } });
    expect(again.result.isError).toBe(true);
    expect((await a.rpc('tools/call', { name: 'export_csv', arguments: { path: 'relative.csv' } })).result.isError).toBe(true);
  });

  it('reads files for the app and returns screenshots as images', async () => {
    const file = path.join(HOME, 'm.obj');
    fs.writeFileSync(file, 'v 0 0 0');
    const [, cmd] = await Promise.all([a.rpc('tools/call', { name: 'import_model', arguments: { path: file } }), appAnswers(() => ({ imported: 'm.obj' }))]);
    expect(cmd.args.name).toBe('m.obj');
    expect(Buffer.from(cmd.args.base64, 'base64').toString()).toBe('v 0 0 0');
    const [shot] = await Promise.all([a.rpc('tools/call', { name: 'screenshot', arguments: {} }), appAnswers(() => ({ image: 'AAAA', mimeType: 'image/jpeg', width: 4 }))]);
    expect(shot.result.content[0]).toEqual({ type: 'image', data: 'AAAA', mimeType: 'image/jpeg' });
  });

  it('a second copy (another Claude app) relays to the first', async () => {
    const b = startServer();
    await b.ready;
    try {
      const [r] = await Promise.all([b.rpc('tools/call', { name: 'get_project', arguments: {} }), appAnswers(() => ({ name: 'Via relay' }))]);
      expect(JSON.parse(r.result.content[0].text).name).toBe('Via relay');
    } finally { b.proc.kill(); }
  });
});
