// The Projection on glass page of both reports: a page for each type of glass on the stage, with pictures of it from the side the image is seen from. Loaded with the report.
import * as THREE from 'three';
import { closeIn, GLASS } from './design';
import { esc } from './report';
import { GLASS_LIMITS, GLASS_NOTE, glassTypes, glassWords, percent, type GlassType } from './glass-text';
import { app } from '../ui/app-parts';
import { computeStats, faceLight } from '../ui/StatsPanel';
import { add, dot, normalize, scale, sub } from '../core/vec';
import type { Project, SavedView, Vec3 } from '../model/types';

type View = Omit<SavedView, 'id'>;
const corners = (b: THREE.Box3): Vec3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]);

// Where to look at this glass from: square to where most of the light lands, a little to the side, wherever the least stands in the way.
async function viewOf(t: GlassType, aspect: number): Promise<View> {
  const { hits } = await faceLight(t.surfaces.map((x) => x.id)), ways = new Map<string, { a: number; n: Vec3 }>();
  for (const h of hits) { const k = h.normal!.map((v) => Math.round(v * 3)).join(), d = ways.get(k) ?? { a: 0, n: [0, 0, 0] as Vec3 }, l = h.lux * h.area; d.a += l; d.n = add(d.n, scale(h.normal!, l)); ways.set(k, d); }
  const top = [...ways.values()].reduce<{ a: number; n: Vec3 } | null>((a, b) => (a && a.a >= b.a ? a : b), null), n = top && normalize(top.n);
  const box = new THREE.Box3(), base: View = { name: t.name, kind: 'persp', mode: 'coverage', up: [0, 1, 0], zoom: 1, position: [0, 0, 0], target: [0, 0, 0] };
  for (const x of t.surfaces) { const o = app.vp.sync.objectFor(x.id); if (o) box.expandByObject(o); }
  const lit = n ? hits.filter((h) => dot(h.normal!, n) > 0.9).map((h) => h.point!) : [], pts = lit.length ? corners(new THREE.Box3().setFromPoints(lit.map((p) => new THREE.Vector3(...p)))) : corners(box);
  const mid = [0, 1, 2].map((i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2) as Vec3;
  const here = app.vp.currentView(), out = n ? scale(n, t.rear ? -1 : 1) : here && here.kind !== 'seat' ? normalize(sub(here.position, here.target)) : ([0, 0, 1] as Vec3); // no light on it: as the 3D view looks now
  const some = lit.filter((_, i) => i % Math.ceil(lit.length / 9) === 0), across = new THREE.Vector3(0, 1, 0), lift = Math.abs(out[1]) > 0.8 ? 0 : 0.18;
  const at = (deg: number) => { const w = new THREE.Vector3(...out).applyAxisAngle(across, (deg * Math.PI) / 180); return closeIn({ ...base, target: mid, position: add(mid, scale(normalize([w.x + (lift ? 0 : 0.01), w.y + lift, w.z]), 5000)) }, pts, app.vp.halfTan(), aspect, 1.35); };
  const free = (v: View) => some.filter((p) => { const to = sub(v.position, p), hit = app.vp.probe(add(p, scale(normalize(to), 0.05)), to); return !hit || hit.distance > Math.hypot(...to); }).length;
  let best = at(n ? 25 : 0), most = free(best);
  for (const deg of n ? [-25, 0, 50, -50] : []) if (most < some.length) { const v = at(deg), k = free(v); if (k > most) { best = v; most = k; } }
  return best;
}

export interface GlassPage { name: string; view: View; how: string; warn?: string; down: string[]; help: string[]; figures: [string, string][] }
export async function glassPages(p: Project, aspect: number, next: () => Promise<void> = async () => {}): Promise<GlassPage[]> {
  const out: GlassPage[] = [];
  for (const t of glassTypes(p)) {
    const s = (await computeStats(t.surfaces.map((x) => x.id)))?.stats, lit = s && s.lit.length > 0, names = t.surfaces.map((x) => x.name), n = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 1 : 0 });
    out.push({ name: t.name, view: await viewOf(t, aspect), ...glassWords(t), figures: [
      [t.surfaces.every((x) => !!x.rear === t.rear) ? `${t.rear ? 'Rear' : 'Front'} projection on` : 'Front and rear projection on', `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` + ${names.length - 3} more` : ''}`],
      ['Image, against matte white', percent(t.gain)], ['Light that goes through', percent(t.through)],
      ...(lit ? [['Light on it, estimate', `${n(s.lux.avg)} lux`], ['Image brightness, estimate', `${n(s.nits.avg)} nits`], ['Light just past it, estimate', `${t.through.length > 1 ? `${n(s.lux.avg * t.through[0])} to ` : ''}${n(s.lux.avg * t.through[t.through.length - 1])} lux`]] as [string, string][]
        : [['Light on it', 'None: no projector reaches it']] as [string, string][])] });
    await next();
  }
  return out;
}
const list = (l: string[]) => `<ul class="glass">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const rows = (g: GlassPage) => `<table class="glass">${g.figures.map(([a, b]) => `<tr><th>${a}</th><td class="n">${esc(b)}</td></tr>`).join('')}</table>`;
// The words beside the pictures, in parts: heading and how it works, downsides, what helps. h2: the Technical report, with every line and the figures.
export const glassParts = (g: GlassPage, h: 'h2' | 'h4') => { const full = h === 'h2', [top, ...rest] = [`<${h}>${full ? `${GLASS}: ${g.name.toLowerCase()}` : g.name}</${h}><p>${esc(g.how)}</p>${g.warn ? `<p class="warn">${esc(g.warn)}</p>` : ''}`, `<${h}>Downsides</${h}>${list(full ? g.down : g.down.slice(0, 4))}`, `<${h}>What helps</${h}>${list(full ? g.help : g.help.slice(0, 2))}`]; return full ? [top, rows(g), ...rest] : [top, ...rest]; };
export const glassNote = (full: boolean) => `<p class="note">${full ? GLASS_NOTE : GLASS_LIMITS}</p>`;
