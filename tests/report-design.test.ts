import { gridPages, whole } from '../src/report/layout';
import { onDarkPage } from '../src/report/plate';
import { test, expect } from 'vitest';
import { resolveDesign, stacks, planFrame, frameFrom, closeIn, range, textOf, PRES_PAGES, PAPERS, sheetOf, isDark } from '../src/report/design';
import { copyPage, newPage, tableRows, textPages, withoutJob } from '../src/report/pages';
import { pageAssets } from '../src/report/page-assets';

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

test('a view moves in to what is lit and keeps its direction; one that is close already stays', () => {
  const v = { kind: 'persp', position: [0, 0, 100] as [number, number, number], target: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1 };
  const pts: [number, number, number][] = [[5, -2, 0], [15, 2, 0]], c = closeIn(v, pts, 0.5, 1.4, 1);
  expect(c.target).toEqual([10, 0, 0]);
  expect(c.position[0]).toBeCloseTo(10); expect(c.position[2]).toBeCloseTo(5 / 1.4 / 0.5);
  expect(closeIn(c, pts, 0.5, 1.4, 1)).toBe(c);
  expect(closeIn({ ...v, kind: 'front' }, pts, 0.5, 1.4, 1).zoom).toBeCloseTo(10 / (5 / 1.4));
  expect(closeIn(v, [], 0.5)).toBe(v);
});

test('ranges', () => {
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

test('on a dark page: a plate for black see-through logos, rounded corners for white backgrounds, nothing for the rest', () => {
  const C: Record<string, number[]> = { '.': [0, 0, 0, 0], k: [10, 10, 10, 255], w: [255, 255, 255, 255], j: [250, 252, 247, 255], r: [255, 0, 0, 255], b: [0, 0, 255, 255] };
  const look = (...rows: string[]) => onDarkPage(rows.flatMap((r) => [...r].flatMap((c) => C[c])), rows[0].length, rows.length);
  expect(look('........', '.kk.kk..', '........')).toBe('plate');
  expect(look('rrrr....', 'rrrr.k.k', 'rrrr....')).toBe('plate'); // small black lettering beside a big coloured mark
  expect(look('........', '.ww.ww..', '........')).toBe('');
  expect(look('........', '.rr.bb..', '........')).toBe(''); // pure colours are not black
  expect(look('wwwwwwww', 'w......w', 'w.ww.w.w', 'w......w', 'wwwwwwww')).toBe(''); // a white frame is not a white background
  expect(look('.wwwwww.', 'wwwwwwww', 'wwkwkwkw', 'wwwwwwww', '.wwwwww.')).toBe(''); // black inside its own white badge
  expect(look('........', '.kkkkkk.', '.kkkkkk.', '........')).toBe('plate'); // a plain black block
  expect(look('jjjjjjjj', 'jjkjkjjj', 'jjjjjjjj')).toBe('round'); // JPG white
  expect(look('kkkkkkkk', 'kkwkwkkk', 'kkkkkkkk')).toBe(''); // solid black background: as it is
});

test('a section runs the height up the picture', () => {
  const pts: [number, number, number][] = [[-5, 0, 0], [5, 10, 24]];
  const side = frameFrom(pts, 1500, 1180, 1.3, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }), front = frameFrom(pts, 1500, 1180, 1.3, { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] });
  expect(side.xy([0, 10, 0])[1]).toBeLessThan(side.xy([0, 0, 0])[1]);
  expect(side.xy([0, 0, 24])[0]).toBeGreaterThan(side.xy([0, 0, 0])[0]);
  expect(front.xy([5, 0, 0])[0]).toBeGreaterThan(front.xy([-5, 0, 0])[0]);
});

test('targets stay with the job, never come from the default', () => {
  expect(resolveDesign({ targets: { lit: 90 } }).targets).toEqual({ lit: 90 });
  expect(resolveDesign(undefined, { targets: { lit: 90 } }).targets).toEqual({});
});

test('pages of your own stay in their place, and their pictures are kept with the project', () => {
  const mine = newPage('two'), pic = newPage('picture'); pic.own.pictures = [{ asset: 'a1' }];
  const d = resolveDesign({ pages: [{ id: 'cover', on: true }, mine, pic, { id: 'thanks', on: true }] });
  expect(d.pages.filter((x) => x.own).map((x) => x.id)).toEqual([mine.id, pic.id]);
  expect(d.pages.length).toBe(PRES_PAGES.length + 2);
  expect(pageAssets({ report: { pages: d.pages }, zones: [{ id: 'z', name: 'Z', data: { report: { pages: [{ ...pic, own: { ...pic.own, pictures: [{ asset: 'a2' }] } }] } } }] } as any)).toEqual(['a1', 'a2']);
  const copy = copyPage(mine.own); expect(copy.id).not.toBe(mine.id); expect(copy.own.pictures).toEqual(mine.own.pictures); expect(copy.own.pictures).not.toBe(mine.own.pictures);
  // my default: the layout stays, a saved view and an uploaded picture of this job go
  mine.own.pictures[0].view = 'view-7';
  expect(withoutJob(d).pages!.flatMap((x) => x.own?.pictures ?? [])).toEqual([{ view: 'std:3d', mode: 'coverage' }, { view: 'std:3d', mode: 'brightness' }, { view: 'std:3d', mode: undefined }]);
});

