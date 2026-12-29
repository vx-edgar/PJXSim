// Inspector sections: their built-in order per kind of item, the order set by dragging, and which start shut.
import { signal } from '@preact/signals';
import { defaults } from '../store/defaults';

// Every section title in its built-in order. Image centre, anchor point, stack and a projector's placement are parts of a section (Sub), not sections. A new inspector section needs a line here to be draggable.
export const SECTIONS = {
  projector: ['Projector', 'Lens', 'Position', 'Aim / Rotation', 'Test pattern', 'Light', 'Fold mirror', 'Selection', 'Duplicate'],
  surface: ['Person', 'Surface', 'Floor plan', 'Structure', 'Geometry', 'Content', 'Position', 'Rotation', 'Placement', 'Selection', 'Duplicate'],
  group: ['Group', 'Surface', 'Content', 'Position', 'Rotation', 'Placement', 'Component', 'Duplicate'],
  component: ['Component', 'Position', 'Rotation', 'Scale this copy', 'Placement', 'Duplicate'],
  effector: ['Effector', 'Position', 'Rotation', 'Placement', 'Repeat this effector', 'Duplicate'],
  seat: ['Selection', 'Seat', 'Position', 'Placement', 'Duplicate'],
  camera: ['Selection', 'Camera', 'Position', 'Rotation', 'Projector images it sees', 'Placement', 'Duplicate'],
  measurement: ['Measurement', 'Start', 'End', 'Placement', 'Duplicate'],
  multi: ['Selection', 'Test pattern', 'Projector', 'Lens', 'Light', 'Position', 'Aim / Rotation', 'Fold mirror', 'Surface', 'Placement', 'Duplicate'],
} satisfies Record<string, string[]>;
export type Kind = keyof typeof SECTIONS;
// Saved layouts know a section by its first title, so a renamed one keeps that as its id.
export const sectionName = (id: string) => (id === 'Test pattern' ? 'Image' : id);
// The sections open at the start, until Settings says otherwise (a person has no Surface section, everything else in that list has no Person).
const START: Record<Kind, string[]> = { projector: ['Lens'], surface: ['Person', 'Surface'], group: ['Group'], component: ['Component'], effector: ['Effector'], seat: ['Seat'], camera: ['Camera'], measurement: ['Measurement'], multi: ['Selection'] };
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

// Open or shut: what was opened by hand this session, else how the sections start. In the inspector, opening one shuts the others.
const byHand = signal<Partial<Record<Kind, string[]>>>({}); // the open sections of a kind
const folded = signal<string[]>([]); // sections outside the inspector (no kind) fold on their own
export const startsOpen = (kind: Kind, id: string) => { const shut = defaults.value.sections[kind]?.shut; return shut ? !shut.includes(id) : START[kind].includes(id); };
export const isOpen = (kind: Kind | null, id: string) => (kind ? byHand.value[kind]?.includes(id) ?? startsOpen(kind, id) : !folded.value.includes(id));
export const setAllOpen = (kind: Kind, ids: string[]) => { byHand.value = { ...byHand.value, [kind]: ids }; };
export const setOpen = (kind: Kind | null, id: string, open: boolean) => {
  if (kind) setAllOpen(kind, open ? [id] : (byHand.value[kind] ?? SECTIONS[kind].filter((s) => startsOpen(kind, s))).filter((s) => s !== id));
  else folded.value = [...folded.value.filter((s) => s !== id), ...(open ? [] : [id])];
};
export function setStartsOpen(kind: Kind, id: string, open: boolean) {
  save(kind, { shut: SECTIONS[kind].filter((s) => (s === id ? !open : !startsOpen(kind, s))) });
  const { [kind]: _, ...rest } = byHand.value; byHand.value = rest;
}

// Handlers for a section's title (inspector) or a row (Settings, the report's pages): drag to move it among its [data-section] siblings, or Alt + ↑ / ↓. `put` puts it before or after the target.
const itemsOf = (el: Element) => [...el.parentElement!.children].filter((x): x is HTMLElement => x instanceof HTMLElement && !!x.dataset.section)
  .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
