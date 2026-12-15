// Helper objects drawn in the view: projector bodies with beam outlines, seats, measurement lines.
// All on HELPER_LAYER, so they never cast shadows or get analysed.
import * as THREE from 'three';
import type { Measurement, Projector, Seat } from '../model/types';
import { cornersAt } from '../model/frustum';
import { HELPER_LAYER } from '../analysis/shadowmaps';
import { formatDistance } from './measure-math';

const onHelperLayer = (o: THREE.Object3D) => { o.traverse((c) => c.layers.set(HELPER_LAYER)); return o; };

export function createProjectorGizmo(p: Projector) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.34), new THREE.MeshBasicMaterial({ color: p.color }));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0, -0.19), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  body.add(box, lens);
  body.userData.pickId = p.id;
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.85 }));
  lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(16 * 3), 3));
  group.add(body, lines);
  group.userData = { body, lines, box };
  return onHelperLayer(group) as THREE.Group;
}

export function updateProjectorGizmo(g: THREE.Group, p: Projector, throwDistance: number, selected: boolean) {
  const { body, lines, box } = g.userData;
  body.position.fromArray(p.position);
  body.rotation.set(p.tilt, p.pan, p.roll, 'YXZ');
  box.material.color.set(p.color);
  lines.material.color.set(selected ? '#ffffff' : p.color);
  const c = cornersAt(p, throwDistance), pts: number[] = [];
  for (let i = 0; i < 4; i++) pts.push(...p.position, ...c[i], ...c[i], ...c[(i + 1) % 4]);
  lines.geometry.attributes.position.array.set(pts);
  lines.geometry.attributes.position.needsUpdate = true;
  lines.geometry.computeBoundingSphere();
}

export function createSeatGizmo(s: Seat) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xd9dde4 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1, 12).translate(0, 0.5, 0), mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), mat);
  g.add(stem, head);
  g.userData = { stem, head };
  g.userData.pickId = s.id;
  return onHelperLayer(g) as THREE.Group;
}

export function updateSeatGizmo(g: THREE.Group, s: Seat) {
  g.position.fromArray(s.position);
  g.userData.stem.scale.y = s.eyeHeight;
  g.userData.head.position.y = s.eyeHeight;
}

export function label(text: string) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(20,23,28,0.85)'; ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sprite.scale.set(0.8, 0.2, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function createMeasureGizmo(m: Measurement) {
  const g = new THREE.Group();
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...m.a), new THREE.Vector3(...m.b)]),
    new THREE.LineBasicMaterial({ color: 0xffd166, depthTest: false }));
  line.renderOrder = 9;
  const tag = label(formatDistance(m.a, m.b));
  tag.position.set((m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2 + 0.12, (m.a[2] + m.b[2]) / 2);
  g.add(line, tag);
  g.userData.pickId = m.id;
  return onHelperLayer(g) as THREE.Group;
}
