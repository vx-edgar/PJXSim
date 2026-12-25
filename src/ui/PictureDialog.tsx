// The picture window: crop, turn and tone a floor plan before it goes on its floor. Loaded the first time a picture is chosen.
// The project keeps the picture as it came as well, so every edit can be changed or taken back later.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app } from './app-parts';
import { dropUnused, pickFiles, readImage, toast } from '../actions';
import { Slider, Sub } from './fields';
import { registerHelp } from './help';
import { newId } from '../core/ids';
import { dragCrop, editedSize, isEdited, NO_EDIT, quarterTurn, tone, turnedSize, type PictureEdit } from '../model/picture';
import type { Asset } from '../model/types';

const MAX = 4096; // longest side of an edited picture: what every tablet can still show
const sizeOf = (im: HTMLImageElement): [number, number] => [im.naturalWidth || 1000, im.naturalHeight || 1000]; // an SVG can come without a size

function draw(canvas: HTMLCanvasElement, im: HTMLImageElement, e: PictureEdit, longest: number, crop = e.crop) {
  const [w, h] = sizeOf(im), [W, H] = turnedSize(w, h, e), k = Math.min(1, longest / Math.max(W * crop[2], H * crop[3]));
  canvas.width = Math.max(1, Math.round(W * crop[2] * k)); canvas.height = Math.max(1, Math.round(H * crop[3] * k));
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); // paper, also in the corners a turn leaves empty
  c.scale(k, k); c.translate(W * (0.5 - crop[0]), H * (0.5 - crop[1])); c.rotate((e.turn + e.straighten) * Math.PI / 180);
  c.drawImage(im, -w / 2, -h / 2, w, h);
  const px = c.getImageData(0, 0, canvas.width, canvas.height); tone(px.data, e); c.putImageData(px, 0, 0);
}

interface Pic { asset: Asset; im: HTMLImageElement; fresh: boolean } // fresh: chosen or pasted now, not yet in the project
async function load(asset: Asset, fresh: boolean): Promise<Pic | null> {
  const im = new Image(); im.src = `data:${asset.format};base64,${asset.data}`;
  try { await im.decode(); } catch { toast(`Could not read ${asset.fileName}`); return null; }
  return { asset, im, fresh };
}
const open = async (f: File) => { const a = await readImage(f); return a && load(a, true); };

// Opens the window for a floor: with a picture just pasted, with the one it has, or empty.
export async function planPicture(surfaceId: string, pasted?: File) {
  const p = app.store.project.value, s = p.surfaces.find((x) => x.id === surfaceId)!, had = p.assets[s.planFrom?.asset ?? s.plan ?? ''];
  const first = pasted ? await open(pasted) : had ? await load(had, false) : null; if (pasted && !first) return;
  const was: PictureEdit = s.planFrom?.edit ?? NO_EDIT, host = document.body.appendChild(document.createElement('div'));
  const close = () => { render(null, host); host.remove(); };
  const use = ({ asset, im, fresh }: Pic, edit: PictureEdit) => {
    const edited = isEdited(edit), id = newId('img'); let made: Asset | null = null;
    if (edited) {
      const canvas = document.createElement('canvas'); draw(canvas, im, edit, MAX);
      const format = /png|svg/.test(asset.format) ? 'image/png' : 'image/jpeg'; // line drawings stay sharp
      made = { format, fileName: asset.fileName, data: canvas.toDataURL(format, 0.92).split(',')[1] };
    }
    app.store.commit('Floor plan', (d) => {
      const x = d.surfaces.find((y) => y.id === surfaceId); if (!x) return;
      const original = fresh ? newId('img') : s.planFrom?.asset ?? s.plan!, [w, h] = editedSize(...sizeOf(im), edit);
      if (fresh) { d.assets[original] = asset; delete x.planOff; }
      if (made) { d.assets[id] = made; x.plan = id; x.planFrom = { asset: original, edit }; } else { x.plan = original; delete x.planFrom; }
      dropUnused(d);
      if (x.roomPart) return; // a room's floor keeps the room's size
      if (!fresh) x.params.width *= w / editedSize(...sizeOf(im), was)[0]; // the drawing keeps its scale: half the picture is half as wide
      x.params.depth = x.params.width * h / w;
      delete x.unlinked; if (x.scale) x.scale[2] = x.scale[0];
    });
    close();
  };
  render(<PictureDialog first={first} was={first?.fresh ? NO_EDIT : was} close={close} use={use} />, host);
}

