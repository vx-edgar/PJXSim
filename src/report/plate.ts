// rgba pixels of the logo; true when it is see-through and over a quarter of what is drawn is too close to the page colour.
export function needsPlate(px: ArrayLike<number>, darkPage: boolean) {
  let clear = 0, drawn = 0, lost = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) { clear++; continue; }
    drawn++;
    const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    if (darkPage ? l < 0.3 : l > 0.8) lost++;
  }
  return clear > (clear + drawn) * 0.02 && lost > drawn * 0.25;
}
