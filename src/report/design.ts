// Report layouts: which pages the client presentation has, in what order, and its editable text.
// Pure (no DOM, no scene) so it is unit-tested; presentation.ts draws the pages.
import type { Project, ReportDesign, Vec3 } from '../model/types';
import { add, cross, dot, normalize, scale, sub } from '../core/vec';

export const GLASS = 'Projection on glass', METAL = 'Projection on metal';
export const PRES_PAGES = [
  ['cover', 'Cover'], ['overview', 'Project overview'], ['system', 'Projection system overview'], ['equipment', 'Projector and lens'],
  ['positioning', 'Projector positioning (plan)'], ['mounting', 'Mounting and projection angles'], ['coverage', 'Projection coverage'],
  ['illuminance', 'Projected illuminance'], ['contrast', 'Contrast in ambient light'], ['uniformity', 'Brightness and uniformity'], ['pixels', 'Pixel density'], ['glass', GLASS], ['metal', METAL],
  ['views', 'Views (standard and saved)'], ['audience', 'Audience perspective'], ['summary', 'Technical summary'],
  ['conclusion', 'Conclusion'], ['thanks', 'Thank you'],
] as const;
export type PresPage = (typeof PRES_PAGES)[number][0];

export const TEXT_FIELDS = [
  ['kicker', 'Study type', 'Video projection study'], ['title', 'Title', ''], ['location', 'Location', ''], ['client', 'Client', ''],
  ['preparedBy', 'Prepared by', ''], ['docNo', 'Document no.', ''], ['revision', 'Revision', 'Rev 00'], ['change', 'What changed', 'First issue for review'], ['date', 'Date', ''],
  ['overview', 'Overview', ''], ['objectives', 'Objectives (one per line)', 'A continuous projected image across the target surfaces\nCheck simulated brightness and uniformity\nConfirm on-surface resolution, lenses and projector positions'],
  ['scope', 'Scope of study', 'Projector and lens selection, positioning, coverage, simulated photometric and pixel resolution analysis, technical and audience views. Based on the 3D simulation model.'],
  ['assessment', 'Assessment (one per line, blank = automatic)', ''],
  ['outstanding', 'Outstanding requirements (one per line)', 'Confirm the site allows the projector positions\nAmbient and architectural lighting on the surfaces during the event'],
  ['excluded', 'Not in this document (one per line)', 'Structure, rigging and wind load of the projector supports\nWeather housing and cooling\nElectrical design\nContent and media server'],
  ['disclaimer', 'Disclaimer', 'All information in this simulation is approximate and for reference only. Brightness figures are planning estimates, not site measurements. All equipment installation shall be validated by a professional audiovisual integrator and performed to the manufacturer\'s specification.'],
] as const;
export type TextKey = (typeof TEXT_FIELDS)[number][0];
export const DETAILS: TextKey[] = ['client', 'location', 'preparedBy', 'docNo', 'revision']; // in the title block of the Technical report
export const TECH_TEXT: TextKey[] = [...DETAILS, 'change', 'excluded']; // the last two on its approval page only

// The pages of the Technical report as the report window lists them, each with its parts: a part is a tick of its own, a page with one part has just the page's.
export const TECH_PAGES = [
  ['summary', 'Summary', [['summary', '']]], ['views', 'Views', [['views', '']]], ['plan', 'Plan and section', [['settingOut', '']]],
  ['faces', 'Faces', [['faces', '']]], ['surfaces', 'Surfaces', [['surfaces', '']]], ['points', 'Nine points to measure', [['points', '']]],
  ['light', 'Light and pixels', [['brightness', 'Brightness'], ['contrast', 'Contrast'], ['sizes', 'Pixel size and stretch'], ['sharp', 'Sharpness']]],
  ['glass', GLASS, [['glass', '']]], ['metal', METAL, [['metal', '']]],
  ['schedule', 'Projector schedule', [['schedule', 'Every parameter'], ['lensViews', 'Through each lens']]], ['lenses', 'Projectors and lenses', [['lenses', 'List'], ['lensRoom', 'Room left in each lens']]],
  ['power', 'Power and signal', [['power', '']]], ['structures', 'Structures', [['structures', '']]], ['cameras', 'Calibration cameras', [['cameras', '']]], ['approval', 'Approval', [['approval', '']]],
] as const;
export type TechPage = (typeof TECH_PAGES)[number][0];
export type TechPart = (typeof TECH_PAGES)[number][2][number][0];
export const TECH_PARTS: TechPart[] = TECH_PAGES.flatMap(([, , parts]) => parts.map(([k]) => k));
export const TECH_START = TECH_PARTS.filter((k) => k !== 'surfaces' && k !== 'approval'); // ticked in a new report: the table of every surface takes long on a model in hundreds of parts, and not every report is signed
export const partsOf = (page: TechPage): TechPart[] => TECH_PAGES.find((x) => x[0] === page)![2].map(([k]) => k);
export const ticksOf = (on: TechPart[]) => Object.fromEntries(TECH_PARTS.map((k) => [k, on.includes(k)])) as Record<TechPart, boolean>;
// The ticks that make just this page: its own as they are, or all of its parts when it is not in the report.
export const onlyPage = (ticks: Record<TechPart, boolean>, page: TechPage) => { const parts = partsOf(page), on = parts.filter((k) => ticks[k]); return ticksOf(on.length ? on : parts); };

