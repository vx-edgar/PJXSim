// Test patterns in a floating panel: a thumbnail each, drawn by the same code as the real thing, for the
// selected projectors' pattern or the selected surface's content. Only the inspector's field opens it; a choice shuts it.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { SURFACE_PATTERN_COLOUR, drawPattern, patternOptions } from '../analysis/patterns';
import { drawGlobeThumb, globeIndex, isGlobe } from '../analysis/globe-patterns';
import { contentTargets } from '../model/scene';
import { pickVideo } from '../core/video';
import { IconChevron } from './icons';
import type { Projector, TestPattern } from '../model/types';

type Kind = TestPattern | '';
const SECTIONS: [string, [Kind, string, string][]][] = [ // pattern, name, help entry
  ['Still', [['', 'None', 'None'], ['grid', 'Grid', 'Test pattern › Grid'], ['checker', 'Checkerboard', 'Checkerboard'], ['bars', 'Colour bars', 'Colour bars'], ['white', 'Full white', 'Full white']]],
  ['UV map', [['uv-colour', 'UV colour grid', 'UV colour grid'], ['uv-dark', 'UV dark with axes', 'UV dark with axes'], ['uv-corners', 'UV four corners', 'UV four corners']]],
  ['Animated', [['scan', 'Scan grid', 'Scan grid'], ['diagonal', 'Diagonal scan', 'Diagonal scan'], ['radar', 'Radar', 'Radar']]],
  ['Dome and globe', [['globe-degrees', 'Degree grid', 'Degree grid'], ['globe-compass', 'Compass colours', 'Compass colours'], ['globe-mesh', 'Triangle mesh', 'Triangle mesh'],
    ['globe-sweep', 'Degree sweep', 'Degree sweep'], ['globe-chase', 'Compass chase', 'Compass chase'], ['globe-wave', 'Triangle wave', 'Triangle wave']]],
  ['Your content', [['image', 'Image', 'Test pattern › Image'], ['video', 'Video', 'Test pattern › Video'], ['surface', 'Surface content', 'Test pattern › Surface content']]],
];
const nameOf = (k: string) => SECTIONS.flatMap(([, l]) => l).find(([x]) => x === k)?.[1] ?? 'Mixed';

const open = signal(false);

// Pictures for the choices that have nothing of their own to draw.
const GLYPH: Record<string, string> = { '': 'M22 13 L42 33 M42 13 L22 33', image: 'M14 34 L26 20 L34 29 L40 23 L50 34 Z M42 12 h.1', video: 'M26 13 L42 23 L26 33 Z', surface: 'M16 14 L48 10 L48 34 L16 36 Z' };

function Thumb({ kind, p }: { kind: Kind; p: Projector }) {
  const ref = useRef<HTMLCanvasElement>(null), project = app.store.project.value;
  const own = kind in GLYPH && !(kind === 'image' && p.patternOptions?.imageAssetId);
  const o = { ...p.patternOptions, showId: false, showLogo: false, border: false };
  const w = 192, h = 108; // one shape for all, so they line up
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    if (globeIndex(kind) >= 0) drawGlobeThumb(ref.current!.getContext('2d')!, kind);
    else if (!own) drawPattern(ref.current!.getContext('2d')!, w, h, { ...p, pattern: kind as TestPattern, patternOptions: { ...o, cellsX: Math.min(o.cellsX ?? 16, 16) }, name: '', resX: 480, resY: 270 }, project, () => setLoaded((n) => n + 1));
  }, [kind, p.color, JSON.stringify(o), loaded]);
  return own ? <svg class="pat-thumb" viewBox="0 0 64 46" aria-hidden="true"><path d={GLYPH[kind]} /></svg> : <canvas class="pat-thumb" ref={ref} width={w} height={h} aria-hidden="true" />;
}

// A surface's pattern, dressed as a projector's so both draw the same way.
const asProjector = (color: string, pattern?: TestPattern) => ({ color, pattern, patternOptions: undefined }) as Projector;

