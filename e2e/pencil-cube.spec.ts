import { expect, test } from '@playwright/test';
import { freshPreset } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 } });

test('a tap with the Pencil on a face of the view cube goes to that view, though its tip never stands still; a drag still turns', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'a pen needs Chromium');
  await freshPreset(page); await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page), view = () => page.evaluate(() => (window as any).__pjx.app.vp.view.value);
  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const b = (await page.locator('.cube-stage').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  const face = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement).dataset.face, [x, y]);
  expect(face).toBeTruthy();
  expect(await page.locator('.cube-stage').evaluate((e) => getComputedStyle(e).touchAction)).toBe('none');
  await pen('mousePressed', x, y); for (let i = 0; i < 8; i++) await pen('mouseMoved', x + (i % 2 ? 0 : 1.5), y + (i % 2 ? 1 : 0)); await pen('mouseReleased', x, y);
  expect(await view()).toBe(face);
  await pen('mousePressed', x, y); await pen('mouseMoved', x + 6, y); await pen('mouseMoved', x + 30, y); await pen('mouseReleased', x + 30, y);
  expect(await view()).toBe('persp');
});
