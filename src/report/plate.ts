// How a logo sits on a dark page. px = its rgba pixels, w × h.
// 'plate': black on a see-through background, so it gets a white rounded plate. 'round': it has a white background of its own, so only its corners are rounded.
// '': any other logo, used as it is.
export function onDarkPage(px: ArrayLike<number>, w: number, h: number): 'plate' | 'round' | '' {
  const drawn = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] >= 100;
  let x0 = w, x1 = -1, y0 = h, y1 = -1, count = 0, outline = 0, black = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!drawn(x, y)) continue;
    count++;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    // only what touches the page can vanish into it: black lettering inside a white badge stays readable
    if (drawn(x - 1, y) && drawn(x + 1, y) && drawn(x, y - 1) && drawn(x, y + 1)) continue;
    outline++;
    const i = (y * w + x) * 4;
    if (Math.max(px[i], px[i + 1], px[i + 2]) < 100) black++; // every channel low: pure red or blue is a colour, not black
  }
  if (!count) return '';
  // a filled rectangle (a see-through rim or rounded corners allowed) has its own background: is that white?
  if (count >= (x1 - x0 + 1) * (y1 - y0 + 1) * 0.95) {
    let edge = 0, white = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x > x0 + 1 && x < x1 - 1 && y > y0 + 1 && y < y1 - 1) || !drawn(x, y)) continue;
      const i = (y * w + x) * 4;
      edge++;
      if (Math.min(px[i], px[i + 1], px[i + 2]) >= 230) white++;
    }
    if (white >= edge * 0.7) return 'round'; // some of the logo may run to the edge
  }
  if (count === w * h) return ''; // solid black or coloured background: as it is
  return black >= outline * 0.15 ? 'plate' : '';
}
