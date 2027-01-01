// The throw calculator, opened from the Dashboard: one projector with a drawing to scale and, under it on the same scale, where each of its lenses can stand; or any projector, listing all that can do the job.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import './throw-calc.css';
import { Num, Sub } from './fields';
import { IconSearch } from './icons';
import { toast } from '../core/platform';
import { uiScale } from '../core/view-prefs';
import { allModels, brands, findModel, loadCustomModels, loadLibrary, searchModels } from '../library/library';
import { bestLens, bodyOf, findProjectors, fitLens, fitLenses, gapsOf, heightsOf, luxOf, moveInto, resize, shapeFor, sidesOf, sizeOf, within, withLens, type LensFitting, type Plan } from '../library/throw';
import type { ProjectorModel } from '../library/types';
import { fmtDiag, fmtLen, lengthUnit } from '../core/length';
import { outputsOf, shapeName, shapesOf } from '../model/output';
import { shiftOutline } from '../model/shift';
import { contrastRatio, nitsFromLux } from '../model/photometry';

const START: Plan = { modelId: '', lensId: '', aspect: 1.6, width: 6, bottom: 1.2, distance: 11, lensHeight: 4.6, side: 0, ceiling: false, ambient: 20, gain: 1 };
// Kept while the app is open, so a look at the stage loses nothing.
const plan = signal(START), any = signal(false), free = signal(false), least = signal(500), without = signal<string[]>([]);
// A chosen lens holds the projector where it can throw the image from; Free lets it go anywhere and changes the lens instead; with any projector there is no lens yet.
const put = (p: Plan) => { const m = findModel(p.modelId); plan.value = !m || any.value ? p : free.value ? withLens(m, p) : within(m, p); };
const set = (x: Partial<Plan>) => put({ ...plan.value, ...x });
const INCH = 0.0254, GENERAL = [1.6, 16 / 9, 4 / 3];
const ANY = { lenses: [{}] } as ProjectorModel; // drawn as a plain box until one is chosen
const count = (n: number) => n.toLocaleString('en').replace(/,/g, ' '), inch = (m: number) => `${(m / INCH).toFixed(0)}"`;
const span = (a: number, b: number) => (a === b ? a.toFixed(0) : a === -b ? `±${b.toFixed(0)}` : `${a.toFixed(0)} to ${b.toFixed(0)}`);
const shifts = ({ limits: l }: LensFitting) => (l.shiftVMin === l.shiftVMax && l.shiftHMin === l.shiftHMax ? 'no shift' : `${span(l.shiftVMin, l.shiftVMax)}, ${span(l.shiftHMin, l.shiftHMax)} %`);
const aside = (m: number, less: string, more: string) => (Math.abs(m) < 0.005 ? 'centre' : `${fmtLen(Math.abs(m))} ${m < 0 ? less : more}`);
const range = (f: LensFitting) => (f.limits.throwMin === f.limits.throwMax ? `${f.limits.throwMin}` : `${f.limits.throwMin} to ${f.limits.throwMax}`);
const say = (f: LensFitting) => (f.size ? `Image too ${f.size}, ${f.size === 'big' ? `max ${inch(f.sizes![1])}` : `min ${inch(f.sizes![0])}`}`
  : f.move ? `Move ${fmtLen(Math.abs(f.move))} ${f.move > 0 ? 'back' : 'closer'}` : f.ok ? 'Fits' : Math.abs(f.shift - f.shiftTo) >= 0.5 ? `Shift V ${f.shift.toFixed(0)}, limit ${f.shiftTo.toFixed(0)} %` : `Shift H ${f.shiftH.toFixed(0)}, limit ${f.shiftHTo.toFixed(0)} %`);
// A projector with the lens that suits what is set now.
const pick = (m: ProjectorModel) => { const s = shapeFor(m, plan.value.aspect), p = { ...plan.value, modelId: m.id, aspect: s.resX / s.resY }; any.value = false; put({ ...p, lensId: bestLens(fitLenses(m, p)).lens.id }); };

