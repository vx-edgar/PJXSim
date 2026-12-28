// The tools Claude gets, shared by the connector server (connector/server.mjs) and the app (src/connector/handlers.ts).
// Plain JS so the server runs on plain Node with no build. Coordinates as the person sees them: metres, Z up.
// file: what the server does with a path before / after the app runs the tool ('read-text' | 'read-base64' | 'write').

const xyz = (what) => ({ type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: `${what}: [x, y, z] in metres, Z up (x right, y away from the front, z up)` });
const id = { type: 'string', description: 'Element id, as get_project lists it' };
const path = (ext) => ({ type: 'string', description: `Absolute file path on this computer (~ allowed)${ext ? `; ${ext} is added if missing` : ''}` });
const overwrite = { type: 'boolean', description: 'Replace the file if it exists (default false)' };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

const projectorFields = {
  name: { type: 'string' },
  model_id: { type: 'string', description: 'Library model id (search_library); sets brand, lumens, resolution and lens limits' },
  lens_id: { type: 'string', description: 'Lens id of that model (default: its first lens)' },
  position: xyz('Lens position'),
  aim_at: xyz('Point the image centre lands on (sets pan and tilt)'),
  pan: { type: 'number', description: 'Degrees, turn about the up axis' },
  tilt: { type: 'number', description: 'Degrees, + aims up' },
  roll: { type: 'number', description: 'Degrees about the lens axis' },
  throw_ratio: { type: 'number', description: 'Throw distance / image width; kept inside the lens range' },
  shift_h: { type: 'number', description: 'Horizontal lens shift, % of image width; kept inside the lens range' },
  shift_v: { type: 'number', description: 'Vertical lens shift, % of image height; kept inside the lens range' },
  lumens: { type: 'number' },
  res_x: { type: 'integer' }, res_y: { type: 'integer' },
  on: { type: 'boolean', description: 'false switches the projector off (no light, not analysed)' },
};
const surfaceFields = {
  name: { type: 'string' },
  position: xyz('Position'),
  rotation: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'Rotation about X, Y, Z (Z up), degrees' },
  width: { type: 'number', description: 'metres (wall, floor, box)' },
  height: { type: 'number', description: 'metres (wall, box, column, curved)' },
  depth: { type: 'number', description: 'metres (floor, box)' },
  radius: { type: 'number', description: 'metres (column, curved, dome, sphere)' },
  angle_deg: { type: 'number', description: 'Arc of a curved screen, degrees' },
  gain: { type: 'number', description: 'Screen gain: light sent back against a matte white reference (1). Changes nits, not lux' },
  on: { type: 'boolean', description: 'false hides the surface' },
};

