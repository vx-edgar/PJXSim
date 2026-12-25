import { describe, it, expect } from 'vitest';
import { hoverValue } from '../src/viewer/hover';
import { blendWeight, luxAt, pixelSizeAt } from '../src/model/photometry';
import { createProjector } from '../src/model/projector';
import type { Vec3 } from '../src/model/types';
import { near } from './helpers';

const at = (x: number, z = 5) => createProjector({ position: [x, 1, z], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.5 });
const a = at(-1), b = at(0.5, 4), P: Vec3 = [0, 1, 0], N: Vec3 = [0, 0, 1], s = { efficiency: 1 }, open = () => false;
const L = (x: typeof a) => luxAt(x, P, N, 1), w = (x: typeof a) => blendWeight(x, P);

describe('hoverValue', () => {
  it('one projector: its own light and pixel', () => { const v = hoverValue([a], P, N, s, open)!; near(v.lux, L(a)); near(v.pitch, pixelSizeAt(a, P, N)!); expect(v.lux).toBeGreaterThan(0); });
  it('two: added up, or shared by the blend', () => {
    near(hoverValue([a, b], P, N, s, open)!.lux, L(a) + L(b));
    near(hoverValue([a, b], P, N, { ...s, blend: true }, open)!.lux, (w(a) * L(a) + w(b) * L(b)) / (w(a) + w(b)));
  });
  it('a shadowed projector gives no light but keeps its share of the blend', () => {
    const only = (x: typeof a) => x === a;
    near(hoverValue([a, b], P, N, s, only)!.lux, L(b)); near(hoverValue([a, b], P, N, { ...s, blend: true }, only)!.lux, w(b) * L(b) / (w(a) + w(b)));
    expect(hoverValue([a, b], P, N, s, () => true)).toBeNull();
  });
  it('the finest pixel wins', () => { const v = hoverValue([a, b], P, N, s, open)!; near(v.pitch, Math.min(pixelSizeAt(a, P, N)!, pixelSizeAt(b, P, N)!)); });
  it('nothing where no light lands', () => { expect(hoverValue([a], [50, 1, 0], N, s, open)).toBeNull(); expect(hoverValue([], P, N, s, open)).toBeNull(); });
  it('a rear-projection screen is lit when seen from the side away from the projector', () => {
    const seen: Vec3 = [0, 0, -1], back = createProjector({ ...at(0, -5), pan: Math.PI });
    expect(hoverValue([a], P, seen, s, open)).toBeNull();
    near(hoverValue([a], P, seen, s, open, true)!.lux, L(a));
    near(hoverValue([a, back], P, seen, s, open, true)!.lux, L(a) + luxAt(back, P, seen, 1)); // one on each side
  });
});
