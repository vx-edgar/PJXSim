// Renderer, cameras and views (perspective, top / front / side, through a lens, from a seat), render loop.
import { lengthUnit } from '../core/length';
import { floorGrid } from '../model/floor-grid';
import { held, moveSpeed, showBeams, measureColor, originColor, angleColor, arcColor, measureSize, coverageLook, backdrop, gridCell, gridSize, mapRamp, fastView, quickBodies, structureWire, proxyBodies, splitView, uiScale, type PaneLook } from '../core/view-prefs';
import { appleTouch } from '../core/platform';
import { defaults } from '../store/defaults';
import * as THREE from 'three';
import { anyVideoPlaying } from '../core/video';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { signal, effect, batch } from '@preact/signals';
import type { Store } from '../store/store';
import type { SavedView, ShotUnit, Vec3, ViewLook } from '../model/types';
import { createSync, type WarpLook } from './sync';
import { createPacer, stillRatio } from './pacer';
import { cameraLens, fitLens } from '../model/camera';
import { eyesOf } from '../model/people';
import { resolveScene } from '../model/scene';
import { litProjectors } from '../model/project';
import { placeCamera, HELPER_LAYER, LIGHT_LAYER, SURFACE_LAYER } from '../analysis/shadowmaps';
import { loadNodeKit, isNodeRenderer, type AnyRenderer } from '../analysis/gpu';
import { between, poseOf, type Pose } from './glide';
import { createScaleReference } from './scale-reference';

export type FlatView = 'top' | 'bottom' | 'front' | 'back' | 'side' | 'left' | 'iso';
export type ViewKind = 'persp' | FlatView | { lens: string } | { seat: string };
// Where the camera sits (from the scene centre) and which way is up, for each flat view; 'side' is the right side.
export const FLAT_VIEWS: Record<FlatView, { dir: [number, number, number]; up: [number, number, number] }> = {
  top: { dir: [0, 1, 0], up: [0, 0, -1] }, bottom: { dir: [0, -1, 0], up: [0, 0, 1] },
  front: { dir: [0, 0, 1], up: [0, 1, 0] }, back: { dir: [0, 0, -1], up: [0, 1, 0] },
  side: { dir: [1, 0, 0], up: [0, 1, 0] }, left: { dir: [-1, 0, 0], up: [0, 1, 0] },
  iso: { dir: [1, 1, 1], up: [0, 1, 0] },
};

// The view area: one view, two side by side, two stacked, or four like a CAD program. Pane 3 is the perspective one.
export type Layout = 'one' | 'two' | 'stack' | 'four';
export interface PaneRect { i: number; x: number; y: number; w: number; h: number }
export const PANES_OF: Record<Exclude<Layout, 'one'>, number[]> = { two: [0, 3], stack: [0, 3], four: [0, 1, 2, 3] };
export function paneRects(layout: Layout, active: number, W: number, H: number): PaneRect[] {
  if (layout === 'one') return [{ i: active, x: 0, y: 0, w: W, h: H }];
  const x = layout === 'stack' ? W : Math.round(W / 2), y = layout === 'two' ? H : Math.round(H / 2);
  const cell = (c: number, l: number) => ({ x: c ? x : 0, y: l ? y : 0, w: Math.max(1, c ? W - x : x), h: Math.max(1, l ? H - y : y) });
  if (layout === 'two') return [{ i: 0, ...cell(0, 0) }, { i: 3, ...cell(1, 0) }];
  if (layout === 'stack') return [{ i: 0, ...cell(0, 0) }, { i: 3, ...cell(0, 1) }];
  return [0, 1, 2, 3].map((i) => ({ i, ...cell(i % 2, i >> 1) }));
}

