// Everything in the scene, grouped. Projectors shown are those of the current design option.
import { app } from './app';
import { Beam, IconEye, IconEyeOff, IconSeat, SurfaceGlyph, IconRuler } from './icons';
import { formatDistance } from '../scene/measure-math';

import type { ComponentChildren } from 'preact';

function Row({ id, icon, name, extra }: { id: string; icon: ComponentChildren; name: string; extra?: ComponentChildren }) {
  const { store, actions, refreshHandles } = app;
  const on = store.selection.value.includes(id);
  return (
    <li class={`row ${on ? 'on' : ''}`}>
      <button class="row-main" aria-pressed={on}
        onClick={(e) => { const s = store.selection.value; actions.select(e.shiftKey || e.metaKey ? (on ? s.filter((x) => x !== id) : [...s, id]) : [id]); refreshHandles(); }}
        onDblClick={() => actions.frameSelection()}>
        {icon}<span class="row-name">{name}</span>
      </button>
      {extra}
    </li>
  );
}

export function Outliner() {
  const { store } = app;
  const p = store.project.value;
  const prj = p.projectors.filter((x) => x.layerId === p.activeLayerId);
  const toggle = (id: string) => store.commit('Show / hide', (d) => { const s = d.surfaces.find((x) => x.id === id); if (s) s.visible = !s.visible; });
  return (
    <section class="panel outliner" aria-label="Scene">
      <h3>Scene</h3>
      <div class="scroll">
        <h4>Surfaces <span class="count">{p.surfaces.length}</span></h4>
        {p.surfaces.length === 0 && <p class="empty">Add a surface or import a model from the Add menu.</p>}
        <ul>{p.surfaces.map((s) => <Row key={s.id} id={s.id} icon={<SurfaceGlyph />} name={s.name}
          extra={<button class="btn icon ghost" title={s.visible ? 'Hide' : 'Show'} aria-label={`${s.visible ? 'Hide' : 'Show'} ${s.name}`} onClick={() => toggle(s.id)}>{s.visible ? <IconEye /> : <IconEyeOff />}</button>} />)}</ul>
        <h4>Projectors <span class="count">{prj.length}</span></h4>
        {prj.length === 0 && <p class="empty">Pick one in the library below.</p>}
        <ul>{prj.map((x) => <Row key={x.id} id={x.id} icon={<Beam color={x.color} />} name={x.name} extra={<span class="muted small lm">{(x.lumens / 1000).toFixed(1)}k lm</span>} />)}</ul>
        {p.seats.length > 0 && <><h4>Seats <span class="count">{p.seats.length}</span></h4>
          <ul>{p.seats.map((s) => <Row key={s.id} id={s.id} icon={<IconSeat />} name={s.name} />)}</ul></>}
        {p.measurements.length > 0 && <><h4>Measurements <span class="count">{p.measurements.length}</span></h4>
          <ul>{p.measurements.map((m) => <Row key={m.id} id={m.id} icon={<IconRuler />} name={formatDistance(m.a, m.b)} />)}</ul></>}
      </div>
    </section>
  );
}
