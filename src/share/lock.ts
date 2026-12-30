// A share preview with a PIN: the whole page is encrypted, first picture included, inside a small page that asks for the PIN.
// The PIN is all that protects it, so a short one can be guessed by a computer that has the file; each guess is made slow.
import { fromBase64 } from '../model/file';
import { base64 } from './payload';

export const PIN_MIN = 4;
const TURNS = 600_000, SLICE = 48 << 20; // a multiple of 3, so the slices' texts join up; one text can't be endless

async function keyOf(pin: string, salt: BufferSource): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: TURNS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encrypt(data: Blob, pin: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), key = await keyOf(pin, salt);
  const plain = await new Response(data.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return new Blob([salt, iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)]);
}

// The page inside a locked one, for the owner, who knows the PIN.
export async function unlockPage(locked: Blob, pin: string): Promise<Blob> {
  const parts = [...(await locked.text()).matchAll(/ data-box>([^<]*)</g)].map((m) => fromBase64(m[1])), box = await new Blob(parts).arrayBuffer();
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(16, 28) }, await keyOf(pin, box.slice(0, 16)), box.slice(28));
  return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
}

// Runs in the client's browser, on its own: no imports, and no backslashes or template marks inside.
const OPEN = `
  var form = document.querySelector('form'), says = document.querySelector('p'), field = document.querySelector('input'), button = document.querySelector('button');
  form.onsubmit = async function (e) {
    e.preventDefault();
    if (!field.value || button.disabled) return;
    if (!window.DecompressionStream || !crypto.subtle) { says.textContent = 'This browser is too old to open it. Use a recent Chrome, Edge, Firefox or Safari.'; return; }
    button.disabled = true; says.textContent = 'Opening…';
    var parts = [].map.call(document.querySelectorAll('[data-box]'), function (x) { var s = atob(x.textContent), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; });
    var box = await new Blob(parts).arrayBuffer(), html;
    try {
      var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(field.value.trim()), 'PBKDF2', false, ['deriveKey']);
      var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: box.slice(0, 16), iterations: ${TURNS} }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(16, 28) }, key, box.slice(28));
      html = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    } catch (err) { says.textContent = 'That PIN is not right. Try again.'; button.disabled = false; field.select(); return; }
    document.open(); document.write(html); document.close();
  };`;

export async function lockPage(html: Blob, pin: string): Promise<Blob> {
  const box = await encrypt(html, pin), slices: string[] = [];
  for (let at = 0; at < box.size; at += SLICE) slices.push('<script type="application/octet-stream" data-box>', await base64(box.slice(at, at + SLICE)), '</script>\n');
  return new Blob([`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Share preview</title>
<style>
  body { margin: 0; height: 100vh; display: grid; place-items: center; background: #161616; color: #e4e4e4; font: 15px/1.5 system-ui, sans-serif; }
  form { width: min(320px, 86vw); text-align: center; } h1 { font-size: 22px; margin: 0; } p { color: #a0a0a0; margin: 8px 0 22px; min-height: 1.5em; }
  input, button { box-sizing: border-box; width: 100%; padding: 13px; border-radius: 9px; font: inherit; } button { margin-top: 12px; border: 0; background: #ececec; color: #141414; font-weight: 600; cursor: pointer; } button:disabled { opacity: .5; }
  input { border: 1px solid #4a4a4a; background: #1d1d1d; color: inherit; font-size: 22px; letter-spacing: .3em; text-align: center; }
</style></head><body>
<form><h1>This preview is locked</h1><p role="status">Enter the PIN you were given.</p><input type="password" aria-label="PIN" autocomplete="off" autofocus><button>Open</button></form>
`, ...slices, `<script>${OPEN}
</script></body></html>`], { type: 'text/html' });
}
