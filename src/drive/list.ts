// The projects in the shared folder, as Home shows them. Works in the main window and in the desktop's own Home window.
import { signal } from '@preact/signals';
import { get, set, update } from 'idb-keyval';
import { newId } from '../core/ids';
import { progress } from '../core/platform';
import { projectBlob, readProject } from '../model/file';
import { everyOption } from '../model/options';
import { driveConfig } from './config';
import * as api from './api';
import { NeedSignIn, Offline, me, setMe } from './auth';

const ARCHIVE = 'Archive'; // the subfolder deleted projects go to
export const PICTURES = '_pjxsim'; // the subfolder with Home's pictures, <file id>.jpg
export interface Holder { session: string; at: number; device: string; name: string; who?: string } // who: the Google account; none from older versions
export interface DriveEntry { id: string; name: string; at: number; by: string; author?: string; rev?: string; holder?: Holder; thumb?: string; mine?: boolean; options?: number }
export const drive = { entries: signal<DriveEntry[] | null>(null), state: signal<'idle' | 'loading' | 'ok' | 'offline' | 'signin' | 'error'>('idle'), listedAt: signal(0), error: signal('') };

// ---- who has it open: a note in the file's own properties, renewed while it is open ----
export const STALE = 5 * 60_000;
export const NOTE = 'pjxOpen', ASK = 'pjxAsk'; // ASK: the same note, of someone who asks to edit
export const HAND = 'pjxHand'; // how far the editor's device is with its release, for the device that waits: that one's session|0 to 1, or -1 when it can't
const WHO = 'Who'; // beside each note, the account: session|account, so one left behind by an earlier note doesn't count
const bytes = (s: string) => new TextEncoder().encode(s).length;
// Drive allows 124 bytes for the key and the text together.
export function holderNote(h: Holder): string {
  let name = [...h.name.replace(/\|/g, ' ')];
  const text = () => [h.session, h.at.toString(36), h.device, name.join('')].join('|');
  while (bytes(NOTE) + bytes(text()) > 124 && name.length) name = name.slice(0, -1);
  return text();
}
export const signed = (h: Holder, key = NOTE) => ({ [key]: holderNote(h), [key + WHO]: `${h.session}|${h.who ?? ''}` });
export function readHolder(f: { properties?: Record<string, string> }, now = Date.now(), key = NOTE): Holder | undefined {
  const [session, at, device, name] = (f.properties?.[key] ?? '').split('|'), t = parseInt(at, 36);
  const [of, who] = (f.properties?.[key + WHO] ?? '').split('|');
  return session && t > now - STALE ? { session, at: t, device: device ?? '', name: name ?? '', ...(of === session && who ? { who } : {}) } : undefined;
}

// ---- author names ----
// The name each person chose in Settings, in the properties of the _pjxsim folder: everyone who uses the shared folder reads it, on every device.
const AUTHOR = 'pjxName', chosen = new Map<string, string>(), accounts = new Map<string, string>(); // account → chosen name; Google name → account
const nameOf = (u?: api.User) => chosen.get(u?.permissionId ?? '') ?? u?.displayName;
// Who saved it last. Saves from before pjxWho hold only a name; when that is someone's Google name, their chosen name shows instead.
export const savedBy = (f: api.DriveFile): string => { const p = f.properties, by = p?.pjxBy; return chosen.get(p?.pjxWho ?? accounts.get(by ?? '') ?? '') ?? by ?? nameOf(f.lastModifyingUser) ?? ''; };
export const byMe = () => ({ pjxBy: (me.value?.name ?? '').slice(0, 30), pjxWho: me.value?.id ?? '' });
export function readNames(files: api.DriveFile[]) {
  chosen.clear();
  for (const [k, v] of Object.entries(files.find((f) => f.name === PICTURES)?.properties ?? {})) if (k.startsWith(AUTHOR) && v) chosen.set(k.slice(AUTHOR.length), v);
  const people = [...files.flatMap((f) => [...(f.owners ?? []), f.lastModifyingUser]), { displayName: me.value?.google, permissionId: me.value?.id }];
  for (const u of people) if (u?.displayName && u.permissionId) accounts.set(u.displayName.slice(0, 30), u.permissionId);
  const m = me.value, name = m && (chosen.get(m.id ?? '') ?? m.google);
  if (name && name !== m.name) setMe({ ...m, name });
}
// Empty: back to the Google name.
export async function setAuthor(text: string) {
  await refresh(); // so me has its id, and no older list comes in after this
  if (!me.value?.id) throw new Error(drive.error.value || 'no internet');
  const name = text.replace(/[|\s]+/g, ' ').trim().slice(0, 30);
  await api.patch((await pictureFolder(true))!, { properties: { [AUTHOR + me.value.id]: name || null } });
  await refresh();
}

