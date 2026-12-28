import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { freshPreset, fileItem } from './helpers';

// File › Export writes the scene as a 3D file other apps open: names, metres, the projectors and (if asked) the beams.
test('exports the scene as OBJ and SketchUp, with beams when asked', async ({ page }) => {
  await freshPreset(page);
  await (await fileItem(page, 'Export 3D')).click();
  await page.getByRole('checkbox', { name: 'Include projector beams' }).check();
  const [obj] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'OBJ (.obj)' }).click()]);
  expect(obj.suggestedFilename()).toMatch(/\.obj$/);
  const text = readFileSync((await obj.path())!, 'utf8');
  expect(text).toMatch(/^o Screen wall$/m);
  expect(text).toMatch(/^o .*beam/m);
  const p = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors.length);
  expect((text.match(/^o .*beam$/gm) ?? []).length).toBe(p);

  await (await fileItem(page, 'Export 3D')).click();
  const [skp] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'SketchUp (.skp)' }).click()]);
  expect(skp.suggestedFilename()).toMatch(/\.skp$/);
  expect(readFileSync((await skp.path())!).length).toBeGreaterThan(1000);
});
