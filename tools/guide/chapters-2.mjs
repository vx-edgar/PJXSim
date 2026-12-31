// Pictures of chapters 08 on. See shots.mjs.
import { blank, flat, empty, town, zones, plainTown, goView, bars, eventDome, longLens, sideBySide, sideOn, VIEW, DIALOG } from './scenes.mjs';
import { here, IMG } from './lib.mjs';
import { readFileSync } from 'node:fs';

const LEFT = 'aside.left', RIGHT = 'aside.right';
// Place things by name: position (Z up), turn in degrees about Z, sizes, plus any other fields.
const place = (s, list) => s.run(({ commit }, list) => commit((d) => { for (const [name, pos, more = {}, turn] of list) {
  const x = [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors].find((y) => y.name === name); if (!x) { console.error('no ' + name); continue; }
  if (pos) x.position = [pos[0], pos[2], -pos[1]]; if (turn !== undefined) { if ('pan' in x) x.pan = turn * Math.PI / 180; else x.rotation = [0, turn * Math.PI / 180, 0]; } if (more.params) Object.assign(x.params, more.params); { const { params: _, ...rest } = more; Object.assign(x, rest); } } }), list);
const names = (s) => s.run(({ P }) => { const p = P(); return Object.fromEntries(['surfaces', 'projectors', 'nodes', 'effectors', 'seats', 'cameras', 'instances'].map((k) => [k, p[k].map((x) => x.name)])); });
const rename = (s, from, to) => s.run(({ commit }, [a, b]) => commit((d) => { const x = [...d.surfaces, ...d.nodes, ...d.projectors, ...d.effectors].find((y) => y.name === a); if (x) x.name = b; }), [from, to]);
const setPattern = (s, name, pattern, o) => s.run(({ commit }, [n, p, o]) => commit((d) => { const x = d.projectors.find((y) => y.name === n); x.pattern = p; x.patternOptions = o; }), [name, pattern, o]);

