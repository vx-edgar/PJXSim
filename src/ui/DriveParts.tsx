// The shared folder on screen: its projects on Home, and the questions it asks. Loaded only when a folder is set up.
import { useEffect, useState } from 'preact/hooks';
import { driveAsk } from '../drive/config';
import { readyWeb, signIn } from '../drive/auth';
import { drive, here, loadWaiting, refresh, waiting } from '../drive/list';
import { isDesktop, toast } from '../actions';
import { registerHelp } from './help';
import { ago, type HomePick } from './StartScreen';

export const GoogleMark = () => <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z" /><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z" /><path fill="#FBBC05" d="M10.500 28.600c-.5-1.500-.8-3-.8-4.600s.3-3.100.8-4.600l-8-6.200C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>;

export function SignIn({ done }: { done?: () => void }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!isDesktop) void readyWeb().catch(() => {}); }, []);
  const go = async () => {
    setBusy(true);
    try { await signIn(); await refresh(); done?.(); } catch (e) { toast((e as Error).message, 8000); }
    setBusy(false);
  };
  return <button class="btn primary big google" data-help="drive.signin" disabled={busy} onClick={go}><GoogleMark />{busy ? (isDesktop ? 'Waiting for your browser…' : 'Waiting for Google…') : 'Sign in with Google'}</button>;
}

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
export function DriveList({ q, go }: { q: string; go: (p: HomePick) => void }) {
  useEffect(() => {
    void loadWaiting(); void refresh();
    const t = setInterval(() => void refresh(), 30_000), on = () => void refresh();
    window.addEventListener('online', on);
    return () => { clearInterval(t); window.removeEventListener('online', on); };
  }, []);
  const s = drive.state.value, all = drive.entries.value, kept = here(), waits = waiting.value, off = s === 'offline' || s === 'signin';
  const shown = all?.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase()));
  const said = s === 'offline' ? `Offline${drive.listedAt.value ? ` · list from ${ago(drive.listedAt.value).toLowerCase()}` : ''}` : s === 'error' ? drive.error.value : s === 'signin' ? 'Not signed in' : all ? 'Up to date' : 'Loading…';
  return <div class="drive-list">
    <p class="drive-state muted small" role="status"><i class={`dot ${s === 'error' ? 'bad' : off ? 'off' : 'ok'}`} />{said}</p>
    {s === 'signin' && <div class="drive-in"><b>See your Google Drive projects here</b><span class="muted">Home then lists every project in the folder you share.</span><SignIn /></div>}
    {waits.length > 0 && <p class="drive-wait"><i class="dot wait" /><span><b>{waits.length === 1 ? `${waits[0].name} waits to go to Google Drive.` : `${waits.length} projects wait to go to Google Drive.`}</b> <span class="muted">Saved on this device; {waits.some((w) => w.clash) ? 'open it to choose which version to keep.' : 'uploads by itself when you are online and signed in.'}</span></span></p>}
    {shown && (shown.length ? <ul class="recent">
      {shown.map((e) => { const wait = waits.find((w) => w.id === e.id), far = off && !kept.has(e.id);
        return <li key={e.id} class={far ? 'far' : ''}><button class="recent-open" data-help="drive.project" disabled={far} onClick={() => go({ kind: 'drive', id: e.id })}>
          {e.thumb ? <img src={e.thumb} alt="" /> : <span class="thumb-empty" />}
          {(wait || far || e.holder) && <span class="drive-tag">{wait ? <><i class="dot wait" />{wait.clash ? 'Changed in two places' : 'Waiting to upload'}</> : far ? 'Needs internet' : <><i class="who">{initials(e.holder!.name)}</i>Open on {e.holder!.name.split(' ')[0] || 'someone'}’s {e.holder!.device}</>}</span>}
          <span class="recent-name">{e.name}</span><span class="muted small">{ago(e.at)}{e.by && ` · ${e.by}`}</span></button></li>; })}
    </ul> : s !== 'signin' && <p class="muted home-empty">{q ? `No project matches “${q}”.` : 'No projects in the shared folder yet. Open one and press Save as to put it here.'}</p>)}
  </div>;
}

export function DriveAsk() {
  const a = driveAsk.value, [text, setText] = useState(a?.field?.value ?? '');
  if (!a) return null;
  return <div class="overlay drive-ask" role="dialog" aria-modal="true" aria-label={a.title} onClick={(e) => e.target === e.currentTarget && a.done(null, '')}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') a.done(null, ''); }}>
    <div class="dialog">
      <h2>{a.title}</h2>
      {a.text && <p class="muted">{a.text}</p>}
      {a.field && <label class="f"><span>{a.field.label}</span><input class="field" value={text} data-help="drive.name" onInput={(e) => setText(e.currentTarget.value)} /></label>}
      <div class="asks">{a.options.map((o, i) => <button key={o.id} class={i ? 'btn' : 'btn first'} data-help="drive.choice" aria-label={o.label} ref={(b) => { if (b && !i && !b.closest('.dialog')!.contains(document.activeElement)) b.focus(); }} onClick={() => a.done(o.id, text)}>
        <strong>{o.label}</strong><span>{o.note}</span></button>)}</div>
      <div class="dialog-foot"><button class="btn" onClick={() => a.done(null, '')}>Cancel</button></div>
    </div>
  </div>;
}
for (const [id, name, tip, desc] of [
  ['drive.signin', 'Sign in with Google', 'Sign in to see the shared folder', 'Opens Google’s own sign-in page. PJX Sim never sees your password. Google warns that it has not verified the app: that is expected, because the registration is your own.'],
  ['drive.project', 'Shared project', 'Open this project', 'Opens the latest version from Google Drive. If someone has it open, you choose between looking and a copy. Projects opened before also open without internet.'],
  ['drive.choice', 'Choose', 'Choose this', undefined], ['drive.name', 'Name', 'The name of the project and its file', undefined],
] as const) registerHelp(id, { name, tip, desc });
