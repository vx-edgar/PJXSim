// All project data. Plain JSON-able objects: metres, radians, shift in % of image width / height.
import type { PersonId } from './people';
import type { PictureEdit } from './picture';
export type Vec3 = [number, number, number];
export interface LensRef { modelId: string | null; lensId: string | null; }
export interface LensLimits { throwMin: number; throwMax: number; shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number;
  shiftCutH?: number; shiftCutV?: number; } // corners of the shift range cut by this much (%), see model/shift.ts
export type TestPattern = 'grid' | 'checker' | 'bars' | 'white' | 'image' | 'video' | 'surface' | 'scan' | 'diagonal' | 'radar' | 'uv-colour' | 'uv-dark' | 'uv-corners' | 'globe-degrees' | 'globe-compass' | 'globe-mesh' | 'globe-sweep' | 'globe-chase' | 'globe-wave'; // globe-: only on domes and globes // scan, diagonal, radar: animated // surface: shows each lit surface's own content
// A linked video file (not stored in the project): path on the desktop app; the browser matches a re-picked file by name.
export interface VideoRef { name: string; path?: string; ndi?: true; } // ndi: a live NDI source of this name (core/ndi.ts), no file
// How a projector's test pattern is drawn. Widths are in projector pixels; colours are CSS hex.
export interface PatternOptions {
  cellsX: number; cellsY: number | null; // grid / checker cells across; null = square cells
  line: string; lineWidth: number; background: string | null; // null = a dark shade of the projector colour
  circle: boolean; cross: boolean;
  showId: boolean; idText: string | null; // null = the projector's name
  showLogo: boolean;
  border: boolean; borderColor: string; borderWidth: number;
  color: string | null; // of Scan grid, Diagonal scan and Radar; null = the projector's colour
  imageAssetId: string | null; // the uploaded pattern, for 'image'
  video: VideoRef | null; // for 'video'
}
// Real projector hardware, in metres (model/hardware.ts). A closed outline, counter-clockwise.
export type Outline = [number, number][];
export interface BodyShape {
  width: number; height: number; depth: number; // the case without feet or protrusions
  feet?: number; // foot height below the case
  mountX: number; mountY: number; // lens axis at the case front: sideways from the case centre (+ right, seen from behind), height above the case bottom
  frontCuts?: number[]; sideCuts?: number[]; topCuts?: number[]; round?: boolean; // corner chamfers [top-left, top-right, bottom-right, bottom-left]
  front?: Outline; side?: Outline; top?: Outline; // outlines traced from a drawing win over the cuts
  mesh?: string; // library mesh made from the maker's 3D CAD (src/library/meshes.ts): wins over outlines and cuts
}
export interface LensShape {
  barrel: [number, number][]; // [diameter, length] steps from the front of the lens backwards
  block?: [number, number, number]; // square rear block: width, height, length
  head?: { kind: 'periscope' | 'mirror'; size: [number, number, number] }; // bent heads: width, height, depth at the lens front
  mesh?: string; // library mesh from the maker's 3D CAD, origin on the lens axis at the lens front, lens towards -Z
  meshRoll?: number; // degrees about the lens axis (a periscope head turned to another side)
}
// How a lens sits on a body (per body + lens pair).
export interface LensFit {
  protrusion: number; // lens front ahead of the case front (Panasonic L1)
  nodal: number; // beam start this far behind the lens front (negative: ahead of it)
  turnYaw?: number; turnPitch?: number; // degrees: the beam leaves turned (periscope, mirror lenses); yaw + = left, pitch + = up
  exit?: Vec3; // where the beam leaves a turned lens, in the body frame (model/hardware.ts)
}
export interface Hardware { body: BodyShape; lens?: LensShape; fit?: LensFit; }
// Free space the maker asks for around the case (metres from each face; front = lens side, left / right seen from
// behind looking along the beam, top = away from the feet). Missing side = not published.
export interface Clearance { front?: number; back?: number; left?: number; right?: number; top?: number; bottom?: number; source?: string; note?: string; unverified?: string[]; }
// A fold mirror in front of the lens (metres, radians; reflect 0–1). tilt turns the plate about the projector's right
// axis (45° folds the beam 90°), turn about the lens axis; distance is from the lens along its axis.
export interface FoldMirror { on: boolean; distance: number; tilt: number; turn: number; width: number; height: number; reflect: number; }
// The plate in world space: centre, normal facing the lens, and half-width / half-height vectors.
export interface Plate { c: Vec3; n: Vec3; u: Vec3; v: Vec3; }
// Several of the same projector on one image, counted as one (model/stack.ts). units 2 or more, the projector itself included;
// side: where the others go from this one, seen from behind it. gap between the cases in metres; none = the maker's clearance,
// which is always the least (stackGap).
export interface ProjectorStack { units: number; side: 'top' | 'bottom' | 'left' | 'right'; gap?: number; }
export interface Projector {
  id: string; name: string; color: string; // color tells projectors apart (lists, +, patterns, reports)
  bodyColor?: string; // the case; none = color (projects saved before it)
  visible?: boolean; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; pattern?: TestPattern; // visible false = disabled (no light, not analysed)
  pivot?: Vec3; // anchor point: local offset from the origin that the handles move and turn about
  body?: Vec3; // the case's local offset from position, which is the lens nodal point (the beam starts there)
  hardware?: Hardware; // the real body and lens, copied from the library so a file stays self-contained
  aimLock?: Vec3; // the image centre stays on this world point however the projector moves
  mirror?: FoldMirror;
  stack?: ProjectorStack; // none = a single projector; lumens stays per unit
  clearance?: Clearance; // copied from the library with the model
  fold?: Plate; // only on the folded copy analysis uses (model/fold.ts): light passes through this plate
  focus?: number; // what the lens is focused on, metres from the lens front; none = where the image centre lands
  lens?: { reach: number; at: number }; // only on the copy analysis uses (model/focus.ts): the lens's figures, and its focus along the axis from the beam start
  patternOptions?: Partial<PatternOptions>;
  position: Vec3; pan: number; tilt: number; roll: number;
  throwRatio: number; shiftH: number; shiftV: number;
  lumens: number; resX: number; resY: number; // lumens as rated, for the whole chip
  chip?: number; // the share of the chip its image uses, when that has another shape (model/output.ts); none = all of it
  brand: string; model: string; lensName: string; // copied specs, so a file stays self-contained
  limits: LensLimits; ref: LensRef;
}
export type SurfaceKind = 'wall' | 'box' | 'column' | 'curved' | 'dome' | 'sphere' | 'floor' | 'model' | 'door' | 'screen' | 'person'
  | 'truss-line' | 'truss-corner' | 'truss-square' | 'truss-circle' | 'truss-tower' | 'goal-post' | 'scaffold-tower'; // structures: src/model/structures.ts
