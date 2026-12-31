// The scenes the pictures are taken in.
import { launch, Shots, here } from './lib.mjs';

const TOWN = here('town-hall.pjx');
export const VIEW = '.viewport-wrap', DIALOG = '.dialog';
export const wide = { width: 1700, height: 860 }, bars = { width: 1780, height: 760, panes: { left: 380, right: 520 } }, tall = { width: 1600, height: 1000 };
let browser;
export const start = async () => { browser = await launch(); return browser; };
export const blank = (size) => Shots.open(browser, size);
export const flat = async (size, o) => { const s = await Shots.open(browser, size); await s.preset('Flat wall', o); return s; };
export const empty = async (size) => { const s = await Shots.open(browser, size); await s.page.getByRole('button', { name: 'Empty project' }).click(); await s.wait(); return s; };
export const town = async (size, view = 'From the square') => { const s = await Shots.open(browser, size); await s.open(TOWN); if (view) await goView(s, view); return s; };
export const goView = (s, name) => s.run(({ A, P }, n) => A.goToView(P().views.find((v) => v.name === n).id), name).then(() => s.wait(1800));
export const plainTown = async (size, view) => { const s = await town(size, view); await s.run(({ commit }) => commit((d) => { d.projectors.forEach((p) => { delete p.pattern; }); d.settings.blend = false; })); await s.wait(1500); return s; };

// The town hall as Main stage, the same building with one projector as Entrance, and a curved screen of its own as Lounge.
export const zones = async (size) => {
  const s = await town(size), pick = async (name) => { await s.page.locator('.topbar').getByRole('button', { name: /^Zone/ }).click(); await s.page.getByRole('menuitem', { name }).click(); await s.wait(); };
  await pick('New zone with the same model');
  await s.run(({ commit }) => commit((d) => { d.name = 'City festival'; d.zones[0].name = 'Main stage'; d.zones[1].name = 'Entrance'; d.projectors.push(structuredClone(d.zones[0].data.projectors[0])); }));
  await pick('New empty zone'); await s.run(({ A, commit }) => { commit((d) => { d.zones[2].name = 'Lounge'; }); A.addSurface('curved'); A.addProjector(); });
  await pick(/Main stage/); await s.wait(2000); return s;
};

// An 8 m dome lit by four projectors inside and four outside. For run(); expects the project to hold one dome and one projector.
export const eventDome = ({ commit }) => {
  const pjx = window.__pjx, copy = (x) => JSON.parse(JSON.stringify(x)), { surfaces: [w], projectors: [pj] } = pjx.app.store.project.value;
  const mk = (id, name, color, model, lens, position, target, throwRatio) => {
    const m = pjx.findModel(model), l = m.lenses.find((x) => x.name.includes(lens)), { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax } = l, v = target.map((x, i) => x - position[i]);
    return { ...copy(pj), id, name, color, position, pan: Math.atan2(-v[0], -v[2]), tilt: Math.atan2(v[1], Math.hypot(v[0], v[2])), roll: 0, shiftH: 0, shiftV: 0, throwRatio, brand: m.brand, model: m.model, lensName: l.name, lumens: m.lumens, resX: m.resX, resY: m.resY,
      limits: { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax }, ref: { modelId: m.id, lensId: l.id }, hardware: { body: m.body, ...(l.shape && { lens: l.shape }), ...(l.fit && { fit: l.fit }) }, pattern: undefined, parentId: undefined };
  };
  const ring = (r, y, off) => [0, 1, 2, 3].map((i) => { const a = off + (i * Math.PI) / 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  commit((d) => {
    d.name = 'Event dome'; d.settings.blend = true; d.settings.ambient = 1; d.surfaces = [{ ...copy(w), name: 'Dome', position: [0, 0, 0], params: { radius: 8 } }];
    d.projectors = [...ring(5.5, 1.4, Math.PI / 4).map((p, i) => mk(`in${i}`, `IN ${i + 1}`, ['#ff6b4a', '#ffb02e', '#ff5fa2', '#c77dff'][i], 'panasonic-pt-rq25k', 'LEW50', p, [-p[0] * 0.75, 5.2, -p[2] * 0.75], 0.65)),
      ...ring(26, 2, 0).map((p, i) => mk(`ex${i}`, `OUT ${i + 1}`, ['#3fb6ff', '#38d9c0', '#7ee06a', '#5b7cff'][i], 'panasonic-pt-rq35k2', 'LEW10', p, [0, 4, 0], 1.45))];
  });
};

// One long lens lighting the town hall from far to the side, in the sharpness map. For run().
export const longLens = ({ commit }) => {
  const m = window.__pjx.findModel('panasonic-pt-mz20kl'), l = m.lenses.find((x) => x.name === 'ET-EMT850'), pos = [-30, 1.8, 24], v = [30, 3.7, -22];
  commit((d) => {
    const p = d.projectors[0]; d.projectors.length = 1; delete p.pattern; delete p.aimLock; Object.assign(d.settings, { mode: 'pixels', pixelUnit: 'sharp' });
    Object.assign(p, { name: 'PJ 1', position: pos, pan: Math.atan2(-v[0], -v[2]), tilt: Math.atan2(v[1], Math.hypot(v[0], v[2])), roll: 0, shiftH: 0, shiftV: 0, throwRatio: 7, brand: m.brand, model: m.model, lensName: l.name, lumens: m.lumens, resX: m.resX, resY: m.resY,
      ref: { modelId: m.id, lensId: l.id }, hardware: { body: m.body, lens: l.shape, fit: l.fit }, limits: { ...p.limits, throwMin: l.throwMin, throwMax: l.throwMax } });
  });
};

// One projector close to the town hall and far to the side, for the maps under Pixels. For run().
export const sideOn = ({ commit }) => commit((d) => {
  const p = d.projectors[0], v = [16, 2.5, -13]; d.projectors.length = 1; delete p.pattern; delete p.aimLock; Object.assign(d.settings, { mode: 'pixels', pixelUnit: 'mm', autoRange: true });
  Object.assign(p, { name: 'PJ 1', position: [-17, 2, 9], pan: Math.atan2(-v[0], -v[2]), tilt: Math.atan2(v[1], Math.hypot(v[0], v[2])), roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.4 });
});

// Library models side by side on the floor, fronts in line, each with its first lens, or the one named after a space. For run().
export const sideBySide = ({ A, commit, pjx }, list) => {
  for (const id of list) { const [m, lens] = id.split(' '); A.addProjector(pjx.findModel(m), lens); }
  commit((d) => {
    let x = 0;
    for (const p of d.projectors) { const b = p.hardware.body, o = p.body; x += b.width / 2; Object.assign(p, { pan: 0, tilt: 0, roll: 0, position: [x - o[0], b.height / 2 + (b.feet ?? 0) - o[1], b.depth / 2 - o[2]] }); x += b.width / 2 + 0.35; }
  });
  A.select([]);
};
