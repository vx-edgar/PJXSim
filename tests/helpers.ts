import { expect } from 'vitest';
export const near = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b), `expected ${b}, got ${a}`).toBeLessThanOrEqual(tol);
