// Choose a live NDI source from those on the network (desktop app only).
import { useEffect, useState } from 'preact/hooks';
import { ndiPick, overlay } from './app-parts';
import { registerHelp } from './help';
import { ndiSources } from '../core/ndi';

export function NdiPicker() {
  const [list, setList] = useState<string[] | null>(null), [error, setError] = useState('');
  const close = () => { overlay.value = null; };
  useEffect(() => { // sources come and go: look again every second and a half
    let t = 0, on = true;
    const look = async () => {
      try { const l = await ndiSources(); if (on) { setList(l); setError(''); } } catch (e) { if (on) setError(String(e)); }
      if (on) t = window.setTimeout(look, 1500);
    };
    void look();
    return () => { on = false; clearTimeout(t); };
  }, []);
  const missing = error.startsWith('no-ndi');
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="NDI source" onClick={(ev) => ev.target === ev.currentTarget && close()} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); }}>
      <div class="dialog ndi" tabIndex={-1} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }}>
        <h2>NDI source</h2>
        {missing ? <p>NDI is not installed on this computer. Install the free NDI Tools from <a href="https://ndi.video/tools/" target="_blank" rel="noreferrer">ndi.video/tools</a>, then come back: this window finds it by itself.</p>
          : error ? <p class="warn">{error}</p>
          : !list?.length ? <p class="muted" role="status">Looking for sources on your network…</p>
          : <div class="asks" role="group" aria-label="Sources">{list.map((n) => <button key={n} class="btn" data-help="ndi.source" onClick={() => { ndiPick.value?.({ name: n, ndi: true }); close(); }}>{n}</button>)}</div>}
        <p class="muted small">NDI® is a registered trademark of Vizrt NDI AB. <a href="https://ndi.video" target="_blank" rel="noreferrer">ndi.video</a></p>
        <div class="dialog-foot"><button class="btn" onClick={close}>Cancel</button></div>
      </div>
    </div>
  );
}
registerHelp('ndi.source', { name: 'NDI source', tip: 'Show this source live', desc: 'The project keeps only its name, so it comes back by itself whenever that source is on your network.' });
