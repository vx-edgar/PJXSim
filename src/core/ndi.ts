// Live pictures from NDI sources on the network (desktop app only: src-tauri/src/ndi.rs receives them). Each source is one
// canvas that surfaces and projectors draw from, like the player of a video file. The project keeps only the source's name.
import { signal } from '@preact/signals';
import { isDesktop } from './platform';

export const ndiState = signal(0); // bumps when a source starts, stops or is paused, so the panels redraw
interface Feed { name: string; canvas: HTMLCanvasElement; number: number; at: number; live: boolean; wanted: boolean; paused: boolean; running: boolean; error: string; hooks: Set<(resized: boolean) => void> }
const feeds = new Map<string, Feed>();
const bump = () => { ndiState.value++; };
const invoke = async <T>(cmd: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(cmd, args);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Until the first picture arrives (and in the browser, which can't receive NDI): a dark card with the name.
function card(c: HTMLCanvasElement, name: string) {
  c.width = 960; c.height = 540;
  const k = c.getContext('2d')!;
  k.fillStyle = '#101418'; k.fillRect(0, 0, 960, 540);
  k.strokeStyle = '#3a4550'; k.lineWidth = 6; k.strokeRect(3, 3, 954, 534);
  k.textAlign = 'center'; k.fillStyle = '#ffffff'; k.font = '700 72px system-ui, sans-serif'; k.fillText('NDI', 480, 235);
  k.fillStyle = '#c4ccd4'; k.font = '32px system-ui, sans-serif'; k.fillText(name, 480, 305, 880);
  k.fillText(isDesktop ? 'Waiting for the picture' : 'Live in the desktop app', 480, 360, 880);
}

export function ndiFeed(name: string): Feed {
  let f = feeds.get(name);
  if (!f) {
    feeds.set(name, f = { name, canvas: document.createElement('canvas'), number: 0, at: 0, live: false, wanted: false, paused: false, running: false, error: '', hooks: new Set() });
    card(f.canvas, name);
  }
  return f;
}

// The sources the stage uses now: these are received, the others stop.
export function wantNdi(names: Set<string>) {
  for (const n of names) ndiFeed(n).wanted = true;
  for (const f of feeds.values()) { if (!names.has(f.name)) f.wanted = false; void run(f); }
}

async function run(f: Feed) {
  if (!isDesktop || f.running || !f.wanted || f.paused) return;
  f.running = true;
  while (f.wanted && !f.paused) {
    try {
      show(f, await invoke<ArrayBuffer>('ndi_frame', { name: f.name, after: f.number })); // asks for the next one only once this one is drawn
      if (f.error) { f.error = ''; bump(); }
    } catch (e) {
      if (f.error !== String(e)) { f.error = String(e); bump(); }
      f.number = 0; await wait(3000); // no NDI on this computer, or the source broke off: try again
    }
    const live = performance.now() - f.at < 2000 && f.at > 0;
    if (live !== f.live) { f.live = live; bump(); }
  }
  f.running = f.live = false; bump();
}

// Width, height and number (little-endian u32), then RGBA; empty = nothing new.
function show(f: Feed, data: ArrayBuffer) {
  if (data.byteLength <= 12) return;
  const [w, h, number] = new Uint32Array(data, 0, 3), c = f.canvas, resized = c.width !== w || c.height !== h;
  if (resized) { c.width = w; c.height = h; }
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data, 12), w, h), 0, 0);
  f.number = number; f.at = performance.now();
  f.hooks.forEach((hook) => hook(resized));
}

export const ndiLive = () => [...feeds.values()].some((f) => f.live);
export const ndiNote = (name: string) => { void ndiState.value; const f = feeds.get(name); return !isDesktop ? 'live in the desktop app only' : f?.error.startsWith('no-ndi') ? 'NDI is not installed on this computer' : f?.paused ? 'paused' : f?.live ? 'live' : 'waiting for the picture'; };
export const ndiPlaying = (name: string) => { void ndiState.value; return !ndiFeed(name).paused; };
export function toggleNdi(name: string) { const f = ndiFeed(name); f.paused = !f.paused; void run(f); bump(); }
export const ndiSources = () => invoke<string[]>('ndi_sources');
