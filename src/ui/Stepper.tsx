// Number fields (Edgar): the one you click or tap gets ▲ ▼ beside it to press, hold or drag, and dragging in the field itself changes it too.
// On a tablet the field also grows. One set of listeners for the page, so every number field has it.
import { signal } from '@preact/signals';
import { app } from './app-parts';
import { IconReset } from './icons';
import { rem, uiScale } from '../core/view-prefs';
import { useLayoutEffect, useRef } from 'preact/hooks';

const input = signal<HTMLInputElement | null>(null);
const STEPS = [1, 0.1, 10]; // the same as plain, Ctrl and Shift on the keyboard (increment() in fields.tsx)
const step = signal(1); // tablets only: no Shift or Ctrl there
const WIDTH = 100; // room for -12.35 at the big size, without hiding the number next to it
// :enabled is false too where a whole panel is off (a locked item)
const NUMBER = 'input.field:is([type=number], [data-number]):enabled', tablet = () => document.documentElement.classList.contains('touch');
let macMenu = false;
const inOneStep = (fn: () => void) => (app ? app.store.withMerge('number', fn) : fn()); // no store in the desktop's Dashboard window
type Keys = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };

addEventListener('focusin', (e) => { const t = e.target as Element; if (t.matches?.(NUMBER) && t !== input.value) grow(t as HTMLInputElement); });
addEventListener('focusout', () => shrink());
document.addEventListener('pointerdown', (e) => { macMenu = false;
  if (input.value && e.target !== input.value && document.activeElement !== input.value && !(e.target as Element).closest?.('.stepper')) shrink(); // tapped elsewhere
  const at = e.target as HTMLElement, name = at.closest?.('.scrub'), t = (name ? name.closest('label')?.control : at) as HTMLInputElement | null;
  if (t?.matches?.(NUMBER)) { if (name) e.preventDefault(); press(t, 0, e, at); } });
addEventListener('dragstart', (e) => { if ((e.target as Element).matches?.(NUMBER)) e.preventDefault(); }); // selected digits would be dragged as text
// Right-click (on the field or its label) brings the default back (Edgar): data-reset, in the unit on show. On a tablet a button between the arrows does it: there a long press starts a drag.
function toDefault(el: HTMLInputElement) {
  app?.store.endMerge(); el.value = el.dataset.reset!;
  inOneStep(() => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  requestAnimationFrame(() => app?.store.endMerge());
}
document.addEventListener('contextmenu', (e) => {
  const at = e.target as Element, t = (at.matches?.(NUMBER) ? at : at.closest?.('label')?.control) as HTMLInputElement | null | undefined;
  if (!t?.matches(NUMBER) || t.dataset.reset == null || (e as PointerEvent).pointerType === 'touch') return;
  e.preventDefault(); toDefault(t);
});
addEventListener('contextmenu', (e) => { if (macMenu) { e.preventDefault(); e.stopPropagation(); } }, true); // Ctrl + click on a Mac asks for the menu: here Ctrl is fine steps

// By finger or Pencil the first tap only makes the field big, with its arrows; the second one types, so the keyboard opens (Edgar).
// Its first move decides: a quick swipe up or down scrolls the panel, anything else (sideways, after a short hold, on the big field, the Pencil) changes the value and the panel stays still (Edgar).
let tap: { el: HTMLInputElement; x: number; y: number; at: number; moved: boolean; slides?: boolean; free?: () => void } | null = null;
const panelOf = (el: Element) => { let box = el.parentElement; while (box && !/auto|scroll|hidden/.test(getComputedStyle(box).overflowY)) box = box.parentElement; return box; };
function lockScroll(el: Element) { // also stops a scroll that Safari has already begun, which preventDefault can't
  const box = panelOf(el); if (!box) return;
  const was = box.style.overflowY; box.style.overflowY = 'hidden';
  return () => { box.style.overflowY = was; };
}
document.addEventListener('touchstart', (e) => { tap?.free?.(); const t = e.target as HTMLInputElement, p = e.touches[0]; tap = t.matches?.(NUMBER) && e.touches.length === 1 ? { el: t, x: p.clientX, y: p.clientY, at: e.timeStamp, moved: false } : null; }, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!tap) return;
  const p = e.touches[0], dx = Math.abs(p.clientX - tap.x), dy = Math.abs(p.clientY - tap.y);
  if (Math.hypot(dx, dy) > 5) tap.moved = true;
  if (tap.slides === undefined && dx + dy > 1) {
    tap.slides = dx > dy || e.timeStamp - tap.at > 200 || tap.el === input.value || (p as Touch & { touchType?: string }).touchType === 'stylus';
    if (tap.slides) tap.free = lockScroll(tap.el);
  }
  if (tap.slides && e.cancelable) e.preventDefault();
}, { passive: false });
document.addEventListener('touchcancel', () => { tap?.free?.(); tap = null; });
document.addEventListener('touchend', (e) => {
  const t = tap; tap = null; t?.free?.();
  if (!t || (!t.moved && t.el === input.value)) return; // the second tap: the browser opens the keyboard
  if (e.cancelable) e.preventDefault();
  if (!t.moved) { (document.activeElement as HTMLElement | null)?.blur?.(); grow(t.el); }
}, { passive: false });

