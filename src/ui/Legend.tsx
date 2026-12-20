// Colour key for the current analysis, with editable range and unit.
import { app } from './app-parts';
import { useEffect, useState } from 'preact/hooks';
import { RAMP_CSS, bandCss, rampCss } from '../analysis/shader';
import { bandShares, type SurfaceStats } from '../analysis/stats';
import { nitsFromLux, AMBIENT_PRESETS } from '../model/photometry';
import { computeStats } from './StatsPanel';
import { autoFit, rangeFor } from '../core/view-prefs';
import { fitRange } from '../analysis/stats';

export function Legend() {
  const { store } = app;
  const s = store.project.value.settings;
  const [stats, setStats] = useState<SurfaceStats | null>(null);
  const ramped = s.mode === 'pixels' || s.mode === 'brightness';
  useEffect(() => { // Auto range: fit the shown analysis to the lit surfaces
    if (!stats || !ramped) return;
    const key = s.mode === 'pixels' ? 'pixels' : 'brightness', f = fitRange(stats.lit.map((x) => ({ v: valueOf(s, key, x), area: x.area })));
    if (f && autoFit.value[key]?.join() !== f.join()) autoFit.value = { ...autoFit.value, [key]: f };
  }, [stats, s.mode, s.pixelUnit, s.brightnessUnit]);
  useEffect(() => {
    if (!ramped) return;
    let live = true;
    const t = setTimeout(() => computeStats(store.project.value.surfaces.length ? undefined : []).then((r) => { if (live) setStats(r?.stats ?? null); }), 350);
    return () => { live = false; clearTimeout(t); };
  }, [store.project.value, ramped]);
  const commit = (label: string, fn: (d: typeof s) => void) => store.commit(label, (d) => fn(d.settings), { merge: `legend:${label}` });
  if (s.mode === 'coverage') return (
    <div class="legend"><b>Coverage</b>
      <span class="key"><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />projector colour</span>
      <span class="key" data-help="legend.blend">{s.blend ? <><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />blend (faded)</> : <><i class="striped" />blend</>}</span><span class="key"><i class="shadowed" />shadow</span></div>
  );
  if (s.mode === 'overlap') return (
    <div class="legend"><b>Overlap</b>
      <span class="key"><i style={{ background: '#3ccf6e' }} />1</span><span class="key"><i style={{ background: '#f2d43a' }} />2</span><span class="key"><i style={{ background: '#e8452c' }} />3+</span></div>
  );
  if (s.mode === 'acuity') return (
    <div class="legend"><b>{store.project.value.seats.length ? 'Sharpness from seat' : 'Sharpness from this view'}</b>
      <span class="key"><i style={{ background: '#3ccf6e' }} />pixels can't be seen (&lt; 1′)</span>
      <span class="key"><i style={{ background: '#f2c033' }} />1–2′</span><span class="key"><i style={{ background: '#e8452c' }} />visible pixels</span>
      {!store.project.value.seats.length && <span class="warn-inline">Add a seat to judge from a fixed viewer position</span>}</div>
  );
  const pix = s.mode === 'pixels', key = pix ? 'pixels' : 'brightness';
  const auto = s.autoRange !== false;
  const [lo, hi] = rangeFor(s, key);
  // typing a value takes over from Auto, starting from the range on show
  const setRange = (i: 0 | 1, v: number) => commit('Legend range', (d) => { const r = [lo, hi] as [number, number]; r[i] = v; d.ranges[key] = r; d.autoRange = false; });
  const unit = pix ? s.pixelUnit : s.brightnessUnit;
  const steps = s.steps ?? 8;
  const label = (v: number) => (Math.abs(hi - lo) >= 20 ? Math.round(v).toLocaleString() : (+v.toFixed(2)).toString());
  // per band: value range and share of the lit area (from the same samples as the stats panel)
  const value = (x: { lux: number; pix: number }) => valueOf(s, key, x);
  const shares = stats && steps ? bandShares(stats.lit.map((x) => ({ v: value(x), area: x.area })), lo, hi, steps) : null;
  const edge = (i: number) => lo + ((hi - lo) * i) / steps;
  const bands = Array.from({ length: steps }, (_, i) => i).reverse();
  const top = Math.max(1, ...(shares ?? [1]));
  return (
    <div class="legend scale" role="group" aria-label={pix ? 'Pixel size scale' : 'Brightness scale'}>
      {stats && stats.lit.length > 0 && <Histogram values={stats.lit.map((x) => ({ v: value(x), area: x.area }))} lo={lo} hi={hi} label={label} />}
      <div class="scale-head">
        <b>{pix ? (s.pixelUnit === 'mm' ? 'Pixel size' : 'Pixel density') : 'Brightness'}</b>
        <span class="scale-unit">{unit}</span>
        {!pix && <span class="muted small">estimate</span>}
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
      {steps > 0 ? (
        <ol class="bands" aria-label="Colour steps, highest first">
          {bands.map((i) => (
            <li key={i}>
              <i class="sw" style={{ background: bandCss(i, steps) }} />
              <span class="range">{i === steps - 1 ? `≥ ${label(edge(i))}` : i === 0 ? `< ${label(edge(1))}` : `${label(edge(i))} – ${label(edge(i + 1))}`}</span>
              <span class="bar"><span style={{ width: `${shares ? (100 * shares[i]) / top : 0}%`, background: bandCss(i, steps) }} /></span>
              <span class="pct">{shares ? `${shares[i].toFixed(0)} %` : ''}</span>
            </li>
          ))}
        </ol>
      ) : <>
        <span class="ramp" style={{ background: RAMP_CSS }} />
        <div class="ticks" aria-hidden="true">{[0, 0.25, 0.5, 0.75, 1].map((t, i) => <span key={i}>{label(lo + (hi - lo) * t)}</span>)}</div>
      </>}
      <div class="scale-range">
        <label>from <input class="field tiny" type="number" aria-label="Range low" value={lo} onChange={(e) => setRange(0, +e.currentTarget.value)} /></label>
        <label>to <input class="field tiny" type="number" aria-label="Range high" value={hi} onChange={(e) => setRange(1, +e.currentTarget.value)} /></label>
        {stats && stats.lit.length > 0 && <button class="btn small" title="Set from and to the lowest and highest values on the lit surfaces" onClick={() => {
          const vs = stats.lit.map(value), a = vs.reduce((m, x) => Math.min(m, x), Infinity), b = vs.reduce((m, x) => Math.max(m, x), 0), r = (v: number) => +v.toPrecision(3);
          commit('Fit range', (d) => { d.ranges[key] = [r(a), r(b > a ? b : a + 1)]; d.autoRange = false; });
        }}>Fit</button>}
        <button class={`btn small${auto ? ' on' : ''}`} aria-pressed={auto} title="Follow the lit surfaces: the range updates as projectors and surfaces change" onClick={() => commit('Auto range', (d) => { d.autoRange = !auto; if (auto) d.ranges[key] = [lo, hi]; })}>Auto</button>
        <label>steps <select class="field tiny" aria-label="Colour steps" value={steps} onChange={(e) => commit('Colour steps', (d) => { d.steps = +e.currentTarget.value; })}>
          {[0, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n || 'smooth'}</option>)}</select></label>
      </div>
      {!pix && <Ambient s={s} commit={commit} />}
      {shares && <p class="muted small">Bars: share of the lit surface in each step{pix ? (s.pixelUnit === 'mm' ? '. Smaller is sharper.' : '. Higher is sharper.') : '.'}</p>}
    </div>
  );
}

