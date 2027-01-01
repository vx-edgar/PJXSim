// The scene list: one tree of folders (anchors, groups, effectors) and items, in the order you arrange them.
// Drag a row onto the top / bottom edge of another to put it before / after, onto the middle of a folder to put it inside,
// or onto the empty list to take it out of every folder. Click selects; Ctrl / Cmd adds or removes one; Shift selects a
// range; Ctrl+Shift adds a range. Only the current design option's items are listed.
import { defaults } from '../store/defaults';
import { SelectFilter } from './SelectFilter';
import { Fragment, type VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { looking } from '../drive/config';
import { app, listSide, shut } from './app-parts';
import { signal } from '@preact/signals';
import { rem } from '../core/view-prefs';
import { AddPanel } from './AddPanel';
import { contextMenu, eatClick, selectMany, toggled } from '../scene/interact';
import { copied, isDesktop } from '../actions';
import { IconPaste, IconLock, IconUnlock, IconAimLock, IconAimUnlock, IconPlus, IconTrash, Beam, IconEye, IconEyeOff, IconSeat, IconPerson, IconCamera, SurfaceGlyph, IconRuler, IconTape, IconAngle, IconArc, IconAnchor, IconGroup, IconRepeat, IconComponent, IconLayers, IconChevron, IconCollapseAll, IconExpandAll, IconTree } from './icons';
import { IconFilter } from './section-icons';
import { setOf } from '../scene/auto-dimensions';
import { measureText } from '../scene/measure-math';
import { clearance } from './Clearance';
import { ancestors, canOpen, findPosed, sortedChildren, withContents, isCamera, isNode, isEffector, viewLayerOn, activeViewLayer, type Posed } from '../model/scene';
import { isStructure } from '../model/structures';
import { headOf, KINDS, onlyMeasures, type Kind } from '../model/pick';
import { stored } from '../core/platform';
import type { ComponentChildren } from 'preact';
import type { Project } from '../model/types';

const isFolder = (x: Posed) => isNode(x) || isEffector(x) || ('kind' in x && isStructure(x.kind)); // structures hold what hangs from them
const isOff = (x: Posed) => 'visible' in x && x.visible === false;
const layerOf = (p: Project, x: Posed) => ('viewLayerId' in x && x.viewLayerId ? p.viewLayers?.find((l) => l.id === x.viewLayerId) : undefined);
export const nameOf = (x: Posed) => ('a' in x && 'b' in x ? x.label || (x.auto && setOf(x.auto.what) === 'relative' ? `${x.auto.name}: ` : x.of ? 'Angle guide' : x.guide ? 'Guide ' : '') + (x.of ? '' : measureText(x)) : x.name);

function icon(x: Posed, p: Project) {
  if ('pan' in x) return <Beam color={x.color} />;
  if ('params' in x) return x.kind === 'person' ? <IconPerson size={14} /> : <SurfaceGlyph />;
  if ('eyeHeight' in x) return <IconSeat />;
  if (isCamera(x)) return <span style={{ color: x.color, display: 'inline-flex' }}><IconCamera /></span>;
  if ('a' in x) return x.arc?.angle || x.of ? <IconAngle /> : x.guide ? <IconTape /> : x.arc ? <IconArc /> : <IconRuler />;
  if ('componentId' in x) return <IconComponent size={14} />; // every copy looks the same: there is no master
  if ('effect' in x) return <IconRepeat size={14} />;
  if (x.component) return <IconComponent size={14} />;
  if (x.type === 'group') return <IconGroup size={14} />;
  return onlyMeasures(p, x) ? <IconRuler size={14} /> : <IconAnchor size={14} />;
}
function extra(x: Posed) {
  if ('pan' in x) return <span class="muted small lm">{x.stack ? `${x.stack.units} × ` : ''}{(x.lumens / 1000).toFixed(1)}k lm</span>;
  if (isCamera(x)) return <span class="muted small lm">{x.fovH.toFixed(0)}°</span>;
  if ('effect' in x) return <span class="muted small lm">×{x.effect === 'mirror' ? 2 : x.count}</span>;
  return null;
}

const DRAG = 'application/x-pjx-ids';
const dragIds = (id: string) => (app.store.selection.value.includes(id) ? app.store.selection.value : [id]);

type LeftTab = 'scene' | 'layers' | 'add';
// The left panel's tab. The app opens on Scene.
export const leftTab = signal<LeftTab>('scene');
['pjx:libOpen', 'pjx:libPos', 'pjx:libFolded'].forEach((k) => localStorage.removeItem(k)); // the floating library's old state

// Folders (groups, anchors, effectors…) closed by hand in the Scene list, by id: kept while another tab is open, and in this browser.
const closedFolders = signal(new Set(stored<string[]>('pjx:sceneClosed', [])));

export function Outliner() {
  const tab = leftTab.value, assets = document.documentElement.classList.contains('touch') ? defaults.value.padStyle === 'modern' : isDesktop && defaults.value.windowStyle === 'modern' && /Mac/.test(navigator.platform); // Modern on the iPad and the Mac
  const T = ({ k, n, Icon }: { k: LeftTab; n: string; Icon: typeof IconPlus }) => <button role="tab" aria-label={n} aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { leftTab.value = k; }}><Icon size={14} /><span>{n}</span></button>;
  return (
    <section class="panel outliner" aria-label="Scene">
      <div class="tabs" role="tablist"><T k="scene" n="Scene" Icon={IconTree} /><T k="layers" n="Layers" Icon={IconLayers} /><T k="add" n={assets ? 'Assets' : 'Add'} Icon={IconPlus} /></div>
      {tab === 'scene' ? <SceneList /> : tab === 'layers' ? <LayerList /> : <AddPanel />}
      {!shut.value[listSide()] && <div class="left-foot"><SelectFilter /><ActiveLayer /></div>}
    </section>
  );
}

