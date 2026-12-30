// What the reports say about projecting on glass: how each type behaves, what goes wrong and what helps, with the figures the project has.
// Pure (no DOM, no scene) so it is unit-tested; glass.ts takes the pictures and writes the page.
import { gainOf } from '../library/data/screens';
import { MATERIALS } from '../library/data/materials';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import type { Project, Surface } from '../model/types';

const TYPES = MATERIALS.find((g) => g.name === 'Glass')!.items;
export const glassIn = (p: Project) => resolveScene(p).surfaces.filter((x) => x.visible && !!x.through && takesLight(x));
// The type chosen in the inspector; with typed figures, the type that lets about as much through.
export const typeOf = (s: Pick<Surface, 'fabric' | 'through'>) => TYPES.find((t) => t.name === s.fabric) ?? TYPES.reduce((a, b) => (Math.abs(b.through! - (s.through ?? 0)) < Math.abs(a.through! - (s.through ?? 0)) ? b : a));

export interface GlassType { name: string; surfaces: Surface[]; gain: number[]; through: number[]; rear: boolean } // rear: most of it is projected from behind
export function glassTypes(p: Project): GlassType[] {
  const all = glassIn(p), once = (l: number[]) => [...new Set(l)].sort((a, b) => a - b);
  return TYPES.map((t) => { const surfaces = all.filter((x) => typeOf(x) === t); return { name: t.name, surfaces, gain: once(surfaces.map(gainOf)), through: once(surfaces.map((x) => x.through!)), rear: surfaces.filter((x) => x.rear).length > surfaces.length / 2 }; }).filter((t) => t.surfaces.length);
}

export const percent = (l: number[]) => { const [a, b] = [l[0], l[l.length - 1]].map((v) => Math.round(100 * v)); return a === b ? `${a}%` : `${a} to ${b}%`; };
// warn: what is wrong with how it is set up in this project.
// down and help: the most important first, the Presentation leaves out the last ones.
export interface GlassWords { how: string; warn?: string; down: string[]; help: string[] }
export function glassWords(t: GlassType): GlassWords {
  const seen = percent(t.gain), on = percent(t.through), front = t.surfaces.filter((x) => !x.rear), rear = t.surfaces.filter((x) => x.rear);
  const some = (l: Surface[]) => (l.length === t.surfaces.length ? 'It is' : `${l.length} of the ${t.surfaces.length} surfaces ${l.length === 1 ? 'is' : 'are'}`);
  if (t.name === 'Clear glass') return {
    how: 'Clear glass is not a screen. Most of the light goes straight through it, and only a ghost of the image stays on the pane.',
    warn: 'Bare clear glass will not carry the show. Add a film, or something behind it to project on.',
    down: [`The image on the glass is about ${seen} as bright as on a matte white screen: faint even in the dark.`,
      `${on} of the light goes on. It lands on the floor, walls and people behind the glass, and can dazzle them.`,
      'Glass mirrors about 8% of the light: the lens can show as a bright spot, and stray light lands opposite.',
      'Each face of the pane leaves its own image, so edges can look double.'],
    help: ['Put a frosted film or a perforated sticker on it, or a gauze or screen behind it.', 'Place the projector so the mirrored beam misses the audience and the traffic.', 'Keep the light low on both sides of the glass.'],
  };
  if (t.name === 'Frosted glass') return {
    how: 'Frosted glass spreads the light that goes through it. It works as a rear-projection screen: the projector behind the glass, the audience in front.',
    warn: front.length ? `${some(front)} set to front projection here, where the image stays faint. Project from behind instead.` : undefined,
    down: [`The image is about ${seen} as bright as on a matte white screen.${front.length ? '' : ' From the projector’s side it is much fainter.'}`,
      'It needs the whole throw behind the glass, free of people and furniture.',
      `A hot spot: it looks brighter in line with the lens, and the lens itself can show: ${on} goes straight on.`,
      'Daylight and street light on the glass turn black into grey.', 'Small text and fine lines soften, and nobody can look in or out.'],
    help: ['Mount the projector high or low with lens shift, so nobody looks into the lens.', 'Keep the room behind dark, and shade the front from lamps and daylight.', 'Test the real glass or film: types differ a lot.'],
  };
  return {
    how: 'A perforated sticker is a white film full of small holes. The image stays on the white part, and people inside still look out through the holes.',
    warn: rear.length ? `${some(rear)} set to rear projection here. The back of the sticker is black, so almost no image shows. Project on the white side.` : undefined,
    down: [`The image is about ${seen} as bright as on a matte white screen, so it needs more lumens than a solid screen.`,
      `${on} of the light goes through the holes. It lands in the room behind and can dazzle people who look out.`,
      'It works from one side only: the back is black, so there is no image inside.', 'Light in the room behind shines out through the holes and washes the image out.',
      'Small text and fine lines break up at the holes, and pixels about as large as the holes can make a moiré pattern.'],
    help: ['Keep the room behind darker than the image.', 'Use large, bright shapes instead of small text.', 'Ask the printer how much of the film is open, and test a sample at night.'],
  };
}
export const GLASS_LIMITS = 'Not drawn: mirror and hot spots, double image, blur. Test a sample.';
export const GLASS_NOTE = `Typical figures, worked out from makers’ sheets (Pilkington Optifloat Clear, Walker acid-etched glass, 3M 8170-P50); no maker publishes a gain for them. ${GLASS_LIMITS}`;
