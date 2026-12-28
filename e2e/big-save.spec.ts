// A big model is kept as its own bytes, and must not stop autosave.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('a project with a model of 140 MB is kept, with every change after it', async ({ page }) => {
  test.setTimeout(120_000);
  await freshPreset(page);
  const kept = await page.evaluate(async () => {
    const { store, flushAutosave } = (window as any).__pjx.app, data = new Blob([new Uint8Array(140 * 2 ** 20).fill(7)], { type: 'application/octet-stream' });
    store.commit('Big model', (d: any) => { d.assets.big = { format: 'glb', fileName: 'big.glb', data }; });
    const first = await flushAutosave();
    store.commit('Rename surface', (d: any) => { d.surfaces[0].name = 'After the model'; });
    return [first, await flushAutosave()];
  });
  expect(kept).toEqual([true, true]);
  await page.reload();
  const p = () => page.evaluate(async () => { const p = (window as any).__pjx?.app.store.project.value, d = p?.assets.big?.data; return [p?.surfaces[0]?.name, d?.size, d && [...new Uint8Array(await d.slice(-2).arrayBuffer())]]; });
  await expect.poll(p, { timeout: 60_000 }).toEqual(['After the model', 140 * 2 ** 20, [7, 7]]);
});
