import { expect, test } from 'vitest';
import { pickable } from '../src/core/platform';

test('the file picker leaves out extensions on iPad and iPhone only, where unknown types are greyed out', () => {
  const ipad = { platform: 'MacIntel', maxTouchPoints: 5 }, mac = { platform: 'MacIntel', maxTouchPoints: 0 }, touchPc = { platform: 'Win32', maxTouchPoints: 10 };
  expect(pickable('.pjx,.json', ipad)).toBe('');
  expect(pickable('.pjx,.json', { platform: 'iPhone', maxTouchPoints: 5 })).toBe('');
  expect(pickable('image/*', ipad)).toBe('image/*');
  expect(pickable('.pjx,.json', mac)).toBe('.pjx,.json');
  expect(pickable('.pjx,.json', touchPc)).toBe('.pjx,.json');
});
