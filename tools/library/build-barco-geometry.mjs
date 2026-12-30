// Barco bodies and lenses from Barco's public STEP files (Support > Technical drawings, https://www.barco.com/en/support).
// Writes our simplified meshes to public/library/barco-meshes.json and the measured facts to src/library/data/barco-geometry.json.
//
// Run: tessellate each .stp with step2bin.py into $STEP_BIN/<id>.bin and again with a vent area (1500) into $CAD_BIN/<id>.bin,
// then `node tools/library/build-barco-geometry.mjs [id,id]`.
import fs from 'fs';
import path from 'path';
import { aheadOf, body, exitFace, lens, read } from './step-geo.mjs';

const BIN = process.env.STEP_BIN ?? 'step-bin', CAD = process.env.CAD_BIN ?? 'cad-bin';
// slats: a plain box behind open grilles, mm inside the case and mm deep. slot: the widest gap (mm) that gets a lid. err: how far simplifying may move a face (mm).
// lenses: groups of the body's own file, or a file of their own: { bin, turn, r }, r = how far the lens parts reach from the axis when that file holds the case too, or groups there (its cradle left out).
// size: the sheet's W x H x D (mm). turn: the CAD's lens points to -Z. axis: the lens axis in the CAD's x, y. radius: how far the lens parts reach from it. top: the case top in the CAD's y.
const BODIES = [
  { id: 'g62', tde: 9681, size: [484, 195, 529], axis: [0, 0], radius: 62, lens: 'g-122', lenses: {
    'g-122': null, 'g-036': { bin: 'g60ust', turn: false, groups: [[144, 144], [155, 164], [171, 171], [178, 178], [182, 182], [184, 187]], whole: true } } },
  { id: 'g100', tde: 11041, size: [650, 251, 710], turn: true, axis: [0, 0], top: 122.6, err: 0.3, radius: 72, lenses: {
    'gc-065': { bin: 'l188', turn: true }, 'gc-084': { bin: 'l181', turn: [[0, -1, 0], [0, 0, 1]] }, 'gc-102': { bin: 'l182', turn: [[0, -1, 0], [0, 0, 1]] },
    'gc-120': { bin: 'l183', turn: [[-1, 0, 0], [0, 1, 0]] }, 'gc-150': { bin: 'l184', turn: [[-1, 0, 0], [0, 1, 0]] }, 'gc-200': { bin: 'l185', turn: [[-1, 0, 0], [0, 1, 0]] },
    'gc-400': { bin: 'l186', turn: false }, 'gc-720': { bin: 'l187', turn: true }, 'gcpp-075': { bin: 'l365', turn: false }, 'gcpp-108': { bin: 'l362', turn: false },
    'fldx-038': { bin: 'g100ust', turn: true, groups: [[0, 0], [5, 5]] } } },
  { id: 'g50', tde: 13763, size: [486, 181, 376], turn: true, axis: [0, 0], top: 101, radius: 62, slats: [16, 30], lenses: {
    'g-095': { bin: 'g50a', turn: true, r: 82 }, 'g-122': { bin: 'g50b', turn: true, r: 82 }, 'g-290': { bin: 'g50c', turn: true, r: 82 }, 'g-075': { bin: 'g50d', turn: true, r: 82 },
    'g-065': { bin: 'g50e', turn: true, r: 82 }, 'g-152': { bin: 'g50f', turn: true, r: 82 }, 'g-037': { bin: 'g50ust', turn: true, groups: [[422, 422]] } } },
  { id: 'i65', tde: 14488, size: [504, 198, 522], axis: [-62.9, 62.9], radius: 90, slats: [16, 30], lenses: {} }, // its lenses stand as on the I600
  { id: 'i90', tde: 14529, size: [531, 215, 596], turn: true, axis: [0, 0], radius: 95, lenses: {} }, // no lens in the file
  { id: 'udx', tde: 13652, size: [660, 350, 830], turn: [[0, -1, 0], [0, 0, 1]], axis: [-125, 194], radius: 110, skip: [0], lenses: {} },
  { id: 'qdx', tde: 13435, size: [660, 350, 830], axis: [116, 19], radius: 110, slot: 130, lens: 'tld-080' },
  // I600: the sheet prints 522 x 494 (W x L), the file is 504 wide and 522 long.
  // One file with all its lenses: the groups are the parts (STEP solids and shells) of the body and of each lens, in the file's order
  { id: 'i600', tde: 13270, size: [504, 198, 522], axis: [-62.9, 62.9], radius: 80, slats: [16, 30], groups: [[98, 122]], lenses: {
    'ild-140': [[0, 0], [123, 125]], 'ild-400': [[1, 1], [126, 126]], 'ild-037': [[2, 2], [127, 127]], 'ild-050': [[3, 83]],
    'ild-065': [[84, 89]], 'ild-080': [[90, 93], [128, 128]], 'ild-100': [[94, 94]], 'ild-210': [[95, 97]] } },
];
const BENT = { 'ild-037': [1, 0, 0], 'g-037': [-1, 0, 0], 'fldx-038': [-1, 0, 0] }; // the way a bent head looks, in the body frame
const MIRROR = { 'g-036': [0, 30, 20] }; // where the mirror of a back projecting lens stands, from the lens front (mm)
const only = process.argv[2]?.split(',');
const outMeshes = 'public/library/barco-meshes.json', outFacts = 'src/library/data/barco-geometry.json';
const kept = (f, empty) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : empty);
const made = {}, found = {}; // merged with what the files hold at the end, so several ids can run side by side
const note = 'Measured from Barco STEP data by tools/library/build-barco-geometry.mjs. mm, body frame: case centre, x right seen from behind, y up, lens towards -z.';