export function ThrowCalc({ back, open }: { back: () => void; open: (p: Plan) => void }) {
  const [ready, setReady] = useState(allModels().length > 0);
  useEffect(() => { if (!ready) void Promise.all([loadLibrary(), loadCustomModels().catch(() => {})]).then(() => setReady(true)); }, []); // the desktop's Dashboard window starts without the library
  useEffect(() => { if (ready && !findModel(plan.value.modelId)) pick(allModels().find((m) => m.model === 'PT-RZ14K') ?? allModels()[0]); }, [ready]);
  const p = plan.value, m = findModel(p.modelId);
  return <div class="throwcalc" role="dialog" aria-label="Throw calculator">
    <header>
      <button class="btn ghost" data-help="throw.back" onClick={back}>‹ Dashboard</button><h2>Throw calculator</h2><div class="spacer" />
      {m && !any.value && <><button class="btn" data-help="throw.copy" onClick={() => copy(m, p)}>Copy result</button><button class="btn primary" data-help="throw.open" onClick={() => open(p)}>Open in 3D</button></>}
    </header>
    {m && <div class="throw-cols"><Inputs m={m} p={p} /><main class="throw-main">{any.value ? <Finder p={p} /> : <One m={m} p={p} />}</main></div>}
  </div>;
}

function copy(m: ProjectorModel, p: Plan) {
  const f = fitLens(m, m.lenses.find((l) => l.id === p.lensId)!, p), i = sizeOf(m, p), lux = luxOf(m, p), s = shapeFor(m, p.aspect);
  const text = [`${m.brand} ${m.model}, ${f.name}: ${say(f)}`, `Image ${fmtLen(i.width)} × ${fmtLen(i.height)} (${fmtDiag(i.width, i.height)}, ${shapeName(s)})${f.sizes ? `, lens takes ${inch(f.sizes[0])} to ${inch(f.sizes[1])}` : ''}`,
    `Distance, lens front to screen ${fmtLen(p.distance)} (this lens ${fmtLen(f.near)} to ${fmtLen(f.far)})`, `Lens height ${fmtLen(p.lensHeight)}, ${p.ceiling ? 'ceiling' : 'floor'}, lens shift ${f.shift.toFixed(0)} % V, ${f.shiftH.toFixed(0)} % H`,
    `Brightness ${lux.toFixed(0)} lux (estimate)`].join('\n');
  navigator.clipboard.writeText(text).then(() => toast('Result copied', 2000), () => toast('The browser did not allow copying'));
}

function Inputs({ m, p }: { m: ProjectorModel; p: Plan }) {
  const size = sizeOf(any.value ? undefined : m, p), a = size.width / size.height, width = (w: number) => set({ width: Math.max(0.1, w) });
  const lens = any.value || free.value ? null : fitLens(m, m.lenses.find((l) => l.id === p.lensId) ?? m.lenses[0], p), heights = lens ? heightsOf(lens, p, size.height) : [0], sides = lens ? sidesOf(lens, p, size.width) : []; // the fields stop where the chosen lens does
  const shapes = any.value ? GENERAL : shapesOf(outputsOf(m)[0]).map((s) => s.resX / s.resY);
  return <div class="throw-in">
    <div class="seg" role="radiogroup" aria-label="Which projector">{([[false, 'One projector', 'throw.one'], [true, 'Any projector', 'throw.any']] as const).map(([k, n, help]) =>
      <button key={n} role="radio" data-help={help} aria-checked={any.value === k} class={any.value === k ? 'on' : ''} onClick={() => { any.value = k; put(plan.value); }}>{n}</button>)}</div>
    {!any.value && <><Picker m={m} /><button class={`btn throw-free${free.value ? ' on' : ''}`} data-help="throw.free" aria-pressed={free.value} onClick={() => { free.value = !free.value; put(plan.value); }}>{free.value ? 'Free: the lens follows the projector' : 'Free'}</button></>}
    <Sub title="Image">
      <div class="seg" role="radiogroup" aria-label="Aspect ratio">{shapes.map((s) => { const on = Math.abs(s / a - 1) < 0.01; return <button key={s} role="radio" data-help="throw.aspect" aria-checked={on} class={on ? 'on' : ''} onClick={() => set({ aspect: s })}>{shapeName({ resX: s, resY: 1 })}</button>; })}</div>
      <div class="two"><Num label="Width" unit="m" min={0.1} value={size.width} reset={START.width} onCommit={width} /><Num label="Height" unit="m" min={0.1} value={size.height} onCommit={(h) => width(h * a)} /></div>
      <div class="two"><Num label="Diagonal" unit="in" min={4} digits={0} value={Math.hypot(size.width, size.height) / INCH} onCommit={(d) => width((d * INCH * a) / Math.hypot(a, 1))} /><Num label="Bottom edge" unit="m" min={0} value={p.bottom} reset={START.bottom} onCommit={(bottom) => set({ bottom })} /></div>
    </Sub>
    <Sub title="Place">
      <div class="seg" role="radiogroup" aria-label="Mounting">{([[false, 'Floor', 'throw.floor'], [true, 'Ceiling', 'throw.ceiling']] as const).map(([k, n, help]) => <button key={n} role="radio" data-help={help} aria-checked={p.ceiling === k} class={p.ceiling === k ? 'on' : ''} onClick={() => set({ ceiling: k })}>{n}</button>)}</div>
      <div class="two"><Num label="Distance" unit="m" min={lens?.near ?? 0.01} max={lens?.far} value={p.distance} reset={START.distance} onCommit={(distance) => set({ distance })} /><Num label="Lens height" unit="m" min={Math.max(0, heights[0])} max={heights[1]} value={p.lensHeight} reset={START.lensHeight} onCommit={(lensHeight) => set({ lensHeight })} /></div>
      <div class="two"><Num label="Sideways" unit="m" min={sides[0]} max={sides[1]} value={p.side} reset={0} onCommit={(side) => set({ side })} /></div>
    </Sub>
    <Sub title="Light">
      <div class="two">{any.value && <Num label="At least" unit="lux" step={50} min={0} digits={0} value={least.value} reset={500} onCommit={(v) => { least.value = v; }} />}
        <Num label="Ambient" unit="lux" step={5} min={0} digits={0} value={p.ambient} reset={START.ambient} onCommit={(ambient) => set({ ambient })} />
        {!any.value && <Num label="Screen gain" step={0.1} min={0.1} value={p.gain} reset={1} onCommit={(gain) => set({ gain })} />}</div>
    </Sub>
    {any.value && <Sub title="Brands">{brands().map((b) => <label key={b} class="check" data-help="throw.brand"><input type="checkbox" checked={!without.value.includes(b)} onChange={(e) => { without.value = e.currentTarget.checked ? without.value.filter((x) => x !== b) : [...without.value, b]; }} />{b}</label>)}</Sub>}
  </div>;
}

