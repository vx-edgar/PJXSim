// Motorized roll-up screens at the makers' published sizes; every series has its source sheet.
import type { Surface } from '../../model/types';
// A fabric the maker sells on a screen: its published gain and viewing angle (degrees, as printed: not every maker says how it is measured), from `source`.
export interface Fabric { name: string; gain: number; angle: number; source: string; }
const CONCEPT = 'https://www.legrandav.com/-/media/files/projecta/resources/spec_data_sheets/spec_data_sheet_elpro_concept_en.ashx?la=en', LARGE = 'https://www.legrandav.com/-/media/files/projecta/resources/spec_data_sheets/spec_data_sheet_elpro_large_en.ashx';
// The first one is what a new screen gets. Projecta names no standard: Matte White is the only Concept fabric in its 2022 guide.
const CONCEPT_FABRICS: Fabric[] = [['Matte White', 1, 120], ['High Contrast', 1.1, 100], ['Datalux', 1.5, 70]].map(([name, gain, angle]) => ({ name, gain, angle, source: CONCEPT }) as Fabric);
const LARGE_FABRICS: Fabric[] = [{ name: 'Matte White', gain: 1, angle: 120, source: LARGE }];
// Elite: the model number fixes the fabric (its Saker Tension sheet).
const MAXWHITE: Fabric[] = [{ name: 'MaxWhite Fiberglass', gain: 1.1, angle: 180, source: 'https://elitescreens.com/products/maxwhite-fiberglass/' }];
const ACOUSTIC: Fabric[] = [{ name: 'AcousticPro UHD', gain: 1, angle: 180, source: 'https://shop.elitescreens.com/products/elite-screen-saker-tab-tension-acousticpro-uhd' }];
const DALITE: Fabric[] = [{ name: 'Matte White', gain: 1, angle: 120, source: 'https://www.legrandav.com/-/media/images/dalite/product/series/resources/motorized_scenic_roller/motorized-scenic-roller_productsheet.ashx' }];
export interface ScreenSpec { id: string; label: string; aspect: string; w: number; h: number; side: number; top: number; bottom: number; caseLength: number; caseHeight: number; caseDepth: number; fabrics: Fabric[]; } // metres; w / h: the whole fabric, black borders included
export interface ScreenSeries { name: string; note: string; source: string; sizes: ScreenSpec[]; }
const cm = (w: number, h: number) => `${Math.round(w * 100)} × ${Math.round(h * 100)} cm`;

// Projecta rows: fabric height and width (cm), case length (mm), side border (cm, 5 unless given). The border runs all round,
// or left and right only on the square format ("L/R" in the sheet). The sheets draw L1 without naming it; it is read as the
// whole case, the longest of the three lengths they give.
type Row = [h: number, w: number, caseMm: number, side?: number];
function projecta(name: string, note: string, source: string, fabrics: Fabric[], caseHeight: number, caseDepth: number, table: Record<string, Row[]>): ScreenSeries {
  return { name, note, source, sizes: Object.entries(table).flatMap(([aspect, rows]) => rows.map(([h, w, len, side = 5]): ScreenSpec => {
    const end = aspect === '1:1' ? 0 : 0.05;
    return { id: `${name} ${w}x${h}`, label: cm(w / 100, h / 100), aspect, w: w / 100, h: h / 100, side: side / 100, top: end, bottom: end, caseLength: len / 1000, caseHeight, caseDepth, fabrics };
  })) };
}
// Elite rows, mm: model, diagonal ("), format, view width and height, side / top / bottom border, case length without bracket, case height.
type Elite = [string, number, string, number, number, number, number, number, number, number];
const elite = ([model, inch, aspect, vw, vh, side, top, bottom, len, end]: Elite): ScreenSpec => ({ id: `Elite ${model}`, label: `${inch}″ · ${cm(vw / 1000, vh / 1000)} image, ${Math.round(top / 10)} cm drop`, aspect,
  w: (vw + 2 * side) / 1000, h: (vh + top + bottom) / 1000, side: side / 1000, top: top / 1000, bottom: bottom / 1000, caseLength: len / 1000, caseHeight: end / 1000, caseDepth: end / 1000, fabrics: model.endsWith('AUHD') ? ACOUSTIC : MAXWHITE });
// Da-Lite rows, cm: height, width, overall length. No border is stated, nor the roller's thickness: drawn 25 cm.
const scenic = ([h, w, len]: number[]): ScreenSpec => ({ id: `Da-Lite Scenic Roller ${w}x${h}`, label: cm(w / 100, h / 100), aspect: h === w ? '1:1' : `${(w / h).toFixed(2)}:1`,
  w: w / 100, h: h / 100, side: 0, top: 0, bottom: 0, caseLength: len / 100, caseHeight: 0.25, caseDepth: 0.25, fabrics: DALITE });

