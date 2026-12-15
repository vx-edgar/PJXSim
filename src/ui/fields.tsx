// Small form controls shared by the inspector.
import type { ComponentChildren } from 'preact';

// Commits on Enter, blur or the spinner; shows the stored value otherwise.
export function Num({ label, value, onCommit, step = 0.01, min, max, digits = 2, unit, disabled }: {
  label: string; value: number; onCommit: (v: number) => void; step?: number; min?: number; max?: number; digits?: number; unit?: string; disabled?: boolean;
}) {
  const shown = Number.isFinite(value) ? +value.toFixed(digits) : 0;
  return (
    <label class="f">
      <span>{label}{unit && <i> {unit}</i>}</span>
      <input class="field" type="number" step={step} min={min} max={max} value={shown} disabled={disabled}
        onChange={(e) => { const v = parseFloat(e.currentTarget.value); if (Number.isFinite(v)) onCommit(v); else e.currentTarget.value = String(shown); }} />
    </label>
  );
}

export function Slider({ label, value, min, max, step, onInput, onDone, format }: {
  label: string; value: number; min: number; max: number; step: number; onInput: (v: number) => void; onDone?: () => void; format: (v: number) => string;
}) {
  const fixed = min === max;
  return (
    <label class="f slider">
      <span>{label}<output>{format(value)}</output></span>
      <input type="range" min={min} max={fixed ? min + 1 : max} step={step} value={value} disabled={fixed} aria-label={label}
        onInput={(e) => onInput(+e.currentTarget.value)} onChange={onDone} />
      <span class="range-ends muted small"><span>{format(min)}</span><span>{fixed ? 'fixed lens' : format(max)}</span></span>
    </label>
  );
}

export const Group = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <div class="group-block"><h4>{title}</h4>{children}</div>
);
