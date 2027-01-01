// Versions, at the top: the snapshots of the project, and a button to add one.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { progress, toast } from '../actions';
import { newId } from '../core/ids';
import { driveNote } from '../drive/config';
import type { Project } from '../model/types';
import { addSnapshotOption } from '../model/snapshot-option';
import { IconTrash } from './icons';
import { addSnapshot, listSnapshots, nameOf, when, type Snapshot } from '../store/snapshots';

const focus = (e: HTMLElement | null) => e?.focus(); // one function, so it runs once

export function SnapshotList({ shared }: { shared: boolean }) {
  const { store } = app, [found, setFound] = useState<{ list: Snapshot[]; trouble: string } | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false), [asking, setAsking] = useState(''); // asking: the one about to be deleted
  const look = () => listSnapshots(store.project.value).then(setFound, (e) => setFound({ list: [], trouble: (e as Error).message }));
  useEffect(() => { void look(); }, []);
  const run = async (doing: string, not: string, work: (step: (at: number) => void) => Promise<void>) => {
    const bar = progress(doing); setBusy(true);
    try { await work(bar.step); } catch (e) { toast(`Could not ${not} the snapshot: ${(e as Error).message || 'no internet'}`, 8000); } finally { bar.close(); setBusy(false); }
  };
  const make = () => run('Keeping the snapshot…', 'keep', async (step) => {
    const as = name.trim() || `Snapshot ${(found?.list.filter((s) => s.name).length ?? 0) + 1}`;
    await addSnapshot(store.project.value, as, step);
    toast(`Snapshot “${as}” kept`, 3000); setName(''); await look();
  });
  const open = (s: Snapshot) => run('Opening the snapshot…', 'open', async (step) => {
    const old = await s.read(step), p: Project = { ...old, id: newId('prj'), name: `${old.name} (${nameOf(s)})` }; // a project of its own, so nothing done with it reaches this one
    await app.flushAutosave();
    store.load(p); overlay.value = null;
    await app.vp.sync.whenLoaded(); app.vp.frameAll();
  });
  const add = (s: Snapshot) => { const into = store.project.value.id; return run('Adding the snapshot…', 'add', async (step) => {
    const p = await s.read(step);
    if (store.project.value.id !== into) return; // another project was opened meanwhile
    store.commit('Add snapshot as option', (d) => addSnapshotOption(d, p, nameOf(s)));
    overlay.value = null;
    toast(`Added as option “${nameOf(s)}”`, 4000);
  }); };
  const drop = (s: Snapshot) => run('Deleting the snapshot…', 'delete', async () => {
    await s.remove!();
    setAsking(''); toast(`Snapshot “${nameOf(s)}” is deleted`, 3000); await look();
  });
  return <section class="snapshots">
    <h3>Snapshots</h3>
    <p class="muted">Kept until you need them{shared ? ', in the shared folder' : ', in this browser'}. A share link can show any of them.</p>
    <form class="snap-add" onSubmit={(e) => { e.preventDefault(); if (!busy) void make(); }}><input class="field" data-help="snapshot.name" aria-label="Name of the snapshot" placeholder="Name, such as Client meeting" maxLength={38} value={name} onInput={(e) => setName(e.currentTarget.value)} />
      <button class="btn primary" data-help="snapshot.add" disabled={busy}>Add snapshot</button></form>
    {!found ? <p class="muted">Loading…</p> : <>{found.trouble && <p class="muted">Could not get those in the shared folder: {found.trouble}</p>}
      {found.list.length > 0 && <ul class="versions">{found.list.map((s) => <li key={s.id}><span>{s.name ? <b>{s.name}</b> : 'Kept at release'}</span><span class="muted">{when(s.at)}{s.by && ` · ${s.by}`}</span>
        {asking === s.id ? <span key="ask" class="snap-do" role="group" aria-label={`Delete ${nameOf(s)}?`}><span class="small">Delete for good?</span>
          <button class="btn" data-help="snapshot.keep" disabled={busy} ref={focus} onClick={() => setAsking('')}>Cancel</button><button class="btn danger" data-help="snapshot.delete" disabled={busy} onClick={() => void drop(s)}>Delete</button></span>
        : <span key="acts" class="snap-do"><button class="btn" data-help="snapshot.option" disabled={busy || driveNote.value?.tone === 'look'} onClick={() => void add(s)}>Add as option</button>
          <button class="btn" data-help="snapshot.open" disabled={busy} onClick={() => void open(s)}>Open</button>
          <button class="btn icon ghost" data-help="snapshot.delete" aria-label={`Delete ${nameOf(s)}`} disabled={busy || !s.remove} onClick={() => setAsking(s.id)}><IconTrash size={16} /></button></span>}</li>)}</ul>}</>}
  </section>;
}
