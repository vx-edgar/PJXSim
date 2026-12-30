// Share preview: a link that never changes, a link that follows every Save, or a file; which options it shows; with or without a PIN.
// Below it, everything shared so far from this project, with the PINs.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay, openSharing } from './app-parts';
import { progress, toast } from '../actions';
import { newId } from '../core/ids';
import { driveConfig } from '../drive/config';
import { everyOption } from '../model/options';
import type { Project, Share, Version } from '../model/types';
import type { ClientPage } from '../share/client-file';
import { PIN_MIN } from '../share/lock';
import { listSnapshots, nameOf, type Snapshot } from '../store/snapshots';
import { nextName, sharesOf, showing, versionsOf } from '../share/versions';
import { registerHelp } from './help';

const KIND = { snapshot: 'Snapshot', live: 'Live', file: 'File' };
const WAYS: [Share['kind'], string, string][] = [
  ['snapshot', 'Snapshot link', 'Stays exactly as the stage is now, whatever you change later.'],
  ['live', 'Live link', 'Follows the project: your client always sees the latest.'],
  ['file', 'Save a file', 'One .pjxV.html file to send yourself. It never changes.'],
];
const day = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function ShareDialog() {
  const { store } = app, p = store.project.value, linkable = !!driveConfig.value?.apiKey, shares = sharesOf(p);
  const [kind, setKind] = useState<Share['kind']>(linkable ? 'snapshot' : 'file'), [name, setName] = useState(nextName(p)), [pin, setPin] = useState('');
  const [seen, setSeen] = useState<{ s: Share; page: ClientPage; html: string } | null>(null); // the client's page, looked at before it goes out
  const [ticked, setTicked] = useState([p.activeLayerId]), [busy, setBusy] = useState(false), [made, setMade] = useState('');
  const [snaps, setSnaps] = useState<Snapshot[]>([]), [old, setOld] = useState<{ of: Snapshot; p: Project } | null>(null), all = everyOption(old?.p ?? p); // old: the snapshot chosen for a link
  const findSnaps = () => { void listSnapshots(p).then((x) => setSnaps(x.list), () => {}); };
  useEffect(findSnaps, []);
  const [change, setChange] = useState<{ id: string; to: string } | null>(null); // the link that gets another version; to: which one, '' = the stage as it is now
  const [link, setLink] = useState<{ linkOf: (id: string) => string } | null>(null);
  useState(() => { if (linkable) void import('../drive/link').then((m) => setLink({ linkOf: m.linkOf })); });
  const close = () => { overlay.value = null; }, code = pin.trim(), short = !!code && code.length < PIN_MIN, options = all.filter((l) => ticked.includes(l.id));
  // amend: not an undo step
  const keep = (fn: (list: Share[]) => Share[]) => store.commit('Share preview', (d) => { d.shares = fn(d.shares ?? []); }, { amend: true });
  const copy = (s: Share) => navigator.clipboard.writeText(link!.linkOf(s.fileId!)).then(() => toast('Link copied', 2000), () => toast('Select the link and copy it'));
  const token = async () => { const a = await import('../drive/auth'); try { await a.token(); } catch (e) { if (!(e instanceof a.NeedSignIn)) throw e; await a.signIn(); } };
  const run = async (work: () => Promise<void>, not = 'make the share preview') => { setBusy(true); try { await work(); } catch (e) { toast(`Could not ${not}: ${(e as Error).message ?? e}`, 8000); } setBusy(false); };
  const make = async () => {
    const s: Share = { id: newId('shr'), project: p.id, name: name.trim() || `Version ${shares.length + 1}`, kind, options: options.map(({ id, name }) => ({ id, name })), at: Date.now(), ...(code ? { pin: code } : {}), ...(kind === 'live' ? { room: crypto.randomUUID() } : {}) };
    const [{ clientPage }, { what }] = await Promise.all([import('../share/client-file'), import('../drive/link')]);
    const page = await (old ? (await import('../share/on-stage')).borrow(old.p, () => clientPage(what(s))) : clientPage(what(s)));
    return page && { s, page };
  };
  const preview = () => run(async () => { const m = await make(); if (m) setSeen({ ...m, html: await m.page.open.text() }); });
  const go = () => run(async () => { // what was looked at goes out as it is
    if (kind !== 'file') await token(); // first: a browser lets Google's window open only right after the click
    const m = seen ?? await make();
    if (!m) return;
    const { s, page } = m;
    if (kind === 'file') { if (!await (await import('../share/client-file')).saveClientFile(page)) return; }
    else s.fileId = await (await import('../drive/link')).makeLink(s, page);
    keep((list) => [...list, s]); setSeen(null);
    if (kind === 'file') close(); else setMade(s.id);
  });
  const drop = (s: Share) => keep((list) => list.filter((x) => x.id !== s.id));
  const mark = (s: Share, stopped?: number) => keep((list) => list.map((x) => (x.id === s.id ? { ...x, stopped } : x)));
  const stop = (s: Share) => run(async () => {
    await token();
    const again = await (await import('../drive/link')).stopLink(s);
    mark(s, Date.now()); toast(`The link “${s.name}” no longer works${again ? '' : '. Its page is gone from the shared folder, so it can’t start again'}`, again ? undefined : 8000);
  }, `stop “${s.name}”`);
  const start = (s: Share) => run(async () => {
    await token(); await (await import('../drive/link')).startLink(s);
    mark(s); toast(`The link “${s.name}” works again`);
  }, `start “${s.name}”`);
  const other = shares.find((s) => s.id === change?.id);
  const pick = (to: string, p2?: { of: Snapshot; p: Project }) => { setOld(p2 ?? null); setTicked([(p2?.p ?? p).activeLayerId]); setChange({ id: change!.id, to }); };
  const open = (s: Snapshot, then: (x: { of: Snapshot; p: Project }) => void) => run(async () => { const bar = progress('Opening the snapshot…'); try { then({ of: s, p: await s.read(bar.step) }); } finally { bar.close(); } }, `open “${nameOf(s)}”`);
  const choose = (s: Snapshot) => open(s, (x) => pick(s.id, x));
  const show = (x: { of: Snapshot; p: Project } | null) => { setOld(x); setTicked([(x?.p ?? p).activeLayerId]); }; // for a new share
  const begin = (s: Share) => { setName(nextName(p)); setTicked([p.activeLayerId]); setOld(null); setChange({ id: s.id, to: '' }); findSnaps(); };
  const swap = (s: Share, to: string) => run(async () => {
    await token();
    const from = versionsOf(p).find((x) => x.version.id === to), shown = options.map(({ id, name }) => ({ id, name }));
    const version: Version = from?.version ?? (old ? { id: `${old.of.id}:${shown.map((o) => o.id).join()}`, name: nameOf(old.of), at: old.of.at, options: shown } : { id: newId('shr'), name: name.trim() || nextName(p), at: Date.now(), options: shown });
    const edit = (fn: (x: Share) => Partial<Share>) => keep((list) => list.map((x) => (x.id === s.id ? { ...x, ...fn(x) } : x)));
    if (!await (await import('../drive/link')).changeLink(s, version, from ?? old?.p, (page) => edit((x) => ({ kept: [...x.kept ?? [], page] })))) return;
    edit(() => ({ shows: version })); setChange(null); setOld(null); toast(`The link “${s.name}” now shows “${version.name}”`);
  }, `change “${s.name}”`);
  const said = (list: Version['options']) => list.map((o) => all.find((l) => l.id === o.id)?.name ?? o.name).join(', ');
  const picker = all.length > 1 && <fieldset class="share-options"><legend>{p.zones ? 'Zones and options your client sees' : 'Options your client sees'}</legend>
    {all.map((l) => <label key={l.id}><input type="checkbox" data-help="share.option" aria-label={l.name} checked={ticked.includes(l.id)} onChange={(e) => setTicked(e.currentTarget.checked ? [...ticked, l.id] : ticked.filter((x) => x !== l.id))} />{l.name}</label>)}</fieldset>;
  const done = shares.find((s) => s.id === made);
  const address = (s: Share) => <div class="share-link"><input class="field" readOnly aria-label={`Link of ${s.name}`} data-help="share.link" value={link?.linkOf(s.fileId!) ?? ''} onFocus={(e) => e.currentTarget.select()} /><button class={s === done ? 'btn primary' : 'btn'} data-help="share.copy" onClick={() => copy(s)}>Copy link</button></div>;
  const send = busy ? 'Working…' : kind === 'file' ? 'Save the file' : 'Get the link';
  if (seen) return <div class="overlay share-look" role="dialog" aria-modal="true" aria-label="What your client will see" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !busy) setSeen(null); }}>
    <header><b>This is what your client will see</b><span class="muted small">{code ? `after typing the PIN ${code}` : 'as soon as they open it'}</span><span class="spacer" />
      <button class="btn" data-help="share.back" disabled={busy} ref={(b) => { if (b && document.activeElement === document.body) b.focus(); }} onClick={() => setSeen(null)}>Back</button><button class="btn primary" data-help="share.go" disabled={busy} onClick={go}>{send}</button></header>
    <iframe title="What your client will see" sandbox="allow-scripts allow-popups allow-modals allow-downloads" srcdoc={seen.html} />
  </div>;
  return <div class="overlay" role="dialog" aria-modal="true" aria-label="Share preview" onClick={(e) => e.target === e.currentTarget && !busy && close()}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !busy) close(); }}>
    <div class="dialog share" tabIndex={-1} ref={(e) => { if (e && !e.contains(document.activeElement)) e.focus(); }}>
      <h2>{other ? `Change what “${other.name}” shows` : done ? 'The link is ready' : 'Share preview'}</h2>
      {other ? <>
        <p class="muted">The link{other.pin && ' and the PIN'} stay the same. {other.stopped ? 'Your client sees the new version once you start sharing again.' : `A page your client has open changes within seconds${other.pin ? ', and asks for the PIN again' : ''}.`}</p>
        <div class="asks versions-of" role="radiogroup" aria-label="Version">
          <button role="radio" data-help="share.now" aria-checked={!change!.to} aria-label="The stage as it is now" class="btn" disabled={busy} onClick={() => pick('')}><strong>The stage as it is now</strong><span>Makes a new version.</span></button>
          {snaps.map((s) => <button key={s.id} role="radio" data-help="share.snap" aria-checked={change!.to === s.id} aria-label={nameOf(s)} class="btn" disabled={busy} onClick={() => void choose(s)}><strong>{nameOf(s)}</strong><span>{day(s.at)} · Snapshot</span></button>)}
          {versionsOf(p).map(({ version: v }) => { const now = v.id === showing(other).id; return <button key={v.id} role="radio" data-help="share.version" aria-checked={change!.to === v.id} aria-label={v.name} class="btn" disabled={busy || now} onClick={() => pick(v.id)}><strong>{v.name}</strong><span>{day(v.at)} · Shared before · {said(v.options)}{now && ' · shown now'}</span></button>; })}
        </div>
        {(!change!.to || old) && picker}
        {!change!.to && <label class="f version-name" data-help="share.name"><span>Name, for you</span><input class="field" data-help="share.name" aria-label="Name of the version" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>}
        {(!change!.to || old) && !options.length && <p class="small warn" role="status">Tick at least one option.</p>}
        <div class="dialog-foot"><button class="btn" data-help="share.back" disabled={busy} onClick={() => { pick(''); setChange(null); }}>Back</button>
          <button class="btn primary" data-help="share.swap" disabled={busy || ((!change!.to || !!old) && !options.length)} onClick={() => void swap(other, change!.to)}>{busy ? 'Working…' : 'Change the link'}</button></div>
      </> : done ? <>
        <p class="muted">Whoever has it can view {p.name}{done.pin && <> with the PIN <b class="pin">{done.pin}</b></>}. {done.kind === 'live' ? (driveConfig.value?.liveUrl ? 'They see your cursor and your changes as you work.' : 'It updates every time you save.') : 'It stays as the stage is now.'}</p>
        {address(done)}
        <p class="muted small">You find the link{done.pin && ' and the PIN'} again under Share preview. Save the project so they are kept in its file.</p>
        <div class="dialog-foot"><button class="btn" data-help="share.done" onClick={close}>Done</button></div>
      </> : <>
        <p class="muted">Your client looks around the stage in 3D. They can’t change anything.</p>
        <div class="asks ways" role="radiogroup" aria-label="How to share">
          {WAYS.map(([k, n, note]) => <button key={k} role="radio" data-help={`share.${k}`} aria-checked={kind === k} aria-label={n} class={kind === k ? 'btn first' : 'btn'} disabled={k !== 'file' && !linkable} onClick={() => { setKind(k); if (k === 'live' && old) show(null); }}><strong>{n}</strong><span>{note}</span></button>)}
        </div>
        {!linkable && <p class="muted small">Links need the shared folder on Google Drive. <button class="btn ghost small" data-help="share.setup" onClick={() => openSharing('drive')}>Set it up</button></p>}
        {snaps.length > 0 && kind !== 'live' && <label class="f version-name" data-help="share.from"><span>Your client sees</span><select class="field" data-help="share.from" aria-label="Your client sees" disabled={busy} value={old?.of.id ?? ''} onChange={(e) => { const s = snaps.find((x) => x.id === e.currentTarget.value); if (s) void open(s, show); else show(null); }}>
          <option value="">The stage as it is now</option>{snaps.map((s) => <option key={s.id} value={s.id}>{nameOf(s)} · {day(s.at)}</option>)}</select></label>}
        {picker}
        <div class="share-pin"><label class="f" data-help="share.name"><span>Name, for you</span><input class="field" data-help="share.name" aria-label="Name of the share" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
          <label class="f" data-help="share.pin"><span>PIN code, optional</span><input class="field" data-help="share.pin" autocomplete="off" aria-label="PIN code" value={pin} onInput={(e) => setPin(e.currentTarget.value)} /></label></div>
        <p class={short || !options.length ? 'small warn' : 'muted small'} role="status">{!options.length ? 'Tick at least one option.' : short ? `The PIN needs at least ${PIN_MIN} characters.` : 'The PIN stays with the project, so you can always look it up here. A longer one is harder to guess.'}</p>
        <div class="dialog-foot"><button class="btn" disabled={busy} onClick={close}>Cancel</button>
          <button class="btn" data-help="share.preview" disabled={busy || short || !options.length} onClick={preview}>Preview</button>
          <button class="btn primary" data-help="share.go" disabled={busy || short || !options.length} onClick={go}>{send}</button></div>
        {shares.length > 0 && <section class="shared"><h3>Shared so far</h3><ul>{[...shares].reverse().map((s) => <li key={s.id} class={s.stopped ? 'stopped' : undefined}>
          <div><b>{s.name}</b><i class={`tag ${s.kind}`}>{KIND[s.kind]}</i><span class="muted small">{day(s.at)} · {s.shows ? `now shows ${s.shows.name} (${said(s.shows.options)})` : said(s.options)}</span>
            {s.pin && <span class="pin">PIN {s.pin}</span>}{s.stopped && <span class="small warn">Stopped {day(s.stopped)}</span>}
            <span class="share-acts">{s.kind === 'snapshot' && s.fileId && <button class="btn ghost small" data-help="share.change" disabled={busy || !linkable} onClick={() => begin(s)}>Change version</button>}
            {!s.fileId ? <button class="btn ghost small" data-help="share.remove" disabled={busy} onClick={() => drop(s)}>Remove from list</button>
              : s.stopped ? <button class="btn small" data-help="share.start" disabled={busy || !linkable} onClick={() => void start(s)}>Start sharing</button>
              : <button class="btn ghost small" data-help="share.stop" disabled={busy} onClick={() => void stop(s)}>Stop sharing</button>}</span></div>
          {s.fileId && !s.stopped && linkable && address(s)}</li>)}</ul></section>}
      </>}
    </div>
  </div>;
}

