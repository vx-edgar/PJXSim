// People standing or sitting in the scene: which figures there are, where their eyes are, and how much detail each needs.
// The figures' meshes load from public/library/people (scene/people.ts); the project only stores which one it is.
import { Euler, Vector3 } from 'three';
import type { Project, Surface, Vec3 } from './types';
import { resolveScene } from './scene';

export const WHO = [['man', 'Man'], ['woman', 'Woman'], ['child', 'Child']] as const;
export const POSES = [['standing', 'Standing'], ['seated', 'Seated']] as const;
export type PersonId = `${(typeof WHO)[number][0]}-${(typeof POSES)[number][0]}`;
// metres, measured on the figures: total height, eye height and how far the eyes sit in front of the middle, seat height
export const PEOPLE: Record<PersonId, { height: number; eye: [number, number]; seat?: number }> = {
  'man-standing': { height: 1.81, eye: [1.68, 0.15] }, 'man-seated': { height: 1.37, eye: [1.24, 0.14], seat: 0.43 },
  'woman-standing': { height: 1.71, eye: [1.57, 0.14] }, 'woman-seated': { height: 1.32, eye: [1.2, 0.12], seat: 0.38 },
  'child-standing': { height: 1.23, eye: [1.14, 0.12] }, 'child-seated': { height: 0.93, eye: [0.84, 0.11], seat: 0.27 },
};
export const personName = (id: PersonId) => { const [w, p] = id.split('-'); return `${WHO.find((x) => x[0] === w)![1]}, ${p}`; };

export type Detail = 'near' | 'mid' | 'far';
// How tall the figure is drawn decides how much of it is worth drawing.
export const detailFor = (pixelsTall: number): Detail => (pixelsTall > 300 ? 'near' : pixelsTall > 110 ? 'mid' : 'far');

const spin = (s: Surface, v: Vec3) => new Vector3(...v).applyEuler(new Euler(...s.rotation, 'XYZ'));
// Where a seat's or a person's eyes are; a person also looks the way they face.
export function eyesOf(p: Project, id: string): { eye: Vec3; dir?: Vec3 } | undefined {
  const seat = p.seats.find((s) => s.id === id);
  if (seat) return { eye: [seat.position[0], seat.position[1] + seat.eyeHeight, seat.position[2]] };
  const s = resolveScene(p).surfaces.find((x) => x.id === id && x.kind === 'person');
  if (!s) return;
  const k = s.scale ?? [1, 1, 1], [y, z] = PEOPLE[s.person!].eye;
  return { eye: spin(s, [0, y * k[1], z * k[2]]).add(new Vector3(...s.position)).toArray() as Vec3, dir: spin(s, [0, 0, 1]).toArray() as Vec3 };
}
// Everyone whose eyes the view can take: seats, then people.
export const viewers = (p: Project) => [...p.seats, ...p.surfaces.filter((s) => s.kind === 'person')];
