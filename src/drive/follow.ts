// Looking on while someone else edits: their stage and their cursor as they work (through the free Firebase database, src/drive/live.ts), else as of their last Save.
import { signal } from '@preact/signals';
import { app } from '../ui/app-parts';
import { toast } from '../core/platform';
import { readProject } from '../model/file';
import { everyOption } from '../model/options';
import { followLook } from '../store/look';
import type { Project } from '../model/types';
import type { Cursor, Items } from '../share/live';
import { createHand } from '../viewer/hand';
import { listen } from '../viewer/live';
import { driveConfig, type DriveRef } from './config';
import * as api from './api';
import { fromPieces } from './stage';
import { fileName, stem } from './list';

// The database room of a project's file: its secret name is in the file's own properties, so only who can open the file knows it.
// It starts with the file's id: a copy of the file brings the property along, and must not talk in the same room.
export const ROOM = 'pjxRoom';
export const roomOf = (f: api.DriveFile) => { const r = f.properties?.[ROOM] ?? ''; return r.startsWith(`${f.id}_`) ? r : ''; };
export const newRoom = (id: string) => `${id}_${crypto.randomUUID()}`;

// base: as in the file; was: the editor's project as last shown; items: what the room says now
let now: { base: Project; was: Project; room: string; items: Items | null; cursor?: Cursor | null; by?: string; stop?: () => void; busy?: boolean } | null = null;
// Models the editor added since their last Save: not in the file yet, so not on this stage.
export const late = signal(false);
const lack = (on: boolean) => { if (on && !late.value) toast('The editor added a new model. It shows here after their next Save', 9000); late.value = on; };
// Their change must not leave this screen looking at nothing (another option, or a stage that was still empty). Who looked away already stays there.
function inSight(change: () => void) {
  const { vp, store } = app, away = vp.inView() === false, { id } = store.project.value;
  change();
  if (!away) void vp.sync.whenLoaded().then(() => { if (now && store.project.value.id === id && vp.inView() === false) vp.frameAll(); });
}
const show = (n: NonNullable<typeof now>, next: Project) => { const { store } = app; inSight(() => store.look(followLook(n.was, next, store.project.value))); n.was = next; };
const live = (n: NonNullable<typeof now>) => {
  const p = n.items && fromPieces(n.items, n.base);
  if (p) { show(n, p); lack(p.surfaces.length < JSON.parse(n.items!.surfaces)['~ids'].length); }
  return !!p;
};

// Their cursor, while this screen shows the option they are on.
let hand: ReturnType<typeof createHand> | undefined;
function point() {
  const p = app.store.project.value, c = now?.items && now.cursor;
  if (c && everyOption(p)[c.option]?.id === p.activeLayerId) (hand ??= createHand(app.vp)).show(c.at, now!.by); else hand?.show(null);
}

// At every look at the file while looking only. free: nobody edits it. wrote: this project now matches that version of the file.
export async function follow(f: api.DriveFile, free: boolean, again: () => void, wrote: (p: Project, r: DriveRef) => void) {
  const { store, actions } = app, p = store.project.value, entry = () => actions.file.entry(store.project.value.id);
  if (now && now.base.id !== p.id) stopFollow();
  if (!now) { if (!entry()?.saved) return; now = { base: p, was: p, room: '', items: null }; } // unsaved work of our own stays on screen
  const n = now, room = roomOf(f), url = driveConfig.value?.liveUrl;
  if (url && room !== n.room) {
    n.stop?.(); n.room = room; n.items = null;
    const deaf = room ? listen({ url, room, stamp: 0 }, (r) => {
      if (now !== n) return;
      const was = n.items; n.items = r?.items ?? null; n.cursor = r?.cursor; n.by = r?.by;
      if (n.items !== was) { if (n.items) live(n); else { lack(false); again(); } } // they stopped: is there a new Save?
      point();
    }) : undefined, off = store.subscribe(point);
    n.stop = () => { deaf?.(); off(); };
  }
  const name = stem(f.name);
  if (stem(fileName(n.base.name)) !== name) n.base = { ...n.base, name }; // renamed on Home or in Google Drive
  if (free) { n.items = null; point(); } // a window that closes can't always empty its room
  if (n.busy) return;
  if (f.headRevisionId !== entry()?.drive?.rev) {
    n.busy = true;
    try {
      const file = await readProject(await api.content(f.id).then((r) => r.blob()));
      if (now !== n || file.id !== n.base.id) return;
      if (stem(fileName(file.name)) !== name) file.name = name;
      const seen = store.project.value, ids = store.selection.value;
      inSight(() => store.load(file)); // kept on this device as well
      wrote(file, { id: f.id, rev: f.headRevisionId, name: file.name, at: parseInt(f.properties?.pjxAt ?? '', 36) || Date.parse(f.modifiedTime) });
      store.selection.value = ids; n.base = file;
      store.look(followLook(n.was, file, seen)); if (!n.items) n.was = file;
      live(n);
    } finally { n.busy = false; }
  } else if (free && n.was !== n.base) show(n, n.base); // closed without saving: what the file has counts
}

// The end of looking on. What was only seen goes; the project is again as its file has it.
export function stopFollow() {
  const n = now; now = null;
  if (!n) return;
  n.stop?.(); point(); lack(false);
  if (app.store.project.value.id === n.base.id) app.store.look(n.base);
}
