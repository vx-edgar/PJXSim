// Geometry for the simple surface kinds, in metres, in the surface's local frame.
// Origin: walls / curved / column / box / dome / sphere sit on their base centre (y = 0 at the bottom); floor at y = 0.
import * as THREE from 'three';
import type { Surface } from '../model/types';
import { isStructure } from '../model/structures';
import { buildStructure } from './structures';

export function buildSurfaceGeometry(s: Surface): THREE.BufferGeometry {
  const p = s.params;
  switch (s.kind) {
    case 'wall': return new THREE.PlaneGeometry(p.width, p.height).translate(0, p.height / 2, 0);
    case 'floor': return new THREE.PlaneGeometry(p.width, p.depth).rotateX(-Math.PI / 2);
    case 'box': return new THREE.BoxGeometry(p.width, p.height, p.depth).translate(0, p.height / 2, 0);
    case 'column': return new THREE.CylinderGeometry(p.radius, p.radius, p.height, 48).translate(0, p.height / 2, 0);
    case 'curved': {
      // Arc centred on the -Z axis seen from the origin, so it faces a viewer at the origin. Inside face only.
      const a = THREE.MathUtils.degToRad(p.angleDeg);
      const g = new THREE.CylinderGeometry(p.radius, p.radius, p.height, Math.max(8, Math.round(p.angleDeg / 2)), 1, true, Math.PI - a / 2, a);
      return flipInward(g).translate(0, p.height / 2, 0);
    }
    case 'dome':
      return flipInward(new THREE.SphereGeometry(p.radius, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2));
    case 'sphere': return new THREE.SphereGeometry(p.radius, 64, 32).translate(0, p.radius, 0); // a ball seen from outside, resting on its base
    default: return isStructure(s.kind) ? buildStructure(s) : new THREE.BufferGeometry();
  }
}

// Turn an outward-facing shape inside out: reverse winding and normals.
function flipInward(g: THREE.BufferGeometry) {
  const idx = g.getIndex()!;
  for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, t); }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
