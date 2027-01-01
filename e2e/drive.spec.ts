// Projects in the shared Google Drive folder, and share previews as links. Google is played by e2e/fake-drive.ts.
import { test, expect, type Browser, type Page } from '@playwright/test';
import { count, freshPreset, openSettings, settingsRow, saveMenu, toolBtn, fileItem, closeSettings, analysis } from './helpers';
import { CONFIG, FakeDatabase, FakeDrive, FOLDER, project, SITE } from './fake-drive';

const save = (page: Page) => page.keyboard.press('Control+s');
const note = (page: Page) => page.locator('.drive-note');
async function person(browser: Browser, drive: FakeDrive, who: string, live = '') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4173/', acceptDownloads: true }), page = await context.newPage();
  await drive.connect(context, who, true, live);
  return { context, page };
}
async function signIn(page: Page) {
  await page.goto('/'); await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page.locator('.drive-state')).toContainText('Up to date');
}
async function saveShared(page: Page, name: string) { // a new project, into the folder
  await page.getByRole('button', { name: 'From a preset' }).click(); await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
  await save(page); await page.getByLabel('Name', { exact: true }).fill(name); await page.getByRole('button', { name: 'Shared folder' }).click();
  await expect(note(page)).toContainText('Saved to Shared folder');
}
const rename = (page: Page, name: string) => page.evaluate((n) => (window as any).__pjx.app.store.commit('Rename surface', (d: any) => { d.surfaces[0].name = n; }), name);
const wall = async (page: Page) => (await project(page)).surfaces[0].name;
const card = (page: Page, name: string) => page.locator('.drive-list .recent-open', { hasText: name });

test('one person saves, the other sees it, opens it, and is told who has it', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee');
  await signIn(ana.page); await saveShared(ana.page, 'Opera house');
  expect(drive.named('Opera house.pjx')!.parents).toEqual([FOLDER]);
  await rename(ana.page, 'Back wall'); await save(ana.page);
  await expect.poll(() => drive.named('Opera house.pjx')!.data.toString()).toContain('Back wall');
  await signIn(ben.page);
  await expect(card(ben.page, 'Opera house')).toContainText('Open on Ana’s'); await expect(card(ben.page, 'Opera house')).toContainText('Ana Cruz');
  await expect(card(ben.page, 'Opera house').locator('img')).toBeVisible();
  await card(ben.page, 'Opera house').click();
  await expect(ben.page.getByRole('dialog', { name: /Ana Cruz .*has “Opera house” open/ })).toBeVisible();
  await ben.page.getByRole('button', { name: 'Open to look' }).click();
  await expect(note(ben.page)).toContainText('Looking only: Ana Cruz has it open'); expect(await wall(ben.page)).toBe('Back wall');
  const was = drive.named('Opera house.pjx')!.headRevisionId;
  await rename(ben.page, 'Mine'); expect(await wall(ben.page)).toBe('Back wall'); await expect(ben.page.locator('.toast', { hasText: 'Looking only' })).toBeVisible();
  await save(ben.page); await expect(ben.page.locator('.toast', { hasText: 'Not saved' })).toBeVisible();
  expect(drive.named('Opera house.pjx')!.headRevisionId).toBe(was);
  // Ana moves on to another project: the note goes, Ben can edit
  await toolBtn(ana.page, 'Dashboard').click(); await ana.page.getByRole('button', { name: 'From a preset' }).click(); await ana.page.getByRole('button', { name: 'Create project' }).click(); await expect.poll(() => drive.named('Opera house.pjx')!.properties.pjxOpen).toBeUndefined();
  await ben.page.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 15_000 }); await expect(note(ben.page)).toContainText('Saved to Shared folder');
  await rename(ben.page, 'Mine'); await save(ben.page); await expect.poll(() => drive.named('Opera house.pjx')!.data.toString()).toContain('Mine');
  await ana.context.close(); await ben.context.close();
});

test('autosave writes to the shared folder without a word, and leaves a clash to the person', async ({ browser }) => {
  const drive = new FakeDrive(), { page, context } = await person(browser, drive, 'Ana Cruz'), file = () => drive.named('Opera house.pjx')!;
  const auto = () => page.evaluate(() => (window as any).__pjx.app.actions.autosaveFile());
  await signIn(page); await saveShared(page, 'Opera house'); await expect(page.locator('.act .saving')).toHaveCount(0); await expect(page.locator('.toast', { hasText: 'Saved Opera house' })).toHaveCount(0);
  await rename(page, 'By itself'); await auto();
  await expect.poll(() => file().data.toString()).toContain('By itself'); await expect(note(page)).toContainText('Saved to Shared folder'); await expect(page.locator('.toast')).toHaveCount(0); await expect(page.locator('.act .saving')).toHaveCount(0);
  file().headRevisionId = 'newer'; await rename(page, 'Clash'); await auto();
  await expect(page.locator('.toast', { hasText: 'Autosave paused' })).toHaveCount(1); await expect(page.getByRole('dialog', { name: /changed in two places/ })).toHaveCount(0);
  expect(file().data.toString()).not.toContain('Clash');
  await save(page); await expect(page.getByRole('dialog', { name: /changed in two places/ })).toBeVisible();
  await context.close();
});

test('Release edit saves and hands the project over; Edit takes it, with the latest version', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), a = ana.page, b = ben.page;
  const release = (p: Page) => p.getByRole('button', { name: 'Release edit' }), edit = (p: Page) => p.getByRole('button', { name: 'Edit', exact: true }), file = () => drive.named('Opera house.pjx')!;
  await signIn(a); await saveShared(a, 'Opera house');
  await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click();
  await expect(note(b)).toContainText('Looking only: Ana Cruz'); await expect(release(b)).toHaveCount(0); await expect(edit(b)).toHaveCount(0);
  await rename(a, 'From Ana'); await release(a).click(); // not saved yet: Release does it
  await expect(note(a)).toContainText('Free to edit'); expect(file().data.toString()).toContain('From Ana'); expect(file().properties.pjxOpen).toBeUndefined();
  await expect(note(b)).toContainText('Free to edit', { timeout: 15_000 });
  await edit(b).click(); await expect(release(b)).toBeVisible(); expect(await wall(b)).toBe('From Ana');
  await expect(note(a)).toContainText('Looking only: Ben Lee', { timeout: 15_000 }); await expect(edit(a)).toHaveCount(0);
  await rename(a, 'Too late'); await save(a); await expect(a.locator('.toast', { hasText: 'Not saved' })).toBeVisible();
  await a.keyboard.press('Control+z');
  await rename(b, 'From Ben'); await release(b).click(); await expect(note(b)).toContainText('Free to edit');
  await expect(edit(a)).toBeVisible({ timeout: 15_000 }); expect(file().data.toString()).toContain('From Ben');
  await edit(a).click();
  await expect(release(a)).toBeVisible(); expect(await wall(a)).toBe('From Ben');
  // no way to save: nothing is released
  await rename(a, 'Kept'); await ana.context.route('https://www.googleapis.com/**', (r) => r.abort()); await release(a).click();
  await expect(a.locator('.toast', { hasText: 'Not released' })).toBeVisible(); expect(file().properties.pjxOpen).toContain('Ana');
  await ana.context.close(); await ben.context.close();
});

test('Ask to edit: the editor says not now, then approves; it saves, keeps a snapshot and hands over', async ({ browser }) => {
  test.setTimeout(120_000); // two people waiting for each other's 8-second looks
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), a = ana.page, b = ben.page;
  const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }), card2 = a.locator('.turn-ask'), file = () => drive.named('Opera house.pjx')!;
  const snaps = () => [...drive.files.values()].filter((f) => f.properties.pjxSnap === file().id);
  await signIn(a); await saveShared(a, 'Opera house');
  await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click();
  await button(b, 'Ask to edit').click(); await expect(note(b)).toContainText('Asked Ana Cruz');
  await expect(card2).toContainText('Ben Lee asks to edit', { timeout: 15_000 });
  await button(b, 'Cancel').click(); await expect(button(b, 'Ask to edit')).toBeVisible(); await expect(card2).toHaveCount(0, { timeout: 15_000 });
  await button(b, 'Ask to edit').click(); await button(a, 'Not now').click({ timeout: 15_000 });
  await expect(b.locator('.toast', { hasText: 'Ana Cruz is still editing' })).toBeVisible({ timeout: 15_000 }); await expect(button(a, 'Release edit')).toBeVisible();
  await rename(a, 'Where Ana left off'); await button(b, 'Ask to edit').click(); await button(a, 'Approve').click({ timeout: 15_000 });
  await expect(button(b, 'Release edit')).toBeVisible({ timeout: 20_000 }); expect(await wall(b)).toBe('Where Ana left off'); // by itself
  await expect(note(a)).toContainText('Looking only: Ben Lee', { timeout: 15_000 });
  expect(snaps()).toHaveLength(1); expect(snaps()[0].properties).toMatchObject({ pjxBy: 'Ana Cruz', pjxOpen: '', pjxAsk: '' }); expect(snaps()[0].data.toString()).toContain('Where Ana left off');
  // released with nothing changed: the same version is not kept twice
  await button(b, 'Release edit').click(); await button(b, 'Edit').click(); await expect(button(b, 'Release edit')).toBeVisible(); expect(snaps()).toHaveLength(1);
  await rename(b, 'Ben went on'); await save(b);
  await b.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; });
  const row = b.locator('.versions li', { hasText: 'Ana Cruz' }), versions = () => b.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; });
  // as an option: Ana's two projectors beside the one Ben kept; one Undo takes it back
  await b.evaluate(() => { const { store } = (window as any).__pjx.app; (window as any).__pjx.overlay.value = null; store.commit('One left', (d: any) => { d.projectors.length = 1; }); }); await versions();
  await row.getByRole('button', { name: 'Add as option' }).click();
  await expect(b.locator('.toast', { hasText: 'Added as option “Ana ' })).toBeVisible(); await expect(b.getByRole('button', { name: /Option: Ana / })).toBeVisible(); expect(await count(b, 'Projectors')).toBe(2);
  await b.keyboard.press('Control+z'); expect(await count(b, 'Projectors')).toBe(1); expect((await project(b)).layers).toHaveLength(1);
  await a.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; }); await expect(a.locator('.versions li', { hasText: 'Ana Cruz' }).getByRole('button', { name: 'Add as option' })).toBeDisabled(); // only looking
  // the bin: off for Ben on Ana's snapshot, and Ana's own goes from the folder
  await versions(); await expect(row.getByRole('button', { name: /^Delete / })).toBeDisabled(); await a.getByLabel('Name of the snapshot').fill('By mistake'); await a.getByRole('button', { name: 'Add snapshot' }).click();
  const mistake = a.locator('.snapshots li', { hasText: 'By mistake' }); await mistake.getByRole('button', { name: /^Delete / }).click(); expect(snaps()).toHaveLength(2); await mistake.getByRole('button', { name: 'Delete', exact: true }).click(); await expect(mistake).toHaveCount(0); expect(snaps()).toHaveLength(1);
  await versions(); await expect(row).toHaveCount(1); await row.getByRole('button', { name: 'Open' }).click();
  await expect.poll(() => wall(b)).toBe('Where Ana left off'); await expect(note(b)).toHaveCount(0); expect(file().data.toString()).toContain('Ben went on');
  await ana.context.close(); await ben.context.close();
});

test('not used for 30 minutes: saved and released by itself, and the other person can edit', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), a = ana.page, b = ben.page, file = () => drive.named('Opera house.pjx')!, button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
  await a.clock.install(); await signIn(a); await saveShared(a, 'Opera house'); await rename(a, 'Left on the desk');
  await a.clock.fastForward('22:00'); await a.mouse.move(700, 400); await a.mouse.move(720, 420); // still at it; under an hour in all, as long as the sign-in lasts
  await a.clock.fastForward('22:00'); await a.clock.runFor(10_000); await expect(button(a, 'Release edit')).toBeVisible(); expect(file().data.toString()).not.toContain('Left on the desk');
  await a.clock.fastForward('08:00'); await a.clock.runFor(10_000);
  await expect(note(a)).toContainText('Released: not used for 30 min'); expect(file().data.toString()).toContain('Left on the desk'); expect(file().properties.pjxOpen).toBeUndefined();
  await signIn(b); await card(b, 'Opera house').click(); await expect(button(b, 'Release edit')).toBeVisible(); expect(await wall(b)).toBe('Left on the desk');
  await ana.context.close(); await ben.context.close();
});

