// The first screen of a build with access codes: sign in with Google, type the code once, and the app opens by itself from then on.
import { rem } from '../core/view-prefs';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { accessSignIn, keep, kept, recently, stale, standing, takeCode, type Standing } from '../access/access';
import { tidyCode } from '../access/line';
import { readyWeb } from '../drive/auth';
import { isDesktop } from '../core/platform';
import { GoogleMark } from './GoogleMark';

const TEXT: Record<Exclude<Standing, 'ok'>, string> = {
  signin: 'Sign in with Google to use PJxSim. The first time, you also need an access code.',
  code: 'Type the access code you were given. You need it only once: it then belongs to this Google account.',
  cancelled: 'Your access was stopped. Your projects are still on this device. Type a new code to go on.',
  offline: 'PJxSim needs the internet to check your access. Connect, then try again.',
};
const privacy = 'https://vx-edgar.github.io/PJXSim/privacy.html';

function Lock({ first, open }: { first: Standing; open: () => void }) {
  const [at, setAt] = useState(first), [text, setText] = useState(''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('');
  useEffect(() => { if (!isDesktop) void readyWeb().catch(() => {}); }, []);
  useEffect(() => { if (at === 'ok') open(); }, [at]);
  const go = (work: () => Promise<Standing | void>) => async () => {
    setBusy(true); setWrong('');
    try { const to = await work(); if (to) setAt(to); } catch (e) { setWrong((e as Error).message); }
    setBusy(false);
  };
  const signIn = go(async () => { await accessSignIn(); return standing(); });
  const send = go(async () => {
    const code = tidyCode(text);
    if (!code || !await takeCode(code)) throw new Error(code ? 'This code can’t be used. It may be mistyped, cancelled or taken by someone else.' : 'A code has 8 letters and digits, like K7Q2-9MXA.');
    return standing();
  });
  if (at === 'ok') return null;
  return <main class="lock"><form class="dialog" aria-label="PJxSim" onSubmit={(e) => { e.preventDefault(); void send(); }}>
    <img src="./apple-touch-icon.png" alt="" style={{ width: rem(56), height: rem(56) }} />
    <h1>PJxSim</h1>
    <p class="muted" role="status">{TEXT[at]}</p>
    {at === 'signin' && <button type="button" class="btn primary big google" disabled={busy} onClick={signIn}><GoogleMark />{busy ? (isDesktop ? 'Waiting for your browser…' : 'Waiting for Google…') : 'Sign in with Google'}</button>}
    {at === 'offline' && <button type="button" class="btn primary big" disabled={busy} onClick={go(standing)}>Try again</button>}
    {(at === 'code' || at === 'cancelled') && <>
      <input class="field" aria-label="Access code" placeholder="XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck={false} maxLength={12} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button class="btn primary big" disabled={busy || !text.trim()}>{busy ? 'Checking…' : 'Open PJxSim'}</button>
      <p class="muted small">Signed in as {kept.value?.email}. <button type="button" class="btn ghost small" onClick={() => { keep(null); setWrong(''); setAt('signin'); }}>Use another account</button></p>
    </>}
    {wrong && <p class="warn" role="alert">{wrong}</p>}
    <p class="muted small"><a href={privacy} target="_blank" rel="noopener">Privacy policy</a></p>
  </form></main>;
}

// Before the app starts. Someone let in within the last week goes straight on, without internet too; keepChecking() looks again behind it.
export async function unlock(el: HTMLElement) {
  if (recently()) return;
  const first = await standing().catch((): Standing => 'offline');
  if (first === 'ok') return;
  if (isDesktop) await (await import('@tauri-apps/api/window')).getCurrentWindow().show(); // it starts hidden behind Home
  await new Promise<void>((open) => render(<Lock first={first} open={open} />, el));
  render(null, el);
}

// While the app is open: once at the start, then daily. When access was stopped the work is saved first and the lock shows again.
export function keepChecking(save: () => Promise<unknown>) {
  let last = 0;
  const look = async () => {
    if (Date.now() - last < 60_000) return;
    last = Date.now();
    const s = await standing().catch((): Standing => 'offline');
    if (s === 'ok' || s === 'offline') return;
    keep(kept.value && { ...kept.value, ok: undefined }); // the next start asks
    if (!isDesktop && await save()) location.reload();
  };
  void look();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && stale()) void look(); });
}
