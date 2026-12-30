// The action ring: round buttons around the cursor (right-click in the view, or a click on a projector's "+").
// The hovered action's name shows in the middle; "More" opens the full right-click menu.
import { uiScale } from '../core/view-prefs';
import { viewers } from '../model/people';
import { useEffect, useState } from 'preact/hooks';
import { app } from './app-parts';
import { ring, contextMenu, aimPop } from '../scene/interact';
import { isLocked } from '../model/scene';
import { copied } from '../actions';
import { soloed } from '../model/project';
import { SoloButton } from './Overlays';
import { defaults, toggleBeamInfo } from '../store/defaults';
import type { Projector } from '../model/types';
import { IconLock, IconUnlock, IconEye, IconAimLock, IconFrame, IconCopy, IconPaste, IconTrash, IconMore, IconPicture, IconPlus, IconInfo } from './icons';

interface Slot { name: string; icon: (p: { size?: number }) => any; run: () => void; on?: boolean }
const RADIUS = 66;

export function ActionRing() {
  const r = ring.value;
  const [hot, setHot] = useState<string | null>(null);
  useEffect(() => {
    if (!r) return;
    setHot(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') ring.value = null; };
    const off = () => { ring.value = null; };
    window.addEventListener('keydown', esc); window.addEventListener('pointerdown', off);
    return () => { window.removeEventListener('keydown', esc); window.removeEventListener('pointerdown', off); };
  }, [r]);
  if (!r) return null;
  const { store, actions, vp, refreshHandles } = app;
  const p = store.project.value, sel = store.selection.value;
  const prj = r.targetId ? p.projectors.find((x) => x.id === r.targetId) as Projector | undefined : undefined;
  const alone = soloed(p, r.projectorId); // the projector under the cursor: a copy or a grouped one too
  const slots: Slot[] = [];
  if (r.targetId) {
    const locked = isLocked(p, r.targetId);
    slots.push({ name: locked ? 'Unlock' : 'Lock', icon: locked ? IconUnlock : IconLock, on: locked, run: () => actions.setLocked(!locked, sel.length ? sel : [r.targetId!]) });
    if (prj) {
      slots.push({ name: 'View from projector', icon: IconEye, run: () => vp.setView({ lens: prj.id }) });
      slots.push({ name: prj.aimLock ? 'Unlock aim' : 'Lock aim', icon: IconAimLock, on: !!prj.aimLock, run: () => actions.setAimLock(!prj.aimLock, [prj.id]) });
      slots.push({ name: 'Aim point…', icon: IconPlus, run: () => { aimPop.value = { id: prj.id, x: r.x, y: r.y }; } });
    }
    if (alone) slots.push({ name: 'Info', icon: IconInfo, on: defaults.value.beamInfo, run: toggleBeamInfo });
    if (p.cameras.some((x) => x.id === r.targetId)) slots.push({ name: 'View from camera', icon: IconEye, run: () => vp.setView({ lens: r.targetId! }) });
    const viewer = viewers(p).find((x) => x.id === r.targetId);
    if (viewer) slots.push({ name: `View from ${'eyeHeight' in viewer ? 'seat' : 'person'}`, icon: IconEye, run: () => vp.setView({ seat: viewer.id }) });
    if (r.planId) slots.push({ name: 'Edit picture…', icon: IconPicture, run: () => void actions.planPicture(r.planId!) });
    slots.push({ name: 'Frame', icon: IconFrame, run: actions.frameSelection });
    if (!r.aim) {
      slots.push({ name: 'Duplicate', icon: IconCopy, run: () => actions.duplicateSelection() });
      slots.push({ name: 'Delete', icon: IconTrash, run: actions.deleteSelection });
    }
  } else {
    const anyLocked = [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.measurements, ...p.nodes, ...p.effectors, ...p.instances].some((x) => x.locked);
    if (copied.value) slots.push({ name: 'Paste', icon: IconPaste, run: actions.paste });
    slots.push({ name: 'Lock all', icon: IconLock, run: () => actions.setLocked(true, []) });
    if (anyLocked) slots.push({ name: 'Unlock all', icon: IconUnlock, run: () => actions.setLocked(false, []) });
    slots.push({ name: 'Add projector', icon: IconPlus, run: () => actions.addProjector() });
  }
  slots.push({ name: 'More…', icon: IconMore, run: () => { contextMenu.value = { x: r.x, y: r.y, point: r.point, targetId: r.targetId, projectorId: r.projectorId, planId: r.planId }; } });
  // keep the whole ring on screen
  const reach = RADIUS * uiScale.value, edge = reach + 30 * uiScale.value, x = Math.min(Math.max(r.x, edge), innerWidth - edge), y = Math.min(Math.max(r.y, edge), innerHeight - edge);
  return (
    <div class="action-ring" role="menu" aria-label="Actions" style={{ left: `${x}px`, top: `${y}px` }} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <div class={`ring-name${alone ? ' with-solo' : ''}`} aria-hidden="true">{hot ?? (alone ? alone.name : prj ? prj.name : r.targetId ? 'Actions' : 'Stage')}</div>
      {alone && <SoloButton id={alone.id} after={() => { ring.value = null; }} />}
      {slots.map((s, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / slots.length;
        return <button key={s.name} role="menuitem" class={`ring-btn${s.on ? ' on' : ''}`} aria-label={s.name} aria-pressed={s.name === 'Info' ? s.on : undefined} title={s.name}
          style={{ transform: `translate(${Math.cos(a) * reach}px, ${Math.sin(a) * reach}px)` }}
          onPointerEnter={() => setHot(s.name)} onPointerLeave={() => setHot(null)}
          onClick={() => { ring.value = null; s.run(); refreshHandles(); }}><s.icon size={18} /></button>;
      })}
    </div>
  );
}