test('the same person on another device takes over without a question: the old one saves and releases, the new one shows how far it is', async ({ browser }) => {
  test.setTimeout(120_000);
  const drive = new FakeDrive(), one = await person(browser, drive, 'Ana Cruz'), two = await person(browser, drive, 'Ana Cruz'), a = one.page, b = two.page, file = () => drive.named('Opera house.pjx')!, button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
  await signIn(a); await saveShared(a, 'Opera house'); await rename(a, 'Not saved yet'); await signIn(b);
  drive.speed = file().data.length / 6; // the save takes a while
  await card(b, 'Opera house').click();
  await expect(b.locator('.toast', { hasText: /Asking your .* to save and release Opera house/ })).toBeVisible();
  await expect(b.locator('.toast', { hasText: /Your .* is saving and releasing Opera house/ })).toBeVisible({ timeout: 20_000 });
  await expect(button(b, 'Release edit')).toBeVisible({ timeout: 30_000 }); expect(await wall(b)).toBe('Not saved yet'); await expect(b.getByRole('dialog')).toHaveCount(0); await expect(a.locator('.turn-ask')).toHaveCount(0);
  drive.speed = 0;
  expect(file().properties.pjxAsk).toBeUndefined(); expect(file().properties.pjxHand).toBeUndefined();
  // and back again, from the button beside the name
  await rename(b, 'From the second'); await button(a, 'Edit here').click({ timeout: 20_000 });
  await expect(button(a, 'Release edit')).toBeVisible({ timeout: 30_000 }); expect(await wall(a)).toBe('From the second'); await expect(button(b, 'Edit here')).toBeVisible({ timeout: 20_000 });
  await one.context.close(); await two.context.close();
});

test('the other device gives no sign: the person chooses, and what is unsaved there is kept', async ({ browser }) => {
  test.setTimeout(120_000);
  const drive = new FakeDrive(), one = await person(browser, drive, 'Ana Cruz'), two = await person(browser, drive, 'Ana Cruz'), a = one.page, b = two.page, file = () => drive.named('Opera house.pjx')!, button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
  await signIn(a); await saveShared(a, 'Opera house'); await rename(a, 'Only on the first'); await expect(note(a)).toBeVisible();
  const cut = 'https://www.googleapis.com/**'; await one.context.route(cut, (r) => r.abort()); // asleep
  await b.clock.install(); await signIn(b); await card(b, 'Opera house').click(); await expect(b.locator('.toast', { hasText: 'Asking your' })).toBeVisible();
  await b.clock.runFor(80_000);
  const question = b.getByRole('dialog', { name: /Your .* did not release “Opera house”/ }); await expect(question).toBeVisible(); expect(file().properties.pjxAsk).toBeUndefined();
  await question.getByRole('button', { name: 'Try again' }).click(); await expect(b.locator('.toast', { hasText: 'Asking your' })).toBeVisible(); await b.clock.runFor(80_000); await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Edit here' }).click(); await expect(button(b, 'Release edit')).toBeVisible(); expect(await wall(b)).toBe('Screen wall');
  await rename(b, 'From the second'); await save(b); await expect.poll(() => file().data.toString()).toContain('From the second');
  // it wakes up: nothing goes over the newer version, and its own work is still there to choose
  await one.context.unroute(cut); await one.context.unrouteAll(); await drive.connect(one.context, 'Ana Cruz', false);
  await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(note(a)).toContainText('Looking only', { timeout: 15_000 }); expect(await wall(a)).toBe('Only on the first'); expect(file().data.toString()).not.toContain('Only on the first');
  await b.clock.resume(); await button(a, 'Edit here').click(); await expect(a.getByRole('dialog', { name: /changed in two places/ })).toBeVisible({ timeout: 30_000 });
  await one.context.close(); await two.context.close();
});

test('an iPad that is put away saves first', async ({ browser }) => {
  const drive = new FakeDrive(), { page, context } = await person(browser, drive, 'Ana Cruz');
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'iPad' }));
  await signIn(page); await saveShared(page, 'Opera house'); await rename(page, 'Put away');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => drive.named('Opera house.pjx')!.data.toString()).toContain('Put away');
  await context.close();
});

test('going to Home saves the last state and lets go of the project; opening it again edits it', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), a = ana.page, b = ben.page, file = () => drive.named('Opera house.pjx')!, button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
  await signIn(a); await saveShared(a, 'Opera house'); await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click(); await expect(note(b)).toContainText('Looking only: Ana Cruz');
  // unsaved work goes up first; Ben can take it
  await rename(a, 'Last state'); await toolBtn(a, 'Dashboard').click(); await expect(a.locator('.toast', { hasText: 'Released' })).toBeVisible();
  expect(file().data.toString()).toContain('Last state'); expect(file().properties.pjxOpen).toBeFalsy(); await expect(card(a, 'Opera house')).not.toContainText('Open on');
  await button(b, 'Edit').click({ timeout: 15_000 }); await expect(button(b, 'Release edit')).toBeVisible(); expect(await wall(b)).toBe('Last state');
  // he goes to Home with nothing new: only released and closed. Renamed on Home, it is the same project
  const rev = file().headRevisionId; await toolBtn(b, 'Dashboard').click(); await expect.poll(() => file().properties.pjxOpen).toBeFalsy(); await expect(note(b)).toHaveCount(0); expect(await count(b, 'Surfaces')).toBe(0); expect(file().headRevisionId).toBe(rev);
  await b.locator('.continue').getByRole('button', { name: 'Rename' }).click(); await b.getByLabel('New name').fill('Theatre'); await b.getByLabel('New name').press('Enter'); await expect(b.locator('.continue-name')).toHaveText('Theatre');
  // back at once, while it is still being released: he edits it again
  await b.locator('.continue').getByRole('button', { name: 'Open' }).click(); await expect(button(b, 'Release edit')).toBeVisible();
  await rename(b, 'In a hurry'); await toolBtn(b, 'Dashboard').click(); await b.locator('.continue').getByRole('button', { name: 'Open' }).click();
  await expect.poll(() => drive.named('Theatre.pjx')?.data.toString()).toContain('In a hurry'); await expect(button(b, 'Release edit')).toBeVisible(); await expect.poll(() => drive.named('Theatre.pjx')!.properties.pjxOpen).toBeTruthy();
  // a new project right after Home: the shared one still gets its own last state, and is free
  await rename(b, 'Before the new one'); await toolBtn(b, 'Dashboard').click(); await b.getByRole('button', { name: 'Empty project' }).click(); await expect(b.locator('.home')).toHaveCount(0);
  await expect.poll(() => drive.named('Theatre.pjx')!.data.toString()).toContain('Before the new one'); await expect.poll(() => drive.named('Theatre.pjx')!.properties.pjxOpen).toBeFalsy(); expect((await project(b)).surfaces).toHaveLength(0);
  await ana.context.close(); await ben.context.close();
});

test('only looking: no handles, no fields, no menu; the editor’s work and options come in live, and an approval opens it', async ({ browser }) => {
  test.setTimeout(150_000);
  const db = new FakeDatabase(); await db.start();
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz', db.url), ben = await person(browser, drive, 'Ben Lee', db.url), a = ana.page, b = ben.page, errors: string[] = [];
  b.on('pageerror', (e) => errors.push(e.message));
  const file = () => drive.named('Opera house.pjx')!, commit = (p: Page, fn: string) => p.evaluate((f) => (window as any).__pjx.app.store.commit('Edit', new Function('d', f)), fn), handles = (p: Page) => p.evaluate(() => !!(window as any).__pjx.handles.object);
  await signIn(a); await saveShared(a, 'Opera house'); await expect.poll(() => file().properties.pjxRoom ?? '').toContain(file().id);
  await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click(); await expect(note(b)).toContainText('Looking only: Ana Cruz');
  // selecting shows what it is, and nothing to change it with
  await b.locator('.outliner .row-main', { hasText: 'Screen wall' }).click(); await a.locator('.outliner .row-main', { hasText: 'Screen wall' }).click();
  await expect.poll(() => handles(a)).toBe(true); expect(await handles(b)).toBe(false);
  await expect(b.locator('.inspector h3')).toContainText('Screen wall'); const fields = b.locator('.inspector input, .inspector select'); expect(await fields.count()).toBeGreaterThan(5);
  for (const f of await fields.all()) await expect(f).toBeDisabled();
  const cursor = (p: Page, at: string) => p.locator(at).first().evaluate((x) => getComputedStyle(x).cursor); // a padlock
  for (const at of ['.viewport canvas', '.inspector input']) { expect(await cursor(b, at)).toContain('svg'); expect(await cursor(a, at)).not.toContain('svg'); }
  await expect(b.getByLabel('Project name')).toBeDisabled(); await expect(await fileItem(b, 'Share preview')).toBeDisabled(); await b.keyboard.press('Escape');
  await b.locator('.outliner .row-main', { hasText: 'Screen wall' }).click({ button: 'right' }); await expect(b.getByRole('menu')).toHaveCount(0);
  const n = await count(b, 'Surfaces'); await b.keyboard.press('Delete'); await b.keyboard.press('Control+d'); await b.keyboard.press('Control+z'); expect(await count(b, 'Surfaces')).toBe(n);
  await b.locator('.outliner .row-main', { hasText: 'Screen wall' }).click();
  // live, without a Save; what Ben has selected stays selected
  await commit(a, 'd.surfaces[0].position = [3, 0, 1]'); await expect.poll(async () => (await project(b)).surfaces[0].position).toEqual([3, 0, 1]);
  await expect(b.locator('.inspector h3')).toContainText('Screen wall'); await expect(b.locator('.unsaved-dot')).not.toHaveClass(/ on/);
  // Ben looks at another analysis: his own; an option Ana makes and switches to shows on his screen too
  await analysis(b, 'Pixels'); await commit(a, 'd.surfaces[0].position = [4, 0, 1]'); await expect.poll(async () => (await project(b)).surfaces[0].position[0]).toBe(4); expect((await project(b)).settings.mode).toBe('pixels'); expect((await project(a)).settings.mode).not.toBe('pixels');
  await a.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await a.getByRole('menuitem', { name: 'New empty option' }).click(); await expect(b.getByRole('button', { name: /Option: Option B/ })).toBeVisible(); expect(await count(b, 'Surfaces')).toBe(0);
  await a.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await a.getByRole('menuitem').first().click(); await expect.poll(() => count(b, 'Surfaces')).toBe(n);
  // Ana's cursor with her name, on the same spot of the stage however Ben looks at it; not while he looks at another option
  const pad = (await a.locator('.view-pad').boundingBox())!, hand = b.locator('.v-cursor'); await expect(hand).toHaveCount(0);
  await a.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await a.mouse.move(pad.x + pad.width / 2 + 20, pad.y + pad.height / 2 + 10);
  await expect(hand).toBeVisible({ timeout: 2000 }); await expect(hand.locator('b')).toHaveText('Ana Cruz'); await expect(a.locator('.v-cursor')).toHaveCount(0);
  const off = () => { const spot = (Object.values(db.rooms)[0] as any).cursor.at; return b.evaluate((s) => { const { app: { vp } } = (window as any).__pjx, v = vp.camera.position.clone().fromArray(s).project(vp.camera), r = vp.pad.getBoundingClientRect(), h = document.querySelector('.v-cursor')!.getBoundingClientRect(); return Math.hypot(r.left + (v.x + 1) / 2 * r.width - h.left, r.top + (1 - v.y) / 2 * r.height - h.top); }, spot); };
  await expect.poll(off).toBeLessThan(3); await b.locator('.view-pad').hover(); await b.mouse.wheel(0, -300); await expect.poll(off).toBeLessThan(3);
  await b.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await b.getByRole('menuitem', { name: /Option B/ }).first().click(); await expect(hand).toBeHidden();
  await b.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await b.getByRole('menuitem').first().click(); await expect(hand).toBeVisible();
  await a.mouse.move(pad.x + pad.width / 2, pad.y - 60); await expect(hand).toBeHidden();
  // a Save brings the file's pictures and models; what is on screen stays
  await save(a); await expect(note(a)).toContainText('Saved to Shared folder'); const rev = () => b.evaluate(() => { const { store, actions } = (window as any).__pjx.app; return actions.file.entry(store.project.value.id).drive.rev; });
  await expect.poll(rev, { timeout: 15_000 }).toBe(file().headRevisionId); expect((await project(b)).settings.mode).toBe('pixels');
  // approved: Ben edits, Ana looks on, live
  await commit(a, 'd.surfaces[0].position = [6, 0, 1]'); await b.getByRole('button', { name: 'Ask to edit' }).click(); await a.getByRole('button', { name: 'Approve' }).click({ timeout: 15_000 });
  await expect(b.getByRole('button', { name: 'Release edit' })).toBeVisible({ timeout: 20_000 }); await expect.poll(async () => (await project(b)).surfaces[0].position[0], { timeout: 10_000 }).toBe(6); // the button is there a moment before the file is read
  await b.locator('.outliner .row-main', { hasText: 'Screen wall' }).click(); await expect.poll(() => handles(b)).toBe(true); await expect.poll(() => handles(a)).toBe(false); await expect(b.getByLabel('Project name')).toBeEnabled(); expect(await cursor(b, '.viewport canvas')).not.toContain('svg');
  await expect(note(a)).toContainText('Looking only: Ben Lee', { timeout: 15_000 });
  await commit(b, 'd.surfaces[0].position = [7, 0, 1]'); await expect.poll(async () => (await project(a)).surfaces[0].position[0]).toBe(7);
  // Ben leaves it without saving: Ana is back at what the file has
  await b.evaluate(() => { (window as any).__pjx.overlay.value = 'start'; }); await b.getByRole('button', { name: 'From a preset' }).click(); await b.getByRole('button', { name: 'Create project' }).click(); await expect.poll(async () => (await project(a)).surfaces[0].position[0], { timeout: 20_000 }).toBe(6);
  expect(errors).toEqual([]); await ana.context.close(); await ben.context.close(); db.stop();
});

