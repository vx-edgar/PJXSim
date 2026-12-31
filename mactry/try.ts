import { app } from '../src/ui/app-parts';
const get = (p: string) => fetch(`http://127.0.0.1:8123${p}`).then((r) => r.text());
const log = (m: unknown) => get(`/log?m=${encodeURIComponent(typeof m === 'string' ? m : JSON.stringify(m))}`);
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function run() {
  try {
    await log(`started ${navigator.userAgent}`);
    const { showMainWindow } = await import('../src/ui/home-window'); await rest(3000); await showMainWindow();
    const { getCurrentWindow } = await import('@tauri-apps/api/window'); const w = getCurrentWindow();
    app.actions.addProjector(); await rest(1500); app.store.selection.value = [app.store.project.value.projectors[0].id]; await rest(1500);
    await w.setFocus(); await rest(500);
    const ev: string[] = []; for (const t of ['pointerlockchange', 'pointerlockerror']) document.addEventListener(t, () => ev.push(t + (document.pointerLockElement ? ' held' : '')));
    const f = [...document.querySelectorAll<HTMLInputElement>('.inspector input.field[type=number]')].filter((x) => x.closest('[data-section=Position]'))[0];
    const d = f.closest('[data-section]')!; const head = d.querySelector<HTMLElement>('[aria-expanded=false]') ?? (d as HTMLDetailsElement).querySelector<HTMLElement>('summary'); if (!f.checkVisibility() || d.querySelector('[aria-expanded=false]') || (d as HTMLDetailsElement).open === false) { head?.click(); await rest(600); }
    for (let i = 0; i < 3; i++) { for (let b = f.parentElement; b; b = b.parentElement) if (/auto|scroll/.test(getComputedStyle(b).overflowY)) b.scrollTop += f.getBoundingClientRect().top - 300; await rest(200); }
    const at = f.getBoundingClientRect(); await log(`field at ${at.left},${at.top} seen ${document.elementFromPoint(at.left + 12, at.top + at.height / 2) === f}`);
    const drag = async (name: string, wait: number, dx: number) => {
      const p = await w.innerPosition(), k = await w.scaleFactor(), r = f.getBoundingClientRect(), was = +f.value; ev.length = 0;
      const top = (window.outerHeight - window.innerHeight); let seen = 0; const m = (e: PointerEvent) => { seen++; }; addEventListener('pointermove', m, true);
      let end = ''; const u = (e: PointerEvent) => { end = `up buttons ${e.buttons}`; }; addEventListener('pointerup', u, true);
      const mid = get(`/drag?a=${p.x / k + r.left + 12},${p.y / k + 28 + r.top + r.height / 2},${wait},${dx}`); if (name === 'first') { await rest(wait + 900); await get('/shot?n=during'); }
      const spot = [p.x / k, p.y / k, r.left, r.top, k, innerWidth, innerHeight, document.elementFromPoint(r.left + 12, r.top + r.height / 2)?.tagName]; const out = (await mid).trim(); await rest(400); removeEventListener('pointermove', m, true); removeEventListener('pointerup', u, true);
      await log({ name, was, now: +f.value, by: +f.value - was, moves: seen, end, events: [...ev], spot, heldAfter: !!document.pointerLockElement, top, focus: document.hasFocus(), out });
    };
    await get('/shot?n=before'); await drag('click', 100, 0); await drag('first', 1500, 3000); await drag('second', 100, 3000); await drag('click again', 100, 0); await drag('third', 100, 3000);
    await get('/shot?n=after');
  } catch (e) { await log(`failed ${e} ${(e as Error).stack}`); }
  await get('/done');
}
