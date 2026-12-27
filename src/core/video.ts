// Videos are linked, not stored in the project: the desktop app keeps the file's path and reopens it. The browser keeps
// a copy of each picked file in its own storage (IndexedDB, by name), so it loads again by itself after a reload; only a
// browser that never saw the file asks for it again. Every video plays muted and looped; Play / Pause is per file.
import { signal } from '@preact/signals';
import { get, set } from 'idb-keyval';
import type { VideoRef } from '../model/types';
import { isDesktop, pickFiles } from './platform';
import { ndiFeed, ndiLive, ndiPlaying, toggleNdi } from './ndi';

export const videoState = signal(0); // bumps when a video loads, plays or pauses, so the panel redraws
const bump = () => { videoState.value++; };
const stored = (name: string) => `pjx:video:${name}`;

const VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm', 'mkv'];
const picked = new Map<string, string>(); // browser: file name → object URL
const players = new Map<string, HTMLVideoElement>();
const readyHooks = new Set<() => void>();
export const videoKey = (v: VideoRef) => v.ndi ? `ndi:${v.name}` : v.path ?? v.name;

function start(el: HTMLVideoElement, url: string) { el.src = url; void el.play().catch(() => {}); }

// One player per file, shared by every surface and projector that shows it (it may have no source yet in the browser).
export function playerFor(v: VideoRef): HTMLVideoElement {
  let el = players.get(videoKey(v));
  if (!el) {
    const e = el = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true });
    if (isDesktop) e.crossOrigin = 'anonymous'; // asset:// is another origin: without CORS the frames couldn't be drawn or uploaded
    players.set(videoKey(v), e);
    e.addEventListener('loadeddata', () => { readyHooks.forEach((f) => f()); bump(); });
    e.addEventListener('play', bump); e.addEventListener('pause', bump);
    if (v.path && isDesktop) void import('@tauri-apps/api/core').then((m) => start(e, m.convertFileSrc(v.path!)));
    else if (picked.has(v.name)) start(e, picked.get(v.name)!);
    else get(stored(v.name)).then((f) => { // picked here before: load the browser's copy
      if (!(f instanceof Blob) || picked.has(v.name)) return;
      const url = URL.createObjectURL(f); picked.set(v.name, url); start(e, url);
    }).catch(() => {}); // storage can be off (private window, sandboxed frame): then it asks for the file again
  }
  return el;
}

// The player once it has a frame to show, else null; onReady fires when frames arrive.
export function videoFor(v: VideoRef, onReady: () => void): HTMLVideoElement | HTMLCanvasElement | null {
  if (v.ndi) return ndiFeed(v.name).canvas;
  readyHooks.add(onReady);
  const el = playerFor(v);
  return el.readyState >= 2 ? el : null;
}

export const videoMissing = (v: VideoRef) => { void videoState.value; if (v.ndi) return !isDesktop; return !(v.path && isDesktop) && !picked.has(v.name); };
export function togglePlay(v: VideoRef) { if (v.ndi) return toggleNdi(v.name); const e = playerFor(v); if (e.paused) void e.play().catch(() => {}); else e.pause(); }
export const isPlaying = (v: VideoRef) => { void videoState.value; return v.ndi ? ndiPlaying(v.name) : !playerFor(v).paused; };
export const anyVideoPlaying = () => ndiLive() || [...players.values()].some((e) => !e.paused && e.readyState >= 2);

// A video that came inside a share preview, under the name its project uses.
export const addVideo = (name: string, file: Blob) => { picked.set(name, URL.createObjectURL(file)); };
// The file itself, to put in a share preview. Rejects when this machine doesn't have it.
export async function videoBlob(v: VideoRef): Promise<Blob> {
  if (v.path && isDesktop) {
    const bytes = await import('@tauri-apps/plugin-fs').then((m) => m.readFile(v.path!)).then((b) => new Blob([b])).catch(() => null);
    if (bytes) return bytes;
    const r = await fetch((await import('@tauri-apps/api/core')).convertFileSrc(v.path)); // picked in an earlier session: only the asset address may read it
    if (!r.ok) throw new Error(`${v.name}: ${r.status}`);
    return r.blob();
  }
  if (picked.has(v.name)) return (await fetch(picked.get(v.name)!)).blob();
  const f = await get(stored(v.name));
  if (!(f instanceof Blob)) throw new Error(`${v.name} is not on this machine`);
  return f;
}

export async function pickVideo(): Promise<VideoRef | null> {
  if (isDesktop) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ filters: [{ name: 'Video', extensions: VIDEO_EXTS }] });
    return typeof path === 'string' ? { name: path.split(/[\\/]/).pop()!, path } : null;
  }
  const [f] = await pickFiles('video/*');
  if (!f) return null;
  void set(stored(f.name), f).catch(() => {}); // a big file may not fit the browser's storage: it then asks again after a reload
  const old = picked.get(f.name), url = URL.createObjectURL(f);
  picked.set(f.name, url);
  const el = players.get(f.name);
  if (el) start(el, url); // a re-picked file: the surfaces and projectors already showing it pick it up
  if (old) URL.revokeObjectURL(old);
  return { name: f.name };
}