test('only looking: the stage is never blank after the editor switches option, and a model that waits for a Save is told', async ({ browser }) => {
  test.setTimeout(90_000);
  const db = new FakeDatabase(); await db.start();
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz', db.url), ben = await person(browser, drive, 'Ben Lee', db.url), a = ana.page, b = ben.page;
  const commit = (fn: string) => a.evaluate((f) => (window as any).__pjx.app.store.commit('Edit', new Function('d', f)), fn), inView = () => b.evaluate(() => (window as any).__pjx.app.vp.inView());
  await signIn(a); await saveShared(a, 'Opera house'); await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click(); await expect(note(b)).toContainText('Looking only: Ana Cruz'); await expect.poll(inView).toBe(true);
  // an empty option, then a wall far from where the first one stands
  await a.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await a.getByRole('menuitem', { name: 'New empty option' }).click(); await expect.poll(() => count(b, 'Surfaces')).toBe(0);
  await commit('const w = structuredClone(d.layers[0].stage.surfaces[0]); w.position = [300, 0, 0]; d.surfaces.push(w)'); await expect.poll(() => count(b, 'Surfaces')).toBe(1); await expect.poll(inView).toBe(true);
  await a.locator('.topbar').getByRole('button', { name: /^Option/ }).click(); await a.getByRole('menuitem').first().click(); await expect.poll(async () => (await project(b)).surfaces[0].position[0]).toBeLessThan(100); await expect.poll(inView).toBe(true);
  // Ben looks away: her edits leave his view alone
  await b.evaluate(() => { const { vp } = (window as any).__pjx.app; vp.orbit.target.set(900, 0, 0); vp.camera.position.set(895, 2, 0); }); await b.waitForTimeout(300); expect(await inView()).toBe(false); // away from the wall
  await commit('d.surfaces[0].position[0] += 1'); const x = (await project(a)).surfaces[0].position[0]; await expect.poll(async () => (await project(b)).surfaces[0].position[0]).toBe(x); await b.waitForTimeout(300); expect(await inView()).toBe(false);
  // a new model travels with her Save
  await a.evaluate(() => (window as any).__pjx.app.actions.importFiles([new File(['o hall\nv 0 0 0\nv 9 0 0\nv 9 5 0\nv 0 5 0\nf 1 2 3 4\n'], 'hall.obj')])); await expect(note(b)).toContainText('new models show after the next Save'); const [k, logo] = [(await b.getByRole('button', { name: 'Ask to edit' }).boundingBox())!, (await b.locator('.brand.mid').boundingBox())!]; expect(k.x + k.width).toBeLessThan(logo.x); const n = await count(b, 'Surfaces');
  await a.keyboard.press('Enter'); await save(a); await expect.poll(() => count(b, 'Surfaces'), { timeout: 20_000 }).toBe(n + 1); await expect(note(b)).not.toContainText('new models');
  await ana.context.close(); await ben.context.close(); db.stop();
});

test('on a tablet, View only stands in amber beside Ask to edit, both ways up', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'); await signIn(ana.page); await saveShared(ana.page, 'Opera house'); await expect(ana.page.locator('.view-only')).toHaveCount(0);
  const context = await browser.newContext({ viewport: { width: 1194, height: 790 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, baseURL: 'http://localhost:4173/' }), b = await context.newPage(); await drive.connect(context, 'Ben Lee');
  await signIn(b); await card(b, 'Opera house').click(); await b.getByRole('button', { name: 'Open to look' }).click();
  for (const size of [{ width: 1194, height: 790 }, { width: 820, height: 1106 }]) {
    await b.setViewportSize(size); await expect(b.locator('.view-only')).toBeVisible(); await expect(b.locator('.view-only')).toHaveCSS('color', 'rgb(255, 173, 66)');
    const ask = b.getByRole('button', { name: 'Ask to edit' }), [v, k] = [(await b.locator('.view-only').boundingBox())!, (await ask.boundingBox())!];
    expect(k.x - v.x - v.width).toBeGreaterThanOrEqual(0); expect(k.x - v.x - v.width).toBeLessThan(20); await ask.click({ trial: true });
    expect(await b.locator('.brand.mid').isVisible()).toBe(false);
  }
  await ana.context.close(); await context.close();
});

test('an account the folder is not shared with is told so, and keeps its work', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, why = 'ana.cruz@example.com can’t open the shared folder';
  await signIn(page); await saveShared(page, 'Museum');
  drive.shut.add('Ana Cruz');
  await rename(page, 'Kept'); await save(page);
  await expect(page.locator('.toast', { hasText: why })).toBeVisible(); expect(await wall(page)).toBe('Kept');
  await toolBtn(page, 'Dashboard').click(); await expect(page.locator('.drive-state')).toContainText(why);
  // shared again: the same Save goes into the same file
  drive.shut.clear(); await page.keyboard.press('Escape'); await save(page);
  await expect.poll(() => drive.named('Museum.pjx')!.data.toString()).toContain('Kept'); expect([...drive.files.values()].filter((f) => f.name.endsWith('.pjx') && f.parents[0] === FOLDER)).toHaveLength(1); // not the snapshot of the release
  await ana.context.close();
});

test('closed and opened again within the hour: still signed in; signed out stays signed out', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'); await signIn(ana.page); await saveShared(ana.page, 'Museum');
  const again = async () => { const p = await ana.context.newPage(); await p.goto('/'); await expect(p.locator('.home')).toBeVisible(); return p; };
  await ana.page.close(); const b = await again(); await expect(b.locator('.drive-state')).toContainText('Up to date'); await expect(card(b, 'Museum')).toBeVisible(); await expect(b.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0);
  await b.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; }); await settingsRow(b, 'Shared folder'); await b.getByRole('button', { name: 'Sign out on this device' }).click();
  await b.close(); const c = await again(); await expect(c.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await ana.context.close();
});

test('with the web client secret: signed in after the hour too, until signing out or Google takes it back', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'); let page = ana.page;
  const settings = async () => { await page.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; }); await settingsRow(page, 'Shared folder'); };
  const secret = async (s: string) => { await settings(); await page.getByRole('button', { name: 'Change the folder or IDs' }).click(); await page.getByLabel('Web client secret').fill(s); await page.getByRole('button', { name: 'Use this folder' }).click(); };
  const hourLater = async () => { await page.evaluate(() => localStorage.setItem('pjx:drive:token', JSON.stringify({ token: 'old', until: Date.now() - 1 }))); await page.close(); page = await ana.context.newPage(); await page.goto('/'); };
  const button = () => page.getByRole('button', { name: 'Sign in with Google' });
  await signIn(page); await secret('wrong'); await button().click(); await expect(page.locator('.toast', { hasText: 'does not know this web client secret' })).toBeVisible();
  await secret('web-secret'); await button().click(); await expect(page.getByText('ana.cruz@example.com')).toBeVisible(); expect(drive.keys.size).toBe(1);
  await hourLater(); await expect(page.locator('.drive-state')).toContainText('Up to date'); await expect(button()).toHaveCount(0);
  drive.keys.clear(); await hourLater(); await expect(page.locator('.drive-state')).toContainText('Not signed in'); // taken back on the Google account page
  await button().click(); await expect(page.locator('.drive-state')).toContainText('Up to date'); expect(drive.keys.size).toBe(1);
  await settings(); await page.getByRole('button', { name: 'Sign out on this device' }).click(); await expect.poll(() => drive.keys.size).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('pjx:drive:refresh'))).toBeNull(); await hourLater(); await expect(button()).toBeVisible();
  await ana.context.close();
});

test('the sign-in ran out: the save waits, and signing in on Home uploads it', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  await signIn(page); await saveShared(page, 'Museum');
  await page.route('https://www.googleapis.com/**', (r) => r.fulfill({ status: 401, json: {}, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }));
  await rename(page, 'Late wall'); await save(page);
  await expect(note(page)).toContainText('Waiting: sign in to upload');
  await page.unroute('https://www.googleapis.com/**');
  await toolBtn(page, 'Dashboard').click(); await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect.poll(() => drive.named('Museum.pjx')!.data.toString()).toContain('Late wall'); await expect(note(page)).toHaveCount(0); expect(await count(page, 'Surfaces')).toBe(0); // then it is let go of and closed, as Home does
  await ana.context.close();
});

