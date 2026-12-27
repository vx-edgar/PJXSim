// Pick how a new line or circular array spreads: on from the original, or balanced on it (centre spread).
import { rem } from '../core/view-prefs';
import { signal } from '@preact/signals';
import { app, overlay } from './app-parts';
import type { Effector } from '../model/types';

export const spreadEffect = signal<'line' | 'circle'>('line');
export const openSpread = (effect: 'line' | 'circle') => { spreadEffect.value = effect; overlay.value = 'spread'; };

const CHOICES = [
  { spread: 'start', title: 'From the original', text: 'The original stays put; the copies go on from it, one way.' },
  { spread: 'centre', title: 'Centre spread', text: 'Balanced on the original. Odd count: it stays in the middle. Even: it moves half a step to #2 of 4.' },
] as const;

// Dots for 3 and 4 copies: the original red, copies grey, the middle line dashed.
function Picture({ spread, circle }: { spread: 'start' | 'centre'; circle: boolean }) {
  const row = (n: number, y: number) => {
    const slot = spread === 'centre' ? Math.floor((n - 1) / 2) : 0;
    return Array.from({ length: n }, (_, j) => {
      const t = spread === 'centre' ? j - (n - 1) / 2 : j - 1.5; // centre: balanced on the line; start: on from the original
      const [x, yy] = circle ? [66 + 52 * Math.sin(t * 0.55), y + 40 - 40 * Math.cos(t * 0.55)] : [66 + t * 22, y];
      return <circle key={j} cx={x} cy={yy} r="7" style={{ fill: j === slot ? 'var(--brand)' : '#8a8a8a' }} />;
    });
  };
  return (
    <svg viewBox="0 0 132 96" width={rem(132)} height={rem(96)} aria-hidden="true">
      {spread === 'centre' && <path d="M66 4 V92" stroke="#5a5a5a" stroke-dasharray="3 3" />}
      {circle ? <>{row(3, 8)}{row(4, 46)}</> : <>{row(3, 28)}{row(4, 68)}</>}
    </svg>
  );
}

export function SpreadPicker() {
  const close = () => { overlay.value = null; };
  const effect = spreadEffect.value;
  const pick = (spread: Effector['spread']) => { close(); app.actions.addEffector(effect, 'x', spread); };
  return (
    <div class="overlay" role="dialog" aria-label="Array spread" onClick={(ev) => ev.target === ev.currentTarget && close()} onKeyDown={(ev) => ev.key === 'Escape' && close()}>
      <div class="dialog sym">
        <h2>{effect === 'line' ? 'Line array' : 'Circular array'}: how should the copies spread?</h2>
        <p class="muted">The red dot is the original. Change it later under Spread in the inspector.</p>
        <div class="sym-choices two">
          {CHOICES.map((ch, i) => (
            <button key={ch.spread} data-help="spread.choice" class="sym-card" onClick={() => pick(ch.spread)} autoFocus={i === 0}>
              <Picture spread={ch.spread} circle={effect === 'circle'} />
              <strong>{ch.title}</strong>
              <span class="muted small">{ch.text}</span>
            </button>))}
        </div>
        <div class="actions"><button class="btn" onClick={close}>Cancel</button></div>
      </div>
    </div>
  );
}
