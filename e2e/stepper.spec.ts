import { expect, test, type Locator, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const px = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].position[0] as number);

for (const touch of [true, false]) test.describe(touch ? 'tablet' : 'mouse', () => {
  test.use({ isMobile: touch, hasTouch: touch, viewport: { width: 1194, height: 790 } });
  test('the arrows and a drag in the field change the value', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
    const field = page.getByRole('group', { name: 'Position' }).or(page.locator('[data-section=Position]')).locator('input.field[type=number]').first();
    await field.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const small = (await field.boundingBox())!, next = page.locator('[data-section=Position] input.field[type=number]').nth(1), nextWas = (await next.boundingBox())!;
    await (touch ? field.tap() : field.click());
    const up = page.locator('.stepper').getByRole('button', { name: 'Up' }), was = await px(page);
    await expect(up).toBeVisible();
    const tall = (await field.boundingBox())!.height; if (touch) expect(tall).toBeGreaterThan(small.height * 1.3); else expect(tall).toBe(small.height); // bigger on a tablet only (Edgar)
    expect(await next.boundingBox()).toEqual(nextWas); // nothing around it moves
    expect(await page.evaluate(() => { // the arrows cover no other field
      const s = document.querySelector('.stepper')!.getBoundingClientRect();
      return [...document.querySelectorAll('.inspector input, .inspector button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top; }).map((e) => e.outerHTML.slice(0, 150));
    })).toEqual([]);

    await (touch ? up.tap() : up.click()); await expect.poll(() => px(page)).toBeCloseTo(was + 1, 1);
    if (touch) await expect(field).not.toBeFocused(); else await expect(field).toBeFocused(); // no keyboard at the first tap
    const by = page.locator('.stepper .by'); if (touch) { await by.tap(); await expect(by).toHaveText('0.1'); } else await page.keyboard.down('Control'); // fine steps

    const b = (await up.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (touch) {
      const cdp = await page.context().newCDPSession(page), send = (type: string, ...p: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
      await send('touchStart', [x, y]); for (let i = 1; i <= 6; i++) await send('touchMove', [x, y - i * 5]); await send('touchEnd');
    } else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 30, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Control'); }
    await expect.poll(() => px(page)).toBeCloseTo(was + 1.5, 1);
    await page.waitForTimeout(50);
    await page.evaluate(() => (window as any).__pjx.app.store.undo()); expect(await px(page)).toBeCloseTo(was + 1, 1); // the drag is one undo step

    if (touch) { await field.tap(); await expect(field).toBeFocused(); await expect(up).toBeVisible(); } // the second tap types
    await field.blur(); await expect(page.locator('.stepper')).toHaveCount(0);
    expect(await field.boundingBox()).toEqual(small);
    await page.evaluate(() => (window as any).__pjx.app.store.undo()); expect(await px(page)).toBeCloseTo(was, 3);

    // in the field itself: up for more with a mouse, sideways with a finger, Shift = 10 each; the field doesn't keep the focus (no keyboard on a tablet)
    const fx = small.x + 10, fy = small.y + small.height / 2;
    if (touch) {
      const cdp = await page.context().newCDPSession(page), send = (type: string, ...p: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
      await send('touchStart', [fx, fy]); for (let i = 1; i <= 12; i++) await send('touchMove', [fx + i * 5, fy]); await send('touchEnd');
      await expect.poll(() => px(page)).toBeGreaterThan(was + 0.5); // steps of 0.1 are still picked
      await field.tap(); await expect(up).toBeVisible(); const at = await px(page); // the big field takes a drag in any direction
      await send('touchStart', [fx, fy]); for (let i = 1; i <= 6; i++) await send('touchMove', [fx, fy + i * 5]); await send('touchEnd');
      await expect.poll(() => px(page)).toBeCloseTo(at - 0.5, 1); await expect(up).toBeVisible();
    } else {
      await field.click(); await field.press('ControlOrMeta+a'); // selected digits must not be dragged as text
      await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(fx + 60, fy, { steps: 6 }); expect(await px(page)).toBeCloseTo(was, 3); await page.mouse.move(fx + 60, fy - 30, { steps: 6 }); await page.mouse.up();
      await expect.poll(() => px(page)).toBeCloseTo(was + 5, 1);
      await page.keyboard.down('Shift'); await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(fx, fy + 6, { steps: 3 }); await page.mouse.up(); await page.keyboard.up('Shift');
      await expect.poll(() => px(page)).toBeCloseTo(was - 5, 1);
    }
    await expect(field).not.toBeFocused(); await expect(field).toHaveValue(String(+(await px(page)).toFixed(3)));
  });
});

test.describe('tablet held upright', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 820, height: 1106 } });
  test('the arrows leave the next field free', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
    const f = page.locator('[data-section=Position] input.field[type=number]');
    await f.nth(1).tap(); await expect(page.locator('.stepper')).toBeVisible();
    await f.nth(2).tap(); await expect(f.nth(2)).toHaveClass(/big/); await expect(f.nth(1)).not.toHaveClass(/big/);
    await page.locator('.view-pad').tap({ position: { x: 30, y: 200 } }); await expect(page.locator('.stepper')).toHaveCount(0);
  });
});

test('the plain number fields step by their own step and stay in range', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: 'Snap', exact: true }).click();
  const snap = page.getByLabel('Snap angle in degrees'); await snap.fill('5'); await snap.press('Enter'); await snap.focus();
  const s = page.locator('.stepper'); await expect(s.locator('.by')).toHaveCount(0);
  await s.getByRole('button', { name: 'Up' }).click(); await expect(snap).toHaveValue('10');
  for (let i = 0; i < 3; i++) await s.getByRole('button', { name: 'Down' }).click();
  await expect(snap).toHaveValue('1');
});

test.describe('scrolling the inspector by finger', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 1194, height: 790 } });
  test('it stays still while a value changes; a quick swipe still scrolls', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
    await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' }); // as in Safari
    const cdp = await page.context().newCDPSession(page), send = (type: string, ...p: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
    const drag = async (l: Locator, path: [number, number][], hold = 0) => { // did the value change, did the panel move
      await l.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(150);
      const top = async () => (await l.boundingBox())!.y; // lines may come and go above it: where it stands on the screen counts
      const b = (await l.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2, was = [await l.inputValue(), await top()] as const;
      await send('touchStart', [x, y]); await page.waitForTimeout(hold);
      for (const [mx, my] of path) { await send('touchMove', [x + mx, y + my]); await page.waitForTimeout(16); }
      await send('touchEnd'); await page.waitForTimeout(500);
      return { changed: (await l.inputValue()) !== was[0], scrolled: Math.abs((await top()) - was[1]) > 2 };
    };
    const up = Array.from({ length: 12 }, (_, i): [number, number] => [0, -8 * (i + 1)]), field = page.getByLabel('Tilt').first(), still = { changed: true, scrolled: false };
    expect(await drag(field, up), 'quick swipe').toEqual({ changed: false, scrolled: true });
    expect(await drag(field, up, 300), 'hold, then up').toEqual(still);
    expect(await drag(field, [[8, 0], [20, 0], [30, 0], ...up.map(([, y]): [number, number] => [40, y])]), 'sideways, then up').toEqual(still);
    expect(await drag(page.getByRole('slider', { name: 'Shift vertical' }), [[10, 0], [30, 0], ...up.map(([, y]): [number, number] => [40, y])]), 'slider').toEqual(still);
    expect(await drag(field, up), 'the lock is off again').toEqual({ changed: false, scrolled: true });
  });
});
