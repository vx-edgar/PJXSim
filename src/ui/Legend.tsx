// Colour key for the current analysis, with editable range and unit.
import { app, overlay } from './app-parts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { IconChevron } from './icons';
import { rampBand, bandCss, overCss } from '../analysis/shader';
import { histogramSvg } from '../analysis/histogram';
import { stepShares, type SurfaceStats } from '../analysis/stats';
import type { LitSample } from '../analysis/lit-samples';
import { BRIGHT_MAX, contrastRatio, nitsFromLux, AMBIENT_PRESETS, STRETCH_MAX, STRETCH_OK } from '../model/photometry';
import { computeStats } from './StatsPanel';
import { autoFit, coverageLook, held, mapRamp, rangeFor, shadowsOn, solo } from '../core/view-prefs';
import { lookCss } from '../analysis/looks';
import { fitRange, sharpSpan, stretchShares } from '../analysis/stats';
import { GOOD_FIRST_CSS, SHARP, SHARP_CSS } from '../model/focus';
import type { Settings } from '../model/types';


// readOnly: the scale without its controls, for a share preview; its range and its samples (`lit`) come with the file.
export function Legend({ readOnly = false, lit }: { readOnly?: boolean; lit?: LitSample[] }) {
  const { store } = app;
  const s = store.project.value.settings;
  const [live, setStats] = useState<Pick<SurfaceStats, 'lit'> | null>(null), stats = lit ? { lit } : live;
  const sharp = s.mode === 'pixels' && s.pixelUnit === 'sharp', flat = sharp || (s.mode === 'pixels' && s.pixelUnit === 'stretch'), measured = s.mode === 'pixels' || s.mode === 'brightness', ramped = measured && !flat; // flat: fixed colours, no range
  useEffect(() => { // Auto range: fit the pixel maps to the lit surfaces
    if (!stats || !ramped || readOnly || s.mode !== 'pixels') return;
    const f = fitRange(stats.lit.map((x) => ({ v: valueOf(s, 'pixels', x), area: x.area })));
    if (f && autoFit.value?.join() !== f.join()) { autoFit.value = f; app.vp?.invalidate(); } // the map takes the new range at once, not at the next move
  }, [stats, s.mode, s.pixelUnit]);
  useEffect(() => {
    if (!measured || readOnly || held.value) return;
    let live = true;
    const t = setTimeout(() => computeStats(store.project.value.surfaces.length ? undefined : []).then((r) => { if (live && r !== undefined) setStats(r?.stats ?? null); }), 350);
    return () => { live = false; clearTimeout(t); };
  }, [store.project.value, measured, solo.value, held.value]);
  const commit = (label: string, fn: (d: typeof s) => void) => store.commit(label, (d) => fn(d.settings), { merge: `legend:${label}` });
  // Folds to its title; switching to another analysis opens it again (Acuity counts as Pixels). A share preview has no fold.
  const [scale, setScale] = useState(false); // the range and steps of the Brightness card
  const group = s.mode === 'acuity' ? 'pixels' : s.mode, [open, setOpen] = useState(true);
  useLayoutEffect(() => setOpen(true), [group]);
  // The Brightness card turns low and wide where its usual shape would cover over a fifth of the 3D view (Edgar).
  const card = useRef<HTMLDivElement>(null), [low, setLow] = useState(false);
  useLayoutEffect(() => {
    const view = card.current?.parentElement; if (!view || readOnly) return;
    const look = () => { const el = card.current; if (!el || scale) return; // an open Scale row does not change the shape under the finger
      const was = el.classList.contains('low'); el.classList.remove('low');
      const part = el.offsetWidth * el.offsetHeight / (view.clientWidth * view.clientHeight); el.classList.toggle('low', was); setLow(part > 0.2); };
    look(); const ro = new ResizeObserver(look); ro.observe(view); return () => ro.disconnect();
  }, [group, open, scale, s.steps]);
  const title = { coverage: 'Coverage', overlap: 'Overlap', cameras: 'What the cameras see', acuity: store.project.value.seats.length ? 'Acuity from seat' : 'Acuity from this view',
    pixels: sharp ? 'Sharpness' : flat ? 'Pixel stretch' : s.pixelUnit === 'mm' ? 'Pixel size' : 'Pixel density', brightness: s.brightnessUnit === 'contrast' ? 'Contrast' : 'Brightness' }[s.mode];
  const unit = s.mode === 'pixels' && !flat ? s.pixelUnit : s.mode === 'brightness' && s.brightnessUnit !== 'contrast' ? s.brightnessUnit : '';
  const name = <><b>{title}</b>{unit && <span class="scale-unit">{unit}</span>}{(s.mode === 'brightness' || sharp) && <span class="muted small">estimate</span>}</>;
  const fold = !readOnly && <button class="btn ghost legend-fold" data-help="legend.fold" aria-label={open ? 'Fold legend' : 'Open legend'} aria-expanded={open}
    onClick={() => { setOpen(!open); requestAnimationFrame(() => document.querySelector<HTMLElement>('.legend-fold')?.focus()); }}>{!open && name}<IconChevron size={14} /></button>;
  if (!open) return <div class={`legend folded${ramped ? ' scale' : ''}`}>{fold}</div>;
  const look = s.mode === 'coverage' && lookCss(coverageLook.value);
  if (look) return (
    <div class="legend">{name}
      <span class="key"><i class="wide" style={{ background: look.light }} />lit, dimmer = less light</span>
      <span class="key" data-help="legend.blend"><i style={{ background: s.blend ? look.light : look.over }} />{s.blend ? 'blend (faded)' : 'blend'}</span>{shadowsOn.value && <span class="key"><i style={{ background: look.shadow }} />shadow</span>}{fold}</div>
  );
  if (s.mode === 'coverage') return (
    <div class="legend">{name}
      <span class="key"><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />projector colour, dimmer = less light</span>
      <span class="key" data-help="legend.blend">{s.blend ? <><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />blend (faded)</> : <><i class="striped" />blend</>}</span>{shadowsOn.value && <span class="key"><i class="shadowed" />shadow</span>}{fold}</div>
  );
  if (s.mode === 'overlap') return (
    <div class="legend">{name}
      <span class="key"><i style={{ background: '#3ccf6e' }} />1</span><span class="key"><i style={{ background: '#f2d43a' }} />2</span><span class="key"><i style={{ background: '#e8452c' }} />3+</span>{fold}</div>
  );
  if (s.mode === 'cameras') return (
    <div class="legend">{name}
      <span class="key"><i style={{ background: 'linear-gradient(90deg,#ff6b4a,#3fb6ff)' }} />camera colour</span>
      <span class="key"><i class="striped" />2 or more</span><span class="key"><i class="shadowed" />hidden from them</span>
      {!readOnly && !store.project.value.cameras.length && <span class="warn-inline">Add one under Add › Calibration cameras</span>}{fold}</div>
  );
  const pixelKinds = !readOnly && <PixelKinds s={s} commit={commit} />;
  if (sharp) { const r = stats && sharpSpan(stats.lit); return (
    <div class="legend scale" role="group" aria-label="Sharpness scale">
      <div class="scale-head">{name}{fold}</div>{pixelKinds}
      <span class="ramp" style={{ background: SHARP_CSS }} />
      <div class="ticks" aria-hidden="true">{[0, 25, 50, 75, 100].map((v) => <span key={v}>{v} %</span>)}</div>
      {r && <p class="small">Average <b>{(100 * r.avg).toFixed(0)} %</b>, lowest {(100 * r.min).toFixed(0)} %. {r.good.toFixed(0)} % of the lit surface is {100 * SHARP} % sharp or better.</p>}
      {stats && stats.lit.length > 0 && (r?.known ?? 0) < 99.5 && <span class="key"><i class="striped" />no lens figures from the maker</span>}
      <p class="muted small">100 % = in focus, 0 % = one-pixel detail is gone.</p></div>
  ); }
  if (flat) { const part = stats?.lit.length ? stretchShares(stats.lit) : null; return (
    <div class="legend scale" role="group" aria-label="Pixel stretch scale">
      <div class="scale-head">{name}{fold}</div>{pixelKinds}
      <span class="ramp" style={{ background: GOOD_FIRST_CSS }} />
      <div class="ticks" aria-hidden="true">{['1', '1.25', '1.5', '1.75', '2 +'].map((v) => <span key={v}>{v}</span>)}</div>
      {part && <p class="small"><b>{part[0].toFixed(0)} %</b> of the lit surface is fine ({STRETCH_OK} or less), {part[2].toFixed(0)} % is too stretched (over {STRETCH_MAX}).</p>}
      <p class="muted small">Long side ÷ short side of a pixel, 1 = square.</p></div>
  ); }
  if (s.mode === 'acuity') return (
    <div class="legend scale" role="group" aria-label="Acuity scale">
      <div class="scale-head">{name}{fold}</div>{pixelKinds}
      <span class="ramp" style={{ background: GOOD_FIRST_CSS }} />
      <div class="ticks" aria-hidden="true">{['0′', '0.5′', '1′', '1.5′', '2′ +'].map((v) => <span key={v}>{v}</span>)}</div>
      <p class="muted small">Arc-minutes per pixel. Under 1′ pixels can't be seen; from 2′ they are clearly visible.</p>
      {!readOnly && !store.project.value.seats.length && <span class="warn-inline">Add a seat to judge from a fixed viewer position</span>}</div>
  );
  const pix = s.mode === 'pixels', key = pix ? 'pixels' : 'brightness';
  const contrast = !pix && s.brightnessUnit === 'contrast', nits = !pix && s.brightnessUnit === 'nits';
  const auto = pix && s.autoRange !== false; // only the pixel maps can follow the scene
  const [lo, hi] = rangeFor(s, key);
  // typing a value takes over from Auto, starting from the range on show
  const setRange = (i: 0 | 1, v: number) => commit('Legend range', (d) => { const k = pix ? 'pixels' : contrast ? 'contrast' : 'brightness', r: [number, number] = pix ? [lo, hi] : [...d.ranges[k]]; r[i] = nits ? v * Math.PI : v; d.ranges[k] = r; if (pix) d.autoRange = false; });
  const typed = (v: number) => (pix || contrast ? v : +v.toFixed(nits ? 0 : 1)); // one unit's round number is not the other's
  const grain = 10 ** (Math.floor(Math.log10(Math.max(1e-3, Math.abs(hi - lo)))) - 1); // a drag step: 0.1 on 0 to 6 mm, 100 on 0 to 1500 lux
  const steps = pix ? 0 : s.steps ?? 8; // the pixel maps are smooth
  const label = (v: number) => contrast ? `${+v.toFixed(1)}:1` : (Math.abs(hi - lo) >= 20 ? (+v.toFixed(pix || nits ? 0 : 1)).toLocaleString() : (+v.toFixed(2)).toString());
  // per band: value range and share of the lit area (from the same samples as the stats panel)
  const value = (x: LitSample) => valueOf(s, key, x);
  const values = stats?.lit.map((x) => ({ v: value(x), area: x.area }));
  const { shares, over } = !values ? { shares: null, over: null } : stepShares(values, lo, hi, steps); // over: above the maximum, dotted in the map
  const edge = (i: number) => lo + ((hi - lo) * i) / steps;
  const bands = Array.from({ length: steps }, (_, i) => i).reverse();
  const top = Math.max(1, over ?? 0, ...(shares ?? [1])), overPct = over === null ? '' : `${over.toFixed(0)} %`;
  const range = !readOnly && <div class="scale-range">
        <label>from <input class="field tiny" type="number" step="any" data-steps={grain} data-reset="0" aria-label="Range low" value={typed(lo)} onChange={(e) => setRange(0, +e.currentTarget.value)} /></label>
        <label>to <input class="field tiny" type="number" step="any" data-steps={grain} data-reset={pix ? (s.pixelUnit === 'mm' ? 6 : 1000) : contrast ? BRIGHT_MAX.contrast : nits ? typed(nitsFromLux(BRIGHT_MAX.lux)) : BRIGHT_MAX.lux} aria-label="Range high" value={typed(hi)} onChange={(e) => setRange(1, +e.currentTarget.value)} /></label>
        {pix && <>{stats && stats.lit.length > 0 && <button class="btn small" title="Set from and to the lowest and highest values on the lit surfaces" onClick={() => {
          const vs = stats.lit.map(value), a = vs.reduce((m, x) => Math.min(m, x), Infinity), b = vs.reduce((m, x) => Math.max(m, x), 0), r = (v: number) => +v.toPrecision(3);
          commit('Fit range', (d) => { d.ranges.pixels = [r(a), r(b > a ? b : a + 1)]; d.autoRange = false; });
        }}>Fit</button>}
        <button class={`btn small${auto ? ' on' : ''}`} aria-pressed={auto} title="Follow the lit surfaces: the range updates as projectors and surfaces change" onClick={() => commit('Auto range', (d) => { d.autoRange = !auto; if (auto) d.ranges.pixels = [lo, hi]; })}>Auto</button></>}
        {!pix && <label>steps <select class="field tiny" aria-label="Colour steps" value={steps} onChange={(e) => commit('Colour steps', (d) => { d.steps = +e.currentTarget.value; })}>
          {[0, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n || 'smooth'}</option>)}</select></label>}
      </div>;
  const units = !pix && !readOnly && <div class="seg small" role="radiogroup" aria-label="Unit">
    {(['lux', 'nits', 'contrast'] as const).map((u) => {
      const on = s.brightnessUnit === u;
      return <button key={u} role="radio" aria-checked={on} class={on ? 'on' : ''} onClick={() => { if (!on) commit('Unit', (d) => { d.brightnessUnit = u; }); }}>{u}</button>;
    })}
  </div>;
  return (
    <div ref={pix ? undefined : card} class={`legend scale${pix ? '' : low ? ' card low' : ' card'}`} role="group" aria-label={pix ? 'Pixel size scale' : 'Brightness scale'}>
      <div class="scale-head">{name}{fold}</div>
      {pix ? pixelKinds : units}
      {(!steps || readOnly) && stats && stats.lit.length > 0 && <Histogram values={values!} lo={lo} hi={hi} label={steps ? label : undefined} />}
      {steps > 0 ? (
        <ol class={`bands ${mapRamp.value}`} aria-label="Colour steps, highest first: share of the lit surface in each">
          <li class="over" data-help="legend.over" style={{ '--c': bandCss(steps - 1, steps), '--share': `${(100 * (over ?? 0)) / top}%` }}><span class="range">&gt; {label(hi)}</span><i style={{ background: overCss() }} /><span class="pct">{overPct}</span></li>
          {bands.map((i) => (
            <li key={i} style={{ '--c': bandCss(i, steps), '--share': `${shares ? (100 * shares[i]) / top : 0}%` }}>
              <span class="range">{i === 0 ? `< ${label(edge(1))}` : <>{label(edge(i))}<span class="to"> – {label(edge(i + 1))}</span></>}</span>
              <span class="pct">{shares ? `${shares[i].toFixed(0)} %` : ''}</span>
            </li>
          ))}
        </ol>
      ) : <>
        <span class="ramp" style={{ background: rampBand() }} />
        <div class="ticks" aria-hidden="true">{[0, 0.25, 0.5, 0.75, 1].map((t, i) => <span key={i}>{label(lo + (hi - lo) * t)}</span>)}</div>
        <span class="key over" data-help="legend.over"><i style={{ background: overCss() }} />&gt; {label(hi)}<b>{overPct}</b></span>
      </>}
      {!pix && !readOnly && <>
        <Ambient s={s} commit={commit} />
        <button class={`scale-more${scale ? ' open' : ''}`} data-help="legend.scale" aria-expanded={scale} onClick={() => setScale(!scale)}><span class="muted">Scale</span>{label(lo)} to {label(hi)}{contrast ? '' : ` ${s.brightnessUnit}`}<IconChevron size={14} /></button>
      </>}
      {(pix || scale) && range}
      {!pix && !readOnly && <button class="legend-disclaimer muted small" data-help="legend.disclaimer" onClick={() => { overlay.value = 'disclaimer'; }}>Disclaimer</button>}
      {pix && <p class="muted small">Curve: how much of the lit surface has each value. {s.pixelUnit === 'mm' ? 'Smaller' : 'Higher'} is sharper.</p>}
    </div>
  );
}

