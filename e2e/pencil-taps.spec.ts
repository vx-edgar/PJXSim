import { expect, test } from '@playwright/test';
import { freshPreset } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 } });

const picked = (page: any) => page.evaluate(() => (window as any).__pjx.app.store.selection.value.length);

test('a Pencil tap that the browser gives no click still counts, once; a drag or a hold does not', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); });
  // pointer events only, as Safari leaves them when it takes the tap for a hover
  const tap = (sel: string, { dx = 0, ms = 0 } = {}) => page.evaluate(async ([s, dx, ms]) => {
    const el = document.querySelector(s as string)!, r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const send = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'pen', isPrimary: true, clientX: x, clientY: y }));
    send('pointerdown', x); if (ms) await new Promise((d) => setTimeout(d, ms as number)); send('pointerup', x + (dx as number)); await new Promise((d) => setTimeout(d, 250));
  }, [sel, dx, ms] as const);
  await tap('.tree .row-main', { dx: 30 }); expect(await picked(page)).toBe(0);
  await tap('.tree .row-main', { dx: 5 }); expect(await picked(page)).toBe(1);
  const menu = page.locator('.menu > .btn[aria-expanded]').first(); await menu.evaluate((e) => { e.id = 'one-menu'; });
  await tap('#one-menu', { ms: 450 }); await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await tap('#one-menu'); await expect(menu).toHaveAttribute('aria-expanded', 'true'); // opened, not opened and closed
  // a real Pencil tap, with the browser's own click
  const cdp = await page.context().newCDPSession(page), b = (await menu.boundingBox())!;
  for (const type of ['mousePressed', 'mouseReleased'] as const) await cdp.send('Input.dispatchMouseEvent', { type, x: b.x + b.width / 2, y: b.y + b.height / 2, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'pen' });
  await page.waitForTimeout(300); await expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('Scene list: pointing at a row brings up no buttons by touch, a tap beside the name selects, one on the empty part selects nothing', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); });
  const row = page.locator('.tree .row').first(), lock = row.locator('[data-help="scene.lock"]'), b = (await lock.boundingBox())!, at = [b.x + b.width / 2, b.y + b.height / 2] as const;
  await page.mouse.move(...at); await expect(lock).toHaveCSS('opacity', '0');
  await page.touchscreen.tap(...at); expect(await picked(page)).toBe(1); await expect(lock).not.toHaveCSS('opacity', '0');
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.some((s: any) => s.locked))).toBe(false);
  const t = (await page.locator('.tree').boundingBox())!, last = (await page.locator('.tree .row').last().boundingBox())!;
  expect(t.y + t.height - last.y - last.height).toBeGreaterThan(20);
  await page.touchscreen.tap(t.x + t.width / 2, t.y + t.height - 8); expect(await picked(page)).toBe(0);
});

test('a double tap never zooms the page, a pinch on a panel still does', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  await freshPreset(page);
  expect(await page.locator('html').evaluate((e) => getComputedStyle(e).touchAction)).toBe('manipulation');
  const b = (await page.locator('.tree').boundingBox())!, cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.synthesizePinchGesture', { x: b.x + b.width / 2, y: b.y + b.height / 2, scaleFactor: 2 });
  expect(await page.evaluate(() => visualViewport!.scale)).toBeGreaterThan(1.3);
});