test('delete from Home: only your own projects, into Archive and off Home; the one on screen says so', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), page = ana.page;
  await signIn(page); await saveShared(page, 'Opera'); await signIn(ben.page); await toolBtn(page, 'Dashboard').click();
  drive.put(undefined, { name: 'Bens.pjx', parents: [FOLDER] }, Buffer.from('{}'), 'Ben Lee');
  await page.reload(); await expect(card(page, 'Bens')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete Opera' })).toBeAttached(); await expect(page.getByRole('button', { name: 'Delete Bens' })).toHaveCount(0);
  await expect(card(ben.page, 'Opera')).toBeVisible(); await expect(ben.page.getByRole('button', { name: 'Delete Opera' })).toHaveCount(0);
  await card(page, 'Opera').hover(); await page.getByRole('button', { name: 'Delete Opera' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click(); expect(drive.named('Opera.pjx')!.parents).toEqual([FOLDER]);
  await page.getByRole('button', { name: 'Delete Opera' }).click(); await page.getByRole('dialog', { name: 'Delete “Opera”?' }).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(card(page, 'Opera')).toHaveCount(0); await expect(card(page, 'Bens')).toBeVisible();
  const archive = drive.named('Archive')!; expect(archive.parents).toEqual([FOLDER]); expect(drive.named('Opera.pjx')).toMatchObject({ parents: [archive.id] }); expect(drive.named('Opera.pjx')!.trashed).toBeFalsy();
  await expect(page.locator('.continue-name', { hasText: 'Opera' })).toHaveCount(0); await page.getByRole('tab', { name: 'On this device' }).click(); await expect(page.locator('.home')).not.toContainText('Opera');
  await expect(note(page)).toContainText('Not in the shared folder any more');
  await page.keyboard.press('Escape'); await save(page); await page.getByRole('button', { name: 'Shared folder' }).last().click(); // Save puts it back as a new file
  await expect(note(page)).toContainText('Saved to Shared folder'); expect([...drive.files.values()].filter((f) => f.name === 'Opera.pjx' && f.parents[0] === FOLDER)).toHaveLength(1);
  await ana.context.close(); await ben.context.close();
});

test('deleted on one device while open on another: Save there leaves the archived file alone, and unsaved work stays on Home', async ({ browser }) => {
  const drive = new FakeDrive(), mac = await person(browser, drive, 'Ana Cruz'), ipad = await person(browser, drive, 'Ana Cruz'), page = mac.page;
  await signIn(page); await saveShared(page, 'Opera'); await signIn(ipad.page);
  await rename(page, 'Late wall');
  await ipad.page.getByRole('button', { name: 'Delete Opera' }).click(); await ipad.page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(card(ipad.page, 'Opera')).toHaveCount(0); const { id, headRevisionId } = drive.named('Opera.pjx')!;
  await save(page); await expect(page.getByRole('dialog', { name: 'Save as' })).toBeVisible(); await page.getByRole('button', { name: 'Shared folder' }).last().click();
  await expect(note(page)).toContainText('Saved to Shared folder'); expect(drive.files.get(id)!.headRevisionId).toBe(headRevisionId);
  // the new one, deleted here with changes that never went up
  await expect.poll(() => page.evaluate((was) => { const { store, actions } = (window as any).__pjx.app; return actions.file.entry(store.project.value.id).drive?.id ?? was; }, id)).not.toBe(id);
  await page.route('**/upload/drive/**', (r) => r.abort()); await rename(page, 'Later wall'); await toolBtn(page, 'Dashboard').click(); await expect(page.locator('.toast', { hasText: 'Not released' })).toBeVisible(); await page.getByRole('button', { name: 'Delete Opera' }).click(); await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(card(page, 'Opera')).toHaveCount(0); await expect(page.locator('.continue-name')).toHaveText('Opera');
  await mac.context.close(); await ipad.context.close();
});

test('rename from Home: the file, the copy here and the one the other person has open', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), page = ana.page, title = (p: Page) => p.getByLabel('Project name');
  await signIn(page); await saveShared(page, 'Opera');
  const rev = drive.named('Opera.pjx')!.headRevisionId, others = drive.put(undefined, { name: 'Taken.pjx', parents: [FOLDER] }, Buffer.from('{}'), 'Ben Lee');
  // Ben renames Ana's project while she has it open
  await signIn(ben.page); await card(ben.page, 'Opera').hover(); await ben.page.getByRole('button', { name: 'Rename Opera' }).click();
  await ben.page.getByLabel('New name').fill('Mall/Dubai'); await ben.page.getByLabel('New name').press('Enter');
  await expect(card(ben.page, 'Mall_Dubai')).toBeVisible(); await expect.poll(() => drive.named('Mall_Dubai.pjx')?.headRevisionId).toBe(rev);
  // her next Save keeps his name
  await rename(page, 'Back wall'); await save(page); await expect.poll(() => drive.named('Mall_Dubai.pjx')?.data.toString()).toContain('Back wall');
  await expect(title(page)).toHaveValue('Mall_Dubai'); expect(drive.named('Opera.pjx')).toBeUndefined();
  // she renames it in the list: the project on screen follows and has nothing to save; a name in use gets a number
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'start'; }); await page.getByRole('radio', { name: 'List' }).click(); await card(page, 'Mall_Dubai').hover(); // Home as at start-up, with the project open behind it
  await page.getByRole('button', { name: 'Rename Mall_Dubai' }).click(); await page.getByLabel('New name').fill('Taken'); await page.getByLabel('New name').press('Enter');
  await expect(title(page)).toHaveValue('Taken 2'); expect(drive.named('Taken 2.pjx')).toBeTruthy(); expect(drive.named('Taken.pjx')!.id).toBe(others.id);
  await expect(page.locator('.unsaved-dot.on')).toHaveCount(0);
  // Ben, who has never opened it, gets the new name too
  await ben.page.reload(); await card(ben.page, 'Taken 2').click(); await ben.page.getByRole('button', { name: 'Open to look' }).click(); await expect(title(ben.page)).toHaveValue('Taken 2');
  await ana.context.close(); await ben.context.close();
});

test('two projects never end up with one name: Undo leaves the name alone, and a name in use gets a number', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, title = page.getByLabel('Project name'), files = () => [...drive.files.values()].filter((f) => f.name.endsWith('.pjx') && f.parents.includes(FOLDER)).map((f) => f.name).sort();
  await signIn(page); await saveShared(page, 'Ajman'); await rename(page, 'Track wall'); const first = drive.named('Ajman.pjx')!;
  await page.keyboard.press('Control+Shift+s'); await page.getByLabel('Name', { exact: true }).fill('Track'); await page.getByRole('button', { name: 'Shared folder' }).last().click();
  await expect.poll(files).toEqual(['Ajman.pjx', 'Track.pjx']); await expect(note(page)).toContainText('Saved to Shared folder'); const { id } = drive.named('Track.pjx')!;
  // Undo takes back the last edit, not the name given in Save as
  await page.evaluate(() => (window as any).__pjx.app.store.undo()); await expect(title).toHaveValue('Track'); expect(await wall(page)).not.toBe('Track wall');
  await save(page); await expect.poll(() => drive.files.get(id)!.data.toString()).not.toContain('Track wall'); expect(files()).toEqual(['Ajman.pjx', 'Track.pjx']);
  // the first one's name, typed in the title bar: the file and the project get a number, and the first one is left alone
  await title.fill('ajman'); await title.press('Enter'); await save(page);
  await expect.poll(files).toEqual(['Ajman.pjx', 'ajman 2.pjx']); await expect(title).toHaveValue('ajman 2'); expect(drive.files.get(id)!.name).toBe('ajman 2.pjx'); expect(drive.named('Ajman.pjx')!.headRevisionId).toBe(first.headRevisionId);
  await expect(page.locator('.unsaved-dot.on')).toHaveCount(0); await rename(page, 'Again'); await save(page); await expect.poll(() => drive.files.get(id)!.data.toString()).toContain('Again'); expect(files()).toEqual(['Ajman.pjx', 'ajman 2.pjx']);
  await ana.context.close();
});

test('Home as thumbnails or a list, with author, date and hour; the choice is remembered', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, at = new Date(2026, 11, 24, 18, 27).getTime();
  drive.put(undefined, { name: 'Opera.pjx', parents: [FOLDER], properties: { pjxAt: at.toString(36), pjxBy: 'Ana Cruz', pjxOptions: '3' } }, Buffer.from('{}'), 'Ben Lee'); // Ben's project, last saved by Ana
  await signIn(page); const text = await page.evaluate((t) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }), at);
  await expect(card(page, 'Opera').locator('.when')).toHaveText(`${text} by Ana Cruz`); await expect(card(page, 'Opera').locator('.who-by')).toHaveText('Ben Lee');
  await expect(card(page, 'Opera').locator('.opts')).toHaveText('3 options');
  await expect(page.locator('.home-top')).toContainText(/Version \d+\.\d+\.\d+/);
  await page.getByRole('radio', { name: 'List' }).click(); await expect(page.locator('.list-head')).toContainText('Author');
  const row = (await card(page, 'Opera').boundingBox())!; expect(row.height).toBeLessThan(60); expect(row.width).toBeGreaterThan(400);
  await page.reload(); await expect(page.locator('.recent.list')).toBeVisible();
  await page.getByRole('radio', { name: 'Thumbnails' }).click(); await expect(page.locator('.recent.list')).toHaveCount(0);
  await ana.context.close();
});

test('many shared projects scroll; the start buttons and the search stay', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, starts = page.locator('.home .starts').first();
  for (let i = 1; i <= 30; i++) drive.put(undefined, { name: `Show ${i}.pjx`, parents: [FOLDER], properties: { pjxAt: (1.79e12 - i * 9e7).toString(36), pjxBy: 'Ana Cruz' } }, Buffer.from('{}'), 'Ana Cruz');
  await signIn(page); await expect(card(page, 'Show 1').first()).toBeVisible();
  const top = await starts.boundingBox(), last = page.getByText('Show 30', { exact: true }); await expect(last).not.toBeInViewport();
  await page.locator('.drive-list .recent').hover(); await page.mouse.wheel(0, 9000);
  await expect(last).toBeInViewport(); expect(await starts.boundingBox()).toEqual(top); await expect(page.locator('.home-search')).toBeInViewport();
  await ana.context.close();
});

test('Home filters by date, year and author', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, now = Date.now(), old = new Date(new Date().getFullYear() - 1, 5, 3, 12);
  const put = (name: string, at: number, who: string) => drive.put(undefined, { name: `${name}.pjx`, parents: [FOLDER], properties: { pjxAt: at.toString(36), pjxBy: who } }, Buffer.from('{}'), who);
  put('Opera', now, 'Ana Cruz'); put('Museum', now, 'Ben Lee'); put('Dome', old.getTime(), 'Ben Lee');
  await signIn(page);
  const names = page.locator('.drive-list .recent-name'), pick = (n: string) => page.getByLabel(n, { exact: true });
  await expect(names).toHaveCount(3);
  expect(await pick('Author').locator('option').allTextContents()).toEqual(['All authors', 'Ana Cruz', 'Ben Lee']);
  expect(await pick('Year').locator('option').allTextContents()).toEqual(['All years', String(old.getFullYear() + 1), String(old.getFullYear())]);
  // the search follows every letter, and keeps the cursor though the results move to the top
  const search = page.getByLabel('Search projects'); await search.click();
  await page.keyboard.press('e'); await expect(names).toHaveText(['Opera', 'Museum', 'Dome']); await page.keyboard.press('u'); await expect(names).toHaveText(['Museum']);
  await page.keyboard.press('Backspace'); await expect(names).toHaveCount(3); await page.keyboard.press('Backspace'); await expect(search).toBeFocused();
  await pick('Author').selectOption('Ben Lee'); await expect(names).toHaveCount(2);
  await pick('Date').selectOption('today'); await expect(names).toHaveText(['Museum']);
  await pick('Author').selectOption('Ana Cruz'); await pick('Date').selectOption('Pick a day…'); await pick('Day').fill(`${old.getFullYear()}-06-03`);
  await expect(page.locator('.home-empty')).toHaveText('No project matches these filters.');
  await page.getByRole('button', { name: 'Clear', exact: true }).click(); await expect(names).toHaveCount(3);
  await pick('Year').selectOption(String(old.getFullYear())); await expect(names).toHaveText(['Dome']);
  await ana.context.close();
});

test('a page left open during an update says to reload', async ({ page }) => {
  await freshPreset(page); await page.route('**/assets/ShareDialog-*.js', (r) => r.fulfill({ status: 404 }));
  await (await fileItem(page, 'Share preview')).click();
  await expect(page.locator('.toast')).toHaveText('Could not open Share preview: PJxSim was updated. Reload this page to go on; your project is kept on this device');
});

test('offline: saved here, uploaded later; changed in two places: both are kept', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  await signIn(page); await saveShared(page, 'Museum');
  const file = () => drive.named('Museum.pjx')!;
  await ana.context.setOffline(true); await page.route('https://www.googleapis.com/**', (r) => r.abort());
  await rename(page, 'Offline wall'); await save(page);
  await expect(note(page)).toContainText('Waiting to upload'); expect(file().data.toString()).not.toContain('Offline wall');
  await page.unroute('https://www.googleapis.com/**'); await ana.context.setOffline(false);
  await expect.poll(() => file().data.toString()).toContain('Offline wall'); await expect(note(page)).toContainText('Saved to Shared folder');
  // someone else's version arrives
  drive.put(file().id, { properties: { pjxOpen: null, pjxBy: 'Ben Lee' } }, Buffer.from(file().data.toString().replace('Offline wall', 'Ben wall')), 'Ben Lee');
  await rename(page, 'Ana wall'); await save(page);
  await expect(page.getByRole('dialog', { name: /“Museum” was changed in two places/ })).toBeVisible();
  await page.getByRole('button', { name: 'Keep both' }).click();
  await expect.poll(() => drive.named('Museum (Ana).pjx')?.data.toString() ?? '').toContain('Ana wall');
  expect(file().data.toString()).toContain('Ben wall'); expect((await project(page)).name).toBe('Museum (Ana)');
  await ana.context.close();
});