// The five maps under Pixels. Acuity is an analysis of its own in the project, so older files and saved views keep it.
const KINDS = [['mm', 'Size'], ['px/m', 'Density'], ['stretch', 'Stretch'], ['sharp', 'Sharpness'], ['acuity', 'Acuity']] as const;
function PixelKinds({ s, commit }: { s: Settings; commit: (label: string, fn: (d: Settings) => void) => void }) {
  const now = s.mode === 'acuity' ? 'acuity' : s.pixelUnit;
  return <div class="seg small" role="radiogroup" aria-label="Pixels">
    {KINDS.map(([k, n]) => <button key={k} role="radio" data-help={`pixels.${k}`} aria-checked={now === k} class={now === k ? 'on' : ''} onClick={() => now !== k && commit('Pixels', (d) => {
      d.mode = k === 'acuity' ? 'acuity' : 'pixels';
      if (k !== 'acuity' && d.pixelUnit !== k) { d.pixelUnit = k; d.ranges.pixels = k === 'px/m' ? [0, 1000] : [0, 6]; }
    })}>{n}</button>)}
  </div>;
}

function Histogram({ values, lo, hi, label }: { values: { v: number; area: number }[]; lo: number; hi: number; label?: (v: number) => string }) {
  return <div class="histogram" data-help="legend.histogram" aria-label="Histogram: share of the lit area per value" role="img">
    <div class="hist-plot" dangerouslySetInnerHTML={{ __html: histogramSvg(values, lo, hi) }} />
    {label && <div class="ticks" aria-hidden="true">{[0, 0.5, 1].map((t) => <span key={t}>{label(lo + (hi - lo) * t)}</span>)}</div>}
  </div>;
}

