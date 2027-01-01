// Mouse and keyboard in the 3D view: click to select, handles move / rotate / scale (M / R / E), V select only (on a tablet a marquee), T measure, Shift + T tape (by finger or Pencil: press, slide, lift), P anchor point, N snap, WASD to fly, G grid,
// snapping, Alt-click to aim, right-click menu, Delete key, measure tool, hover readout.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { signal, effect, untracked } from '@preact/signals';
import type { Store } from '../store/store';
import type { Viewport } from './viewport';
import { duplicateAsk, toast, type Actions } from '../actions';
import type { MeasureAnchor, Measurement, Projector, Surface, Vec3 } from '../model/types';
import { angleColor, dimensionsOn, moveSpeed, uiScale } from '../core/view-prefs';
import { toSample, type HoverTarget } from './sync';
import { snapValue, dragPlaneNormal } from './snap';
import { nearestVertex, nearestOnSegments, nearestSegment, closestOnAxis, closestOnLine, boxSnapPoints, tapeEnd, atLength } from './measure-math';
import { createGuideGizmo, createMeasureGizmo, createProtractor, PROTRACTOR, worldPx } from './gizmos';
import { angleLine, curveLine, flat, onPlane, opened, turned, turnOf, type ArcLine } from './arcs';
import { add, cross as across, dot, length, normalize, sub } from '../core/vec';
import { AXIS_COLOUR } from './axis-colour';
import { arcLength } from './auto-dimensions';
import { rayDirection, frustumAtUnit } from '../model/frustum';
import { basis, clampToLens } from '../model/projector';
import { HELPER_LAYER, SURFACE_LAYER } from '../analysis/shadowmaps';
import { newId } from '../core/ids';
import { caught, type Rect } from './marquee';
import { rotToUp } from '../core/axes';
import { collectClip, pasteClip, holdersOf, release } from '../model/clipboard';
import { isStructure } from '../model/structures';
import { moveNode, moveItems, pickTarget, isInside, untieEnd, effectorOfCopy, originalOf, onLockedLayer, canOpen, groupAround, isLocked, findPosed, canScale, scaleSurface, setPivotWorld, pivotWorld, originForPivot, matrixOf, onActiveLayer } from '../model/scene';

export type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'pivot' | 'measure' | 'tape' | 'angle' | 'arc'; // pivot: move the anchor point, not the element
import type { Posed } from '../model/scene';
import { partAt } from './join-parts';
import { pickKind, pickLocked, type Kind } from '../model/pick';
export const tool = signal<Tool>('move');
export const crossSnap = signal<[number, number] | null>(null); // where Measure or Tape has snapped, on screen: the ruler's crosshair (ui/Ruler.tsx) goes there too
export const dragging = signal(false); // a handle is held: what follows the selection steps aside
export const measuring = () => ['measure', 'tape', 'angle', 'arc'].includes(tool.value); // all click points with the snapping crosshair
export const pickFilter = signal<Kind>('all'); // the selection filter: the only kind of item a click in the view selects
export const selectMany = signal(false); // Select several, on a tablet: a tap adds an item to the selection or lets go of it (ui/SelectFilter.tsx)
// Select on a tablet: a finger or the Pencil draws a rectangle over what to pick, as in CAD, and one finger no longer turns the view. From (x0, y0) to (x1, y1) on the page.
export const marquee = signal<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
// The selection after a tap on this item while Select several is on.
export const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
export const hover = signal<{ point: Vec3; normal: Vec3; surfaceId?: string; x: number; y: number } | null>(null);
// While a handle is dragged: the distance, angle or scale so far, shown by the cursor.
export const transformLive = signal<{ kind: 'move' | 'rotate' | 'scale'; value: number; x: number; y: number } | null>(null);
// After a drag, or a click on a handle: type an exact distance / angle. Positive goes the way it was dragged (SketchUp-style).
// open: the box shows, focused, after every drag or handle click
// 'tape' values are metres, 'angle' ones degrees; their box follows the cursor, hint is the length so far and cancel drops the pull.
export const typeBox = signal<{ kind: 'move' | 'rotate' | 'scale' | 'tape' | 'angle'; x: number; y: number; open: boolean; apply: (v: number) => void; hint?: number; cancel?: () => void } | null>(null);
// The action ring: big round buttons around the cursor (right-click, or a click on a projector's "+").
export const ring = signal<{ x: number; y: number; point: Vec3 | null; targetId?: string; projectorId?: string; planId?: string; aim?: boolean } | null>(null);
// list: opened on a row of the Scene list, so without the lines that add something at a spot in the view.
export const contextMenu = signal<{ x: number; y: number; point: Vec3 | null; targetId?: string; projectorId?: string; planId?: string; list?: boolean; insert?: boolean } | null>(null); // insert: an empty spot of the stage was right-clicked
export const stick = { x: 0, y: 0 }; // the joystick of a seat view on a tablet (ui/SeatStick.tsx): right and up, -1 to 1
// After a press and hold, lifting the finger still sends a click, to whatever is under it by then: the menu that just opened.
export function eatClick() {
  const eat = (c: MouseEvent) => { c.preventDefault(); c.stopPropagation(); };
  window.addEventListener('click', eat, { capture: true, once: true });
  window.addEventListener('pointerdown', () => window.removeEventListener('click', eat, true), { capture: true, once: true });
}
export const measureStart = signal<Vec3 | null>(null);
export const aimPop = signal<{ id: string; x: number; y: number } | null>(null); // the aim point pop-out, opened by clicking a "+"
// Where the rotate handles are on screen, for the sliders under them on a tablet (ui/RotateSliders.tsx); null when they don't show.
// deg: the item's angles about X, Y and Z as in the inspector (a projector's tilt, roll and pan).
export const ringsAt = signal<{ x: number; y: number; deg: Vec3 } | null>(null);
// Handles follow the world axes or the selected object's own axes.
export const gizmoSpace = signal<'world' | 'local'>(localStorage.getItem('pjx:gizmoSpace') === 'local' ? 'local' : 'world');
effect(() => localStorage.setItem('pjx:gizmoSpace', gizmoSpace.value));
// What the measure cursor snaps to; axis holds the second point on the X, Y or Z line through the first.
export type MeasureSnap = { vertex: boolean; edge: boolean; bounds: boolean; axis: 'free' | 'x' | 'y' | 'z'; plane: 'auto' | 'x' | 'y' | 'z'; guide: boolean }; // plane: what the protractor of Angle faces; guide: Angle leaves a dotted line along its second side
const savedSnap = (() => { try { return JSON.parse(localStorage.getItem('pjx:measureSnap') ?? ''); } catch { return null; } })();
export const measureSnap = signal<MeasureSnap>({ vertex: true, edge: true, bounds: true, axis: 'free', plane: 'auto', guide: true, ...savedSnap });
effect(() => localStorage.setItem('pjx:measureSnap', JSON.stringify(measureSnap.value)));
export const measureSnapKind = signal<'lens' | 'body' | 'centre' | 'box' | 'vertex' | 'edge' | 'bounds' | 'axis' | 'guide' | 'free' | 'surface' | null>(null);
export const measureLevel = signal<typeof measureSnapKind.value>(null); // held on an axis: what the end is level with
export const measureLive = signal<number | null>(null); // distance from the first point to the cursor
export const angleLive = signal<number | null>(null); // degrees between the two sides so far
export const clicks = signal(0); // Angle and Arc length: how many of their three points are set

// By finger or Pencil (ui/MeasureTouch.tsx). loupe: what lies under the finger; at: the point looked at, from / to: the line so far, all on the page; picture: the view as it stood when the finger came down.
type XY = [number, number];
export const loupe = signal<{ at: XY; finger: XY; from: XY | null; to: XY | null; picture: HTMLCanvasElement } | null>(null);
// The round grips on the ends of the line just made, or of the one selected; start: a first point set by a tap.
export const grips = signal<{ id?: string; a?: XY | null; b?: XY | null; start?: XY | null } | null>(null);

export const oneFloor = (store: Store) => { const ids = store.selection.value; return ids.length === 1 ? store.project.value.surfaces.find((s) => s.id === ids[0] && s.kind === 'floor') : undefined; };
export const typing = () => { const el = document.activeElement as HTMLElement | null; return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };

export function createInteraction(store: Store, vp: Viewport, actions: Actions) {
  const dom = vp.pad;
  const raycaster = new THREE.Raycaster();
  raycaster.firstHitOnly = true;
  const ndc = new THREE.Vector2();
  const looking = () => !!store.guard?.on(); // someone else edits: no handles, no menus
  const find = (id: string) => actions.allItems().find((x) => x.id === id) as any;

  function ray(e: { clientX: number; clientY: number }) {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, vp.camera);
    raycaster.far = Infinity;
    return raycaster;
  }
  function pickId(e: { clientX: number; clientY: number }) { return clicked(idsUnder(e)); }
  // What a click picks: what isn't locked first, else what holds the lock. It stays locked: no handles, no delete.
  const clicked = (under: string[], open = store.open.value) => pickFrom(under, false, open) ?? pickLocked(store.project.value, under, pickFilter.value, open);
  function itemsUnder(e: { clientX: number; clientY: number }) {
    ray(e).layers.enableAll();
    return raycaster.intersectObjects(vp.sync.pickables(), true).map((h) => vp.sync.itemFor(h.object)).filter((x) => !!x) as string[];
  }
  const idsUnder = (e: { clientX: number; clientY: number }) => itemsUnder(e).map((id) => effectorOfCopy(id) ?? id); // a live copy counts as what makes it
  function pickFrom(under: string[], anyLock = false, open = store.open.value) {
    if (pickFilter.value !== 'all') return pickKind(store.project.value, under, pickFilter.value, open, anyLock);
    const id = under[0];
    const t = id && pickTarget(store.project.value, id, open); // grouped elements pick their group (inside an open component, its parts)
    return t && (anyLock || (!isLocked(store.project.value, t) && !isLocked(store.project.value, id!))) ? t : undefined;
  }
  // Where the ray of the last pick meets a model of very many parts that is one item; nothing for any other item.
  function joinedHit(id: string) {
    const of = store.project.value.surfaces.find((x) => x.id === id), hit = of?.model && !of.model.part && raycaster.intersectObject(vp.sync.objectFor(id)!, true)[0];
    return hit && (hit.object as THREE.Mesh).geometry.userData.parts ? hit : undefined;
  }
  // What a click here would pick, found the way pointerdown does; or what is there on a locked layer, which can't be clicked.
  function targetAt(e: { clientX: number; clientY: number }): HoverTarget | null {
    const p = store.project.value, under = idsUnder(e), parts = pickFilter.value === 'part';
    let open = store.open.value, id = clicked(under, open);
    while (open && id && !parts && !selectMany.value && !isInside(p, id, open)) id = clicked(under, open = groupAround(p, findPosed(p, open)));
    if (!id) { id = pickFrom(under, true, open); if (id && !isLocked(p, id)) id = under[0]; }
    if (!id) return null;
    const locked = isLocked(p, id), hit = !locked && (parts || open) && joinedHit(id);
    return { id, locked, inside: parts || !!open, ...(hit && { part: partAt(hit) }) };
  }
  // With the Select tool, what a click would pick lights up under the mouse (a finger has nothing to hover with).
  let over: { clientX: number; clientY: number } | null = null, lit = '', due = 0;
  function look() {
    due = 0;
    const t = over && tool.value === 'select' && !aimHover && !aimPop.value ? targetAt(over) : null;
    const h = t && store.selection.value.includes(t.id) && !t.part ? null : t; // what is selected shows that already
    const key = h ? JSON.stringify(h) : '';
    if (key === lit) return;
    lit = key; vp.sync.showHover(h); vp.touchUp();
  }
  const lookSoon = () => { due ||= requestAnimationFrame(look); }; // once a frame, however fast the mouse reports
  dom.addEventListener('pointermove', (e) => { over = e.pointerType === 'touch' || e.buttons ? null : { clientX: e.clientX, clientY: e.clientY }; lookSoon(); });
  dom.addEventListener('pointerleave', () => { over = null; lookSoon(); });
  effect(() => { void store.project.value; void store.open.value; void store.selection.value; void tool.value; void pickFilter.value; void aimPop.value; if (lit) lit = 'again'; lookSoon(); }); // what is there may have changed under a still mouse
  // Model parts: a click picks the part under it; with `more` (Shift, Ctrl / Cmd, or a tap on an iPad) it adds that part or lets go of it. A model of very many parts is one item: the part is first taken out of it.
  function togglePart(e: PointerEvent, more = e.shiftKey || e.ctrlKey || e.metaKey || e.pointerType === 'touch') {
    const id = pickId(e), s = more ? store.selection.value : [];
    if (!id) { if ((!more || e.pointerType === 'touch') && !selectMany.value) actions.select([]); return; }
    const hit = !isLocked(store.project.value, id) && joinedHit(id);
    if (hit) { const own = actions.takeOutPart(id, partAt(hit)); if (own) actions.select([...s, own]); return; }
    actions.select(s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  }
  // The very item under the cursor, for Solo and Edit picture: one inside a group or a single effector copy too, where pickId gives the group.
  function under(e: PointerEvent) {
    ray(e).layers.enableAll();
    const id = raycaster.intersectObjects(vp.sync.pickables(), true).map((h) => vp.sync.idFor(h.object)).find((x) => !!x);
    return { projectorId: actions.activeProjectors().find((x) => x.id === id)?.id, planId: store.project.value.surfaces.find((x) => x.id === id && x.plan)?.id };
  }
  function surfaceHit(e: { clientX: number; clientY: number }) {
    ray(e).layers.set(SURFACE_LAYER);
    const hit = raycaster.intersectObjects(vp.sync.surfaceRoots(), true)[0];
    return hit ? { ...toSample(hit, raycaster.ray.direction), hit } : null;
  }

  // ---- transform handles, attached to a proxy that mirrors the single selected item, or stands in the middle of several (Move only) ----
  const proxy = new THREE.Object3D();
  vp.scene.add(proxy);
  const handles = new TransformControls(vp.camera, dom);
  const helper = handles.getHelper(), onHelperLayer = () => helper.traverse((o) => o.layers.set(HELPER_LAYER));
  onHelperLayer();
  // our look loads on its own, to keep the first download small; three.js's own handles work until then
  void import('./handle-look').then((m) => { m.dressHandles(handles, document.documentElement.classList.contains('touch')); onHelperLayer(); vp.invalidate(); }, () => {});
  handles.getRaycaster().layers.enable(HELPER_LAYER); // its picker now lives on the helper layer: without this the handles never feel the mouse
  vp.scene.add(helper);
  handles.addEventListener('change', vp.invalidate); // a handle lights up under the mouse
  // three.js measures a drag on a plane it only turns to the held handle at the next picture. A finger or the Pencil (or a quick mouse)
  // starts before that, on the plane of the handle or view before it, and the item jumped: turn it first.
  const startDrag = handles.pointerDown.bind(handles);
  handles.pointerDown = (p) => { helper.updateMatrixWorld(true); startDrag(p); };
  handles.addEventListener('dragging-changed', (e: any) => { dragging.value = e.value; vp.sync.showTint(!e.value); vp.orbit.enabled = !e.value && typeof vp.view.value !== 'object'; if (!e.value) { store.endMerge(); syncHandles(); } });
  // ---- live value by the cursor, and typed values (from where the drag started, in the drag's direction) ----
  let cursor = { x: 0, y: 0 }, shift = false;
  dom.addEventListener('pointermove', (e) => { cursor = { x: e.clientX, y: e.clientY }; shift = e.shiftKey; });
  let start: { pos: THREE.Vector3; q: THREE.Quaternion; axis: string; space: string; x: number; y: number; surface?: Surface } | null = null; // surface: as it was, for the scale handles
  // Alt held when a move or rotate drag starts: leave a copy where it was and carry on dragging (Edgar)
  let altDown = false, altCopied = false;
  let altAsk: { holders: string[]; dragged: string[]; standIn: Record<string, string> } | null = null; // asked once the drag ends
  dom.addEventListener('pointerdown', (e) => { altDown = e.altKey; }, { capture: true });
  handles.addEventListener('mouseDown', () => {
    typeBox.value = null;
    if (altDown && tool.value !== 'pivot' && tool.value !== 'scale' && store.selection.value.length) {
      const clip = collectClip(store.project.value, store.selection.value);
      const holders = holdersOf(store.project.value, clip, store.open.value), dragged = [...store.selection.value];
      let left: string[] = [];
      store.commit('Duplicate', (d) => { left = pasteClip(d, clip, [0, 0, 0], holders.length ? 'inside' : undefined); });
      if (holders.length) altAsk = { holders, dragged, standIn: Object.fromEntries(dragged.map((id, i) => [id, left[i]])) };
      altCopied = true;
    }
    start = { pos: proxy.position.clone(), q: proxy.quaternion.clone(), axis: String(handles.axis), space: handles.space, ...cursor,
      surface: tool.value === 'scale' ? structuredClone(find(store.selection.value[0])) : undefined };
  });
  // ---- scale handles: X / Y / Z set that axis, all three with Shift or from the middle (Edgar; Keep proportions is for typed sizes) ----
  const SCALE_STEP = 0.05; // shortcut: Snap steps a scale by 5 %, add a field to the tool bar if Edgar wants to choose it
  const setScale = (from: Surface, axis: string, v: number, all: boolean) =>
    store.commit('Scale', (d) => { const x = d.surfaces.find((y) => y.id === from.id); if (x) scaleSurface(x, from, Math.max(0, 'XYZ'.indexOf(axis)) as 0 | 1 | 2, v, all || axis === 'XYZ'); }, { merge: `handle:${from.id}:scale` });
  function dragScale(s: NonNullable<typeof start>) {
    const step = store.project.value.settings.snap.on ? SCALE_STEP : 0;
    // the middle handle: right / up grows, left / down shrinks (three.js measures from the centre, which jumps on so small a handle)
    const raw = s.axis === 'XYZ' ? (s.surface!.scale?.[0] ?? 1) * 2 ** ((cursor.x - s.x + s.y - cursor.y) / 150) : proxy.scale.getComponent('XYZ'.indexOf(s.axis));
    const v = Math.max(step || 0.01, snapValue(raw, step));
    setScale(s.surface!, s.axis, v, shift);
    transformLive.value = { kind: 'scale', value: v * 100, x: cursor.x, y: cursor.y };
  }
  for (const type of ['keydown', 'keyup'] as const) window.addEventListener(type, (e) => { // Shift pressed or let go mid-drag: no need to move the mouse
    if (e.key !== 'Shift' || !start?.surface || !transformLive.value) return;
    shift = e.shiftKey; dragScale(start);
  });
  handles.addEventListener('mouseUp', () => {
    const s = start, live = transformLive.value, ask = altAsk; altAsk = null;
    transformLive.value = null; start = null;
    if (unsnapped) { unsnapped = null; showCross(null, false); }
    if (!s) return;
    if (s.surface) {
      const from = s.surface, all = shift; // a typed value scales the way the drag did
      typeBox.value = { kind: 'scale', x: cursor.x, y: cursor.y, open: true, apply: (v) => { if (v > 0) setScale(from, s.axis, v / 100, all); store.endMerge(); typeBox.value = null; } };
      return;
    }
    const rotate = handles.mode === 'rotate', moved = proxy.position.distanceTo(s.pos);
    const unitAxis = (a: string) => { const v = new THREE.Vector3(a === 'X' ? 1 : 0, a === 'Y' ? 1 : 0, a === 'Z' ? 1 : 0); return s.space === 'local' ? v.applyQuaternion(s.q) : v; };
    let set: (v: number) => void;
    if (rotate) {
      // the drag's own axis and turn; a click on a ring turns about that ring's axis
      if (!live && !'XYZ'.includes(s.axis)) return;
      const axis = live ? ((handles as any).rotationAxis as THREE.Vector3).clone() : unitAxis(s.axis);
      const sign = live ? Math.sign((handles as any).rotationAngle) || 1 : 1, local = !!live && s.space === 'local' && s.axis !== 'E' && s.axis !== 'XYZE';
      set = (deg) => {
        const turn = new THREE.Quaternion().setFromAxisAngle(axis, sign * THREE.MathUtils.degToRad(deg));
        proxy.quaternion.copy(local ? s.q.clone().multiply(turn) : turn.multiply(s.q));
      };
    } else {
      const dir = moved > 1e-9 ? proxy.position.clone().sub(s.pos).normalize() : s.axis.length === 1 ? unitAxis(s.axis) : null;
      if (!dir) return;
      set = (m) => { proxy.position.copy(s.pos).addScaledVector(dir, m); };
    }
    const box = { kind: rotate ? 'rotate' : 'move', x: cursor.x, y: cursor.y, open: true, // ready to type at once (Edgar)
      apply: (v: number) => { set(v); proxy.updateMatrixWorld(); applyProxy(); store.endMerge(); typeBox.value = null; } } as const;
    if (!ask) { typeBox.value = box; return; }
    // the copy left behind takes the original's place inside, so the dragged one can go free
    duplicateAsk.value = { holders: ask.holders, pick: (where) => {
      if (where === 'outside') { store.commit('Duplicate', (d) => release(d, ask.dragged, ask.standIn), { amend: true }); reHandles(); }
      typeBox.value = box;
    } };
  });
  // three.js drags in a plane through the handles, so take them off the snapped object before each move
  let unsnapped: THREE.Vector3 | null = null;
  dom.addEventListener('pointermove', () => { if (unsnapped) { proxy.position.copy(unsnapped); proxy.updateMatrixWorld(); helper.updateMatrixWorld(true); } }, { capture: true });
  handles.addEventListener('objectChange', () => {
    if (tool.value === 'pivot' && handles.dragging && String(handles.axis).length > 1) { // a square or the middle, not an arrow
      unsnapped = proxy.position.clone();
      const at = objectSnap(unsnapped.toArray() as Vec3);
      if (at) proxy.position.fromArray(at);
      showCross(at && screenOf(at), !!at);
    }
    if (tool.value === 'scale') { if (start?.surface) dragScale(start); return; }
    if (handles.dragging && start) {
      const rotate = handles.mode === 'rotate';
      const value = rotate ? THREE.MathUtils.radToDeg((handles as any).rotationAngle) : proxy.position.distanceTo(start.pos);
      transformLive.value = { kind: rotate ? 'rotate' : 'move', value, x: cursor.x, y: cursor.y };
    }
    applyProxy();
  });
  // Several selected items move together, the locked ones stay. The handles stand in the middle of their anchor points.
  const movable = () => { const ids = new Set(store.selection.value); return (actions.allItems() as Posed[]).filter((x) => ids.has(x.id) && !isLocked(store.project.value, x.id)); };
  const middle = (xs: Posed[]) => xs.map(pivotWorld).reduce((a, b) => a.map((v, i) => v + b[i] / xs.length) as Vec3, [0, 0, 0] as Vec3);
  function applyProxy() {
    if (store.selection.value.length > 1) {
      const xs = movable(), from = xs.length && middle(xs);
      if (from) store.commit('Move', (d) => moveItems(d, xs.map((x) => x.id), proxy.position.toArray().map((v, i) => v - from[i]) as Vec3), { merge: 'handle:several' });
      return;
    }
    const id = store.selection.value[0];
    const item = id && find(id);
    if (!item) return;
    const pos = proxy.position.toArray() as Vec3; // the handles sit on the anchor point
    const merge = `handle:${id}:${tool.value}`;
    // an effector's anchor point is its centre / mirror plane / line origin: moving it leaves the sources where they are
    if (tool.value === 'pivot' && 'effect' in item) return store.commit('Move effector centre', (d) => { const x = d.effectors.find((y) => y.id === id); if (x) x.position = pos; }, { merge });
    if (tool.value === 'pivot') return store.commit('Move anchor point', (d) => { const x = findPosed(d, id); if (x) setPivotWorld(x, pos); }, { merge });
    const turning = handles.mode === 'rotate';
    const rot: Vec3 = [proxy.rotation.x, proxy.rotation.y, proxy.rotation.z];
    const q = turning ? proxy.quaternion : new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(matrixOf(item)));
    const origin = originForPivot(item, pos, q);
    if ('type' in item || 'effect' in item || 'componentId' in item || 'a' in item || ('kind' in item && isStructure(item.kind))) { // nodes, effectors, instances and structures carry what hangs from them
      store.commit(turning ? 'Rotate' : 'Move', (d) => moveNode(d, id, origin, turning ? rot : undefined), { merge });
      return;
    }
    commit(id, (x: any) => {
      x.position = origin;
      if (!turning) return;
      if ('pan' in x) { x.tilt = rot[0]; x.pan = rot[1]; x.roll = rot[2]; }
      else if ('rotation' in x) x.rotation = rot;
    }, merge);
  }

  function commit(id: string, fn: (x: any) => void, merge: string) {
    store.commit('Move', (d) => {
      const x = [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras].find((y) => y.id === id);
      if (x) fn(x);
    }, { merge });
  }

  function syncHandles() {
    const ids = store.selection.value, several = ids.length > 1 && tool.value === 'move' && typeof vp.view.value !== 'object' ? movable() : [], item = ids.length === 1 ? find(ids[0]) : null;
    const s = store.project.value.settings.snap;
    const canRotate = item && ('pan' in item || 'rotation' in item || 'effect' in item);
    const canPivot = item && ('pivot' in item || 'params' in item || 'pan' in item || 'type' in item || 'componentId' in item || 'effect' in item);
    const want = item && ('position' in item || 'a' in item) && (tool.value === 'move' || (tool.value === 'rotate' && canRotate) || (tool.value === 'scale' && canScale(item)) || (tool.value === 'pivot' && canPivot)) && typeof vp.view.value !== 'object';
    if (!(want ? !isLocked(store.project.value, ids[0]) : several.length) || pickFilter.value === 'part' || selectMany.value || looking()) // no handles over the next part to pick
      { if (handles.object) handles.detach(); return; }
    handles.camera = vp.camera;
    handles.setMode(tool.value === 'rotate' || tool.value === 'scale' ? tool.value : 'translate');
    handles.setSpace(gizmoSpace.value);
    handles.setTranslationSnap(s.on ? s.move : null);
    handles.setRotationSnap(s.on ? THREE.MathUtils.degToRad(s.rotateDeg) : null);
    if (!handles.dragging) {
      proxy.position.fromArray(item ? pivotWorld(item) : middle(several));
      if (!item) proxy.rotation.set(0, 0, 0);
      else if ('pan' in item) proxy.rotation.set(item.tilt, item.pan, item.roll, 'YXZ');
      else if ('rotation' in item) proxy.rotation.set(...((item.rotation as Vec3 | undefined) ?? [0, 0, 0]), 'XYZ');
      else proxy.rotation.set(0, 0, 0);
      proxy.scale.fromArray(tool.value === 'scale' ? (item as Surface).scale ?? [1, 1, 1] : [1, 1, 1]);
      proxy.updateMatrixWorld();
    }
    if (handles.object !== proxy) handles.attach(proxy);
  }
  store.subscribe(syncHandles);
  effect(() => { void gizmoSpace.value; syncHandles(); });
  effect(() => { // say why no scale handles show
    const ids = store.selection.value;
    if (tool.value === 'scale' && !selectMany.value) untracked(() => {
      if (ids.length && !(ids.length === 1 && canScale(find(ids[0])))) toast('Scale works on one surface or model at a time. If it is in a group, pick it in the Scene list.');
    });
  });
  vp.onFrame(() => { if (handles.camera !== vp.camera) syncHandles(); });
  // ---- sliders under the rotate handles: the same turn as dragging that ring, from where the slide started ----
  let turnFrom: THREE.Quaternion | null = null;
  const aimed = () => proxy.rotation.order === 'YXZ'; // a projector: pan, tilt and roll, and more roll is a turn about -Y
  function turn(axis: 'x' | 'y' | 'z', deg: number) { // axis and direction as the person sees them, Z up
    if (!handles.object || handles.mode !== 'rotate') return;
    if (!turnFrom) { turnFrom = proxy.quaternion.clone(); vp.sync.showTint(false); }
    handles.axis = ({ x: 'X', y: 'Z', z: 'Y' } as const)[axis]; // lights up its ring
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(+(axis === 'x'), +(axis === 'z'), axis === 'y' ? (aimed() ? 1 : -1) : 0), THREE.MathUtils.degToRad(deg));
    proxy.quaternion.copy(gizmoSpace.value === 'local' ? turnFrom.clone().multiply(q) : q.multiply(turnFrom));
    applyProxy();
  }
  function endTurn() { if (!turnFrom) return; turnFrom = null; vp.sync.showTint(true); handles.axis = null; store.endMerge(); syncHandles(); }
  const angles = () => { const { x, y, z } = proxy.rotation;
    return (aimed() ? [x, z, y] : rotToUp([x, y, z])).map((v) => Math.round(THREE.MathUtils.radToDeg(v) * 10) / 10 || 0) as Vec3; };
  vp.onFrame(() => {
    let at: typeof ringsAt.value = null;
    if (handles.object && handles.mode === 'rotate') {
      const b = dom.getBoundingClientRect(), [x, y] = screenOf(proxy.position.toArray() as Vec3);
      at = { x: Math.round(Math.min(b.right, Math.max(b.left, x))), y: Math.round(Math.min(b.bottom, Math.max(b.top, y + b.height * 0.187 /* just under the outer ring: three.js keeps the handles the same size on screen */))), deg: angles() };
    }
    if (JSON.stringify(at) !== JSON.stringify(ringsAt.value)) ringsAt.value = at;
  });
  // split view: each pane draws the handles at its own scale; none in lens and seat views
  vp.onPane((camera, view) => { handles.camera = camera; handles.getHelper().visible = !!handles.object && typeof view !== 'object'; });
  const reHandles = () => syncHandles();

  // ---- pointer: select, measure, aim ----
  // A finger or the Pencil drawing a line with Measure or Tape, or moving an end by its grip (below, "by finger or Pencil").
  type Stroke = { id: number; pen: boolean; x: number; y: number; at: { clientX: number; clientY: number }; picture: HTMLCanvasElement; moved?: boolean; drawn?: boolean; grip?: { id: string; end: 'a' | 'b'; guide?: 'line' | 'point'; dir?: Vec3; dx: number; dy: number } }; // drawn: the first point is this stroke's own
  let stroke: Stroke | null = null, made: string | null = null; // made: the last line drawn, until another tool is chosen
  let down: { x: number; y: number; id?: string; part?: boolean } | null = null;

  // ---- image bounds: hover an edge or corner of a selected projector's image and drag to zoom ----
  // depth set: grabbed on the beam's rectangle in the air (where the centre ray lands), dragged in that plane
  type EdgeGrab = { id: string; side: number; corner: boolean; depth?: number };
  let edgeHover: EdgeGrab | null = null, edgeDrag: EdgeGrab | null = null;
  function findEdge(e: PointerEvent): EdgeGrab | null {
    if (looking() || selectMany.value) return null;
    const cursor: [number, number] = [e.clientX, e.clientY];
    for (const id of store.selection.value) {
      if (isLocked(store.project.value, id)) continue;
      const fr = vp.sync.frameOf(id);
      if (fr) { // the beam's rectangle: corners first, then sides (0 bottom, 1 right, 2 top, 3 left)
        const sc = fr.corners.map((c) => screenOf(c));
        if (sc.some((c) => Math.hypot(c[0] - cursor[0], c[1] - cursor[1]) < 12)) return { id, side: 0, corner: true, depth: fr.depth };
        for (let side = 0; side < 4; side++) {
          const a = fr.corners[side], b = fr.corners[(side + 1) % 4];
          if (nearestOnSegments([[{ screen: sc[side], world: a }, { screen: sc[(side + 1) % 4], world: b }]], cursor, 7)) return { id, side, corner: false, depth: fr.depth };
        }
      }
      const segs = vp.sync.outlineOf(id);
      if (!segs.length) continue;
      let best: { side: number; d: number } | null = null;
      for (const sg of segs) {
        const a = screenOf(sg.a), b = screenOf(sg.b);
        const q = nearestOnSegments([[{ screen: a, world: sg.a }, { screen: b, world: sg.b }]], cursor, 8);
        if (q) { const d = Math.hypot(...(screenOf(q).map((v, i) => v - cursor[i]) as [number, number])); if (!best || d < best.d) best = { side: sg.side, d }; }
      }
      if (!best) continue;
      // near a corner: the first point of a side is a corner of the image
      const corner = [0, 1, 2, 3].some((side) => { const first = segs.find((sg) => sg.side === side); if (!first) return false; const c = screenOf(first.a); return Math.hypot(c[0] - cursor[0], c[1] - cursor[1]) < 14; });
      return { id, side: best.side, corner };
    }
    return null;
  }
  const CURSOR = ['ns-resize', 'ew-resize', 'ns-resize', 'ew-resize'];
  // ---- the "+" where an image centre lands: hover highlights it, drag it over a surface to aim, click for the pop-out
  let aimHover: string | null = null, aimDrag: { id: string; x: number; y: number; moved: boolean } | null = null;
  function findAim(e: PointerEvent) {
    if (looking() || selectMany.value || (pickFilter.value !== 'all' && pickFilter.value !== 'projector')) return null; // clicking a "+" selects its projector
    for (const p of store.project.value.projectors) {
      const c = vp.sync.centreOf(p.id);
      if (c && p.visible !== false) { const s = screenOf(c.point); if (Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 14) return p.id; }
    }
    return null;
  }
  dom.addEventListener('pointermove', (e) => {
    if (edgeDrag) return dragEdge(e);
    if (aimDrag) {
      if (Math.hypot(e.clientX - aimDrag.x, e.clientY - aimDrag.y) > 4) aimDrag.moved = true;
      const h = aimDrag.moved && !isLocked(store.project.value, aimDrag.id) ? surfaceHit(e) : null; // a locked projector keeps its aim
      if (h) actions.aimPointTo(aimDrag.id, h.point, `aim:${aimDrag.id}`);
      return;
    }
    if (e.buttons || measuring() || handles.axis) return;
    edgeHover = findEdge(e);
    aimHover = edgeHover ? null : findAim(e);
    vp.sync.setAimHover(aimHover);
    dom.style.cursor = edgeHover ? (edgeHover.corner ? 'nwse-resize' : CURSOR[edgeHover.side]) : aimHover ? 'grab' : '';
  });
  function dragEdge(e: PointerEvent) {
    const d = edgeDrag!, p = store.project.value.projectors.find((x) => x.id === d.id), c = vp.sync.centreOf(d.id);
    if (!p || (!c && d.depth == null)) return;
    // the cursor where it meets a surface (else the plane square to the lens axis through the image centre),
    // seen from the lens: x, y at 1 m, the frustum's own units
    const b = basis(p), f = frustumAtUnit(p);
    const n = new THREE.Vector3(...b.forward), z0 = d.depth ?? new THREE.Vector3(...c!.point).sub(new THREE.Vector3(...p.position)).dot(n);
    const onSurface = d.depth == null ? surfaceHit(e)?.point : undefined;
    const hit = onSurface ? new THREE.Vector3(...onSurface)
      : ray(e).ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...p.position).addScaledVector(n, z0)), new THREE.Vector3());
    if (!hit) return;
    const rel = hit.sub(new THREE.Vector3(...p.position)), z = rel.dot(n);
    if (z <= 1e-6) return;
    const x = rel.dot(new THREE.Vector3(...b.right)) / z, y = rel.dot(new THREE.Vector3(...b.up)) / z;
    const cx = (f.left + f.right) / 2, cy = (f.bottom + f.top) / 2, hw = (f.right - f.left) / 2, hh = (f.top - f.bottom) / 2;
    const wFromX = Math.abs(x - cx), wFromY = Math.abs(y - cy) * hw / hh; // wanted half width
    const want = d.corner ? Math.max(wFromX, wFromY) : d.side % 2 ? wFromX : wFromY;
    if (want < 1e-3) return;
    const throwRatio = p.throwRatio * hw / want;
    store.commit('Zoom', (dr) => { const x2 = dr.projectors.find((q) => q.id === d.id); if (x2) Object.assign(x2, x2.ref.lensId === 'custom' ? { throwRatio: Math.max(0.05, throwRatio) } : clampToLens({ ...x2, throwRatio }).projector, { id: x2.id }); }, { merge: `edge:${d.id}` });
  }

  let seatClick: { x: number; y: number } | null = null;
  let rightDown: { x: number; y: number } | null = null;
  dom.addEventListener('pointerdown', (e) => {
    contextMenu.value = null; ring.value = null;
    if (e.button === 2) rightDown = { x: e.clientX, y: e.clientY };
    if (e.button !== 0 || handles.axis) return; // a handle is under the mouse: let it work
    const v = vp.view.value;
    if (typeof v === 'object' && 'seat' in v) { seatClick = { x: e.clientX, y: e.clientY }; return; } // a click in a seat view leaves it (pointerup)
    if (measuring() || stroke) return;
    if (e.altKey) return;
    if (draws(e)) { aimPop.value = null; dropBox(); down = null; if (e.isPrimary) box = { x: e.clientX, y: e.clientY, id: e.pointerId, pen: e.pointerType === 'pen' }; return; } // a second finger: a pinch, no marquee
    if (edgeHover) { edgeDrag = edgeHover; vp.orbit.enabled = false; dom.setPointerCapture(e.pointerId); down = null; return; }
    aimPop.value = null;
    if (aimHover) { aimDrag = { id: aimHover, x: e.clientX, y: e.clientY, moved: false }; vp.orbit.enabled = false; dom.setPointerCapture(e.pointerId); down = null; return; }
    press(e);
  });
  function press(e: PointerEvent) {
    if (pickFilter.value === 'part' || selectMany.value) { down = e.isPrimary ? { x: e.clientX, y: e.clientY, id: undefined } : null; return; } // on release, so a drag still turns the view; not after a pinch
    let id = pickId(e);
    while (store.open.value && id && !isInside(store.project.value, id, store.open.value)) { actions.closeComponent(); id = pickId(e); } // a click outside the open group or component closes it
    if (store.open.value && id && joinedHit(id)) { down = e.isPrimary ? { x: e.clientX, y: e.clientY, id, part: true } : null; return; } // its parts are picked on release: a drag still turns the view; not after a pinch
    down = { x: e.clientX, y: e.clientY, id };
    if (!id) return;
    // Ctrl / Cmd click adds or removes one item; Shift (or Ctrl+Shift) click adds
    const s = store.selection.value;
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      actions.select((e.ctrlKey || e.metaKey) && !e.shiftKey && s.includes(id) ? s.filter((x) => x !== id) : [...new Set([...s, id])]);
      down = null; reHandles(); return;
    }
    if (!store.selection.value.includes(id)) actions.select([id]);
    reHandles(); // clicking only selects: moving is done with the handles, so a click can't nudge anything
  }

  // ---- Select on a tablet: the marquee (scene/marquee.ts). To the right it takes what is all inside, to the left whatever it touches ----
  let box: { x: number; y: number; id: number; pen: boolean } | null = null;
  const dropBox = () => { box = null; marquee.value = null; };
  const draws = (e: PointerEvent) => tool.value === 'select' && e.pointerType !== 'mouse' && document.documentElement.classList.contains('touch');
  dom.addEventListener('pointerdown', (e) => { // before the camera's own listener
    if (box?.pen && e.pointerType === 'touch') { e.stopImmediatePropagation(); return; } // the hand that rests on the glass
    const on = draws(e);
    vp.orbit.touches.ONE = on ? null : THREE.TOUCH.ROTATE; vp.orbit.mouseButtons.LEFT = on ? null : THREE.MOUSE.PAN; // the Pencil counts as a mouse there
  }, true);
  dom.addEventListener('pointermove', (e) => {
    if (e.pointerId !== box?.id || (!marquee.value && Math.hypot(e.clientX - box.x, e.clientY - box.y) <= 10)) return;
    const b = dom.getBoundingClientRect();
    marquee.value = { x0: box.x, y0: box.y, x1: THREE.MathUtils.clamp(e.clientX, b.left, b.right), y1: THREE.MathUtils.clamp(e.clientY, b.top, b.bottom) };
  });
  dom.addEventListener('pointercancel', (e) => { if (e.pointerId === box?.id) dropBox(); });
  function takeInside({ x0, y0, x1, y1 }: NonNullable<typeof marquee.value>) {
    const b = dom.getBoundingClientRect(), X = (x: number) => ((x - b.left) / b.width) * 2 - 1, Y = (y: number) => 1 - ((y - b.top) / b.height) * 2;
    const r: Rect = [X(Math.min(x0, x1)), Y(Math.max(y0, y1)), X(Math.max(x0, x1)), Y(Math.min(y0, y1))];
    const p = store.project.value, open = store.open.value, touching = x1 < x0, got = new Map<string, boolean>(); // a group: any of it touched, or all of it inside
    for (const root of vp.sync.pickables()) {
      const at = vp.sync.idFor(root), id = at && (effectorOfCopy(at) ?? at), t = id && pickFrom([id]);
      if (!t || got.get(t) === touching || (open && (t === open || !isInside(p, t, open)))) continue;
      if (pickFilter.value === 'part') { let joined = false; root.traverse((o: THREE.Object3D) => { joined ||= !!(o as THREE.Mesh).geometry?.userData.parts; }); if (joined) continue; } // one item: its parts come out of it one tap at a time
      const c = caught(root, vp.camera, r);
      got.set(t, touching ? c !== 'out' : c === 'in');
    }
    const ids = [...got].filter(([, yes]) => yes).map(([id]) => id);
    actions.select(selectMany.value ? [...new Set([...store.selection.value, ...ids])] : ids); reHandles();
  }

  dom.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    const h = aimHover || aimPop.value ? null : surfaceHit(e); // the "+" and its pop-out hide the readout
    hover.value = h ? { point: h.point, normal: h.normal, surfaceId: h.surfaceId, x: e.clientX, y: e.clientY } : null;
  });

  dom.addEventListener('pointerup', (e) => {
    if (stroke?.id === e.pointerId) return endStroke(e);
    if (edgeDrag) { edgeDrag = null; vp.orbit.enabled = typeof vp.view.value !== 'object'; store.endMerge(); return; }
    if (aimDrag) {
      const a = aimDrag; aimDrag = null; vp.orbit.enabled = typeof vp.view.value !== 'object'; store.endMerge();
      if (!a.moved) { actions.select([a.id]); reHandles(); ring.value = { x: e.clientX, y: e.clientY, point: null, targetId: a.id, projectorId: a.id, aim: true }; }
      return;
    }
    if (box && e.pointerId === box.id) { const m = marquee.value; dropBox(); if (m) return takeInside(m); press(e); } // no marquee: a tap, which counts as a click
    if (seatClick) { const c = seatClick; seatClick = null; if (e.button === 0 && Math.hypot(e.clientX - c.x, e.clientY - c.y) <= 4) vp.leaveSeat(); return; }
    const d = down;
    down = null;
    store.endMerge();
    if (e.button !== 0) return;
    const moved = d ? Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 : false;
    if (measuring() && !handles.axis) { if (!byHand(e)) measureClick(e); return; } // a finger that is no stroke was one of a pinch
    if (altCopied) { altCopied = false; return; } // an Alt-drag on the handles made a copy: not an Alt-click aim
    if (e.altKey) { const h = surfaceHit(e); if (h) actions.aimSelectedAt(h.point); return; }
    if (pickFilter.value === 'part') { if (d && !moved && !handles.axis) { togglePart(e); reHandles(); } return; }
    if (d?.part) { if (!moved) { togglePart(e, e.shiftKey || e.ctrlKey || e.metaKey); reHandles(); } return; }
    if (selectMany.value && store.open.value) { if (d && !moved) { togglePart(e, true); reHandles(); } return; }
    if (selectMany.value) { const id = d && !moved && pickId(e); if (id) { actions.select(toggled(store.selection.value, id)); reHandles(); } return; } // a tap beside everything keeps what is picked
    if (d && !d.id && !moved && !handles.axis) { if (store.open.value) actions.closeComponent(); actions.select([]); reHandles(); }
  });
  dom.addEventListener('pointerleave', () => { hover.value = null; });

  // Right drag orbits, so the ring opens on release, and only when the mouse stayed put (Mac fires contextmenu on press).
  // double-click a group or a component copy to go into it and pick what is inside (like SketchUp); every copy of a component changes with it.
  // An effector's copy: its original.
  dom.addEventListener('dblclick', (e) => {
    if (measuring() || e.altKey || selectMany.value || pickFilter.value === 'part') return;
    const id = pickId(e), p = store.project.value;
    if (id && id !== store.open.value && canOpen(p, id)) { actions.openComponent(id); reHandles(); return; }
    const copy = pickFilter.value === 'all' ? itemsUnder(e)[0] : undefined, from = copy && effectorOfCopy(copy) === id && originalOf(p, copy);
    if (from && !onLockedLayer(p, from)) { actions.select([from]); reHandles(); }
  });
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.addEventListener('pointerup', (e) => {
    const r = rightDown;
    if (e.button !== 2 || !r) return;
    rightDown = null;
    if (Math.hypot(e.clientX - r.x, e.clientY - r.y) > 4) return;
    if (e.ctrlKey) setOrbitPoint(e); else openRing(e);
  });
  // Touch has no right button: press and hold opens the ring. Moving the finger, a second one or lifting it calls it off.
  let hold: { x: number; y: number; timer: number } | null = null;
  const letGo = () => { if (hold) clearTimeout(hold.timer); hold = null; };
  dom.addEventListener('pointerdown', (e) => {
    const second = !!hold;
    letGo();
    if (e.pointerType === 'mouse' || !e.isPrimary || second || measuring() || stroke) return;
    const open = () => {
      hold = null; seatClick = null; down = null; dropBox(); // holding in a seat view doesn't leave it, and is not a tap
      // end the touch for the camera and the handles, so a finger still sliding moves nothing behind the ring
      dom.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: e.pointerId, pointerType: e.pointerType, button: 0, clientX: e.clientX, clientY: e.clientY }));
      typeBox.value = null; // holding on a handle is not a click on it
      eatClick();
      openRing(e);
    };
    // two frames later: while a heavy scene draws, a move already made can still be waiting behind this timer
    const mine: typeof hold = hold = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (hold === mine) open(); })), 500) };
  });
  dom.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) letGo(); });
  for (const type of ['pointerup', 'pointercancel'] as const) dom.addEventListener(type, letGo);
  // Right drag turns the view about whatever is under the cursor when the drag starts (a surface, else the floor),
  // without moving the camera first (Edgar). OrbitControls only orbits its target, so the turn is done here.
  let pivot: { p: THREE.Vector3; x: number; y: number } | null = null;
  dom.addEventListener('pointerdown', (e) => {
    if (e.button !== 2 || !vp.orbit.enabled || !vp.orbit.enableRotate) return;
    const p = surfaceHit(e)?.hit.point ?? ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()) ?? vp.orbit.target.clone();
    pivot = { p: p.clone(), x: e.clientX, y: e.clientY };
    dom.setPointerCapture(e.pointerId);
  });
  dom.addEventListener('pointermove', (e) => {
    if (!pivot || !(e.buttons & 2)) return;
    const cam = vp.camera, P = pivot.p, k = 0.006 * moveSpeed.value;
    const yaw = -(e.clientX - pivot.x) * k, right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    let pitch = (e.clientY - pivot.y) * k; // drag down: the camera rises over the scene, as before
    const fwd = cam.getWorldDirection(new THREE.Vector3()), polar = Math.acos(THREE.MathUtils.clamp(-fwd.y, -1, 1)); // 0 = looking straight down
    pitch = THREE.MathUtils.clamp(pitch, polar - Math.PI + 0.02, polar - 0.02); // never over the top
    pivot.x = e.clientX; pivot.y = e.clientY;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, -pitch));
    const turn = (v: THREE.Vector3) => v.sub(P).applyQuaternion(q).add(P);
    turn(cam.position); turn(vp.orbit.target); cam.quaternion.premultiply(q);
    vp.orbit.update(); vp.invalidate();
  });
  dom.addEventListener('pointerup', (e) => { if (e.button === 2) pivot = null; });

  // Ctrl + right click: the view turns about the clicked point from now on (a surface, else the floor); the camera stays put (Edgar)
  function setOrbitPoint(e: PointerEvent) {
    const pt = surfaceHit(e)?.hit.point ?? ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!pt || typeof vp.view.value === 'object') return;
    vp.orbit.target.copy(pt); vp.camera.lookAt(pt); vp.orbit.update(); vp.invalidate();
  }
  function openRing(e: PointerEvent) {
    const id = pickId(e) ?? pickFrom(idsUnder(e), true); // on a locked layer too
    if (id && !store.selection.value.includes(id)) { actions.select(selectMany.value ? [...store.selection.value, id] : [id]); reHandles(); }
    if (!id && store.selection.value.length && !selectMany.value) { actions.select([]); reHandles(); }
    if (looking()) return;
    if (!id && e.pointerType === 'mouse') { contextMenu.value = { x: e.clientX, y: e.clientY, point: null, insert: true }; return; } // a finger gets the ring, with bigger buttons
    const h = surfaceHit(e);
    ring.value = { x: e.clientX, y: e.clientY, point: h?.point ?? null, targetId: id, ...(id && under(e)) };
  }

  // ---- measure tool: two clicks. The cursor snaps to a vertex, an object edge or a projected image edge
  // (each can be switched off), and the second point can be held on the X, Y or Z line through the first. ----
  const marker = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)),
    new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, depthTest: false, color: 0xffffff }));
  const band = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.1, gapSize: 0.06, depthTest: false }));
  const level = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.05, gapSize: 0.05, depthTest: false })); // from the reference to the end it is level with
  for (const o of [marker, band, level]) { o.layers.set(HELPER_LAYER); o.renderOrder = 20; o.visible = false; o.frustumCulled = false; vp.scene.add(o); }

  const screenOf = (w: Vec3): [number, number] => {
    const r = dom.getBoundingClientRect(), s = new THREE.Vector3(...w).project(vp.camera);
    return [((s.x + 1) / 2) * r.width + r.left, ((1 - s.y) / 2) * r.height + r.top];
  };
  // projected image outlines, per project state (rays along each image edge to the first surface they meet)
  let boundsFor: object | null = null, boundsSegs: [Vec3, Vec3][] = [];
  function imageEdges(): [Vec3, Vec3][] {
    const p = store.project.value;
    if (boundsFor === p) return boundsSegs;
    boundsFor = p; boundsSegs = [];
    for (const prj of actions.activeProjectors()) {
      const N = 24, pts: (Vec3 | null)[] = [];
      for (let side = 0; side < 4; side++) for (let i = 0; i < N; i++) {
        const t = i / N, [u, v] = [[t, 0], [1, t], [1 - t, 1], [0, 1 - t]][side];
        pts.push(vp.sync.probe(prj.position, rayDirection(prj, u, v))?.point ?? null);
      }
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 2) boundsSegs.push([a, b]); });
    }
    return boundsSegs;
  }
  let boxFor: object | null = null, boxPts: { world: Vec3; o: THREE.Object3D }[] = [];
  function modelBoxPoints() {
    if (boxFor === store.project.value) return boxPts;
    boxFor = store.project.value;
    return boxPts = vp.sync.surfaceRoots().flatMap((r) => { const bb = new THREE.Box3().setFromObject(r); return bb.isEmpty() ? [] : boxSnapPoints(bb.min.toArray() as Vec3, bb.max.toArray() as Vec3).map((world) => ({ world, o: r })); });
  }
  // an object edge: a face edge where the surface folds or ends (not a flat triangle seam)
  function isRealEdge(hit: THREE.Intersection, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3) {
    const m = a.clone().add(b).multiplyScalar(0.5), across = new THREE.Vector3().subVectors(b, a).cross(n).normalize();
    const c = new THREE.Vector3().fromBufferAttribute((hit.object as THREE.Mesh).geometry.getAttribute('position'), hit.face!.a).applyMatrix4(hit.object.matrixWorld);
    if (across.dot(c.sub(m)) > 0) across.negate(); // point away from the triangle
    const probe = vp.sync.probe(m.clone().addScaledVector(across, 0.01).addScaledVector(n, 0.05).toArray() as Vec3, n.clone().negate().toArray() as Vec3);
    return !probe || probe.distance > 0.1 || new THREE.Vector3(...probe.normal).dot(n) < 0.95;
  }
  let reach = 1; // how far a point catches, times the distance for a mouse: a finger is less exact
  // Projectors first (Edgar): the lens centre and nodal point, then the body's corners and the middles of its edges and sides.
  function projectorPoint(cursor: [number, number], not?: string): Snapped | null {
    const lens: { screen: [number, number]; world: Vec3; prj: Projector }[] = [], body: typeof lens = [];
    for (const prj of actions.activeProjectors()) {
      const at = (o: THREE.Object3D, v: THREE.Vector3) => { const w = v.applyMatrix4(o.matrixWorld).toArray() as Vec3; return { world: w, screen: screenOf(w), prj }; };
      const g = vp.sync.objectFor(prj.id)?.parent?.userData as { box?: THREE.Mesh; lens?: THREE.Mesh } | undefined;
      if (prj.id !== not) lens.push({ world: prj.position, screen: screenOf(prj.position), prj });
      for (const [m, list] of [[g?.lens, lens], [g?.box, body]] as const) {
        if (!m?.visible) continue;
        m.updateWorldMatrix(true, false);
        const bb = (m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox))!;
        if (list === lens) { const c = bb.getCenter(new THREE.Vector3()); list.push(at(m, c.clone()), at(m, c.setZ(bb.min.z))); } // middle and front of the lens (it points along −Z)
        else for (const q of boxSnapPoints(bb.min.toArray() as Vec3, bb.max.toArray() as Vec3)) list.push(at(m, new THREE.Vector3(...q)));
      }
    }
    const owner = (list: typeof lens, w: Vec3) => list.find((x) => x.world === w)!.prj;
    const l = nearestVertex(lens, cursor, 12 * reach); if (l) return { p: l, kind: 'lens', prj: owner(lens, l) };
    const b = nearestVertex(body, cursor, 12 * reach); return b && { p: b, kind: 'body', prj: owner(body, b) };
  }
  // The corner or object edge near the cursor, on the triangle that was hit.
  function cornerOrEdge(h: ReturnType<typeof surfaceHit>, cursor: [number, number], o = measureSnap.value): Snapped | null {
    const mesh = h?.hit.object as THREE.Mesh | undefined, pos = mesh?.geometry?.getAttribute('position');
    if (!h || !pos || !h.hit.face) return null;
    const vs = [h.hit.face.a, h.hit.face.b, h.hit.face.c].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh!.matrixWorld));
    const pt = (v: THREE.Vector3) => ({ world: v.toArray() as Vec3, screen: screenOf(v.toArray() as Vec3) });
    if (o.vertex) { const v = nearestVertex(vs.map(pt), cursor, 12 * reach); if (v) return { p: v, kind: 'vertex', o: mesh, normal: h.normal }; }
    if (!o.edge) return null;
    const n = new THREE.Vector3(...h.normal);
    const segs = [[0, 1], [1, 2], [2, 0]].filter(([i, j]) => isRealEdge(h.hit, vs[i], vs[j], n)).map(([i, j]) => [pt(vs[i]), pt(vs[j])] as [ReturnType<typeof pt>, ReturnType<typeof pt>]);
    const q = nearestSegment(segs, cursor, 10 * reach);
    return q && { ...q, kind: 'edge', o: mesh, normal: h.normal };
  }
  type Snapped = { p: Vec3; kind: NonNullable<typeof measureSnapKind.value>; o?: THREE.Object3D; prj?: Projector; dir?: Vec3; normal?: Vec3; axis?: 0 | 1 | 2; ref?: { p: Vec3; kind: Snapped['kind'] } }; // o / prj: what it is on; dir: along the edge or guide it is on; ref: what a point held on an axis is level with
  // The anchor point's squares: the corner, edge, middle, lens or guide the point is dragged onto, as Measure finds them.
  // Not a plain face (the drag would stick to every wall behind it), nor the projector's own lens point, which is what moves.
  function objectSnap(at: Vec3): Vec3 | null {
    const [x, y] = screenOf(at), e = { clientX: x, clientY: y }, cursor: [number, number] = [x, y], all = { ...measureSnap.value, vertex: true, edge: true };
    const near = (pts: Vec3[]) => nearestVertex(pts.map((w) => ({ world: w, screen: screenOf(w) })), cursor, 12);
    const first = projectorPoint(cursor, store.selection.value[0])?.p ?? cornerOrEdge(surfaceHit(e), cursor, all)?.p;
    if (first) return first;
    for (const [dx, dy] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) { const q = cornerOrEdge(surfaceHit({ clientX: x + dx, clientY: y + dy }), cursor, all); if (q) return q.p; }
    const guides = store.project.value.measurements.filter((m) => m.guide && vp.sync.objectFor(m.id)?.visible);
    const point = near([...modelBoxPoints().map((b) => b.world), ...guides.filter((m) => m.guide === 'point').map((m) => m.b)]);
    if (point) return point;
    const r = ray(e).ray;
    return near(guides.filter((m) => m.dir).map((m) => closestOnLine(r.origin.toArray() as Vec3, r.direction.toArray() as Vec3, m.b, m.dir!)));
  }
  function measurePoint(e: { clientX: number; clientY: number }): Snapped | null {
    const o = measureSnap.value, a = measureStart.value, on = snapPoint(e);
    if (!a || o.axis === 'free') return on;
    // hold the second point on a line through the first: level with the corner, edge, lens… under the cursor, or with a face that
    // looks along the line (as in SketchUp; not with the cursor on the line itself, over whatever is behind it), else where the cursor is
    const axis = ({ x: 0, y: 1, z: 2 } as const)[o.axis], r = ray(e).ray;
    const free = closestOnAxis(r.origin.toArray() as Vec3, r.direction.toArray() as Vec3, a, axis), s = screenOf(free);
    const face = () => Math.abs(on!.normal?.[axis] ?? 0) > 0.7 && Math.abs(on!.p[axis] - a[axis]) > 1e-3 && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) > 12;
    if (on && (on.kind !== 'surface' || face())) return { p: a.map((v, i) => (i === axis ? on.p[i] : v)) as Vec3, kind: 'axis', axis, o: on.o, prj: on.prj, ref: { p: on.p, kind: on.kind } };
    return { p: free, kind: 'axis', axis };
  }
  // A finger first looks close by, so an edge under it wins over a corner further off; then twice as far as a mouse.
  function snapPoint(e: { clientX: number; clientY: number }): Snapped | null {
    const far = reach;
    if (far > 1.5) { reach = 1.5; const q = snapNear(e); reach = far; if (q && q.kind !== 'surface') return q; }
    return snapNear(e);
  }
  function snapNear(e: { clientX: number; clientY: number }): Snapped | null {
    const o = measureSnap.value, cursor: [number, number] = [e.clientX, e.clientY];
    const pj = projectorPoint(cursor); if (pj) return pj;
    // the + where each image centre lands (Edgar)
    const marks = actions.activeProjectors().flatMap((prj) => { const w = vp.sync.centreOf(prj.id)?.point; return w ? [{ world: w, screen: screenOf(w), prj }] : []; }), plus = nearestVertex(marks, cursor, 12 * reach);
    if (plus) return { p: plus, kind: 'centre', prj: marks.find((x) => x.world === plus)!.prj };
    // tape guides: the ends of the dotted ones; the endless ones anywhere along them, below
    const shown = store.project.value.measurements.filter((x) => x.guide && x.id !== stroke?.grip?.id && vp.sync.objectFor(x.id)?.visible);
    const end = nearestVertex(shown.filter((x) => x.guide === 'point').map((x) => ({ world: x.b, screen: screenOf(x.b) })), cursor, 12 * reach);
    if (end) return { p: end, kind: 'guide' };
    const h = surfaceHit(e), normal = h?.normal;
    const mesh = h?.hit.object as THREE.Mesh | undefined;
    const on = cornerOrEdge(h, cursor); if (on) return on;
    // a few pixels outside an edge still counts as on it: look for the surface just beside the cursor
    if (o.vertex || o.edge) for (const [x, y] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) {
      const q = cornerOrEdge(surfaceHit({ clientX: e.clientX + x * reach, clientY: e.clientY + y * reach }), cursor); if (q) return q;
    }
    // corners and edge / side middles of each model's bounding box (Edgar), with the Corners switch
    if (o.vertex) { const pts = modelBoxPoints(), q = nearestVertex(pts.map(({ world }) => ({ world, screen: screenOf(world) })), cursor, 12 * reach); if (q) return { p: q, kind: 'box', o: pts.find((x) => x.world === q)!.o, normal }; }
    const r = ray(e).ray, from = r.origin.toArray() as Vec3, way = r.direction.toArray() as Vec3;
    for (const x of shown) if (x.dir) {
      const q = closestOnLine(from, way, x.b, x.dir), s = screenOf(q);
      if (Math.hypot(s[0] - cursor[0], s[1] - cursor[1]) < 10 * reach) return { p: q, kind: 'guide', dir: x.dir, normal };
    }
    if (o.bounds) {
      const q = nearestSegment(imageEdges().map(([x, y]) => [{ world: x, screen: screenOf(x) }, { world: y, screen: screenOf(y) }]), cursor, 10 * reach);
      if (q) return { ...q, kind: 'bounds', normal };
    }
    return h ? { p: h.point, kind: 'surface', o: mesh, normal } : null;
  }

  // ---- tape: pull from an edge for an endless dotted guide beside it, or from a point for a dotted line to where it ends,
  // like SketchUp's. Click or type the length; it works in empty space too. ----
  let pull: Snapped | null = null, pullTo: Vec3 | null = null; // where the tape started, and where it ends now
  let preview: THREE.Group | null = null;
  const taping = () => (stroke?.grip ? !!stroke.grip.guide : tool.value === 'tape');
  const planeHit = (e: { clientX: number; clientY: number }, at: Vec3, n: Vec3): Vec3 | null =>
    ray(e).ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...n), new THREE.Vector3(...at)), new THREE.Vector3())?.toArray() as Vec3 ?? null;
  function tapePoint(e: { clientX: number; clientY: number }): Snapped | null {
    const a = measureStart.value, m = measurePoint(e);
    if (!a || !pull) { const p = m ? null : planeHit(e, [0, 0, 0], [0, 1, 0]); return m ?? (p && { p, kind: 'free' }); } // nothing there: the floor
    if (m && m.kind !== 'surface') return m;
    // straight along X, Y or Z when the cursor is close to that line
    const r = ray(e).ray, from = r.origin.toArray() as Vec3, way = r.direction.toArray() as Vec3;
    let near: Snapped | null = null, best = 9;
    for (const k of [0, 1, 2] as const) {
      const q = closestOnAxis(from, way, a, k), s = screenOf(q), d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY);
      if (d < best && Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) > 1e-3 && !(pull.dir && Math.abs(pull.dir[k]) > 0.999)) { best = d; near = { p: q, kind: 'axis', axis: k }; }
    }
    if (near) return near;
    if (m && (!pull.dir || m.o === pull.o)) return m; // a guide beside an edge stays on the face it was pulled from
    const n = pull.normal ?? [0, 1, 0], view = vp.camera.getWorldDirection(new THREE.Vector3());
    const edgeOn = Math.abs(r.direction.dot(new THREE.Vector3(...n))) < 0.05;
    const p = (!edgeOn && planeHit(e, a, n)) || planeHit(e, a, view.toArray() as Vec3);
    return p && { p, kind: 'free' };
  }
  const guideOf = (id: string, a: Vec3, b: Vec3): Measurement => ({ id, a, b, guide: pull?.dir ? 'line' : 'point', ...(pull?.dir && { dir: pull.dir }) });
  function clearPreview() { preview?.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); (x.material as THREE.Material | undefined)?.dispose(); }); preview?.removeFromParent(); preview = null; }
  function showPull(m: Snapped | null) {
    clearPreview();
    const a = taping() ? measureStart.value : null;
    if (!a || !pull) { pull = null; pullTo = null; return; }
    if (m) pullTo = tapeEnd(a, m.p, pull.dir);
    if (!pullTo || Math.hypot(pullTo[0] - a[0], pullTo[1] - a[1], pullTo[2] - a[2]) < 1e-6) return;
    preview = createGuideGizmo({ ...guideOf('', a, pullTo), ...(m?.axis !== undefined && { color: Object.values(AXIS_COLOUR)[m.axis] }) });
    delete preview.userData.pickId;
    vp.scene.add(preview);
  }
  const dropPull = () => { measureStart.value = null; picked = []; clicks.value = 0; angleLive.value = null; protractor.group.visible = false; measureLive.value = measureLevel.value = null; band.visible = marker.visible = level.visible = false; showPull(null); vp.invalidate(); };
  // The box to type a length in: open as soon as the tape starts, and again after it ends to correct it.
  function tapeBox(e: { clientX: number; clientY: number }) {
    const done = (b: Vec3 | null) => { if (b) finishTape(b); else toast('Move the mouse to show the direction, then type the length.'); };
    typeBox.value = { kind: 'tape', x: e.clientX, y: e.clientY, open: true, hint: measureLive.value ?? undefined, cancel: dropPull,
      apply: (v) => { const a = measureStart.value; if (a && v) done(pullTo && atLength(a, pullTo, v)); } };
  }
  function finishTape(b: Vec3, e?: { clientX: number; clientY: number }) {
    const a = measureStart.value!, id = newId('gde');
    if (!atLength(a, b, 1)) return; // no length yet
    addMeasure('Tape guide', 'Guides', guideOf(id, a, b), `tape:${id}`);
    dropPull(); typeBox.value = null;
    if (e) lengthBox(id, a, b, e);
  }
  // Types the length of a guide that is there.
  function lengthBox(id: string, a: Vec3, b: Vec3, e: { clientX: number; clientY: number }) {
    typeBox.value = { kind: 'tape', x: e.clientX, y: e.clientY, open: true, hint: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      apply: (v) => { const to = v ? atLength(a, b, v) : null; if (to) store.commit('Tape guide', (d) => { const x = d.measurements.find((y) => y.id === id); if (x) x.b = to; }, { merge: `tape:${id}` }); store.endMerge(); typeBox.value = null; } };
  }
  // ---- Angle: the corner, a point on the first side, one on the second, with a protractor as SketchUp's. Arc length: the two ends,
  // then a point of the curve between them. ----
  let picked: Snapped[] = [], planeOf: { n: Vec3; loose: boolean } = { n: [0, 1, 0], loose: true }; // loose: the corner was caught on a corner or an edge, so the plane turns to what the sides are caught on
  const protractor = createProtractor(); vp.scene.add(protractor.group);
  const three = () => tool.value === 'angle' || tool.value === 'arc', UP: Vec3 = [0, 1, 0];
  const caughtOn = (m: Snapped | null): m is Snapped => !!m && m.kind !== 'surface' && m.kind !== 'free';
  const unit = (d: Vec3 | null) => d && normalize(d), FACES: Record<'x' | 'y' | 'z', Vec3> = { x: [1, 0, 0], y: UP, z: [0, 0, 1] };
  // What the protractor faces with this under the cursor.
  function facing(m: Snapped | null, held: boolean): { n: Vec3; loose: boolean } {
    const fixed = measureSnap.value.plane; if (fixed !== 'auto') return { n: FACES[fixed], loose: false };
    const [c, p] = picked;
    if (held) return { n: planeOf.n, loose: false };
    if (!c) return m?.kind === 'surface' && m.normal ? { n: m.normal, loose: false } : { n: UP, loose: true };
    if (!planeOf.loose) return planeOf;
    const on = (d: Vec3, n: Vec3) => Math.abs(dot(d, n)) < 2e-3 * Math.max(1, length(d)), side = p && sub(p.p, c.p), to = m && sub(m.p, c.p);
    if (m?.kind === 'surface' && m.normal && on(to!, m.normal) && (!side || on(side, m.normal))) return { n: m.normal, loose: true }; // flat on the face the corner belongs to
    const d = side ?? (caughtOn(m) ? to! : null), view = vp.camera.getWorldDirection(new THREE.Vector3()).toArray() as Vec3;
    if (side && caughtOn(m)) { const over = across(side, to!); if (length(over) > 1e-4 * length(side) * length(to!) && length(over)) return { n: normalize(over), loose: true }; }
    if (!d || length(d) < 1e-6) return { n: UP, loose: true };
    const along = normalize(d), lying = flat(UP, along); // as flat as the first side lets it
    return { n: normalize(lying && length(lying) > 0.02 ? lying : flat(c.normal ?? view, along) ?? flat(view, along) ?? UP), loose: true };
  }
  const zeroOf = (n: Vec3): Vec3 => normalize(([[1, 0, 0], [0, 0, 1], UP] as Vec3[]).map((x) => flat(x, n)).find((x) => x && length(x) > 0.5)!);
  // The point under the cursor on the protractor's plane. Close to the middle it takes the marks of 15 degrees, further out tenths.
  function sideAt(e: Point, m: Snapped | null, n: Vec3): Vec3 | null {
    const c = picked[0].p, p = picked[1]?.p;
    const q = (!caughtOn(m) && planeHit(e, c, n)) || (m && onPlane(m.p, c, n)); if (caughtOn(m)) return q;
    const from = p ?? add(c, zeroOf(n)), d = q && length(sub(q, c)); if (!q || !d) return null;
    const near = Math.hypot(...screenOf(c).map((v, i) => v - [e.clientX, e.clientY][i])) < PROTRACTOR * uiScale.value, t = turnOf(c, from, q, n), square = Math.round(t / 90) * 90;
    const to = near ? Math.round(t / 15) * 15 : !p && Math.abs(t - square) < 2 ? square : Math.round(t * 10) / 10, x = unit(flat(sub(from, c), n));
    return x && add(c, turned(x, n, to).map((v) => v * d) as Vec3);
  }
  const spot = (e: Point): Snapped | null => { const m = snapPoint(e), p = m ? null : planeHit(e, [0, 0, 0], UP); return m ?? (p && { p, kind: 'free' }); }; // nothing there: the floor
  // A point of a round wall's face counts at the height of two ends that are level.
  function between(m: Snapped): Vec3 { const [a, b] = picked, k = m.normal; return m.kind === 'surface' && k && Math.abs(k[1]) < 0.3 && Math.abs(a.p[1] - b.p[1]) < 1e-3 ? [m.p[0], a.p[1], m.p[2]] : m.p; }
  const sweep = (c: Vec3, p: Vec3, n: Vec3, turn: number) => angleLine(c, p, n, 1.15 * PROTRACTOR * worldPx(vp.renderer, vp.camera, c), turn);
  let live: { q: Vec3 | null; n: Vec3; loose: boolean; m: Snapped | null } | null = null;
  function look3(e: Point) {
    const m = spot(e), held = 'shiftKey' in e && !!e.shiftKey;
    if (tool.value === 'arc' || !picked.length) { const f = tool.value === 'arc' ? planeOf : facing(m, held); return live = { ...f, m, q: m && (picked.length === 2 ? between(m) : m.p) }; }
    const f = facing(m, held);
    return live = { ...f, m, q: sideAt(e, m, f.n) };
  }
  function showThree(e: Point | null) {
    const now = e ? look3(e) : null, [c, p] = picked, q = now?.q ?? null, m = now?.m ?? null, caught = caughtOn(m);
    measureSnapKind.value = m?.kind ?? null; measureLevel.value = null; clicks.value = picked.length;
    crossSnap.value = caught ? screenOf(m.p) : null;
    showCross(e ? (caught ? screenOf(m.p) : [e.clientX, e.clientY]) : null, caught); dom.style.cursor = 'none';
    clearPreview(); band.visible = marker.visible = level.visible = false; measureLive.value = angleLive.value = null;
    const dotted = (a: Vec3, b: Vec3) => { if (length(sub(a, b)) > 1e-6) (preview ??= new THREE.Group()).add(createGuideGizmo({ id: '', a, b, guide: 'point' }, false)); };
    if (tool.value === 'arc') {
      protractor.group.visible = false;
      if (c && !p && q) { dotted(c.p, q); measureLive.value = length(sub(q, c.p)); }
      const line = p && q && curveLine(c.p, q, p.p);
      if (line) { preview = new THREE.Group().add(createMeasureGizmo({ id: '', ...line })); measureLive.value = arcLength(line.arc); } else if (p) dotted(c.p, p.p);
    } else {
      const at = c?.p ?? q, n = now?.n ?? planeOf.n, turn = p && q ? turnOf(c.p, p.p, q, n) : 0;
      if (at) {
        const k = n.findIndex((v) => Math.abs(v) > 0.999), from = p ? flat(sub(p.p, at), n) : null;
        protractor.set(at, n, from ?? zeroOf(n), k < 0 ? '#f2f2f2' : Object.values(AXIS_COLOUR)[k], turn, angleColor.value);
      } else protractor.group.visible = false;
      if (p) dotted(c.p, onPlane(p.p, c.p, n));
      if (c && q) dotted(c.p, q);
      if (p && q) { angleLive.value = Math.abs(turn); if (e && !stroke) angleBox(e, turn); }
    }
    if (preview) { preview.traverse((o) => { delete o.userData.pickId; }); vp.scene.add(preview); }
    loupe.value = stroke && e ? { at: caught ? screenOf(m.p) : [e.clientX, e.clientY], finger: [stroke.at.clientX, stroke.at.clientY], from: c ? screenOf(c.p) : null, to: c && q ? screenOf(q) : null, picture: stroke.picture } : null;
    vp.invalidate();
  }
  // Types the degrees, while the second side still follows the cursor.
  function angleBox(e: Point, turn: number) {
    typeBox.value = { kind: 'angle', x: e.clientX, y: e.clientY, open: true, hint: Math.abs(turn), cancel: dropPull, apply: (v) => finishAngle(v * (turn < 0 ? -1 : 1)) };
  }
  // A side or an end remembers what it is on, as the ends of a dimension do.
  const tieOf = (m: Snapped | null, at: Vec3) => (m && length(sub(m.p, at)) < 1e-4 ? anchorOf({ ...m, p: at }) : anchorOf({ p: at, kind: 'free' }));
  function finishAngle(turn: number, second?: MeasureAnchor, e?: Point) {
    const [c, p] = picked, n = live?.n ?? planeOf.n, first = p && onPlane(p.p, c.p, n), line = p && Math.abs(turn) >= 0.05 && Math.abs(turn) <= 360 && sweep(c.p, first, n, turn);
    if (!line) { toast('An angle is more than 0 and at most 360 degrees.'); return; }
    const id = newId('ang'), merge = `angle:${id}`, c0 = tieOf(c, c.p), a0 = tieOf(p, first);
    dropPull(); typeBox.value = null; dimensionsOn.value = true;
    if (measureSnap.value.guide) addMeasure('Angle', 'Guides', { id: newId('gde'), a: c.p, b: c.p, guide: 'line', dir: normalize(sub(line.b, line.arc.c)), of: id }, merge);
    addMeasure('Angle', 'Measurements', { id, ...line, ...(a0 && { aAt: a0 }), ...(second && { bAt: second }), ...(c0 && { cAt: c0 }) }, merge);
    if (!e) return;
    const way = Math.sign(turn) || 1; // type it again to correct it
    typeBox.value = { kind: 'angle', x: e.clientX, y: e.clientY, open: true, hint: Math.abs(turn), apply: (v) => {
      const next = Math.abs(v) >= 0.05 && Math.abs(v) <= 360 && sweep(c.p, first, n, v * way); if (!next) return void toast('An angle is more than 0 and at most 360 degrees.');
      store.commit('Angle', (d) => { const x = d.measurements.find((y) => y.id === id); if (x) { Object.assign(x, next); delete x.bAt; } }, { merge }); store.endMerge(); typeBox.value = null; } };
  }
  function threeClick(e: Point) {
    const { m, q, n, loose } = look3(e); if (!q) return;
    if (!picked.length) { picked = [{ ...m!, p: q }]; planeOf = { n, loose }; measureStart.value = q; }
    else if (length(sub(q, picked[0].p)) < 1e-6) return; // the same point twice
    else if (picked.length === 1) { picked.push({ ...(m ?? { kind: 'free' }), p: q }); if (tool.value === 'angle') planeOf = { n, loose }; }
    else if (tool.value === 'angle') return finishAngle(turnOf(picked[0].p, picked[1].p, q, n), tieOf(m, q), e);
    else {
      const [a, b] = picked, line = curveLine(a.p, q, b.p); if (!line) { toast('Click a point of the curve between its two ends.'); return; }
      const [aAt, bAt, cAt] = [tieOf(a, a.p), tieOf(b, b.p), tieOf(m, q)];
      dropPull(); dimensionsOn.value = true;
      return addMeasure('Arc length', 'Measurements', { id: newId('arc'), ...line, ...(aAt && { aAt }), ...(bAt && { bAt }), ...(cAt && { cAt }) });
    }
    showMeasureCursor(e);
  }
  // Arrow keys turn the protractor as in SketchUp: right X, left Y, up Z, the same again or down lets it choose. Ctrl, pressed and let go alone: with or without a guide.
  let ctrl = false;
  window.addEventListener('keydown', (e) => {
    ctrl = e.key === 'Control' && !e.repeat && tool.value === 'angle';
    const to = ({ ArrowRight: 'x', ArrowLeft: 'z', ArrowUp: 'y', ArrowDown: 'auto' } as const)[e.key], at = document.activeElement as HTMLInputElement | null;
    if (tool.value !== 'angle' || !to || e.metaKey || e.ctrlKey || e.altKey || (at && at !== document.body && !(at.closest('.type-box') ? !at.value : at.closest('.toolbar [role=radio]')))) return;
    e.preventDefault(); e.stopPropagation();
    measureSnap.value = { ...measureSnap.value, plane: measureSnap.value.plane === to ? 'auto' : to };
  }, true);
  window.addEventListener('keyup', (e) => { if (ctrl && e.key === 'Control') measureSnap.value = { ...measureSnap.value, guide: !measureSnap.value.guide }; ctrl = false; }, true);
  window.addEventListener('pointerdown', () => { ctrl = false; }, true);
  let cursorAt: Point | null = null;
  dom.addEventListener('pointermove', (e) => { if (!e.buttons) cursorAt = e; });
  effect(() => { void measureSnap.value.plane; untracked(() => { if (tool.value === 'angle' && cursorAt && !stroke && !document.documentElement.classList.contains('touch')) showMeasureCursor(cursorAt); }); });
  // AutoCAD-like crosshair, small (Edgar chose option A): it jumps onto the snapped point; no dot or circle on top.
  const cross = document.createElement('div');
  cross.className = 'measure-cross';
  cross.innerHTML = '<svg width="56" height="56" viewBox="-28 -28 56 56"><path d="M-26 0H-5M5 0H26M0 -26V-5M0 5V26" stroke="rgba(0,0,0,0.75)" stroke-width="3"/><path d="M-26 0H-5M5 0H26M0 -26V-5M0 5V26" stroke="#fff" stroke-width="1"/><rect x="-4" y="-4" width="8" height="8" fill="none" stroke="rgba(0,0,0,0.75)" stroke-width="3"/><rect x="-4" y="-4" width="8" height="8" fill="none" stroke="#fff" stroke-width="1"/></svg>';
  document.body.append(cross);
  function showCross(at: [number, number] | null, snapped: boolean) {
    cross.classList.toggle('snap', snapped); // bright green while snapped (Edgar)
    cross.style.display = at ? 'block' : 'none';
    if (at) cross.style.transform = `translate(${at[0]}px, ${at[1]}px)`;
  }
  function showMeasureCursor(e: { clientX: number; clientY: number } | null) {
    if (three() && !stroke?.grip) return showThree(e);
    protractor.group.visible = false;
    const tape = taping(), act = measuring() || !!stroke, m = e && act ? (tape ? tapePoint(e) : measurePoint(e)) : null;
    measureSnapKind.value = m?.kind ?? null;
    measureLevel.value = m?.ref?.kind ?? null;
    // held on an axis (the X / Y / Z buttons) the crosshair stays with the mouse and jumps to references; a dot marks the end on the line
    const held = m?.kind === 'axis' && measureSnap.value.axis !== 'free';
    const seen = held ? m.ref : m, snapped = !!seen && seen.kind !== 'surface' && seen.kind !== 'free', on = !!e && act;
    crossSnap.value = on && snapped ? screenOf(seen.p) : null;
    showCross(on ? (snapped ? screenOf(seen.p) : [e.clientX, e.clientY]) : null, snapped);
    dom.style.cursor = measuring() ? 'none' : '';
    const a = measureStart.value;
    showPull(m);
    const b = tape ? a && pullTo : m?.p;
    band.visible = !!(m && a && b) && (!tape || !!pull?.dir); // the tape's own dotted line runs from the start when there is no edge
    marker.visible = !!(held && b); level.visible = !!(m?.ref && b);
    if (marker.visible) { marker.geometry.setFromPoints([new THREE.Vector3(...b!)]); (marker.material as THREE.PointsMaterial).color.set(Object.values(AXIS_COLOUR)[m!.axis!]); }
    if (level.visible) { level.geometry.setFromPoints([new THREE.Vector3(...m!.ref!.p), new THREE.Vector3(...b!)]); level.computeLineDistances(); }
    if (a && b) { band.geometry.setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]); band.computeLineDistances(); }
    measureLive.value = a && b ? Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) : null;
    if (e && tape && a && !stroke) tapeBox(e);
    loupe.value = stroke?.picture && e ? { at: snapped ? screenOf(seen.p) : [e.clientX, e.clientY], finger: [stroke.at.clientX, stroke.at.clientY], from: a && screenOf(a), to: a && b ? screenOf(b) : null, picture: stroke.picture } : null;
    vp.invalidate();
  }
  dom.addEventListener('pointermove', (e) => { if (measuring() && !e.buttons) near(e, () => showMeasureCursor(e)); }); // also the Pencil held just over the glass, on an iPad that feels it
  effect(() => { void tool.value; untracked(() => { made = null; stopStroke(); dropPull(); if (typeBox.value?.kind === 'tape' || typeBox.value?.kind === 'angle') typeBox.value = null; showMeasureCursor(null); }); });

  // ---- by finger or Pencil: press on the start, slide, lift at the end; a tap sets one end, as a click does. The round grips
  // on the ends correct them later. Two fingers move the view. ----
  type Point = { clientX: number; clientY: number };
  const byHand = (e: PointerEvent) => e.pointerType !== 'mouse' && document.documentElement.classList.contains('touch');
  function near<T>(e: PointerEvent, run: () => T): T { reach = !byHand(e) ? 1 : e.pointerType === 'pen' ? 1.3 : 2; try { return run(); } finally { reach = 1; } }
  const inFront = (w: Vec3): XY | null => (Math.abs(new THREE.Vector3(...w).project(vp.camera).z) <= 1 ? screenOf(w) : null);
  function stopStroke() {
    if (!stroke) return;
    const o = stroke.grip && vp.sync.objectFor(stroke.grip.id); if (o) o.visible = true;
    stroke = null; loupe.value = null; handles.enabled = true;
  }
  const dropStroke = () => { const own = stroke?.grip || stroke?.drawn; stopStroke(); if (own) dropPull(); showMeasureCursor(null); };
  function gripAt(e: Point) {
    const g = grips.value, m = g?.id && store.project.value.measurements.find((x) => x.id === g.id);
    if (!m) return null;
    const [d, end] = (['a', 'b'] as const).map((k) => [g[k] ? Math.hypot(g[k][0] - e.clientX, g[k][1] - e.clientY) : Infinity, k] as const).sort((x, y) => x[0] - y[0])[0];
    return d < 30 ? { id: m.id, end, guide: m.guide, dir: m.dir, dx: g[end]![0] - e.clientX, dy: g[end]![1] - e.clientY } : null;
  }
  dom.addEventListener('pointerdown', (e) => { // before the camera's own listener
    if (stroke?.pen && e.pointerType === 'touch') { e.stopImmediatePropagation(); return; } // the hand that rests on the glass
    if (!e.isPrimary) { if (stroke) dropStroke(); return; } // a pinch
    const v = vp.view.value, hand = byHand(e) && !(typeof v === 'object' && 'seat' in v), grip = hand ? gripAt(e) : null, on = hand && (measuring() || !!grip);
    const held = on || draws(e); // a marquee has the finger too
    vp.orbit.touches.ONE = held ? null : THREE.TOUCH.ROTATE; vp.orbit.mouseButtons.LEFT = held ? null : THREE.MOUSE.PAN; // the Pencil counts as a mouse there
    if (!on) return;
    typeBox.value = null;
    stroke = { id: e.pointerId, pen: e.pointerType === 'pen', x: e.clientX, y: e.clientY, at: e, picture: vp.picture(), ...(grip && { grip }) };
    if (grip) {
      const m = store.project.value.measurements.find((x) => x.id === grip.id)!, other = grip.end === 'a' ? m.b : m.a;
      measureStart.value = [...other]; handles.enabled = false; vp.sync.objectFor(m.id)!.visible = false;
      const way = m.dir && new THREE.Vector3(...m.dir).cross(new THREE.Vector3(...m.b).sub(new THREE.Vector3(...m.a))).normalize(); // a guide beside an edge stays in its plane
      pull = m.guide ? { p: other, kind: 'free', dir: m.dir, ...(way?.lengthSq() && { normal: way.toArray() as Vec3 }) } : null; pullTo = null;
    }
    near(e, () => showMeasureCursor(aimOf(e)));
  }, true);
  dom.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // else a quick stroke counts as a fling, which swallows the next tap on a button
  const aimOf = (e: Point): Point => ({ clientX: e.clientX + (stroke?.grip?.dx ?? 0), clientY: e.clientY + (stroke?.grip?.dy ?? 0) }); // a grip is not taken at its very middle: the end must not jump
  dom.addEventListener('pointermove', (e) => {
    if (stroke?.id !== e.pointerId) return;
    if (!stroke.moved && Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) <= 10) return;
    const s = stroke, first = !s.moved; s.moved = true; s.at = e;
    if (first && !s.grip && !measureStart.value) { near(e, () => measureClick({ clientX: s.x, clientY: s.y })); s.drawn = !!measureStart.value; } // nothing under the first touch: the slide looks for a start
    near(e, () => showMeasureCursor(aimOf(e)));
  });
  dom.addEventListener('pointercancel', (e) => { if (stroke?.id === e.pointerId) dropStroke(); });
  dom.addEventListener('pointerleave', (e) => { if (byHand(e) && !stroke) showMeasureCursor(null); }); // the Pencil is lifted away
  function endStroke(e: PointerEvent) {
    const s = stroke!;
    if (s.grip) {
      if (s.moved) near(e, () => endGrip(s.grip!, aimOf(e)));
      return dropStroke();
    }
    const had = !!measureStart.value, n = clicks.value;
    near(e, () => measureClick(e));
    if (had && measureStart.value && (!three() || clicks.value === n)) { dropPull(); if (s.moved) toast('Lift your finger on a surface, an edge or a corner.'); } // no end there
    stopStroke(); showMeasureCursor(null);
  }
  function endGrip(g: NonNullable<Stroke['grip']>, e: Point) {
    const from = measureStart.value!, m = g.guide ? null : measurePoint(e), to = g.guide ? pullTo : m?.p, tie = `${g.end}At` as const, on = m && anchorOf(m);
    if (!to || !atLength(from, to, 1)) return;
    store.commit(g.end === 'a' ? 'Move start' : 'Move end', (d) => {
      const x = d.measurements.find((y) => y.id === g.id); if (!x) return;
      if (x[tie]) untieEnd(d, x, tie);
      x[g.end] = to; if (on && !x.offset) x[tie] = on; // one pulled clear of its object stands beside its points: this end is free now
    });
    if (g.guide) lengthBox(g.id, ...(g.end === 'a' ? [to, from] as const : [from, to] as const), e);
  }
  vp.onFrame(() => {
    let now: typeof grips.value = null;
    const [one, more] = store.selection.value, m = !stroke && document.documentElement.classList.contains('touch') && !looking() && store.project.value.measurements.find((x) => x.id === (made ?? (more ? undefined : one)));
    if (m && !m.arc && !m.of && !isLocked(store.project.value, m.id) && vp.sync.objectFor(m.id)?.visible) now = { id: m.id, a: m.guide === 'line' ? null : inFront(m.a), b: inFront(m.b) };
    if (measuring() && !stroke && measureStart.value && document.documentElement.classList.contains('touch')) now = { start: inFront(measureStart.value) };
    if (JSON.stringify(now) !== JSON.stringify(grips.value)) grips.value = now;
  });

  let startAt: MeasureAnchor | undefined;
  // Adds a measurement or guide to its own folder in the scene list.
  function addMeasure(label: string, folderName: string, m: Measurement, merge?: string) {
    const folder = store.project.value.nodes.find((n) => n.name === folderName && n.type === 'anchor'), fid = folder?.id ?? newId('anc');
    store.commit(label, (d) => {
      if (!folder) d.nodes.push({ id: fid, name: folderName, type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true });
      d.measurements.push(onActiveLayer(d, { ...m, parentId: fid }));
    }, { merge });
    made = m.id;
  }
  // The end remembers the surface or projector it is on, and follows it.
  const anchorOf = (m: Snapped): MeasureAnchor | undefined => m.kind === 'centre' ? { id: m.prj!.id, f: [0, 0, 0], plus: true } : m.prj ? vp.sync.anchorOnProjector(m.prj, m.p) : m.o ? vp.sync.anchorAt(m.o, m.p) : vp.sync.anchorNear(m.p);
  function measureClick(e: Point) {
    if (three()) return threeClick(e);
    if (tool.value === 'tape') {
      const m = tapePoint(e);
      if (!m) return;
      if (!measureStart.value) { pull = m; pullTo = null; measureStart.value = m.p; showMeasureCursor(e); return; }
      finishTape(tapeEnd(measureStart.value, m.p, pull?.dir), e);
      return;
    }
    const m = measurePoint(e);
    if (!m) return;
    const at = anchorOf(m);
    if (!measureStart.value) { measureStart.value = m.p; startAt = at; return; }
    const a = measureStart.value;
    if (!atLength(a, m.p, 1)) return; // the same point twice
    measureStart.value = null;
    showMeasureCursor(e);
    dimensionsOn.value = true; // a new one is never drawn out of sight
    addMeasure('Measure', 'Measurements', { id: newId('msr'), a, b: m.p, ...(startAt && { aAt: startAt }), ...(at && { bAt: at }) });
  }

  // ---- keyboard ----
  window.addEventListener('paste', (e) => {
    const floor = oneFloor(store); if (!floor || typing() || document.querySelector('.overlay')) return; // an open window has its own paste
    e.preventDefault();
    const f = [...e.clipboardData?.files ?? []].find((x) => x.type.startsWith('image/'));
    if (f) void actions.planPicture(floor.id, f); else actions.paste();
  });
  // The other keys can be changed: core/keys.ts, ui/run-keys.ts.
  window.addEventListener('keydown', (e) => { // Enter goes into the selected group or component, like SketchUp; a button in focus keeps its own Enter
    const [id, more] = store.selection.value, at = document.activeElement;
    if (e.key !== 'Enter' || e.repeat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !id || more || (at && at !== document.body) || measuring() || document.querySelector('.overlay') || !canOpen(store.project.value, id)) return;
    actions.openComponent(id); reHandles();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || typing()) return;
    selectMany.value = false;
    if (store.open.value && !store.selection.value.length) { actions.closeComponent(); reHandles(); } // Esc leaves an open group or component
    else if (three() && measureStart.value) { dropPull(); showMeasureCursor(null); } // starts over
    else { actions.select([]); measureStart.value = null; contextMenu.value = null; tool.value = measuring() ? 'move' : tool.value; reHandles(); }
  });

  // ---- WASD: fly the camera (and its orbit point) forward / left / back / right; Shift is faster ----
  const held = new Set<string>();
  window.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (!typing() && !e.metaKey && !e.ctrlKey && !e.altKey && 'wasd'.includes(k) && k.length === 1) held.add(k); if (e.shiftKey) held.add('shift'); });
  window.addEventListener('keyup', (e) => { held.delete(e.key.toLowerCase()); if (!e.shiftKey) held.delete('shift'); });
  window.addEventListener('blur', () => held.clear());
  let last = performance.now();
  vp.onFrame(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (stick.x || stick.y) vp.turnSeat(-stick.x * 1.4 * dt, stick.y * 1.4 * dt); // radians per second at full push
    if (!['w', 'a', 's', 'd'].some((k) => held.has(k))) return;
    const v = vp.view.value;
    if (typeof v === 'object') { // from a seat: A / D look left / right, W / S look up / down
      if ('seat' in v) {
        const r = (held.has('shift') ? 2.4 : 0.9) * dt;
        vp.turnSeat(((held.has('a') ? 1 : 0) - (held.has('d') ? 1 : 0)) * r, ((held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0)) * r);
      }
      return;
    }
    const cam = vp.camera, fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    if (vp.view.value === 'top') fwd.copy(cam.up); // looking down: W moves "up" the screen
    const right = new THREE.Vector3().crossVectors(fwd, cam.up).normalize();
    const dist = Math.max(cam.position.distanceTo(vp.orbit.target), 2);
    const speed = dist * 0.9 * (held.has('shift') ? 3 : 1) * dt;
    const m = new THREE.Vector3()
      .addScaledVector(fwd, (held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0))
      .addScaledVector(right, (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0));
    if (m.lengthSq() === 0) return;
    m.normalize().multiplyScalar(speed);
    cam.position.add(m); vp.orbit.target.add(m);
  });

  return { refresh: reHandles, handles, turn, endTurn };
}