test('Home says Offline only when Google does not answer twice', async ({ browser }) => {
  const drive = new FakeDrive(), { page, context } = await person(browser, drive, 'Ana Cruz'), state = page.locator('.drive-state');
  await signIn(page);
  await page.evaluate(() => { const w = window as any, el = document.querySelector('.drive-state')!; w.said = []; new MutationObserver(() => w.said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  let asked = 0, lost = 1;
  await page.route('https://www.googleapis.com/drive/v3/files?**', (r) => (new URL(r.request().url()).searchParams.get('q') === `'${FOLDER}' in parents and trashed = false` && asked++ < lost ? r.abort() : r.fallback()));
  const again = () => page.evaluate(() => { window.dispatchEvent(new Event('online')); });
  await again(); await expect.poll(() => asked, { timeout: 10_000 }).toBeGreaterThan(1);
  await expect(state).toContainText('Up to date'); expect((await page.evaluate(() => (window as any).said)).join()).not.toContain('Offline');
  asked = 0; lost = Infinity;
  await again(); await expect(state).toContainText('Offline', { timeout: 10_000 }); expect(asked).toBe(2);
  await context.close();
});

const MODEL = Buffer.alloc(200_000, 'model'); // its own bytes, at the end of the file
const addModel = (page: Page) => page.evaluate((text) => (window as any).__pjx.app.store.commit('Model', (d: any) => { d.assets.big = { format: 'glb', fileName: 'big.glb', data: new Blob([text], { type: 'application/octet-stream' }) }; }), MODEL.toString());
const sending = (page: Page) => expect(note(page)).toContainText('Uploading to Shared folder');

test('Save is done at once and the upload follows: work goes on, a second Save is no clash, and closing half way loses nothing', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, file = () => drive.named('Museum.pjx')!, asks = page.getByRole('dialog', { name: /changed in two places/ });
  await signIn(page); await saveShared(page, 'Museum'); await addModel(page); drive.speed = MODEL.length / 4; // four seconds each
  await rename(page, 'First'); const from = Date.now(); await page.evaluate(() => (window as any).__pjx.app.actions.saveProjectFile()); expect(Date.now() - from).toBeLessThan(2000);
  await sending(page); await expect(page.locator('.unsaved-dot')).not.toHaveClass(/ on/); expect(file().data.toString()).not.toContain('First');
  await rename(page, 'Second'); await expect(page.locator('.unsaved-dot')).toHaveClass(/ on/); await save(page); await expect(page.locator('.unsaved-dot')).not.toHaveClass(/ on/);
  await rename(page, 'Not saved yet');
  await expect(note(page)).toContainText('Saved to Shared folder', { timeout: 15_000 }); await expect(page.locator('.unsaved-dot')).toHaveClass(/ on/);
  expect(file().data.toString()).toContain('"Second"'); expect(file().data.subarray(-MODEL.length).equals(MODEL)).toBe(true); await expect(asks).toHaveCount(0);
  // leaving asks; closed all the same, the save goes up the next time, models and all
  drive.speed = MODEL.length / 20; await rename(page, 'Third'); await save(page); await sending(page);
  const leave = page.waitForEvent('dialog'); void page.close({ runBeforeUnload: true }); expect((await leave).type()).toBe('beforeunload'); await (await leave).accept(); await expect.poll(() => page.isClosed()).toBe(true);
  expect(file().properties.pjxOpen).toContain('Ana'); expect(file().data.toString()).not.toContain('Third'); // nobody else starts from the version before
  drive.speed = 0; const again = await ana.context.newPage(); await again.goto('/');
  await expect.poll(() => file().data.toString()).toContain('Third'); expect(file().data.subarray(-MODEL.length).equals(MODEL)).toBe(true); await expect(again.locator('.toast', { hasText: 'two places' })).toHaveCount(0);
  expect([...drive.files.values()].filter((f) => f.name.startsWith('Museum'))).toHaveLength(1);
  await ana.context.close();
});

test('an upload whose answer got lost is not a clash', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, file = () => drive.named('Museum.pjx')!;
  await signIn(page); await saveShared(page, 'Museum'); await rename(page, 'Arrived');
  await expect.poll(() => [...drive.files.values()].some((f) => f.name.endsWith('.jpg'))).toBe(true); // Home's picture is up, or the route below takes it for the project
  await page.route('https://www.googleapis.com/up?**', async (r) => { drive.put(file().id, { properties: await page.evaluate(() => (window as any).last) }, r.request().postDataBuffer(), 'Ana Cruz'); await r.abort(); });
  await page.route('**/upload/drive/**', async (r) => { const { properties } = r.request().postDataJSON() ?? {}; if (properties) await page.evaluate((p) => { (window as any).last = p; }, properties); await r.fallback(); });
  await save(page); await expect(note(page)).toContainText('Waiting to upload'); expect(file().data.toString()).toContain('Arrived'); const rev = file().headRevisionId;
  await page.unrouteAll(); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(note(page)).toContainText('Saved to Shared folder'); expect(file().headRevisionId).toBe(rev); await rename(page, 'Next'); await save(page); await expect.poll(() => file().data.toString()).toContain('Next');
  await ana.context.close();
});

test('Home while it uploads: open it again at once, or it is released when the upload is done; Save as meanwhile makes both files', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, file = (n = 'Museum') => drive.named(`${n}.pjx`), release = page.getByRole('button', { name: 'Release edit' });
  await signIn(page); await saveShared(page, 'Museum'); await addModel(page); drive.speed = MODEL.length / 4;
  await rename(page, 'On its way'); await toolBtn(page, 'Dashboard').click(); await expect(page.locator('.home')).toBeVisible(); await page.waitForTimeout(700);
  await page.locator('.continue').getByRole('button', { name: 'Open' }).click(); await expect(page.locator('.home')).toHaveCount(0, { timeout: 1500 }); expect(file()!.data.toString()).not.toContain('On its way'); await expect(release).toBeVisible();
  await expect(note(page)).toContainText('Saved to Shared folder', { timeout: 10_000 }); expect(file()!.data.toString()).toContain('On its way'); await expect(release).toBeVisible(); expect(file()!.properties.pjxOpen).toBeTruthy();
  // Release, and a change after it: that goes up too before anyone gets the project
  await rename(page, 'Before'); await release.click(); await expect(note(page)).toContainText('Uploading, then released'); await rename(page, 'After'); expect(file()!.properties.pjxOpen).toBeTruthy();
  await expect(note(page)).toContainText('Free to edit', { timeout: 20_000 }); expect(file()!.data.toString()).toContain('After'); expect(file()!.properties.pjxOpen).toBeFalsy(); await page.getByRole('button', { name: 'Edit', exact: true }).click(); await expect(release).toBeVisible();
  // Save as
  await rename(page, 'For the first'); await save(page); await sending(page); await rename(page, 'For the second');
  await page.keyboard.press('Control+Shift+s'); await page.getByLabel('Name', { exact: true }).fill('Copy'); await page.getByRole('button', { name: 'Shared folder' }).last().click();
  await expect.poll(() => file('Copy')?.data.toString() ?? '', { timeout: 20_000 }).toContain('For the second'); expect(file()!.data.toString()).toContain('For the first'); expect(file()!.data.toString()).not.toContain('For the second');
  await expect(note(page)).toContainText('Saved to Shared folder'); await expect(release).toBeVisible(); await expect.poll(() => file()!.properties.pjxOpen).toBeFalsy(); expect(file('Copy')!.properties.pjxOpen).toBeTruthy();
  await ana.context.close();
});

test('Save a copy into the shared folder: a second project with its models and a picture, while the first stays open and unsaved', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, file = (n = 'Museum') => drive.named(`${n}.pjx`), light = page.locator('.unsaved-dot.on');
  await signIn(page); await saveShared(page, 'Museum'); await addModel(page); await rename(page, 'Only in the copy'); const { id } = await project(page), rev = file()!.headRevisionId;
  await saveMenu(page, 'Save a copy'); await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Museum copy');
  await page.getByRole('dialog', { name: 'Save a copy' }).getByRole('button', { name: 'Shared folder' }).click();
  await expect(page.locator('.toast', { hasText: 'You are still in “Museum”' })).toBeVisible();
  await expect.poll(() => file('Museum copy')?.data.toString() ?? '').toContain('Only in the copy');
  const raw = file('Museum copy')!.data, from = raw.indexOf('\n') + 1, copy = JSON.parse(raw.subarray(from, from + +raw.subarray(0, from).toString().split(' ')[3]).toString()); // the package: a line, the JSON, the models expect(copy.name).toBe('Museum copy'); expect(copy.id).not.toBe(id); expect(raw.subarray(-MODEL.length).equals(MODEL)).toBe(true);
  await expect.poll(() => file('Museum copy')!.properties.pjxOpen).toBeFalsy(); await expect.poll(() => drive.named(`${file('Museum copy')!.id}.jpg`)).toBeTruthy();
  // still in the first one, with its change to save
  expect((await project(page)).id).toBe(id); expect(file()!.headRevisionId).toBe(rev); expect(file()!.properties.pjxOpen).toBeTruthy(); await expect(light).toHaveCount(1);
  await save(page); await expect(light).toHaveCount(0); await expect.poll(() => file()!.data.toString()).toContain('Only in the copy');
  // a second copy gets a number; Cancel makes none
  await saveMenu(page, 'Save a copy'); await page.getByRole('button', { name: 'Shared folder' }).last().click(); await expect.poll(() => file('Museum copy 2')).toBeTruthy();
  await saveMenu(page, 'Save a copy'); await page.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(500); expect([...drive.files.values()].filter((f) => f.name.endsWith('.pjx'))).toHaveLength(3);
  // the copy opens like any other
  await toolBtn(page, 'Dashboard').click(); await page.getByRole('tab', { name: 'Shared folder' }).click(); await card(page, 'Museum copy').first().click(); await expect(page.locator('.home')).toHaveCount(0);
  await expect(page.getByLabel('Project name')).toHaveValue(/Museum copy/); expect(await wall(page)).toBe('Only in the copy');
  await ana.context.close();
});

test('duplicate from Home: a project of its own in the shared folder, with its picture; the original stays as it is', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), ben = await person(browser, drive, 'Ben Lee'), page = ben.page;
  await signIn(ana.page); await saveShared(ana.page, 'Opera'); await expect.poll(() => drive.named(`${drive.named('Opera.pjx')!.id}.jpg`)).toBeTruthy();
  const { id } = await project(ana.page), rev = drive.named('Opera.pjx')!.headRevisionId;
  await signIn(page); await card(page, 'Opera').click(); await page.getByRole('button', { name: 'Open to look' }).click(); await expect(page.locator('.home')).toHaveCount(0); // so his device knows the original
  await toolBtn(page, 'Dashboard').click(); await expect(card(page, 'Opera').locator('img')).toBeVisible();
  await card(page, 'Opera').hover(); await page.getByRole('button', { name: 'Duplicate Opera', exact: true }).click();
  await expect(page.locator('.drive-list .recent-name')).toHaveText(['Opera copy', 'Opera']); await expect(card(page, 'Opera copy').locator('img')).toBeVisible();
  const copy = drive.named('Opera copy.pjx')!; expect(copy).toMatchObject({ owner: 'Ben Lee', parents: [FOLDER] }); expect(copy.properties.pjxOpen).toBeUndefined();
  await card(page, 'Opera copy').hover(); await page.getByRole('button', { name: 'Duplicate Opera copy', exact: true }).click(); await expect(card(page, 'Opera copy 2')).toBeVisible();
  // it opens to edit, and what is saved in it stays out of the original
  await card(page, 'Opera copy').filter({ hasNotText: 'copy 2' }).click(); await expect(page.getByLabel('Project name')).toHaveValue('Opera copy'); expect((await project(page)).id).not.toBe(id);
  await rename(page, 'Only in the copy'); await save(page); await expect.poll(() => drive.named('Opera copy.pjx')!.data.toString()).toContain('Only in the copy');
  expect(drive.named('Opera.pjx')!.headRevisionId).toBe(rev);
  await ana.context.close(); await ben.context.close();
});

