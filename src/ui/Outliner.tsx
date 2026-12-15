// The scene list: one tree of folders (anchors, groups, effectors) and items, in the order you arrange them.
// Drag a row onto the top / bottom edge of another to put it before / after, onto the middle of a folder to put it inside,
// or onto the empty list to take it out of every folder. Click selects; Ctrl / Cmd adds or removes one; Shift selects a
// range; Ctrl+Shift adds a range. Only the current design option's items are listed (items on "every layer" always are).
import { useState } from 'preact/hooks';
import { app } from './app';
import { Beam, IconEye, IconEyeOff, IconSeat, SurfaceGlyph, IconRuler, IconAnchor, IconGroup, IconRepeat, IconComponent, IconInstance } from './icons';
import { formatDistance } from '../scene/measure-math';
import { sortedChildren, isNode, isEffector, type Posed } from '../model/scene';
import type { ComponentChildren } from 'preact';
import type { Project } from '../model/types';

const isFolder = (x: Posed) => isNode(x) || isEffector(x);
const isOff = (x: Posed) => 'visible' in x && x.visible === false;
const onLayer = (p: Project, x: Posed) => !('layerId' in x) || !x.layerId || x.layerId === p.activeLayerId;
const nameOf = (x: Posed) => ('a' in x && 'b' in x ? x.label || formatDistance(x.a, x.b) : x.name);

export type Kind = 'all' | 'projector' | 'surface' | 'model' | 'seat' | 'measure' | 'folder' | 'effector' | 'instance';
const KINDS: [Kind, string][] = [['all', 'Everything'], ['projector', 'Projectors'], ['surface', 'Surfaces'], ['model', 'Imported models'], ['seat', 'Seats'],
  ['measure', 'Measurements'], ['folder', 'Anchors and groups'], ['effector', 'Effectors'], ['instance', 'Instances']];
const kindOf = (x: Posed): Kind => ('pan' in x ? 'projector' : 'params' in x ? (x.kind === 'model' ? 'model' : 'surface') : 'eyeHeight' in x ? 'seat'
  : 'a' in x ? 'measure' : 'componentId' in x ? 'instance' : 'effect' in x ? 'effector' : 'folder');

function icon(x: Posed) {
  if ('pan' in x) return <Beam color={x.color} />;
  if ('params' in x) return <SurfaceGlyph />;
  if ('eyeHeight' in x) return <IconSeat />;
  if ('a' in x) return <IconRuler />;
  if ('componentId' in x) return <IconInstance size={14} />;
  if ('effect' in x) return <IconRepeat size={14} />;
  return x.component ? <IconComponent size={14} /> : x.type === 'group' ? <IconGroup size={14} /> : <IconAnchor size={14} />;
}
function extra(x: Posed) {
  if ('pan' in x) return <span class="muted small lm">{(x.lumens / 1000).toFixed(1)}k lm</span>;
  if ('effect' in x) return <span class="muted small lm">×{x.effect === 'mirror' ? 2 : x.count}</span>;
  if ('type' in x && 'component' in x && x.component) return <span class="muted small lm">master</span>;
  return null;
}

const DRAG = 'application/x-pjx-ids';
const dragIds = (id: string) => (app.store.selection.value.includes(id) ? app.store.selection.value : [id]);