// What the client asked for; page 1 of the Technical report says pass or fail for each one typed (checks.ts).
export const TARGETS = [['lit', 'Lit, at least', '%'], ['lux', 'Average brightness, at least', 'lux'], ['loss', 'Light loss to allow', '%'], ['even', 'Evenness of 9 points, at least', '%'], ['contrast', 'Average contrast, at least', ':1'], ['pixel', 'Average pixel size, at most', 'mm']] as const;
export type TargetKey = (typeof TARGETS)[number][0];

// Paper of the Technical report: its short and long side in mm.
export const PAPERS = [['a4', 'A4', 210, 297], ['a3', 'A3', 297, 420], ['a2', 'A2', 420, 594], ['letter', 'Letter', 215.9, 279.4], ['legal', 'Legal', 215.9, 355.6], ['tabloid', 'Tabloid', 279.4, 431.8]] as const;
// The pages are drawn 277 mm wide by 190 mm (A4 landscape in 10 mm margins), or 215 mm wide when upright, and zoomed to fill the paper.
// inW, inH: the page as it is drawn, before that zoom.
export function sheetOf(d: Pick<Required<ReportDesign>, 'paper' | 'portrait'>) {
  const [, name, short, long] = PAPERS.find(([id]) => id === d.paper) ?? PAPERS[0], [pw, ph] = d.portrait ? [short, long] : [long, short], w = pw - 20, h = ph - 20;
  const zoom = d.portrait ? w / 215 : Math.min(w / 277, h / 190), inW = w / zoom, inH = h / zoom;
  return { name: `${name} ${d.portrait ? 'portrait' : 'landscape'}`, page: `${pw}mm ${ph}mm`, w, h, zoom, inW, inH };
}

// Kept from a saved "my default" design: the house text, not this job's title, client or findings.
const HOUSE_KEYS: TextKey[] = ['kicker', 'preparedBy', 'objectives', 'scope', 'outstanding', 'excluded', 'disclaimer'];

// Saved design (or the person's default, or the built-in one) with every page listed once, in order.
// Pages added in a later version join at their built-in place, switched on.
export function resolveDesign(saved?: ReportDesign, fallback?: ReportDesign): Required<ReportDesign> {
  const src = saved ?? fallback;
  const known = new Set<string>(PRES_PAGES.map(([id]) => id));
  const pages = (src?.pages ?? []).filter((x) => known.has(x.id) || x.own);
  for (const [i, [id]] of PRES_PAGES.entries()) if (!pages.some((x) => x.id === id)) pages.splice(Math.min(i, pages.length), 0, { id, on: true });
  const text = saved ? { ...saved.text } : Object.fromEntries(HOUSE_KEYS.filter((k) => fallback?.text?.[k] != null).map((k) => [k, fallback!.text![k]]));
  return { layout: src?.layout ?? 'technical', pages, text, logo: src?.logo ?? true, paper: PAPERS.some(([id]) => id === src?.paper) ? src!.paper! : 'a4', portrait: src?.portrait === true, style: { ...src?.style }, theme: { ...src?.theme }, targets: { ...saved?.targets } };
}

export type Theme = 'light' | 'dark';
export const THEME: Record<'technical' | 'presentation', Theme> = { technical: 'light', presentation: 'dark' }; // until the person chooses
export const isDark = (d: Pick<ReportDesign, 'theme'>, layout: 'technical' | 'presentation') => (d.theme?.[layout] ?? THEME[layout]) === 'dark';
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

