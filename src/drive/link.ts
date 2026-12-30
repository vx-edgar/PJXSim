// Share previews as links: each is a file in the shared folder's "Client links", open to anyone who has the link; view.html shows it.
import { app } from '../ui/app-parts';
import { progress, toast } from '../core/platform';
import type { Project, Share, Version } from '../model/types';
import { borrow } from '../share/on-stage';
import { clientPage, shareFileName, type ClientPage } from '../share/client-file';
import { lockPage, unlockPage } from '../share/lock';
import { countFor } from '../share/payload';
import { pagesOf, sharesOf, showing, type Page } from '../share/versions';
import { driveConfig } from './config';
import * as api from './api';
import { NeedSignIn, Offline } from './auth';
import { countId, countOn, forgetViews } from './views';

const WEB = 'https://vx-edgar.github.io/PJXSim/', FOLDER = 'Client links';
export const linkOf = (fileId: string) => `${WEB}view.html#${fileId}.${driveConfig.value!.apiKey}`;

export const what = (s: Share, stamp = Date.now()) => ({ pin: s.pin, options: s.options.map((o) => o.id), hidden: s.hidden, live: s.room && driveConfig.value?.liveUrl ? { url: driveConfig.value.liveUrl, room: s.room, stamp } : undefined, count: driveConfig.value?.liveUrl && countId(s) ? { url: driveConfig.value.liveUrl, id: countId(s)! } : undefined });
async function send(id: string | undefined, info: object, html: Blob) {
  const bar = progress('Uploading the share preview…', 0);
  try { return await api.upload(id, info, html, bar.step); } finally { bar.close(); }
}
// The new file's id.
export async function makeLink(s: Share, made: ClientPage): Promise<string> {
  const of = driveConfig.value!.folder, folder = (await api.find(`${api.inFolder(of)} and ${api.named(FOLDER)}`))[0]?.id ?? await api.makeFolder(FOLDER, of);
  const f = await send(undefined, { name: shareFileName(`${app.store.project.value.name} - ${s.name}`), parents: [folder], properties: { pjxShare: s.id } }, made.html);
  try { await api.letAnyoneRead(f.id); } catch (e) { await api.remove(f.id).catch(() => {}); throw e; } // a link nobody can open is no link
  await countOn(s);
  return f.id;
}
// Only a file we made for this very share: a project file from someone else can't point us at another file of yours.
const ours = async (s: Pick<Share, 'id' | 'fileId'>) => { if ((await api.meta(s.fileId!)).properties?.pjxShare !== s.id) throw new api.Gone(); };
export async function renewLink(s: Share): Promise<boolean> {
  await ours(s);
  const stamp = Date.now(), made = await clientPage(what(s, stamp));
  if (made) { await countOn(s); await send(s.fileId, {}, made.html); if (driveConfig.value!.liveUrl) (await import('./live')).pageRenewed(s, stamp); }
  return !!made;
}
// Another version behind the same link and PIN: an earlier page, a snapshot of the project, or (none) the stage as it is now. What the link showed is kept first, unless another link has it too.
export async function changeLink(s: Share, version: Version, from: Page | Project | undefined, kept: (page: Version & { fileId: string }) => void): Promise<boolean> {
  const p = app.store.project.value, was = showing(s);
  await ours(s);
  let html: Blob | undefined;
  if (from && 'fileId' in from) {
    try { await ours({ id: from.of.id, fileId: from.fileId }); html = await (await api.content(from.fileId)).blob(); } catch (e) { throw e instanceof api.Gone ? new Error(`the page of “${version.name}” is gone from the shared folder`) : e; }
    if (from.of.id !== s.id) { // locked with this link's PIN, and counted as its views
      if (from.of.pin) html = await unlockPage(html, from.of.pin);
      html = await countFor(html, what(s).count);
      if (s.pin) html = await lockPage(html, s.pin);
    }
  } else {
    const make = () => clientPage(what({ ...s, options: version.options, hidden: version.hidden }));
    html = (await (from ? borrow(from, make) : make()))?.html;
  }
  if (!html) return false;
  if (!pagesOf(p).some((x) => x.version.id === was.id && x.fileId !== s.fileId)) {
    const copy = await (await api.copy(s.fileId!, { name: shareFileName(`${p.name} - ${was.name} (kept)`), properties: { pjxShare: s.id } })).json();
    kept({ ...was, fileId: copy.id });
  }
  await send(s.fileId, {}, html);
  return true;
}
// The file stays, closed, so the same link can start again. False: it can't, the file is gone.
export async function stopLink(s: Share): Promise<boolean> {
  try {
    await ours(s);
    if (await api.closeToAll(s.fileId!)) return true;
    await api.remove(s.fileId!);
  } catch (e) { if (!(e instanceof api.Gone)) throw e; }
  return false;
}
// For good: its page, the versions kept for it, and its views.
export async function deleteLink(s: Share) {
  for (const fileId of [s.fileId!, ...(s.kept ?? []).map((x) => x.fileId)]) try {
    await ours({ id: s.id, fileId });
    const closed = await api.closeToAll(fileId);
    await api.remove(fileId).catch((e) => { if (!closed || e instanceof Offline || e instanceof NeedSignIn) throw e; }); // only its owner may delete a file; closed, nobody can open it either
  } catch (e) { if (!(e instanceof api.Gone)) throw e; }
  await forgetViews(s);
}
// The same link and PIN again. A live link's page is made new first, so nobody sees the old stage.
export async function startLink(s: Share) {
  try {
    await ours(s);
    if (s.kind === 'live' && !await renewLink(s)) throw new Error('its options are no longer in this project');
    await api.letAnyoneRead(s.fileId!);
  } catch (e) { throw e instanceof api.Gone ? new Error('its page is gone from the shared folder. Make a new link') : e; }
}
// After a Save: the live links show it too.
export async function renewLive() {
  for (const s of sharesOf(app.store.project.value)) if (s.kind === 'live' && s.fileId && !s.stopped) try {
    if (await renewLink(s)) toast(`“${s.name}” now shows this save to your client`, 3000);
  } catch (e) {
    toast(`Saved, but “${s.name}” still shows your client the version before: ${e instanceof api.Gone ? 'its file is gone from the shared folder' : e instanceof NeedSignIn ? 'sign in to Google, then Save again' : (e as Error).message}`, 9000);
  }
}
