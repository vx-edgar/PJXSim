// The ready-made room (floor + four walls hanging from an anchor that knows its sizes) and doors that open a wall.
import { Matrix4, Vector3 } from 'three';
import { copyMatrix, matrixOf, descendants, setPose } from './scene';
import { createSurface } from './project';
import type { Project, RoomPart, RoomSize, Surface, Vec3 } from './types';

export const ROOM_PARTS: RoomPart[] = ['floor', 'back', 'front', 'left', 'right'];
export const PART_NAME: Record<RoomPart, string> = { floor: 'Floor', back: 'Back wall', front: 'Front wall', left: 'Left wall', right: 'Right wall' };

// Where each part stands in the room's own axes, and its sizes. Walls face inwards.
export function roomPart(part: RoomPart, { width: W, depth: D, height: H }: RoomSize): { position: Vec3; rotation: Vec3; params: Record<string, number> } {
  switch (part) {
    case 'floor': return { position: [0, 0, 0], rotation: [0, 0, 0], params: { width: W, depth: D } };
    case 'back': return { position: [0, 0, -D / 2], rotation: [0, 0, 0], params: { width: W, height: H } };
    case 'front': return { position: [0, 0, D / 2], rotation: [0, Math.PI, 0], params: { width: W, height: H } };
    case 'left': return { position: [-W / 2, 0, 0], rotation: [0, Math.PI / 2, 0], params: { width: D, height: H } };
    case 'right': return { position: [W / 2, 0, 0], rotation: [0, -Math.PI / 2, 0], params: { width: D, height: H } };
  }
}

const fullMatrix = (s: Surface) => matrixOf(s).multiply(new Matrix4().makeScale(...(s.scale ?? [1, 1, 1]).map((k, i) => k * (s.flip?.[i] ?? 1)) as Vec3));
const NEAR = 0.15; // a door this close to a wall's face, and square to it, stands in that wall (m)

// The opening a door cuts in a wall, in the wall's own metres [left, right, bottom, top]; null when it doesn't stand in it.
export function doorHole(wall: Surface, door: Surface): [number, number, number, number] | null {
  const m = fullMatrix(wall).invert().multiply(fullMatrix(door)), w = door.params.width / 2, h = door.params.height;
  const c = [[-w, 0], [w, 0], [w, h], [-w, h]].map(([x, y]) => new Vector3(x, y, 0).applyMatrix4(m));
  if (c.some((v) => Math.abs(v.z * (wall.scale?.[2] ?? 1)) > NEAR)) return null;
  const xs = c.map((v) => v.x), ys = c.map((v) => v.y), W = wall.params.width / 2;
  const r: [number, number, number, number] = [Math.max(-W, Math.min(...xs)), Math.min(W, Math.max(...xs)), Math.max(0, Math.min(...ys)), Math.min(wall.params.height, Math.max(...ys))];
  return r[1] - r[0] > 1e-3 && r[3] - r[2] > 1e-3 ? r : null;
}
export const hostWall = (surfaces: Surface[], door: Surface) => surfaces.find((s) => s.kind === 'wall' && s.visible && doorHole(s, door));

// Walls with the openings of the doors standing in them; everything else comes back untouched.
export function cutDoors(surfaces: Surface[]): Surface[] {
  const doors = surfaces.filter((s) => s.kind === 'door' && s.visible);
  if (!doors.length) return surfaces;
  return surfaces.map((s) => {
    if (s.kind !== 'wall') return s;
    const holes = doors.map((d) => doorHole(s, d)).filter((h) => h !== null);
    return holes.length ? { ...s, holes } : s;
  });
}

// Stands a door in a wall, `x` metres from its middle (kept inside the wall) and `y` up.
export function putInWall(door: Surface, wall: Surface, x = 0, y = 0) {
  const k = wall.scale ?? [1, 1, 1], half = Math.max(0, (wall.params.width - door.params.width * (door.scale?.[0] ?? 1) / k[0]) / 2);
  setPose(door, matrixOf(wall).multiply(new Matrix4().makeTranslation(Math.min(half, Math.max(-half, x)) * k[0], y * k[1], 0)));
}
// How far along its wall a door stands, from the middle (m), and how high.
export function alongWall(door: Surface, wall: Surface): [number, number] {
  const v = new Vector3(...door.position).applyMatrix4(matrixOf(wall).invert()), k = wall.scale ?? [1, 1, 1];
  return [v.x / k[0], v.y / k[1]];
}

// The room's own door. Off hides it and keeps its settings; the first time, one comes in the middle of the front wall. Mutates the draft.
export const roomDoor = (p: Project, nodeId: string) => descendants(p, nodeId).find((x): x is Surface => 'params' in x && x.kind === 'door');
export function setRoomDoor(p: Project, nodeId: string, on: boolean) {
  const door = roomDoor(p, nodeId);
  if (door) { p.surfaces.find((s) => s.id === door.id)!.visible = on; return; }
  const walls = descendants(p, nodeId).filter((x): x is Surface => 'params' in x && x.kind === 'wall'), wall = walls.find((w) => w.roomPart === 'front') ?? walls[0];
  if (!on || !wall) return;
  const d = createSurface('door', { name: 'Door', parentId: wall.parentId, layerId: wall.layerId });
  putInWall(d, wall);
  p.surfaces.push(d);
}

// New sizes for a room: its floor and walls are resized and put back in place, and a door goes along with its wall. Mutates the draft.
export function resizeRoom(p: Project, nodeId: string, patch: Partial<RoomSize>) {
  const n = p.nodes.find((x) => x.id === nodeId);
  if (!n?.room) return;
  for (const [k, v] of Object.entries(patch)) if (v > 0) n.room[k as keyof RoomSize] = Math.max(0.1, v);
  const inside = new Set(descendants(p, nodeId).map((x) => x.id)), parts = p.surfaces.filter((s) => s.roomPart && inside.has(s.id));
  const doors = p.surfaces.filter((s) => s.kind === 'door').map((d) => ({ d, wall: hostWall(parts, d) })).filter((x) => x.wall)
    .map(({ d, wall }) => ({ d, wall: wall!, at: alongWall(d, wall!), turn: matrixOf(wall!).invert().multiply(matrixOf(d)).setPosition(0, 0, 0) }));
  const room = copyMatrix(n);
  for (const s of parts) {
    const at = roomPart(s.roomPart!, n.room);
    setPose(s, room.clone().multiply(matrixOf({ ...s, position: at.position, rotation: at.rotation })));
    s.params = at.params;
  }
  for (const { d, wall, at, turn } of doors) { putInWall(d, wall, ...at); setPose(d, matrixOf(d).multiply(turn)); }
}