function Picker({ m }: { m: ProjectorModel }) {
  const [q, setQ] = useState<string | null>(null), found = q === null ? [] : searchModels(q); // null = the list is shut
  const shut = (e: { currentTarget: HTMLElement; relatedTarget: EventTarget | null }) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setQ(null); };
  return <div class="throw-pick" onFocusOut={shut} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setQ(null); } if (e.key === 'Enter' && q && found[0] && e.target instanceof HTMLInputElement) { pick(found[0]); setQ(null); } }}>
    <label class="home-search"><IconSearch size={14} /><input type="search" data-help="throw.search" aria-label="Search projectors" placeholder={`Search ${allModels().length} projectors`} value={q ?? ''} onFocus={() => setQ(q ?? '')} onInput={(e) => setQ(e.currentTarget.value)} /></label>
    {q !== null && <div class="throw-found" tabIndex={-1}>{found.map((x) => <button key={x.id} data-help="throw.pick" class={x.id === m.id ? 'on' : ''} onClick={() => { pick(x); setQ(null); }}><b>{x.model}</b><span class="muted">{x.brand}</span><span class="muted">{count(x.lumens)} lm</span></button>)}
      {!found.length && <p class="muted">No projector matches “{q}”.</p>}</div>}
    <div class="throw-model"><b>{m.model}</b> <span class="muted">{m.brand}</span><div class="muted">{count(m.lumens)} lumens, {m.resX} × {m.resY}</div></div>
  </div>;
}

