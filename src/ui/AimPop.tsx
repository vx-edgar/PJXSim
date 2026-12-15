// Pop-out at a projector's "+" (image centre): type the point it aims at, and lock or unlock the aim beside it.
import { useEffect } from 'preact/hooks';
import { app } from './app';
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
  const setLock = (on: boolean) => app.store.commit(on ? 'Lock aim' : 'Unlock aim', (d) => { const x = d.projectors.find((y) => y.id === p.id) as Projector; if (on) x.aimLock = point; else delete x.aimLock; });
  return (
    <div class="aim-pop" role="dialog" aria-label="Aim point" style={`left: ${a.x + 14}px; top: ${a.y - 20}px`}>
      <div class="aim-pop-head"><strong>{p.name} aims at</strong>
        <button class="btn" aria-pressed={!!p.aimLock} title={p.aimLock ? 'Locked: the image centre stays here when the projector moves' : 'Unlocked: moving the projector moves the aim'}
          onClick={() => setLock(!p.aimLock)}>{p.aimLock ? 'Locked' : 'Unlocked'}</button>
        <button class="btn ghost" aria-label="Close" onClick={() => { aimPop.value = null; }}>×</button></div>
      <div class="xyz">{(['X', 'Y', 'Z'] as const).map((n, i) => <Num key={n} label={n} unit="m" value={u[i]}
        onCommit={(v) => { const c = [...u] as Vec3; c[i] = v; app.actions.aimPointTo(p.id, fromUp(c)); }} />)}</div>
    </div>
  );
}
