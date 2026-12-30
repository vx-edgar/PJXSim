// Pictures and figures need what they show on stage: each option or zone is put there for a moment, then the person's own comes back.
import { app } from '../ui/app-parts';
import { switchOption } from '../model/options';
import type { Project } from '../model/types';

// The app takes no input until the returned function is called: an edit would land in the wrong place, or change a report half way.
export function hold() {
  const page = document.getElementById('app'), stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  page?.setAttribute('inert', ''); window.addEventListener('keydown', stop, true);
  return () => { page?.removeAttribute('inert'); window.removeEventListener('keydown', stop, true); };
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
