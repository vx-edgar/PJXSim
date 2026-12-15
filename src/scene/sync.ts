// Keeps the three.js scene in step with the project: surfaces, projector gizmos, seats, measurements,
// analysis uniforms and shadow maps. Rebuilds only what changed.
import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import type { Project, Surface, Vec3 } from '../model/types';
import type { Store } from '../store/store';
import { activeProjectors } from '../model/project';
import { resolveScene, effectorOfCopy, descendants, ancestors } from '../model/scene';
import { buildSurfaceGeometry } from './primitives';
import { parseEmbedded, partName } from '../importers/load';
import { unitScale, upAxisRotation } from '../importers/helper';
import { createProjectorGizmo, updateProjectorGizmo, createSeatGizmo, updateSeatGizmo, createMeasureGizmo } from './gizmos';
import { createShadowMaps, SURFACE_LAYER, HELPER_LAYER } from '../analysis/shadowmaps';
import { createAnalysisMaterial, updateAnalysisUniforms } from '../analysis/shader';
import { rayDirection } from '../model/frustum';
import { basis } from '../model/projector';
import { dot } from '../core/vec';

// Ray casts against big models go through a bounding-volume tree: milliseconds instead of a pass over every triangle.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export type Probe = (origin: Vec3, dir: Vec3) => { point: Vec3; normal: Vec3; distance: number; surfaceId?: string } | null;

