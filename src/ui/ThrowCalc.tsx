// The throw calculator, opened from the Dashboard: a drawing to scale with letters, what each letter measures under it, and where each lens can stand on the same scale; or every projector that can do the job. The report prints the same drawing.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { render, type ComponentChildren } from 'preact';
import './throw-calc.css';
import './throw-draw.css';
import { Num } from './fields';
import { IconChevron, IconSearch } from './icons';
import drawCss from './throw-draw.css?inline';
import pageCss from './throw-report.css?inline';
import { toast } from '../core/platform';
import { uiScale } from '../core/view-prefs';
import { allModels, brands, findModel, loadCustomModels, loadLibrary, searchModels } from '../library/library';
import { bestLens, bodyOf, findProjectors, fitLens, fitLenses, gapsOf, heightsOf, luxOf, moveInto, resize, shapeFor, sidesOf, sizeOf, standOf, within, withLens, type LensFitting, type Plan } from '../library/throw';
import type { ProjectorModel } from '../library/types';
import { fmtDiag, fmtLen, lenLabel, lengthUnit } from '../core/length';
import { outputsOf, shapeName, shapesOf } from '../model/output';
import { shiftOutline } from '../model/shift';
import { contrastRatio, nitsFromLux } from '../model/photometry';

const START: Plan = { modelId: '', lensId: '', aspect: 1.6, width: 6, bottom: 1.2, distance: 11, lensHeight: 4.6, side: 0, ceiling: false, ambient: 20, gain: 1 };
// Kept while the app is open, so a look at the stage loses nothing.
const plan = signal(START), any = signal(false), free = signal(false), least = signal(500), without = signal<string[]>([]);
// A chosen lens holds the projector where it can throw the image from; Free lets it go anywhere and changes the lens instead; with any projector there is no lens yet.
const put = (p: Plan) => { const m = findModel(p.modelId); plan.value = !m || any.value ? { ...p, lensHeight: Math.max(standOf(ANY, ANY.lenses[0], p.ceiling), p.lensHeight) } : free.value ? withLens(m, p) : within(m, p); };
// The measurement that is pointed at, by its letter.
const lit = signal('');
const set = (x: Partial<Plan>) => put({ ...plan.value, ...x });
const INCH = 0.0254, GENERAL = [1.6, 16 / 9, 4 / 3];
const ANY = { lenses: [{}] } as ProjectorModel; // drawn as a plain box until one is chosen
const len = (m: number) => fmtLen(m).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), bare = (m: number) => len(m).replace(/ [a-z]+$/, '');
const count = (n: number) => n.toLocaleString('en').replace(/,/g, ' '), inch = (m: number) => `${(m / INCH).toFixed(0)}"`;
const span = (a: number, b: number) => (a === b ? a.toFixed(0) : a === -b ? `±${b.toFixed(0)}` : `${a.toFixed(0)} to ${b.toFixed(0)}`);
const shifts = ({ limits: l }: LensFitting) => (l.shiftVMin === l.shiftVMax && l.shiftHMin === l.shiftHMax ? 'no shift' : `${span(l.shiftVMin, l.shiftVMax)}, ${span(l.shiftHMin, l.shiftHMax)} %`);
const aside = (m: number, less: string, more: string) => (Math.abs(m) < 0.005 ? 'centre' : `${len(Math.abs(m))} ${m < 0 ? less : more}`);
const range = (f: LensFitting) => (f.limits.throwMin === f.limits.throwMax ? `${f.limits.throwMin}` : `${f.limits.throwMin} to ${f.limits.throwMax}`);
const say = (f: LensFitting) => (f.size ? `Image too ${f.size}, ${f.size === 'big' ? `max ${inch(f.sizes![1])}` : `min ${inch(f.sizes![0])}`}`
  : f.move ? `Move ${len(Math.abs(f.move))} ${f.move > 0 ? 'back' : 'closer'}` : f.ok ? 'Fits' : Math.abs(f.shift - f.shiftTo) >= 0.5 ? `Shift V ${f.shift.toFixed(0)}, limit ${f.shiftTo.toFixed(0)} %` : `Shift H ${f.shiftH.toFixed(0)}, limit ${f.shiftHTo.toFixed(0)} %`);
// A projector with the lens that suits what is set now.
const pick = (m: ProjectorModel) => { const s = shapeFor(m, plan.value.aspect), p = { ...plan.value, modelId: m.id, aspect: s.resX / s.resY }; any.value = false; put({ ...p, lensId: bestLens(fitLenses(m, p)).lens.id }); };

