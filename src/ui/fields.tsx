// Small form controls shared by the inspector.
import { lenFactor, lenDigits, lenLabel } from '../core/length';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useRef, useLayoutEffect } from 'preact/hooks';
import { app } from './app-parts';
import { IconChevron, IconGrip, IconReset } from './icons';
import { SectionIcon } from './section-icons';
import { dragProps, isOpen, orderOf, setOpen, type Kind } from './sections';

// Applies live as you type, spin or drag the label sideways; one undo step per edit (merged until blur / Enter / release).
// While focused the field keeps what you typed, so "1.0" isn't rewritten to "1" mid-typing.
// Every value field steps by 1; Shift steps by 10, Ctrl or Cmd by 0.1 (arrow keys and label dragging).
export const increment = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => (e.shiftKey ? 10 : e.ctrlKey || e.metaKey ? 0.1 : 1);

// The wheel over a number field changes its value and never scrolls the panel (Edgar). A wheel that starts outside a field
// scrolls the panel and keeps scrolling it, even as fields pass under the mouse, until the wheel rests for 300 ms.
let panelScrollUntil = 0;
addEventListener('wheel', (e) => {
  if (!(e.target as Element).closest?.('input.field[type=number]') || performance.now() < panelScrollUntil) panelScrollUntil = performance.now() + 300;
}, { capture: true, passive: true });

