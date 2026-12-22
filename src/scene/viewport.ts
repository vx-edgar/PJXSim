// Renderer, cameras and views (perspective, top / front / side, through a lens, from a seat), render loop.
import { lengthUnit } from '../core/length';
import { showBeams, measureColor, fastView, quickBodies } from '../core/view-prefs';
import * as THREE from 'three';
import { anyVideoPlaying } from '../core/video';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { signal, effect } from '@preact/signals';
import type { Store } from '../store/store';
import type { SavedView, Vec3 } from '../model/types';
import { createSync } from './sync';
import { createPacer } from './pacer';
import { resolveScene } from '../model/scene';
import { placeCamera, HELPER_LAYER } from '../analysis/shadowmaps';
import { loadNodeKit, type AnyRenderer } from '../analysis/gpu';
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

// Settings → Graphics → Renderer: the classic WebGL one, or three.js WebGPU (falls back to WebGL 2 where WebGPU is missing).
export async function createRenderer(kind: 'webgl' | 'webgpu'): Promise<AnyRenderer> {
  if (kind === 'webgpu') {
    const { WebGPURenderer } = await loadNodeKit();
    // pjx:forceWebGL (tests only): the same node renderer on its WebGL 2 backend, for machines with no WebGPU on screen
    const r = new WebGPURenderer({ antialias: true, powerPreference: 'high-performance', forceWebGL: localStorage.getItem('pjx:forceWebGL') === '1' });
    await r.init();
    return r;
  }
  return new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // ask for the fast GPU on two-GPU machines
}