export const stem = (file: string) => file.replace(/\.pjx(\.json)?$/i, '');
export const toEntry = (f: api.DriveFile): DriveEntry => ({
  id: f.id, name: stem(f.name), rev: f.headRevisionId, holder: readHolder(f), mine: f.ownedByMe, author: nameOf(f.owners?.[0]),
  // our own note of the last save: Drive's "last changed by" also counts someone opening it here
  at: parseInt(f.properties?.pjxAt ?? '', 36) || Date.parse(f.modifiedTime), by: savedBy(f),
  options: Number(f.properties?.pjxOptions) || undefined, // none until the file is saved again, on files from before this was noted
});
const LIST = () => `drive:list:${driveConfig.value?.folder}`;
type Kept = { at: number; entries: DriveEntry[] };

let running: Promise<void> | null = null;
export const refresh = () => (running ??= work().finally(() => { running = null; }));
async function work() {
  const c = driveConfig.value;
  if (!c) return;
  if (!drive.entries.value) { const kept: Kept | undefined = await get(LIST()); if (kept) { drive.entries.value = kept.entries.map((e) => ({ ...e, holder: undefined })); drive.listedAt.value = kept.at; } }
  const wasOff = drive.state.value === 'offline';
  drive.state.value = 'loading';
  const list = async () => {
    if (!me.value?.id) { const u = await api.about(); setMe({ name: u.displayName, email: u.emailAddress, id: u.permissionId, google: u.displayName }); }
    return api.find(api.inFolder(c.folder));
  };
  try {
    // One lost request is not "Offline": ask once more first.
    const all = await list().catch(async (e) => {
      if (!(e instanceof Offline) || wasOff || !navigator.onLine) throw e;
      await new Promise((go) => { setTimeout(go, 3000); });
      return list();
    }), files = all.filter((f) => /\.pjx(\.json)?$/i.test(f.name));
    readNames(all);
    const old = new Map(drive.entries.value?.map((e) => [e.id, e.thumb]));
    drive.entries.value = files.map(toEntry).map((e) => ({ ...e, thumb: old.get(e.id) })).sort((a, b) => b.at - a.at);
    drive.listedAt.value = Date.now(); drive.state.value = 'ok';
    await set(LIST(), { at: drive.listedAt.value, entries: drive.entries.value } satisfies Kept);
    void pictures(c.folder).catch(() => {}); // a missing picture is no news
  } catch (e) {
    drive.error.value = (e as Error).message;
    drive.state.value = e instanceof Offline ? 'offline' : e instanceof NeedSignIn ? 'signin' : 'error';
  }
}

let folder: { of: string; id: string } | null = null;
export async function pictureFolder(make: boolean): Promise<string | null> {
  const of = driveConfig.value!.folder;
  if (folder?.of === of) return folder.id;
  const id = (await api.find(`${api.inFolder(of)} and ${api.named(PICTURES)}`))[0]?.id ?? (make ? await api.makeFolder(PICTURES, of) : null);
  if (id) folder = { of, id };
  return id;
}
const asUrl = (b: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(b); });
async function pictures(of: string) {
  const at = await pictureFolder(false);
  if (!at) return;
  const files = new Map((await api.find(api.inFolder(at))).map((f) => [f.name, f]));
  for (const e of drive.entries.value ?? []) {
    const f = files.get(`${e.id}.jpg`), key = `drive:pic:${e.id}`;
    if (!f || driveConfig.value?.folder !== of) continue;
    let kept: { rev?: string; url: string } | undefined = await get(key);
    if (kept?.rev !== f.headRevisionId) { kept = { rev: f.headRevisionId, url: await asUrl(await api.content(f.id).then((r) => r.blob())) }; await set(key, kept); }
    if (kept!.url !== e.thumb) drive.entries.value = drive.entries.value!.map((x) => (x.id === e.id ? { ...x, thumb: kept!.url } : x));
  }
  await set(LIST(), { at: drive.listedAt.value, entries: drive.entries.value! } satisfies Kept);
}
export async function putPicture(id: string, url: string) {
  const at = (await pictureFolder(true))!, name = `${id}.jpg`, old = (await api.find(`${api.inFolder(at)} and ${api.named(name)}`))[0];
  await api.upload(old?.id, old ? {} : { name, parents: [at] }, await (await fetch(url)).blob());
}

