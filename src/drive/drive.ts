// Opening and saving projects in the shared folder: main window only, because it changes the open project.
// Rule: nothing on Drive is replaced unless it is still the version our copy came from; otherwise the person chooses.
import { effect, signal, untracked } from '@preact/signals';
import { app, overlay } from '../ui/app-parts';
import { isDesktop, progress, toast } from '../core/platform';
import { newId } from '../core/ids';
import { newProject } from '../store/defaults';
import { projectBlob, readProject, serializeProject } from '../model/file';
import { fillAssets, keepAssets, listRecent, loadHistory, openRecent, withoutAssetData } from '../store/autosave';
import { everyOption } from '../model/options';
import type { Project } from '../model/types';
import { ask, driveAsk, driveConfig, driveNote, turnAsk, type DriveRef } from './config';
import * as api from './api';
import { NeedSignIn, Offline, me, signedIn } from './auth';
import { keepSnapshot } from './snapshots';
import { held as staged } from '../share/on-stage';
import { ROOM, follow, late, newRoom, roomOf, stopFollow } from './follow';
import { ASK, HAND, NOTE, STALE, byMe, editWaiting, fileName, freeName, gone, loadWaiting, putPicture, readHolder, refresh, savedBy, signed, stem, waiting, type Holder, type Waiting } from './list';

const session = (() => { const k = 'pjx:drive:session', s = sessionStorage.getItem(k) ?? newId('s').slice(-8); sessionStorage.setItem(k, s); return s; })();
const device = /iPad|iPhone/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) ? 'iPad' : /Mac/.test(navigator.platform) ? 'Mac' : /Win/.test(navigator.platform) ? 'Windows' : 'browser';
const files = () => app.actions.file;
const refOf = (p: Project): DriveRef | undefined => files().entry(p.id)?.drive;
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const other = (f: api.DriveFile): Holder | undefined => { const h = readHolder(f); return h && h.session !== session ? h : undefined; };
const mine = (h: Holder) => (h.who && me.value?.id ? h.who === me.value.id : h.name === (me.value?.name ?? ''));
const who = (h: Holder) => (mine(h) ? `You (on ${h.device})` : h.name || 'Someone');
const cut = (e: unknown) => e instanceof Offline || e instanceof NeedSignIn; // not now, but later

