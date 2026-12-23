// rgba pixels of a logo; true when it is see-through and over a quarter of what is drawn is black or nearly so.
export function isBlackLogo(px: ArrayLike<number>) {
  let clear = 0, drawn = 0, black = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) { clear++; continue; }
    drawn++;
    if ((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255 < 0.3) black++;
  }
  return clear > (clear + drawn) * 0.02 && black > drawn * 0.25;
}
