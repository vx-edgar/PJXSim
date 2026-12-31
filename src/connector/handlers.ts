// What each Claude connector tool does in the app (the list and its inputs: connector/tools.mjs).
// Coordinates come in and go out as the person sees them (metres, Z up, degrees) and are converted at this edge.
// Every edit is one store.commit labelled "Claude: …", so it is undoable and autosaved like a click.
import { sharpSpan } from '../analysis/stats';
import { fabricOf, gainOf } from '../library/data/screens';
import { app } from '../ui/app-parts';
import { toast, importCheck } from '../actions';
import { toUp, fromUp, rotToUp, rotFromUp } from '../core/axes';
import { findModel, searchModels } from '../library/library';
import { changeModel, clampToLens } from '../model/projector';
import { setOutput } from '../model/output';
import { aimCentreAt } from '../model/frustum';
import { isLocked } from '../model/scene';
import { fromBase64, projectText, readProject } from '../model/file';
import { newProject } from '../store/defaults';
import { computeStats } from '../ui/StatsPanel';
import { checkClearance } from '../model/clearance';
import { clearanceOf, clearanceOn } from '../ui/Clearance';
import { projectorFacts } from '../report/facts';
import { reportHtml } from '../report/report';
import { presentationHtml } from '../report/presentation';
import { equipmentCsv } from '../report/csv';
import type { FlatView } from '../scene/viewport';
import type { AnalysisMode, Project, Projector, Surface, SurfaceKind, Vec3 } from '../model/types';

type Args = Record<string, any>;
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const up = (v: Vec3) => toUp(v).map(r3);
const vec = (v: unknown, what: string): Vec3 => {
  if (!Array.isArray(v) || v.length !== 3 || !v.every((n) => Number.isFinite(n))) throw new Error(`${what} must be [x, y, z] numbers`);
  return v as Vec3;
};
const num = (v: unknown, what: string) => { if (!Number.isFinite(v)) throw new Error(`${what} must be a number`); return v as number; };
const project = () => app.store.project.value;
const mayEdit = () => { if (app.store.guard?.on()) throw new Error('Someone else is editing this shared project, so here it can only be looked at. Press Ask to edit in PJxSim first.'); };
function commit(label: string, recipe: (d: Project) => void, amend = false) {
  mayEdit();
  app.store.commit(`Claude: ${label}`, recipe, amend ? { amend: true } : undefined);
  toast(`Claude: ${label}`, 2000);
}

function describeProjector(p: Projector) {
  const f = projectorFacts(p, app.vp.probe, project().settings.efficiency);
  return {
    id: p.id, name: p.name, on: p.visible !== false, model: `${p.brand} ${p.model}`.trim(), model_id: p.ref.modelId, lens: p.lensName, lens_id: p.ref.lensId,
    lumens: p.lumens, resolution: [p.resX, p.resY], throw_ratio: r3(p.throwRatio), shift_h_pct: r3(p.shiftH), shift_v_pct: r3(p.shiftV),
    position: up(p.position), pan: r3(deg(p.pan)), tilt: r3(deg(p.tilt)), roll: r3(deg(p.roll)), group_id: p.parentId,
    lens_range: { throw: [p.limits.throwMin, p.limits.throwMax], shift_h_pct: [p.limits.shiftHMin, p.limits.shiftHMax], shift_v_pct: [p.limits.shiftVMin, p.limits.shiftVMax] },
    image_centre: f.point ? { on_surface: f.hitSurface, point: up(f.point), throw_distance: r3(f.distance!), image_size: [r3(f.imageW!), r3(f.imageH!)],
      pixel_mm: f.pixelMm == null ? null : r3(f.pixelMm), pixel_stretch: f.stretch == null ? null : r3(f.stretch), lux_estimate: f.lux == null ? null : Math.round(f.lux), nits_estimate: f.nits == null ? null : Math.round(f.nits) } : null,
    focus: f.focus ? { set: p.focus == null ? 'image centre' : 'by hand', at: r3(f.focus.at), sharp_from: r3(f.focus.near), sharp_to: f.focus.far === Infinity ? null : r3(f.focus.far), focal_mm: r3(f.focus.focal), f_number: r3(f.focus.stop) } : null,
  };
}
const describeSurface = (s: Surface) => ({ id: s.id, name: s.name, kind: s.kind, on: s.visible, position: up(s.position), rotation: rotToUp(s.rotation).map((r) => r3(deg(r))),
  size: s.params, scale: s.scale, gain: gainOf(s), screen_fabric: s.kind === 'screen' ? fabricOf(s)?.name : undefined, model_file: s.model ? project().assets[s.model.assetId]?.fileName : undefined, group_id: s.parentId });

