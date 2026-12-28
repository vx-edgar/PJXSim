// Signing in with Google. Desktop: the person's own browser, back to the app on 127.0.0.1 (src-tauri/src/google.rs), and a
// long-lived key kept in the Mac Keychain / Windows Credential Manager. Web page: Google's own sign-in window, good for an hour,
// or until signing out when the web client's secret is in Settings; that long-lived key is then in this browser's storage (Edgar's choice).
import { signal } from '@preact/signals';
import { isDesktop } from '../core/platform';
import { driveConfig, type DriveConfig } from './config';

const SCOPE = 'https://www.googleapis.com/auth/drive openid email profile'; // the narrower drive.file would not show files the other person made
const TOKEN = 'https://oauth2.googleapis.com/token', ME = 'pjx:drive:me';
export interface Me { name: string; email: string; id?: string; google?: string } // name: the author name chosen in Settings, else google, the account's own. id: missing when kept by an older version
export const me = signal<Me | null>((() => { try { return JSON.parse(localStorage.getItem(ME) ?? 'null'); } catch { return null; } })()); // kept, so the page knows who to ask for again
export const setMe = (m: Me | null) => { me.value = m; if (m) localStorage.setItem(ME, JSON.stringify(m)); else localStorage.removeItem(ME); };
globalThis.window?.addEventListener('storage', (e) => { if (e.key === ME) me.value = JSON.parse(e.newValue ?? 'null'); }); // the desktop's Home is a window of its own

export class NeedSignIn extends Error { constructor() { super('Sign in to Google first'); } }
export class Offline extends Error { constructor() { super('No internet'); } }

const SESSION = 'pjx:drive:token'; // on the device, not in the tab: an iPad forgets the tab each time the app is closed
let held: { token: string; until: number } | null = (() => { try { return JSON.parse(localStorage.getItem(SESSION) ?? 'null'); } catch { return null; } })();
export const signedIn = signal(!!held && held.until > Date.now());
function hold(token: string, seconds: number) {
  held = { token, until: Date.now() + (seconds - 60) * 1000 };
  localStorage.setItem(SESSION, JSON.stringify(held)); signedIn.value = true;
  return token;
}
export function dropToken() { held = null; localStorage.removeItem(SESSION); signedIn.value = false; }

// The long-lived key.
const KEPT = 'pjx:drive:refresh';
const kept = async () => (isDesktop ? invoke<string | null>('google_kept') : localStorage.getItem(KEPT));
const keep = async (secret: string | null) => { if (isDesktop) await invoke('google_keep', { secret }); else if (secret) localStorage.setItem(KEPT, secret); else localStorage.removeItem(KEPT); };

const invoke = async <T,>(cmd: string, args?: Record<string, unknown>): Promise<T> => (await import('@tauri-apps/api/core')).invoke<T>(cmd, args);
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => url64(crypto.getRandomValues(new Uint8Array(32)));

