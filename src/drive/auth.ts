// Signing in with Google. Desktop: the person's own browser, back to the app on 127.0.0.1 (src-tauri/src/google.rs), and a
// long-lived key kept in the Mac Keychain / Windows Credential Manager. Web page: Google's own sign-in window, good for an hour.
import { signal } from '@preact/signals';
import { isDesktop } from '../core/platform';
import { driveConfig } from './config';

const SCOPE = 'https://www.googleapis.com/auth/drive openid email profile'; // the narrower drive.file would not show files the other person made
const TOKEN = 'https://oauth2.googleapis.com/token', ME = 'pjx:drive:me';
export interface Me { name: string; email: string }
export const me = signal<Me | null>((() => { try { return JSON.parse(localStorage.getItem(ME) ?? 'null'); } catch { return null; } })()); // kept, so the page knows who to ask for again
export const setMe = (m: Me | null) => { me.value = m; if (m) localStorage.setItem(ME, JSON.stringify(m)); else localStorage.removeItem(ME); };

export class NeedSignIn extends Error { constructor() { super('Sign in to Google first'); } }
export class Offline extends Error { constructor() { super('No internet'); } }

const SESSION = 'pjx:drive:token';
let held: { token: string; until: number } | null = (() => { try { return JSON.parse(sessionStorage.getItem(SESSION) ?? 'null'); } catch { return null; } })();
export const signedIn = signal(!!held && held.until > Date.now());
function hold(token: string, seconds: number) {
  held = { token, until: Date.now() + (seconds - 60) * 1000 };
  sessionStorage.setItem(SESSION, JSON.stringify(held)); signedIn.value = true;
  return token;
}
export function dropToken() { held = null; sessionStorage.removeItem(SESSION); signedIn.value = false; }

const invoke = async <T,>(cmd: string, args?: Record<string, unknown>): Promise<T> => (await import('@tauri-apps/api/core')).invoke<T>(cmd, args);
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => url64(crypto.getRandomValues(new Uint8Array(32)));

async function exchange(body: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string }> {
  const c = driveConfig.value!;
  const r = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: c.desktopId, client_secret: c.desktopSecret, ...body }) }).catch(() => { throw new Offline(); });
  const j = await r.json().catch(() => ({}));
  if (j.error === 'invalid_grant') { await invoke('google_keep', { secret: null }); throw new NeedSignIn(); } // taken back or expired
  if (!r.ok) throw new Error(`Google sign-in: ${j.error_description ?? j.error ?? r.status}`);
  return j;
}
async function desktopSignIn() {
  const c = driveConfig.value!, verifier = random(), state = random();
  const challenge = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: c.desktopId, response_type: 'code', scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', ...(me.value ? { login_hint: me.value.email } : {}) })}`;
  const back = await invoke<{ query: string; redirect: string }>('google_sign_in', { url }).catch((e) => { throw new Error(String(e)); }); // it adds redirect_uri, knowing the port
  const q = new URLSearchParams(back.query);
  if (q.get('state') !== state) throw new Error('The answer did not come from this sign-in. Try again');
  if (!q.get('code')) throw new Error(q.get('error') === 'access_denied' ? 'Google sign-in was cancelled' : `Google sign-in: ${q.get('error')}`);
  const t = await exchange({ grant_type: 'authorization_code', code: q.get('code')!, code_verifier: verifier, redirect_uri: back.redirect });
  if (t.refresh_token) await invoke('google_keep', { secret: t.refresh_token });
  return hold(t.access_token, t.expires_in);
}

let script: Promise<void> | undefined;
// Loaded ahead of the click: a browser only lets a window open right after one.
export const readyWeb = () => (script ??= new Promise<void>((done, fail) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => done();
  s.onerror = () => { script = undefined; s.remove(); fail(new Offline()); };
  document.head.append(s);
}));
async function webSignIn() {
  await readyWeb();
  return new Promise<string>((done, fail) => {
    const no = (why: string) => fail(new Error(why === 'popup_failed_to_open' ? 'The browser blocked the Google window. Allow pop-ups for this page, then try again' : 'Google sign-in was cancelled'));
    (window as any).google.accounts.oauth2.initTokenClient({
      client_id: driveConfig.value!.webId, scope: SCOPE, login_hint: me.value?.email, prompt: '',
      callback: (t: any) => (t.access_token ? done(hold(t.access_token, +t.expires_in)) : no('')),
      error_callback: (e: any) => no(e?.type),
    }).requestAccessToken();
  });
}

let asking: Promise<string> | null = null;
export const signIn = () => (asking ??= (isDesktop ? desktopSignIn() : webSignIn()).finally(() => { asking = null; }));

// A key for the next request, without showing anything. NeedSignIn: the person has to press Sign in.
let renewing: Promise<string> | null = null;
export async function token(): Promise<string> {
  if (held && held.until > Date.now()) return held.token;
  signedIn.value = false;
  if (!isDesktop) throw new NeedSignIn();
  return (renewing ??= (async () => {
    const secret = await invoke<string | null>('google_kept');
    if (!secret) throw new NeedSignIn();
    const t = await exchange({ grant_type: 'refresh_token', refresh_token: secret });
    return hold(t.access_token, t.expires_in);
  })().finally(() => { renewing = null; }));
}
export async function signOut() {
  const t = isDesktop ? await invoke<string | null>('google_kept').catch(() => null) : held?.token;
  if (isDesktop) await invoke('google_keep', { secret: null });
  if (t) void fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: t }) }).catch(() => {});
  dropToken(); setMe(null);
}
