// Pictures and figures need what they show on stage: each option or zone is put there for a moment, then the person's own comes back.
import { app } from '../ui/app-parts';
import { switchOption } from '../model/options';
import { solo } from '../core/view-prefs';
import type { Project } from '../model/types';

// The app takes no input until the returned function is called: an edit would land in the wrong place, or change a report half way.
let holds = 0; // one may start inside another
export const held = () => holds > 0;
export function hold() {
  holds++;
  const page = document.getElementById('app'), stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  page?.setAttribute('inert', ''); window.addEventListener('keydown', stop, true);
  return () => { if (!--holds) page?.removeAttribute('inert'); window.removeEventListener('keydown', stop, true); };
}
// Meanwhile the app takes no input. A zone other than the open one is looked at as a whole.
export async function onStage(list: Project[], work: (p: Project) => Promise<void>) {
  const { store, vp } = app, own = store.project.value;
  const away = list.some((p) => p !== own), view = vp.view.value, cam = vp.currentView();
  let p = own, zone = own.activeZoneId;
  const camera = () => { if (cam) vp.applyView(cam); else vp.setView(view); };
  const free = away ? hold() : null, wake = vp.rest();
  try {
    for (const next of list) {
      if (away) { p = next; store.peek(p); vp.sync.resync(); }
      await vp.sync.whenLoaded();
      if (p.activeZoneId !== zone) { zone = p.activeZoneId; if (zone === own.activeZoneId) camera(); else { vp.setView('persp'); vp.frame(); } }
      await work(p);
    }
  } finally {
    wake();
    if (away) {
      if (store.project.value === p) store.peek(own); else store.commit('Switch layer', (d) => switchOption(d, own.activeLayerId), { amend: true }); // changed meanwhile (Claude connector): keep that
      vp.sync.resync(); free!();
      if (zone !== own.activeZoneId) camera();
    }
  }
}
// A snapshot of the project on stage for a moment, for its share preview. It goes by the project's own id, so nothing takes it for another project,
// and what saves or sends the project by itself waits (held), so it never lands in the project's place.
export async function borrow<T>(old: Project, work: () => Promise<T>): Promise<T> {
  const { store, vp } = app, own = store.project.value, cam = vp.currentView(), view = vp.view.value, only = solo.value, free = hold(), guard = store.guard;
  store.guard = { on: () => true, refused: () => {} };
  try {
    solo.value = null; store.peek({ ...old, id: own.id }); vp.sync.resync();
    return await work();
  } finally {
    store.guard = guard; store.peek(own); vp.sync.resync(); solo.value = only;
    if (cam) vp.applyView(cam); else vp.setView(view);
    free();
  }
}
