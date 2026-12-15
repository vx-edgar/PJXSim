// Equipment list as CSV: one row per projector of a layer, then quantities per model and lens.
import type { Project } from '../model/types';
import { toDeg } from '../core/vec';
import { resolveScene } from '../model/scene';

const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const row = (vals: (string | number)[]) => vals.map(cell).join(',');

export function equipmentCsv(project: Project, layerId: string): string {
  const layer = project.layers.find((l) => l.id === layerId)?.name ?? '';
  const list = resolveScene({ ...project, activeLayerId: layerId }).projectors; // switched-on, copies included
  const lines = [row(['layer', 'name', 'brand', 'model', 'lens', 'lumens', 'resX', 'resY', 'x_m', 'y_m', 'z_m', 'pan_deg', 'tilt_deg', 'roll_deg', 'throw_ratio', 'shift_h_pct', 'shift_v_pct'])];
  for (const p of list) lines.push(row([layer, p.name, p.brand, p.model, p.lensName, p.lumens, p.resX, p.resY,
    ...p.position.map((v) => v.toFixed(3)), toDeg(p.pan).toFixed(1), toDeg(p.tilt).toFixed(1), toDeg(p.roll).toFixed(1),
    p.throwRatio.toFixed(3), p.shiftH.toFixed(1), p.shiftV.toFixed(1)]));
  const qty = new Map<string, { b: string; m: string; l: string; n: number }>();
  for (const p of list) { const k = `${p.brand}|${p.model}|${p.lensName}`; const e = qty.get(k) ?? { b: p.brand, m: p.model, l: p.lensName, n: 0 }; e.n++; qty.set(k, e); }
  lines.push('', row(['brand', 'model', 'lens', 'quantity']), ...[...qty.values()].map((e) => row([e.b, e.m, e.l, e.n])));
  return lines.join('\n') + '\n';
}
