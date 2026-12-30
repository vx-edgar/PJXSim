// Average lux and nits on the lit surface a picture shows: samples inside its frame, on the side facing the camera, with nothing in front.
// seenNits: what a sample on a shiny surface sends to this camera, when it is a viewer's eyes (null: a matte one).
// through: an X-ray picture, which shows the light on every side and behind everything (only a surface seen edge-on has nothing to show).
import * as THREE from 'three';
import type { Vec3 } from '../model/types';
import type { LitSample } from './lit-samples';
import { nitsFromLux } from '../model/photometry';
import type { Probe } from '../scene/sync';

export function averageInView(camera: THREE.Camera, samples: LitSample[], probe: Probe, rear: ReadonlySet<string> = new Set(), rays = 3000, through = false, seenNits?: (surfaceId: string | undefined, s: LitSample) => number | null): { lux: number; nits: number; area: number } | null {
  const m = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), fwd = camera.getWorldDirection(new THREE.Vector3());
  const flat = (camera as THREE.OrthographicCamera).isOrthographicCamera, p = new THREE.Vector3(), q = new THREE.Vector3(), dir = new THREE.Vector3(), from = new THREE.Vector3();
  const framed = samples.filter((s) => {
    p.fromArray(s.point!); q.copy(p).applyMatrix4(m);
    if (Math.abs(q.x) > 1 || Math.abs(q.y) > 1 || (!flat && dir.subVectors(p, eye).dot(fwd) <= 0)) return false;
    if (flat) dir.copy(fwd); else dir.subVectors(p, eye).normalize();
    const facing = dir.dot(q.fromArray(s.normal!)); // edge-on (a wall in the plan) is not seen
    return facing < -0.02 || ((through || rear.size > 0) && facing > 0.02);
  });
  const step = Math.max(1, framed.length / rays); // an even share of them is enough for an average
  let lux = 0, nits = 0, area = 0;
  for (let i = 0; i < framed.length; i += step) {
    const s = framed[Math.floor(i)];
    let own: number | null = null;
    if (!through) {
      p.fromArray(s.point!);
      if (flat) { dir.copy(fwd); from.copy(p).addScaledVector(fwd, -500); } else { from.copy(eye); dir.subVectors(p, eye).normalize(); }
      const d = from.distanceTo(p), hit = probe(from.toArray() as Vec3, dir.toArray() as Vec3);
      if (hit && hit.distance < d - 0.05 - (flat ? 0 : d * 0.005)) continue;
      if (rear.size && rear.has(hit?.surfaceId ?? '') !== dir.dot(q.fromArray(s.normal!)) > 0) continue; // a rear screen shows its image on the side away from the lens
      own = seenNits?.(hit?.surfaceId, s) ?? null;
    }
    lux += s.lux * s.area; nits += (own ?? nitsFromLux(s.lux, s.gain)) * s.area; area += s.area;
  }
  return area ? { lux: lux / area, nits: nits / area, area: area * step } : null;
}