test('every control of the shared folder has help', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  const missing = () => page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx;
    return [...document.querySelectorAll('[data-help],button,select,input,label.f,[role=tab],[role=radio]')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => controlName(e).name); });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible(); expect(await missing()).toEqual([]);
  await signIn(page); await saveShared(page, 'Opera'); expect(await missing()).toEqual([]); expect(drive.named('Opera.pjx')!.properties.pjxOptions).toBe('1');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('x', (d: any) => { d.layers.push({ id: 'B', name: 'Option B' }); d.shares = [{ id: 's', project: d.id, name: 'V1', kind: 'live', options: [{ id: 'B', name: 'B' }], at: 1, pin: '1234', fileId: 'f' }, { id: 't', project: d.id, name: 'V2', kind: 'snapshot', options: [], at: 1, fileId: 'g', stopped: 2 }, { id: 'u', project: d.id, name: 'V3', kind: 'file', options: [], at: 1 }]; }));
  await (await fileItem(page, 'Share preview')).click(); await expect(page.getByRole('switch', { name: 'Share V1' })).toBeChecked(); expect(await missing()).toEqual([]); await page.getByRole('button', { name: 'Delete V1' }).click(); expect(await missing()).toEqual([]);
  await page.keyboard.press('Escape'); await openSettings(page, 'Shared folder'); await expect(page.getByText('ana.cruz@example.com')).toBeVisible(); expect(await missing()).toEqual([]);
  await ana.context.close();
});

test('an author name chosen in Settings shows everywhere instead of the Google name, for everyone', async ({ browser }) => {
  const drive = new FakeDrive(), weird = 'ana.98.x', ana = await person(browser, drive, weird), ben = await person(browser, drive, 'Ben Lee'), a = ana.page, b = ben.page;
  drive.put(undefined, { name: 'Old show.pjx', parents: [FOLDER], properties: { pjxBy: weird } }, Buffer.from('{}'), weird); // saved before there were author names
  drive.put(undefined, { name: 'Bens show.pjx', parents: [FOLDER], properties: { pjxBy: weird } }, Buffer.from('{}'), 'Ben Lee');
  await signIn(a); await expect(card(a, 'Old show').locator('.who-by')).toHaveText(weird); await saveShared(a, 'Opera house');
  await openSettings(a, 'Shared folder'); const field = a.getByLabel('Author name'); await expect(field).toHaveValue(weird);
  await field.fill('  Ana | Cruz '); await field.press('Enter'); await expect(a.locator('.toast', { hasText: 'Your author name is Ana Cruz' })).toBeVisible(); await expect(field).toHaveValue('Ana Cruz');
  await closeSettings(a); await rename(a, 'Back wall'); await save(a);
  await expect.poll(() => drive.named('Opera house.pjx')!.properties.pjxBy).toBe('Ana Cruz'); expect(drive.named('Opera house.pjx')!.properties.pjxOpen).toContain('Ana Cruz');
  await signIn(b); for (const n of ['Old show', 'Opera house']) await expect(card(b, n).locator('.who-by')).toHaveText('Ana Cruz');
  await expect(card(b, 'Bens show').locator('.when')).toContainText('by Ana Cruz'); await expect(b.locator('.drive-list')).not.toContainText(weird);
  await a.reload(); await card(a, 'Opera house').click(); await expect(note(a)).toContainText('Saved to Shared folder'); await openSettings(a, 'Shared folder'); await expect(field).toHaveValue('Ana Cruz');
  await field.fill(''); await field.press('Enter'); await expect(field).toHaveValue(weird); // cleared: the Google name again
  await ana.context.route('https://www.googleapis.com/**', (r) => r.abort());
  await field.fill('Nobody'); await field.press('Enter'); await expect(a.locator('.toast', { hasText: 'Could not change your name' })).toBeVisible(); await expect(field).toHaveValue(weird);
  await ana.context.close(); await ben.context.close();
});

test('settings: a setup code sets up the other device', async ({ page }) => {
  await freshPreset(page); await openSettings(page, 'Shared folder');
  await page.getByLabel('Setup code').fill('hello'); await page.getByRole('button', { name: 'Use this code' }).click();
  await expect(page.locator('.toast', { hasText: 'not a setup code' })).toBeVisible();
  await page.getByLabel('Folder link').fill('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn?usp=sharing');
  await page.getByLabel('Web client ID').fill('web.test'); await page.getByLabel('Desktop client ID').fill('desk.test'); await page.getByLabel('Desktop client secret').fill('x'); await page.getByLabel('API key').fill('KEY');
  await page.getByRole('button', { name: 'Use this folder' }).click();
  await expect(page.getByText('Not signed in')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:drive')!).folder)).toBe('1AbCdEfGhIjKlMn');
  await page.getByRole('button', { name: 'Stop using the shared folder here' }).click(); await expect(page.getByLabel('Setup code')).toBeVisible();
  const code = 'PJXDRIVE-' + Buffer.from(JSON.stringify([CONFIG.folder, 'w', 'd', 's', 'k', '', ''])).toString('base64');
  await page.getByLabel('Setup code').fill(code); await page.getByRole('button', { name: 'Use this code' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:drive')!).folder)).toBe(CONFIG.folder);
});

test('share links: a snapshot stays, a live link follows, the client sees only the ticked options, with a PIN', async ({ browser }) => {
  test.setTimeout(240_000);
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  await signIn(page); await saveShared(page, 'Festival');
  // options B (two projectors more) and C (secret)
  const opts = await page.evaluate(() => { const { store } = (window as any).__pjx.app; store.commit('Options', (d: any) => {
    const p = d.projectors[0]; p.pattern = 'surface'; const stage = (id: string, name: string) => ({ surfaces: structuredClone(d.surfaces), projectors: [{ ...structuredClone(p), id, name }], seats: [], cameras: [], measurements: [], nodes: [], effectors: [], instances: [] });
    d.layers.push({ id: 'B', name: 'Option B', stage: stage('b1', 'B one') }, { id: 'C', name: 'Secret C', stage: stage('c1', 'Hidden one') });
  }); return store.project.value.activeLayerId; });
  await save(page); await expect(page.locator('.toast', { hasText: 'Saved Festival' })).toBeVisible();
  const share = async (way: string, name: string, pin = '', options: string[] = []) => {
    await (await fileItem(page, 'Share preview')).click();
    await page.getByRole('radio', { name: way }).click(); await page.getByLabel('Name of the share').fill(name);
    for (const o of options) await page.getByRole('checkbox', { name: o }).check();
    if (pin) { await page.getByLabel('PIN code').fill('12'); await expect(page.getByRole('button', { name: 'Get the link' })).toBeDisabled(); await page.getByLabel('PIN code').fill(pin); }
    await page.getByRole('button', { name: 'Get the link' }).click();
    await expect(page.getByRole('heading', { name: 'The link is ready' })).toBeVisible({ timeout: 90_000 });
    const link = await page.getByLabel(`Link of ${name}`).inputValue(); await page.getByRole('button', { name: 'Done' }).click();
    return link;
  };
  const frozen = await share('Snapshot link', 'First idea', '4821', ['Option B']);
  expect(frozen).toMatch(new RegExp(`^${SITE.replace(/\./g, '\\.')}view\\.html#[\\w-]+\\.KEY$`));
  expect((await project(page)).activeLayerId).toBe(opts); expect(await page.locator('#app').getAttribute('inert')).toBeNull();
  const live = await share('Live link', 'For the client');
  await page.keyboard.press('Control+z'); expect((await project(page)).shares).toHaveLength(2); // Undo is about the stage
  const at = (link: string) => drive.files.get(/#([\w-]+)\./.exec(link)![1])!, was = [at(frozen).headRevisionId, at(live).headRevisionId];
  expect(JSON.stringify([...drive.files.values()].map((f) => [f.name, f.properties]))).not.toContain('4821'); expect(at(frozen).data.toString().replace(/data-box>[\w+/=]+/, '')).not.toMatch(/4821|Festival/); // the locked part is random letters: 4821 can turn up there by chance
  await page.keyboard.press('Control+y'); await rename(page, 'Later wall'); await save(page);
  await expect.poll(() => at(live).headRevisionId, { timeout: 90_000 }).not.toBe(was[1]); expect(at(frozen).headRevisionId).toBe(was[0]);

  // the client, in a browser that knows nothing
  const guest = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await drive.connect(guest, 'Nobody', false);
  const c = await guest.newPage(), f = c.frameLocator('iframe[title="Share preview"]'), names = () => c.frames()[1].evaluate(() => { const p = (window as any).__viewer.store.project.value; return { text: JSON.stringify(p), own: p.projectors.length }; });
  await c.goto(frozen);
  await f.getByLabel('PIN').fill('0000'); await f.getByRole('button', { name: 'Open' }).click(); await expect(f.getByText('That PIN is not right')).toBeVisible({ timeout: 20_000 });
  await f.getByLabel('PIN').fill('4821'); await f.getByRole('button', { name: 'Open' }).click();
  await expect(f.getByRole('heading', { name: 'Festival' })).toBeVisible({ timeout: 30_000 }); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); await expect(f.locator('#poster')).toHaveCount(0, { timeout: 30_000 });
  const a = await names(); expect(a.text).not.toMatch(/Later wall|Hidden one|Secret C/); expect(a.own).toBeGreaterThan(1);
  const id = f.getByRole('button', { name: 'Projector ID' }); await expect(id).toHaveAttribute('aria-pressed', 'false'); await id.click();
  await f.getByRole('button', { name: /^Option: / }).click(); await expect(f.getByRole('group', { name: 'Options' }).getByRole('button')).toHaveCount(2);
  await f.getByRole('button', { name: 'Option B', exact: true }).click(); const b = await names(); expect(b.own).toBe(1); expect(b.text).toContain('B one'); await expect(id).toHaveAttribute('aria-pressed', 'true'); // the client's switch stays on in the other option
  await f.getByRole('button', { name: 'Equipment' }).click(); await expect(f.locator('.v-eq tr.total td').nth(1)).toHaveText('1');
  await c.goto('about:blank'); await c.goto(live);
  await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); await expect(f.locator('#poster')).toHaveCount(0, { timeout: 40_000 }); expect((await names()).text).toContain('Later wall'); await expect(f.getByRole('button', { name: /^Option: / })).toHaveCount(0);

  // the owner looks up the PIN and stops the snapshot
  await (await fileItem(page, 'Share preview')).click();
  const row = page.locator('.shared li', { hasText: 'First idea' }); await expect(row).toContainText('PIN 4821'); await expect(row).toContainText('Option B');
  await row.getByRole('switch').click(); await expect(row).toContainText('Stopped'); await expect(row).toContainText('PIN 4821'); await expect(row.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
  await c.goto('about:blank'); await c.goto(frozen); await expect(c.getByText('not shared any more')).toBeVisible();
  // it starts again: the same link and PIN
  await row.getByRole('switch').click(); await expect(row.getByRole('switch')).toBeChecked(); expect(at(frozen).headRevisionId).toBe(was[0]);
  await c.goto('about:blank'); await c.goto(frozen); await f.getByLabel('PIN').fill('4821'); await f.getByRole('button', { name: 'Open' }).click(); await expect(f.getByRole('heading', { name: 'Festival' })).toBeVisible({ timeout: 30_000 });
  // a stopped live link stays closed through a Save, and shows the latest when it starts again
  const liveRow = page.locator('.shared li', { hasText: 'For the client' }), rev = at(live).headRevisionId;
  await liveRow.getByRole('switch').click(); await expect(liveRow).toContainText('Stopped'); await page.keyboard.press('Escape');
  await rename(page, 'Newest wall'); await save(page); await expect(page.locator('.toast', { hasText: 'Saved Festival' })).toBeVisible(); expect(at(live)).toMatchObject({ headRevisionId: rev, anyone: false });
  expect((await project(page)).shares.map((s: any) => !!s.stopped)).toEqual([false, true]);
  await (await fileItem(page, 'Share preview')).click(); await liveRow.getByRole('switch').click(); await expect(liveRow.getByRole('switch')).toBeChecked({ timeout: 90_000 });
  await c.goto('about:blank'); await c.goto(live); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); expect((await names()).text).toContain('Newest wall');
  // the shared folder itself open to anyone: the page has to go, the line stays
  at(frozen).always = true; await row.getByRole('switch').click(); await expect(page.locator('.toast', { hasText: 'can’t start again' })).toBeVisible(); expect(at(frozen)).toBeUndefined(); await expect(row).toContainText('Stopped');
  await row.getByRole('switch').click(); await expect(page.locator('.toast', { hasText: 'Make a new link' })).toBeVisible(); await expect(row).toContainText('Stopped');
  await guest.close(); await ana.context.close();
});

test('a snapshot link shows another version: the same link and PIN, an open page follows, and the old version can come back', async ({ browser }) => {
  test.setTimeout(240_000);
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  await signIn(page); await saveShared(page, 'Festival'); const own = await project(page);
  // a snapshot by hand, of what is not saved yet
  const versions = () => page.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; });
  await rename(page, 'Snap wall'); await versions(); await page.getByLabel('Name of the snapshot').fill('Client meeting'); await page.getByRole('button', { name: 'Add snapshot' }).click();
  await expect(page.locator('.snapshots li', { hasText: 'Client meeting' })).toContainText('Ana Cruz'); expect([...drive.files.values()].find((f) => f.properties.pjxName)!.data.toString()).toContain('Snap wall'); await page.keyboard.press('Escape'); await page.evaluate(() => { (window as any).__pjx.overlay.value = null; });
  await rename(page, 'First wall');
  await (await fileItem(page, 'Share preview')).click(); await page.getByLabel('Name of the share').fill('Venue'); await page.getByLabel('PIN code').fill('4821'); await page.getByRole('button', { name: 'Get the link' }).click();
  await expect(page.getByRole('heading', { name: 'The link is ready' })).toBeVisible({ timeout: 90_000 }); const link = await page.getByLabel('Link of Venue').inputValue(); await page.getByRole('button', { name: 'Done' }).click();
  const guest = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await drive.connect(guest, 'Nobody', false);
  const c = await guest.newPage(), f = c.frameLocator('iframe[title="Share preview"]');
  const enter = async (wall: string) => { await f.getByLabel('PIN').fill('4821'); await f.getByRole('button', { name: 'Open' }).click(); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); expect(await c.frames()[1].evaluate(() => JSON.stringify((window as any).__viewer.store.project.value))).toContain(wall); };
  await c.goto(link); await enter('First wall');
  await rename(page, 'Second wall');
  const row = page.locator('.shared li', { hasText: 'Venue' }), to = async (version: string) => {
    if (!await row.count()) await (await fileItem(page, 'Share preview')).click();
    await row.getByRole('button', { name: 'Change version' }).click(); await page.getByRole('radio', { name: version }).click(); await expect(page.getByRole('radio', { name: version })).toBeChecked({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Change the link' }).click(); await expect(row).toContainText('Shows', { timeout: 60_000 }); expect((await project(page)).shares[0].fileId).toBe(/#([\w-]+)\./.exec(link)![1]);
  };
  // the stage as it is now: the open page changes by itself
  await to('The stage as it is now'); await expect(f.getByLabel('PIN')).toBeVisible({ timeout: 25_000 }); await enter('Second wall');
  await to('Venue'); await expect(row).toContainText('Shows Venue'); await expect(f.getByLabel('PIN')).toBeVisible({ timeout: 25_000 }); await enter('First wall');
  await to('Client meeting'); await expect(f.getByLabel('PIN')).toBeVisible({ timeout: 25_000 }); await enter('Snap wall');
  // a new share straight from a snapshot
  await page.getByLabel('Your client sees').selectOption({ index: 1 }); await expect(page.getByLabel('Your client sees')).not.toHaveValue(''); await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('iframe[title="What your client will see"]')).toHaveAttribute('srcdoc', /Festival/, { timeout: 60_000 }); await page.frameLocator('iframe[title="What your client will see"]').getByRole('button', { name: 'Reset view' }).waitFor({ timeout: 40_000 });
  const look = page.frames().find((x) => x !== page.mainFrame())!; expect(await look.evaluate(() => JSON.stringify((window as any).__viewer.store.project.value))).toContain('Snap wall'); await page.getByRole('button', { name: 'Back', exact: true }).click(); await page.keyboard.press('Escape');
  // the project itself is as it was
  const now = await project(page); expect(now.id).toBe(own.id); expect(now.surfaces[0].name).toBe('Second wall'); expect(await page.locator('#app').getAttribute('inert')).toBeNull(); expect(now.shares).toHaveLength(1);
  await rename(page, 'Still mine'); expect(await wall(page)).toBe('Still mine');
  await guest.close(); await ana.context.close();
});