// Ambient light on the surfaces: a preset from lighting standards, or a value of your own (lux).
function Ambient({ s, commit }: { s: Settings; commit: (label: string, fn: (d: Settings) => void) => void }) {
  const a = s.ambient ?? 0, preset = AMBIENT_PRESETS.find((x) => x.lux === a), set = (v: number) => commit('Ambient light', (d) => { d.ambient = v; });
  return <div class="ambient" role="group" aria-label="Ambient light" data-help="legend.ambient"><span class="muted">Ambient</span>
    <select class="field" aria-label="Ambient presets" value={preset?.id ?? ''} onChange={(e) => { const x = AMBIENT_PRESETS.find((x) => x.id === e.currentTarget.value); if (x) set(x.lux); }}>
      {!preset && <option value="">Custom</option>}
      {AMBIENT_PRESETS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
    <label class="muted"><input class="field tiny" type="number" min={0} step={1} data-reset="0" aria-label="Ambient lux" data-help="legend.ambientLux" value={a} onChange={(e) => set(Math.max(0, +e.currentTarget.value || 0))} /> lx</label>
  </div>;
}

// a lit sample in the legend's unit
export function valueOf(s: { pixelUnit: string; brightnessUnit: string; ambient?: number }, key: 'pixels' | 'brightness', x: { lux: number; gain?: number; pix: number }) {
  if (key === 'pixels') return s.pixelUnit === 'px/m' ? 1000 / x.pix : x.pix;
  if (s.brightnessUnit === 'contrast') return Math.min(contrastRatio(x.lux, s.ambient ?? 0), 1e6); // finite in a dark room
  return s.brightnessUnit === 'nits' ? nitsFromLux(x.lux, x.gain) : x.lux; // projector light only
}
