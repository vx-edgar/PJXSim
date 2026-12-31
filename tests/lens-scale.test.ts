import { describe, expect, it } from 'vitest';
import { lensScale } from '../src/model/lens-scale';
import { allModels, byThrow, loadLibrary } from '../src/library/library';

await loadLibrary();

describe('lens list', () => {
  it('puts the shortest throw first, the narrower zoom first when two start alike, and leaves the model as it is', () => {
    const m = allModels().find((x) => x.model === 'PT-RQ45K')!, before = m.lenses.map((l) => l.id), names = byThrow(m.lenses).map((l) => l.name);
    expect(names[0]).toBe('ET-D75LE95'); expect(names.at(-1)).toBe('ET-D3LET80');
    expect(names.indexOf('ET-D3LEW60')).toBeLessThan(names.indexOf('ET-D3LEW600'));
    expect(m.lenses.map((l) => l.id)).toEqual(before); // the first lens is the one a new projector gets
  });
  it('keeps every range and the present zoom on the scale', () => {
    for (const m of allModels()) { const { at } = lensScale(m.lenses, 30); for (const t of [30, ...m.lenses.flatMap((l) => [l.throwMin, l.throwMax])]) { expect(at(t)).toBeGreaterThan(0); expect(at(t)).toBeLessThan(100); } }
    const { at, ticks } = lensScale([{ throwMin: 1.5, throwMax: 1.5 }]);
    expect(ticks).toEqual([1, 2]); expect(at(2) - at(1)).toBeCloseTo(lensScale([]).at(2) - lensScale([]).at(1));
  });
});
