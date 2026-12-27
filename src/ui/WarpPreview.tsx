// Warp preview: the picture each projector has to send so the content lands straight on the surface, beside the stage it makes.
// Looking only: nothing here changes the project.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { app, overlay, warpOf } from './app-parts';
import { registerHelp } from './help';
import { download, toast } from '../core/platform';
import { anyVideoPlaying } from '../core/video';
import { litProjectors } from '../model/project';
import { frustumAtUnit } from '../model/frustum';
import { resolveScene } from '../model/scene';
import { drawPattern, MOVING } from '../analysis/patterns';
import { globeIndex } from '../analysis/globe-patterns';
import { flatContent, gridSize } from '../model/warp';
import type { Projector } from '../model/types';

const blob = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

export function WarpPreview() {
  const { store, vp } = app, p = store.project.value, all = litProjectors(p), scene = resolveScene(p);
  const [id, setId] = useState(() => all.find((x) => x.id === warpOf.value)?.id ?? all[0]?.id ?? '');
  const x = all.find((o) => o.id === id), hit = vp.sync.centreOf(id);
  const flat = useMemo(() => flatContent(scene.surfaces, hit?.surfaceId), [p, id]);
  const hasContent = !!flat || (!!x && globeIndex(x.pattern) >= 0);
  const [grid, setGrid] = useState(!hasContent), [warp, setWarp] = useState(true), [blend, setBlend] = useState(!!p.settings.blend), [from, setFrom] = useState('view');
  const [pics, setPics] = useState<{ out: string; stage: string } | null>(null), [tick, setTick] = useState(0), [busy, setBusy] = useState(false);
  const close = () => { overlay.value = null; };
  const f = x && frustumAtUnit(x), every = hit && f ? gridSize(hit.distance * (f.right - f.left)) : 1;
  const plain: Partial<Projector> = grid || !flat ? { pattern: 'grid', patternOptions: { cellsX: 16, line: '#ffffff', background: '#080808', circle: true, cross: true } } : flat; // warp off: this fills the image, whatever it lands on
  const look = { grid: grid && warp ? every : 0, blend: blend && warp, show: (o: Projector): Projector => (!warp ? { ...o, ...plain } : { ...o, pattern: !grid && globeIndex(o.pattern) >= 0 ? o.pattern : 'surface', patternOptions: undefined }) };
  const again = () => setTick((n) => n + 1);
  // What leaves the lens, w pixels wide.
  const sent = (w: number) => {
    const h = Math.round(w * x!.resY / x!.resX);
    if (warp) return vp.warpShot(id, look, w, h, 'out');
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    drawPattern(c.getContext('2d')!, w, h, look.show(x!), p, again);
    return c.toDataURL('image/png');
  };
  useEffect(() => {
    if (!x) return;
    let next = 0;
    const t = setTimeout(() => {
      const t0 = performance.now(), w = Math.min(1280, x.resX);
      setPics({ out: sent(w), stage: vp.warpShot(id, look, w, Math.round(w * x.resY / x.resX), from === 'view' ? 'view' : { seat: from }) });
      if (!grid && (anyVideoPlaying() || p.surfaces.some((s) => s.visible && MOVING.has(s.pattern ?? '')))) next = window.setTimeout(again, Math.max(250, 3 * (performance.now() - t0))); // moving content: a new picture now and then, the app keeps most of the time
    });
    return () => { clearTimeout(t); clearTimeout(next); };
  }, [p, id, grid, warp, blend, from, tick]);
  const save = async () => {
    setBusy(true);
    try { if (await download(`${p.name} - ${x!.name}${warp ? ' - warped' : ''}.png`.replace(/[\\/:*?"<>|]/g, '_'), await blob(sent(x!.resX)), 'image/png')) toast(`Saved the picture of ${x!.name}, ${x!.resX} × ${x!.resY}`, 2500); }
    catch (e) { toast(`Could not save the picture: ${(e as Error).message ?? e}`, 8000); }
    setBusy(false);
  };
  const pick = (name: string, on: boolean, set: (v: boolean) => void, yes: string, no: string, off = false) => (
    <div class="f"><span>{name}</span><div class="seg" role="radiogroup" aria-label={name}>
      {([[true, yes], [false, no]] as const).map(([v, label]) => <button key={label} role="radio" disabled={off} aria-checked={on === v} class={on === v ? 'on' : ''} data-help={`warp.${name}`} onClick={() => set(v)}>{label}</button>)}
    </div></div>);
  const eyes = [...p.seats, ...scene.surfaces.filter((s) => s.kind === 'person')];
  const shape = x ? { aspectRatio: `${x.resX} / ${x.resY}` } : {};
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Warp preview" onClick={(ev) => ev.target === ev.currentTarget && close()} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); }}>
      <div class="dialog warp" tabIndex={-1} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }}>
        <h2>Warp preview</h2>
        {!x ? <p class="muted">Add a projector and switch it on first.</p> : <>
          <div class="warp-tools">
            <label class="f"><span>Projector</span><select class="field" data-help="warp.projector" value={id} onChange={(e) => setId(e.currentTarget.value)}>{all.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
            {pick('Picture', !grid, (v) => setGrid(!v), 'Content', 'Grid')}
            {pick('Warp', warp, setWarp, 'On', 'Off')}
            {pick('Blend', blend && warp, setBlend, 'On', 'Off', !warp)}
            <label class="f"><span>Stage seen from</span><select class="field" data-help="warp.from" value={from} onChange={(e) => setFrom(e.currentTarget.value)}><option value="view">Your view</option>{eyes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          </div>
          <div class="warp-pics" aria-busy={!pics}>
            <figure><div style={shape}>{pics && <img src={pics.out} alt={`What ${x.name} sends out`} />}</div><figcaption><b>Out of the projector</b> <span class="muted">{x.resX} × {x.resY}</span></figcaption></figure>
            <figure><div style={shape}>{pics && <img src={pics.stage} alt="The stage with that picture on it" />}</div><figcaption><b>On the stage</b> {grid && warp && <span class="muted">Squares of {every} m</span>}</figcaption></figure>
          </div>
          {!hasContent && !grid && <p class="warn small">No surface has an image, a video or a test pattern of its own yet. Give one its Content in the Inspector, or choose Grid.</p>}
        </>}
        <div class="dialog-foot">
          {x && <button class="btn" data-help="warp.save" disabled={busy} onClick={save}>Save as PNG</button>}
          <button class="btn primary" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  );
}

for (const [id, name, tip, desc] of [
  ['warp.projector', 'Projector', 'The projector whose picture you look at', 'Only projectors that are switched on are listed.'],
  ['warp.Picture', 'Picture', 'What the projectors show here', 'Content: each surface\'s own image, video or test pattern. Grid: straight lines on the surface, so you see how much the picture must bend.'],
  ['warp.Warp', 'Warp', 'With and without the warp', 'On: the picture is bent so it lands straight. Off: the flat picture as the projector would send it without any warp.'],
  ['warp.Blend', 'Blend', 'Soft edges where images overlap', 'Fades each image out towards its edges, so an overlap is no brighter than the rest. Only in this window, and only with the warp on.'],
  ['warp.from', 'Stage seen from', 'Where you look at the stage from', 'Your view is the 3D view as you left it. A seat or a person looks at the middle of this projector\'s image.'],
  ['warp.save', 'Save as PNG', 'Save what the projector sends out', 'The left picture, one pixel for each pixel of the projector. It is a planning picture: the real warp is made on site.'],
] as const) registerHelp(id, { name, tip, desc });
