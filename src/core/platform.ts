// What the machine does for us: messages, saving a file and picking one, in the browser, on the desktop and in the claude.ai preview.
// No editing code here, so the share preview's viewer can use it too.
import { signal } from '@preact/signals';

// What was kept in this browser; the start value when there is nothing, or it can't be read: a panel's state must never stop the app from opening.
export function stored<T extends object>(key: string, start: T): T {
  try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v && typeof v === 'object' && Array.isArray(v) === Array.isArray(start) ? v : start; } catch { return start; }
}

export interface Toast { id: number; text: string; at?: number | null; act?: { label: string; run: () => void } } // act: a button in it; at: it has a progress bar, 0 to 1; null: how far can't be told
export const toasts = signal<Toast[]>([]);
let toastId = 0;
// A part of the app that won't load: an update of the web version removed it while this page stayed open. Chrome and Firefox / Safari wording.
const PART = /[^:]*(dynamically imported module|Importing a module script failed).*/;
// ms 0 keeps the toast until the returned function is called.
export function toast(text: string, ms = 4000, act?: Toast['act']) {
  const id = toastId++;
  if (PART.test(text)) { text = text.replace(PART, navigator.onLine ? ' PJxSim was updated. Reload this page to go on; your project is kept on this device' : ' this needs internet'); ms = 15_000; }
  toasts.value = [...toasts.value, { id, text, act }];
  const close = () => { toasts.value = toasts.value.filter((t) => t.id !== id); };
  if (ms > 0) setTimeout(close, ms);
  return close;
}

// A message with a progress bar, for work that takes a while. step moves the bar and, now and then, lets the page draw it:
// work on the page's own thread would hide it otherwise. A hidden page draws nothing, and its timers are slow: no waiting there.
export type Step = (at: number | null, text?: string) => Promise<void>;
export function progress(text: string, at: number | null = null): { step: Step; close: () => void } {
  const id = toastId++;
  let drawn = -Infinity, was = at;
  toasts.value = [...toasts.value, { id, text, at }];
  return {
    async step(to, say = text) {
      if (say !== text || to === null || was === null || Math.abs(to - was) >= 0.01) { text = say; was = to; toasts.value = toasts.value.map((t) => (t.id === id ? { id, text, at: to } : t)); }
      if (document.hidden || performance.now() - drawn < 100) return;
      await new Promise((r) => setTimeout(r, 30));
      drawn = performance.now();
    },
    close: () => { toasts.value = toasts.value.filter((t) => t.id !== id); },
  };
}

// Inside the desktop app (Tauri) the webview cannot download: ask where to save with the native dialog.
export const isDesktop = '__TAURI_INTERNALS__' in globalThis;