// Display layers: add, rename, colour, hide, lock; click a layer's count to select what is on it.
function LayerList() {
  const { store, actions, refreshHandles } = app;
  const p = store.project.value;
  const all = [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.measurements, ...p.nodes, ...p.effectors, ...p.instances] as Posed[];
  const on = (id?: string) => all.filter((x) => ((x as { viewLayerId?: string }).viewLayerId ?? undefined) === id);
  const active = activeViewLayer(p)?.id;
  const Active = ({ id, name }: { id?: string; name: string }) => <input type="radio" name="active-layer" data-help="layers.active" aria-label={`Work on ${name}`} checked={active === id} onChange={() => actions.setActiveViewLayer(id)} />;
  const pick = (id?: string) => { actions.select(on(id).map((x) => x.id)); refreshHandles(); };
  return <>
    <ul class="scroll layers" aria-label="Layers">
      <li class={`row layer-row ${active ? '' : 'on'}`}><Active name="Default" /><span class="layer-icon" style="color: var(--muted)"><IconLayers /></span><span class="row-name" onClick={() => actions.setActiveViewLayer()}>Default</span>
        <button class="btn ghost small" data-help="layers.count" title="Select everything on this layer" onClick={() => pick(undefined)}>{on(undefined).length}</button></li>
      {(p.viewLayers ?? []).map((l) => (
        <li key={l.id} class={`row layer-row ${l.visible ? '' : 'off'} ${active === l.id ? 'on' : ''}`}><Active id={l.id} name={l.name} />
          <label class="layer-icon" style={{ color: l.color }} title="Layer colour"><IconLayers />
            <input type="color" aria-label={`Colour of ${l.name}`} value={l.color} onChange={(e) => actions.editViewLayer(l.id, { color: e.currentTarget.value })} /></label>
          <input class="field row-name" aria-label="Layer name" value={l.name} onClick={() => actions.setActiveViewLayer(l.id)} onChange={(e) => actions.editViewLayer(l.id, { name: e.currentTarget.value || l.name })} />
          <button class="btn ghost small" data-help="layers.count" title="Select everything on this layer" onClick={() => pick(l.id)}>{on(l.id).length}</button>
          <button class="btn icon ghost" data-help="layers.lock" aria-label={`${l.locked ? 'Unlock' : 'Lock'} ${l.name}`} title={l.locked ? 'Locked: can\'t be clicked in the view' : 'Lock'} onClick={() => actions.editViewLayer(l.id, { locked: !l.locked })}>{l.locked ? <IconLock /> : <IconUnlock />}</button>
          <button class="btn icon ghost" data-help="layers.hide" aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => actions.editViewLayer(l.id, { visible: !l.visible })}>{l.visible ? <IconEye /> : <IconEyeOff />}</button>
          <button class="btn icon ghost" data-help="layers.delete" aria-label={`Delete ${l.name}`} title="Delete (its elements go to Default)" onClick={() => actions.deleteViewLayer(l.id)}><IconTrash /></button>
        </li>))}
    </ul>
    <div class="actions"><button class="btn" onClick={() => actions.addViewLayer()}><IconPlus />Add layer</button></div>
    <p class="muted small pad">Click a layer to work on it: new items go there. Assign a layer from the dot on each row of the Scene tab. Hidden layers give no light; locked layers can't be clicked in the view.</p>
  </>;
}

