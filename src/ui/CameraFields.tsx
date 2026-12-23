// Inspector fields of a calibration camera: kit, aim, what it sees and how finely.
import { useEffect, useState } from 'preact/hooks';
import { app } from './app-parts';
import { Group } from './fields';
import { edit, Placement, RotFields, Vec } from './Inspector';
import { cameraFigures, type CameraFigures } from './camera-figures';
import { CAMERA_KITS } from '../library/data/cameras';
import { cameraLens, cameraPicture, fovMismatch, setKit, squarePixelFovV } from '../model/camera';
import { basis } from '../model/projector';
import { resolveScene } from '../model/scene';
import { fmtLen, fmtLens } from '../core/length';
import type { CalCamera } from '../model/types';

export function CameraFields({ c }: { c: CalCamera }) {
  const p = app.store.project.value, set = (label: string, fn: (x: CalCamera) => void) => edit<CalCamera>(c.id, label, fn);
  const kit = CAMERA_KITS.find((k) => k.model === c.model);
  const hit = app.vp.probe(c.position, basis(cameraLens(c)).forward), pic = hit && cameraPicture(c, hit.distance);
  const many = resolveScene(p).cameras.length > 1;
  return <>
    <Group title="Camera">
      <label class="f"><span>Name</span><input class="field" value={c.name} onChange={(e) => { const v = e.currentTarget.value; set('Rename', (x) => { x.name = v; }); }} /></label>
      <label class="f"><span>Camera kit</span><select class="field" value={c.model} onChange={(e) => { const k = CAMERA_KITS.find((y) => y.model === e.currentTarget.value)!; set('Change camera', (x) => setKit(x, k, k.lenses[0])); }}>
        {CAMERA_KITS.map((k) => <option key={k.model} value={k.model}>{k.model} ({k.type.toLowerCase()})</option>)}</select></label>
      {kit && kit.lenses.length > 1 && <label class="f"><span>Camera lens</span><select class="field" value={c.lens} onChange={(e) => { const l = kit.lenses.find((y) => y.id === e.currentTarget.value)!; set('Change lens', (x) => setKit(x, kit, l)); }}>
        {kit.lenses.map((l) => <option key={l.id} value={l.id}>{l.id}</option>)}</select></label>}
      <label class="f"><span>Camera colour</span><input type="color" class="swatch" value={c.color} onChange={(e) => { const v = e.currentTarget.value; set('Colour', (x) => { x.color = v; }); }} /></label>
      <dl class="readonly">
        <dt>Field of view</dt><dd>{c.fovH.toFixed(1)}° × {c.fovV.toFixed(1)}°</dd>
        <dt>Pixels</dt><dd>{c.resX} × {c.resY}</dd>
        <dt>Sensor</dt><dd>{c.sensor}</dd>
        <dt>Frame rate</dt><dd>{c.fps ? `${c.fps} fps` : 'not published'}</dd>
        <dt>Distance</dt><dd>{hit ? fmtLen(hit.distance) : 'Not aimed at a surface'}</dd>
        {pic && <><dt>Picture there</dt><dd>{fmtLens([pic.width, pic.height])}</dd>
          <dt>One pixel there</dt><dd>{(1000 * pic.width / c.resX).toFixed(2)} × {(1000 * pic.height / c.resY).toFixed(2)} mm</dd></>}
      </dl>
      {many && !c.multicam && <p class="warn small">VIOSO doesn't list {c.model} as multicam ready, and this project has more than one camera.</p>}
      {fovMismatch(c) && <p class="muted small">VIOSO's height angle ({c.fovV.toFixed(1)}°) is taller than {c.resX} × {c.resY} square pixels would give ({squarePixelFovV(c).toFixed(1)}°). The app uses the published angles: leave some room above and below.</p>}
    </Group>
    <SeesGroup c={c} />
    <Vec label="Position" v={c.position} onCommit={(v) => set('Move', (x) => { x.position = v; })} />
    <Group title="Rotation">
      <RotFields r={c.rotation} onCommit={(r) => set('Rotate', (x) => { x.rotation = r; })} />
      <p class="muted small">Tip: hold Alt (⌥) and click a surface to aim the selected camera there.</p>
    </Group>
    <Placement ids={[c.id]} parentId={c.parentId} layers={false} />
    <div class="actions">
      <label class="check"><input type="checkbox" checked={c.visible !== false} onChange={() => app.actions.toggleEnabled([c.id])} /> On</label>
      <button class="btn" onClick={() => app.vp.setView({ lens: c.id })}>Look through camera</button>
    </div>
  </>;
}

const pct = (v: number) => `${v > 99.5 ? 100 : Math.floor(v)} %`;
// Each projector's image: how much of it this camera sees, all cameras together, and how finely.
function SeesGroup({ c }: { c: CalCamera }) {
  const p = app.store.project.value, [f, setF] = useState<CameraFigures | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => cameraFigures().then((r) => { if (live && r) setF(r); }), 350);
    return () => { live = false; clearTimeout(t); };
  }, [p]);
  const rows = f?.rows.map((r) => ({ ...r, me: r.each.get(c.id) })).filter((r) => r.me) ?? [];
  const short = rows.filter((r) => r.all.seen <= 99.5);
  return <Group title="Projector images it sees">
    {!f ? <p class="muted small">Working it out…</p> : c.visible === false ? <p class="muted small">This camera is off.</p> : !rows.length ? <p class="muted small">No projector lights a surface yet.</p> : <>
      <table class="stack-shifts small cam-sees"><thead><tr><th>Projector</th><th>Seen</th><th>All cameras</th><th>Camera px</th></tr></thead>
        <tbody>{rows.map(({ projector: x, me, all }) => <tr key={x.id}><td><i class="dot" style={{ background: x.color }} />{x.name}</td><td>{pct(me!.seen)}</td><td class={all.seen > 99.5 ? '' : 'warn-inline'}>{pct(all.seen)}</td>
          <td>{me!.ratio ? `${me!.ratio.min.toFixed(1)} – ${me!.ratio.avg.toFixed(1)}` : '–'}</td></tr>)}</tbody></table>
      {short.length > 0 && <p class="warn small">{short.length === rows.length && rows.length > 1 ? 'No image is' : `${short.slice(0, 4).map((r) => r.projector.name).join(', ')}${short.length > 4 ? ` and ${short.length - 4} more` : ''} not`} fully seen by the cameras. VIOSO asks for the whole screen in the picture.</p>}
      <p class="muted small">Camera px: camera pixels across one projector pixel, lowest – average. Below 1 it can't tell single projector pixels apart. VIOSO publishes no minimum.</p>
    </>}
  </Group>;
}
