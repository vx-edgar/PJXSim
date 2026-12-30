// Google, played by the test: sign-in, and one Drive in memory that several browsers share.
import type { BrowserContext, Page, Route } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';

export const FOLDER = 'folder-of-projects', SITE = 'https://vx-edgar.github.io/PJXSim/';
export const CONFIG = { folder: FOLDER, webId: 'web.test', desktopId: 'desktop.test', desktopSecret: 's', apiKey: 'KEY', liveUrl: '', liveKey: 'LIVE' };
interface File { id: string; name: string; parents: string[]; properties: Record<string, string>; modifiedTime: string; headRevisionId: string; mimeType?: string; data: Buffer; anyone?: boolean; /** the folder is open, so the file is too */ always?: boolean; by: string; owner: string; trashed?: boolean }

const account = (who: string) => `id-${who.toLowerCase().replace(/\W/g, '-')}`;

export class FakeDrive {
  files = new Map<string, File>(); /** people the folder is not shared with */ shut = new Set<string>(); /** long-lived keys Google still takes */ keys = new Set<string>(); /** bytes a second an upload gets; 0: at once */ speed = 0; private n = 0; private pending = new Map<string, { id?: string; info: any; by: string }>();
  named = (name: string) => [...this.files.values()].find((f) => f.name === name);
  put(id: string | undefined, info: any, data: Buffer | null, by: string): File {
    const old = id ? this.files.get(id)! : undefined, props = { ...old?.properties, ...info.properties };
    for (const k in props) if (props[k] === null) delete props[k]; else if (Buffer.byteLength(k + props[k]) > 124) throw new Error(`property ${k} is too long`);
    const f: File = { id: old?.id ?? `file-${++this.n}-abcdefgh`, name: info.name ?? old!.name, parents: info.parents ?? old!.parents, mimeType: info.mimeType ?? old?.mimeType, properties: props,
      modifiedTime: info.modifiedTime ?? new Date().toISOString(), headRevisionId: data ? `rev-${++this.n}` : old?.headRevisionId ?? 'none', data: data ?? old?.data ?? Buffer.alloc(0), anyone: old?.anyone, always: old?.always, by: data ? by : old?.by ?? by, owner: old?.owner ?? by, trashed: info.trashed ?? old?.trashed };
    this.files.set(f.id, f);
    return f;
  }
  private shown = ({ data, anyone: _, always: __, by, owner, ...f }: File, who: string) => ({ ...f, ownedByMe: owner === who, size: `${data.length}`, md5Checksum: createHash('md5').update(data).digest('hex'), lastModifyingUser: { displayName: by, permissionId: account(by) }, owners: [{ displayName: owner, permissionId: account(owner) }] });
  private search(q: string) {
    const parent = /'([^']+)' in parents/.exec(q)?.[1], name = /name = '((?:\\.|[^'])*)'/.exec(q)?.[1]?.replace(/\\(.)/g, '$1');
    return [...this.files.values()].filter((f) => !f.trashed && (!parent || f.parents.includes(parent)) && (!name || f.name === name));
  }
  async connect(context: BrowserContext, who: string, folder = true, liveUrl = '') {
    const email = `${who.toLowerCase().replace(/\W/g, '.')}@example.com`, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Location' };
    const json = (r: Route, body: unknown, headers = {}) => r.fulfill({ json: body as any, headers: { ...cors, ...headers } });
    await context.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: 'T', expires_in: 3600 }), 20) }), initCodeClient: (o) => ({ requestCode: () => setTimeout(() => o.callback({ code: 'C' }), 20) }) } } };` }));
    await context.route('https://oauth2.googleapis.com/token', (r) => { // the web client with its secret
      const b = new URLSearchParams(r.request().postData()!), no = (error: string) => r.fulfill({ status: 400, json: { error }, headers: cors });
      if (b.get('client_id') !== CONFIG.webId || b.get('client_secret') !== 'web-secret') return no('invalid_client');
      if (b.get('grant_type') === 'refresh_token') return this.keys.has(b.get('refresh_token')!) ? json(r, { access_token: 'T', expires_in: 3600 }) : no('invalid_grant');
      if (b.get('code') !== 'C' || b.get('redirect_uri') !== 'postmessage') return no('invalid_grant');
      const key = `K${++this.n}`; this.keys.add(key); return json(r, { access_token: 'T', expires_in: 3600, refresh_token: key });
    });
    await context.route('https://oauth2.googleapis.com/revoke', (r) => { this.keys.delete(new URLSearchParams(r.request().postData()!).get('token')!); return json(r, {}); });
    await context.route(`${SITE}view.html`, (r) => r.fulfill({ contentType: 'text/html', body: readFileSync('public/view.html') }));
    await context.route('https://www.googleapis.com/**', async (r) => {
      const q = r.request(), u = new URL(q.url()), method = q.method(), id = /\/files\/([^/?]+)/.exec(u.pathname)?.[1];
      if (method === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const f = id ? this.files.get(id) : undefined, no = (status: number) => r.fulfill({ status, json: { error: { message: `no ${status}` } }, headers: cors });
      if (u.pathname === '/up') { if (this.speed) await new Promise((r) => setTimeout(r, (q.postDataBuffer()?.length ?? 0) / this.speed * 1000)); if (q.frame().page().isClosed()) return; const p = this.pending.get(u.searchParams.get('to')!)!; return json(r, this.shown(this.put(p.id, p.info, q.postDataBuffer() ?? Buffer.alloc(0), p.by), who)); }
      if (id && !f) return no(404);
      if (this.shut.has(who) && (id || u.searchParams.has('q') || method === 'POST')) return no(404);
      if (u.searchParams.get('key')) return (f?.anyone || f?.always) && u.searchParams.get('key') === CONFIG.apiKey ? (u.searchParams.has('fields') ? json(r, { md5Checksum: this.shown(f, who).md5Checksum }) : r.fulfill({ body: f.data, headers: cors })) : no(404);
      if (q.headers().authorization !== 'Bearer T') return no(401);
      if (u.pathname.startsWith('/upload/')) { const to = `u${++this.n}`; this.pending.set(to, { id, info: q.postDataJSON(), by: who }); return json(r, {}, { Location: `https://www.googleapis.com/up?to=${to}` }); }
      if (u.pathname.endsWith('/about')) return json(r, { user: { displayName: who, emailAddress: email, permissionId: account(who) } });
      if (method === 'DELETE' && u.pathname.endsWith('/permissions/anyoneWithLink')) { if (f!.always) return no(403); f!.anyone = false; return r.fulfill({ status: 204, headers: cors }); }
      if (method === 'GET' && u.pathname.endsWith('/permissions')) return json(r, { permissions: [{ id: account(f!.owner), type: 'user' }, ...(f!.anyone || f!.always ? [{ id: 'anyoneWithLink', type: 'anyone' }] : [])] });
      if (u.pathname.endsWith('/permissions')) { f!.anyone = true; return json(r, {}); }
      if (method === 'DELETE') { this.files.delete(id!); return r.fulfill({ status: 204, headers: cors }); }
      if (method === 'PATCH') { const to = u.searchParams.get('addParents'), from = u.searchParams.get('removeParents'); return json(r, this.shown(this.put(id, { ...q.postDataJSON(), ...(to ? { parents: [...f!.parents.filter((x) => x !== from), to] } : {}) }, null, who), who)); }
      if (u.pathname.endsWith('/copy')) return json(r, this.shown(this.put(undefined, { mimeType: f!.mimeType, parents: f!.parents, ...q.postDataJSON(), properties: { ...f!.properties, ...q.postDataJSON().properties } }, f!.data, who), who));
      if (method === 'POST') return json(r, this.shown(this.put(undefined, q.postDataJSON(), null, who), who));
      if (u.searchParams.get('alt') === 'media') return r.fulfill({ body: f!.data, headers: cors });
      return json(r, f ? this.shown(f, who) : { files: this.search(u.searchParams.get('q')!).map((x) => this.shown(x, who)) });
    });
    if (folder) await context.addInitScript((c) => { if (!localStorage.getItem('pjx:drive')) localStorage.setItem('pjx:drive', c); }, JSON.stringify({ ...CONFIG, liveUrl }));
    await context.route('https://identitytoolkit.googleapis.com/**', (r) => json(r, { idToken: 'ID', expiresIn: '3600' }));
  }
}
export const project = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value);