for (const [id, name, tip, desc] of [
  ['share.snapshot', 'Snapshot link', 'A link that never changes', 'Freezes the stage as it is now. Later changes in the project don’t show in it. Make as many as you like: each keeps its own link, name and PIN in the list below, like versions.'],
  ['share.live', 'Live link', 'A link that follows your saves', 'Shows your client the project as you last saved it, always behind the same link. With the live cursor set up, they also see your cursor with your name and every change while you work. Live in the title bar pauses that.'],
  ['share.file', 'Save a file', 'One file to send yourself', 'Saves one .pjxV.html file that opens in a computer browser, also without internet.'],
  ['share.option', 'Option', 'Show this option to your client', 'Only ticked options are in the share. With more than one, your client switches between them from the same spot, on one colour scale; another zone opens on its own view.'],
  ['share.name', 'Name of the share', 'Only you see it', 'Helps you tell your shares apart in the list below.'],
  ['share.pin', 'PIN code', 'Your client types it to open the share', 'At least 4 characters, digits or letters. The page is locked with it. A short PIN can be guessed by someone determined who has the link, so use a longer one for anything secret.'],
  ['share.preview', 'Preview', 'See what your client will see', 'Makes the client’s page and opens it here. Nothing leaves your computer until you press the button beside it.'], ['share.back', 'Back', 'Change something first', undefined],
  ['share.go', 'Make it', 'Make the share preview', 'Takes a few seconds, longer with several options, and with videos: they are made smaller for the web first. The stage shows each ticked option while its pictures are taken.'],
  ['share.link', 'Link', 'Click to select the link', undefined], ['share.copy', 'Copy link', 'Copy it to paste in a message', undefined], ['share.done', 'Done', 'Close', undefined],
  ['share.stop', 'Stop sharing', 'Close this link', 'Nobody can open the link any more, and a page a client has open closes. It stays in this list with its name, options and PIN, and Start sharing opens the same link again.'],
  ['share.change', 'Change version', 'Show another version behind this link', 'Pick an earlier version, or the stage as it is now. The link and the PIN stay the same, and a page your client has open changes within seconds.'],
  ['share.now', 'The stage as it is now', 'Make a new version for this link', undefined], ['share.version', 'Version', 'Show this version behind the link', 'A version you shared before, exactly as it was then.'],
  ['share.from', 'Your client sees', 'The stage as it is now, or a snapshot', 'Share a snapshot you added under File › Versions instead of the stage as it is now.'],
  ['share.snap', 'Snapshot', 'Show this snapshot behind the link', 'One you added under File › Versions, or that PJxSim kept when someone released the project.'],
  ['share.swap', 'Change the link', 'Put the chosen version behind the link', 'What the link showed until now is kept as a version, so you can go back to it.'],
  ['share.start', 'Start sharing', 'Open the same link again', 'The link your client already has works again, with the same PIN. A snapshot shows the stage as it was; a live link shows the project as it is now.'],
  ['share.remove', 'Remove from list', 'Take this line away', 'Files you sent yourself can’t be taken back: this only removes the line here.'],
  ['share.setup', 'Set it up', 'Open Settings → Sharing → Shared folder', undefined],
] as const) registerHelp(id, { name, tip, desc });
