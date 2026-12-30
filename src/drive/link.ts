// Share previews as links: each is a file in the shared folder's "Client links", open to anyone who has the link; view.html shows it.
import { app } from '../ui/app-parts';
import { progress, toast } from '../core/platform';
import type { Project, Share } from '../model/types';
import { clientPage, shareFileName, type ClientPage } from '../share/client-file';
import { driveConfig } from './config';
import * as api from './api';
import { NeedSignIn } from './auth';
import { countId, countOn } from './views';

const WEB = 'https://vx-edgar.github.io/PJXSim/', FOLDER = 'Client links';
export const linkOf = (fileId: string) => `${WEB}view.html#${fileId}.${driveConfig.value!.apiKey}`;
export const sharesOf = (p: Project): Share[] => (p.shares ?? []).filter((s) => s.project === p.id); // a copy of a project carries the list but doesn't own the links

export const what = (s: Share, stamp = Date.now()) => ({ pin: s.pin, options: s.options.map((o) => o.id), live: s.room && driveConfig.value?.liveUrl ? { url: driveConfig.value.liveUrl, room: s.room, stamp } : undefined, count: driveConfig.value?.liveUrl && countId(s) ? { url: driveConfig.value.liveUrl, id: countId(s)! } : undefined });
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
const ours = async (s: Share) => { if ((await api.meta(s.fileId!)).properties?.pjxShare !== s.id) throw new api.Gone(); };
export async function renewLink(s: Share): Promise<boolean> {
  await ours(s);
  const stamp = Date.now(), made = await clientPage(what(s, stamp));
  if (made) { await countOn(s); await send(s.fileId, {}, made.html); if (driveConfig.value!.liveUrl) (await import('./live')).pageRenewed(s, stamp); }
  return !!made;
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
