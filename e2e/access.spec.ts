// Access codes. Google and the database are played here; the database's real rules are checked by tools/firebase/check-rules.mjs.
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { accessLine } from '../src/access/line';
import { CONFIG } from './fake-drive';
import { settingsRow } from './helpers';

const DB = 'https://pjx-test.firebasedatabase.app', OWNER = 'edgar@example.com', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const line = accessLine({ webId: 'web.test', liveUrl: DB, liveKey: 'LIVE', desktopId: '', desktopSecret: '' });
type Codes = Record<string, { made?: number; off?: boolean; by?: any }>;
class FakeAccess {
  codes: Codes = {}; people: Record<string, string> = {}; users: Record<string, string> = {}; ruled = true; down = false;
  async person(browser: Browser, email: string, locked = true, fresh = false): Promise<BrowserContext> {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4173/', ...(fresh && { storageState: { cookies: [], origins: [] } }) }), uid = email.split('@')[0];
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    if (locked) await context.route((u) => u.host === 'localhost:4173' && u.pathname === '/', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace('<head>', `<head><meta name="pjx-access" content="${line}">`) }); });
    await context.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { window.scope = o.scope; setTimeout(() => o.callback({ access_token: 'T', expires_in: 3600 }), 20); } }) } } };` }));
    await context.route('https://identitytoolkit.googleapis.com/**', (r) => r.fulfill({ headers: cors, json: { idToken: email, refreshToken: email, expiresIn: '3600', localId: uid, email, displayName: uid.toUpperCase() } }));
    await context.route('https://securetoken.googleapis.com/**', (r) => (this.down ? r.abort() : r.fulfill({ headers: cors, json: { id_token: email, refresh_token: email, expires_in: '3600' } })));
    await context.route(`${DB}/**`, async (r) => {
      const q = r.request(), u = new URL(q.url()), path = u.pathname.replace(/^\/access\/?|\.json$/g, ''), [top, key, leaf] = path.split('/'), owner = email === OWNER;
      const say = (json: unknown) => r.fulfill({ headers: cors, json: json ?? null }), no = () => r.fulfill({ status: 401, headers: cors, json: { error: 'Permission denied' } });
      if (this.down) return r.abort();
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (u.searchParams.get('auth') !== email) return no();
      const own = /^\/users\/(\w+)\/keys\.json$/.exec(u.pathname)?.[1];
      if (own) { if (own !== uid || !this.ruled) return no(); if (q.method() === 'PUT') this.users[uid] = q.postDataJSON(); return say(this.users[uid]); }
      if (q.method() === 'GET') {
        if (top === 'people' && key === uid) return say(this.people[uid]);
        if (top === 'codes' && key) return owner || this.codes[key]?.by?.uid === uid ? say(this.codes[key]) : no();
        return owner ? say(top === 'codes' ? this.codes : null) : no();
      }
      const body = q.postDataJSON();
      if (!path) { // someone takes a code
        const code = Object.keys(body)[0].split('/')[1], c = this.codes[code];
        if (!c || c.off || c.by) return no();
        c.by = { ...body[`codes/${code}/by`], at: Date.now() }; this.people[uid] = body[`people/${uid}`];
        return say(body);
      }
      if (!owner) return no();
      if (leaf === 'off') { if (body) this.codes[key].off = true; else delete this.codes[key].off; } else for (const c in body) this.codes[c] = { made: Date.now() };
      return say(body);
    });
    return context;
  }
}
const openSettings = async (page: Page, row?: string) => { await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; }); await page.getByRole('tab', { name: 'Sharing', exact: true }).click(); if (row) await settingsRow(page, row); }; // straight from Home
const home = { name: 'From a preset' };

test('without a lock the app opens as always, and Settings has no Access codes row', async ({ page }) => {
  await page.goto('/'); await expect(page.getByRole('button', home)).toBeVisible();
  await openSettings(page); await expect(page.getByRole('button', { name: 'Shared folder', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Access codes', exact: true })).toHaveCount(0);
});

test('a code lets one Google account in, for good, until the owner cancels it', async ({ browser }) => {
  const db = new FakeAccess(); db.codes = { 'K7Q2-9MXA': { made: 1 }, 'CCCC-DDDD': { made: 1, off: true } };
  const ana = await db.person(browser, 'ana@example.com'), page = await ana.newPage(), say = page.getByRole('alert'), code = page.getByLabel('Access code'), send = page.getByRole('button', { name: 'Open PJxSim' });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible(); await expect(page.getByRole('button', home)).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.getByText('Signed in as ana@example.com')).toBeVisible();
  expect(await page.evaluate(() => (window as any).scope)).not.toContain('drive');
  await code.fill('hello'); await send.click(); await expect(say).toContainText('8 letters');
  for (const x of ['CCCC-DDDD', 'EEEE-FFFF']) { await code.fill(x); await send.click(); await expect(say).toContainText('can’t be used'); }
  await code.fill('k7q2 9mxa'); await send.click(); await expect(page.getByRole('button', home)).toBeVisible();
  expect(db.codes['K7Q2-9MXA'].by).toMatchObject({ uid: 'ana', email: 'ana@example.com' });
  await openSettings(page); await expect(page.getByRole('button', { name: 'Access codes', exact: true })).toHaveCount(0); // for the owner only

  // someone else can't use it; Ana on another device needs no code
  const ben = await db.person(browser, 'ben@example.com'), his = await ben.newPage();
  await his.goto('/'); await his.getByRole('button', { name: 'Sign in with Google' }).click(); await his.getByLabel('Access code').fill('K7Q2-9MXA'); await his.getByRole('button', { name: 'Open PJxSim' }).click(); await expect(his.getByRole('alert')).toContainText('can’t be used');
  const ipad = await db.person(browser, 'ana@example.com'), there = await ipad.newPage();
  await there.goto('/'); await there.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(there.getByRole('button', home)).toBeVisible();

  // no internet to the database: opens; more than a week: asks for internet
  db.down = true; await page.reload(); await expect(page.getByRole('button', home)).toBeVisible();
  await page.evaluate(() => { const k = JSON.parse(localStorage.getItem('pjx:access')!); localStorage.setItem('pjx:access', JSON.stringify({ ...k, ok: Date.now() - 8 * 86_400_000 })); });
  await page.reload(); await expect(page.getByText('needs the internet')).toBeVisible();
  db.down = false; await page.getByRole('button', { name: 'Try again' }).click(); await expect(page.getByRole('button', home)).toBeVisible();

  // cancelled: the lock comes back by itself at the next start, and a new code opens it
  db.codes['K7Q2-9MXA'].off = true; await page.reload(); await expect(page.getByText('Your access was stopped')).toBeVisible();
  db.codes['GGGG-HHHH'] = { made: 1 }; await code.fill('GGGG-HHHH'); await send.click(); await expect(page.getByRole('button', home)).toBeVisible();
  for (const c of [ana, ben, ipad]) await c.close();
});

test('the owner makes codes, copies them, sees who used one and cancels it', async ({ browser }) => {
  const db = new FakeAccess(), me = await db.person(browser, OWNER, false), page = await me.newPage();
  await me.addInitScript((c) => localStorage.setItem('pjx:drive', c), JSON.stringify({ ...CONFIG, liveUrl: DB })); // not locked yet: the IDs come from the shared folder
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  await page.goto('/'); await openSettings(page, 'Access codes');
  await page.locator('.set-page').getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Make 30 codes' }).click(); await expect(page.locator('.codes li')).toHaveCount(30);
  await page.getByRole('button', { name: 'Copy the 30 free codes' }).click(); await expect.poll(clip).toMatch(/^([2-9A-Z]{4}-[2-9A-Z]{4}\n?){30}$/);
  await page.getByRole('button', { name: 'Copy the access line' }).click(); await expect.poll(clip).toContain('PJXACCESS-');
  const [first] = Object.keys(db.codes); db.codes[first].by = { uid: 'ana', email: 'ana@example.com', name: 'Ana', at: Date.now() };
  await settingsRow(page, 'Shared folder'); await settingsRow(page, 'Access codes');
  await expect(page.locator('.codes li').first()).toContainText('ana@example.com');
  await page.getByRole('button', { name: `Cancel ${first}` }).click(); await expect(page.locator('.codes li').first()).toContainText('Cancelled'); expect(db.codes[first].off).toBe(true);
  await page.getByRole('button', { name: `Allow ${first}` }).click(); await expect(page.locator('.codes li').first()).not.toContainText('Cancelled');
  await me.close();
  // with the lock on, the owner needs no code, and still has the row
  const locked = await db.person(browser, OWNER), p2 = await locked.newPage();
  await p2.goto('/'); await p2.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(p2.getByRole('button', home)).toBeVisible();
  await openSettings(p2, 'Access codes'); await expect(p2.getByText('The lock is on')).toBeVisible();
  await locked.close();
});

test('shortcuts go with the person: another device has them, another person does not', async ({ browser }) => {
  const db = new FakeAccess(); db.codes = { 'AAAA-BBBB': { made: 1, by: { uid: 'ana' } }, 'CCCC-DDDD': { made: 1, by: { uid: 'ben' } } }; db.people = { ana: 'AAAA-BBBB', ben: 'CCCC-DDDD' };
  const enter = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.getByRole('button', home)).toBeVisible(); };
  const keys = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).keys);
  const tab = async (page: Page) => { await openSettings(page); await page.getByRole('tab', { name: 'Shortcuts', exact: true }).click(); await settingsRow(page, 'Tools'); };
  const set = async (page: Page, name: string, key: string) => { await page.locator('.key-top', { hasText: name }).click(); await page.keyboard.press(key); await expect(page.locator('.key-say')).toContainText('Free. Saved.'); };
  const mac = await db.person(browser, 'ana@example.com'), ipad = await db.person(browser, 'ana@example.com'), a = await mac.newPage(), b = await ipad.newPage();
  // the database has no rule for it yet: the key stays on the device, and goes up once it has
  db.ruled = false; await enter(a); await tab(a); await expect(a.getByText('Saved on this device.')).toBeVisible();
  await set(a, 'Measure', '7'); await a.waitForTimeout(1200); expect(db.users).toEqual({});
  db.ruled = true; await a.reload(); await expect.poll(() => db.users.ana).toContain('"measure":["7"]');
  await enter(b); await expect.poll(() => keys(b)).toEqual({ measure: ['7'] });
  // changed without internet on one: goes up later and reaches the other
  await tab(b); await expect(b.getByText('Saved with ana@example.com.')).toBeVisible();
  db.down = true; await set(b, 'Tape', '8'); await expect(b.getByText('Saved on this device.')).toBeVisible();
  db.down = false; await b.reload(); await expect.poll(() => db.users.ana).toContain('"tape":["8"]');
  await a.reload(); await expect.poll(() => keys(a)).toEqual({ measure: ['7'], tape: ['8'] });
  // Ben on Ana's Mac starts with the built-in keys, and Ana's stay hers
  await a.evaluate(() => localStorage.removeItem('pjx:access')); await enter(a); // Ana again: nothing changes
  const ben = await db.person(browser, 'ben@example.com'), c = await ben.newPage(), state = await mac.storageState();
  await c.addInitScript((s) => { if (!localStorage.getItem('pjx:access')) for (const { name, value } of s) localStorage.setItem(name, name === 'pjx:access' ? JSON.stringify({ refresh: 'ben@example.com', uid: 'ben', email: 'ben@example.com', name: 'BEN', ok: Date.now() }) : value); }, state.origins[0].localStorage); // Ana's Mac as she left it, with Ben signed in
  await c.goto('/'); await expect.poll(() => keys(c)).toEqual({}); expect(db.users.ana).toContain('"measure":["7"]');
  for (const x of [mac, ipad, ben]) await x.close();
});

test('all settings go with the person, and changes on two devices both stay', async ({ browser }) => {
  const db = new FakeAccess(); db.codes = { 'AAAA-BBBB': { made: 1, by: { uid: 'ana' } } }; db.people = { ana: 'AAAA-BBBB' };
  const enter = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.getByRole('button', home)).toBeVisible(); };
  const kept = (page: Page) => page.evaluate(() => { const { accent, units, uiSize } = JSON.parse(localStorage.getItem('pjx:defaults')!); return [accent, units, uiSize]; });
  const open = async (page: Page, tab: string, row: string) => { await openSettings(page); await page.getByRole('tab', { name: tab, exact: true }).click(); await settingsRow(page, row); };
  const mac = await db.person(browser, 'ana@example.com', true, true), ipad = await db.person(browser, 'ana@example.com', true, true), a = await mac.newPage(), b = await ipad.newPage();
  await enter(b); await open(b, 'Look', 'Accent colour'); await expect(b.getByText('Saved with ana@example.com.')).toBeVisible(); expect(db.users).toEqual({}); // nothing changed, nothing sent
  await enter(a); await open(a, 'Look', 'Accent colour'); await a.getByRole('radio', { name: 'Green' }).click(); await expect.poll(() => db.users.ana).toContain('#34c759');
  // the other one changes something else before it has heard of it
  await open(b, 'Working', 'Units'); await b.getByRole('radio', { name: 'm', exact: true }).click(); await expect.poll(() => kept(b)).toEqual(['#34c759', 'm', 'tight']);
  await expect.poll(() => b.evaluate(() => document.documentElement.style.getPropertyValue('--accent'))).toBe('#34c759');
  await expect.poll(() => db.users.ana).toContain('"units":"m"');
  await a.reload(); await expect.poll(() => kept(a)).toEqual(['#34c759', 'm', 'tight']);
  // back to the built-in settings: on both
  await open(a, 'About', 'Reset'); await a.getByRole('button', { name: 'Reset all settings' }).click(); await expect.poll(() => db.users.ana).toContain('"units":"mm"');
  await b.reload(); await expect.poll(() => kept(b)).toEqual(['#ff4040', 'mm', 'tight']);
  for (const x of [mac, ipad]) await x.close();
});
