// Pick the mirror plane for a symmetry, with a picture of what each choice does.
import { signal } from '@preact/signals';
import { app, overlay } from './app-parts';

// Set to an effector's id to change its plane; null makes a new symmetry of the selection.
export const symmetryTarget = signal<string | null>(null);

// Letters and colours as the person sees them (Z up); `axis` is the data's axis (Y up).
const AXIS_COLOUR = { x: '#e5484d', y: '#46a758', z: '#3e8ef7' };
const CHOICES = [
  { ui: 'x', axis: 'x', title: 'Left ↔ right', text: 'Mirror across the X plane: copies appear on the other side, left to right.' },
  { ui: 'y', axis: 'z', title: 'Front ↔ back', text: 'Mirror across the Y plane: copies appear behind (or in front).' },
  { ui: 'z', axis: 'y', title: 'Up ↕ down', text: 'Mirror across the Z plane: copies appear upside down, below (or above).' },
] as const;

// A box, its mirror image (dashed) and the plane between them, drawn in a simple oblique view.
function Picture({ axis, ui }: { axis: 'x' | 'y' | 'z'; ui: 'x' | 'y' | 'z' }) {
  const c = AXIS_COLOUR[ui];
  const box = (x: number, y: number, ghost = false) => (
    <g transform={`translate(${x} ${y})`} fill={ghost ? 'none' : '#bdbdbd'} stroke={ghost ? '#9a9a9a' : '#e6e6e6'} stroke-dasharray={ghost ? '3 3' : undefined} stroke-width="1.5">
      <path d="M0 10 L10 0 H34 V24 L24 34 H0 Z" fill-opacity={ghost ? 0 : 0.25} /><path d="M0 10 H24 V34 M24 10 L34 0" fill="none" />
    </g>);
  const plane = axis === 'x' ? <path d="M58 10 L74 -6 V74 L58 90 Z" /> : axis === 'y' ? <path d="M14 48 L34 32 H114 L94 48 Z" /> : <path d="M30 72 L50 52 H130 L110 72 Z" transform="rotate(-24 70 52)" />;
  const [a, b] = axis === 'x' ? [[16, 28], [86, 28]] : axis === 'y' ? [[46, 0], [46, 54]] : [[26, 46], [80, 14]];
  return (
    <svg viewBox="0 0 132 96" width="132" height="96" aria-hidden="true">
      {box(b[0], b[1], true)}
      <g fill={c} fill-opacity="0.22" stroke={c} stroke-width="1.5">{plane}</g>
      {box(a[0], a[1])}
      <text x="124" y="92" text-anchor="end" fill={c} font-size="14" font-weight="700">{ui.toUpperCase()}</text>
    </svg>
  );
}

export function SymmetryPicker() {
  const close = () => { overlay.value = null; symmetryTarget.value = null; };
  const target = symmetryTarget.value, e = target ? app.store.project.value.effectors.find((x) => x.id === target) : null;
  const pick = (axis: 'x' | 'y' | 'z') => {
    if (e) app.store.commit('Mirror plane', (d) => { const x = d.effectors.find((y) => y.id === e.id); if (x) x.axis = axis; });
    else app.actions.addEffector('mirror', axis);
    close();
  };
  return (
    <div class="overlay" role="dialog" aria-label="Symmetry plane" onClick={(ev) => ev.target === ev.currentTarget && close()} onKeyDown={(ev) => ev.key === 'Escape' && close()}>
      <div class="dialog sym">
        <h2>{e ? 'Change the mirror plane' : 'Mirror the selection'}</h2>
        <p class="muted">The plane goes through the symmetry's centre (0, 0, 0 to start). Move it later with P.</p>
        <div class="sym-choices">
          {CHOICES.map((ch) => (
            <button key={ch.axis} data-help="symmetry.axis" class={`sym-card ${e?.axis === ch.axis ? 'on' : ''}`} onClick={() => pick(ch.axis)} autoFocus={ch.axis === (e?.axis ?? 'x')}>
              <Picture axis={ch.axis} ui={ch.ui} />
              <strong>{ch.title}</strong>
              <span class="muted small">{ch.text}</span>
            </button>))}
        </div>
        <div class="actions"><button class="btn" onClick={close}>Cancel</button></div>
      </div>
    </div>
  );
}