const mayChange = (id: string) => { if (isLocked(project(), id)) throw new Error(`${id} is locked in the app: ask the person to unlock it first`); };
// Projector edits in the order the inspector applies them: model / lens, then position and aim, then lens values (kept in range).
function editProjector(id: string, a: Args, label: string, amend = false) {
  if (!project().projectors.some((x) => x.id === id)) throw new Error(`no projector ${id}`);
  mayChange(id);
  const model = a.model_id != null ? findModel(a.model_id) : undefined;
  if (a.model_id != null && !model) throw new Error(`no library model ${a.model_id}: use search_library`);
  let clamped: string[] = [];
  commit(label, (d) => {
    const x = d.projectors.find((y) => y.id === id)!;
    const m = model ?? (a.lens_id != null ? findModel(x.ref.modelId) : undefined);
    if (a.lens_id != null && !m?.lenses.some((l) => l.id === a.lens_id)) throw new Error(`lens ${a.lens_id} is not a lens of this model`);
    if (m) Object.assign(x, changeModel(x, m, a.lens_id ?? (model ? m.lenses[0].id : x.ref.lensId!)).projector, { id: x.id });
    if (a.name != null) x.name = String(a.name);
    if (a.position != null) x.position = fromUp(vec(a.position, 'position'));
    if (a.pan != null) x.pan = rad(num(a.pan, 'pan'));
    if (a.tilt != null) x.tilt = rad(num(a.tilt, 'tilt'));
    if (a.roll != null) x.roll = rad(num(a.roll, 'roll'));
    if (a.throw_ratio != null) x.throwRatio = num(a.throw_ratio, 'throw_ratio');
    if (a.shift_h != null) x.shiftH = num(a.shift_h, 'shift_h');
    if (a.shift_v != null) x.shiftV = num(a.shift_v, 'shift_v');
    if (a.lumens != null) x.lumens = num(a.lumens, 'lumens');
    if (a.res_x != null || a.res_y != null) {
      const res = { resX: a.res_x != null ? Math.round(num(a.res_x, 'res_x')) : x.resX, resY: a.res_y != null ? Math.round(num(a.res_y, 'res_y')) : x.resY }, own = findModel(x.ref.modelId);
      Object.assign(x, own ? setOutput(x, own, res) : res);
    }
    if (a.on != null) x.visible = !!a.on;
    if (x.ref.lensId !== 'custom') { const c = clampToLens(x); clamped = c.clamped; Object.assign(x, c.projector, { id: x.id }); }
    if (a.aim_at != null) { const t = fromUp(vec(a.aim_at, 'aim_at')); if (x.aimLock) x.aimLock = t; else Object.assign(x, aimCentreAt(x, t)); }
  }, amend);
  const out: Args = describeProjector(project().projectors.find((x) => x.id === id)!);
  if (clamped.length) out.note = `Kept inside the lens range: ${clamped.join(', ')}`;
  return out;
}

const SIZE: Record<string, string> = { width: 'width', height: 'height', depth: 'depth', radius: 'radius', angle_deg: 'angleDeg' };
function editSurface(id: string, a: Args, label: string, amend = false) {
  if (!project().surfaces.some((x) => x.id === id)) throw new Error(`no surface ${id}`);
  mayChange(id);
  commit(label, (d) => {
    const s = d.surfaces.find((y) => y.id === id)!;
    if (a.name != null) s.name = String(a.name);
    if (a.position != null) s.position = fromUp(vec(a.position, 'position'));
    if (a.rotation != null) s.rotation = rotFromUp(vec(a.rotation, 'rotation').map(rad) as Vec3);
    for (const [k, p] of Object.entries(SIZE)) if (a[k] != null) { if (!(k in s.params)) throw new Error(`a ${s.kind} has no ${k}`); s.params[p] = num(a[k], k); }
    if (a.gain != null) { if (!(num(a.gain, 'gain') > 0)) throw new Error('gain must be above 0'); s.gain = a.gain as number; delete s.fabric; }
    if (a.on != null) s.visible = !!a.on;
  }, amend);
  return describeSurface(project().surfaces.find((x) => x.id === id)!);
}

