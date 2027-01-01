// Keeps the three.js scene in step with the project: surfaces, projector gizmos, seats, measurements,
// analysis uniforms and shadow maps. Rebuilds only what changed.
import { effect, untracked } from '@preact/signals';
import { lengthUnit } from '../core/length';
import { accent, solo, showBeams, beamInfo, measureColor, originColor, angleColor, arcColor, measureSize, structureWire, proxyBodies, dimensionsOn, shadowsOn, simplify, splitView, type PaneLook } from '../core/view-prefs';
import { colorOf } from './measure-math';
import { isStructure, takesLight } from '../model/structures';
import { shadedMaterial } from './projector-mesh';
import { meshesIn, meshesReading } from '../library/meshes';
import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { progress } from '../core/platform';
import type { Asset, MeasureAnchor, Project, Projector, ShotUnit, Surface, Vec3 } from '../model/types';
import type { Store } from '../store/store';
import { activeProjectors, litProjectors, soloed } from '../model/project';
import { focused } from '../model/focus';
import { stackOffsets } from '../model/stack';
import { resolveScene, measureOffset, matrixOf, effectorOfCopy, descendants, withContents, ancestors, isLocked, viewLayerOn } from '../model/scene';
import { buildSurfaceGeometry, screenFrame, doorFrame } from './primitives';
import { parseEmbedded } from '../importers/load';
import { unitScale, upAxisRotation } from '../importers/helper';
import { createProjectorGizmo, updateProjectorGizmo, paintGizmo, createSeatGizmo, updateSeatGizmo, createCameraGizmo, updateCameraGizmo, createMeasureGizmo } from './gizmos';
import { followed, type ArcLine } from './arcs';
import { autoLine, type Seen } from './auto-dimensions';
import { createShadowMaps, MOVING_SIZE, placeCamera, SURFACE_LAYER, HELPER_LAYER, LIGHT_LAYER, PANE_LAYER, panes } from '../analysis/shadowmaps';
import { createGlobeTextures, globeAxes, globeIndex, isGlobe } from '../analysis/globe-patterns';
import { asPane, createAnalysisMaterial, gainOn, tintOver, updateAnalysisUniforms, asMetal, mirrorUniforms, useGain, withContent, withGlobe, withPlan, withSkin, backUniforms } from '../analysis/shader';
import { isNodeRenderer, kit, type AnyRenderer } from '../analysis/gpu';
import { createPatternTextures, drawSurfacePattern, MOVING } from '../analysis/patterns';
import { rayDirection, cornersAt, atSizeLimit, imageSizeAt, makerLimits } from '../model/frustum';
import { basis } from '../model/projector';
import { brightestLux } from '../model/photometry';
import { gainOf } from '../library/data/screens';
import { halfOf, mirrorOf, shineOf } from '../library/data/shine';
import { isFrosted, isSticker } from '../library/data/materials';
import { createFrost, type Metal } from './frost';
import { createFade } from './fade';
import { add, dot, scale, sub } from '../core/vec';
import { folded } from '../model/fold';
import { playerFor, videoKey } from '../core/video';
import { ndiFeed, wantNdi } from '../core/ndi';
import { cameraLens, cameraLenses } from '../model/camera';
import { createPeople } from './people';
import { atShiftEdge } from '../model/shift';
import { isBig, quickRays } from './parts';
import { PICKED, POINTED, createOutline, useAccent, type MaskPart } from './outline';
import { joinParts, keepParts, type PartRange } from './join-parts';

// Ray casts against big models go through a bounding-volume tree: milliseconds instead of a pass over every triangle.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export type Probe = (origin: Vec3, dir: Vec3) => { point: Vec3; normal: Vec3; distance: number; surfaceId?: string; gain?: number } | null;

