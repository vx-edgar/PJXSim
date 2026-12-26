// Pictures and figures need what they show on stage: each option or zone is put there for a moment, then the person's own comes back.
import { app } from '../ui/app-parts';
import { switchOption } from '../model/options';
import type { Project } from '../model/types';

// Meanwhile the app takes no input: an edit would land in the wrong place. A zone other than the open one is looked at as a whole.
export async function onStage(list: Project[], work: (p: Project) => Promise<void>) {
  const { store, vp } = app, own = store.project.value, page = document.getElementById('app'), stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const away = list.some((p) => p !== own), view = vp.view.value, cam = vp.currentView();
  let p = own, zone = own.activeZoneId;
  const camera = () => { if (cam) vp.applyView(cam); else vp.setView(view); };
  if (away) { page?.setAttribute('inert', ''); window.addEventListener('keydown', stop, true); }
  try {
    for (const next of list) {
      if (away) { p = next; store.peek(p); vp.sync.resync(); }
      await vp.sync.whenLoaded();
      if (p.activeZoneId !== zone) { zone = p.activeZoneId; if (zone === own.activeZoneId) camera(); else { vp.setView('persp'); vp.frame(); } }
      await work(p);
    }
  } finally {
    if (away) {
      if (store.project.value === p) store.peek(own); else store.commit('Switch layer', (d) => switchOption(d, own.activeLayerId), { amend: true }); // changed meanwhile (Claude connector): keep that
      vp.sync.resync(); page?.removeAttribute('inert'); window.removeEventListener('keydown', stop, true);
      if (zone !== own.activeZoneId) camera();
    }
  }
}
