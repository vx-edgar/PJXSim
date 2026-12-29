// A small drop-down: a button that opens a list, closed by outside click or Escape.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconChevron } from './icons';
import { hideTip } from './help';
import { eatClick } from '../scene/interact';

// fixed to the button so a scrolling parent (the tool strip) can't clip the list
function fixedBelow(el: HTMLElement | null, align: 'left' | 'right' | 'up' | 'side') {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  if (el.closest('.upright .actionbar')) return `position: fixed; top: ${r.top}px; left: ${r.right + 6}px`; // tools down the edge: the list opens beside them
  if (align === 'side') return `position: fixed; top: ${r.top}px; right: ${window.innerWidth - r.left + 8}px`;
  if (align === 'up') return `position: fixed; top: auto; bottom: ${window.innerHeight - r.top + 4}px; left: ${r.left}px`;
  return `position: fixed; top: ${r.bottom + 4}px; ${align === 'left' ? `left: ${r.left}px` : `right: ${window.innerWidth - r.right}px`}`;
}
// Closes on a press outside or Escape, and keeps the list inside the window.
function useList(open: boolean, setOpen: (on: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { // not useEffect: that waits for a paint, and an Escape before it would be missed
    if (!open) return;
    const off = (e: Event) => { const at = e.target as Element; if (!ref.current?.contains(at) && !at.closest?.('.stepper')) setOpen(false); }; // the stepper belongs to a field in the list
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', esc); };
  }, [open]);
  useLayoutEffect(() => {
    const list = ref.current?.querySelector<HTMLElement>('.menu-list'), r = list?.getBoundingClientRect();
    if (list && r && r.bottom > window.innerHeight - 8) list.style.top = `${Math.max(8, window.innerHeight - 8 - r.height)}px`;
    if (list && r && r.right > window.innerWidth - 8) { list.style.right = 'auto'; list.style.left = `${Math.max(8, window.innerWidth - 8 - r.width)}px`; }
  }, [open]);
  return ref;
}
export function Menu({ label, children, title, help, name, align = 'left', cls = '', on }: { label: ComponentChildren; children: (close: () => void) => ComponentChildren; title?: string; help?: string; name?: string; align?: 'left' | 'right' | 'up' | 'side'; cls?: string; on?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useList(open, setOpen);
  return (
    <div class="menu" ref={ref}>
      <button class={`btn${on ? ' on' : ''}`} title={title} data-help={help} aria-label={name} aria-expanded={open} onClick={() => setOpen(!open)}>{label}<IconChevron size={12} /></button>
      {open && <div class={`menu-list ${align} ${cls}`} role="menu" style={fixedBelow(ref.current, align)}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
// A button that does its own job on a click, and opens a list of related ones when the mouse rests on it, on a press and hold by touch, a right-click or the down arrow.
export function HoldMenu({ label, icon, title, onClick, children }: { label: string; icon: ComponentChildren; title: string; onClick: () => void; children: (close: () => void) => ComponentChildren }) {
  const [open, set] = useState(false), timer = useRef(0);
  const setOpen = (on: boolean) => { clearTimeout(timer.current); if (on) hideTip(); set(on); };
  const soon = (on: boolean, ms: number) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(on), ms); };
  const ref = useList(open, setOpen);
  useEffect(() => () => clearTimeout(timer.current), []);
  const items = () => [...ref.current!.querySelectorAll<HTMLElement>('.menu-item')];
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); ref.current!.querySelector('button')!.focus(); return; }
    if (e.key !== 'ArrowDown' && !(open && e.key === 'ArrowUp')) return;
    e.preventDefault(); e.stopPropagation(); // not a nudge of the selection
    if (!open) { setOpen(true); requestAnimationFrame(() => items()[0]?.focus()); return; }
    const all = items(), i = all.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    all[(i + all.length) % all.length].focus();
  };
  return (
    <div class="menu hold-menu" ref={ref} onKeyDown={keys}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !e.buttons) soon(true, 700); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') soon(false, 300); }}>
      <button class="act" title={title} aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') { clearTimeout(timer.current); timer.current = window.setTimeout(() => { eatClick(); setOpen(true); }, 400); } }}
        onPointerUp={(e) => { if (e.pointerType !== 'mouse') clearTimeout(timer.current); }} onPointerCancel={() => clearTimeout(timer.current)}
        onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}
        onClick={() => { setOpen(false); onClick(); }}>{icon}<span>{label}</span></button>
      {open && <div class="menu-list left" role="menu" aria-label={label} style={fixedBelow(ref.current, 'left')}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
export const MenuItem = ({ onClick, children, disabled, hint, help }: { onClick: () => void; children: ComponentChildren; disabled?: boolean; hint?: string; help?: string }) => (
  <button class="menu-item" role="menuitem" data-help={help} disabled={disabled} onClick={onClick}>{children}{hint && <kbd>{hint}</kbd>}</button>
);