export function ThrowCalc({ back, open }: { back: () => void; open: (p: Plan) => void }) {
  const [ready, setReady] = useState(allModels().length > 0);
  useEffect(() => { if (!ready) void Promise.all([loadLibrary(), loadCustomModels().catch(() => {})]).then(() => setReady(true)); }, []); // the desktop's Dashboard window starts without the library
  useEffect(() => { if (ready && !findModel(plan.value.modelId)) pick(allModels().find((m) => m.model === 'PT-RZ14K') ?? allModels()[0]); }, [ready]);
  const p = plan.value, m = findModel(p.modelId);
  return <div class="throwcalc" role="dialog" aria-label="Throw calculator">
    <header><div><button class="btn ghost" data-help="throw.back" onClick={back}>‹ Dashboard</button>
      {m && <><Picker m={m} />
        {!any.value && <button class="btn throw-free" data-help="throw.free" aria-pressed={free.value} onClick={() => { free.value = !free.value; put(plan.value); }}><i />Free</button>}
        <div class="seg" role="radiogroup" aria-label="Mounting">{([[false, 'Floor', 'throw.floor'], [true, 'Ceiling', 'throw.ceiling']] as const).map(([k, n, help]) => <button key={n} role="radio" data-help={help} aria-checked={p.ceiling === k} class={p.ceiling === k ? 'on' : ''} onClick={() => set({ ceiling: k })}>{n}</button>)}</div>
        <Shapes m={m} p={p} /></>}</div>
      {m && <div><button class={`btn${any.value ? ' on' : ''}`} data-help="throw.any" aria-pressed={any.value} onClick={() => { any.value = !any.value; put(plan.value); }}>Find a projector</button>
        {!any.value && <><button class="btn" data-help="throw.copy" onClick={() => copy(m, p)}>Copy</button><button class="btn" data-help="throw.report" onClick={() => void report(m, p)}>Report</button><button class="btn primary" data-help="throw.open" onClick={() => open(p)}>Open in 3D</button></>}</div>}
    </header>
    {m && <main class="throw-main">{any.value ? <Finder p={p} /> : <One m={m} p={p} />}</main>}
  </div>;
}
function Shapes({ m, p }: { m: ProjectorModel; p: Plan }) {
  const size = sizeOf(any.value ? undefined : m, p), shapes = any.value ? GENERAL : shapesOf(outputsOf(m)[0]).map((s) => s.resX / s.resY);
  return <div class="seg" role="radiogroup" aria-label="Aspect ratio">{shapes.map((s) => { const on = Math.abs((s * size.height) / size.width - 1) < 0.01; return <button key={s} role="radio" data-help="throw.aspect" aria-checked={on} class={on ? 'on' : ''} onClick={() => set({ aspect: s })}>{shapeName({ resX: s, resY: 1 })}</button>; })}</div>;
}

function copy(m: ProjectorModel, p: Plan) {
  const f = fitLens(m, m.lenses.find((l) => l.id === p.lensId)!, p), i = sizeOf(m, p), lux = luxOf(m, p), s = shapeFor(m, p.aspect);
  const text = [`${m.brand} ${m.model}, ${f.name}: ${say(f)}`, `Image ${fmtLen(i.width)} × ${fmtLen(i.height)} (${fmtDiag(i.width, i.height)}, ${shapeName(s)})${f.sizes ? `, lens takes ${inch(f.sizes[0])} to ${inch(f.sizes[1])}` : ''}`,
    `Distance, lens front to screen ${fmtLen(p.distance)} (this lens ${fmtLen(f.near)} to ${fmtLen(f.far)})`, `Lens height ${fmtLen(p.lensHeight)}, ${p.ceiling ? 'ceiling' : 'floor'}, lens shift ${f.shift.toFixed(0)} % V, ${f.shiftH.toFixed(0)} % H`,
    `Brightness ${lux.toFixed(0)} lux (estimate)`].join('\n');
  navigator.clipboard.writeText(text).then(() => toast('Result copied', 2000), () => toast('The browser did not allow copying'));
}

// What the letters in the drawing measure: every number that can be typed, with what the chosen lens allows under it. Resting on one lights its line.
function Key({ p, size, f, gaps }: { p: Plan; size: { width: number; height: number }; f?: LensFitting; gaps?: Gaps }) {
  const a = size.width / size.height, width = (w: number) => set({ width: Math.max(0.1, w) }), rows = measures(p, size, f, gaps), hold = f && !free.value ? f : undefined; // the fields stop where the chosen lens does
  const heights = hold ? heightsOf(hold, p, size.height) : [f?.stand ?? 0], sides = hold ? sidesOf(hold, p, size.width) : [], common = { unit: 'm' };
  const field: Record<string, ComponentChildren> = {
    A: <Num label="Image width" {...common} min={0.1} value={size.width} reset={START.width} onCommit={width} />, B: <Num label="Image height" {...common} min={0.1} value={size.height} onCommit={(h) => width(h * a)} />,
    C: <Num label="Bottom edge" {...common} min={0} value={p.bottom} reset={START.bottom} onCommit={(bottom) => set({ bottom })} />,
    D: <Num label="Distance" {...common} min={hold?.near ?? 0.01} max={hold?.far} value={p.distance} reset={START.distance} onCommit={(distance) => set({ distance })} />,
    E: <Num label="Lens height" {...common} min={heights[0]} max={heights[1]} value={p.lensHeight} reset={START.lensHeight} onCommit={(lensHeight) => set({ lensHeight })} />,
    F: <Num label="Sideways" {...common} min={sides[0]} max={sides[1]} value={p.side} reset={0} onCommit={(side) => set({ side })} />,
  };
  return <div class="throw-key" role="group" aria-label="Measurements">{rows.map(([k, name, value, note, edge]) => <div key={k} class={lit.value === k ? 'lit' : ''} onPointerEnter={() => { lit.value = k; }} onPointerLeave={() => { lit.value = ''; }} onFocusIn={() => { lit.value = k; }} onFocusOut={() => { lit.value = ''; }}>
    <b class="letter">{k}</b>{field[k] ?? <div class="f"><span>{name}<i> {lenLabel()}</i></span><output>{bare(value)}</output></div>}<small class={edge ? 'edge' : ''}>{note}</small></div>)}</div>;
}

