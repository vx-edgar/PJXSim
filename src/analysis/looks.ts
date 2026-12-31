// How Coverage paints the light: one look for every projector, picked in Settings (kept per person, not in the project).
// Each look is only data; shader.ts and node-shader.ts draw them all with the same few lines.
import { Color } from 'three';

export type LookId = 'aurora' | 'soft' | 'ice' | 'lagoon' | 'glow' | 'blueprint' | 'hologram' | 'halftone' | 'champagne' | 'pearl' | 'projector';
type Pattern = 'plain' | 'grid' | 'lines' | 'dots' | 'glow' | 'pearl';
interface Look {
  name: string;
  light: [string, string, string]; // start, middle and end of the gradient across the image
  dir: [number, number];           // how the gradient runs over the image: right, up
  over: string; overMix: number;   // where images overlap: this colour, mixed in this much
  line: string; shadow: string;    // image edge (and pattern marks), shadow
  pattern: Pattern;
}
// The scale of Pixels (size, density) and Brightness, low to high, evenly spread: sRGB, blended in sRGB. Seven stops each, as the shaders take them.
export type RampId = 'rainbow' | 'ember';
// dots: over the top colour, where a value is above the scale's maximum; they have to stand out from it.
export const RAMPS: Record<RampId, { name: string; hex: string[]; dots: string }> = {
  rainbow: { name: 'Rainbow', hex: ['#3a2fbf', '#1e7bff', '#00c8d7', '#2fc84a', '#f2e01c', '#ff8c00', '#e8202a'], dots: '#ffffff' }, // strong, clearly different hues so stepped bands read apart
  ember: { name: 'Ember', hex: ['#4a1020', '#891928', '#bd302c', '#e8552b', '#f28a2f', '#fabf66', '#fff2cf'], dots: '#4a1020' }, // one warm family, always lighter with a higher value
};
export const RAMP_NAMES = Object.entries(RAMPS).map(([k, r]) => [k as RampId, r.name] as const);
export const rampHex = (id: RampId) => (RAMPS[id] ?? RAMPS.rainbow).hex; // an id this version doesn't know: the default
export const rampDots = (id: RampId) => (RAMPS[id] ?? RAMPS.rainbow).dots;
export const rampBar = (id: RampId) => `linear-gradient(90deg, ${rampHex(id).join(', ')})`;
const UP: [number, number] = [0, 1];
export const LOOKS: Record<Exclude<LookId, 'projector'>, Look> = {
  aurora: { name: 'Aurora', light: ['#7b4dff', '#1fa8f0', '#35e6a0'], dir: [0.75, 0.25], over: '#ffffff', overMix: 0.5, line: '#ffffff', shadow: '#2a2352', pattern: 'plain' },
  soft: { name: 'Soft light', light: ['#c9bca6', '#dacfba', '#e9dfcd'], dir: UP, over: '#ffffff', overMix: 1, line: '#ffffff', shadow: '#3a3733', pattern: 'plain' },
  ice: { name: 'Ice', light: ['#74bdf0', '#94d0f6', '#b4e2fb'], dir: UP, over: '#e8f7ff', overMix: 1, line: '#ffffff', shadow: '#24384f', pattern: 'plain' },
  lagoon: { name: 'Lagoon', light: ['#0f7f8c', '#1fa29a', '#2fc4a8'], dir: UP, over: '#9cf3df', overMix: 1, line: '#d5fff6', shadow: '#123c40', pattern: 'plain' },
  glow: { name: 'Edge glow', light: ['#3c3a48', '#6c539f', '#9b6bff'], dir: UP, over: '#c9b0ff', overMix: 0.55, line: '#f1e9ff', shadow: '#1c1726', pattern: 'glow' },
  blueprint: { name: 'Blueprint', light: ['#1b4fb4', '#1b4fb4', '#1b4fb4'], dir: UP, over: '#4d86ee', overMix: 1, line: '#dfeaff', shadow: '#0c1a3c', pattern: 'grid' },
  hologram: { name: 'Hologram', light: ['#0f4650', '#0f4650', '#0f4650'], dir: UP, over: '#1a8a96', overMix: 1, line: '#7ff4ff', shadow: '#0b2a30', pattern: 'lines' },
  halftone: { name: 'Halftone', light: ['#3a3a3a', '#3a3a3a', '#3a3a3a'], dir: UP, over: '#3a3a3a', overMix: 1, line: '#ffffff', shadow: '#232323', pattern: 'dots' },
  champagne: { name: 'Champagne', light: ['#c98f35', '#dfb060', '#f0cd84'], dir: UP, over: '#fff3d0', overMix: 1, line: '#fffaea', shadow: '#43301a', pattern: 'plain' },
  pearl: { name: 'Pearl', light: ['#f0bfd2', '#c6bdf0', '#bdebd8'], dir: [0.8, 0.4], over: '#f1eef8', overMix: 0.75, line: '#ffffff', shadow: '#3b3450', pattern: 'pearl' },
};
// Settings order; 'projector' is the older look, each surface in the colour of the projector that lights it.
export const LOOK_NAMES: [LookId, string][] = [...Object.entries(LOOKS).map(([k, l]) => [k as LookId, l.name] as [LookId, string]), ['projector', 'Projector colours']];

const PATTERNS: Pattern[] = ['plain', 'grid', 'lines', 'dots', 'glow', 'pearl'];
const lookOf = (id: LookId) => (id === 'projector' ? null : LOOKS[id] ?? LOOKS.aurora); // an id this version doesn't know: the default

export const STRIPE = 0.45; // how much of the line colour is in the stripes of a shadow (the Shadows button)
// What the shaders take: colours in linear light, and the pattern's number (-1 = projector colours).
export function lookUniforms(id: LookId) {
  const l = lookOf(id) ?? LOOKS.aurora;
  return { pattern: id === 'projector' ? -1 : PATTERNS.indexOf(l.pattern), colours: [...l.light, l.over, l.line, l.shadow].map((c) => new Color(c)), dir: l.dir, overMix: l.overMix };
}

// The same colours as CSS backgrounds, for the legend and Settings.
export function lookCss(id: LookId) {
  const l = lookOf(id);
  if (!l) return null;
  const [a, b, c] = l.light, light = `linear-gradient(${l.dir[0] ? 90 : 0}deg, ${a}, ${b}, ${c})`;
  const marks: Partial<Record<Pattern, string>> = {
    grid: `repeating-linear-gradient(90deg, ${l.line}80 0 1px, #0000 1px 9px), repeating-linear-gradient(0deg, ${l.line}80 0 1px, #0000 1px 9px), `,
    lines: `repeating-linear-gradient(0deg, ${l.line}a0 0 1px, #0000 1px 4px), `,
    dots: `radial-gradient(circle, ${l.line} 1.3px, #0000 1.8px) 0 0 / 6px 6px, `,
  };
  const over = new Color(b).lerp(new Color(l.over), l.overMix).getStyle();
  return { light: (marks[l.pattern] ?? '') + light, over: l.pattern === 'dots' ? `radial-gradient(circle, ${l.line} 2.1px, #0000 2.6px) 0 0 / 6px 6px, ${l.shadow}` : over, shadow: `repeating-linear-gradient(45deg, ${new Color(l.shadow).lerp(new Color(l.line), STRIPE).getStyle()} 0 2px, ${l.shadow} 2px 5px)` };
}
