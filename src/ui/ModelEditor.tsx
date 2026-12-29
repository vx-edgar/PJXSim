// The projector editor (brand, lenses, body shape, read from a PDF); loaded when it opens.
import { useState } from 'preact/hooks';
import { overlay } from './app-parts';
import { saveCustomModel } from '../library/library';
import type { ProjectorModel, LensSpec } from '../library/types';
import { pickFiles, toast } from '../actions';
import { IconPlus } from './icons';
import { blankLens, bump, editing } from './Library';
import { BodyFields, LensShapeFields, HardwarePreview, blankBody } from './HardwareEditor';
import { pdfLines } from '../importers/pdf-text';
import { parsePanasonicText } from '../importers/panasonic-pdf';
import { applyPdf } from '../library/from-pdf';

export function ModelEditor() {
  const m = editing.value;
  const [shown, setShown] = useState(0); // the lens shown in the body preview
  const [read, setRead] = useState<string | null>(null); // what the last PDF gave
  if (!m) return null;
  const set = (patch: Partial<ProjectorModel>) => { editing.value = { ...m, ...patch }; };
  const setLens = (i: number, patch: Partial<LensSpec>) => set({ lenses: m.lenses.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const close = () => { overlay.value = null; editing.value = null; };
  const num = (v: string) => +v || 0; // number fields here take the value on Enter / leaving the field, so a half-typed "2." keeps its point
  const fresh = blankLens();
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
          <label class="f"><span>Lumens</span><input class="field" type="number" step="any" data-steps={100} data-reset={10000} value={m.lumens} onChange={(e) => set({ lumens: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels wide</span><input class="field" type="number" step="any" data-steps={10} data-reset={1920} value={m.resX} onChange={(e) => set({ resX: num(e.currentTarget.value) })} /></label>
          <label class="f"><span>Pixels high</span><input class="field" type="number" step="any" data-steps={10} data-reset={1200} value={m.resY} onChange={(e) => set({ resY: num(e.currentTarget.value) })} /></label>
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
            {lensKeys.map(([k, label]) => <label key={k} class="f narrow"><span>{label}</span><input class="field" type="number" step="any" data-steps={k.startsWith('throw') ? 0.01 : 1} data-reset={(fresh[k] as number | undefined) ?? 0} value={(l[k] as number | undefined) ?? 0} onChange={(e) => setLens(i, { [k]: num(e.currentTarget.value) })} /></label>)}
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
