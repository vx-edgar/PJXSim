// Usual gains of materials light lands on: planning estimates for clean, dry surfaces, seen from straight in front.
// A matte surface's gain is about the share of light it reflects. Published reflectance, from which these are rounded:
// www2.panasonic.biz/jp/lighting/plam/manual/calc/reflectance, engineeringtoolbox.com/light-material-reflecting-factor-d_1842.html,
// decrolux.com.au/learning-centre/2018/approximate-reflectance-values-of-typical-building-finishes; walls: ralcolorchart.com (RAL 1015, 7035, 1001).
// Screens: harkness-screens.com/cinema-screen-data (silver), Gerriets (grey), Rose Brand SHRK0031 (gauze).
// No published figure, our judgement: tarpaulin, glossy metal, window glass.
// half: degrees off the mirror direction where the shine is halved (none = matte). hot: metals, whose gain above is an average over all
// directions: what is left away from the hot spot, and what the hot spot adds. Our own estimate, kept so that no more light comes back than the metal reflects.
export interface Material { name: string; gain: number; note?: string; half?: number; hot?: { rest: number; extra: number }; }
export interface MaterialGroup { name: string; items: Material[]; } // darkest first
const group = (name: string, ...items: [name: string, gain: number, note?: string, half?: number, hot?: Material['hot']][]): MaterialGroup => ({ name, items: items.map(([n, gain, note, half, hot]) => ({ name: n, gain, note, half, hot })) });
export const MATERIALS: MaterialGroup[] = [
  group('Screens', ['Black velvet', 0.02], ['Light curtain', 0.4], ['White gauze', 0.5, 'part of the light goes through'], ['Grey screen', 0.6], ['White tarpaulin', 0.8], ['Matte white screen', 1], ['Silver cinema screen', 2.4, 'half as bright 24° to the side', 24]),
  group('Walls', ['Dark grey wall', 0.2], ['Beige matt wall', 0.5], ['Light grey wall', 0.55], ['Light wallpaper', 0.55], ['Ivory matt wall', 0.65], ['White matt wall', 0.8]),
  group('Facades', ['Red brick, old', 0.1], ['Concrete', 0.3], ['Red brick, new', 0.3], ['Sandstone', 0.35], ['Limestone', 0.5], ['Light render', 0.5], ['White marble', 0.55, 'a hot spot if polished'], ['White facade', 0.75]),
  group('Floors', ['Asphalt', 0.1], ['Dark carpet', 0.1], ['Grass', 0.25], ['Mid carpet', 0.25], ['Light wood', 0.35], ['Light carpet', 0.45], ['White tiles', 0.75]),
  group('Metal', ['Window glass', 0.1, 'most light goes through'], ['Glossy metal', 0.15, 'it mirrors the light, with a hot spot', 6, { rest: 0.15, extra: 8 }], ['Galvanised steel', 0.35, 'brighter where it mirrors the projector', 20, { rest: 0.2, extra: 0.6 }], ['Matt aluminium', 0.7, 'brighter where it mirrors the projector', 25, { rest: 0.35, extra: 1.1 }]),
];
export const nearestMaterial = (g: MaterialGroup, gain: number) => g.items.reduce((a, b) => (Math.abs(b.gain - gain) < Math.abs(a.gain - gain) ? b : a));
export function materialOf(name?: string) {
  for (const g of MATERIALS) { const item = g.items.find((x) => x.name === name); if (item) return { ...item, item, group: g }; }
}