export type Units = 'mm' | 'cm' | 'm' | 'in' | 'ft';
// The file itself lives once in project.assets; several part-surfaces can point at it.
export interface Asset { format: string; fileName: string; data: string | Blob; } // a model: its file's own bytes, which the browser keeps out of the page's memory; a picture: base64 text
export interface SurfaceModel { assetId: string; units: Units; upAxis: 'y' | 'z'; part?: string; without?: string[]; } // part: only the meshes of that name; without: all but these, which were taken out as surfaces of their own
export interface Surface {
  id: string; name: string; kind: SurfaceKind; visible: boolean;
  position: Vec3; rotation: Vec3; params: Record<string, number>; // metres; angles inside params in degrees
  model?: SurfaceModel;
  parentId?: string; viewLayerId?: string; locked?: boolean; order?: number;
  pivot?: Vec3;
  scale?: Vec3; // scale factor along the surface's own axes (1 = as built / as imported)
  unlinked?: boolean; // sizes and scale change independently instead of in proportion
  flip?: Vec3; // local scale signs: a symmetry copy is a true mirror image, e.g. [-1, 1, 1]
  video?: VideoRef; // content: shows only where a projector set to the 'surface' pattern lights it
  person?: PersonId; // which figure (model/people.ts)
  screen?: string; // motorized screen: the catalogue size it was set to (library/data/screens.ts); its measures are in params
  noLight?: boolean; // takes no projected light: drawn plain dark, left out of the numbers; still blocks light
  gain?: number; // how much light it sends back, against a matte white reference (none = the screen fabric's own, else 1): scales nits and how bright it looks, never lux
  through?: number; // see-through (glass): the share of light that goes on to what is behind it, 0 to 1 (none = 0, it stops the light)
  halfGain?: number; // degrees off the brightest direction where the gain is halved, as on a silver screen (none = the material's or fabric's own; 0 = the same all round): only a seat view counts it (library/data/shine.ts)
  fabric?: string; // where the gain was taken from: a motorized screen's fabric (library/data/screens.ts) or a usual material (materials.ts); none = a typed gain
  rear?: boolean; // wall or motorized screen for rear projection: the image shows on the side away from the projector
  roomPart?: RoomPart; // which wall of a ready-made room this is (its anchor holds the sizes, model/room.ts)
  holes?: [number, number, number, number][]; // only on the resolved copy: openings cut by doors standing in this wall
  levels?: number[]; // scaffold-tower: platform heights above the floor (m)
  plan?: string; // floor: a floor plan printed on it (asset id in project.assets), always seen, with projected light on top
  planFrom?: { asset: string; edit: PictureEdit }; // an edited plan: the picture as it came, and what was done to it
  planOff?: boolean; // that picture is hidden
  image?: string; // content as an image: asset id in project.assets (video wins if both are set)
  patternColor?: string; // colour of a Scan grid, Diagonal scan or Radar shown as content
  pattern?: TestPattern; // content as a test pattern, drawn at the surface's own size (grid, checker, bars, white, scan, radar)
}
export type RoomPart = 'floor' | 'back' | 'front' | 'left' | 'right';
export interface RoomSize { width: number; depth: number; height: number; } // width shows as Length
export interface Seat { id: string; name: string; position: Vec3; eyeHeight: number; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; visible?: boolean; }
// A calibration camera (library/data/cameras.ts): its specs are copied from the kit, so a file stays self-contained. Data axes:
// rotation 0 looks along -Z, like a projector. Angles of view in degrees, as the maker prints them.
export interface CalCamera { id: string; name: string; color: string; position: Vec3; rotation: Vec3;
  model: string; lens: string; sensor: string; resX: number; resY: number; fps?: number; fovH: number; fovV: number; multicam: boolean; source: string;
  parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; visible?: boolean; pivot?: Vec3; }
