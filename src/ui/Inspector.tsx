// Fields for whatever is selected. All edits go through the store, so they undo.
import { opened, type ArcLine } from '../scene/arcs';
import { hintOf } from '../core/keys';
import { caseOffset, throwDistance, tipOffset } from '../model/hardware';
import { focused, glass, SHARP, sharpRange } from '../model/focus';
import { measureSize, GUIDE_COLOR } from '../core/view-prefs';
import { ShiftPad } from './ShiftPad';
import { fmtLen, fmtLens, lenFactor, lenLabel, parseLen } from '../core/length';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import * as THREE from 'three';
import { app, deg, rad, fmt, ndiPick, openWarp, overlay, symmetryTarget } from './app-parts';
import { looking } from '../drive/config';
import { openSpread } from './SpreadPicker';
import { Num, Slider, Group, Sub, SectionKind } from './fields';
import { LensSelect } from './LensSelect';
import { SECTIONS, isOpen, kindOf, setAllOpen, type Kind } from './sections';
import { IconLock, IconTrash, IconFrame, IconCollapseAll, IconExpandAll } from './icons';
import { BoxNote, BrandLine, missingBrands } from './Brands';
import { missingFor } from '../library/brands';
import { allModels, findModel, suggestLenses, imageLimits } from '../library/library';
import type { ProjectorModel } from '../library/types';
import { basis, changeModel, clampToLens, startThrow } from '../model/projector';
import { dot, sub } from '../core/vec';
import { rayDirection, imageSizeAt, imageOutside } from '../model/frustum';
import { chipPart, outputName, outputOf, outputsOf, sameShape, setOutput, shapeName, shapesOf, type Output } from '../model/output';
import { atLength, colorOf, formatDistance, measureText } from '../scene/measure-math';
import { patternOptions, COLOURED, DEFAULT_PATTERN, SURFACE_PATTERN_COLOUR } from '../analysis/patterns';
import { PatternButton } from './PatternPanel';
import { newId } from '../core/ids';
import { zoomToDiagonal } from '../report/facts';
import { toUp, fromUp, rotToUp, rotFromUp, axisFromUp, sizeToUp } from '../core/axes';
import { pickVideo, videoMissing } from '../core/video';
import { ndiNote } from '../core/ndi';
import { isDesktop } from '../core/platform';
import type { VideoRef, PatternOptions, Project, Projector, Surface, Seat, Measurement, Units, Vec3, SceneNode, Effector, Instance, FoldMirror, ProjectorStack } from '../model/types';
import { isLocked, resolveScene } from '../model/scene';
import { DEFAULT_STACK, STACK_SIDES, minGap, stackGap, totalLumens, unitShifts } from '../model/stack';
import { DEFAULT_PARAMS, EFFECT_START } from '../model/project';
import { PRESET_DIMS } from '../presets/presets';
import { DEFAULT_MIRROR, beamOnPlate, beamStart, fitPlate, folded } from '../model/fold';
import { ancestors, isEffector, originAnchor, fromAnchor, toWorld, contentTargets, isCamera, moveNode, untieEnd, isAngle, editSpread, descendants, setPivotWorld, turnAboutPivot, findPosed, projectorBodyWorld, componentOf, componentName, copiesOf, copyScale, setCopyScale } from '../model/scene';
import { CameraFields } from './CameraFields';
import { ProjectorsFields, shared, same } from './ProjectorsFields';
import { tool } from '../scene/interact';
import { clearanceOf } from './Clearance';
import { pickFiles, pickImage, toast } from '../actions';
import { ROOM_PARTS, PART_NAME, resizeRoom, roomDoor, setRoomDoor, hostWall, putInWall, alongWall } from '../model/room';
import { PEOPLE, POSES, WHO, type PersonId } from '../model/people';
import { gainFor, MATERIALS, materialOf, nearestMaterial, type Material } from '../library/data/materials';
import { halfOf } from '../library/data/shine';
import { SCREENS, fabricOf, gainOf, screenById, screenFields } from '../library/data/screens';
import { takesLight, CORNER_ARMS, snapArm, snapOuter, wallBays, snapBays, isStructure, trussPieces, snapLength, snapDiameter, circleParts, snapToList, snapHeight, parseLevels, pieceList, snapNote, CIRCLES, DIAMETERS, PLATES, LAYHER, TRUSS, PLATE_THICK } from '../model/structures';

// A projector's anchor point is the lens nodal point: the beam starts there and moving it leaves the case where it is.
function NodalFields({ p }: { p: Projector }) {
  const move = (label: string, offset: Vec3) => app.store.commit(label, (d) => {
    const x = d.projectors.find((y) => y.id === p.id); if (!x) return;
    setPivotWorld(x, new THREE.Vector3(...offset).applyEuler(new THREE.Euler(x.tilt, x.pan, x.roll, 'YXZ')).add(new THREE.Vector3(...projectorBodyWorld(x))).toArray() as Vec3);
  });
  const own = p.hardware ? caseOffset(p.hardware).map((c) => -c) as Vec3 : [0, 0, 0] as Vec3;
  return <Vec sub label="Anchor point = lens nodal point (offset from the case)" reset={own} v={p.body ? p.body.map((c) => -c) as Vec3 : [0, 0, 0]} onCommit={(v) => move('Anchor point', v)}>
    <div class="actions">
      <button class="btn" title="Drag the anchor point in the view" aria-pressed={tool.value === 'pivot'} onClick={() => { tool.value = tool.value === 'pivot' ? 'move' : 'pivot'; app.refreshHandles(); }}>Drag it <kbd>P</kbd></button>
      <button class="btn" title="Back to the lens nodal point from the projector data" onClick={() => move('Reset anchor point', own)}>Reset</button>
    </div>
  </Vec>;
}

// Anchor point, at the end of Position: the spot the handles move and turn the item about, as an offset from its origin.
function PivotFields({ id, pivot }: { id: string; pivot?: Vec3 }) {
  const set = (label: string, fn: (x: { pivot?: Vec3 }) => void) => edit<{ id: string; pivot?: Vec3 }>(id, label, fn);
  const centre = () => {
    const o = app.vp.sync.objectFor(id);
    if (!o) return;
    const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).toArray() as Vec3;
    app.store.commit('Anchor point to centre', (d) => { const x = [...d.surfaces, ...d.projectors, ...d.nodes, ...d.instances].find((y) => y.id === id); if (x) setPivotWorld(x, c); });
  };
  return <Vec sub label="Anchor point (offset)" v={pivot ?? [0, 0, 0]} onCommit={(v) => set('Anchor point', (x) => { x.pivot = v; })}>
    <div class="actions">
      <button class="btn" title="Drag the anchor point in the view" aria-pressed={tool.value === 'pivot'} onClick={() => { tool.value = tool.value === 'pivot' ? 'move' : 'pivot'; app.refreshHandles(); }}>Drag it <kbd>P</kbd></button>
      <button class="btn" onClick={centre}>To centre</button>
      <button class="btn" onClick={() => set('Reset anchor point', (x) => { delete x.pivot; })}>Reset</button>
    </div>
  </Vec>;
}

// A component copy: the component node and its instances look and work the same, like SketchUp (no master).
function CopyFields({ x }: { x: SceneNode | Instance }) {
  const p = app.store.project.value, { actions } = app;
  const comp = componentOf(p, x.id), n = comp ? copiesOf(p, comp.id).length : 0;
  const set = (label: string, fn: (y: SceneNode | Instance) => void) => edit<SceneNode | Instance>(x.id, label, fn);
  const move = (position: Vec3, rotation?: Vec3) => app.store.commit(rotation ? 'Rotate' : 'Move', (d) => { const y = findPosed(d, x.id)!; const o = rotation ? turnAboutPivot(structuredClone(y), (z) => { (z as Instance).rotation = rotation; }) : position; moveNode(d, x.id, o, rotation); });
  const k = copyScale(x);
  const scaleTo = (label: string, v: Vec3) => app.store.commit(label, (d) => setCopyScale(d, x.id, v));
  const scaleAxis = (a: number, pct: number) => { const v = [...k] as Vec3; v[a] = Math.sign(k[a]) * Math.max(1e-4, Math.abs(pct) / 100); scaleTo('Scale copy', v); };
  const flip = (a: number) => { const v = [...k] as Vec3; v[a] = -v[a]; scaleTo('Flip copy', v); };
  return <>
    <Group title="Component">
      <label class="f"><span>Component name</span><input class="field" value={comp ? componentName(comp) : ''} onChange={(e) => { const v = e.currentTarget.value; comp && edit<SceneNode>(comp.id, 'Rename component', (c) => { c.componentName = v; }); }} /></label>
      <label class="f"><span>Copy name</span><input class="field" value={x.name} onChange={(e) => set('Rename', (y) => { y.name = e.currentTarget.value; })} /></label>
      <p class="muted small">{n === 1 ? 'The only copy of ' : `One of ${n} copies of `}<b>{comp ? componentName(comp) : 'a missing component'}</b>. Double-click it in the view, or press Edit component, to change every copy at once.</p>
      {comp?.room && <RoomFields n={comp} />}
      <label class="check"><input type="checkbox" checked={x.visible} onChange={() => actions.toggleEnabled([x.id])} /> On</label>
      <div class="actions wrap">
        <button class="btn primary" onClick={() => { actions.openComponent(x.id); app.refreshHandles(); }}>Edit component</button>
        <button class="btn" onClick={() => { actions.addInstance(x.id); app.refreshHandles(); }}>Place a copy</button>
        <button class="btn" onClick={() => comp && actions.select(copiesOf(p, comp.id).map((y) => y.id))}>Select all copies</button>
        <button class="btn" disabled={n < 2} onClick={() => actions.makeUnique([x.id])}>Make unique</button>
        <button class="btn" onClick={() => actions.explode([x.id])}>Explode</button>
      </div>
    </Group>
    <Position x={x} onCommit={(v) => move(v)}><PivotFields id={x.id} pivot={x.pivot} /></Position>
    <Group title="Rotation">
      <RotFields r={x.rotation} onCommit={(r) => move(x.position, r)} />
    </Group>
    <Group title="Scale this copy">
      <div class="xyz">{(['X', 'Y', 'Z'] as const).map((l, i) => { const a = UP_AXIS[i]; return <Num key={l} label={`Scale ${l}`} unit="%" digits={1} min={0.01} reset={100}
        value={Math.abs(k[a]) * 100} onCommit={(v) => scaleAxis(a, v)} />; })}</div>
      <div class="actions wrap">
        {(['X', 'Y', 'Z'] as const).map((l, i) => <button key={l} class="btn small" aria-pressed={k[UP_AXIS[i]] < 0} onClick={() => flip(UP_AXIS[i])}>Flip {l}</button>)}
        <button class="btn small" disabled={k.every((v) => v === 1)} onClick={() => scaleTo('Reset scale', [1, 1, 1])}>Reset scale</button>
      </div>
      <p class="muted small">Only this copy changes. Projectors inside move with it but keep their size, and are aimed mirrored, never flipped.</p>
    </Group>
    <Placement ids={[x.id]} parentId={x.parentId} />
  </>;
}