// Share of the lit area per value, as a smooth curve over the legend range, so peaks and dips show (Edgar).
// Values outside the range pile into the end bins, like the steps.
const BINS = 60;
export function histogramCurve(values: { v: number; area: number }[], lo: number, hi: number): number[] {
  const raw = bandShares(values, lo, hi, BINS), k = [1, 2, 3, 2, 1];
  const sm = raw.map((_, i) => k.reduce((a, w, j) => a + w * (raw[Math.min(BINS - 1, Math.max(0, i + j - 2))]), 0) / 9);
  const top = Math.max(...sm);
  return top > 0 ? sm.map((x) => x / top) : sm;
}
function Histogram({ values, lo, hi, label }: { values: { v: number; area: number }[]; lo: number; hi: number; label: (v: number) => string }) {
  const h = histogramCurve(values, lo, hi), W = 200, H = 46;
  const pts = h.map((y, i) => `${((i + 0.5) / BINS * W).toFixed(1)},${(H - y * (H - 2)).toFixed(1)}`);
  const stops = [0, 0.25, 0.5, 0.75, 1];
  return <div class="histogram" data-help="legend.histogram" aria-label="Histogram: share of the lit area per value" role="img">
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs><linearGradient id="hist-ramp">{stops.map((t) => <stop key={t} offset={t} stop-color={rampCss(t)} />)}</linearGradient></defs>
      <path d={`M0,${H} L${pts.join(' L')} L${W},${H} Z`} fill="url(#hist-ramp)" fill-opacity="0.85" />
      <path d={`M${pts.join(' L')}`} fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="1" vector-effect="non-scaling-stroke" />
    </svg>
    <div class="ticks" aria-hidden="true">{[0, 0.5, 1].map((t) => <span key={t}>{label(lo + (hi - lo) * t)}</span>)}</div>
  </div>;
}

// Ambient light on the surfaces: presets from lighting standards, or a value of your own (lux).
function Ambient({ s, commit }: { s: { ambient?: number }; commit: (label: string, fn: (d: { ambient?: number }) => void) => void }) {
  const a = s.ambient ?? 0, preset = AMBIENT_PRESETS.find((x) => x.lux === a);
  return <div class="ambient" role="group" aria-label="Ambient light" data-help="legend.ambient">
    <div class="scale-head"><b>Ambient light</b><label class="ambient-lux">
      <input class="field tiny" type="number" min={0} step={1} aria-label="Ambient lux" data-help="legend.ambientLux" value={a}
        onChange={(e) => { const v = Math.max(0, +e.currentTarget.value || 0); commit('Ambient light', (d) => { d.ambient = v; }); }} /> lx</label>
      {!preset && a > 0 && <span class="muted small">custom</span>}</div>
    <div class="seg small wrap" role="radiogroup" aria-label="Ambient presets">
      {AMBIENT_PRESETS.map((x) => <button key={x.id} role="radio" aria-checked={preset?.id === x.id} class={preset?.id === x.id ? 'on' : ''} title={`${x.lux} lx`}
        onClick={() => commit('Ambient light', (d) => { d.ambient = x.lux; })}>{x.name}</button>)}
    </div>
    {a > 0 && <p class="muted small">Brightness includes {a} lx of ambient light. Contrast = (projector + ambient) ÷ ambient; hover the surface to read it.</p>}
  </div>;
}

// a lit sample in the legend's unit
export function valueOf(s: { pixelUnit: string; brightnessUnit: string; ambient?: number }, key: 'pixels' | 'brightness', x: { lux: number; pix: number }) {
  const lux = x.lux + (s.ambient ?? 0); // brightness includes the ambient light, as a meter on site would read it
  return key === 'pixels' ? (s.pixelUnit === 'px/m' ? 1000 / x.pix : x.pix) : s.brightnessUnit === 'nits' ? nitsFromLux(lux) : lux;
}