function Picker({ m }: { m: ProjectorModel }) {
  const [q, setQ] = useState<string | null>(null), found = q === null ? [] : searchModels(q); // null = the list is shut
  const shut = (e: { currentTarget: HTMLElement; relatedTarget: EventTarget | null }) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setQ(null); };
  return <div class="throw-pick" onFocusOut={shut} onKeyDown={(e) => { if (e.key === 'Escape' && q !== null) { e.stopPropagation(); setQ(null); } if (e.key === 'Enter' && q && found[0] && e.target instanceof HTMLInputElement) { pick(found[0]); setQ(null); } }}>
    <button class="btn throw-model" data-help="throw.model" aria-expanded={q !== null} onClick={() => setQ(q === null ? '' : null)}><b>{any.value ? 'Any projector' : m.model}</b>{!any.value && <span class="muted">{m.brand}, {count(m.lumens)} lm</span>}<IconChevron /></button>
    {q !== null && <div class="throw-found" tabIndex={-1}><label class="home-search"><IconSearch size={14} /><input type="search" ref={(el) => { if (el && !el.dataset.seen) { el.dataset.seen = '1'; el.focus(); } }} data-help="throw.search" aria-label="Search projectors" placeholder={`Search ${allModels().length} projectors`} value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
      <div>{found.map((x) => <button key={x.id} data-help="throw.pick" class={x.id === m.id ? 'on' : ''} onClick={() => { pick(x); setQ(null); }}><b>{x.model}</b><span class="muted">{x.brand}</span><span class="muted">{count(x.lumens)} lm</span></button>)}
        {!found.length && <p class="muted">No projector matches “{q}”.</p>}</div></div>}
  </div>;
}

function One({ m, p }: { m: ProjectorModel; p: Plan }) {
  const fits = fitLenses(m, p), f = fits.find((x) => x.lens.id === p.lensId) ?? bestLens(fits), i = sizeOf(m, p), lux = luxOf(m, p), other = fits.find((x) => x.ok), body = bodyOf(m, f.lens, p.ceiling), gaps = gapsOf(p, i.height, body);
  const g = useGeometry(p, i, f), at = (d: number) => g.x0 + d * g.k, colour = f.ok ? 'var(--on)' : 'var(--warn)', a = i.width / i.height, list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const l = list.current!, r = l.querySelector<HTMLElement>('.throw-row.on')!; l.scrollTop = Math.max(Math.min(l.scrollTop, r.offsetTop - 2 * r.offsetHeight), r.offsetTop + 1.5 * r.offsetHeight - l.clientHeight); }, [f.lens.id, g.H]); // the chosen lens stays in sight, in the list only
  const warn = f.size ? { title: `Image too ${f.size} for this lens`, text: `${f.name} goes ${f.size === 'big' ? `up to ${inch(f.sizes![1])}` : `down to ${inch(f.sizes![0])}`} on this projector. Yours is ${fmtDiag(i.width, i.height)}.`, fix: f.size === 'big' ? `Use the largest image, ${inch(f.sizes![1])}` : `Use the smallest image, ${inch(f.sizes![0])}`, run: () => put(resize(m, f, p)) }
    : !f.ok ? { title: 'No lens fits here', text: `The nearest is ${f.name}. ${say(f)}.`, fix: `Put it where ${f.name} fits`, run: () => put(within(m, p)) }
    : null;
  const feet = lengthUnit.value === 'in', each = g.k * (feet ? 12 * INCH : 1); // the scale is in metres or feet
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => s * each > 46 * uiScale.value) ?? 500, ticks = g.k ? Array.from({ length: Math.floor((g.w - 16 * uiScale.value) / each / steps + 1e-6) + 1 }, (_, n) => +(n * steps).toFixed(1)) : [];
  return <>
    <div class="throw-views"><Drawing g={g} p={p} height={i.height} colour={colour} body={body} f={f} gaps={gaps} />
      <Front g={g} p={p} body={body} f={f} fits={fits} width={i.width} height={i.height} /></div>
    <Key p={p} size={i} f={f} gaps={gaps} />
    <div class="throw-read">
      {warn ? <div class="throw-say throw-warn" role="alert"><b>{warn.title}</b><span>{warn.text}</span><p><button class="btn" data-help="throw.fix" onClick={warn.run}>{warn.fix}</button>
        {other && <button class="btn" data-help="throw.other" onClick={() => { free.value = false; set({ lensId: other.lens.id }); }}>Use {other.name}</button>}</p></div>
        : <div class="throw-say"><b><em>{f.name}</em> {free.value ? 'was picked for this place' : 'fits'}</b><span>{free.value ? 'Free is on: drag the projector anywhere, the lens follows' : room(f, p)}</span></div>}
      <div class="throw-facts">
        <div class={f.size ? 'bad' : ''}><Num label="Image diagonal" unit="in" min={4} digits={0} value={Math.hypot(i.width, i.height) / INCH} onCommit={(d) => set({ width: (d * INCH * a) / Math.hypot(a, 1) })} /><i>{f.sizes ? `diagonal, ${inch(f.sizes[0])} to ${inch(f.sizes[1])}` : 'diagonal, limits not given'}</i></div>
        <div class={f.move ? 'bad' : ''}><b>{ratioOf(f, p)}</b><i>throw ratio</i></div>
        <div><b>{shiftText(f)}</b><i>lens shift</i></div>
        <div><b>{count(Math.round(lux))} lux</b><i>brightness, estimate</i></div>
        <div><b>{count(Math.round(nitsFromLux(lux, p.gain)))} nits</b><Num label="Screen gain" step={0.1} min={0.1} value={p.gain} reset={1} onCommit={(gain) => set({ gain })} /></div>
        <div><b>{p.ambient > 0 ? `${contrastRatio(lux, p.ambient).toFixed(0)}:1` : 'Dark room'}</b><Num label="Ambient" unit="lux" step={5} min={0} digits={0} value={p.ambient} reset={START.ambient} onCommit={(ambient) => set({ ambient })} /></div>
        <div><b>{pixelOf(m, p, i.width)}</b><i>pixel size</i></div>
      </div>
    </div>
    <div class="throw-lenses" ref={list}><div role="radiogroup" aria-label="Lens">
      <div class="throw-row head"><b>Lens</b><span class="track" ref={g.track}>{ticks.map((t) => <i key={t} style={{ left: `${t * each}px` }}>{t} {feet ? 'ft' : 'm'}</i>)}</span><span>Move</span><span class="takes">Shift V, H</span><span class="takes">Image</span></div>
      <div class="throw-at" style={{ left: `${at(p.distance)}px`, background: colour }} />
      {fits.map((x) => <button key={x.lens.id} role="radio" aria-checked={x === f} data-help="throw.lens" aria-label={`${x.name}, ${say(x)}`} class={`throw-row${x === f ? ' on' : ''}${x.ok ? ' ok' : ''}${x.size ? ' size' : ''}`}
        onClick={() => { free.value = false; set({ lensId: x.lens.id }); }}>
        <span class="lens-name">{x.name}</span><span class="track"><s style={{ left: `${x.near * g.k}px`, width: `${(x.far - x.near) * g.k}px` }} /></span><span class="move">{say(x).replace('Move ', '')}</span><span class="takes">{shifts(x)}</span><span class="takes">{x.sizes ? `${inch(x.sizes[0])} to ${inch(x.sizes[1])}` : 'not given'}</span></button>)}
    </div></div>
  </>;
}

