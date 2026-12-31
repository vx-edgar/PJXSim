import { expect, it } from 'vitest';
import { createSurface, emptyProject } from '../src/model/project';
import { emptyPage } from '../src/report/pages';
import { metalTypes, metalWords } from '../src/report/metal-text';
import type { Surface } from '../src/model/types';

const plate = (id: string, more: Partial<Surface>) => createSurface('wall', { id, name: id, ...more });
it('the kinds of metal in use, and no page without metal', () => {
  const bare = { ...emptyProject(), surfaces: [plate('wall', { gain: 1 }), plate('screen', { fabric: 'Silver cinema screen', gain: 2.4 })] };
  expect(metalTypes(bare)).toEqual([]); expect(emptyPage(bare, 'metal')![0]).toBe('no metal');
  const p = { ...bare, surfaces: [...bare.surfaces, plate('panel', { fabric: 'Matt aluminium', gain: 0.7 }), plate('door', { fabric: 'Glossy metal', gain: 0.15 }), plate('off', { fabric: 'Galvanised steel', gain: 0.35, visible: false })] };
  expect(metalTypes(p).map((t) => [t.name, t.surfaces.map((x) => x.id)])).toEqual([['Glossy metal', ['door']], ['Matt aluminium', ['panel']]]);
  expect(emptyPage(p, 'metal')).toBeUndefined();
});
it('says how much the hot spot takes away, and when metal is the wrong choice', () => {
  const words = (...surfaces: Surface[]) => metalWords(metalTypes({ ...emptyProject(), surfaces })[0]);
  const alu = { fabric: 'Matt aluminium', gain: 0.7 }, gloss = { fabric: 'Glossy metal', gain: 0.15 };
  expect(words(plate('a', alu)).down[0]).toContain('1.8 times dimmer 30°'); expect(words(plate('a', gloss)).down[0]).toContain('18 times dimmer 30°'); // 8.15 / (0.15 + 8 / 26)
  expect(words(plate('a', alu)).down[1]).toContain('35% of a white screen');
  expect(words(plate('a', alu)).warn).toBeUndefined(); expect(words(plate('a', gloss)).warn).toMatch(/^Bare glossy/);
  expect(words(plate('a', alu), plate('b', { ...alu, rear: true })).warn).toMatch(/^1 of the 2 surfaces is set to rear/);
});
