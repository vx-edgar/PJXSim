// Equipment list as CSV: one row per projector of a layer, then quantities per model and lens.
import type { Project, Projector } from '../model/types';
import type { ProjectorFacts } from './facts';
import { toDeg } from '../core/vec';
import { cameraLens } from '../model/camera';
import type { CameraFigures } from '../ui/camera-figures';
import { toUp } from '../core/axes';
import { contrastRatio } from '../model/photometry';
import { inOption } from '../model/options';
import { resolveScene } from '../model/scene';
import { modelTotals, stackGap, unitsOf } from '../model/stack';
import { structureReport } from '../model/structures';

const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const row = (vals: (string | number)[]) => vals.map(cell).join(',');

// facts: optional per-projector measurements (throw distance, image size, pixel size, lux estimate at the image centre).
export function equipmentCsv(all: Project, layerId: string, facts?: (p: Projector) => ProjectorFacts): string {
  const project = inOption(all, layerId);
  const layer = project.layers.find((l) => l.id === layerId)?.name ?? '';
  const list = resolveScene(project).projectors; // switched-on, copies included
  const parent = (id?: string) => (id ? project.nodes.find((n) => n.id === id)?.name ?? '' : '');
  const f = (v: number | null | undefined, d: number) => (v == null || !Number.isFinite(v) ? '' : v.toFixed(d));
  const ambient = project.settings.ambient ?? 0; // contrast stays empty in a dark room
  const lines = [row(['layer', 'name', 'brand', 'model', 'lens', 'lumens', 'resX', 'resY', 'x_m', 'y_m', 'z_m', 'pan_deg', 'tilt_deg', 'roll_deg', 'throw_ratio', 'shift_h_pct', 'shift_v_pct',
    'lens_throw_min', 'lens_throw_max', 'lens_shift_h_min', 'lens_shift_h_max', 'lens_shift_v_min', 'lens_shift_v_max',
    'throw_distance_m', 'image_w_m', 'image_h_m', 'pixel_mm_centre', 'lux_centre_estimate', 'child_of', 'test_pattern', 'colour',
    'mirror_distance_m', 'mirror_tilt_deg', 'mirror_turn_deg', 'mirror_w_mm', 'mirror_h_mm', 'mirror_reflect_pct', 'stack_units', 'stack_side', 'stack_gap_m', 'ambient_lux', 'contrast_centre_estimate', 'surface_gain', 'nits_centre_estimate', 'pixel_stretch_centre', 'focal_mm', 'f_number', 'focus_m', 'sharp_from_m_estimate', 'sharp_to_m_estimate'])];
  for (const p of list) {
    const L = p.limits, x = facts?.(p), m = p.mirror?.on ? p.mirror : undefined;
    lines.push(row([layer, p.name, p.brand, p.model, p.lensName, p.lumens, p.resX, p.resY,
      ...toUp(p.position).map((v) => v.toFixed(3)), toDeg(p.pan).toFixed(1), toDeg(p.tilt).toFixed(1), toDeg(p.roll).toFixed(1),
      p.throwRatio.toFixed(3), p.shiftH.toFixed(1), p.shiftV.toFixed(1),
      L.throwMin, L.throwMax, L.shiftHMin, L.shiftHMax, L.shiftVMin, L.shiftVMax,
      f(x?.distance, 3), f(x?.imageW, 3), f(x?.imageH, 3), f(x?.pixelMm, 2), f(x?.lux, 0), parent(p.parentId), p.pattern ?? '', p.color,
      ...(m ? [m.distance.toFixed(3), toDeg(m.tilt).toFixed(1), toDeg(m.turn).toFixed(1), Math.round(m.width * 1000), Math.round(m.height * 1000), Math.round(m.reflect * 100)] : ['', '', '', '', '', '']), unitsOf(p), p.stack?.side ?? '', p.stack ? stackGap(p).toFixed(3) : '', ambient, ambient && x?.lux != null ? f(contrastRatio(x.lux, ambient), 1) : '', x?.gain ?? '', f(x?.nits, 0), f(x?.stretch, 2),
      f(x?.focus?.focal, 1), f(x?.focus?.stop, 2), f(x?.focus?.at, 2), f(x?.focus?.near, 2), x?.focus?.far === Infinity ? 'no end' : f(x?.focus?.far, 2)]));
  }
  lines.push('', row(['brand', 'model', 'lens', 'quantity']), ...modelTotals(list).map(({ x, n }) => row([x.brand, x.model, x.lensName, n])));
  return lines.join('\n') + '\n';
}

// Structures as CSV: totals (pull list), then the pieces of each structure. Visible ones in the layer, effector copies included.
export function structuresCsv(project: Project, layerId: string): string {
  const st = structureReport(resolveScene(inOption(project, layerId)).surfaces.filter((s) => s.visible));
  return [row(['piece', 'quantity']), ...st.totals.map((x) => row([x.name, x.count])), '',
    row(['structure', 'piece', 'quantity']), ...st.rows.flatMap((r) => r.pieces.map((x) => row([r.name, x.name, x.count])))].join('\n') + '\n';
}

// Calibration cameras as CSV: kit figures and pose, then how much of each projector's image they see.
export function camerasCsv(project: Project, figs?: CameraFigures): string {
  const cams = resolveScene(project).cameras, pct = (v?: number) => (v == null ? '' : v.toFixed(1)), r = (v?: number) => (v == null ? '' : v.toFixed(2));
  return [row(['name', 'kit', 'fov_h_deg', 'fov_v_deg', 'sensor', 'resX', 'resY', 'fps', 'multicam_ready', 'x_m', 'y_m', 'z_m', 'pan_deg', 'tilt_deg', 'roll_deg', 'source']),
    ...cams.map((c) => { const l = cameraLens(c); return row([c.name, c.model, c.fovH, c.fovV, c.sensor, c.resX, c.resY, c.fps ?? '', c.multicam ? 'yes' : 'no', ...toUp(c.position).map((v) => v.toFixed(3)), ...[l.pan, l.tilt, l.roll].map((v) => toDeg(v).toFixed(1).replace(/^-0\.0$/, '0.0')), c.source]); }), '',
    row(['projector', 'camera', 'seen_pct', 'hidden_pct', 'camera_px_per_projector_px_min', 'camera_px_per_projector_px_avg']),
    ...(figs?.rows ?? []).flatMap((x) => [...cams.map((c) => [c.name, x.each.get(c.id)] as const), ['All cameras', x.all] as const]
      .map(([name, v]) => row([x.projector.name, name, pct(v?.seen), pct(v?.hidden), r(v?.ratio?.min), r(v?.ratio?.avg)])))].join('\n') + '\n';
}
