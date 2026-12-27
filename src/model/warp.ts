// Helpers of the warp preview (ui/WarpPreview.tsx): the content as a flat picture, and a grid size that suits the image.
import type { Projector, Surface } from './types';

// The content a projector would show unwarped: that of the surface its middle lands on, else of the first that has any.
export function flatContent(surfaces: Surface[], hitId?: string): Partial<Projector> | null {
  const has = (s: Surface) => s.visible && !!(s.video || s.image || s.pattern);
  const s = surfaces.find((x) => x.id === hitId && has(x)) ?? surfaces.find(has);
  if (!s) return null;
  if (s.video) return { pattern: 'video', patternOptions: { video: s.video } };
  if (s.image) return { pattern: 'image', patternOptions: { imageAssetId: s.image } };
  return { pattern: s.pattern, patternOptions: s.patternColor ? { color: s.patternColor } : undefined };
}

// About ten squares across an image of this width, in a round number of metres.
export const gridSize = (width: number) => [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].find((g) => width / g <= 14) ?? 20;
