import { expect, it } from 'vitest';
import { createSurface, emptyProject } from '../src/model/project';
import { emptyPage } from '../src/report/pages';
import { glassTypes, glassWords } from '../src/report/glass-text';
import type { Surface } from '../src/model/types';

const pane = (id: string, more: Partial<Surface>) => createSurface('wall', { id, name: id, ...more });
it('a page for each type of glass in use, and none without glass', () => {
  const bare = { ...emptyProject(), surfaces: [pane('wall', { gain: 1 })] };
  expect(glassTypes(bare)).toEqual([]); expect(emptyPage(bare, 'glass')![0]).toBe('no glass');
  const p = { ...bare, surfaces: [...bare.surfaces, pane('film', { fabric: 'Perforated sticker', gain: 0.43, through: 0.44 }), pane('door', { fabric: 'Clear glass', gain: 0.05, through: 0.87 }), pane('typed', { gain: 0.1, through: 0.8 }),
    pane('off', { fabric: 'Frosted glass', gain: 0.08, through: 0.09, visible: false })] };
  expect(glassTypes(p).map((t) => [t.name, t.surfaces.map((x) => x.id)])).toEqual([['Clear glass', ['door', 'typed']], ['Perforated sticker', ['film']]]);
  expect(emptyPage(p, 'glass')).toBeUndefined();
  expect(glassWords(glassTypes(p)[0]).down[0]).toContain('5 to 10%'); expect(glassWords(glassTypes(p)[1]).down[1]).toContain('44%');
});
it('says so when the glass is projected on from the wrong side', () => {
  const warn = (...surfaces: Surface[]) => glassWords(glassTypes({ ...emptyProject(), surfaces })[0]).warn;
  const frosted = { fabric: 'Frosted glass', gain: 0.75, through: 0.09 }, film = { fabric: 'Perforated sticker', gain: 0.43, through: 0.44 };
  expect(warn(pane('a', { ...frosted, rear: true }))).toBeUndefined(); expect(warn(pane('a', film))).toBeUndefined();
  expect(warn(pane('a', frosted), pane('b', { ...frosted, rear: true }))).toMatch(/^1 of the 2 surfaces is set to front/); expect(warn(pane('a', { ...film, rear: true }))).toMatch(/^It is set to rear/);
});