// ---- who has it open ----
let held: string | null = null, looking: { id: string; by: string; own?: boolean; idle?: boolean; asked?: boolean } | null = null; // by '': nobody has it now; own: we have it, on another device; idle: this device let go of it by itself; asked: waiting for them to let us edit
const theirs = (id: string, h: Holder) => ({ id, by: who(h), own: mine(h) });
// The database room where a colleague who looks on sees this project live (live.ts sends, follow.ts listens); '' unless we edit it.
export const teamRoom = signal('');
let room = '';
const sign = (key: string) => signed({ session, at: Date.now(), device, name: me.value?.name ?? '', who: me.value?.id }, key);
async function hold(f: api.DriveFile) {
  if (held && held !== f.id) release();
  const to = roomOf(f) || newRoom(f.id);
  await api.patch(f.id, { properties: { ...sign(NOTE), ...(roomOf(f) ? {} : { [ROOM]: to }) }, modifiedTime: f.modifiedTime }); // opening it is not a change
  held = f.id; room = to; looking = null;
}
function release(leaving = false) {
  turnAsk.value = null;
  if (!held) return;
  const id = held; held = null; away = false;
  if (leaving) { if (coming(id)) return; void api.patch(id, { properties: { pjxOpen: null } }, true).catch(() => {}); return; } // a page that closes gets one request out
  void handing.then(async () => {
    if (coming(id)) return; // sent() lets go of it, or the next person would start from the version before
    const f = await api.meta(id);
    if (!other(f)) await api.patch(id, { properties: { pjxOpen: null }, modifiedTime: f.modifiedTime });
  }).catch(() => {}); // else it lapses by itself
}
// Ask to edit: a note on the file, which the person who edits sees at their next look.
async function askTurn(on: boolean) {
  const l = looking;
  if (!l) return;
  try {
    const f = await api.meta(l.id);
    await api.patch(l.id, { properties: on ? sign(ASK) : { [ASK]: null }, modifiedTime: f.modifiedTime });
    if (looking === l) { looking = { ...l, asked: on }; status(); }
  } catch (e) { toast(`Could not ask: ${e instanceof Offline ? 'no internet' : (e as Error).message}`, 7000); }
}
async function refuse(id: string) {
  turnAsk.value = null;
  try { await api.patch(id, { properties: { [ASK]: null }, modifiedTime: (await api.meta(id)).modifiedTime }); } catch { /* it is asked again at the next look */ }
}
async function take(id: string) {
  await openDrive(id);
  if (held === id) toast('You can edit now', 4000);
}
// Release edit: everything goes up first, so the next person starts from it, and a snapshot is kept of where we left off.
let going = false, stay = false, releasing = false, handing: Promise<void> = Promise.resolve(); // stay: opened again while the upload ran, so it is not released after all; releasing: too late for that
let handBar: ReturnType<typeof progress> | null = null; // the upload is most of it
// ask: our own other device wants it. idle: nobody used it for a while. Nobody may be here for either, so nothing is asked.
interface Why { ask?: Holder; idle?: boolean }
function letGo(why: Why = {}) {
  stay = false;
  if (going) return;
  going = true; releasing = false; status();
  upBar?.close(); upBar = null; handBar = progress('Releasing: saving…'); // one bar for all of it
  caller = why.ask?.session ?? ''; toldAt = 0; tell(0);
  handing = handOver(why, turnAsk.value?.name).catch(notReleased).finally(() => { if (held) tell(-1); caller = ''; going = false; handBar?.close(); status(); });
}
// Tells our other device how far this one is.
let caller = '', toldAt = 0, telling: Promise<unknown> = Promise.resolve();
function tell(at: number) {
  if (!caller || !held || (at >= 0 && Date.now() - toldAt < 1500)) return;
  const id = held, properties = { [HAND]: `${caller}|${at.toFixed(2)}` };
  toldAt = Date.now();
  telling = telling.then(() => api.patch(id, { properties })).catch(() => {}); // it waits a while without news too
}
const notReleased = (e: unknown) => { toast(`Not released: ${e instanceof Offline ? 'no internet' : e instanceof NeedSignIn ? 'sign in to Google' : (e as Error).message}`, 7000); };
// The editor goes to Home: the same, and then the project closes. A save that has to wait does so once it is up (work()).
let away = false;
export function goHome() { if (held) { away = true; letGo(); } return !!held; } // false: nothing to release here
async function handOver({ ask: own, idle }: Why, asked?: string) {
  turnAsk.value = null;
  const id = held, { project } = app.store;
  let p = project.value;
  if (!id || refOf(p)?.id !== id) return;
  const up = () => { const e = files().entry(p.id); return !!e?.saved && !e.drive?.waiting; };
  while (!up()) {
    p = project.value;
    if (!files().entry(p.id)?.saved || !coming(id)) await app.actions.saveProjectFile(false, !!own || !!idle); // a clash asks here, as any Save does
    await upload();
    if (held !== id || stay) return;
    if (!up() && project.value === p) { toast('Not released: your changes are not in the shared folder yet', 7000); return; } // else they worked on meanwhile: once more
  }
  releasing = true;
  void handBar?.step(0.95, 'Releasing: snapshot…'); tell(0.95);
  await beating;
  await keepSnapshot(await api.meta(id)).catch((e) => { toast(`No snapshot was kept: ${(e as Error).message || 'no internet'}`, 9000); });
  await telling;
  if (held !== id) return;
  held = null;
  try { await api.patch(id, { properties: { [NOTE]: null, [ASK]: null, [HAND]: null } }); } catch (e) { held = id; notReleased(e); return; }
  const close = away && (isDesktop || overlay.value === 'start' || overlay.value === 'home-settings'); // Home is still up
  away = false; looking = { id, by: '', idle }; status(); if (overlay.value === 'start') void refresh(); // its card no longer says we have it
  toast(own ? `Saved and released to your ${own.device}` : idle ? `Saved and released: not used for ${IDLE / 60_000} minutes` : asked ? `Released to ${asked}` : 'Released. The other editor can press Edit now', 5000);
  if (close && await app.flushAutosave() && app.store.project.value.id === p.id) app.store.close(newProject());
}
// Looking only: say when it is free, or who has it now.
const look = (f: api.DriveFile, free: boolean) => follow(f, free, () => void watch(), wrote).catch(() => {}); // the next look tries again
// Nobody touched PJxSim for a while: the project is saved and free for whoever comes next.
const IDLE = 30 * 60_000;
let used = Date.now();
const use = () => { used = Date.now(); };
function unused() {
  if (Date.now() - used < IDLE || going || staged() || !signedIn.value || !navigator.onLine || refOf(app.store.project.value)?.id !== held) return false;
  used = Date.now() - IDLE + 5 * 60_000; // when it can't, once more in five minutes
  letGo({ idle: true });
  return true;
}
async function watch() {
  if (held) return unused() ? undefined : heed(held);
  if (fetching) return;
  if (!looking) return check();
  const l = looking;
  if (document.visibilityState !== 'visible') return;
  try {
    const f = await api.meta(l.id), h = other(f), by = h ? who(h) : '', mark = l.asked && readHolder(f, Date.now(), ASK);
    if (looking !== l) return;
    void look(f, !h);
    if (l.asked && !by) { looking = { id: l.id, by }; status(); await take(l.id); return; }
    if (l.asked && (!mark || mark.session !== session)) { looking = { id: l.id, by }; status(); toast(mark ? `${mark.name || 'Someone'} asked to edit too, after you` : `${by} ${by.startsWith('You') ? 'are' : 'is'} still editing. You can ask again later`, 7000); return; }
    if (mark && mark.at < Date.now() - STALE * 0.4) await api.patch(l.id, { properties: sign(ASK), modifiedTime: f.modifiedTime }); // still here
    if (by === l.by) return;
    looking = { ...l, by, own: !!h && mine(h), idle: false }; status();
    if (!by) toast(`“${app.store.project.value.name}” is free now. Press Edit to work on it`, 9000);
  } catch { /* the next look tries again */ }
}
// Open here but not in use yet (it came back by itself): someone else may have it by now.
let opening = false;
async function check() {
  const p = app.store.project.value, id = refOf(p)?.id;
  if (!id || opening || !signedIn.value || document.visibilityState !== 'visible') return;
  try {
    const f = await api.meta(id), h = other(f);
    if (!h || held || looking || opening || app.store.project.value.id !== p.id) return;
    looking = theirs(id, h); status(); void look(f, false);
  } catch { /* the next look tries again */ }
}
// Editing: does someone ask for it?
let answered = 0; // the request of our own other device that was tried last
async function heed(id: string) {
  try {
    const a = readHolder(await api.meta(id), Date.now(), ASK);
    if (held !== id || going) return;
    if (!a || a.session === session) { turnAsk.value = null; return; }
    if (a.who && a.who === me.value?.id) { if (a.at !== answered && !staged()) { answered = a.at; letGo({ ask: a }); } return; }
    if (turnAsk.value?.name !== who(a)) turnAsk.value = { name: who(a), yes: () => letGo(), no: () => void refuse(id) };
  } catch { /* the next look tries again */ }
}
let beating: Promise<void> = Promise.resolve();
async function beat() {
  if (!held) return;
  const id = held;
  try {
    const f = await api.meta(id), h = other(f);
    if (held !== id) return;
    if (h) { held = null; looking = theirs(id, h); status(); toast(`${who(h)} took over this project. Save as makes a copy of yours`, 9000); return; }
    await hold(f);
  } catch (e) { if (e instanceof api.Gone && held === id) { held = null; gone.value = id; } } // offline: the note lapses, and Save checks again
}

