import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings, closeSettings } from './helpers';

const titles = (page: Page, list = '.inspector [data-section]') => page.locator(list).evaluateAll((els) => els.filter((e) => e.getClientRects().length)
  .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((e) => (e as HTMLElement).dataset.section));
const select = (page: Page, kind: 'projectors' | 'surfaces', n = 0) => page.evaluate(([k, i]) => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value[k][i].id]); }, [kind, n] as const);
async function drag(page: Page, from: string, to: string) {
  const a = page.locator(from), b = page.locator(to);
  await a.scrollIntoViewIfNeeded();
  const p = (await a.boundingBox())!, q = (await b.boundingBox())!;
  await page.mouse.move(p.x + 40, p.y + p.height / 2); await page.mouse.down();
  await page.mouse.move(p.x + 40, p.y - 20, { steps: 3 }); await page.mouse.move(q.x + 40, q.y + 3, { steps: 5 });
}

test.use({ storageState: { cookies: [], origins: [] } }); // the sections as a person first gets them

test('the inspector is an accordion, the scene list is grouped by type', async ({ page }) => {
  await freshPreset(page);
  await select(page, 'projectors');
  const open = () => page.locator('.inspector [data-section][open]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.section));
  const title = (s: string) => page.locator(`.inspector [data-section="${s}"] summary`);
  expect(await open()).toEqual(['Lens']);
  await title('Position').click(); await expect.poll(open).toEqual(['Position']); // one at a time
  await select(page, 'surfaces'); expect(await open()).toEqual(['Surface']);
  await select(page, 'projectors'); await expect.poll(open).toEqual(['Position']); // kept for this kind of item
  await title('Position').click(); await expect.poll(open).toEqual([]);
  await page.getByRole('button', { name: 'Expand all sections' }).click();
  await expect.poll(async () => (await open()).length).toBe((await titles(page)).length);
  await title('Light').click(); await expect.poll(async () => (await open()).includes('Light')).toBe(false); // open: a click shuts just that one
  await title('Light').click(); await expect.poll(open).toEqual(['Light']);

  const heads = page.locator('.tree-head');
  await expect(heads.first()).toContainText('Projectors'); await expect(heads.nth(1)).toContainText('Surfaces');
  await page.getByRole('button', { name: 'Filter by type or folder' }).click();
  await page.getByLabel('Show only this type').selectOption('surface');
  await expect(heads).toHaveCount(1); await expect(heads).toContainText('Surfaces');
  await page.getByRole('button', { name: 'Filter by type or folder' }).click(); // closing the lists clears them
  await expect(heads).toHaveCount(2);
});

test('the scene list closes and opens every folder at once', async ({ page }) => {
  await freshPreset(page);
  const all = page.locator('[data-help="scene.foldAll"]'), rows = page.locator('.tree [role=treeitem]');
  await expect(all).toBeDisabled(); // no folders yet
  await page.evaluate(() => { const { actions, store } = (window as any).__pjx.app; // a group inside a group
    actions.select([store.project.value.projectors[0].id]); actions.addNode('group'); actions.addNode('group'); });
  const n = await rows.count(), shut = page.locator('.tree [aria-expanded=false]');
  await expect(page.locator('.tree [aria-expanded=true]')).toHaveCount(2);
  await all.click(); await expect(rows).toHaveCount(n - 2); await expect(shut).toHaveCount(1);
  await page.getByRole('button', { name: 'Expand all folders' }).click();
  await expect(rows).toHaveCount(n); await expect(shut).toHaveCount(0);
  await page.getByLabel('Filter the scene list').fill('a'); await expect(all).toBeDisabled(); // a filter shows every match
});

test('inspector sections: drag, keep, fold, set in Settings, reset', async ({ page }) => {
  await freshPreset(page);
  await select(page, 'projectors');
  await page.locator('.inspector').getByRole('button', { name: 'Collapse all sections' }).click();
  const builtIn = await titles(page);
  expect(builtIn).toEqual(await page.evaluate(() => (window as any).__pjx.SECTIONS.projector)); // nothing missing from the list
  const sec = (s: string) => `.inspector [data-section="${s}"]`;

  // Escape cancels; a finished drag moves the section and does not fold or open it
  await drag(page, `${sec('Light')} summary`, sec('Projector'));
  await expect(page.locator(sec('Projector'))).toHaveClass(/drop-before/);
  await page.keyboard.press('Escape'); await page.mouse.up();
  expect(await titles(page)).toEqual(builtIn);
  await expect(page.locator(sec('Light'))).not.toHaveAttribute('open');
  await drag(page, `${sec('Light')} summary`, sec('Projector')); await page.mouse.up();
  expect(await titles(page)).toEqual(['Light', ...builtIn.filter((s) => s !== 'Light')]);
  await expect(page.locator(sec('Light'))).not.toHaveAttribute('open');
  await page.locator(`${sec('Light')} summary`).click();
  await expect(page.locator(sec('Light'))).toHaveAttribute('open');

  // the keyboard moves it too, and surfaces keep their own order
  await page.locator(`${sec('Light')} summary`).focus(); await page.keyboard.press('Alt+ArrowDown');
  expect((await titles(page)).slice(0, 2)).toEqual(['Projector', 'Light']);
  await select(page, 'surfaces');
  expect((await titles(page)).slice(0, 2)).toEqual(['Surface', 'Geometry']);

  // Settings shows the same order; dragging and Open there change the inspector, also after a reload
  await select(page, 'projectors');
  await openSettings(page, 'Inspector sections');
  const rows = '.section-list [data-section]';
  await expect(page.locator(rows).first()).toBeVisible(); // the window loads when first opened
  expect((await titles(page, rows)).slice(0, 3)).toEqual(['Projector', 'Light', 'Lens']);
  expect(await page.evaluate(() => [...document.querySelectorAll('.dialog [data-help], .dialog button, .dialog select, .dialog input')].filter((e) => !(window as any).__pjx.helpFor(e)?.known).length)).toBe(0);
  await page.locator('.set-page').evaluate((e) => { e.scrollTop = 1e4; }); // a drag that starts at the edge scrolls the list
  await drag(page, `.section-list [data-section="Duplicate"]`, `.section-list [data-section="Projector"]`); await page.mouse.up();
  await page.getByRole('checkbox', { name: 'Lens starts open' }).uncheck();
  await page.getByRole('checkbox', { name: 'Light starts open' }).check();
  await page.waitForTimeout(800); // autosave
  await page.reload();
  await page.locator('.home').locator('[data-help="home.continue"]').click();
  await select(page, 'projectors');
  expect((await titles(page)).slice(0, 4)).toEqual(['Duplicate', 'Projector', 'Light', 'Lens']);
  await expect(page.locator(sec('Lens'))).not.toHaveAttribute('open');
  await expect(page.locator(sec('Light'))).toHaveAttribute('open');

  await openSettings(page, 'Inspector sections');
  await page.getByRole('button', { name: 'Reset these sections' }).click();
  expect(await titles(page, rows)).toEqual(builtIn);
  await closeSettings(page);
  await expect(page.locator(sec('Lens'))).toHaveAttribute('open');
});

test('every section of every kind of item is in the built-in list', async ({ page }) => {
  await freshPreset(page);
  const check = async (kind: string) => {
    const [seen, all] = await Promise.all([titles(page), page.evaluate((k) => (window as any).__pjx.SECTIONS[k] as string[], kind)]);
    expect(seen.length, kind).toBeGreaterThan(3);
    expect(all.filter((s) => seen.includes(s)), kind).toEqual(seen);
  };
  const act = (fn: string) => page.evaluate((f) => { const a = (window as any).__pjx.app; new Function('a', 'p', f)(a, a.store.project.value); }, fn);
  await select(page, 'surfaces'); await check('surface');
  await act('a.actions.select(p.projectors.slice(0, 2).map((x) => x.id))'); await check('multi');
  await act('a.actions.addNode("group")'); await check('group');
  await act('a.actions.makeComponent()'); await check('component');
  await act('a.actions.addSeat()'); await check('seat');
  await act('a.actions.addSurface("truss-tower")'); await check('surface');
  for (const e of ['line', 'circle', 'mirror']) { await select(page, 'projectors'); await act(`a.actions.addEffector("${e}")`); await check('effector'); }
  await act('a.store.commit("m", (d) => { d.measurements.push({ id: "m1", a: [0, 0, 0], b: [1, 0, 0] }); }); a.actions.select(["m1"])'); await check('measurement');
});