export function createSync(store: Store, scene: THREE.Scene, onModelError: (msg: string) => void) {
  const shadows = createShadowMaps();
  const material = createAnalysisMaterial(shadows.texture);
  const surfaces = new Map<string, { root: THREE.Group; key: string }>();
  const gizmos = new Map<string, THREE.Group>();
  const seats = new Map<string, THREE.Group>();
  const measures = new Map<string, { g: THREE.Group; key: string }>();
  const markers = new Map<string, THREE.AxesHelper>(); // anchors, groups and effectors
  const selectionBoxes = new THREE.Group();
  scene.add(selectionBoxes);
  const assetCache = new Map<string, Promise<THREE.Object3D>>();
  const loading = new Set<Promise<unknown>>(); // model parts still being attached, so framing can wait for them
  let shadowsDirty: true | string | false = true;
  let lastSurfaces = '', lastProjectors = new Map<string, string>();

  const surfaceRoots = () => [...surfaces.values()].map((e) => e.root).filter((r) => r.visible);

  function useAnalysis(o: THREE.Object3D) {
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      if (!m.geometry.getAttribute('normal')) m.geometry.computeVertexNormals();
      if (!m.geometry.boundsTree && (m.geometry.getAttribute('position')?.count ?? 0) > 3000) m.geometry.computeBoundsTree();
      m.material = material;
      m.layers.set(SURFACE_LAYER);
    });
  }

  function loadAsset(project: Project, id: string) {
    let p = assetCache.get(id);
    if (!p) {
      const a = project.assets[id];
      p = a ? parseEmbedded(a) : Promise.reject(new Error('Model data is missing from this project'));
      assetCache.set(id, p);
    }
    return p;
  }

  function syncSurface(project: Project, s: Surface) {
    const key = s.kind === 'model' ? `${s.model!.assetId}:${s.model!.part ?? ''}:${s.model!.units}:${s.model!.upAxis}` : `${s.kind}:${JSON.stringify(s.params)}`;
    let e = surfaces.get(s.id);
    if (!e || e.key !== key) {
      if (e) dispose(e.root);
      const root = new THREE.Group();
      root.userData.pickId = effectorOfCopy(s.id) ?? s.id; // a click on a live copy picks its effector
      scene.add(root);
      e = { root, key };
      surfaces.set(s.id, e);
      if (s.kind === 'model') {
        const entry = e, m = s.model!;
        const job = loadAsset(project, m.assetId).then((obj) => {
          if (surfaces.get(s.id) !== entry) return; // replaced meanwhile
          const copy = obj.clone(true);
          if (m.part) {
            const drop: THREE.Object3D[] = [];
            copy.traverse((c) => { if ((c as THREE.Mesh).isMesh && partName(c) !== m.part) drop.push(c); });
            drop.forEach((c) => c.removeFromParent());
          }
          const inner = new THREE.Group();
          inner.scale.setScalar(unitScale(m.units));
          inner.rotation.set(...upAxisRotation(m.upAxis));
          inner.add(copy);
          useAnalysis(inner);
          entry.root.add(inner);
          shadowsDirty = true;
          updateSelection(); // the box can only be drawn once the model is in
        }).catch((err) => onModelError(`${s.name}: ${err.message}`)).finally(() => loading.delete(job));
        loading.add(job);
      } else {
        e.root.add(new THREE.Mesh(buildSurfaceGeometry(s), material));
        useAnalysis(e.root);
      }
    }
    e.root.position.fromArray(s.position);
    e.root.rotation.set(...s.rotation);
    e.root.visible = s.visible;
  }

  function dispose(o: THREE.Object3D) {
    o.traverse((c) => (c as THREE.Mesh).geometry?.dispose());
    o.removeFromParent();
  }

  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(SURFACE_LAYER);
  raycaster.firstHitOnly = true;
  const reachCache = new Map<string, { key: string; depth: number }>();
  const probe: Probe = (origin, dir) => {
    raycaster.set(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize());
    raycaster.far = Infinity;
    const hit = raycaster.intersectObjects(surfaceRoots(), true)[0];
    return hit ? toSample(hit, raycaster.ray.direction) : null;
  };

  function syncAll(p: Project) {
    const r = resolveScene(p);
    // surfaces (effector copies included; visible already folds in layers and switched-off nodes)
    const ids = new Set(r.surfaces.map((s) => s.id));
    for (const [id, e] of surfaces) if (!ids.has(id)) { dispose(e.root); surfaces.delete(id); }
    r.surfaces.forEach((s) => syncSurface(p, s));
    scene.updateMatrixWorld(true);

    // projectors of the active layer
    const surfacesKey = JSON.stringify(r.surfaces.filter((x) => x.visible));
    const list = activeProjectors(p), sel = new Set(store.selection.value);
    const pids = new Set(list.map((x) => x.id));
    for (const [id, g] of gizmos) if (!pids.has(id)) { dispose(g); gizmos.delete(id); }
    for (const x of list) {
      let g = gizmos.get(x.id);
      if (!g) { g = createProjectorGizmo(x); gizmos.set(x.id, g); scene.add(g); }
      // Ray through the scene only when the projector or the surfaces changed: it is slow on big models.
      const key = JSON.stringify([x.position, x.pan, x.tilt, x.roll, x.throwRatio, x.shiftH, x.shiftV, x.resX, x.resY]) + surfacesKey;
      let reach = reachCache.get(x.id);
      if (reach?.key !== key) {
        const dir = rayDirection(x), hit = probe(x.position, dir);
        reach = { key, depth: hit ? hit.distance * dot(dir, basis(x).forward) : 6 };
        reachCache.set(x.id, reach);
      }
      updateProjectorGizmo(g, x, reach.depth, sel.has(x.id));
    }

    // seats and measurements
    const sids = new Set(r.seats.map((s) => s.id));
    for (const [id, g] of seats) if (!sids.has(id)) { dispose(g); seats.delete(id); }
    for (const s of r.seats) {
      let g = seats.get(s.id);
      if (!g) { g = createSeatGizmo(s); seats.set(s.id, g); scene.add(g); }
      updateSeatGizmo(g, s);
    }
    const mids = new Set(p.measurements.map((m) => m.id));
    for (const [id, e] of measures) if (!mids.has(id)) { dispose(e.g); measures.delete(id); }
    const shown = (x: { parentId?: string; visible?: boolean }) => x.visible !== false && ancestors(p, x).every((n) => n.visible);
    for (const m of p.measurements) {
      const key = JSON.stringify([m.a, m.b, m.label, m.note, m.fontSize]);
      let e = measures.get(m.id);
      if (e?.key !== key) {
        if (e) dispose(e.g);
        e = { g: createMeasureGizmo(m), key };
        measures.set(m.id, e);
        scene.add(e.g);
      }
      e.g.visible = shown(m);
    }

    // node and effector markers: small axes at their pivot
    const nids = new Set([...p.nodes, ...p.effectors, ...p.instances].map((n) => n.id));
    for (const [id, m] of markers) if (!nids.has(id)) { m.removeFromParent(); m.dispose(); markers.delete(id); }
    for (const n of [...p.nodes, ...p.effectors, ...p.instances]) {
      let m = markers.get(n.id);
      if (!m) { m = new THREE.AxesHelper(0.6); m.layers.set(HELPER_LAYER); m.userData.pickId = n.id; markers.set(n.id, m); scene.add(m); }
      m.position.fromArray(n.position);
      if ('rotation' in n && n.rotation) m.rotation.set(...n.rotation); else m.rotation.set(0, 0, 0);
      m.visible = shown(n);
    }

    // which shadow maps need redrawing
    const surfKey = JSON.stringify(r.surfaces);
    const projKeys = new Map(list.map((x) => [x.id, JSON.stringify([x.position, x.pan, x.tilt, x.roll, x.throwRatio, x.shiftH, x.shiftV, x.resX, x.resY])]));
    const changed = list.filter((x) => lastProjectors.get(x.id) !== projKeys.get(x.id));
    const sameSet = lastProjectors.size === projKeys.size && [...projKeys.keys()].every((k, i) => [...lastProjectors.keys()][i] === k);
    if (surfKey !== lastSurfaces || !sameSet || changed.length > 1) shadowsDirty = true;
    else if (changed.length === 1 && shadowsDirty === false) shadowsDirty = changed[0].id;
    lastSurfaces = surfKey; lastProjectors = projKeys;

    updateSelection();
  }

  function updateSelection() {
    selectionBoxes.clear();
    const p = store.project.value;
    for (const id of store.selection.value) {
      // a group, anchor, effector or instance shows one box round everything it holds (its live copies too)
      const own = [id, ...descendants(p, id).map((d) => d.id)];
      const objs = [...own.map(objectFor), ...[...surfaces.keys(), ...gizmos.keys()].filter((k) => own.some((o) => k.startsWith(`${o}~`))).map(objectFor)]
        .filter((o): o is THREE.Object3D => !!o && !(o instanceof THREE.AxesHelper && own.length > 1));
      const box = new THREE.Box3();
      objs.forEach((o) => box.expandByObject(o));
      if (box.isEmpty()) continue;
      const h = new THREE.Box3Helper(box.expandByScalar(0.03), 0xf0f0f0);
      h.layers.set(HELPER_LAYER);
      selectionBoxes.add(h);
    }
  }

  function objectFor(id: string): THREE.Object3D | undefined {
    return surfaces.get(id)?.root ?? gizmos.get(id)?.userData.body ?? seats.get(id) ?? measures.get(id)?.g ?? markers.get(id);
  }

  // Called by the render loop before drawing.
  let modeOverride: Project['settings']['mode'] | null = null; // report snapshots render another analysis without editing the project
  function beforeRender(renderer: THREE.WebGLRenderer, eye: Vec3 | null) {
    const p0 = store.project.value, list = activeProjectors(p0);
    const p = modeOverride ? { ...p0, settings: { ...p0.settings, mode: modeOverride } } : p0;
    if (shadowsDirty) {
      shadows.render(renderer, scene, list, shadowsDirty === true ? undefined : shadowsDirty);
      shadowsDirty = false;
    }
    updateAnalysisUniforms(material, p, list, shadows.texture, eye);
  }

  store.subscribe(syncAll);
  syncAll(store.project.value);

  return {
    probe, objectFor, surfaceRoots, beforeRender, updateSelection, material,
    pickables: () => [...surfaceRoots(), ...[...gizmos.values()].map((g) => g.userData.body), ...seats.values(), ...[...measures.values()].map((e) => e.g)],
    idFor(o: THREE.Object3D | null): string | undefined {
      while (o && !o.userData.pickId) o = o.parent;
      return o?.userData.pickId;
    },
    setModeOverride: (m: Project['settings']['mode'] | null) => { modeOverride = m; },
    whenLoaded: () => Promise.all([...loading]),
    resync: () => { shadowsDirty = true; syncAll(store.project.value); },
  };
}

export function toSample(hit: THREE.Intersection, dir: THREE.Vector3) {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  if (n.dot(dir) > 0) n.negate(); // face the side the ray came from
  let o: THREE.Object3D | null = hit.object;
  while (o && !o.userData.pickId) o = o.parent;
  return { point: hit.point.toArray() as Vec3, normal: n.toArray() as Vec3, distance: hit.distance, surfaceId: o?.userData.pickId as string | undefined };
}

export type Sync = ReturnType<typeof createSync>;
