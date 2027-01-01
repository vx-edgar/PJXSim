// Share preview: a link that never changes, a link that follows every Save, or a file; which options it shows; with or without a PIN.
// Below it, everything shared so far from this project, with the PINs.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay, openSharing } from './app-parts';
import { progress, toast } from '../actions';
import { newId } from '../core/ids';
import { driveConfig } from '../drive/config';
import { everyOption, inOption } from '../model/options';
import type { Project, Share, Version } from '../model/types';
import type { ClientPage } from '../share/client-file';
import { lineKey, linesOf } from '../share/client-project';
import { PIN_MIN } from '../share/lock';
import { listSnapshots, nameOf, type Snapshot } from '../store/snapshots';
import { IconCopy, IconTrash } from './icons';
import { nextName, sharesOf, showing, versionsOf } from '../share/versions';
import { registerHelp } from './help';
import { nameOf as lineName } from './Outliner';

const KIND = { snapshot: 'Snapshot', live: 'Live', file: 'File' };
const WAYS: [Share['kind'], string, string][] = [
  ['snapshot', 'Snapshot link', 'Stays exactly as the stage is now, whatever you change later.'],
  ['live', 'Live link', 'Follows the project: your client always sees the latest.'],
  ['file', 'Save a file', 'One .pjxV.html file to send yourself. It never changes.'],
];
const day = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Views({ times }: { times?: number[] }) {
  if (!times?.length) return <p class="views muted small">{times ? 'Not viewed yet' : 'Views are not counted: shared before PJxSim could'}</p>;
  return <details class="views small"><summary data-help="share.views">Viewed {times.length === 1 ? 'once' : `${times.length} times`}<span class="muted"> · last {day(times[0])}</span></summary><ol reversed>{times.map((t) => <li key={t}>{day(t)}</li>)}</ol></details>;
}

const focus = (e: HTMLElement | null) => e?.focus(); // one function, so it runs once