function One({ m, p }: { m: ProjectorModel; p: Plan }) {
  const fits = fitLenses(m, p), f = fits.find((x) => x.lens.id === p.lensId) ?? bestLens(fits), i = sizeOf(m, p), lux = luxOf(m, p), other = fits.find((x) => x.ok), heights = heightsOf(f, p, i.height), body = bodyOf(m, f.lens, p.ceiling);
  const g = useGeometry(p, i.height, heights[1], i.width * Math.max(1, f.limits.shiftHMax / 50, -f.limits.shiftHMin / 50)), at = (d: number) => g.x0 + d * g.k, colour = f.ok ? 'var(--on)' : 'var(--warn)';
  const facts: [string, string, string, unknown?][] = [
    ['Distance', fmtLen(p.distance), `${f.name}: ${f.near === f.far ? fmtLen(f.near) : `${fmtLen(f.near).replace(/ .*/, '')} to ${fmtLen(f.far)}`}`, f.move],
    ['Image', fmtDiag(i.width, i.height), f.sizes ? `lens takes ${inch(f.sizes[0])} to ${inch(f.sizes[1])}` : 'lens sizes not given by the maker', f.size],
    ['Throw ratio', `${((p.distance + (f.lens.fit?.nodal ?? 0)) / p.width).toFixed(2)}:1`, `lens ${range(f)}`, f.move],
    ['Lens shift', `${f.shift.toFixed(0)} % V, ${f.shiftH.toFixed(0)} % H`, `lens ${shifts(f)}`],
    ['Brightness, estimate', `${count(Math.round(lux))} lux`, `${count(Math.round(nitsFromLux(lux, p.gain)))} nits${p.ambient > 0 ? `, contrast ${contrastRatio(lux, p.ambient).toFixed(0)}:1` : ''}`],
    ['Pixel size', `${((i.width / shapeFor(m, p.aspect).resX) * 1000).toFixed(1)} mm`, shapeName(shapeFor(m, p.aspect))],
  ];
  const warn = f.size ? { title: `Image too ${f.size} for this lens`, text: `${f.name} goes ${f.size === 'big' ? `up to ${inch(f.sizes![1])}` : `down to ${inch(f.sizes![0])}`} on this projector. Yours is ${fmtDiag(i.width, i.height)}.`, fix: f.size === 'big' ? `Use the largest image, ${inch(f.sizes![1])}` : `Use the smallest image, ${inch(f.sizes![0])}`, run: () => put(resize(m, f, p)) }
    : !f.ok ? { title: 'No lens fits here', text: `The nearest is ${f.name}. ${say(f)}.`, fix: `Put it where ${f.name} fits`, run: () => put(within(m, p)) }
    : null;
  const feet = lengthUnit.value === 'in', each = g.k * (feet ? 12 * INCH : 1); // the scale is in metres or feet
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => s * each > 46 * uiScale.value) ?? 500, ticks = g.k ? Array.from({ length: Math.floor((g.w - 16 * uiScale.value) / each / steps + 1e-6) + 1 }, (_, n) => +(n * steps).toFixed(1)) : [];
  return <>
    {warn && <div class="throw-warn" role="alert"><b>{warn.title}</b><span>{warn.text}</span><button class="btn" data-help="throw.fix" onClick={warn.run}>{warn.fix}</button>
      {other && <button class="btn" data-help="throw.other" onClick={() => { free.value = false; set({ lensId: other.lens.id }); }}>Use {other.name}</button>}</div>}
    <div class="throw-facts">{facts.map(([name, value, note, bad]) => <div key={name} class={bad ? 'bad' : ''}><span>{name}</span><b>{value}</b><i>{note}</i></div>)}</div>
    <div class="throw-views"><Drawing g={g} p={p} height={i.height} behind={f.lens.fit?.nodal ?? 0} colour={colour} name={m.model} body={body} heights={heights} reach={[f.near, f.far]} />
      <Front g={g} p={p} body={body} f={f} fits={fits} width={i.width} height={i.height} /></div>
    <div class="throw-lenses" role="radiogroup" aria-label="Lens">
      <div class="throw-row head"><b>Lens</b><span class="track" ref={g.track}>{ticks.map((t) => <i key={t} style={{ left: `${t * each}px` }}>{t} {feet ? 'ft' : 'm'}</i>)}</span><span class="takes">Shift V, H</span><span class="takes">Takes</span><span>At {fmtLen(p.distance)}</span></div>
      <div class="throw-at" style={{ left: `${at(p.distance)}px`, background: colour }} />
      {fits.map((x) => <button key={x.lens.id} role="radio" aria-checked={x === f} data-help="throw.lens" aria-label={`${x.name}, ${say(x)}`} class={`throw-row${x === f ? ' on' : ''}${x.ok ? ' ok' : ''}${x.size ? ' size' : ''}`}
        onClick={() => { free.value = false; set({ lensId: x.lens.id }); }}>
        <span class="lens-name">{x.name}</span><span class="track"><s style={{ left: `${x.near * g.k}px`, width: `${(x.far - x.near) * g.k}px` }} /></span><span class="takes">{shifts(x)}</span><span class="takes">{x.sizes ? `${inch(x.sizes[0])} to ${inch(x.sizes[1])}` : 'not given'}</span><span>{say(x)}</span></button>)}
    </div>
  </>;
}

