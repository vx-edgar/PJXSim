import { expect, test } from 'vitest';
import { diedLastTime } from '../src/core/left-open';

test('only a page that ended in sight, without being left, counts as died', () => {
  const box = new Map<string, string>();
  const kept = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) };
  const open = (seen = 'visible') => {
    const on: Record<string, () => void> = {}, doc = { visibilityState: seen, addEventListener: (n: string, f: any) => { on[n] = f; } } as any;
    return { died: diedLastTime({ doc, win: { addEventListener: (n: string, f: any) => { on[n] = f; } } as any, kept }), on, doc };
  };
  const a = open(); expect(a.died).toBe(false);
  a.on.pagehide(); const b = open(); expect(b.died).toBe(false); // closed
  const c = open(); expect(c.died).toBe(true); // b just stopped
  c.doc.visibilityState = 'hidden'; c.on.visibilitychange(); const d = open(); expect(d.died).toBe(false); // ended in the background
  d.on.pagehide(); d.on.pageshow(); expect(open().died).toBe(true); // came back, then stopped
});
