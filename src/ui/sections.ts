// Inspector sections: their built-in order per kind of item, the order set by dragging, and which start shut.
import { signal } from '@preact/signals';
import { defaults } from '../store/defaults';

// Every section title in its built-in order. Image centre, anchor point, stack and a projector's placement are parts of a section (Sub), not sections. A new inspector section needs a line here to be draggable.
export const SECTIONS = {
  projector: ['Projector', 'Lens', 'Position', 'Aim / Rotation', 'Test pattern', 'Light', 'Fold mirror', 'Selection', 'Duplicate'],
  surface: ['Person', 'Surface', 'Floor plan', 'Structure', 'Geometry', 'Content', 'Position', 'Rotation', 'Placement', 'Selection', 'Duplicate'],
  group: ['Group', 'Content', 'Position', 'Rotation', 'Placement', 'Component', 'Duplicate'],
  component: ['Component', 'Position', 'Rotation', 'Scale this copy', 'Placement', 'Duplicate'],
  effector: ['Effector', 'Position', 'Rotation', 'Placement', 'Repeat this effector', 'Duplicate'],
  seat: ['Selection', 'Seat', 'Position', 'Placement', 'Duplicate'],
  camera: ['Selection', 'Camera', 'Position', 'Rotation', 'Projector images it sees', 'Placement', 'Duplicate'],
  measurement: ['Measurement', 'Start', 'End', 'Placement', 'Duplicate'],
  multi: ['Selection', 'Test pattern', 'Projector', 'Lens', 'Light', 'Position', 'Aim / Rotation', 'Fold mirror', 'Placement', 'Duplicate'],
} satisfies Record<string, string[]>;
export type Kind = keyof typeof SECTIONS;
export const KIND_NAMES: Record<Kind, string> = { projector: 'Projectors', surface: 'Surfaces, models, structures and people', group: 'Groups and anchors', component: 'Components',
  effector: 'Arrays and symmetry', seat: 'Seats', camera: 'Calibration cameras', measurement: 'Measurements', multi: 'Several items selected' };

export const kindOf = (x: object): Kind | null => 'pan' in x ? 'projector' : 'params' in x ? 'surface' : 'componentId' in x || ('type' in x && (x as { component?: unknown }).component) ? 'component'
  : 'type' in x ? 'group' : 'effect' in x ? 'effector' : 'eyeHeight' in x ? 'seat' : 'fovH' in x ? 'camera' : 'a' in x ? 'measurement' : null;

// The saved order, with sections it doesn't know (added in a later version) after their built-in neighbour.
export function mergeOrder(builtIn: string[], saved: string[] = []): string[] {
  const out = [...new Set(saved)].filter((s) => builtIn.includes(s));
  builtIn.forEach((s, i) => { if (!out.includes(s)) out.splice(i ? out.indexOf(builtIn[i - 1]) + 1 : 0, 0, s); });
  return out;
}
export function moveBeside(order: string[], id: string, target: string, after: boolean): string[] {
  if (id === target) return order;
  const out = order.filter((s) => s !== id);
  out.splice(out.indexOf(target) + (after ? 1 : 0), 0, id);
  return out;
}

const save = (kind: Kind, patch: { order?: string[]; shut?: string[] }) => { const d = defaults.value; defaults.value = { ...d, sections: { ...d.sections, [kind]: { ...d.sections[kind], ...patch } } }; };
export const sectionOrder = (kind: Kind) => mergeOrder(SECTIONS[kind], defaults.value.sections[kind]?.order);
export const orderOf = (kind: Kind, id: string) => { const i = sectionOrder(kind).indexOf(id); return i < 0 ? 100 : i; };
export const resetSections = (kind: Kind) => { const { [kind]: _, ...rest } = defaults.value.sections; defaults.value = { ...defaults.value, sections: rest }; byHand.value = {}; };

// Open or shut: what was folded by hand this session, else how the section starts.
const byHand = signal<Record<string, boolean>>({});
export const startsOpen = (kind: Kind, id: string) => !defaults.value.sections[kind]?.shut?.includes(id);
export const isOpen = (kind: Kind | null, id: string) => byHand.value[`${kind}/${id}`] ?? (!kind || startsOpen(kind, id));
export const setOpen = (kind: Kind | null, id: string, open: boolean) => { byHand.value = { ...byHand.value, [`${kind}/${id}`]: open }; };
export function setStartsOpen(kind: Kind, id: string, open: boolean) {
  save(kind, { shut: [...(defaults.value.sections[kind]?.shut ?? []).filter((s) => s !== id), ...(open ? [] : [id])] });
  setOpen(kind, id, open);
}

// Handlers for a section's title (inspector) or row (Settings): drag to move it among its [data-section] siblings, or Alt + ↑ / ↓.
const itemsOf = (el: Element) => [...el.parentElement!.children].filter((x): x is HTMLElement => x instanceof HTMLElement && !!x.dataset.section)
  .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
const scrollerOf = (el: Element | null): Element | null => !el || (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) ? el : scrollerOf(el.parentElement);
export const dragProps = (kind: Kind) => ({
  onPointerDown: (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('input')) return;
    const el = (e.currentTarget as Element).closest<HTMLElement>('[data-section]')!, items = itemsOf(el), scroller = scrollerOf(el), y0 = e.clientY;
    let y = y0, on = false, frame = 0, drop: { el: HTMLElement; after: boolean } | null = null;
    const unmark = () => { for (const x of items) x.classList.remove('drop-before', 'drop-after'); };
    const tick = () => {
      if (scroller) { const r = scroller.getBoundingClientRect(); scroller.scrollTop += y < r.top + 40 ? -10 : y > r.bottom - 40 ? 10 : 0; }
      const next = items.find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
      drop = next ? { el: next, after: false } : { el: items[items.length - 1], after: true };
      unmark(); drop.el.classList.add(drop.after ? 'drop-after' : 'drop-before');
      frame = requestAnimationFrame(tick);
    };
    const move = (m: PointerEvent) => {
      y = m.clientY;
      if (on || Math.abs(y - y0) < 5) return;
      on = true; el.classList.add('dragged'); document.body.classList.add('section-drag'); tick();
    };
    const end = (keep: boolean) => {
      cancelAnimationFrame(frame); unmark(); el.classList.remove('dragged'); document.body.classList.remove('section-drag');
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
      if (!on) return;
      const noClick = (c: Event) => { c.preventDefault(); c.stopPropagation(); }; // the click that ends a drag must not fold the section
      addEventListener('click', noClick, { capture: true, once: true }); setTimeout(() => removeEventListener('click', noClick, true));
      if (keep && drop) save(kind, { order: moveBeside(sectionOrder(kind), el.dataset.section!, drop.el.dataset.section!, drop.after) });
    };
    const up = () => end(true), cancel = () => end(false), esc = (k: KeyboardEvent) => { if (k.key === 'Escape' && on) { k.stopPropagation(); end(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc, true);
  },
  onKeyDown: (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget as HTMLElement, el = handle.closest<HTMLElement>('[data-section]')!, items = itemsOf(el), to = items[items.indexOf(el) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!to) return;
    save(kind, { order: moveBeside(sectionOrder(kind), el.dataset.section!, to.dataset.section!, e.key === 'ArrowDown') });
    requestAnimationFrame(() => { handle.focus(); handle.scrollIntoView({ block: 'nearest' }); });
  },
});
