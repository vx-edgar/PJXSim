// Pictures of chapters 01 to 07. See shots.mjs.
import { blank, flat, town, goView, wide, tall, bars, VIEW, DIALOG } from './scenes.mjs';
import { here, IMG, Shots } from './lib.mjs';

export default {
  '01': async () => {
    let s = await town(wide);
    await s.shot('01-hero', { clip: VIEW });
    s = await blank(tall);
    await s.shot('01-home', { clip: '.home', marks: [[s.page.getByRole('button', { name: 'From a preset' })]] });
    s = await blank();
    await s.page.getByRole('button', { name: 'From a preset' }).click(); await s.wait();
    const d = s.page.locator('.dialog');
    await s.shot('01-preset', { clip: DIALOG, pad: 14, marks: [[d.locator('.kinds'), 1], [d.getByLabel('Width (mm)'), 2], [d.getByLabel('Place projectors for me'), 3], [d.getByLabel('Lens'), 4, 'r'], [d.getByLabel('How many'), 5], [d.getByRole('button', { name: 'Create project' }), 6, 't']] });
    await s.page.getByRole('button', { name: 'Create project' }).click(); await s.wait(1200);
    await s.select('PJ 1');
    await s.shot('01-selected', { marks: [[s.row('PJ 1'), 1, 'c'], [s.insp(), 2]] });
    await s.select(); await s.mode('Overlap'); await s.wait();
    await s.shot('01-overlap', { clip: VIEW });
    await s.mode('Coverage'); await s.select('PJ 1');
    await s.shot('01-screen', { marks: [['.project-name', 1, 'c'], ['.actionbar', 2, 'c'], ['.outliner', 3, 'c'], ['.viewbar', 4, 'c'], [VIEW, 5, 'c'], ['.toolbar', 6, 'c'], [s.insp(), 7, 'c'], ['.info', 8, 'c']] });
    await s.select(); await s.page.locator('.info-head').click(); const report = await s.file('Report'); await report.hover(); await s.wait(1200);
    const b = await s.box(report);
    await s.shot('01-help', { mouse: [b.x + 8, b.y + 8], marks: [['.tip'], ['.info']] });
  },
  '03': async () => {
    const s = await town({ width: 1600, height: 1150 });
    await s.wait(12000); // Home's picture of the project is taken after a pause
    await s.tool('Dashboard').click(); await s.page.getByRole('button', { name: 'Empty project' }).click(); await s.wait();
    await s.tool('Dashboard').click(); await s.preset(); await s.wait(12000);
    await s.tool('Dashboard').click(); await s.preset('Dome'); await s.wait(12000);
    await s.run(({ commit }) => commit((d) => { d.name = 'Planetarium dome'; })); await s.wait(12000);
    await s.tool('Dashboard').click(); await s.wait();
    await s.page.locator('.recent-open').filter({ hasText: 'Old Town Hall' }).click(); await s.wait(13000);
    await s.tool('Dashboard').click(); await s.wait();
    await s.shot('03-home', { clip: '.home', marks: [['.home .continue', 1], [s.page.locator('.home .continue').getByRole('button', { name: /Duplicate/ }), 2, 't'], ['.home .recent', 3], ['.home-search', 4, 't'], [s.page.locator('.home .starts').first(), 5], ['.home-tabs', 7], [s.page.locator('.home-help').getByRole('button', { name: "What's new" }), 6], [s.page.locator('.home-help').getByRole('button', { name: 'Settings' }), 8]] });
    await s.page.getByRole('button', { name: 'Throw calculator' }).click(); await s.page.locator('.throw-row.on').waitFor(); await s.wait();
    await s.shot('03-throw', { clip: '.throwcalc', marks: [['.throw-pick', 1, 'b'], [s.page.locator('[data-help="throw.projector"]'), 2, 't'], [s.page.locator('[data-help="throw.front"]'), 3, 'r'], [s.page.locator('.throw-key > div').first(), 4, 'b'], ['.throw-say', 5, 'r'], ['.throw-row.on', 6], [s.page.getByRole('button', { name: 'Report' }), 7, 'b'], [s.page.locator('.throw-free'), 8, 'b']] });
    await s.page.getByRole('radio', { name: /^ET-D75LE95,/ }).click(); await s.page.getByRole('radio', { name: 'Ceiling' }).click(); await s.wait(); await s.shot('03-throw-mirror', { clip: '.throw-main' });
    { const [page] = await Promise.all([s.page.waitForEvent('popup'), s.page.getByRole('button', { name: 'Report' }).click()]); await page.setViewportSize({ width: 1160, height: 860 }); await page.locator('.paper').screenshot({ path: `${IMG}/03-throw-report.jpg`, type: 'jpeg', quality: 82 }); await page.close(); }
    await s.page.getByRole('radio', { name: 'Floor' }).click();
    { const f = s.page.getByLabel('Image width'); await s.page.locator('.throw-model').click(); await s.page.getByLabel('Search projectors').fill('PT-RQ35K2'); await s.page.locator('.throw-found button').first().click(); await f.fill('15800'); await f.press('Enter'); await s.page.getByRole('radio', { name: /^ET-D3LEU100,/ }).click(); await s.wait(); await s.shot('03-throw-warning', { clip: '.throw-main' }); }
    await s.page.getByRole('button', { name: 'Find a projector' }).click(); { const f = s.page.getByLabel('At least'); await f.fill('500'); await f.press('Enter'); } await s.wait(); await s.shot('03-throw-any', { clip: '.throwcalc' }); await s.page.locator('.throwcalc header button').first().click(); await s.wait();
    const row = s.page.locator('.home .recent li').first(); await row.hover(); await row.getByRole('button', { name: /^Rename/ }).click(); await s.page.getByLabel('New name').fill('Opera house'); const at = await s.box(row); await s.shot('03-rename', { mouse: [at.x + 20, at.y + 60], clip: '.home', marks: [[row.getByRole('button', { name: /^Rename/ })], ['.name-field']] }); await s.page.getByLabel('New name').press('Escape');
    await s.page.keyboard.press('Escape'); await s.page.locator('.continue').getByRole('button', { name: 'Open' }).click().catch(() => {}); await s.wait();
    await s.tool('Save').hover(); await s.wait(1200); const save = await s.box(s.tool('Save')); await s.shot('03-save-menu', { clip: ['.seg.file', '.hold-menu .menu-list'], pad: 10, mouse: [save.x + 8, save.y + 8] }); await s.page.mouse.move(800, 600); await s.wait();
    await (await s.file('Versions')).click(); await s.wait(); await s.shot('03-versions', { clip: DIALOG });
    const m = await Shots.open(s.page.context().browser(), { width: 1376, height: 1032, touch: true, init: `localStorage.setItem('pjx:defaults', '{"padStyle":"modern"}')` }), home = () => m.run(({ pjx, app }) => app.flushAutosave().then(() => { pjx.overlay.value = 'start'; }));
    for (const kind of ['Room', 'Curved screen', 'Building', 'Dome']) { await m.preset(kind); await m.run(({ commit }, name) => commit((d) => { d.name = name; }), kind === 'Dome' ? 'Planetarium dome' : kind); await m.wait(1500); await home(); await m.wait(); }
    await m.open(here('town-hall.pjx')); await m.run(({ commit }) => commit((d) => { d.name = 'Old Town Hall'; })); await m.cam([-15, -23, 6.2], [1.2, -3, 3]); await home(); await m.wait(1500); await m.shot('03-home-modern'); await m.page.close();
  },
  '04': async () => {
    let s = await town(bars);
    await s.shot('04-viewbar', { clip: '.viewbar' });
    await s.view('Saved views').click(); await s.wait();
    await s.page.getByRole('menuitem', { name: /From the square/ }).click(); await s.wait(); await s.view('Saved views').click(); await s.wait();
    await s.shot('04-saved-views', { clip: [s.view('Saved views'), '.menu-list'], pad: 10, marks: [[s.page.locator('.menu-list .star').first(), 1], [s.page.locator('.menu-list .menu-row').nth(3).getByRole('button', { name: /Update/ }), 2, 'b'], [s.page.locator('.menu-list .menu-row').nth(3).getByRole('button', { name: /Rename/ }), 3, 'b'], [s.page.getByLabel('New view name'), 4], [s.page.locator('.menu-list .menu-row').nth(3).getByRole('button', { name: /as PNG/ }), 5, 'b']] });
    await s.page.keyboard.press('Escape'); await s.page.mouse.click(900, 700);
    s = await town();
    const panels = async () => { for (const n of ['Left panel handle', 'Right panel handle']) await s.page.getByRole('button', { name: n, exact: true }).click(); await s.wait(); };
    await panels(); await s.shot('04-panels', { marks: [[s.page.locator('.grab.at-left')], [s.page.locator('.grab.at-right')]] }); await panels();
    await s.page.locator('.cube-stage').hover({ position: { x: 4, y: 80 } }); await s.wait(300); await s.shot('04-cube', { clip: '.viewcube', pad: 10, mouse: null }); await s.shot('04-speed', { clip: ['.viewcube', '.move-speed'], pad: 10 });
    await goView(s, 'From the square'); await s.run(({ vp }) => { vp.invalidate(); }); await s.view('X-ray').click(); await s.wait(1200); await s.shot('04-wire', { clip: VIEW }); await s.view('X-ray').click();
    await goView(s, 'Projector positions'); await s.run(({ A }) => A.select([]));
    if (await s.view('Beams').getAttribute('aria-pressed') !== 'true') await s.view('Beams').click();
    await s.wait(1000); await s.shot('04-beams', { clip: VIEW });
    await s.run(({ vp }) => vp.setView('front')); await s.view('Ruler').click(); await s.wait(1000); { const b = await s.page.locator('.view-pad').boundingBox(); await s.page.mouse.move(b.x + b.width * .4, b.y + b.height * .45); } await s.wait(800); await s.shot('04-ruler', { clip: '.centre', mouse: null }); await s.view('Ruler').click();
    await s.run(({ vp, P }) => vp.setView({ lens: P().projectors[0].id })); await s.wait(1000); await s.shot('04-lens', { clip: VIEW });
    await s.run(({ vp }) => { vp.setView('persp'); vp.setLayout('four'); vp.frameAll(); }); await s.select('PJ 1'); await s.wait(1500);
    await s.shot('04-split', { clip: '.centre', marks: [[s.page.locator('.viewbar .menu').first()], [s.page.locator('.pane select').first()]] });
    await s.page.close(); s = await town({ width: 1194, height: 790, touch: true }); await s.shot('04-cube-tablet', { clip: '.viewcube', pad: 10 }); await s.run(({ vp, P }) => vp.setView({ seat: P().surfaces.find((x) => x.name === 'Man 1').id })); await s.wait(1500);
    await s.shot('04-seat-stick', { clip: VIEW, marks: [[s.page.locator('.seat-stick')]] });
  },
  '05': async () => {
    let s = await town();
    await s.run(({ A, P }) => { A.select(P().surfaces.filter((x) => x.kind === 'person').map((x) => x.id)); A.addNode('group'); }); await s.wait();
    await s.run(({ A, P }) => { A.setLocked(true, [P().surfaces[0].id]); A.select([P().projectors[0].id]); }); await s.wait();
    const o = '.outliner'; await s.page.getByRole('button', { name: 'Filter by type or folder' }).click();
    await s.shot('05-scene-list', { clip: { x: 0, y: 78, width: 268, height: 400 }, marks: [[s.page.getByLabel('Filter the scene list'), 1, 'r'], [s.page.getByLabel('Show only this type'), 2, 'b'], [s.row('Group 1').locator('.twisty'), 3], [s.row('PJ 1').locator('.layer-dot'), 4, 'b'], [s.row('PJ 1').locator('button').last(), 5, 'r'], [s.row('Facade').getByRole('button', { name: /nlock/ }), 6, 't'], [s.page.locator('[data-help="scene.foldAll"]'), 7, 'r']] });
    s = await flat(); await s.cam([4, -17, 6], [-1, -5, 1.6]); await s.page.locator('.left-foot select').selectOption('projector'); await s.wait();
    await s.shot('05-dropdown', { clip: ['aside.left', '.centre'], marks: [[s.page.locator('.left-foot select')]] });
    s = await flat(); await s.cam([4, -17, 6], [-2, -7, 1.6]);
    const [x, y] = await s.at(await s.run(({ P }) => { const [a, b, c] = P().projectors[0].position; return [a, -c, b]; }));
    await s.page.mouse.click(x, y, { button: 'right' }); await s.wait();
    await s.shot('05-ring', { clip: { x: x - 230, y: y - 190, width: 620, height: 380 }, mouse: null });
    await s.page.locator('.action-ring .with-solo ~ button').first().click(); await s.wait(1200);
    await s.page.keyboard.press('Escape'); await s.shot('05-solo', { clip: VIEW });
    await s.page.close(); s = await flat({ width: 1194, height: 790, touch: true });
    await s.run(({ A, commit, P }) => { A.addSurface('truss-line'); commit((d) => { const t = d.surfaces.at(-1); d.projectors.forEach((p, i) => { p.position = [t.position[0] - 2 + i * 4, t.position[1] - 0.6, t.position[2]]; }); }); A.select([P().surfaces.at(-1).id]); }); await s.cam([5, -14, 6], [0, -2, 3]);
    await s.page.getByRole('button', { name: 'Select several' }).click(); await s.run(({ A, P }) => A.select([P().surfaces.at(-1).id, ...P().projectors.map((p) => p.id)])); await s.wait(5000);
    await s.shot('05-several', { marks: [[s.page.getByRole('button', { name: 'Select several' })]] });
    await s.page.getByRole('button', { name: 'Select several' }).click(); await s.run(({ A }) => A.select([])); await s.page.getByRole('radio', { name: 'Select only' }).click(); await s.wait(5000); // the tip is gone by then
    const cdp = await s.page.context().newCDPSession(s.page), pad = await s.page.locator('.view-pad').boundingBox(), stroke = async (type, fx, fy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fx == null ? [] : [{ x: pad.x + pad.width * fx, y: pad.y + pad.height * fy }] });
    await stroke('touchStart', 0.72, 0.66); await stroke('touchMove', 0.6, 0.5); await stroke('touchMove', 0.34, 0.24); await s.wait(600);
    await s.shot('05-marquee', { marks: [[s.page.getByRole('radio', { name: 'Select only' })]], mouse: null }); await stroke('touchEnd');
    await (await import('./chapters-2.mjs')).hoverShot();
  },
  '06': async () => {
    let s = await flat(bars);
    await s.shot('06-toolbar', { clip: '.toolbar', marks: [] });
    s = await flat(); const p = () => s.run(({ P }) => { const [a, b, c] = P().surfaces[0].position; return [a, -c, b]; });
    await s.select('Screen wall'); await s.shot('06-move', { clip: VIEW });
    await s.page.keyboard.press('r'); await s.wait(); await s.shot('06-rotate', { clip: VIEW });
    { const t = await s.handle('Y', await p(), [1, 0, 0]); await s.page.mouse.down(); await s.page.mouse.move(t[0] + 40, t[1], { steps: 8 }); await s.wait(); await s.shot('06-turning', { clip: VIEW, mouse: null }); await s.page.mouse.up(); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('Control+z'); }
    await s.page.keyboard.press('e'); await s.wait();
    let h = await s.handle('X', await p(), [1, 0, 0]); await s.page.mouse.down(); await s.page.mouse.move(h[0] + 8, h[1] + 1, { steps: 4 }); await s.wait();
    await s.shot('06-scale', { clip: VIEW, mouse: null }); await s.page.mouse.up(); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('Control+z');
    await s.page.keyboard.press('m'); await s.wait();
    h = await s.handle('X', await p(), [1, 0, 0]); await s.page.mouse.down(); await s.page.mouse.move(h[0] + 60, h[1] + 10, { steps: 8 }); await s.page.mouse.up(); await s.page.keyboard.type('1500'); await s.page.mouse.move(800, 200); await s.wait();
    await s.shot('06-type', { clip: VIEW, mouse: null }); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('Control+z');
    await s.select('Screen wall'); await s.sections('Position', 'Duplicate'); await s.shot('06-fields', { clip: [s.section('Position'), s.section('Duplicate')], pad: 6 });
    await s.section('Position').locator('input[type=number]').first().click(); await s.wait(); await s.shot('06-arrows', { clip: ['.stepper', s.section('Position')], pad: 6, mouse: null });
    { const b = await s.section('Position').locator('input[type=number]').first().boundingBox(); await s.page.mouse.move(b.x + 12, b.y + 8); await s.page.mouse.down(); await s.page.mouse.move(b.x + 72, b.y + 8, { steps: 5 }); await s.wait(); await s.shot('06-drag-number', { mouse: null }); await s.page.mouse.up(); }
    await s.run(({ A, P }) => { A.select([P().projectors[0].id]); A.addNode('group'); A.select([P().projectors[0].id]); A.duplicateSelection(); }); await s.wait(); await s.shot('06-ask', { clip: DIALOG });
    await s.page.close(); s = await town({ width: 1194, height: 790, touch: true }); await s.select('PJ 1'); await s.run(({ app }) => app.actions.frameSelection()); await s.page.keyboard.press('r'); await s.wait();
    await s.shot('06-rotate-ipad', { clip: '.centre' });
  },
  '07': async () => {
    let s = await flat(); await s.cam([4, -12, 4], [0, 0, 2]);
    const wall = [[-5, 0, 0], [5, 0, 0], [5, 0, 4]];
    const click = async (p) => { const [x, y] = await s.at(p); await s.page.mouse.move(x, y, { steps: 4 }); await s.wait(250); await s.page.mouse.click(x, y); await s.wait(250); };
    await s.page.keyboard.press('t'); await s.wait(500); await click(wall[1]); await click(wall[2]); await click(wall[0]); await click(wall[1]);
    const [x, y] = await s.at([-4.95, 0, 3.95]); await s.page.mouse.move(x, y, { steps: 5 }); await s.wait();
    await s.shot('07-measure', { clip: '.centre', mouse: null });
    await s.page.keyboard.press('Escape'); await s.page.keyboard.press('v');
    await s.page.keyboard.press('Alt+d'); await s.wait(); await s.shot('07-hidden', { clip: '.centre', mouse: null }); await s.page.keyboard.press('Alt+d');
    await s.run(({ A, P }) => A.select([P().measurements.at(-1).id])); await s.wait(); await s.sections('Measurement', 'Start', 'End'); await s.shot('07-measure-fields', { clip: [s.section('Measurement'), s.section('End')], pad: 6 });
    s = await flat(undefined, { place: false }); await s.cam([4, -12, 4], [0, 0, 2]);
    await s.run(({ commit }) => commit((d) => { d.surfaces.push({ ...JSON.parse(JSON.stringify(d.surfaces[0])), id: 'box', name: 'Box', kind: 'box', params: { width: 2, height: 2, depth: 2 }, position: [1, 0, 3], rotation: [0, 0, 0] }); }));
    await s.page.keyboard.press('t'); await s.wait(500); await s.page.getByRole('radiogroup', { name: 'Second point direction' }).getByRole('radio', { name: 'Z', exact: true }).click(); await s.wait();
    await click([-5, 0, 0]); const c = await s.at([0, -4, 2]); await s.page.mouse.move(c[0], c[1], { steps: 5 }); await s.wait();
    await s.shot('07-level', { clip: '.centre', mouse: null });
    s = await flat(undefined, { place: false }); await s.cam([4, -12, 4], [0, 0, 2]);
    await s.page.keyboard.press('Shift+T'); await s.wait(500); await click([-4.98, 0, 1.5]);
    const q = await s.at([-3, 0, 2.2]); await s.page.mouse.move(q[0], q[1], { steps: 5 }); await s.wait(300); await s.page.keyboard.type('2500'); await s.wait();
    await s.shot('07-tape', { clip: VIEW, mouse: null }); await s.page.keyboard.press('Enter'); await s.wait();
    await click([5, 0, 0]); await click([7, -1.5, 0]); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('v'); await s.wait();
    await s.shot('07-guides', { clip: ['aside.left', VIEW] });
    // on an iPad, with real touches
    await s.page.close(); s = await town({ width: 1376, height: 1032, touch: true, init: `localStorage.setItem('pjx:defaults', '{"padStyle":"modern"}')` }); await s.run(({ A }) => A.select([])); await s.pan(-3.2, -0.4);
    await s.page.locator('.mtools').getByRole('button', { name: 'Left panel', exact: true }).tap();
    const cdp = await s.page.context().newCDPSession(s.page), touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
    const slide = async (from, to) => { await touch('Start', from); for (let i = 1; i <= 8; i++) await touch('Move', from.map((v, k) => v + ((to[k] - v) * i) / 8)); };
    const pick = async (n) => { await s.page.locator('.toolbar').getByRole('radio', { name: n, exact: true }).tap(); await s.wait(400); await s.page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove())); };
    await pick('Measure'); await slide(await s.at([-5.2, 0, 3.4]), await s.at([5.2, 0, 3.4])); await s.shot('07-ipad-measure', { mouse: null }); await touch('End');
    await pick('Tape'); await slide(await s.at([-3.4, 0, 0.02]), await s.at([-3.4, 0, 2.2])); await touch('End'); await s.wait(300);
    for (const k of '2500') await s.page.locator('.number-pad').getByRole('button', { name: k, exact: true }).tap();
    await s.shot('07-ipad-guide', { mouse: null });
    const auto = async (item, keep = []) => { await s.page.locator('.toolbar').getByRole('button', { name: 'Automatic dimension' }).click(); await s.page.getByRole('menuitem', { name: item, exact: true }).click(); await s.run(({ A }, ids) => A.select(ids), keep); await s.wait(3500); };
    const row = async () => { s = await flat(); await s.run(({ commit }) => commit((d) => { const w = d.surfaces[0], x = d.projectors[0]; w.params = { width: 10, height: 4 }; w.position = [0, 1.2, 0];
      d.projectors = [-3.2, 0, 3.2].map((at, i) => ({ ...JSON.parse(JSON.stringify(x)), id: `row${i}`, name: `PJ ${i + 1}`, position: [at, 3.2, 7], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, parentId: undefined })); })); };
    await row(); await s.cam([9, -15, 7], [0, -3, 2]); await auto('Relative dimension'); await s.shot('07-auto-relative', { clip: ['aside.left', VIEW], mouse: null });
    await row(); await s.cam([9, -15, 8], [0, -4, 1.5]); await auto('From origin'); await s.shot('07-auto-origin', { clip: ['aside.left', VIEW], mouse: null });
    await row(); await s.cam([9, -15, 7], [0, -3, 2]); await s.run(({ A }) => A.select(['row1'])); await auto('Relative, only selected', ['row1']); await s.shot('07-auto-selected', { clip: ['aside.left', VIEW], mouse: null });
    s = await flat(undefined, { place: false }); await s.run(({ A, commit }) => { commit((d) => { d.surfaces = []; d.projectors = []; }); A.addSurface('curved'); commit((d) => { const c = d.surfaces[0]; c.name = 'Curved screen'; c.params = { radius: 6, angleDeg: 120, height: 3 }; c.position = [0, 0.6, 0]; c.rotation = [0, 0, 0]; }); });
    await s.cam([2, -9, 10], [0, 2, 1.5]); await auto('Relative dimension'); await s.shot('07-auto-curved', { clip: VIEW, mouse: null });
    // Arc length on the same screen, then the angle between two walls; from the top, so the foot of both is in sight
    const go = async (...p) => { const [x, y] = await s.at(p); await s.page.mouse.move(x, y, { steps: 4 }); await s.wait(250); }, press = async (...p) => { await go(...p); await s.page.mouse.down(); await s.page.mouse.up(); await s.wait(200); };
    const tool = async (n) => { await s.run(({ A }) => A.select([])); await s.page.locator('.toolbar').getByRole('radio', { name: n, exact: true }).click(); await s.wait(400); };
    await s.run(({ commit }) => commit((d) => { d.measurements = []; d.nodes = []; d.surfaces[0].position = [0, 0, 0]; d.surfaces[0].params = { radius: 5, angleDeg: 120, height: 3 }; })); await s.cam([-1, -6.5, 7], [0, 3.7, 0.8]);
    await tool('Arc length'); await press(-4.3301, 2.5, 0); await press(4.3301, 2.5, 0); await press(0, 5, 0); await s.page.keyboard.press('Escape'); await s.page.mouse.move(5, 5); await s.wait(300); await s.shot('07-arc', { clip: VIEW, mouse: null });
    await s.run(({ commit }) => commit((d) => { d.measurements = []; d.nodes = []; const w = d.surfaces[0]; Object.assign(w, { name: 'Wall left', kind: 'wall', params: { width: 6, height: 3 } });
      d.surfaces.push({ ...JSON.parse(JSON.stringify(w)), id: 'w2', name: 'Wall right', params: { width: 4, height: 3 }, position: [4, 0, Math.sqrt(3)], rotation: [0, -Math.PI / 3, 0] }); })); await s.cam([-0.4, -7.6, 5.2], [2, -0.9, 0.55]);
    await tool('Angle'); await press(3, 0, 0); await press(-3, 0, 0); await go(4.6, -1.6 * Math.sqrt(3) + 0, 0); await go(4.6, -1.6 * Math.sqrt(3), 0); await s.shot('07-angle', { clip: '.centre', mouse: null });
    await press(4.6, -1.6 * Math.sqrt(3), 0); await s.page.keyboard.press('Escape'); await s.page.keyboard.press('Escape'); await s.page.mouse.move(5, 5); await s.wait(300); await s.shot('07-angle-done', { clip: ['aside.left', VIEW], mouse: null });
  },
};
