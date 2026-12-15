// Scale references: a person, a 1 m cube and a car standing beside the selection (or the whole scene), so a model
// imported in the wrong units stands out at a glance. View helpers only: never saved, picked, lit or shadowing.
import * as THREE from 'three';
import { signal, effect } from '@preact/signals';
import { HELPER_LAYER } from '../analysis/shadowmaps';
import { label } from './gizmos';
import type { Store } from '../store/store';

export type ScaleRef = 'off' | 'person' | 'cube' | 'car' | 'all';
export const SCALE_REFS: [ScaleRef, string][] = [['off', 'None'], ['person', 'Person 1.75 m'], ['cube', 'Cube 1 m'], ['car', 'Car 4.5 m'], ['all', 'All three']];

const fill = new THREE.MeshBasicMaterial({ color: 0xbdbdbd, transparent: true, opacity: 0.35, depthWrite: false });
const edge = new THREE.LineBasicMaterial({ color: 0xe6e6e6 });
function solid(geo: THREE.BufferGeometry, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, fill);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 50), edge)); // outline only, not every facet
  m.position.set(x, y, z);
  return m;
}
function tagged(g: THREE.Group, text: string, height: number) {
  const t = label(text);
  t.position.set(0, height + 0.25, 0);
  g.add(t);
  return g;
}

// All sizes in metres, standing on y = 0, centred on x / z.
export function person() {
  const g = new THREE.Group();
  for (const x of [-0.1, 0.1]) g.add(solid(new THREE.CapsuleGeometry(0.11, 0.72, 4, 10), x, 0.47, 0)); // legs: 0 to 0.94
  g.add(solid(new THREE.CapsuleGeometry(0.19, 0.42, 4, 12), 0, 1.2, 0)); // torso: 0.82 to 1.58
  for (const x of [-0.27, 0.27]) g.add(solid(new THREE.CapsuleGeometry(0.06, 0.55, 4, 8), x, 1.17, 0));
  g.add(solid(new THREE.SphereGeometry(0.11, 14, 10), 0, 1.64, 0)); // head top at 1.75
  return tagged(g, '1.75 m', 1.75);
}
export function cube() {
  return tagged(new THREE.Group().add(solid(new THREE.BoxGeometry(1, 1, 1), 0, 0.5, 0)), '1 m cube', 1);
}
export function car() { // a mid-size car, side on along X: 4.5 × 1.8 × 1.45 m
  const g = new THREE.Group();
  g.add(solid(new THREE.BoxGeometry(4.5, 0.7, 1.8), 0, 0.6, 0));
  g.add(solid(new THREE.BoxGeometry(2.4, 0.5, 1.6), -0.2, 1.2, 0));
  for (const x of [-1.45, 1.45]) for (const z of [-0.8, 0.8]) g.add(solid(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18).rotateX(Math.PI / 2), x, 0.33, z));
  return tagged(g, 'Car 4.5 m', 1.45);
}

export function createScaleReference(scene: THREE.Scene, store: Store, boxOf: (ids: string[]) => THREE.Box3, whenLoaded: () => Promise<unknown>) {
  const saved = localStorage.getItem('pjx:scaleRef') as ScaleRef | null;
  const shown = signal<ScaleRef>(saved && SCALE_REFS.some(([k]) => k === saved) ? saved : 'off');
  const root = new THREE.Group();
  const parts = { person: person(), cube: cube(), car: car() };
  // left to right beside the model: person, cube, car
  parts.person.position.x = 0.3; parts.cube.position.x = 1.4; parts.car.position.x = 5.0;
  root.name = 'scale-reference';
  for (const [k, g] of Object.entries(parts)) g.name = `scale-${k}`;
  root.add(parts.person, parts.cube, parts.car);
  root.traverse((o) => o.layers.set(HELPER_LAYER));
  scene.add(root);

  function place() {
    const box = boxOf(store.selection.value);
    if (box.isEmpty()) root.position.set(1, 0, 0);
    else root.position.set(box.max.x + 0.8, box.min.y, (box.min.z + box.max.z) / 2);
  }
  effect(() => {
    const s = shown.value;
    localStorage.setItem('pjx:scaleRef', s);
    root.visible = s !== 'off';
    for (const [k, g] of Object.entries(parts)) g.visible = s === 'all' || s === k;
    void store.project.value; void store.selection.value; // follow edits and the selection
    whenLoaded().then(() => requestAnimationFrame(place));
  });
  // the visible references' box, for framing them together with the model
  function box() {
    const b = new THREE.Box3();
    if (!root.visible) return b;
    place(); root.updateMatrixWorld(true);
    root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) b.expandByObject(o); });
    return b;
  }
  return { shown, root, box };
}
