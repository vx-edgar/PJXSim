import { expect, test } from 'vitest';
import { webSize } from '../src/share/small-video';

test('a video for the web has at most the pixels of Full HD, in its own shape and even numbers', () => {
  expect(webSize(3840, 2160)).toEqual({ width: 1920, height: 1080 });
  expect(webSize(2160, 3840)).toEqual({ width: 1080, height: 1920 });
  expect(webSize(7680, 1080)).toEqual({ width: 3840, height: 540 });
  expect(webSize(1280, 720)).toEqual({ width: 1280, height: 720 }); // never bigger
  expect(webSize(641, 359)).toEqual({ width: 642, height: 360 });
  expect(webSize(20000, 100)).toEqual({ width: 3840, height: 20 });
});
