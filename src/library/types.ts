import type { BodyShape, LensShape, LensFit, Clearance } from '../model/types';
export interface LensSpec {
  id: string; name: string; throwMin: number; throwMax: number;
  shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; // % of image width / height
  shiftCutH?: number; shiftCutV?: number; // the shift range's corners are cut by this much (%) on this body
  fixed?: boolean;
  shape?: LensShape; fit?: LensFit; // the lens's own shape, and how it sits on this body
  builtIn?: boolean; // part of the body (small projectors): one piece, nothing to pair
  imageDiag?: [number, number]; // the maker's smallest and largest image with this lens on this body (diagonal, m)
  info?: LensInfo; // spec-sheet facts shown in the library
}
// What the maker's sheets say about a lens (and how it sits on this body). Text as printed; null when not published.
export interface LensInfo {
  kind?: string; focal?: string; fNumber?: string; zoom?: string; focus?: string; weightKg?: number; size?: string;
  l1?: number; // published lens protrusion on this body (m), to compare with fit.protrusion from the CAD
  nodal?: [number, number]; // beam start behind the lens front at wide and tele (m), from the maker's throw formula
  notes?: string[]; unverified?: string[]; source?: string;
}
export interface BodyInfo { weightKg?: number; size?: string; note?: string; geometry?: string; geometrySource?: string; unverified?: string[] }
export interface ProjectorModel {
  id: string; brand: string; model: string; lumens: number; resX: number; resY: number;
  // More than one output resolution : all of them, the one with the most pixels first, equal to resX and resY. `name` is the maker's setting ("Quad Pixel Drive on"), or "native resolution" for the chip's own pixels.
  // Image shapes (16:9, 4:3…) are worked out from them (model/output.ts), never listed.
  outputs?: { name: string; resX: number; resY: number }[];
  native?: [number, number]; // the chip's own pixels, when resX and resY come from pixel shifting
  lenses: LensSpec[]; source: string; custom?: boolean;
  series?: string; group?: string; // the maker's own series name and product group, as on its lineup page
  body?: BodyShape; // the real case, from the data sheet drawing or the maker's 3D CAD
  info?: BodyInfo;
  chip?: number; // its chip's diagonal in inches, as published
  clearance?: Clearance; // free space around the case, from the spec sheet
}