// Firebase's Realtime Database, as much as PJxSim uses: write a room, stream it.
export class FakeDatabase {
  rooms: Record<string, any> = {}; /** by share: switched on, and when it was opened */ views: Record<string, { on?: boolean; times?: Record<string, number> }> = {}; /** the rules from before views were counted */ old = false; writes = 0; private heard = new Map<string, Set<ServerResponse>>(); private server!: Server; url = '';
  async start() {
    this.server = createServer((q, r) => {
      const u = new URL(q.url!, 'http://x'), room = u.pathname.replace(/^\/rooms\/|\.json$/g, '');
      r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Methods', '*'); r.setHeader('Access-Control-Allow-Headers', '*'); r.setHeader('Access-Control-Allow-Private-Network', 'true');
      if (q.method === 'OPTIONS') { r.writeHead(204).end(); return; }
      const say = (to: Iterable<ServerResponse>, kind: string, data: unknown) => { for (const x of to) x.write(`event: ${kind}\ndata: ${JSON.stringify({ path: '/', data })}\n\n`); };
      if (q.method === 'DELETE' && u.pathname.startsWith('/views/') && u.searchParams.get('auth') === 'ID') { delete this.views[u.pathname.slice(7, -5)]; r.end('null'); return; }
      const view = /^\/views\/([\w-]+)(\/on)?\.json$/.exec(u.pathname);
      if (view && q.method === 'GET') { if (this.old || u.searchParams.get('auth') !== 'ID') r.writeHead(401).end('{}'); else r.end(JSON.stringify(this.views[view[1]] ?? null)); return; }
      if (q.method === 'GET') { r.writeHead(200, { 'Content-Type': 'text/event-stream' }); say([r], 'put', this.rooms[room] ?? null); const all = this.heard.get(room) ?? new Set(); this.heard.set(room, all.add(r)); q.on('close', () => all.delete(r)); return; }
      let text = ''; q.on('data', (d) => { text += d; }); q.on('end', () => {
        if (view) { this.viewed(view[1], view[2], q.method!, text, r); return; }
        if (u.searchParams.get('auth') !== 'ID') { r.writeHead(401).end('{}'); return; }
        const body = text ? JSON.parse(text) : null, to = this.heard.get(room) ?? []; this.writes++;
        if (q.method === 'PUT') { this.rooms[room] = body; say(to, 'put', body); }
        else if (q.method === 'DELETE') { delete this.rooms[room]; say(to, 'put', null); }
        else { for (const [k, v] of Object.entries(body)) { const at = k.split('/'), last = at.pop()!, o = at.reduce((x, y) => (x[y] ??= {}), this.rooms[room] ??= {}); if (v === null) delete o[last]; else o[last] = v; } say(to, 'patch', body); }
        r.writeHead(204).end();
      });
    });
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done)); this.url = `http://localhost:${(this.server.address() as any).port}`;
  }
  private viewed(id: string, on: string | undefined, method: string, text: string, r: ServerResponse) {
    const v = this.views[id];
    if (this.old || (method === 'PATCH' && !v?.on)) { r.writeHead(401).end('{}'); return; }
    if (on) this.views[id] = { ...v, on: true }; else { const key = JSON.parse(text).last.id; v.times = { ...v.times, [key]: Date.now() }; }
    r.writeHead(on ? 200 : 204).end(on ? 'true' : undefined);
  }
  stop() { this.server.closeAllConnections(); this.server.close(); }
}
