// What the results are, and what still has to be checked. In line with the report's texts (src/report/disclaimer.ts).
import { overlay } from './app-parts';

export function Disclaimer() {
  const close = () => { overlay.value = null; document.querySelector<HTMLElement>('.legend-disclaimer')?.focus(); };
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Disclaimer" onClick={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
      <div class="dialog">
        <h2>Disclaimer</h2>
        <p>PJxSim is a planning tool. Everything it shows is a computer simulation, made from your 3D model and the makers’ specifications. It is not a site measurement.</p>
        <p><strong>Brightness.</strong> Lux, nits and contrast are estimates. The age of the projector, the lens, the surface and the light in the room all change them. Measure on site with a light meter.</p>
        <p><strong>Image.</strong> Try the throw, lens shift, focus and pixel size with the real projector on the real surface before the installation.</p>
        <p><strong>Structures.</strong> Trusses and scaffolds are drawn to plan the space. PJxSim does not check if they are safe. A qualified structural engineer has to approve the loads and hanging points.</p>
        <div class="dialog-foot"><button class="btn primary" data-help="disclaimer.close" ref={(b) => { if (b && !b.closest('.dialog')!.contains(document.activeElement)) b.focus(); }} onClick={close}>Close</button></div>
      </div>
    </div>
  );
}
