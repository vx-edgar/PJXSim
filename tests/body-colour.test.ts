import { test, expect } from 'vitest';
import { createProjector, BODY_COLOUR } from '../src/model/projector';

test('new projectors have a grey body, whatever colour marks them', () => {
  const two = [createProjector({ color: '#3fb6ff' }), createProjector()];
  for (const p of two) expect(p.bodyColor).toBe(BODY_COLOUR);
  expect(two[0].color).toBe('#3fb6ff');
});
