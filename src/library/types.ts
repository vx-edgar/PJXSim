export interface LensSpec {
  id: string; name: string; throwMin: number; throwMax: number;
  shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; // % of image width / height
  shiftCutH?: number; shiftCutV?: number; // the shift range's corners are cut by this much (%) on this body
  fixed?: boolean;
}
export interface ProjectorModel {
  id: string; brand: string; model: string; lumens: number; resX: number; resY: number;
  lenses: LensSpec[]; source: string; custom?: boolean;
}
