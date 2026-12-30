// The real body of a projector model and the shape and fit of each lens on it, typed from the data-sheet drawing
// in millimetres (stored in metres), with a 3D preview. Used by the projector editor in the library.
import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import type { BodyShape, LensShape, LensFit, Hardware } from '../model/types';
import { beamStart, beamDirection, bodyToBeam, NO_FIT } from '../model/hardware';
import { meshesIn } from '../library/meshes';
import { hardwareGeometry, shadedMaterial } from '../scene/projector-mesh';

const mm = (m: number | undefined) => (m == null ? '' : +(m * 1000).toFixed(1));
const toM = (s: string) => (+s || 0) / 1000;

function MM({ label, value, reset = 0, onChange }: { label: string; value: number | undefined; reset?: number; onChange: (m: number) => void }) {
  return <label class="f narrow"><span>{label}</span><input class="field" type="number" step="1" data-reset={mm(reset)} value={mm(value)} onChange={(e) => onChange(toM(e.currentTarget.value))} /></label>;
}
function Cuts({ label, names, cuts = [], onChange }: { label: string; names: string[]; cuts?: number[]; onChange: (c: number[]) => void }) {
  return <div class="hw-cuts"><span class="muted small">{label}</span>
    {names.map((n, i) => <MM key={n} label={n} value={cuts[i] ?? 0} onChange={(v) => { const c = [0, 1, 2, 3].map((j) => cuts[j] ?? 0); c[i] = v; onChange(c); }} />)}</div>;
}

export const blankBody = (): BodyShape => ({ width: 0.6, height: 0.3, depth: 0.75, feet: 0.03, mountX: 0, mountY: 0.15 });

export function BodyFields({ body: b, onChange }: { body: BodyShape; onChange: (b: BodyShape) => void }) {
  const set = (patch: Partial<BodyShape>) => onChange({ ...b, ...patch });
  return <div class="hw-edit">
    <div class="row-fields">
      <MM label="Width mm" value={b.width} reset={blankBody().width} onChange={(v) => set({ width: v })} />
      <MM label="Height mm" value={b.height} reset={blankBody().height} onChange={(v) => set({ height: v })} />
      <MM label="Depth mm" value={b.depth} reset={blankBody().depth} onChange={(v) => set({ depth: v })} />
      <MM label="Feet mm" value={b.feet} reset={blankBody().feet} onChange={(v) => set({ feet: v })} />
      <MM label="Lens axis sideways mm" value={b.mountX} reset={blankBody().mountX} onChange={(v) => set({ mountX: v })} />
      <MM label="Lens axis height mm" value={b.mountY} reset={blankBody().mountY} onChange={(v) => set({ mountY: v })} />
    </div>
    <p class="muted small">Case without feet or lens. Lens axis: from the case centre line (+ = right, seen from behind) and up from the case bottom.</p>
    <Cuts label="Front view corners" names={['Top left', 'Top right', 'Bottom right', 'Bottom left']} cuts={b.frontCuts} onChange={(c) => set({ frontCuts: c })} />
    <Cuts label="Side view corners" names={['Top front', 'Top back', 'Bottom back', 'Bottom front']} cuts={b.sideCuts} onChange={(c) => set({ sideCuts: c })} />
    <Cuts label="Top view corners" names={['Back left', 'Back right', 'Front right', 'Front left']} cuts={b.topCuts} onChange={(c) => set({ topCuts: c })} />
    <label class="check"><input type="checkbox" checked={!!b.round} onChange={(e) => set({ round: e.currentTarget.checked })} /> Rounded corners (else chamfered)</label>
  </div>;
}

// "178×100, 163×200": diameter × length steps from the front, in mm.
const barrelText = (l?: LensShape) => (l?.barrel ?? []).map(([d, len]) => `${mm(d)}×${mm(len)}`).join(', ');
const parseBarrel = (s: string): [number, number][] => s.split(',').map((t) => t.split(/[x×*]/).map((n) => toM(n.trim())) as [number, number]).filter(([d, len]) => d > 0 && len > 0);

