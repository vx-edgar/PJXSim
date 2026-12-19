import type { BodyShape, LensShape, LensFit } from '../model/types';
export interface LensSpec {
  id: string; name: string; throwMin: number; throwMax: number;
  shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; // % of image width / height
  shiftCutH?: number; shiftCutV?: number; // the shift range's corners are cut by this much (%) on this body
  fixed?: boolean;
  shape?: LensShape; fit?: LensFit; // the lens's own shape, and how it sits on this body
  builtIn?: boolean; // part of the body (small projectors): one piece, nothing to pair
}
export interface ProjectorModel {
  id: string; brand: string; model: string; lumens: number; resX: number; resY: number;
  lenses: LensSpec[]; source: string; custom?: boolean;
  body?: BodyShape; // the real case, from the data sheet drawing
}
