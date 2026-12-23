// Start-from presets: surfaces sized in metres. Walls face +Z at the origin unless turned.
import type { SceneNode, Surface } from '../model/types';
import { createSurface } from '../model/project';
import { ROOM_PARTS, PART_NAME, roomPart } from '../model/room';
import { newId } from '../core/ids';

export type PresetKind = 'flat' | 'curved' | 'dome' | 'room' | 'building';
export const PRESET_DIMS: Record<PresetKind, Record<string, number>> = {
  flat: { width: 10, height: 4 },
  curved: { radius: 8, angleDeg: 120, height: 4 },
  dome: { radius: 8 },
  room: { width: 12, depth: 9, height: 4 },
  building: { width: 20, depth: 12, height: 10 },
};

export const PRESET_NAMES: Record<PresetKind, string> = { flat: 'Flat wall', curved: 'Curved screen', dome: 'Dome', room: 'Room', building: 'Building' };
export function buildPreset(kind: PresetKind, d: Record<string, number>): Surface[] {
  switch (kind) {
    case 'flat': return [createSurface('wall', { name: 'Screen wall', params: { width: d.width, height: d.height } })];
    case 'curved': return [createSurface('curved', { name: 'Curved screen', params: { radius: d.radius, angleDeg: d.angleDeg, height: d.height } })];
    case 'dome': return [createSurface('dome', { name: 'Dome', params: { radius: d.radius } })];
    case 'building': return [
      createSurface('box', { name: 'Building', position: [0, 0, 0], params: { width: d.width, height: d.height, depth: d.depth } }),
      createSurface('floor', { name: 'Ground', params: { width: d.width * 3, depth: d.depth * 4 } })];
    case 'room': {
      const size = { width: d.width, depth: d.depth, height: d.height };
      return ROOM_PARTS.map((part) => createSurface(part === 'floor' ? 'floor' : 'wall', { name: PART_NAME[part], roomPart: part, ...roomPart(part, size) }));
    }
  }
}
// The anchor a set hangs from, so it moves as one; a room's also keeps its sizes.
export function presetAnchor(kind: PresetKind, d: Record<string, number>, members: Surface[]): SceneNode {
  const n: SceneNode = { id: newId('anc'), name: PRESET_NAMES[kind], type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true,
    ...(kind === 'room' && { room: { width: d.width, depth: d.depth, height: d.height } }) };
  for (const x of members) x.parentId = n.id;
  return n;
}
