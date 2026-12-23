// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { mergeOrder, moveBeside } from '../src/ui/sections';

describe('inspector section order', () => {
  it('keeps the saved order, drops unknown titles and puts new sections after their built-in neighbour', () => {
    expect(mergeOrder(['A', 'B', 'C', 'D'])).toEqual(['A', 'B', 'C', 'D']);
    expect(mergeOrder(['A', 'B', 'C', 'D'], ['D', 'gone', 'A', 'B', 'A'])).toEqual(['D', 'A', 'B', 'C']);
    expect(mergeOrder(['new', 'A', 'B'], ['B', 'A'])).toEqual(['new', 'B', 'A']);
  });
  it('moves a section before or after another', () => {
    expect(moveBeside(['A', 'B', 'C'], 'A', 'C', false)).toEqual(['B', 'A', 'C']);
    expect(moveBeside(['A', 'B', 'C'], 'A', 'C', true)).toEqual(['B', 'C', 'A']);
    expect(moveBeside(['A', 'B', 'C'], 'C', 'A', false)).toEqual(['C', 'A', 'B']);
    expect(moveBeside(['A', 'B', 'C'], 'B', 'B', true)).toEqual(['A', 'B', 'C']);
  });
});