export function ShareDialog() {
  const { store } = app, p = store.project.value, linkable = !!driveConfig.value?.apiKey, shares = sharesOf(p);
  const [kind, setKind] = useState<Share['kind']>(linkable ? 'snapshot' : 'file'), [name, setName] = useState(nextName(p)), [pin, setPin] = useState('');
  const [seen, setSeen] = useState<{ s: Share; page: ClientPage; html: string } | null>(null); // the client's page, looked at before it goes out
  const [ticked, setTicked] = useState([p.activeLayerId]), [busy, setBusy] = useState(false), [made, setMade] = useState('');
  const [snaps, setSnaps] = useState<Snapshot[]>([]), [old, setOld] = useState<{ of: Snapshot; p: Project } | null>(null), all = everyOption(old?.p ?? p); // old: the snapshot chosen for a link
  const [hidden, setHidden] = useState<string[]>([]); // the unticked dimensions, by lineKey
  const [views, setViews] = useState<Record<string, number[]> | string>('');
  useEffect(() => { if (linkable && shares.length) void import('../drive/views').then((m) => m.readViews(shares)).then(setViews, (e) => setViews(`The views can’t be shown: ${(e as Error).message}`)); }, [shares.length]);
  const findSnaps = () => { void listSnapshots(p).then((x) => setSnaps(x.list), () => {}); };
  useEffect(findSnaps, []);
  const [change, setChange] = useState<{ id: string; to: string } | null>(null); // the link that gets another version; to: which one, '' = the stage as it is now
  const [link, setLink] = useState<{ linkOf: (id: string) => string } | null>(null);
  useState(() => { if (linkable) void import('../drive/link').then((m) => setLink({ linkOf: m.linkOf })); });
  const close = () => { overlay.value = null; }, code = pin.trim(), short = !!code && code.length < PIN_MIN, options = all.filter((l) => ticked.includes(l.id));
  const lines = options.map((o) => { const q = inOption(old?.p ?? p, o.id); return { ...o, q, list: linesOf(q).map((m) => ({ m, key: lineKey(o.id, m.id) })) }; }).filter((o) => o.list.length), keys = lines.flatMap((o) => o.list.map((x) => x.key));
  const off = keys.filter((k) => hidden.includes(k)), leftOut = off.length ? { hidden: off } : {};
  // amend: not an undo step
  const keep = (fn: (list: Share[]) => Share[]) => store.commit('Share preview', (d) => { d.shares = fn(d.shares ?? []); }, { amend: true });
  const copy = (s: Share) => navigator.clipboard.writeText(link!.linkOf(s.fileId!)).then(() => toast('Link copied', 2000), () => { setMade(s.id); toast('Select the link and copy it'); });
  const token = async () => { const a = await import('../drive/auth'); try { await a.token(); } catch (e) { if (!(e instanceof a.NeedSignIn)) throw e; await a.signIn(); } };
  const run = async (work: () => Promise<void>, not = 'make the share preview') => { setBusy(true); try { await work(); } catch (e) { toast(`Could not ${not}: ${(e as Error).message ?? e}`, 8000); } setBusy(false); };
  const make = async () => {
    const s: Share = { id: newId('shr'), project: p.id, name: name.trim() || `Version ${shares.length + 1}`, kind, options: options.map(({ id, name }) => ({ id, name })), ...leftOut, at: Date.now(), ...(code ? { pin: code } : {}), ...(kind === 'live' ? { room: crypto.randomUUID() } : { views: crypto.randomUUID() }) };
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
    if (kind === 'file') { if (!await (await import('../share/client-file')).saveClientFile(page)) return; void import('../drive/views').then((m) => m.countOn(s)); }
    else s.fileId = await (await import('../drive/link')).makeLink(s, page);
    keep((list) => [...list, s]); setSeen(null);
    if (kind === 'file') close(); else setMade(s.id);
  });
  const [asking, setAsking] = useState(''); // the share about to be deleted
  const drop = (s: Share) => run(async () => {
    if (s.fileId) { await token(); await (await import('../drive/link')).deleteLink(s); }
    else void import('../drive/views').then((m) => m.forgetViews(s));
    setAsking(''); keep((list) => list.filter((x) => x.id !== s.id)); toast(`“${s.name}” is deleted`);
  }, `delete “${s.name}”`);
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
  const begin = (s: Share) => { setName(nextName(p)); setTicked([p.activeLayerId]); setOld(null); setHidden(showing(s).hidden ?? []); setChange({ id: s.id, to: '' }); findSnaps(); };
  const swap = (s: Share, to: string) => run(async () => {
    await token();
    const from = versionsOf(p).find((x) => x.version.id === to), shown = options.map(({ id, name }) => ({ id, name }));
    const version: Version = from?.version ?? (old ? { id: [old.of.id, shown.map((o) => o.id).join(), ...off].join(':'), name: nameOf(old.of), at: old.of.at, options: shown, ...leftOut } : { id: newId('shr'), name: name.trim() || nextName(p), at: Date.now(), options: shown, ...leftOut });
    const edit = (fn: (x: Share) => Partial<Share>) => keep((list) => list.map((x) => (x.id === s.id ? { ...x, ...fn(x) } : x)));
    if (!await (await import('../drive/link')).changeLink(s, version, from ?? old?.p, (page) => edit((x) => ({ kept: [...x.kept ?? [], page] })))) return;
    edit(() => ({ shows: version })); setChange(null); setOld(null); setHidden([]); toast(`The link “${s.name}” now shows “${version.name}”`);
  }, `change “${s.name}”`);
  const said = (list: Version['options']) => list.map((o) => all.find((l) => l.id === o.id)?.name ?? o.name).join(', ');
  const pickRow = (help: string, id: string, title: string, note: string, go: () => void, now = false) => <button key={id} role="radio" data-help={help} aria-checked={change!.to === id} aria-label={title} disabled={busy || now} onClick={go}><b>{title}</b>{now && <i class="tag">Shown now</i>}<span>{note}</span></button>;
  const picker = all.length > 1 && <fieldset class="share-options"><legend>{p.zones ? 'Zones and options your client sees' : 'Options your client sees'}</legend>
    {all.map((l) => <label key={l.id}><input type="checkbox" data-help="share.option" aria-label={l.name} checked={ticked.includes(l.id)} onChange={(e) => setTicked(e.currentTarget.checked ? [...ticked, l.id] : ticked.filter((x) => x !== l.id))} />{l.name}</label>)}</fieldset>;
  const flip = (which: string[], on: boolean) => setHidden(on ? hidden.filter((k) => !which.includes(k)) : [...hidden, ...which]);
  const onItem = (q: Project, id?: string) => [...q.surfaces, ...q.projectors].find((x) => x.id === id)?.name;
  const dims = keys.length > 0 && <fieldset class="share-options share-dims"><legend>Dimensions your client sees</legend>
    {keys.length > 1 && <label><input type="checkbox" data-help="share.dims" aria-label="All dimensions" ref={(e) => { if (e) e.indeterminate = off.length > 0 && off.length < keys.length; }} checked={!off.length} onChange={(e) => flip(keys, e.currentTarget.checked)} />All<span class="muted small">{keys.length - off.length} of {keys.length}</span></label>}
    <div>{lines.map((o) => <section key={o.id} role="group" aria-label={`Dimensions in ${o.name}`}>{options.length > 1 && <h4>{o.name}</h4>}
      {o.list.map(({ m, key }) => { const name = lineName(m), at = onItem(o.q, m.aAt?.id ?? m.bAt?.id ?? m.cAt?.id); return <label key={key}><input type="checkbox" data-help="share.dim" aria-label={name} checked={!hidden.includes(key)} onChange={(e) => flip([key], e.currentTarget.checked)} /><span>{name}</span>{at && <span class="muted small">{at}</span>}</label>; })}</section>)}</div></fieldset>;
  const done = shares.find((s) => s.id === made);
  const address = (s: Share) => <div class="share-link"><input class="field" readOnly aria-label={`Link of ${s.name}`} data-help="share.link" value={link?.linkOf(s.fileId!) ?? ''} onFocus={(e) => e.currentTarget.select()} /><button class="btn primary" data-help="share.copy" onClick={() => copy(s)}>Copy link</button></div>;
  const send = busy ? 'Working…' : kind === 'file' ? 'Save the file' : 'Get the link';
  if (seen) return <div class="overlay share-look" role="dialog" aria-modal="true" aria-label="What your client will see" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !busy) setSeen(null); }}>
    <header><b>This is what your client will see</b><span class="muted small">{code ? `after typing the PIN ${code}` : 'as soon as they open it'}</span><span class="spacer" />
      <button class="btn" data-help="share.back" disabled={busy} ref={(b) => { if (b && document.activeElement === document.body) b.focus(); }} onClick={() => setSeen(null)}>Back</button><button class="btn primary" data-help="share.go" disabled={busy} onClick={go}>{send}</button></header>
    <iframe name="pjx-counted" title="What your client will see" sandbox="allow-scripts allow-popups allow-modals allow-downloads" srcdoc={seen.html} />
  </div>;
  return <div class="overlay" role="dialog" aria-modal="true" aria-label="Share preview" onClick={(e) => e.target === e.currentTarget && !busy && close()}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && !busy) close(); }}>
    <div class={other || done ? 'dialog share' : 'dialog share both'} tabIndex={-1} ref={(e) => { if (e && !e.contains(document.activeElement)) e.focus(); }}>
      <h2>{other ? `Change what “${other.name}” shows` : done ? 'The link is ready' : 'Share preview'}</h2>
      {other ? <>
        <p class="muted">The link{other.pin && ' and the PIN'} stay the same. {other.stopped ? 'Your client sees the new version once you start sharing again.' : `A page your client has open changes within seconds${other.pin ? ', and asks for the PIN again' : ''}.`}</p>
        <div class="versions-of" role="radiogroup" aria-label="Version">
          {pickRow('share.now', '', 'The stage as it is now', 'Makes a new version', () => pick(''))}
          {snaps.length > 0 && <h3>Snapshots</h3>}
          {snaps.map((s) => pickRow('share.snap', s.id, nameOf(s), day(s.at), () => void choose(s)))}
          <h3>Shared before</h3>
          {versionsOf(p).map(({ version: v }) => pickRow('share.version', v.id, v.name, `${said(v.options)} · ${day(v.at)}`, () => pick(v.id), v.id === showing(other).id))}
        </div>
        {(!change!.to || old) && <>{picker}{dims}</>}
        {!change!.to && <label class="f" data-help="share.name"><span>Name, for you</span><input class="field" data-help="share.name" aria-label="Name of the version" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>}
        {(!change!.to || old) && !options.length && <p class="small warn" role="status">Tick at least one option.</p>}
        <div class="dialog-foot"><button class="btn" data-help="share.back" disabled={busy} onClick={() => { pick(''); setChange(null); setHidden([]); }}>Back</button>
          <button class="btn primary" data-help="share.swap" disabled={busy || ((!change!.to || !!old) && !options.length)} onClick={() => void swap(other, change!.to)}>{busy ? 'Working…' : 'Change the link'}</button></div>
      </> : done ? <>
        <p class="muted">Whoever has it can view {p.name}{done.pin && <> with the PIN <b class="pin">{done.pin}</b></>}. {done.kind === 'live' ? (driveConfig.value?.liveUrl ? 'They see your cursor and your changes as you work.' : 'It updates every time you save.') : 'It stays as the stage is now.'}</p>
        {address(done)}
        <p class="muted small">You find the link{done.pin && ' and the PIN'} again under Share preview. Save the project so they are kept in its file.</p>
        <div class="dialog-foot"><button class="btn" data-help="share.done" onClick={close}>Done</button></div>
      </> : <>
        <p class="muted">Your client looks around the stage in 3D. They can’t change anything.</p>
        <div class="share-two">
          <section class="share-new"><h3>New share</h3>
            <div class="seg ways" role="radiogroup" aria-label="How to share">
              {WAYS.map(([k, n]) => <button key={k} role="radio" data-help={`share.${k}`} aria-checked={kind === k} aria-label={n} class={kind === k ? 'on' : ''} disabled={k !== 'file' && !linkable} onClick={() => { setKind(k); if (k === 'live' && old) show(null); }}>{n}</button>)}
            </div>
            <p class="muted small">{WAYS.find(([k]) => k === kind)![2]}</p>
            {!linkable && <p class="muted small">Links need the shared folder on Google Drive. <button class="btn ghost small" data-help="share.setup" onClick={() => openSharing('drive')}>Set it up</button></p>}
            {snaps.length > 0 && kind !== 'live' && <label class="f" data-help="share.from"><span>Your client sees</span><select class="field" data-help="share.from" aria-label="Your client sees" disabled={busy} value={old?.of.id ?? ''} onChange={(e) => { const s = snaps.find((x) => x.id === e.currentTarget.value); if (s) void open(s, show); else show(null); }}>
              <option value="">The stage as it is now</option>{snaps.map((s) => <option key={s.id} value={s.id}>{nameOf(s)} · {day(s.at)}</option>)}</select></label>}
            {picker}
            {dims}
            <label class="f" data-help="share.name"><span>Name, for you</span><input class="field" data-help="share.name" aria-label="Name of the share" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
            <label class="f" data-help="share.pin"><span>PIN code, optional</span><input class="field" data-help="share.pin" autocomplete="off" aria-label="PIN code" placeholder={`At least ${PIN_MIN} characters`} value={pin} onInput={(e) => setPin(e.currentTarget.value)} /></label>
            <p class={short || !options.length ? 'small warn' : 'muted small'} role="status">{!options.length ? 'Tick at least one option.' : short ? `The PIN needs at least ${PIN_MIN} characters.` : 'You can look the PIN up here later. A longer one is harder to guess.'}</p>
            <div class="share-do"><button class="btn" data-help="share.preview" disabled={busy || short || !options.length} onClick={preview}>Preview</button>
              <button class="btn primary" data-help="share.go" disabled={busy || short || !options.length} onClick={go}>{send}</button></div>
          </section>
          <section class="shared"><h3>Shared so far{shares.length > 0 && <span class="muted"> {shares.length}</span>}</h3>
            {typeof views === 'string' && views && <p class="muted small">{views}</p>}
            {!shares.length ? <p class="share-none muted">Nothing yet. What you share is listed here, so you can copy a link again, change what it shows, or stop it.</p>
              : <ul>{[...shares].reverse().map((s) => { const v = showing(s); return <li key={s.id} class={s.stopped ? 'stopped' : undefined}>
                <header><b>{s.name}</b><i class={`tag ${s.kind}`}>{KIND[s.kind]}</i>
                  {s.fileId && <label class="check"><span>{s.stopped ? 'Stopped' : 'Sharing'}</span><input type="checkbox" role="switch" data-help={s.stopped ? 'share.start' : 'share.stop'} aria-label={`Share ${s.name}`} checked={!s.stopped} disabled={busy || !linkable} onClick={(e) => { e.preventDefault(); void (s.stopped ? start(s) : stop(s)); }} /></label>}</header>
                <p class="muted small">{s.shows ? <>Shows <span class="shows">{v.name}</span> · </> : ''}{said(v.options)}{v.hidden?.length ? ` · without ${v.hidden.length} dimension${v.hidden.length > 1 ? 's' : ''}` : ''} · {day(s.at)}{s.stopped && ` · stopped ${day(s.stopped)}`}</p>
                {typeof views === 'object' && <Views times={views[s.id]} />}
                {asking === s.id ? <footer key="ask" role="group" aria-label={`Delete ${s.name}?`}><span class="small ask">{s.fileId ? `Delete for good? The link will never work again${s.kept?.length ? ', and the versions kept with it go too' : ''}.` : 'Delete this line? The file you sent keeps working.'}</span>
                  <button class="btn small" data-help="share.keep" disabled={busy} ref={focus} onClick={() => setAsking('')}>Cancel</button><button class="btn small danger" data-help="share.delete" disabled={busy} onClick={() => void drop(s)}>{busy ? 'Working…' : 'Delete'}</button></footer>
                : <footer key="acts">{s.fileId && !s.stopped && linkable && <button class="btn small" data-help="share.copy" onClick={() => copy(s)}><IconCopy size={13} />Copy link</button>}
                  {s.kind === 'snapshot' && s.fileId && <button class="btn small" data-help="share.change" disabled={busy || !linkable} onClick={() => begin(s)}>Change version</button>}
                  <span class="spacer" />{s.pin && <span class="small muted">PIN <span class="pin">{s.pin}</span></span>}
                  <button class="btn icon small ghost" data-help="share.delete" aria-label={`Delete ${s.name}`} disabled={busy || (!!s.fileId && !linkable)} onClick={() => setAsking(s.id)}><IconTrash size={16} /></button></footer>}
              </li>; })}</ul>}
          </section>
        </div>
        <div class="dialog-foot"><button class="btn" data-help="share.done" disabled={busy} onClick={close}>Close</button></div>
      </>}
    </div>
  </div>;
}