function Finder({ p }: { p: Plan }) {
  const size = sizeOf(undefined, p), g = useGeometry(p, size), off = without.value, found = useMemo(() => findProjectors(allModels().filter((m) => !off.includes(m.brand)), p, least.value), [p, off, least.value]), body = bodyOf(ANY, ANY.lenses[0], p.ceiling);
  const most = Math.max(...found.map((r) => r.lux));
  return <>
    <div class="throw-views"><Drawing g={g} p={p} height={size.height} colour="var(--on)" body={body} /><Front g={g} p={p} body={body} fits={[]} width={size.width} height={size.height} /></div>
    <Key p={p} size={size} />
    <div class="throw-read"><div class="throw-say"><b>{found.length ? `${found.length} ${found.length === 1 ? 'projector' : 'projectors'} can do it` : 'No projector can do this'}</b><span>{found.length ? 'The dimmest first. Choose one to see its lenses' : 'Ask for less light, make the image smaller, or move the projector'}</span></div>
      <div class="throw-facts"><div><b>{fmtDiag(size.width, size.height)}</b><i>image</i></div><div><Num label="At least" unit="lux" step={50} min={0} digits={0} value={least.value} reset={500} onCommit={(v) => { least.value = v; }} /><i>at least, estimate</i></div></div>
      <div class="throw-brands" role="group" aria-label="Brands">{brands().map((b) => <label key={b} class="check" data-help="throw.brand"><input type="checkbox" checked={!without.value.includes(b)} onChange={(e) => { without.value = e.currentTarget.checked ? without.value.filter((x) => x !== b) : [...without.value, b]; }} />{b}</label>)}</div></div>
    {found.length > 0 && <div class="throw-lenses throw-list"><div class="throw-hit head"><span>Projector</span><span>Lumens</span><span class="px">Pixels</span><span>Lenses that fit</span><span>Brightness, estimate</span></div>
      {found.map(({ model, lux, lenses }) => <button key={model.id} class="throw-hit" data-help="throw.hit" onClick={() => pick(model)}><span><b>{model.model}</b> <span class="muted">{model.brand}</span></span><span>{count(model.lumens)}</span><span class="px">{model.resX} × {model.resY}</span>
        <span class="lens-name">{lenses.map((f) => f.name).join(', ')}</span><span class="lux"><i><s style={{ width: `${(100 * lux) / most}%` }} /></i>{count(Math.round(lux))} lux</span></button>)}</div>}
  </>;
}

