// Copy in one zone or design option, paste in another: by keys and right-click on a computer, by touch on an iPad.
import { test, expect, type Page } from '@playwright/test';
import { count, freshPreset } from './helpers';

const newZone = async (page: Page) => { await page.locator('.topbar').getByRole('button', { name: /^Zone/ }).click(); await page.getByRole('menuitem', { name: 'New empty zone' }).click(); };
const first = (page: Page) => page.evaluate(() => { const x = (window as any).__pjx.app.store.project.value.projectors[0]; return { name: x.name as string, at: x.position as number[] }; });
const row = (page: Page, name: string) => page.locator('.tree').getByRole('treeitem').filter({ hasText: name }).first();
const paste = (page: Page) => page.getByRole('menuitem', { name: /^Paste/ });

test('computer: keys and the right-click menu paste in another option and zone, on the same spot', async ({ page }) => {
  await freshPreset(page); const was = await first(page);
  await row(page, was.name).locator('.row-main').click(); await page.keyboard.press('ControlOrMeta+c');
  await newZone(page); expect(await count(page, 'Projectors')).toBe(0);
  await page.keyboard.press('ControlOrMeta+v'); await expect.poll(() => count(page, 'Projectors')).toBe(1);
  expect((await first(page)).at).toEqual(was.at);
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.inView())).not.toBe(false);
  await page.keyboard.press('ControlOrMeta+v'); await expect.poll(() => count(page, 'Projectors')).toBe(2); // beside the first, not hidden in it
  expect(await page.evaluate(() => { const [a, b] = (window as any).__pjx.app.store.project.value.projectors; return b.position[0] - a.position[0]; })).toBeCloseTo(0.5);
  // another option of this zone, by a right-click on the empty list
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Option', (d: any) => { d.layers.push({ id: 'opt-b', name: 'Option B' }); }));
  await page.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await page.getByRole('menuitemradio', { name: 'Option B' }).or(page.getByRole('menuitem', { name: 'Option B' })).first().click();
  await expect.poll(() => count(page, 'Projectors')).toBe(0);
  await page.locator('.tree').click({ button: 'right', position: { x: 60, y: 120 } });
  await expect(page.getByRole('menuitem', { name: /^Delete/ })).toHaveCount(0); await paste(page).click();
  await expect.poll(() => count(page, 'Projectors')).toBe(1); expect((await first(page)).at).toEqual(was.at);
  await expect(page.locator('.outliner').getByRole('button', { name: 'Paste' })).toHaveCount(0); // the button is for touch
});

test.describe('iPad', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1194, height: 790 } });
  test('Copy in the list shows a Paste button; holding the empty list or the empty stage pastes too', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touches need Chromium');
    await freshPreset(page); const was = await first(page), button = page.locator('.outliner').getByRole('button', { name: 'Paste', exact: true });
    const cdp = await page.context().newCDPSession(page);
    const hold = async (x: number, y: number) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await expect(button).toHaveCount(0);
    const r = (await row(page, was.name).locator('.row-name').boundingBox())!;
    await hold(r.x + 10, r.y + 5); await page.getByRole('menuitem', { name: /^Copy/ }).tap();
    await expect(button).toBeVisible(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/1-copied.png` });
    await newZone(page); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/2-empty-zone.png` });
    await button.tap(); await expect.poll(() => count(page, 'Projectors')).toBe(1); expect((await first(page)).at).toEqual(was.at);
    if (process.env.SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${process.env.SHOTS}/3-pasted.png` }); }
    const t = (await page.locator('.tree').boundingBox())!;
    await hold(t.x + 60, t.y + t.height - 60); await paste(page).tap(); await expect.poll(() => count(page, 'Projectors')).toBe(2);
    const v = (await page.locator('.view-pad').boundingBox())!;
    await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
    await hold(v.x + 60, v.y + v.height - 90); await expect(page.locator('.action-ring').getByRole('menuitem', { name: 'Paste' })).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/4-ring.png` });
    await page.locator('.action-ring').getByRole('menuitem', { name: 'Paste' }).tap(); await expect.poll(() => count(page, 'Projectors')).toBe(3);
  });
});
