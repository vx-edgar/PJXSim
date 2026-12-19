// Start-from presets: surfaces sized in metres. Walls face +Z at the origin unless turned.
import type { Surface } from '../model/types';
import { createSurface } from '../model/project';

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
      const { width: W, depth: D, height: H } = d;
      return [
        createSurface('floor', { name: 'Floor', params: { width: W, depth: D } }),
        createSurface('wall', { name: 'Back wall', position: [0, 0, -D / 2], params: { width: W, height: H } }),
        createSurface('wall', { name: 'Front wall', position: [0, 0, D / 2], rotation: [0, Math.PI, 0], params: { width: W, height: H } }),
        createSurface('wall', { name: 'Left wall', position: [-W / 2, 0, 0], rotation: [0, Math.PI / 2, 0], params: { width: D, height: H } }),
        createSurface('wall', { name: 'Right wall', position: [W / 2, 0, 0], rotation: [0, -Math.PI / 2, 0], params: { width: D, height: H } }),
      ];
    }
  }
}
