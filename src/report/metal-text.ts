// What the reports say about projecting on metal: how each kind behaves, what goes wrong and what helps, with the figures the project has.
// Pure (no DOM, no scene) so it is unit-tested; glass.ts takes the pictures and writes the page.
import { mirrorOf, shineOf } from '../library/data/shine';
import { gainOf } from '../library/data/screens';
import { MATERIALS } from '../library/data/materials';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import type { Project } from '../model/types';
import { once, some, type GlassType, type GlassWords } from './glass-text';

export const metalIn = (p: Project) => resolveScene(p).surfaces.filter((x) => x.visible && x.kind !== 'person' && !x.through && takesLight(x) && mirrorOf(x) > 0);
export function metalTypes(p: Project): GlassType[] {
  const all = metalIn(p);
  return MATERIALS.find((g) => g.name === 'Metal')!.items.map(({ name }) => { const surfaces = all.filter((x) => x.fabric === name); return { name, surfaces, gain: once(surfaces.map(gainOf)), through: [], rear: false }; }).filter((t) => t.surfaces.length);
}

export const onWhite = (gain: number) => (gain >= 1.95 ? `${Math.round(gain)} times a white screen` : `${Math.round(100 * gain)}% of a white screen`);
const HOW: Record<string, Pick<GlassWords, 'how' | 'sharp'>> = {
  'Glossy metal': {
    how: 'Glossy metal is a mirror, not a screen. It throws most of the light on in one direction, and little of the image stays on the metal.',
    sharp: 'The part that stays is as sharp as the lens makes it, but a mirror image of the room lies over it.',
  },
  'Galvanised steel': {
    how: 'Galvanised steel is grey and half shiny. The image holds, but how bright it is depends on where you stand.',
    sharp: 'As sharp as the lens makes it. The pattern of the zinc and the ribs of the sheets break up small text and thin lines.',
  },
  'Matt aluminium': {
    how: 'Matt aluminium holds an image well, but it still shines: how bright it is depends on where you stand.',
    sharp: 'As sharp as the lens makes it. Brushed lines and the joints between panels show through plain, bright areas.',
  },
};
// The figures of the first surface: the page is about one example of each type.
export function metalWords(t: GlassType): GlassWords {
  const { rest, extra, half } = shineOf(t.surfaces[0])!, rear = t.surfaces.filter((x) => x.rear), glossy = t.name === 'Glossy metal', at30 = rest + extra / (1 + (Math.PI / 6 / half) ** 2), less = (rest + extra) / at30;
  return {
    ...HOW[t.name],
    warn: rear.length ? `${some(t, rear)} set to rear projection here. Metal lets no light through: project from the front.` : glossy ? 'Bare glossy metal will not carry the show. Give it a matt coating or film.' : undefined,
    down: [`A hot spot follows each viewer: brightest where the metal mirrors the lens to you, ${less < 1.95 ? less.toFixed(1) : Math.round(less)} times dimmer 30° beside it.`,
      `Away from the hot spot the image is about ${onWhite(rest)}.`,
      'It mirrors people, lamps and lit walls over the image, so black turns grey.',
      'Blends do not match: each projector is brightest from another place.'],
    help: ['Place the projector so the mirrored beam misses the audience.', 'A matt white or grey coating or film gives an even image from every side.', 'Keep lamps and lit walls opposite the metal dark.', 'Look at a sample plate from several seats before the show.'],
  };
}
export const METAL_LIMITS = 'Not drawn: the light the metal throws onto walls and people opposite. The hot spot is our own estimate. Test a sample.';
export const METAL_NOTE = 'Typical figures for clean, dry metal. How wide metal spreads the light is on no maker’s sheet we found: the angles and the hot spots are our own estimate, kept to what the metal reflects. Not drawn: the light it throws onto walls and people opposite. Test a sample.';
export const METAL_EXPECT = 'What to expect of the image on the metal in this project. These are planning estimates: test the real metal on site before the show.';