// The inspector's field: the pattern in use; opens the panel.
export function PatternButton({ value, p, color, help }: { value: string; p?: Projector; color?: string; help: string }) {
  return <div class="f"><span>Test pattern</span>
    <button class="field pat-field" data-help={help} aria-label="Test pattern" aria-expanded={open.value} onClick={() => { open.value = !open.value; }}>
      {value !== 'mixed' && <Thumb kind={value as Kind} p={p ?? asProjector(color!)} />}<span>{nameOf(value)}</span><IconChevron size={12} /></button></div>;
}

export function PatternPanel() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null); // null = beside the inspector
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open.value) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !overlay.value) { e.stopImmediatePropagation(); open.value = false; } }; // Esc shuts the panel and keeps the selection
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [open.value]);
  useEffect(() => { if (!ref.current) open.value = false; }); // nothing to show it for any more: shut, so the next selection doesn't bring it back
  if (!open.value) return null;
  const { store } = app, project = store.project.value, sel = store.selection.value;
  const prj = project.projectors.filter((x) => sel.includes(x.id)), ss = prj.length ? [] : contentTargets(project, sel), s = ss.length ? ss[0] : undefined;
  if (!prj.length && !s) return null;
  const same = prj.every((x) => x.pattern === prj[0].pattern);
  const value = prj.length ? (same ? prj[0].pattern ?? '' : 'mixed') : s!.video || s!.image ? 'own' : s!.pattern ?? '';
  const p = prj[0] ?? asProjector(s!.patternColor ?? SURFACE_PATTERN_COLOUR);
  const pick = (k: Kind) => {
    open.value = false;
    const ids = prj.map((x) => x.id);
    if (s) { store.commit('Surface test pattern', (d) => { for (const x of d.surfaces) if (ss.some((y) => y.id === x.id)) if (k) { x.pattern = k; delete x.video; delete x.image; } else delete x.pattern; }); return; }
    // patterns only show in Coverage, so switch to it; Video with no file yet asks for one straight away
    store.commit('Test pattern', (d) => { for (const x of d.projectors) if (ids.includes(x.id)) x.pattern = k || undefined; if (k) d.settings.mode = 'coverage'; });
    if (k === 'video' && !patternOptions(prj[0]).video) void pickVideo().then((video) => { if (video) store.commit('Projector video', (d) => { for (const x of d.projectors) if (ids.includes(x.id)) x.patternOptions = { ...x.patternOptions, video }; }); });
  };
  // the dome and globe patterns are offered only where there is one: on the stage for a projector, the selected surfaces themselves
  const globe = globeIndex(value) >= 0 || (s ? ss.every(isGlobe) : project.surfaces.some(isGlobe));
  const drag = (e: PointerEvent) => {
    if ((e.target as Element).closest('button')) return;
    const r = ref.current!.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (m: PointerEvent) => setAt({ x: Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)), y: Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return <div class="pat-panel" role="dialog" aria-label="Test patterns" ref={ref} style={at ? { left: `${at.x}px`, top: `${at.y}px`, right: 'auto' } : undefined}>
    <div class="aim-pop-head pat-head" data-help="pattern.panel" onPointerDown={drag}><strong>Test patterns <span class="muted">{s ? (ss.length > 1 ? `${ss.length} surfaces` : s.name) : prj.length > 1 ? `${prj.length} projectors` : prj[0].name}</span></strong>
      <button class="btn ghost" aria-label="Close" onClick={() => { open.value = false; }}>×</button></div>
    <div class="pat-list">{SECTIONS.map(([title, list]) => (s && title === 'Your content') || (!globe && title === 'Dome and globe') ? null : <section key={title}><h4>{title}</h4>
      <div class="pat-grid" role="radiogroup" aria-label={title}>{list.map(([k, n, help]) => <button key={k} class={`pat-card ${value === k ? 'on' : ''}`} role="radio" aria-checked={value === k} data-help={help} onClick={() => pick(k)}>
        <Thumb kind={k} p={p} /><span>{n}</span></button>)}</div></section>)}</div>
  </div>;
}
