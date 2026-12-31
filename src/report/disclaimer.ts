// The line in italics at the bottom of a report page whose contents are simulated, and the general one on the first page (Edgar).
// Set in Source Sans Light; the font goes inside the report, which loads nothing from outside.
import font from '@fontsource/source-sans-3/files/source-sans-3-latin-300-italic.woff2?inline';

export const DISCLAIMERS = {
  general: 'General disclaimer: this report is a computer simulation made from the 3D model and the makers’ specifications, for planning only. It is not a site measurement. Results on site can differ, so check the design on site before the installation. Trusses and scaffolds are drawn to plan the space; PJxSim does not check if they are safe. A qualified structural engineer has to approve the loads and hanging points.',
  light: 'Simulated: brightness is worked out from the projectors’ lumens, the distance and the angle. Real levels depend on the age of the projector, the lens, the surface and the ambient light.',
  contrast: 'Simulated: contrast compares the projected light with the ambient light set in the project. Measure the ambient light on site at show time.',
  pixels: 'Simulated: pixel sizes come from the 3D model and the lens settings. The real size changes with the final position, zoom and warp.',
  place: 'Simulated: positions, distances and coverage come from the 3D model, not from a site survey. Measure them on site before the installation.',
  lens: 'Simulated: zoom, shift and focus are worked out from the 3D model and the makers’ sheets. Check them on the real surface.',
  figures: 'Simulated: the light, coverage and pixel figures are worked out from the 3D model and the makers’ specifications. Measure them on site.',
  pictures: 'Simulated: the pictures are made from the 3D model. Real colours and brightness will look different.',
};
export type Simulated = keyof typeof DISCLAIMERS;
export const disclaimer = (k?: Simulated) => (k ? `<em class="sim-note">${DISCLAIMERS[k]}</em>` : '');
export const DISCLAIMER_CSS = `@font-face { font-family: 'Report Light'; font-style: italic; font-weight: 300; src: url(${font}) format('woff2'); } .sim-note { font: italic 300 8.5pt/1.35 'Report Light', system-ui, sans-serif; }`;