export interface GoogleIds { webId: string; desktopId: string; desktopSecret: string }
type Pass = { access_token: string; expires_in: number; refresh_token?: string };
async function exchange(c: GoogleIds & { webSecret?: string }, body: Record<string, string>): Promise<Pass> {
  const app = isDesktop ? { client_id: c.desktopId, client_secret: c.desktopSecret } : { client_id: c.webId, client_secret: c.webSecret ?? '' };
  const r = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ ...app, ...body }) }).catch(() => { throw new Offline(); });
  const j = await r.json().catch(() => ({}));
  if (j.error === 'invalid_grant') throw new NeedSignIn(); // taken back or expired
  if (j.error === 'invalid_client') throw new Error(`Google does not know this ${isDesktop ? 'desktop' : 'web'} client secret. Check it in Settings → Sharing → Shared folder`);
  if (!r.ok) throw Object.assign(new Error(`Google sign-in: ${j.error_description ?? j.error ?? r.status}`), { code: j.error });
  return j;
}
async function desktopSignIn(c: GoogleIds, scope: string, more: Record<string, string>) {
  const verifier = random(), state = random();
  const challenge = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: c.desktopId, response_type: 'code', scope, state, code_challenge: challenge, code_challenge_method: 'S256', ...more })}`;
  const back = await invoke<{ query: string; redirect: string }>('google_sign_in', { url }).catch((e) => { throw new Error(String(e)); }); // it adds redirect_uri, knowing the port
  const q = new URLSearchParams(back.query);
  if (q.get('state') !== state) throw new Error('The answer did not come from this sign-in. Try again');
  if (!q.get('code')) throw new Error(q.get('error') === 'access_denied' ? 'Google sign-in was cancelled' : `Google sign-in: ${q.get('error')}`);
  return exchange(c, { grant_type: 'authorization_code', code: q.get('code')!, code_verifier: verifier, redirect_uri: back.redirect });
}

let script: Promise<void> | undefined;
// Loaded ahead of the click: a browser only lets a window open right after one.
export const readyWeb = () => (script ??= new Promise<void>((done, fail) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => done();
  s.onerror = () => { script = undefined; s.remove(); fail(new Offline()); };
  document.head.append(s);
}));
async function webAsk(kind: 'initTokenClient' | 'initCodeClient', client_id: string, scope: string, more: Record<string, string | undefined>) {
  await readyWeb();
  return new Promise<any>((done, fail) => {
    const no = (why: string) => fail(new Error(why === 'popup_failed_to_open' ? 'The browser blocked the Google window. Allow pop-ups for this page, then try again' : 'Google sign-in was cancelled'));
    const g = (window as any).google.accounts.oauth2[kind]({
      client_id, scope, ...more,
      callback: (t: any) => (t.access_token || t.code ? done(t) : no('')),
      error_callback: (e: any) => no(e?.type),
    });
    if (kind === 'initCodeClient') g.requestCode(); else g.requestAccessToken();
  });
}
const webSignIn = (c: GoogleIds, scope: string, more: Record<string, string | undefined>): Promise<Pass> => webAsk('initTokenClient', c.webId, scope, more);
// Google's window always asks for a long-lived key here. Its answer belongs to 'postmessage' (came from the window) or, as Google's guide now says, to this page's origin.
async function webSignInKept(c: DriveConfig, login_hint?: string): Promise<Pass> {
  const { code } = await webAsk('initCodeClient', c.webId, SCOPE, { login_hint, ux_mode: 'popup' }), trade = (redirect_uri: string) => exchange(c, { grant_type: 'authorization_code', code, redirect_uri });
  return trade('postmessage').catch((e) => { if (e.code === 'redirect_uri_mismatch') return trade(location.origin); throw e; });
}

let asking: Promise<string> | null = null;
export const signIn = () => (asking ??= (async () => {
  const c = driveConfig.value!, login_hint = me.value?.email;
  const t = isDesktop ? await desktopSignIn(c, SCOPE, { access_type: 'offline', prompt: 'consent', ...(login_hint ? { login_hint } : {}) })
    : c.webSecret ? await webSignInKept(c, login_hint) : await webSignIn(c, SCOPE, { login_hint, prompt: '' });
  if (t.refresh_token) await keep(t.refresh_token);
  return hold(t.access_token, +t.expires_in);
})().finally(() => { asking = null; }));

// Only who someone is, nothing of their Drive, so Google shows no warning: for the access codes (src/access). Kept apart from the folder's sign-in.
export const googleToken = async (ids: GoogleIds) => (await (isDesktop ? desktopSignIn : webSignIn)(ids, 'openid email profile', { prompt: 'select_account' })).access_token;

// A key for the next request, without showing anything. NeedSignIn: the person has to press Sign in.
let renewing: Promise<string> | null = null;
export async function token(): Promise<string> {
  if (held && held.until > Date.now()) return held.token;
  signedIn.value = false;
  return (renewing ??= (async () => {
    const secret = await kept();
    if (!secret) throw new NeedSignIn();
    const t = await exchange(driveConfig.value!, { grant_type: 'refresh_token', refresh_token: secret }).catch(async (e) => { if (e instanceof NeedSignIn) await keep(null); throw e; });
    return hold(t.access_token, t.expires_in);
  })().finally(() => { renewing = null; }));
}
export async function signOut() {
  const t = (await kept().catch(() => null)) ?? held?.token;
  await keep(null);
  if (t) void fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: t }) }).catch(() => {});
  dropToken(); setMe(null);
}