// Anchor (a pivot that elements hang from) or group (same, but a click on a member picks the whole group).
// Members keep world coordinates; moving or turning the node carries them along.
export interface SceneNode { id: string; name: string; type: 'anchor' | 'group'; position: Vec3; rotation: Vec3; visible: boolean; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; pivot?: Vec3;
  room?: RoomSize; // a ready-made room's anchor
  component?: boolean; componentName?: string; scale?: Vec3; } // component: the copy that holds the component's real members; scale: that copy's own scale (component only)
// Another copy of a component, placed elsewhere: the component's members moved from the component's pose (and scale) to this one.
// Every copy is equal for the person (like SketchUp): any copy can be edited, scaled or flipped (a negative scale axis is a flip).
export interface Instance { id: string; name: string; componentId: string; position: Vec3; rotation: Vec3; visible: boolean; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; pivot?: Vec3; scale?: Vec3; }
// Live copies of its source elements: a line array, a ring around position (Y axis), or a mirror image across
// the plane through position (normal X or Z). Copies are generated, never stored; Bake turns them into real ones.
// An effector is a folder: its sources are its children, so moving it carries them. A line array also turns its row
// (step is in its own axes). Symmetry mirrors across the plane through position with normal X, Y or Z.
export interface Effector {
  id: string; name: string; effect: 'line' | 'circle' | 'mirror'; sourceIds: string[]; visible: boolean; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number;
  position: Vec3; rotation?: Vec3; count: number; step: Vec3; angleDeg: number; axis: 'x' | 'y' | 'z';
  spread?: 'start' | 'centre'; // line / circle: copies go on from the source (none), or balance on it (odd: source in the middle; even: it moves half a step to #n/2)
}
// A distance between two points; lives in a folder like any element. label replaces the shown distance; note is a second line.
// A measurement end tied to a surface: f is its place as a fraction of the surface's own box, so it follows moves, turns and resizes
// (0.5 + metres on an axis where the surface is flat). On a projector: f is in metres in its own axes, or the + of its image centre.
export interface MeasureAnchor { id: string; f: Vec3; plus?: boolean; }
// offset: how far the drawn line was moved off the points it measures, in the axes of the surface it is tied to (measureOffset() gives it in the world).
export interface Measurement { id: string; a: Vec3; b: Vec3; aAt?: MeasureAnchor; bAt?: MeasureAnchor; cAt?: MeasureAnchor; offset?: Vec3; parentId?: string; viewLayerId?: string; locked?: boolean; order?: number; visible?: boolean; note?: string; label?: string; textSize?: number; color?: string; // textSize: letters in px on screen (fontSize, in metres, of older files is not read); color: none = the Settings default
  auto?: { what: 'width' | 'depth' | 'height' | 'clear' | 'radius' | 'diameter' | 'arc' | 'angle' | 'throw' | 'lens' | 'gap' | 'x' | 'y' | 'z'; name: string; side?: number }; // made by Automatic dimension (scene/auto-dimensions.ts) of the items in aAt and bAt, which then only say what it measures. side: which face, or how many steps a line stands aside. x, y, z: from the origin, as the person names the axes (Z up)
  arc?: { c: Vec3; u: Vec3; v: Vec3; deg: number; angle?: true }; // runs along a curve, c + u·cos + v·sin over deg, a and b its ends. angle: shows the degrees, not the length. Drawn by hand (no auto): cAt is the corner of the angle, or the point between the ends (scene/arcs.ts)
  guide?: 'line' | 'point'; dir?: Vec3; of?: string; } // left by the tape: 'line' runs endlessly through b along dir, 'point' is a dotted line from a to b. Its ends don't follow surfaces. of: the angle whose second side it is; the two stay linked
