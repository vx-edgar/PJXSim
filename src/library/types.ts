export interface LensSpec {
  id: string; name: string; throwMin: number; throwMax: number;
  shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; // % of image width / height
  fixed?: boolean;
}
export interface ProjectorModel {
  id: string; brand: string; model: string; lumens: number; resX: number; resY: number;
  lenses: LensSpec[]; source: string; custom?: boolean;
}
