// Colour key for the current analysis, with editable range and unit.
import { app } from './app';
import { RAMP_CSS } from '../analysis/shader';

export function Legend() {
  const { store } = app;
  const s = store.project.value.settings;
  const commit = (label: string, fn: (d: typeof s) => void) => store.commit(label, (d) => fn(d.settings), { merge: `legend:${label}` });
  if (s.mode === 'coverage') return (
    <div class="legend"><b>Coverage</b>
      <span class="key"><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />projector colour</span>
      <span class="key"><i class="striped" />blend</span><span class="key"><i style={{ background: '#5a1d26' }} />shadow</span></div>
  );
  if (s.mode === 'overlap') return (
    <div class="legend"><b>Overlap</b>
      <span class="key"><i style={{ background: '#3ccf6e' }} />1</span><span class="key"><i style={{ background: '#f2d43a' }} />2</span><span class="key"><i style={{ background: '#e8452c' }} />3+</span></div>
  );
  if (s.mode === 'acuity') return (
    <div class="legend"><b>Sharpness from seat</b>
      <span class="key"><i style={{ background: '#3ccf6e' }} />pixels can't be seen (&lt; 1′)</span>
      <span class="key"><i style={{ background: '#f2c033' }} />1–2′</span><span class="key"><i style={{ background: '#e8452c' }} />visible pixels</span>
      {!store.project.value.seats.length && <span class="warn-inline">Add a seat first</span>}</div>
  );
  const pix = s.mode === 'pixels', key = pix ? 'pixels' : 'brightness';
  const [lo, hi] = s.ranges[key];
  const setRange = (i: 0 | 1, v: number) => commit('Legend range', (d) => { const r = [...d.ranges[key]] as [number, number]; r[i] = v; d.ranges[key] = r; });
  return (
    <div class="legend">
      <b>{pix ? 'Pixel size' : 'Brightness (estimate)'}</b>
      <input class="field tiny" type="number" aria-label="Range low" value={lo} onChange={(e) => setRange(0, +e.currentTarget.value)} />
      <span class="ramp" style={{ background: RAMP_CSS }} />
      <input class="field tiny" type="number" aria-label="Range high" value={hi} onChange={(e) => setRange(1, +e.currentTarget.value)} />
      <div class="seg small" role="radiogroup" aria-label="Unit">
        {(pix ? (['mm', 'px/m'] as const) : (['lux', 'nits'] as const)).map((u) => {
          const on = pix ? s.pixelUnit === u : s.brightnessUnit === u;
          return <button key={u} role="radio" aria-checked={on} class={on ? 'on' : ''} onClick={() => commit('Unit', (d) => {
            if (on) return;
            if (pix) { d.pixelUnit = u as 'mm' | 'px/m'; d.ranges.pixels = u === 'mm' ? [0, 6] : [0, 1000]; }
            else { d.brightnessUnit = u as 'lux' | 'nits'; d.ranges.brightness = u === 'lux' ? [0, 1500] : [0, 500]; }
          })}>{u}</button>;
        })}
      </div>
    </div>
  );
}