// One share preview. snapshot: a link that never changes; live: a link renewed at every Save; file: saved on this device.
// What a snapshot link shows (src/share/versions.ts). In a share: shows = the version its link shows now, none = the one it was made with; kept = the pages it showed before, closed, that no other link shows.
export interface Version { id: string; name: string; at: number; options: { id: string; name: string }[]; hidden?: string[] } // hidden: the dimensions left out (lineKey in src/share/client-project.ts)
export interface Share { id: string; project: string; name: string; kind: 'snapshot' | 'live' | 'file'; options: { id: string; name: string }[]; hidden?: string[]; at: number; pin?: string; fileId?: string; room?: string; views?: string; stopped?: number; shows?: Version; kept?: (Version & { fileId: string })[] } // stopped: since when nobody can open its link; its file waits on Drive for a new start. room: where a live link's cursor and edits pass; unguessable. project: a copy of the project doesn't own its links; fileId: on Google Drive
// Everything placed in the scene. Each design option has its own.
export interface Stage { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; cameras: CalCamera[]; measurements: Measurement[]; nodes: SceneNode[]; effectors: Effector[]; instances: Instance[]; }
export interface Layer { id: string; name: string; stage?: Stage; } // a design option (top right), shown as "Option". stage: its items while another option is active (model/options.ts)
// A display layer (Layers tab): elements are assigned to one; hidden = not drawn and gives no light; locked = can't be clicked in the view.
// Elements with no viewLayerId are on the built-in Default layer, which is always shown and unlocked.
export interface ViewLayer { id: string; name: string; color: string; visible: boolean; locked: boolean; }
// A zone: a project inside the project, with a scene, options, views and settings of its own. data: its parts while another zone is open (model/options.ts).
export interface Zone { id: string; name: string; data?: ZoneData; }
export type ZoneData = Stage & Pick<Project, 'layers' | 'activeLayerId' | 'views' | 'defaultViewId' | 'viewLayers' | 'activeViewLayerId' | 'settings' | 'report'>;
export type AnalysisMode = 'coverage' | 'overlap' | 'pixels' | 'brightness' | 'acuity' | 'cameras';
export type ShotUnit = Settings['brightnessUnit'] | Settings['pixelUnit']; // what a report picture's colours measure
// From and to of the colour scales. brightness is kept in lux and serves nits too (÷ π); contrast has its own. pixels: mm; density: px/m.
export type Ranges = Record<'pixels' | 'density' | 'brightness' | 'contrast', [number, number]>;
export interface Settings {
  mode: AnalysisMode; pixelUnit: 'mm' | 'px/m' | 'stretch' | 'sharp'; brightnessUnit: 'lux' | 'nits' | 'contrast'; // contrast: the map shows projector light against the ambient light
  ranges: Ranges; scaleRev: number; efficiency: number; // scaleRev: none in a file from before 1.8.4 (model/file.ts)
  snap: { on: boolean; move: number; rotateDeg: number }; acuitySeatId: string | null;
  steps: number; // colour bands for pixel size / brightness; 0 = smooth
  blend?: boolean; // simulate edge blending: overlapping images fade into each other (no hotspot)
  ambient?: number; // ambient light already on the surfaces, lux (none = 0): never part of lux / nits, only sets the contrast and washes out the picture
}
export type ScaleRef = 'off' | 'person' | 'cube' | 'car' | 'all';
// How the scene is drawn: the switches of the view bar, plus Blend.
export interface ViewLook { grid: boolean; beams: boolean; proxy: boolean; wire: boolean; scale: ScaleRef; blend: boolean; }
// A named camera preset saved from the stage, with the analysis it shows (used by the report). No look (saved by an older version): the display stays as it is.
export interface SavedView { id: string; name: string; kind: 'persp' | 'top' | 'bottom' | 'front' | 'back' | 'side' | 'left' | 'iso' | 'seat'; seatId?: string; position: Vec3; target: Vec3; up: Vec3; zoom: number; mode: AnalysisMode; look?: ViewLook; }
export type ReportStyle = 'sheet' | 'classic'; // Drawing sheet (none chosen): a frame with a title block; Classic: the pages as they were up to 1.6.0
// Report layout: technical (tables, on `paper` from PAPERS in src/report/design.ts, A4 when absent) or a client presentation; its pages in order, each on or off, its editable text, and the style of each layout.
export interface ReportDesign { layout?: 'technical' | 'presentation'; pages?: ReportPage[]; text?: Record<string, string>; logo?: boolean; paper?: string; portrait?: boolean; style?: Partial<Record<'technical' | 'presentation', ReportStyle>>; theme?: Partial<Record<'technical' | 'presentation', 'light' | 'dark'>>; targets?: Partial<Record<'lit' | 'lux' | 'loss' | 'even' | 'contrast' | 'pixel', number>>; }
export interface ReportPage { id: string; on: boolean; own?: CustomPage; edit?: PageEdit; }
// What the person changed on a standard page; anything left out is written from the project. points: its bullets, one per line. hide: views left off the Views pages.
export interface PageEdit { title?: string; note?: string; points?: string; picture?: PagePicture; hide?: string[]; }
// A page of the person's own (src/report/pages.ts). text: paragraphs, or the rows of a table.
export interface CustomPage { kind: 'picture' | 'mixed' | 'two' | 'four' | 'text' | 'table'; title: string; pictures: PagePicture[]; text: string; }
// One picture: an uploaded image (asset), else a view: a saved one's id or a standard one ('std:…'), in its own analysis or this mode.
export interface PagePicture { asset?: string; view?: string; mode?: AnalysisMode | 'stretch' | 'sharp' | 'contrast'; caption?: string; }
export interface Project extends Stage { // its own lists are the active option's, in the active zone
  schemaVersion: 3 | 4; // 4: it has zones, which older versions can't keep
  id: string; name: string; views: SavedView[]; layers: Layer[]; activeLayerId: string; settings: Settings;
  assets: Record<string, Asset>; sprinkles: Record<string, unknown>;
  zones?: Zone[]; activeZoneId?: string; // none = the project is one scene
  viewLayers?: ViewLayer[];
  activeViewLayerId?: string; // the display layer new items go on; none (or a deleted layer) = Default
  defaultViewId?: string; // the starred view: a share preview opens on it (and Reset view goes back to it), and it is the main picture of both reports
  logoAssetId?: string; // image shown on the report, and on test patterns that ask for the logo
  shares?: Share[]; // what was given to clients, with the PINs so they can be looked up again; never in a client's file, and Undo leaves it alone
  report?: ReportDesign; // report layout choices (src/report/design.ts); none = the person's default
}
