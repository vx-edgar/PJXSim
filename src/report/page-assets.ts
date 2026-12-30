import type { Project } from '../model/types';

// The uploaded pictures of every zone's report. Apart from pages.ts, which only the report needs: this one is in the first download.
export const pageAssets = (p: Project) => [p.report, ...(p.zones ?? []).map((z) => z.data?.report)].flatMap((r) => r?.pages ?? []).flatMap((x) => [...x.own?.pictures ?? [], x.edit?.picture ?? {}]).flatMap((v) => v.asset ?? []);
