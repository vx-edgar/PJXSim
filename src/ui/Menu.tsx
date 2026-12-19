// A small drop-down: a button that opens a list, closed by outside click or Escape.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconChevron } from './icons';

// fixed to the button so a scrolling parent (the tool strip) can't clip the list
function fixedBelow(el: HTMLElement | null, align: 'left' | 'right') {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return `position: fixed; top: ${r.bottom + 4}px; ${align === 'left' ? `left: ${r.left}px` : `right: ${window.innerWidth - r.right}px`}`;
}
export function Menu({ label, children, title, help, name, align = 'left' }: { label: ComponentChildren; children: (close: () => void) => ComponentChildren; title?: string; help?: string; name?: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div class="menu" ref={ref}>
      <button class="btn" title={title} data-help={help} aria-label={name} aria-expanded={open} onClick={() => setOpen(!open)}>{label}<IconChevron size={12} /></button>
      {open && <div class={`menu-list ${align}`} role="menu" style={fixedBelow(ref.current, align)}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
export const MenuItem = ({ onClick, children, disabled, hint, help }: { onClick: () => void; children: ComponentChildren; disabled?: boolean; hint?: string; help?: string }) => (
  <button class="menu-item" role="menuitem" data-help={help} disabled={disabled} onClick={onClick}>{children}{hint && <kbd>{hint}</kbd>}</button>
);
