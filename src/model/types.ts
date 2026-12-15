// All project data. Plain JSON-able objects: metres, radians, shift in % of image width / height.
export type Vec3 = [number, number, number];
export interface LensRef { modelId: string | null; lensId: string | null; }
export interface LensLimits { throwMin: number; throwMax: number; shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; }
export interface Projector {
  id: string; name: string; color: string; layerId: string;
  position: Vec3; pan: number; tilt: number; roll: number;
  throwRatio: number; shiftH: number; shiftV: number;
  lumens: number; resX: number; resY: number;
  brand: string; model: string; lensName: string; // copied specs, so a file stays self-contained
  limits: LensLimits; ref: LensRef;
}
export type SurfaceKind = 'wall' | 'box' | 'column' | 'curved' | 'dome' | 'floor' | 'model';
export type Units = 'mm' | 'cm' | 'm' | 'in' | 'ft';
// The file itself lives once in project.assets (base64); several part-surfaces can point at it.
export interface Asset { format: string; fileName: string; data: string; }
export interface SurfaceModel { assetId: string; units: Units; upAxis: 'y' | 'z'; part?: string; }
export interface Surface {
  id: string; name: string; kind: SurfaceKind; visible: boolean;
  position: Vec3; rotation: Vec3; params: Record<string, number>; // metres; angles inside params in degrees
  model?: SurfaceModel;
}
export interface Seat { id: string; name: string; position: Vec3; eyeHeight: number; }
export interface Measurement { id: string; a: Vec3; b: Vec3; }
export interface Layer { id: string; name: string; }
export type AnalysisMode = 'coverage' | 'overlap' | 'pixels' | 'brightness' | 'acuity';
export interface Settings {
  mode: AnalysisMode; pixelUnit: 'mm' | 'px/m'; brightnessUnit: 'lux' | 'nits';
  ranges: Record<'pixels' | 'brightness', [number, number]>; efficiency: number;
  snap: { on: boolean; move: number; rotateDeg: number }; acuitySeatId: string | null;
}
export interface Project {
  schemaVersion: 2; id: string; name: string; surfaces: Surface[]; projectors: Projector[];
  seats: Seat[]; measurements: Measurement[]; layers: Layer[]; activeLayerId: string; settings: Settings;
  assets: Record<string, Asset>; sprinkles: Record<string, unknown>;
}
