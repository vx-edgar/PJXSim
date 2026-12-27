// How sharp to draw while things move. Slow frames lower the pixel ratio step by step; when that doesn't help (too many
// triangles, or a busy processor) it goes back to sharp and draws less often instead.
const SLOW = 24, STEP = 0.8, FLOOR = 0.5; // ms a frame; ratio per step; lowest share of the normal ratio

// The pixel ratio of a still view of w x h screen points. Every pixel drawn takes about 55 bytes of memory (four samples each, and depth):
// a view as big as an 8K display took 1.8 GB. So at most as many as a 4K picture has, but never fewer than the screen has points.
const MOST = 3840 * 2160;
export const stillRatio = (w: number, h: number, screen: number) => Math.max(1, Math.min(screen, 2, Math.sqrt(MOST / (w * h))));

export function createPacer() {
  let scale = 1, avg = 0, frames = 0, before = 0, slowed = false, calm = 0, giveUp = 0;
  return {
    get scale() { return scale; },
    // the shortest wait between two moving frames, ms: about 60 a second, or 30 when sharpness can't buy speed
    get gap() { return frames >= 8 && avg > SLOW && (giveUp > 0 || scale === FLOOR) ? 30 : 12; },
    // a new movement: three easy ones in a row win back a step of sharpness
    start() {
      if (frames >= 8) { calm = slowed ? 0 : calm + 1; if (giveUp) giveUp--; }
      if (calm >= 3 && scale < 1) { scale = Math.min(1, scale / STEP); calm = 0; }
      avg = 0; frames = 0; slowed = false;
    },
    // ms from one moving frame to the next
    frame(ms: number) {
      ms = Math.min(ms, frames ? avg * 2 : SLOW); // one hitch, however long, must not count as a slow card; a slow one still gets there in 8 frames
      avg = frames++ ? avg + (ms - avg) * 0.15 : ms;
      if (frames < 8 || avg <= SLOW) return;
      slowed = true;
      if (giveUp) return;
      if (scale === 1) before = avg;
      if (scale > FLOOR) { scale = Math.max(FLOOR, scale * STEP); frames = 0; }
      else if (avg > before * 0.85) { scale = 1; giveUp = 5; frames = 0; } // half the ratio, a quarter of the pixels, and no faster
    },
  };
}