export function createViewport(el: HTMLElement, store: Store, onError: (msg: string) => void, renderer: AnyRenderer) {
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1a1a');

  const grid = new THREE.GridHelper(60, 60, 0x3c3c3c, 0x272727);
  grid.position.y = -0.004;
  grid.layers.set(HELPER_LAYER);
  scene.add(grid);

  const persp = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
  persp.position.set(9, 6, 12);
  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -1000, 1000);
  const fixed = new THREE.PerspectiveCamera(50, 1, 0.05, 2000); // lens and seat views
  fixed.coordinateSystem = renderer.coordinateSystem; // its lens frustum is set by hand (placeCamera), in the renderer's clip space
  for (const c of [persp, ortho, fixed]) c.layers.enable(HELPER_LAYER);
  let camera: THREE.Camera = persp;

  // Trackpad: two-finger scroll pans, pinch (sent as Ctrl+wheel) zooms. Registered before OrbitControls so it runs first.
  // shortcut: guesses trackpad vs mouse wheel. A wheel moves only in Y (a Mac mouse in fractional steps), so it always zooms;
  // a trackpad gesture is recognised by sideways movement and keeps panning until it stops. A perfectly straight swipe zooms.
  let trackpadUntil = 0;
  renderer.domElement.addEventListener('wheel', (e) => {
    if (e.ctrlKey || camera !== persp && camera !== ortho) return;
    const now = performance.now();
    if (e.deltaMode === 0 && e.deltaX !== 0) trackpadUntil = now + 250;
    else if (now > trackpadUntil) return;
    trackpadUntil = now + 250;
    e.preventDefault(); e.stopImmediatePropagation();
    (orbit as any)._pan(-e.deltaX, -e.deltaY);
    orbit.update();
  }, { passive: false });
  const orbit = new OrbitControls(persp as THREE.Camera, renderer.domElement);
  orbit.target.set(0, 1.5, 0);
  orbit.enableDamping = true;
  orbit.screenSpacePanning = true;
  // Edgar: left drag pans, right drag orbits, middle pans, wheel zooms (a right click without a drag opens the action ring)
  orbit.mouseButtons.LEFT = THREE.MOUSE.PAN; orbit.mouseButtons.RIGHT = -1 as THREE.MOUSE; // right drag turns about the cursor (scene/interact.ts)
  orbit.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
  renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no browser auto-scroll on a middle press
  const showGrid = signal(localStorage.getItem('pjx:grid') !== 'off');
  effect(() => { grid.visible = showGrid.value; localStorage.setItem('pjx:grid', showGrid.value ? 'on' : 'off'); });

  const sync = createSync(store, scene, renderer, onError);
  const scaleRefs = createScaleReference(scene, store, (ids) => {
    const box = new THREE.Box3();
    const sel = ids.map((id) => sync.objectFor(id)).filter((o) => o && sync.surfaceRoots().includes(o as THREE.Group)) as THREE.Object3D[];
    (sel.length ? sel : sync.surfaceRoots()).forEach((o) => box.expandByObject(o));
    return box;
  }, () => sync.whenLoaded());
  const scaleRef = scaleRefs.shown;
  const view = signal<ViewKind>('persp');

  function sceneBox() {
    const box = new THREE.Box3();
    sync.surfaceRoots().forEach((r) => box.expandByObject(r));
    return box;
  }

  // Leaving the perspective view remembers it, so coming back resumes where you were.
  let lastPersp: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  // Seat view: which way the eye looks (null = at the scene centre); W A S D turn it.
  let seatDir: THREE.Vector3 | null = null;
  let beforeSeat: ViewKind = 'persp'; // a click in a seat view goes back here
  // 3D <-> ISO keeps the angle, target and scale: only the projection changes (Edgar). Ortho shows 20 / zoom metres high.
  const halfTan = () => Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
  function setView(v: ViewKind) {
    const was = view.value;
    const o = orbit as any; o._sphericalDelta.set(0, 0, 0); o._panOffset.set(0, 0, 0); o._scale = 1; // drop damping momentum: it would carry into the next camera
    if (typeof v === 'object' && 'seat' in v && !(typeof was === 'object' && 'seat' in was)) beforeSeat = was;
    if (was === 'persp' && v !== 'persp') lastPersp = { pos: persp.position.clone(), target: orbit.target.clone() };
    if (typeof v === 'object' && 'seat' in v && !(typeof was === 'object' && 'seat' in was && was.seat === v.seat)) seatDir = null;
    view.value = v;
    if (v === 'persp') {
      camera = persp; orbit.object = persp as any; orbit.enabled = true; orbit.enableRotate = true;
      if (was === 'iso') { // from the ISO angle, at the distance that shows the same size
        const dir = ortho.position.clone().sub(orbit.target).normalize();
        persp.position.copy(orbit.target).addScaledVector(dir, 20 / (ortho.zoom * 2 * halfTan())); persp.lookAt(orbit.target);
      } else if (was !== 'persp' && lastPersp) { persp.position.copy(lastPersp.pos); orbit.target.copy(lastPersp.target); persp.lookAt(orbit.target); }
    }
    else if (typeof v === 'string') {
      camera = ortho; orbit.object = ortho as any; orbit.enabled = true; orbit.enableRotate = v === 'iso';
      const box = sceneBox(), c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(...FLAT_VIEWS[v].dir).normalize();
      ortho.up.set(...FLAT_VIEWS[v].up);
      const size = box.isEmpty() ? 20 : box.getSize(new THREE.Vector3()).length();
      ortho.position.copy(c).addScaledVector(dir, Math.max(100, size * 2));
      ortho.near = -Math.max(1000, size * 10); ortho.far = -ortho.near;
      orbit.target.copy(c);
      ortho.lookAt(c);
      ortho.zoom = 20 / (size * (v === 'iso' ? 0.9 : 0.6));
      if (v === 'iso' && was === 'persp' && lastPersp) { // from the 3D angle and target, same size
        const dir = lastPersp.pos.clone().sub(lastPersp.target), d = dir.length();
        orbit.target.copy(lastPersp.target); ortho.up.set(0, 1, 0);
        ortho.position.copy(lastPersp.target).addScaledVector(dir.normalize(), Math.max(100, size * 2)); ortho.lookAt(orbit.target);
        ortho.zoom = 20 / (2 * d * halfTan());
      }
    } else { camera = fixed; orbit.enabled = false; }
    resize();
  }

  // Lens and seat views follow the project every frame.
  function updateFixedCamera() {
    const v = view.value, p = store.project.value;
    if (typeof v !== 'object') return;
    if ('lens' in v) {
      const prj = resolveScene(p).projectors.find((x) => x.id === v.lens);
      if (!prj) return setView('persp');
      placeCamera(fixed, prj);
      fixed.layers.disable(HELPER_LAYER);
    } else {
      const seat = p.seats.find((s) => s.id === v.seat);
      if (!seat) return setView('persp');
      fixed.layers.enable(HELPER_LAYER);
      fixed.fov = 60; fixed.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      fixed.position.set(seat.position[0], seat.position[1] + seat.eyeHeight, seat.position[2]);
      fixed.up.set(0, 1, 0);
      if (!seatDir) { const box = sceneBox(); seatDir = (box.isEmpty() ? new THREE.Vector3(0, 1.5, 0) : box.getCenter(new THREE.Vector3())).sub(fixed.position).normalize(); }
      fixed.lookAt(fixed.position.clone().add(seatDir));
      fixed.updateProjectionMatrix();
    }
  }

  function eye(): Vec3 | null {
    const p = store.project.value;
    const seat = p.seats.find((s) => s.id === p.settings.acuitySeatId) ?? p.seats[0];
    // no seat: judge from where you look now, so Sharpness never shows a blank grey scene
    return seat ? [seat.position[0], seat.position[1] + seat.eyeHeight, seat.position[2]] : camera.position.toArray() as Vec3;
  }

  function resize() {
    const w = el.clientWidth, h = Math.max(1, el.clientHeight);
    renderer.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    const a = w / h;
    ortho.left = -10 * a; ortho.right = 10 * a; ortho.top = 10; ortho.bottom = -10; ortho.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  resize();

  const frameHooks = new Set<() => void>();
  function render() {
    updateFixedCamera();
    sync.beforeRender(eye());
    renderer.render(scene, camera);
  }
  // Draw only when something changed, and at a lower pixel ratio while things move: with many projectors the
  // analysis shader runs once per pixel per projector, so idle frames and full-res drags were most of the GPU load.
  // On a slow machine the pacer lowers the ratio further (pacer.ts).
  const fullRatio = () => (fastView.value ? 1 : Math.min(window.devicePixelRatio, 2)), movingRatio = () => Math.min(fullRatio(), 1) * pacer.scale;
  const pacer = createPacer();
  let dirty = true, lastTick = 0, lastChange = 0, lastDraw = 0, sharp = false, wasMoving = false, running = false; // running: the last frame was a moving one too
  const invalidate = () => { dirty = true; lastChange = performance.now(); };
  store.subscribe(invalidate);
  effect(() => { void store.selection.value; void view.value; void showGrid.value; void scaleRef.value; void lengthUnit.value; void showBeams.value; void measureColor.value; invalidate(); });
  orbit.addEventListener('change', invalidate);
  sync.onRedraw(invalidate);
  for (const ev of ['pointerdown', 'pointerup', 'wheel'] as const) renderer.domElement.addEventListener(ev, invalidate, { passive: true });
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.buttons) invalidate(); }, { passive: true }); // just passing over changes nothing; what lights up under the mouse asks for its own redraw
  const lastCam = new THREE.Matrix4();
  // A tenth of a pixel or less is standing still: the last of the glide must not keep the view in its moving look.
  const camMoved = () => { const a = lastCam.elements, b = camera.matrixWorld.elements, far = Math.max(1, camera.position.distanceTo(orbit.target)); return b.some((v, i) => Math.abs(v - a[i]) > 1e-4 * (i > 11 ? far : 1)); };
  renderer.setAnimationLoop(() => {
    const tick = performance.now();
    orbit.dampingFactor = 1 - 0.95 ** (Math.min(tick - lastTick, 500) / 16.7); // by time, not by frame: on a slow machine the view used to glide on for many seconds after you let go
    lastTick = tick;
    if (orbit.enabled) orbit.update();
    frameHooks.forEach((f) => f());
    updateFixedCamera();
    if (camMoved()) { lastCam.copy(camera.matrixWorld); invalidate(); }
    if (anyVideoPlaying()) dirty = true; // videos on surfaces or through projectors move on their own
    const now = performance.now(), moving = now - lastChange < 250;
    if (moving && !wasMoving) { pacer.start(); running = false; }
    wasMoving = moving;
    const want = moving ? movingRatio() : fullRatio();
    if (renderer.getPixelRatio() !== want) { renderer.setPixelRatio(want); dirty = true; }
    // also redraw when movement stops (to sharpen), and twice a second as a safety net for changes nobody announced
    if (moving && now - lastDraw < pacer.gap) return; // at most ~60 redraws a second, ~30 where the machine can't keep up
    if (dirty || (!moving && !sharp) || now - lastDraw > 500) {
      if (moving && running && pacer.gap < 30) pacer.frame(now - lastDraw);
      sync.quickBodies(moving && quickBodies.value);
      render();
      dirty = false; lastDraw = now; sharp = !moving; running = moving;
    } else running = false;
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
    if (camera === persp) { persp.position.copy(c).addScaledVector(dir, size * 1.2); persp.lookAt(c); }
    else { (camera as THREE.OrthographicCamera).zoom = 20 / (size * 0.6); (camera as THREE.OrthographicCamera).updateProjectionMatrix(); }
  }

  // Seat view: turn the eye left / right (yaw) and up / down (pitch), in radians; pitch stops short of straight up / down.
  function turnSeat(yaw: number, pitch: number) {
    if (!seatDir) return;
    seatDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const el = Math.asin(THREE.MathUtils.clamp(seatDir.y, -1, 1)), want = THREE.MathUtils.clamp(el + pitch, -1.45, 1.45);
    const flat = Math.hypot(seatDir.x, seatDir.z) || 1;
    seatDir.set(seatDir.x / flat * Math.cos(want), Math.sin(want), seatDir.z / flat * Math.cos(want));
    invalidate();
  }

  // Current camera as a savable preset (perspective, a flat view or a seat with its look direction).
  function currentView(): Omit<SavedView, 'id' | 'name' | 'mode'> | null {
    const v = view.value;
    if (typeof v === 'object' && 'seat' in v) {
      updateFixedCamera();
      const t = fixed.position.clone().add(seatDir ?? new THREE.Vector3(0, 0, -1));
      return { kind: 'seat', seatId: v.seat, position: fixed.position.toArray() as Vec3, target: t.toArray() as Vec3, up: [0, 1, 0], zoom: 1 };
    }
    if (typeof v === 'object') return null;
    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    return { kind: v, position: cam.position.toArray() as Vec3, target: orbit.target.toArray() as Vec3, up: cam.up.toArray() as Vec3, zoom: cam.zoom };
  }
  function applyView(s: Omit<SavedView, 'id' | 'name' | 'mode'>) {
    if (s.kind === 'seat') {
      if (!s.seatId || !store.project.value.seats.some((x) => x.id === s.seatId)) return setView('persp');
      setView({ seat: s.seatId });
      seatDir = new THREE.Vector3().fromArray(s.target).sub(new THREE.Vector3().fromArray(s.position)).normalize();
      return;
    }
    setView(s.kind);
    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    cam.position.fromArray(s.position); cam.up.fromArray(s.up); orbit.target.fromArray(s.target);
    cam.zoom = s.zoom; cam.lookAt(orbit.target); cam.updateProjectionMatrix(); orbit.update();
  }
  // Renders a preset (or a lens view) at a fixed size with its own analysis, then puts everything back.
  function snapshot(s: Omit<SavedView, 'id' | 'name'> | { lens: string; mode: SavedView['mode'] }, w = 1400, h = 900): string {
    const before = { view: view.value, cv: currentView() };
    sync.setModeOverride(s.mode);
    fullQuality();
    if ('lens' in s) setView({ lens: s.lens }); else applyView(s);
    renderer.setSize(w, h, false);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    const a = w / h; ortho.left = -10 * a; ortho.right = 10 * a; ortho.updateProjectionMatrix();
    if ('lens' in s) updateFixedCamera(); // the lens view keeps the projector's own aspect: pass w / h to match
    sync.beforeRender(eye());
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
    sync.setModeOverride(null);
    if (before.cv) applyView(before.cv); else setView(before.view);
    resize();
    return url;
  }

  // Pictures never show the moving look, even when taken mid-movement; the loop puts it back.
  function fullQuality() { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio())); sync.quickBodies(false); }
  function screenshot(): string {
    fullQuality(); render();
    return renderer.domElement.toDataURL('image/png');
  }

  // Small JPEG of the current view for the Recent list.
  function thumbnail(): string {
    fullQuality(); render();
    const c = document.createElement('canvas');
    c.width = 640; c.height = 400; // sharp enough for Home's large Continue card
    c.getContext('2d')!.drawImage(renderer.domElement, 0, 0, 640, 400);
    return c.toDataURL('image/jpeg', 0.8);
  }

  return {
    scene, renderer, sync, view, setView, leaveSeat: () => setView(beforeSeat), turnSeat, showGrid, scaleRef, invalidate, currentView, applyView, snapshot, frame, screenshot, thumbnail, orbit, eye,
    get camera() { return camera; },
    probe: sync.probe,
    onFrame(fn: () => void) { frameHooks.add(fn); return () => frameHooks.delete(fn); },
    sceneBox,
  };
}

export type Viewport = ReturnType<typeof createViewport>;
