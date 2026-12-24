// Access codes. Google and the database are played here; the database's real rules are checked by tools/firebase/check-rules.mjs.
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { accessLine } from '../src/access/line';
import { CONFIG } from './fake-drive';

const DB = 'https://pjx-test.firebasedatabase.app', OWNER = 'edgar@example.com', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const line = accessLine({ webId: 'web.test', liveUrl: DB, liveKey: 'LIVE', desktopId: '', desktopSecret: '' });
type Codes = Record<string, { made?: number; off?: boolean; by?: any }>;
class FakeAccess {
  codes: Codes = {}; people: Record<string, string> = {}; down = false;
  async person(browser: Browser, email: string, locked = true): Promise<BrowserContext> {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4173/' }), uid = email.split('@')[0];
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
const openSettings = async (page: Page, tab = 'General') => { await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; }); await page.getByRole('tab', { name: tab, exact: true }).click(); }; // straight from Home
const home = { name: 'From a preset' };

test('without a lock the app opens as always, and Settings has no Access codes tab', async ({ page }) => {
  await page.goto('/'); await expect(page.getByRole('button', home)).toBeVisible();
  await openSettings(page); await expect(page.getByRole('tab', { name: 'Shared folder' })).toBeVisible(); await expect(page.getByRole('tab', { name: 'Access codes' })).toHaveCount(0);
});

test('a code lets one Google account in, for good, until the owner cancels it', async ({ browser }) => {
  const db = new FakeAccess(); db.codes = { 'K7Q2-9MXA': { made: 1 }, 'CCCC-DDDD': { made: 1, off: true } };
  const ana = await db.person(browser, 'ana@example.com'), page = await ana.newPage(), say = page.getByRole('alert'), code = page.getByLabel('Access code'), send = page.getByRole('button', { name: 'Open PJX Sim' });
  await page.goto('/'); await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible(); await expect(page.getByRole('button', home)).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.getByText('Signed in as ana@example.com')).toBeVisible();
  expect(await page.evaluate(() => (window as any).scope)).not.toContain('drive');
  await code.fill('hello'); await send.click(); await expect(say).toContainText('8 letters');
  for (const x of ['CCCC-DDDD', 'EEEE-FFFF']) { await code.fill(x); await send.click(); await expect(say).toContainText('can’t be used'); }
  await code.fill('k7q2 9mxa'); await send.click(); await expect(page.getByRole('button', home)).toBeVisible();
  expect(db.codes['K7Q2-9MXA'].by).toMatchObject({ uid: 'ana', email: 'ana@example.com' });
  await openSettings(page); await expect(page.getByRole('tab', { name: 'Access codes' })).toHaveCount(0); // for the owner only

  // someone else can't use it; Ana on another device needs no code
  const ben = await db.person(browser, 'ben@example.com'), his = await ben.newPage();
  await his.goto('/'); await his.getByRole('button', { name: 'Sign in with Google' }).click(); await his.getByLabel('Access code').fill('K7Q2-9MXA'); await his.getByRole('button', { name: 'Open PJX Sim' }).click(); await expect(his.getByRole('alert')).toContainText('can’t be used');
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
  await page.goto('/'); await openSettings(page); await page.getByRole('tab', { name: 'Access codes' }).click();
  await page.locator('.set-page').getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Make 30 codes' }).click(); await expect(page.locator('.codes li')).toHaveCount(30);
  await page.getByRole('button', { name: 'Copy the 30 free codes' }).click(); await expect.poll(clip).toMatch(/^([2-9A-Z]{4}-[2-9A-Z]{4}\n?){30}$/);
  await page.getByRole('button', { name: 'Copy the access line' }).click(); await expect.poll(clip).toContain('PJXACCESS-');
  const [first] = Object.keys(db.codes); db.codes[first].by = { uid: 'ana', email: 'ana@example.com', name: 'Ana', at: Date.now() };
  await page.getByRole('tab', { name: 'General' }).click(); await page.getByRole('tab', { name: 'Access codes' }).click();
  await expect(page.locator('.codes li').first()).toContainText('ana@example.com');
  await page.getByRole('button', { name: `Cancel ${first}` }).click(); await expect(page.locator('.codes li').first()).toContainText('Cancelled'); expect(db.codes[first].off).toBe(true);
  await page.getByRole('button', { name: `Allow ${first}` }).click(); await expect(page.locator('.codes li').first()).not.toContainText('Cancelled');
  await me.close();
  // with the lock on, the owner needs no code, and still has the tab
  const locked = await db.person(browser, OWNER), p2 = await locked.newPage();
  await p2.goto('/'); await p2.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(p2.getByRole('button', home)).toBeVisible();
  await openSettings(p2); await p2.getByRole('tab', { name: 'Access codes' }).click(); await expect(p2.getByText('The lock is on')).toBeVisible();
  await locked.close();
});
