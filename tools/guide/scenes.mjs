// The scenes the pictures are taken in.
import { launch, Shots, here } from './lib.mjs';

const TOWN = here('town-hall.pjx');
export const VIEW = '.viewport-wrap', DIALOG = '.dialog';
export const wide = { width: 1700, height: 860 }, bars = { width: 1720, height: 760, panes: { left: 380, right: 520 } }, tall = { width: 1600, height: 1000 };
let browser;
export const start = async () => { browser = await launch(); return browser; };
export const blank = (size) => Shots.open(browser, size);
export const flat = async (size, o) => { const s = await Shots.open(browser, size); await s.preset('Flat wall', o); return s; };
export const empty = async (size) => { const s = await Shots.open(browser, size); await s.page.getByRole('button', { name: 'Empty project' }).click(); await s.wait(); return s; };
export const town = async (size, view = 'From the square') => { const s = await Shots.open(browser, size); await s.open(TOWN); if (view) await goView(s, view); return s; };
export const goView = (s, name) => s.run(({ A, P }, n) => A.goToView(P().views.find((v) => v.name === n).id), name).then(() => s.wait(1800));
export const plainTown = async (size, view) => { const s = await town(size, view); await s.run(({ commit }) => commit((d) => { d.projectors.forEach((p) => { delete p.pattern; }); d.settings.blend = false; })); await s.wait(1500); return s; };