for (const [id, name, tip, desc] of [
  ['share.snapshot', 'Snapshot link', 'A link that never changes', 'Freezes the stage as it is now. Later changes in the project don’t show in it. Make as many as you like: each keeps its own link, name and PIN in the list below, like versions.'],
  ['share.live', 'Live link', 'A link that follows your saves', 'Shows your client the project as you last saved it, always behind the same link. With the live cursor set up, they also see your cursor with your name and every change while you work. Live in the title bar pauses that.'],
  ['share.file', 'Save a file', 'One file to send yourself', 'Saves one .pjxV.html file that opens in a computer browser, also without internet.'],
  ['share.option', 'Option', 'Show this option to your client', 'Only ticked options are in the share. With more than one, your client switches between them from the same spot, on one colour scale; another zone opens on its own view.'],
  ['share.dims', 'All dimensions', 'Tick or untick them all', undefined],
  ['share.dim', 'Dimension', 'Show this dimension to your client', 'Unticked ones are left out of the share: the stage, the opening picture and the report. They stay in your project. A live link keeps your ticks at every Save, and shows dimensions you add later.'],
  ['share.name', 'Name of the share', 'Only you see it', 'Helps you tell your shares apart in the list below.'],
  ['share.pin', 'PIN code', 'Your client types it to open the share', 'At least 4 characters, digits or letters. The page is locked with it. A short PIN can be guessed by someone determined who has the link, so use a longer one for anything secret.'],
  ['share.preview', 'Preview', 'See what your client will see', 'Makes the client’s page and opens it here. Nothing leaves your computer until you press the button beside it.'], ['share.back', 'Back', 'Change something first', undefined],
  ['share.go', 'Make it', 'Make the share preview', 'Takes a few seconds, longer with several options, and with videos: they are made smaller for the web first. The stage shows each ticked option while its pictures are taken.'],
  ['share.link', 'Link', 'Click to select the link', undefined], ['share.copy', 'Copy link', 'Copy it to paste in a message', undefined], ['share.done', 'Close', 'Close this window', undefined],
  ['share.stop', 'Sharing', 'Switch off to stop sharing', 'Nobody can open the link any more, and a page a client has open closes. It stays in this list with its name, options and PIN, and switching it on again opens the same link.'],
  ['share.change', 'Change version', 'Show another version behind this link', 'Pick an earlier version, or the stage as it is now. The link and the PIN stay the same, and a page your client has open changes within seconds.'],
  ['share.now', 'The stage as it is now', 'Make a new version for this link', undefined], ['share.version', 'Version', 'Show this version behind the link', 'A version you shared before, exactly as it was then.'],
  ['share.from', 'Your client sees', 'The stage as it is now, or a snapshot', 'Share a snapshot you added under File › Versions instead of the stage as it is now.'],
  ['share.snap', 'Snapshot', 'Show this snapshot behind the link', 'One you added under File › Versions, or that PJxSim kept when someone released the project.'],
  ['share.swap', 'Change the link', 'Put the chosen version behind the link', 'What the link showed until now is kept as a version, so you can go back to it.'],
  ['share.start', 'Stopped', 'Switch on to share again with the same link', 'The link your client already has works again, with the same PIN. A snapshot shows the stage as it was; a live link shows the project as it is now.'],
  ['share.views', 'Views', 'When it was opened', 'How many times the page was opened, after the PIN if it has one. Click for the date and hour of each. Opening it again in the same tab within ten minutes counts once, and Preview doesn’t count. Only the time is kept, nothing about who looked.'],
  ['share.delete', 'Delete', 'Delete this share for good', 'Asks first. The link stops working and can’t start again; its page, the versions kept with it and its views go too. To close a link for a while, switch Sharing off instead. A file you sent yourself keeps working: only its line goes.'],
  ['share.keep', 'Cancel', 'Keep this share', undefined],
  ['share.setup', 'Set it up', 'Open Settings → Sharing → Shared folder', undefined],
] as const) registerHelp(id, { name, tip, desc });
