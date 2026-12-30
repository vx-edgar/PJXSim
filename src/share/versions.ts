// Which version a snapshot link shows. The page of every version stays on Drive, so any link of the project can show any of them.
import type { Project, Share, Version } from '../model/types';

export const sharesOf = (p: Project): Share[] => (p.shares ?? []).filter((s) => s.project === p.id); // a copy of a project carries the list but doesn't own the links
export const showing = (s: Share): Version => s.shows ?? { id: s.id, name: s.name, at: s.at, options: s.options, hidden: s.hidden };
export interface Page { version: Version; of: Share; fileId: string } // of: whose PIN locks it
export const pagesOf = (p: Project): Page[] => sharesOf(p).filter((s) => s.kind === 'snapshot' && s.fileId).flatMap((s) => [{ version: showing(s), of: s, fileId: s.fileId! }, ...(s.kept ?? []).map(({ fileId, ...version }) => ({ version, of: s, fileId }))]);
// Each version once, newest first.
export const versionsOf = (p: Project): Page[] => [...new Map(pagesOf(p).reverse().map((x) => [x.version.id, x])).values()].sort((a, b) => b.version.at - a.version.at);
// A name no share or version has yet.
export function nextName(p: Project): string {
  const used = new Set([...sharesOf(p).map((s) => s.name), ...pagesOf(p).map((x) => x.version.name)]);
  let n = sharesOf(p).length + 1;
  while (used.has(`Version ${n}`)) n++;
  return `Version ${n}`;
}
