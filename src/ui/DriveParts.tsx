// The shared folder on screen: its projects on Home, and the questions it asks. Loaded only when a folder is set up.
import { useEffect, useState } from 'preact/hooks';
import { ask, driveAsk } from '../drive/config';
import { me, readyWeb, signIn } from '../drive/auth';
import { allSent, archive, drive, duplicateFile, here, loadWaiting, refresh, renameFile, waiting, type DriveEntry } from '../drive/list';
import { isDesktop, toast } from '../actions';
import { GoogleMark } from './GoogleMark';
import { IconCopy, IconPencil, IconTrash } from './icons';
import { HomeFilters, filtering, passes } from './HomeFilter';
import { registerHelp } from './help';
import { ago, asList, ListHead, NameField, plural, when, type DriveListProps } from './StartScreen';

export function SignIn() {
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!isDesktop) void readyWeb().catch(() => {}); }, []);
  const go = async () => {
    setBusy(true);
    try { await signIn(); await refresh(); } catch (e) { toast((e as Error).message, 8000); }
    setBusy(false);
  };
  return <button class="btn primary big google" data-help="drive.signin" disabled={busy} onClick={go}><GoogleMark />{busy ? (isDesktop ? 'Waiting for your browser…' : 'Waiting for Google…') : 'Sign in with Google'}</button>;
}

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
async function remove(e: DriveEntry, forget: DriveListProps['forget']) {
  const a = await ask({ title: `Delete “${e.name}”?`, text: `${e.holder ? `${e.holder.name === me.value?.name ? 'You have' : `${e.holder.name || 'Someone'} has`} it open (${e.holder.device}). ` : ''}It leaves the shared folder for everyone. The file moves to the Archive folder inside it. Preview links you shared keep working.`,
    options: [{ id: 'delete', label: 'Delete', note: 'It leaves Home on this device too, unless it has changes that are not in the shared folder.' }] });
  if (!a.id) return;
  const kept = here().get(e.id), forgets = !!kept && allSent(kept); // before archive() drops the waiting save
  try { await archive(e); } catch (x) { toast(`Could not delete it: ${(x as Error).message}`, 8000); return; }
  if (forgets) await forget(kept);
  toast(`“${e.name}” is in the Archive folder of the shared folder`, 6000);
}
export function DriveList({ q, f, setF, go, rename, forget, recent }: DriveListProps) {
  const [naming, setNaming] = useState(''), [copying, setCopying] = useState(false);
  const duplicate = async (e: DriveEntry) => {
    setCopying(true);
    try { await duplicateFile(e); } catch (x) { toast(`Could not duplicate it: ${(x as Error).message}`, 8000); }
    setCopying(false);
  };
  useEffect(() => {
    void loadWaiting(); void refresh();
    const t = setInterval(() => { void refresh(); void loadWaiting(); }, 30_000), on = () => void refresh();
    window.addEventListener('online', on);
    return () => { clearInterval(t); window.removeEventListener('online', on); };
  }, []);
  const s = drive.state.value, all = drive.entries.value, kept = here(), waits = waiting.value, off = s === 'offline' || s === 'signin';
  const shown = all?.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase()) && passes(f, e.at, e.author ?? e.by));
  const said = s === 'offline' ? `Offline${drive.listedAt.value ? ` · list from ${ago(drive.listedAt.value).toLowerCase()}` : ''}` : s === 'error' ? drive.error.value : s === 'signin' ? 'Not signed in' : all ? 'Up to date' : 'Loading…';
  return <div class="drive-list">
    <div class="drive-bar"><p class="drive-state muted small" role="status"><i class={`dot ${s === 'error' ? 'bad' : off ? 'off' : 'ok'}`} />{said}</p>{!!all?.length && <HomeFilters f={f} set={setF} times={all.map((e) => e.at)} authors={all.map((e) => e.author ?? e.by)} />}</div>
    {s === 'signin' && <div class="drive-in"><b>See your Google Drive projects here</b><span class="muted">Home then lists every project in the folder you share.</span><SignIn /></div>}
    {waits.length > 0 && <p class="drive-wait"><i class="dot wait" /><span><b>{waits.length === 1 ? `${waits[0].name} is not on Google Drive yet.` : `${waits.length} projects are not on Google Drive yet.`}</b> <span class="muted">Saved on this device; {waits.some((w) => w.clash) ? 'open it to choose which version to keep.' : 'uploads by itself while you are online and signed in.'}</span></span></p>}
    {shown && (shown.length ? <>{asList.value && <ListHead second="Author" />}<ul class={`recent${asList.value ? ' list' : ''}`}>
      {shown.map((e) => { const wait = waits.find((w) => w.id === e.id), far = off && !kept.has(e.id), edit = naming === e.id, options = e.options ?? recent?.find((r) => r.id === kept.get(e.id))?.options, Row = edit ? 'div' : 'button';
        return <li key={e.id} class={far ? 'far' : ''}><Row class="recent-open" data-help={edit ? undefined : "drive.project"} disabled={!edit && far} onClick={() => { if (!edit) go({ kind: 'drive', id: e.id }); }}>
          {e.thumb ? <img src={e.thumb} alt="" /> : <span class="thumb-empty" />}
          {(wait || far || e.holder) && <span class="drive-tag">{wait ? <><i class="dot wait" />{wait.clash ? 'Changed in two places' : 'Waiting to upload'}</> : far ? 'Needs internet' : <><i class="who">{initials(e.holder!.name)}</i>Open on {e.holder!.name.split(' ')[0] || 'someone'}’s {e.holder!.device}</>}</span>}
          {edit ? <NameField name={e.name} done={(to) => { setNaming(''); if (to) rename(async () => ({ kind: 'drive', id: e.id, name: await renameFile(e.id, to) })); }} /> : <span class="recent-name">{e.name}</span>}<span class="muted small when">{when(e.at)}{e.author && e.by && e.by !== e.author && ` by ${e.by}`}</span><span class="muted small who-by">{e.author ?? e.by}</span>{!!options && <span class="muted small opts">{plural(options, 'option')}</span>}</Row>
          {!off && <span class="recent-acts"><button class="btn icon ghost" data-help="start.rename" aria-label={`Rename ${e.name}`} onClick={() => setNaming(e.id)}><IconPencil size={12} /></button>
          {!wait && <button class="btn icon ghost" data-help="start.duplicate" aria-label={`Duplicate ${e.name}`} disabled={copying} onClick={() => void duplicate(e)}><IconCopy size={12} /></button>}{/* waiting: the folder has an older version */}
          {e.mine && <button class="btn icon ghost forget" data-help="drive.delete" aria-label={`Delete ${e.name}`} onClick={() => void remove(e, forget)}><IconTrash size={12} /></button>}</span>}</li>; })}
    </ul></> : s !== 'signin' && <p class="muted home-empty">{q ? `No project matches “${q}”.` : filtering(f) ? 'No project matches these filters.' : 'No projects in the shared folder yet. Open one and choose Save as, under Save, to put it here.'}</p>)}
    {isDesktop && driveAsk.value && <DriveAsk />}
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
  ['drive.signin', 'Sign in with Google', 'Sign in to see the shared folder', 'Opens Google’s own sign-in page. PJxSim never sees your password. Google warns that it has not verified the app: that is expected, because the registration is your own.'],
  ['drive.project', 'Shared project', 'Open this project', 'Opens the latest version from Google Drive. If someone has it open, you choose between looking and a copy. Projects opened before also open without internet.'],
  ['drive.delete', 'Delete project', 'Delete this project from the shared folder', 'Only on projects your own Google account put in the folder. It asks first, then moves the file to the Archive folder inside the shared folder. To use it again, open that file.'],
  ['drive.choice', 'Choose', 'Choose this', undefined], ['drive.name', 'Name', 'The name of the project and its file', undefined],
] as const) registerHelp(id, { name, tip, desc });