// Whether this window is the one that edits the project: its edits may go to the client's screen.
export const editing = (p: Project) => { const r = refOf(p); return !r?.id || held === r.id; };

function status() {
  const p = app.store.project.value, r = refOf(p);
  teamRoom.value = held && held === r?.id ? room : '';
  if (!looking || looking.id !== r?.id) stopFollow();
  const turn = r?.id && r.id === held ? { label: 'Release edit', help: 'drive.release', go: () => letGo() } : undefined;
  driveNote.value = !r ? null
    : r.id && r.id === gone.value ? { text: 'Not in the shared folder any more. Save asks where to keep it', tone: 'wait' }
    : looking && looking.id === r.id && !looking.by ? { text: looking.idle ? `Released: not used for ${IDLE / 60_000} min` : 'Free to edit', tone: 'look', turn: { label: 'Edit', help: 'drive.edit', go: () => void take(looking!.id) } }
    : looking && looking.id === r.id && looking.asked ? { text: `Asked ${looking.by} to let you edit`, tone: 'look', turn: { label: 'Cancel', help: 'drive.unask', go: () => void askTurn(false) } }
    : looking && looking.id === r.id ? { text: late.value ? 'Looking only: new models show after the next Save' : `Looking only: ${looking.by} ${looking.by.startsWith('You') ? 'have' : 'has'} it open`, tone: 'look', turn: looking.own ? { label: 'Edit here', help: 'drive.here', go: () => void take(looking!.id) } : { label: 'Ask to edit', help: 'drive.ask', go: () => void askTurn(true) } }
      : r.waiting && goingUp() && !waiting.value.some((w) => w.project === p.id && w.clash) ? { text: going ? 'Uploading, then released' : 'Uploading to Shared folder…', tone: 'wait', turn }
      : r.waiting ? { text: signedIn.value || !navigator.onLine ? 'Waiting to upload' : 'Waiting: sign in to upload', tone: 'wait', turn }
        : { text: `Saved to Shared folder${r.at ? ` ${clock(r.at)}` : ''}`, tone: 'ok', turn };
}
const wrote = (p: Project, r: DriveRef) => { files().wrote(p, undefined, undefined, r); status(); };