const scrollerOf = (el: Element | null): Element | null => !el || (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) ? el : scrollerOf(el.parentElement);
// across: the items stand side by side (the page strip), so ← / → too. 'grid': side by side in rows that go on below (the report's views).
export const dragProps = (kind: Kind) => sortProps((id, target, after) => save(kind, { order: moveBeside(sectionOrder(kind), id, target, after) }));
export const sortProps = (put: (id: string, target: string, after: boolean) => void, across: boolean | 'grid' = false) => ({
  onPointerDown: (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('input')) return;
    const el = (e.currentTarget as Element).closest<HTMLElement>('[data-section]')!, items = itemsOf(el), grid = across === 'grid', strip = across === true, scroller = strip ? el.parentElement : scrollerOf(el), at = (m: PointerEvent) => (strip ? m.clientX : m.clientY), y0 = at(e), x0 = e.clientX;
    const span = (x: Element) => { const r = x.getBoundingClientRect(); return strip ? [r.left, r.right] : [r.top, r.bottom]; };
    let y = y0, x = x0, on = false, frame = 0, drop: { el: HTMLElement; after: boolean } | null = null;
    const unmark = () => { for (const x of items) x.classList.remove('drop-before', 'drop-after'); };
    const tick = () => {
      if (scroller) { const [a, b] = span(scroller); scroller[strip ? 'scrollLeft' : 'scrollTop'] += y < a + 40 ? -10 : y > b - 40 ? 10 : 0; }
      const mid = (i: HTMLElement) => { const r = i.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; }, far = (i: HTMLElement) => { const [a, b] = mid(i); return Math.hypot(x - a, y - b); };
      const near = grid && items.reduce((a, b) => (far(b) < far(a) ? b : a)), next = items.find((i) => { const [a, b] = span(i); return y < (a + b) / 2; });
      drop = near ? { el: near, after: x > mid(near)[0] } : next ? { el: next, after: false } : { el: items[items.length - 1], after: true };
      unmark(); drop.el.classList.add(drop.after ? 'drop-after' : 'drop-before');
      frame = requestAnimationFrame(tick);
    };
    const move = (m: PointerEvent) => {
      y = at(m); x = m.clientX;
      if (on || (Math.abs(y - y0) < 5 && !(grid && Math.abs(x - x0) >= 5))) return;
      on = true; el.classList.add('dragged'); document.body.classList.add('section-drag'); tick();
    };
    const end = (keep: boolean) => {
      cancelAnimationFrame(frame); unmark(); el.classList.remove('dragged'); document.body.classList.remove('section-drag');
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
      if (!on) return;
      const noClick = (c: Event) => { c.preventDefault(); c.stopPropagation(); }; // the click that ends a drag must not fold the section
      addEventListener('click', noClick, { capture: true, once: true }); setTimeout(() => removeEventListener('click', noClick, true));
      if (keep && drop) put(el.dataset.section!, drop.el.dataset.section!, drop.after);
    };
    const up = () => end(true), cancel = () => end(false), esc = (k: KeyboardEvent) => { if (k.key === 'Escape' && on) { k.stopPropagation(); end(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc, true);
  },
  onKeyDown: (e: KeyboardEvent) => {
    const back = e.key === 'ArrowUp' || (across && e.key === 'ArrowLeft');
    if (!e.altKey || !(back || e.key === 'ArrowDown' || (across && e.key === 'ArrowRight'))) return;
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget as HTMLElement, el = handle.closest<HTMLElement>('[data-section]')!, items = itemsOf(el), to = items[items.indexOf(el) + (back ? -1 : 1)];
    if (!to) return;
    put(el.dataset.section!, to.dataset.section!, !back);
    requestAnimationFrame(() => { handle.focus(); handle.scrollIntoView({ block: 'nearest' }); });
  },
});
