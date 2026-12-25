// Library, in a floating panel over the view: projectors (built-in, Panasonic first, and the user's own, kept in
// this browser) and ready-made surfaces (single shapes and whole wall / screen / dome sets).
import { useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { app, overlay } from './app-parts';
import { Group } from './fields';
import { searchModels, brands, saveCustomModel, deleteCustomModel, exportCustomModels, importCustomModels } from '../library/library';
import { parseSpecCsv } from '../library/csv';
import type { ProjectorModel, LensSpec } from '../library/types';
import { pickFiles, download, toast } from '../actions';
import { newId } from '../core/ids';
import { SCREENS, screenParams } from '../library/data/screens';
import { CAMERA_KITS } from '../library/data/cameras';
import { IconPlus, IconCamera, SurfaceGlyph, IconComponent } from './icons';
import { componentOf, componentName, copiesOf } from '../model/scene';
import type { SurfaceKind } from '../model/types';
import { PEOPLE, POSES, WHO, personName, type PersonId } from '../model/people';
import { fmtLen } from '../core/length';
import { PRESET_NAMES, type PresetKind } from '../presets/presets';
import { BodyFields, LensShapeFields, HardwarePreview, blankBody } from './HardwareEditor';
import { pdfLines } from '../importers/pdf-text';
import { parsePanasonicText } from '../importers/panasonic-pdf';
import { applyPdf } from '../library/from-pdf';

const SHAPES: [SurfaceKind, string, string][] = [['wall', 'Wall', 'Flat rectangle'], ['floor', 'Floor', 'Flat, lying down'], ['floor', 'Floor plan', 'A floor with your drawing on it'], ['box', 'Box', 'Six faces'],
  ['column', 'Column', 'Round pillar'], ['curved', 'Curved screen', 'An arc'], ['dome', 'Dome', 'Half sphere, seen from inside'], ['sphere', 'Sphere', 'A ball, seen from outside']];
const STRUCTURES: [SurfaceKind, string, string][] = [['truss-line', 'Truss line', 'Horizontal hang, 30 cm square truss'], ['truss-corner', 'Corner block', 'Box corner, truss in up to 4 directions'], ['truss-square', 'Square truss', 'Rectangle of truss, 4 corner blocks'],
  ['truss-circle', 'Truss circle', 'Round hang, 2 to 10 m'],
  ['truss-tower', 'Truss tower', 'Upright on a base plate'], ['goal-post', 'Goal post', 'Two towers and a beam'], ['scaffold-tower', 'Layher tower', 'Scaffold tower with platform']];
const SETS: [PresetKind, string][] = [['flat', '10 × 4 m screen wall'], ['curved', '120° arc, 8 m radius'], ['dome', '8 m radius'], ['room', 'Four walls, a floor and a door you can turn on'], ['building', 'A block seen from outside']];

function SurfaceList() {
  return <div class="scroll surface-lib">
    <Group title="Shapes">
    {SHAPES.map(([k, n, note]) => <button key={n} class="model-add" data-help={n === 'Floor plan' ? 'library.plan' : 'library.surface'} onClick={() => app.actions.addSurface(k, n === 'Floor plan' ? { name: n } : {})}>
      <span class="model-name"><SurfaceGlyph /> <b>{n}</b></span><span class="muted small">{note}</span></button>)}</Group>
    <Group title="Motorized screens">
    {SCREENS.map((x) => <details key={x.name} class="lenses screens"><summary data-help="library.screens"><b>{x.name}</b> <span class="muted small">{x.note}</span></summary>
      {x.sizes.map((z) => <button key={z.id} class="lens" data-help="library.screen" onClick={() => app.actions.addSurface('screen', { name: `Screen ${z.w.toFixed(2)} × ${z.h.toFixed(2)} m`, screen: z.id, params: screenParams(z) })}>{z.label} <span class="muted">{z.aspect}</span></button>)}
      <p class="small muted">Width × height of the fabric unless it says image. <Src href={x.source} text="size sheet" /></p></details>)}</Group>
    <Group title="Structures">
    {STRUCTURES.map(([k, n, note]) => <button key={k} class="model-add" data-help="library.structure" onClick={() => app.actions.addSurface(k)}>
      <span class="model-name"><SurfaceGlyph /> <b>{n}</b></span><span class="muted small">{note}</span></button>)}</Group>
    <Group title="Ready-made sets">
    {SETS.map(([k, note]) => <button key={k} class="model-add" data-help="library.set" onClick={() => app.actions.addPresetSurfaces(k)}>
      <span class="model-name"><SurfaceGlyph /> <b>{PRESET_NAMES[k]}</b></span><span class="muted small">{note}</span></button>)}</Group>
    <p class="muted small">Added at 0, 0, 0, or inside the selected anchor. Sets come in an anchor so they move as one.</p>
  </div>;
}

// Men, women and children, standing or seated: they block projector light, and the view can take their eyes.
function PeopleList() {
  return <div class="scroll surface-lib people-lib">
    {WHO.map(([w, name]) => <div key={w} class="person-row">{POSES.map(([pose, label]) => { const id: PersonId = `${w}-${pose}`; return (
      <button key={id} class="model-add" data-help="library.person" aria-label={personName(id)} onClick={() => app.actions.addPerson(id)}>
        <img src={`${import.meta.env.BASE_URL}library/people/${id}.webp`} alt="" width="104" height="136" loading="lazy" />
        <b>{name}</b><span class="muted small">{label}, {fmtLen(PEOPLE[id].height)}</span></button>); })}</div>)}
    <p class="muted small">Added at 0, 0, 0, facing the front, or inside the selected anchor. Select one and press View from this person to see through their eyes.</p>
  </div>;
}

// Components in this project (like SketchUp's "In Model"): each with its copy count. Place a copy, select every copy,
// or swap the selected copies for this component (Replace selected).
function ComponentList() {
  const p = app.store.project.value, { actions } = app, sel = app.store.selection.value;
  const comps = p.nodes.filter((n) => n.component);
  const canReplace = (id: string) => sel.some((x) => { const c = componentOf(p, x); return c && c.id !== id; });
  return <div class="scroll surface-lib comp-lib">
    {comps.length === 0 && <p class="muted small">No components yet. Select items and press Component in the tool strip; every copy you place then changes together.</p>}
    {comps.map((c) => { const n = copiesOf(p, c.id).length; return <div key={c.id} class="model-add comp-row" data-help="library.component">
      <span class="model-name"><IconComponent size={14} /> <b>{componentName(c)}</b><span class="muted small lm">{n} {n === 1 ? 'copy' : 'copies'}</span></span>
      <span class="actions wrap">
        <button class="btn small" onClick={() => { actions.addInstance(c.id); app.refreshHandles(); }}>Place a copy</button>
        <button class="btn small" onClick={() => { actions.select(copiesOf(p, c.id).map((x) => x.id)); app.refreshHandles(); }}>Select copies</button>
        <button class="btn small" disabled={!canReplace(c.id)} onClick={() => { actions.replaceWith(c.id); app.refreshHandles(); }}>Replace selected</button>
      </span></div>; })}
  </div>;
}

// VIOSO's calibration cameras, with every lens each kit comes in.
function CameraList() {
  return <div class="scroll surface-lib">
    <h4>VIOSO calibration cameras</h4>
    {CAMERA_KITS.map((k) => <div key={k.model} class="cam-kit">
      <button class="model-add" data-help="library.camera" onClick={() => { app.actions.addCamera(k); app.refreshHandles(); }}>
        <span class="model-name"><IconCamera /> <b>{k.model}</b><span class="muted small">{k.type}</span></span>
        <span class="muted small">{k.lenses.length > 1 ? `${k.lenses.length} lenses, ${k.lenses[0].fovH}° to ${k.lenses.at(-1)!.fovH}° wide` : `sees ${k.lenses[0].id}`} · {k.resX}×{k.resY}</span></button>
      <details class="lenses"><summary data-help="library.cameraFacts">{k.lenses.length > 1 ? 'Lenses and specs' : 'Specs'}</summary>
        {k.lenses.length > 1 && k.lenses.map((l) => <button key={l.id} class="lens" data-help="library.cameraLens" onClick={() => { app.actions.addCamera(k, l); app.refreshHandles(); }}>{l.id}</button>)}
        <div class="lens-facts"><dl>
          <dt>Sensor</dt><dd>{k.sensor}</dd><dt>Pixels</dt><dd>{k.resX} × {k.resY}</dd>
          <dt>Frame rate</dt><dd>{k.fps ? `${k.fps} fps` : 'not published'}</dd>
          <dt>Several cameras</dt><dd>{k.multicam ? 'multicam ready' : 'not listed as multicam ready'}</dd></dl>
          <p class="small"><Src href={k.source} text="VIOSO kit page" /></p></div>
      </details></div>)}
    <p class="muted small">Added at 0, 0, 0, or inside the selected anchor. Angles are what the camera sees, width × height.</p>
  </div>;
}

export const libVersion = signal(0); // bump after the custom list changes
export const editing = signal<ProjectorModel | null>(null);
const bump = () => { libVersion.value++; };
const throwText = (l: LensSpec) => (l.throwMin === l.throwMax ? `${l.throwMin}` : `${l.throwMin}–${l.throwMax}`);

export function Library() {
  libVersion.value; // re-render on custom list changes
  const [tab, setTab] = useState<'all' | 'mine' | 'cameras' | 'surfaces' | 'people' | 'components'>('all');
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const list = tab !== 'all' && tab !== 'mine' ? [] : searchModels(q, { brand: brand || undefined }).filter((m) => (tab === 'mine' ? m.custom : true));

  return (
    <section class="panel library" aria-label="Library">
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'all'} class={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Projectors</button>
        <button role="tab" aria-selected={tab === 'mine'} class={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My projectors</button>
        <button role="tab" aria-selected={tab === 'cameras'} class={tab === 'cameras' ? 'on' : ''} onClick={() => setTab('cameras')}>Cameras</button>
        <button role="tab" aria-selected={tab === 'surfaces'} class={tab === 'surfaces' ? 'on' : ''} onClick={() => setTab('surfaces')}>Surfaces</button>
        <button role="tab" aria-selected={tab === 'people'} class={tab === 'people' ? 'on' : ''} onClick={() => setTab('people')}>People</button>
        <button role="tab" aria-selected={tab === 'components'} class={tab === 'components' ? 'on' : ''} onClick={() => setTab('components')}>Components</button>
      </div>
      {tab === 'components' ? <ComponentList /> : tab === 'cameras' ? <CameraList /> : tab === 'people' ? <PeopleList /> : tab === 'surfaces' ? <SurfaceList /> : <>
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
        {bySeries(list).map(({ key, series, group, items }) => series
          ? <li key={key} class="series"><details open={!!q.trim()}><summary data-help="library.series"><b>{series}</b> <span class="muted small">{group} · {items.length}</span></summary>
            <ul class="models">{items.map(modelRow)}</ul></details></li>
          : items.map(modelRow))}
      </ul></>}
    </section>
  );
}

// Models in a row of the same maker's series (the order the library lists them in) go under one heading, folded until clicked or searched.
const bySeries = (list: ProjectorModel[]) => list.reduce<{ key: string; series?: string; group?: string; items: ProjectorModel[] }[]>((out, m) => {
  const key = m.series ? `${m.brand} ${m.series}` : '', last = out[out.length - 1];
  if (last && last.key === key) last.items.push(m); else out.push({ key: key || m.id, series: m.series, group: m.group, items: [m] });
  return out;
}, []);

function modelRow(m: ProjectorModel) {
  const add = (lensId?: string) => { app.actions.addProjector(m, lensId); app.refreshHandles(); };
  return (
          <li key={m.id} class="model">
            <button class="model-add" data-help="library.model" title="Add to the scene in front of the view" onClick={() => add()}>
              <span class="model-name"><b>{m.model}</b> <span class="muted">{m.brand}</span></span>
              <span class="muted small">{m.lumens.toLocaleString()} lm · {m.resX}×{m.resY} · {m.lenses.length} lens{m.lenses.length === 1 ? '' : 'es'}</span>
            </button>
            <details class="lenses">
              <summary>Lenses</summary>
              {m.info && <BodyFacts m={m} />}
              {m.lenses.map((l) => <div key={l.id} class="lens-row">
                <button class="lens" data-help="library.lens" onClick={() => add(l.id)}>{l.name} <span class="muted">{throwText(l)}:1</span></button>
                {l.info && <LensFacts l={l} />}
              </div>)}
              {m.custom && <div class="lib-tools">
                <button class="btn small" data-help="library.edit" onClick={() => { editing.value = structuredClone(m); overlay.value = 'model-editor'; }}>Edit</button>
                <button class="btn small danger" data-help="library.delete" onClick={async () => { await deleteCustomModel(m.id); bump(); }}>Delete</button>
              </div>}
            </details>
          </li>
  );
}

const mmText = (m?: number) => (m == null ? '' : `${Math.round(m * 1000)} mm`);
const pct = (a: number, b: number) => (a === b ? `${a} %` : `${a > 0 ? '+' : ''}${a} … ${b > 0 ? '+' : ''}${b} %`);
const Src = ({ href, text = 'source' }: { href?: string; text?: string }) => (href ? <a href={href} target="_blank" rel="noreferrer">{text}</a> : null);

// The case as the maker's sheet gives it, and where its 3D shape came from.
function BodyFacts({ m }: { m: ProjectorModel }) {
  const i = m.info!;
  return <p class="lens-facts small muted">{[i.size, i.weightKg && `${i.weightKg} kg`, i.note].filter(Boolean).join(' · ')}{i.geometry && <><br />{i.geometry}</>} <Src href={i.geometrySource} text="3D file" /> <Src href={m.source} text="spec sheet" /></p>;
}

// A lens on this body: what it can do, how far it sticks out and where its beam starts; facts not published are marked.
function LensFacts({ l }: { l: LensSpec }) {
  const i = l.info!, f = l.fit;
  const at = (n: number) => (n < 0 ? `${mmText(-n)} in front of` : `${mmText(n)} behind`) + ' the lens front';
  const nodal = i.nodal && (i.nodal[0] === i.nodal[1] ? at(i.nodal[0]) : `${at(i.nodal[0])} (wide) … ${at(i.nodal[1])} (tele)`);
  return (
    <details class="lens-facts" data-help="library.lensFacts">
      <summary>Specs and limits</summary>
      <dl>
        {i.kind && <><dt>Type</dt><dd>{i.kind}</dd></>}
        {(i.focal || i.fNumber) && <><dt>Optics</dt><dd>{[i.focal && `f ${i.focal}`, i.fNumber && `F ${i.fNumber}`].filter(Boolean).join(' · ')}</dd></>}
        {(i.zoom || i.focus) && <><dt>Zoom / focus</dt><dd>{i.zoom ?? '–'} / {i.focus ?? '–'}</dd></>}
        {l.imageDiag && <><dt>Image size</dt><dd>{l.imageDiag.map((d) => Math.round(d / 0.0254)).join('–')} in diagonal ({l.imageDiag.map((d) => d.toFixed(2)).join('–')} m), maker's range</dd></>}
        <dt>Shift here</dt><dd>{l.shiftVMin === 0 && l.shiftVMax === 0 && l.shiftHMin === 0 && l.shiftHMax === 0 ? 'none' : `V ${pct(l.shiftVMin, l.shiftVMax)} · H ${pct(l.shiftHMin, l.shiftHMax)}`}</dd>
        {f && <><dt>Sticks out</dt><dd>{mmText(f.protrusion)} from the case front{i.l1 != null && ` (sheet: ${mmText(i.l1)})`}</dd></>}
        {nodal && <><dt>Beam starts</dt><dd>{nodal} (from the maker's throw formula)</dd></>}
        {(i.size || i.weightKg) && <><dt>Size</dt><dd>{[i.size, i.weightKg && `${i.weightKg} kg`].filter(Boolean).join(' · ')}</dd></>}
      </dl>
      {i.notes?.map((n) => <p key={n} class="small">{n}</p>)}
      {!!i.unverified?.length && <p class="small warn">Not verified: {i.unverified.join(' ')}</p>}
      <p class="small"><Src href={i.source} text="spec sheet" /></p>
    </details>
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
