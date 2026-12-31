// The floor grid as drawn, in metres: whole squares, as many on each side of 0,0, so a line always runs through the middle.
// shortcut: at most 2000 squares across, so a typing mistake cannot freeze the view; raise it if someone needs a finer grid that wide.
export function floorGrid(cell: number, size: number): { size: number; squares: number } {
  const c = cell > 0 ? cell : 1, squares = 2 * Math.min(1000, Math.max(1, Math.round((size > 0 ? size : 60) / c / 2)));
  return { size: squares * c, squares };
}