// A new value can add or take away lines above its control (a warning, the aim): the panel follows, so the control stays under the finger or the mouse. Chrome does that by itself, Safari doesn't.
function holdStill(el: Element) {
  const box = panelOf(el), middle = () => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; }, y = middle(); let end = Infinity;
  const frame = (now: number) => {
    if (!box || !el.isConnected || now > end) return;
    const off = middle() - y; if (Math.abs(off) >= 1) box.scrollTop += off;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => { end = performance.now() + 200; }; // the last value is still being drawn
}
document.addEventListener('pointerdown', (e) => { const t = e.target as Element, el = t.closest?.('aside :is(input[type=range], .shift-pad)');
  if (!el) return;
  const done = holdStill(el), up = () => { done(); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); });

function shrink() { const el = input.value; if (!el) return; el.classList.remove('big'); el.style.width = el.style.marginLeft = el.style.marginRight = ''; input.value = null; }
function grow(el: HTMLInputElement) {
  shrink(); input.value = el;
  if (!tablet()) return;
  const r = el.getBoundingClientRect(), more = Math.max(0, WIDTH * uiScale.value - r.width);
  let box = el.parentElement;
  while (box && getComputedStyle(box).overflowX === 'visible') box = box.parentElement;
  const edge = (box ?? document.documentElement).getBoundingClientRect().right - 8;
  el.style.width = `${r.width + more}px`; // negative margins, so nothing around it moves
  el.style[r.right + more > edge ? 'marginLeft' : 'marginRight'] = `${-more}px`;
  el.classList.add('big');
}
function nudge(el: HTMLInputElement, dir: number, e: Keys) {
  const own = tablet() && el.dataset.steps != null ? step.value : 1, s = e.shiftKey ? 10 : e.ctrlKey || e.metaKey ? 0.1 : own;
  // The inspector's fields answer the arrow keys themselves; the plain ones step here, by their own step.
  if (!el.dispatchEvent(new KeyboardEvent('keydown', { key: dir > 0 ? 'ArrowUp' : 'ArrowDown', cancelable: true, shiftKey: s === 10, ctrlKey: s === 0.1 }))) return;
  const v = (parseFloat(el.value) || 0) + dir * s * (+el.dataset.steps! || +el.step || 1);
  el.value = String(+Math.min(el.max === '' ? Infinity : +el.max, Math.max(el.min === '' ? -Infinity : +el.min, v)).toFixed(4));
  inOneStep(() => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); // one undo step per drag
}
// What a mouse drag shows at the top of the 3D view (Edgar): the pointer is held there, so it never runs out of screen. Esc, or a browser that can't hold it: the plain drag goes on.
const held = signal<{ name: string; value: string; unit: string; across: boolean } | null>(null);
// Safari and the Mac app give the pointer only to a press, not to a move, until the page has had it once (and again after Esc): there the press asks for it.
let pressed = false, early = 'GestureEvent' in window;
const hold = () => { void (document.body.requestPointerLock?.() as Promise<void> | undefined)?.catch(() => {}); };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) return; early = false; if (!pressed) document.exitPointerLock(); }); // let go before the browser had it
document.addEventListener('pointerlockerror', () => { early = 'GestureEvent' in window; });
function show(el: HTMLInputElement, across: boolean) {
  const words = el.closest('label')?.querySelector('span'), unit = words?.querySelector('i')?.textContent?.trim() ?? '';
  held.value = { name: el.getAttribute('aria-label') ?? words?.firstChild?.textContent?.trim() ?? '', value: el.value, unit, across };
}
export function HeldValue() {
  const h = held.value; if (!h) return null;
  const r = (document.querySelector('.throw-main') ?? document.querySelector('.viewport-wrap'))!.getBoundingClientRect();
  return <div class="held-value" aria-hidden="true" style={{ left: `${r.left + r.width / 2}px`, top: `${r.top + 14}px` }}>
    <svg viewBox="0 0 24 24" width={rem(24)} height={rem(24)} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path transform={h.across ? 'rotate(90 12 12)' : undefined} d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5" /></svg>
    <span>{h.name}</span><b>{h.value}{h.unit && <i> {h.unit}</i>}</b><small>Shift faster · Ctrl slower</small></div>;
}
// Drag = one step per 6 pixels: up or right for more with a mouse, whichever way it starts; up or right by touch, unless the finger is scrolling the panel. On an arrow (dir) a press is one step and holding keeps going.
// b is what was pressed: the field, its name or an arrow.
function press(el: HTMLInputElement, dir: number, e: PointerEvent, b: HTMLElement) {
  if (e.button !== 0) return;
  macMenu = e.ctrlKey; b.setPointerCapture(e.pointerId);
  const mouse = e.pointerType === 'mouse', name = !dir && b !== el;
  pressed = true; if (mouse && !dir && early) hold();
  const waits = !dir && !name && e.pointerType === 'touch'; // until the touch listeners above know that it isn't a scroll
  let used = !dir, t: ReturnType<typeof setTimeout> | undefined, done: (() => void) | undefined;
  let x = e.clientX, y = e.clientY, dx = 0, dy = 0, across: boolean | undefined, run = 0, had = false, lx = 0, ly = 0; // run: steps not made yet; lx, ly: ways reported without a button
  if (dir) t = setTimeout(function again() { used = true; done ??= holdStill(el); el.classList.add('sliding'); nudge(el, dir, e); t = setTimeout(again, 90); }, 450);
  const start = () => {
    used = true; done ??= holdStill(el); clearTimeout(t);
    if (!dir && document.activeElement === el) { el.blur(); if (tablet()) grow(el); } // blur: no text selection, no keyboard
    el.classList.add('sliding');
    if (mouse) { show(el, !!across); if (!document.pointerLockElement) hold(); }
  };
  const move = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId || waits && !tap?.slides) return;
    const locked = !!document.pointerLockElement; had ||= locked;
    if (mouse && !m.buttons) { // Chrome can report moves to 0,0 and back without a button while it takes and holds the pointer: they cancel out
      if (had && !locked) return up(); // after Esc: let go outside the window
      lx += m.movementX; ly += m.movementY; return;
    }
    const mx = locked ? m.movementX + lx : m.clientX - x, my = locked ? m.movementY + ly : m.clientY - y;
    lx = ly = 0; if (!locked) { x = m.clientX; y = m.clientY; }
    if (locked && Math.abs(mx) + Math.abs(my) > 600) return; // Chrome on Windows now and then reports a jump that no hand made
    dx += mx; dy += my;
    let go = mx - my;
    if (mouse) {
      if (across === undefined) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return; across = Math.abs(dx) > Math.abs(dy); go = across ? dx : -dy; }
      else go = across ? mx : -my;
    } else if (name) go = mx; // up and down scrolls the panel there
    // Ctrl is a tenth of a step; where that is finer than the field takes, a step takes ten times the way.
    run += go / (el.dataset.whole != null && !m.shiftKey && (m.ctrlKey || m.metaKey) ? 60 : 6);
    const n = Math.trunc(run + Math.sign(run) * 1e-6); if (!n) return;
    run -= n; if (!el.classList.contains('sliding')) start();
    for (let i = Math.abs(n); i; i--) nudge(el, Math.sign(n), m);
    if (mouse) show(el, !!across);
  };
  const up = (u?: PointerEvent) => {
    if (u && u.pointerId !== e.pointerId) return;
    clearTimeout(t); if (!used) { done ??= holdStill(el); nudge(el, dir, e); }
    done?.(); held.value = null; pressed = false; if (document.pointerLockElement) document.exitPointerLock();
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' })); // ends the undo step
    if (el.classList.contains('sliding')) { el.classList.remove('sliding'); el.dispatchEvent(new Event('change', { bubbles: true })); } // shows the stored value
    requestAnimationFrame(() => app?.store.endMerge());
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); // on the window: holding the pointer ends its capture by b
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
    <svg viewBox="0 0 24 24" width={rem(22)} height={rem(22)} fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d={dir > 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} /></svg></button>;
  const size = +(step.value * (+el.dataset.steps! || 1)).toFixed(4);
  return <div class="stepper" role="group" aria-label="Change the number" ref={ref} onTouchStart={keep} onMouseDown={keep} onContextMenu={keep}>
    {arrow(1, 'Up')}
    {tablet() && el.dataset.steps != null && <button class="by" data-help="stepper.by" aria-label={`Steps of ${size}`} onPointerUp={() => { step.value = STEPS[(STEPS.indexOf(step.value) + 1) % 3]; }}>{size}</button>}
    {tablet() && el.dataset.reset != null && <button data-help="stepper.reset" aria-label="Back to the default" onPointerUp={() => toDefault(el)}><IconReset size={18} /></button>}
    {arrow(-1, 'Down')}
  </div>;
}
