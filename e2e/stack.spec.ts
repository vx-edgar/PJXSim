// Projector stack: more cases on one image, gap from the maker's clearance, light added up, counted in the CSV.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('a stack goes to the chosen side, keeps the clearance and adds its light', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await freshPreset(page);
  const state = () => page.evaluate(() => {
    const { app } = (window as any).__pjx, p = app.store.project.value.projectors[0], g = app.vp.sync.exportRoots().projectors.find(([id]: any) => id === p.id)[1].userData;
    return { p, lit: app.actions.litProjectors()[0].lumens, cases: g.box.children.map((c: any) => c.position.toArray()), shadows: g.solid.children.length, w: p.hardware.body.width };
  });
  const before = await state();
  await page.locator('.outliner .row', { hasText: 'PJ 1' }).locator('.row-main').click();
  const ins = page.locator('.inspector'), type = async (name: string, v: string) => { const f = ins.getByLabel(name); await f.fill(v); await f.press('Enter'); };
  await expect(ins.locator('[data-section="Projector"]').getByLabel('Projectors in the stack')).toBeVisible(); // part of the Projector section, not one of its own
  await type('Projectors in the stack', '3');
  let s = await state();
  expect(s.lit).toBeCloseTo(before.lit * 3, 3);
  expect(s.p.lumens).toBe(before.p.lumens);
  expect(s.cases).toHaveLength(2); expect(s.shadows).toBe(2);
  expect(s.cases[1][1]).toBeGreaterThan(s.cases[0][1]); // on top
  await expect(page.locator('.outliner .row', { hasText: 'PJ 1' })).toContainText('3 ×');
  // to the left: the gap is what the sheet asks for between the sides, and a smaller one is refused
  await ins.getByRole('radio', { name: 'Left', exact: true }).click();
  await type('Gap between cases', '0.1');
  s = await state();
  expect(s.cases[0][0]).toBeCloseTo(-(s.w + Math.max(s.p.clearance.left, s.p.clearance.right)), 6);
  await expect(ins.getByLabel('Gap between cases')).toHaveValue('0.5');
  await expect(page.getByText('the clearance the maker asks for')).toBeVisible();
  expect(s.p.position).toEqual(before.p.position); // the original never moves
  await page.getByRole('button', { name: 'Check clearance' }).click();
  await expect(page.getByRole('region', { name: 'Clearance check' })).toContainText('have their space');
  await type('Projectors in the stack', '1');
  s = await state();
  expect(s.p.stack).toBeUndefined(); expect(s.cases).toHaveLength(0); expect(s.lit).toBe(before.lit);
  expect(errors).toEqual([]);
});