// ---- saving ----
// The file has a name we didn't give it: it was renamed on Home or in Google Drive. Ours follows, unless it was renamed here too.
const followName = (f: Pick<api.DriveFile, 'id' | 'name'>) => { const p = app.store.project.value, r = refOf(p); if (r?.id === f.id && p.name === r.name && stem(fileName(p.name)) !== stem(f.name)) files().follow(stem(f.name)); };
// A save is done once this device has it; the upload follows by itself, also after PJxSim was closed.
const keyOf = (x: DriveRef | Waiting, project: string) => x.key ?? x.id ?? project; // no key: from an older version
const coming = (id: string) => waiting.value.some((w) => w.id === id && !w.clash);
// to: a new file of that name; else the project's own.
async function queue(p: Project, { to, auto }: { to?: string; auto?: boolean } = {}) {
  const models = await keepAssets(p).then(() => true, () => false);
  // From here to wrote() without a pause: an upload that ends meanwhile changes the same things (sent).
  const r: DriveRef = to ? { name: to, key: newId('up') } : refOf(p)!, key = keyOf(r, p.id), at = Math.max(Date.now(), ...waiting.value.map((w) => w.at + 1));
  const w: Waiting = { project: p.id, id: r.id, key, base: r.rev, name: to ?? p.name, was: r.name, data: serializeProject(withoutAssetData(p)), at, session, auto };
  const kept = editWaiting((l) => [...l.filter((x) => keyOf(x, x.project) !== key), w]).then(() => models, () => false);
  void upload();
  wrote(p, { ...r, key, waiting: true });
  if (!await kept) toast('This device has no room for its own copy. Keep PJxSim open until the upload is done', 9000);
}
async function put(w: Waiting, name: string): Promise<api.DriveFile> {
  const p: Project = JSON.parse(w.data), open = app.store.project.value;
  await fillAssets(p, open.assets);
  return api.upload(w.id, { name: fileName(name), ...(w.id ? {} : { parents: [driveConfig.value!.folder] }), properties: { ...sign(NOTE), ...byMe(), pjxAt: w.at.toString(36), pjxOptions: String(everyOption(p).length) } }, projectBlob(p), (at) => uploaded(name, at));
}
let upBar: ReturnType<typeof progress> | null = null;
let moved = 0; // when the upload last got further
let rest: Promise<unknown> = Promise.resolve(); // the small things after an upload: the note who has it, Home's picture
const also = (x: Promise<unknown>) => { rest = Promise.all([rest, x.catch(() => {})]); };
const KEEP = isDesktop ? '' : ' Don’t close this page yet'; // a closed page can't go on, and an iPad asks nothing when it is closed
const uploaded = (name: string, at: number) => { moved = Date.now(); if (going) tell(at * 0.9); void (going ? handBar?.step(at * 0.9, `Releasing: uploading…${KEEP}`) : (upBar ??= progress(`Uploading ${name}…${KEEP}`, at)).step(at)); };
const pictures = new Map<string, string>(); // Home's picture of a copy that was saved and never opened, by its project
// f: the file with this save in it.
function sent(w: Waiting, f: api.DriveFile): { held: boolean; kept: Promise<unknown> } {
  const key = keyOf(w, w.project), { project } = app.store;
  // Saved again meanwhile: that one starts from the version that just went up. No pause up to link(), as in queue().
  const kept = editWaiting((l) => l.flatMap((x) => (keyOf(x, x.project) !== key ? [x] : x.at === w.at ? [] : [{ ...x, id: f.id, base: f.headRevisionId }])));
  const more = waiting.value.some((x) => keyOf(x, x.project) === key), r: DriveRef = { id: f.id, rev: f.headRevisionId, name: w.name, at: w.at, key, ...(more ? { waiting: true } : {}) }, ref = files().entry(w.project)?.drive, own = !ref || keyOf(ref, w.project) === key; // not own: saved as another file since
  if (own) files().link(w.project, r);
  if (gone.value === f.id) gone.value = ''; // put back
  if (own && project.value.id === w.project) {
    if (held && held !== f.id) release();
    if (held !== f.id) room = ''; // hold() gives it one
    held = f.id; looking = null;
    if (!room) also(hold(f).then(status)); // else at the next sign of life
    followName({ id: f.id, name: f.name });
    const pic = app.vp.thumbnail();
    if (pic) also(putPicture(f.id, pic));
  } else {
    const pic = pictures.get(w.project);
    if (pic) { pictures.delete(w.project); also(putPicture(f.id, pic)); }
    also(api.patch(f.id, { properties: { pjxOpen: null } }));
  }
  return { held: held === f.id, kept };
}
const later = (e: unknown) => toast(e instanceof NeedSignIn ? 'Saved on this device. Sign in to Google on the Dashboard to upload it' : 'No internet: saved on this device. It uploads when you are back online', 7000);
// Save asks Google first whether the file changed, but doesn't wait long for the answer: the upload looks again.
const soon = <T,>(x: Promise<T>) => Promise.race([x, new Promise<never>((_, no) => { setTimeout(() => no(new Offline()), 6000); })]);