function Finder({ p }: { p: Plan }) {
  const size = sizeOf(undefined, p), g = useGeometry(p, size.height), off = without.value, found = useMemo(() => findProjectors(allModels().filter((m) => !off.includes(m.brand)), p, least.value), [p, off, least.value]);
  const most = Math.max(...found.map((r) => r.lux));
  return <>
    <Drawing g={g} p={p} height={size.height} behind={0} colour="var(--on)" name="Any projector" body={bodyOf(ANY, ANY.lenses[0], p.ceiling)} />
    <h3>{found.length ? `${found.length} ${found.length === 1 ? 'projector' : 'projectors'} can do it, dimmest first` : 'No projector can do this'}</h3>
    {!found.length && <p class="muted">Ask for less light, make the image smaller, or move the projector.</p>}
    {found.length > 0 && <div class="throw-list"><div class="throw-hit head"><span>Projector</span><span>Lumens</span><span class="px">Pixels</span><span>Lenses that fit</span><span>Brightness, estimate</span></div>
      {found.map(({ model, lux, lenses }) => <button key={model.id} class="throw-hit" data-help="throw.hit" onClick={() => pick(model)}><span><b>{model.model}</b> <span class="muted">{model.brand}</span></span><span>{count(model.lumens)}</span><span class="px">{model.resX} × {model.resY}</span>
        <span class="lens-name">{lenses.map((f) => f.name).join(', ')}</span><span class="lux"><i><s style={{ width: `${(100 * lux) / most}%` }} /></i>{count(Math.round(lux))} lux</span></button>)}</div>}
  </>;
}

// Where the drawing and the lens bars lie: both use the same left edge (x0) and the same pixels per metre (k); the front view too, when it stands beside the drawing. During a drag the scale stands still, so the projector stays under the finger.
// high: the highest place of the lens; span: the widest thing in the front view.
function useGeometry(p: Plan, height: number, high = p.lensHeight, span = 0) {
  const svg = useRef<SVGSVGElement>(null), front = useRef<SVGSVGElement>(null), track = useRef<HTMLSpanElement>(null), [box, setBox] = useState({ x0: 0, w: 0, W: 0, H: 0, fw: 0, fh: 0, beside: false }), [still, hold] = useState(0);
  useLayoutEffect(() => {
    const see = new ResizeObserver(() => { const s = svg.current!.getBoundingClientRect(), t = track.current?.getBoundingClientRect(), f = front.current?.getBoundingClientRect(), x0 = t ? t.left - s.left : 80 * uiScale.value;
      setBox({ x0, w: t ? t.width : s.width - x0 - 200 * uiScale.value, W: s.width, H: s.height, fw: f?.width ?? 0, fh: f?.height ?? 0, beside: !!f && f.left >= s.right - 1 }); });
    for (const el of [svg, front, track]) if (el.current) see.observe(el.current);
    return () => see.disconnect();
  }, []);
  const u = uiScale.value, scale = (H: number) => Math.min((H - 34 * u) / (p.bottom + height), (H - 62 * u) / Math.max(0.1, p.lensHeight, high)), wide = (box.fw - 16 * u) / span;
  const k = still || Math.max(0, Math.min(box.w / (p.distance * 1.6), scale(box.H), box.beside ? wide : Infinity));
  return { ...box, svg, front, track, hold, u, moving: still > 0, floor: box.H - 24 * u, k, fk: box.beside ? k : Math.max(0, Math.min(scale(box.fh), wide)) };
}
type Geometry = ReturnType<typeof useGeometry>;

