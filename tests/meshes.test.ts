import { describe, it, expect } from 'vitest';
import { addMeshes, packedMeshes } from '../src/library/meshes';

describe('library meshes', () => {
  it('hands out the stored form of the meshes asked for, and skips unknown ones', () => {
    const a = { q: 1, p: '', i: '' }; addMeshes({ a, b: { q: 2, p: '', i: '' } });
    expect(packedMeshes(['a', 'zz'])).toEqual({ a });
  });
});