let flushing: Promise<void> | null = null, sending: { project: string; done: Promise<unknown> } | null = null;
// The project's file as Drive has it now. A version we don't know can be our own upload that is just ending, so that ends first.
async function latest(id: string, project = ''): Promise<api.DriveFile> {
  const f = await api.meta(id);
  if (f.headRevisionId === files().entry(project)?.drive?.rev || sending?.project !== project) return f;
  await sending.done;
  return api.meta(id);
}
type Side = 'both' | 'mine' | 'theirs' | null;
const choose = async (name: string, f: api.DriveFile, look = false): Promise<Side> => { // look: someone else has it, so ours can't replace it
  const saver = savedBy(f), by = saver && saver !== me.value?.name ? saver : 'the other device', at = parseInt(f.properties?.pjxAt ?? '', 36);
  const { id } = await ask({ title: `“${name}” was changed in two places`, text: `The shared folder has a newer version from ${by}${at ? ` (${clock(at)})` : ''}. Which one stays as “${name}”?`, options: [
    { id: 'both', label: 'Keep both', note: `The one in the shared folder stays. Yours is saved beside it as “${name} (${me.value?.name.split(' ')[0] ?? 'mine'})”.` },
    ...(look ? [] : [{ id: 'mine', label: 'Use mine', note: 'Yours replaces it. Google Drive keeps the other one for a while under “Manage versions”.' }]),
    { id: 'theirs', label: 'Use the one in the shared folder', note: 'It opens in place of yours. Yours stays on this device under Versions.' },
  ] });
  return id as Side;
};
// A copy of the open project under its own name and file.
async function beside(p: Project, name: string): Promise<void> {
  const free = await freeName(name), copy: Project = { ...p, id: newId('prj'), name: free };
  app.store.load(copy);
  await queue(copy, { to: free });
}

const PLACES = [{ id: 'drive', label: 'Shared folder', note: 'On Google Drive, for both of you, on every device.' }, { id: 'here', label: 'This device', note: 'A .pjx file only here.' }];
// Save a copy: the project on screen stays open, in its own file. Gives the copy when it goes to a file on this device, null when there is nothing more to do.
export async function saveCopy(): Promise<Project | null> {
  const a = await ask({ title: 'Save a copy', field: { label: 'Name', value: `${app.store.project.value.name} copy` }, options: PLACES });
  if (!a.id) return null;
  const p = app.store.project.value, copy: Project = { ...p, id: newId('prj'), name: a.field.trim() || `${p.name} copy` };
  if (a.id === 'here') return copy;
  let e: unknown;
  try { copy.name = await soon(freeName(copy.name)); } catch (x) { if (!cut(x)) throw x; e = x; }
  const pic = app.vp.thumbnail();
  if (pic) pictures.set(copy.id, pic);
  await queue(copy, { to: copy.name });
  if (e) later(e); else toast(`Saving “${copy.name}” to the shared folder. You are still in “${p.name}”`, 5000);
  return null;
}