const XRAY = 0.4; // how solid surfaces look in X-ray
export function createSync(store: Store, scene: THREE.Scene, renderer: AnyRenderer, onModelError: (msg: string) => void) {
  const shadows = createShadowMaps(renderer), lightShadows = createShadowMaps(renderer, MOVING_SIZE); // the second: with the light copies in place of the big models
  // the same analysis on either renderer: GLSL for the classic WebGL one, TSL for WebGPU (see Settings → Graphics)
  const nodeAnalysis = isNodeRenderer(renderer) ? kit.node!.createNodeAnalysisMaterial(shadows.texture, renderer.coordinateSystem === THREE.WebGPUCoordinateSystem) : null;
  const material: THREE.Material = nodeAnalysis?.material ?? createAnalysisMaterial(shadows.texture);
  const patterns = createPatternTextures(() => { onRedraw?.(); });
  const globes = createGlobeTextures();
  let onRedraw: (() => void) | undefined;
  const surfaces = new Map<string, { root: THREE.Group; key: string }>();
  const gizmos = new Map<string, THREE.Group>();
  const seats = new Map<string, THREE.Group>(), cams = new Map<string, THREE.Group>();
  const measures = new Map<string, { g: THREE.Group; key: string }>();
  const frames = new Map<string, { corners: Vec3[]; depth: number }>(); // each projector's beam rectangle where its centre ray lands
  const markers = new Map<string, THREE.AxesHelper>(); // anchors, groups and effectors
  const selectTint = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, forceSinglePass: true }); selectTint.color = PICKED;
  const surfaceTint = nodeAnalysis ? selectTint : tintOver(selectTint); // the node materials all place their points alike
  const selectionBoxes = new THREE.Group();
  scene.add(selectionBoxes);
  const fade = createFade(scene);
  const assetCache = new Map<string, Promise<THREE.Object3D>>(), joinedCache: typeof assetCache = new Map();
  const loading = new Set<Promise<unknown>>(); // model parts still being attached, so framing can wait for them
  // Light copies of the big models (light-model.ts), by their surface: drawn instead of them while something moves.
  const lights = new Map<THREE.Object3D, { inner: THREE.Object3D; mesh: THREE.Mesh }>(), lightCache = new Map<string, Promise<THREE.BufferGeometry | null>>();
  let inMotion = false; // the picture being drawn is one of a movement
  let lightOn = false, lightDirty: true | Set<string> = true; // lightDirty: as shadowsDirty, for lightShadows
  let shadowsDirty: true | Set<string> | false = true, settle: ReturnType<typeof setTimeout> | undefined;
  function redrawShadows(ids?: string[]) { // of these lenses, or of all
    if (!ids) { shadowsDirty = lightDirty = true; return; }
    if (shadowsDirty !== true) shadowsDirty = new Set([...(shadowsDirty || []), ...ids]);
    if (lightDirty !== true) for (const id of ids) lightDirty.add(id);
  }
  let lastSurfaces = new Map<string, string>(), lastProjectors = new Map<string, string>(), lastCases = '';

  // Measurement ends tied to a surface follow it: the end is kept as a fraction of the surface's own (local) box.
  function localBox(root: THREE.Object3D) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(), box = new THREE.Box3();
    root.traverse((m) => { const g = (m as THREE.Mesh).geometry; if (!g) return; if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox!.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); });
    return box.isEmpty() ? null : box;
  }
  function anchorAt(o: THREE.Object3D | null, point: Vec3): MeasureAnchor | undefined {
    for (; o; o = o.parent) for (const [id, e] of surfaces) if (e.root === o) {
      const box = localBox(o); if (!box) return;
      const l = new THREE.Vector3(...point).applyMatrix4(o.matrixWorld.clone().invert()), s = box.getSize(new THREE.Vector3());
      return { id, f: [0, 1, 2].map((i) => (s.getComponent(i) > 1e-9 ? (l.getComponent(i) - box.min.getComponent(i)) / s.getComponent(i) : 0.5 + l.getComponent(i) - box.min.getComponent(i))) as Vec3 };
    }
  }
  // A point that no object was picked for (an image edge, a guide, a point held on an axis): the smallest surface it touches.
  function anchorNear(point: Vec3): MeasureAnchor | undefined {
    let best: THREE.Object3D | null = null, size = Infinity;
    for (const root of surfaceRoots()) {
      const box = localBox(root), k = root.getWorldScale(new THREE.Vector3());
      if (!box) continue;
      const near = box.clone().expandByVector(new THREE.Vector3(0.01 / Math.abs(k.x), 0.01 / Math.abs(k.y), 0.01 / Math.abs(k.z))), d = box.getSize(new THREE.Vector3()).multiply(k).length(); // within 1 cm
      if (d < size && near.containsPoint(new THREE.Vector3(...point).applyMatrix4(root.matrixWorld.clone().invert()))) { best = root; size = d; }
    }
    return anchorAt(best, point);
  }
  const anchorOnProjector = (x: Projector, point: Vec3): MeasureAnchor => ({ id: x.id, f: new THREE.Vector3(...point).applyMatrix4(matrixOf(x).invert()).toArray() as Vec3 });
  function anchorPoint(a: MeasureAnchor): Vec3 | null {
    if (a.plus) return reachCache.get(a.id)?.hit?.point ?? null;
    const prj = activeProjectors(store.project.value).find((x) => x.id === a.id);
    if (prj) return new THREE.Vector3(...a.f).applyMatrix4(matrixOf(prj)).toArray() as Vec3;
    const root = surfaces.get(a.id)?.root, box = root && localBox(root);
    if (!root || !box) return null;
    const s = box.getSize(new THREE.Vector3());
    return new THREE.Vector3(...a.f.map((f, i) => (s.getComponent(i) > 1e-9 ? f * s.getComponent(i) : f - 0.5))).add(box.min).applyMatrix4(root.matrixWorld).toArray() as Vec3;
  }
  const seen: Seen = { matrix: (id) => { const r = surfaces.get(id)?.root; r?.updateWorldMatrix(true, false); return r?.matrixWorld ?? null; }, box: (id) => { const r = surfaces.get(id)?.root; return r ? localBox(r) : null; }, hit: (id) => reachCache.get(id)?.hit ?? null };
  function followMeasures() {
    const moves: [string, 'a' | 'b', Vec3][] = [], autos: { id: string; line: NonNullable<ReturnType<typeof autoLine>> }[] = [], sides: { id: string; line: { a: Vec3; b: Vec3; dir: Vec3 } }[] = [], p = store.project.value;
    for (const m of p.measurements) if (m.auto && m.aAt && m.bAt) {
      const line = autoLine(p, m.auto, m.aAt.id, m.bAt.id, seen), off = measureOffset(p, m), by = (v: Vec3) => v.map((x, i) => x + off[i]) as Vec3;
      if (!line) continue;
      const now = { a: by(line.a), b: by(line.b), ...(line.arc && { arc: { ...line.arc, c: by(line.arc.c) } }) }, flat = (x: typeof now) => [...x.a, ...x.b, ...(x.arc ? [...x.arc.c, ...x.arc.u, ...x.arc.v, x.arc.deg] : [])], was = flat(m as typeof now);
      if (flat(now).some((v, i) => !(Math.abs(v - was[i]) < 1e-6))) autos.push({ id: m.id, line: now });
    } else if (m.arc && !m.auto) {
      if (!m.aAt && !m.bAt && !m.cAt) continue;
      const off = measureOffset(p, m), to = (at?: MeasureAnchor) => { const q = at && anchorPoint(at); return q ? q.map((x, i) => x + off[i]) as Vec3 : undefined; };
      const was = m as ArcLine, now = followed(was, { a: to(m.aAt), b: to(m.bAt), c: to(m.cAt) }), flat = (x: ArcLine) => [...x.a, ...x.b, ...x.arc.c, ...x.arc.u, x.arc.deg];
      if (now && flat(now).some((v, i) => Math.abs(v - flat(was)[i]) > 1e-6)) autos.push({ id: m.id, line: now });
    } else for (const k of ['a', 'b'] as const) {
      const at = m[`${k}At`], on = at && anchorPoint(at), off = on && measureOffset(store.project.value, m), q = on && off && on.map((v, i) => v + off[i]) as Vec3; // a moved dimension stays where it was put, off its points
      if (q && Math.hypot(q[0] - m[k][0], q[1] - m[k][1], q[2] - m[k][2]) > 1e-6) moves.push([m.id, k, q]);
    }
    for (const g of p.measurements) { // the guide of an angle lies on its second side
      const m = g.of && p.measurements.find((x) => x.id === g.of), at = m && m.arc?.c; if (!at || !g.dir) continue;
      const d = new THREE.Vector3(...m.b).sub(new THREE.Vector3(...at)).normalize().toArray() as Vec3;
      if ([...at.map((v, i) => v - g.b[i]), ...d.map((v, i) => v - g.dir![i])].some((v) => Math.abs(v) > 1e-6)) sides.push({ id: g.id, line: { a: at, b: at, dir: d } });
    }
    if ((moves.length || autos.length || sides.length) && !store.guard?.on()) queueMicrotask(() => store.commit('Measurements follow', (d) => { for (const { id, line } of [...autos, ...sides]) Object.assign(d.measurements.find((x) => x.id === id) ?? {}, line); for (const [id, k, q] of moves) { const m = d.measurements.find((x) => x.id === id); if (m) m[k] = q; } }, { amend: true }));
  }

  const surfaceRoots = () => [...surfaces.values()].map((e) => e.root).filter((r) => r.visible);

  const people = createPeople((t) => nodeAnalysis ? nodeAnalysis.withSkin(t) : withSkin(material as THREE.ShaderMaterial, t), () => onRedraw?.());
  // each drawing picks the detail of every person for its own camera; the shadow and figure maps (overrideMaterial) take the light one
  const metals = new Map<string, Metal>(); // by surface
  const frost = createFrost(renderer, nodeAnalysis?.back ?? backUniforms, metals, scene);
  scene.onBeforeRender = (r, _s, camera) => {
    if (!scene.overrideMaterial) frost(camera, (nodeAnalysis ? nodeAnalysis.u.mode : (material as THREE.ShaderMaterial).uniforms.uMode).value === 0 && (!wire || inside > 0)); // where the shader adds them
    for (const b of selectionBoxes.children) b.visible = 'tintOf' in b.userData ? (!lights.has(b.userData.tintOf) || !!b.userData.light === lightOn) : !b.userData.of || b.userData.of !== camera.userData.eyesOf; // no box round your own eyes
    if (plainNext) showPlain(!scene.overrideMaterial);
    people.show(scene.overrideMaterial ? null : camera, camera.userData.height ?? r.getSize(new THREE.Vector2()).y);
  };

  // X-ray, like SketchUp's: surfaces are see-through and their edges are drawn. Light, shadows and figures don't change.
  let wire = structureWire.value; // as drawn now: split view changes it from view to view
  // A report picture with the light inside (snapshot in viewport.ts): lit faces solid, everything else only as lines. 0 = off, else uXray in shader.ts.
  let inside: 0 | 1 | 2 = 0;
  function xray(m: THREE.Material) {
    const on = wire, solid = inside > 0 && m !== darkMat;
    if (!m.userData.glass) { m.transparent = on; m.depthWrite = !on || solid; } // glass always is
    m.opacity = on && !solid ? XRAY : 1; m.alphaTest = solid && nodeAnalysis ? 0.5 : 0; m.forceSinglePass = true; m.needsUpdate = true;
  }
  const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>(), edgeLine = new THREE.LineBasicMaterial({ color: 0xd8dbe0, transparent: true, opacity: 0.75 });
  const netCache: typeof edgeCache = new WeakMap(), netLine = new THREE.LineBasicMaterial({ color: 0xd8dbe0, transparent: true, opacity: 0.22 });
  function xrayEdges(root: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [], on = wire;
    root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.material !== structMat) meshes.push(m); });
    // edges: the sharp ones. net: every facet of a round shape, which has no sharp ones (not on heavy models: too many lines)
    for (const m of meshes) for (const [key, show, angle, cache, line] of [['edges', on, 20, edgeCache, edgeLine], ['net', on && inside > 0 && m.geometry.getAttribute('position')?.count < 20000, 1, netCache, netLine]] as const) {
      const old = m.userData[key] as THREE.LineSegments | undefined;
      if (old) old.visible = show;
      if (old || !show) continue;
      let g = cache.get(m.geometry);
      if (!g) cache.set(m.geometry, g = new THREE.EdgesGeometry(m.geometry, angle));
      const l = m.userData[key] = new THREE.LineSegments(g, line);
      l.raycast = () => {}; // clicks and snaps go to the surface
      m.add(l);
    }
  }

  // A surface with its own content (video or image): the analysis material plus that texture, one per file, shared by every
  // surface that shows it. The content only shows where a projector on the 'surface' pattern lights it (see shader.ts).
  const contentMaterials = new Map<string, THREE.Material>();
  const contentKey = (s?: Surface) => s?.video ? `video:${videoKey(s.video)}` : s?.image ? `image:${s.image}` : s?.pattern ? `pattern:${s.id}:${s.pattern}:${s.name}:${s.patternColor ?? ''}` : '';
  const patternContent = new Map<string, { s: Surface; size: [number, number]; canvas: HTMLCanvasElement; t: THREE.CanvasTexture }>(); // animated ones redraw each frame
  const analysisWith = (t: THREE.Texture | null, rear?: boolean) => nodeAnalysis ? nodeAnalysis.withContent(t, rear) : withContent(material as THREE.ShaderMaterial, t, rear);
  function rearMaterial() { // rear projection without content of its own
    let m = contentMaterials.get('rear');
    if (!m) { contentMaterials.set('rear', m = analysisWith(null, true)); xray(m); }
    return m;
  }
  // Any of the materials above on glass (asPane in analysis/shader.ts).
  function paneMaterial(of: THREE.Material) {
    const k = `pane:${of.uuid}`;
    let m = contentMaterials.get(k);
    if (!m) { m = nodeAnalysis ? nodeAnalysis.asPane(of) : asPane(of as THREE.ShaderMaterial); m.userData.glass = true; contentMaterials.set(k, m); xray(m); }
    return m;
  }
  // Any of them on metal: one for each surface, as each has its own picture of what it mirrors.
  function metalMaterial(of: THREE.Material, s: Surface) {
    const k = `metal:${s.id}:${of.uuid}`, metal = metals.get(s.id)!;
    let m = contentMaterials.get(k);
    if (!m) { m = nodeAnalysis ? nodeAnalysis.asMetal(of, metal.u) : asMetal(of as THREE.ShaderMaterial, metal.u); contentMaterials.set(k, m); xray(m); }
    return m;
  }
  function dropMetal(id: string) {
    metals.delete(id);
    for (const k of contentMaterials.keys()) if (k.slice(0, k.lastIndexOf(':')) === `metal:${id}`) dropMaterial(k);
  }
  function ndiTexture(name: string) {
    const f = ndiFeed(name), t = new THREE.CanvasTexture(f.canvas);
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; // as a VideoTexture: a new picture many times a second
    f.hooks.add((resized) => { if (resized) t.dispose(); t.needsUpdate = true; });
    return t;
  }
  function dropMaterial(k: string) { // with its picture, and those made from it
    const m = contentMaterials.get(k); if (!m) return;
    (m.userData.plan ?? m.userData.content)?.dispose();
    contentMaterials.delete(k); m.dispose();
    for (const g of contentMaterials.keys()) if (g.endsWith(m.uuid)) dropMaterial(g);
  }
  // What was made from files the project no longer has (another project opened, a picture replaced): Undo makes it again.
  function forget(p: Project) {
    for (const c of [assetCache, joinedCache]) for (const id of c.keys()) if (!p.assets[id]) c.delete(id);
    for (const [k, job] of lightCache) if (!p.assets[k.split('|')[0]]) { lightCache.delete(k); void job.then((g) => g?.dispose()); }
    for (const [k, m] of contentMaterials) if (m.userData.asset && !p.assets[m.userData.asset]) dropMaterial(k);
  }
  function contentMaterial(s: Surface, size: [number, number]) {
    const k = contentKey(s) + (s.rear ? ':rear' : '') + (s.pattern && !s.video && !s.image ? `:${size.map((v) => v.toFixed(3))}` : '');
    let m = contentMaterials.get(k);
    if (!m && s.pattern && !s.video && !s.image) {
      for (const [old, c] of patternContent) if (c.s.id === s.id) { patternContent.delete(old); dropMaterial(old); } // its earlier pattern or size
      const canvas = document.createElement('canvas');
      drawSurfacePattern(canvas, s, size[0], size[1], store.project.value);
      const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      patternContent.set(k, { s, size, canvas, t });
      m = analysisWith(t, s.rear);
      m.userData.content = t;
      contentMaterials.set(k, m); xray(m);
    }
    if (!m) {
      const a = s.image ? store.project.value.assets[s.image] : undefined;
      const t = s.video?.ndi ? ndiTexture(s.video.name) : s.video ? new THREE.VideoTexture(playerFor(s.video))
        : new THREE.TextureLoader().load(a ? `data:${a.format};base64,${a.data}` : '', () => onRedraw?.());
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; // UVs past 0-1 tile, as in the 3D app the model came from
      m = analysisWith(t, s.rear);
      m.userData.content = t; if (!s.video) m.userData.asset = s.image;
      contentMaterials.set(k, m); xray(m);
    }
    return m;
  }
  // A dome or a globe can show the patterns made for them, from a projector or as its own content.
  const ownGlobe = (s: Surface) => (isGlobe(s) && !s.video && !s.image ? globeIndex(s.pattern) : -1);
  const ownGlobes = new Set<string>(); // the patterns domes and globes have as their own content
  function globeMaterial(s: Surface, size: [number, number]) {
    const own = ownGlobe(s); if (own >= 0) ownGlobes.add(s.pattern!);
    const content = own < 0 && contentKey(s) ? contentMaterial(s, size) : null, axes = globeAxes(s);
    const k = `globe:${axes}:${own}:${content?.uuid ?? ''}`;
    let m = contentMaterials.get(k);
    if (!m) {
      m = nodeAnalysis ? nodeAnalysis.withGlobe(content?.userData.content ?? null, axes, own) : withGlobe((content ?? material) as THREE.ShaderMaterial, axes, own);
      contentMaterials.set(k, m); xray(m);
    }
    return m;
  }
  // A floor plan is printed on its floor: seen without a projector, with the light on top.
  const hasPlan = (s?: Surface) => !!s?.plan && !s.planOff;
  function planMaterial(s: Surface, size: [number, number]) {
    const content = contentKey(s) ? contentMaterial(s, size) : null, k = `plan:${s.plan}:${!!s.noLight}:${content?.uuid ?? ''}`;
    let m = contentMaterials.get(k);
    if (!m) {
      const a = store.project.value.assets[s.plan!], t = new THREE.TextureLoader().load(a ? `data:${a.format};base64,${a.data}` : '', () => onRedraw?.());
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; // sharp when seen at a low angle
      m = nodeAnalysis ? nodeAnalysis.withPlan(content?.userData.content ?? null, t, !s.noLight) : withPlan((content ?? material) as THREE.ShaderMaterial, t, !s.noLight);
      m.userData.plan = t; m.userData.asset = s.plan;
      m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; // on top of a floor at the same height
      contentMaterials.set(k, m); xray(m);
    }
    return m;
  }
  // Has it a UV map someone made? Not when every point has the same UV (some exporters), nor on an unpainted SketchUp face
  // (its UVs just count inches). A painted one is as it was laid out in SketchUp.
  const hasUv = (m: THREE.Mesh, format?: string) => { const uv = m.geometry?.getAttribute('uv'); if (!uv) return false;
    if (format === 'skp' && ![m.material].flat().some((x) => (x as THREE.MeshStandardMaterial).map)) return false;
    for (let i = 1; i < uv.count; i++) if (Math.abs(uv.getX(i) - uv.getX(0)) > 1e-6 || Math.abs(uv.getY(i) - uv.getY(0)) > 1e-6) return true;
    return false; };
  // Content is placed by the mesh's own UVs, turned so it never shows mirrored or upside down: glTF (and SketchUp, read through glTF) counts V from the top,
  // inward shapes (curved screen, dome) and mirrored copies are seen from the other side. A mesh without UVs gets a flat
  // mapping over its two largest sides, upright and read from the side its faces point to.
  function contentUv(g: THREE.BufferGeometry, own: boolean, mirrorU: boolean, flipV: boolean) {
    const pos = g.getAttribute('position'); if (!pos) return g;
    g = g.clone();
    if (!own) {
      g.computeBoundingBox();
      const b = g.boundingBox!, size = b.getSize(new THREE.Vector3()).toArray(), [i, j, k] = [0, 1, 2].sort((x, y) => size[y] - size[x]);
      const nrm = g.getAttribute('normal'); let facing = g.userData.facing?.[k] ?? 0; // facing: a packed model's points are merged, so it brings its own sums
      if (!g.userData.facing) for (let q = 0; q < nrm.count; q++) facing += nrm.getComponent(q, k);
      // v runs up (Y) when Y is one of the two sides, else away (-Z) on a floor; u runs to the viewer's right: up × normal
      const vAx = i === 1 || j === 1 ? 1 : j, uAx = vAx === i ? j : i, vSign = vAx === 1 ? 1 : (vAx === 2 ? -1 : 1);
      const up = [0, 0, 0], n = [0, 0, 0]; up[vAx] = vSign; n[k] = facing < 0 ? -1 : 1;
      const right = new THREE.Vector3(...up).cross(new THREE.Vector3(...n)).toArray(), uSign = right[uAx] < 0 ? -1 : 1;
      const uv = new Float32Array(pos.count * 2), lo = b.min.toArray(), t = (p: number, a: number, sg: number) => { const x = (pos.getComponent(p, a) - lo[a]) / (size[a] || 1); return sg < 0 ? 1 - x : x; };
      for (let p = 0; p < pos.count; p++) { uv[p * 2] = t(p, uAx, uSign); uv[p * 2 + 1] = t(p, vAx, vSign); }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const uv = g.getAttribute('uv');
    if (mirrorU || flipV) for (let p = 0; p < uv.count; p++) uv.setXY(p, mirrorU ? 1 - uv.getX(p) : uv.getX(p), flipV ? 1 - uv.getY(p) : uv.getY(p));
    return g;
  }

  function useAnalysis(o: THREE.Object3D, s?: Surface) {
    const format = s?.kind === 'model' ? store.project.value.assets[s.model!.assetId]?.format.toLowerCase() : undefined;
    let square = false; // a UV map pattern fills the UV map's own square, whatever the model's shape
    if (format && s!.pattern?.startsWith('uv-')) o.traverse((c) => { if (hasUv(c as THREE.Mesh, format)) square = true; });
    // the surface's two largest sides (metres): a test pattern is drawn at that size so its cells stay square
    // shortcut: read before the surface's own scale is applied, so a scaled surface keeps its unscaled aspect; fold s.scale in if that matters
    if (!o.parent) o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).toArray().sort((x, y) => y - x), size: [number, number] = square ? [1, 1] : [b[0] || 1, b[1] || b[0] || 1];
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      if (!m.geometry.getAttribute('normal')) m.geometry.computeVertexNormals();
      if (contentKey(s)) {
        const f = s!.flip ?? [1, 1, 1], own = hasUv(m, format), gltf = own && /^(gl(b|tf)|skp)$/.test(format ?? '');
        m.geometry = contentUv(m.geometry, own, (f[0] < 0) !== (f[2] < 0) !== (s!.kind === 'curved' || s!.kind === 'dome'), (f[1] < 0) !== gltf);
      }
      if (!m.geometry.userData.parts && !m.geometry.boundsTree && (m.geometry.getAttribute('position')?.count ?? 0) > 3000) m.geometry.computeBoundsTree();
      m.material = hasPlan(s) ? planMaterial(s!, size) : s?.noLight ? darkMaterial() : s && isGlobe(s) ? globeMaterial(s, size) : contentKey(s) ? contentMaterial(s!, size) : s?.rear ? rearMaterial() : material;
      m.onBeforeRender = useGain as typeof m.onBeforeRender;
      m.layers.set(SURFACE_LAYER);
      if (isMetal(s)) m.material = metalMaterial(m.material as THREE.Material, s!);
      if (seeThrough(s)) { m.material = paneMaterial(m.material as THREE.Material); panes.add(m); m.layers.enable(PANE_LAYER); }
    });
  }

  // A project's models are read one after the other, so the bar can move between them.
  let bar: ReturnType<typeof progress> | null = null, asked = 0, read = 0, lastRead: Promise<unknown> = Promise.resolve();
  function inTurn(a: Asset) {
    asked++;
    const show = () => (bar ??= progress('Opening the models…')).step(asked > 1 ? read / asked : null);
    const job = lastRead.then(show).then(() => parseEmbedded(a));
    lastRead = job.catch(() => {}).then(() => { if (++read === asked) { bar?.close(); bar = null; asked = read = 0; } });
    return job;
  }

  function loadAsset(project: Project, id: string) {
    let p = assetCache.get(id);
    if (!p) {
      const a = project.assets[id];
      p = a ? inTurn(a) : Promise.reject(new Error('Model data is missing from this project'));
      assetCache.set(id, p);
    }
    return p;
  }

  // The same with its parts joined where there are very many (join-parts.ts); the separate ones are then let go: they are read again if something needs them.
  function loadJoined(project: Project, id: string) {
    let p = joinedCache.get(id);
    if (!p) joinedCache.set(id, p = loadAsset(project, id).then((o) => { const j = joinParts(o); if (j) assetCache.delete(id); return j ?? o; }));
    return p;
  }

  const seeThrough = (s?: Surface) => (s && takesLight(s) ? s.through ?? 0 : 0); // set to take no light: it blocks it all

  const isMetal = (s?: Surface) => !!s && !isStructure(s.kind) && s.kind !== 'person' && takesLight(s) && !seeThrough(s) && !hasPlan(s) && mirrorOf(s) > 0;

  function syncSurface(project: Project, s: Surface) {
    const key = (s.kind === 'model' ? `${s.model!.assetId}:${s.model!.part ?? ''}:${s.model!.without ?? ''}:${s.model!.units}:${s.model!.upAxis}` : `${s.kind}:${s.person ?? ''}:${JSON.stringify(s.params)}:${s.levels ?? ''}:${s.holes ?? ''}`)
      + `|${!!s.noLight}|${!!seeThrough(s)}|${isMetal(s)}|${!!s.rear}|${hasPlan(s) ? s.plan : ''}|${contentKey(s)}|${contentKey(s) || isGlobe(s) ? s.flip ?? '' : ''}`; // new content (or a mirror of it) rebuilds the surface with its material
    let e = surfaces.get(s.id);
    if (!e || e.key !== key) {
      if (e) { dispose(e.root); dropMetal(s.id); }
      const root = new THREE.Group();
      if (isMetal(s)) metals.set(s.id, { root, light: () => lights.get(root)?.mesh, u: nodeAnalysis?.mirror() ?? mirrorUniforms() });
      root.userData.pickId = effectorOfCopy(s.id) ?? s.id; root.userData.itemId = s.id; // a click on a live copy picks its effector, a double-click needs the copy
      scene.add(root);
      e = { root, key };
      surfaces.set(s.id, e);
      if (s.kind === 'model') {
        const entry = e, m = s.model!;
        const job = (contentKey(s) ? loadAsset : loadJoined)(project, m.assetId).then((obj) => { // content is laid on each part by itself
          if (surfaces.get(s.id) !== entry) return; // replaced meanwhile
          const copy = obj.clone(true);
          keepParts(copy, m);
          const inner = new THREE.Group();
          inner.scale.setScalar(unitScale(m.units));
          inner.rotation.set(...upAxisRotation(m.upAxis));
          inner.add(copy);
          useAnalysis(inner, s);
          entry.root.add(inner);
          quickRays(inner);
          tints.delete(entry.root);
          xrayEdges(entry.root);
          redrawShadows();
          entry.root.updateMatrixWorld(true); // the rays below read world matrices, which the next frame would only set after them
          modelsIn++; // beams already traced through the scene missed this model: trace them again
          updateSelection(); // the box can only be drawn once the model is in; beams re-reach
          followMeasures();
          if (isBig(inner)) void addLight(entry.root, inner, s);
        }).catch((err) => onModelError(`${s.name}: ${err.message}`)).finally(() => loading.delete(job));
        loading.add(job);
      } else if (s.kind === 'person') {
        const entry = e, job = people.add(root, s.person!, s.id, () => surfaces.get(s.id) === entry).then((on) => {
          if (!on) return;
          redrawShadows(); entry.root.updateMatrixWorld(true); updateSelection(); followMeasures(); onRedraw?.();
        }).catch((err) => onModelError(`${s.name}: ${err.message}`)).finally(() => loading.delete(job));
        root.userData.person = true;
        loading.add(job);
      } else if (isStructure(s.kind)) { // plain grey, not coloured by the analysis; still blocks light and can be clicked
        const m = new THREE.Mesh(sharedShape(s), structureMaterial());
        m.layers.set(SURFACE_LAYER); m.userData.structure = true;
        e.root.add(m);
      } else {
        e.root.add(new THREE.Mesh(buildSurfaceGeometry(s), material));
        useAnalysis(e.root, s);
        if (s.kind === 'screen' || s.kind === 'door') { // a screen's border and case, a door's frame: plain, and never counted as lit
          const m = new THREE.Mesh(s.kind === 'door' ? doorFrame(s.params) : screenFrame(s.params), darkMaterial());
          m.layers.set(SURFACE_LAYER); m.userData.structure = true;
          e.root.add(m);
        }
        xrayEdges(e.root);
      }
    }
    e.root.position.fromArray(s.position);
    e.root.rotation.set(...s.rotation);
    const k = s.scale ?? [1, 1, 1], fl = s.flip ?? [1, 1, 1];
    e.root.scale.set(k[0] * fl[0], k[1] * fl[1], k[2] * fl[2]);
    e.root.visible = s.visible;
    e.root.userData.gain = gainOf(s); e.root.userData.shine = shineOf(s); e.root.userData.frost = !seeThrough(s) ? 0 : isFrosted(s) ? Math.tan(Math.min(60, halfOf(s) || 60) * Math.PI / 180) : isSticker(s) ? -1 : 0;
    e.root.userData.metal = isMetal(s) ? mirrorOf(s) : 0; e.root.userData.spread = Math.tan(Math.min(60, halfOf(s)) * Math.PI / 180); e.root.userData.through = seeThrough(s); e.root.userData.rear = s.rear;
  }

  // A surface that takes no light, a screen's case and border: plain dark, whatever shines on it.
  let darkMat: THREE.Material | null = null;
  const darkMaterial = () => { if (!darkMat) xray(darkMat = shadedMaterial(0x4a4d52)); return darkMat!; };
  let structMat: THREE.MeshMatcapMaterial | null = null;
  function structureMaterial() {
    if (!structMat) {
      const m = structMat = shadedMaterial(0x8e949b);
      m.wireframe = wire;
    }
    return structMat;
  }

  async function addLight(root: THREE.Group, inner: THREE.Object3D, s: Surface) {
    const m = s.model!, drawn = !!contentKey(s), k = [m.assetId, m.part, m.without, m.units, m.upAxis, drawn && `uv${s.flip ?? ''}`].join('|'); // copies of a model share one; a mirrored one lays its content the other way
    let job = lightCache.get(k);
    if (!job) lightCache.set(k, job = import('./light-model').then((x) => x.lightModel(root, drawn)));
    const g = await job;
    if (!g || !inner.parent || root.parent !== scene) return; // none, or replaced meanwhile
    let mat: THREE.Material = material;
    inner.traverse((c) => { if ((c as THREE.Mesh).isMesh) mat = (c as THREE.Mesh).material as THREE.Material; });
    const mesh = new THREE.Mesh(g, mat);
    mesh.onBeforeRender = useGain as typeof mesh.onBeforeRender;
    mesh.layers.set(LIGHT_LAYER); mesh.matrixAutoUpdate = mesh.visible = false; mesh.raycast = () => {};
    if (seeThrough(s)) { panes.add(mesh); mesh.layers.enable(PANE_LAYER); }
    scene.add(mesh);
    lights.set(root, { inner, mesh }); lightEdges(root); lightDirty = true;
    updateSelection(true);
  }
  // In X-ray a light copy has the full model's edges, in one piece: its own are crooked.
  function lightEdges(root: THREE.Object3D) {
    const { inner, mesh } = lights.get(root)!;
    if (mesh.children[0]) mesh.children[0].visible = wire;
    if (mesh.children[0] || !wire) return;
    const pts: number[] = [], inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
    inner.traverse((c) => {
      const p = (c.userData.edges as THREE.LineSegments | undefined)?.geometry.getAttribute('position');
      if (!p) return;
      m.multiplyMatrices(inv, c.matrixWorld);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pts.push(v.x, v.y, v.z); }
    });
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), edgeLine);
    l.raycast = () => {}; l.layers.set(LIGHT_LAYER);
    mesh.add(l);
  }
  // Trusses and scaffolds are plain see-through boxes in a picture drawn while something moves. Their shadows keep the real
  // shape (a whole box would stop the light), so scene.onBeforeRender turns the boxes on for the eye only.
  const plainTint = selectTint.clone(); plainTint.color = PICKED; plainTint.opacity = 0.08; // both sides of a whole box: the full tint would hide what is inside
  let plainNext = false, plainMat: THREE.Material | null = null, plain: { m: THREE.Mesh; g: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[] }[] = [];
  function showPlain(on: boolean) {
    for (const { m, g, mat } of plain) { m.geometry = g; m.material = mat; }
    plain = [];
    if (!on) return;
    plainTint.visible = selectTint.visible; // not during a drag
    if (!plainMat) { plainMat = shadedMaterial(0x8e949b); plainMat.transparent = true; plainMat.opacity = 0.5; plainMat.depthWrite = false; plainMat.forceSinglePass = true; }
    for (const o of [...[...surfaces.values()].map((e) => e.root), ...selectionBoxes.children]) { // a selected one has its tint too
      const m = o.children[0] as THREE.Mesh | undefined, boxes = m?.geometry?.userData.plain as THREE.BufferGeometry | undefined;
      if (!boxes) continue;
      plain.push({ m: m!, g: m!.geometry, mat: m!.material });
      m!.geometry = boxes; m!.material = m!.material === structMat ? plainMat : plainTint;
    }
  }
  // The light copies in place of the big models, or back. The view's own loop turns them on for one drawing and off again,
  // so everything else (rays, figures, pictures, exports) always finds the full models.
  function setLight(on: boolean) {
    inMotion = on;
    lightOn = on && simplify.value && lights.size > 0;
    for (const [root, { inner, mesh }] of lights) {
      inner.visible = !lightOn; mesh.visible = lightOn && root.visible;
      mesh.matrix.copy(root.matrixWorld); mesh.matrixWorld.copy(root.matrixWorld); mesh.userData.gain = root.userData.gain; mesh.userData.shine = root.userData.shine; mesh.userData.through = root.userData.through; mesh.userData.frost = root.userData.frost;
    }
    plainNext = on && simplify.value; if (!on) showPlain(false);
  }

  // Trusses and scaffolds that are alike (an effector's copies) have one shape between them, kept while any of them stands.
  const shapes = new Map<string, { g: THREE.BufferGeometry; users: number }>();
  function sharedShape(s: Surface) {
    const k = JSON.stringify([s.kind, s.params, s.levels]);
    let e = shapes.get(k);
    if (!e) {
      shapes.set(k, e = { g: buildSurfaceGeometry(s), users: 0 }); e.g.userData.shape = k;
      if (e.g.getAttribute('position').count > 300) e.g.computeBoundsTree(); // fast rays: a report sends thousands past every truss
    }
    e.users++;
    return e.g;
  }
  function dropShape(g?: THREE.BufferGeometry) {
    if (!g) return;
    const e = shapes.get(g.userData.shape);
    if (e?.g === g) { if (--e.users > 0) return; shapes.delete(g.userData.shape); }
    g.dispose();
  }

  function dispose(o: THREE.Object3D) {
    const l = lights.get(o);
    if (l) { (l.mesh.children[0] as THREE.LineSegments | undefined)?.geometry.dispose(); l.mesh.removeFromParent(); panes.delete(l.mesh); lights.delete(o); } // the copy itself is shared
    if (!o.userData.person) o.traverse((c) => { // people share theirs
      panes.delete(c);
      dropShape((c as THREE.Mesh).geometry);
      if (c instanceof THREE.Sprite) { c.material.map?.dispose(); c.material.dispose(); } // a label's picture
    });
    o.removeFromParent();
  }

  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(SURFACE_LAYER);
  raycaster.firstHitOnly = true;
  let modelsIn = 0;
  const reachCache = new Map<string, { key: string; depth: number; hit: ReturnType<Probe>; lit?: ReturnType<Probe> }>(); // lit: a spot its light reaches, also when the centre misses

  // "+" where each image centre lands; a ring round it when the aim is locked to that point.
  // the "+" colour: the projector colour at full saturation; a white, grey or black projector gets its inverse (Edgar)
  const vivid = (c: string) => { const col = new THREE.Color(c), h = { h: 0, s: 0, l: 0 }; col.getHSL(h);
    return h.s < 0.08 ? new THREE.Color(1 - col.r, 1 - col.g, 1 - col.b) : new THREE.Color().setHSL(h.h, 1, 0.55); };
  const centreMarks = new Map<string, THREE.Group>();
  let aimHover: string | null = null; // the "+" under the mouse: drawn bigger and white
  function updateCentreMark(x: Projector, hit: ReturnType<Probe>) {
    let m = centreMarks.get(x.id);
    if (!m) {
      m = new THREE.Group();
      const mat = new THREE.LineBasicMaterial({ color: vivid(x.color), depthTest: false, transparent: true });
      m.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => new THREE.Vector3(a, b, 0))), mat));
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 32 }, (_, i) => new THREE.Vector3(Math.cos(i / 5.093) * 0.7, Math.sin(i / 5.093) * 0.7, 0))), mat);
      ring.name = 'lock';
      m.add(ring);
      m.traverse((o) => { o.layers.set(HELPER_LAYER); o.renderOrder = 8; });
      centreMarks.set(x.id, m); scene.add(m);
    }
    m.visible = !!hit;
    if (!hit) return;
    ((m.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).color.set(aimHover === x.id ? '#ffffff' : vivid(x.color));
    m.getObjectByName('lock')!.visible = !!x.aimLock;
    m.position.fromArray(hit.point);
    m.lookAt(new THREE.Vector3(...hit.point).add(new THREE.Vector3(...hit.normal)));
    m.scale.setScalar(Math.max(0.05, hit.distance * 0.025) * (aimHover === x.id ? 1.6 : 1));
  }

  // The selected projectors' image outline on the surfaces: drag it to zoom; orange when the lens is at its limit.
  const outlines = new Map<string, { key: string; line: THREE.LineSegments; segs: { a: Vec3; b: Vec3; side: number }[] }>();
  const atZoomEnd = (x: Projector) => x.ref.lensId !== 'custom' && x.limits.throwMax > x.limits.throwMin && (x.throwRatio <= x.limits.throwMin + 1e-6 || x.throwRatio >= x.limits.throwMax - 1e-6);
  const atLimit = (x: Projector) => atZoomEnd(x) || (x.ref.lensId !== 'custom' && atShiftEdge(x.limits, x.shiftH, x.shiftV));
  function updateOutline(x: Projector, key: string, selected: boolean) {
    if (!selected) return;
    let o = outlines.get(x.id);
    if (o?.key !== key) {
      const N = 24, pts: { p: Vec3 | null; side: number }[] = [];
      for (let side = 0; side < 4; side++) for (let i = 0; i < N; i++) { // sides: 0 bottom, 1 right, 2 top, 3 left
        const t = i / N, [u, v] = [[t, 0], [1, t], [1 - t, 1], [0, 1 - t]][side];
        pts.push({ p: probeFrom(x, rayDirection(x, u, v))?.point ?? null, side });
      }
      const segs: { a: Vec3; b: Vec3; side: number }[] = [];
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a.p && b.p && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < 2) segs.push({ a: a.p, b: b.p, side: a.side }); });
      if (o) dispose(o.line);
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs.flatMap((sg) => [new THREE.Vector3(...sg.a), new THREE.Vector3(...sg.b)])),
        new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 }));
      line.layers.set(HELPER_LAYER); line.renderOrder = 7;
      scene.add(line);
      o = { key, line, segs };
      outlines.set(x.id, o);
    }
    (o.line.material as THREE.LineBasicMaterial).color.set(atLimit(x) ? 0xff9f43 : 0xffffff);
  }
  // Where light lands. People don't stop it: someone walking through the beam must not move the + or the throw distance.
  // pastGlass: glass seen from the front does not count, as the eye goes through it.
  const probe = (origin: Vec3, dir: Vec3, pastGlass = false): ReturnType<Probe> => {
    raycaster.set(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize());
    raycaster.far = Infinity;
    const hit = raycaster.intersectObjects(surfaceRoots().filter((r) => !r.userData.person && !(pastGlass && r.userData.through && !r.userData.rear)), true)[0];
    return hit ? toSample(hit, raycaster.ray.direction) : null;
  };
  // A ray of a projector's light: a folded one (model/fold.ts) starts where it leaves the mirror; distance still counts from the lens.
  // Is there anything between two points (up to `gap` short of the second)? The same answer as probe gives, for the thousands of questions of a report:
  // it stops at the first thing it meets, passes by what is not on the way, and starts with what was in the way last time.
  const between = () => {
    const things: { o: THREE.Object3D; box: THREE.Box3 | null }[] = [], hits: THREE.Intersection[] = [], from = new THREE.Vector3(), way = new THREE.Vector3();
    for (const r of surfaceRoots()) if (!r.userData.person) r.traverse((o) => {
      if (!o.layers.test(raycaster.layers)) return;
      const m = o as THREE.InstancedMesh;
      if (m.isMesh) { const of = m.isInstancedMesh ? m : m.geometry; if (!of.boundingBox) of.computeBoundingBox(); }
      things.push({ o, box: m.isMesh ? (m.isInstancedMesh ? m : m.geometry).boundingBox!.clone().applyMatrix4(m.matrixWorld).expandByScalar(0.001) : null });
    });
    return (a: Vec3, b: Vec3, gap: number) => {
      from.fromArray(a); way.fromArray(b).sub(from); const far = way.length() - gap;
      if (far <= 0) return false;
      raycaster.set(from, way.normalize()); raycaster.far = far;
      const at = things.findIndex(({ o, box }) => { if (box && !raycaster.ray.intersectsBox(box)) return false; hits.length = 0; o.raycast(raycaster, hits); return hits.length > 0; });
      if (at > 0) things.unshift(...things.splice(at, 1));
      return at >= 0;
    };
  };
  const probeFrom = (x: Projector, dir: Vec3) => {
    if (!x.fold) return probe(x.position, dir);
    const k = dot(sub(x.fold.c, x.position), x.fold.n) / dot(dir, x.fold.n), h = probe(add(x.position, scale(dir, k)), dir);
    return h && { ...h, distance: h.distance + k };
  };

  // projectors of the active layer: gizmos, image-centre marks, outlines of the selected ones
  function syncProjectors(p: Project, r = resolveScene(p)) {
    const surfacesKey = JSON.stringify(r.surfaces.filter((x) => x.visible && x.kind !== 'person')) + modelsIn;
    const list = activeProjectors(p), sel = new Set(withContents(p, store.selection.value)); // a selected group selects its projectors too
    const pids = new Set(list.map((x) => x.id));
    for (const [id, g] of gizmos) if (!pids.has(id)) { dispose(g); gizmos.delete(id); }
    const one = soloed(p, solo.value);
    for (const x of list) {
      let g = gizmos.get(x.id);
      if (!g) { g = createProjectorGizmo(x); gizmos.set(x.id, g); scene.add(g); }
      const fx = folded(x); // the light, after a fold mirror; the case stays where x is
      // Ray through the scene only when the projector or the surfaces changed: it is slow on big models.
      const key = JSON.stringify([x.position, x.pan, x.tilt, x.roll, x.throwRatio, x.shiftH, x.shiftV, x.resX, x.resY, x.mirror]) + surfacesKey;
      let reach = reachCache.get(x.id);
      if (reach?.key !== key) {
        const dir = rayDirection(fx), hit = probeFrom(fx, dir);
        reach = { key, depth: hit ? hit.distance * dot(dir, basis(fx).forward) : 6, hit, lit: hit };
        for (const [u, v] of hit ? [] : [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) reach.lit ??= probeFrom(fx, rayDirection(fx, u, v));
        reachCache.set(x.id, reach);
      }
      updateProjectorGizmo(g, x, reach.depth, sel.has(x.id), atLimit(x), reach.hit, p.settings.efficiency, fx,
        atZoomEnd(x) || (!!reach.hit && atSizeLimit(imageSizeAt(fx, reach.depth), makerLimits(x))));
      if (one && one !== x && !sel.has(x.id)) g.userData.lines.visible = g.userData.beam = false; // a dark projector has no beam
      frames.set(x.id, { corners: cornersAt(fx, reach.depth), depth: reach.depth });
      updateCentreMark(x, reach.hit);
      updateOutline(fx, key, sel.has(x.id));
    }
    // cameras: their picture's edge where the middle of it lands
    const cids = new Set(r.cameras.map((x) => x.id));
    for (const [id, g] of cams) if (!cids.has(id)) { dispose(g); cams.delete(id); }
    for (const c of r.cameras) {
      let g = cams.get(c.id);
      if (!g) { g = createCameraGizmo(c); cams.set(c.id, g); scene.add(g); }
      const key = JSON.stringify([c.position, c.rotation]) + surfacesKey, lens = cameraLens(c);
      let reach = reachCache.get(c.id);
      if (reach?.key !== key) { const hit = probe(c.position, basis(lens).forward); reachCache.set(c.id, reach = { key, depth: hit?.distance ?? 6, hit }); }
      updateCameraGizmo(g, c, cornersAt(lens, reach.depth), sel.has(c.id));
    }
    for (const [id, m] of centreMarks) if (!pids.has(id)) { dispose(m); centreMarks.delete(id); }
    for (const [id, o] of outlines) if (!pids.has(id) || !sel.has(id)) { dispose(o.line); outlines.delete(id); }
  }

  function syncAll(p: Project) {
    const r = resolveScene(p);
    wantNdi(new Set([...r.surfaces.map((s) => s.visible && s.video), ...litProjectors(p).map((x) => x.pattern === 'video' && x.patternOptions?.video)].flatMap((v) => v && v.ndi ? [v.name] : [])));
    // surfaces (effector copies included; visible already folds in layers and switched-off nodes)
    const ids = new Set(r.surfaces.map((s) => s.id));
    for (const [id, e] of surfaces) if (!ids.has(id)) { dispose(e.root); dropMetal(id); surfaces.delete(id); }
    // where changed surfaces were and are: only the lenses that see one of these places need a new shadow map
    const surfKeys = new Map(r.surfaces.map((s) => [s.id, JSON.stringify(s)])), touched: THREE.Box3[] = [];
    const sameSurfaces = surfKeys.size === lastSurfaces.size && r.surfaces.every((s) => lastSurfaces.has(s.id));
    for (const s of r.surfaces) {
      const root = sameSurfaces && lastSurfaces.get(s.id) !== surfKeys.get(s.id) ? surfaces.get(s.id)?.root : undefined;
      if (root) touched.push(new THREE.Box3().setFromObject(root));
      syncSurface(p, s);
      if (root) touched.push(new THREE.Box3().setFromObject(surfaces.get(s.id)!.root));
    }
    forget(p);
    scene.updateMatrixWorld(true);

    syncProjectors(p, r);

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
    for (const m of p.measurements) {
      const key = JSON.stringify([m.a, m.b, m.arc, m.guide, m.dir, m.label, m.note, m.textSize ?? measureSize.value, colorOf(m), lengthUnit.value]);
      let e = measures.get(m.id);
      if (e?.key !== key) {
        if (e) dispose(e.g);
        e = { g: createMeasureGizmo(m), key };
        measures.set(m.id, e);
        scene.add(e.g);
      }
    }
    showDimensions();

    // node and effector markers: small axes at their pivot
    const nids = new Set([...p.nodes, ...p.effectors, ...p.instances].map((n) => n.id));
    for (const [id, m] of markers) if (!nids.has(id)) { m.removeFromParent(); m.dispose(); markers.delete(id); }
    for (const n of [...p.nodes, ...p.effectors, ...p.instances]) {
      let m = markers.get(n.id);
      if (!m) { m = new THREE.AxesHelper(0.6); m.setColors(new THREE.Color(0xff3b3b), new THREE.Color(0x3e8ef7), new THREE.Color(0x46c758)); m.scale.z = -1; m.layers.set(HELPER_LAYER); // Z up: blue vertical, green +Y (data -z)
        m.userData.pickId = n.id; markers.set(n.id, m); scene.add(m); }
      m.position.fromArray(n.position);
      if ('rotation' in n && n.rotation) m.rotation.set(...n.rotation); else m.rotation.set(0, 0, 0);
      m.visible = shown(p, n);
    }

    // which shadow maps need redrawing
    const seen = p.settings.mode === 'cameras', list = seen ? cameraLenses(p) : litProjectors(p, solo.value);
    const projKeys = new Map(list.map((x) => [x.id, JSON.stringify([x.position, x.pan, x.tilt, x.roll, x.stack ? stackOffsets(x) : 0, x.throwRatio, x.shiftH, x.shiftV, x.resX, x.resY])]));
    const changed = list.filter((x) => lastProjectors.get(x.id) !== projKeys.get(x.id));
    const pose = (k?: string) => k && JSON.stringify(JSON.parse(k).slice(0, 5)); // a moved or turned case (or a changed stack) shadows the others' light: redraw them all
    const moved = changed.some((x) => pose(lastProjectors.get(x.id)) !== pose(projKeys.get(x.id)));
    const sameSet = lastProjectors.size === projKeys.size && [...projKeys.keys()].every((k, i) => [...lastProjectors.keys()][i] === k);
    const cases = seen ? JSON.stringify(r.projectors.map((x) => [x.id, x.position, x.pan, x.tilt, x.roll, x.body, x.stack ? stackOffsets(x) : 0])) : ''; // a projector's case can stand in a camera's way
    if (!sameSurfaces || !sameSet || cases !== lastCases) redrawShadows();
    else if (touched.length) redrawShadows(list.filter((x) => touched.some((b) => lensSees(x, b))).map((x) => x.id));
    if (sameSurfaces && sameSet && changed.length) { // one projector, or all copies of an effector
      redrawShadows(changed.map((x) => x.id));
      // its case also shadows the others' light: redraw theirs once it stops moving, not on every drag step
      if (moved && list.length > 1) { clearTimeout(settle); settle = setTimeout(() => { redrawShadows(); onRedraw?.(); }, 200); }
    }
    lastSurfaces = surfKeys; lastProjectors = projKeys; lastCases = cases;

    updateSelection(true);
    followMeasures();
  }

  const lensCam = new THREE.PerspectiveCamera(), lensFrustum = new THREE.Frustum();
  function lensSees(x: Projector, box: THREE.Box3) {
    placeCamera(lensCam, x);
    return lensFrustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(lensCam.projectionMatrix, lensCam.matrixWorldInverse)).intersectsBox(box);
  }

  const itemOf = (o: THREE.Object3D | null): string | undefined => { while (o && !o.userData.pickId) o = o.parent; return o?.userData.itemId ?? o?.userData.pickId; }; // the very item, a single copy too
  // An item and all it holds, live copies too: their ids and what stands for them in the scene.
  function holds(id: string) {
    const own = [id, ...descendants(store.project.value, id).map((d) => d.id)];
    const objs = [...own.map(objectFor), ...[...surfaces.keys(), ...gizmos.keys(), ...cams.keys()].filter((k) => own.some((o) => k.startsWith(`${o}~`))).map(objectFor)]
      .filter((o): o is THREE.Object3D => !!o && !(o instanceof THREE.AxesHelper && own.length > 1));
    return { own, objs };
  }
  // What a click would pick, lit up under the cursor (interact.ts). part: only this part of a joined model. The beta renderer draws a plain box.
  const hoverLine = nodeAnalysis ? null : createOutline(HELPER_LAYER, POINTED, 0.14, 1, 12), pickedLine = nodeAnalysis ? null : createOutline(HELPER_LAYER, PICKED, 0.14, 0.75, 11);
  const hoverBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry()), new THREE.LineDashedMaterial()); hoverBox.material.color = POINTED;
  hoverBox.layers.set(HELPER_LAYER); hoverBox.visible = false; hoverBox.raycast = () => {};
  if (pickedLine) { pickedLine.quad.name = 'picked-line'; scene.add(hoverLine!.quad, pickedLine.quad); } else scene.add(hoverBox);
  // The shapes of these objects, for their outline: solid things, and a dimension's thin lines. part: only this part of a joined model.
  function shapesOf(objs: THREE.Object3D[], fill: (o: THREE.Object3D) => boolean, part?: string) {
    const out: MaskPart[] = [], thin = new Set<THREE.Object3D>([...measures.values()].map((e) => e.g));
    for (const o of objs) {
      if (o instanceof THREE.AxesHelper) continue;
      const f = fill(o), l = lights.get(o);
      if (l && !part) out.push({ mesh: l.mesh, fill: f }); // seen in its place while the view moves
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!(m.isMesh || (thin.has(o) && (c as THREE.Line).isLine)) || (m.material as THREE.Material).visible === false) return; // not the unseen rod that makes a dimension easy to click
        if (!part) { out.push({ mesh: m, fill: f }); return; }
        const ranges = (m.geometry.userData.parts as PartRange[] | undefined)?.filter((x) => x.name === part);
        if (ranges?.length) out.push({ mesh: m, fill: f, ranges });
      });
    }
    return out;
  }
  let hovering: HoverTarget | null = null;
  function showHover(h: HoverTarget | null) {
    hovering = h;
    const objs = h ? holds(h.id).objs.filter((o) => o.visible) : [];
    if (hoverLine) {
      const fill = !!h?.inside && !h.locked && store.project.value.settings.mode === 'coverage'; // no fill over the colours of a map
      hoverLine.show(shapesOf(objs, () => fill, h?.part), !!h?.locked);
    } else {
      const box = new THREE.Box3(); objs.forEach((o) => box.expandByObject(o)); hoverBox.visible = !box.isEmpty();
      if (hoverBox.visible) { box.expandByScalar(0.03); box.getCenter(hoverBox.position); box.getSize(hoverBox.scale); const m = hoverBox.material; m.dashSize = 0.06; m.gapSize = h!.locked ? 0.04 : 0; hoverBox.computeLineDistances(); }
    }
  }
  const shown = (p: Project, x: { parentId?: string; visible?: boolean; viewLayerId?: string }) => x.visible !== false && viewLayerOn(p, x) && ancestors(p, x).every((n) => n.visible && viewLayerOn(p, n));
  // on: true for a report or exported picture, which has them whatever the button says. The Scene list's own hiding always counts.
  function showDimensions(on = dimensionsOn.value) {
    const p = store.project.value;
    for (const m of p.measurements) { const e = measures.get(m.id); if (e) e.g.visible = (on || !!m.guide) && shown(p, m); }
  }

  function updateSelection(fromSync = false) {
    if (!fromSync) syncProjectors(store.project.value); // outlines and highlighted gizmos follow the selection
    for (const o of selectionBoxes.children) if (o instanceof THREE.Box3Helper) o.dispose(); // the tints are kept
    selectionBoxes.clear();
    const p = store.project.value, map = p.settings.mode !== 'coverage'; // no tint over the colours of a map: they would no longer match its legend
    for (const [id, e] of measures) { const s = e.g.getObjectByName('measure-shaft'); if (s) s.visible = store.selection.value.includes(id); }
    const open = store.open.value; // the component being edited in place: a blue box round it, like SketchUp's dashed one
    const inOpen = open ? descendants(p, open).map((d) => d.id) : [], insides = new Set(inOpen); // with the copies made in it
    const roots = open ? [...inOpen, ...[...surfaces.keys(), ...gizmos.keys(), ...cams.keys()].filter((k) => k.includes('~') && insides.has(k.split('~')[0]))].map(objectFor).filter((o): o is THREE.Object3D => !!o && !(o instanceof THREE.AxesHelper)) : [];
    fade.set(map || nodeAnalysis ? [] : roots.flatMap((o) => { const l = lights.get(o); return l ? [o, l.mesh] : [o]; }));
    if (open) {
      const box = new THREE.Box3();
      roots.forEach((o) => box.expandByObject(o));
      if (!box.isEmpty()) { const h = new THREE.Box3Helper(box.expandByScalar(0.08), 0x3fb7ff); h.layers.set(HELPER_LAYER); selectionBoxes.add(h); }
    }
    const lit: THREE.Object3D[] = [], locked = (k: string) => isLocked(p, k.split('~')[0]); // what is locked gets its border only, no colour over it (Edgar)
    for (const id of store.selection.value) {
      if (measures.has(id)) { lit.push(measures.get(id)!.g); continue; } // a selected dimension draws thicker instead of boxed
      // a group, anchor, effector or instance shows one box round everything it holds (its live copies too)
      const { own, objs } = holds(id);
      const box = new THREE.Box3();
      objs.forEach((o) => box.expandByObject(o));
      if (box.isEmpty()) continue;
      lit.push(...objs);
      if (!pickedLine || !(surfaces.has(id) || gizmos.has(id) || cams.has(id) || seats.has(id))) { // one thing has its line; a group, anchor or array a box round it all as well
        const h = new THREE.Box3Helper(box.expandByScalar(0.03)); (h.material as THREE.LineBasicMaterial).color = PICKED;
        h.layers.set(HELPER_LAYER); h.userData.of = id;
        selectionBoxes.add(h);
      }
      // a selected surface or model part is also tinted (not in a map), so one part of a big model stands out (shares its geometry, no copy)
      if (!map) for (const [k, e] of surfaces) if (own.some((o) => k === o || k.startsWith(`${o}~`)) && !locked(k)) for (const t of tintsOf(e.root)) { t.matrix.copy(e.root.matrixWorld); selectionBoxes.add(t); }
    }
    const tinted = new Set<THREE.Object3D>([...surfaces.values()].filter((e) => !e.root.userData.person).map((e) => e.root)), thin = new Set<THREE.Object3D>([...measures.values()].map((e) => e.g));
    pickedLine?.show(shapesOf(lit, (o) => !tinted.has(o) && !thin.has(o) && !locked(itemOf(o) ?? ''))); // projectors, people, seats and cameras get their tint here
  }
  // Kept from edit to edit: a model of many parts has as many of them.
  const tints = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
  function tintsOf(root: THREE.Object3D) {
    const l = lights.get(root);
    let all = tints.get(root);
    if (all && all.length > 1 === !!l) return all;
    const full = new THREE.Group(), inv = root.matrixWorld.clone().invert(), over = (m: THREE.Mesh, at = new THREE.Matrix4()) => {
      const t = new THREE.Mesh(m.geometry, m.material instanceof THREE.ShaderMaterial ? surfaceTint : selectTint);
      t.matrixAutoUpdate = false; t.matrix.copy(at); t.layers.set(HELPER_LAYER);
      return t;
    };
    root.traverse((m) => {
      if (!(m instanceof THREE.Mesh) || m.userData.person) return;
      m.updateWorldMatrix(true, false);
      full.add(over(m, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    });
    all = [full, ...(l ? [over(l.mesh)] : [])];
    all.forEach((t, i) => { t.matrixAutoUpdate = false; t.userData = { tintOf: root, light: i > 0 }; });
    tints.set(root, all);
    return all;
  }

  function objectFor(id: string): THREE.Object3D | undefined {
    return surfaces.get(id)?.root ?? gizmos.get(id)?.userData.body ?? cams.get(id)?.userData.body ?? seats.get(id) ?? measures.get(id)?.g ?? markers.get(id);
  }

  // Animated test patterns: a new picture each time the view draws, up to about 60 a second. Where drawing them is slow
  // (many projectors) they step less often, so the rest of the app keeps a third of the time.
  let animFrame = 0, animAt = 0, animCost = 0;
  const animDue = () => performance.now() - animAt >= Math.max(12, animCost * 1.5);
  const animatedSurfaces = () => [...patternContent.values()].filter(({ s }) => { const e = surfaces.get(s.id); return MOVING.has(s.pattern!) && e?.root.visible && e.key.includes(`|${contentKey(s)}|`); }); // not those a surface no longer shows
  // Is an animated pattern on show and due for its next picture? The render loop asks on every frame.
  function animating() {
    const p = store.project.value;
    if (p.settings.mode !== 'coverage' || !animDue()) return false;
    const list = litProjectors(p, solo.value);
    return list.some((x) => MOVING.has(x.pattern!)) || (list.some((x) => x.pattern === 'surface') && (animatedSurfaces().length > 0 || p.surfaces.some((s) => s.visible && ownGlobe(s) >= 0 && MOVING.has(s.pattern!))));
  }

  const PIXEL_UNITS: ShotUnit[] = ['mm', 'px/m', 'stretch', 'sharp'];
  // Called by the render loop before drawing.
  let modeOverride: Project['settings']['mode'] | null = null; // report snapshots render another analysis without editing the project
  let unitOverride: ShotUnit | undefined, only: Set<string> | null = null; // only: a report picture with some of the projectors shining
  let warp: WarpLook | null = null; // the warp preview's own drawing of the show (viewport.ts warpShot)
  function shining() { // the lenses whose light (or sight) is drawn
    const p = store.project.value;
    return (modeOverride ?? p.settings.mode) === 'cameras' ? cameraLenses(p) : litProjectors(p, warp ? undefined : solo.value).filter((x) => !only || only.has(x.id)).map((x) => warp?.show(x) ?? x);
  }
  let shotStripes = true;
  const striped = () => (modeOverride ?? store.project.value.settings.mode) === 'cameras' || (modeOverride ? shotStripes : shadowsOn.value); // reports and exported pictures always have the stripes, share previews never, and Cameras is about what is hidden
  // After a move with light copies: draws one full shadow map that is still out of date; true while more are left. One in each
  // frame, with the last moving picture still up, so letting go of a big model is no halt.
  function nextShadow() {
    if (!lights.size || !shadowsDirty) return false;
    const list = shining(), left: Set<string> = shadowsDirty === true ? new Set(list.map((x) => x.id)) : shadowsDirty, x = list.find((x) => left.has(x.id));
    if (!x || left.size < 2) return false; // the last one comes with the picture
    shadows.render(scene, list, new Set([x.id]));
    left.delete(x.id); shadowsDirty = left;
    return true;
  }
  // The maps to draw before this picture. While something moves at most 16 of them, or fewer of a very big scene, longest waiting
  // first: every shadow is then a few pictures late, but the view keeps up. The first still picture draws the rest.
  function drawShadows(maps: typeof shadows, list: Projector[], dirty: true | Set<string>): Set<string> {
    if (dirty === true) { maps.render(scene, list); return new Set(); }
    const due = inMotion ? [...dirty].slice(0, Math.min(16, Math.max(1, Math.floor(20e6 / (maps.triangles || 1))))) : [...dirty];
    if (due.length) maps.render(scene, list, new Set(due));
    return new Set([...dirty].slice(due.length));
  }
  // The same projectors with their lens figures and what they are focused on: where the image centre lands, or else any spot their light reaches.
  const focusedOn = (list: Projector[]) => list.map((x) => {
    const r = reachCache.get(x.id), at = r?.hit ?? r?.lit;
    return focused(x, at ? dot(sub(at.point, x.position), basis(x).forward) : null);
  });
  function beforeRender(eye: Vec3 | null) {
    const p0 = store.project.value, mode = modeOverride ?? p0.settings.mode, seen = mode === 'cameras', list = shining();
    const p = modeOverride || seen ? { ...p0, settings: { ...p0.settings, mode, ...(unitOverride && { [PIXEL_UNITS.includes(unitOverride) ? 'pixelUnit' : 'brightnessUnit']: unitOverride }), blend: !seen && (warp?.blend ?? p0.settings.blend) } } : p0; // cameras don't blend: a spot two of them see is striped
    if (lightOn) {
      lightDirty = drawShadows(lightShadows, list, lightDirty);
    } else if (shadowsDirty) {
      const left = drawShadows(shadows, list, shadowsDirty);
      shadowsDirty = left.size ? left : false;
    }
    const shadowTex = lightOn ? lightShadows.texture : shadows.texture;
    const paneTex = (lightOn ? lightShadows : shadows).panes;
    if (nodeAnalysis) { nodeAnalysis.u.hasPanes.value = Number(!!paneTex); if (paneTex) nodeAnalysis.paneTex.value = paneTex; }
    else { const u = (material as THREE.ShaderMaterial).uniforms; u.uHasPanes.value = Number(!!paneTex); u.uPanes.value = paneTex; }
    const still = p.settings.mode !== 'coverage', due = !still && animDue(), t0 = performance.now();
    if (due) { animFrame++; animAt = t0; }
    if (!still) globes.need([...list.map((x) => x.pattern), ...(list.some((x) => x.pattern === 'surface') ? ownGlobes : [])]);
    const layers = patterns.update(p0, list, still ? null : animFrame);
    if (due) {
      if (list.some((x) => x.pattern === 'surface')) for (const c of animatedSurfaces()) { drawSurfacePattern(c.canvas, c.s, c.size[0], c.size[1], p0); c.t.needsUpdate = true; }
      animCost += (performance.now() - t0 - animCost) * 0.2;
    }
    // of every projector, also with one on Solo: it keeps the brightness it has in the show
    const brightest = still || seen ? 0 : brightestLux(only ? list : litProjectors(p0), (id) => reachCache.get(id)?.lit ?? null, p0.settings.efficiency);
    const drawn = p.settings.mode === 'pixels' && p.settings.pixelUnit === 'sharp' ? focusedOn(list) : list;
    (nodeAnalysis?.u.stripes ?? (material as THREE.ShaderMaterial).uniforms.uStripes).value = Number(striped());
    const dotsApart = Math.max(4, Math.round(modeOverride ? renderer.domElement.width / 240 : 6 * renderer.getPixelRatio())); // the same on every screen; in a picture by its width, as it is shown small
    if (nodeAnalysis) kit.node!.updateNodeAnalysis(nodeAnalysis, p, drawn, shadowTex, eye, { texture: patterns.texture, layers }, brightest, globes.list, dotsApart);
    else updateAnalysisUniforms(material as THREE.ShaderMaterial, p, drawn, shadowTex, eye, { texture: patterns.texture, layers }, brightest, globes.list, dotsApart);
  }

  store.subscribe(syncAll);
  effect(() => { void lengthUnit.value; void showBeams.value; void beamInfo.value; void solo.value; void measureColor.value; void originColor.value; void angleColor.value; void arcColor.value; void measureSize.value; untracked(() => { syncAll(store.project.value); onRedraw?.(); }); }); // labels and beams follow Settings, at once
  effect(() => { useAccent(accent.value); untracked(() => onRedraw?.()); });
  function setWire(on: boolean) {
    wire = on;
    for (const m of [material, darkMat, ...contentMaterials.values()]) if (m) xray(m);
    if (structMat) { structMat.wireframe = on; structMat.needsUpdate = true; }
    if (nodeAnalysis) nodeAnalysis.xrayed.value = on && !inside ? 1 : 0; else (material as THREE.ShaderMaterial).uniforms.uOpacity.value = on && !inside ? XRAY : 1; // shared by the content materials
    for (const e of surfaces.values()) xrayEdges(e.root);
    for (const root of lights.keys()) lightEdges(root);
  }
  effect(() => { const on = structureWire.value; untracked(() => { setWire(on); onRedraw?.(); }); });
  effect(() => { void shadowsOn.value; untracked(() => onRedraw?.()); });
  effect(() => { void dimensionsOn.value; untracked(() => { showDimensions(); onRedraw?.(); }); });
  effect(() => { void meshesIn.value; void proxyBodies.value; void splitView.value; void structureWire.value; untracked(() => { redrawShadows(); syncAll(store.project.value); onRedraw?.(); }); }); // the case shape (or its 3D file came in) or its wireframe changed: shadows too
  syncAll(store.project.value);

  return {
    animating, setLight, nextShadow, showDimensions, lightCopies: () => lights.size || Number([...surfaces.values()].some((e) => (e.root.children[0] as THREE.Mesh | undefined)?.geometry?.userData.plain)), // or plain boxes
    setAimHover: (id: string | null) => { if (id === aimHover) return; aimHover = id; syncAll(store.project.value); onRedraw?.(); },
    paint: (look: PaneLook) => { if (look.wire !== wire) setWire(look.wire); for (const g of [...gizmos.values(), ...cams.values()]) paintGizmo(g, look); }, // before each view is drawn
    setInside: (to: 0 | 1 | 2) => {
      const flip = !to !== !inside;
      inside = to;
      if (nodeAnalysis) nodeAnalysis.u.xray.value = to; else (material as THREE.ShaderMaterial).uniforms.uXray.value = to;
      if (flip) setWire(wire);
    },
    seen, focused: focusedOn, probe, between, probeLight: probeFrom, objectFor, surfaceRoots, anchorAt, anchorNear, anchorOnProjector,
    peopleDetails: people.details,
    exportRoots: () => (people.show(null), { surfaces: [...surfaces].map(([id, e]) => [id, e.root] as const), projectors: [...gizmos] }), // for the 3D file export
    fade, outlineOf: (id: string) => outlines.get(id)?.segs ?? [], frameOf: (id: string) => frames.get(id) ?? null, centreOf: (id: string) => reachCache.get(id)?.hit ?? null, beforeRender, updateSelection, material, modelsLoaded: () => modelsIn,
    steps: () => nodeAnalysis ? nodeAnalysis.u.steps.value : (material as THREE.ShaderMaterial).uniforms.uSteps.value, // what the shader draws with (tests)
    range: (): number[] => (nodeAnalysis ? nodeAnalysis.u.range.value : (material as THREE.ShaderMaterial).uniforms.uRange.value).toArray(),
    showHover, hovering: () => hovering, // hovering: for tests
    showTint(on: boolean) { selectTint.visible = surfaceTint.visible = on; if (pickedLine) pickedLine.quad.material.visible = on; onRedraw?.(); },
    pickables: () => [...surfaceRoots(), ...[...gizmos.values(), ...cams.values()].map((g) => g.userData.body), ...seats.values(), ...[...measures.values()].map((e) => e.g)],
    idFor(o: THREE.Object3D | null): string | undefined {
      while (o && !o.userData.pickId) o = o.parent;
      return o?.userData.pickId;
    },
    itemFor: itemOf,
    onRedraw: (fn: () => void) => { onRedraw = fn; }, // something changed outside a commit (an image loaded): draw again
    setModeOverride: (m: Project['settings']['mode'] | null, unit?: ShotUnit, stripes = true) => {
      const now = store.project.value.settings.mode;
      if (((m ?? now) === 'cameras') !== ((modeOverride ?? now) === 'cameras')) redrawShadows(); // the maps hold the other set of lenses
      modeOverride = m; unitOverride = unit; shotStripes = stripes;
    },
    setWarp: (w: WarpLook | null) => {
      warp = w;
      const out = w?.out ? litProjectors(store.project.value).findIndex((x) => x.id === w.out) : -1;
      if (nodeAnalysis) { nodeAnalysis.u.out.value = out; nodeAnalysis.u.grid.value = w?.grid ?? 0; }
      else { const u = (material as THREE.ShaderMaterial).uniforms; u.uOut.value = out; u.uGrid.value = w?.grid ?? 0; }
      for (const m of [darkMat, structMat] as (THREE.MeshMatcapMaterial | null)[]) if (m) { m.userData.colour ??= m.color.getHex(); m.color.setHex(out >= 0 ? 0 : m.userData.colour); } // they only block the light
      redrawShadows(); // with a projector on Solo the view has other shadow maps
    },
    setOnly: (ids: Set<string> | null) => { only = ids; redrawShadows(); },
    adopt: (assetId: string, o: THREE.Object3D) => { assetCache.set(assetId, Promise.resolve(o)); }, // a model just read by its import: not read a second time
    modelOf: ({ model: m }: Surface) => m && (joinedCache.get(m.assetId) ?? assetCache.get(m.assetId))?.then((o) => { if (!m.part && !m.without) return o; const c = o.clone(true); keepParts(c, m); return c; }), // a model already read, if it is
    whenLoaded: async () => { while (loading.size) await Promise.all([...loading]); }, // also what came in while waiting, such as the editor's stage on a project just opened to look
    whenDrawn: async () => { while (loading.size || meshesReading().length) await Promise.all([...loading, ...meshesReading()]); }, // also the projectors' 3D shapes: for a picture, a file or a figure
    resync: () => { redrawShadows(); syncAll(store.project.value); },
  };
}

// out: draw the picture this projector sends out. grid: metres, in place of the content (0 = off). show: the projector as the preview wants it.
export interface WarpLook { out?: string; grid: number; blend: boolean; show: (p: Projector) => Projector }

export function toSample(hit: THREE.Intersection, dir: THREE.Vector3) {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  if (n.dot(dir) > 0) n.negate(); // face the side the ray came from
  let o: THREE.Object3D | null = hit.object;
  while (o && !o.userData.pickId) o = o.parent;
  return { point: hit.point.toArray() as Vec3, normal: n.toArray() as Vec3, distance: hit.distance, surfaceId: o?.userData.pickId as string | undefined, gain: gainOn(hit.object) };
}

// What the cursor is over. inside: in an open group or one part of a model.
export interface HoverTarget { id: string; part?: string; locked: boolean; inside: boolean }
export type Sync = ReturnType<typeof createSync>;
