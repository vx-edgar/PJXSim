// Measure and Tape by finger or Pencil (scene/interact.ts): a magnifier over the finger, round grips on the ends of a line,
// and a number pad for a guide's exact length, so the iPad's keyboard stays away.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app } from './app-parts';
import { angleLive, grips, loupe, measureLevel, measureLive, measureSnapKind, measureStart, typeBox } from '../scene/interact';
import { SNAP_NAME } from './Overlays';
import { fmtLen, lenDigits, lenFactor, lenLabel, parseLen } from '../core/length';
import { toast } from '../actions';
import { IconClose } from './icons';

const SIZE = 184, ZOOM = 2.4, CLEAR = 150; // px on the page; CLEAR: from the finger to the middle of the glass

function Loupe() {
  const l = loupe.value, ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!l || !c || !g) return;
    const k = Math.min(2, devicePixelRatio || 1), r = app.vp.renderer.domElement.getBoundingClientRect(), per = l.picture.width / r.width, w = SIZE / ZOOM;
    if (c.width !== SIZE * k) c.width = c.height = SIZE * k;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(l.picture, (l.at[0] - r.left - w / 2) * per, (l.at[1] - r.top - w / 2) * per, w * per, w * per, 0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, 0, 0);
    const on = ([x, y]: [number, number]) => [(x - l.at[0]) * ZOOM + SIZE / 2, (y - l.at[1]) * ZOOM + SIZE / 2] as const, m = SIZE / 2;
    if (l.from && l.to) for (const [width, colour] of [[6, 'rgba(0, 0, 0, .55)'], [2.5, '#fff']] as const) { g.lineWidth = width; g.strokeStyle = colour; g.beginPath(); g.moveTo(...on(l.from)); g.lineTo(...on(l.to)); g.stroke(); }
    for (const [width, colour] of [[4, 'rgba(0, 0, 0, .6)'], [1.5, measureSnapKind.value === 'surface' || measureSnapKind.value === 'free' || !measureSnapKind.value ? '#fff' : '#39ff14']] as const) { // green once it has caught a point, as the crosshair
      g.lineWidth = width; g.strokeStyle = colour; g.beginPath();
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(m + 11 * x, m + 11 * y); g.lineTo(m + 36 * x, m + 36 * y); }
      g.rect(m - 7, m - 7, 14, 14); g.stroke();
    }
  });
  if (!l) return null;
  const half = SIZE / 2, over = l.finger[1] - CLEAR - half - 40 > 0; // no room above: beside the finger
  const x = over ? l.finger[0] : l.finger[0] + (l.finger[0] > innerWidth / 2 ? -CLEAR - 20 : CLEAR + 20), y = over ? l.finger[1] - CLEAR : Math.max(half + 44, l.finger[1]);
  return <>{l.from && l.to && <svg class="line-so-far" aria-hidden="true">{['back', 'front'].map((c) => <line key={c} class={c} x1={l.from![0]} y1={l.from![1]} x2={l.to![0]} y2={l.to![1]} />)}</svg>}
    <div class="loupe" aria-hidden="true" style={{ left: `${Math.min(innerWidth - half - 8, Math.max(half + 8, x))}px`, top: `${y}px` }}>
    <canvas ref={ref} />
    <span>{SNAP_NAME[measureLevel.value ?? measureSnapKind.value ?? 'surface']}{angleLive.value != null ? <b>{angleLive.value.toFixed(1)}°</b> : measureLive.value != null && <b>{fmtLen(measureLive.value)}</b>}</span></div></>;
}

function Grips() {
  const g = grips.value; if (!g) return null;
  const dot = (at: [number, number] | null | undefined, cls: string) => at && <i class={cls} style={{ left: `${at[0]}px`, top: `${at[1]}px` }} />;
  return <div class="line-grips" aria-hidden="true">{dot(g.a, 'grip-end')}{dot(g.b, 'grip-end')}{dot(g.start, 'first-point')}</div>;
}

function NumberPad() {
  const b = typeBox.value, [text, setText] = useState(''), of = useRef(b);
  if (of.current !== b) { of.current = b; if (text) setText(''); } // another guide
  const angle = b?.kind === 'angle';
  if ((b?.kind !== 'tape' && !angle) || measureStart.value || loupe.value) return null;
  const close = () => { typeBox.value = null; };
  const set = () => { const v = angle ? parseFloat(text) : parseLen(text); if (!v) return toast(angle ? 'Type the degrees first.' : 'Type a length first.'); b.apply(v); };
  const key = (k: string) => setText((t) => (k === '.' ? (t.includes('.') ? t : `${t || 0}.`) : t.length < 9 ? t + k : t));
  const r = app.vp.pad.getBoundingClientRect(), left = b.x > r.left + r.width / 2; // on the other side of the line
  return <div class={`number-pad${left ? ' left' : ''}`} role="group" aria-label={angle ? 'Degrees of the angle' : 'Length of the guide'}>
    <div class="shown"><output aria-label={angle ? 'Degrees' : 'Length'} class={text ? '' : 'was'}>{text || (angle ? (b.hint ?? 0).toFixed(1) : ((b.hint ?? 0) * lenFactor()).toFixed(lenDigits()))}</output><span>{angle ? '°' : lenLabel()}</span>
      <button data-help="pad.close" aria-label="Close the number pad" onClick={close}><IconClose size={14} /></button></div>
    {[1, 2, 3, 4, 5, 6, 7, 8, 9, '.', 0].map((k) => <button key={k} data-help="pad.key" aria-label={k === '.' ? 'Decimal point' : `${k}`} onClick={() => key(`${k}`)}>{k}</button>)}
    <button data-help="pad.back" aria-label="Delete the last digit" onClick={() => setText((t) => t.slice(0, -1))}>⌫</button>
    <button class="set" data-help="pad.set" disabled={!text} onClick={set}>{angle ? 'Set angle' : 'Set length'}</button></div>;
}

export const MeasureTouch = () => <><Grips /><NumberPad /><Loupe /></>;
