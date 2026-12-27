// Models of many parts and triangles.
import * as THREE from 'three';

// Is a model worth a light copy (light-model.ts)? Many triangles, or many parts (each is one more thing to draw, for every projector)
export function isBig(root: THREE.Object3D) {
  let tris = 0, parts = 0;
  root.traverse((c) => { const m = c as THREE.Mesh, pos = m.isMesh && m.geometry.getAttribute('position'); if (pos) { parts++; tris += (m.geometry.index?.count ?? pos.count) / 3; } });
  return tris > 2000 || parts > 1;
}

// Rays against a model of many parts: which parts can a ray meet at all is asked of their bounding spheres, in one short list,
// and only those are tried, nearest first. The same hits as three.js finds by trying every part.
export function quickRays(group: THREE.Object3D) {
  let parts: { o: THREE.Object3D; ball: THREE.Sphere | null }[] | undefined; // ball: null = always try it (a line is hit from a distance too)
  const inv = new THREE.Matrix4(), from = new THREE.Vector3(), dir = new THREE.Vector3(), to = new THREE.Vector3();
  const list = () => {
    group.updateWorldMatrix(true, true);
    const out: NonNullable<typeof parts> = [], home = group.matrixWorld.clone().invert();
    group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!g || o === group) return;
      if (!(o as THREE.Mesh).isMesh) { out.push({ o, ball: null }); return; }
      if (!g.boundingSphere) g.computeBoundingSphere();
      out.push({ o, ball: g.boundingSphere!.clone().applyMatrix4(home.clone().multiply(o.matrixWorld)) });
    });
    return out;
  };
  group.raycast = (rc, hits) => {
    parts ??= list();
    inv.copy(group.matrixWorld).invert();
    from.copy(rc.ray.origin).applyMatrix4(inv);
    dir.copy(rc.ray.direction).add(rc.ray.origin).applyMatrix4(inv).sub(from); // not made unit length, so distances along it are the real ones
    const a = dir.lengthSq(), near: { o: THREE.Object3D; t: number }[] = [];
    for (const { o, ball } of parts) {
      if (!ball) { near.push({ o, t: 0 }); continue; }
      to.subVectors(ball.center, from);
      const b = to.dot(dir), r = ball.radius * 1.0001 + 1e-6, d = b * b - a * (to.lengthSq() - r * r);
      if (d < 0) continue;
      const s = Math.sqrt(d);
      if ((b + s) / a < rc.near || (b - s) / a > rc.far) continue;
      near.push({ o, t: (b - s) / a });
    }
    near.sort((x, y) => x.t - y.t);
    let best = Infinity;
    for (const { o, t } of near) {
      if (rc.firstHitOnly && t > best) break;
      if (!o.layers.test(rc.layers)) continue;
      const g = (o as THREE.Mesh).geometry, at = hits.length;
      if ((o as THREE.Mesh).isMesh && !g.boundsTree && (g.getAttribute('position')?.count ?? 0) > 300) g.computeBoundsTree({ indirect: true }); // indirect: the triangles stay in their order, which the figures sample by
      o.raycast(rc, hits);
      for (let i = at; i < hits.length; i++) best = Math.min(best, hits[i].distance);
    }
    return false; // three.js need not go through the parts itself
  };
}
