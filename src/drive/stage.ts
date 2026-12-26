// The whole project in small pieces, so that only what changed travels to a colleague who looks on. No DOM and no network here.
// Pictures, models and share links stay out: those come with the file itself, at each Save.
import { key, type Items } from '../share/live';
import { everyStage } from '../model/options';
import { SCHEMA_VERSION } from '../model/file';
import type { Project } from '../model/types';

const OUT = new Set(['assets', 'shares']);
const list = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every((x) => typeof x?.id === 'string');

// A list goes as its order (`key`) and each item by itself (`key~id`); anything else in one piece.
export function toPieces(p: Project): Items {
  const out: Items = {};
  for (const [k, v] of Object.entries(p)) {
    if (OUT.has(k) || v === undefined) continue;
    if (!list(v)) { out[k] = JSON.stringify(v); continue; }
    out[k] = JSON.stringify({ '~ids': v.map((x) => x.id) });
    for (const x of v) out[key(k, x.id)] = JSON.stringify(x);
  }
  return out;
}

// base: the project as its file has it. null: not (yet) a whole project, or one this version can't read.
export function fromPieces(items: Items, base: Project): Project | null {
  const out: any = { assets: base.assets, ...(base.shares ? { shares: base.shares } : {}) };
  try {
    for (const k in items) {
      if (k.includes('~')) continue;
      const v = JSON.parse(items[k]);
      out[k] = v?.['~ids'] ? v['~ids'].map((id: string) => JSON.parse(items[key(k, id)])) : v;
    }
  } catch { return null; }
  const p = out as Project;
  if (p.id !== base.id || !(p.schemaVersion <= SCHEMA_VERSION) || !p.settings || Object.keys(base).some((k) => list((base as any)[k]) && k !== 'shares' && k !== 'viewLayers' && k !== 'zones' && !out[k])) return null;
  const has = (id?: string | null) => !!id && id in base.assets;
  for (const st of everyStage(p)) { // added since the last Save: shown after the next one
    st.surfaces = st.surfaces.filter((s) => !s.model || has(s.model.assetId));
    for (const s of st.surfaces) { for (const k of ['image', 'plan'] as const) if (s[k] && !has(s[k])) delete s[k]; if (s.planFrom && !has(s.planFrom.asset)) delete s.planFrom; }
    for (const x of st.projectors) if (x.patternOptions?.imageAssetId && !has(x.patternOptions.imageAssetId)) x.patternOptions.imageAssetId = null;
  }
  if (p.logoAssetId && !has(p.logoAssetId)) delete p.logoAssetId;
  return p;
}
