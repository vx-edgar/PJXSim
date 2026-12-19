// Pop-out from the action ring's "Aim point…": type the point a projector aims at. The aim lock itself is in the ring.
import { useEffect } from 'preact/hooks';
import { app } from './app-parts';
import { aimPop } from '../scene/interact';
import { Num } from './fields';
import { toUp, fromUp } from '../core/axes';
import type { Projector, Vec3 } from '../model/types';

export function AimPop() {
  const a = aimPop.value;
  const p = a && app.store.project.value.projectors.find((x) => x.id === a.id);
  useEffect(() => {
    if (!a) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') aimPop.value = null; };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [a?.id]);
  if (!a || !p) return null;
  const point = p.aimLock ?? app.vp.sync.centreOf(p.id)?.point;
  if (!point) return null;
  const u = toUp(point);
  return (
    <div class="aim-pop" role="dialog" aria-label="Aim point" style={`left: ${a.x + 14}px; top: ${a.y - 20}px`}>
      <div class="aim-pop-head"><strong>{p.name} aims at</strong>
        {p.aimLock && <span class="muted small" title="Locked: the image centre stays here when the projector moves (unlock from the action ring)">locked</span>}
        <button class="btn ghost" aria-label="Close" onClick={() => { aimPop.value = null; }}>×</button></div>
      <div class="xyz">{(['X', 'Y', 'Z'] as const).map((n, i) => <Num key={n} label={n} unit="m" value={u[i]}
        onCommit={(v) => { const c = [...u] as Vec3; c[i] = v; app.actions.aimPointTo(p.id, fromUp(c)); }} />)}</div>
    </div>
  );
}