test('dimensions: a live link keeps the ticks at every Save, and a snapshot link can change them', async ({ browser }) => {
  test.setTimeout(240_000);
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page;
  await signIn(page); await saveShared(page, 'Festival');
  const line = (id: string, label: string) => page.evaluate(([id, label]) => (window as any).__pjx.app.store.commit('Line', (d: any) => { d.measurements.push({ id, a: [0, 0, 0], b: [4, 0, 0], label }); }), [id, label]);
  await line('q1', 'Stage width'); await line('q2', 'Budget note');
  const box = (name: string) => page.getByRole('checkbox', { name, exact: true });
  const share = async (way: string, name: string) => {
    await (await fileItem(page, 'Share preview')).click(); await page.getByRole('radio', { name: way }).click(); await page.getByLabel('Name of the share').fill(name); await box('Budget note').uncheck();
    await page.getByRole('button', { name: 'Get the link' }).click(); await expect(page.getByRole('heading', { name: 'The link is ready' })).toBeVisible({ timeout: 90_000 });
    const link = await page.getByLabel(`Link of ${name}`).inputValue(); await page.getByRole('button', { name: 'Done' }).click(); return link;
  };
  const live = await share('Live link', 'Follow'), frozen = await share('Snapshot link', 'Fixed'), at = (link: string) => drive.files.get(/#([\w-]+)\./.exec(link)![1])!;
  const guest = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await drive.connect(guest, 'Nobody', false);
  const c = await guest.newPage(), f = c.frameLocator('iframe[title="Share preview"]');
  const seen = async (link: string) => { await c.goto('about:blank'); await c.goto(link); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); return c.frames()[1].evaluate(() => (window as any).__viewer.store.project.value.measurements.map((m: any) => m.label)); };
  expect(await seen(live)).toEqual(['Stage width']); expect(await seen(frozen)).toEqual(['Stage width']);
  // drawn later: in the live link at the next Save; the unticked one stays out
  const was = at(live).headRevisionId; await line('q3', 'New height'); await save(page); await expect.poll(() => at(live).headRevisionId, { timeout: 90_000 }).not.toBe(was);
  expect(await seen(live)).toEqual(['Stage width', 'New height']);
  // the snapshot link: its ticks come back in Change version, and can change
  await (await fileItem(page, 'Share preview')).click(); const row = page.locator('.shared li', { hasText: 'Fixed' }); await expect(row).toContainText('without 1 dimension');
  await row.getByRole('button', { name: 'Change version' }).click(); await expect(box('Budget note')).not.toBeChecked(); await box('Budget note').check(); await box('Stage width').uncheck();
  await page.getByRole('button', { name: 'Change the link' }).click(); await expect(row).toContainText('Shows', { timeout: 60_000 });
  expect(await seen(frozen)).toEqual(['Budget note', 'New height']); expect((await project(page)).measurements).toHaveLength(3);
  await guest.close(); await ana.context.close();
});

test('views: each opening counts with its time, after the PIN; the owner’s Preview, a quick reload and a new version don’t', async ({ browser }) => {
  test.setTimeout(240_000);
  const base = new FakeDatabase(); await base.start(); base.old = true;
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz', base.url), page = ana.page, times = () => Object.values(base.views).flatMap((v) => Object.keys(v.times ?? {})).length;
  try {
    await signIn(page); await saveShared(page, 'Harbour');
    await page.evaluate(() => (window as any).__pjx.app.store.commit('x', (d: any) => { d.shares = [{ id: 'old', project: d.id, name: 'Before', kind: 'snapshot', options: [{ id: d.activeLayerId, name: 'A' }], at: 1, fileId: 'gone' }]; }));
    await (await fileItem(page, 'Share preview')).click();
    await page.getByLabel('Name of the share').fill('Client'); await page.getByLabel('PIN code').fill('4821');
    await page.getByRole('button', { name: 'Preview', exact: true }).click(); const look = page.frameLocator('iframe[title="What your client will see"]');
    await expect(look.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 });
    await page.getByRole('button', { name: 'Get the link' }).click(); await expect(page.getByRole('heading', { name: 'The link is ready' })).toBeVisible({ timeout: 60_000 });
    const link = await page.getByLabel('Link of Client').inputValue(); await page.getByRole('button', { name: 'Done' }).click();
    // rules from before: the share works all the same, and the list says what is missing
    await (await fileItem(page, 'Share preview')).click(); await expect(page.locator('.shared')).toContainText('needs its new rules'); expect(base.views).toEqual({}); await page.keyboard.press('Escape');
    // the new rules: the list switches the count on by itself
    base.old = false; const row = page.locator('.shared li', { hasText: 'Client' });
    await (await fileItem(page, 'Share preview')).click(); await expect(row).toContainText('Not viewed yet'); await expect(page.locator('.shared li', { hasText: 'Before' })).toContainText('not counted'); expect(Object.values(base.views)).toEqual([{ on: true }]); await page.keyboard.press('Escape');

    const guest = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await drive.connect(guest, 'Nobody', false);
    const visit = async () => { const c = await guest.newPage(), f = c.frameLocator('iframe[title="Share preview"]'), open = async () => { await expect(f.getByLabel('PIN')).toBeVisible(); await f.getByLabel('PIN').fill('4821'); await f.getByRole('button', { name: 'Open' }).click(); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); };
      await c.goto(link); await expect(f.getByLabel('PIN')).toBeVisible(); const before = times(); await open(); await expect.poll(times).toBe(before + 1); return { c, open }; };
    const { c, open } = await visit(); await expect.poll(() => c.evaluate(() => sessionStorage.length)).toBe(1); /* the page has heard that it is counted: a slow machine reloads sooner */ await c.reload(); await open(); await c.waitForTimeout(1500); expect(times()).toBe(1);
    const second = await visit();
    // another version behind the link: the open page changes, still the same view, and the next one counts for this share too
    await (await fileItem(page, 'Share preview')).click(); await row.getByRole('button', { name: 'Change version' }).click(); await page.getByRole('button', { name: 'Change the link' }).click(); await expect(row).toContainText('Shows', { timeout: 60_000 }); await page.keyboard.press('Escape');
    await expect(second.c.frameLocator('iframe[title="Share preview"]').getByLabel('PIN')).toBeVisible({ timeout: 25_000 }); await second.open(); await second.c.waitForTimeout(1500); expect(times()).toBe(2); expect(Object.keys(base.views)).toHaveLength(1); await guest.close();
    await (await fileItem(page, 'Share preview')).click(); await expect(row.locator('summary')).toContainText('Viewed 2 times · last'); await row.locator('summary').click(); await expect(row.locator('ol li')).toHaveCount(2);
    if (process.env.SHOTS) { const v = Object.values(base.views)[0], n = Date.now(); v.times = Object.fromEntries([0.4, 5.2, 26, 27.5].map((h, i) => [i, n - h * 3_600_000])); await page.keyboard.press('Escape'); await (await fileItem(page, 'Share preview')).click(); await row.locator('summary').click(); await row.locator('ol').scrollIntoViewIfNeeded(); await page.locator('.dialog.share').screenshot({ path: process.env.SHOTS }); }
    await row.getByRole('switch').click(); await expect(row).toContainText('Stopped'); await expect(row.locator('summary')).toContainText('Viewed');
    // Delete asks first, then takes the page, the version kept with it and the views away
    const pages = () => [...drive.files.values()].filter((f) => f.properties.pjxShare).length; expect(pages()).toBe(2);
    await row.getByRole('button', { name: 'Delete Client' }).click(); await expect(row.getByRole('button', { name: 'Cancel' })).toBeFocused(); if (process.env.SHOTS) await page.locator('.dialog.share').screenshot({ path: process.env.SHOTS.replace('.png', '-delete.png') });
    await row.getByRole('button', { name: 'Cancel' }).click(); expect(pages()).toBe(2); await row.getByRole('button', { name: 'Delete Client' }).click(); await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(row).toHaveCount(0); expect(pages()).toBe(0); expect(base.views).toEqual({});
    const before = page.locator('.shared li', { hasText: 'Before' }); await before.getByRole('button', { name: 'Delete Before' }).click(); await before.getByRole('button', { name: 'Delete', exact: true }).click(); await expect(before).toHaveCount(0); expect((await project(page)).shares).toEqual([]);
    await ana.context.close();
  } finally { base.stop(); }
});

