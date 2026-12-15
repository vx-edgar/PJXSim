// Mouse and keyboard in the 3D view: click to select, handles move / rotate (T / R), WASD to fly, G grid,
// snapping, Alt-click to aim, right-click menu, Delete key, measure tool, hover readout.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { signal } from '@preact/signals';
import type { Store } from '../store/store';
import type { Viewport } from './viewport';
import type { Actions } from '../actions';
import type { Vec3 } from '../model/types';
import { toSample } from './sync';
import { snapValue, dragPlaneNormal } from './snap';
import { nearestVertex } from './measure-math';
import { HELPER_LAYER, SURFACE_LAYER } from '../analysis/shadowmaps';
import { newId } from '../core/ids';
import { moveNode, pickTarget, findPosed, setPivotWorld, pivotWorld, originForPivot, matrixOf } from '../model/scene';

export type Tool = 'select' | 'move' | 'rotate' | 'pivot' | 'measure'; // pivot: move the anchor point, not the element
export const tool = signal<Tool>('move');
export const hover = signal<{ point: Vec3; normal: Vec3; surfaceId?: string; x: number; y: number } | null>(null);
export const contextMenu = signal<{ x: number; y: number; point: Vec3 | null; targetId?: string } | null>(null);
export const measureStart = signal<Vec3 | null>(null);

const typing = () => { const el = document.activeElement as HTMLElement | null; return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };

