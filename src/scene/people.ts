// People: one mesh per person whose figure (shape + picture) is swapped for the size it is drawn at, just before each drawing.
// The lenses always see the light far figure, so shadows and clicks cost the same however close you look.
import * as THREE from 'three';
import { detailFor, PEOPLE, type Detail, type PersonId } from '../model/people';

interface Figure { g: THREE.BufferGeometry; m: THREE.Material }
interface Person { mesh: THREE.Mesh; who: PersonId; id: string }
const LOWER: Record<Detail, Detail[]> = { near: ['near', 'mid', 'far'], mid: ['mid', 'far'], far: ['far'] };

// A share preview carries its figures as data: addresses, by the path they have in the app. The near ones are left out (0.8 MB each): mid stays.
let own: Record<string, string> | null = null;
export const useFiles = (files: Record<string, string>) => { own = files; };
export const personFiles = (who: PersonId) => (['mid', 'far'] as const).flatMap((d) => [`library/people/${d}/${who}.glb`, `library/people/${d}/${who}.jpg`]);
const at = (path: string) => { if (own && !own[path]) throw new Error(`${path} is not in this file`); return own?.[path] ?? `${import.meta.env.BASE_URL}${path}`; };

export function createPeople(materialFor: (picture: THREE.Texture) => THREE.Material, redraw: () => void) {
  const jobs = new Map<string, Promise<Figure>>(), ready = new Map<string, Figure>(), people = new Set<Person>();

  function load(who: PersonId, d: Detail) {
    const key = `${d}/${who}`;
    let job = jobs.get(key);
    if (!job) jobs.set(key, job = (async () => {
      const base = `library/people/${key}`, glb = at(`${base}.glb`), picture = at(`${base}.${d === 'near' ? 'webp' : 'jpg'}`);
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const [r, t] = await Promise.all([fetch(glb), new THREE.TextureLoader().loadAsync(picture)]);
      if (!r.ok) throw new Error(`figure not found (${r.status})`);
      let g!: THREE.BufferGeometry;
      (await new GLTFLoader().parseAsync(await r.arrayBuffer(), '')).scene.traverse((c) => { if ((c as THREE.Mesh).isMesh) g = (c as THREE.Mesh).geometry; });
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      g.computeBoundingBox();
      const far = ready.get(`far/${who}`); // one box for all, so what snaps to a person doesn't shift with the detail
      if (far) g.boundingBox = far.g.boundingBox;
      const f = { g, m: materialFor(t) };
      ready.set(key, f); redraw();
      return f;
    })());
    return job;
  }

  // Resolves once the person can be seen and casts a shadow.
  async function add(root: THREE.Object3D, who: PersonId, id: string, wanted: () => boolean) {
    const far = await load(who, 'far');
    if (!wanted()) return false;
    const mesh = new THREE.Mesh(far.g, far.m);
    mesh.userData = { person: who, structure: true }; // structure: not a surface to project on, so left out of the figures
    mesh.raycast = function (ray, hits) { const g = this.geometry; this.geometry = far.g; THREE.Mesh.prototype.raycast.call(this, ray, hits); this.geometry = g; };
    root.add(mesh);
    people.add({ mesh, who, id });
    return true;
  }

  const middle = new THREE.Vector3(), eye = new THREE.Vector3();
  // `camera`: the view about to be drawn; null: a lens (shadows) or an export.
  function show(camera: THREE.Camera | null, height = 0) {
    for (const p of people) {
      if (!p.mesh.parent?.parent) { people.delete(p); continue; } // taken out of the scene
      p.mesh.visible = !camera || camera.userData.eyesOf !== p.id; // nobody sees their own head
      let want: Detail = 'far';
      if (camera) {
        const up = p.mesh.matrixWorld.elements, tall = PEOPLE[p.who].height * Math.hypot(up[4], up[5], up[6]);
        const dist = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? Math.max(0.1, eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(middle.set(0, PEOPLE[p.who].height / 2, 0).applyMatrix4(p.mesh.matrixWorld))) : 1;
        want = detailFor(tall * camera.projectionMatrix.elements[5] / dist * height / 2);
        if (!jobs.has(`${want}/${p.who}`)) load(p.who, want).catch(() => {}); // until it is in (or if it can't be), the lighter one stays
      }
      const f = LOWER[want].map((d) => ready.get(`${d}/${p.who}`)).find(Boolean)!;
      p.mesh.geometry = f.g; p.mesh.material = f.m;
    }
  }
  return { add, show, details: () => [...people].map((p) => [...ready].find(([, f]) => f.g === p.mesh.geometry)![0]) }; // details: for tests
}
