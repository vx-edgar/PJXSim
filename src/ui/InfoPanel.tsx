// Bottom of the right column: name, shortcut and a short description of whatever the mouse is over.
import { signal } from '@preact/signals';
import { hovered } from './help';

const open = signal(localStorage.getItem('pjx:info') === 'open');

export function InfoPanel() {
  const h = hovered.value;
  const toggle = () => { open.value = !open.value; localStorage.setItem('pjx:info', open.value ? 'open' : 'closed'); };
  return (
    <section class={`info${open.value ? '' : ' folded'}`} aria-label="Info" aria-live="polite">
      <button class="info-head" data-help="info" aria-label="Info" aria-expanded={open.value} onClick={toggle}>
        <span>Info</span>{h && !open.value && <span class="muted small info-peek">{h.name}</span>}<span class="muted">{open.value ? '▾' : '▸'}</span>
      </button>
      {open.value && (h
        ? <div class="info-body"><div class="info-name">{h.name}{h.key && <kbd>{h.key}</kbd>}</div><p>{h.desc ?? h.tip}</p></div>
        : <div class="info-body"><p class="muted">Point at any button or field to see what it does.</p></div>)}
    </section>
  );
}
