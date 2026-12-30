// Several projectors selected: the settings they all have, each edit applied to every one of them.
// A field shows the value they share, or "Mixed" where they differ.
import { useState } from 'preact/hooks';
import { app, deg, rad } from './app-parts';
import { Num, Group } from './fields';
import { AimLock, CLAMP_TEXT, CUSTOM_LIMITS, ModelPicker, OutputFields, StackFields } from './Inspector';
import { findModel } from '../library/library';
import { sameShape, setOutput } from '../model/output';
import { changeModel, clampToLens, startThrow } from '../model/projector';
import { fromAnchor, originAnchor, toWorld, turnAboutPivot } from '../model/scene';
import { toUp, fromUp } from '../core/axes';
import type { Projector, Project, Vec3 } from '../model/types';

// Props for a Num over several items: the first one's value, and whether the others differ.
export const shared = <T,>(list: T[], get: (x: T) => number) => ({ value: get(list[0]), mixed: list.some((x) => Math.abs(get(x) - get(list[0])) > 1e-6) });
export const same = <T,>(list: T[], get: (x: T) => unknown) => list.every((x) => get(x) === get(list[0]));

export function ProjectorsFields({ list }: { list: Projector[] }) {
  const [warn, setWarn] = useState<string | null>(null);
  const ids = new Set(list.map((x) => x.id)), project = app.store.project.value, first = list[0];
  // `fn` gives the new projector; its zoom and shift are kept inside its own lens range
  const set = (label: string, fn: (x: Projector, d: Project) => Projector) => {
    const parts = new Set<keyof typeof CLAMP_TEXT>(); let n = 0;
    app.store.commit(label, (d) => {
      for (const x of d.projectors) if (ids.has(x.id)) {
        const next = fn(x, d), { projector, clamped } = clampToLens(next);
        if (clamped.length) { n++; clamped.forEach((c) => parts.add(c)); }
        for (const k of Object.keys(x) as (keyof Projector)[]) if (!(k in projector)) delete x[k]; // a model without a body drops the old one
        Object.assign(x, projector);
      }
    });
    setWarn(n ? `Kept inside the lens range on ${n} of ${list.length}: ${[...parts].map((c) => CLAMP_TEXT[c]).join(', ')}.` : null);
  };
  const patch = (label: string, p: Partial<Projector>) => set(label, (x) => ({ ...x, ...p }));
  const turn = (p: Partial<Projector>) => set('Aim', (x) => { const y = structuredClone(x); turnAboutPivot(y, (z) => Object.assign(z, p)); return y; });
  // like the single projector's Position: inside an anchor it counts from that anchor
  const shown = (d: Project, x: Projector) => { const n = originAnchor(d, x); return toUp(n ? fromAnchor(n, x.position) : x.position); };
  const move = (axis: number, v: number) => set('Move', (x, d) => {
    const c = [...shown(d, x)] as Vec3, n = originAnchor(d, x); c[axis] = v;
    return { ...x, position: n ? toWorld(n, fromUp(c)) : fromUp(c) };
  });
  const title = (t: string) => `${t} (${list.length} projectors)`;
  const oneModel = same(list, (x) => x.ref.modelId ?? `${x.brand} ${x.model}`), model = oneModel ? findModel(first.ref.modelId) : undefined;
  const oneLens = same(list, (x) => x.ref.lensId), custom = oneLens && first.ref.lensId === 'custom';
  return <>
    <Group title={title('Projector')}>
      <ModelPicker value={oneModel ? `${first.brand} ${first.model}` : 'Mixed'} currentId={oneModel ? first.ref.modelId ?? undefined : undefined}
        onPick={(m) => set('Change model', (x) => (x.ref.modelId === m.id ? x : changeModel(x, m, m.lenses[0].id).projector))} />
      <label class="f"><span>Lens</span>
        <select class="field" disabled={!custom && oneLens && !!model?.lenses.find((l) => l.id === first.ref.lensId)?.builtIn} value={!oneModel || !oneLens ? 'mixed' : first.ref.lensId ?? ''} onChange={(e) => {
          const id = e.currentTarget.value;
          if (id === 'custom') set('Custom lens', (x) => ({ ...x, lensName: 'Custom lens', ref: { ...x.ref, lensId: 'custom' }, limits: CUSTOM_LIMITS })); else if (model) set('Change lens', (x) => changeModel(x, model, id).projector);
        }}>{(!oneModel || !oneLens) && <option value="mixed" disabled>Mixed</option>}
          {model?.lenses.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.throwMin === l.throwMax ? l.throwMin : `${l.throwMin}–${l.throwMax}`}:1)</option>)}
          {oneModel && !model && oneLens && !custom && <option value="">{first.lensName}</option>}
          {model && oneLens && !custom && first.ref.lensId && !model.lenses.some((l) => l.id === first.ref.lensId) && <option value={first.ref.lensId}>{first.lensName} (old, pick it again)</option>}
          <option value="custom">Custom lens (no limits)</option></select></label>
      {model && <OutputFields list={list} model={model} set={(label, r, o) => set(label, (x) => setOutput(x, model, r ?? sameShape(x, o!)))} />}
      {!oneModel && <p class="muted small">Different models: pick one model for all to choose its lens.</p>}
      {warn && <p class="warn" role="status">{warn}</p>}
      <StackFields ids={list.map((x) => x.id)} />
    </Group>
    <Group title={title('Lens')}>
      <div class="xyz">
        <Num label="Throw" step={0.01} digits={3} reset={oneModel && oneLens ? startThrow(first.limits) : undefined} {...shared(list, (x) => x.throwRatio)} onCommit={(v) => patch('Zoom', { throwRatio: v })} />
        <Num label="H shift" unit="%" reset={0} digits={1} {...shared(list, (x) => x.shiftH)} onCommit={(v) => patch('Lens shift', { shiftH: v })} />
        <Num label="V shift" unit="%" reset={0} digits={1} {...shared(list, (x) => x.shiftV)} onCommit={(v) => patch('Lens shift', { shiftV: v })} />
      </div>
    </Group>
    <Group title={title('Light')}>
      <div class="xyz">
        <Num label="Lumens" step={100} digits={0} reset={model?.lumens} {...shared(list, (x) => x.lumens)} onCommit={(v) => patch('Lumens', { lumens: Math.max(1, v) })} />
        <label class="f"><span>{same(list, (x) => x.color) ? 'Colour' : 'Colour (mixed)'}</span><input type="color" aria-label="Colour" class="swatch" value={first.color} onChange={(e) => patch('Colour', { color: e.currentTarget.value })} /></label>
        <label class="f"><span>{same(list, (x) => x.bodyColor ?? x.color) ? 'Body colour' : 'Body colour (mixed)'}</span><input type="color" aria-label="Body colour" class="swatch" value={first.bodyColor ?? first.color} onChange={(e) => patch('Body colour', { bodyColor: e.currentTarget.value })} /></label>
      </div>
    </Group>
    <Group title={title('Position')}>
      <div class="xyz">{(['X', 'Y', 'Z'] as const).map((a, i) => <Num key={a} label={a} unit="m" reset={0} {...shared(list, (x) => shown(project, x)[i])} onCommit={(v) => move(i, v)} />)}</div>
      {list.some((x) => originAnchor(project, x)) && <p class="muted small">Inside an anchor, counted from that anchor.</p>}
    </Group>
    <Group title={title('Aim / Rotation')}>
      <AimLock list={list} />
      <div class="xyz">{(['pan', 'tilt', 'roll'] as const).map((k) => <Num key={k} label={k[0].toUpperCase() + k.slice(1)} unit="°" digits={1} reset={0} {...shared(list, (x) => deg(x[k]))} onCommit={(v) => turn({ [k]: rad(v) })} />)}</div>
    </Group>
  </>;
}
