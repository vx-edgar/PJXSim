// Home (Dashboard on screen): a side menu, and beside it the Continue card and the projects. The card leaves while the projects scroll.
import { test, expect, type Page } from '@playwright/test';
import { closeSettings, freshPreset, toolBtn } from './helpers';

const seed = async (page: Page, n: number) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate((n) => new Promise<void>((ok, no) => {
    const o = indexedDB.open('keyval-store'); o.onupgradeneeded = () => o.result.createObjectStore('keyval'); o.onerror = no;
    o.onsuccess = () => { const t = o.result.transaction('keyval', 'readwrite'); t.oncomplete = () => ok(); t.onerror = no;
      t.objectStore('keyval').put(Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Show ${i + 1}`, at: Date.now() - i * 9e7, projectors: 2, surfaces: 1 })), 'recent'); };
  }), n);
  await page.reload();
};
for (const [name, view] of [['computer', { width: 1920, height: 1080 }], ['tablet, upright', { width: 1024, height: 1366 }]] as const) test(`the big card leaves with the first scroll and is back at the top; menu and search stay (${name})`, async ({ page }) => {
  await page.setViewportSize(view); await seed(page, 30);
  const card = page.locator('.continue'), menu = page.locator('.home-side'), search = page.locator('.home-search'), last = page.getByText('Show 30', { exact: true });
  for (const way of ['Thumbnails', 'List']) {
    await page.getByRole('radio', { name: way }).click();
    const top = await card.boundingBox(); expect(top!.height).toBeGreaterThan(385);
    await expect(last).not.toBeInViewport();
    const side = await menu.boundingBox(); await expect(card).toHaveCSS('opacity', '1');
    await page.locator('.home-head').hover(); await page.mouse.wheel(0, 200); await expect.poll(() => card.evaluate((e) => +getComputedStyle(e).opacity)).toBeLessThan(0.8); // fades on its way out
    await page.mouse.wheel(0, 9000); await expect(last).toBeInViewport(); await expect(card).not.toBeInViewport(); await expect(search).toBeInViewport({ ratio: 1 }); expect(await menu.boundingBox()).toEqual(side);
    await page.mouse.wheel(0, -9000); await expect.poll(() => card.boundingBox()).toEqual(top); await expect(card).toHaveCSS('opacity', '1');
  }
});
test('in a low window all beside the menu scrolls, so the projects stay reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 560 }); await seed(page, 30);
  await page.locator('.home-head').hover(); await page.mouse.wheel(0, 9000);
  await expect(page.getByText('Show 30', { exact: true })).toBeInViewport();
});
test('the big card can leave when only one row is out of sight; with nothing out of sight nothing scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await seed(page, 7); const card = page.locator('.continue');
  await page.locator('.home-head').hover(); await page.mouse.wheel(0, 60); await expect(page.locator('.home-main')).toHaveClass(/scrolled/); await page.mouse.wheel(0, 2000); await expect(card).not.toBeInViewport();
  await page.mouse.wheel(0, -4000); await expect(card).toBeInViewport({ ratio: 1 });
  await seed(page, 3); await page.locator('.home-head').hover(); await page.mouse.wheel(0, 2000); await page.waitForTimeout(300); await expect(card).toBeInViewport({ ratio: 1 });
});
test('going to Home closes the project: nothing behind it, and Continue brings back the last state with its undo steps', async ({ page }) => {
  await freshPreset(page); const names = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.map((s: any) => s.name));
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Rename surface', (d: any) => { d.surfaces[0].name = 'Last state'; })); // not autosaved yet
  await toolBtn(page, 'Dashboard').click(); await expect.poll(names).toEqual([]); await expect(page.locator('.unsaved-dot.on')).toHaveCount(0);
  await page.waitForTimeout(1200); await toolBtn(page, 'Dashboard').dispatchEvent('click'); await expect(page.locator('.recent-open')).toHaveCount(0); // the empty one is not listed
  await page.locator('.continue').getByRole('button', { name: 'Open' }).click(); await expect.poll(names).toContain('Last state');
  await page.keyboard.press('Control+z'); expect(await names()).not.toContain('Last state');
});
test('rename a project on Home: on the big card, as a thumbnail and in the list', async ({ page }) => {
  await freshPreset(page); await page.waitForTimeout(1200); await page.reload(); // at start-up the last project is open behind Home
  const card = page.locator('.continue'), field = page.getByLabel('New name'), names = page.locator('.recent-open .recent-name');
  await card.getByRole('button', { name: 'Rename', exact: true }).click(); await expect(field).toBeFocused();
  await field.fill('Opera'); await field.click(); await field.press('Enter');
  await expect(card.locator('.continue-name')).toHaveText('Opera'); await expect(page.getByLabel('Project name')).toHaveValue('Opera'); // the open project too
  await card.getByRole('button', { name: 'Duplicate', exact: true }).click(); await expect(card).toContainText('Opera copy');
  await names.first().hover(); await page.getByRole('button', { name: 'Rename Opera', exact: true }).click(); await field.fill('Lost'); await field.press('Escape');
  await expect(names).toHaveText(['Opera']); await expect(page.locator('.home')).toBeVisible();
  await card.getByRole('button', { name: 'Rename', exact: true }).click(); await field.fill('  '); await field.press('Enter'); await expect(card).toContainText('Opera copy');
  await page.getByRole('radio', { name: 'List' }).click(); await names.first().hover();
  await page.getByRole('button', { name: 'Rename Opera copy' }).click(); await field.fill('Mall');
  await names.last().click(); // clicking away keeps the name, and opens what was clicked
  await expect(page.locator('.home')).toHaveCount(0);
  await toolBtn(page, 'Dashboard').click(); await names.filter({ hasText: 'Mall' }).click(); await expect(page.getByLabel('Project name')).toHaveValue('Mall');
});
for (const [name, view] of [['upright', { width: 1024, height: 1366 }], ['wide', { width: 1920, height: 800 }]] as const) test(`the picture on Home is cropped to fit, not stretched (${name})`, async ({ page }) => {
  await page.setViewportSize(view); await freshPreset(page);
  const off = await page.evaluate(async () => {
    const { vp } = (window as any).__pjx.app, load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const small = await load(vp.thumbnail()), full = await load(vp.screenshot()), w = Math.min(full.width, full.height * 1.6), h = w / 1.6;
    const px = (i: HTMLImageElement, ...from: [number, number, number, number]) => { const c = document.createElement('canvas'); c.width = 160; c.height = 100;
      const g = c.getContext('2d')!; g.drawImage(i, ...from, 0, 0, 160, 100); return g.getImageData(0, 0, 160, 100).data; };
    const a = px(small, 0, 0, small.width, small.height), diff = (b: Uint8ClampedArray) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    return { cropped: diff(px(full, (full.width - w) / 2, (full.height - h) / 2, w, h)), stretched: diff(px(full, 0, 0, full.width, full.height)) };
  });
  expect(off.cropped).toBeLessThan(off.stretched / 2);
});
test('Home is resized by its edges and corner, remembers the size, and hides the stage behind it', async ({ page }) => {
  await seed(page, 30); const home = page.locator('.home'), box = async () => (await home.boundingBox())!;
  const drag = async (side: string, x: number, y: number) => { const b = (await page.locator(`.home-edge.${side}`).boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(x, y, { steps: 4 }); await page.mouse.up(); };
  await expect(page.locator('.home-backdrop')).toHaveCSS('background-color', 'rgb(12, 12, 12)');
  const first = await box(); expect(first.width).toBe(1120);
  await drag('e', 1320, 450); expect(await box()).toMatchObject({ width: 1200, height: first.height }); // centred: both sides move; the pointer ends outside, and Home stays
  await drag('se', 1100, 750); expect(await box()).toMatchObject({ width: 760, height: 600 });
  await page.reload(); await expect(home).toBeVisible(); expect(await box()).toMatchObject({ width: 760, height: 600 });
  await drag('se', 725, 455); expect(await box()).toMatchObject({ width: 560, height: 420 });
  await page.locator('.home-edge.se').dblclick(); expect(await box()).toEqual(first);
  await page.mouse.click(20, 450); await expect(home).toHaveCount(0); // a click beside it still closes it
});
test('what is inside Home follows its size: the menu on the left, on top when narrow, projects in sight when low', async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 }); await seed(page, 30);
  const size = async (w: number, h: number) => { await page.evaluate(([w, h]) => localStorage.setItem('pjx:home-size', JSON.stringify({ w, h })), [w, h]); await page.reload(); await expect(page.locator('.recent-open').first()).toBeVisible(); };
  const at = async (s: string) => (await page.locator(s).first().boundingBox())!;
  await size(1500, 900); let menu = await at('.home-side'), card = await at('.continue'); expect(menu.x + menu.width).toBeLessThanOrEqual(card.x); expect(card.y).toBeLessThan(menu.y + 40);
  await expect(page.getByRole('tab', { name: 'On this device' })).toContainText('30');
  await size(700, 900); menu = await at('.home-side'); card = await at('.continue'); expect(menu.y + menu.height).toBeLessThanOrEqual(card.y);
  for (const [w, h] of [[896, 900], [896, 640], [1300, 560], [620, 700], [560, 420]] as const) {
    await size(w, h); if (h > 500) await expect(page.locator('.recent-open').first()).toBeInViewport({ ratio: 0.5 });
    expect(await page.locator('.home').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  }
});
test('Home says how many options a project has, also for one saved before that was kept', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Options', (d: any) => { d.layers.push({ id: 'b', name: 'B', stage: {} }, { id: 'c', name: 'C', stage: {} }); }));
  await toolBtn(page, 'Dashboard').click(); await expect(page.locator('.continue')).toContainText('3 options');
  await page.evaluate(() => new Promise<void>((ok) => { const o = indexedDB.open('keyval-store'); o.onsuccess = () => { const s = o.result.transaction('keyval', 'readwrite').objectStore('keyval'), g = s.get('recent');
    g.onsuccess = () => { for (const r of g.result) delete r.options; s.put(g.result, 'recent').onsuccess = () => ok(); }; }; }));
  await page.reload(); await expect(page.locator('.continue')).toContainText('3 options');
});
test('Settings on Home: opens over Home, and closing it (also after the guide) comes back to Home', async ({ page }) => {
  await seed(page, 3); const home = page.getByRole('dialog', { name: 'Dashboard' }), settings = page.getByRole('dialog', { name: 'Settings' });
  const open = () => home.getByRole('button', { name: 'Settings' }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/home.png` });
  await open(); await expect(settings).toBeVisible(); await expect(home).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/settings.png` });
  await settings.getByRole('tab', { name: 'Working' }).click(); await settings.getByRole('button', { name: /^Snapping/ }).click();
  await expect(settings.getByLabel('Default move snap')).toBeVisible(); await expect(settings.getByText('Use in this project')).toHaveCount(0); // no project is open yet
  await page.keyboard.press('F1'); await page.getByRole('button', { name: 'Back to PJxSim' }).or(page.getByRole('button', { name: /close/i })).first().click(); await expect(settings).toBeVisible();
  await closeSettings(page); await expect(home).toBeVisible();
  await home.getByRole('button', { name: 'Empty project' }).click(); await toolBtn(page, 'Settings').click(); await expect(settings).toBeVisible();
  await closeSettings(page); await expect(home).toHaveCount(0); // from a project: back to the project
});