export const TOOLS = [
  { name: 'get_project', description: 'Everything in the open PJxSim project: projectors (model, lens, lumens, position, aim, where the image centre lands, throw distance, image size), surfaces, seats, groups, saved views, analysis mode and selection. Call this first.',
    inputSchema: obj({}) },
  { name: 'get_stats', description: 'Coverage, blend and shadow share, brightness (lux, and nits with each surface\'s gain) pixel size and stretch (long side ÷ short side), and sharpness in % (100 = in focus; null when the maker\'s lens figures are not known) over the visible surfaces, or the ones given. Brightness and sharpness figures are planning estimates, not site measurements.',
    inputSchema: obj({ surface_ids: { type: 'array', items: { type: 'string' } } }) },
  { name: 'search_library', description: 'Find projector models and lenses in the built-in library (makers\' spec sheets) and the person\'s own models.',
    inputSchema: obj({ query: { type: 'string', description: 'Words to match, e.g. "panasonic rq35"' }, brand: { type: 'string' }, min_lumens: { type: 'number' }, limit: { type: 'integer', description: 'default 20' } }) },
  { name: 'add_projector', description: 'Add a projector. Give a library model_id (and lens_id) for a real one, or none for a generic one.', inputSchema: obj(projectorFields) },
  { name: 'edit_projector', description: 'Change a projector: model, lens, position, aim, zoom, shift, lumens, resolution, on / off.', inputSchema: obj({ id, ...projectorFields }, ['id']) },
  { name: 'add_surface', description: 'Add a simple surface (wall, floor, box, column, curved screen, dome, sphere).',
    inputSchema: obj({ kind: { type: 'string', enum: ['wall', 'floor', 'box', 'column', 'curved', 'dome', 'sphere'] }, ...surfaceFields }, ['kind']) },
  { name: 'edit_surface', description: 'Move, turn, resize, rename or hide a surface, or set its gain.', inputSchema: obj({ id, ...surfaceFields }, ['id']) },
  { name: 'add_seat', description: 'Add a viewer position (used by the Acuity analysis and seat views).',
    inputSchema: obj({ name: { type: 'string' }, position: xyz('Floor point under the viewer'), eye_height: { type: 'number', description: 'metres, default 1.2' } }) },
  { name: 'delete_items', description: 'Delete elements by id (a group takes its contents). Undo brings them back.',
    inputSchema: obj({ ids: { type: 'array', items: { type: 'string' }, minItems: 1 } }, ['ids']) },
  { name: 'select_items', description: 'Select elements in the app, as a click would, and optionally frame them in the view.',
    inputSchema: obj({ ids: { type: 'array', items: { type: 'string' } }, frame: { type: 'boolean' } }, ['ids']) },
  { name: 'set_analysis', description: 'Switch the analysis shown on the surfaces.',
    inputSchema: obj({ mode: { type: 'string', enum: ['coverage', 'overlap', 'pixels', 'brightness', 'acuity'] }, brightness_unit: { type: 'string', enum: ['lux', 'nits'] }, pixel_unit: { type: 'string', enum: ['mm', 'px/m', 'stretch', 'sharp'] } }, ['mode']) },
  { name: 'set_view', description: 'Point the camera: perspective, a flat view, or through a projector\'s lens; then frame the whole scene or the given ids.',
    inputSchema: obj({ view: { type: 'string', enum: ['persp', 'top', 'front', 'back', 'side', 'left', 'iso'] }, lens_of: { type: 'string', description: 'Projector id: look through its lens instead' }, frame_ids: { type: 'array', items: { type: 'string' } } }) },
  { name: 'screenshot', description: 'A picture of the 3D view as it is on screen now.', inputSchema: obj({ max_width: { type: 'integer', description: 'default 1280' } }) },
  { name: 'check_clearance', description: 'Free space round each projector\'s case against the maker\'s minimum; lists every side that is too close. show: draw it in the view.',
    inputSchema: obj({ show: { type: 'boolean' } }) },
  { name: 'undo', description: 'Undo the last edits (yours or the person\'s).', inputSchema: obj({ steps: { type: 'integer', description: 'default 1' } }) },
  { name: 'redo', description: 'Redo what undo took back.', inputSchema: obj({ steps: { type: 'integer', description: 'default 1' } }) },
  { name: 'new_project', description: 'Start a new, empty project (the current one stays in Recent projects).', inputSchema: obj({ name: { type: 'string' } }) },
  { name: 'rename_project', description: 'Rename the open project.', inputSchema: obj({ name: { type: 'string' } }, ['name']) },
  { name: 'open_project', description: 'Open a saved .pjx.json project file. It replaces what is on screen; the current one stays in Recent projects.',
    inputSchema: obj({ path: path() }, ['path']), file: 'read-text' },
  { name: 'save_project', description: 'Save the project as a .pjx.json file (models included).', inputSchema: obj({ path: path('.pjx.json'), overwrite }, ['path']), file: 'write', ext: '.pjx.json' },
  { name: 'export_report', description: 'Write the report as an HTML page (open it in a browser to print or save as PDF). layout: technical (default) or presentation.',
    inputSchema: obj({ path: path('.html'), layout: { type: 'string', enum: ['technical', 'presentation'] }, overwrite }, ['path']), file: 'write', ext: '.html' },
  { name: 'export_csv', description: 'Write the projector schedule with every parameter as CSV.', inputSchema: obj({ path: path('.csv'), overwrite }, ['path']), file: 'write', ext: '.csv' },
  { name: 'import_model', description: 'Import a 3D model file (OBJ, GLB / glTF, DAE, FBX, SKP) or a projector table (.csv / .txt). A model opens the size check card in the app for the person to confirm the units.',
    inputSchema: obj({ path: path() }, ['path']), file: 'read-base64' },
];

export const INSTRUCTIONS = 'PJxSim plans projection mapping. Lengths are metres with Z up (x right, y away from the front, z up); angles are degrees; lens shift is % of image width (H) or height (V). Every brightness figure is a planning estimate, not a site measurement: say so. Each change you make is one undo step in the app, labelled "Claude: …". Start with get_project; use screenshot to see the view.';