// A small gallery drawn as a floor plan, 16 × 10 m.
const PLAN = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" font-family="sans-serif" font-size="34" fill="none" stroke="#1b1f24">
<rect width="1600" height="1000" fill="#fff" stroke="none"/><path stroke-width="22" d="M40 40H1560V960H1180M1000 960H40V40M940 40V330M940 520V960M940 600H1130M1290 600H1560"/>
<path stroke-width="4" d="M1000 960V780A180 180 0 0 1 1180 960M940 330H1130A190 190 0 0 1 940 520M1130 600V760A160 160 0 0 0 1290 600"/>
<path stroke-width="4" d="M1330 700h180v200h-180zM1330 767h180M1330 834h180M1240 130h230v130h-230zM1270 290h50v50h-50zM1390 290h50v50h-50z"/>
<path stroke-width="3" d="M40 905H940M60 890l-20 15 20 15M920 890l20 15-20 15"/>
<g fill="#1b1f24" stroke="none"><text x="390" y="500">GALLERY</text><text x="1180" y="430">OFFICE</text><text x="1345" y="660">STORE</text><text x="1010" y="720">LOBBY</text><text x="440" y="890">9.00 m</text></g></svg>`;

// Drags the bottom right corner of the crop frame in.
const cropPlan = async (s) => { const g = await s.page.locator('[data-grip=se]').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2; await s.page.mouse.move(x, y); await s.page.mouse.down(); await s.page.mouse.move(x - 250, y - 40, { steps: 5 }); await s.page.mouse.up(); await s.wait(300); };

// a facade in four depths with a different projector, lens and distance for each part (chapter 25)
const stepped = ({ commit }) => {
  const { app, findModel } = window.__pjx, wall = app.store.project.value.surfaces[0], pj = app.store.project.value.projectors[0], copy = (x) => JSON.parse(JSON.stringify(x));
  const box = (id, name, x, z, width, height, depth) => ({ ...copy(wall), id, name, kind: 'box', assetId: undefined, part: undefined, position: [x, 0, z], rotation: [0, 0, 0], scale: undefined, params: { width, height, depth } });
  commit((d) => {
    d.name = 'Stepped facade'; d.settings.blend = true; d.settings.ambient = 2; d.nodes = []; d.views = []; d.effectors = [];
    d.surfaces = [box('a', 'Main building', 0, -3, 14, 12, 6), box('b', 'Left wing', -12, 0, 8, 9, 12), box('c', 'Right wing', 12, 1.5, 8, 9, 15), box('t', 'Tower', 0, 1, 4, 16, 3)];
    d.projectors = [['panasonic-pt-rq35k2', 'ET-D3LEW10', [-12, 2, 30], 40, 1.7], ['panasonic-pt-rq25k', '', [-4, 2, 30], 40, 2], ['panasonic-pt-rq35k2', 'ET-D3LES20', [4, 2, 42], 35, 2.3], ['panasonic-pt-rz990', '', [12, 2, 24], 0, 1.75, 0.12]].map(([id, lens, position, shiftV, throwRatio, tilt = 0], i) => {
      const m = findModel(id), l = m.lenses.find((x) => x.name === lens) ?? m.lenses[0], { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax } = l;
      return { ...copy(pj), id: `p${i}`, name: `PJ ${i + 1}`, color: ['#ff6b4a', '#3fb6ff', '#7ee06a', '#ffcc33'][i], position, pan: 0, tilt, roll: 0, shiftH: 0, shiftV, throwRatio, brand: m.brand, model: m.model, lensName: l.name, lumens: m.lumens, resX: m.resX, resY: m.resY,
        limits: { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax }, ref: { modelId: m.id, lensId: l.id }, parentId: undefined, pattern: undefined, stack: undefined, hardware: { body: m.body, ...(l.shape && { lens: l.shape }), ...(l.fit && { fit: l.fit }) } };
    });
  });
};

const lay = async (s, n) => { await s.page.getByRole('button', { name: 'Report layout' }).click(); await s.page.getByRole('menuitemradio', { name: n }).click(); await s.wait(); }, row = async (s, n) => { const b = s.page.locator('.report-panel').getByRole('button', { name: n, exact: true }); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await s.wait(); }, pick = (s, n) => s.page.getByRole('button', { name: `Select ${n}`, exact: true }).click(),
  settled = async (s) => { await s.page.mouse.move(5, 5); await s.page.waitForFunction(() => document.querySelectorAll('.strip-page .page-pic-in iframe').length === document.querySelectorAll('.strip-page').length, undefined, { timeout: 180000 }); await s.wait(1500); }; // the report's layout, a row of its panel, a page, and all page pictures there
// The same picture on a white wall, clear, frosted and stickered glass, with people behind.
async function glassShot() {
  const s = await flat({ width: 1900, height: 860 });
  await s.run(({ commit }) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 900;
    const l = g.createLinearGradient(0, 0, 900, 900); ['#ff2d6f', '#ffb400', '#12b5ff'].forEach((x, i) => l.addColorStop(i / 2, x)); g.fillStyle = l; g.fillRect(0, 0, 900, 900);
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(450, 450, 400 - i * 70, 0, 7); g.fillStyle = i % 2 ? 'rgba(255,255,255,.85)' : 'rgba(40,0,90,.75)'; g.fill(); }
    commit((d) => {
      const w = JSON.parse(JSON.stringify(d.surfaces[0])), wall = (id, name, x, z, params, more) => ({ ...w, id, name, position: [x, 0, z], params, ...more });
      d.assets.pic = { format: 'image/png', fileName: 'p.png', data: c.toDataURL().split(',')[1] };
      d.surfaces = [['White wall', 1], ['Clear glass', 0.05, 0.87], ['Frosted glass', 0.08, 0.09], ['Perforated sticker', 0.43, 0.44]].map(([n, gain, through], i) => wall(`g${i}`, n, (i - 1.5) * 3.2, 0, { width: 3, height: 3 }, { gain, image: 'pic', ...(through && { through, fabric: n }) }));
      d.surfaces.push(wall('bk', 'Back wall', 0, -4, { width: 16, height: 4 }, { gain: 0.8 }), wall('fl', 'Floor', 0, 0, { width: 16, depth: 9 }, { kind: 'floor', gain: 0.35 }));
      ['man', 'woman', 'child'].forEach((p, i) => d.surfaces.push(wall(p, p, i * 3.2 - 1.6, -1.6, {}, { kind: 'person', person: `${p}-standing` })));
      const p = d.projectors[0]; d.projectors = [p]; delete p.aimLock; Object.assign(p, { position: [0, 1.5, 11], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 0.8, resX: 3840, resY: 1200, pattern: 'surface', lumens: 20000 }); d.settings.ambient = 30;
    });
  });
  await s.select('Perforated sticker'); await s.sections('Surface'); await s.cam([-0.8, -10.6, 2.6], [0, 0, 1.3]); await s.page.keyboard.press('q'); await s.wait(1200); const i = s.insp();
  await s.shot('08-glass', { clip: ['.centre', RIGHT], marks: [[i.getByRole('radio', { name: 'Glass', exact: true }), 1, 't'], [i.getByRole('radiogroup', { name: 'Glass', exact: true }), 2], [i.getByLabel('Transparency (%)'), 3]] });
  await s.run(({ commit }) => commit((d) => { // two panes of frosted glass: people behind the left one, a rear projection on the right one
    const of = (id) => d.surfaces.find((x) => x.id === id), g = of('g2'), at = (x, z) => [x, 0, z]; Object.assign(of('bk'), { gain: 0.6, position: at(0, -5) });
    d.surfaces = [{ ...g, id: 'l', position: at(-2.6, 0), params: { ...g.params, width: 5 }, image: undefined }, { ...g, id: 'r', position: at(2.8, 0), params: { ...g.params, width: 5 }, gain: 0.75, rear: true }, of('bk'), of('fl'), ...[['man', -4.3, -0.3], ['woman', -2.9, -1.2], ['child', -1.4, -2.6]].map(([k, x, z]) => ({ ...of(k), position: at(x, z) }))];
    Object.assign(d.projectors[0], { position: [2.8, 1.5, -4.6], pan: Math.PI, throwRatio: 1, resX: 1920, lumens: 9000 });
  }));
  await s.select(); await s.cam([1.6, -8.4, 1.7], [0.1, 0, 1.4]); await s.page.keyboard.press('q'); await s.wait(1500); await s.shot('08-frosted', { clip: '.centre' });
}
// The same picture on glossy metal and on matt aluminium, with people in front and a lit wall beside them.
async function metalShot() {
  const s = await flat({ width: 1900, height: 860 });
  await s.run(({ commit }) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1200; c.height = 600;
    const l = g.createLinearGradient(0, 0, 1200, 600); ['#ff2d6f', '#ffb400', '#12b5ff'].forEach((x, i) => l.addColorStop(i / 2, x)); g.fillStyle = l; g.fillRect(0, 0, 1200, 600);
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(600, 300, 280 - i * 48, 0, 7); g.fillStyle = i % 2 ? 'rgba(255,255,255,.85)' : 'rgba(40,0,90,.75)'; g.fill(); }
    commit((d) => {
      const w = JSON.parse(JSON.stringify(d.surfaces[0])), at = (id, name, position, params, more) => ({ ...w, id, name, position, params, rotation: [0, 0, 0], gain: 0.8, ...more }), p = d.projectors[0]; delete p.aimLock;
      d.assets.pic = { format: 'image/png', fileName: 'p.png', data: c.toDataURL().split(',')[1] };
      d.surfaces = [at('g', 'Glossy metal', [-3.1, 0, 0], { width: 6, height: 3.6 }, { gain: 0.15, fabric: 'Glossy metal', image: 'pic' }), at('a', 'Matt aluminium', [3.1, 0, 0], { width: 6, height: 3.6 }, { gain: 0.7, fabric: 'Matt aluminium', image: 'pic' }),
        at('s', 'Lit wall', [6.6, 0, 2.2], { width: 0.3, height: 3, depth: 4 }, { kind: 'box', image: 'pic' }), at('f', 'Floor', [0, 0, 3], { width: 16, depth: 12 }, { kind: 'floor', gain: 0.35 }),
        ...[['man', -5.2, 0.9], ['child', -1.1, 0.5], ['woman', 4.9, 0.9]].map(([k, x, z]) => at(k, k, [x, 0, z], {}, { kind: 'person', person: `${k}-standing` }))];
      const one = (id, position, more) => ({ ...JSON.parse(JSON.stringify(p)), id, name: id, position, pan: 0, tilt: -0.22, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.9, resX: 3840, resY: 1600, pattern: 'surface', lumens: 14000, ...more });
      d.projectors = [one('P1', [-3.1, 3.6, 7.5]), one('P2', [3.1, 3.6, 7.5]), one('P3', [-2, 3.2, 2.2], { pan: -Math.PI / 2, tilt: -0.2, throwRatio: 2, lumens: 9000 })]; d.settings.ambient = 8;
    });
  });
  await s.select(); await s.cam([-1.4, -9.2, 1.7], [0.2, 0, 1.5]); await s.page.keyboard.press('q'); await s.wait(1500); await s.shot('08-metal', { clip: '.centre' });
}
// A shop front whose windows are parts of the model.
async function shopFront(s) {
  const out = []; let at = 1;
  const box = (name, x, y, z, w, h, d) => { out.push(`o ${name}`); for (const [a, b, c] of [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]) out.push(`v ${x + a * w} ${y + b * h} ${z + c * d}`); for (const f of [[1, 2, 3, 4], [6, 5, 8, 7], [2, 6, 7, 3], [5, 1, 4, 8], [4, 3, 7, 8], [5, 6, 2, 1]]) out.push(`f ${f.map((k) => k + at - 1).join(' ')}`); at += 8; };
  box('Plinth', -5, 0, 0, 10, 0.4, 0.4); box('Cornice', -5, 6.6, 0, 10, 0.4, 0.6); box('Band', -5, 3.4, 0, 10, 0.4, 0.4); box('Back wall', -5, 0, -4, 10, 7, 0.2); box('Counter', -2.5, 0.4, -3, 5, 1.1, 0.8);
  for (let i = 0; i < 5; i++) box(`Pier ${i + 1}`, -5 + i * 2.4, 0.4, 0, 0.4, 6.2, 0.4);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) box(`Window ${j * 4 + i + 1}`, -4.6 + i * 2.4, j ? 3.8 : 0.4, 0.15, 2, j ? 2.8 : 3, 0.03);
  await s.run(({ commit, A }, t) => { commit((d) => { d.surfaces = []; }); return A.importFiles([new File([t], 'shop-front.obj')]); }, out.join('\n')); await s.wait(1200);
  await s.page.getByRole('button', { name: 'Confirm size' }).click();
}
// Chapter 05: the part under the mouse inside an open model.
export async function hoverShot(name = '05-hover', state = 'clicked') {
  const s = await flat({ width: 1900, height: 860 }, { place: false }); await shopFront(s); await s.cam([4, -13, 5], [0, 0, 3.2]);
  await s.run(({ A, P, commit }, state) => { A.select([]); if (state !== 'whole' && state !== 'locked') A.openComponent(P().nodes[0].id); if (state === 'locked') commit((d) => { d.nodes[0].locked = true; }); }, state);
  await s.page.keyboard.press('v'); await s.wait(1500);
  const q = await s.page.evaluate(() => { const { app } = window.__pjx, v = app.vp.scene.position.clone().set(1.2, 1.9, 0.2).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; });
  await s.page.mouse.move(q.x, q.y); await s.wait(800); if (state === 'clicked') { await s.page.mouse.click(q.x, q.y); await s.wait(400); const r = await s.page.evaluate(() => { const { app } = window.__pjx, v = app.vp.scene.position.clone().set(-1.2, 1.9, 0.2).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }); await s.page.mouse.move(r.x, r.y); await s.wait(600); } await s.shot(name, { clip: '.centre', mouse: null }); await s.page.close();
}
async function partsShot(inside) {
  const s = await flat({ width: 1900, height: 860 }, { place: false }); await shopFront(s);
  if (!inside) await s.page.getByLabel('What clicks select').selectOption('part'); await s.cam([4, -13, 5], [0, 0, 3.2]); await s.wait(2000);
  const click = async (x, y) => { await s.wait(300); const q = await s.page.evaluate(([x, y]) => { const { app } = window.__pjx, v = app.vp.scene.position.clone().set(x, y, 1.88).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, [x, y]); await s.page.mouse.click(q.x, q.y); await s.wait(300); };
  if (inside) { await s.run(({ A, P }) => A.openComponent(P().nodes[0].id)); await click(1.2, 1.9); await s.sections('Surface'); await s.wait(800); await s.shot('21-inside', { clip: ['.centre', RIGHT], marks: [['.comp-banner']] }); return; }
  await click(-3.6, 1.9); await s.page.keyboard.down('Shift'); for (const x of [-1.2, 1.2, 3.6]) await click(x, 1.9); await s.page.keyboard.up('Shift');
  await s.sections('Surface');
  await s.insp().getByRole('radio', { name: 'Glass', exact: true }).click(); await s.wait(800);
  await s.shot('09-parts', { clip: ['.left-foot', '.centre', RIGHT], marks: [[s.page.locator('.left-foot select'), 1, 't'], [s.insp().getByRole('radio', { name: 'Glass', exact: true }), 2, 't']] });
}

// The Projection on glass / metal page of both reports.
async function materialPages(s, what) {
  await s.wait(1500); await (await s.file('Report')).click(); await s.wait();
  for (const [l, f, sel] of [[/Technical/, 'tech', '.sheet'], [/Presentation/, 'pres', '.pg']]) {
    await lay(s, l); const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: `Preview Projection on ${what}` }).click()]); await t.locator(sel).first().waitFor({ timeout: 120000 }); await t.setViewportSize({ width: 1280, height: 900 });
    await t.addStyleTag({ content: '.print { display: none !important }' }); await t.waitForTimeout(800); await t.locator(sel).first().screenshot({ path: `${IMG}/25-${f}-${what}.jpg`, type: 'jpeg', quality: 80 }); await t.close();
  }
  await s.page.close();
}

export default {
  '08': async () => {
    let s = await empty();
    await s.page.getByRole('tab', { name: 'Add' }).click(); await s.page.getByRole('button', { name: 'Surface', exact: true }).click(); await s.wait(); await s.shot('08-menu', { clip: LEFT });
    for (const k of ['wall', 'floor', 'box', 'column', 'curved', 'dome', 'sphere']) await s.run(({ A }, k) => A.addSurface(k), k);
    const n = (await names(s)).surfaces;
    await place(s, [[n[0], [-12, 0, 0], { params: { width: 4, height: 3 } }], [n[1], [-7, 0, 0], { params: { width: 4, depth: 4 } }], [n[2], [-2.5, 0, 0], { params: { width: 2.5, height: 2.5, depth: 2.5 } }], [n[3], [1, 0, 0], { params: { radius: 0.5, height: 3.5 } }], [n[4], [5, 1, 0], { params: { radius: 2.5, height: 2.5 } }], [n[5], [11, 0, 0], { params: { radius: 2.4 } }], [n[6], [16.5, 0, 0], { params: { radius: 1.6 } }]]);
    await s.run(({ commit }) => commit((d) => { d.surfaces.forEach((x) => { delete x.parentId; }); }));
    await s.select(); await s.cam([2, -23, 9], [2, 0, 0.5]); await s.shot('08-shapes', { clip: VIEW });
    await s.lib('Ready-made sets'); await s.shot('08-library', { clip: LEFT });
    s = await empty(); await s.run(({ A }) => { A.addSurface('floor', { name: 'Floor plan', params: { width: 16, depth: 10 } }); A.addProjector(); A.addProjector(); });
    await s.run(({ commit }, data) => commit((d) => { d.assets.plan = { format: 'image/svg+xml', fileName: 'gallery-plan.svg', data }; d.surfaces[0].plan = 'plan'; }), Buffer.from(PLAN).toString('base64'));
    { const at = await names(s); await place(s, [[at.projectors[0], [-4.6, 0.4, 5]], [at.projectors[1], [-1.6, 0.4, 5]]]); }
    await s.run(({ commit }) => commit((d) => { d.projectors.forEach((x) => { x.tilt = -Math.PI / 2; x.throwRatio = 1.2; }); }));
    await s.run(({ A, P }) => A.select([P().surfaces[0].id])); await s.sections('Surface', 'Floor plan', 'Geometry'); await s.cam([1.5, -13, 12], [0.5, 0, 0]); await s.wait(900);
    await s.shot('08-plan', { clip: ['.centre', RIGHT], marks: [[s.insp().getByRole('button', { name: 'Edit picture…' }), 1], [s.insp().getByLabel('Show picture'), 2], [s.insp().getByLabel('Width'), 3, 't']] });
    await s.page.getByRole('button', { name: 'Edit picture…' }).click(); await s.wait(500); await cropPlan(s); await s.shot('08-picture', { clip: '.dialog.picture' }); await s.page.keyboard.press('Escape');
    { // the same drawing as a PDF: three A3 pages at 1 : 50
      const maker = await s.page.context().newPage(), sheet = (n, turn = '') => `<div style="position:relative;width:420mm;height:296mm;break-after:page"><div style="position:absolute;left:30mm;top:30mm;width:320mm;${turn}">${PLAN.replace('width="1600" height="1000"', 'viewBox="0 0 1600 1000" width="100%"')}</div><b style="position:absolute;right:12mm;bottom:12mm;font:7mm sans-serif">${n} · A3 · 1 : 50</b></div>`;
      await maker.setContent(`<body style="margin:0">${sheet('Ground floor')}${sheet('First floor', 'transform:scaleX(-1)')}${sheet('Second floor', 'transform:scaleY(-1)')}`);
      const buffer = await maker.pdf({ width: '420mm', height: '297mm', printBackground: true }); await maker.close();
      await s.page.getByRole('button', { name: 'Edit picture…' }).click(); const chosen = s.page.waitForEvent('filechooser'); await s.page.getByRole('button', { name: 'Choose a file…' }).click();
      await (await chosen).setFiles({ name: 'gallery.pdf', mimeType: 'application/pdf', buffer }); await s.page.waitForFunction(() => document.querySelectorAll('.picture-pages canvas').length > 2); await s.wait(300);
      await s.shot('08-pdf-pages', { clip: '.dialog.picture' });
      await s.page.getByRole('button', { name: 'Page 1', exact: true }).click(); await s.page.getByLabel('Drawing scale').fill('50'); await s.wait(500);
      await s.shot('08-pdf', { clip: '.dialog.picture', marks: [[s.page.getByLabel('Drawing scale')]] }); await s.page.keyboard.press('Escape');
    }
    s = await flat({ width: 1600, height: 1000 }); await s.select('Screen wall'); await s.sections('Surface', 'Geometry', 'Content');
    await s.shot('08-inspector', { clip: [s.section('Surface'), s.section('Content')], pad: 8 });
    s = await blank(); await s.preset('Dome'); await s.run(({ A, P }) => A.select([P().surfaces[0].id])); await s.sections('Geometry');
    await s.insp().getByLabel('Slice').fill('180'); await s.page.keyboard.press('Enter'); await s.wait(1000); await s.shot('08-dome', { clip: ['.centre', RIGHT], marks: [[s.insp().getByLabel('Slice')]] });
    s = await empty(); await s.run(({ A }) => A.addPresetSurfaces('room')); await s.wait();
    await s.run(({ A, P }) => A.select([P().nodes[0].id])); await s.wait(); await s.page.getByLabel('Door', { exact: true }).check(); await s.wait(900);
    await s.run(({ vp }) => vp.frameAll()); await s.wait(); await s.run(({ A, P }) => A.select([P().nodes[0].id])); await s.wait();
    const i = s.insp();
    await s.shot('08-room', { clip: ['.centre', RIGHT], marks: [[i.getByLabel('Length'), 1, 't'], [i.getByLabel('Left wall'), 2], [i.getByLabel('Door', { exact: true }), 3], [i.getByLabel('Open by'), 4, 't']] });
    s = await empty(); await s.lib('Motorized screens');
    await s.page.locator('.library .screens summary').first().click(); await s.page.locator('.library .lens').nth(6).click(); await s.wait(900); await s.cam([2.5, -7, 2.4], [0, 0, 1.9]); await s.shot('08-screens', { clip: [LEFT, '.centre', RIGHT] });
    await s.run(({ A }) => A.addProjector()); const at = await names(s);
    await place(s, [[at.surfaces[0], [0, 0, 1], { rear: true }], [at.projectors[0], [0, 5, 2], { pattern: 'scan' }, 180]]);
    await s.select(at.surfaces[0]); await s.sections('Surface'); await s.cam([5.2, -5, 3.6], [0.4, 1.4, 1.6]); await s.shot('08-rear', { clip: ['.centre', RIGHT], marks: [[s.insp().getByRole('radio', { name: 'Rear' })]] });
    await s.insp().getByRole('radio', { name: 'Front' }).click(); await s.cam([3.6, 5, 2.6], [0.4, 0, 1.7]); await s.shot('08-gain', { clip: ['.centre', RIGHT], marks: [[s.insp().getByLabel('Fabric'), 1], [s.insp().getByLabel('Gain', { exact: true }), 2, 't']] });
    await s.run(({ A }) => A.addSurface('wall')); await s.insp().getByRole('radio', { name: 'Facades' }).click(); await s.insp().getByRole('slider', { name: 'Material' }).fill('1'); await s.shot('08-material', { clip: RIGHT, marks: [[s.insp().getByRole('radiogroup', { name: 'Material group' }), 1], [s.insp().getByRole('slider', { name: 'Material' }), 2]] });
    s = await flat({ width: 1600, height: 760 }); await s.run(({ commit }) => commit((d) => { // two blended projectors on a silver wall, from a seat on each side
      const w = d.surfaces[0], p = d.projectors[0]; delete p.aimLock; d.surfaces = [{ ...w, position: [0, 0, 0], rotation: [0, 0, 0], params: { ...w.params, width: 12, height: 4 }, gain: 2.4, fabric: 'Silver cinema screen' }];
      d.projectors = [-2.7, 2.7].map((x, i) => ({ ...structuredClone(p), id: `shine${i}`, name: `Projector ${i + 1}`, position: [x, 4.6, 9], pan: 0, tilt: -0.28, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.3 }));
      d.seats = [-5, 5].map((x, i) => ({ id: `shine-seat${i}`, name: i ? 'Right seat' : 'Left seat', position: [x, 0, 12], eyeHeight: 1.2 }));
      Object.assign(d.settings, { mode: 'brightness', brightnessUnit: 'nits', blend: true, ambient: 0 }); d.settings.ranges.brightness = [0, 1200 * Math.PI];
    })); await s.select(); await s.run(({ vp }) => { vp.setLayout('two'); vp.setPaneView(0, { seat: 'shine-seat0' }); vp.setPaneView(3, { seat: 'shine-seat1' }); }); await s.wait(1200); await s.shot('08-shine', { clip: '.centre' }); await metalShot();
    await glassShot();
  },
  '09': async () => {
    const s = await flat({ width: 1900, height: 860 }, { place: false });
    const obj = JSON.parse(readFileSync(here('town-hall.pjx'), 'utf8')).assets.a1; const text = Buffer.from(obj.data, 'base64').toString();
    await s.run(({ A }, t) => { A.importFiles([new File([t.replace(/^v ([-\d.e]+) ([-\d.e]+) ([-\d.e]+)/gm, (_, a, b, c) => `v ${a * 100} ${b * 100} ${c * 100}`)], 'town-hall.obj')]); }, text); await s.wait(1500);
    await s.run(({ commit }) => commit((d) => { d.surfaces = d.surfaces.filter((x) => x.kind === 'model'); }));
    const c = s.page.locator('.import-check'); await c.getByRole('radio', { name: 'cm', exact: true }).or(c.getByRole('button', { name: 'cm', exact: true })).first().click(); await s.cam([8, -26, 9], [4, 0, 3]); await s.wait(900);
    await s.shot('09-size-check', { clip: VIEW, marks: [[c.getByText('Import units').or(c.locator('.seg').first()).first(), 1], [c.locator('.seg').nth(1), 2], [c.getByRole('button', { name: 'Confirm size' }), 3]] });
    await c.getByRole('button', { name: 'Confirm size' }).click(); await s.run(({ A, P }) => A.select([P().surfaces.at(-1).id])); await s.wait(); await s.sections('Geometry'); await s.shot('09-fields', { clip: s.section('Geometry'), pad: 8 });
    await partsShot();
  },
  '10': async () => {
    let s = await town(); await s.select('Facade'); await s.sections('Content'); await s.shot('10-content', { clip: ['.centre', RIGHT], marks: [[s.section('Content')]] });
    s = await flat(); await s.run(({ commit }) => commit((d) => { d.surfaces[0].pattern = 'uv-colour'; d.projectors.forEach((p) => { p.pattern = 'surface'; }); d.settings.blend = true; }));
    await s.select(); await s.cam([2, -11, 3], [0, 0, 2]); await s.wait(1200); await s.shot('10-uv', { clip: VIEW });
    await s.select('Screen wall'); await s.sections('Content');
    const [f] = await Promise.all([s.page.waitForEvent('filechooser'), s.page.getByRole('button', { name: 'Choose a video…' }).click()]);
    await f.setFiles({ name: 'intro.webm', mimeType: 'video/webm', buffer: readFileSync(here('../../e2e/fixtures/red.webm')) }); await s.wait(1500); await s.select(); await s.shot('10-video', { clip: '.mediabar', pad: 40 });
  },
  '10-ndi': async () => { // the desktop app with its Rust side played here: the source sends the facade's own content
    const s = await blank({ width: 1600, height: 860, init: () => {
      window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
      window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: () => 1, unregisterCallback() {},
        invoke: async (cmd, a) => cmd === 'ndi_sources' ? ['MEDIA-SERVER (Output 1)', 'MEDIA-SERVER (Output 2)', 'STAGE-CAM (Front of house)'] : cmd === 'ndi_frame' ? (await new Promise((r) => setTimeout(r, 200)), window.picture) : cmd.includes('is_visible') ? true : cmd === 'take_opened' || cmd.includes('get_all_') ? [] : null };
    } });
    await s.run(async ({ app, A, commit, pjx }, text) => {
      app.store.load(JSON.parse(text)); pjx.overlay.value = null;
      const p = app.store.project.value, f = p.surfaces.find((x) => x.name === 'Facade'), i = p.assets[f.image], img = new Image(); img.src = `data:${i.format};base64,${i.data}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const k = c.getContext('2d'); k.drawImage(img, 0, 0);
      const b = new ArrayBuffer(12 + c.width * c.height * 4); new Uint32Array(b, 0, 3).set([c.width, c.height, 1]); new Uint8Array(b, 12).set(k.getImageData(0, 0, c.width, c.height).data); window.picture = b;
      commit((d) => { const x = d.surfaces.find((y) => y.id === f.id); delete x.image; x.video = { name: 'MEDIA-SERVER (Output 1)', ndi: true }; });
    }, readFileSync(here('town-hall.pjx'), 'utf8'));
    await goView(s, 'From the square'); await s.select('Facade'); await s.sections('Content'); await s.wait(1500); await s.shot('10-ndi-live', { clip: ['.centre', RIGHT], marks: [[s.section('Content')]] });
    await s.page.getByRole('button', { name: 'Replace NDI…' }).click(); await s.page.getByRole('button', { name: 'STAGE-CAM (Front of house)' }).waitFor(); await s.wait(); await s.shot('10-ndi', { clip: DIALOG });
  },
  '11': async () => {
    let s = await town(); await s.lib('People'); await s.wait(1200); await s.shot('11-library', { clip: LEFT });
    await goView(s, 'From the square'); await s.cam([-9, -15, 2.6], [0, -7, 2]); await s.wait(1500); await s.shot('11-people', { clip: VIEW });
    await s.select('Man 1'); await s.sections('Person', 'Position'); await s.shot('11-person', { clip: s.section('Person'), pad: 8 });
    await s.page.getByRole('button', { name: 'View from this person' }).click(); await s.wait(1500); await s.shot('11-eyes', { clip: VIEW });
    s = await flat(); await s.run(({ A }) => A.addSeat()); await s.wait(); const n = (await names(s)).seats[0]; await place(s, [[n, [0, -7, 0]]]); await s.select(n); await s.cam([6, -13, 5], [0, -3, 1.5]); await s.shot('11-seat', { clip: ['.centre', RIGHT] });
  },
  '12': async () => {
    let s = await empty(); const kinds = ['truss-line', 'truss-corner', 'truss-square', 'truss-circle', 'truss-tower', 'goal-post', 'scaffold-tower'];
    for (const k of kinds) await s.run(({ A }, k) => A.addSurface(k), k);
    const n = (await names(s)).surfaces, x = [[-8, 5], [-9, -1], [0, 5], [8, 5], [-4, -1], [1, -1], [8, -2]];
    await s.run(({ commit }, x) => commit((d) => { d.surfaces.forEach((q, i) => { q.position = [x[i][0], q.position[1], -x[i][1]]; delete q.parentId; }); }), x); await s.select(); await s.cam([3, -17, 9], [0, 1.5, 2]); await s.wait(); await s.shot('12-structures', { clip: VIEW });
    s = await flat(); await s.run(({ A }) => A.addSurface('truss-line')); const t = (await names(s)).surfaces.at(-1);
    await s.run(({ commit }, t) => commit((d) => { const q = d.surfaces.find((y) => y.name === t), z = d.projectors[0].position[2]; q.position = [0, q.position[1], z]; q.params.length = 8; d.projectors.forEach((p) => { p.parentId = q.id; p.position = [p.position[0], q.position[1] + (q.params.hang ?? 0) - 0.9, z]; p.tilt = -0.12; }); }), t);
    await s.select(t); await s.wait(800); const pos = await s.run(({ P }, t) => { const q = P().surfaces.find((y) => y.name === t); return [...q.position, JSON.stringify(q.params)]; }, t); console.log('  truss', pos.join(' '));
    await s.cam([7, -17, 5], [0, -7, 2.6]); await s.sections('Structure'); await s.shot('12-hang', { clip: [LEFT, '.centre', RIGHT], marks: [[s.row(t)], [s.section('Structure')]] });
  },
  '13': async () => {
    let s = await flat({ width: 1600, height: 900 }); await s.page.getByRole('tab', { name: 'Add' }).click(); await s.wait(); await s.shot('13-add', { clip: LEFT }); await s.lib('Projectors'); await s.page.getByLabel('Search projectors').fill('RQ35K2'); await s.wait();
    await s.page.locator('.library .lenses summary').first().click(); await s.wait();
    await s.shot('13-library', { clip: LEFT, marks: [[s.page.getByLabel('Search projectors'), 1], [s.page.locator('.library .model-add').first(), 2, 'r'], [s.page.locator('.library .lens').first(), 3, 'r']] });
    s = await flat(); await s.select('PJ 1'); await s.sections('Projector'); await s.insp().getByLabel('Model', { exact: true }).click(); await s.page.keyboard.press('Control+a'); await s.page.keyboard.type('MZ88'); await s.wait(); await s.shot('13-find', { clip: { x: 1290, y: 78, width: 310, height: 330 } });
    s = await flat({ width: 1600, height: 900 }); await s.lib('Projectors'); await s.page.locator('.brand-get').last().scrollIntoViewIfNeeded(); await s.wait(); await s.shot('13-brands', { clip: LEFT });
    s = await empty({ width: 1600, height: 860 }); await s.run(sideBySide, ['eclipse-g3', 'dwu23-hs', 'm-4k25-rgb'].map((id) => 'christie-' + id)); await s.cam([3.2, 3.6, 1.8], [1.3, -0.4, 0.3]); await s.wait(1000); await s.shot('13-boxes', { clip: VIEW });
    const get = (s, f) => s.page.evaluate((f) => window.__pjx.downloadBrand(f, f), f); // the brands below are downloads
    s = await empty({ width: 1600, height: 860 }); await get(s, 'digital-projection'); await s.run(sideBySide, ['insight-laser-8k-gen-ii', 'titan-laser-47000-wuxga', 'titan-luma-37000-wuxga', 'm-vision-27000-wu', 'e-vision-15000i-4k-plus', 'e-vision-7520-wu', 'e-vision-7010-wu', 'e-vision-5000-ust'].map((id) => 'digital-projection-' + id));
    await s.run(({ vp }) => vp.sync.whenDrawn()); await s.cam([6.05, 4.3, 2.1], [3.8, 0, 0.1]); await s.wait(1500); await s.shot('13-digital-projection', { clip: VIEW });
    s = await empty({ width: 1600, height: 860 }); await get(s, 'barco'); await s.run(sideBySide, ['qdx-4k45', 'udx-u45lc', 'udm-4k30', 'i90-4k26', 'i65-4k16', 'g100-w25', 'f80-4k12', 'f400-4k', 'f70-4k8', 'fl40-4k-mkii'].map((id) => 'barco-' + id));
    await s.run(({ commit }) => commit((d) => { const back = d.projectors[5].position[0] - d.projectors[0].position[0]; d.projectors.forEach((p, i) => { p.bodyColor = '#8d949e'; if (i > 4) { p.position[0] -= back - 0.15; p.position[2] += 1.7; } }); }));
    await s.run(({ vp }) => vp.sync.whenDrawn()); await s.cam([3.5, 2.6, 2.1], [2.15, -0.75, 0]); await s.wait(1500); await s.shot('13-barco', { clip: VIEW });
    s = await empty({ width: 1600, height: 860 }); await get(s, 'sony'); await get(s, 'sharp-nec'); await s.run(sideBySide, ['sony-vpl-gtz380', 'sony-vpl-gtz380 vpll-z8008', 'sharp-nec-np-pv800ul', 'sharp-nec-np-pv800ul np50zl', 'sharp-nec-np-pv800ul np44ml-01lk']);
    await s.run(({ commit, vp }) => { commit((d) => { for (const p of d.projectors) p.bodyColor = '#8d949e'; }); return vp.sync.whenDrawn(); }); await s.cam([2.9, 3.1, 1.9], [2, -0.35, 0.1]); await s.wait(1500); await s.shot('13-sony-nec', { clip: VIEW });
  },
  '14': async () => {
    let s = await flat({ width: 1600, height: 900 }); await s.select('PJ 1'); const p = (n) => s.section(n);
    await s.shot('14-inspector', { clip: RIGHT });
    await s.sections('Projector'); const m = s.insp().getByLabel('Model', { exact: true }); await m.fill('RQ35K2'); await s.page.keyboard.press('Enter'); await s.wait(); await s.insp().getByRole('combobox', { name: 'Aspect ratio', exact: true }).selectOption('16:9 (3840 × 2160)'); await s.wait(); await s.shot('14-output', { clip: p('Projector'), pad: 8 });
    s = await flat({ width: 1600, height: 900 }); await s.select('PJ 1');
    await s.sections('Projector'); await s.page.locator('.lens-select').click(); await s.shot('14-lens-list', { clip: [p('Projector'), '.lens-list'], pad: 8, mouse: null }); await s.page.keyboard.press('Escape');
    await s.sections('Lens'); const l = p('Lens'); await s.shot('14-lens', { clip: l, pad: 14, marks: [[l.locator('input[type=range]').first(), 1], [l.locator('.shift-pad').first(), 2], [l.locator('input[type=range]').nth(1), 3], [l.locator('input[type=number]').first(), 4]] });
    await s.sections('Aim / Rotation'); const lock = p('Aim / Rotation').getByRole('checkbox', { name: 'Lock aim' }); await lock.check(); await s.shot('14-aim', { clip: p('Aim / Rotation'), pad: 8 }); await lock.uncheck();
    s = await town({ width: 1600, height: 1100 }, null); await s.run(longLens); await s.select('PJ 1'); await s.sections('Lens'); await s.section('Lens').getByText('Focus on the image centre').scrollIntoViewIfNeeded(); await s.wait(); await s.shot('14-focus', { clip: s.page.getByRole('group', { name: 'Focus', exact: true }), pad: 10 });
    s = await flat(); await s.select('PJ 1'); await s.cam([5, -13, 4], [-1, -3, 1.8]); await s.shot('14-labels', { clip: VIEW });
    await s.shot('14-ring', { clip: s.page.locator('.lens-ring'), pad: 14 });
    await s.run(({ commit }) => commit((d) => { d.projectors = [d.projectors[0]]; const q = d.projectors[0]; q.shiftV = 40; q.position[1] = 0.8; })); await s.wait(900); await s.shot('14-shift', { clip: VIEW });
    s = await empty({ width: 1600, height: 900 }); await s.run(({ A, commit, pjx }) => { // a portable far from a big wall: past its maker's 300 in
      A.addSurface('wall'); commit((d) => { const w = d.surfaces[0]; w.params = { ...w.params, width: 14, height: 9 }; w.position = [0, 4.5, 0]; });
      A.addProjector(pjx.findModel('panasonic-pt-vmz82')); commit((d) => { const q = d.projectors[0]; q.position = [0, 1.2, 13]; q.pan = 0; q.tilt = 0.12; q.throwRatio = 1.2; q.name = 'PJ 1'; }); });
    await s.select('PJ 1'); await s.cam([10, 24, 7], [0, 3, 3.5]); await s.sections('Lens'); await s.section('Lens').getByText('Maker\'s diagonal', { exact: true }).scrollIntoViewIfNeeded(); await s.wait(900);
    await s.shot('14-size-limit', { clip: ['.centre', RIGHT], marks: [[s.section('Lens').locator('p.warn').first()]] });
    s = await flat({ width: 1600, height: 900 }); await s.select('PJ 1', 'PJ 2'); await s.run(({ commit }) => commit((d) => { d.projectors[1].lumens = 30000; })); await s.cam([4, -17, 6], [0, -4, 1.6]); await s.sections('Lens', 'Position', 'Aim / Rotation', 'Light'); await s.shot('14-several', { clip: ['.centre', RIGHT], marks: [[RIGHT]] });
  },
  '15': async () => {
    let s = await flat({ width: 1600, height: 900 }); await s.select('PJ 1'); await setPattern(s, 'PJ 1', 'radar', { showId: true }); await setPattern(s, 'PJ 2', 'uv-colour'); await s.cam([2, -11, 3], [0, 0, 2]); await s.select('PJ 1'); await s.sections('Test pattern');
    await s.section('Test pattern').getByRole('button', { name: 'Image', exact: true }).click(); await s.wait(1500); await s.shot('15-panel', { clip: ['.centre', RIGHT], marks: [[s.section('Test pattern').getByRole('button', { name: 'Image', exact: true })]] });
    await s.page.keyboard.press('Escape'); await setPattern(s, 'PJ 1', 'grid', { showId: true, border: true, circle: true, cross: true }); await s.wait(1000); await s.sections('Test pattern'); await s.shot('15-options', { clip: s.section('Test pattern'), pad: 8 });
    await s.select(); await s.shot('15-grid', { clip: VIEW });
    await setPattern(s, 'PJ 1', 'scan'); await setPattern(s, 'PJ 2', 'diagonal'); await s.wait(1500); await s.shot('15-animated', { clip: VIEW });
    // a globe with a ring of projectors, then a dome from inside
    const ring = (s, kind, pattern) => s.run(({ commit }, [kind, pattern]) => commit((d) => {
      const f = d.surfaces[0], q = JSON.parse(JSON.stringify(d.projectors[0])), dome = kind === 'dome', list = [];
      if (!dome) { f.kind = 'sphere'; f.name = 'Globe'; f.params = { radius: 3 }; }
      const add = (a, from, to, throwRatio) => { const at = ([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r], p = at(from), v = at(to).map((x, i) => x - p[i]); list.push({ ...q, id: `p${list.length}`, name: `PJ ${list.length + 1}`, position: p, pan: Math.atan2(-v[0], -v[2]), tilt: Math.atan2(v[1], Math.hypot(v[0], v[2])), roll: 0, shiftH: 0, shiftV: 0, throwRatio, pattern }); };
      for (let i = 0; i < (dome ? 8 : 6); i++) { const a = i * Math.PI / (dome ? 4 : 3); if (dome) add(a, [1.6, 0.5], [7.4, 3], 0.5); else { add(a, [8.7, 9.8], [0, 3], 1.15); add(a + 0.52, [10.7, 0.6], [0, 3], 1.15); } }
      if (dome) for (let i = 0; i < 4; i++) add((i + 0.5) * Math.PI / 2, [0.6, 1.2], [3, 7.1], 0.45);
      d.projectors = list; d.settings.blend = true; d.settings.mode = 'coverage';
    }), [kind, pattern]);
    s = await blank({ width: 1600, height: 900 }); await s.preset('Dome'); await ring(s, 'globe', 'globe-compass'); await s.cam([2.6, -11, 5.6], [0, 0, 3]); await s.select('PJ 1'); await s.sections('Test pattern');
    await s.section('Test pattern').getByRole('button', { name: 'Image', exact: true }).click(); await s.page.getByRole('radio', { name: 'Triangle wave' }).scrollIntoViewIfNeeded(); await s.wait(1500); await s.shot('15-globe', { clip: ['.centre', RIGHT] });
    s = await blank({ width: 1200, height: 700 }); s.page.setDefaultTimeout(40000); await s.preset('Dome'); await ring(s, 'dome', 'globe-degrees'); await s.select(); await s.run(({ vp }) => { vp.camera.fov = 80; vp.camera.updateProjectionMatrix(); }); await s.cam([0, -7.4, 1.6], [0, 2, 5]); await s.wait(1500); await s.shot('15-dome', { clip: VIEW });
  },
  '16': async () => {
    let s = await flat(); await s.select('PJ 1'); await s.sections('Projector'); await s.insp().getByLabel('Projectors in the stack').fill('3'); await s.page.keyboard.press('Enter'); await s.wait(); await s.cam([2, -17, 4.5], [-2, -8, 1.8]); await s.sections('Projector'); await s.shot('16-stack', { clip: ['.centre', RIGHT], marks: [[s.section('Projector')]] });
    s = await flat(); const p0 = await s.run(({ P }) => P().projectors[0].position); await s.select('PJ 1');
    await s.run(({ commit }) => commit((d) => { const q = d.projectors[0], z = q.position[2]; d.projectors = [q]; Object.assign(q, { position: [0, 0.6, z], pan: 0, tilt: Math.PI / 2, mirror: { on: true, distance: 0.6, tilt: Math.PI / 4, turn: 0, width: 0.9, height: 0.9, reflect: 0.95 } }); })); await s.wait(900);
    await s.sections('Fold mirror'); await s.page.getByRole('button', { name: 'Fit plate to beam' }).click().catch(() => {}); await s.wait(900); await s.cam([6, -p0[2] - 4, 3], [0, -p0[2] + 2.5, 1.5]); await s.shot('16-mirror', { clip: ['.centre', RIGHT], marks: [[s.section('Fold mirror')]] });
    s = await flat(bars); await s.run(({ commit }) => commit((d) => { const [a, b] = d.projectors; b.position = [a.position[0] + 0.85, a.position[1], a.position[2]]; })); await s.wait(); await s.page.getByRole('button', { name: 'Check clearance' }).dispatchEvent('click'); await s.wait(900); await s.cam([2.5, -15, 4], [-1.5, -9, 1.5]); await s.shot('16-clearance', { clip: '.centre', marks: [[s.page.getByRole('button', { name: 'Check clearance' })]] });
  },
  '17': async () => {
    const s = await empty({ width: 1600, height: 1400 }); await s.lib('My projectors'); await s.page.locator('.library').getByRole('button', { name: 'New' }).click(); await s.wait(); await s.shot('17-editor', { clip: DIALOG, pad: 14 });
    await s.page.getByRole('button', { name: 'Add body shape' }).click(); await s.wait(900); await s.page.locator('.hw-row').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await s.shot('17-body', { clip: '.hw-row', pad: 4 });
    await s.page.getByRole('button', { name: 'Save projector' }).click(); await s.wait(); await s.shot('17-mine', { clip: { x: 0, y: 78, width: 268, height: 330 } });
  },
  '18': async () => {
    const s = await plainTown({ width: 1700, height: 900 }); await s.run(({ commit }) => commit((d) => { d.settings.ranges.brightness = [0, 500]; }));
    for (const [m, f] of [['Coverage', 'coverage'], ['Overlap', 'overlap'], ['Brightness', 'brightness']]) { await s.mode(m); if (m === 'Brightness') await s.pan(5); await s.wait(1800); await s.shot(`18-${f}`, { clip: VIEW }); }
    await s.tool('Settings').click(); await s.page.locator('#set-top-coverage').click(); await s.wait(); await s.shot('18-looks', { clip: '.dialog .looks', pad: 10 }); await s.page.getByRole('button', { name: 'Close settings' }).click();
    await s.tool('Settings').click(); await s.page.locator('#set-top-ramp').click(); await s.page.getByRole('radio', { name: 'Ember' }).click(); await s.page.getByRole('button', { name: 'Close settings' }).click(); await s.mode('Brightness'); await s.wait(1800); await s.shot('18-ember', { clip: VIEW });
    await s.tool('Settings').click(); await s.wait(); await s.page.getByRole('radio', { name: 'Rainbow' }).click(); await s.page.getByRole('button', { name: 'Close settings' }).click();
    await s.mode('Brightness'); await s.wait(1500); const L = s.page.locator('.legend').first(); await s.shot('18-legend', { clip: L, pad: 6 });
    await s.page.getByRole('button', { name: 'Fold legend' }).click(); await s.wait(); await s.shot('18-legend-folded', { clip: L, pad: 6 }); await s.page.getByRole('button', { name: 'Open legend' }).click();
    const [x, y] = await s.at([-3, 0, 6]); await s.page.mouse.move(x, y, { steps: 3 }); await s.wait(900); await s.shot('18-readout', { clip: { x: x - 260, y: y - 140, width: 560, height: 320 }, mouse: null });
    await s.page.setViewportSize({ width: 1700, height: 1200 }); await s.wait(1500); await s.shot('18-stats', { clip: '.stats', pad: 0 });
    // the pixel maps: one projector close by and far to the side
    const f = await town({ width: 1700, height: 900 }, null); await f.run(sideOn); await f.cam([-7, -24, 8], [0, -2, 5]); await f.wait(1500);
    for (const [k, n] of [['Size', 'pixels'], ['Acuity', 'acuity'], ['Stretch', 'stretch']]) { await f.page.locator('.legend').getByRole('radio', { name: k }).dispatchEvent('click'); await f.wait(1500); await f.shot(`18-${n}`, { clip: VIEW }); }
    // sharpness: a long lens on the facade from far to the side
    const k = await town({ width: 1700, height: 900 }, null); await k.run(longLens); await k.cam([-7, -24, 8], [0, -2, 5]); await k.wait(3000); await k.shot('18-sharpness', { clip: VIEW });
  },
  '19': async () => {
    let s = await town({ width: 1700, height: 900 }); await s.run(({ commit }) => commit((d) => { d.settings.ranges.brightness = [0, 500]; })); await s.mode('Brightness'); await s.wait(1500); const L = s.page.locator('.legend').first();
    await s.shot('19-ambient', { clip: L, pad: 6 });
    await s.page.locator('.legend').getByRole('button', { name: 'contrast', exact: true }).or(s.page.locator('.legend').getByRole('radio', { name: 'contrast', exact: true })).first().click(); await s.run(({ commit }) => commit((d) => { d.settings.ambient = 15; })); await s.pan(5); await s.wait(1500); await s.shot('19-contrast', { clip: VIEW });
    await goView(s, 'From the square');
    await s.mode('Coverage'); for (const [lux, f] of [[1, 'dark'], [150, 'theatre'], [750, 'mall']]) { await s.run(({ commit }, l) => commit((d) => { d.settings.ambient = l; }), lux); await s.wait(1200); await s.shot(`19-wash-${f}`, { clip: VIEW }); }
    s = await flat({ width: 1780, height: 860, panes: bars.panes }); await s.mode('Brightness'); await s.cam([4, -19, 3], [3.2, 0, 1.2]); await s.run(({ commit }) => commit((d) => { d.settings.ranges.brightness = [2500, 6500]; })); await s.wait(1200); await s.shot('19-blend-off', { clip: '.centre', marks: [[s.page.getByRole('button', { name: 'Simulate blend' })]] });
    await s.page.getByRole('button', { name: 'Simulate blend' }).dispatchEvent('click'); await s.wait(1500); await s.shot('19-blend-on', { clip: '.centre', marks: [[s.page.getByRole('button', { name: 'Simulate blend' })]] });
  },
  '20': async () => {
    const s = await flat(); await s.lib('Calibration cameras'); await s.shot('20-library', { clip: LEFT }); await s.page.locator('.library .cam-kit').first().getByRole('button').first().click(); await s.wait();
    await s.run(({ A }) => A.addSurface('column')); const n = await names(s); await place(s, [[n.surfaces.at(-1), [2.2, -2, 0], { params: { radius: 0.25, height: 2.6 } }], [n.cameras[0], [-1, -7, 2.6]]]); await s.select(n.cameras[0]); await s.run(({ A }) => A.aimSelectedAt([0, 2, 0])); await s.wait();
    await s.mode('Cameras'); await s.cam([6, -13, 5], [0, -2, 1.6]); await s.wait(2500); await s.shot('20-sees', { clip: ['.centre', RIGHT] });
    await s.page.getByRole('button', { name: 'Look through camera' }).click(); await s.mode('Coverage'); await s.wait(1500); await s.shot('20-through', { clip: VIEW });
  },
  '21': async () => {
    let s = await flat(); await s.run(({ A, P }) => { A.select(P().projectors.map((x) => x.id)); A.addNode('group'); }); await s.wait(); await s.sections('Group'); await s.shot('21-group', { clip: [LEFT, '.centre', RIGHT], marks: [[s.row('Group 1')], [s.section('Group')]] });
    s = await flat(); await s.run(({ A }) => { A.select([]); A.addNode('anchor', true); }); await s.wait(); await place(s, [['Anchor 1', [0, -9, 4]]]); await s.select('Anchor 1'); await s.run(({ A }) => A.addProjector()); await s.wait(900); await s.cam([5, -17, 6], [0, -5, 2.5]); await s.sections('Position', 'Placement'); await s.shot('21-anchor', { clip: [LEFT, '.centre', RIGHT], marks: [[s.row('Anchor 1')], [s.section('Position')]] });
    await partsShot(true);
  },
  '22': async () => {
    const s = await empty(); await s.run(({ A, P }) => { A.addSurface('box'); A.addProjector(); }); let n = await names(s); await place(s, [[n.surfaces[0], [0, 0, 0], { params: { width: 1.2, height: 2, depth: 1.2 } }], [n.projectors[0], [0, -4, 1], {}, 0]]);
    await s.run(({ A, P }) => { const p = P(); A.select([p.surfaces[0].id, p.projectors[0].id]); A.makeComponent(); A.addInstance(); A.addInstance(); }); await s.wait();
    await s.run(({ commit, P }) => commit((d) => { const c = d.nodes[0]; d.instances.forEach((q, i) => { q.position = [c.position[0] + 4 * (i + 1), c.position[1], c.position[2]]; }); })); n = await names(s);
    await s.run(({ A, P }) => { A.openComponent(P().nodes[0].id); A.select([P().surfaces[0].id]); }); await s.run(({ vp }) => vp.frameAll()); await s.cam([9, -13, 6], [4, -1.5, 0.8]); await s.wait(900); await s.shot('22-edit', { clip: [LEFT, '.centre'], marks: [['.comp-banner']] });
    await s.run(({ A, P }) => { A.closeComponent(); A.select([P().instances[0].id]); }); await s.wait(); await s.sections('Component', 'Scale this copy'); await s.shot('22-fields', { clip: s.section('Component'), pad: 8 }); await s.lib('Components'); await s.shot('22-library', { clip: { x: 0, y: 78, width: 268, height: 260 } });
  },
  '23': async () => {
    let s = await flat({ width: 1600, height: 800 }); await s.run(({ commit }) => commit((d) => { d.projectors = [d.projectors[0]]; d.surfaces[0].params.width = 20; })); await s.select('PJ 1'); await s.tool('Line').click(); await s.wait(); await s.shot('23-spread', { clip: DIALOG });
    await s.page.locator('.sym-card').first().click(); await s.wait(); const e = (await names(s)).effectors[0];
    await s.run(({ commit }) => commit((d) => { const q = d.effectors[0]; q.count = 4; q.step = [4.6, 0, 0]; d.projectors[0].position[0] = -6.9; })); await s.select(e); await s.sections('Effector'); await s.run(({ vp }) => vp.frameAll()); await s.cam([10, -24, 11], [0, -4, 1]); await s.shot('23-line', { clip: ['.centre', RIGHT] });
    const copy = await s.page.evaluate(() => { const { app, THREE } = window.__pjx, vp = app.vp, p = app.store.project.value, v = new THREE.Box3().setFromObject(vp.sync.objectFor(`${p.effectors[0].id}~2~${p.projectors[0].id}`)).getCenter(new THREE.Vector3()).project(vp.camera), r = vp.pad.getBoundingClientRect(); return [r.x + (v.x + 1) / 2 * r.width, r.y + (1 - v.y) / 2 * r.height]; });
    await s.page.mouse.dblclick(...copy); await s.sections('Projector'); await s.wait(); await s.shot('23-original', { clip: ['.centre', RIGHT] });
    s = await empty(); await s.run(({ A }) => { A.addSurface('column'); A.addProjector(); }); const n = await names(s); await place(s, [[n.surfaces[0], [0, 0, 0], { params: { radius: 1.6, height: 4 } }], [n.projectors[0], [0, -7, 1.8], { throwRatio: 1.6 }, 0]]);
    await s.run(({ A, P, commit }) => { A.select([P().projectors[0].id]); A.addEffector('circle'); commit((d) => { const q = d.effectors[0]; q.position = [0, 0, 0]; q.count = 6; q.angleDeg = 360; }); }); await s.wait(900); await s.sections('Effector'); if (await s.view('Beams').getAttribute('aria-pressed') !== 'true') await s.view('Beams').click(); await s.cam([4, -17, 12], [0, 0, 1.2]); await s.shot('23-circle', { clip: ['.centre', RIGHT] });
    s = await flat(); await s.run(({ commit }) => commit((d) => { d.projectors = [d.projectors[0]]; })); await s.select('PJ 1'); await s.tool('Symmetry').click(); await s.wait(); await s.shot('23-symmetry', { clip: DIALOG });
    s = await flat(); await s.run(({ A, P, commit }) => {
      commit((d) => { d.projectors = [d.projectors[0]]; Object.assign(d.surfaces[0].params, { width: 24, height: 10 }); d.surfaces[0].position = [0, 0, 0]; Object.assign(d.projectors[0], { name: 'PJ 2', position: [-8.6, 8.2, 9.2], rotation: [0, 0, 0], throwRatio: 1.5, shiftH: 0, shiftV: 0, pattern: 'grid', patternOptions: { showId: true } }); });
      A.select([P().projectors[0].id]); A.addEffector('line'); commit((d) => Object.assign(d.effectors[0], { count: 4, step: [5.7, 0, 0] }));
      A.select([P().effectors[0].id]); A.addEffector('line'); commit((d) => Object.assign(d.effectors[1], { count: 3, step: [0, -3.2, 0] })); A.select([]);
    }); await s.cam([-17, -12, 6], [-1, 0, 4.6]); await s.wait(1200); await s.shot('23-names', { clip: '.centre' });
  },
  '24': async () => {
    let s = await town(); await s.run(({ A, commit, P }) => { A.addViewLayer(); A.addViewLayer(); commit((d) => { d.viewLayers[0].name = 'Audience'; d.viewLayers[1].name = 'Projectors'; d.viewLayers[1].locked = true; d.activeViewLayerId = d.viewLayers[0].id; }); const p = P(); A.setViewLayerOf(p.surfaces.filter((x) => x.kind === 'person').map((x) => x.id), p.viewLayers[0].id); A.setViewLayerOf(p.projectors.map((x) => x.id), p.viewLayers[1].id); }); await s.page.getByRole('tab', { name: 'Layers' }).click(); await s.wait();
    const r = s.page.locator('.layer-row', { has: s.page.locator('input[value="Audience"]') }).or(s.page.locator('.layer-row').nth(1)).first();
    await s.shot('24-layers', { clip: { x: 0, y: 78, width: 268, height: 300 } });
    s = await flat(); await s.run(({ commit }) => commit((d) => { d.layers[0].name = 'Two projectors'; })); const options = s.page.locator('.topbar').getByRole('button', { name: /^Option/ }); await options.click(); await s.wait(); await s.page.getByRole('menuitem', { name: 'Duplicate this option' }).click(); await s.wait(); if (!await s.page.locator('.menu-list').count()) await options.click(); await s.wait(); await s.shot('24-options', { clip: { x: 1200, y: 0, width: 400, height: 260 } });
    s = await zones(); await s.page.locator('.topbar').getByRole('button', { name: /^Zone/ }).click(); await s.wait(); await s.shot('24-zones', { clip: { x: 1100, y: 0, width: 500, height: 420 } });
    await s.page.keyboard.press('Escape'); await s.run(({ commit }) => commit((d) => { const four = {}; for (const k of ['surfaces', 'projectors', 'seats', 'cameras', 'measurements', 'nodes', 'effectors', 'instances']) four[k] = structuredClone(d[k]); four.projectors.push(...four.projectors.map((x, i) => ({ ...structuredClone(x), id: `more${i}`, name: `PJ ${i + 3}`, color: ['#7bd66f', '#e8c14a'][i], position: [x.position[0] + (i ? 5 : -5), x.position[1], x.position[2]] }))); d.layers[0].name = 'Two projectors'; d.layers.push({ id: 'four', name: 'Four projectors', stage: four }); }));
    await s.page.getByRole('button', { name: 'Map', exact: true }).click(); await s.wait(2500); await s.shot('24-map', { clip: '.dialog.zone-map' });
  },
  '25-window': async () => {
    const s = await town({ width: 1600, height: 950 }), snap = () => s.page.getByRole('button', { name: 'Snapshot this view' }).click();
    await (await s.file('Report')).click(); await row(s, 'Views'); await snap(); await s.mode('Brightness'); await s.wait(1200); await snap(); await settled(s); await s.shot('25-window');
    await lay(s, /Presentation/); await pick(s, 'Projection coverage');
    await s.page.getByLabel('Page title').fill('What each projector covers'); await s.page.getByLabel('Page note').fill('The facade seen from the square, with every projector on.'); await s.wait(1500); await settled(s); await s.shot('25-edit-page', { clip: ['.report-panel', '.report-strip'] });
    const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: 'Preview Projection coverage' }).click()]); await t.locator('.pg').waitFor({ timeout: 60000 }); await t.setViewportSize({ width: 1440, height: 810 }); await t.waitForTimeout(800);
    await t.screenshot({ path: `${IMG}/25-page-preview.jpg`, type: 'jpeg', quality: 80 }); await t.close();
  },
  '25-surfaces': async () => {
    const s = await town({ width: 1600, height: 950 }); await (await s.file('Report')).click(); await s.wait();
    const tick = s.page.getByRole('group', { name: 'Pages of the report' }).getByRole('checkbox', { name: 'Surfaces', exact: true }); await tick.check(); await s.page.getByRole('button', { name: 'Select Surfaces', exact: true }).click(); await settled(s); await s.shot('25-tech-surfaces', { marks: [[tick]] });
  },
  '25-pptx': async () => {
    const s = await town({ width: 1600, height: 950 }); await (await s.file('Report')).click(); await lay(s, /Presentation/); await settled(s);
    await s.page.getByRole('button', { name: 'More of the report' }).click(); const item = s.page.getByRole('menuitem', { name: 'Save as PowerPoint' }); await item.hover(); await s.wait(); await s.shot('25-pptx', { clip: { x: 1180, y: 640, width: 420, height: 310 }, marks: [[item]] });
  },
  '25': async () => {
    const z = await zones(); await (await z.file('Report')).click(); const [all] = await Promise.all([z.page.context().waitForEvent('page'), (async () => { await z.page.getByRole('button', { name: 'More of the report' }).click(); await z.page.getByRole('menuitem', { name: /^Open all/ }).click(); })()]);
    await all.setViewportSize({ width: 1300, height: 900 }); await all.getByRole('navigation', { name: 'Zones' }).waitFor({ timeout: 60000 }); await all.getByRole('button', { name: 'Main stage' }).click(); await all.waitForTimeout(1500); await all.screenshot({ path: `${IMG}/25-zones.jpg`, type: 'jpeg', quality: 80 }); await all.close();
    let s = await town({ width: 1600, height: 1100 });
    await (await s.file('Report')).click(); await s.wait();
    for (const [k, v] of [['Client', 'City Council'], ['Location', 'Old Town Hall'], ['Document no.', 'OTH-PJ-001'], ['Revision', 'Rev A'], ['Lit, at least', '90'], ['Average brightness, at least', '100'], ['Average pixel size, at most', '10']]) { const f = s.page.getByLabel(k, { exact: true }); await f.fill(v); await f.press('Tab'); }
    await s.page.getByRole('group', { name: 'Pages of the report' }).getByRole('checkbox', { name: 'Approval', exact: true }).check();
    await s.wait(); await s.shot('25-technical', { clip: '.report-panel' });
    const pages = async (list) => { const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: 'Open report' }).click()]); await t.getByRole('button', { name: 'Print or save as PDF' }).waitFor({ timeout: 120000 }); await t.setViewportSize({ width: 1300, height: 950 }); await t.addStyleTag({ content: 'body > button, .print { display: none !important }' }); await t.waitForTimeout(1500);
      for (const [f, sel, i] of list) { const l = typeof i === 'string' ? t.locator(sel, { has: t.getByRole('heading', { name: i, exact: true }) }).first() : t.locator(sel).nth(i); await l.scrollIntoViewIfNeeded(); await l.screenshot({ path: `${IMG}/${f}.jpg`, type: 'jpeg', quality: 80 }); console.log(f); } await t.close(); };
    await pages([['25-title-block', '.sheet > header', 0], ['25-legends', '.grid4', 0], ['25-tech-first', '.sheet', 0], ['25-tech-plan', '.sheet', 'Plan'], ['25-tech-light', '.sheet', 'Brightness (estimate)'], ['25-tech-schedule', '.sheet', 'Projector schedule'], ['25-tech-approval', '.sheet', 'Approval']]);
    await s.page.keyboard.press('Escape'); await s.run(stepped); await s.wait(2000); await (await s.file('Report')).click(); await s.wait();
    await pages([['25-tech-faces', '.sheet', 'Faces'], ['25-tech-blend', '.sheet', 'Blend'], ['25-tech-points', '.sheet', 'Design against site'], ['25-tech-room', '.sheet', 'Room left in each lens'], ['25-tech-power', '.sheet', 'Loads']]);
    await s.page.close(); s = await empty({ width: 1200, height: 900 }); await s.run(({ A }) => { A.addSurface('dome'); A.addProjector(); }); await s.run(eventDome); await s.wait(4000); await (await s.file('Report')).click({ timeout: 60000 }); await s.wait();
    await pages([['25-dome-sides', '.sheet', 'Inside and outside'], ['25-dome-inside', '.sheet', 'A Dome, inside, looking straight up from the middle'], ['25-dome-outside', '.sheet', 'B Dome, outside, from the four sides'], ['25-dome-section', '.sheet', 'Dome, section through both rigs']]);
    s = await town({ width: 1600, height: 1100 });
    await (await s.file('Report')).click(); await s.wait(); await lay(s, /Presentation/); await s.page.getByLabel('Client', { exact: true }).fill('City Council'); await s.wait();
    await pages([['25-pres-cover', '.pg', 0], ['25-pres-page', '.pg', 7]]);
  },
  '25-style': async () => {
    const s = await town({ width: 1600, height: 1100 });
    await (await s.file('Report')).click(); await s.wait(); await lay(s, /Presentation/); await pick(s, 'Cover'); await s.page.getByLabel('Client', { exact: true }).fill('City Council');
    await settled(s); await s.shot('25-presentation', { clip: ['.report-panel', '.report-strip'] }); await row(s, 'Settings');
    for (const [style, f] of [['Drawing sheet', 'sheet'], ['Classic', 'classic']]) {
      await s.page.getByRole('radio', { name: style }).click(); await s.wait();
      const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: 'Preview Projection coverage' }).click()]); await t.locator('.pg').waitFor({ timeout: 120000 }); await t.setViewportSize({ width: 1280, height: 720 });
      await t.addStyleTag({ content: '.print { display: none !important }' }); await t.waitForTimeout(500); await t.locator('.pg').screenshot({ path: `${IMG}/25-style-${f}.jpg`, type: 'jpeg', quality: 80 }); await t.close();
    }
    // light and dark: a page of each layout on its other background
    for (const [layout, name, f, sel] of [[/Presentation/, 'Light', 'light', '.pg'], [/Technical/, 'Dark', 'dark', '.sheet']]) {
      await lay(s, layout); await row(s, 'Settings'); await s.page.getByRole('radio', { name: 'Drawing sheet' }).click(); await s.page.getByRole('radio', { name, exact: true }).click(); await s.wait();
      const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: f === 'light' ? 'Preview Projected illuminance' : 'Preview Summary' }).click()]); await t.locator(sel).first().waitFor({ timeout: 120000 }); await t.setViewportSize({ width: 1280, height: 860 });
      await t.addStyleTag({ content: '.print { display: none !important }' }); await t.waitForTimeout(500); await t.locator(sel).first().screenshot({ path: `${IMG}/25-theme-${f}.jpg`, type: 'jpeg', quality: 80 }); await t.close();
    }
    await s.page.close();
  },
  '25-glass': async () => { // the page about the perforated sticker, of the shop front with its windows covered
    const s = await flat({ width: 1600, height: 1100 }, { place: false }); await shopFront(s);
    await s.run(({ commit }) => commit((d) => { for (const x of d.surfaces) if (/^Window/.test(x.name)) Object.assign(x, { fabric: 'Perforated sticker', gain: 0.43, through: 0.44 }); }));
    await s.run(({ A }) => A.addProjector()); await s.run(({ commit }) => commit((d) => { const p = d.projectors[0]; d.projectors = [p]; delete p.aimLock; Object.assign(p, { position: [0, 3.4, 16], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.35, lumens: 20000 }); d.settings.ambient = 10; }));
    await materialPages(s, 'glass');
  },
  '25-metal': async () => { // the page about metal: a facade with three panels of matt aluminium
    const s = await flat({ width: 1600, height: 1100 });
    await s.run(({ commit }) => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1200; c.height = 600;
      const l = g.createLinearGradient(0, 0, 1200, 600); ['#ff2d6f', '#ffb400', '#12b5ff'].forEach((x, i) => l.addColorStop(i / 2, x)); g.fillStyle = l; g.fillRect(0, 0, 1200, 600);
      for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(600, 300, 280 - i * 48, 0, 7); g.fillStyle = i % 2 ? 'rgba(255,255,255,.85)' : 'rgba(40,0,90,.75)'; g.fill(); }
      commit((d) => {
        const w = JSON.parse(JSON.stringify(d.surfaces[0])), p = d.projectors[0], at = (id, name, position, params, more) => ({ ...w, id, name, position, params, rotation: [0, 0, 0], gain: 0.5, ...more }), metal = { fabric: 'Matt aluminium', gain: 0.7, image: 'pic' }; delete p.aimLock;
        d.assets.pic = { format: 'image/png', fileName: 'p.png', data: c.toDataURL().split(',')[1] };
        d.surfaces = [at('w', 'Facade', [0, 0, 0], { width: 12, height: 5.5 }, { image: undefined }), at('m1', 'Panel left', [-3.9, 0.6, 0.06], { width: 2.4, height: 2 }, metal), at('m2', 'Main panel', [0, 0.6, 0.06], { width: 4.4, height: 3.8 }, metal), at('m3', 'Panel right', [3.9, 0.6, 0.06], { width: 2.4, height: 2 }, metal),
          at('f', 'Floor', [0, 0, 6], { width: 18, depth: 12 }, { kind: 'floor', gain: 0.25, image: undefined }), ...[['man', -2.6, 2.2], ['woman', 2.9, 1.6]].map(([k, x, z]) => at(k, k, [x, 0, z], {}, { kind: 'person', person: `${k}-standing`, image: undefined }))];
        d.projectors = [{ ...p, position: [0, 4.6, 11], pan: 0, tilt: -0.17, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1, pattern: 'surface', lumens: 20000 }]; d.settings.ambient = 5;
      });
    });
    await materialPages(s, 'metal');
  },
  '25-paper': async () => {
    const s = await town({ width: 1600, height: 1100 });
    await (await s.file('Report')).click(); await row(s, 'Settings'); await s.page.getByRole('radio', { name: 'Portrait' }).click(); await s.wait();
    const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: 'Preview Summary' }).click()]); await t.locator('.sheet').waitFor({ timeout: 120000 }); await t.setViewportSize({ width: 1000, height: 1100 });
    await t.addStyleTag({ content: '.print { display: none !important }' }); await t.waitForTimeout(500); await t.locator('.sheet').screenshot({ path: `${IMG}/25-paper.jpg`, type: 'jpeg', quality: 80 }); await t.close(); await s.page.close();
  },
  '25-own': async () => {
    const s = await town({ width: 1600, height: 1100 }), L = (n) => s.page.getByRole('group', { name: 'Page', exact: true }).getByLabel(n, { exact: true });
    await (await s.file('Report')).click(); await s.wait(); await lay(s, /Presentation/); await row(s, 'Pages'); await s.page.getByLabel('All pages').uncheck();
    await s.page.getByRole('button', { name: 'Add a page' }).click(); await s.page.getByRole('menuitem', { name: 'Compare two' }).click(); await L('Page title').fill('Coverage and brightness');
    for (const i of [1, 2]) await L(`Picture ${i}`).selectOption({ label: 'From the square' });
    await L('Caption 1').fill('What the audience sees'); await L('Caption 2').fill('How bright it is'); await settled(s); await s.shot('25-own-edit', { clip: ['.report-panel', '.report-strip'] });
    const [t] = await Promise.all([s.page.context().waitForEvent('page'), s.page.getByRole('button', { name: 'Open report' }).click()]); await t.locator('.pg').first().waitFor({ timeout: 60000 }); await t.waitForTimeout(800);
    await t.locator('.pg').first().screenshot({ path: `${IMG}/25-own-page.jpg`, type: 'jpeg', quality: 80 }); await t.close();
  },
  '19-shadows': async () => {
    const s = await flat({ width: 1780, height: 860, panes: bars.panes }), b = s.page.getByRole('button', { name: 'Shadows', exact: true });
    await s.run(({ A }) => { A.addSurface('column'); A.addSurface('column'); }); const n = await names(s); await place(s, n.surfaces.slice(-2).map((id, i) => [id, [1.2 + 2.2 * i, -1.8, 0], { params: { radius: 0.2, height: 2 } }]));
    await s.run(({ A }) => A.select([])); await s.mode('Coverage'); await s.cam([4, -15, 4], [3.2, 0, 1.2]); await b.dispatchEvent('click'); await s.wait(1500); await s.shot('19-shadows-on', { clip: '.centre', marks: [[b]] });
    await b.dispatchEvent('click'); await s.wait(1500); await s.shot('19-shadows-off', { clip: '.centre', marks: [[b]] });
  },
  '19-warp': async () => {
    const s = await town(); await s.select('PJ 1'); await s.page.getByRole('button', { name: 'Warp preview…' }).click(); await s.page.locator('.warp-pics img').nth(1).waitFor(); await s.wait(1500); await s.shot('19-warp', { clip: DIALOG });
    await s.page.getByRole('radio', { name: 'Grid' }).click(); await s.wait(2500); await s.shot('19-warp-grid', { clip: DIALOG });
  },
  '27': async () => { const s = await town(); await (await s.file('Export 3D')).click(); await s.wait(); await s.shot('27-export', { clip: [s.tool('File'), '.menu-list'], pad: 10 }); },
  '28': async () => {
    const s = await town({ width: 1600, height: 1300 }); await s.tool('Settings').click(); await s.wait(); await s.shot('28-settings', { clip: DIALOG });
    await s.page.getByRole('tab', { name: 'View', exact: true }).click(); await s.page.locator('#set-top-grid').click(); await s.wait(); await s.shot('28-floor-grid', { clip: DIALOG });
    await s.page.getByRole('tab', { name: 'Working' }).click(); await s.page.locator('#set-top-inspector').click(); await s.wait(); await s.shot('28-inspector', { clip: DIALOG });
    await s.page.getByRole('tab', { name: 'Shortcuts' }).click(); await s.page.locator('.set-top').first().click(); await s.page.getByRole('button', { name: /^Move: / }).click(); await s.page.keyboard.press('r'); await s.wait(); await s.shot('28-shortcuts', { clip: DIALOG });
    await s.page.getByRole('tab', { name: 'About' }).click(); await s.page.locator('#set-top-licenses').click(); await s.page.getByText('three-mesh-bvh').click(); await s.wait(); await s.shot('28-licenses', { clip: DIALOG });
    await s.page.close(); await (await town({ width: 1194, height: 790, touch: true })).shot('28-ipad');
    const u = await town({ width: 820, height: 1180, touch: true }); await u.select('PJ 1'); await u.shot('28-upright');
    const m = await town({ width: 1376, height: 1032, touch: true, init: `localStorage.setItem('pjx:defaults', '{"padStyle":"modern"}')` }); await m.select('PJ 1'); await m.wait(1500); await m.shot('28-window-ipad');
    for (const [name, platform] of [['mac', 'MacIntel'], ['windows', 'Win32']]) {
      const w = await blank({ width: 1600, height: 900, init: `Object.defineProperty(navigator, 'platform', { get: () => '${platform}' }); localStorage.setItem('pjx:defaults', '{"windowStyle":"modern"}');
        window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }; window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: () => 1, unregisterCallback() {}, invoke: async (c) => (c === 'take_opened' || c.includes('|get_all_') ? [] : c.includes('is_visible') ? true : null) };` }); // the desktop app only, where Home is a window of its own
      await w.run(({ A, pjx }, t) => { pjx.overlay.value = null; return A.openProjectFile(new File([t], 'town-hall.pjx')); }, readFileSync(here('town-hall.pjx'), 'utf8')); await w.wait(2500); await goView(w, 'From the square');
      await w.select('PJ 1'); await w.wait(1500); await w.shot(`28-window-${name}`); await w.page.close();
    }
  },
};
