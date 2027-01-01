// The client's page: the live stage from a share preview, for looking only. No editing code is imported here
// (actions.ts, interact.ts): the buttons change what is shown, nothing is saved.
import './no-storage';
import { render } from 'preact';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import * as THREE from 'three';
import '../ui/style.css';
import './viewer.css';
import { createStore } from '../store/store';
import { defaults, toggleBeams } from '../store/defaults';
import { emptyProject, litProjectors } from '../model/project';
import { parseProject } from '../model/file';
import { modelTotals, countUnits, totalLumens } from '../model/stack';
import { structureReport } from '../model/structures';
import { screenById } from '../library/data/screens';
import { addMeshes, loadSizes } from '../library/meshes';
import { createViewport, createRenderer } from '../scene/viewport';
import { personFiles, useFiles } from '../scene/people';
import type { PersonId } from '../model/people';
import { gainOn } from '../analysis/shader';
import { patternOptions } from '../analysis/patterns';
import { createOcclusionTester, SURFACE_LAYER } from '../analysis/shadowmaps';
import { shadowsOn, solo, structureWire } from '../core/view-prefs';
import { addVideo, isPlaying, togglePlay } from '../core/video';
import { setApp } from '../ui/app-parts';
import { Legend } from '../ui/Legend';
import { AppLogo, IconPlay, IconPause } from '../ui/icons';
import type { AnalysisMode, SavedView, Vec3, VideoRef } from '../model/types';
import { bytes, putPictures, unpack } from '../share/payload';
import type { OpeningView } from '../share/client-project';
import { contrastRatio, contrastWord, nitsFromLux } from '../model/photometry';
import { hoverValue } from './hover';
import { listen } from './live';
import { countView } from './count';
import { createHand } from './hand';
import { withItems, type Room } from '../share/live';
import { STOPS, luxAtStop, nearestStop, stopOfLux } from './ambient';

type Tip = { x: number; y: number; value: { lux: number; pitch: number; gain: number } | null };

