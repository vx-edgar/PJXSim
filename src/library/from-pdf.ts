// Puts what was read from a Panasonic PDF (importers/panasonic-pdf.ts) into a projector model in My projectors:
// a body PDF fills the case, a lens PDF adds a lens with its throw, shift on this body, shape and fit.
// Returns the changed model and a list of what was taken, for the person to check.
import type { PdfFacts } from '../importers/panasonic-pdf';
import type { ProjectorModel, LensSpec } from './types';
import type { BodyShape, LensShape } from '../model/types';
import { newId } from '../core/ids';

const norm = (s: string) => s.toUpperCase().replace(/^PT-/, '').replace(/\s/g, '');
// The row for this body: the same model, else one that starts the same (RZ44K for RZ44KB).
function forBody<T extends { bodies: string[] }>(rows: T[], model: string): T | undefined {
  const me = norm(model);
  return rows.find((r) => r.bodies.some((b) => norm(b) === me)) ?? rows.find((r) => r.bodies.some((b) => me.startsWith(norm(b)) || norm(b).startsWith(me)));
}
const mm = (m: number) => `${Math.round(m * 1000)} mm`;

export function applyPdf(m: ProjectorModel, f: PdfFacts, blank: () => BodyShape): { model: ProjectorModel; found: string[] } {
  const found: string[] = [], next: ProjectorModel = { ...m, lenses: [...m.lenses] };
  if (f.kind === 'body' || (f.kind === null && f.width)) {
    if (f.model && (/^New projector$/.test(m.model) || !m.model)) { next.model = f.model; next.brand = 'Panasonic'; found.push(f.model); }
    if (f.width && f.height && f.depth) {
      next.body = { ...(m.body ?? blank()), width: f.width, height: f.height, depth: f.depth, ...(f.feet ? { feet: f.feet } : {}) };
      found.push(`case ${mm(f.width)} × ${mm(f.height)} × ${mm(f.depth)}`);
    }
    if (f.throwMin && next.lenses[0]) { // a projector with its lens built in: the formula belongs to that lens
      const l = next.lenses[0];
      next.lenses[0] = { ...l, throwMin: f.throwMin, throwMax: f.throwMax ?? f.throwMin, fit: { ...(l.fit ?? { protrusion: 0, nodal: 0 }), nodal: f.nodal ?? 0 } };
      found.push(`throw ${f.throwMin}–${f.throwMax}:1`);
    }
    return { model: next, found };
  }
  if (f.kind !== 'lens') return { model: m, found };
  const sh = forBody(f.shifts, m.model), pr = forBody(f.protrusions, m.model);
  const lens: LensSpec = { id: newId('lens'), name: f.model ?? 'Lens from PDF', throwMin: f.throwMin ?? 1, throwMax: f.throwMax ?? f.throwMin ?? 1,
    shiftHMin: sh?.h[0] ?? 0, shiftHMax: sh?.h[1] ?? 0, shiftVMin: sh?.v[0] ?? 0, shiftVMax: sh?.v[1] ?? 0, ...(f.throwMin === f.throwMax ? { fixed: true } : {}) };
  found.push(lens.name);
  if (f.throwMin) found.push(`throw ${f.throwMin === f.throwMax ? f.throwMin : `${f.throwMin}–${f.throwMax}`}:1`);
  found.push(sh ? `shift on ${m.model}: V ${sh.v[0]} to ${sh.v[1]} %, H ${sh.h[0]} to ${sh.h[1]} %` : `no shift range for ${m.model} in this PDF: shift set to 0`);
  // shape: the Ø steps, largest first, sharing the lens length; else one barrel of its outer size
  const len = f.length ?? 0.25, ds = f.diameters.length ? f.diameters : [f.diameter ?? f.height ?? 0.15];
  const shape: LensShape = { barrel: ds.map((d) => [d, len / ds.length] as [number, number]) };
  if (f.mirror) shape.head = { kind: 'mirror', size: [ds[0] * 1.3, ds[0] * 1.1, ds[0] * 0.9] };
  lens.shape = shape;
  lens.fit = { protrusion: pr?.l1 ?? 0, nodal: f.nodal ?? 0, ...(f.mirror ? { turnYaw: 180, turnPitch: 30 } : {}) };
  found.push(`${ds.length} barrel step${ds.length === 1 ? '' : 's'}${f.length ? `, ${mm(f.length)} long` : ''}`);
  found.push(pr ? `protrudes ${mm(pr.l1)} on ${m.model}` : 'protrusion not in this PDF: set it from the projector\'s lens table');
  if (f.nodal !== undefined) found.push(`beam starts ${mm(Math.abs(f.nodal))} ${f.nodal < 0 ? 'ahead of' : 'behind'} the lens front (from the throw formula)`);
  if (f.mirror) found.push('mirror lens: beam turned back over the body');
  // the untouched starting lens is replaced, not kept beside it
  const blankOne = next.lenses.length === 1 && next.lenses[0].name === 'Standard lens' && !next.lenses[0].shape;
  next.lenses = blankOne ? [lens] : [...next.lenses, lens];
  return { model: next, found };
}
