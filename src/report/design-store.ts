// The person's own default report design, kept in this browser for new projects.
import type { Project, ReportDesign } from '../model/types';
import { resolveDesign } from './design';
import { withoutJob } from './pages';

const KEY = 'pjx:reportDesign';
export function loadDefaultDesign(): ReportDesign | undefined {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { return undefined; }
}
export const isClassic = (p: Project, layout: 'technical' | 'presentation') => resolveDesign(p.report, loadDefaultDesign()).style[layout] === 'classic';
export const saveDefaultDesign = (d: ReportDesign) => localStorage.setItem(KEY, JSON.stringify(withoutJob(d)));