type Gaps = ReturnType<typeof gapsOf>;
const ratioOf = (f: LensFitting, p: Plan) => `${((p.distance + (f.lens.fit?.nodal ?? 0)) / p.width).toFixed(2)}:1`;
const shiftText = (f: LensFitting) => `${f.shift.toFixed(0)} % V, ${f.shiftH.toFixed(0)} % H`.replace(/-/g, '−');
const pixelOf = (m: ProjectorModel, p: Plan, width: number) => `${((width / shapeFor(m, p.aspect).resX) * 1000).toFixed(1)} mm`;
const fromTo = (a: number, b: number) => (b - a < 0.0005 ? `only ${len(a)}` : `${bare(a)} to ${len(b)}`);
const room = (f: LensFitting, p: Plan) => (f.far - f.near < 0.005 ? 'No zoom: it fits at this distance only' : `Move it ${len(Math.max(0, p.distance - f.near))} closer or ${len(Math.max(0, f.far - p.distance))} back at most`);
// At the lowest or highest, left or right place of a range; a lens without shift has none.
const atEnd = ([a, b]: [number, number], v: number) => b - a > 1e-6 && Math.min(Math.abs(v - a), Math.abs(v - b)) < 0.01;
// The letters of the drawing: what each measures, how much it is, what the lens allows, and if that is used up.
function measures(p: Plan, { width, height }: { width: number; height: number }, f?: LensFitting, gaps?: Gaps): [string, string, number, string, boolean?][] {
  const h = f && heightsOf(f, p, height), s = f && sidesOf(f, p, width), d: [number, number] | undefined = f && [f.near, f.far];
  return [['A', 'Image width', width, ''], ['B', 'Image height', height, ''], ['C', 'Bottom edge', p.bottom, 'above the floor'],
    ['D', 'Distance', p.distance, d ? fromTo(...d) : 'from the lens front', d && atEnd(d, p.distance)], ['E', 'Lens height', p.lensHeight, h ? fromTo(...h) : 'above the floor', h && atEnd(h, p.lensHeight)],
    ['F', 'Sideways', p.side, !s ? 'from the centre' : s[1] - s[0] < 1e-6 ? 'no shift here' : Math.abs(s[0] + s[1]) < 0.001 ? `±${len(s[1])}` : fromTo(...s).replace(/-/g, '−'), s && atEnd(s, p.side)],
    ...(gaps ? [['G', 'Screen to body', gaps.near, 'free behind it'] as [string, string, number, string]] : []), ...(gaps?.edge ? [['H', 'Image to body', gaps.edge[1] - gaps.edge[0], gaps.edge[1] === p.bottom ? 'free under the image' : 'free over the image'] as [string, string, number, string]] : [])];
}

// Where the drawing and the lens bars lie: both use the same left edge (x0) and the same pixels per metre (k); the front view too, when it stands beside the drawing (fk).
const NO_BOX = { x0: 0, w: 0, W: 0, H: 0, fw: 0, fh: 0, beside: false };
function geometryOf(p: Plan, { width, height }: { width: number; height: number }, f: LensFitting | undefined, box: typeof NO_BOX, u: number, still = 0) {
  const high = f ? heightsOf(f, p, height)[1] : 0, span = width * Math.max(1, (f?.limits.shiftHMax ?? 0) / 50, -(f?.limits.shiftHMin ?? 0) / 50, (2.2 * Math.abs(p.side)) / width), low = 62 * u; // low: the room under the floor line
  const scale = (H: number) => Math.min((H - low - 18 * u) / (p.bottom + height), (H - low - 30 * u) / Math.max(0.1, p.lensHeight, high)), wide = (box.fw - 24 * u) / span;
  const k = still || Math.max(0, Math.min(box.w / (p.distance * 1.6), (box.W - box.x0 - 110 * u) / p.distance, scale(box.H), box.beside ? wide : Infinity));
  return { ...box, u, moving: still > 0, floor: box.H - low, frontFloor: box.fh - low, k, fk: box.beside ? k : Math.max(0, Math.min(scale(box.fh), wide)), svg: undefined as any, front: undefined as any, track: undefined as any, hold: undefined as any };
}
type Geometry = ReturnType<typeof geometryOf>;
// During a drag the scale stands still, so the projector stays under the finger.
function useGeometry(p: Plan, size: { width: number; height: number }, f?: LensFitting): Geometry {
  const svg = useRef<SVGSVGElement>(null), front = useRef<SVGSVGElement>(null), track = useRef<HTMLSpanElement>(null), [box, setBox] = useState(NO_BOX), [still, hold] = useState(0);
  useLayoutEffect(() => {
    const see = new ResizeObserver(() => { const s = svg.current!.getBoundingClientRect(), t = track.current?.getBoundingClientRect(), b = front.current!.getBoundingClientRect(), x0 = t ? t.left - s.left : 110 * uiScale.value;
      setBox({ x0, w: t ? t.width : s.width - x0, W: s.width, H: s.height, fw: b.width, fh: b.height, beside: b.left >= s.right - 1 }); });
    for (const el of [svg, front, track]) if (el.current) see.observe(el.current);
    return () => see.disconnect();
  }, []);
  return { ...geometryOf(p, size, f, box, uiScale.value, still), svg, front, track, hold };
}

