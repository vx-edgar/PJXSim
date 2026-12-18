// Library, in a floating panel over the view: projectors (built-in, Panasonic first, and the user's own, kept in
// this browser) and ready-made surfaces (single shapes and whole wall / screen / dome sets).
import { useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { app, overlay } from './app-parts';
import { searchModels, brands, saveCustomModel, deleteCustomModel, exportCustomModels, importCustomModels } from '../library/library';
import { parseSpecCsv } from '../library/csv';
import type { ProjectorModel, LensSpec } from '../library/types';
import { pickFiles, download, toast } from '../actions';
import { newId } from '../core/ids';
import { IconPlus, IconChevron, SurfaceGlyph } from './icons';
import type { SurfaceKind } from '../model/types';
import { PRESET_NAMES, type PresetKind } from '../presets/presets';
import { BodyFields, LensShapeFields, HardwarePreview, blankBody } from './HardwareEditor';
import { pdfLines } from '../importers/pdf-text';
import { parsePanasonicText } from '../importers/panasonic-pdf';
import { applyPdf } from '../library/from-pdf';

const SHAPES: [SurfaceKind, string, string][] = [['wall', 'Wall', 'Flat rectangle'], ['floor', 'Floor', 'Flat, lying down'], ['box', 'Box', 'Six faces'],
  ['column', 'Column', 'Round pillar'], ['curved', 'Curved screen', 'An arc'], ['dome', 'Dome', 'Half sphere, seen from inside']];
const SETS: [PresetKind, string][] = [['flat', '10 × 4 m screen wall'], ['curved', '120° arc, 8 m radius'], ['dome', '8 m radius'], ['room', 'Four walls and a floor'], ['building', 'A block seen from outside']];

// Floating, movable and collapsible; position and state are remembered in this browser.
export const libraryOpen = signal(localStorage.getItem('pjx:libOpen') !== 'no');
export function FloatingLibrary() {
  const saved = JSON.parse(localStorage.getItem('pjx:libPos') ?? 'null') as { x: number; y: number; w: number; h: number } | null;
  const [pos, setPos] = useState(saved ?? { x: 12, y: 12, w: 290, h: 420 });
  const [folded, setFolded] = useState(localStorage.getItem('pjx:libFolded') === 'yes');
  if (!libraryOpen.value) return null;
  const keep = (v: typeof pos) => { setPos(v); localStorage.setItem('pjx:libPos', JSON.stringify(v)); };
  const grab = (e: PointerEvent, mode: 'move' | 'size') => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button') && mode === 'move') return;
    const sx = e.clientX, sy = e.clientY, start = pos, host = (e.currentTarget as HTMLElement).closest('.viewport-wrap')!.getBoundingClientRect();
    const move = (m: PointerEvent) => {
      const dx = m.clientX - sx, dy = m.clientY - sy;
      keep(mode === 'move'
        ? { ...start, x: Math.min(Math.max(0, start.x + dx), host.width - 80), y: Math.min(Math.max(0, start.y + dy), host.height - 32) }
        : { ...start, w: Math.max(220, start.w + dx), h: Math.max(200, start.h + dy) });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  const fold = () => { setFolded(!folded); localStorage.setItem('pjx:libFolded', folded ? 'no' : 'yes'); };
  return (
    <div class={folded ? 'float-panel folded' : 'float-panel'} style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${pos.w}px`, height: folded ? undefined : `${pos.h}px` }}>
      <div class="float-head" onPointerDown={(e) => grab(e, 'move')} title="Drag to move">
        <b>Library</b>
        <span class="spacer" />
        <button class="btn icon ghost" aria-expanded={!folded} aria-label={folded ? 'Expand library' : 'Collapse library'} onClick={fold}><span style={{ display: 'inline-flex', transform: folded ? 'rotate(-90deg)' : '' }}><IconChevron size={14} /></span></button>
        <button class="btn icon ghost" aria-label="Close library" title="Close (open it again from the toolbar)" onClick={() => { libraryOpen.value = false; localStorage.setItem('pjx:libOpen', 'no'); }}>×</button>
      </div>
      {!folded && <><Library /><div class="float-size" onPointerDown={(e) => grab(e, 'size')} title="Drag to resize" /></>}
    </div>
  );
}

function SurfaceList() {
  return <div class="scroll surface-lib">
    <h4>Shapes</h4>
    {SHAPES.map(([k, n, note]) => <button key={k} class="model-add" data-help="library.surface" onClick={() => app.actions.addSurface(k)}>
      <span class="model-name"><SurfaceGlyph /> <b>{n}</b></span><span class="muted small">{note}</span></button>)}
    <h4>Ready-made sets</h4>
    {SETS.map(([k, note]) => <button key={k} class="model-add" data-help="library.set" onClick={() => app.actions.addPresetSurfaces(k)}>
      <span class="model-name"><SurfaceGlyph /> <b>{PRESET_NAMES[k]}</b></span><span class="muted small">{note}</span></button>)}
    <p class="muted small">Added at 0, 0, 0. Sets come in an anchor so they move as one.</p>
  </div>;
}

export const libVersion = signal(0); // bump after the custom list changes
export const editing = signal<ProjectorModel | null>(null);
const bump = () => { libVersion.value++; };
const throwText = (l: LensSpec) => (l.throwMin === l.throwMax ? `${l.throwMin}` : `${l.throwMin}–${l.throwMax}`);

export function Library() {
  libVersion.value; // re-render on custom list changes
  const [tab, setTab] = useState<'all' | 'mine' | 'surfaces'>('all');
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const list = tab === 'surfaces' ? [] : searchModels(q, { brand: brand || undefined }).filter((m) => (tab === 'mine' ? m.custom : true));
  const add = (m: ProjectorModel, lensId?: string) => { app.actions.addProjector(m, lensId); app.refreshHandles(); };

  return (
    <section class="panel library" aria-label="Library">
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'all'} class={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Projectors</button>
        <button role="tab" aria-selected={tab === 'mine'} class={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My projectors</button>
        <button role="tab" aria-selected={tab === 'surfaces'} class={tab === 'surfaces' ? 'on' : ''} onClick={() => setTab('surfaces')}>Surfaces</button>
      </div>
      {tab === 'surfaces' ? <SurfaceList /> : <>
      <div class="lib-filters">
        <input class="field" type="search" placeholder="Search" aria-label="Search projectors" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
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
            <button class="model-add" data-help="library.model" title="Add to the scene in front of the view" onClick={() => add(m)}>
              <span class="model-name"><b>{m.model}</b> <span class="muted">{m.brand}</span></span>
              <span class="muted small">{m.lumens.toLocaleString()} lm · {m.resX}×{m.resY} · {m.lenses.length} lens{m.lenses.length === 1 ? '' : 'es'}</span>
            </button>
            <details class="lenses">
              <summary>Lenses</summary>
              {m.lenses.map((l) => <button key={l.id} class="lens" data-help="library.lens" onClick={() => add(m, l.id)}>{l.name} <span class="muted">{throwText(l)}:1</span></button>)}
              {m.custom && <div class="lib-tools">
                <button class="btn small" data-help="library.edit" onClick={() => { editing.value = structuredClone(m); overlay.value = 'model-editor'; }}>Edit</button>
                <button class="btn small danger" data-help="library.delete" onClick={async () => { await deleteCustomModel(m.id); bump(); }}>Delete</button>
              </div>}
            </details>
          </li>
        ))}
      </ul></>}
    </section>
  );
}

const blankLens = (): LensSpec => ({ id: newId('lens'), name: 'Standard lens', throwMin: 1.5, throwMax: 2.5, shiftHMin: -10, shiftHMax: 10, shiftVMin: -30, shiftVMax: 30 });
const blankModel = (): ProjectorModel => ({ id: newId('my'), brand: 'My brand', model: 'New projector', lumens: 10000, resX: 1920, resY: 1200, lenses: [blankLens()], source: 'Entered by hand', custom: true });

export function ModelEditor() {
  const m = editing.value;
  const [shown, setShown] = useState(0); // the lens shown in the body preview
  const [read, setRead] = useState<string | null>(null); // what the last PDF gave
  if (!m) return null;
  const set = (patch: Partial<ProjectorModel>) => { editing.value = { ...m, ...patch }; };
  const setLens = (i: number, patch: Partial<LensSpec>) => set({ lenses: m.lenses.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const close = () => { overlay.value = null; editing.value = null; };
  const num = (v: string) => +v || 0; // number fields here take the value on Enter / leaving the field, so a half-typed "2." keeps its point
  const lensKeys: [keyof LensSpec, string][] = [['throwMin', 'Throw min'], ['throwMax', 'Throw max'], ['shiftHMin', 'Shift H min %'], ['shiftHMax', 'Shift H max %'], ['shiftVMin', 'Shift V min %'], ['shiftVMax', 'Shift V max %'], ['shiftCutH', 'Corner cut H %'], ['shiftCutV', 'Corner cut V %']];
  return (
    <div class="overlay" role="dialog" aria-label="Edit projector">
      <div class="dialog wide">
        <h2>{m.model}</h2>
        <div class="pdf-read">
          <button class="btn small" onClick={async () => {
            const [file] = await pickFiles('.pdf,application/pdf'); if (!file) return;
            try {
              const { model, found } = applyPdf(m, parsePanasonicText(await pdfLines(await file.arrayBuffer())), blankBody);
              if (!found.length) return setRead(`Nothing found in ${file.name}. Panasonic spec sheets and lens instructions work best.`);
              editing.value = model; setRead(`From ${file.name}: ${found.join('; ')}. Check these against the drawing.`);
            } catch (e) { setRead(`Couldn't read ${file.name}: ${(e as Error).message}`); }
          }}>Read a PDF…</button>
          <span class="muted small">{read ?? 'A Panasonic projector spec sheet fills the case; a lens spec sheet or manual adds the lens for this projector.'}</span>
        </div>
        <div class="row-fields">
          <label class="f grow"><span>Brand</span><input class="field" value={m.brand} onInput={(e) => set({ brand: e.currentTarget.value })} /></label>
          <label class="f grow"><span>Model</span><input class="field" value={m.model} onInput={(e) => set({ model: e.currentTarget.value })} /></label>
        </div>
        <div class="row-fields">
          <label class="f"><span>Lumens</span><input class="field" type="number" value={m.lumens} onChange={(e) => set({ lumens: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels wide</span><input class="field" type="number" value={m.resX} onChange={(e) => set({ resX: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels high</span><input class="field" type="number" value={m.resY} onChange={(e) => set({ resY: num(e.currentTarget.value) })} /></label>
        </div>
        <h3>Body</h3>
        {m.body ? <>
          <div class="hw-row">
            <BodyFields body={m.body} onChange={(body) => set({ body })} />
            <HardwarePreview hw={{ body: m.body, lens: m.lenses[shown]?.shape, fit: m.lenses[shown]?.fit }} />
          </div>
          <button class="btn small ghost" onClick={() => set({ body: undefined })}>Remove body shape</button>
        </> : <button class="btn small" onClick={() => set({ body: blankBody() })}><IconPlus size={12} />Add body shape</button>}
        <h3>Lenses</h3>
        {m.lenses.map((l, i) => (
          <div key={l.id} class="lens-edit">
            <label class="f grow"><span>Name</span><input class="field" value={l.name} onInput={(e) => setLens(i, { name: e.currentTarget.value })} /></label>
            {lensKeys.map(([k, label]) => <label key={k} class="f narrow"><span>{label}</span><input class="field" type="number" step="0.01" value={(l[k] as number | undefined) ?? 0} onChange={(e) => setLens(i, { [k]: num(e.currentTarget.value) })} /></label>)}
            <button class="btn icon ghost" disabled={m.lenses.length < 2} aria-label="Remove lens" onClick={() => set({ lenses: m.lenses.filter((_, j) => j !== i) })}>×</button>
            {m.body && <details class="lens-shape" open={shown === i} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) setShown(i); }}>
              <summary>Shape and fit on this body</summary>
              <LensShapeFields shape={l.shape} fit={l.fit} builtIn={l.builtIn} onChange={(x) => setLens(i, x)} />
            </details>}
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
