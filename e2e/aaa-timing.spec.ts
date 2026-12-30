// Temporary: how long each part of a report takes on GitHub's machine with big and with small surfaces. Goes away before the merge.
import os from 'node:os';
import { test } from '@playwright/test';
import { freshPreset, report } from './helpers';
for (const [k, n] of [['one', 0], ['small', 45], ['big', 45]] as const) test(`timing ${k}`, async ({ page, context }) => {
  test.setTimeout(290_000);
  console.log('TIMING', os.cpus().length, os.cpus()[0].model, Math.round(os.freemem() / 1e6), 'MB free of', Math.round(os.totalmem() / 1e6));
  await freshPreset(page);
  await page.evaluate(([k, n]) => (window as any).__pjx.app.store.commit('parts', (d: any) => { const a = JSON.stringify(d.surfaces[0]); for (let i = 0; i < (n as number); i++) d.surfaces.push({ ...JSON.parse(a), ...(k === 'small' && { scale: [0.1, 0.1, 0.1] }), id: `part${i}`, name: `Part ${i}`, position: [i % 9, 0, -1 - i / 10] }); }), [k, n]);
  await report(page);
  const t0 = Date.now(), log: string[] = []; let last = '', slow = 0;
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  while (Date.now() - t0 < 200_000) {
    const q = Date.now(), s = await tab.evaluate(() => `${document.documentElement.dataset.laidOut ?? ''} ${document.body?.innerText.match(/\d+%/)?.[0] ?? 'pages'}`).catch(() => ''); slow = Math.max(slow, Date.now() - q);
    if (s !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s.trim()}`); last = s; }
    if (s.startsWith('yes')) break; await new Promise((r) => setTimeout(r, 200));
  }
  console.log('TIMING', k, log.join(' | '), '| longest answer', slow, 'ms');
});
