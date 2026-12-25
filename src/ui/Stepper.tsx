// Number fields (Edgar): the one you click or tap gets ▲ ▼ beside it to press, hold or drag, and dragging in the field itself changes it too.
// On a tablet the field also grows. One set of listeners for the page, so every number field has it.
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';

const input = signal<HTMLInputElement | null>(null);
const STEPS = [1, 0.1, 10]; // the same as plain, Ctrl and Shift on the keyboard (increment() in fields.tsx)
const step = signal(1); // tablets only: no Shift or Ctrl there
const WIDTH = 100; // room for -12.35 at the big size, without hiding the number next to it
const NUMBER = 'input.field[type=number]', tablet = () => document.documentElement.classList.contains('touch');
let macMenu = false;
type Keys = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };

addEventListener('focusin', (e) => { const t = e.target as Element; if (t.matches?.(NUMBER)) grow(t as HTMLInputElement); });
addEventListener('focusout', () => shrink());
document.addEventListener('pointerdown', (e) => { macMenu = false; const t = e.target as HTMLInputElement; if (t.matches?.(NUMBER) && !t.disabled) press(t, 0, e, t); });
addEventListener('dragstart', (e) => { if ((e.target as Element).matches?.(NUMBER)) e.preventDefault(); }); // selected digits would be dragged as text
addEventListener('contextmenu', (e) => { if (macMenu) { e.preventDefault(); e.stopPropagation(); } }, true); // Ctrl + click on a Mac asks for the menu: here Ctrl is fine steps

function shrink() { const el = input.value; if (!el) return; el.classList.remove('big'); el.style.width = el.style.marginLeft = el.style.marginRight = ''; input.value = null; }
function grow(el: HTMLInputElement) {
  shrink(); input.value = el;
  if (!tablet()) return;
  const r = el.getBoundingClientRect(), more = Math.max(0, WIDTH - r.width);
  let box = el.parentElement;
  while (box && getComputedStyle(box).overflowX === 'visible') box = box.parentElement;
  const edge = (box ?? document.documentElement).getBoundingClientRect().right - 8;
  el.style.width = `${r.width + more}px`; // negative margins, so nothing around it moves
  el.style[r.right + more > edge ? 'marginLeft' : 'marginRight'] = `${-more}px`;
  el.classList.add('big');
}
function nudge(el: HTMLInputElement, dir: number, e: Keys) {
  const s = tablet() ? step.value : 1;
  // The inspector's fields answer the arrow keys themselves; the plain ones step here, by their own step.
  if (!el.dispatchEvent(new KeyboardEvent('keydown', { key: dir > 0 ? 'ArrowUp' : 'ArrowDown', cancelable: true, shiftKey: s === 10 || e.shiftKey, ctrlKey: s === 0.1 || e.ctrlKey || e.metaKey }))) return;
  const v = (parseFloat(el.value) || 0) + dir * (+el.step || 1);
  el.value = String(+Math.min(el.max === '' ? Infinity : +el.max, Math.max(el.min === '' ? -Infinity : +el.min, v)).toFixed(4));
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}
// Drag = one step per 6 pixels, up or right for more. On an arrow (dir) a press is one step and holding keeps going.
function press(el: HTMLInputElement, dir: number, e: PointerEvent, b: HTMLElement) {
  if (e.button !== 0) return;
  macMenu = e.ctrlKey; b.setPointerCapture(e.pointerId);
  let used = !dir, at = 0, t: ReturnType<typeof setTimeout> | undefined;
  if (dir) t = setTimeout(function again() { used = true; nudge(el, dir, e); t = setTimeout(again, 90); }, 450);
  const move = (m: PointerEvent) => {
    const to = Math.trunc((m.clientX - e.clientX - m.clientY + e.clientY) / 6);
    if (to === at) return;
    used = true; clearTimeout(t);
    if (!dir && !el.classList.contains('sliding')) { el.blur(); el.classList.add('sliding'); } // blur: no text selection, no keyboard
    for (const d = Math.sign(to - at); at !== to; at += d) nudge(el, d, m);
  };
  const up = () => {
    clearTimeout(t); if (!used) nudge(el, dir, e);
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' })); // ends the undo step
    if (el.classList.contains('sliding')) { el.classList.remove('sliding'); el.dispatchEvent(new Event('change', { bubbles: true })); } // shows the stored value
    b.removeEventListener('pointermove', move); b.removeEventListener('lostpointercapture', up);
  };
  b.addEventListener('pointermove', move); b.addEventListener('lostpointercapture', up);
}

// The first place that covers no other control (the few over the 3D view don't count): right of the field, left of it, just outside its panel, under it.
function placeFor(el: HTMLElement, w: number, h: number) {
  const r = el.getBoundingClientRect(), side = el.closest('aside')?.getBoundingClientRect(), y = r.top + r.height / 2 - h / 2;
  const spots = [[r.right + 6, y], [r.left - 6 - w, y], ...(side ? [[side.left - 6 - w, y], [side.right + 6, y]] : []), [r.left, r.bottom + 6]].map(([x, top]) => [x, Math.max(4, Math.min(innerHeight - h - 4, top))]);
  const others = [...document.querySelectorAll('input, button, select, textarea')].filter((o) => o !== el && !o.closest('.stepper, .viewport-wrap'));
  const inside = spots.filter(([x]) => x >= 4 && x + w <= innerWidth - 4);
  const clear = (list: Element[]) => { const rects = list.map((o) => o.getBoundingClientRect()).filter((o) => o.width); return inside.find(([x, top]) => !rects.some((o) => o.left < x + w && o.right > x && o.top < top + h && o.bottom > top)); };
  const [x, top] = clear(others) ?? clear(others.filter((o) => o.closest('aside') === el.closest('aside'))) ?? inside[0] ?? spots[0]; // held upright, over the other panel rather than over the next field
  return [x - r.left, top - r.top];
}

export function Stepper() {
  const el = input.value, ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { // follows the field while the panel scrolls or a tablet's keyboard slides in
    if (!el) return;
    const p = ref.current!, h = p.offsetHeight, [dx, dy] = placeFor(el, p.offsetWidth, h);
    let id = 0;
    const place = () => {
      if (!el.isConnected) return shrink();
      const r = el.getBoundingClientRect();
      p.style.left = `${r.left + dx}px`; p.style.top = `${Math.max(4, Math.min(innerHeight - h - 4, r.top + dy))}px`;
      id = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(id);
  }, [el]);
  if (!el) return null;
  const keep = (e: Event) => e.preventDefault(); // the field keeps the focus, so a tablet's keyboard stays as it is
  const arrow = (dir: number, name: string) => <button aria-label={name} data-help={dir > 0 ? 'stepper.up' : 'stepper.down'} onPointerDown={(e) => { e.preventDefault(); press(el, dir, e, e.currentTarget); }}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={dir > 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} /></svg></button>;
  return <div class="stepper" role="group" aria-label="Change the number" ref={ref} onTouchStart={keep} onMouseDown={keep} onContextMenu={keep}>
    {arrow(1, 'Up')}
    {tablet() && el.dataset.steps != null && <button class="by" data-help="stepper.by" aria-label={`Steps of ${step.value}`} onPointerUp={() => { step.value = STEPS[(STEPS.indexOf(step.value) + 1) % 3]; }}>{step.value}</button>}
    {arrow(-1, 'Down')}
  </div>;
}
