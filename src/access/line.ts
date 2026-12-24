// One line with the IDs the lock needs. The build puts it in the page (vite.config.ts); it lives in GitHub's settings, never in the code.
export interface AccessIds { webId: string; liveUrl: string; liveKey: string; desktopId: string; desktopSecret: string }
const PREFIX = 'PJXACCESS-';
export const accessLine = (i: AccessIds) => PREFIX + btoa(JSON.stringify([i.webId, i.liveUrl, i.liveKey, i.desktopId, i.desktopSecret]));
export function readAccessLine(text: string): AccessIds | null {
  try {
    const at = text.indexOf(PREFIX), v = at < 0 ? null : JSON.parse(atob(text.slice(at + PREFIX.length).trim()));
    if (!Array.isArray(v) || v.length !== 5 || v.some((x) => typeof x !== 'string') || !v[0] || !v[1] || !v[2]) return null;
    const [webId, liveUrl, liveKey, desktopId, desktopSecret] = v;
    return { webId, liveUrl, liveKey, desktopId, desktopSecret };
  } catch { return null; }
}

// What is wrong with a line that can't be read, without repeating any of it: the build's log is public.
export function lineTrouble(text: string): string {
  if (/^([2-9A-Z]{4}-[2-9A-Z]{4}\s*)+$/.test(text.trim())) return 'it holds access codes';
  if (text.includes('PJXDRIVE-')) return 'it holds the setup code of the shared folder';
  const at = text.indexOf(PREFIX);
  if (at < 0) return `it has no ${PREFIX} (${text.trim().length} characters)`;
  try { const v = JSON.parse(atob(text.slice(at + PREFIX.length).trim())); return `empty: ${['web client ID', 'live database', 'live web key'].filter((_, i) => !v[i]).join(', ') || 'nothing, but the parts are not right'}`; }
  catch { return `it is cut short or has extra text (${text.trim().length} characters)`; }
}

// Codes like K7Q2-9MXA, without letters and digits that look alike.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function newCode(): string {
  let s = '';
  while (s.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && s.length < 8) s += LETTERS[b % 31]; // 248 = 8 × 31, so every letter is as likely
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
// What someone typed, as a code; '' when it can't be one.
export function tidyCode(text: string): string {
  const s = text.toUpperCase().replace(/[\s-]/g, '');
  return s.length === 8 && [...s].every((c) => LETTERS.includes(c)) ? `${s.slice(0, 4)}-${s.slice(4)}` : '';
}