export function createInteraction(store: Store, vp: Viewport, actions: Actions) {
  const dom = vp.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  raycaster.firstHitOnly = true;
  const ndc = new THREE.Vector2();
  const find = (id: string) => actions.allItems().find((x) => x.id === id) as any;

  function ray(e: { clientX: number; clientY: number }) {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, vp.camera);
    raycaster.far = Infinity;
    return raycaster;
  }
  function pickId(e: PointerEvent | MouseEvent) {
    ray(e).layers.enableAll();
    const id = vp.sync.idFor(raycaster.intersectObjects(vp.sync.pickables(), true)[0]?.object ?? null);
    return id && pickTarget(store.project.value, id); // grouped elements pick their group
  }
  function surfaceHit(e: { clientX: number; clientY: number }) {
    ray(e).layers.set(SURFACE_LAYER);
    const hit = raycaster.intersectObjects(vp.sync.surfaceRoots(), true)[0];
    return hit ? { ...toSample(hit, raycaster.ray.direction), hit } : null;
  }

  // ---- transform handles, attached to a proxy that mirrors the single selected item ----
  const proxy = new THREE.Object3D();
  vp.scene.add(proxy);
  const handles = new TransformControls(vp.camera, dom);
  handles.setSize(0.85);
  const helper = handles.getHelper();
  helper.traverse((o) => o.layers.set(HELPER_LAYER));
  handles.getRaycaster().layers.enable(HELPER_LAYER); // its picker now lives on the helper layer: without this the handles never feel the mouse
  vp.scene.add(helper);
  handles.addEventListener('dragging-changed', (e: any) => { vp.orbit.enabled = !e.value && typeof vp.view.value !== 'object'; if (!e.value) store.endMerge(); });
  handles.addEventListener('objectChange', () => {
    const id = store.selection.value[0];
    const item = id && find(id);
    if (!item) return;
    const pos = proxy.position.toArray() as Vec3; // the handles sit on the anchor point
    const merge = `handle:${id}:${tool.value}`;
    if (tool.value === 'pivot') return store.commit('Move anchor point', (d) => { const x = findPosed(d, id); if (x) setPivotWorld(x, pos); }, { merge });
    const turning = handles.mode === 'rotate';
    const rot: Vec3 = [proxy.rotation.x, proxy.rotation.y, proxy.rotation.z];
    const q = turning ? proxy.quaternion : new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(matrixOf(item)));
    const origin = originForPivot(item, pos, q);
    if ('type' in item || 'effect' in item || 'componentId' in item) { // nodes, effectors and instances carry what hangs from them
      store.commit(turning ? 'Rotate' : 'Move', (d) => moveNode(d, id, origin, turning ? rot : undefined), { merge });
      return;
    }
    commit(id, (x: any) => {
      x.position = origin;
      if (!turning) return;
      if ('pan' in x) { x.tilt = rot[0]; x.pan = rot[1]; x.roll = rot[2]; }
      else if ('rotation' in x) x.rotation = rot;
    }, merge);
  });

  function commit(id: string, fn: (x: any) => void, merge: string) {
    store.commit('Move', (d) => {
      const x = [...d.surfaces, ...d.projectors, ...d.seats].find((y) => y.id === id);
      if (x) fn(x);
    }, { merge });
  }

  function syncHandles() {
    const ids = store.selection.value, item = ids.length === 1 ? find(ids[0]) : null;
    const s = store.project.value.settings.snap;
    const canRotate = item && ('pan' in item || 'rotation' in item || ('effect' in item && item.effect === 'line'));
    const canPivot = item && ('pivot' in item || 'params' in item || 'pan' in item || 'type' in item || 'componentId' in item);
    const want = item && 'position' in item && (tool.value === 'move' || (tool.value === 'rotate' && canRotate) || (tool.value === 'pivot' && canPivot)) && typeof vp.view.value !== 'object';
    if (!want) { if (handles.object) handles.detach(); return; }
    handles.camera = vp.camera;
    handles.setMode(tool.value === 'rotate' ? 'rotate' : 'translate');
    handles.setTranslationSnap(s.on ? s.move : null);
    handles.setRotationSnap(s.on ? THREE.MathUtils.degToRad(s.rotateDeg) : null);
    if (!handles.dragging) {
      proxy.position.fromArray(pivotWorld(item));
      if ('pan' in item) proxy.rotation.set(item.tilt, item.pan, item.roll, 'YXZ');
      else if ('rotation' in item) proxy.rotation.set(...((item.rotation as Vec3 | undefined) ?? [0, 0, 0]), 'XYZ');
      else proxy.rotation.set(0, 0, 0);
      proxy.updateMatrixWorld();
    }
    if (handles.object !== proxy) handles.attach(proxy);
  }
  store.subscribe(syncHandles);
  vp.onFrame(() => { if (handles.camera !== vp.camera) syncHandles(); });
  const reHandles = () => syncHandles();

  // ---- pointer: select, measure, aim ----
  let down: { x: number; y: number; id?: string } | null = null;

  dom.addEventListener('pointerdown', (e) => {
    contextMenu.value = null;
    if (e.button !== 0 || handles.axis) return; // a handle is under the mouse: let it work
    if (tool.value === 'measure') return;
    if (e.altKey) return;
    const id = pickId(e);
    down = { x: e.clientX, y: e.clientY, id };
    if (!id) return;
    if (e.shiftKey) { actions.select(store.selection.value.includes(id) ? store.selection.value.filter((x) => x !== id) : [...store.selection.value, id]); down = null; reHandles(); return; }
    if (!store.selection.value.includes(id)) actions.select([id]);
    reHandles(); // clicking only selects: moving is done with the handles, so a click can't nudge anything
  });

  dom.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    const h = surfaceHit(e);
    hover.value = h ? { point: h.point, normal: h.normal, surfaceId: h.surfaceId, x: e.clientX, y: e.clientY } : null;
  });

  dom.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    store.endMerge();
    if (e.button !== 0) return;
    const moved = d ? Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 : false;
    if (tool.value === 'measure' && !handles.axis) return measureClick(e);
    if (e.altKey) { const h = surfaceHit(e); if (h) actions.aimSelectedAt(h.point); return; }
    if (d && !d.id && !moved && !handles.axis) { actions.select([]); reHandles(); }
  });
  dom.addEventListener('pointerleave', () => { hover.value = null; });

  dom.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const id = pickId(e);
    if (id && !store.selection.value.includes(id)) { actions.select([id]); reHandles(); }
    const h = surfaceHit(e);
    contextMenu.value = { x: e.clientX, y: e.clientY, point: h?.point ?? null, targetId: id };
  });

  // ---- measure tool: two clicks, snapping to nearby vertices ----
  function measureClick(e: PointerEvent) {
    const h = surfaceHit(e);
    if (!h) return;
    const p = snapToVertex(h.hit, e) ?? h.point;
    if (!measureStart.value) { measureStart.value = p; return; }
    const a = measureStart.value;
    measureStart.value = null;
    store.commit('Measure', (d) => { d.measurements.push({ id: newId('msr'), a, b: p }); });
  }
  function snapToVertex(hit: THREE.Intersection, e: PointerEvent): Vec3 | null {
    const mesh = hit.object as THREE.Mesh, pos = mesh.geometry?.getAttribute('position');
    if (!pos || !hit.face) return null;
    const r = dom.getBoundingClientRect(), v = new THREE.Vector3();
    const verts = [hit.face.a, hit.face.b, hit.face.c].map((i) => {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const world = v.toArray() as Vec3, s = v.clone().project(vp.camera);
      return { world, screen: [((s.x + 1) / 2) * r.width + r.left, ((1 - s.y) / 2) * r.height + r.top] as [number, number] };
    });
    return nearestVertex(verts, [e.clientX, e.clientY], 12);
  }

  // ---- keyboard ----
  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); store.redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); actions.duplicateSelection(); return; }
    if (mod && k === 's') { e.preventDefault(); actions.saveProjectFile(); return; }
    if (mod && k === 'c') { e.preventDefault(); actions.copySelection(); return; }
    if (mod && k === 'x') { e.preventDefault(); actions.cutSelection(); return; }
    if (mod && k === 'v') { e.preventDefault(); actions.paste(); return; }
    if (mod && k === 'g') { e.preventDefault(); e.shiftKey ? actions.ungroup() : actions.addNode('group'); return; }
    if (mod) return;
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); actions.deleteSelection(); }
    else if (k === 'escape') { actions.select([]); measureStart.value = null; contextMenu.value = null; tool.value = tool.value === 'measure' ? 'move' : tool.value; reHandles(); }
    else if (k === 't') { tool.value = 'move'; reHandles(); }
    else if (k === 'r') { tool.value = 'rotate'; reHandles(); }
    else if (k === 'p') { tool.value = 'pivot'; reHandles(); }
    else if (k === 'g') vp.showGrid.value = !vp.showGrid.value;
    else if (k === 'q') { tool.value = 'select'; reHandles(); }
    else if (k === 'm') { tool.value = 'measure'; measureStart.value = null; reHandles(); }
    else if (k === 'f') actions.frameSelection();
    else if (k === 'h') actions.toggleEnabled();
  });

  // ---- WASD: fly the camera (and its orbit point) forward / left / back / right; Shift is faster ----
  const held = new Set<string>();
  window.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (!typing() && !e.metaKey && !e.ctrlKey && 'wasd'.includes(k) && k.length === 1) held.add(k); if (e.shiftKey) held.add('shift'); });
  window.addEventListener('keyup', (e) => { held.delete(e.key.toLowerCase()); if (!e.shiftKey) held.delete('shift'); });
  window.addEventListener('blur', () => held.clear());
  let last = performance.now();
  vp.onFrame(() => {
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!['w', 'a', 's', 'd'].some((k) => held.has(k)) || typeof vp.view.value === 'object') return;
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

  return { refresh: reHandles, handles };
}
