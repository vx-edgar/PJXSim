// Share previews opened from disk share one storage in some browsers and are refused it in others. The viewer keeps its
// settings in memory instead, so one file never changes how the next one opens. Import this before anything else.
const kept = new Map<string, string>();
Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, String(v)); }, removeItem: (k: string) => { kept.delete(k); } } });
export {};
