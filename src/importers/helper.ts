// Model unit / up-axis / placement helpers. Pure, so the inspector and tests share them.
import * as THREE from 'three';
import type { SurfaceModel, Units, Vec3 } from '../model/types';

const SCALE: Record<Units, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
export const unitScale = (u: Units) => SCALE[u];

// Largest extent in file units -> likely unit (a building in mm is thousands of units).
export const guessUnits = (maxExtent: number): Units => (maxExtent > 500 ? 'mm' : maxExtent > 50 ? 'cm' : 'm');

// An FBX file says how many centimetres its unit is. Not believed when the model would then be a toy: some apps always write 1.
export function fbxUnits(centimetres: unknown, maxExtent: number): Units {
  const own = (Object.keys(SCALE) as Units[]).find((u) => typeof centimetres === 'number' && Math.abs(SCALE[u] * 100 / centimetres - 1) < 0.01);
  return own && maxExtent * SCALE[own] >= 0.5 ? own : guessUnits(maxExtent);
}

export const upAxisRotation = (up: 'y' | 'z'): Vec3 => (up === 'z' ? [-Math.PI / 2, 0, 0] : [0, 0, 0]);

// Translation that puts a bounding box on the floor (centred in x/z) or centres it on the origin.
export function placementOffset(box: THREE.Box3, mode: 'floor' | 'centre' | 'none'): Vec3 {
  if (mode === 'none' || box.isEmpty()) return [0, 0, 0];
  const c = box.getCenter(new THREE.Vector3());
  return [-c.x, mode === 'floor' ? -box.min.y : -c.y, -c.z];
}

export const partName = (o: THREE.Object3D) => o.name || o.parent?.name || 'Part';
// Is the part of this name in the surface?
export const hasPart = (m: SurfaceModel, name: string) => (m.part ? name === m.part : !m.without?.includes(name));
