// Helpers for shots.mjs: open the app, set up a scene, and take a cropped picture with numbered marks.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

export const IMG = process.env.OUT ?? fileURLToPath(new URL('../../public/guide/img/', import.meta.url));
export const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const URL_ = process.env.APP ?? 'http://localhost:4173/?debug';

export async function launch() {
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}

export class Shots {
  constructor(page) { this.page = page; }
  static async open(browser, { width = 1600, height = 760, panes, touch = false, init } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, hasTouch: touch, isMobile: touch, acceptDownloads: true, locale: 'en-GB' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    if (panes) await page.addInitScript((p) => localStorage.setItem('pjx:panes', JSON.stringify(p)), panes); // side panels wide = the bars wrap
    if (touch) await page.addInitScript(() => localStorage.getItem('pjx:defaults') ?? localStorage.setItem('pjx:defaults', '{"padStyle":"classic"}')); // the chapters show Classic
    if (init) await page.addInitScript(init);
    page.setDefaultTimeout(8000);
    await page.goto(URL_);
    await page.waitForFunction(() => !!window.__pjx, null, { timeout: 30_000 });
    return new Shots(page);
  }
  wait(ms = 700) { return this.page.waitForTimeout(ms); }
  // Run code in the page with the app, its actions and the project's store.
  run(fn, arg) { return this.page.evaluate(([src, a]) => { const { app } = window.__pjx; return (0, eval)(`(${src})`)({ app, A: app.actions, P: () => app.store.project.value, vp: app.vp, commit: (f) => app.store.commit('Set up', f), pjx: window.__pjx }, a); }, [fn.toString(), arg]); }
  async preset(kind = 'Flat wall', { place = true } = {}) {
    await this.page.getByRole('button', { name: 'From a preset' }).click();
    if (kind !== 'Flat wall') await this.page.locator('.modal, dialog, [role=dialog]').getByText(kind, { exact: true }).first().click();
    if (!place) await this.page.getByLabel('Place projectors for me').uncheck();
    await this.page.getByRole('button', { name: 'Create project' }).click();
    await this.wait(1200);
  }
  async open(file) {
    const [c] = await Promise.all([this.page.waitForEvent('filechooser'), this.page.getByRole('button', { name: 'Open a project file' }).click()]);
    await c.setFiles(file); await this.wait(2500);
  }
  tool(name) { return this.page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true }); }
  // an item of the File menu, which opens first
  async file(name) { const item = this.page.getByRole('menuitem', { name, exact: true }); if (!await item.count()) await this.tool('File').click(); return item; }
  // a row under "From the library" in the Add tab
  async lib(name) { await this.page.getByRole('tab', { name: 'Add' }).click(); const row = this.page.locator('.library').getByRole('button', { name, exact: true }); if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); await row.evaluate((e) => e.scrollIntoView({ block: 'start' })); await this.wait(400); }
  mode(name) { return this.page.locator('.viewbar .modes button').filter({ hasText: name }).dispatchEvent('click'); } // also when a narrow bar shows the list
  view(name) { return this.page.locator('.viewbar').getByRole('button', { name }); }
  insp() { return this.page.locator('.inspector'); }
  // Camera in the app's own axes (Z up): where it stands and what it looks at.
  cam(pos, target) { return this.run(({ vp }, [p, t]) => { vp.setView('persp'); const c = ([x, y, z]) => [x, z, -y]; vp.camera.position.set(...c(p)); vp.orbit.target.set(...c(t)); vp.orbit.update(); vp.invalidate(); }, [pos, target]).then(() => this.wait()); }
  // Slide the picture: metres to the right and up on screen that the camera moves.
  pan(right, up = 0) { return this.run(({ vp }, [r, u]) => { const c = vp.camera, v = c.position.clone().set(r, u, 0).applyQuaternion(c.quaternion); c.position.add(v); vp.orbit.target.add(v); vp.orbit.update(); vp.invalidate(); }, [right, up]).then(() => this.wait()); }
  select(...names) { return this.run(({ A, P }, ns) => { const p = P(); const all = [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors, ...p.instances, ...p.measurements]; A.select(ns.map((n) => all.find((x) => x.name === n)?.id).filter(Boolean)); }, names).then(() => this.wait(400)); }
  // Where a point of the scene (Z up) is on the page.
  at(p) { return this.run(({ vp }, [x, y, z]) => { const c = vp.camera, r = vp.pad.getBoundingClientRect(); c.updateMatrixWorld(); const v = c.position.clone().set(x, z, -y).project(c); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, p); }
  row(name) { return this.page.locator('.outliner .row', { has: this.page.getByText(name, { exact: true }) }).first(); }
  section(name) { return this.page.locator(`.inspector [data-section="${name}"]`); }
  // Show only these inspector sections open, the first of them at the top.
  async sections(...names) {
    const fold = this.insp().locator('.fold-all'); if (await fold.getAttribute('aria-label') === 'Collapse all sections') await fold.click(); // then all open together: opening them one by one would shut the others
    await fold.click(); await this.wait(150);
    await this.page.evaluate((ns) => { document.querySelectorAll('.inspector [data-section]').forEach((d) => { d.open = ns.includes(d.dataset.section); }); document.querySelector(`.inspector [data-section="${ns[0]}"]`)?.scrollIntoView(); }, names);
    await this.wait(300);
  }
  // Move the mouse out from a scene point until the handle of that axis (the app's own X, Y, Z) is under it.
  async handle(axis, from, dir) {
    for (let t = 0.05; t < 6; t += 0.05) {
      const [x, y] = await this.at(from.map((v, i) => v + dir[i] * t)); await this.page.mouse.move(x, y);
      if (await this.page.evaluate(() => window.__pjx.handles.axis) === axis) return [x, y];
    }
    throw new Error(`no ${axis} handle`);
  }
  box(l) { return (typeof l === 'string' ? this.page.locator(l).first() : l.first()).boundingBox(); }
  // clip: a locator / selector, a list of them (their union), or {x, y, width, height}. marks: [target, number, side?] puts a
  // numbered dot on a control ('l' left, 'r' right, 't' top, 'b' bottom, 'c' centre); [target] alone draws a box round it.
  async shot(name, { clip, pad = 0, marks = [], mouse } = {}) {
    const { page } = this, vp = page.viewportSize();
    if (mouse) await page.mouse.move(...mouse); else if (mouse !== null) await page.mouse.move(vp.width / 2, 3);
    await this.wait(450);
    let r = null;
    if (Array.isArray(clip)) {
      const bs = (await Promise.all(clip.map((c) => this.box(c)))).filter(Boolean);
      const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
      r = { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y };
    } else if (clip) r = typeof clip === 'string' || clip.first ? await this.box(clip) : clip;
    if (r && pad) r = { x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad };
    if (r) { const x = Math.max(0, r.x), y = Math.max(0, r.y); r = { x, y, width: Math.min(vp.width, r.x + r.width) - x, height: Math.min(vp.height, r.y + r.height) - y }; }
    const ms = [];
    for (const [t, n, side = 'l'] of marks) {
      const b = t.width !== undefined && !t.first ? t : Array.isArray(t) ? { x: t[0], y: t[1], width: 0, height: 0 } : await this.box(t);
      if (!b) { console.log(`  ${name}: no target for mark ${n ?? 'box'}`); continue; }
      ms.push({ b, n, side });
    }
    await page.evaluate(([ms, r]) => {
      const host = document.createElement('div'); host.id = 'shot-marks'; host.style.cssText = 'position:fixed;inset:0;z-index:99999;pointer-events:none';
      for (const { b, n, side } of ms) {
        const e = document.createElement('div');
        if (n === undefined) e.style.cssText = `position:absolute;left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 4}px;height:${b.height + 4}px;border:2px solid #ffb020;border-radius:6px`;
        else {
          let x = side === 'l' ? b.x - 13 : side === 'r' ? b.x + b.width + 13 : b.x + b.width / 2, y = side === 't' ? b.y - 4 : side === 'b' ? b.y + b.height + 4 : b.y + b.height / 2;
          if (r) { x = Math.min(Math.max(x, r.x + 12), r.x + r.width - 12); y = Math.min(Math.max(y, r.y + 12), r.y + r.height - 12); }
          e.textContent = n; e.style.cssText = `position:absolute;left:${x - 11}px;top:${y - 11}px;width:22px;height:22px;border-radius:50%;background:#ffb020;color:#111;font:700 13px/22px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #111`;
        }
        host.append(e);
      }
      document.body.append(host);
    }, [ms, r]);
    await page.screenshot({ path: `${IMG}/${name}.jpg`, type: 'jpeg', quality: 82, ...(r ? { clip: r } : {}) });
    await page.evaluate(() => document.getElementById('shot-marks')?.remove());
    console.log(name);
  }
}