export function LensShapeFields({ shape, fit, builtIn, onChange }: { shape?: LensShape; fit?: LensFit; builtIn?: boolean;
  onChange: (p: { shape?: LensShape; fit?: LensFit; builtIn?: boolean }) => void }) {
  const s: LensShape = shape ?? { barrel: [] }, f: LensFit = fit ?? { protrusion: 0, nodal: 0 };
  const setS = (patch: Partial<LensShape>) => onChange({ shape: { ...s, ...patch }, fit: f });
  const setF = (patch: Partial<LensFit>) => onChange({ shape: s, fit: { ...f, ...patch } });
  const blk = s.block ?? [0, 0, 0], head = s.head;
  return <div class="hw-edit">
    <div class="row-fields">
      <label class="f grow"><span>Barrel Ø×length mm, from the front</span><input class="field" value={barrelText(s)} placeholder="178×100, 163×200"
        onChange={(e) => setS({ barrel: parseBarrel(e.currentTarget.value) })} /></label>
      <MM label="Rear block W mm" value={blk[0]} onChange={(v) => setS({ block: [v, blk[1], blk[2]] })} />
      <MM label="Rear block H mm" value={blk[1]} onChange={(v) => setS({ block: [blk[0], v, blk[2]] })} />
      <MM label="Rear block L mm" value={blk[2]} onChange={(v) => setS({ block: [blk[0], blk[1], v] })} />
    </div>
    <div class="row-fields">
      <MM label="Protrusion mm" value={f.protrusion} onChange={(v) => setF({ protrusion: v })} />
      <MM label="Nodal point mm" value={f.nodal} onChange={(v) => setF({ nodal: v })} />
      <label class="f narrow"><span>Head</span><select class="field" value={head?.kind ?? ''} onChange={(e) => {
        const k = e.currentTarget.value as 'periscope' | 'mirror' | '';
        onChange({ shape: { ...s, head: k ? { kind: k, size: head?.size ?? [0.2, 0.2, 0.2] } : undefined },
          fit: { ...f, turnYaw: k === 'periscope' ? 90 : k === 'mirror' ? 180 : 0, turnPitch: k === 'mirror' ? 30 : 0 } });
      }}><option value="">Straight</option><option value="periscope">Periscope (turned)</option><option value="mirror">Mirror (reverse)</option></select></label>
      {head && <>
        <MM label="Head W mm" value={head.size[0]} reset={0.2} onChange={(v) => setS({ head: { ...head, size: [v, head.size[1], head.size[2]] } })} />
        <MM label="Head H mm" value={head.size[1]} reset={0.2} onChange={(v) => setS({ head: { ...head, size: [head.size[0], v, head.size[2]] } })} />
        <MM label="Head D mm" value={head.size[2]} reset={0.2} onChange={(v) => setS({ head: { ...head, size: [head.size[0], head.size[1], v] } })} />
        <label class="f narrow"><span>Beam turn °</span><input class="field" type="number" step="1" data-reset={head.kind === 'periscope' ? 90 : 180} value={f.turnYaw ?? 0} onChange={(e) => setF({ turnYaw: +e.currentTarget.value || 0 })} /></label>
        <label class="f narrow"><span>Beam up °</span><input class="field" type="number" step="1" data-reset={head.kind === 'mirror' ? 30 : 0} value={f.turnPitch ?? 0} onChange={(e) => setF({ turnPitch: +e.currentTarget.value || 0 })} /></label>
      </>}
      <label class="check"><input type="checkbox" checked={!!builtIn} onChange={(e) => onChange({ shape: s, fit: f, builtIn: e.currentTarget.checked })} /> Built into the body</label>
    </div>
    <p class="muted small">Protrusion: lens front ahead of the case front (Panasonic L1). Nodal point: where the beam starts, behind the lens front (from a throw formula L = a × size + b it is −b). Beam turn: + is left, 180 sends it back over the body.</p>
  </div>;
}

// A small 3D view of the body and one lens, with the beam start (orange dot), the beam direction.
export function HardwarePreview({ hw }: { hw: Hardware }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(hw) + meshesIn.value; // again once the maker's 3D shapes are read
  useEffect(() => {
    const canvas = ref.current!;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const w = canvas.clientWidth || 320, hgt = canvas.clientHeight || 260; // the dialog may not be laid out yet
    r.setPixelRatio(devicePixelRatio); r.setSize(w, hgt, false);
    const scene = new THREE.Scene();
    let g: ReturnType<typeof hardwareGeometry>;
    try { g = hardwareGeometry(hw); } catch (e) { console.warn('hardware preview', e); r.dispose(); return; }
    // body-frame view: undo the beam-frame turn so the body sits level and the lens points away from the viewer's right
    const t = bodyToBeam(hw.body, hw.fit ?? NO_FIT), [a, b, c] = t.rows;
    const back = new THREE.Matrix4().set(a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1);
    const holder = new THREE.Group(); holder.applyMatrix4(back); scene.add(holder); // beam frame -> body frame (both centred on the case)
    holder.add(new THREE.Mesh(g.body, shadedMaterial('#9a9a9a')));
    holder.add(new THREE.LineSegments(new THREE.EdgesGeometry(g.body, 25), new THREE.LineBasicMaterial({ color: 0x111111 })));
    if (g.lens) holder.add(new THREE.Mesh(g.lens, shadedMaterial('#3a3a3a')));
    const s = beamStart(hw.body, hw.fit ?? NO_FIT), d = beamDirection(hw.fit ?? NO_FIT);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffad42, depthTest: false }));
    dot.position.set(...s); dot.renderOrder = 2; scene.add(dot);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...s), new THREE.Vector3(s[0] + d[0] * 0.8, s[1] + d[1] * 0.8, s[2] + d[2] * 0.8)]),
      new THREE.LineBasicMaterial({ color: 0xffad42 })));
    const box = new THREE.Box3().setFromObject(holder).expandByPoint(dot.position), size = box.getSize(new THREE.Vector3()).length(), ctr = box.getCenter(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(30, w / hgt, 0.01, 100);
    cam.position.copy(ctr).add(new THREE.Vector3(-1.2, 0.8, -1).normalize().multiplyScalar(size * 2.2)); // from front left, above
    cam.lookAt(ctr);
    r.render(scene, cam);
    return () => r.dispose();
  }, [key]);
  return <canvas ref={ref} class="hw-preview" aria-label="Body and lens preview" />;
}