export const SCREENS: ScreenSeries[] = [
  projecta('Projecta Elpro Concept', '1.8 to 4 m wide, wall or ceiling',
    CONCEPT, CONCEPT_FABRICS, 0.146, 0.154, {
      '16:10': [[129, 200, 2131], [141, 220, 2331], [154, 240, 2531], [179, 280, 2931], [191, 300, 3131], [204, 320, 3331], [216, 340, 3531], [228, 360, 3731], [241, 380, 3931], [254, 400, 4131]],
      '16:9': [[102, 180, 1911], [117, 200, 2131], [128, 220, 2331], [139, 240, 2531], [162, 280, 2931], [173, 300, 3131], [184, 320, 3331], [196, 340, 3531], [207, 360, 3731], [218, 380, 3931], [229, 400, 4131]],
      '4:3': [[138, 180, 1911], [153, 200, 2131], [168, 220, 2331], [183, 240, 2531], [213, 280, 2931], [228, 300, 3131], [243, 320, 3331], [258, 340, 3531]],
      '1:1': [[180, 180, 1911, 2.5], [200, 200, 2131, 2.5], [220, 220, 2331, 2.5], [240, 240, 2531], [280, 280, 2931], [300, 300, 3131], [320, 320, 3331], [340, 340, 3531]],
    }),
  projecta('Projecta Elpro Large Electrol', '4 to 5 m wide, for halls',
    LARGE, LARGE_FABRICS, 0.276, 0.239, {
      '16:10': [[255, 400, 4175], [285, 450, 4675], [316, 500, 5175]],
      '16:9': [[229, 400, 4175], [258, 450, 4675], [286, 500, 5175]],
      '4:3': [[300, 400, 4175], [340, 450, 4675], [378, 500, 5175]],
      '1:1': [[400, 400, 4175], [450, 450, 4675], [500, 500, 5175]],
    }),
  { name: 'Elite Screens Saker Tab-Tension', note: '84″ to 180″, with a black drop on top', source: 'https://www.elitescreens.com/wp-content/uploads/ES_Site_Saker_Tension.pdf', sizes: ([
    ['SKT100XVW-E10', 100, '4:3', 2032, 1524, 120, 254, 60, 2453, 100],
    ['SKT120XVW-E9', 120, '4:3', 2438, 1829, 120, 229, 60, 2905, 100],
    ['SKT84XHW-E12', 84, '16:9', 1860, 1046, 100, 305, 60, 2285, 100],
    ['SKT100XHW-E12', 100, '16:9', 2214, 1245, 100, 305, 60, 2640, 100],
    ['SKT110XHW-E24', 110, '16:9', 2435, 1370, 120, 610, 60, 2905, 100],
    ['SKT120XHW-E20', 120, '16:9', 2657, 1494, 120, 508, 60, 3125, 100],
    ['SKT135XHW-E6', 135, '16:9', 2989, 1681, 120, 152, 60, 3495, 100],
    ['SKT150XHW-E6', 150, '16:9', 3321, 1868, 110, 152, 60, 3819, 118],
    ['SKT165XHW-E6', 165, '16:9', 3653, 2055, 119, 152, 61, 4155, 117],
    ['SKT106NXW-E12', 106, '16:10', 2283, 1427, 100, 305, 60, 2705, 100],
    ['SKT120NXW-E12', 120, '16:10', 2585, 1615, 120, 305, 60, 3050, 100],
    ['SKT110UH-E12-AUHD', 110, '16:9', 2435, 1370, 120, 305, 60, 2905, 100],
    ['SKT120UH-E10-AUHD', 120, '16:9', 2657, 1494, 120, 254, 60, 3125, 100],
    ['SKT135UH-E12-AUHD', 135, '16:9', 2989, 1681, 120, 305, 60, 3487, 118],
    ['SKT150UH-E12-AUHD', 150, '16:9', 3321, 1868, 120, 305, 60, 3819, 118],
    ['SKT180UH-E3-AUHD', 180, '16:9', 3985, 2242, 130, 76, 60, 4483, 118],
    ['SKT100UH-E24-AUHD', 100, '16:9', 2214, 1245, 100, 610, 60, 2640, 100],
  ] as Elite[]).map(elite) },
  { name: 'Da-Lite Motorized Scenic Roller', note: '4.3 to 9.1 m wide, for stages', source: 'https://www.fullcompass.com/common/files/9667-Brochure.pdf', sizes: [
    [320, 427, 462], [427, 427, 462], [183, 488, 523], [366, 488, 523], [488, 488, 523], [213, 549, 584], [411, 549, 584], [549, 549, 584], [457, 610, 645], [610, 610, 645], [549, 732, 767], [732, 732, 767], [640, 853, 889], [853, 853, 889], [686, 914, 950], [914, 914, 950]].map(scenic) },
];
export const screenById = (id?: string) => SCREENS.flatMap((s) => s.sizes).find((x) => x.id === id);
export const DEFAULT_SCREEN = 'Projecta Elpro Concept 300x191';
const mm = (v: number) => Math.round(v * 1000) / 1000;
// What a surface keeps, so a saved project never depends on this list. width / height: the white image area.
export const screenParams = (x: ScreenSpec) => ({ width: mm(x.w - 2 * x.side), height: mm(x.h - x.top - x.bottom), side: x.side, top: x.top, bottom: x.bottom, caseLength: x.caseLength, caseHeight: x.caseHeight, caseDepth: x.caseDepth });
// What a screen set to this size keeps: its measures, and the fabric it has now if this one is sold with it, else the usual one.
export function screenFields(z: ScreenSpec, now?: string) {
  const f = z.fabrics.find((x) => x.name === now) ?? z.fabrics[0];
  return { screen: z.id, params: screenParams(z), fabric: f.name, gain: f.gain };
}
// A screen saved before gain was kept has its maker's usual fabric.
export const gainOf = (s: Pick<Surface, 'gain' | 'screen'>) => s.gain ?? screenById(s.screen)?.fabrics[0].gain ?? 1;
export const fabricOf = (s: Pick<Surface, 'gain' | 'screen' | 'fabric'>) => { const list = screenById(s.screen)?.fabrics; return s.gain === undefined ? list?.[0] : list?.find((f) => f.name === s.fabric); };