function SceneList() {
  const { store, actions, refreshHandles } = app;
  const p = store.project.value;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [inFolder, setInFolder] = useState('');
  const [showFilters, setMore] = useState(false); // the two lists under the search; closing them clears them
  const closed = closedFolders.value;
  const [anchor, setAnchor] = useState<string | null>(null); // where a Shift range starts
  const [drop, setDrop] = useState<{ id: string; where: 'before' | 'after' | 'into' } | null>(null);
  const needle = q.trim().toLowerCase();
  const filtering = !!needle || kind !== 'all';

  const kids = (id?: string) => sortedChildren(p, id);
  const hit = (x: Posed) => (!needle || nameOf(x).toLowerCase().includes(needle)) && (kind === 'all' || headOf(p, x) === kind);
  const keep = (x: Posed): boolean => hit(x) || (isFolder(x) && kids(x.id).some(keep)); // a folder stays to show matches inside
  // the top of the list stands under a heading per type; inside a folder everything keeps the order you gave it
  const top = inFolder ? [] : kids(undefined).filter(keep).map((x) => ({ x, head: headOf(p, x) }));
  const groups = inFolder ? [{ name: '', items: kids(inFolder) }] : KINDS.map(([k, name]) => ({ name, items: top.filter((t) => t.head === k).map((t) => t.x) })).filter((g) => g.items.length);
  const heads = new Map(groups.map((g) => [g.items[0]?.id, g]));

  // the rows as shown, flattened, for Shift ranges
  const inSel = new Set(withContents(p, store.selection.value)); // a selected group lights up everything inside it
  const rows: { x: Posed; depth: number }[] = [];
  const walk = (x: Posed, depth: number) => {
    if (!keep(x)) return;
    rows.push({ x, depth });
    if (isFolder(x) && (filtering || !closed.has(x.id))) for (const c of kids(x.id)) walk(c, depth + 1);
  };
  groups.forEach((g) => g.items.forEach((x) => walk(x, 0)));
  // One item picked in the view: its row comes into sight. In a closed folder, which stays closed, that folder lights up instead (Edgar).
  const [one, more] = store.selection.value, tree = useRef<HTMLUListElement>(null);
  const seen = !one || more || rows.some((r) => r.x.id === one) ? undefined : findPosed(p, one);
  const holder = seen && ancestors(p, seen).find((a) => rows.some((r) => r.x.id === a.id))?.id, target = more ? undefined : holder ?? one;
  useEffect(() => {
    const ul = tree.current!, row = target && ul.querySelector(`[data-id="${CSS.escape(target)}"]`); if (!row) return;
    const u = ul.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < u.top) ul.scrollTop += r.top - u.top; else if (r.bottom > u.bottom) ul.scrollTop += r.bottom - u.bottom; // not scrollIntoView: it would also move a panel that is slid away
  }, [target]);

  const click = (e: MouseEvent, id: string) => {
    const s = store.selection.value, add = e.ctrlKey || e.metaKey || selectMany.value;
    if (e.shiftKey && anchor) {
      const ids = rows.map((r) => r.x.id), a = ids.indexOf(anchor), b = ids.indexOf(id);
      const range = a < 0 ? [id] : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
      actions.select(add ? [...new Set([...s, ...range])] : range);
    } else if (add) {
      actions.select(toggled(s, id));
      setAnchor(id);
    } else { actions.select([id]); setAnchor(id); }
    refreshHandles();
  };
  // Right-click, or press and hold by touch: the item's menu. A row outside the selection is selected first.
  const hold = useRef<{ x: number; y: number; timer: number } | null>(null);
  const letGo = () => { clearTimeout(hold.current?.timer); hold.current = null; };
  const menu = (e: MouseEvent, x?: Posed) => { // no row: the empty part of the list, to paste
    if (x && !store.selection.value.includes(x.id)) { actions.select(selectMany.value ? [...store.selection.value, x.id] : [x.id]); setAnchor(x.id); refreshHandles(); }
    if (looking.value) return;
    contextMenu.value = { x: e.clientX, y: e.clientY, point: null, targetId: x?.id, projectorId: x && 'pan' in x ? x.id : undefined, planId: x && 'plan' in x && x.plan ? x.id : undefined, list: true };
  };
  const press = (e: PointerEvent, x?: Posed) => {
    letGo();
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    hold.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { hold.current = null; eatClick(); menu(e, x); }, 400) }; // before an iPad lifts the row to drag it (about 500 ms)
  };
  const onRow = (e: Event) => !!(e.target as Element).closest('[role=treeitem]');
  const zone = (e: DragEvent, x: Posed): 'before' | 'after' | 'into' => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), f = (e.clientY - r.top) / r.height;
    return isFolder(x) && f > 0.25 && f < 0.75 ? 'into' : f < 0.5 ? 'before' : 'after';
  };
  // A drag changes the project at every step, but hardly ever what a row shows: a row that would look the same is handed back as it
  // was, and is then not gone through again (with 2,000 items that took a tenth of a second a step). So `looks` names everything a
  // row draws, and its handlers take what changes at the moment they run: `now`.
  const drawn = useRef(new Map<string, { looks: string; node: VNode }>()), now = useRef({ click }); now.current = { click };
  const layerList = JSON.stringify((p.viewLayers ?? []).map((l) => [l.id, l.name, l.color, l.visible]));
  const once = (x: Posed, more: unknown[], make: () => VNode) => {
    const { position, rotation, ...rest } = x as Posed & { position?: unknown; rotation?: unknown };
    const looks = JSON.stringify([rest, 'a' in x ? nameOf(x) : 0, isNode(x) && onlyMeasures(p, x), more]) + layerList, was = drawn.current.get(x.id);
    if (was?.looks === looks) return was.node;
    const node = make(); drawn.current.set(x.id, { looks, node }); return node;
  };
  if (drawn.current.size > rows.length) { const here = new Set(rows.map((r) => r.x.id)); for (const id of drawn.current.keys()) if (!here.has(id)) drawn.current.delete(id); }
  const setClosed = (n: Set<string>) => { closedFolders.value = n; localStorage.setItem('pjx:sceneClosed', JSON.stringify([...n])); };
  const toggleOpen = (id: string) => { const n = new Set(closedFolders.value); if (!n.delete(id)) n.add(id); setClosed(n); };

  const folders = [...p.nodes, ...p.effectors, ...p.surfaces.filter((s) => isStructure(s.kind))];
  const anyOpen = !folders.length || folders.some((f) => !closed.has(f.id)), foldLabel = anyOpen ? 'Collapse all folders' : 'Expand all folders';
  const foldAll = () => { const n = new Set(closed); for (const f of folders) if (anyOpen) n.add(f.id); else n.delete(f.id); setClosed(n); };
  return (
    <>
      <h3 class="sr-only">Scene <span class="count">{rows.length}</span></h3>
      <div class="find-row">
        <input class="field filter" type="search" placeholder="Filter by name" aria-label="Filter the scene list" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <button class="btn icon ghost" data-help="scene.filters" aria-label="Filter by type or folder" aria-pressed={showFilters} onClick={() => { setMore(!showFilters); setKind('all'); setInFolder(''); }}><IconFilter /></button>
        <button class="btn icon ghost" data-help="scene.foldAll" aria-label={foldLabel} title={foldLabel} disabled={!folders.length || filtering} onClick={foldAll}>{anyOpen ? <IconCollapseAll /> : <IconExpandAll />}</button>
      </div>
      {showFilters && <div class="filter-row">
        <select class="field" aria-label="Show only this type" value={kind} onChange={(e) => setKind(e.currentTarget.value as Kind)}>
          {KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <select class="field" aria-label="Show only this folder" value={inFolder} onChange={(e) => setInFolder(e.currentTarget.value)}>
          <option value="">All folders</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      </div>}
      {copied.value && !looking.value && document.documentElement.classList.contains('touch') && <div class="filter-row">
        <button class="btn" data-help="scene.paste" onClick={() => { actions.paste(); refreshHandles(); }}><IconPaste />Paste</button></div>}
      <ul class="scroll tree" ref={tree} role="tree" aria-multiselectable="true"
        onPointerDown={(e) => { if (!onRow(e)) press(e); }} onContextMenu={(e) => { if (!onRow(e)) { e.preventDefault(); menu(e); } }}
        onClick={(e) => { if ((e.target as Element).matches('.tree, .tree-head, .tree-head *, .empty') && !selectMany.value && store.selection.value.length) { actions.select([]); refreshHandles(); } }} // beside every row: nothing is selected, as in the view. Not !onRow: a row's button has already changed its icon by now, so the target is in no row
        onPointerMove={(e) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) letGo(); }} onPointerUp={letGo} onPointerCancel={letGo}
        onDragOverCapture={(e) => { const m = contextMenu.value; if (m && Math.hypot(e.clientX - m.x, e.clientY - m.y) > 10) contextMenu.value = null; }} // held, then dragged: it is a drag after all
        onDragOver={(e) => { if (e.dataTransfer?.types.includes(DRAG)) e.preventDefault(); }}
        onDrop={(e) => { const raw = e.dataTransfer?.getData(DRAG); if (raw) { e.preventDefault(); actions.setParent(JSON.parse(raw), undefined); } setDrop(null); }}>
        {rows.map(({ x, depth }) => {
          const on = inSel.has(x.id), lit = on || holder === x.id, folder = isFolder(x), open = filtering || !closed.has(x.id);
          const dz = drop?.id === x.id ? drop.where : null, head = depth ? undefined : heads.get(x.id);
          const inside = store.open.value === x.id; // the group being worked in
          const warn = clearance.value?.issues.some((i) => i.id === x.id);
          return once(x, [depth, on, lit, open, dz, head?.name, head?.items.length, warn, inside], () => (<Fragment key={x.id}>
            {head?.name && <li role="none" class="tree-head"><span>{head.name}</span><span>{head.items.length}</span></li>}
            <li role="treeitem" data-id={x.id} aria-selected={on} aria-expanded={folder ? open : undefined}
              class={`row ${lit ? 'on' : ''} ${isOff(x) || !viewLayerOn(p, x as { viewLayerId?: string }) ? 'off' : ''} ${dz ? `drop-${dz}` : ''} ${inside ? 'inside' : ''}`} style={{ paddingLeft: rem(4 + depth * 14) }} draggable
              onClick={(e) => { if (e.target === e.currentTarget) now.current.click(e, x.id); }} // beside the name
              onPointerDown={(e) => press(e, x)} onContextMenu={(e) => { e.preventDefault(); menu(e, x); }}
              onDragStart={(e) => { e.dataTransfer!.setData(DRAG, JSON.stringify(dragIds(x.id))); e.dataTransfer!.effectAllowed = 'move'; }}
              onDragOver={(e) => { if (!e.dataTransfer?.types.includes(DRAG)) return; e.preventDefault(); e.stopPropagation(); const w = zone(e, x); if (dz !== w) setDrop({ id: x.id, where: w }); }}
              onDragLeave={() => setDrop(null)}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const w = zone(e, x); setDrop(null); actions.moveInList(JSON.parse(e.dataTransfer!.getData(DRAG)), x.id, w); }}>
              {folder ? <button class="btn icon ghost twisty" data-help="scene.folder" aria-label={open ? `Close ${nameOf(x)}` : `Open ${nameOf(x)}`} onClick={() => toggleOpen(x.id)}><IconChevron size={14} /></button> : <span class="twisty" />}
              {layerDot(x, p)}
              <button class="row-main" data-help="scene.row" aria-pressed={on} onClick={(e) => now.current.click(e, x.id)} onDblClick={() => { if (selectMany.value) return; actions.frameSelection(); if (canOpen(app.store.project.value, x.id)) { actions.openComponent(x.id); refreshHandles(); } }}>
                {icon(x, p)}<span class="row-name">{nameOf(x)}</span>
                {warn && <span class="warn-inline" data-help="clearance.mark" title="Too close to something: see the clearance check">⚠</span>}
              </button>
              {extra(x)}
              {'pan' in x && <button class={`btn icon ghost ${x.aimLock ? 'is-locked' : ''}`} data-help="scene.aimLock" title={x.aimLock ? 'Aim locked: click to unlock' : 'Lock aim'} aria-label={`${x.aimLock ? 'Unlock' : 'Lock'} the aim of ${nameOf(x)}`} onClick={() => actions.setAimLock(!x.aimLock, [x.id])}>{x.aimLock ? <IconAimLock /> : <IconAimUnlock />}</button>}
              <button class={`btn icon ghost ${x.locked ? 'is-locked' : ''}`} data-help="scene.lock" title={x.locked ? 'Locked in the view: click to unlock' : 'Lock'} aria-label={`${x.locked ? 'Unlock' : 'Lock'} ${nameOf(x)}`} onClick={() => actions.setLocked(!x.locked, [x.id])}>{x.locked ? <IconLock /> : <IconUnlock />}</button>
              <button class="btn icon ghost" data-help="scene.hide" title={isOff(x) ? 'Show' : 'Hide'} aria-label={`${isOff(x) ? 'Show' : 'Hide'} ${nameOf(x)}`} onClick={() => actions.toggleEnabled([x.id])}>{isOff(x) ? <IconEyeOff /> : <IconEye />}</button>
            </li></Fragment>
          ));
        })}
        {!rows.length && <li class="empty">{filtering || inFolder ? 'Nothing matches.' : 'Nothing here yet.'}</li>}
      </ul>
    </>
  );
}