// Layer and anchor / group pickers shared by every element (and by a multi-selection).
export function Placement({ ids, parentId, layers = true, sub }: { ids: string[]; sub?: boolean; parentId?: string; layers?: boolean }) {
  const p = app.store.project.value, { actions } = app, Box = sub ? Sub : Group;
  // several items: the value they share, or "Mixed"
  const items = ids.map((id) => findPosed(p, id) as { viewLayerId?: string; parentId?: string } | undefined).filter((x) => !!x);
  const all = (k: 'viewLayerId' | 'parentId', one?: string) => (items.length < 2 ? one ?? '' : same(items, (x) => x[k] || '') ? items[0][k] ?? '' : 'mixed');
  const vl = all('viewLayerId', items[0]?.viewLayerId), parent = all('parentId', parentId);
  const mixed = (v: string) => v === 'mixed' && <option value="mixed" disabled>Mixed</option>;
  const blocked = new Set(ids.flatMap((id) => [id, ...descendants(p, id).map((x) => x.id)]));
  return (
    <Box title="Placement">
      <div class="xyz two">
        <label class="f"><span>Layer</span>
          <select class="field" aria-label="Layer" value={vl} onChange={(e) => actions.setViewLayerOf(ids, e.currentTarget.value || undefined)}>
            {mixed(vl)}
            <option value="">Default</option>
            {(p.viewLayers ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select></label>
        {layers && <label class="f"><span>Option</span>
          <select class="field" aria-label="Option" value={p.activeLayerId} onChange={(e) => { const s = e.currentTarget; actions.moveToOption(ids, s.value); s.value = p.activeLayerId; }}>
            {p.layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select></label>}
        <label class="f"><span>Child of</span>
          <select class="field" value={parent} onChange={(e) => actions.setParent(ids, e.currentTarget.value || undefined)}>
            {mixed(parent)}
            <option value="">None</option>
            {[...p.nodes, ...p.effectors, ...p.surfaces.filter((s) => isStructure(s.kind))].filter((n) => !blocked.has(n.id)).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select></label>
      </div>
      {ids.length === 1 && p.effectors.some((x) => x.id === ids[0]) &&
        <div class="actions"><button class="btn" title="Wraps it in a component so you can place linked copies" onClick={() => actions.makeComponent()}>Make component</button></div>}
    </Box>
  );
}

// A ready-made room: its inside sizes, which of its surfaces take light, and its door.
const ROOM_SIZES = [['width', 'Length'], ['depth', 'Depth'], ['height', 'Wall height']] as const;
function RoomFields({ n }: { n: SceneNode }) {
  const inside = descendants(app.store.project.value, n.id);
  const parts = ROOM_PARTS.map((k) => inside.find((x): x is Surface => 'params' in x && x.roomPart === k)).filter((x) => !!x), door = roomDoor(app.store.project.value, n.id);
  return <>
    <div class="xyz">{ROOM_SIZES.map(([k, label]) => <Num key={k} label={label} unit="m" min={0.1} reset={PRESET_DIMS.room[k]} value={n.room![k]} onCommit={(v) => app.store.commit('Room size', (d) => resizeRoom(d, n.id, { [k]: v }))} />)}</div>
    {parts.length > 0 && <div class="f" role="group" aria-label="Accepts light"><span>Accepts light</span>
      <div class="light-parts">{parts.map((s) => <LightCheck key={s.id} s={s} label={PART_NAME[s.roomPart!]} />)}</div></div>}
    <label class="check"><input type="checkbox" checked={!!door?.visible} onChange={(e) => { const on = e.currentTarget.checked; app.store.commit(on ? 'Door on' : 'Door off', (d) => setRoomDoor(d, n.id, on)); }} /> Door</label>
    {door?.visible && <div class="door-fields"><DoorFields s={door} walls={parts.filter((s) => s.kind === 'wall')} /><LightCheck s={door} label="Door accepts light" /></div>}
  </>;
}
// Off: no projected light on it, plain dark in every view and left out of the numbers. It still blocks light.
const LightCheck = ({ s, label = 'Accepts light' }: { s: Surface; label?: string }) => <label class="check" data-help="surface.light"><input type="checkbox" data-help="surface.light" checked={!s.noLight}
  onChange={(e) => { const on = e.currentTarget.checked; edit<Surface>(s.id, on ? 'Accept light' : 'Take no light', (x) => { if (on) delete x.noLight; else x.noLight = true; }); }} /> {label}</label>;

// Which side of a wall or motorized screen the image is seen from: the projector's side, or the far side (light comes through).
const canRear = (s: Surface) => s.kind === 'wall' || s.kind === 'screen';
const ProjectionSide = ({ s }: { s: Surface }) => <div class="f"><span>Projection</span>
  <div class="seg" role="radiogroup" aria-label="Projection">{([[false, 'Front'], [true, 'Rear']] as const).map(([on, n]) => <button key={n} role="radio" data-help={`surface.${n.toLowerCase()}`} aria-checked={!!s.rear === on} class={!!s.rear === on ? 'on' : ''}
    onClick={() => edit<Surface>(s.id, `${n} projection`, (x) => { if (on) x.rear = true; else delete x.rear; const m = materialOf(x.fabric); if (m?.rear) x.gain = gainFor(m, on); })}>{n}</button>)}</div></div>;

// How much light a surface sends back towards the viewers; one or several surfaces. A motorized screen offers its maker's fabrics.
function GainFields({ ss }: { ss: Surface[] }) {
  const s = ss[0], ids = new Set(ss.filter((x) => !isLocked(app.store.project.value, x.id)).map((x) => x.id)), fabrics = ss.length === 1 ? screenById(s.screen)?.fabrics : undefined, f = fabrics && fabricOf(s);
  const m = !fabrics && ss.every((x) => x.fabric === s.fabric) ? materialOf(s.fabric) : undefined; // a screen from the catalogue has its maker's fabrics instead
  const each = (label: string, fn: (x: Surface) => void, merge?: string) => app.store.commit(label, (d) => { for (const x of d.surfaces) if (ids.has(x.id)) fn(x); }, { merge });
  const set = (gain: number, fabric?: string, merge?: string) => each('Gain', (x) => {
    const half = halfOf(x), metal = materialOf(x.fabric)?.hot;
    x.gain = gain; if (fabric) { x.fabric = fabric; delete x.halfGain; } else { delete x.fabric; if (half && !metal) x.halfGain = half; else delete x.halfGain; } // a typed gain keeps the angle, but a metal's belongs to its hot spot
  }, merge);
  const pick = (z: Material, merge?: string) => each('Material', (x) => { x.gain = gainFor(z, x.rear); x.fabric = z.name; delete x.halfGain; if (z.through) x.through = z.through; else delete x.through; }, merge);
  return <>
    {fabrics && <label class="f"><span>Fabric</span><select class="field" value={f?.name ?? ''} onChange={(e) => { const z = fabrics.find((x) => x.name === e.currentTarget.value); if (z) set(z.gain, z.name); }}>
      {!f && <option value="">Own gain</option>}{fabrics.map((x) => <option key={x.name} value={x.name}>{x.name} · gain {x.gain.toFixed(1)}</option>)}</select></label>}
    {!fabrics && <div class="f"><span>Material</span><div class="seg small materials" role="radiogroup" aria-label="Material group">
      {MATERIALS.map((g) => { const on = g === m?.group; return <button key={g.name} role="radio" aria-checked={on} class={on ? 'on' : ''} data-help="surface.material"
        onClick={() => { if (!on) pick(g.name === 'Glass' ? g.items[0] : nearestMaterial(g, gainOf(s))); }}>{g.name}</button>; })}</div></div>}
    {m?.group.name === 'Glass' && <div class="f"><span>Glass</span><div class="seg small materials" role="radiogroup" aria-label="Glass">
      {m.group.items.map((x) => <button key={x.name} role="radio" aria-checked={x === m.item} class={x === m.item ? 'on' : ''} data-help="surface.glass" aria-label={x.name} onClick={() => pick(x)}>{x.name.replace(' glass', '')}</button>)}</div></div>}
    {m && m.group.name !== 'Glass' && <label class="f slider material"><span><b>{m.name}</b><output>gain {m.gain}</output></span>
      <input type="range" min={0} max={m.group.items.length - 1} step={1} value={m.group.items.indexOf(m.item)} data-help="surface.material" aria-label="Material" aria-valuetext={`${m.name}, gain ${m.gain}`}
        onInput={(e) => pick(m.group.items[+e.currentTarget.value], 'material')} onChange={app.store.endMerge} />
      <span class="stops" aria-hidden="true">{m.group.items.map((x) => <i key={x.name} />)}</span>
      <span class="range-ends muted small"><span>{m.group.items[0].name}</span><span>{m.group.items.at(-1)!.name}</span></span></label>}
    <Num label="Gain" step={0.05} digits={3} min={0.01} reset={fabrics?.[0].gain ?? 1} {...shared(ss, gainOf)} onCommit={(v) => set(v)} />
    {ss.some((x) => x.through) && <Num label="Transparency (%)" step={5} digits={0} min={0} max={95} reset={m?.item.through ? m.item.through * 100 : 0} {...shared(ss, (x) => (x.through ?? 0) * 100)}
      onCommit={(v) => each('Transparency', (x) => { if (v > 0) x.through = v / 100; else delete x.through; delete x.fabric; })} />}
    <Num label="Half-gain angle" unit="°" digits={1} min={0} max={90} reset={halfOf({ ...s, halfGain: undefined })} {...shared(ss, halfOf)} onCommit={(v) => app.store.commit('Half-gain angle', (d) => { for (const x of d.surfaces) if (ids.has(x.id)) x.halfGain = v; })} />
    {m && <p class="muted small">A typical gain (estimate){m.item.note && `: ${m.item.note}`}.{s.rear && !m.rear && ' Front projection only: type a rear gain.'}</p>}
    {f && <p class="muted small">{f.name}: gain {f.gain.toFixed(1)}, viewing angle {f.angle}°. {s.rear && 'Sold for front projection: type a rear gain. '}<a href={f.source} target="_blank" rel="noreferrer">maker's sheet</a></p>}
  </>;
}

function NodeFields({ n }: { n: SceneNode }) {
  const set = (label: string, fn: (x: SceneNode) => void) => edit<SceneNode>(n.id, label, fn);
  const move = (position: Vec3, rotation?: Vec3) => app.store.commit(rotation ? 'Rotate' : 'Move', (d) => { const x = findPosed(d, n.id)!; const o = rotation ? turnAboutPivot(structuredClone(x), (y) => { (y as SceneNode).rotation = rotation; }) : position; moveNode(d, n.id, o, rotation); });
  const members = descendants(app.store.project.value, n.id).length, models = contentTargets(app.store.project.value, [n.id]);
  const lit = descendants(app.store.project.value, n.id).filter((x): x is Surface => 'params' in x && takesLight(x as Surface));
  return <>
    <Group id="Group" title={n.type === 'group' ? 'Group' : 'Anchor'}>
      <label class="f"><span>Name</span><input class="field" value={n.name} onChange={(e) => set('Rename', (x) => { x.name = e.currentTarget.value; })} /></label>
      <label class="f"><span>Kind</span><select class="field" value={n.type} onChange={(e) => set('Change kind', (x) => { x.type = e.currentTarget.value as SceneNode['type']; })}>
        <option value="group">Group: a click on a member picks the group</option><option value="anchor">Anchor: members stay separately clickable</option></select></label>
      {n.room && <RoomFields n={n} />}
      <p class="muted small">{members} item{members === 1 ? '' : 's'} inside. Moving or turning it carries them along.{n.type === 'group' && ' Double-click it in the view, or press Edit group, to pick single items.'}</p>
      <label class="check"><input type="checkbox" checked={n.visible} onChange={() => app.actions.toggleEnabled([n.id])} /> On</label>
      {n.type === 'group' && <div class="actions"><button class="btn primary" onClick={() => { app.actions.openComponent(n.id); app.refreshHandles(); }}>Edit group</button></div>}
    </Group>
    {lit.length > 0 && <Group title="Surface"><GainFields ss={lit} /></Group>}
    {models.length > 0 && <ContentFields ss={models} />}
    <Position x={n} onCommit={(v) => move(v)}><PivotFields id={n.id} pivot={n.pivot} /></Position>
    <Group title="Rotation">
      <RotFields r={n.rotation} onCommit={(r) => move(n.position, r)} />
    </Group>
    <Placement ids={[n.id]} parentId={n.parentId} />
    <Group title="Component">
      <p class="muted small">Make it a component to place copies that all change together.</p>
      <div class="actions"><button class="btn" onClick={() => app.actions.makeComponent()}>Make component</button></div>
    </Group>
    <div class="actions"><button class="btn" onClick={() => app.actions.ungroup()}>{n.type === 'group' ? 'Ungroup' : 'Remove anchor, keep items'} {hintOf('ungroup') && <kbd>{hintOf('ungroup')}</kbd>}</button></div>
  </>;
}

const EFFECT_LABEL = { line: 'Line array', circle: 'Circular array', mirror: 'Symmetry' };
function EffectorFields({ e }: { e: Effector }) {
  const p = app.store.project.value;
  const set = (label: string, fn: (x: Effector) => void) => edit<Effector>(e.id, label, fn);
  const arc = (label: string, fn: (x: Effector) => void) => app.store.commit(label, (d) => editSpread(d, e.id, fn)); // keeps the arc on its middle line
  const names = e.sourceIds.map((id) => [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors].find((x) => x.id === id)?.name).filter(Boolean);
  const full = Math.abs(e.angleDeg) === 360;
  const rot = e.rotation ?? [0, 0, 0];
  // a line array is an anchor for its row: position and rotation carry the sources and turn the row
  const move = (position: Vec3, rotation?: Vec3) => app.store.commit(rotation ? 'Rotate' : 'Move', (d) => moveNode(d, e.id, position, rotation));
  return <>
    <Group title="Effector">
      <label class="f"><span>Name</span><input class="field" value={e.name} onChange={(ev) => set('Rename', (x) => { x.name = ev.currentTarget.value; })} /></label>
      <label class="f"><span>Effect</span><select class="field" value={e.effect} onChange={(ev) => arc('Change effect', (x) => { x.effect = ev.currentTarget.value as Effector['effect']; })}>
        {Object.entries(EFFECT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <p class="muted small">Repeats {names.join(", ") || "what is in its folder"} and anything you drop into its folder in the scene list. The copies follow every change.</p>
      {e.effect !== 'mirror' && <Num label="Count (with the source)" digits={0} min={1} reset={EFFECT_START.count[e.effect]} value={e.count} onCommit={(v) => arc('Count', (x) => { x.count = Math.max(1, Math.round(v)); })} />}
      {e.effect === 'line' && <Vec label="Step between copies (in the array's own axes)" reset={EFFECT_START.step} v={e.step} onCommit={(v) => arc('Step', (x) => { x.step = v; })} />}
      {e.effect === 'circle' && <>
        <Num label="Angle" unit="°" digits={1} reset={EFFECT_START.angleDeg} value={e.angleDeg} onCommit={(v) => arc('Angle', (x) => { x.angleDeg = v; })} />
        <label class="check"><input type="checkbox" checked={full} onChange={(ev) => arc('Angle', (x) => { x.angleDeg = ev.currentTarget.checked ? 360 : 180; })} /> Full circle (copies spread evenly)</label>
      </>}
      {e.effect !== 'mirror' && <div class="f"><span>Spread</span><div class="seg" role="radiogroup" aria-label="Spread">
        {([['start', 'From the original'], ['centre', 'Centre spread']] as const).map(([k, v]) => { const on = (e.spread ?? 'start') === k; return <button key={k} data-help={`Spread › ${v}`} role="radio" aria-checked={on} class={on ? 'on' : ''}
          onClick={() => arc('Spread', (x) => { x.spread = k; })}>{v}</button>; })}
      </div></div>}
      {e.effect === 'mirror' && <button class="btn" onClick={() => { symmetryTarget.value = e.id; overlay.value = 'symmetry'; }}>Choose the mirror plane…</button>}
      {e.effect === 'mirror' && <div class="f"><span>Mirror across</span><div class="seg" role="radiogroup" aria-label="Mirror across">
        {(['x', 'y', 'z'] as const).map((k) => { const d = axisFromUp(k); return <button key={k} role="radio" aria-checked={e.axis === d} class={e.axis === d ? 'on' : ''}
          title={{ x: 'Left / right', y: 'Front / back', z: 'Up / down' }[k]} onClick={() => set('Mirror plane', (x) => { x.axis = d; })}>{k.toUpperCase()}</button>; })}
      </div></div>}
      <label class="check"><input type="checkbox" checked={e.visible} onChange={() => app.actions.toggleEnabled([e.id])} /> On</label>
    </Group>
    {e.effect === 'line' && <>
      <Position x={e} onCommit={(v) => move(v)} />
      <Group title="Rotation">
        <RotFields r={rot} onCommit={(r) => move(e.position, r)} />
      </Group>
    </>}
    {e.effect !== 'line' && <Position x={e} label={e.effect === 'circle' ? 'Centre' : 'Mirror plane through'} onCommit={(v) => set('Move', (x) => { x.position = v; })} />}
    {e.effect !== 'line' && <Group title="Rotation">
      <RotFields r={rot} onCommit={(r) => set('Turn effector', (x) => { x.rotation = r; })} />
      <p class="muted small">Turns the {e.effect === 'circle' ? 'ring axis' : 'mirror plane'} only; the sources stay. R turns the whole effector with its sources.</p>
      <p class="muted small">The Anchor point tool drags the {e.effect === 'circle' ? 'centre' : 'mirror plane'} with the handles; Move takes the whole effector with its sources.</p>
      {e.effect === 'mirror' && <p class="muted small">Imported models are turned to face the other way, not flipped inside out.</p>}
    </Group>}
    <Placement ids={[e.id]} parentId={e.parentId} />
    <Group title="Repeat this effector">
      <div class="actions wrap">
        <button class="btn" onClick={() => openSpread('line')}>Line array</button>
        <button class="btn" onClick={() => openSpread('circle')}>Circular array</button>
        <button class="btn" onClick={() => { overlay.value = 'symmetry'; }}>Symmetry…</button>
      </div>
    </Group>
    <div class="actions"><button class="btn primary" onClick={() => app.actions.bake(e.id)}>Bake into a group</button></div>
  </>;
}

const DUP: [string, Vec3][] = [['+X', [1, 0, 0]], ['−X', [-1, 0, 0]], ['+Y', fromUp([0, 1, 0])], ['−Y', fromUp([0, -1, 0])], ['+Z', fromUp([0, 0, 1])], ['−Z', fromUp([0, 0, -1])]];
export const DuplicateButtons = ({ after }: { after?: () => void }) => <div class="actions wrap dup">
  {DUP.map(([n, v]) => <button key={n} class="btn small" title={`Duplicate, 1 m ${n}`} onClick={() => { app.actions.duplicateSelection(v); after?.(); }}>{n}</button>)}
</div>;

function SelectionActions({ ids }: { ids: string[] }) {
  const { actions } = app;
  return <>
    <Group title="Selection">
      <div class="actions wrap">
        <button class="btn" onClick={() => actions.addNode('group')}>Group {hintOf('group') && <kbd>{hintOf('group')}</kbd>}</button>
        <button class="btn" onClick={() => actions.addNode('anchor')}>New anchor</button>
        <button class="btn" onClick={() => actions.toggleEnabled(ids)}>Switch on / off <kbd>H</kbd></button>
        <button class="btn" onClick={() => actions.makeComponent()}>Make component</button>
        {ids.some((id) => componentOf(app.store.project.value, id)) && <>
          <button class="btn" onClick={() => actions.makeUnique(ids)}>Make unique</button>
          <button class="btn" onClick={() => actions.explode(ids)}>Explode</button></>}
      </div>
      <div class="actions wrap">
        <button class="btn" onClick={() => openSpread('line')}>Line array</button>
        <button class="btn" onClick={() => openSpread('circle')}>Circular array</button>
        <button class="btn" onClick={() => { overlay.value = 'symmetry'; }}>Symmetry…</button>
      </div>
    </Group>
  </>;
}

// On / off for one projector or several (a dash when only some are locked).
export function AimLock({ list }: { list: Projector[] }) {
  const n = list.filter((x) => x.aimLock).length, all = n === list.length;
  return <label class="check" data-help="projector.aimLock"><input type="checkbox" data-help="projector.aimLock" checked={all} indeterminate={n > 0 && !all}
    disabled={!n && !list.some((x) => app.vp.sync.centreOf(x.id))} onChange={() => app.actions.setAimLock(!all, list.map((x) => x.id))} /> Lock aim</label>;
}

function MultiFields({ ids }: { ids: string[] }) {
  const { actions, store } = app;
  const p = store.project.value;
  const prj = p.projectors.filter((x) => ids.includes(x.id)), lit = p.surfaces.filter((x) => ids.includes(x.id) && takesLight(x));
  return <>
    <SelectionActions ids={ids} />
    {lit.length > 0 && <Group title="Surface"><GainFields ss={lit} /></Group>}
    {prj.length > 1 && <ProjectorsFields list={prj} />}
    {prj.length === 1 && <Group title="Projector"><StackFields ids={[prj[0].id]} /></Group>}
    {prj.length > 1 && <MirrorFields list={prj} />}
    {prj.length > 0 && <PatternPicker ids={prj.map((x) => x.id)} value={prj.every((x) => x.pattern === prj[0].pattern) ? prj[0].pattern ?? '' : 'mixed'} />}
    <Placement ids={ids} />
  </>;
}

function PatternPicker({ ids, value }: { ids: string[]; value: string }) {
  const p = app.store.project.value, list = p.projectors.filter((x) => ids.includes(x.id)), first = list[0];
  const o = first ? patternOptions(first) : DEFAULT_PATTERN;
  // several projectors: ticked when all have it, a dash when only some do; numbers show Mixed
  const tick = (k: 'circle' | 'cross' | 'showId' | 'showLogo' | 'border') => { const n = list.filter((x) => patternOptions(x)[k]).length; return { checked: n > 0 && n === list.length, indeterminate: n > 0 && n < list.length }; };
  const num = (k: 'cellsX' | 'cellsY' | 'lineWidth' | 'borderWidth') => shared(list, (x) => patternOptions(x)[k] ?? 0);
  const set = (label: string, patch: Partial<PatternOptions>, merge?: string) => app.store.commit(label, (d) => {
    for (const x of d.projectors) if (ids.includes(x.id)) x.patternOptions = { ...x.patternOptions, ...patch };
  }, merge ? { merge } : undefined);
  const grid = value === 'grid' || value === 'checker';
  return (
    <Group id="Test pattern" title={ids.length > 1 ? `Image (${ids.length} projectors)` : 'Image'}>
      <PatternButton value={value} p={first} help="projector.pattern" />
      {COLOURED.has(value) && <div class="xyz">
        <label class="f" data-help="pattern.colour"><span>Colour</span><input type="color" class="swatch" value={o.color ?? first!.color} onChange={(e) => set('Pattern colour', { color: e.currentTarget.value })} /></label>
        {o.color && <button class="btn" data-help="pattern.colourReset" onClick={() => set('Pattern colour', { color: null })}>Projector colour</button>}
      </div>}
      {value === 'image' && <div class="actions wrap">
        <button class="btn" onClick={() => pickImage().then((asset) => { if (!asset) return; const id = newId('img'); app.store.commit('Upload test pattern', (d) => { d.assets[id] = asset; for (const x of d.projectors) if (ids.includes(x.id)) x.patternOptions = { ...x.patternOptions, imageAssetId: id }; }); })}>
          {o.imageAssetId ? 'Replace image…' : 'Upload an image…'}</button>
        {o.imageAssetId && <span class="muted small">{p.assets[o.imageAssetId]?.fileName}</span>}
      </div>}
      {value === 'video' && <VideoPick v={o.video} onPick={(video) => set('Projector video', { video })} />}
      {value && <>
        {grid && <div class="xyz">
          <Num label="Cells across" reset={DEFAULT_PATTERN.cellsX} digits={0} min={1} {...num('cellsX')} onCommit={(v) => set('Pattern cells', { cellsX: Math.max(1, Math.round(v)) }, 'pcx')} />
          <Num label="Cells down" reset={DEFAULT_PATTERN.cellsY ?? 0} digits={0} min={0} {...num('cellsY')} onCommit={(v) => set('Pattern cells', { cellsY: Math.round(v) > 0 ? Math.round(v) : null }, 'pcy')} />
          {value === 'grid' && <Num label="Line width" reset={DEFAULT_PATTERN.lineWidth} unit="px" digits={0} min={1} {...num('lineWidth')} onCommit={(v) => set('Pattern line', { lineWidth: Math.max(1, v) }, 'plw')} />}
        </div>}
        {grid && <div class="xyz">
          <label class="f"><span>Lines</span><input type="color" class="swatch" value={o.line} onChange={(e) => set('Pattern colour', { line: e.currentTarget.value })} /></label>
          <label class="f"><span>Background</span><input type="color" class="swatch" value={o.background ?? '#202020'} onChange={(e) => set('Pattern colour', { background: e.currentTarget.value })} /></label>
        </div>}
        {grid && <p class="muted small">Cells down 0 keeps the cells square.</p>}
        {value === 'grid' && <div class="marks">
          <label class="check"><input type="checkbox" {...tick('circle')} onChange={(e) => set('Pattern circle', { circle: e.currentTarget.checked })} /> Circle</label>
          <label class="check"><input type="checkbox" {...tick('cross')} onChange={(e) => set('Pattern cross', { cross: e.currentTarget.checked })} /> Centre cross</label></div>}
        <label class="check"><input type="checkbox" {...tick('showId')} onChange={(e) => set('Projector ID', { showId: e.currentTarget.checked })} /> Show projector ID</label>
        {tick('showId').checked && <label class="f"><span>ID text (empty = the name)</span><input class="field" value={o.idText ?? ''} placeholder={first?.name} onChange={(e) => set('Projector ID', { idText: e.currentTarget.value || null })} /></label>}
        <label class="check"><input type="checkbox" {...tick('showLogo')} onChange={(e) => set('Pattern logo', { showLogo: e.currentTarget.checked })} /> Show logo</label>
        {tick('showLogo').checked && <div class="actions wrap">
          <button class="btn" onClick={app.actions.pickLogo}>{p.logoAssetId ? 'Replace logo…' : 'Upload a logo…'}</button>
          {p.logoAssetId && <span class="muted small">{p.assets[p.logoAssetId]?.fileName} (used by every projector and the report)</span>}
        </div>}
        <label class="check"><input type="checkbox" {...tick('border')} onChange={(e) => set('Pattern border', { border: e.currentTarget.checked })} /> Border round the image</label>
        {tick('border').checked && <div class="xyz">
          <label class="f"><span>Border colour</span><input type="color" class="swatch" value={o.borderColor} onChange={(e) => set('Pattern border', { borderColor: e.currentTarget.value })} /></label>
          <Num label="Border width" reset={DEFAULT_PATTERN.borderWidth} unit="px" digits={0} min={1} {...num('borderWidth')} onCommit={(v) => set('Pattern border', { borderWidth: Math.max(1, v) }, 'pbw')} />
        </div>}
      </>}
    </Group>
  );
}

const PARAM_LABEL: Record<string, string> = { width: 'Width', height: 'Height', depth: 'Depth', radius: 'Radius' };
// A custom lens: any zoom and any shift (planning what a lens would need), with library lenses that can do it.
export const CUSTOM_LIMITS = { throwMin: 0.05, throwMax: 20, shiftHMin: -500, shiftHMax: 500, shiftVMin: -500, shiftVMax: 500 };
function LensSuggestions({ p }: { p: Projector }) {
  const list = suggestLenses(p);
  return <div class="suggest">
    <p class="muted small">{list.length ? 'Library lenses that can do this zoom and shift:' : 'No library lens can do this zoom and shift.'}</p>
    {list.map(({ model: m, lens: l }) => <div key={`${m.id}:${l.id}`} class="menu-row">
      <span class="small">{m.brand} {m.model} · {l.name} <span class="muted">({l.throwMin}–{l.throwMax}:1)</span></span>
      <button class="btn small" onClick={() => edit<Projector>(p.id, 'Use lens', (x) => Object.assign(x, changeModel(x, m, l.id).projector, { id: x.id }))}>Use</button>
    </div>)}
  </div>;
}

export const CLAMP_TEXT = { throw: 'zoom', shiftH: 'horizontal shift', shiftV: 'vertical shift' };

export function edit<T extends { id: string }>(id: string, label: string, fn: (x: T, d: Project) => void, merge?: string) {
  if (isLocked(app.store.project.value, id)) return;
  app.store.commit(label, (d) => {
    const x = [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.measurements, ...d.nodes, ...d.effectors, ...d.instances].find((y) => y.id === id) as unknown as T | undefined;
    if (x) fn(x, d);
  }, merge ? { merge } : undefined);
}

// Coordinates are shown and typed with Z up (see core/axes); the data stays Y up.
// reset: what a right-click brings back, the origin unless said otherwise; null = these have no default
export function Vec({ label, v, onCommit, unit = 'm', id, sub, reset = [0, 0, 0], children }: { label: string; v: Vec3; onCommit: (v: Vec3) => void; unit?: string; reset?: Vec3 | null; id?: string; sub?: boolean; children?: ComponentChildren }) {
  const u = toUp(v), back = reset && toUp(reset), Box = sub ? Sub : Group;
  return (
    <Box title={label} id={id}>
      <div class="xyz">{(['X', 'Y', 'Z'] as const).map((a, i) => <Num key={a} label={a} unit={unit} value={u[i]} reset={back?.[i]} onCommit={(n) => { const c = [...u] as Vec3; c[i] = n; onCommit(fromUp(c)); }} />)}</div>
      {children}
    </Box>
  );
}
// An item's position. Inside an anchor it counts from the anchor, along the anchor's own axes; taken out, from the scene again.
export function Position({ x, label = 'Position', onCommit, children }: { x: { position: Vec3; parentId?: string }; label?: string; onCommit: (v: Vec3) => void; children?: ComponentChildren }) {
  const n = originAnchor(app.store.project.value, x);
  return <Vec label={label} id="Position" v={n ? fromAnchor(n, x.position) : x.position} onCommit={(v) => onCommit(n ? toWorld(n, v) : v)}>
    {n && <p class="muted small">Counted from {n.name}.</p>}
    {children}
  </Vec>;
}
export function RotFields({ r, onCommit }: { r: Vec3; onCommit: (r: Vec3) => void }) {
  const u = rotToUp(r);
  return <div class="xyz">{(['X', 'Y', 'Z'] as const).map((a, i) => <Num key={a} label={a} unit="°" digits={1} reset={0} value={deg(u[i])}
    onCommit={(v) => { const c = [...u] as Vec3; c[i] = rad(v); onCommit(rotFromUp(c)); }} />)}</div>;
}

const inches = (m: number) => `${Math.round(m / 0.0254)} in`;

// What the lens is focused on: the image centre, or a typed distance. From where to where it is sharp comes from the maker's figures.
function Focus({ p, depth, set }: { p: Projector; depth: number | null; set: (focus: number | undefined) => void }) {
  const auto = p.focus == null, centre = depth === null ? null : depth - tipOffset(p), at = p.focus ?? centre, r = sharpRange(focused(p, depth)), g = glass(p);
  return <Sub title="Focus">
    <label class="check"><input type="checkbox" checked={auto} disabled={auto && at === null} onChange={() => set(auto ? Math.max(0.01, +at!.toFixed(3)) : undefined)} /> Focus on the image centre</label>
    {at !== null && <Num label="Focus distance" unit="m" min={0.01} value={at} reset={centre ?? undefined} onCommit={(v) => set(centre !== null && Math.abs(v - centre) < 1e-5 ? undefined : v)} />}
    <p class="muted small">{!g ? 'No sharpness for this lens: its focal length, F-number or chip size is not in the library.'
      : r ? <>Sharp ({100 * SHARP} % or better) from <b>{fmtLen(r.near)}</b> {r.far === Infinity ? 'on, with no far end' : <>to <b>{fmtLen(r.far)}</b></>}. Estimate.</> : 'Aim it at a surface, or type a distance.'}</p>
    {g && <p class="muted small">At this zoom: {g.focal.toFixed(1)} mm, F{g.stop.toFixed(2)}.</p>}
  </Sub>;
}

// Output resolution (pixel shifting on or off) and image shape, for one or several projectors of one model.
export function OutputFields({ list, model, set }: { list: Projector[]; model: ProjectorModel; set: (label: string, r: { resX: number; resY: number } | null, o?: Output) => void }) {
  const first = list[0], one = list.every((x) => x.resX === first.resX && x.resY === first.resY), outs = outputsOf(model), out = one ? outputOf(first, model) : undefined;
  return <>
    <label class="f"><span>Resolution</span>
      <select class="field" disabled={outs.length < 2 && !!out} value={out ? outs.indexOf(out) : 'x'} onChange={(e) => set('Output resolution', null, outs[+e.currentTarget.value])}>
        {!out && <option value="x" disabled>{one ? `${first.resX} × ${first.resY}` : 'Mixed'}</option>}
        {outs.map((o, i) => <option key={i} value={i}>{outputName(o)}</option>)}</select></label>
    {out && <label class="f"><span>Aspect ratio</span>
      <select class="field" value={shapesOf(out).findIndex((s) => s.resX === first.resX && s.resY === first.resY)} onChange={(e) => set('Aspect ratio', shapesOf(out)[+e.currentTarget.value])}>
        {shapesOf(out).map((s, i) => <option key={i} value={i}>{shapeName(s)} ({s.resX} × {s.resY})</option>)}</select></label>}
    {out && first.chip && <p class="muted small">Uses {Math.round(first.chip * 100)} % of the chip, so {Math.round(first.lumens * first.chip).toLocaleString()} of its {first.lumens.toLocaleString()} lm reach the image. Estimate.</p>}
  </>;
}

function ProjectorFields({ p }: { p: Projector }) {
  const { vp } = app;
  const [warn, setWarn] = useState<string | null>(null);
  const [zoomEnd, setZoomEnd] = useState<'big' | 'small' | null>(null); // a typed diagonal was past what the lens can zoom to
  const set = (label: string, patch: Partial<Projector>, merge?: string) => {
    const { projector, clamped } = clampToLens({ ...p, ...patch });
    setZoomEnd(null);
    setWarn(clamped.length ? `Kept inside the lens range: ${clamped.map((c) => CLAMP_TEXT[c]).join(', ')}.` : null);
    edit<Projector>(p.id, label, (x) => Object.assign(x, projector, { id: x.id }), merge);
  };
  const turn = (patch: Partial<Projector>) => { const y = structuredClone(p); turnAboutPivot(y, (x) => Object.assign(x, patch)); set('Aim', { ...patch, position: y.position }); };
  const model = findModel(p.ref.modelId);
  const f = folded(p), fdir = rayDirection(f, 0.5, 0.5), start = beamStart(f, fdir), h0 = vp.probe(start.from, fdir);
  const hit = h0 && { ...h0, distance: h0.distance + start.k }; // a folded beam's throw runs lens → mirror → surface
  const depth = hit ? dot(sub(hit.point, f.position), basis(f).forward) : null; // along the lens axis: with lens shift the ray to the + is longer
  const img = depth !== null ? imageSizeAt(f, depth) : null;
  const L = p.limits, custom = p.ref.lensId === 'custom';
  const lim = custom ? undefined : imageLimits(p), outside = img ? imageOutside(img, lim) : null;
  return <>
    <Group title="Projector">
      <label class="f"><span>Name</span><input class="field" value={p.name} onChange={(e) => set('Rename', { name: e.currentTarget.value })} /></label>
      <ModelPicker value={model ? `${model.brand} ${model.model}` : `${p.brand} ${p.model}`} currentId={p.ref.modelId ?? undefined} onPick={(m) => {
        const { projector, clamped } = changeModel(p, m, m.lenses[0].id);
        setWarn(clamped.length ? `The new lens can't keep the old ${clamped.map((c) => CLAMP_TEXT[c]).join(', ')}: set to its nearest limit.` : null);
        edit<Projector>(p.id, 'Change model', (x) => Object.assign(x, projector, { id: x.id }));
      }} />
      <BoxNote mesh={p.hardware?.body.mesh} />
      <LensSelect model={model} value={custom ? 'custom' : p.ref.lensId ?? ''} disabled={!custom && !!model?.lenses.find((l) => l.id === p.ref.lensId)?.builtIn}
        now={p.throwRatio * (model ? chipPart(p, model).w : 1)} onPick={(id) => {
          if (id === 'custom') { setWarn(null); return edit<Projector>(p.id, 'Custom lens', (x) => Object.assign(x, { lensName: 'Custom lens', ref: { ...x.ref, lensId: 'custom' }, limits: CUSTOM_LIMITS })); }
          if (!model) return;
          const { projector, clamped } = changeModel(p, model, id);
          setWarn(clamped.length ? `The new lens can't keep the old ${clamped.map((c) => CLAMP_TEXT[c]).join(', ')}: set to its nearest limit.` : null);
          edit<Projector>(p.id, 'Change lens', (x) => Object.assign(x, projector, { id: x.id }));
        }}>
        {!model && !custom && <option value="">{p.lensName}</option>}
        {model && !custom && p.ref.lensId && !model.lenses.some((l) => l.id === p.ref.lensId) && <option value={p.ref.lensId}>{p.lensName} (old, pick it again)</option>}
      </LensSelect>
      {model && <OutputFields list={[p]} model={model} set={(label, r, o) => edit<Projector>(p.id, label, (x) => Object.assign(x, setOutput(p, model, r ?? sameShape(p, o!)), { id: x.id }))} />}
      {warn && <p class="warn" role="status">{warn}</p>}
      <StackFields ids={[p.id]} image={img} />
      <Placement sub ids={[p.id]} parentId={p.parentId} />
    </Group>
    <Group title="Lens">
      <Slider onDone={app.store.endMerge} label="Throw ratio" value={p.throwRatio} min={custom ? 0.1 : L.throwMin} max={custom ? 10 : L.throwMax} step={0.01} format={(v) => `${v.toFixed(2)}:1`}
        onInput={(v) => set('Zoom', { throwRatio: v }, `zoom:${p.id}`)} />
      {!custom && <ShiftPad limits={L} h={p.shiftH} v={p.shiftV} image={img} onDone={app.store.endMerge}
        onInput={(h, v) => set('Lens shift', { shiftH: h, shiftV: v }, `shift:${p.id}`)} />}
      <Slider onDone={app.store.endMerge} label="Shift horizontal" value={p.shiftH} min={L.shiftHMin} max={L.shiftHMax} step={0.5} reset={0} format={(v) => `${v.toFixed(0)} %`}
        onInput={(v) => set('Lens shift', { shiftH: v }, `shiftH:${p.id}`)} />
      <Slider onDone={app.store.endMerge} label="Shift vertical" value={p.shiftV} min={L.shiftVMin} max={L.shiftVMax} step={0.5} reset={0} format={(v) => `${v.toFixed(0)} %`}
        onInput={(v) => set('Lens shift', { shiftV: v }, `shiftV:${p.id}`)} />
      <div class="xyz">
        <Num label="Throw" step={0.01} digits={3} reset={startThrow(L)} value={p.throwRatio} onCommit={(v) => set('Zoom', { throwRatio: v })} />
        <Num label="H shift" unit="%" reset={0} value={p.shiftH} digits={1} onCommit={(v) => set('Lens shift', { shiftH: v })} />
        <Num label="V shift" unit="%" reset={0} value={p.shiftV} digits={1} onCommit={(v) => set('Lens shift', { shiftV: v })} />
      </div>
      {custom && <LensSuggestions p={p} />}
      {/* typing a distance slides the projector along its centre line: same aim, the + stays where it is */}
      {hit && !f.fold && <Num label="Throw distance" unit="m" value={throwDistance(p, hit).distance} onCommit={(d) => {
        if (!(d > 0)) return;
        // moving along the ray to the + scales everything about the +, the throw distance from the nodal point included
        const k = (d + tipOffset(p)) / (throwDistance(p, hit).distance + tipOffset(p));
        set('Throw distance', { position: hit.point.map((c, i) => c + (p.position[i] - c) * k) as Vec3 });
      }} />}
      {/* always in inches; typing it zooms, the projector stays where it is */}
      {img && <Num label="Diagonal" unit={'"'} digits={1} min={0.1} value={Math.hypot(img.width, img.height) / 0.0254} reset={(Math.hypot(img.width, img.height) * p.throwRatio) / startThrow(L) / 0.0254} onCommit={(v) => {
        const throwRatio = zoomToDiagonal(p, v * 0.0254, vp.probe);
        if (throwRatio === null) return;
        set('Image diagonal', { throwRatio });
        if (clampToLens({ ...p, throwRatio }).clamped.includes('throw')) setZoomEnd(throwRatio < L.throwMin ? 'big' : 'small');
      }} />}
      {zoomEnd && <p class="warn small" role="status">{zoomEnd === 'big' ? 'This is the biggest image the lens makes from here. For a bigger one, raise the throw distance.' : 'This is the smallest image the lens makes from here. For a smaller one, lower the throw distance.'}</p>}
      <dl class="readonly">
        {!hit && <><dt>Throw distance</dt><dd>Not aimed at a surface</dd></>}
        {img && <><dt>Image</dt><dd>{fmtLens([img.width, img.height])}</dd>
          {lim && <><dt>Maker's diagonal</dt><dd class={outside ? 'warn' : ''}>{Math.round(lim[0] / 0.0254)}–{inches(lim[1])}</dd></>}</>}
        <dt>Pixels</dt><dd>{p.resX} × {p.resY}</dd>
      </dl>
      <Focus p={p} depth={depth} set={(focus) => set('Focus distance', { focus })} />
      {outside && lim && <p class="warn small" role="status">{outside === 'big'
        ? `Bigger than the largest image the maker gives for this lens (${inches(lim[1])}, ${fmtLen(lim[1])} diagonal): it may not focus sharply and will look dim. Move closer or zoom in.`
        : `Smaller than the smallest image the maker gives for this lens (${inches(lim[0])}, ${fmtLen(lim[0])} diagonal): it may not focus. Move further away or zoom out.`}</p>}
    </Group>
    <Position x={p} onCommit={(v) => set('Move', { position: v })}><NodalFields p={p} /></Position>
    <Group title="Aim / Rotation">
      <AimLock list={[p]} />
      <div class="xyz">
        <Num label="Pan" unit="°" digits={1} reset={0} value={deg(p.pan)} onCommit={(v) => turn({ pan: rad(v) })} />
        <Num label="Tilt" unit="°" digits={1} reset={0} value={deg(p.tilt)} onCommit={(v) => turn({ tilt: rad(v) })} />
        <Num label="Roll" unit="°" digits={1} reset={0} value={deg(p.roll)} onCommit={(v) => turn({ roll: rad(v) })} />
      </div>
      <p class="muted small">Tip: hold Alt (⌥) and click a surface to aim the selected projector there.</p>
      <Sub title="Image centre">
      <p class="muted small">{hit ? <>The <b>+</b> on the surface: {fmtLens(toUp(hit.point), ', ')}</> : 'Not aimed at a surface.'}</p>
      {p.aimLock && <>
        <Vec sub label="Locked to" reset={null} v={p.aimLock} onCommit={(v) => edit<Projector>(p.id, 'Move aim lock', (x) => { x.aimLock = v; })} />
        <p class="muted small">{ancestors(app.store.project.value, p).some(isEffector) ? 'Move the projector: it keeps aiming here. The array takes this point along, and each copy has its own.' : 'Move the projector anywhere: it keeps aiming here.'}</p>
      </>}
      </Sub>
    </Group>
    <Group title="Light">
      <div class="xyz">
        <Num label="Lumens" step={100} digits={0} reset={model?.lumens} value={p.lumens} onCommit={(v) => set('Lumens', { lumens: Math.max(1, v) })} />
        <label class="f"><span>Colour</span><input type="color" class="swatch" value={p.color} onChange={(e) => set('Colour', { color: e.currentTarget.value })} /></label>
        <label class="f"><span>Body colour</span><input type="color" class="swatch" value={p.bodyColor ?? p.color} onChange={(e) => set('Body colour', { bodyColor: e.currentTarget.value })} /></label>
      </div>
    </Group>
    <MirrorFields list={[p]} />
    <PatternPicker ids={[p.id]} value={p.pattern ?? ''} />
    <div class="actions">
      <label class="check"><input type="checkbox" checked={p.visible !== false} onChange={() => app.actions.toggleEnabled([p.id])} /> On</label>
      <button class="btn" onClick={() => vp.setView({ lens: p.id })}>Look through lens</button>
      {p.visible !== false && <button class="btn" data-help="warp" onClick={() => openWarp(p.id)}>Warp preview…</button>}
    </div>
  </>;
}

// Stack (model/stack.ts), at the end of the Projector section: more of the same projector on this image. Several selected: each becomes a stack of its own.
export function StackFields({ ids, image }: { ids: string[]; image?: { width: number; height: number } | null }) {
  const list = app.store.project.value.projectors.filter((x) => ids.includes(x.id)), p = list[0], s = list.every((x) => x.stack) ? p.stack : undefined, least = minGap(p), oneSide = same(list, (x) => x.stack?.side);
  const set = (label: string, patch: Partial<ProjectorStack>) => app.store.commit(label, (d) => {
    for (const x of d.projectors) if (ids.includes(x.id)) { const n = { ...(x.stack ?? DEFAULT_STACK), ...patch }; if (n.units > 1) x.stack = n; else { delete x.stack; continue; }
      x.clearance ??= clearanceOf(x); // older files: from the library
    }
  });
  const shifts = s && image && list.length === 1 ? unitShifts(p, image) : [];
  const pct = (v: number) => `${(+v.toFixed(0) || 0)} %`; // || 0: no "-0"
  return <Sub title="Stack">
    <div class="xyz two">
      <Num label="Projectors in the stack" digits={0} reset={1} min={1} {...shared(list, (x) => x.stack?.units ?? 1)} onCommit={(v) => set('Stack', { units: Math.max(1, Math.round(v)) })} />
      {s && <Num label="Gap between cases" unit="m" min={0} reset={stackGap({ ...p, stack: { ...s, gap: undefined } })} {...shared(list, stackGap)} onCommit={(v) => { if (least !== null && v < least - 1e-6) toast(`Set to ${fmtLen(least)}: the clearance the maker asks for here`); set('Stack gap', { gap: Math.max(0, v) }); }} />}
    </div>
    {s && <div class="f"><span>Others go</span><div class="seg" role="radiogroup" aria-label="Others go">
      {STACK_SIDES.map((k) => <button key={k} role="radio" aria-checked={oneSide && s.side === k} class={oneSide && s.side === k ? 'on' : ''} onClick={() => set('Stack side', { side: k })}>{k[0].toUpperCase() + k.slice(1)}</button>)}
    </div></div>}
    {s && <p class="muted small">{least === null ? 'No clearance published for these sides: check the maker\'s manual for the gap.' : <>Clearance needs at least {fmtLen(least)} between the cases, so the gap never goes below it.</>}</p>}
    {s && list.length === 1 && <p class="muted small">{s.units} × {p.lumens.toLocaleString()} = <b>{totalLumens(p).toLocaleString()} lm</b> on one image.</p>}
    {shifts.length > 0 && <>
      <table class="stack-shifts small"><thead><tr><th>Lens shift needed</th><th>H</th><th>V</th></tr></thead>
        <tbody>{shifts.map((u, i) => <tr key={i} class={u.ok ? '' : 'warn-inline'}><td>Projector {i + 1}{i ? '' : ' (this one)'}</td><td>{pct(u.h)}</td><td>{pct(u.v)}</td></tr>)}</tbody></table>
      {shifts.some((u) => !u.ok) && <p class="warn small">The marked projectors need more shift than the lens has. Tilt or warp them on site, close the gap, or stack another way.</p>}
    </>}
  </Sub>;
}

// Fold mirror (model/fold.ts): a plate in front of the lens that bounces the beam; analysis follows the folded beam.
function MirrorFields({ list }: { list: Projector[] }) {
  const every = (label: string, patch: (x: Projector) => Partial<FoldMirror> | null) => app.store.commit(label, (d) => {
    for (const x of d.projectors) if (list.some((y) => y.id === x.id)) { const n = patch(x); if (n) x.mirror = { ...(x.mirror ?? DEFAULT_MIRROR), ...n }; }
  });
  const set = (label: string, patch: Partial<FoldMirror>) => every(label, () => patch), of = (get: (m: FoldMirror) => number) => shared(list, (x) => get(x.mirror!));
  const all = list.every((x) => x.mirror?.on), some = list.some((x) => x.mirror?.on), past = all ? list.filter((x) => beamOnPlate(x)?.ok === false).length : 0;
  return <Group title={list.length > 1 ? `Fold mirror (${list.length} projectors)` : 'Fold mirror'}>
    <label class="check"><input type="checkbox" checked={all} indeterminate={some && !all} onChange={(e) => set('Fold mirror', { on: e.currentTarget.checked })} /> Mirror in front of the lens</label>
    {all && <>
      <div class="xyz">
        <Num label="Distance" unit="m" digits={2} min={0.01} reset={DEFAULT_MIRROR.distance} {...of((m) => m.distance)} onCommit={(v) => set('Mirror distance', { distance: Math.max(0.01, v) })} />
        <Num label="Mirror tilt" unit="°" digits={1} reset={deg(DEFAULT_MIRROR.tilt)} {...of((m) => deg(m.tilt))} onCommit={(v) => set('Mirror tilt', { tilt: rad(v) })} />
        <Num label="Mirror turn" unit="°" digits={1} reset={deg(DEFAULT_MIRROR.turn)} {...of((m) => deg(m.turn))} onCommit={(v) => set('Mirror turn', { turn: rad(v) })} />
      </div>
      <div class="xyz">
        <Num label="Plate width" unit="mm" digits={0} reset={DEFAULT_MIRROR.width * 1000} min={10} {...of((m) => m.width * 1000)} onCommit={(v) => set('Plate width', { width: Math.max(0.01, v / 1000) })} />
        <Num label="Plate height" unit="mm" digits={0} reset={DEFAULT_MIRROR.height * 1000} min={10} {...of((m) => m.height * 1000)} onCommit={(v) => set('Plate height', { height: Math.max(0.01, v / 1000) })} />
        <Num label="Reflectivity" unit="%" digits={0} reset={DEFAULT_MIRROR.reflect * 100} min={1} {...of((m) => m.reflect * 100)} onCommit={(v) => set('Reflectivity', { reflect: Math.min(1, Math.max(0.01, v / 100)) })} />
      </div>
      {past > 0 && <p class="warn small">{list.length > 1 && `On ${past} of ${list.length}: `}The beam runs past the plate (red). Fit the plate to the beam, move it closer, or tilt it less.</p>}
      <div class="actions"><button class="btn" onClick={() => every('Fit plate to beam', fitPlate)}>Fit plate to beam</button></div>
      <p class="muted small">45° tilt folds the beam 90°. Brightness drops by the reflectivity (an estimate). Light lands only past the mirror and through the plate. The image comes off the mirror reversed: set the projector to rear / mirror mode on site.</p>
    </>}
  </Group>;
}

// Size as read with the chosen units, next to a scale reference toggle: wrong units show as a silly size.
function ModelSize({ s, box }: { s: Surface; box: () => THREE.Box3 | null }) {
  const [size, setSize] = useState<string>('');
  const units = s.model?.units, up = s.model?.upAxis;
  useEffect(() => {
    let live = true;
    app.vp.sync.whenLoaded().then(() => requestAnimationFrame(() => {
      const b = box();
      if (live) setSize(b && !b.isEmpty() ? fmtLens(sizeToUp(b.getSize(new THREE.Vector3()).toArray() as Vec3)) : '');
    }));
    return () => { live = false; };
  }, [s.id, units, up, s.params]);
  const ref = app.vp.scaleRef.value;
  return <>
    <div class="f"><span>Size (W × D × H)</span><strong>{size || '…'}</strong></div>
    <div class="f"><span>Size reference beside it</span>
      <div class="seg" role="radiogroup" aria-label="Size reference">
        {([['off', 'None'], ['person', 'Person'], ['cube', 'Box'], ['car', 'Car'], ['all', 'All']] as const).map(([k, n]) =>
          <button key={k} role="radio" aria-checked={ref === k} class={ref === k ? 'on' : ''} onClick={() => { app.vp.scaleRef.value = k; }}>{n}</button>)}
      </div></div>
  </>;
}

// Sizes and scale factor of any surface or model. Linked (the default): changing one changes the others in proportion.
// Shown Z up: W = data x, D = data z, H = data y.
const UP_AXIS = [0, 2, 1];
function DoorFields({ s, walls }: { s: Surface; walls: Surface[] }) {
  const wall = hostWall(walls, s), p = s.params;
  const set = (label: string, k: string, v: number) => edit<Surface>(s.id, label, (x) => { x.params[k] = v; });
  const place = (label: string, id: string, x = 0, y = 0) => app.store.commit(label, (d) => { const w = d.surfaces.find((q) => q.id === id), me = d.surfaces.find((q) => q.id === s.id); if (w && me) putInWall(me, w, x, y); });
  const at = wall && alongWall(s, wall);
  return <>
    <div class="xyz"><Num label="Door width" unit="m" min={0.2} reset={DEFAULT_PARAMS.door.width} value={p.width} onCommit={(v) => set('Door width', 'width', v)} />
      <Num label="Door height" unit="m" min={0.2} reset={DEFAULT_PARAMS.door.height} value={p.height} onCommit={(v) => set('Door height', 'height', v)} />
      <Num label="Open by" unit="°" digits={0} min={0} max={180} reset={DEFAULT_PARAMS.door.angleDeg} value={p.angleDeg} onCommit={(v) => set('Open the door', 'angleDeg', v)} /></div>
    <label class="f"><span>In wall</span><select class="field" value={wall?.id ?? ''} onChange={(e) => place('Door in wall', e.currentTarget.value)}>
      {!wall && <option value="">Free-standing</option>}{walls.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
    {wall && at && <Num label="From the wall's middle" unit="m" reset={0} value={at[0]} onCommit={(v) => place('Move door', wall.id, v, at[1])} />}
    <label class="check"><input type="checkbox" checked={!!p.hinge} onChange={(e) => set('Hinge side', 'hinge', e.currentTarget.checked ? 1 : 0)} /> Hinge on the other side</label>
    <label class="check"><input type="checkbox" checked={!!p.swing} onChange={(e) => set('Opening side', 'swing', e.currentTarget.checked ? 1 : 0)} /> Opens the other way</label>
    {!wall && <p class="muted small">Not in a wall. Pick one, or drag the door onto it, and it cuts its opening there.</p>}
  </>;
}
function ScreenFields({ s }: { s: Surface }) {
  const p = s.params, m = (v: number) => fmtLen(v);
  return <Group title="Geometry">
    <label class="f"><span>Screen size</span><select class="field" value={s.screen ?? ''} onChange={(e) => { const z = screenById(e.currentTarget.value); if (z) edit<Surface>(s.id, 'Screen size', (x) => { const own = x.gain !== undefined && !x.fabric && x.gain; Object.assign(x, screenFields(z, x.fabric)); if (own) { x.gain = own; delete x.fabric; } }); }}>
      {!screenById(s.screen) && <option value={s.screen ?? ''}>{s.screen ?? 'Own size'}</option>}
      {SCREENS.map((x) => <optgroup key={x.name} label={x.name}>{x.sizes.map((z) => <option key={z.id} value={z.id}>{z.label} · {z.aspect}</option>)}</optgroup>)}</select></label>
    <p class="muted small">Image area {m(p.width)} × {m(p.height)}. Black border: sides {m(p.side)}, top {m(p.top)}, bottom {m(p.bottom)}. Case {m(p.caseLength)} long; its top is {m(s.position[1] + p.height + p.top + p.bottom + p.caseHeight)} above the floor.</p>
    <p class="muted small">Only the white image area takes light. The maker's sheet is linked in the Library.</p>
  </Group>;
}
function GeometryFields({ s }: { s: Surface }) {
  const set = (label: string, fn: (x: Surface) => void) => edit<Surface>(s.id, label, fn);
  const linked = !s.unlinked, k = s.scale ?? [1, 1, 1];
  const [base, setBase] = useState<Vec3 | null>(null); // the model's size before scaling, along its own axes
  useEffect(() => {
    if (!s.model) return;
    let live = true;
    app.vp.sync.whenLoaded().then(() => requestAnimationFrame(() => {
      const root = app.vp.sync.objectFor(s.id);
      if (!root || !live) return;
      root.updateMatrixWorld(true);
      const inv = root.matrixWorld.clone().invert(), b = new THREE.Box3(), m = new THREE.Matrix4(); // root space before its own scale
      root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (!g || o === root) return; g.boundingBox ?? g.computeBoundingBox(); b.union(g.boundingBox!.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); });
      if (!b.isEmpty()) setBase(b.getSize(new THREE.Vector3()).toArray() as Vec3);
    }));
    return () => { live = false; };
  }, [s.id, s.model?.units, s.model?.upAxis, s.model?.assetId]);
  const setScale = (a: number, v: number) => set('Scale', (x) => {
    const c = [...(x.scale ?? [1, 1, 1])] as Vec3, r = Math.max(1e-4, v) / c[a];
    if (linked) for (let i = 0; i < 3; i++) c[i] *= r; else c[a] = Math.max(1e-4, v);
    x.scale = c;
  });
  const resizeParam = (key: string, n: number) => set(key === 'angleDeg' && s.kind === 'dome' ? 'Slice' : 'Resize', (x) => {
    n = key === 'angleDeg' ? Math.min(360, Math.max(1, n)) : Math.max(0.01, n);
    if (!linked || key === 'angleDeg') { x.params[key] = n; return; }
    const sizes = Object.keys(x.params).filter((j) => j !== 'angleDeg');
    const r = Math.max(n / x.params[key], ...sizes.map((j) => 0.01 / x.params[j])); // the smallest side stops all of them at 1 cm: every key typed is an edit, and a 0 on the way must not lose the shape
    for (const j of sizes) x.params[j] *= r;
  });
  return <Group title="Geometry">
    {s.model
      ? <div class="xyz">{(['W', 'D', 'H'] as const).map((n, i) => { const a = UP_AXIS[i]; return <Num key={n} label={n} unit="m" min={0.001} disabled={!base} reset={base?.[a]}
          value={base ? base[a] * k[a] : 0} onCommit={(v) => base && setScale(a, v / base[a])} />; })}</div>
      : <div class="xyz wrap-params">{Object.entries(s.kind === 'dome' ? { ...s.params, angleDeg: s.params.angleDeg ?? 360 } : s.params).map(([key, v]) => (key === 'angleDeg'
          ? <Num key={key} label={s.kind === 'dome' ? 'Slice' : 'Arc'} unit="°" digits={1} reset={DEFAULT_PARAMS[s.kind][key]} value={v} min={1} max={360} onCommit={(n) => resizeParam(key, n)} />
          : <Num key={key} label={PARAM_LABEL[key] ?? key} unit="m" reset={DEFAULT_PARAMS[s.kind][key]} value={v} min={0.01} onCommit={(n) => resizeParam(key, n)} />))}</div>}
    <div class="xyz">{(['X', 'Y', 'Z'] as const).map((n, i) => { const a = UP_AXIS[i]; return <Num key={n} label={`Scale ${n}`} unit="%" digits={1} min={0.01} reset={100}
      value={k[a] * 100} onCommit={(v) => setScale(a, v / 100)} />; })}</div>
    <label class="check"><input type="checkbox" checked={linked} onChange={(e) => set(e.currentTarget.checked ? 'Keep proportions' : 'Unlink proportions', (x) => { x.unlinked = !e.currentTarget.checked || undefined; })} /> Keep proportions</label>
  </Group>;
}

// Choose a linked video; in the browser a video from an earlier session must be picked again.
function VideoPick({ v, onPick, onRemove }: { v: VideoRef | null | undefined; onPick: (v: VideoRef) => void; onRemove?: () => void }) {
  const pick = () => { void pickVideo().then((x) => { if (x) onPick(x); }); };
  return <div class="actions wrap">
    <button class="btn" onClick={pick}>{v && !v.ndi ? 'Replace video…' : 'Choose a video…'}</button>
    {isDesktop && <button class="btn" data-help="ndi" onClick={() => { ndiPick.value = onPick; overlay.value = 'ndi'; }}>{v?.ndi ? 'Replace NDI…' : 'NDI source…'}</button>}
    {v && onRemove && <button class="btn ghost" onClick={onRemove}>Remove</button>}
    {v && <span class="muted small">{v.name}{v.ndi ? ` · NDI, ${ndiNote(v.name)}` : videoMissing(v) ? ' · not loaded: choose it again' : ''}</span>}
  </div>;
}

// A typed value that only keeps a standard: on Enter / leaving the field it snaps, and a toast says what it became.
// Move or turn a surface; anything hanging from it (projectors on a truss) comes along.
const moveSurface = (id: string, position?: Vec3, rotation?: Vec3) => app.store.commit(rotation ? 'Rotate' : 'Move', (d) => {
  const x = findPosed(d, id)!; moveNode(d, id, rotation ? turnAboutPivot(structuredClone(x), (y) => { (y as Surface).rotation = rotation; }) : position!, rotation);
});
const cm2 = (v: number) => Math.round(v * 100) / 100;
function StdText({ label, value, onText }: { label: ComponentChildren; value: string; onText: (t: string) => void }) {
  const ref = useRef<HTMLInputElement>(null), latest = useRef(value);
  latest.current = value;
  useLayoutEffect(() => { const el = ref.current; if (el && document.activeElement !== el) el.value = value; });
  // after the edit, show what was kept (the store may have snapped it, or kept the old value)
  const change = (el: HTMLInputElement) => { onText(el.value); requestAnimationFrame(() => { if (document.activeElement !== el) el.value = latest.current; }); };
  return <label class="f"><span>{label}</span>
    <input class="field" ref={ref} defaultValue={value} onChange={(e) => change(e.currentTarget)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>;
}
// A length that only takes catalogue sizes: a typed one goes to the nearest (snap), a drag or the arrow keys go from size to size (Shift: ten at a time).
function StdLen({ label, value, snap, reset, onSet }: { label: string; value: number; snap: (m: number) => number; reset: number; onSet: (m: number) => void }) {
  const show = (m: number) => String(+(m * lenFactor()).toFixed(3)), ref = useRef<HTMLInputElement>(null), now = useRef(value), key = useRef(`std:${Math.random()}`).current;
  now.current = value;
  useLayoutEffect(() => { const el = ref.current; if (el && document.activeElement !== el) el.value = show(value); });
  const next = (dir: number) => { for (let i = 1; i <= 400; i++) { const n = snap(Math.max(0, now.current + dir * i * 0.01)); if ((n - now.current) * dir > 1e-6) return n; } return now.current; };
  const change = (el: HTMLInputElement) => {
    if (el.value !== show(now.current)) { const v = parseLen(el.value); if (v === null || v < 0 || (!v && snap(0))) toast(`${label}: type a length above 0`); else onSet(v); }
    requestAnimationFrame(() => { if (document.activeElement !== el) el.value = show(now.current); });
  };
  return <label class="f"><span class="scrub">{label} <i>{lenLabel()}</i></span>
    <input class="field" ref={ref} data-number data-whole data-reset={show(reset)} inputMode="decimal" defaultValue={show(value)} onChange={(e) => change(e.currentTarget)} onKeyUp={() => app.store.endMerge()} onKeyDown={(e) => {
      if (e.key === 'Enter') e.currentTarget.blur();
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const was = now.current; for (let i = e.shiftKey ? 10 : 1; i; i--) now.current = next(e.key === 'ArrowUp' ? 1 : -1);
      if (now.current !== was) { e.currentTarget.value = show(now.current); app.store.withMerge(key, () => onSet(now.current)); }
    }} /></label>;
}
function StdSelect({ label, value, options, onPick, size }: { label: string; value: number; options: number[]; onPick: (v: number) => void; size?: boolean }) { // size: these are lengths
  return <label class="f"><span>{label}{size && <i> {lenLabel()}</i>}</span><select class="field" value={String(value)} onChange={(e) => onPick(Number(e.currentTarget.value))}>
    {options.map((o) => <option key={o} value={String(o)}>{size ? +(o * lenFactor()).toFixed(2) : o}</option>)}</select></label>;
}

// Truss and Layher structures: every field takes only catalogue sizes (src/model/structures.ts).
function StructureFields({ s }: { s: Surface }) {
  const p = s.params, set = (label: string, fn: (x: Surface) => void) => edit<Surface>(s.id, label, fn);
  const start = DEFAULT_PARAMS[s.kind];
  const length = (key: string, label: string) => <StdLen label={label} value={p[key]} snap={snapLength} reset={start[key]} onSet={(v) => {
    const n = snapLength(v), note = snapNote(v, n, trussPieces(n));
    if (note) toast(`${label}: ${note}`);
    set(label, (x) => { x.params[key] = n; });
  }} />;
  const plate = <>
    <label class="f"><span>Base plate</span><select class="field" value={String(p.plate)} onChange={(e) => {
      const round = e.currentTarget.value === '1';
      set('Base plate', (x) => { x.params.plate = round ? 1 : 0; x.params.plateSize = snapToList(x.params.plateSize, round ? PLATES.round : PLATES.square); });
    }}><option value="0">Square</option><option value="1">Round</option></select></label>
    <StdSelect size label="Plate size" value={p.plateSize} options={p.plate === 1 ? PLATES.round : PLATES.square} onPick={(v) => set('Plate size', (x) => { x.params.plateSize = v; })} />
  </>;
  const hang = (s.kind === 'truss-line' || s.kind === 'truss-circle' || s.kind === 'truss-corner' || s.kind === 'truss-square') &&
    <Num label="Hang height" unit="m" reset={5} value={s.position[1]} min={0} onCommit={(v) => moveSurface(s.id, [s.position[0], Math.max(0, v), s.position[2]])} />;
  return <Group title="Structure">
    {s.kind === 'truss-line' && <>{length('length', 'Length')}{hang}</>}
    {s.kind === 'truss-corner' && <>
      <div class="xyz wrap-params">{CORNER_ARMS.map((k) => { const label = k[0].toUpperCase() + k.slice(1); return <StdLen key={k} label={label} value={p[k]} snap={snapArm} reset={start[k]} onSet={(v) => {
        const n = snapArm(v), note = snapNote(v, n, n ? trussPieces(n) : undefined);
        if (note) toast(`${label}: ${note}`);
        set(`${label} arm`, (x) => { x.params[k] = n; });
      }} />; })}</div>
      <p class="muted small">Truss length out of each side of the block; 0 = none.</p>
      {hang}</>}
    {s.kind === 'truss-square' && <>
      <div class="xyz">{([['width', 'Width'], ['depth', 'Depth']] as const).map(([k, label]) => <StdLen key={k} label={label} value={p[k]} snap={snapOuter} reset={start[k]} onSet={(v) => {
        const n = snapOuter(v), note = snapNote(v, n, trussPieces(n - 2 * TRUSS.size));
        if (note) toast(`${label}: ${note} + 2 corner blocks`);
        set(label, (x) => { x.params[k] = n; });
      }} />)}</div>
      <p class="muted small">Outside size, corner blocks included ({fmtLen(TRUSS.size)} each): 2 blocks + a stocked truss run per side.</p>
      {hang}</>}
    {s.kind === 'truss-circle' && <>
      <StdLen label="Diameter" value={p.diameter} snap={(v) => snapDiameter(String(v), p.diameter)} reset={start.diameter} onSet={(v) => {
        const d = snapDiameter(String(v), p.diameter);
        if (Math.abs(d - v) > 1e-6) toast(`Diameter: stocked sizes are ${DIAMETERS.join(', ')} m. Set to ${d} m.`);
        set('Diameter', (x) => { x.params.diameter = d; x.params.parts = circleParts(d, x.params.parts); });
      }} />
      {CIRCLES[p.diameter]?.length > 1
        ? <StdSelect label="Parts" value={p.parts} options={CIRCLES[p.diameter]} onPick={(v) => set('Parts', (x) => { x.params.parts = v; })} />
        : <div class="f"><span>Parts</span><strong>{circleParts(p.diameter, p.parts)}</strong></div>}
      {hang}</>}
    {s.kind === 'truss-tower' && <>{length('height', 'Height')}{plate}
      <p class="muted small">Top of the truss {fmtLen(PLATE_THICK + p.height)} above the floor.</p></>}
    {s.kind === 'goal-post' && <>{length('span', 'Span')}{length('height', 'Upright')}{plate}
      <p class="muted small">Upright truss under each 2-way corner block; top {fmtLen(PLATE_THICK + p.height + TRUSS.size)} above the floor.</p></>}
    {s.kind === 'scaffold-tower' && <>
      <div class="xyz">
        {([['width', 'W', 'Tower width'], ['depth', 'D', 'Tower depth']] as const).map(([k, label, undo]) => <StdLen key={k} label={label} value={p[k]} snap={(v) => snapToList(v, LAYHER.bays)} reset={start[k]} onSet={(v) => {
          const n = snapToList(v, LAYHER.bays), note = snapNote(v, n); if (note) toast(`${label}: ${note} (Layher bays ${LAYHER.bays.join(', ')} m)`);
          set(undo, (x) => { x.params[k] = n; });
        }} />)}
        <StdLen label="H" value={p.height} snap={snapHeight} reset={start.height} onSet={(v) => {
          const h = snapHeight(v), note = snapNote(v, h); if (note) toast(`H: ${note} (0.5 m steps)`);
          const kept = parseLevels((s.levels ?? []).join(' '), h);
          if (kept.dropped.length) toast(`Platform levels: ${kept.dropped.join(', ')} left out, no room for the guardrail under ${h} m.`);
          set('Tower height', (x) => { x.params.height = h; x.levels = kept.levels; });
        }} />
      </div>
      <StdLen label="Wall width" value={cm2(wallBays(p) * p.width)} snap={(v) => cm2(snapBays(v, p.width) * p.width)} reset={p.width} onSet={(v) => {
        const n = snapBays(v, p.width), note = snapNote(v, cm2(n * p.width)); if (note) toast(`Wall width: ${note} (${n} × ${p.width} m bays)`);
        set('Wall width', (x) => { x.params.bays = n; });
      }} />
      <StdText label={<>Platform levels <i>{lenLabel()}</i></>} value={(s.levels ?? []).map((v) => +(v * lenFactor()).toFixed(2)).join(', ')} onText={(t) => {
        const r = parseLevels(t.replace(/\d*\.?\d+/g, (n) => String(+n / lenFactor())), p.height);
        if (r.unreadable) return toast(`Platform levels: type heights in ${lenLabel()}, e.g. ${[2, 4].map((v) => +(v * lenFactor()).toFixed(1)).join(', ')}`);
        if (r.dropped.length) toast(`Platform levels: ${r.dropped.join(', ')} left out. Levels sit on 0.5 m steps, from 0.5 m to ${p.height - LAYHER.guard} m (1 m guardrail above).`);
        set('Platform levels', (x) => { x.levels = r.levels; });
      }} />
      <StdSelect size label="Deck width" value={p.deck} options={LAYHER.decks} onPick={(v) => set('Deck width', (x) => { x.params.deck = v; })} />
      <p class="muted small">W is one bay; Wall width repeats bays side by side ({wallBays(p)} now). H and platform levels count from the top of the base jacks ({fmtLen(LAYHER.jack)} above the floor).</p>
    </>}
    <p class="muted small">Catalogue standards only.</p>
    <div class="f"><span>Pieces</span></div>
    <ul class="pieces muted small">{pieceList(s).map((x) => <li key={x.name}>{x.count} × {x.name}</li>)}</ul>
    <p class="muted small">Catalogue sizes for planning. No load check: the rigger signs the structure off.</p>
  </Group>;
}

// Content of a surface, or of every part of an imported model at once (its group is selected): one image follows the UV map across all parts.
function ContentFields({ ss }: { ss: Surface[] }) {
  const s = ss[0], project = app.store.project.value, ids = new Set(ss.map((x) => x.id));
  const set = (label: string, fn: (x: Surface) => void) => app.store.commit(label, (d) => { for (const x of d.surfaces) if (ids.has(x.id)) fn(x); });
  return (
  <Group title="Content">
    <p class="muted small">{ss.length > 1 ? `Your projection content on all ${ss.length} parts, placed by the UV map made for the model.` : s.kind === 'model' ? 'Your projection content, placed by the UV map made for the model.' : 'Your projection content, placed on this surface.'} It shows only where a projector with <b>Surface content</b> as its Image lights it (Coverage).</p>
    <VideoPick v={s.video} onPick={(v) => set('Surface video', (x) => { x.video = v; delete x.image; delete x.pattern; })} onRemove={() => set('Remove content', (x) => { delete x.video; delete x.image; })} />
    <div class="actions wrap">
      <button class="btn" onClick={() => pickImage().then((a) => {
        if (!a) return;
        const id = newId('img'); app.store.commit('Surface image', (d) => {
          d.assets[id] = a;
          for (const x of d.surfaces) if (ids.has(x.id)) { x.image = id; delete x.video; delete x.pattern; }
        });
      })}>{s.image ? 'Replace image…' : 'Choose an image…'}</button>
      {s.image && <><button class="btn ghost" onClick={() => set('Remove content', (x) => { delete x.image; })}>Remove image</button>
        <span class="muted small">{project.assets[s.image]?.fileName}</span></>}
    </div>
    <PatternButton value={s.video ? 'video' : s.image ? 'image' : s.pattern ?? ''} color={s.patternColor ?? SURFACE_PATTERN_COLOUR} help="surface.pattern" />
    {!s.video && !s.image && COLOURED.has(s.pattern ?? '') && <label class="f" data-help="pattern.colour"><span>Colour</span><input type="color" class="swatch" value={s.patternColor ?? SURFACE_PATTERN_COLOUR} onChange={(e) => { const v = e.currentTarget.value; set('Pattern colour', (x) => { x.patternColor = v; }); }} /></label>}
  </Group>
  );
}

// A floor plan printed on a floor. The floor takes the picture's proportions, so typing its real width is enough.
function PlanFields({ s }: { s: Surface }) {
  const set = (label: string, fn: (x: Surface) => void) => edit<Surface>(s.id, label, fn);
  return <Group title="Floor plan">
    <div class="actions wrap">
      <button class="btn" onClick={() => app.actions.planPicture(s.id)}>{s.plan ? 'Edit picture…' : 'Choose a plan…'}</button>
      {s.plan && <><button class="btn ghost" onClick={() => set('Remove plan', (x) => { delete x.plan; delete x.planFrom; delete x.planOff; })}>Remove plan</button>
        <span class="muted small">{app.store.project.value.assets[s.plan]?.fileName}</span></>}
    </div>
    {s.plan && <label class="check"><input type="checkbox" checked={!s.planOff} onChange={(e) => { const on = e.currentTarget.checked; set(on ? 'Show plan' : 'Hide plan', (x) => { x.planOff = !on || undefined; }); }} /> Show picture</label>}
    {s.plan && !s.roomPart && <p class="muted small">Type its real width under Geometry.</p>}
  </Group>;
}

function SurfaceFields({ s }: { s: Surface }) {
  const { vp, project } = { vp: app.vp, project: app.store.project.value };
  const set = (label: string, fn: (x: Surface) => void) => edit<Surface>(s.id, label, fn);
  const box = () => { const o = vp.sync.objectFor(s.id); return o ? new THREE.Box3().setFromObject(o) : null; };
  return <>
    {s.kind === 'person' ? <PersonFields s={s} /> : <Group id="Surface" title={s.kind === 'model' ? 'Model' : 'Surface'}>
      <label class="f"><span>Name</span><input class="field" value={s.name} onChange={(e) => set('Rename', (x) => { x.name = e.currentTarget.value; })} /></label>
      {s.model && <>
        <p class="muted small">{project.assets[s.model.assetId]?.fileName}{s.model.part ? ` · ${s.model.part}` : ''}</p>
        <div class="f"><span>File units (scales the model)</span>
          <div class="seg" role="radiogroup" aria-label="File units">
            {([['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'inch'], ['ft', 'ft']] as [Units, string][]).map(([u, n]) => <button key={u} role="radio" aria-checked={s.model!.units === u} class={s.model!.units === u ? 'on' : ''}
              onClick={() => { const asset = s.model!.assetId; app.store.commit('Change units', (d) => { for (const x of d.surfaces) if (x.model?.assetId === asset) x.model.units = u; }); }}>{n}</button>)}
          </div></div>
        <div class="xyz">
          <label class="f"><span>Up axis in the file</span>
            <select class="field" value={s.model.upAxis} onChange={(e) => {
              const up = e.currentTarget.value as 'y' | 'z', asset = s.model!.assetId;
              app.store.commit('Change up axis', (d) => { for (const x of d.surfaces) if (x.model?.assetId === asset) x.model.upAxis = up; });
            }}><option value="y">Y up</option><option value="z">Z up</option></select></label>
        </div>
        <ModelSize s={s} box={box} />
      </>}
      {!isStructure(s.kind) && <LightCheck s={s} />}
      {canRear(s) && !s.noLight && <ProjectionSide s={s} />}
      {takesLight(s) && <GainFields ss={[s]} />}
    </Group>}
    {s.kind === 'floor' && <PlanFields s={s} />}
    {s.kind === 'person' ? null : isStructure(s.kind) ? <StructureFields s={s} /> : <>{s.kind === 'door' ? <Group title="Geometry"><DoorFields s={s} walls={app.store.project.value.surfaces.filter((x) => x.kind === 'wall')} /></Group> : s.kind === 'screen' ? <ScreenFields s={s} /> : <GeometryFields s={s} />}
    <ContentFields ss={[s]} /></>}
    <Position x={s} onCommit={(v) => moveSurface(s.id, v)}>
      <div class="actions">
        <button class="btn" onClick={() => { const b = box(); if (b) moveSurface(s.id, [s.position[0], s.position[1] - b.min.y, s.position[2]]); }}>Put on floor</button>
        <button class="btn" onClick={() => { const b = box(); if (b) { const c = b.getCenter(new THREE.Vector3()); moveSurface(s.id, [s.position[0] - c.x, s.position[1], s.position[2] - c.z]); } }}>Centre</button>
        <label class="check"><input type="checkbox" checked={s.visible} onChange={(e) => set(e.currentTarget.checked ? 'Show' : 'Hide', (x) => { x.visible = e.currentTarget.checked; })} /> On</label>
      </div>
      <PivotFields id={s.id} pivot={s.pivot} />
    </Position>
    <Group title="Rotation">
      <RotFields r={s.rotation} onCommit={(r) => moveSurface(s.id, undefined, r)} />
    </Group>
    <Placement ids={[s.id]} parentId={s.parentId} />
  </>;
}

// A person: which figure, how tall, and the view from their eyes.
function PersonFields({ s }: { s: Surface }) {
  const [who, pose] = s.person!.split('-'), k = s.scale?.[1] ?? 1, f = PEOPLE[s.person!];
  const set = (label: string, fn: (x: Surface) => void) => edit<Surface>(s.id, label, fn);
  const pick = (id: string) => set('Change person', (x) => { x.person = id as PersonId; });
  return <Group title="Person">
    <label class="f"><span>Name</span><input class="field" value={s.name} onChange={(e) => set('Rename', (x) => { x.name = e.currentTarget.value; })} /></label>
    {([['Figure', WHO, who, (v: string) => `${v}-${pose}`], ['Pose', POSES, pose, (v: string) => `${who}-${v}`]] as const).map(([label, list, now, id]) => <div key={label} class="f"><span>{label}</span>
      <div class="seg" role="radiogroup" aria-label={label}>{list.map(([v, n]) => <button key={v} role="radio" data-help={`person.${label.toLowerCase()}`} aria-checked={now === v} class={now === v ? 'on' : ''} onClick={() => pick(id(v))}>{n}</button>)}</div></div>)}
    <Num label="Height" unit="m" min={0.3} max={3} value={f.height * k} reset={f.height} onCommit={(v) => set('Height', (x) => { const r = Math.max(0.3, v) / f.height; x.scale = [r, r, r]; })} />
    <p class="muted small">Eyes {fmtLen(f.eye[0] * k)} above the floor{f.seat ? `, seat ${fmtLen(f.seat * k)} high` : ''}. Casts shadows; not counted as a surface to project on.</p>
    <div class="actions"><button class="btn" onClick={() => app.vp.setView({ seat: s.id })}>View from this person</button></div>
  </Group>;
}

function SeatFields({ s }: { s: Seat }) {
  const p = app.store.project.value;
  return <>
    <Group title="Seat">
      <label class="f"><span>Name</span><input class="field" value={s.name} onChange={(e) => edit<Seat>(s.id, 'Rename', (x) => { x.name = e.currentTarget.value; })} /></label>
      <Num label="Eye height" unit="m" reset={1.2} value={s.eyeHeight} onCommit={(v) => edit<Seat>(s.id, 'Eye height', (x) => { x.eyeHeight = Math.max(0, v); })} />
      <label class="check"><input type="checkbox" checked={p.settings.acuitySeatId === s.id} onChange={() => app.store.commit('Acuity seat', (d) => { d.settings.acuitySeatId = s.id; })} /> Use this seat for the Acuity map</label>
    </Group>
    <Position x={s} onCommit={(v) => edit<Seat>(s.id, 'Move', (x) => { x.position = v; })} />
    <Placement ids={[s.id]} parentId={s.parentId} />
    <div class="actions"><button class="btn" onClick={() => app.vp.setView({ seat: s.id })}>View from this seat</button></div>
  </>;
}

// The degrees of an angle drawn by hand: its first side stays, its guide follows.
const AngleField = ({ m }: { m: Measurement }) => <Num label="Measured angle" unit="°" value={Math.abs(m.arc!.deg)} min={0.1} max={360} digits={1}
  onCommit={(v) => edit<Measurement>(m.id, 'Angle', (x) => { Object.assign(x, opened(x as ArcLine, v)); delete x.bAt; })} />;
// A dotted guide left by the tape, or by an angle.
function GuideFields({ m }: { m: Measurement }) {
  const set = (label: string, fn: (x: Measurement) => void) => edit<Measurement>(m.id, label, fn), line = m.guide === 'line', angle = m.of ? app.store.project.value.measurements.find((x) => x.id === m.of) : undefined;
  return <>
    <Group id="Measurement" title="Guide">
      <label class="f"><span>Guide name</span><input class="field" value={m.label ?? ''} placeholder={m.of ? 'Angle guide' : `Guide ${formatDistance(m.a, m.b)}`} onChange={(e) => set('Rename', (x) => { x.label = e.currentTarget.value || undefined; })} /></label>
      {angle?.arc && <AngleField m={angle} />}
      {!m.of && <Num label={line ? 'Distance from the edge' : 'Tape length'} unit="m" value={Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2])} min={0.001} onCommit={(v) => set('Tape length', (x) => { x.b = atLength(x.a, x.b, v) ?? x.b; })} />}
      <div class="f inline"><span>Colour</span>
        <input type="color" aria-label="Guide colour" value={m.color ?? GUIDE_COLOR} onInput={(e) => { const c = e.currentTarget.value; app.store.withMerge(`mcol:${m.id}`, () => set('Guide colour', (x) => { x.color = c; })); }} onChange={() => app.store.endMerge()} />
        {m.color && <button class="btn ghost small" onClick={() => set('Default colour', (x) => { delete x.color; })}>Use default</button>}</div>
      <p class="muted small">{angle ? 'The second side of an angle. Move one and the other follows.' : 'Left by the Tape.'} Hide or delete all guides at once with the Guides folder in the Scene list.</p></Group>
    {!line && <Vec label="Start" reset={null} v={m.a} onCommit={(v) => set('Move start', (x) => { x.a = v; })} />}
    {!line && <Vec label="End" reset={null} v={m.b} onCommit={(v) => set('Move end', (x) => { x.b = v; })} />}
    <Placement ids={[m.id]} parentId={m.parentId} layers={false} />
  </>;
}

function MeasureFields({ m }: { m: Measurement }) {
  const set = (label: string, fn: (x: Measurement, d: Project) => void) => edit<Measurement>(m.id, label, fn), arc = !!m.arc && !m.auto;
  return <>
    <Group title="Measurement"><p class="big-number">{measureText(m)}</p>{m.auto && <p class="muted small">{m.auto.name}</p>}
      {isAngle(m) && <AngleField m={m} />}
      <label class="f"><span>Text shown (empty = the {m.arc?.angle ? 'angle' : m.arc ? 'length' : 'distance'})</span><input class="field" value={m.label ?? ''} placeholder={measureText(m)} onChange={(e) => set('Measurement text', (x) => { x.label = e.currentTarget.value || undefined; })} /></label>
      <label class="f"><span>Note (second line)</span><input class="field" value={m.note ?? ''} onChange={(e) => set('Measurement note', (x) => { x.note = e.currentTarget.value || undefined; })} /></label>
      <Num label="Text size" unit="px" reset={measureSize.value} value={m.textSize ?? measureSize.value} min={6} digits={0} onCommit={(v) => set('Text size', (x) => { if (v === measureSize.value) delete x.textSize; else x.textSize = v; })} />
      <div class="f inline"><span>Colour</span>
        <input type="color" aria-label="Dimension colour" value={colorOf(m)} onInput={(e) => { const c = e.currentTarget.value; app.store.withMerge(`mcol:${m.id}`, () => set('Dimension colour', (x) => { x.color = c; })); }} onChange={() => app.store.endMerge()} />
        {m.color && <button class="btn ghost small" onClick={() => set('Default colour', (x) => { delete x.color; })}>Use default</button>}</div>
      <p class="muted small">{isAngle(m) ? 'Angle tool: click the corner, then both sides. The handles slide the arc nearer or further; it stays between its sides.' : arc ? 'Arc length tool: click both ends, then the curve between them. Move it with the handles: it still follows the curve it measures.' : 'Measure tool: click two points. Move the whole measurement with the handles: it still follows the points it measures.'}</p></Group>
    {!arc && <Vec label="Start" reset={null} v={m.a} onCommit={(v) => set('Move start', (x, d) => { x.a = v; untieEnd(d, x, 'aAt'); })} />}
    {!arc && <Vec label="End" reset={null} v={m.b} onCommit={(v) => set('Move end', (x, d) => { x.b = v; untieEnd(d, x, 'bAt'); })} />}
    <Placement ids={[m.id]} parentId={m.parentId} layers={false} />
  </>;
}

function ProjectSettings() {
  const { store } = app;
  const p = store.project.value, all = resolveScene(p), people = all.surfaces.filter((x) => x.kind === 'person').length;
  const totals: [string, string][] = [['Projectors', `${all.projectors.length}`], ['Total light', `${all.projectors.reduce((a, x) => a + x.lumens, 0).toLocaleString('en-US')} lm`],
    ['Surfaces and models', `${all.surfaces.filter((x) => x.kind !== 'person' && !isStructure(x.kind)).length}`], ['People', `${people}`]];
  return (
    <div class="totals-block">
      <dl class="totals">{totals.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>
      <Num label="Optical efficiency" value={p.settings.efficiency} min={0.1} max={1} step={0.05} digits={3} reset={1}
        onCommit={(v) => store.commit('Efficiency', (d) => { d.settings.efficiency = Math.min(1, Math.max(0.1, v)); })} />
    </div>
  );
}

// Folds every section shut, or opens them all when none is open (Edgar).
function FoldAll({ kind }: { kind: Kind }) {
  const any = SECTIONS[kind].some((s) => isOpen(kind, s)), label = any ? 'Collapse all sections' : 'Expand all sections';
  return <button class="fold-all" data-help="inspector.foldAll" aria-label={label} title={label}
    onClick={() => setAllOpen(kind, any ? [] : [...document.querySelectorAll<HTMLElement>('.inspector [data-section]')].map((d) => d.dataset.section!))}>
    {any ? <IconCollapseAll size={14} /> : <IconExpandAll size={14} />}</button>;
}

// Every word of the search must appear in the model's brand, name or lumens ("pt-mz882", "panasonic 10000").
const modelMatch = (m: { brand: string; model: string; lumens?: number }, q: string) => {
  const hay = `${m.brand} ${m.model} ${m.lumens ?? ''} lm`.toLowerCase().replace(/[-\s]/g, '');
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w.replace(/-/g, '')));
};

// Model: one box. Typing filters a list under it at once (any part of the name, e.g. "cmz"); click or Enter picks.
export function ModelPicker({ value, currentId, onPick }: { value: string; currentId?: string; onPick: (m: ProjectorModel) => void }) {
  const [q, setQ] = useState<string | null>(null), [hi, setHi] = useState(0); // q null = closed, showing the model in use
  const found = q === null ? [] : allModels().filter((m) => modelMatch(m, q)), list = found.filter((m) => !missingFor(m)).slice(0, 200), more = missingBrands(found);
  const pick = (m?: ProjectorModel) => { if (m && m.id !== currentId) onPick(m); setQ(null); };
  return <label class="f model-picker" data-help="projector.findModel"><span>Model</span>
    <div class="combo">
      <input class="field" role="combobox" aria-expanded={q !== null} aria-autocomplete="list" placeholder="Type to search, e.g. CMZ50 or 10000"
        value={q ?? value} onFocus={(e) => { setQ(''); setHi(0); e.currentTarget.select(); }} onInput={(e) => { setQ(e.currentTarget.value); setHi(0); }}
        onBlur={() => setTimeout(() => setQ(null), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); pick(list[hi]); e.currentTarget.blur(); }
          else if (e.key === 'Escape') { setQ(null); e.currentTarget.blur(); }
        }} />
      {q !== null && <ul class="combo-list" role="listbox">
        {list.length ? list.map((m, i) => <li key={m.id} role="option" aria-selected={i === hi} class={`${i === hi ? 'hi' : ''}${m.id === currentId ? ' cur' : ''}`}
          onMouseDown={(e) => { e.preventDefault(); pick(m); (document.activeElement as HTMLElement)?.blur(); }} onMouseEnter={() => setHi(i)}>
          {m.brand} {m.model}<span class="muted small">{m.lumens.toLocaleString()} lm</span></li>) : !more.length && <li class="muted">No model matches</li>}
        {more.map((b) => <li key={b.file} class="more" onMouseDown={(e) => e.preventDefault()}><BrandLine b={b} found={!!q} /></li>)}
      </ul>}
    </div></label>;
}

export function Inspector() {
  const { store, actions } = app;
  const ids = store.selection.value;
  const all = actions.allItems();
  const item = ids.length === 1 ? all.find((x) => x.id === ids[0]) : null, kind = ids.length > 1 ? 'multi' : item ? kindOf(item) : null;
  const locked = ids.filter((id) => isLocked(store.project.value, id)); // locked: nothing changes it but Unlock (Edgar)
  return (
    <section class="panel inspector" aria-label="Inspector">
      <h3>{ids.length > 1 ? `${ids.length} selected` : item ? ('name' in item ? item.name : 'guide' in item && item.guide ? 'Guide' : 'Measurement') : store.project.value.name}{kind && <FoldAll kind={kind} />}</h3>
      {locked.length > 0 && !looking.value && <div class="locked-bar"><IconLock size={14} /><span>{ids.length > 1 ? `${locked.length} locked` : 'Locked'}</span>
        <button class="btn small" data-help="inspector.unlock" onClick={() => { actions.unlock(locked); app.refreshHandles(); }}>Unlock</button></div>}
      <SectionKind.Provider value={kind}><div class="scroll"><fieldset class="only" disabled={looking.value || locked.length > 0}>
        {!ids.length && <ProjectSettings />}
        {item && 'pan' in item && <ProjectorFields key={item.id} p={item as Projector} />}
        {item && 'params' in item && <SurfaceFields key={item.id} s={item as Surface} />}
        {item && 'type' in item && !('params' in item) && !(item as SceneNode).component && <NodeFields key={item.id} n={item as SceneNode} />}
        {item && (('type' in item && (item as SceneNode).component) || 'componentId' in item) && <CopyFields key={item.id} x={item as SceneNode | Instance} />}
        {item && 'effect' in item && <EffectorFields key={item.id} e={item as Effector} />}
        {ids.length > 1 && <MultiFields ids={ids} />}
        {item && ('params' in item || 'pan' in item || 'eyeHeight' in item || isCamera(item)) && <SelectionActions ids={ids} />}
        {item && 'eyeHeight' in item && <SeatFields key={item.id} s={item as Seat} />}
        {item && isCamera(item) && <CameraFields key={item.id} c={item} />}
        {item && 'a' in item && ((item as Measurement).guide ? <GuideFields m={item as Measurement} /> : <MeasureFields m={item as Measurement} />)}
        {ids.length > 0 && <Group id="Duplicate" title="Duplicate 1 m along">
          <DuplicateButtons />
        </Group>}
        {ids.length > 0 && <div class="actions">
          <button class="btn" onClick={actions.frameSelection}><IconFrame size={14} />Frame <kbd>F</kbd></button>
          <button class="btn danger" onClick={actions.deleteSelection}><IconTrash size={14} />Delete <kbd>⌫</kbd></button>
        </div>}
      </fieldset></div></SectionKind.Provider>
    </section>
  );
}
