import { expect, test, type Page } from '@playwright/test';
import { freshPreset, report } from './helpers';

const prj = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0]);
const pick = (page: Page) => page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });

test('lens shift: a reset button beside each slider', async ({ page }) => {
  await freshPreset(page); await pick(page);
  for (const [name, key] of [['Reset shift horizontal', 'shiftH'], ['Reset shift vertical', 'shiftV']]) {
    const b = page.getByRole('button', { name });
    await expect(b).toBeDisabled();
    await page.evaluate((k) => { const { app } = (window as any).__pjx; app.store.commit('x', (d: any) => { d.projectors[0][k] = 5; }); }, key);
    await b.click(); expect((await prj(page))[key]).toBe(0); await expect(b).toBeDisabled();
  }
});

test('split view: X-ray, Beams and Boxy under each view change that view only', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.setLayout('four'); });
  await expect(page.locator('.pane-look')).toHaveCount(4);
  await expect(page.locator('.viewbar').getByRole('button', { name: 'X-ray' })).toHaveCount(0);
  // the pixels of each view, without the buttons
  const shots = async () => { await page.waitForTimeout(700); const rects = await page.evaluate(() => (window as any).__pjx.app.vp.paneRects());
    const url = await page.evaluate(() => (window as any).__pjx.app.vp.screenshot()), out: string[] = [];
    for (const r of rects) out.push(await page.evaluate(async ({ url, r }) => { const i = new Image(); i.src = url; await i.decode(); const k = i.width / document.querySelector('.viewport-host')!.clientWidth, c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
      c.getContext('2d')!.drawImage(i, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, r.w, r.h); return c.toDataURL(); }, { url, r }));
    return out; };
  const top = page.getByRole('group', { name: 'Look of view 1' });
  let was = await shots();
  for (const n of ['X-ray', 'Beams', 'Boxy']) {
    await top.getByRole('button', { name: n }).click(); await expect(top.getByRole('button', { name: n })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: 'Look of view 2' }).getByRole('button', { name: n })).toHaveAttribute('aria-pressed', 'false');
    const now = await shots();
    if (n !== 'Boxy') expect(now[0], n).not.toBe(was[0]); // a proxy seen from above is a few pixels
    expect(now.slice(1), n).toEqual(was.slice(1)); was = now;
  }
  // back to one view: it looks as it did before the split
  await page.evaluate(() => { (window as any).__pjx.app.vp.setLayout('one'); });
  await expect(page.locator('.viewbar').getByRole('button', { name: 'X-ray' })).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => { const v: boolean[] = []; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.userData?.lens && o.userData.box) v.push(o.userData.box.material.wireframe, o.userData.lines.visible); }); return v; })).toEqual([false, false, false, false]);
});

test.describe('tablet', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 1194, height: 790 } });
  test('sliders under the rotate handles turn about their axis and light up its ring', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page); await pick(page);
    const box = page.getByRole('group', { name: 'Rotate', exact: true });
    await expect(box).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__pjx.handles._gizmo.gizmo.translate.children.every((m: any) => m.material.isMeshMatcapMaterial))).toBe(true); // Solid handles on a tablet (Edgar)
    await page.evaluate(() => (window as any).__pjx.app.actions.frameSelection()); await page.keyboard.press('r'); await expect(box).toBeVisible();
    const z = box.getByRole('slider', { name: 'Rotate Z' }), was = await prj(page), r = (await z.boundingBox())!;
    const cdp = await page.context().newCDPSession(page), send = (type: string, ...p: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await send('touchStart', [x, y]); for (let i = 1; i <= 8; i++) await send('touchMove', [x + i * 5, y]);
    expect(await page.evaluate(() => (window as any).__pjx.handles.axis)).toBe('Y'); // up in three.js
    await page.waitForTimeout(300);
    const deg = +(await z.inputValue()); expect(deg).toBeGreaterThan(20);
    await expect(box.getByText(`+${deg}°`)).toBeVisible();
    await send('touchEnd');
    expect((await prj(page)).pan).toBeCloseTo(was.pan + deg * Math.PI / 180, 3);
    await expect(z).toHaveValue('0'); expect(await page.evaluate(() => (window as any).__pjx.handles.axis)).toBeNull();
    // the real angles, as the inspector shows them
    for (const [axis, label] of [['X', 'Tilt'], ['Y', 'Roll'], ['Z', 'Pan']]) await expect(box.getByLabel(`Angle ${axis}`)).toHaveText(`${+(await page.locator('.right').getByLabel(label).inputValue())}°`);
    await page.evaluate(() => (window as any).__pjx.app.store.undo()); expect((await prj(page)).pan).toBeCloseTo(was.pan, 6); // one undo step
    // a slide to the right makes that axis's own angle bigger, for a projector and for a wall
    for (const kind of ['projectors', 'surfaces']) for (const i of [0, 1, 2]) {
      const got = await page.evaluate(([kind, i]) => { const { app } = (window as any).__pjx, id = app.store.project.value[kind][0].id;
        app.store.commit('level', (d: any) => { const x = d[kind][0]; if ('pan' in x) x.pan = x.tilt = x.roll = 0; else x.rotation = [0, 0, 0]; }); app.actions.select([id]); app.refreshHandles();
        app.turn('xyz'[i as number], 20); app.endTurn(); return new Promise((r) => { app.vp.invalidate(); setTimeout(() => r([...document.querySelectorAll('.turn-sliders output')].map((o) => o.textContent)), 200); }); }, [kind, i] as const);
      expect(got, `${kind} ${i}`).toEqual([0, 1, 2].map((j) => (j === i ? '20°' : '0°')));
    }
  });
});

for (const touch of [true, false]) test.describe(touch ? 'report on a tablet' : 'report with a mouse', () => {
  test.use(touch ? { isMobile: true, hasTouch: true, viewport: { width: 1194, height: 790 } } : {});
  test(touch ? 'Back to PJxSim closes the report, or loads the app again where a page may not close' : 'no back button: it is a normal tab', async ({ page, context, browserName }) => {
    test.skip(touch && browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    const open = async () => { await report(page);
      const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
      await tab.getByRole('button', { name: 'Print or save as PDF' }).waitFor({ timeout: 60000 }); return tab; };
    let tab = await open(); const back = tab.getByRole('button', { name: 'Back to PJxSim' });
    if (!touch) return expect(back).toHaveCount(0);
    expect((await back.boundingBox())!.height).toBeGreaterThan(30);
    await tab.emulateMedia({ media: 'print' }); await expect(back).toBeHidden(); await tab.emulateMedia({ media: 'screen' });
    await Promise.all([tab.waitForEvent('close'), back.tap().catch(() => {})]); // the tab can be gone before the tap returns
    await expect(page.locator('.viewbar')).toBeVisible(); // the app is still there
    tab = await open(); await tab.evaluate(() => { window.close = () => {}; });
    await tab.getByRole('button', { name: 'Back to PJxSim' }).tap();
    await expect(tab.getByText('Flat wall').first()).toBeVisible({ timeout: 20000 });
  });
});