// Drags something in a drawing of k pixels per metre; what it changes follows at once.
const drag = (g: Geometry, k: number, move: (dx: number, dy: number) => Partial<Plan>) => (e: PointerEvent) => {
  if (e.button !== 0) return;
  const el = e.currentTarget as SVGElement, step = lengthUnit.value === 'in' ? INCH : 0.01, round = (v: number) => Math.round(v / step) * step; // whole centimetres or inches
  el.setPointerCapture(e.pointerId); e.preventDefault(); g.hold(g.k);
  const go = (m: PointerEvent) => { const q = move((m.clientX - e.clientX) / k, (e.clientY - m.clientY) / k); set(Object.fromEntries(Object.entries(q).map(([n, v]) => [n, Math.max(n === 'side' ? -Infinity : n === 'width' || n === 'distance' ? 0.1 : 0, round(v as number))]))); };
  const up = () => { g.hold(0); el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  el.addEventListener('pointermove', go); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
};
// A measurement: a line with an end mark at both ends. It lights up while something is dragged.
const Dim = ({ g, a, b, text, at, anchor = 'start' }: { g: Geometry; a: [number, number]; b: [number, number]; text: string; at: [number, number]; anchor?: 'start' | 'middle' | 'end' }) => {
  const t = 4 * g.u, [dx, dy] = a[0] === b[0] ? [t, 0] : [0, t];
  return <g class={`throw-dim${g.moving ? ' on' : ''}`}><path d={`M${a}L${b}${[a, b].map(([x, y]) => `M${x - dx} ${y - dy}L${x + dx} ${y + dy}`).join('')}`} /><text x={at[0]} y={at[1]} text-anchor={anchor} dominant-baseline="middle">{text}</text></g>;
};

// The projector from the side (axis 2: away from the screen) or from behind (axis 0), around the front of its lens. True to scale, but never smaller than can be seen and held.
type Body = ReturnType<typeof bodyOf>;
function shapeOn(g: Geometry, body: Body, axis: 0 | 2, k: number) {
  const s = Math.max(k, (26 * g.u) / body.size), all = [body.case, ...body.feet].flat().concat(body.lens).map((v) => [v[axis] * s, -v[1] * s]), xs = all.map((v) => v[0]), ys = all.map((v) => v[1]);
  return { s, axis, body, left: Math.min(...xs, -8 * g.u), right: Math.max(...xs, 8 * g.u), top: Math.min(...ys, -8 * g.u), bottom: Math.max(...ys, 8 * g.u) };
}
function Box({ g, y, shape: { s, axis, body, left, right, top, bottom }, ceiling }: { g: Geometry; y: number; shape: ReturnType<typeof shapeOn>; ceiling: boolean }) {
  const pad = 14 * g.u, rect = ([a, b]: [number[], number[]], r: number, fill: string) => <rect x={a[axis] * s} y={-b[1] * s} width={(b[axis] - a[axis]) * s} height={(b[1] - a[1]) * s} rx={r * g.u} fill={fill} stroke="#9a9da1" />;
  return <><rect x={left - pad} y={top - pad} width={right - left + 2 * pad} height={bottom - top + 2 * pad} fill="transparent" />
    {ceiling && <path d={`M${((body.case[0][axis] + body.case[1][axis]) / 2) * s} ${top}V${-y}`} stroke="#8f8f8f" />}
    {body.feet.map((f) => rect(f, 0, '#85898e'))}{rect(body.case, 3, '#5a5d61')}
    <path d={`M${body.lens.map((v) => `${v[axis] * s} ${-v[1] * s}`).join('L')}`} fill="none" stroke="#a3a7ac" stroke-width={Math.max(0.11 * s, 6 * g.u)} stroke-linejoin="round" /><circle r={3.5 * g.u} fill="#f2f2f2" /></>;
}

// At the lowest or highest, left or right place of a range; a lens without shift has none.
const atEnd = ([a, b]: [number, number], v: number) => b - a > 1e-6 && Math.min(Math.abs(v - a), Math.abs(v - b)) < 0.01;

// Seen from the side, true to scale. Everything here can also be typed on the left.
function Drawing({ g, p, height, behind, colour, name, body, heights, reach }: { g: Geometry; p: Plan; height: number; behind: number; colour: string; name: string; body: Body; heights?: [number, number]; reach?: [number, number] }) {
  const { x0, k, u, floor } = g, X = (m: number) => x0 + m * k, Y = (m: number) => floor - m * k, top = p.bottom + height, x = X(p.distance), y = Y(p.lensHeight), left = X(0) - 12 * u, shape = shapeOn(g, body, 2, k), side = x + shape.right + 12 * u, gaps = heights && gapsOf(p, height, body), gapY = gaps ? y - ((body.case[0][1] + body.case[1][1]) / 2) * shape.s : 0;
  return <svg class="throw-draw" ref={g.svg} role="img" aria-label="Side view: screen and projector">{k > 0 && <>
    <line x1={0} x2={g.W} y1={floor} y2={floor} stroke="#4a4a4a" />
    <path d={`M${X(0)} ${Y(top)}L${X(p.distance + behind)} ${y}L${X(0)} ${Y(p.bottom)}`} fill={colour} fill-opacity={0.15} stroke={colour} stroke-width={1.2 * u} />
    <Dim g={g} a={[left, Y(top)]} b={[left, Y(p.bottom)]} text={fmtLen(height)} at={[left - 8 * u, Y(p.bottom + height / 2)]} anchor="end" />
    {p.bottom * k > 14 * u && <Dim g={g} a={[left, Y(p.bottom)]} b={[left, floor]} text={fmtLen(p.bottom)} at={[left - 8 * u, Y(p.bottom / 2)]} anchor="end" />}
    {heights && <><line x1={x} x2={x} y1={floor} y2={g.H} stroke={colour} stroke-dasharray="3 4" />
      <path class={`throw-reach${atEnd(heights, p.lensHeight) ? ' edge' : ''}`} d={`M${x} ${Y(heights[1])}V${Y(Math.max(0, heights[0]))}${heights.map((h) => `M${x - 7 * u} ${Y(Math.max(0, h))}h${14 * u}`).join('')}`} /></>}
    {reach && <path class={`throw-reach${atEnd(reach, p.distance) ? ' edge' : ''}`} d={`M${X(reach[0])} ${floor}H${X(reach[1])}${reach.map((d) => `M${X(d)} ${floor - 5 * u}v${10 * u}`).join('')}`} />}
    <Dim g={g} a={[X(0), floor + 12 * u]} b={[x, floor + 12 * u]} text={fmtLen(p.distance)} at={[X(p.distance / 2), floor + 12 * u]} anchor="middle" />
    <Dim g={g} a={[side, y]} b={[side, floor]} text={fmtLen(p.lensHeight)} at={[side + 8 * u, Math.max(y + 10 * u, (y + floor) / 2)]} />
    {gaps && <Dim g={g} a={[X(0), gapY]} b={[x + body.case[0][2] * shape.s, gapY]} text={fmtLen(gaps.near)} at={[(X(0) + x + body.case[0][2] * shape.s) / 2, gapY + (p.ceiling ? -9 : 10) * u]} anchor="middle" />}
    {gaps?.edge && <Dim g={g} a={[X(0) + 10 * u, Y(gaps.edge[0])]} b={[X(0) + 10 * u, Y(gaps.edge[1])]} text={fmtLen(gaps.edge[1] - gaps.edge[0])} at={[X(0) + 17 * u, gaps.edge[1] === p.bottom ? Y(gaps.edge[0]) - 7 * u : Y(gaps.edge[1]) + 7 * u]} />}
    <g class="grab-it" data-help="throw.screen" onPointerDown={drag(g, k, (_, dy) => ({ bottom: p.bottom + dy }))}><line x1={X(0)} x2={X(0)} y1={Y(top)} y2={Y(p.bottom)} stroke="transparent" stroke-width={24 * u} /><line x1={X(0)} x2={X(0)} y1={Y(top)} y2={Y(p.bottom)} stroke="#f2f2f2" stroke-width={4 * u} /></g>
    <g class="grab-it" data-help="throw.size" onPointerDown={drag(g, k, (_, dy) => ({ width: (p.width * Math.max(0.05, height + dy)) / height }))}><circle cx={X(0)} cy={Y(top)} r={16 * u} fill="transparent" /><circle cx={X(0)} cy={Y(top)} r={6 * u} fill="#161616" stroke="#f2f2f2" stroke-width={2 * u} /></g>
    <g class="grab-it" data-help="throw.projector" onPointerDown={drag(g, k, (dx, dy) => ({ distance: p.distance + dx, lensHeight: p.lensHeight + dy }))} transform={`translate(${x} ${y})`}><Box g={g} y={y} shape={shape} ceiling={p.ceiling} /></g>
    <text x={side + 8 * u} y={y - 6 * u} dominant-baseline="middle">{name}</text>
  </>}</svg>;
}

// Seen from behind the projector, facing the screen: where its lens may be for this image. The outline of the chosen lens is filled, those of the other lenses are faint.
function Front({ g, p, body, f, fits, width, height }: { g: Geometry; p: Plan; body: Body; f: LensFitting; fits: LensFitting[]; width: number; height: number }) {
  const { u, fk: k, fw, fh } = g, floor = fh - 24 * u, cx = fw / 2, mid = p.bottom + height / 2, X = (m: number) => cx + m * k, Y = (m: number) => floor - m * k, x = X(p.side), y = Y(p.lensHeight), turn = p.ceiling ? -1 : 1;
  const outline = (l: LensFitting) => shiftOutline(l.limits).map(([h, v]) => `${X((-turn * h * width) / 100).toFixed(1)},${Y(mid - (turn * v * height) / 100).toFixed(1)}`).join(' ');
  const mine = outline(f), rest = [...new Set(fits.map(outline))].filter((o) => o !== mine), heights = heightsOf(f, p, height), sides = sidesOf(f, p, width), [lo, hi] = heights.map((h) => Math.max(0, h)), shape = shapeOn(g, body, 0, k);
  const at = (v: number, end: number) => (Math.abs(v - end) < 0.01 ? 'edge' : ''), left = Math.min(x + shape.left, X(sides[0])) - 10 * u, right = Math.min(Math.max(x + shape.right, X(sides[1])) + 10 * u, fw - 136 * u), low = floor + 12 * u, by = (h: number) => Math.min(floor - 8 * u, Y(h));
  return <svg class="throw-draw front" ref={g.front} role="img" aria-label={`Front view: ${f.name} can stand ${fmtLen(lo)} to ${fmtLen(hi)} high, ${aside(sides[0], 'left', 'right')} to ${aside(sides[1], 'left', 'right')}`}>{k > 0 && <>
    <clipPath id="throw-floor"><rect width={fw} height={floor} /></clipPath>
    <line x1={0} x2={fw} y1={floor} y2={floor} stroke="#4a4a4a" />
    <rect x={X(-width / 2)} y={Y(p.bottom + height)} width={width * k} height={height * k} fill="#202020" stroke="#f2f2f2" stroke-width={2 * u} />
    <g clip-path="url(#throw-floor)">{rest.map((o) => <polygon key={o} class="throw-zone" points={o} />)}<polygon class="throw-zone on" points={mine} /></g>
    <Dim g={g} a={[cx, Y(mid)]} b={[x, Y(mid)]} text="" at={[x, Y(mid)]} /><Dim g={g} a={[x, Y(mid)]} b={[x, y]} text="" at={[x, y]} />
    {heights[1] - heights[0] > 1e-6 && <><text class={at(p.lensHeight, hi)} x={left} y={by(hi)} text-anchor="end" dominant-baseline="middle">{fmtLen(hi)}</text>
      {by(lo) - by(hi) > 14 * u && <text class={at(p.lensHeight, lo)} x={left} y={by(lo)} text-anchor="end" dominant-baseline="middle">{fmtLen(lo)}</text>}</>}
    {sides[1] - sides[0] > 1e-6 ? <><Dim g={g} a={[X(sides[0]), low]} b={[X(sides[1]), low]} text="" at={[cx, low]} />
      <text class={at(p.side, sides[0])} x={X(sides[0]) - 8 * u} y={low} text-anchor="end" dominant-baseline="middle">{aside(sides[0], 'left', 'right')}</text><text class={at(p.side, sides[1])} x={X(sides[1]) + 8 * u} y={low} dominant-baseline="middle">{aside(sides[1], 'left', 'right')}</text></>
      : <text class="muted" x={cx} y={low} text-anchor="middle" dominant-baseline="middle">{f.name} has no sideways shift here</text>}
    <g class="grab-it" data-help="throw.front" onPointerDown={drag(g, k, (dx, dy) => ({ side: p.side + dx, lensHeight: p.lensHeight + dy }))} transform={`translate(${x} ${y})`}><Box g={g} y={y} shape={shape} ceiling={p.ceiling} /></g>
    <g class={`throw-dim${g.moving ? ' on' : ''}`}>{[`V ${f.shift.toFixed(0)} %, ${aside(p.lensHeight - mid, 'down', 'up')}`, `H ${f.shiftH.toFixed(0)} %, ${aside(p.side, 'left', 'right')}`].map((t, n) => <text key={n} x={right} y={y + (n * 15 - 7) * u} dominant-baseline="middle">{t}</text>)}</g>
  </>}</svg>;
}
