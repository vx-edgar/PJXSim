// Everything in the scene: groups and anchors as a tree with their members, effectors, then loose elements.
// Only the current design option's items are listed (items set to "every layer" always are). The filter matches names.
import { useState } from 'preact/hooks';
import { app } from './app';
import { Beam, IconEye, IconEyeOff, IconSeat, SurfaceGlyph, IconRuler, IconAnchor, IconGroup, IconRepeat } from './icons';
import { formatDistance } from '../scene/measure-math';
import type { ComponentChildren } from 'preact';
import type { Effector, Project, Projector, SceneNode, Seat, Surface } from '../model/types';

type Item = Surface | Projector | Seat | SceneNode | Effector;

function Row({ id, icon, name, extra, depth = 0, off, toggle }: { id: string; icon: ComponentChildren; name: string; extra?: ComponentChildren; depth?: number; off?: boolean; toggle?: () => void }) {
  const { store, actions, refreshHandles } = app;
  const on = store.selection.value.includes(id);
  return (
    <li class={`row ${on ? 'on' : ''} ${off ? 'off' : ''}`} style={{ paddingLeft: `${depth * 14}px` }}>
      <button class="row-main" aria-pressed={on}
        onClick={(e) => { const s = store.selection.value; actions.select(e.shiftKey || e.metaKey || e.ctrlKey ? (on ? s.filter((x) => x !== id) : [...s, id]) : [id]); refreshHandles(); }}
        onDblClick={() => actions.frameSelection()}>
        {icon}<span class="row-name">{name}</span>
      </button>
      {extra}
      {toggle && <button class="btn icon ghost" title={off ? 'Switch on' : 'Switch off'} aria-label={`${off ? 'Switch on' : 'Switch off'} ${name}`} onClick={toggle}>{off ? <IconEyeOff /> : <IconEye />}</button>}
    </li>
  );
}

const isOff = (x: Item) => 'visible' in x && x.visible === false;
const onLayer = (p: Project, x: Item) => !('layerId' in x) || !x.layerId || x.layerId === p.activeLayerId;

function ItemRow({ x, depth }: { x: Item; depth: number }) {
  const toggle = () => app.actions.toggleEnabled([x.id]);
  if ('pan' in x) return <Row id={x.id} depth={depth} off={isOff(x)} toggle={toggle} icon={<Beam color={x.color} />} name={x.name} extra={<span class="muted small lm">{(x.lumens / 1000).toFixed(1)}k lm</span>} />;
  if ('params' in x) return <Row id={x.id} depth={depth} off={isOff(x)} toggle={toggle} icon={<SurfaceGlyph />} name={x.name} />;
  if ('eyeHeight' in x) return <Row id={x.id} depth={depth} icon={<IconSeat />} name={x.name} />;
  if ('effect' in x) return <Row id={x.id} depth={depth} off={isOff(x)} toggle={toggle} icon={<IconRepeat size={14} />} name={x.name} extra={<span class="muted small lm">×{x.effect === 'mirror' ? 2 : x.count}</span>} />;
  return <Row id={x.id} depth={depth} off={isOff(x)} toggle={toggle} icon={x.type === 'group' ? <IconGroup size={14} /> : <IconAnchor size={14} />} name={x.name} />;
}

export function Outliner() {
  const { store } = app;
  const p = store.project.value;
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const all: Item[] = [...p.nodes, ...p.effectors, ...p.surfaces, ...p.projectors, ...p.seats].filter((x) => onLayer(p, x));
  const kids = (id?: string) => all.filter((x) => x.parentId === id || (!id && x.parentId && !p.nodes.some((n) => n.id === x.parentId)));
  const matches = (x: Item): boolean => !needle || x.name.toLowerCase().includes(needle) || ('type' in x && !('params' in x) && kids(x.id).some(matches));
  const tree = (x: Item, depth: number): ComponentChildren => matches(x) && <>
    <ItemRow key={x.id} x={x} depth={depth} />
    {'type' in x && !('params' in x) && kids(x.id).map((c) => tree(c, depth + 1))}
  </>;
  const top = kids(undefined).filter(matches);
  const nodes = top.filter((x) => 'type' in x && !('params' in x)), effs = top.filter((x) => 'effect' in x);
  const surfaces = top.filter((x) => 'params' in x), prj = top.filter((x) => 'pan' in x), seats = top.filter((x) => 'eyeHeight' in x);
  const ms = p.measurements.filter((m) => !needle || formatDistance(m.a, m.b).includes(needle));
  return (
    <section class="panel outliner" aria-label="Scene">
      <h3>Scene</h3>
      <input class="field filter" type="search" placeholder="Filter by name" aria-label="Filter the scene list" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      <div class="scroll">
        {nodes.length > 0 && <><h4>Groups and anchors <span class="count">{nodes.length}</span></h4><ul>{nodes.map((x) => tree(x, 0))}</ul></>}
        {effs.length > 0 && <><h4>Effectors <span class="count">{effs.length}</span></h4><ul>{effs.map((x) => <ItemRow key={x.id} x={x} depth={0} />)}</ul></>}
        <h4>Surfaces <span class="count">{surfaces.length}</span></h4>
        {p.surfaces.length === 0 && <p class="empty">Add a surface or import a model from the Add menu.</p>}
        <ul>{surfaces.map((x) => <ItemRow key={x.id} x={x} depth={0} />)}</ul>
        <h4>Projectors <span class="count">{prj.length}</span></h4>
        {p.projectors.length === 0 && <p class="empty">Pick one in the library below.</p>}
        <ul>{prj.map((x) => <ItemRow key={x.id} x={x} depth={0} />)}</ul>
        {seats.length > 0 && <><h4>Seats <span class="count">{seats.length}</span></h4>
          <ul>{seats.map((x) => <ItemRow key={x.id} x={x} depth={0} />)}</ul></>}
        {ms.length > 0 && <><h4>Measurements <span class="count">{ms.length}</span></h4>
          <ul>{ms.map((m) => <Row key={m.id} id={m.id} icon={<IconRuler />} name={formatDistance(m.a, m.b)} />)}</ul></>}
        {needle && !top.length && !ms.length && <p class="empty">Nothing called “{q.trim()}”.</p>}
      </div>
    </section>
  );
}