// A length field (unit 'm') shows and takes the unit chosen in Defaults; the value stays metres.
export function Num(props: Parameters<typeof NumRaw>[0]) {
  if (props.unit !== 'm') return <NumRaw {...props} />;
  const f = lenFactor(), sc = (v?: number) => (v == null ? v : v * f);
  return <NumRaw {...props} unit={lenLabel()} value={props.value * f} min={sc(props.min)} max={sc(props.max)} reset={sc(props.reset)}
    digits={Math.max(lenDigits(), (props.digits ?? 2) - Math.round(Math.log10(f)))} onCommit={(v) => props.onCommit(v / f)} />;
}
function NumRaw({ label, value, mixed, onCommit, step = 0.01, min, max, digits = 2, unit, disabled, reset }: {
  label: string; value: number; onCommit: (v: number) => void; step?: number; min?: number; max?: number; digits?: number; unit?: string; disabled?: boolean;
  reset?: number; // right-click sets this value
  mixed?: boolean; // several items with different values: the field is empty until a number is typed for all of them
}) {
  const shown = mixed ? '' : Number.isFinite(value) ? +value.toFixed(digits) : 0;
  const ref = useRef<HTMLInputElement>(null);
  const key = useRef(`num:${Math.random()}`).current;
  const latest = useRef<number | string>(shown);
  const wheel = useRef(0), wheelRest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  latest.current = shown;
  useLayoutEffect(() => { const el = ref.current; if (el && document.activeElement !== el && !wheelRest.current && !el.classList.contains('sliding')) el.value = String(shown); }); // not mid-wheel or mid-drag (Stepper.tsx): the field leads
  const clampV = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  // At most one edit per frame however fast the wheel, keys or typing go: each edit redraws the scene and shadows, which on a
  // big model can take longer than a wheel tick. The first edit applies at once; ticks within that frame fold into one more.
  const pending = useRef<{ busy: boolean; v: number | null }>({ busy: false, v: null });
  const apply = (v: number) => app.store.withMerge(key, () => onCommit(v));
  const live = (v: number) => {
    if (!Number.isFinite(v)) return;
    const q = pending.current;
    if (q.busy) { q.v = clampV(v); return; }
    apply(clampV(v)); q.busy = true;
    requestAnimationFrame(() => { q.busy = false; if (q.v !== null) { const x = q.v; q.v = null; live(x); } });
  };
  // After the edit settles, show the stored value (it may have been clamped, e.g. to the lens range).
  const done = () => requestAnimationFrame(() => { app.store.endMerge(); const el = ref.current; if (el && document.activeElement !== el) el.value = String(latest.current); }); // after the pending edit
  const stepBy = (el: HTMLInputElement, dir: number, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    const cur = parseFloat(el.value);
    if (mixed && !Number.isFinite(cur)) return; // nothing to step from
    const v = clampV(+((Number.isFinite(cur) ? cur : value) + dir * increment(e)).toFixed(Math.max(digits, 3)));
    el.value = String(+v.toFixed(digits));
    live(v);
  };
  // Drag the label left / right to scrub the value: one increment per 6 pixels (see increment()).
  const scrub = (e: PointerEvent) => {
    if (disabled || mixed || e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX, v0 = value, el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => live(+(v0 + Math.round((m.clientX - x0) / 6) * increment(m)).toFixed(Math.max(digits, 3)));
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); done(); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  return (
    <label class="f">
      <span class="scrub" onPointerDown={scrub}>{label}{unit && <i> {unit}</i>}</span>
      <input ref={ref} class="field" data-steps type="number" step="any" min={min} max={max} defaultValue={String(shown)} placeholder={mixed ? 'Mixed' : undefined} disabled={disabled}
        onContextMenu={reset == null || disabled ? undefined : (e) => { e.preventDefault(); apply(clampV(reset)); done(); }}
        onInput={(e) => live(parseFloat(e.currentTarget.value))}
        onChange={done} onBlur={done}
        // The wheel steps the field under the mouse like the arrow keys, and only the field (see panelScrollUntil above).
        onWheel={(e) => {
          if (disabled || performance.now() < panelScrollUntil) return;
          e.preventDefault();
          if (!e.deltaY) return;
          wheel.current += e.deltaMode ? Math.sign(e.deltaY) * 50 : e.deltaY; // trackpads and Mac mice send many small deltas: one step per 50 px
          clearTimeout(wheelRest.current); wheelRest.current = setTimeout(() => { wheelRest.current = undefined; done(); }, 400); // one undo step per wheel gesture
          if (Math.abs(wheel.current) < 50) return;
          stepBy(e.currentTarget, wheel.current < 0 ? 1 : -1, e); wheel.current = 0;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { done(); e.currentTarget.blur(); return; }
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault(); stepBy(e.currentTarget, e.key === 'ArrowUp' ? 1 : -1, e);
        }} onKeyUp={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') requestAnimationFrame(() => app.store.endMerge()); }} />
    </label>
  );
}

export function Slider({ label, value, min, max, step, onInput, onDone, format, reset }: {
  label: string; value: number; min: number; max: number; step: number; onInput: (v: number) => void; onDone?: () => void; format: (v: number) => string;
  reset?: number; // the reset button and a right-click set this value
}) {
  const fixed = min === max;
  return (
    <label class="f slider" onContextMenu={reset == null || fixed ? undefined : (e) => { e.preventDefault(); onInput(reset); onDone?.(); }}>
      <span>{label}<output>{format(value)}</output>
        {reset != null && !fixed && <button type="button" class="slider-reset" data-help="slider.reset" aria-label={`Reset ${label.toLowerCase()}`} disabled={value === reset} onClick={(e) => { e.preventDefault(); onInput(reset); onDone?.(); }}><IconReset size={14} /></button>}</span>
      <input type="range" style={{ '--at': `${fixed ? 0 : ((value - min) / (max - min)) * 100}%` }} min={min} max={fixed ? min + 1 : max} step={step} value={value} disabled={fixed} aria-label={label}
        onInput={(e) => onInput(+e.currentTarget.value)} onChange={onDone} />
      <span class="range-ends muted small"><span>{format(min)}</span><span>{fixed ? 'fixed lens' : format(max)}</span></span>
    </label>
  );
}

// A section that folds open / shut by its title. In the inspector (SectionKind set) only one is open at a time, and it can be dragged by its title;
// the order and which sections start shut are in Settings. A fold by hand lasts for the session.
export const SectionKind = createContext<Kind | null>(null);
// A titled part inside a section, such as the anchor point inside Position.
export const Sub = ({ title, children }: { title: string; id?: string; children: ComponentChildren }) =>
  <div class="sub-block" role="group" aria-label={title}><h4>{title}</h4>{children}</div>;
export const Group = ({ title, id = title.replace(/ \(.*\)$/, ''), children }: { title: string; id?: string; children: ComponentChildren }) => {
  const kind = useContext(SectionKind), open = isOpen(kind, id);
  return <details class="group-block" open={open} data-section={kind ? id : undefined} style={kind ? { order: orderOf(kind, id) } : undefined}
    onToggle={(e) => { const now = (e.currentTarget as HTMLDetailsElement).open; if (now !== isOpen(kind, id)) setOpen(kind, id, now); }}>
    <summary {...(kind ? dragProps(kind) : {})}>{kind && <span class="section-icon"><SectionIcon id={id} /></span>}<h4>{title}</h4>{kind && <><span class="grip" data-help="inspector.section"><IconGrip size={12} /></span><span class="section-chev"><IconChevron size={14} /></span></>}</summary>
    <SectionKind.Provider value={null}>{children}</SectionKind.Provider>
  </details>;
};
