// What the machine does for us: messages, saving a file and picking one, in the browser, on the desktop and in the claude.ai preview.
// No editing code here, so the share preview's viewer can use it too.
import { signal } from '@preact/signals';

export const toasts = signal<{ id: number; text: string }[]>([]);
let toastId = 0;
// A part of the app that won't load: an update of the web version removed it while this page stayed open. Chrome and Firefox / Safari wording.
const PART = /[^:]*(dynamically imported module|Importing a module script failed).*/;
// ms 0 keeps the toast until the returned function is called.
export function toast(text: string, ms = 4000) {
  const id = toastId++;
  if (PART.test(text)) { text = text.replace(PART, navigator.onLine ? ' PJxSim was updated. Reload this page to go on; your project is kept on this device' : ' this needs internet'); ms = 15_000; }
  toasts.value = [...toasts.value, { id, text }];
  const close = () => { toasts.value = toasts.value.filter((t) => t.id !== id); };
  if (ms > 0) setTimeout(close, ms);
  return close;
}

// Inside the desktop app (Tauri) the webview cannot download: ask where to save with the native dialog.
export const isDesktop = '__TAURI_INTERNALS__' in globalThis;

const beforeExt = (file: string) => file.search(/(\.pjxV)?\.[^.]*$/); // a share preview keeps both endings together
// Gives the path of the saved file where we can write to it again (writeAt), else true; nothing when it was not saved.
export async function download(name: string, text: string | Uint8Array, type = 'application/json', at?: string): Promise<string | true | undefined> {
  if (isDesktop) {
    const [{ save }, { writeTextFile, writeFile }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/plugin-fs')]);
    const ext = name.slice(name.lastIndexOf('.') + 1);
    const path = await save({ defaultPath: at ?? name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (path) try { await (typeof text === 'string' ? writeTextFile(path, text) : writeFile(path, text)); return path; } catch (e) { toast(`Could not save: ${e}`); }
    return;
  }
  const claude = (globalThis as any).claude; // set inside a claude.ai page (the browser preview), where plain downloads are blocked
  if (claude?.use) {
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
  const url = URL.createObjectURL(new Blob([text as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari on the iPad asks first and reads the file only after the answer
  return true;
}

// Write a file saved or opened before, without asking. False: not possible (moved drive, no permission), so ask where.
export async function writeAt(path: string, text: string): Promise<boolean> {
  try {
    if (isDesktop) await (await import('@tauri-apps/api/core')).invoke('save_file', new TextEncoder().encode(text), // src-tauri/src/lib.rs: never leaves half a file
      { headers: { path: JSON.stringify(path).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) } }); // a header takes plain letters only
    else await (await (globalThis as any).claude.use('desktop')).fs.writeFile(path, text);
    return true;
  } catch { return false; }
}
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