test('live link: the client sees the editor’s cursor and changes as they happen; paused, nothing passes', async ({ browser }) => {
  test.setTimeout(150_000);
  const base = new FakeDatabase(); await base.start();
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz', base.url), page = ana.page;
  try {
    await signIn(page); await saveShared(page, 'Harbour');
    await (await fileItem(page, 'Share preview')).click(); await page.getByRole('radio', { name: 'Live link' }).click(); await page.getByLabel('Name of the share').fill('Client');
    await page.getByLabel('PIN code').fill('4821');
    // a look first: nothing goes out
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    const look = page.frameLocator('iframe[title="What your client will see"]');
    await expect(look.getByRole('heading', { name: 'Harbour' })).toBeVisible({ timeout: 40_000 }); await expect(look.locator('#poster')).toHaveCount(0, { timeout: 40_000 }); await expect(page.getByText('after typing the PIN 4821')).toBeVisible();
    expect(drive.named('Harbour - Client.pjxV.html')).toBeUndefined();
    await page.getByRole('button', { name: 'Get the link' }).click(); await expect(page.getByRole('heading', { name: 'The link is ready' })).toBeVisible({ timeout: 60_000 });
    const link = await page.getByLabel('Link of Client').inputValue(); await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.live-note')).toHaveText('Live');

    const guest = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await drive.connect(guest, 'Nobody', false);
    const c = await guest.newPage();
    const f = c.frameLocator('iframe[title="Share preview"]'), first = () => c.frames()[1].evaluate(() => (window as any).__viewer.store.project.value.projectors[0].position[0]);
    await c.goto(link); await f.getByLabel('PIN').fill('4821'); await f.getByRole('button', { name: 'Open' }).click(); await expect(f.getByRole('button', { name: 'Reset view' })).toBeVisible({ timeout: 40_000 }); await expect(f.locator('#poster')).toHaveCount(0, { timeout: 40_000 });
    await expect(f.locator('.v-live')).toContainText('Live: Ana Cruz is working on this');
    // the cursor: at the same spot of the stage, whatever way the client looks
    const pad = (await page.locator('.view-pad').boundingBox())!, x = pad.x + pad.width / 2, y = pad.y + pad.height / 2;
    await page.mouse.move(x, y); await page.mouse.move(x + 20, y + 10);
    await expect(f.locator('.v-cursor')).toBeVisible(); await expect(f.locator('.v-cursor b')).toHaveText('Ana Cruz');
    const spot = Object.values(base.rooms).find((x) => x.cursor).cursor.at; await c.waitForTimeout(900);
    const off = await c.frames()[1].evaluate((s) => { const { vp, THREE } = (window as any).__viewer, v = new THREE.Vector3(...s).project(vp.camera), b = vp.pad.getBoundingClientRect(), h = document.querySelector('.v-cursor')!.getBoundingClientRect(); return Math.hypot(b.left + (v.x + 1) / 2 * b.width - h.left, b.top + (1 - v.y) / 2 * b.height - h.top); }, spot);
    expect(off).toBeLessThan(3);
    // a change, not saved
    const move = (v: number) => page.evaluate((v) => (window as any).__pjx.app.store.commit('Move', (d: any) => { d.projectors[0].position[0] = v; }), v);
    await move(-3.25); await expect.poll(first).toBe(-3.25); expect(await page.evaluate(() => (window as any).__pjx.app.actions.file.unsaved.value)).toBe(true);
    // paused: the client's stage stays as it is
    await page.locator('.live-note').click(); await expect(page.locator('.live-note')).toHaveText('Live paused'); await expect(f.locator('.v-live')).toHaveCount(0); await expect(f.locator('.v-cursor')).toBeHidden();
    await move(-9); await c.waitForTimeout(800); expect(await first()).toBe(-3.25); expect(Object.keys(base.rooms).filter((k) => !k.includes('_'))).toEqual([]); // with _: the room of a colleague in the app, who goes on seeing it
    await page.locator('.live-note').click(); await expect.poll(first).toBe(-9);
    // a Save makes the page anew, and the client is offered it
    await save(page); await expect(f.getByRole('button', { name: 'Load the new save' })).toBeVisible({ timeout: 40_000 });
    await f.getByRole('button', { name: 'Load the new save' }).click(); await expect(f.getByLabel('PIN')).toBeVisible();
    await guest.close(); await ana.context.close();
  } finally { base.stop(); }
});

test('desktop: closing the window while it uploads hides it, and PJxSim quits by itself once the upload is done', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, file = () => drive.named('Museum.pjx');
  await ana.context.addInitScript(() => {
    const w = window as any, back: Record<number, any> = {}, on: Record<string, number> = {}; let id = 0; w.quits = 0; w.hid = false; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    localStorage.setItem('pjx:drive:token', JSON.stringify({ token: 'T', until: Date.now() + 3e6 }));
    w.fire = (event: string) => back[on[event]]({ event, id: 1, payload: null }); w.ready = () => 'tauri://close-requested' in on;
    w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: (f: any) => { back[++id] = f; return id; }, unregisterCallback() {},
      invoke: async (cmd: string, a: any) => {
        if (cmd === 'plugin:event|listen') on[a.event] = a.handler;
        if (cmd === 'plugin:window|destroy') w.quits++; if (cmd === 'plugin:window|hide') w.hid = true; if (cmd === 'plugin:window|show') w.hid = false;
        if (cmd === 'take_opened') return []; if (cmd.includes('|get_all_')) return []; if (cmd.includes('is_visible')) return !w.hid; if (cmd.includes('is_fullscreen')) return false; return null;
      } };
  });
  const quits = () => page.evaluate(() => (window as any).quits), hid = () => page.evaluate(() => (window as any).hid), fire = (e: string) => page.evaluate((e) => { void (window as any).fire(e); }, e), show = () => page.evaluate(() => { (window as any).hid = false; });
  await page.goto('/'); await page.waitForFunction(() => (window as any).ready?.() && (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click(); await expect(page.locator('.outliner')).toContainText('Screen wall');
  // closed at the very moment the title bar says Uploading, before the upload has read its list
  await page.evaluate(() => { const w = window as any, o = new MutationObserver(() => { if (document.querySelector('.drive-note')?.textContent?.includes('Uploading')) { o.disconnect(); w.fire('tauri://close-requested'); } }); o.observe(document.querySelector('.topbar')!, { subtree: true, childList: true, characterData: true }); });
  drive.speed = 2000; await save(page); await page.getByLabel('Name', { exact: true }).fill('Museum'); await page.getByRole('button', { name: 'Shared folder' }).click();
  await expect.poll(hid).toBe(true); expect(await quits()).toBe(0); expect(file()).toBeUndefined();
  await expect.poll(quits, { timeout: 20_000 }).toBe(1); expect(file()!.data.toString()).toContain('Screen wall'); expect(file()!.properties.pjxOpen).toBeUndefined(); // free for the other person at once
  // clicked in the Dock meanwhile: it comes back and stays
  await show(); await rename(page, 'Second'); await save(page); await sending(page); await fire('tauri://close-requested'); await expect.poll(hid).toBe(true);
  await fire('app:reopen'); await expect.poll(hid).toBe(false); await expect(note(page)).toContainText('Saved to Shared folder', { timeout: 20_000 }); await page.waitForTimeout(700); expect(await quits()).toBe(1);
  // no internet: it quits, and the save waits on this device
  await rename(page, 'Third'); await save(page); await sending(page); await fire('tauri://close-requested'); await expect.poll(hid).toBe(true);
  await ana.context.setOffline(true); await expect.poll(quits).toBe(2);
  expect(await page.evaluate(() => new Promise<number>((ok) => { const o = indexedDB.open('keyval-store'); o.onsuccess = () => { const g = o.result.transaction('keyval').objectStore('keyval').get('drive:waiting'); g.onsuccess = () => ok(g.result?.length ?? 0); }; }))).toBe(1);
  // Save, Home, close: the same
  await ana.context.setOffline(false); await show(); await expect(note(page)).toContainText('Saved to Shared folder', { timeout: 20_000 }); await rename(page, 'Fourth'); await save(page); await sending(page); await page.getByRole('button', { name: 'Dashboard', exact: true }).click(); await fire('tauri://close-requested'); await expect.poll(hid).toBe(true); expect(await quits()).toBe(2);
  await expect.poll(quits, { timeout: 20_000 }).toBe(3); expect([...drive.files.values()].some((f) => f.data.toString().includes('Fourth'))).toBe(true);
  await ana.context.close();
});

test('desktop: signs in through the browser once, then stays signed in by the kept key', async ({ browser }) => {
  const drive = new FakeDrive(), ana = await person(browser, drive, 'Ana Cruz'), page = ana.page, asked: string[] = [];
  await ana.context.addInitScript(() => {
    const w = window as any; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }; let id = 0;
    w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: () => ++id, unregisterCallback() {},
      invoke: async (cmd: string, a: any) => {
        if (cmd === 'google_sign_in') { w.asked = a.url; return { query: `state=${new URL(a.url).searchParams.get('state')}&code=C`, redirect: 'http://127.0.0.1:5555' }; }
        if (cmd === 'google_keep') { if (a.secret) localStorage.setItem('keychain', a.secret); else localStorage.removeItem('keychain'); return; }
        if (cmd === 'google_kept') return localStorage.getItem('keychain');
        if (cmd === 'take_opened') return []; if (cmd.includes('|get_all_')) return []; if (cmd.includes('is_visible')) return true; return null;
      } };
  });
  await ana.context.route('https://oauth2.googleapis.com/token', (r) => { asked.push(r.request().postData()!); return r.fulfill({ json: { access_token: 'T', expires_in: 3600, ...(asked.length === 1 ? { refresh_token: 'KEEP' } : {}) }, headers: { 'access-control-allow-origin': '*' } }); });
  const settings = async () => { await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; }); await settingsRow(page, 'Shared folder'); };
  await page.goto('/'); await settings();
  await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.getByText('ana.cruz@example.com')).toBeVisible();
  const url = new URL(await page.evaluate(() => (window as any).asked)); expect(url.searchParams.get('code_challenge_method')).toBe('S256'); expect(url.searchParams.get('access_type')).toBe('offline');
  expect(asked[0]).toContain('code_verifier='); expect(asked[0]).toContain(`redirect_uri=${encodeURIComponent('http://127.0.0.1:5555')}`);
  await page.evaluate(() => localStorage.removeItem('pjx:drive:token')); await page.reload(); await settings();
  await expect(page.getByRole('button', { name: 'Sign out on this device' })).toBeVisible(); expect(asked[1]).toContain('refresh_token=KEEP');
  drive.put(undefined, { name: 'Old.pjx', parents: [FOLDER] }, Buffer.from('{}'), 'Ana Cruz'); // Home is a window of its own there, with its own question
  const home = await ana.context.newPage(); await home.goto('/#home'); await home.getByRole('button', { name: 'Delete Old' }).click(); await home.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => drive.files.get(drive.named('Old.pjx')!.parents[0])?.name).toBe('Archive'); await home.close();
  await page.getByRole('button', { name: 'Sign out on this device' }).click(); await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible(); expect(await page.evaluate(() => localStorage.getItem('keychain'))).toBeNull();
  await ana.context.close();
});