// Framing of a flat drawing: a view of points looked at along -n (n: from the drawing towards the eye), and where each world point lands in a
// w × h image. u runs right and v up the picture. Matches viewport.ts: the ortho camera shows 20 / zoom world units top to bottom.
export function frameFrom(pts: Vec3[], w: number, h: number, margin: number | [number, number], { n, u, v }: { n: Vec3; u: Vec3; v: Vec3 }) {
  const span = (axis: Vec3) => { const l = pts.map((p) => dot(p, axis)), lo = Math.min(...l), hi = Math.max(...l); return { mid: (lo + hi) / 2, half: Math.max((hi - lo) / 2, 1) }; };
  const x = span(u), y = span(v), z = span(n), zoom = 10 / (typeof margin === 'number' ? Math.max(y.half, x.half / (w / h)) * margin : Math.max((y.half * h) / (h - 2 * margin[1]), (x.half * h) / (w - 2 * margin[0]))); // a pair: room kept free on the sides and above and below, in pixels
  const target = [0, 1, 2].map((i) => u[i] * x.mid + v[i] * y.mid + n[i] * z.mid) as Vec3, s = (h * zoom) / 20;
  return {
    view: { kind: (Math.abs(n[1]) > 0.9 ? 'top' : 'front') as 'top' | 'front', target, position: add(target, scale(n, 100)), up: v, zoom }, // 100 m: the camera also draws 1000 m behind itself, so nothing beyond is cut off
    xy: (p: Vec3): [number, number] => [w / 2 + (dot(p, u) - x.mid) * s, h / 2 - (dot(p, v) - y.mid) * s],
  };
}
export const FROM_ABOVE = { n: [0, 1, 0] as Vec3, u: [1, 0, 0] as Vec3, v: [0, 0, -1] as Vec3 }; // the plan: +X right, +Z down
export const planFrame = (pts: Vec3[], w: number, h: number, margin = 1.15) => frameFrom(pts, w, h, margin, FROM_ABOVE);

// The same view moved in until the points fill the picture; one that is about as close already stays as it is. half: tangent of half the
// perspective camera's height angle. A flat or iso view shows 20 / zoom metres top to bottom.
export function closeIn<T extends { kind: string; position: Vec3; target: Vec3; up: Vec3; zoom: number }>(view: T, pts: Vec3[], half: number, aspect = 1.4, margin = 1.12): T {
  if (!pts.length || view.kind === 'seat') return view;
  const mid = [0, 1, 2].map((i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2) as Vec3;
  const away = normalize(sub(view.position, view.target)), right = normalize(cross(view.up, away)), up = cross(away, right);
  const seen = pts.map((p) => { const q = sub(p, mid); return { size: Math.max(Math.abs(dot(q, up)), Math.abs(dot(q, right)) / aspect), near: dot(q, away) }; });
  if (view.kind !== 'persp') {
    const zoom = 10 / (Math.max(0.5, ...seen.map((x) => x.size)) * margin);
    return zoom < view.zoom * 1.25 ? view : { ...view, zoom, target: mid, position: add(mid, sub(view.position, view.target)) };
  }
  const far = Math.max(1, ...seen.map((x) => (x.size * margin) / half + x.near));
  return far > Math.hypot(...sub(view.position, mid)) * 0.8 ? view : { ...view, target: mid, position: add(mid, scale(away, far)) };
}

export const DARK = '#1a1a1a'; // the 3D view's background, round a picture that does not fill its place
export const KEY_CSS = '.key { display: flex; align-items: center; gap: 3.5mm; white-space: nowrap; } .key b { font-weight: 500; } .key span { display: inline-flex; align-items: center; gap: 1.4mm; } .key i { flex: none; width: 5mm; height: 2.6mm; border-radius: .6mm; box-shadow: 0 0 0 .4pt #8888; } .key i.scale { width: 34mm; }';
export const range = (vs: number[], d = 0) => {
  const f = vs.filter(Number.isFinite);
  if (!f.length) return '–';
  const fmt = (v: number) => (+v.toFixed(d) || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); // || 0: no "-0.0"
  const a = fmt(Math.min(...f)), b = fmt(Math.max(...f));
  return a === b ? a : `${a} – ${b}`;
};

export const defaultTitle = (p: Project) => p.name;
