// Claude connector end to end: the real connector server (connector/server.mjs) driving the real app over 127.0.0.1.
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { TOOLS } from '../connector/tools.mjs';
import { freshPreset } from './helpers';

test('Claude can read, change, check, undo and save a project through the connector', async ({ page }) => {
  test.setTimeout(120_000);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pjxsim-e2e-')), port = 40000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ['connector/server.mjs'], { env: { ...process.env, PJXSIM_HOME: home, PJXSIM_PORT: String(port) } });
  const answers = new Map<number, (m: any) => void>();
  readline.createInterface({ input: proc.stdout }).on('line', (l) => { const m = JSON.parse(l); answers.get(m.id)?.(m); });
  await new Promise((r) => proc.stderr.once('data', r));
  let n = 1;
  const call = (name: string, args: Record<string, unknown> = {}) => new Promise<any>((resolve) => {
    const id = n++; answers.set(id, (m) => resolve(m.result));
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }) + '\n');
  });
  const json = (r: any) => { expect(r.isError, r.content?.[0]?.text).toBeFalsy(); return JSON.parse(r.content.at(-1).text); };
  try {
    await freshPreset(page);
    // every tool the server offers has a handler in the app
    expect((await page.evaluate(async () => Object.keys(await (window as any).__pjx.connector.handlers()))).sort()).toEqual(TOOLS.map((t) => t.name).sort());
    // switched on in Settings, with the key pasted (the browser can't read the key file)
    const key = JSON.parse(fs.readFileSync(path.join(home, 'connector.json'), 'utf8'));
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Let Claude use PJX Sim').check();
    await page.getByLabel('Connector key').fill(JSON.stringify(key));
    await page.getByLabel('Connector key').blur();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText('Connected');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Claude connector' }).locator('.claude-dot.connected')).toBeVisible();

    const before = json(await call('get_project'));
    expect(before.surfaces.some((s: any) => s.name === 'Screen wall')).toBe(true);
    const wall = before.surfaces.find((s: any) => s.name === 'Screen wall');
    const lib = json(await call('search_library', { query: 'panasonic', limit: 3 }));
    expect(lib.length).toBeGreaterThan(0);
    const added = json(await call('add_projector', { model_id: lib[0].model_id, name: 'Claude PJ', position: [0, 10, 2], aim_at: [0, 0, 2] }));
    expect(added.name).toBe('Claude PJ');
    expect(added.model_id).toBe(lib[0].model_id);
    expect(added.position).toEqual([0, 10, 2]);
    await expect(page.locator('.outliner')).toContainText('Claude PJ');
    const after = json(await call('get_project'));
    expect(after.projectors.length).toBe(before.projectors.length + 1);
    expect(json(await call('edit_projector', { id: added.id, throw_ratio: 99 })).note).toMatch(/lens range/);
    expect(json(await call('edit_surface', { id: wall.id, width: 7 })).size.width).toBe(7);

    const stats = json(await call('get_stats'));
    expect(stats.covered_pct).toBeGreaterThan(0);
    expect(stats.note).toMatch(/estimate/);
    expect(json(await call('set_analysis', { mode: 'brightness' })).analysis).toBe('brightness');
    const shot = await call('screenshot', { max_width: 640 });
    expect(shot.content[0].type).toBe('image');
    expect(Buffer.from(shot.content[0].data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8])); // JPEG
    expect(json(await call('check_clearance'))).toHaveProperty('too_close');

    // undo takes Claude's edits back one at a time, like the person's own
    await call('undo', { steps: 3 });
    expect(json(await call('get_project')).projectors.length).toBe(before.projectors.length + 1);
    await call('undo');
    expect(json(await call('get_project')).projectors.length).toBe(before.projectors.length);

    const file = path.join(home, 'show');
    expect(json(await call('save_project', { path: file })).saved).toBe(`${file}.pjx.json`);
    expect(JSON.parse(fs.readFileSync(`${file}.pjx.json`, 'utf8')).schemaVersion).toBe(2);
    expect((await call('edit_projector', { id: 'nope' })).isError).toBe(true);

    // switching off disconnects at once
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Let Claude use PJX Sim').uncheck();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText('Off: Claude cannot');
    await page.waitForTimeout(8500);
    expect((await call('get_project')).isError).toBe(true);
  } finally { proc.kill(); }
});