const beforeExt = (file: string) => file.search(/(\.pjxV)?\.[^.]*$/); // a share preview keeps both endings together
// Gives the path of the saved file where we can write to it again (writeAt), else true; nothing when it was not saved.
export async function download(name: string, data: string | Uint8Array | Blob, type = 'application/json', at?: string): Promise<string | true | undefined> {
  if (isDesktop) {
    const [{ save }, { writeTextFile, writeFile }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/plugin-fs')]);
    const ext = name.slice(name.lastIndexOf('.') + 1);
    const path = await save({ defaultPath: at ?? name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (path) try { await (data instanceof Blob ? saveFile(path, data) : typeof data === 'string' ? writeTextFile(path, data) : writeFile(path, data)); return path; } catch (e) { toast(`Could not save: ${e}`); }
    return;
  }
  const claude = (globalThis as any).claude; // set inside a claude.ai page (the browser preview), where plain downloads are blocked
  if (claude?.use) {
    const text = data instanceof Blob ? await plain(data) : data;
    // Installed as an app and allowed to use files: write the real file (any type) into Downloads, never over another one.
    const desktop = await claude.use('desktop');
    if (desktop?.fs) try {
      const file = name.replace(/[\\/:*?"<>|]/g, '_'), dot = beforeExt(file);
      let free = file;
      for (let n = 2; await desktop.fs.exists(`~/Downloads/${free}`); n++) free = `${file.slice(0, dot)} (${n})${file.slice(dot)}`;
      await desktop.fs.writeFile(`~/Downloads/${free}`, text);
      toast(`Saved ${free} in your Downloads folder`);
      return `~/Downloads/${free}`;
    } catch { /* not allowed, or no such folder: the page's own save prompt below */ }
    // That prompt takes no .pjx, so there projects go out as .pjx.json, which every version of the app opens.
    const saver = await claude.use('downloads'), asJson = name.endsWith('.pjx'), file = asJson ? `${name}.json` : name;
    if (saver) {
      try {
        await saver.save({ filename: file, data: text });
        toast(asJson ? `Saved ${file}. Claude only allows .pjx when the preview is installed as an app and may use files; this file opens the same` : `Saved ${file}`, asJson ? 9000 : undefined);
        return true;
      } catch (e: any) { if (e?.code !== 'declined') toast(e?.code === 'rejected_extension' ? `The browser preview can't save .${name.split('.').pop()} files; use the desktop app` : `Could not save: ${e?.message ?? e}`, 8000); }
      return;
    }
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari on the iPad asks first and reads the file only after the answer
  return true;
}

// Write a file saved or opened before, without asking. False: not possible (moved drive, no permission), so ask where.
export async function writeAt(path: string, file: Blob, quiet = false): Promise<boolean> {
  try {
    if (isDesktop) await saveFile(path, file, quiet);
    else await (await (globalThis as any).claude.use('desktop')).fs.writeFile(path, await plain(file));
    return true;
  } catch { return false; }
}
// Piece by piece, so a big project is never in memory whole; src-tauri/src/lib.rs puts them in a new file that takes the old one's place at the end.
const PIECE = 16 * 2 ** 20;
async function saveFile(path: string, file: Blob, quiet = false) {
  const { invoke } = await import('@tauri-apps/api/core');
  const to = JSON.stringify(path).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`); // a header takes plain letters only
  const bar = quiet ? null : progress(`Saving ${path.split(/[\\/]/).pop()}…`, 0);
  try {
    for (let at = 0; at === 0 || at < file.size; at += PIECE) {
      const part = new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer());
      await invoke('save_file', part, { headers: { path: to, first: String(at === 0), last: String(at + PIECE >= file.size) } });
      void bar?.step(Math.min(1, (at + PIECE) / file.size));
    }
  } finally { bar?.close(); }
}
// The claude.ai preview takes a text or bytes; a project without models is text.
const plain = async (file: Blob) => { const b = new Uint8Array(await file.arrayBuffer()); return b[0] === 0x7b ? new TextDecoder().decode(b) : b; };
// When the file was last changed, on the desktop.
export const fileTime = async (path: string) => (isDesktop ? import('@tauri-apps/plugin-fs').then((m) => m.stat(path)).then((s) => s.mtime?.getTime(), () => undefined) : undefined);

export const filePaths = new WeakMap<File, string>(); // where a picked file is, known on the desktop only
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];
// An iPad calls itself a Mac; a real Mac has no touch points.
type Nav = { platform: string; maxTouchPoints: number };
export const appleTouch = (nav: Nav = navigator) => /Mac|iP(ad|hone)/.test(nav.platform) && nav.maxTouchPoints > 1;
// The iPad and iPhone picker greys out file types they don't know (.pjx, .skp), so there a list of extensions is left out.
export const pickable = (accept: string, nav: Nav = navigator) => appleTouch(nav) && accept.includes('.') ? '' : accept;
export async function pickFiles(accept: string, multiple = false): Promise<File[]> {
  // The desktop webview's own file picker can't be relied on (WebKit greys out unknown types such as .skp): use the native dialog.
  if (isDesktop) {
    const [{ open }, { readFile }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/plugin-fs')]);
    const extensions = accept.split(',').flatMap((a) => a.trim() === 'image/*' ? IMAGE_EXTS : a.trim().startsWith('.') ? [a.trim().slice(1)] : []);
    const picked = await open({ multiple, filters: extensions.length ? [{ name: 'Files', extensions }] : undefined });
    const paths = picked == null ? [] : Array.isArray(picked) ? picked : [picked];
    return Promise.all(paths.map(async (path) => {
      const name = path.split(/[\\/]/).pop()!, ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
      const type = IMAGE_EXTS.includes(ext) ? `image/${ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext}` : '';
      const file = new File([await readFile(path)], name, { type });
      filePaths.set(file, path);
      return file;
    }));
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = pickable(accept); input.multiple = multiple;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}
