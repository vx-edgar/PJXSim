// Videos are linked, not stored in the project: the desktop app keeps the file's path and reopens it; the browser can
// only play a file picked in this session, so after reopening it asks for the file again (matched by name).
// Every video plays muted and looped.
import type { VideoRef } from '../model/types';
import { isDesktop, pickFiles } from '../actions';

const VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm', 'mkv'];
const picked = new Map<string, string>(); // browser: file name → object URL
const players = new Map<string, HTMLVideoElement>();
const readyHooks = new Set<() => void>();
const key = (v: VideoRef) => v.path ?? v.name;

function start(el: HTMLVideoElement, url: string) { el.src = url; void el.play().catch(() => {}); }

// One player per file, shared by every surface and projector that shows it (it may have no source yet in the browser).
export function playerFor(v: VideoRef): HTMLVideoElement {
  let el = players.get(key(v));
  if (!el) {
    const e = el = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true });
    if (isDesktop) e.crossOrigin = 'anonymous'; // asset:// is another origin: without CORS the frames couldn't be drawn or uploaded
    players.set(key(v), e);
    e.addEventListener('loadeddata', () => readyHooks.forEach((f) => f()));
    if (v.path && isDesktop) void import('@tauri-apps/api/core').then((m) => start(e, m.convertFileSrc(v.path!)));
    else if (picked.has(v.name)) start(e, picked.get(v.name)!);
  }
  return el;
}

// The player once it has a frame to show, else null; onReady fires when frames arrive.
export function videoFor(v: VideoRef, onReady: () => void): HTMLVideoElement | null {
  readyHooks.add(onReady);
  const el = playerFor(v);
  return el.readyState >= 2 ? el : null;
}

export const videoMissing = (v: VideoRef) => !(v.path && isDesktop) && !picked.has(v.name);
export const anyVideoPlaying = () => [...players.values()].some((e) => !e.paused && e.readyState >= 2);

export async function pickVideo(): Promise<VideoRef | null> {
  if (isDesktop) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ filters: [{ name: 'Video', extensions: VIDEO_EXTS }] });
    return typeof path === 'string' ? { name: path.split(/[\\/]/).pop()!, path } : null;
  }
  const [f] = await pickFiles('video/*');
  if (!f) return null;
  const old = picked.get(f.name), url = URL.createObjectURL(f);
  picked.set(f.name, url);
  const el = players.get(f.name);
  if (el) start(el, url); // a re-picked file: the surfaces and projectors already showing it pick it up
  if (old) URL.revokeObjectURL(old);
  return { name: f.name };
}
