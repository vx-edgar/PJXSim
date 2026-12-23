// Types for the app object a sprinkle's setup(app) receives. For autocomplete only; sprinkles stay plain JS.
export type Vec3 = [number, number, number];
export interface Projector {
  id: string; name: string; color: string; layerId: string; position: Vec3; pan: number; tilt: number; roll: number;
  throwRatio: number; shiftH: number; shiftV: number; lumens: number; resX: number; resY: number;
  brand: string; model: string; lensName: string;
}
export interface Surface { id: string; name: string; kind: string; visible: boolean; position: Vec3; rotation: Vec3; params: Record<string, number>; }
export interface Project {
  id: string; name: string; surfaces: Surface[]; projectors: Projector[]; seats: { id: string; name: string; position: Vec3; eyeHeight: number }[];
  cameras: { id: string; name: string; position: Vec3; rotation: Vec3; model: string; lens: string; resX: number; resY: number; fovH: number; fovV: number }[]; // calibration cameras
  layers: { id: string; name: string }[]; activeLayerId: string; settings: Record<string, any>; sprinkles: Record<string, any>;
}
export interface LensSpec { id: string; name: string; throwMin: number; throwMax: number; shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; }
export interface ProjectorModel { id: string; brand: string; model: string; lumens: number; resX: number; resY: number; lenses: LensSpec[]; source: string; }
export interface App {
  state: { get(): Project; subscribe(fn: (p: Project) => void): () => void; select(id: string | string[]): void; activeProjectors(): Projector[] };
  /** Every edit to the project goes here, so it can be undone. Change the draft in place. */
  commands: { run(label: string, fn: (draft: Project) => void): void };
  /** The app's own three.js (sprinkles can't import it by name). */
  three: typeof import('three');
  scene: import('three').Scene;
  viewport: { probe(origin: Vec3, dir: Vec3): { point: Vec3; normal: Vec3; distance: number; surfaceId?: string } | null; screenshot(): string };
  library: { all(): ProjectorModel[]; addCustom(m: ProjectorModel): Promise<void> };
  ui: { addPanel(p: { id: string; title: string; render(el: HTMLElement, app: App): void | (() => void) }): void; toast(text: string): void };
  analysis: { register(l: { id: string; label: string; compute(sample: { point: Vec3; normal: Vec3 }, projectors: Projector[]): string }): void };
  report: { addSection(s: { id: string; render(app: App): string }): void };
  /** Tooltip and Info panel text for your controls. id = a data-help attribute value, or the control's aria-label / label text. */
  help: { register(id: string, e: { name?: string; tip: string; desc?: string; key?: string }): void };
}
