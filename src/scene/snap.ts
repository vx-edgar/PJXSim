import type { Vec3 } from '../model/types';
export const snapValue = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step + 0 : v); // + 0 turns -0 into 0
export const snapVec = (v: Vec3, step: number): Vec3 => [snapValue(v[0], step), snapValue(v[1], step), snapValue(v[2], step)];
export const snapAngle = (rad: number, stepDeg: number) => snapValue(rad, (stepDeg * Math.PI) / 180);
// Dragging an object itself slides it on a horizontal plane through its position (along the floor).
export const dragPlaneNormal = (): Vec3 => [0, 1, 0];