for (const s of BODIES) {
  if (only && !only.includes(s.id)) continue;
  const t0 = Date.now(), src = { file: path.join(BIN, s.id + '.bin'), cad: [path.join(CAD, s.id + '.bin')] };
  const opt = { turn: s.turn, top: s.top, small: 15, err: s.err ?? 0.5, bay: 45, groups: s.groups, skip: s.skip, slot: s.slot, slats: s.slats }, H = s.size[1], D = s.size[2];
  const first = body(src, s.size, { ...opt, measure: true }), f = s.turn ? 1 : -1; // first only the case's place, to know the axis in its frame
  const axis = [f * s.axis[0] - first.c[0], s.axis[1] - first.c[1]];
  const b = body(src, s.size, { ...opt, cutAhead: [...axis, s.radius] });
  made['barco-' + s.id] = b.mesh;
  const lenses = {};
  for (const [id, own] of Object.entries(s.lenses ?? { [s.lens]: null })) {
    let from = b.cut;
    if (Array.isArray(own)) from = read(src.file, s.turn, own);
    else if (own) { from = read(path.join(BIN, own.bin + '.bin'), own.turn, own.groups); if (own.r) from = aheadOf(from, axis[0] + b.c[0], axis[1] + b.c[1], own.r, b.c[2] - D / 2).cut; }
    const l = lens(null, b, D, { from, axis, all: true, err: 0.4, whole: own?.whole });
    made['barco-lens-' + id] = l.mesh;
    lenses[id] = { mesh: 'barco-lens-' + id, protrusion: l.protrusion, ring: l.ring, extent: l.extent, tris: l.tris, ...(BENT[id] && { exit: exitFace(l.local, BENT[id]) }), ...(MIRROR[id] && { exit: MIRROR[id] }) };
  }
  found[s.id] = { tde: s.tde, size: s.size, found: b.found, bbox: b.bbox, feet: b.feet, mesh: 'barco-' + s.id, tris: b.tris,
    mount: { x: +axis[0].toFixed(1), y: +(axis[1] + H / 2).toFixed(1) },
    lenses };
  console.log(s.id, JSON.stringify(found[s.id]), Date.now() - t0, 'ms');
}
const meshes = { ...kept(outMeshes, { meshes: {} }).meshes, ...made }, was = kept(outFacts, { bodies: {} }), facts = { ...was, note, bodies: { ...was.bodies, ...found } };
fs.writeFileSync(outMeshes, JSON.stringify({ source: 'From Barco STEP data, vent holes filled (see src/library/data/barco-geometry.json)', meshes }));
fs.writeFileSync(outFacts, JSON.stringify(facts, null, 1));
console.log('meshes', Object.keys(meshes).length, (fs.statSync(outMeshes).size / 1e6).toFixed(2), 'MB');