// 'here': save it the usual way, to a file on this device. 'ask': an autosave met a question, which waits for the person's own Save. 'wait': Google can't be reached now.
export async function save(p: Project, as: boolean, auto = false): Promise<'here' | 'done' | 'ask' | 'wait'> {
  const entry = files().entry(p.id);
  let r = entry?.drive;
  if (!as && !r && entry?.path) return 'here'; // it has its own file already
  if (as || !r) {
    const a = await ask({ title: as ? 'Save as' : 'Where should this project live?', field: { label: 'Name', value: p.name }, options: PLACES });
    if (!a.id) return 'done';
    if (looking) { p = app.store.project.value; looking = null; status(); app.store.look(p); } // a copy of our own from here on, as it is on screen
    if (a.id === 'here') return 'here';
    const name = a.field.trim() || p.name;
    if (name !== p.name) { app.store.rename(name); p = app.store.project.value; }
    try {
      const free = await soon(freeName(name));
      if (free !== name) { app.store.rename(free); p = app.store.project.value; }
      await queue(p, { to: free });
      return 'done';
    } catch (e) { if (!cut(e)) throw e; await queue(p, { to: name }); later(e); return 'wait'; }
  }
  if (looking && looking.id === r.id && !looking.by) { toast('Looking only. Press Edit beside the project name first', 5000); return 'done'; }
  try {
    if (!r.id) { await queue(p, { auto }); return 'done'; } // its first save is still on its way up
    let f: api.DriveFile;
    try { f = await soon(latest(r.id, p.id)); r = refOf(p)!; } catch (e) {
      if (!(e instanceof api.Gone)) throw e;
      await soon(api.find(api.inFolder(driveConfig.value!.folder))); // the whole folder out of reach: say that, and keep the link to the file
      const back = await soon(api.meta(r.id!)).catch((x) => { if (x instanceof api.Gone) return null; throw x; }); // the folder may have been shared again in between
      if (!back) {
        if (auto) return 'ask';
        toast('The file is no longer in the shared folder. Choose where to save', 7000);
        files().wrote(p); return save(p, true);
      }
      f = back;
    }
    const h = other(f);
    if (h) { looking = theirs(f.id, h); status(); toast(`Not saved: ${who(h)} ${mine(h) ? 'have' : 'has'} “${r.name}” open. ${mine(h) ? 'Press Edit here to take over' : 'Save as makes your own copy'}`, 9000); return 'done'; }
    if (f.headRevisionId !== r.rev) {
      if (auto) return 'ask';
      const side = await choose(r.name, f);
      if (side === 'both') { await editWaiting((l) => l.filter((w) => w.id !== f.id)); await beside(p, `${r.name} (${me.value?.name.split(' ')[0] ?? 'mine'})`); }
      else if (side === 'theirs') await fetchOpen(f);
      if (side !== 'mine') return 'done';
      files().link(p.id, { ...refOf(p)!, rev: f.headRevisionId }); // ours goes over theirs
    }
    if (app.store.project.value.id === p.id) { followName(f); p = app.store.project.value; } // another project may be open by now
    files().link(p.id, { ...refOf(p)!, name: stem(f.name) }); // the name it has there: ours replaces it
    await queue(p, { auto });
    return 'done';
  } catch (e) { if (!cut(e)) throw e; await queue(p, { auto }); if (!auto) later(e); return 'wait'; }
}

// Saves that wait go up by themselves when nothing changed on the other side; the rest are asked about when opened.
// One window at a time on the desktop: on Windows PJxSim can be started again while a closed one still uploads, and both would send the same save.
const alone = (fn: () => Promise<void>): Promise<void> => (isDesktop && navigator.locks ? navigator.locks.request('pjx:upload', fn) : fn());
export const flush = () => (flushing ??= alone(work).finally(() => { flushing = null; status(); }));
// From the Save on: the upload itself starts a moment later, once it has read its list. Closing in between would stop it unseen.
export const goingUp = () => !!flushing && signedIn.value && navigator.onLine && waiting.value.some((w) => !w.clash);
// The desktop closes: its window is hidden and this ends what is under way (ui/close-window.ts). False: the window came back meanwhile.
export const unfinished = () => goingUp() || (going && signedIn.value && navigator.onLine);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function finish(back: () => Promise<boolean>): Promise<boolean> {
  moved = Date.now();
  // A question can't be answered in a hidden window, and an upload that stands still must not keep PJxSim running: both wait for the next start.
  while (unfinished() && !driveAsk.value && Date.now() - moved < 120_000) { await pause(300); if (await back()) return false; }
  const free = async () => { await rest; if (held && !coming(held)) await api.patch(held, { properties: { pjxOpen: null } }); };
  if (navigator.onLine) await Promise.race([free().catch(() => {}), pause(10_000)]);
  return !await back();
}
const upload = () => (flushing ? flushing.then(flush) : flush()); // whatever waits by now
async function work() {
  await loadWaiting();
  const tried = new Set<number>();
  for (let w: Waiting | undefined; (w = waiting.value.find((x) => !tried.has(x.at)));) {
    tried.add(w.at);
    const one = goUp(w);
    sending = { project: w.project, done: one.catch(() => {}) };
    try { await one; } catch (e) { if (cut(e)) return; if (!(e instanceof api.Gone)) toast(`Could not upload ${w.name}: ${(e as Error).message}`, 8000); }
    finally { sending = null; upBar?.close(); upBar = null; }
  }
}
async function goUp(w: Waiting) {
  const f = w.id ? await api.meta(w.id) : null, h = f && other(f);
  const there = f?.properties?.pjxAt === w.at.toString(36) && f.properties.pjxWho === byMe().pjxWho; // it did arrive, but the connection or PJxSim was gone before Google's answer
  if (f && !there && (f.headRevisionId !== w.base || (h && h.session !== w.session))) { // our own note, from before PJxSim was closed, is no clash
    if (!w.clash) { await editWaiting((l) => l.map((x) => (x.at === w.at ? { ...x, clash: true } : x))); toast(`“${w.name}” was changed in two places. ${app.store.project.value.id === w.project ? 'Press Save' : 'Open it from the shared folder'} to choose`, 9000); }
    return;
  }
  // Renamed there since: that name stays. Renamed here: ours, with a number when another file has it.
  const ours = !f || (!!w.was && stem(fileName(w.was)) === stem(f.name) && stem(fileName(w.name)) !== stem(f.name));
  const name = ours ? await freeName(w.name, f?.id) : stem(f!.name);
  const done = sent(w, there ? f! : await put(w, name));
  await done.kept.catch(() => {});
  status();
  if (!w.auto) toast(`Saved ${name} to the shared folder`, 2500);
  if (away && done.held) letGo();
}