async function screenshot(a: Args) {
  await app.vp.sync.whenDrawn();
  app.vp.screenshot(); // draws the view; the canvas is read straight after, before the browser clears it
  const src = app.vp.renderer.domElement;
  if (!src.width || !src.height) throw new Error('The 3D view is not showing: bring the PJxSim window to the front.');
  const w = Math.min(src.width, Math.max(200, a.max_width ?? 1280)), h = Math.round((src.height * w) / src.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(src, 0, 0, w, h);
  return { image: c.toDataURL('image/jpeg', 0.85).split(',')[1], mimeType: 'image/jpeg', width: w, height: h, analysis: project().settings.mode };
}

export const HANDLERS: Record<string, (a: Args) => unknown> = {
  get_project() {
    const p = project();
    return {
      name: p.name, units: 'metres, Z up, degrees', analysis: p.settings.mode, brightness_unit: p.settings.brightnessUnit, pixel_unit: p.settings.pixelUnit,
      zone: p.zones?.find((z) => z.id === p.activeZoneId)?.name, zones: p.zones?.map((z) => z.name),
      design_option: p.layers.find((l) => l.id === p.activeLayerId)?.name,
      projectors: app.actions.activeProjectors().filter((x) => p.projectors.some((y) => y.id === x.id)).map(describeProjector),
      surfaces: p.surfaces.map(describeSurface),
      seats: p.seats.map((s) => ({ id: s.id, name: s.name, position: up(s.position), eye_height: s.eyeHeight })),
      groups: p.nodes.map((n) => ({ id: n.id, name: n.name, type: n.type, position: up(n.position), group_id: n.parentId })),
      arrays: p.effectors.map((e) => ({ id: e.id, name: e.name, effect: e.effect, count: e.count, source_ids: e.sourceIds })),
      saved_views: p.views.map((v) => ({ id: v.id, name: v.name })),
      selection: app.store.selection.value, can_undo: app.store.canUndo.value, can_redo: app.store.canRedo.value,
    };
  },
  async get_stats(a) {
    const p = project();
    const ids: string[] = a.surface_ids?.length ? a.surface_ids : p.surfaces.filter((s) => s.visible).map((s) => s.id);
    await app.vp.sync.whenDrawn();
    const r = ids.length ? await computeStats(ids) : null;
    if (!r) return { note: 'No visible surfaces.' };
    const s = r.stats, sharp = sharpSpan(s.lit), span = (x: { min: number; avg: number; max: number }, d = 0) => ({ min: +x.min.toFixed(d), avg: +x.avg.toFixed(d), max: +x.max.toFixed(d) });
    return { scope: r.scope, covered_pct: +s.coveredPct.toFixed(1), blend_pct: +s.blendPct.toFixed(1), shadow_pct: +s.shadowPct.toFixed(1),
      lux_estimate: span(s.lux), nits_estimate: span(s.nits), pixel_mm: span(s.pixelMm, 2), pixel_stretch: span(s.stretch, 2), sharpness_pct_estimate: sharp && span({ min: 100 * sharp.min, avg: 100 * sharp.avg, max: 100 * sharp.max }), note: 'Brightness and sharpness are planning estimates, not site measurements.' };
  },
  search_library(a) {
    return searchModels(a.query ?? '', { brand: a.brand, minLumens: a.min_lumens }).slice(0, a.limit ?? 20).map((m) => ({
      model_id: m.id, brand: m.brand, model: m.model, lumens: m.lumens, resolution: [m.resX, m.resY], source: m.source,
      lenses: m.lenses.map((l) => ({ lens_id: l.id, name: l.name, throw: [l.throwMin, l.throwMax] })) }));
  },
  add_projector(a) {
    const model = a.model_id != null ? findModel(a.model_id) : undefined;
    if (a.model_id != null && !model) throw new Error(`no library model ${a.model_id}: use search_library`);
    if (a.lens_id != null && !model?.lenses.some((l) => l.id === a.lens_id)) throw new Error(`lens ${a.lens_id} needs the model_id it belongs to`);
    mayEdit();
    const prj = app.actions.addProjector(model, a.lens_id);
    const { model_id, lens_id, ...rest } = a; // the model is on already
    return editProjector(prj.id, rest, `Add ${prj.name}`, true);
  },
  edit_projector: (a) => editProjector(a.id, a, 'Edit projector'),
  add_surface(a) {
    if (!['wall', 'floor', 'box', 'column', 'curved', 'dome', 'sphere'].includes(a.kind)) throw new Error('unknown surface kind');
    mayEdit();
    app.actions.addSurface(a.kind as SurfaceKind);
    const s = project().surfaces.at(-1)!;
    return editSurface(s.id, a, `Add ${s.name}`, true);
  },
  edit_surface: (a) => editSurface(a.id, a, 'Edit surface'),
  add_seat(a) {
    mayEdit();
    app.actions.addSeat();
    const id = project().seats.at(-1)!.id;
    commit('Add seat', (d) => { const s = d.seats.find((x) => x.id === id)!; if (a.name) s.name = a.name; if (a.position) s.position = fromUp(vec(a.position, 'position')); if (a.eye_height != null) s.eyeHeight = num(a.eye_height, 'eye_height'); }, true);
    const s = project().seats.find((x) => x.id === id)!;
    return { id, name: s.name, position: up(s.position), eye_height: s.eyeHeight };
  },
  delete_items(a) {
    const all = new Set(app.actions.allItems().map((x) => x.id)), missing = a.ids.filter((id: string) => !all.has(id));
    if (missing.length) throw new Error(`no element ${missing.join(', ')}`);
    const held = a.ids.filter((id: string) => isLocked(project(), id));
    if (held.length) throw new Error(`locked, unlock first: ${held.join(', ')}`);
    app.actions.select(a.ids);
    mayEdit();
    app.actions.deleteSelection();
    toast(`Claude: Delete ${a.ids.length === 1 ? '1 item' : `${a.ids.length} items`}`, 2000);
    return { deleted: a.ids };
  },
  select_items(a) {
    app.actions.select(a.ids); app.refreshHandles();
    if (a.frame && a.ids.length) app.vp.frame(a.ids);
    return { selection: app.store.selection.value };
  },
  set_analysis(a) {
    commit('Analysis mode', (d) => { d.settings.mode = a.mode as AnalysisMode; if (a.brightness_unit) d.settings.brightnessUnit = a.brightness_unit; if (a.pixel_unit) d.settings.pixelUnit = a.pixel_unit; });
    return { analysis: project().settings.mode };
  },
  async set_view(a) {
    if (a.lens_of) { if (!project().projectors.some((x) => x.id === a.lens_of)) throw new Error(`no projector ${a.lens_of}`); app.vp.setView({ lens: a.lens_of }); return { view: `lens of ${a.lens_of}` }; }
    if (a.view) app.vp.setView(a.view as 'persp' | FlatView);
    await app.vp.sync.whenLoaded();
    app.vp.frame(a.frame_ids, true);
    return { view: a.view ?? 'unchanged' };
  },
  screenshot,
  check_clearance(a) {
    if (a.show != null) clearanceOn.value = !!a.show;
    const list = app.actions.activeProjectors(), r = checkClearance(list, app.vp.probe, clearanceOf), name = (id: string) => list.find((x) => x.id === id)?.name ?? id;
    return { too_close: r.issues.map((i) => ({ projector: name(i.id), id: i.id, side: i.side, needs_m: r3(i.need), free_m: r3(i.free) })),
      checked: r.checked.map(name), no_spec: r.noData.map(name) };
  },
  undo(a) { for (let i = 0; i < (a.steps ?? 1) && app.store.canUndo.value; i++) app.store.undo(); return { can_undo: app.store.canUndo.value, can_redo: app.store.canRedo.value }; },
  redo(a) { for (let i = 0; i < (a.steps ?? 1) && app.store.canRedo.value; i++) app.store.redo(); return { can_undo: app.store.canUndo.value, can_redo: app.store.canRedo.value }; },
  new_project(a) {
    const p = newProject();
    if (a.name) p.name = String(a.name);
    app.store.load(p);
    toast('Claude: New project', 2000);
    return { name: p.name };
  },
  rename_project(a) { commit('Rename project', (d) => { d.name = String(a.name); }, true); return { name: project().name }; },
  async open_project(a) {
    const p = await readProject(new Blob([a.base64 ? fromBase64(a.base64) : a.text]));
    app.store.load(p); app.actions.file.wrote(p); // its path is the connector's, so the app's Save asks where
    await app.vp.sync.whenLoaded(); app.vp.frame();
    toast(`Claude: Opened ${a.name}`, 3000);
    return { opened: a.name, name: project().name, projectors: project().projectors.length, surfaces: project().surfaces.length };
  },
  save_project: async () => ({ text: await projectText(project()) }), // JSON with the models as text: the connector writes text files
  async export_report(a) { return { text: a.layout === 'presentation' ? await presentationHtml() : await reportHtml(), note: 'Open the page in a browser to print or save as PDF.' }; },
  export_csv() { const p = project(); return { text: equipmentCsv(p, p.activeLayerId, (x) => projectorFacts(x, app.vp.probe, p.settings.efficiency)) }; },
  async import_model(a) {
    const bytes = fromBase64(a.base64);
    const before = new Set(project().surfaces.map((s) => s.id));
    mayEdit();
    await app.actions.importFiles([new File([bytes], a.name)]);
    const added = project().surfaces.filter((s) => !before.has(s.id));
    return { imported: a.name, surfaces: added.map(describeSurface),
      note: importCheck.value ? 'A size check card is open in PJxSim: ask the person to confirm the units there.' : undefined };
  },
};

// Runs one tool; errors come back as text for Claude, never as an exception into the bridge.
export async function runTool(tool: string, args: Args): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  const h = HANDLERS[tool];
  if (!h) return { ok: false, error: `This PJxSim has no tool ${tool}: update the app or the connector.` };
  try { return { ok: true, result: await h(args ?? {}) }; }
  catch (e) { return { ok: false, error: (e as Error)?.message ?? String(e) }; }
}