async function boot() {
  const text = (e: Element) => { const t = e.textContent!; e.remove(); return t; }; // taken out of the page once read: big videos would sit in memory twice
  const d = await unpack(text(document.getElementById('pjx-data')!));
  const parts = new Map<string, { type: string; b: Uint8Array<ArrayBuffer>[] }>();
  for (const e of document.querySelectorAll<HTMLElement>('[data-video]')) {
    const v = parts.get(e.dataset.video!) ?? { type: e.dataset.type!, b: [] };
    v.b.push(bytes(text(e))); parts.set(e.dataset.video!, v);
  }
  for (const [name, v] of parts) addVideo(name, new Blob(v.b, { type: v.type }));
  const videos: VideoRef[] = [...parts.keys()].map((name) => ({ name }));
  await loadSizes(); await addMeshes(d.meshes); useFiles(d.files);
  defaults.value = { ...defaults.value, units: d.units, measureColor: d.measureColor, originColor: d.originColor, angleColor: d.angleColor, arcColor: d.arcColor, measureSize: d.measureSize, look: d.coverageLook, backdrop: d.backdrop, gridCell: d.gridCell, gridSize: d.gridSize, ramp: d.ramp, renderer: 'webgl', fastView: false, quickBodies: false, moveSpeed: 1, uiSize: 'tight' };
  solo.value = d.solo;
  const projects = d.shows.map((s) => parseProject(JSON.stringify({ ...s.project, assets: d.assets }))), option = signal(0);

  const store = createStore(emptyProject()), host = document.createElement('div');
  host.className = 'viewport-host';
  document.body.append(host); // measured once it moves into the page
  const vp = createViewport(host, store, (m) => console.error(m), await createRenderer('webgl'));
  const load = (q: typeof projects[0]) => { store.load(q); shadowsOn.value = false; }; // never stripes for a client (Edgar): blocked places stay plain
  load(projects[0]);
  setApp({ store, vp } as any); // the scale reads the project from it; nothing here edits
  let p = store.project.value; // the option on stage
  type Unit = typeof p.settings.brightnessUnit;
  const inUnit = (s: typeof p.settings, unit: Unit) => { s.brightnessUnit = unit; };
  const set = (fn: (s: typeof p.settings) => void) => store.commit('view', (q) => fn(q.settings), { amend: true });

  // ---- the border and the ID on the projectors' images: as in the project until the client switches one ----
  type Mark = 'border' | 'showId';
  const marks: Partial<Record<Mark, boolean>> = {};
  const imaged = () => store.project.value.projectors.filter((x) => x.pattern); // only an image or a test pattern can carry them
  function dress(q: typeof p) { // on = the projectors that have it in the project, or all of them where none has
    const list = Object.entries(marks) as [Mark, boolean][], own = list.map(([k]) => q.projectors.some((x) => x.pattern && patternOptions(x)[k]));
    return list.length ? q.projectors.map((x) => ({ ...x, patternOptions: { ...x.patternOptions, ...Object.fromEntries(list.map(([k, on], i) => [k, on && (!own[i] || patternOptions(x)[k])])) } })) : q.projectors;
  }
  const hasMark = (k: Mark) => showing('coverage') && imaged().some((x) => patternOptions(x)[k]); // the maps draw no images
  function mark(k: Mark) {
    marks[k] = !hasMark(k);
    store.commit('view', (q) => { q.projectors = dress(projects[option.value]); if (marks[k]) q.settings.mode = 'coverage'; }, { amend: true });
    hide();
  }

  // ---- views ----
  const now = signal(''), list = signal<'' | 'views' | 'options'>(''), tip = signal<Tip | null>(null);
  function go(v: OpeningView, id = '', how: 'glideTo' | 'applyView' = 'glideTo') {
    vp[how]({ ...v, look: v.look ?? vp.orbitView().look });
    set((s) => { s.mode = v.mode; inUnit(s, 'lux'); if (v.look) s.blend = v.look.blend; });
    const flat = v.kind !== 'persp' && v.kind !== 'iso'; // Top, Front…: dragging slides, so the view stays flat
    vp.orbit.mouseButtons.LEFT = flat ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; vp.orbit.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    vp.orbit.touches.ONE = flat ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    now.value = id; list.value = ''; tip.value = null;
  }
  const home = (how?: 'applyView') => { const { view } = d.shows[option.value]; go({ ...view, look: view.look ?? d.look }, p.defaultViewId, how); };

  // ---- the number under the pointer ----
  type Tester = Awaited<ReturnType<typeof createOcclusionTester>>;
  let shadows: Promise<Tester> | null = null; // one distance map per projector, made at the first use; nothing moves here
  const facts = () => ({ lights: litProjectors(p, d.solo), marked: p.surfaces.filter((s) => s.noLight || s.rear) });
  let { lights, marked } = facts();
  const measuring = () => ['brightness', 'pixels'].includes(store.project.value.settings.mode);
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  ray.layers.set(SURFACE_LAYER);
  let turn = 0;
  const hide = () => { turn++; tip.value = null; };
  // Another option, seen from the same spot with the same switches on; one in another zone, from that zone's own view.
  function pick(i: number) {
    const moved = d.shows[i].zone !== d.shows[option.value].zone;
    list.value = ''; option.value = i; put(projects[i]); if (moved) home('applyView');
  }
  function put(q: typeof p) { // on stage, with the client's own switches
    const { mode, brightnessUnit, blend, ambient, ranges } = store.project.value.settings;
    hide(); shadows = null;
    load({ ...q, projectors: dress(q), settings: { ...q.settings, mode, brightnessUnit, blend, ambient, ranges } });
    p = store.project.value; ({ lights, marked } = facts());
  }

  if (d.count) void countView(d.count);

  // ---- a live link: the editor's cursor and changes ----
  const editor = signal<{ by: string; option: number | null; newer: boolean } | null>(null);
  if (d.live) {
    parent.postMessage('pjx-live', '*'); // view.html leaves a new save to the button above
    const hand = createHand(vp);
    let shown: Record<string, string> | undefined;
    const has = { asset: (id: string) => !!d.assets[id], video: (n: string) => parts.has(n), person: (id: string) => personFiles(id as PersonId).every((f) => d.files[f]) };
    let last: Room | null = null;
    const cursor = () => { const c = last?.cursor; hand.show(c && c.option === option.value ? c.at : null, last?.by); };
    listen(d.live, (room) => {
      last = room;
      editor.value = room && { by: room.by ?? 'Editor', option: room.cursor?.option ?? null, newer: (room.page ?? 0) > d.live!.stamp };
      if (room?.items && room.items !== shown) {
        shown = room.items;
        d.shows.forEach((_, i) => { const q = withItems(projects[i], i, shown!, has), same = JSON.stringify(q) === JSON.stringify(projects[i]); projects[i] = q; if (!same && i === option.value) put(q); });
      }
      cursor();
    });
    option.subscribe(cursor);
  }
  async function read(x: number, y: number) {
    const mine = ++turn, b = vp.pad.getBoundingClientRect(), s = store.project.value.settings;
    ray.setFromCamera(at.set((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), vp.camera as THREE.PerspectiveCamera);
    const roots = vp.sync.surfaceRoots(), hit = ray.intersectObjects(roots, true)[0];
    if (!hit?.face || hit.object.userData.structure) { tip.value = null; return; }
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (n.dot(ray.ray.direction) > 0) n.negate();
    const shadowed = await (shadows ??= createOcclusionTester(vp.renderer, vp.scene, lights, 1024));
    if (mine !== turn || !measuring()) return;
    const on = marked.find((k) => { let o: THREE.Object3D | null = hit.object; const root = vp.sync.objectFor(k.id); while (o && o !== root) o = o.parent; return !!o; });
    const v = on?.noLight ? null : hoverValue(lights, hit.point.toArray() as Vec3, n.toArray() as Vec3, s, shadowed, on?.rear);
    tip.value = { x, y, value: v && { ...v, gain: gainOn(hit.object) } };
  }
  let asked = 0, down: [number, number] | null = null;
  vp.pad.addEventListener('pointermove', (e) => {
    if (e.buttons || !measuring() || e.pointerType === 'touch') { if (tip.value && (e.pointerType !== 'touch' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8)) hide(); return; }
    cancelAnimationFrame(asked); asked = requestAnimationFrame(() => void read(e.clientX, e.clientY));
  });
  vp.pad.addEventListener('pointerleave', (e) => { cancelAnimationFrame(asked); if (e.pointerType !== 'touch') hide(); });
  vp.pad.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; list.value = ''; });
  vp.pad.addEventListener('pointerup', (e) => { // a tap on a touch screen reads the spot
    if (e.pointerType === 'touch' && down && measuring() && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 8) void read(e.clientX, e.clientY);
    down = null;
  });
  vp.pad.addEventListener('wheel', hide, { passive: true });
  const showing = (mode: AnalysisMode, unit?: Unit) => { const s = store.project.value.settings; return s.mode === mode && (!unit || s.brightnessUnit === unit); };
  const show = (mode: AnalysisMode, unit?: Unit) => { const off = showing(mode, unit); set((s) => { s.mode = off ? 'coverage' : mode; if (unit) inUnit(s, unit); }); hide(); };

  // ---- page ----
  const equipment = signal(false), room = signal(false), report = signal(false), licenses = signal(false), touch = matchMedia('(pointer: coarse)').matches;
  const count = <T,>(items: T[], name: (x: T) => string) => { const n = new Map<string, number>(); for (const x of items) n.set(name(x), (n.get(name(x)) ?? 0) + 1); return [...n]; };
  const more = (): [string, [string, number][]][] => [
    ['Calibration cameras', count(p.cameras, (c) => `${c.model}, ${c.lens}`)],
    ['Motorized screens', count(p.surfaces.filter((s) => s.kind === 'screen'), (s) => { const z = screenById(s.screen); return z ? `${z.id.replace(/ \d+x\d+$/, '')}, ${z.label}` : s.name; })],
  ];
  const built = structureReport(p.surfaces), partsOpen = signal(false); // stays open while the panel is closed and opened
  const logo = p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  const B = ({ on, go, children }: { on: boolean; go: () => void; children: ComponentChildren }) => <button class={on ? 'v-b on' : 'v-b'} aria-pressed={on} onClick={go}>{children}</button>;

  const ambient = () => store.project.value.settings.ambient ?? 0;
  const ratio = (c: number) => (c < 10 ? c.toFixed(1) : `${Math.round(c)}`);
  const contrast = (lux: number) => { const c = contrastRatio(lux, ambient()); return c < Infinity ? `estimate · contrast ${ratio(c)}:1, ${contrastWord(c)}` : 'estimate · dark room'; };
  const lit = () => (store.project.value.settings.blend ? d.shows[option.value].lit.blend : d.shows[option.value].lit.plain);
  function AmbientSlider() {
    const lights = lit(), lux = lights.reduce((a, x) => a + x.lux * x.area, 0) / (lights.reduce((a, x) => a + x.area, 0) || 1);
    const a = ambient(), near = nearestStop(a), to = (lux: number) => set((s) => { s.ambient = lux; }), name = near.names.join(' / ');
    const place = near.lux === a ? name : `near ${name}`;
    return <div class="v-ambient" style={{ '--n': STOPS.length }} role="group" aria-label="Ambient light">
      <div><b>Ambient light</b><span>{a} lux · {place}</span>{lux > 0 && a > 0 && <span>average {contrast(lux).split(' · ')[1]} · estimate</span>}</div>
      <input type="range" min={0} max={STOPS.length - 1} step={0.05} value={stopOfLux(a)} aria-label="Ambient light" aria-valuetext={`${a} lux, ${place}`} onInput={(e) => to(luxAtStop(+e.currentTarget.value))} />
      <div class="v-stops">{STOPS.map((s) => <button key={s.lux} aria-pressed={near.lux === a && s.lux === a} title={`${s.lux} lux: ${s.example}`} onClick={() => to(s.lux)}>{s.names.join(' / ')}<small>{s.example}</small></button>)}</div>
    </div>;
  }
  function Tooltip() {
    const t = tip.value, lux = showing('brightness'), c = t?.value && showing('brightness', 'contrast') ? contrastRatio(t.value.lux, ambient()) : null;
    if (!t) return null;
    return <div class="v-tip" role="status" style={{ left: `${Math.min(t.x + 16, innerWidth - 300)}px`, top: `${Math.min(t.y + 16, innerHeight - 70)}px` }}>
      {!t.value ? <b>No projection here</b> : c !== null ? <><b>{c < Infinity ? `${ratio(c)}:1` : 'Full contrast'}</b><span>{c < Infinity ? `${contrastWord(c)} · estimate, ${Math.round(t.value.lux)} lux in ${ambient()} lux ambient` : 'dark room, no ambient light'}</span></> : showing('brightness', 'nits') ? <><b>{Math.round(nitsFromLux(t.value.lux, t.value.gain))} nits</b><span>estimate · {Math.round(t.value.lux)} lux, gain {t.value.gain}</span></> : lux ? <><b>{Math.round(t.value.lux)} lux</b><span>{contrast(t.value.lux)}</span></> : <><b>{t.value.pitch.toFixed(1)} mm</b><span>pixel pitch · {Math.round(1000 / t.value.pitch)} px/m</span></>}</div>;
  }
  const List = ({ name, rows }: { name: string; rows: [string, number][] }) => <table><thead><tr><th>{name}</th><th class="n">Qty</th></tr></thead><tbody>{rows.map(([k, n]) => <tr key={k}><td>{k}</td><td class="n">{n}</td></tr>)}</tbody></table>;
  function Equipment() {
    return <aside class="v-eq" aria-label="Equipment"><h2>Equipment</h2>
      {p.projectors.length > 0 && <table><thead><tr><th>Projector</th><th>Lens</th><th class="n">Qty</th><th class="n">Total lumens</th></tr></thead>
        <tbody>{modelTotals(p.projectors).map(({ x, n, lumens }) => <tr key={x.id}><td>{x.brand} {x.model}</td><td>{x.lensName}</td><td class="n">{n}</td><td class="n">{lumens.toLocaleString('en')}</td></tr>)}
          <tr class="total"><td colSpan={2}>Total</td><td class="n">{countUnits(p.projectors)}</td><td class="n">{p.projectors.reduce((a, x) => a + totalLumens(x), 0).toLocaleString('en')}</td></tr></tbody></table>}
      {more().filter(([, rows]) => rows.length).map(([name, rows]) => <List key={name} name={name} rows={rows} />)}
      {built.rows.length > 0 && <><List name="Structures (W × D × H)" rows={built.summary.map((x) => [x.name, x.count])} />
        <details open={partsOpen.value} onToggle={(e) => { partsOpen.value = e.currentTarget.open; }}><summary>All pieces</summary><List name="Piece" rows={built.totals.map((x) => [x.name, x.count])} /></details></>}
      {!p.projectors.length && !built.rows.length && more().every(([, r]) => !r.length) && <p>No equipment in this show</p>}</aside>;
  }
  function Report() {
    return <div class="v-report" role="dialog" aria-label="Technical report"><div><b>Technical report</b><button class="v-b" ref={(e) => e?.focus()} onClick={() => { report.value = false; }}>Close</button></div>
      <iframe title="Technical report" srcdoc={putPictures(d.shows[option.value].report, d.pictures)} onLoad={(e) => e.currentTarget.contentWindow?.addEventListener('keydown', esc)} /></div>;
  }
  function Licenses() { // the notices the open source parts in this page ask for (put in by vite.viewer.config.ts)
    return <div class="v-report" role="dialog" aria-label="Open source licenses"><div><b>Open source licenses</b><button class="v-b" ref={(e) => e?.focus()} onClick={() => { licenses.value = false; }}>Close</button></div>
      <pre tabIndex={0}>{document.getElementById('pjx-licenses')!.textContent}</pre></div>;
  }
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (licenses.value) licenses.value = false; else if (report.value) report.value = false; else { list.value = ''; equipment.value = false; room.value = false; } } };
  addEventListener('keydown', esc);

  function Page() {
    const s = store.project.value.settings, playing = videos.some(isPlaying);
    return <div class="v-app">
      <div class="v-stage" ref={(e) => { if (e && host.parentElement !== e) e.append(host); }} />
      <header>{logo && <img src={`data:${logo.format};base64,${logo.data}`} alt="" />}<div><h1>{p.name}</h1><p>{d.date} · planning estimate</p>{editor.value && <p class="v-live" role="status"><i />Live: {editor.value.by} is working on {editor.value.option !== null && d.shows.length > 1 ? d.shows[editor.value.option]?.name : 'this'}{editor.value.newer && <button class="v-b" onClick={() => parent.postMessage('pjx-reload', '*')}>Load the new save</button>}</p>}</div><span><AppLogo />PJxSim</span></header>
      {s.mode !== 'coverage' && <Legend readOnly lit={lit()} />}
      {equipment.value && <Equipment />}
      <Tooltip />
      <footer>
        {list.value === 'options' && <div class="v-list" role="group" aria-label="Options">{d.shows.map((x, i) => <button key={i} class={option.value === i ? 'v-b now' : 'v-b'} aria-pressed={option.value === i} onClick={() => pick(i)}>{x.name}</button>)}</div>}
        {list.value === 'views' && <div class="v-list" role="group" aria-label="Saved views">{p.views.map((v: SavedView) => <button key={v.id} class={now.value === v.id ? 'v-b now' : 'v-b'} onClick={() => go(v, v.id)}>{v.name}{v.id === p.defaultViewId && <span title="Opening view"> ★</span>}</button>)}</div>}
        {room.value && <AmbientSlider />}
        <div class="v-bar" role="group" aria-label="Show">
          {d.shows.length > 1 && <><button class={list.value === 'options' ? 'v-b on' : 'v-b'} aria-expanded={list.value === 'options'} onClick={() => { list.value = list.value === 'options' ? '' : 'options'; }}>{d.shows[0].zone ? 'Zone' : 'Option'}: {d.shows[option.value].name}</button><i /></>}
          {p.views.length > 0 && <><button class={list.value === 'views' ? 'v-b on' : 'v-b'} aria-expanded={list.value === 'views'} onClick={() => { list.value = list.value === 'views' ? '' : 'views'; }}>Views</button><i /></>}
          <B on={showing('brightness', 'lux')} go={() => show('brightness', 'lux')}>Lux</B>
          <B on={showing('brightness', 'nits')} go={() => show('brightness', 'nits')}>Nits</B>
          <B on={showing('brightness', 'contrast')} go={() => { show('brightness', 'contrast'); if (showing('brightness', 'contrast')) room.value = true; }}>Contrast</B>
          <B on={s.mode === 'pixels'} go={() => show('pixels')}>Pixel density</B>
          <B on={!!s.blend} go={() => { set((x) => { x.blend = !x.blend; }); hide(); }}>Edge blending</B>
          <B on={room.value} go={() => { room.value = !room.value; }}>Ambient light</B>
          <B on={defaults.value.beams} go={toggleBeams}>Beams</B>
          {imaged().length > 0 && <><B on={hasMark('border')} go={() => mark('border')}>Projector border</B><B on={hasMark('showId')} go={() => mark('showId')}>Projector ID</B></>}
          <B on={structureWire.value} go={() => { structureWire.value = !structureWire.value; }}>X-ray</B><i />
          <B on={equipment.value} go={() => { equipment.value = !equipment.value; }}>Equipment</B>
          <B on={report.value} go={() => { report.value = true; }}>Report</B><i />
          {videos.length > 0 && <button class="v-b" onClick={() => videos.forEach((v) => { if (isPlaying(v) === playing) togglePlay(v); })}>{playing ? <><IconPause />Pause</> : <><IconPlay />Play</>}</button>}
          <button class="v-b" onClick={() => home()}>Reset view</button>
        </div>
        <p>{touch ? 'One finger to look around · Two fingers to slide or zoom' : 'Drag to look around · Right-drag to slide · Scroll to zoom'} · <button onClick={() => { licenses.value = true; }}>Licenses</button></p>
      </footer>
      {report.value && <Report />}
      {licenses.value && <Licenses />}
    </div>;
  }
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  render(<Page />, root);
  await vp.sync.whenLoaded();
  home('applyView');
  document.getElementById('poster')!.remove();
  if (navigator.webdriver) (window as any).__viewer = { store, vp, THREE };
}
boot().catch((e) => { console.error(e); (window as any).pjxFailed(); });