// ---- opening ----
const show = async (p: Project, history?: Awaited<ReturnType<typeof loadHistory>>) => { app.store.load(p, history); overlay.value = null; await app.vp.sync.whenLoaded(); app.vp.frameAll(); };
async function fetchOpen(f: api.DriveFile) {
  const bar = progress(`Opening ${f.name}…`);
  try {
    const p = await readProject(await api.read(f, bar.step));
    if (stem(fileName(p.name)) !== stem(f.name)) p.name = stem(f.name); // renamed since it was saved
    await app.flushAutosave();
    void show(p);
    wrote(p, { id: f.id, rev: f.headRevisionId, name: p.name, at: parseInt(f.properties?.pjxAt ?? '', 36) || Date.parse(f.modifiedTime) });
    await editWaiting((l) => l.filter((w) => w.project !== p.id));
  } finally { bar.close(); }
}
// We have it open on another device: that one saves and releases by itself (heed), and this one shows how far it is. Gives the file as it is then: still
// held when that device says it can't, or gives no sign (asleep, offline). Null: another project was opened here meanwhile.
const SILENT = 75_000; // a browser lets a window in the background work once a minute
let fetching = 0, asks = 0;
async function comeOver(f: api.DriveFile, h: Holder): Promise<api.DriveFile | null> {
  const n = ++asks, p = app.store.project.value.id, { id } = f, bar = progress(`Asking your ${h.device} to save and release ${stem(f.name)}…`);
  let heard = Date.now(), last = '', free = false;
  fetching++;
  try {
    await api.patch(id, { properties: { ...sign(ASK), [HAND]: null }, modifiedTime: f.modifiedTime });
    for (;;) {
      await pause(2000);
      if (n !== asks || app.store.project.value.id !== p) return null;
      f = await api.meta(id);
      const o = other(f), [to, at] = (f.properties?.[HAND] ?? '').split('|');
      if (!o || !mine(o)) { free = true; return f; }
      if (to === session && at !== last) { last = at; heard = Date.now(); if (+at >= 0) void bar.step(+at, `Your ${h.device} is saving and releasing ${stem(f.name)}…`); }
      if (+last < 0 || Date.now() - heard > SILENT) return f;
    }
  } finally {
    fetching--; bar.close();
    if (!free && n === asks) await api.patch(id, { properties: { [ASK]: null, [HAND]: null }, modifiedTime: f.modifiedTime }).catch(() => {}); // or it would let go later, for nobody
  }
}
export async function openDrive(id: string, project = files().ofDrive(id)): Promise<void> {
  if (refOf(app.store.project.value)?.id === id) { // back from Home while it is still being saved and released
    if (going && held === id && !releasing) { stay = true; away = false; handBar?.close(); overlay.value = null; status(); return; }
    await handing;
  }
  away = false;
  const local = project && (await listRecent()).some((r) => r.id === project) ? project : undefined;
  const was = looking;
  opening = true;
  const openLocal = async () => { if (app.store.project.value.id === local) { overlay.value = null; return; } const p = await openRecent(local!); await show(p, await loadHistory(p)); };
  try {
    let f: api.DriveFile;
    try { f = await latest(id, local); } catch (e) {
      if (!local || !(cut(e) || e instanceof api.Gone)) throw e;
      await openLocal(); if (looking?.id === id && !looking.by) looking = null; status(); // nobody had it: work goes on here
      toast(e instanceof api.Gone ? 'This project is no longer in the shared folder. This is the copy on this device' : e instanceof NeedSignIn ? 'Opened the copy on this device. Sign in to Google on the Dashboard to get the latest' : 'No internet: this is the copy on this device', 7000);
      return;
    }
    let h = other(f), look = false;
    while (h) {
      const own = mine(h);
      if (own) {
        const g = await comeOver(f, h);
        if (!g) return;
        f = g; h = other(f);
        if (!h) break;
        if (!mine(h)) continue; // someone else was faster
      }
      const name = stem(f.name), at = parseInt(f.properties?.pjxAt ?? '', 36);
      const a = await ask({ title: own ? `Your ${h.device} did not release “${name}”` : `${who(h)} has “${name}” open`, text: own ? `It may be asleep, offline or unable to save. The shared folder has the last save${at ? `, from ${clock(at)}` : ''}. Anything changed on your ${h.device} after that is still only there.` : 'If it is edited in two places, one of them would lose work. Choose how to open it.', options: [
        ...(own ? [{ id: 'wait', label: 'Try again', note: `Wake your ${h.device} and open PJxSim there first.` }] : []),
        { id: 'look', label: 'Open to look', note: 'See everything. Save stays off until it is released.' },
        { id: 'copy', label: 'Open a copy', note: `Makes “${name} copy” in the shared folder for you to edit.` },
        ...(own ? [{ id: 'take', label: 'Edit here', note: `Go on from the last save. What is unsaved on your ${h.device} stays there, and PJxSim asks there which one to keep.` }] : [])] });
      if (!a.id) return;
      if (a.id !== 'copy') f = await latest(id, local); // it may have been saved while the question was open
      if (a.id === 'wait') { h = other(f); continue; }
      if (a.id === 'copy') { await app.flushAutosave(); const bar = progress(`Copying ${name}…`), p = await api.read(f, bar.step).then(readProject).finally(bar.close); await beside(p, `${name} copy`); overlay.value = null; app.vp.frameAll(); return; }
      look = a.id === 'look'; h = other(f);
      break;
    }
    const name = stem(f.name);
    if (looking) { looking = null; status(); } // shows the file's own project again
    const r = local ? files().entry(local)?.drive : undefined, changed = !!local && (!files().entry(local)!.saved || !!r?.waiting);
    if (local && r?.rev === f.headRevisionId) { await openLocal(); followName(f); }
    else if (local && changed) {
      const side = await choose(name, f, look);
      if (!side) return;
      if (side === 'theirs') await fetchOpen(f);
      else {
        await openLocal(); followName(f);
        const p = app.store.project.value;
        if (side === 'both') { await editWaiting((l) => l.filter((w) => w.project !== p.id)); await beside(p, `${name} (${me.value?.name.split(' ')[0] ?? 'mine'})`); return; }
        files().link(p.id, { ...refOf(p)!, rev: f.headRevisionId, name: stem(f.name) }); await queue(p);
      }
    } else await fetchOpen(f);
    if (look) { if (held) release(); looking = h ? theirs(id, h) : { id, by: '' }; } else await hold(await api.meta(id));
    status();
    if (look) void watch();
  } catch (e) { if (was && !looking && !held && refOf(app.store.project.value)?.id === was.id) { looking = was; status(); } toast(`Could not open it: ${e instanceof Offline ? 'this project needs internet' : (e as Error).message}`, 8000); }
  finally { opening = false; }
}