export function Outliner() {
  const { store, actions, refreshHandles } = app;
  const p = store.project.value;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [inFolder, setInFolder] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null); // where a Shift range starts
  const [drop, setDrop] = useState<{ id: string; where: 'before' | 'after' | 'into' } | null>(null);
  const needle = q.trim().toLowerCase();
  const filtering = !!needle || kind !== 'all';

  const kids = (id?: string) => sortedChildren(p, id).filter((x) => onLayer(p, x));
  const hit = (x: Posed) => (!needle || nameOf(x).toLowerCase().includes(needle)) && (kind === 'all' || kindOf(x) === kind);
  const keep = (x: Posed): boolean => hit(x) || (isFolder(x) && kids(x.id).some(keep)); // a folder stays to show matches inside
  const roots = inFolder ? kids(inFolder) : kids(undefined);

  // the rows as shown, flattened, for Shift ranges
  const rows: { x: Posed; depth: number }[] = [];
  const walk = (x: Posed, depth: number) => {
    if (!keep(x)) return;
    rows.push({ x, depth });
    if (isFolder(x) && (filtering || !closed.has(x.id))) for (const c of kids(x.id)) walk(c, depth + 1);
  };
  roots.forEach((x) => walk(x, 0));

  const click = (e: MouseEvent, id: string) => {
    const s = store.selection.value, add = e.ctrlKey || e.metaKey;
    if (e.shiftKey && anchor) {
      const ids = rows.map((r) => r.x.id), a = ids.indexOf(anchor), b = ids.indexOf(id);
      const range = a < 0 ? [id] : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
      actions.select(add ? [...new Set([...s, ...range])] : range);
    } else if (add) {
      actions.select(s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
      setAnchor(id);
    } else { actions.select([id]); setAnchor(id); }
    refreshHandles();
  };
  const zone = (e: DragEvent, x: Posed): 'before' | 'after' | 'into' => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), f = (e.clientY - r.top) / r.height;
    return isFolder(x) && f > 0.25 && f < 0.75 ? 'into' : f < 0.5 ? 'before' : 'after';
  };
  const toggleOpen = (id: string) => setClosed((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const folders = [...p.nodes, ...p.effectors];
  return (
    <section class="panel outliner" aria-label="Scene">
      <h3>Scene <span class="count">{rows.length}</span></h3>
      <input class="field filter" type="search" placeholder="Filter by name" aria-label="Filter the scene list" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      <div class="filter-row">
        <select class="field" aria-label="Show only this type" value={kind} onChange={(e) => setKind(e.currentTarget.value as Kind)}>
          {KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <select class="field" aria-label="Show only this folder" value={inFolder} onChange={(e) => setInFolder(e.currentTarget.value)}>
          <option value="">All folders</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      </div>
      <ul class="scroll tree" role="tree" aria-multiselectable="true"
        onDragOver={(e) => { if (e.dataTransfer?.types.includes(DRAG)) e.preventDefault(); }}
        onDrop={(e) => { const raw = e.dataTransfer?.getData(DRAG); if (raw) { e.preventDefault(); actions.setParent(JSON.parse(raw), undefined); } setDrop(null); }}>
        {rows.map(({ x, depth }) => {
          const on = store.selection.value.includes(x.id), folder = isFolder(x), open = filtering || !closed.has(x.id);
          const dz = drop?.id === x.id ? drop.where : null;
          return (
            <li key={x.id} role="treeitem" aria-selected={on} aria-expanded={folder ? open : undefined}
              class={`row ${on ? 'on' : ''} ${isOff(x) ? 'off' : ''} ${dz ? `drop-${dz}` : ''}`} style={{ paddingLeft: `${4 + depth * 14}px` }} draggable
              onDragStart={(e) => { e.dataTransfer!.setData(DRAG, JSON.stringify(dragIds(x.id))); e.dataTransfer!.effectAllowed = 'move'; }}
              onDragOver={(e) => { if (!e.dataTransfer?.types.includes(DRAG)) return; e.preventDefault(); e.stopPropagation(); const w = zone(e, x); if (dz !== w) setDrop({ id: x.id, where: w }); }}
              onDragLeave={() => setDrop(null)}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const w = zone(e, x); setDrop(null); actions.moveInList(JSON.parse(e.dataTransfer!.getData(DRAG)), x.id, w); }}>
              {folder ? <button class="btn icon ghost twisty" aria-label={open ? `Close ${nameOf(x)}` : `Open ${nameOf(x)}`} onClick={() => toggleOpen(x.id)}>{open ? '▾' : '▸'}</button> : <span class="twisty" />}
              <button class="row-main" aria-pressed={on} onClick={(e) => click(e, x.id)} onDblClick={() => actions.frameSelection()}>
                {icon(x)}<span class="row-name">{nameOf(x)}</span>
              </button>
              {extra(x)}
              <button class="btn icon ghost" title={isOff(x) ? 'Show' : 'Hide'} aria-label={`${isOff(x) ? 'Show' : 'Hide'} ${nameOf(x)}`} onClick={() => actions.toggleEnabled([x.id])}>{isOff(x) ? <IconEyeOff /> : <IconEye />}</button>
            </li>
          );
        })}
        {!rows.length && <li class="empty">{filtering || inFolder ? 'Nothing matches.' : 'Add a surface, import a model or pick a projector in the library.'}</li>}
      </ul>
    </section>
  );
}
