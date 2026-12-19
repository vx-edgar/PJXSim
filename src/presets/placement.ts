// Simple projector placement for presets: tile a target with a given blend overlap at the lens's mid zoom.
// This is placement, not optimisation (that is phase 2).
import type { Projector, Vec3 } from '../model/types';
import type { ProjectorModel } from '../library/types';
import type { PresetKind } from './presets';
import { createProjector, applyModel, aimAt, aspect, PALETTE } from '../model/projector';
import { add, scale } from '../core/vec';

export interface PlacementOptions {
  target: PresetKind; dims: Record<string, number>; model: ProjectorModel; lensId: string;
  count: number; overlapPct: number; arrangement: 'row' | 'ring';
}

const SHORT = 'Image is shorter than the wall: add a row or pick a wider lens';

export function placeProjectors(o: PlacementOptions): { projectors: Projector[]; warnings: string[] } {
  const lens = o.model.lenses.find((l) => l.id === o.lensId) ?? o.model.lenses[0];
  const tr = (lens.throwMin + lens.throwMax) / 2, ov = o.overlapPct / 100, n = Math.max(1, Math.round(o.count));
  const warnings: string[] = [];
  const make = (i: number, position: Vec3, target: Vec3) => {
    let p = createProjector({ name: `PJ ${i + 1}`, color: PALETTE[i % PALETTE.length], position });
    p = applyModel({ ...p, throwRatio: tr }, o.model, lens.id);
    return { ...p, ...aimAt(p, target) };
  };
  const imgW = (span: number) => span / (n - (n - 1) * ov);
  const asp = aspect(o.model);
  const d = o.dims;

  if (o.target === 'room' && o.arrangement === 'ring' && n === 4) {
    const { width: W, depth: D, height: H } = d;
    const walls: { centre: Vec3; normal: Vec3; width: number }[] = [
      { centre: [0, H / 2, -D / 2], normal: [0, 0, 1], width: W }, { centre: [0, H / 2, D / 2], normal: [0, 0, -1], width: W },
      { centre: [-W / 2, H / 2, 0], normal: [1, 0, 0], width: D }, { centre: [W / 2, H / 2, 0], normal: [-1, 0, 0], width: D }];
    const across = [D, D, W, W];
    const projectors = walls.map((w, i) => {
      let dist = tr * w.width;
      if (dist > across[i]) { dist = across[i] * 0.95; warnings.push('The room is too small for this lens to fill every wall: pick a wider lens'); }
      if (w.width / asp < H) warnings.push(SHORT);
      return make(i, add(w.centre, scale(w.normal, dist)), w.centre);
    });
    return { projectors, warnings: [...new Set(warnings)] };
  }

  if (o.target === 'flat' || o.target === 'building' || (o.arrangement === 'row' && o.target === 'room')) {
    const W = d.width, H = d.height, face = o.target === 'building' ? d.depth / 2 : o.target === 'room' ? -d.depth / 2 : 0;
    const w = imgW(W), dist = tr * w;
    if (w / asp < H) warnings.push(SHORT);
    const projectors = Array.from({ length: n }, (_, i) => {
      const x = -W / 2 + w / 2 + i * (w - ov * w);
      return make(i, [x, H / 2, face + dist], [x, H / 2, face]);
    });
    return { projectors, warnings };
  }

  // Curved screen or dome: fan out from near the centre, each aimed at its own sector.
  const R = d.radius, H = d.height ?? R;
  const span = o.target === 'dome' ? 2 * Math.PI : ((d.angleDeg ?? 360) * Math.PI) / 180;
  const sector = span / (o.target === 'dome' ? n : n - (n - 1) * ov);
  const w = 2 * R * Math.sin(Math.min(sector, Math.PI * 0.9) / 2);
  const dist = Math.min(tr * w, R * 0.95);
  if (tr * w > R * 0.95) warnings.push('The screen is too close for this lens: pick a wider lens');
  const projectors = Array.from({ length: n }, (_, i) => {
    const a = o.target === 'dome' ? (i / n) * span : Math.PI - span / 2 + sector / 2 + i * sector * (1 - ov);
    const dir: Vec3 = [Math.sin(a), 0, Math.cos(a)];
    const target: Vec3 = o.target === 'dome' ? [dir[0] * R * 0.8, R * 0.5, dir[2] * R * 0.8] : [dir[0] * R, H / 2, dir[2] * R];
    const pos: Vec3 = [target[0] - dir[0] * dist, o.target === 'dome' ? 1.5 : H / 2, target[2] - dir[2] * dist];
    return make(i, pos, target);
  });
  return { projectors, warnings };
}
