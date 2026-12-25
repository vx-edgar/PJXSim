// What passes between the editor and a client who has a live link open. No DOM and no network here: both sides use it.
// A room holds { by, at, page?, cursor?, items }. items: every item on each shown option, as JSON text, so only what changed travels.
import type { Project, Vec3 } from '../model/types';

const KINDS = ['surfaces', 'projectors', 'measurements', 'seats', 'cameras'] as const;
export interface Cursor { option: number; at: Vec3 } // option: which of the link's options (a colleague: of the project's) the editor is on
export interface Room { by?: string; at?: number; page?: number; cursor?: Cursor | null; items?: Record<string, string> } // at: alive then; page: the last Save's page
export type Items = Record<string, string>;

// The database allows no . $ # [ ] / in a name.
export const key = (kind: string, id: string) => `${kind}~${encodeURIComponent(id).replace(/\./g, '%2E')}`;
export function toItems(options: Project[]): Items {
  const out: Items = {};
  options.forEach((p, i) => {
    out[key(`${i}~settings`, '')] = JSON.stringify({ efficiency: p.settings.efficiency });
    for (const k of KINDS) for (const x of p[k]) out[key(`${i}~${k}`, x.id)] = JSON.stringify(x);
  });
  return out;
}
export function changes(was: Items, now: Items): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const k in now) if (now[k] !== was[k]) out[k] = now[k];
  for (const k in was) if (!(k in now)) out[k] = null;
  return out;
}

// The option as the editor has it now. has: what this page can draw; the rest comes with the next Save.
export function withItems(base: Project, i: number, items: Items, has: { asset(id: string): boolean; video(name: string): boolean; person(id: string): boolean }): Project {
  const of = (kind: string) => Object.entries(items).filter(([k]) => k.startsWith(`${i}~${kind}~`)).map(([, v]) => JSON.parse(v));
  const out: any = { ...base, settings: { ...base.settings, ...of('settings')[0] } };
  for (const k of KINDS) {
    const place = new Map((base[k] as { id: string }[]).map((x, n) => [x.id, n]));
    out[k] = of(k).sort((a, b) => (place.get(a.id) ?? 1e9) - (place.get(b.id) ?? 1e9));
  }
  const p = out as Project;
  p.surfaces = p.surfaces.filter((s) => (!s.model || has.asset(s.model.assetId)) && (!s.person || has.person(s.person)));
  for (const s of p.surfaces) { if (s.image && !has.asset(s.image)) delete s.image; if (s.plan && !has.asset(s.plan)) delete s.plan; if (s.video && !has.video(s.video.name)) delete s.video; }
  for (const x of p.projectors) { const o = x.patternOptions; if (o?.imageAssetId && !has.asset(o.imageAssetId)) o.imageAssetId = null; if (o?.video && !has.video(o.video.name)) o.video = null; }
  return p;
}

// One message of the database's stream: put replaces what is at `path`, patch only the children it names (a name can be a path).
export function hear(room: Room | null, event: 'put' | 'patch', path: string, data: any): Room | null {
  const put = (root: any, at: string[], v: any): any => {
    if (!at.length) return v;
    const [k, ...rest] = at, out = { ...root }, x = put(out[k], rest, v);
    if (x === null || x === undefined) delete out[k]; else out[k] = x;
    return out;
  };
  const parts = (s: string) => s.split('/').filter(Boolean), at = parts(path);
  return event === 'put' ? put(room, at, data) : Object.entries(data ?? {}).reduce((r, [k, v]) => put(r, [...at, ...parts(k)], v), room as any);
}
