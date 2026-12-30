// The few Google Drive calls PJxSim makes.
import { dropToken, me, NeedSignIn, Offline, token } from './auth';

const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
const FIELDS = 'id,name,modifiedTime,headRevisionId,trashed,parents,ownedByMe,properties,size,lastModifyingUser(displayName,permissionId),owners(displayName,permissionId)';
export interface DriveFile { id: string; name: string; modifiedTime: string; headRevisionId?: string; trashed?: boolean; parents?: string[]; ownedByMe?: boolean; properties?: Record<string, string>; size?: string; lastModifyingUser?: User; owners?: User[] }
export interface User { displayName?: string; permissionId?: string } // permissionId: the account, the same on every file
export class Gone extends Error { constructor() { super('This file is no longer in the shared folder'); } }
// Drive answers 404 both for a folder that is gone and for one this account was never given.
export class NoFolder extends Error { constructor() { super(`${me.value?.email ?? 'This Google account'} can’t open the shared folder. Its owner has to share it with this account as Editor in Google Drive`); } }
const inTheFolder = (e: unknown): never => { throw e instanceof Gone ? new NoFolder() : e; };

async function call(url: string, init: RequestInit = {}, again = true, send: typeof fetch = fetch): Promise<Response> {
  const t = await token();
  const r = await send(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}` } }).catch(() => { throw new Offline(); });
  if (r.status === 401) { dropToken(); if (again) return call(url, init, false, send); throw new NeedSignIn(); }
  if (r.status === 404) throw new Gone();
  if (!r.ok) { const e = (await r.json().catch(() => null))?.error; throw new Error(`Google Drive: ${e?.message ?? r.status}`); }
  return r;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const quoted = (s: string) => `'${s.replace(/[\\']/g, '\\$&')}'`;

export async function find(q: string): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  for (let page: string | undefined = ''; page !== undefined;) {
    const r: { files: DriveFile[]; nextPageToken?: string } = await call(`${API}/files?${new URLSearchParams({ q: `${q} and trashed = false`, fields: `nextPageToken,files(${FIELDS})`, orderBy: 'modifiedTime desc', pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(page ? { pageToken: page } : {}) })}`).then((x) => x.json()).catch(inTheFolder);
    out.push(...r.files); page = r.nextPageToken;
  }
  return out;
}
export const inFolder = (id: string) => `${quoted(id)} in parents`;
export const named = (s: string) => `name = ${quoted(s)}`;
export const meta = async (id: string): Promise<DriveFile> => {
  const f: DriveFile = await call(`${API}/files/${id}?${new URLSearchParams({ fields: FIELDS, supportsAllDrives: 'true' })}`).then((r) => r.json());
  if (f.trashed || f.parents?.includes(f.properties?.pjxArchive ?? '')) throw new Gone(); // or a Save would go on into the archived file, unseen
  return f;
};
export const content = (id: string) => call(`${API}/files/${id}?alt=media&supportsAllDrives=true`);
type Seen = (at: number) => void; // how far it is, 0 to 1
// The same, telling how far the download is.
export async function read(f: Pick<DriveFile, 'id' | 'size'>, seen: Seen): Promise<Blob> {
  const r = await content(f.id), size = Number(f.size);
  if (!r.body || !size) return r.blob();
  let got = 0;
  return new Response(r.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(part, to) { seen(Math.min(1, (got += part.byteLength) / size)); to.enqueue(part); } }))).blob();
}
// fetch can't tell how far an upload is; XMLHttpRequest can.
const sender = (seen: Seen): typeof fetch => (url, init) => new Promise((ok, no) => {
  const x = new XMLHttpRequest();
  x.open(init!.method!, String(url));
  for (const [k, v] of Object.entries(init!.headers as Record<string, string>)) x.setRequestHeader(k, v);
  x.upload.onprogress = (e) => { if (e.total) seen(e.loaded / e.total); };
  x.onload = () => ok(new Response(x.responseText || null, { status: x.status }));
  x.onerror = x.onabort = () => no(new TypeError('no connection'));
  x.send(init!.body as Blob);
});
export const patch = (id: string, body: object, keepalive = false) => call(`${API}/files/${id}?supportsAllDrives=true`, { ...json('PATCH', body), keepalive });
export const move = (id: string, from: string, to: string, body: object) => call(`${API}/files/${id}?${new URLSearchParams({ addParents: to, removeParents: from, supportsAllDrives: 'true' })}`, json('PATCH', body));
export const copy = (id: string, body: object) => call(`${API}/files/${id}/copy?fields=id&supportsAllDrives=true`, json('POST', body));
export const makeFolder = async (name: string, parent: string): Promise<string> => (await call(`${API}/files?fields=id&supportsAllDrives=true`, json('POST', { name, parents: [parent], mimeType: 'application/vnd.google-apps.folder' })).then((r) => r.json())).id;
export const about = async (): Promise<{ displayName: string; emailAddress: string; permissionId: string }> => (await call(`${API}/about?fields=user(displayName,emailAddress,permissionId)`).then((r) => r.json())).user;
export const letAnyoneRead = (id: string) => call(`${API}/files/${id}/permissions?supportsAllDrives=true`, json('POST', { role: 'reader', type: 'anyone' }));
// Nobody without an account in the folder can read the file any more. False: they still can, because the folder it is in is open to anyone.
export async function closeToAll(id: string): Promise<boolean> {
  const open = async (): Promise<{ id: string }[]> => (await call(`${API}/files/${id}/permissions?${new URLSearchParams({ fields: 'permissions(id,type)', supportsAllDrives: 'true' })}`).then((r) => r.json())).permissions.filter((x: { type: string }) => x.type === 'anyone');
  for (const x of await open()) await call(`${API}/files/${id}/permissions/${x.id}?supportsAllDrives=true`, { method: 'DELETE' }).catch(() => {}); // what counts is what is left
  return !(await open()).length;
}
export const remove = (id: string) => call(`${API}/files/${id}?supportsAllDrives=true`, { method: 'DELETE' });

// Writes a file's content, new (id undefined) or over the old one; Drive keeps the old one as an earlier version.
export async function upload(id: string | undefined, info: object, data: Blob, seen?: Seen): Promise<DriveFile> {
  const start = await call(`${UP}/files${id ? `/${id}` : ''}?${new URLSearchParams({ uploadType: 'resumable', supportsAllDrives: 'true', fields: FIELDS })}`, json(id ? 'PATCH' : 'POST', info)).catch((e) => (id ? Promise.reject(e) : inTheFolder(e)));
  const to = start.headers.get('Location');
  if (!to) throw new Error('Google Drive did not accept the upload');
  return call(to, { method: 'PUT', body: data }, true, seen && sender(seen)).then((r) => r.json());
}
