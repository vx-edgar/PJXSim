// The person's own default report design, kept in this browser for new projects.
import type { ReportDesign } from '../model/types';

const KEY = 'pjx:reportDesign';
export function loadDefaultDesign(): ReportDesign | undefined {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { return undefined; }
}
export const saveDefaultDesign = (d: ReportDesign) => localStorage.setItem(KEY, JSON.stringify(d));
