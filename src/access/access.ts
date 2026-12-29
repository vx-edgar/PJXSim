// Who may use PJxSim. Each person signs in with Google and types a code once; the code then belongs to that account. The free
// Firebase database holds the codes and its rules (tools/firebase/rules.json) decide, so nobody can read or reuse another's code.
// shortcut: the page itself is public, so this stops ordinary use, not someone who edits the code; a real wall needs a server.
import { signal } from '@preact/signals';
import { NeedSignIn, Offline, googleToken } from '../drive/auth';
import { firebaseSignIn } from '../drive/firebase';
import { driveConfig } from '../drive/config';
import { newCode, readAccessLine, type AccessIds } from './line';

export const lock = readAccessLine(document.querySelector<HTMLMetaElement>('meta[name=pjx-access]')?.content ?? ''); // null: this build is open to everyone
// The owner makes the codes before the lock is on, with the IDs of the shared folder.
export function accessIds(): AccessIds | null {
  const c = driveConfig.value;
  return lock ?? (c?.liveUrl && c.liveKey ? { webId: c.webId, liveUrl: c.liveUrl, liveKey: c.liveKey, desktopId: c.desktopId, desktopSecret: c.desktopSecret } : null);
}

interface Kept { refresh: string; uid: string; email: string; name: string; owner?: boolean; ok?: number } // ok: when the database last said yes
const KEY = 'pjx:access', DAY = 86_400_000, GRACE = 7 * DAY; // GRACE: how long it opens without internet
export const kept = signal<Kept | null>((() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } })());
export function keep(k: Kept | null) { kept.value = k; if (k) localStorage.setItem(KEY, JSON.stringify(k)); else { held = null; localStorage.removeItem(KEY); } }

let held: { id: string; until: number } | null = null;
async function pass(): Promise<string> {
  if (held && held.until > Date.now()) return held.id;
  const k = kept.value;
  if (!k) throw new NeedSignIn();
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(accessIds()!.liveKey)}`, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: k.refresh }) }).catch(() => { throw new Offline(); });
  if (r.status === 400) { keep(null); throw new NeedSignIn(); } // taken back
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id_token) throw new Error(`Google sign-in answered ${r.status}`);
  keep({ ...k, refresh: j.refresh_token });
  held = { id: j.id_token, until: Date.now() + (+j.expires_in - 120) * 1000 };
  return held.id;
}
export const NO = Symbol('no');
export async function db(method: string, path: string, body?: unknown, top = 'access'): Promise<any> {
  const key = await pass();
  const r = await fetch(`${accessIds()!.liveUrl}/${top}${path && `/${path}`}.json?auth=${key}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => { throw new Offline(); });
  if (r.status === 401) return NO;
  if (!r.ok) throw new Error(`The database answered ${r.status}`);
  return r.json();
}

export async function accessSignIn() {
  const ids = accessIds()!, p = await firebaseSignIn(ids.liveKey, await googleToken(ids));
  held = { id: p.idToken, until: Date.now() + (+p.expiresIn - 120) * 1000 };
  keep({ refresh: p.refreshToken, uid: p.localId, email: p.email, name: (p.displayName || p.email).slice(0, 100) });
}

export type Standing = 'ok' | 'signin' | 'code' | 'cancelled' | 'offline';
export async function standing(): Promise<Standing> {
  if (!kept.value) return 'signin';
  try {
    const code = await db('GET', `people/${kept.value.uid}`), mine = typeof code === 'string' ? await db('GET', `codes/${code}`) : null;
    const owner = await db('GET', 'owner') !== NO, ok = owner || (!!mine && mine !== NO && !mine.off); // only the owner may read there
    keep({ ...kept.value!, owner, ok: ok ? Date.now() : undefined });
    return ok ? 'ok' : typeof code === 'string' ? 'cancelled' : 'code';
  } catch (e) {
    if (e instanceof NeedSignIn) return 'signin';
    if (e instanceof Offline) return 'offline';
    throw e;
  }
}
export const recently = () => !!kept.value?.ok && Date.now() - kept.value.ok < GRACE;
export const stale = () => !kept.value?.ok || Date.now() - kept.value.ok > DAY;

// False: no such code, cancelled, or someone else's.
export async function takeCode(code: string): Promise<boolean> {
  const { uid, email, name } = kept.value!;
  return await db('PATCH', '', { [`codes/${code}/by`]: { uid, email, name, at: { '.sv': 'timestamp' } }, [`people/${uid}`]: code }) !== NO;
}

// ---- the owner's side (Settings → Access codes) ----
export interface Code { code: string; made: number; off?: boolean; by?: { email: string; name: string; at: number } }
const owned = (v: any) => { if (v === NO) throw new Error('Only the owner of PJxSim can do this'); return v; };
export async function listCodes(): Promise<Code[]> {
  const all: Record<string, Omit<Code, 'code'>> = owned(await db('GET', 'codes')) ?? {};
  return Object.entries(all).map(([code, c]) => ({ code, ...c })).sort((a, b) => (b.by?.at ?? 0) - (a.by?.at ?? 0) || a.made - b.made || a.code.localeCompare(b.code)); // used ones first
}
export const makeCodes = async (n: number) => owned(await db('PATCH', 'codes', Object.fromEntries(Array.from({ length: n }, () => [newCode(), { made: { '.sv': 'timestamp' } }]))));
export const cancelCode = async (code: string, off: boolean) => owned(await db('PUT', `codes/${code}/off`, off || null));
