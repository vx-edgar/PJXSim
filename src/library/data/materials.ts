// Usual gains of materials light lands on: planning estimates for clean, dry surfaces, seen from straight in front.
// A matte surface's gain is about the share of light it reflects. Published reflectance, from which these are rounded:
// www2.panasonic.biz/jp/lighting/plam/manual/calc/reflectance, engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html,
// decrolux.com.au/learning-centre/2018/approximate-reflectance-values-of-typical-building-finishes; walls: ralcolorchart.com (RAL 1015, 7035, 1001).
// Screens: harkness-screens.com/cinema-screen-data (silver), Gerriets (grey), Rose Brand SHRK0031 (gauze).
// Glass, 6 mm. gain / rear: of an image from the front / through the glass. through: what goes straight on, so what you see through it.
//   Clear: 87 % goes through, 8 % is mirrored (specifiedby.com/pilkington/pilkington-optifloat-clear).
//   Frosted (acid-etched): 82 to 88 % goes through and about 90 % of that is spread out, 7 to 8 % comes back
//   (walkerglass.com, PUBL-VEM-038A, Velour and Opaque): 9 % goes straight on, 0.75 is spread to the far side, 0.08 to the front.
//   Perforated: white in front, black behind, half of it holes (3M 8170-P50): 0.5 x white vinyl's 0.85, and 0.5 x the glass's 0.87.
//   How wide frosted glass spreads the light is not on any glass maker's sheet: half is what PTB measured on ground glass (220 grit: half as bright 8° to the side,
//   16° from side to side, ceur-ws.org/Vol-3271/Paper13_CVCS2022.pdf). Made for projection it is 38 to 60° (Barco and Stewart rear screens).
// No published figure, our judgement: tarpaulin, glossy metal, white vinyl's 0.85, the ghost image left on clear glass, and what shows through a black back.
// half: degrees off the mirror direction where the shine is halved (none = matte). hot: metals, whose gain above is an average over all
// directions: what is left away from the hot spot, and what the hot spot adds. Our own estimate, kept so that no more light comes back than the metal reflects.
export interface Material { name: string; gain: number; note?: string; rear?: number; through?: number; half?: number; hot?: { rest: number; extra: number }; }
export interface MaterialGroup { name: string; items: Material[]; } // darkest first
const group = (name: string, ...items: [name: string, gain: number, note?: string, half?: number, hot?: Material['hot']][]): MaterialGroup => ({ name, items: items.map(([n, gain, note, half, hot]) => ({ name: n, gain, note, half, hot })) });
export const MATERIALS: MaterialGroup[] = [
  group('Screens', ['Black velvet', 0.02], ['Light curtain', 0.4], ['White gauze', 0.5, 'part of the light goes through'], ['Grey screen', 0.6], ['White tarpaulin', 0.8], ['Matte white screen', 1], ['Silver cinema screen', 2.4, 'half as bright 24° to the side', 24]),
  group('Walls', ['Dark grey wall', 0.2], ['Beige matt wall', 0.5], ['Light grey wall', 0.55], ['Light wallpaper', 0.55], ['Ivory matt wall', 0.65], ['White matt wall', 0.8]),
  group('Facades', ['Red brick, old', 0.1], ['Concrete', 0.3], ['Red brick, new', 0.3], ['Sandstone', 0.35], ['Limestone', 0.5], ['Light render', 0.5], ['White marble', 0.55, 'a hot spot if polished'], ['White facade', 0.75]),
  group('Floors', ['Asphalt', 0.1], ['Dark carpet', 0.1], ['Grass', 0.25], ['Mid carpet', 0.25], ['Light wood', 0.35], ['Light carpet', 0.45], ['White tiles', 0.75]),
  group('Metal', ['Glossy metal', 0.15, 'it mirrors the light, with a hot spot', 6, { rest: 0.15, extra: 8 }], ['Galvanised steel', 0.35, 'brighter where it mirrors the projector', 20, { rest: 0.2, extra: 0.6 }], ['Matt aluminium', 0.7, 'brighter where it mirrors the projector', 25, { rest: 0.35, extra: 1.1 }]),
  { name: 'Glass', items: [
    { name: 'Clear glass', gain: 0.05, rear: 0.05, through: 0.87, note: 'only a ghost of the image shows, most light goes through' },
    { name: 'Frosted glass', gain: 0.08, rear: 0.75, through: 0.09, half: 8, note: 'faint from the front, bright as a rear projection' },
    { name: 'Perforated sticker', gain: 0.43, rear: 0.02, through: 0.44, note: 'half white film, half holes; its back is black, so project on the white side' },
  ] },
];
export const nearestMaterial = (g: MaterialGroup, gain: number) => g.items.reduce((a, b) => (Math.abs(b.gain - gain) < Math.abs(a.gain - gain) ? b : a));
export const gainFor = (m: Material, rear?: boolean) => (rear && m.rear) || m.gain;
// The type of glass a see-through surface is: the one chosen; with typed figures, the type that lets about as much through.
export const GLASS_TYPES = MATERIALS.find((g) => g.name === 'Glass')!.items, FROSTED = GLASS_TYPES[1], STICKER = GLASS_TYPES[2];
export const glassType = (s: { fabric?: string; through?: number }) => GLASS_TYPES.find((t) => t.name === s.fabric) ?? GLASS_TYPES.reduce((a, b) => (Math.abs(b.through! - (s.through ?? 0)) < Math.abs(a.through! - (s.through ?? 0)) ? b : a));
export const isFrosted = (s: { fabric?: string; through?: number }) => !!s.through && glassType(s) === FROSTED;
export const isSticker = (s: { fabric?: string; through?: number }) => !!s.through && glassType(s) === STICKER;
export function materialOf(name?: string) {
  for (const g of MATERIALS) { const item = g.items.find((x) => x.name === name); if (item) return { ...item, item, group: g }; }
}