let started = false;
export async function start() {
  if (started) return;
  started = true;
  await loadWaiting();
  let id = app.store.project.value.id;
  app.store.subscribe((p, label) => {
    if (p.id !== id) { id = p.id; const r = refOf(p); if (held && held !== r?.id) release(); if (looking && looking.id !== r?.id) looking = null; status(); }
    else if (label !== 'load') { if (label !== 'look') { away = false; use(); } void claim(p); }
  });
  setInterval(() => { beating = beat(); void flush(); }, STALE * 0.4);
  setInterval(() => void watch(), 8000);
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(e, use, { capture: true, passive: true });
  window.addEventListener('online', () => { void flush(); status(); });
  window.addEventListener('offline', status);
  window.addEventListener('pagehide', () => release(true));
  window.addEventListener('beforeunload', (e) => { if (goingUp()) e.preventDefault(); }); // the browser asks: leave, or stay until it is up. The desktop: ui/close-window.ts
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { if (device === 'iPad' && held) void app.actions.autosaveFile(); } else { use(); beating = beat(); void flush(); void watch(); } }); // an iPad stops the page while another app is up, so it can't release later: it saves now
  effect(() => { void signedIn.value; void gone.value; void late.value; untracked(status); });
  signedIn.subscribe((on) => { if (on) void flush(); }); // wherever they signed in: Home, Settings, a share link
  void flush();
  if (driveConfig.value?.liveUrl) void import('./live').then((m) => m.startLive());
}
// The first edit of a project that came back by itself (at start-up, or from On this device): it is in use from now on.
let claiming = '';
async function claim(p: Project) {
  const r = refOf(p);
  if (!r?.id || held === r.id || looking?.id === r.id || claiming === r.id) return;
  claiming = r.id;
  try {
    const f = await api.meta(r.id), h = other(f);
    if (h) { looking = theirs(r.id, h); toast(`${who(h)} ${mine(h) ? 'have' : 'has'} this project open. ${mine(h) ? 'Press Edit here to take over' : 'Save as makes your own copy'}`, 9000); }
    else { if (f.headRevisionId !== r.rev) toast('The shared folder has a newer version of this project. Save asks which one to keep', 9000); await hold(f); }
    status();
  } catch { /* offline: Save checks again */ }
  finally { setTimeout(() => { claiming = ''; }, 60_000); } // no more than once a minute while offline
}
