import { isBlackLogo } from '../src/report/plate';
import { test, expect } from 'vitest';
import { resolveDesign, stacks, planFrame, scaleSteps, scaleAt, range, textOf, PRES_PAGES } from '../src/report/design';

test('every page once, in order, new pages switched on; saved order and toggles kept', () => {
  const all = resolveDesign();
  expect(all.layout).toBe('technical');
  expect(all.pages.map((x) => x.id)).toEqual(PRES_PAGES.map((x) => x[0]));
  const d = resolveDesign({ layout: 'presentation', pages: [{ id: 'thanks', on: true }, { id: 'cover', on: false }, { id: 'gone', on: true }] });
  expect(d.pages.length).toBe(PRES_PAGES.length);
  expect(d.pages.find((x) => x.id === 'cover')!.on).toBe(false);
  expect(d.pages.some((x) => x.id === 'gone')).toBe(false);
  expect(d.pages.findIndex((x) => x.id === 'thanks')).toBeLessThan(d.pages.findIndex((x) => x.id === 'cover'));
});

test('a saved default gives its pages and house text, never its job text', () => {
  const def = { layout: 'presentation' as const, text: { preparedBy: 'Acme AV', title: 'Old job', client: 'Old client' } };
  const d = resolveDesign(undefined, def);
  expect(d.layout).toBe('presentation');
  expect(textOf(d, 'preparedBy')).toBe('Acme AV');
  expect(textOf(d, 'title')).toBe('');
  expect(textOf(d, 'revision')).toBe('Rev 00');
  expect(textOf(resolveDesign({ text: { preparedBy: 'Mine' } }, def), 'preparedBy')).toBe('Mine');
});

test('stacks group projectors at one spot aiming the same way', () => {
  const a = { position: [0, 2.5, 60] as [number, number, number], pan: 0, tilt: 0 };
  const g = stacks([a, { ...a, position: [0.2, 3, 60] }, { ...a, pan: 0.3 }, { ...a, position: [10, 2.5, 60] }]);
  expect(g.map((x) => x.length)).toEqual([2, 1, 1]);
});

test('plan frame puts every point inside the picture, +X right, +Z down', () => {
  const pts: [number, number, number][] = [[-20, 0, -5], [20, 10, 0], [0, 2, 60]];
  const f = planFrame(pts, 1500, 980);
  for (const p of pts) { const [x, y] = f.xy(p); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1500); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(980); }
  expect(f.xy([20, 0, 0])[0]).toBeGreaterThan(f.xy([-20, 0, 0])[0]);
  expect(f.xy([0, 0, 60])[1]).toBeGreaterThan(f.xy([0, 0, -5])[1]);
  expect(f.view.kind).toBe('top');
});

test('scale steps top first, values placed on it, ranges', () => {
  const st = scaleSteps(0, 250, 10);
  expect(st[0]).toMatchObject({ i: 9, from: 225, to: 250 });
  expect(st.at(-1)).toMatchObject({ i: 0, from: 0 });
  expect(scaleAt(125, 0, 250)).toBe(0.5);
  expect(scaleAt(900, 0, 250)).toBe(1);
  expect(range([79, 78.4, NaN])).toBe('78 – 79');
  expect(range([5, 5])).toBe('5');
  expect(range([])).toBe('–');
});

test('the logo shows unless switched off, in the project or in the saved default', () => {
  expect(resolveDesign().logo).toBe(true);
  expect(resolveDesign({ layout: 'technical' }).logo).toBe(true);
  expect(resolveDesign({ logo: false }).logo).toBe(false);
  expect(resolveDesign(undefined, { logo: false }).logo).toBe(false);
});

test('only a see-through black logo counts as black', () => {
  const clear = [0, 0, 0, 0], black = [10, 10, 10, 255], white = [255, 255, 255, 255], red = [229, 52, 43, 255];
  expect(isBlackLogo([...clear, ...black])).toBe(true);
  expect(isBlackLogo([...clear, ...red, ...black])).toBe(true); // black lettering beside a coloured mark
  expect(isBlackLogo([...clear, ...white])).toBe(false);
  expect(isBlackLogo([...clear, ...red])).toBe(false);
  expect(isBlackLogo([...black, ...black])).toBe(false); // a solid picture is its own background
});
