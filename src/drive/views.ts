// How many times each share was opened, and when. The client's page adds the times (src/viewer/count.ts) to the free Firebase
// database; only the editors named in its rules can read them, and a share counts from the moment one of them switched it on.
import type { Share } from '../model/types';
import { driveConfig } from './config';

export const countId = (s: Share) => { const id = s.room ?? s.views; return id && /^[\w-]+$/.test(id) ? id : undefined; }; // a project file can come from anyone
async function ask(path: string, method = 'GET', body?: unknown) {
  const { pass } = await import('./live'), r = await fetch(`${driveConfig.value!.liveUrl}/views/${path}.json?auth=${await pass()}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 401) throw new Error('the live database needs its new rules (User guide, The live cursor)');
  if (!r.ok) throw new Error(`the database answered ${r.status}`);
  return r.json();
}
// A share works without its count, so trouble here stops nothing; the list tries again.
export async function countOn(s: Share) { const id = countId(s); if (id && driveConfig.value?.liveUrl) await ask(`${id}/on`, 'PUT', true).catch(() => {}); }
export async function forgetViews(s: Share) { const id = countId(s); if (id && driveConfig.value?.liveUrl) await ask(id, 'DELETE').catch(() => {}); }
// By share id, the latest first; a share made before views were counted is left out.
export async function readViews(shares: Share[]): Promise<Record<string, number[]> | string> {
  if (!driveConfig.value?.liveUrl) return 'To count the views, set up the live cursor (User guide, The live cursor).';
  return Object.fromEntries(await Promise.all(shares.filter(countId).map(async (s) => {
    const v = await ask(countId(s)!);
    if (!v?.on) await countOn(s);
    return [s.id, Object.values((v?.times ?? {}) as Record<string, number>).sort((a, b) => b - a)] as const;
  })));
}