// The row's layer: a coloured dot over a native picker; applies to the whole selection when the row is selected.
function layerDot(x: Posed, p: Project) {
  const l = layerOf(p, x);
  return <label class="layer-dot" title={`Layer: ${l?.name ?? 'Default'}`}>
    <span class="dot" style={`background: ${l?.color ?? 'var(--muted)'}`} />
    <select data-help="scene.layer" aria-label={`Layer of ${nameOf(x)}`} value={l?.id ?? ''} onChange={(e) => app.actions.setViewLayerOf(dragIds(x.id), e.currentTarget.value || undefined)}>
      <option value="">Default</option>{(p.viewLayers ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
    </select></label>;
}

// At the foot of the left panel (in the tool bar while that is folded away), once the project has layers: the layer being worked on, and a picker to switch it.
export function ActiveLayer() {
  const p = app.store.project.value, l = activeViewLayer(p), state = l && (!l.visible ? 'hidden' : l.locked ? 'locked' : '');
  if (!p.viewLayers?.length) return null;
  return <label class="active-layer" data-help="layers.active">
    <span style={{ color: l?.color ?? 'var(--muted)', display: 'inline-flex' }}><IconLayers size={14} /></span>
    <select class="field" aria-label="Active layer" value={l?.id ?? ''} onChange={(e) => app.actions.setActiveViewLayer(e.currentTarget.value || undefined)}>
      <option value="">Default</option>{p.viewLayers.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
    </select>{state && <span class="warn-inline">{state}</span>}</label>;
}