export const fileName = (name: string) => `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project'}.pjx`;
// The name, with a number when another file (not `own`) has it.
export async function freeName(name: string, own?: string): Promise<string> {
  const taken = new Set((await api.find(api.inFolder(driveConfig.value!.folder))).filter((f) => f.id !== own).map((f) => f.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(fileName(free).toLowerCase()); n++) free = `${name} ${n}`;
  return free;
}
// Renames the file only, which everyone in the folder may do; the project inside takes the name when it is next opened or saved. Gives the name it got.
export async function renameFile(id: string, to: string): Promise<string> {
  const name = stem(fileName(await freeName(to, id)));
  await api.patch(id, { name: fileName(name), modifiedTime: (await api.meta(id)).modifiedTime }); // a new name is not a new save
  if (!drive.entries.value) return name; // no list in this window
  drive.entries.value = drive.entries.value.map((x) => (x.id === id ? { ...x, name } : x));
  await set(LIST(), { at: drive.listedAt.value, entries: drive.entries.value } satisfies Kept);
  return name;
}

// A project of its own beside the original, as it was last saved there. Not Drive's own copy: that would keep the project's id, and two files would count as one project here.
export async function duplicateFile(e: DriveEntry) {
  const bar = progress(`Copying ${e.name}…`);
  try {
    const p = await readProject(await api.read(await api.meta(e.id), (at) => bar.step(at / 2)));
    const name = await freeName(`${e.name.replace(/ copy( \d+)?$/, '')} copy`), copy = { ...p, id: newId('prj'), name };
    const f = await api.upload(undefined, { name: fileName(name), parents: [driveConfig.value!.folder], properties: { ...byMe(), pjxAt: Date.now().toString(36), pjxOptions: String(everyOption(p).length) } }, projectBlob(copy), (at) => bar.step(0.5 + at / 2));
    if (e.thumb) await putPicture(f.id, e.thumb).catch(() => {}); // it comes with the next save
  } finally { bar.close(); }
  await refresh();
}

// Delete: into the folder's Archive, which Home doesn't list. pjxArchive says which folder that is, so a file moved back out by hand counts as a project again.
export async function archive(e: DriveEntry) {
  const of = driveConfig.value!.folder, { modifiedTime } = await api.meta(e.id);
  const to = (await api.find(`${api.inFolder(of)} and ${api.named(ARCHIVE)}`))[0]?.id ?? await api.makeFolder(ARCHIVE, of);
  await api.move(e.id, of, to, { properties: { pjxArchive: to }, modifiedTime });
  drive.entries.value = drive.entries.value!.filter((x) => x.id !== e.id);
  await set(LIST(), { at: drive.listedAt.value, entries: drive.entries.value } satisfies Kept);
  await editWaiting((l) => l.filter((w) => w.id !== e.id)); // or it would wait forever
  gone.value = e.id;
}
export const gone = signal(''); // the last file seen to have left the folder, for the note beside the project's name

// ---- what this device keeps ----
// A save on its way to Drive, one for each file. data: the project without its models and pictures, which this device keeps anyway (store/autosave.ts).
// at: when, and no two alike; key: which file it is, also before that has an id; base: the version it was made from; was: the file's name then; session: the window it was saved in; auto: by the timer
export interface Waiting { project: string; id?: string; key?: string; base?: string; name: string; was?: string; data: string; at: number; session?: string; auto?: boolean; clash?: boolean }
const WAIT = 'drive:waiting';
export const waiting = signal<Waiting[]>([]);
let edits = 0, onDisk = true; // onDisk false: this device could not keep a change, so what is in memory counts
export const loadWaiting = async () => { const n = edits, list: Waiting[] = (await get(WAIT)) ?? []; if (n === edits && onDisk) waiting.value = list; };
// Changes the list here at once, and on the device as it is there: another window may have added to it.
export const editWaiting = (fn: (list: Waiting[]) => Waiting[]) => { edits++; waiting.value = fn(waiting.value); return update<Waiting[]>(WAIT, (list) => fn(list ?? [])).catch((e) => { onDisk = false; throw e; }); };
const onDevice = (): Record<string, any> => { try { return JSON.parse(localStorage.getItem('pjx:files') ?? '{}') ?? {}; } catch { return {}; } };
// The projects on this device that belong to a file on Drive: file id → project id.
export const here = (): Map<string, string> => new Map(Object.entries(onDevice()).flatMap(([project, e]) => (e?.drive?.id ? [[e.drive.id, project] as const] : [])));
// Whether everything in this device's copy is in the shared folder.
export const allSent = (project: string) => { const e = onDevice()[project]; return !!e?.saved && !e.drive?.waiting; };
