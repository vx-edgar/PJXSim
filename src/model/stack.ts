// Projector stack: several of the same projector on one image, planned as one unit (Projector.stack). The projector itself
// is the first unit and gives the beam; the others stand next to it, and their light is added to its light (model/fold.ts).
// On site every unit is shifted onto the same image, so each needs its own lens shift: unitShifts() says how much.
import type { Projector, ProjectorStack, Vec3 } from './types';
import { bodyToBeam, NO_FIT } from './hardware';
import { insideShift } from './shift';

export const DEFAULT_STACK: ProjectorStack = { units: 2, side: 'top' };
export const STACK_SIDES = ['top', 'bottom', 'left', 'right'] as const;
// side → axis in the case's own frame (0 x right seen from behind, 1 y up) and sign
export const STACK_AXIS: Record<ProjectorStack['side'], [0 | 1, 1 | -1]> = { top: [1, 1], bottom: [1, -1], left: [0, -1], right: [0, 1] };

type Stacked = Pick<Projector, 'stack' | 'hardware' | 'clearance'>;
const NO_DATA_GAP = 0.1; // no clearance published for these sides
export const unitsOf = (p: Pick<Projector, 'stack'>) => p.stack?.units ?? 1;
export const countUnits = (list: Pick<Projector, 'stack'>[]) => list.reduce((a, p) => a + unitsOf(p), 0);
export const totalLumens = (p: Pick<Projector, 'stack' | 'lumens'>) => p.lumens * unitsOf(p);

// One line per model and lens, stacked units counted: x is the first projector of that kind, throws every throw ratio set on them.
export function modelTotals(list: Projector[]) {
  const q = new Map<string, { x: Projector; n: number; lumens: number; throws: number[] }>();
  for (const x of list) { const k = `${x.brand}|${x.model}|${x.lensName}`, e = q.get(k) ?? { x, n: 0, lumens: 0, throws: [] }; e.n += unitsOf(x); e.lumens += totalLumens(x); e.throws.push(x.throwRatio); q.set(k, e); }
  return [...q.values()];
}

// The least gap the maker's clearance allows: the facing sides of two neighbours each need their own space. Null = not published.
export function minGap(p: Stacked): number | null {
  if (!p.stack) return null;
  const c = p.clearance, need = STACK_AXIS[p.stack.side][0] ? [c?.top, c?.bottom] : [c?.left, c?.right], known = need.filter((v) => v != null);
  return known.length ? Math.max(...known) : null;
}
export const stackGap = (p: Stacked) => Math.max(p.stack?.gap ?? (minGap(p) === null ? NO_DATA_GAP : 0), minGap(p) ?? 0);

// Case to case, in metres: the size along the stack (feet included when one stands over the other) plus the gap.
export function stackPitch(p: Stacked): number {
  if (!p.stack) return 0;
  const b = p.hardware?.body, vertical = STACK_AXIS[p.stack.side][0] === 1;
  return (vertical ? (b ? b.height + (b.feet ?? 0) : 0.18) : b?.width ?? 0.42) + stackGap(p); // 0.42 × 0.18: the plain stand-in case (scene/gizmos.ts)
}

// Where each unit stands from the first one, in the projector's own frame (x right, y up, beam along -Z). First is [0, 0, 0].
export function stackOffsets(p: Stacked): Vec3[] {
  if (!p.stack) return [[0, 0, 0]];
  const [axis, sign] = STACK_AXIS[p.stack.side], d = stackPitch(p) * sign, h = p.hardware;
  const rows = h ? bodyToBeam(h.body, h.fit ?? NO_FIT).rows : null; // turned lenses: the case doesn't face along the beam
  const step = (rows ? rows.map((r) => r[axis] * d) : axis ? [0, d, 0] : [d, 0, 0]) as Vec3;
  return Array.from({ length: unitsOf(p) }, (_, i) => step.map((v) => v * i || 0) as Vec3);
}

// Lens shift (% of image) each unit needs to land on the first unit's image, and whether its lens can do it.
export function unitShifts(p: Projector, image: { width: number; height: number }) {
  return stackOffsets(p).map(([x, y]) => {
    const h = p.shiftH - (x / image.width) * 100, v = p.shiftV - (y / image.height) * 100;
    return { h, v, ok: insideShift(p.limits, h, v) };
  });
}

// A mirrored projector's stack grows to the other side.
export function mirrorStack(p: Projector, axis: 0 | 1) {
  const s = p.stack;
  if (s && STACK_AXIS[s.side][0] === axis) p.stack = { ...s, side: ({ top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const)[s.side] };
}
