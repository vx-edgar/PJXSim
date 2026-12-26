// Report layouts: which pages the client presentation has, in what order, and its editable text.
// Pure (no DOM, no scene) so it is unit-tested; presentation.ts draws the pages.
import type { Project, ReportDesign, Vec3 } from '../model/types';

export const PRES_PAGES = [
  ['cover', 'Cover'], ['overview', 'Project overview'], ['system', 'Projection system overview'], ['equipment', 'Projector and lens'],
  ['positioning', 'Projector positioning (plan)'], ['mounting', 'Mounting and projection angles'], ['coverage', 'Projection coverage'],
  ['illuminance', 'Projected illuminance'], ['contrast', 'Contrast in ambient light'], ['uniformity', 'Brightness and uniformity'], ['pixels', 'Pixel density'],
  ['views', 'Views (standard and saved)'], ['audience', 'Audience perspective'], ['summary', 'Technical summary'],
  ['conclusion', 'Conclusion'], ['thanks', 'Thank you'],
] as const;
export type PresPage = (typeof PRES_PAGES)[number][0];

export const TEXT_FIELDS = [
  ['kicker', 'Study type', 'Video projection study'], ['title', 'Title', ''], ['location', 'Location', ''], ['client', 'Client', ''],
  ['preparedBy', 'Prepared by', ''], ['docNo', 'Document no.', ''], ['revision', 'Revision', 'Rev 00'], ['date', 'Date', ''],
  ['overview', 'Overview', ''], ['objectives', 'Objectives (one per line)', 'A continuous projected image across the target surfaces\nCheck simulated brightness and uniformity\nConfirm on-surface resolution, lenses and projector positions'],
  ['scope', 'Scope of study', 'Projector and lens selection, positioning, coverage, simulated photometric and pixel resolution analysis, technical and audience views. Based on the 3D simulation model.'],
  ['assessment', 'Assessment (one per line, blank = automatic)', ''],
  ['outstanding', 'Outstanding requirements (one per line)', 'Confirm the site allows the projector positions\nAmbient and architectural lighting on the surfaces during the event'],
  ['disclaimer', 'Disclaimer', 'All information in this simulation is approximate and for reference only. Brightness figures are planning estimates, not site measurements. All equipment installation shall be validated by a professional audiovisual integrator and performed to the manufacturer\'s specification.'],
] as const;
export type TextKey = (typeof TEXT_FIELDS)[number][0];
export const DETAILS: TextKey[] = ['client', 'location', 'preparedBy', 'docNo', 'revision']; // also printed on page 1 of the Technical report

// What the client asked for; page 1 of the Technical report says pass or fail for each one typed (checks.ts).
export const TARGETS = [['lit', 'Lit, at least', '%'], ['lux', 'Average brightness, at least', 'lux'], ['contrast', 'Average contrast, at least', ':1'], ['pixel', 'Average pixel size, at most', 'mm']] as const;
export type TargetKey = (typeof TARGETS)[number][0];

// Kept from a saved "my default" design: the house text, not this job's title, client or findings.
const HOUSE_KEYS: TextKey[] = ['kicker', 'preparedBy', 'objectives', 'scope', 'outstanding', 'disclaimer'];

// Saved design (or the person's default, or the built-in one) with every page listed once, in order.
// Pages added in a later version join at their built-in place, switched on.
export function resolveDesign(saved?: ReportDesign, fallback?: ReportDesign): Required<ReportDesign> {
  const src = saved ?? fallback;
  const known = new Set<string>(PRES_PAGES.map(([id]) => id));
  const pages = (src?.pages ?? []).filter((x) => known.has(x.id));
  for (const [i, [id]] of PRES_PAGES.entries()) if (!pages.some((x) => x.id === id)) pages.splice(Math.min(i, pages.length), 0, { id, on: true });
  const text = saved ? { ...saved.text } : Object.fromEntries(HOUSE_KEYS.filter((k) => fallback?.text?.[k] != null).map((k) => [k, fallback!.text![k]]));
  return { layout: src?.layout ?? 'technical', pages, text, logo: src?.logo ?? true, targets: { ...saved?.targets } };
}

export const textOf = (d: Required<ReportDesign>, k: TextKey) => d.text[k] ?? TEXT_FIELDS.find((f) => f[0] === k)![2];
export const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

// Projectors that sit together and aim the same way count as one stack ("PJ 1 ×2").
export function stacks<T extends { position: Vec3; pan: number; tilt: number }>(prj: T[], tol = 0.5): T[][] {
  const out: T[][] = [];
  for (const x of prj) {
    const g = out.find(([a]) => Math.hypot(a.position[0] - x.position[0], a.position[2] - x.position[2]) < tol && Math.abs(a.position[1] - x.position[1]) < 2 && Math.abs(a.pan - x.pan) < 0.02 && Math.abs(a.tilt - x.tilt) < 0.02);
    if (g) g.push(x); else out.push([x]);
  }
  return out;
}

// Plan framing: a 'top' view of points, and where each world point lands in a w × h image. Also seen from the side: 'left' (depth runs right), or 'front'.
// Matches viewport.ts: the ortho camera shows 20 / zoom world units top to bottom; screen up is world -Z.
export function planFrame(pts: Vec3[], w: number, h: number, margin = 1.15, kind: 'top' | 'left' | 'front' = 'top') {
  const mid = (i: number) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2, half = (i: number) => Math.max(Math.max(...pts.map((p) => p[i])) - mid(i), 1);
  const [across, down, away] = kind === 'top' ? [0, 2, 1] : kind === 'left' ? [2, 1, 0] : [0, 1, 2], dir = kind === 'top' ? 1 : -1; // height runs up the picture
  const zoom = 10 / (Math.max(half(down), half(across) / (w / h)) * margin);
  const target = [mid(0), mid(1), mid(2)] as Vec3, position = [...target] as Vec3;
  position[away] += kind === 'left' ? -100 : 100; // the camera also draws 1000 m behind itself: nearer, so nothing beyond is cut off
  const s = (h * zoom) / 20;
  return {
    view: { kind, position, target, up: (kind === 'top' ? [0, 0, -1] : [0, 1, 0]) as Vec3, zoom },
    xy: (p: Vec3): [number, number] => [w / 2 + (p[across] - target[across]) * s, h / 2 + dir * (p[down] - target[down]) * s],
  };
}

// Vertical stepped scale like the 3D view's bands: steps from lo to hi, top band first, each with its lower edge.
export function scaleSteps(lo: number, hi: number, steps: number) {
  return Array.from({ length: steps }, (_, i) => ({ i, from: lo + ((hi - lo) * i) / steps, to: lo + ((hi - lo) * (i + 1)) / steps })).reverse();
}
// Where a value sits on that scale, 0 = bottom, 1 = top.
export const scaleAt = (v: number, lo: number, hi: number) => Math.min(1, Math.max(0, (v - lo) / Math.max(hi - lo, 1e-9)));

export const range = (vs: number[], d = 0) => {
  const f = vs.filter(Number.isFinite);
  if (!f.length) return '–';
  const fmt = (v: number) => (+v.toFixed(d) || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); // || 0: no "-0.0"
  const a = fmt(Math.min(...f)), b = fmt(Math.max(...f));
  return a === b ? a : `${a} – ${b}`;
};

export const defaultTitle = (p: Project) => p.name;
