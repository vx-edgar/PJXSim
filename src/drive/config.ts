// The shared folder on Google Drive: its settings and what the screen shows about it. Small, because the main window
// always loads it; the work itself (auth, api, drive) loads only when a folder is set up.
import { computed, signal } from '@preact/signals';

// The IDs come from Edgar's own Google registration and are never in the code: each device gets them from a setup code.
export interface DriveConfig { folder: string; webId: string; desktopId: string; desktopSecret: string; apiKey: string; liveUrl: string; liveKey: string; webSecret?: string } // webSecret: keeps the web version signed in until signing out; without it an hour. live*: the free Firebase database that carries the live cursor; empty = live links follow Save only
export interface DriveRef { id?: string; rev?: string; name: string; at?: number; waiting?: boolean; key?: string } // a project's file on Drive; no id: not up yet, and key says which upload makes it. rev: the version our copy is based on
const KEY = 'pjx:drive';
const read = (): DriveConfig | null => { try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return c?.folder ? c : null; } catch { return null; } };
export const driveConfig = signal<DriveConfig | null>(read());
export function setDriveConfig(c: DriveConfig | null) {
  driveConfig.value = c;
  if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY);
}

// 'https://drive.google.com/drive/folders/<id>?usp=sharing' or the bare id.
export const folderId = (text: string) => /\/folders\/([\w-]{10,})/.exec(text)?.[1] ?? (/^[\w-]{10,}$/.test(text.trim()) ? text.trim() : '');

// One line to paste on the other devices.
const PREFIX = 'PJXDRIVE-';
export const setupCode = (c: DriveConfig) => PREFIX + btoa(JSON.stringify([c.folder, c.webId, c.desktopId, c.desktopSecret, c.apiKey, c.liveUrl, c.liveKey, ...(c.webSecret ? [c.webSecret] : [])])); // the web secret only when there is one: older apps read seven parts
export function readSetupCode(text: string): DriveConfig | null {
  try {
    const at = text.indexOf(PREFIX), v = at < 0 ? null : JSON.parse(atob(text.slice(at + PREFIX.length).trim()));
    if (!Array.isArray(v) || v.length < 7 || v.length > 8 || v.some((x) => typeof x !== 'string') || !folderId(v[0])) return null;
    const [folder, webId, desktopId, desktopSecret, apiKey, liveUrl, liveKey, webSecret] = v;
    return { folder, webId, desktopId, desktopSecret, apiKey, liveUrl, liveKey, ...(webSecret ? { webSecret } : {}) };
  } catch { return null; }
}

// Beside the project name: where the project on screen stands.
export const driveNote = signal<{ text: string; tone: 'ok' | 'wait' | 'look'; turn?: { label: string; help: string; go: () => void } } | null>(null); // turn: hand the file over, ask for it, or take it
export const uploading = signal(false); // to the shared folder, now
export const looking = computed(() => driveNote.value?.tone === 'look'); // someone else edits this project, or nobody does yet: here it can only be looked at
export const turnAsk = signal<{ name: string; yes: () => void; no: () => void } | null>(null); // someone asks to edit the project open here

// The database's address without a slash at the end; '' when it isn't one of Google's.
export const databaseUrl = (text: string) => /^https:\/\/[\w-]+(\.[\w-]+)?\.(firebasedatabase\.app|firebaseio\.com)(?=\/?$)/.exec(text.trim())?.[0] ?? '';

// Whether a client can follow the work now (src/drive/live.ts). null: this project has no live link.
export const liveNote = signal<{ text: string; tone: 'ok' | 'wait' | 'off' } | null>(null);
export const livePaused = signal(globalThis.localStorage?.getItem('pjx:live-paused') === 'yes');
export function setLivePaused(on: boolean) { livePaused.value = on; localStorage.setItem('pjx:live-paused', on ? 'yes' : 'no'); }

// One question at a time, answered with an option's id, or null for Cancel. `field` adds a text box; its text comes back too.
export interface Ask { title: string; text?: string; field?: { label: string; value: string }; options: { id: string; label: string; note: string }[]; done: (id: string | null, field: string) => void }
export const driveAsk = signal<Ask | null>(null);
export const ask = (q: Omit<Ask, 'done'>) => new Promise<{ id: string | null; field: string }>((done) => {
  driveAsk.value?.done(null, '');
  driveAsk.value = { ...q, done: (id, field) => { driveAsk.value = null; done({ id, field }); } };
});
