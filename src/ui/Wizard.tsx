// New from preset: pick a target shape and size, optionally let it place projectors.
import { useMemo, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { PRESET_DIMS, buildPreset, presetAnchor, type PresetKind } from '../presets/presets';
import { placeProjectors } from '../presets/placement';
import { onDeviceModels, findModel } from '../library/library';
import { newProject } from '../store/defaults';
import { lenFactor, lenLabel } from '../core/length';

const KINDS: { kind: PresetKind; name: string; note: string }[] = [
  { kind: 'flat', name: 'Flat wall', note: 'A facade or a screen' },
  { kind: 'curved', name: 'Curved screen', note: 'An arc you look into' },
  { kind: 'dome', name: 'Dome', note: 'A hemisphere seen from inside' },
  { kind: 'room', name: 'Room', note: 'Four walls and a floor' },
  { kind: 'building', name: 'Building', note: 'A block seen from outside' },
];
const LABEL: Record<string, string> = { width: 'Width', height: 'Height', depth: 'Depth', radius: 'Radius', angleDeg: 'Arc' };

export function Wizard() {
  const { store, vp } = app;
  const [kind, setKind] = useState<PresetKind>('flat');
  const [dims, setDims] = useState<Record<string, number>>(PRESET_DIMS.flat);
  const [withPj, setWithPj] = useState(true);
  const models = onDeviceModels();
  const [modelId, setModelId] = useState(models[0]?.id ?? '');
  const model = findModel(modelId);
  const [lensId, setLensId] = useState(model?.lenses[0]?.id ?? '');
  const [count, setCount] = useState(2);
  const [overlap, setOverlap] = useState(15);
  const ringOk = kind === 'dome' || kind === 'room' || kind === 'curved';
  const [arrangement, setArrangement] = useState<'row' | 'ring'>('row');
  const arr = ringOk ? arrangement : 'row';

  const placed = useMemo(() => withPj && model ? placeProjectors({ target: kind, dims, model, lensId, count, overlapPct: overlap, arrangement: arr }) : null,
    [withPj, model, kind, dims, lensId, count, overlap, arr]);

  const pickKind = (k: PresetKind) => { setKind(k); setDims(PRESET_DIMS[k]); if (k === 'dome' || k === 'room') setArrangement('ring'); if (k === 'room') setCount(4); };
  const create = () => {
    const p = newProject();
    p.name = KINDS.find((k) => k.kind === kind)!.name;
    p.surfaces = buildPreset(kind, dims);
    if (kind === 'room') p.nodes = [presetAnchor(kind, dims, p.surfaces)]; // its sizes stay editable
    if (placed) p.projectors = placed.projectors;
    store.load(p);
    overlay.value = null;
    vp.sync.whenLoaded().then(() => vp.frameAll());
  };

  return (
    <div class="overlay" role="dialog" aria-label="New from a preset">
      <div class="dialog wide">
        <h2>New from a preset</h2>
        <div class="kinds" role="radiogroup" aria-label="Shape">
          {KINDS.map((k) => (
            <button key={k.kind} role="radio" data-help="wizard.kind" aria-checked={k.kind === kind} class={`kind ${k.kind === kind ? 'on' : ''}`} onClick={() => pickKind(k.kind)}>
              <b>{k.name}</b><span class="muted small">{k.note}</span>
            </button>
          ))}
        </div>
        <div class="row-fields">
          {Object.keys(PRESET_DIMS[kind]).map((key) => { const k = key === 'angleDeg' ? 1 : lenFactor(), show = (v: number) => +(v * k).toFixed(3); return (
            <label key={key} class="f"><span>{LABEL[key] ?? key} ({key === 'angleDeg' ? '°' : lenLabel()})</span>
              <input class="field" data-help={`wizard.${key}`} type="number" step="any" data-steps={key === 'angleDeg' ? 1 : Math.round(k / 10) || 0.1} data-reset={show(PRESET_DIMS[kind][key])} min={show(0.1)} value={show(dims[key])} onChange={(e) => setDims({ ...dims, [key]: Math.max(0.1, +e.currentTarget.value / k || 0.1) })} /></label>
          ); })}
        </div>
        <label class="check"><input type="checkbox" checked={withPj} onChange={(e) => setWithPj(e.currentTarget.checked)} /> Place projectors for me</label>
        {withPj && <>
          <div class="row-fields">
            <label class="f grow"><span>Projector</span>
              <select class="field" value={modelId} onChange={(e) => { const m = findModel(e.currentTarget.value); setModelId(e.currentTarget.value); setLensId(m?.lenses[0]?.id ?? ''); }}>
                {models.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.model} · {m.lumens.toLocaleString()} lm</option>)}
              </select></label>
            <label class="f grow"><span>Lens</span>
              <select class="field" value={lensId} onChange={(e) => setLensId(e.currentTarget.value)}>
                {model?.lenses.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.throwMin === l.throwMax ? l.throwMin : `${l.throwMin}–${l.throwMax}`}:1)</option>)}
              </select></label>
          </div>
          <div class="row-fields">
            <label class="f"><span>How many</span><input class="field" type="number" min="1" max="64" data-reset={kind === 'room' ? 4 : 2} value={count} onChange={(e) => setCount(Math.max(1, Math.min(64, +e.currentTarget.value || 1)))} /></label>
            <label class="f"><span>Blend overlap (%)</span><input class="field" type="number" min="0" max="50" data-reset="15" value={overlap} onChange={(e) => setOverlap(Math.max(0, Math.min(50, +e.currentTarget.value || 0)))} /></label>
            {ringOk && <label class="f"><span>Arrangement</span>
              <select class="field" value={arr} onChange={(e) => setArrangement(e.currentTarget.value as 'row' | 'ring')}><option value="row">In a row</option><option value="ring">In a ring</option></select></label>}
          </div>
          <p class="muted small">Placement puts each projector at the distance its lens needs, at mid zoom, aimed at the surface. Fine-tune afterwards.</p>
          {/* an empty warning line keeps its place, so Create project doesn't move away when a typed size adds a warning on blur */}
          {placed?.warnings.length ? placed.warnings.map((w) => <p key={w} class="warn">{w}</p>) : <p class="warn" aria-hidden="true" style={{ visibility: 'hidden' }}>&nbsp;</p>}
        </>}
        <div class="dialog-foot">
          <button class="btn ghost" onClick={() => { overlay.value = 'start'; }}>Back</button>
          <button class="btn primary" onClick={create}>Create project</button>
        </div>
      </div>
    </div>
  );
}