// Drags something in a drawing of k pixels per metre; what it changes follows at once.
const drag = (g: Geometry, k: number, move: (dx: number, dy: number) => Partial<Plan>) => (e: PointerEvent) => {
  if (e.button !== 0) return;
  const el = e.currentTarget as SVGElement, step = lengthUnit.value === 'in' ? INCH : 0.01, round = (v: number) => Math.round(v / step) * step; // whole centimetres or inches
  el.setPointerCapture(e.pointerId); e.preventDefault(); g.hold(g.k);
  const go = (m: PointerEvent) => { const q = move((m.clientX - e.clientX) / k, (e.clientY - m.clientY) / k); set(Object.fromEntries(Object.entries(q).map(([n, v]) => [n, Math.max(n === 'side' ? -Infinity : n === 'width' || n === 'distance' ? 0.1 : 0, round(v as number))]))); };
  const up = () => { g.hold(0); el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  el.addEventListener('pointermove', go); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
};
// A measurement: a line with an end mark at both ends and its letter in the middle, or beside it (away) where the line is too short.
function Dim({ g, k, a, b, away = [1, 0] }: { g: Geometry; k: string; a: [number, number]; b: [number, number]; away?: [number, number] }) {
  const u = g.u, t = 4 * u, up = a[0] === b[0], [dx, dy] = up ? [t, 0] : [0, t], off = Math.hypot(b[0] - a[0], b[1] - a[1]) < 30 * u ? 15 * u : 0, x = (a[0] + b[0]) / 2 + away[0] * off, y = (a[1] + b[1]) / 2 + away[1] * off;
  return <g class={`throw-dim${lit.value === k ? ' on' : ''}`}><path d={`M${a}L${b}${[a, b].map(([x, y]) => `M${x - dx} ${y - dy}L${x + dx} ${y + dy}`).join('')}`} /><circle cx={x} cy={y} r={9.5 * u} /><text x={x} y={y + 0.5 * u} text-anchor="middle" dominant-baseline="central">{k}</text></g>;
}

// The projector from the side (axis 2: away from the screen) or from behind (axis 0), around the front of its lens. True to scale, and where there is room above the floor, never smaller than can be seen.
type Body = ReturnType<typeof bodyOf>;
function shapeOn(g: Geometry, body: Body, axis: 0 | 2, k: number, lensHeight: number) {
  const low = -Math.min(...[body.case, ...body.feet].map(([a]) => a[1])), s = Math.max(k, Math.min((30 * g.u) / body.size, low > 0 ? (lensHeight * k) / low : Infinity)), all = [body.case, ...body.feet].flat().concat(body.lens).map((v) => [v[axis] * s, -v[1] * s]), xs = all.map((v) => v[0]), ys = all.map((v) => v[1]);
  return { s, axis, body, left: Math.min(...xs, -8 * g.u), right: Math.max(...xs, 8 * g.u), top: Math.min(...ys, -8 * g.u), bottom: Math.max(...ys, 8 * g.u) };
}
function Box({ g, y, shape: { s, axis, body, left, right, top, bottom }, ceiling }: { g: Geometry; y: number; shape: ReturnType<typeof shapeOn>; ceiling: boolean }) {
  const pad = 14 * g.u, rect = ([a, b]: [number[], number[]], r: number, kind: string) => <rect class={kind} x={a[axis] * s} y={-b[1] * s} width={(b[axis] - a[axis]) * s} height={(b[1] - a[1]) * s} rx={r * g.u} />;
  return <><rect x={left - pad} y={top - pad} width={right - left + 2 * pad} height={bottom - top + 2 * pad} fill="transparent" />
    {ceiling && <path class="throw-pole" d={`M${((body.case[0][axis] + body.case[1][axis]) / 2) * s} ${top}V${-y}`} />}
    {body.feet.map((f) => rect(f, 0, 'pj-feet'))}{rect(body.case, 3, 'pj')}
    <path class="pj-lens" d={`M${body.lens.map((v) => `${v[axis] * s} ${-v[1] * s}`).join('L')}`} stroke-width={Math.max(0.11 * s, 6 * g.u)} /><circle class="pj-eye" r={3.5 * g.u} /></>;
}
const Floor = ({ w, y }: { w: number; y: number }) => <><pattern id="throw-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="throw-hatch" d="M0 0V9" /></pattern><rect y={y} width={w} height="7" fill="url(#throw-hatch)" /><path class="throw-ground" d={`M0 ${y}H${w}`} /></>;

// Seen from the side, true to scale.
function Drawing({ g, p, height, colour, body, f, gaps }: { g: Geometry; p: Plan; height: number; colour: string; body: Body; f?: LensFitting; gaps?: Gaps }) {
  const { x0, k, u, floor } = g, X = (m: number) => x0 + m * k, Y = (m: number) => floor - m * k, top = p.bottom + height, x = X(p.distance), y = Y(p.lensHeight), behind = f?.lens.fit?.nodal ?? 0, left = X(0) - (gaps ? 50 : 34) * u, shape = shapeOn(g, body, 2, k, p.lensHeight), side = Math.min(g.W - 14 * u, x + Math.max(shape.right, f ? (f.far - p.distance) * k : 0) + 26 * u);
  const heights = f && heightsOf(f, p, height).map(Y), gapY = gaps ? y - ((body.case[0][1] + body.case[1][1]) / 2) * shape.s : 0;
  return <svg class="throw-draw" ref={g.svg} width={g.W || undefined} height={g.H || undefined} role="img" aria-label="Side view: screen and projector">{k > 0 && <>
    <linearGradient id="throw-beam" gradientUnits="userSpaceOnUse" x1={x} x2={X(0)} y1="0" y2="0"><stop offset="0" stop-color={colour} stop-opacity=".5" /><stop offset="1" stop-color={colour} stop-opacity=".1" /></linearGradient>
    <Floor w={g.W} y={floor} />
    <path d={`M${X(0)} ${Y(top)}L${X(p.distance + behind)} ${y}L${X(0)} ${Y(p.bottom)}Z`} fill="url(#throw-beam)" />
    {f && heights && <path class={`throw-place${atEnd([f.near, f.far], p.distance) || atEnd(heightsOf(f, p, height), p.lensHeight) ? ' edge' : ''}`} d={`M${X(f.near)} ${heights[1]}H${X(f.far)}V${heights[0]}H${X(f.near)}Z`} />}
    <path class="throw-lead" d={`M${x} ${y}V${floor + 26 * u}M${x + shape.right + 4 * u} ${y}H${side}`} />
    <Dim g={g} k="B" a={[left, Y(top)]} b={[left, Y(p.bottom)]} away={[-1, 0]} />{p.bottom * k > 2 * u && <Dim g={g} k="C" a={[left, Y(p.bottom)]} b={[left, floor]} away={[-1, 0]} />}
    <Dim g={g} k="D" a={[X(0), floor + 20 * u]} b={[x, floor + 20 * u]} away={[1, 0]} /><Dim g={g} k="E" a={[side, y]} b={[side, floor]} />
    {gaps && <Dim g={g} k="G" a={[X(0), gapY]} b={[x + body.case[0][2] * shape.s, gapY]} away={[0, p.ceiling ? -1 : 1]} />}
    {gaps?.edge && <Dim g={g} k="H" a={[X(0) - 14 * u, Y(gaps.edge[0])]} b={[X(0) - 14 * u, Y(gaps.edge[1])]} away={[-1, 0]} />}
    <text class="cap" x={X(0) - 10 * u} y={floor + 48 * u} dominant-baseline="middle">{f ? `Side view. The lens can stand anywhere ${f.far - f.near < 0.005 ? 'on the dashed line' : 'in the dashed box'}` : 'Side view'}</text>
    <g class="grab-it" data-help="throw.screen" onPointerDown={drag(g, k, (_, dy) => ({ bottom: p.bottom + dy }))}><path d={`M${X(0)} ${Y(top)}V${Y(p.bottom)}`} stroke="transparent" stroke-width={24 * u} /><path class="throw-screen" d={`M${X(0)} ${Y(top)}V${Y(p.bottom)}`} /></g>
    <g class="grab-it throw-size" data-help="throw.size" onPointerDown={drag(g, k, (_, dy) => ({ width: (p.width * Math.max(0.05, height + dy)) / height }))}><circle cx={X(0)} cy={Y(top)} r={16 * u} fill="transparent" /><circle class="throw-grip" cx={X(0)} cy={Y(top)} r={6 * u} /></g>
    <g class="grab-it" data-help="throw.projector" onPointerDown={drag(g, k, (dx, dy) => ({ distance: p.distance + dx, lensHeight: p.lensHeight + dy }))} transform={`translate(${x} ${y})`}><Box g={g} y={y} shape={shape} ceiling={p.ceiling} /></g>
  </>}</svg>;
}

// Seen from behind the projector, facing the screen: where its lens may be for this image. The outline of the chosen lens is filled, those of the other lenses are faint and only seen while something moves.
function Front({ g, p, body, f, fits, width, height }: { g: Geometry; p: Plan; body: Body; f?: LensFitting; fits: LensFitting[]; width: number; height: number }) {
  const { u, fk: k, fw, frontFloor: floor } = g, cx = fw / 2, mid = p.bottom + height / 2, X = (m: number) => cx + m * k, Y = (m: number) => floor - m * k, x = X(p.side), y = Y(p.lensHeight), turn = p.ceiling ? -1 : 1, shape = shapeOn(g, body, 0, k, p.lensHeight), low = floor + 20 * u;
  const outline = (l: LensFitting) => shiftOutline(l.limits).map(([h, v]) => `${X((-turn * h * width) / 100).toFixed(1)},${Y(mid - (turn * v * height) / 100).toFixed(1)}`).join(' ');
  const mine = f && outline(f), rest = g.moving ? [...new Set(fits.map(outline))].filter((o) => o !== mine) : [];
  return <svg class="throw-draw front" ref={g.front} width={fw || undefined} height={g.fh || undefined} role="img" aria-label="Seen from behind the projector">{k > 0 && <>
    <clipPath id="throw-floor"><rect width={fw} height={Y(f?.stand ?? 0)} /></clipPath><Floor w={fw} y={floor} />
    <rect class="throw-image" x={X(-width / 2)} y={Y(p.bottom + height)} width={width * k} height={height * k} />
    <g clip-path="url(#throw-floor)">{rest.map((o) => <polygon key={o} class="throw-zone" points={o} />)}{mine && <polygon class="throw-zone on" points={mine} />}</g>
    <path class="throw-axis" d={`M${X(-width / 2)} ${Y(mid)}H${X(width / 2)}M${cx} ${Y(p.bottom + height)}V${low}`} />
    <Dim g={g} k="A" a={[X(-width / 2), Y(p.bottom) + 0.001]} b={[X(width / 2), Y(p.bottom) + 0.001]} />
    {Math.abs(x - cx) > 1 && <path class="throw-lead" d={`M${x} ${y}V${low}`} />}<Dim g={g} k="F" a={[cx, low]} b={[x, low]} />
    <text class="cap" x={cx} y={floor + 48 * u} text-anchor="middle" dominant-baseline="middle">{f ? 'From behind. The lens fits inside the shape' : 'From behind the projector'}</text>
    <g class="grab-it" data-help="throw.front" onPointerDown={drag(g, k, (dx, dy) => ({ side: p.side + dx, lensHeight: p.lensHeight + dy }))} transform={`translate(${x} ${y})`}><Box g={g} y={y} shape={shape} ceiling={p.ceiling} /></g>
  </>}</svg>;
}

// One page to print or save: the same drawing and letters on paper. Opened as the other reports are (showReport).
async function report(m: ProjectorModel, p: Plan) {
  const { GUARD, PRINT, esc, showReport } = await import('../report/report'), { themeCss } = await import('../report/layout');
  const fits = fitLenses(m, p), f = fits.find((x) => x.lens.id === p.lensId) ?? bestLens(fits), i = sizeOf(m, p), body = bodyOf(m, f.lens, p.ceiling), gaps = gapsOf(p, i.height, body), lux = luxOf(m, p), shape = shapeFor(m, p.aspect);
  const g = geometryOf(p, i, f, { x0: 134, w: Math.min(900, (800 * p.distance) / Math.max(f.far, p.distance)), W: 700, H: 330, fw: 423, fh: 330, beside: true }, 1), box = document.createElement('div');
  lit.value = ''; render(<><Drawing g={g} p={p} height={i.height} colour="var(--on)" body={body} f={f} gaps={gaps} /><Front g={g} p={p} body={body} f={f} fits={fits} width={i.width} height={i.height} /></>, box);
  const art = box.innerHTML; render(null, box);
  const near = fits.filter((x) => x !== f).sort((a, b) => +b.ok - +a.ok || Math.abs(a.move) - Math.abs(b.move)).slice(0, 5), title = `The ${m.model} with the ${f.name} lens ${p.ceiling ? 'hangs' : 'stands'} ${len(p.distance)} from a ${fmtDiag(i.width, i.height)} screen`;
  const table = (name: string, rows: [string, string, string?][]) => `<div><h2>${name}</h2><table>${rows.map(([a, b, c]) => `<tr><td>${a}${c ? ` <small>${esc(c)}</small>` : ''}</td><td>${esc(b)}</td></tr>`).join('')}</table></div>`;
  const rows = measures(p, i, f, gaps).map(([k, name, v, note]): [string, string, string] => [`<b class="letter">${k}</b>${name}`, len(v).replace('-', '−'), note]);
  await showReport('Throw calculation', 'throw-calculation.html', async () => `<!doctype html><html lang="en"><head>${GUARD}<title>${esc(`${m.model}, ${f.name}, ${fmtDiag(i.width, i.height)}`)}</title><style>${themeCss(false, true)} :root { --brand: ${getComputedStyle(document.documentElement).getPropertyValue('--accent')}; } ${drawCss} ${pageCss}</style></head><body>${PRINT}
<main class="paper"><header><div><h1>${esc(title)}</h1><p>${esc(`${m.brand}, ${count(m.lumens)} lumens, ${shape.resX} × ${shape.resY}. ${p.ceiling ? 'Hanging upside down' : 'Standing upright'}, ${Math.abs(p.side) < 0.005 ? 'straight in front of the screen' : `${len(Math.abs(p.side))} to the ${p.side < 0 ? 'left' : 'right'} of the centre, facing the screen`}.`)}</p>${f.ok ? '' : `<p class="edge">This lens does not fit here. ${esc(say(f))}.</p>`}</div>
<div class="who"><b>Throw calculation</b><span contenteditable="true" role="textbox" aria-label="Project name" data-empty="Click to add a project name"></span>${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div></header>
<div class="art">${art}</div>
<div class="cols">${table('Measurements', rows)}${table('Image and lens', [['Shape', shapeName(shape)], ['Throw ratio', ratioOf(f, p), `lens ${range(f)}`], ['Lens shift', shiftText(f), `lens ${shifts(f)}`], ['Image this lens takes', f.sizes ? `${inch(f.sizes[0])} to ${inch(f.sizes[1])}` : 'not given by the maker'], ['Brightness, estimate', `${count(Math.round(lux))} lux, ${count(Math.round(nitsFromLux(lux, p.gain)))} nits`, p.gain === 1 ? '' : `gain ${p.gain}`], ...(p.ambient > 0 ? [[`Contrast at ${p.ambient} lux ambient, estimate`, `${contrastRatio(lux, p.ambient).toFixed(0)}:1`] as [string, string]] : []), ['Pixel size', pixelOf(m, p, i.width)]])}${table('Other lenses for this projector', near.map((x) => [esc(x.name), say(x), fromTo(x.near, x.far)]))}</div>
<footer><span>Distance is from the front of the lens to the screen. Brightness is calculated from rated lumens, not measured on site.</span><span>Made with PJxSim</span></footer></main></body></html>`);
}
