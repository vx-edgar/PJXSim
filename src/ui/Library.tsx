// Projector library: built-in models (Panasonic first) and the user's own, kept in this browser.
import { useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { app, overlay } from './app';
import { searchModels, brands, saveCustomModel, deleteCustomModel, exportCustomModels, importCustomModels } from '../library/library';
import { parseSpecCsv } from '../library/csv';
import type { ProjectorModel, LensSpec } from '../library/types';
import { pickFiles, download, toast } from '../actions';
import { newId } from '../core/ids';
import { IconPlus } from './icons';

export const libVersion = signal(0); // bump after the custom list changes
export const editing = signal<ProjectorModel | null>(null);
const bump = () => { libVersion.value++; };
const throwText = (l: LensSpec) => (l.throwMin === l.throwMax ? `${l.throwMin}` : `${l.throwMin}–${l.throwMax}`);

export function Library() {
  libVersion.value; // re-render on custom list changes
  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const list = searchModels(q, { brand: brand || undefined }).filter((m) => (tab === 'mine' ? m.custom : true));
  const add = (m: ProjectorModel, lensId?: string) => { app.actions.addProjector(m, lensId); app.refreshHandles(); };

  return (
    <section class="panel library" aria-label="Projector library">
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'all'} class={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Library</button>
        <button role="tab" aria-selected={tab === 'mine'} class={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My projectors</button>
      </div>
      <div class="lib-filters">
        <input class="field" type="search" placeholder="Search model or lens" aria-label="Search projectors" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        {tab === 'all' && <select class="field" aria-label="Brand" value={brand} onChange={(e) => setBrand(e.currentTarget.value)}>
          <option value="">All brands</option>{brands().map((b) => <option key={b}>{b}</option>)}</select>}
      </div>
      {tab === 'mine' && <div class="lib-tools">
        <button class="btn small" onClick={() => { editing.value = blankModel(); overlay.value = 'model-editor'; }}><IconPlus size={12} />New</button>
        <button class="btn small" onClick={async () => {
          const [f] = await pickFiles('.csv,text/csv'); if (!f) return;
          const { models, skipped } = parseSpecCsv(await f.text());
          for (const m of models) await saveCustomModel(m);
          bump(); toast(`Added ${models.length} projector${models.length === 1 ? '' : 's'}${skipped.length ? `, skipped ${skipped.length} line${skipped.length === 1 ? '' : 's'} (${skipped.slice(0, 3).map((s) => `line ${s.line}: ${s.reason}`).join('; ')})` : ''}`, 8000);
        }}>Import CSV</button>
        <button class="btn small" onClick={async () => {
          const [f] = await pickFiles('.json'); if (!f) return;
          try { toast(`Added ${await importCustomModels(await f.text())} projectors`); bump(); } catch (e) { toast((e as Error).message); }
        }}>Import list</button>
        <button class="btn small" onClick={async () => download('my-projectors.json', await exportCustomModels())}>Export list</button>
      </div>}
      <ul class="scroll models">
        {list.length === 0 && <li class="empty">{tab === 'mine' ? 'Add your own projectors here, or import a spec sheet as CSV.' : 'No projector matches that search.'}</li>}
        {list.map((m) => (
          <li key={m.id} class="model">
            <button class="model-add" title="Add to the scene in front of the view" onClick={() => add(m)}>
              <span class="model-name"><b>{m.model}</b> <span class="muted">{m.brand}</span></span>
              <span class="muted small">{m.lumens.toLocaleString()} lm · {m.resX}×{m.resY} · {m.lenses.length} lens{m.lenses.length === 1 ? '' : 'es'}</span>
            </button>
            <details class="lenses">
              <summary>Lenses</summary>
              {m.lenses.map((l) => <button key={l.id} class="lens" onClick={() => add(m, l.id)}>{l.name} <span class="muted">{throwText(l)}:1</span></button>)}
              {m.custom && <div class="lib-tools">
                <button class="btn small" onClick={() => { editing.value = structuredClone(m); overlay.value = 'model-editor'; }}>Edit</button>
                <button class="btn small danger" onClick={async () => { await deleteCustomModel(m.id); bump(); }}>Delete</button>
              </div>}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

const blankLens = (): LensSpec => ({ id: newId('lens'), name: 'Standard lens', throwMin: 1.5, throwMax: 2.5, shiftHMin: -10, shiftHMax: 10, shiftVMin: -30, shiftVMax: 30 });
const blankModel = (): ProjectorModel => ({ id: newId('my'), brand: 'My brand', model: 'New projector', lumens: 10000, resX: 1920, resY: 1200, lenses: [blankLens()], source: 'Entered by hand', custom: true });

export function ModelEditor() {
  const m = editing.value;
  if (!m) return null;
  const set = (patch: Partial<ProjectorModel>) => { editing.value = { ...m, ...patch }; };
  const setLens = (i: number, patch: Partial<LensSpec>) => set({ lenses: m.lenses.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const close = () => { overlay.value = null; editing.value = null; };
  const num = (v: string) => +v || 0;
  const lensKeys: [keyof LensSpec, string][] = [['throwMin', 'Throw min'], ['throwMax', 'Throw max'], ['shiftHMin', 'Shift H min %'], ['shiftHMax', 'Shift H max %'], ['shiftVMin', 'Shift V min %'], ['shiftVMax', 'Shift V max %']];
  return (
    <div class="overlay" role="dialog" aria-label="Edit projector">
      <div class="dialog wide">
        <h2>{m.model}</h2>
        <div class="row-fields">
          <label class="f grow"><span>Brand</span><input class="field" value={m.brand} onInput={(e) => set({ brand: e.currentTarget.value })} /></label>
          <label class="f grow"><span>Model</span><input class="field" value={m.model} onInput={(e) => set({ model: e.currentTarget.value })} /></label>
        </div>
        <div class="row-fields">
          <label class="f"><span>Lumens</span><input class="field" type="number" value={m.lumens} onInput={(e) => set({ lumens: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels wide</span><input class="field" type="number" value={m.resX} onInput={(e) => set({ resX: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels high</span><input class="field" type="number" value={m.resY} onInput={(e) => set({ resY: num(e.currentTarget.value) })} /></label>
        </div>
        <h3>Lenses</h3>
        {m.lenses.map((l, i) => (
          <div key={l.id} class="lens-edit">
            <label class="f grow"><span>Name</span><input class="field" value={l.name} onInput={(e) => setLens(i, { name: e.currentTarget.value })} /></label>
            {lensKeys.map(([k, label]) => <label key={k} class="f narrow"><span>{label}</span><input class="field" type="number" step="0.01" value={l[k] as number} onInput={(e) => setLens(i, { [k]: num(e.currentTarget.value) })} /></label>)}
            <button class="btn icon ghost" disabled={m.lenses.length < 2} aria-label="Remove lens" onClick={() => set({ lenses: m.lenses.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button class="btn small" onClick={() => set({ lenses: [...m.lenses, blankLens()] })}><IconPlus size={12} />Add lens</button>
        <div class="dialog-foot">
          <button class="btn ghost" onClick={close}>Cancel</button>
          <button class="btn primary" onClick={async () => {
            if (!(m.lumens > 0 && m.resX > 0 && m.resY > 0) || m.lenses.some((l) => !(l.throwMin > 0 && l.throwMax >= l.throwMin))) return toast('Lumens, pixels and throw ratios must be above zero, with max ≥ min');
            await saveCustomModel(m); bump(); close(); toast(`Saved ${m.model}`);
          }}>Save projector</button>
        </div>
      </div>
    </div>
  );
}