// Settings → Graphics → Renderer: the classic WebGL one, or three.js WebGPU (falls back to WebGL 2 where WebGPU is missing).
export async function createRenderer(kind: 'webgl' | 'webgpu'): Promise<AnyRenderer> {
  if (kind === 'webgpu') {
    const { WebGPURenderer } = await loadNodeKit();
    // pjx:forceWebGL (tests only): the same node renderer on its WebGL 2 backend, for machines with no WebGPU on screen
    const r = new WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: localStorage.getItem('pjx:forceWebGL') === '1' });
    await r.init();
    return r;
  }
  return new THREE.WebGLRenderer({ antialias: true, stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // ask for the fast GPU on two-GPU machines
}

export function createViewport(el: HTMLElement, store: Store, onError: (msg: string) => void, renderer: AnyRenderer) {
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const background = scene.background = new THREE.Color();

  const grid = new THREE.GridHelper();
  grid.position.y = -0.004;
  grid.layers.set(HELPER_LAYER);
  // Looking straight at the front, back, left or right without perspective, the floor is only a line: the grid stands upright there, behind everything.
  // Set for each drawing, so split panes, reports and share previews are right too; the next one starts from the floor again.
  grid.frustumCulled = false;
  grid.onBeforeRender = (_r, _s, cam) => {
    const e = cam.matrixWorld.elements, front = Math.abs(e[10]) > 1 - 1e-6; // e[8..10]: from the scene to the camera
    if (!(cam as THREE.OrthographicCamera).isOrthographicCamera || !front && Math.abs(e[8]) < 1 - 1e-6) return;
    const back = (cam as THREE.OrthographicCamera).far * 0.9;
    if (front) grid.matrixWorld.makeRotationX(Math.PI / 2).setPosition(0, 0, e[14] - e[10] * back);
    else grid.matrixWorld.makeRotationZ(Math.PI / 2).setPosition(e[12] - e[8] * back, 0, 0);
  };
  scene.add(grid);
  effect(() => {
    const l = Math.round(255 * backdrop.value / 100), grey = (v: number) => new THREE.Color(`rgb(${v}, ${v}, ${v})`), way = l < 128 ? 1 : -1, g = floorGrid(gridCell.value, gridSize.value); // lines lighter than a dark background, darker than a light one
    const from = Math.min(229, Math.max(26, l)); // near black (under 10 %) and near white (over 90 %) the lines stay as they are there, or they would sink into the background
    background.copy(grey(l));
    grid.geometry.dispose(); grid.geometry = new THREE.GridHelper(g.size, g.squares, grey(from + way * 34), grey(from + way * 13)).geometry;
  });

  // A glide to another view: the view itself is there at once (bars, orbit, what gets saved), only the camera drawn is still on its way.
  let glide: { from: Pose; eyes: unknown; t: number; last: number; size: number; persp: THREE.PerspectiveCamera; ortho: THREE.OrthographicCamera; cam: THREE.Camera } | null = null;
  const shown = () => glide?.cam ?? camera;
  // Each pane has its own cameras and view. One pane is active: everything below, the mouse and the bars work on it.
  function createPane() {
    const persp = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
    persp.position.set(9, 6, 12);
    const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -1000, 1000);
    const fixed = new THREE.PerspectiveCamera(50, 1, 0.05, 2000); // lens and seat views
    fixed.coordinateSystem = renderer.coordinateSystem; // its lens frustum is set by hand (placeCamera), in the renderer's clip space
    for (const c of [persp, ortho, fixed]) { c.layers.enable(HELPER_LAYER); c.layers.enable(LIGHT_LAYER); }
    return { persp, ortho, fixed, camera: persp as THREE.Camera, view: 'persp' as ViewKind, target: new THREE.Vector3(0, 1.5, 0),
      // Leaving the perspective view remembers it, so coming back resumes where you were.
      lastPersp: null as { pos: THREE.Vector3; target: THREE.Vector3 } | null,
      seatDir: null as THREE.Vector3 | null, // seat view: which way the eye looks (null = at the scene centre); W A S D turn it
      beforeSeat: 'persp' as ViewKind }; // a click in a seat view goes back here
  }
  const panes = [0, 1, 2, 3].map(createPane);
  const layout = signal<Layout>('one'), activePane = signal(3), size = signal({ w: 1, h: 1 }), paneViews = signal<ViewKind[]>(panes.map((p) => p.view));
  let kept: ViewKind[] = ['top', 'front', 'side', 'persp']; // what the panes show when the split comes back
  let P = panes[3], { persp, ortho, fixed, camera } = P;
  // Split view: each view has its own Beams, Boxy and X-ray, in a strip under it (ui/Panes.tsx; --strip in style.css is the same height)
  const strip = () => (document.documentElement.classList.contains('touch') ? 46 : 30) * uiScale.value;
  const rects = () => paneRects(layout.value, activePane.value, size.value.w, size.value.h).map((r) => (layout.value === 'one' ? r : { ...r, h: Math.max(1, r.h - strip()) }));
  const appLook = (): PaneLook => ({ beams: showBeams.value, proxy: proxyBodies.value, wire: structureWire.value });
  const paneLooks = signal<PaneLook[]>(panes.map(appLook)), lookOf = (i: number) => (layout.value === 'one' ? appLook() : paneLooks.value[i]);
  const setPaneLook = (i: number, l: Partial<PaneLook>) => { paneLooks.value = paneLooks.value.map((x, k) => (k === i ? { ...x, ...l } : x)); };
  // All mouse work lands on this pad over the active pane, so its box is the view's box for picking, handles and orbiting.
  const pad = document.createElement('div');
  pad.className = 'view-pad';
  el.appendChild(pad);

  // Trackpad: two-finger scroll pans, pinch (sent as Ctrl+wheel) zooms. Registered before OrbitControls so it runs first.
  // shortcut: guesses trackpad vs mouse wheel. A wheel moves only in Y (a Mac mouse in fractional steps), so it always zooms;
  // a trackpad gesture is recognised by sideways movement and keeps panning until it stops. A perfectly straight swipe zooms.
  let trackpadUntil = 0;
  pad.addEventListener('wheel', (e) => {
    if (e.ctrlKey || camera !== persp && camera !== ortho) return;
    const now = performance.now();
    if (e.deltaMode === 0 && e.deltaX !== 0) trackpadUntil = now + 250;
    else if (now > trackpadUntil) return;
    trackpadUntil = now + 250;
    e.preventDefault(); e.stopImmediatePropagation();
    (orbit as any)._pan(-e.deltaX * moveSpeed.value, -e.deltaY * moveSpeed.value);
    orbit.update();
  }, { passive: false });
  // A zoom step and a pan are a share of the distance to the orbit target, which each step in shrinks until both stand still.
  // So before a zoom the target goes, straight ahead, as far as what is under the mouse (else the middle of the view), and never nearer than a share of the scene.
  const zoomRay = new THREE.Raycaster(); zoomRay.layers.enableAll();
  const keepReach = (at?: { clientX: number; clientY: number }) => {
    if (camera !== persp) return;
    const r = pad.getBoundingClientRect(), box = sceneBox(), size = box.isEmpty() ? 10 : box.getSize(new THREE.Vector3()).length();
    persp.updateMatrixWorld();
    zoomRay.setFromCamera(at ? new THREE.Vector2((at.clientX - r.left) / r.width * 2 - 1, 1 - (at.clientY - r.top) / r.height * 2) : new THREE.Vector2(), persp);
    const hit = zoomRay.intersectObjects(sync.pickables(), true)[0]?.distance;
    const reach = hit ? Math.max(hit, size / 25) : Math.max(persp.position.distanceTo(orbit.target), size / 10);
    orbit.target.copy(persp.position).addScaledVector(persp.getWorldDirection(new THREE.Vector3()), reach);
  };
  pad.addEventListener('wheel', keepReach, { passive: true });
  pad.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !e.isPrimary) keepReach(e); }); // a pinch
  const orbit = new OrbitControls(persp as THREE.Camera, pad);
  orbit.zoomToCursor = true;
  orbit.target = P.target;
  orbit.enableDamping = false; // the view stops with the mouse (Edgar)
  orbit.screenSpacePanning = true;
  // Edgar: left drag pans, right drag orbits, middle pans, wheel zooms (a right click without a drag opens the action ring)
  orbit.mouseButtons.LEFT = THREE.MOUSE.PAN; orbit.mouseButtons.RIGHT = -1 as THREE.MOUSE; // right drag turns about the cursor (scene/interact.ts)
  orbit.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  pad.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no browser auto-scroll on a middle press
  const showGrid = signal(localStorage.getItem('pjx:grid') !== 'off');
  effect(() => { orbit.rotateSpeed = orbit.panSpeed = moveSpeed.value; });
  effect(() => { grid.visible = showGrid.value; localStorage.setItem('pjx:grid', showGrid.value ? 'on' : 'off'); });

  // onlyActive: nothing changed but the active pane's camera, so the other panes keep the picture they have
  let dirty = true, onlyActive = false, drawing = false, lastChange = 0;
  const invalidate = () => { if (drawing) return; dirty = true; onlyActive = false; lastChange = performance.now(); };
  const touchUp = () => { if (!drawing) { dirty = true; onlyActive = false; } }; // one more picture as sharp as the last: nothing moved, so no light copies and no lower resolution
  const viewMoved = () => { if (drawing) return; if (!dirty) onlyActive = true; dirty = true; lastChange = performance.now(); };
  const sync = createSync(store, scene, renderer, onError);
  const scaleRefs = createScaleReference(scene, store, (ids) => {
    const box = new THREE.Box3();
    const sel = ids.map((id) => sync.objectFor(id)).filter((o) => o && sync.surfaceRoots().includes(o as THREE.Group)) as THREE.Object3D[];
    (sel.length ? sel : sync.surfaceRoots()).forEach((o) => box.expandByObject(o));
    return box;
  }, () => sync.whenLoaded());
  const scaleRef = scaleRefs.shown;
  const view = signal<ViewKind>('persp');
  const frameHooks = new Set<() => void>(), paneHooks = new Set<(camera: THREE.Camera, view: ViewKind) => void>(); // paneHooks: just before a pane is drawn (split view only)

  function sceneBox() {
    const box = new THREE.Box3();
    sync.surfaceRoots().forEach((r) => box.expandByObject(r));
    return box;
  }

  // Whether any surface is in the picture. null: there is none (yet), so nothing to miss.
  function inView(): boolean | null {
    camera.updateMatrixWorld();
    const seen = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let any: boolean | null = null;
    for (const r of sync.surfaceRoots()) {
      const b = new THREE.Box3().expandByObject(r);
      if (b.isEmpty()) continue;
      if (seen.intersectsBox(b)) return true;
      any = false;
    }
    return any;
  }

  // Makes a pane the active one: its cameras, target and view take over.
  function activate(i: number) {
    if (i === activePane.value) return;
    glide = null;
    P = panes[i]; ({ persp, ortho, fixed, camera } = P);
    const v = P.view;
    orbit.object = (typeof v === 'object' ? persp : camera) as any; orbit.target = P.target;
    orbit.enabled = typeof v !== 'object'; orbit.enableRotate = v === 'persp' || v === 'iso';
    batch(() => { activePane.value = i; view.value = v; });
    resize();
  }
  function setLayout(to: Layout) {
    const was = layout.value;
    if (to === was) return;
    batch(() => {
      if (was !== 'one') PANES_OF[was].forEach((i) => { kept[i] = panes[i].view; });
      if (was === 'one') paneLooks.value = panes.map(appLook); // they start as the one view was
      layout.value = to; splitView.value = to !== 'one';
      if (to === 'one') return;
      for (const i of PANES_OF[to]) if (JSON.stringify(panes[i].view) !== JSON.stringify(kept[i])) { activate(i); setView(kept[i]); fitFlat(); }
      if (was === 'one' || !PANES_OF[to].includes(activePane.value)) activate(3);
    });
    resize();
  }
  const setPaneView = (i: number, v: ViewKind) => batch(() => { activate(i); setView(v); });
  // A press or a scroll in another pane makes it the active one and carries on there, so the first click already counts.
  for (const ev of ['pointerdown', 'wheel'] as const) renderer.domElement.addEventListener(ev, (e) => {
    const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const hit = rects().find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    if (!hit || hit.i === activePane.value) return;
    e.preventDefault(); activate(hit.i);
    frameHooks.forEach((f) => f()); // the handles take the new camera before the press reaches them
    pad.dispatchEvent(e instanceof WheelEvent ? new WheelEvent('wheel', e) : new PointerEvent('pointerdown', e as PointerEvent));
  }, { passive: false });
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  // 3D <-> ISO keeps the angle, target and scale: only the projection changes (Edgar). Ortho shows 20 / zoom metres high.
  const halfTan = () => Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
  function setView(v: ViewKind) {
    const was = view.value;
    if (typeof v === 'object' && 'seat' in v && !(typeof was === 'object' && 'seat' in was)) P.beforeSeat = was;
    if (was === 'persp' && v !== 'persp') P.lastPersp = { pos: persp.position.clone(), target: orbit.target.clone() };
    if (typeof v === 'object' && 'seat' in v && !(typeof was === 'object' && 'seat' in was && was.seat === v.seat)) P.seatDir = null;
    view.value = P.view = v; paneViews.value = panes.map((x) => x.view);
    if (v === 'persp') {
      P.camera = camera = persp; orbit.object = persp as any; orbit.enabled = true; orbit.enableRotate = true;
      if (was === 'iso') { // from the ISO angle, at the distance that shows the same size
        const dir = ortho.position.clone().sub(orbit.target).normalize();
        persp.position.copy(orbit.target).addScaledVector(dir, 20 / (ortho.zoom * 2 * halfTan())); persp.lookAt(orbit.target);
      } else if (was !== 'persp' && P.lastPersp) { persp.position.copy(P.lastPersp.pos); orbit.target.copy(P.lastPersp.target); persp.lookAt(orbit.target); }
    }
    else if (typeof v === 'string') {
      P.camera = camera = ortho; orbit.object = ortho as any; orbit.enabled = true; orbit.enableRotate = v === 'iso';
      const box = sceneBox(), c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(...FLAT_VIEWS[v].dir).normalize();
      ortho.up.set(...FLAT_VIEWS[v].up);
      const size = box.isEmpty() ? 20 : box.getSize(new THREE.Vector3()).length();
      ortho.position.copy(c).addScaledVector(dir, Math.max(100, size * 2));
      ortho.near = -Math.max(1000, size * 10); ortho.far = -ortho.near;
      orbit.target.copy(c);
      ortho.lookAt(c);
      ortho.zoom = 20 / (size * (v === 'iso' ? 0.9 : 0.6));
      if (v === 'iso' && was === 'persp' && P.lastPersp) { // from the 3D angle and target, same size
        const dir = P.lastPersp.pos.clone().sub(P.lastPersp.target), d = dir.length();
        orbit.target.copy(P.lastPersp.target); ortho.up.set(0, 1, 0);
        ortho.position.copy(P.lastPersp.target).addScaledVector(dir.normalize(), Math.max(100, size * 2)); ortho.lookAt(orbit.target);
        ortho.zoom = 20 / (2 * d * halfTan());
      }
    } else { P.camera = camera = fixed; orbit.enabled = false; }
    resize();
  }

  // Lens and seat views follow the project every frame.
  function updateFixedCamera(i = activePane.value, aspect = rectOf(i).w / rectOf(i).h) {
    const q = panes[i], v = q.view, p = store.project.value, cam = q.fixed;
    if (typeof v !== 'object') return;
    const gone = () => { if (i === activePane.value) setView('persp'); else { q.view = 'persp'; q.camera = q.persp; paneViews.value = panes.map((x) => x.view); } };
    if ('lens' in v) {
      const r = resolveScene(p), prj = r.projectors.find((x) => x.id === v.lens), c = prj ? undefined : r.cameras.find((x) => x.id === v.lens);
      if (!prj && !c) return gone();
      cam.userData.eyesOf = null;
      placeCamera(cam, fitLens(prj ?? cameraLens(c!), aspect)); // the picture keeps its own shape in any view
      cam.layers.disable(HELPER_LAYER);
    } else {
      const from = eyesOf(p, v.seat);
      if (!from) return gone();
      cam.userData.eyesOf = v.seat; // a person doesn't see their own figure (people.ts)
      cam.layers.enable(HELPER_LAYER);
      cam.fov = 60; cam.aspect = aspect;
      cam.position.fromArray(from.eye);
      cam.up.set(0, 1, 0);
      if (!q.seatDir && from.dir) q.seatDir = new THREE.Vector3(...from.dir);
      if (!q.seatDir) { const box = sceneBox(); q.seatDir = (box.isEmpty() ? new THREE.Vector3(0, 1.5, 0) : box.getCenter(new THREE.Vector3())).sub(cam.position).normalize();
        if (Math.hypot(q.seatDir.x, q.seatDir.z) < 0.01) q.seatDir.set(0, 0, -1); } // right under the centre (a new seat at 0,0,0): look level, not straight up, or A / D can't turn
      cam.lookAt(cam.position.clone().add(q.seatDir));
      cam.updateProjectionMatrix();
    }
  }

  function eye(): Vec3 | null {
    const p = store.project.value;
    const seat = p.seats.find((s) => s.id === p.settings.acuitySeatId) ?? p.seats[0];
    // no seat: judge from where you look now, so Acuity never shows a blank grey scene
    return seat ? eyesOf(p, seat.id)!.eye : camera.position.toArray() as Vec3;
  }

  // covered: the Dashboard is over the whole stage. It is drawn on, so a project opens at once, but tiny: full size it takes hundreds of MB for nothing.
  let covered = false;
  const cover = (on: boolean) => { if (on !== covered) { covered = on; invalidate(); } };
  const fullRatio = () => covered ? 0.1 : stillRatio(size.value.w, size.value.h, fastView.value ? Math.min(1, window.devicePixelRatio) : window.devicePixelRatio, appleTouch());
  const rectOf = (i: number): PaneRect => rects().find((r) => r.i === i) ?? { i, x: 0, y: 0, ...size.value };
  const stage = el.closest('.viewport-wrap'); // Modern on a Mac: smaller than the view, which goes on under the panels and the tool bar
  function resize() {
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    if (size.value.w !== w || size.value.h !== h) size.value = { w, h };
    if (renderer.getPixelRatio() > fullRatio()) renderer.setPixelRatio(fullRatio()); // before the picture grows with the window
    renderer.setSize(w, h);
    const box = el.getBoundingClientRect(), s = stage?.getBoundingClientRect() ?? box, wide = s.width < box.width || s.top > box.top;
    const free = wide ? [2 * (s.left - box.left) / w, 2 * (box.right - s.right) / w, 2 * (s.top - box.top) / h] : undefined;
    panes.forEach((q, i) => {
      const r = rectOf(i), a = r.w / r.h;
      q.persp.aspect = a; q.persp.updateProjectionMatrix();
      q.ortho.left = -10 * a; q.ortho.right = 10 * a; q.ortho.top = 10; q.ortho.bottom = -10; q.ortho.updateProjectionMatrix();
      for (const c of [q.persp, q.ortho, q.fixed]) Object.assign(c.userData, { height: r.h, ui: uiScale.value, free }); // labels keep their size on screen, clear of the panels (gizmos.ts)
    });
    const r = rectOf(activePane.value);
    Object.assign(pad.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    invalidate();
  }
  const sized = new ResizeObserver(resize); sized.observe(el); if (stage) sized.observe(stage);
  uiScale.subscribe(resize);
  resize();

  let quick = false; // plain bodies while things move (Settings → Graphics)
  function render(cam = camera) { // pictures (thumbnail, screenshot) take the view itself, also during a glide
    updateFixedCamera();
    sync.beforeRender(eye());
    const paint = (i: number) => { const l = lookOf(i); sync.paint({ ...l, proxy: l.proxy || quick }); };
    if (layout.value === 'one') { paint(activePane.value); renderer.render(scene, cam); return; }
    // The active pane last: the handles keep the camera they were last drawn with, and the mouse works in that one.
    const all = rects().sort((a, b) => +(a.i === activePane.value) - +(b.i === activePane.value)), node = isNodeRenderer(renderer);
    drawing = true;
    if (node) { renderer.setScissorTest(false); renderer.setClearColor(scene.background as THREE.Color, 1); renderer.clear(); renderer.autoClear = false; } // WebGPU clears the whole picture, whatever the scissor
    renderer.setScissorTest(true);
    for (const r of onlyActive && !node ? all.slice(-1) : all) {
      const q = panes[r.i], c = r.i === activePane.value ? cam : q.camera, y = node ? r.y : size.value.h - r.y - r.h; // WebGL counts from the bottom
      if (r.i !== activePane.value) updateFixedCamera(r.i);
      paneHooks.forEach((f) => f(c, q.view));
      paint(r.i);
      renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h);
      renderer.render(scene, c);
    }
    renderer.setScissorTest(false); renderer.setViewport(0, 0, size.value.w, size.value.h); renderer.autoClear = true;
    drawing = false;
  }
  // Draw only when something changed, and at a lower pixel ratio while things move: with many projectors the
  // analysis shader runs once per pixel per projector, so idle frames and full-res drags were most of the GPU load.
  // On a slow machine the pacer lowers the ratio further (pacer.ts).
  const movingRatio = () => Math.min(fullRatio(), 1) * pacer.scale;
  const pacer = createPacer();
  // A playing video or a moving pattern draws the whole view again and again: as sharp as a still one only where the graphics card keeps up.
  const player = createPacer();
  let playUntil = 0, playing = false, played = false; // played: the last frame was one of these too
  let lastDraw = 0, sharp = false, wasMoving = false, running = false; // running: the last frame was a moving one too
  store.subscribe(invalidate);
  effect(() => { void store.selection.value; void view.value; void showGrid.value; void scaleRef.value; void lengthUnit.value; void showBeams.value; void measureColor.value; void originColor.value; void angleColor.value; void arcColor.value; void measureSize.value; void coverageLook.value; void mapRamp.value; void backdrop.value; void gridCell.value; void gridSize.value; void paneLooks.value; invalidate(); });
  orbit.addEventListener('change', viewMoved);
  sync.onRedraw(invalidate);
  for (const ev of ['pointerdown', 'pointerup', 'wheel'] as const) pad.addEventListener(ev, invalidate, { passive: true });
  pad.addEventListener('pointermove', (e) => { if (e.buttons) viewMoved(); }, { passive: true }); // just passing over changes nothing; what lights up under the mouse asks for its own redraw
  pad.addEventListener('pointerdown', () => { held.value = true; }, { capture: true });
  for (const ev of ['pointerup', 'pointercancel', 'blur'] as const) window.addEventListener(ev, (e) => { if (e.type !== 'blur' || e.target === window) held.value = false; }, { capture: true }); // not when a button loses the focus to the stage
  // While figures are read back from the graphics card, videos and moving patterns on the stage wait: each read stands in line behind every
  // picture they ask for, and on a slow card a share preview took minutes instead of seconds. Whatever the person does is still drawn.
  let resting = 0;
  const rest = () => { resting++; return () => { resting--; invalidate(); }; };
  const lastCam = new THREE.Matrix4();
  // A tenth of a pixel or less is standing still: rounding must not keep the view in its moving look.
  const camMoved = () => { const a = lastCam.elements, b = shown().matrixWorld.elements, far = Math.max(1, shown().position.distanceTo(orbit.target)); return b.some((v, i) => Math.abs(v - a[i]) > 1e-4 * (i > 11 ? far : 1)); };
  renderer.setAnimationLoop(() => {
    if (orbit.enabled) orbit.update();
    updateFixedCamera(); stepGlide();
    frameHooks.forEach((f) => f());
    updateFixedCamera();
    if (camMoved()) { lastCam.copy(shown().matrixWorld); viewMoved(); }
    const now = performance.now();
    if (!resting && (anyVideoPlaying() || sync.animating())) { dirty = true; onlyActive = false; playUntil = now + 300; } // videos and animated patterns move on their own
    const big = sync.lightCopies() > 0;
    // With big models a change not drawn yet is still movement, however long the last picture took, and holding still with the button down waits a little longer.
    const moving = now - lastChange < (big && held.value ? 700 : 250) || (big && lastChange > lastDraw);
    if (moving && !wasMoving) { pacer.start(); running = false; }
    const plays = !moving && now < playUntil;
    if (plays && !playing) { player.start(); played = false; }
    wasMoving = moving; playing = plays;
    if (!moving && !sharp && sync.nextShadow()) return;
    const want = moving ? movingRatio() : plays ? fullRatio() * player.scale : fullRatio();
    if (moving && now - lastDraw < pacer.gap || plays && sharp && now - lastDraw < player.gap) return; // at most ~60 redraws a second, ~30 where the machine can't keep up
    if (renderer.getPixelRatio() !== want) { renderer.setPixelRatio(want); dirty = true; onlyActive = false; } // after the line above: it empties the canvas, so a picture must follow at once
    // also redraw when movement stops (to sharpen), and every 10 seconds as a safety net for changes nobody announced
    if (dirty || (!moving && !sharp) || now - lastDraw > 10_000) {
      if (!moving || !dirty) onlyActive = false;
      if (moving && running && pacer.gap < 30) pacer.frame(now - lastDraw);
      if (plays && played && player.gap < 30) player.frame(now - lastDraw);
      quick = moving && quickBodies.value;
      sync.setLight(moving); sync.fade.show(true); render(shown()); sync.fade.show(false); sync.setLight(false);
      dirty = onlyActive = false; lastDraw = now; sharp = !moving; running = moving; played = plays;
    } else running = played = false;
  });

  function frame(ids?: string[], keepAngle = false) {
    if (typeof view.value === 'object') setView('persp');
    const box = new THREE.Box3();
    const objs = ids?.length ? ids.map((id) => sync.objectFor(id)).filter(Boolean) as THREE.Object3D[] : sync.surfaceRoots();
    objs.forEach((o) => box.expandByObject(o));
    if (box.isEmpty()) return;
    const refs = scaleRefs.box(); // keep the person / cube / car in view, unless the model dwarfs them
    if (!refs.isEmpty() && refs.getSize(new THREE.Vector3()).length() > box.getSize(new THREE.Vector3()).length() / 50) box.union(refs);
    const c = box.getCenter(new THREE.Vector3()), size = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
    const dir = keepAngle ? camera.position.clone().sub(orbit.target).normalize() : new THREE.Vector3(0.6, 0.45, 1).normalize();
    if (camera !== persp) camera.position.add(c.clone().sub(orbit.target)); // ortho: slide along with the new target
    orbit.target.copy(c);
    // Keep the whole model inside the clip range however big it is.
    persp.near = Math.min(0.05, Math.max(0.005, size / 20000)) * (size > 200 ? size / 200 : 1);
    persp.far = Math.max(2000, size * 20);
    persp.updateProjectionMatrix();
    const w = Math.max(1, el.clientWidth), free = persp.aspect * Math.min(1, (stage?.clientWidth ?? w) / w); // the scene has to fit between the panels
    const far = size * 1.2 * Math.max(1, 1.2 / free); // a view narrower than 6:5, such as an upright tablet, stands further back so the sides fit
    if (camera === persp) { persp.position.copy(c).addScaledVector(dir, far); persp.lookAt(c); }
    else { (camera as THREE.OrthographicCamera).zoom = 20 * Math.min(1 / 0.6, free) / size; (camera as THREE.OrthographicCamera).updateProjectionMatrix(); }
    return far;
  }

  // A flat view in a pane of any shape: surfaces, projectors and seats all fit, with a small margin.
  function fitFlat() {
    if (camera !== ortho) return;
    const all = resolveScene(store.project.value), box = new THREE.Box3();
    for (const x of [...all.surfaces.filter((s) => s.visible), ...all.projectors, ...all.seats, ...all.cameras]) { const o = sync.objectFor(x.id); if (o) box.expandByObject(o); }
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), flat = new THREE.Box3(), turn = ortho.quaternion.clone().invert();
    for (let k = 0; k < 8; k++) flat.expandByPoint(new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).sub(c).applyQuaternion(turn));
    const s = flat.getSize(new THREE.Vector3());
    ortho.position.add(c.clone().sub(orbit.target)); orbit.target.copy(c);
    ortho.zoom = Math.min(20 / Math.max(s.y, 1), (ortho.right - ortho.left) / Math.max(s.x, 1)) / 1.2;
    ortho.updateProjectionMatrix(); invalidate();
  }
  // A project opened: every pane on screen shows the whole of it.
  function frameAll() {
    const was = activePane.value;
    batch(() => { for (const r of rects()) if (typeof panes[r.i].view === 'string') { activate(r.i); const far = frame();
      if (far && P.view !== 'persp') P.lastPersp = { pos: orbit.target.clone().addScaledVector(new THREE.Vector3(0.6, 0.45, 1).normalize(), far), target: orbit.target.clone() }; // not the last project's 3D camera
      if (layout.value !== 'one') fitFlat(); } activate(was); });
    panes.forEach((q, i) => { if (!rects().some((r) => r.i === i)) { q.view = 'persp'; q.camera = q.persp; q.lastPersp = null; } }); // fitted again when the split comes back
  }

  // Seat view: turn the eye left / right (yaw) and up / down (pitch), in radians; pitch stops short of straight up / down.
  function turnSeat(yaw: number, pitch: number) {
    if (!P.seatDir) return;
    P.seatDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const el = Math.asin(THREE.MathUtils.clamp(P.seatDir.y, -1, 1)), want = THREE.MathUtils.clamp(el + pitch, -1.45, 1.45);
    const flat = Math.hypot(P.seatDir.x, P.seatDir.z) || 1;
    P.seatDir.set(P.seatDir.x / flat * Math.cos(want), Math.sin(want), P.seatDir.z / flat * Math.cos(want));
    invalidate();
  }

  const currentLook = (): ViewLook => ({ grid: showGrid.value, ...(layout.value === 'one' ? { beams: defaults.value.beams, proxy: defaults.value.proxy, wire: structureWire.value } : lookOf(activePane.value)), scale: scaleRef.value, blend: !!store.project.value.settings.blend });
  // Blend is a project setting that also changes the figures, so goToView commits it; report pictures keep the project's.
  function applyLook(l: ViewLook) {
    showGrid.value = l.grid; scaleRef.value = l.scale;
    if (layout.value !== 'one') setPaneLook(activePane.value, { beams: l.beams, proxy: l.proxy, wire: l.wire });
    else structureWire.value = l.wire;
    if (layout.value === 'one' && (defaults.value.beams !== l.beams || defaults.value.proxy !== l.proxy)) defaults.value = { ...defaults.value, beams: l.beams, proxy: l.proxy };
    scaleRefs.box(); // stands them in place now: a report picture is drawn before the next frame
  }
  // Current camera and look as a savable preset (perspective, a flat view or a seat with its look direction).
  function currentView(): Omit<SavedView, 'id' | 'name' | 'mode'> | null {
    const v = view.value;
    if (typeof v === 'object' && 'seat' in v) {
      updateFixedCamera();
      const t = fixed.position.clone().add(P.seatDir ?? new THREE.Vector3(0, 0, -1));
      return { kind: 'seat', seatId: v.seat, position: fixed.position.toArray() as Vec3, target: t.toArray() as Vec3, up: [0, 1, 0], zoom: 1, look: currentLook() };
    }
    if (typeof v === 'object') return null;
    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    return { kind: v, position: cam.position.toArray() as Vec3, target: orbit.target.toArray() as Vec3, up: cam.up.toArray() as Vec3, zoom: cam.zoom, look: currentLook() };
  }
  // The 3D camera to look round from, whatever is on screen: this view, or the perspective pane of a split, or the last 3D one. Changes nothing.
  function orbitView(): Omit<SavedView, 'id' | 'name' | 'mode'> {
    const is3d = (q: typeof P) => q.view === 'persp' || q.view === 'iso';
    const q = !is3d(P) && layout.value !== 'one' && is3d(panes[3]) ? panes[3] : P;
    if (is3d(q)) { const c = q.camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
      return { kind: q.view as 'persp' | 'iso', position: c.position.toArray() as Vec3, target: q.target.toArray() as Vec3, up: c.up.toArray() as Vec3, zoom: c.zoom, look: currentLook() }; }
    const at = q.lastPersp ?? { pos: q.persp.position, target: q.target };
    return { kind: 'persp', position: at.pos.toArray() as Vec3, target: at.target.toArray() as Vec3, up: [0, 1, 0], zoom: 1, look: currentLook() };
  }
  function applyView(s: Omit<SavedView, 'id' | 'name' | 'mode'>) {
    if (s.look) applyLook(s.look);
    if (s.kind === 'seat') {
      if (!s.seatId || !eyesOf(store.project.value, s.seatId)) return setView('persp');
      setView({ seat: s.seatId });
      P.seatDir = new THREE.Vector3().fromArray(s.target).sub(new THREE.Vector3().fromArray(s.position)).normalize();
      return;
    }
    setView(s.kind);
    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    cam.position.fromArray(s.position); cam.up.fromArray(s.up); orbit.target.fromArray(s.target);
    cam.zoom = s.zoom; cam.lookAt(orbit.target); cam.updateProjectionMatrix(); orbit.update();
  }
  const centre = () => (typeof view.value === 'object' ? null : orbit.target); // a lens or a seat looks at nothing in particular
  // applyView, but the picture eases over from what is on screen now. The end is read at every step, so a view changed on the way is where it goes.
  function glideTo(s: Parameters<typeof applyView>[0]) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return applyView(s);
    updateFixedCamera();
    const now = shown(), box = sceneBox(), eyes = now.userData.eyesOf, near = new THREE.Vector3().fromArray(s.target);
    const from = poseOf(now, glide ? null : centre(), near);
    if (glide && (now as THREE.OrthographicCamera).isOrthographicCamera) from.target.copy(now.position);
    applyView(s);
    const persp = new THREE.PerspectiveCamera(), ortho = new THREE.OrthographicCamera();
    for (const c of [persp, ortho]) { c.layers.enable(HELPER_LAYER); c.layers.enable(LIGHT_LAYER); }
    glide = { from, eyes, t: 0, last: 0, size: box.isEmpty() ? 20 : box.getSize(new THREE.Vector3()).length(), persp, ortho, cam: persp };
    stepGlide();
  }
  const GLIDE = 900; // ms
  function stepGlide() {
    if (!glide) return;
    const g = glide, now = performance.now();
    if (g.last) g.t += Math.min(now - g.last, 100) / GLIDE; // the first picture in another analysis can take long: no jump after it
    g.last = now;
    if (g.t >= 1) { glide = null; viewMoved(); return; }
    camera.updateMatrixWorld();
    const r = rectOf(activePane.value);
    g.persp.aspect = r.w / r.h; Object.assign(g.ortho, { left: ortho.left, right: ortho.right, top: ortho.top, bottom: ortho.bottom });
    g.cam = between(g.from, poseOf(camera, centre(), g.from.target), THREE.MathUtils.smootherstep(g.t, 0, 1), g.persp, g.ortho, g.size);
    g.cam.userData = { ...camera.userData, eyesOf: camera.userData.eyesOf ?? g.eyes };
  }
  // Whoever takes hold of the view on the way is there at once; another saved view goes on from where it is.
  for (const ev of ['pointerdown', 'wheel'] as const) pad.addEventListener(ev, () => { if (glide) { glide = null; viewMoved(); frameHooks.forEach((f) => f()); } }, { capture: true, passive: true });
  let shotCamera: THREE.Camera = new THREE.PerspectiveCamera(); // where the last snapshot was taken from
  // Renders a preset (or a lens view) at a fixed size with its own analysis, then puts everything back.
  // inside: an X-ray picture, for light that this view would hide: surfaces as lines, with the light on them seen from any side.
  function snapshot(s: Omit<SavedView, 'id' | 'name'> | { lens: string; mode: SavedView['mode'] }, w = 1400, h = 900, unit?: ShotUnit, type: 'image/jpeg' | 'image/png' = 'image/jpeg', inside = false, stripes = true): string {
    const before = { view: view.value, cv: currentView(), look: currentLook() };
    sync.setModeOverride(s.mode, unit, stripes); sync.showDimensions(true);
    fullQuality();
    if ('lens' in s) setView({ lens: s.lens }); else applyView(s);
    camera.userData.ui = 1; camera.userData.free = undefined; // Settings › Interface size is for the screen; resize() below puts it back
    renderer.setSize(w, h, false);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    const a = w / h; ortho.left = -10 * a; ortho.right = 10 * a; ortho.updateProjectionMatrix();
    updateFixedCamera(activePane.value, w / h); // a lens or a seat: placed now, not by the next frame, in the picture's shape
    sync.beforeRender(eye()); sync.paint({ ...lookOf(activePane.value), ...(inside && { wire: true }) });
    if (inside) sync.setInside(2);
    renderer.render(scene, camera);
    if (inside) { // light seen through the back of a surface first, then over it what faces the camera (the far wall, not the near one)
      const bg = scene.background, g = grid.visible;
      scene.background = null; grid.visible = false; renderer.autoClear = false; // a background would wipe the first drawing
      renderer.clearDepth();
      sync.setInside(1);
      renderer.render(scene, camera);
      scene.background = bg; grid.visible = g; renderer.autoClear = true;
      sync.setInside(0);
    }
    shotCamera = camera.clone();
    const url = renderer.domElement.toDataURL(type, 0.9);
    sync.setModeOverride(null); sync.showDimensions();
    if (before.cv) applyView(before.cv); else setView(before.view);
    applyLook(before.look); // a lens view has no preset to bring it back
    resize();
    return url;
  }

  // The warp preview's pictures, without touching the view: what projector `id` sends out (out), or the stage from here or from a seat's eyes.
  function warpShot(id: string, look: Omit<WarpLook, 'out'>, w: number, h: number, from: 'out' | 'view' | { seat: string }): string {
    const p = store.project.value, prj = litProjectors(p).find((x) => x.id === id), out = from === 'out';
    if (!prj) return '';
    let cam = camera.clone() as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    if (out) { cam = new THREE.PerspectiveCamera(); cam.coordinateSystem = renderer.coordinateSystem; placeCamera(cam, prj); }
    else if (typeof from === 'object') {
      const e = eyesOf(p, from.seat), at = sync.centreOf(id)?.point;
      if (!e) return '';
      cam = new THREE.PerspectiveCamera(60, w / h, 0.05, 5000); cam.userData.eyesOf = from.seat;
      cam.position.fromArray(e.eye); cam.lookAt(...(at ?? orbit.target.toArray()) as Vec3);
    } else if (cam instanceof THREE.PerspectiveCamera) cam.aspect = w / h;
    else { const a = (cam.top - cam.bottom) * w / h / 2; cam.left = -a; cam.right = a; }
    if (!out) cam.updateProjectionMatrix();
    if (out) cam.layers.set(SURFACE_LAYER); else cam.layers.disable(HELPER_LAYER);
    const bg = scene.background, g = grid.visible;
    fullQuality(); renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    sync.setModeOverride('coverage'); sync.setWarp({ ...look, ...(out && { out: id }) });
    if (out) { scene.background = new THREE.Color(0); grid.visible = false; }
    try {
      sync.beforeRender(null); sync.paint({ ...lookOf(activePane.value), wire: false });
      renderer.render(scene, cam);
      return renderer.domElement.toDataURL('image/png');
    } finally {
      scene.background = bg; grid.visible = g;
      sync.setWarp(null); sync.setModeOverride(null);
      resize();
    }
  }

  // Pictures never show the moving look, even when taken mid-movement; the loop puts it back.
  function fullQuality() { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio())); quick = false; }
  function screenshot(): string {
    fullQuality(); onlyActive = false; render();
    return renderer.domElement.toDataURL('image/png');
  }

  // The view as it is on screen now, for the magnifier under a finger (ui/MeasureTouch.tsx).
  function picture(): HTMLCanvasElement {
    if (isNodeRenderer(renderer)) { onlyActive = false; render(); } // WebGPU does not keep what it drew
    const c = document.createElement('canvas'), d = renderer.domElement; c.width = d.width; c.height = d.height;
    c.getContext('2d')!.drawImage(d, 0, 0);
    return c;
  }

  // Small JPEG of the current view for the Recent list.
  function thumbnail(): string {
    fullQuality(); onlyActive = false; render();
    const c = document.createElement('canvas');
    c.width = 640; c.height = 400; // sharp enough for Home's large Continue card
    const { width: w, height: h } = renderer.domElement, k = Math.max(640 / w, 400 / h); // fills the picture; what sticks out is cropped, never squeezed
    c.getContext('2d')!.drawImage(renderer.domElement, (640 - w * k) / 2, (400 - h * k) / 2, w * k, h * k);
    return c.toDataURL('image/jpeg', 0.8);
  }

  // The view with more of the stage at both sides, for the big card of Home in the Modern look. Nothing from a lens or a seat: the Recent picture stands in.
  function widePicture(): string {
    if (typeof view.value === 'object') return '';
    const cam = camera.clone() as THREE.PerspectiveCamera | THREE.OrthographicCamera, w = 2400, h = 640;
    if (cam instanceof THREE.PerspectiveCamera) cam.aspect = w / h;
    else { const a = (cam.top - cam.bottom) * w / h / 2; cam.left = -a; cam.right = a; }
    cam.updateProjectionMatrix();
    fullQuality(); renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    try {
      sync.beforeRender(null); sync.paint(lookOf(activePane.value));
      renderer.render(scene, cam);
      return renderer.domElement.toDataURL('image/jpeg', 0.8);
    } finally { resize(); }
  }

  return {
    scene, renderer, sync, cover, view, setView, leaveSeat: () => setView(P.beforeSeat), turnSeat, showGrid, scaleRef, keepReach, invalidate, touchUp, rest, currentView, orbitView, applyView, glideTo, snapshot, warpShot, frame, frameAll, pad, layout, setLayout, activePane, paneViews, setPaneView, paneLooks, setPaneLook, paneRects: rects, screenshot, thumbnail, widePicture, picture, orbit, eye,
    get camera() { return shown(); },
    get shotCamera() { return shotCamera; },
    halfTan,
    probe: sync.probe,
    onPane(fn: (camera: THREE.Camera, view: ViewKind) => void) { paneHooks.add(fn); },
    onFrame(fn: () => void) { frameHooks.add(fn); return () => frameHooks.delete(fn); },
    sceneBox, inView,
  };
}

export type Viewport = ReturnType<typeof createViewport>;