const GRIPS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
function PictureDialog({ first, was, close, use }: { first: Pic | null; was: PictureEdit; close: () => void; use: (pic: Pic, e: PictureEdit) => void }) {
  const [pic, setPic] = useState(first);
  const [e, setE] = useState(was), canvas = useRef<HTMLCanvasElement>(null), set = (x: Partial<PictureEdit>) => setE((y) => ({ ...y, ...x }));
  useEffect(() => { if (pic) draw(canvas.current!, pic.im, e, 1000, [0, 0, 1, 1]); }, [pic, e.turn, e.straighten, e.brightness, e.contrast, e.grey]);
  const take = async (f?: File) => { const x = f && await open(f); if (x) { setPic(x); setE(NO_EDIT); } };
  const paste = async () => {
    try {
      for (const x of await navigator.clipboard.read()) { const type = x.types.find((t) => t.startsWith('image/')); if (type) return void take(new File([await x.getType(type)], 'Pasted picture', { type })); }
      toast('No picture on the clipboard');
    } catch { toast('The clipboard could not be read here: press ⌘V or Ctrl+V instead'); }
  };
  useEffect(() => {
    const on = (ev: ClipboardEvent) => { ev.preventDefault(); const f = [...ev.clipboardData?.files ?? []].find((x) => x.type.startsWith('image/')); if (f) void take(f); else toast('No picture on the clipboard'); };
    window.addEventListener('paste', on); return () => window.removeEventListener('paste', on);
  }, []);
  const drag = (ev: PointerEvent) => {
    if (ev.button) return;
    const box = ev.currentTarget as HTMLElement, grip = (ev.target as HTMLElement).dataset.grip ?? '', r = canvas.current!.getBoundingClientRect(), from = e.crop, { clientX: x, clientY: y } = ev;
    box.setPointerCapture(ev.pointerId);
    box.onpointermove = (m) => set({ crop: dragCrop(from, grip, (m.clientX - x) / r.width, (m.clientY - y) / r.height) });
    box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
  };
  const keys = (ev: KeyboardEvent) => {
    const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[ev.key];
    if (by) { ev.preventDefault(); set({ crop: dragCrop(e.crop, ev.shiftKey ? 'se' : '', by[0], by[1]) }); }
  };
  const [x, y, w, h] = e.crop.map((v) => `${v * 100}%`), signed = (v: number) => `${v > 0 ? '+' : ''}${v}`;
  return <div class="overlay" role="dialog" aria-modal="true" aria-label="Edit picture" onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); }}>
    <div class="dialog wide picture" tabIndex={-1} ref={(d) => { if (d && !d.contains(document.activeElement)) d.focus(); }}>
      <h2>Edit picture</h2>
      <div class="picture-parts">
        <div class="picture-view">{!pic ? <p class="muted">Paste a picture you copied with ⌘V or Ctrl+V, or choose a file.</p> : <div>
          <canvas ref={canvas} role="img" aria-label={pic.asset.fileName} />
          <div class="picture-crop" data-help="picture.crop" role="group" aria-label="Crop" tabIndex={0} style={{ left: x, top: y, width: w, height: h }} onPointerDown={drag} onKeyDown={keys}>
            {GRIPS.map((g) => <i key={g} data-grip={g} />)}</div>
        </div>}</div>
        <div class="picture-tools">
          <div class="actions"><button class="btn" data-help="picture.file" onClick={() => pickFiles('image/*').then(([f]) => take(f))}>Choose a file…</button>
            <button class="btn" data-help="picture.paste" onClick={paste}>Paste picture</button></div>
          {pic && <><p class="muted small">Drag the frame or its corners to crop.</p>
          <div class="actions"><button class="btn" data-help="picture.left" onClick={() => setE(quarterTurn(e, false))}>Rotate left</button>
            <button class="btn" data-help="picture.right" onClick={() => setE(quarterTurn(e, true))}>Rotate right</button></div>
          <Sub title="Adjust"><Slider label="Straighten" value={e.straighten} min={-45} max={45} step={0.5} reset={0} format={(v) => `${signed(v)}°`} onInput={(v) => set({ straighten: v })} />
          <Slider label="Brightness" value={e.brightness - 100} min={-100} max={100} step={1} reset={0} format={signed} onInput={(v) => set({ brightness: v + 100 })} />
          <Slider label="Contrast" value={e.contrast - 100} min={-100} max={200} step={1} reset={0} format={signed} onInput={(v) => set({ contrast: v + 100 })} />
          <label class="check"><input type="checkbox" checked={e.grey} onChange={(ev) => set({ grey: ev.currentTarget.checked })} /> Grayscale</label></Sub></>}
        </div>
      </div>
      <div class="dialog-foot"><button class="btn ghost" data-help="picture.reset" disabled={!isEdited(e)} onClick={() => setE(NO_EDIT)}>Reset all</button><span class="spacer" />
        <button class="btn" onClick={close}>Cancel</button><button class="btn primary" data-help="picture.use" disabled={!pic} onClick={() => pic && use(pic, e)}>Use picture</button></div>
    </div>
  </div>;
}

for (const [id, name, tip, desc] of [
  ['picture.file', 'Choose a file', 'A PNG or JPG from this device', 'Replaces the picture in this window. The floor changes when you press Use picture.'],
  ['picture.paste', 'Paste picture', 'Use the picture you copied', 'Takes the picture on the clipboard, such as a screenshot of a drawing. ⌘V or Ctrl+V does the same.'],
  ['picture.crop', 'Crop', 'Drag to keep only this part', 'Drag a corner or a side to crop, or the middle to move the frame. With the keyboard: the arrow keys move it, Shift + arrows resize it.'],
  ['picture.left', 'Rotate left', 'A quarter turn to the left', undefined], ['picture.right', 'Rotate right', 'A quarter turn to the right', undefined],
  ['Adjust › Brightness', 'Brightness', 'Lighter or darker', undefined], ['Adjust › Contrast', 'Contrast', 'More makes faint lines of a scan stand out', undefined],
  ['Adjust › Straighten', 'Straighten', 'Turn a crooked scan', 'Up to 45 degrees either way. The empty corners become white paper; crop them off.'],
  ['Adjust › Grayscale', 'Grayscale', 'Take the colours out', undefined],
  ['picture.reset', 'Reset all', 'Back to the picture as it came', undefined],
  ['picture.use', 'Use picture', 'Put it on the floor', 'The floor takes the proportions of the picture. The picture as it came stays in the project, so you can change every edit later.'],
] as const) registerHelp(id, { name, tip, desc });
