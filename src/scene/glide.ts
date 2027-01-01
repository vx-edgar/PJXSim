// The way between two views (ease in, ease out): the camera turns level round what it looks at, and a flat view folds out of or into perspective.
import * as THREE from 'three';

// What a camera shows: the point it looks at, its turn (Euler YXZ: yaw, pitch, roll), the height of the picture there, and how strong the
// perspective is (tangent of half the view angle; 0 = a flat view).
export interface Pose { target: THREE.Vector3; turn: [number, number, number]; height: number; tan: number }

const FLAT = Math.tan(Math.PI / 360); // perspective too weak to see: how a flat view starts or ends beside a perspective one

// near: what the other view looks at, for a lens or a seat, which has no target of its own.
export function poseOf(cam: THREE.Camera, target: THREE.Vector3 | null, near: THREE.Vector3): Pose {
  const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'), turn: Pose['turn'] = [e.y, e.x, e.z];
  const o = cam as THREE.OrthographicCamera;
  if (o.isOrthographicCamera) return { target: target!.clone(), turn, height: (o.top - o.bottom) / o.zoom, tan: 0 };
  const d = Math.max(1, cam.position.distanceTo(target ?? near)), tan = 1 / cam.projectionMatrix.elements[5];
  return { target: cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(d).add(cam.position), turn, height: 2 * d * tan, tan };
}

// Puts one of two cameras on the way from a to b, and returns it. k: 0 to 1, already eased. size: of the scene, for the clip range.
export function between(a: Pose, b: Pose, k: number, persp: THREE.PerspectiveCamera, ortho: THREE.OrthographicCamera, size: number) {
  const mix = (x: number, y: number) => x + (y - x) * k, angle = (x: number, y: number) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * k; // the short way round
  const flat = !a.tan && !b.tan, cam = flat ? ortho : persp;
  const height = a.height * (b.height / a.height) ** k, tan = mix(a.tan || FLAT, b.tan || FLAT), d = flat ? Math.max(100, size * 2) : height / (2 * tan);
  cam.quaternion.setFromEuler(new THREE.Euler(angle(a.turn[1], b.turn[1]), angle(a.turn[0], b.turn[0]), angle(a.turn[2], b.turn[2]), 'YXZ'));
  cam.position.set(0, 0, d).applyQuaternion(cam.quaternion).add(a.target.clone().lerp(b.target, k));
  const reach = 3 * (size + height);
  if (flat) { ortho.zoom = (ortho.top - ortho.bottom) / height; ortho.near = -Math.max(1000, size * 10); ortho.far = -ortho.near; }
  else { persp.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tan)); persp.near = Math.max(0.05, d - reach); persp.far = Math.max(2000, d + reach); } // from far away only the scene itself, or the depths run together
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return cam;
}