test('a table reads cells copied from a spreadsheet or typed with |, and evens out short rows', () => {
  expect(tableRows('Item\tQty\nProjector\t4\n\nLens')).toEqual([['Item', 'Qty'], ['Projector', '4'], ['Lens', '']]);
  expect(tableRows('| Item | Qty |\n|---|---|\n| Cable | 2 |')).toEqual([['Item', 'Qty'], ['Cable', '2']]);
  expect(tableRows('')).toEqual([]);
});

test('long text runs on to more pages without losing a word', () => {
  const text = Array.from({ length: 40 }, (_, i) => `${i % 3 ? '' : '- '}Line ${i} ${'word '.repeat(i * 3)}`).join('\n'), pages = textPages(text, 900, 48);
  expect(pages.length).toBeGreaterThan(2); expect(pages.every((p) => p.length)).toBe(true);
  expect(pages.flat().map((x) => x.text).join(' ').split(/\s+/)).toEqual(text.replace(/^- /gm, '').split(/\s+/).filter(Boolean));
  expect(textPages('', 900, 48)).toEqual([[]]);
});

test('what was changed on a standard page is kept; my default keeps its title only, and its picture is a file in use', () => {
  const edit = { title: 'Where the light lands', note: 'For this job', picture: { asset: 'a1' }, hide: ['v1'] };
  const d = resolveDesign({ pages: [{ id: 'coverage', on: true, edit }] });
  expect(d.pages.find((x) => x.id === 'coverage')!.edit).toEqual(edit);
  expect(withoutJob(d).pages!.find((x) => x.id === 'coverage')).toEqual({ id: 'coverage', on: true, edit: { title: 'Where the light lands' } });
  expect(pageAssets({ report: d } as any)).toEqual(['a1']);
});

test('paper: A4 landscape unless chosen, never anything else from a file, and every page fits its paper', () => {
  expect(sheetOf(resolveDesign())).toEqual({ name: 'A4 landscape', page: '297mm 210mm', w: 277, h: 190, zoom: 1, inW: 277, inH: 190 });
  expect(resolveDesign({ paper: 'a4; } body { display: none' })).toMatchObject({ paper: 'a4', portrait: false });
  expect(sheetOf(resolveDesign({ paper: 'letter', portrait: true }))).toMatchObject({ name: 'Letter portrait', page: '215.9mm 279.4mm' });
  for (const [paper] of PAPERS) for (const portrait of [false, true]) {
    const { w, h, zoom, inW, inH } = sheetOf({ paper, portrait });
    expect(w / zoom).toBeGreaterThan(portrait ? 214.9 : 276.9); expect(h / zoom).toBeGreaterThan(portrait ? 275 : 189.9); expect(inW * zoom).toBeCloseTo(w); expect(inH * zoom).toBeCloseTo(h);
  }
});

test('each layout keeps its own style and a project without one gets the drawing sheet', () => {
  expect(resolveDesign().style).toEqual({});
  expect(resolveDesign({ layout: 'technical' }, { style: { presentation: 'classic' } }).style).toEqual({}); // the project's own choices win over the default
  expect(resolveDesign(undefined, { style: { presentation: 'classic' } }).style.presentation).toBe('classic'); // the default is for new projects
});

test('pictures fill whole grids: no hole, no lonely last page, every picture once', () => {
  for (const [w, h] of [[277, 160], [215, 260]]) for (const max of [4, 6, 9]) for (let n = 1; n <= 40; n++) {
    const pages = gridPages(n, max, w, h);
    expect(pages.reduce((a, g) => a + g.count, 0)).toBe(n);
    pages.reduce((at, g) => { expect(g.from).toBe(at); return at + g.count; }, 0);
    for (const g of pages) { expect(g.count).toBeLessThanOrEqual(max); expect(g.first + g.count - 1).toBe(g.cols * g.rows); expect(g.aspect).toBeGreaterThan(0); if (n > 1) expect(g.count).toBeGreaterThan(1); }
  }
  expect(gridPages(0, 6, 277, 160)).toEqual([]);
});

test('a view goes whole into a frame narrower than the screen', () => {
  expect(whole({ zoom: 1, id: 'v' }, 1).zoom).toBeCloseTo(9 / 16); // a saved view: all of the 16:9 it was seen in
  expect(whole({ zoom: 1, id: 'v' }, 2).zoom).toBe(1); expect(whole({ zoom: 2 }, 1.4).zoom).toBe(2);
});

test('light or dark is kept per layout: Technical light and Presentation dark until chosen', () => {
  expect(isDark(resolveDesign(), 'technical')).toBe(false); expect(isDark(resolveDesign(), 'presentation')).toBe(true);
  const d = resolveDesign({ theme: { technical: 'dark' } }); expect(isDark(d, 'technical')).toBe(true); expect(isDark(d, 'presentation')).toBe(true);
});
