// What the reports say about projecting on glass: how each type behaves, what goes wrong and what helps, with the figures the project has.
// Pure (no DOM, no scene) so it is unit-tested; glass.ts takes the pictures and writes the page.
import { halfOf } from '../library/data/shine';
import { gainOf } from '../library/data/screens';
import { GLASS_TYPES as TYPES, glassType } from '../library/data/materials';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import type { Project, Surface } from '../model/types';

export const glassIn = (p: Project) => resolveScene(p).surfaces.filter((x) => x.visible && !!x.through && takesLight(x));

export const once = (l: number[]) => [...new Set(l)].sort((a, b) => a - b);
export interface GlassType { name: string; surfaces: Surface[]; gain: number[]; through: number[]; rear: boolean } // rear: most of it is projected from behind
export function glassTypes(p: Project): GlassType[] {
  const all = glassIn(p);
  return TYPES.map((t) => { const surfaces = all.filter((x) => glassType(x) === t); return { name: t.name, surfaces, gain: once(surfaces.map(gainOf)), through: once(surfaces.map((x) => x.through!)), rear: surfaces.filter((x) => x.rear).length > surfaces.length / 2 }; }).filter((t) => t.surfaces.length);
}

export const degrees = (l: number[]) => (l[0] === l[l.length - 1] ? `${l[0]}°` : `${l[0]} to ${l[l.length - 1]}°`);
export const percent = (l: number[]) => { const [a, b] = [l[0], l[l.length - 1]].map((v) => Math.round(100 * v)); return a === b ? `${a}%` : `${a} to ${b}%`; };
export const some = (t: GlassType, l: Surface[]) => (l.length === t.surfaces.length ? 'It is' : `${l.length} of the ${t.surfaces.length} surfaces ${l.length === 1 ? 'is' : 'are'}`);
// warn: what is wrong with how it is set up in this project.
// down and help: the most important first, the Presentation leaves out the last ones.
// sharp: how sharp the image looks on it.
export interface GlassWords { how: string; warn?: string; sharp: string; down: string[]; help: string[] }
export function glassWords(t: GlassType): GlassWords {
  const seen = percent(t.gain), on = percent(t.through), front = t.surfaces.filter((x) => !x.rear), rear = t.surfaces.filter((x) => x.rear);
  const spread = once(t.surfaces.map(halfOf)), wide = degrees(spread), off = spread[0] ? 1 + (30 / spread[0]) ** 2 : 1; // off: how much dimmer from 30° to the side
  if (t.name === 'Clear glass') return {
    how: 'Clear glass is not a screen. Most of the light goes straight through it, and only a ghost of the image stays on the pane.',
    sharp: 'Each face of the pane leaves its own image. On 10 mm glass, with the projector 30° to the side, they lie about 4 mm apart, so edges and text look double.', // 10 mm × tan(asin(sin 30° ÷ 1.52))
    warn: 'Bare clear glass will not carry the show. Add a film, or something behind it to project on.',
    down: [`The image on the glass is about ${seen} as bright as on a matte white screen: faint even in the dark.`,
      `${on} of the light goes on. It lands on the floor, walls and people behind the glass, and can dazzle them.`,
      'Glass mirrors about 8% of the light: the lens can show as a bright spot, and stray light lands opposite.'],
    help: ['Put a frosted film or a perforated sticker on it, or a gauze or screen behind it.', 'Place the projector so the mirrored beam misses the audience and the traffic.', 'Keep the light low on both sides of the glass.'],
  };
  if (t.name === 'Frosted glass') return {
    how: 'Frosted glass spreads the light that goes through it. It works as a rear-projection screen: the projector behind the glass, the audience in front.',
    sharp: 'Sharp when the lens is focused on the frosted face, as a thin layer spreads the light. Bright parts get a soft halo that hides fine detail, and film frosted all through looks softer.', // thin against 5 mm all through: patent US5307205A; halo: Barco's white paper on rear projection screens
    warn: front.length ? `${some(t, front)} set to front projection here, where the image stays faint. Project from behind instead.` : undefined,
    down: [spread[0] ? `A hot spot follows each viewer: brightest in line with the lens, half as bright ${wide} beside it${off > 1.5 ? `, ${Math.round(off)} times dimmer at 30°` : ''}.` : `It is set to spread light evenly, but the lens itself can still show: ${on} goes straight on.`,
      `On average the image is about ${seen} as bright as on a matte white screen.`, 'It needs the whole throw free behind the glass.',
      'Daylight or street light on it turns black into grey.', 'What is behind it blurs: a person a few steps back is only a shadow.'],
    help: ['Mount the projector high or low, so nobody looks into the lens.', 'Film made for rear projection spreads light 38 to 60°: a much weaker hot spot.', 'Keep the room behind dark, and the front in shade.', 'Test the real glass or film: types differ a lot.'],
  };
  return {
    how: 'A perforated sticker is a white film full of small holes. The image stays on the white part, and people inside still look out through the holes.',
    sharp: 'The holes set the finest detail: lines and small text thinner than a few holes break up, and pixels about as large as the holes can make a moiré pattern.',
    warn: rear.length ? `${some(t, rear)} set to rear projection here. The back of the sticker is black, so almost no image shows. Project on the white side.` : undefined,
    down: [`The image is about ${seen} as bright as on a matte white screen, so it needs more lumens than a solid screen.`,
      `${on} of the light goes through the holes. It lands in the room behind and can dazzle people who look out.`,
      'It works from one side only: the back is black, so there is no image inside.', 'Light in the room behind shines out through the holes and washes the image out.'],
    help: ['Keep the room behind darker than the image.', 'Use large, bright shapes instead of small text.', 'Ask the printer how much of the film is open, and test a sample at night.'],
  };
}
export const GLASS_LIMITS = 'Not drawn: the mirrored beam, double image, light scattered into the room. Test a sample.';
export const GLASS_NOTE = `Typical figures, worked out from makers’ sheets (Pilkington Optifloat Clear, Walker acid-etched glass, 3M 8170-P50); no maker publishes a gain for them. ${GLASS_LIMITS}`;
export const FROST_NOTE = `Typical figures, worked out from Walker’s sheet for acid-etched glass. No maker publishes how wide it spreads the light: that is from ground glass measured by PTB (2022), so the hot spot is an estimate. ${GLASS_LIMITS}`;
export const FROST_TOO = 'How wide frosted glass spreads the light is from ground glass measured by PTB (2022), so its hot spot is an estimate.'; // beside other glass
export const EXPECT = 'What to expect of the image on the glass in this project. These are planning estimates: test the real glass on site before the show.';
