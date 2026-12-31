// Panasonic bodies and lenses from Panasonic's public STEP data ("Step data" on each projector's Resources page,
// https://pim-api.connect.panasonic.com/mediaStream/<id>). Writes our simplified meshes to
// public/library/panasonic-meshes.json and the measured facts to src/library/data/panasonic-geometry.json.
//
// Run: unzip the STEP zips into $STEP_DIR, tessellate each .stp with step2bin.py into $STEP_BIN (same relative name,
// "/", " ", ",", "(", ")" turned into "_", .bin, with --fine); then `node tools/library/build-panasonic-geometry.mjs [ids]`.
// OUT=<folder> writes the meshes there, a file per body, so several can run side by side; `merge` as the id puts them together.
import fs from 'fs';
import path from 'path';
import { pack, unpack } from './mesh-pack.mjs';
import { body, lens, exitFace, withoutChips } from './step-geo.mjs';

const FINE = { err: 0.15 }; // how far simplifying may move a face (mm)
// lenses that need more triangles (many thin rings), a plain ring over their lettering, or the case's bay frame left out
const LENS = { D3LES20: { max: 30000 }, DLE170: { plate: [39.3, 43, 6.2] }, ELS20: { radius: 60 }, ELW21: { radius: 60 } };

const CHIPS = ['d3les250', 'd3leu101', 'd3lew201', 'd3lew300']; // only in the RQ45K's files, which have case and lens in one piece

const BIN = process.env.STEP_BIN ?? 'step-bin';
const bin = (dir, file, root = BIN) => path.join(root, (dir ? `${dir}/${file}` : file).replace(/[/ ,()]/g, '_') + '.bin');
const STEP = 'https://pim-api.connect.panasonic.com/mediaStream/';

// logo: places on the case to smooth over (logos, lettering): [axis 0-2 = x y z, side, from and to along the next two axes], mm round
// the case centre. floor: a plate that ends an open lens bay. fine: settings of its own.
// Each body: its STEP zip, spec-sheet case size W x H x D (mm, as printed), the files, and its lenses (file suffix -> lens).
const SERIES = [
  { id: 'rq50k', zip: 184301, size: [720, 445, 1070], dir: 'PT-RQ50K Step data', pre: 'RQ50K_', suf: '_FACE', body: { file: 'FACE' },
    lenses: ['D3QS400', 'D3QT500', 'D3QT600', 'D3QT700', 'D3QT800', 'D3QW300', 'D3QW200_D', 'D3QW200_L', 'D3QW200_R', 'D3QW200_U'] },
  { id: 'rq35k', logo: [[1, 1, -50, -120, 50, 120]], zip: 184303, size: [598, 353, 780], dir: 'PT-RQ35K2(RQ35K) series Step data', pre: 'RQ35K2(RQ35K) series_', suf: '_FACE', body: { file: 'FACE' },
    lenses: ['D3LEF70', 'D3LES20', 'D3LET30', 'D3LET40', 'D3LET80', 'D3LEU100_D', 'D3LEU100_L', 'D3LEU100_R', 'D3LEU100_U', 'D3LEW10',
      'D3LEW200_D', 'D3LEW200_L', 'D3LEW200_R', 'D3LEW200_U', 'D3LEW50', 'D3LEW60', 'D75LE10', 'D75LE20', 'D75LE30', 'D75LE40', 'D75LE50', 'D75LE6', 'D75LE8', 'D75LE90', 'D75LE95'] },
  { id: 'rq25k', zip: 184304, size: [550, 220, 570], dir: 'PT-RQ25K series_PT-RZ14K Step data', pre: 'RQ25K series, RZ14K_', suf: '_FACE', body: { file: 'FACE' },
    lenses: ['D3LEF70', 'D3LES20', 'D3LET30', 'D3LET40', 'D3LET80', 'D3LEU100', 'D3LEW10', 'D3LEW200', 'D3LEW50', 'D3LEW600', 'D3LEW60',
      'D75LE10', 'D75LE20', 'D75LE30', 'D75LE40', 'D75LE50', 'D75LE6', 'D75LE8', 'D75LE90', 'D75LE95'] },
  { id: 'rq45k', logo: [[1, 1, -60, -95, 60, 95]], fine: { flat: 0.4, max: 70000 }, zip: 184302, size: [598, 352, 780], dir: 'PT-RQ45K series Step data', pre: 'RQ45K series_', suf: '_SRF', body: { pair: ['D3LES20', 'D3LET80'] },
    lenses: ['D3LEF70', 'D3LES20', 'D3LES250', 'D3LET30', 'D3LET40', 'D3LET80', 'D3LEU101', 'D3LEW10', 'D3LEW201', 'D3LEW300', 'D3LEW50', 'D3LEW600', 'D3LEW60', 'D75LE95'] },
  { id: 'req15', logo: [[1, 1, -16, -80, 20, 80]], zip: 184306, size: [498, 212, 538], dir: 'PT-REQ15, REZ15 series Step data', pre: 'REQ15, REZ15 series_', suf: '_SRF', body: { file: 'SRF', bare: true },
    lenses: ['C1S600(standard lens)', 'C1U100', 'C1U200', 'C1W300', 'C1W400', 'C1W500'] },
  { id: 'rq7', fine: { max: 50000 }, logo: [[1, 1, -20, -75, 20, 75], [0, 1, -21, -44, 6.5, 26], [0, 1, 0, -157, 6.5, -92]], floor: [0, 0, 75, 110], zip: 184305, size: [498, 170, 440], bottom: 'feet', dir: 'PT-RQ7 series Step data', pre: 'RQ7 series_', suf: '_SRF', body: { pair: ['DLE150', 'DLE450'] },
    lenses: ['DLE020', 'DLE035', 'DLE055', 'DLE060', 'DLE085', 'DLE105', 'DLE150', 'DLE170', 'DLE250', 'DLE350', 'DLE450'] },
  { id: 'mz20k', zip: 184308, size: [650, 185, 440], dir: 'PT-MZ20K(MZ16K) series Step data', pre: 'MZ20K(MZ16K) series_', suf: '_FACE', body: { file: 'FACE' },
    lenses: ['EMS600', 'EMT700', 'EMT800', 'EMU100_SRF!', 'EMW200', 'EMW300', 'EMW400', 'EMW500'] },
  { id: 'mz882', fine: { flat: 0.25 }, zip: 184307, size: [561, 190, 437], dir: 'PT-MZ882(MZ880) series Step data', pre: 'MZ882(MZ880) series_', suf: '_FACE', body: { pair: ['ELW20', 'ELT23'] },
    lenses: ['ELS20', 'ELU20', 'ELW20', 'ELW21', 'ELW22', 'ELT22', 'ELT23'] }, // the standard lens file is "ET-ELS20(standard lens)": tessellated as ELS20
  { id: 'htq20', floor: [0, 0, 78, 110], zip: 188201, size: [590, 220, 600], dir: '', pre: 'HTQ20_D3LES250_STANDARD_LENS', suf: '', body: { file: '_SRF', bare: true, single: 'D3LES250' }, lenses: [] },
  { id: 'frq60', logo: [[1, 1, -15, -75, 40, 75], [1, 1, 133, -64, 159, 64]], builtIn: true, zip: 184294, size: [498, 168, 460], bottom: 'feet', dir: 'PT-FRQ60 series Step data', pre: 'FRQ60 series', suf: '', body: { file: '_FACE', bare: true }, lenses: [] },
  { id: 'frz60', logo: [[1, 1, -15, -75, 40, 75], [1, 1, 133, -64, 159, 64]], builtIn: true, zip: 184310, size: [498, 168, 460], bottom: 'feet', dir: 'PT-FRZ60 series Step data', pre: 'FRZ50 series', suf: '', body: { file: '_FACE', bare: true }, lenses: [] },
  { id: 'frz55', logo: [[1, 1, -15, -75, 40, 75], [1, 1, 133, -64, 159, 64]], builtIn: true, zip: 184293, size: [498, 168, 460], bottom: 'feet', dir: 'PT-FRZ55 Step data', pre: 'FRZ55', suf: '', body: { file: '_FACE', bare: true }, lenses: [] },
  // portable (built-in zoom lens); the CMZ50's lens is a mirror inside the body (its "front" here is the side that faces the screen)
  { id: 'vmz82', logo: [[1, 1, -18, -68, 18, 68]], builtIn: true, zip: 184297, size: [399, 115, 348], dir: 'PT-VMZ82 series Step data', pre: 'VMZ82 serie', suf: '', lensAt: [95.5, 51], body: { file: '_SRE', bare: true }, lenses: [] },
  { id: 'vmz5es', logo: [[1, 1, -18, -68, 18, 68]], builtIn: true, zip: 184296, size: [399, 115, 348], dir: 'PT-VMZ5ES Step data', pre: 'VMZ5ES', suf: '', lensAt: [95.5, 51], body: { file: '_SRF', bare: true }, lenses: [] },
  { id: 'vmz61', fine: { max: 90000 }, logo: [[1, 1, -18, -68, 18, 68]], builtIn: true, zip: 184298, size: [399, 133, 348], bottom: 'feet', dir: 'PT-VMZ61 series Step data', pre: 'VMZ61 series', suf: '', lensAt: [95.5, 51], body: { file: '_FACE', bare: true }, lenses: [] },
  { id: 'lmz460', logo: [[1, 1, 57, -49, 85, 49]], builtIn: true, zip: 184309, size: [349, 105, 309], bottom: 'feet', dir: 'PT-LMZ460 series Step data', pre: 'LMZ460 series', suf: '', lensAt: [57.5, 42], body: { file: '_FACE', bare: true }, lenses: [] },
  { id: 'vmz7st', builtIn: true, zip: 184299, size: [414, 120, 424], dir: 'PT-VMZ7ST series Step data', pre: 'VMZ7ST series', suf: '', lensAt: [88, 56], body: { file: '_SRF', bare: true }, lenses: [] },
  { id: 'tmz400', builtIn: true, zip: 184300, size: [349, 105, 370], bottom: 'feet', dir: 'PT-TMZ400 series Step data', pre: 'TMZ400 series', suf: '', lensAt: [57.5, 40], body: { file: '_FACE', bare: true }, lenses: [] },
  { id: 'cmz50', logo: [[1, 1, -72, -60, -38, 60]], builtIn: true, zip: 184295, size: [495, 160, 421], dir: 'PT-CMZ50 Step data', pre: 'CMZ50', suf: '', turn: true, mirrorAt: [0, 56.2, 352], body: { file: '_SRF', bare: true }, lenses: [] },
];
const only = process.argv[2]?.split(',');
const file = (s, n, root) => {
  if (n.endsWith('!')) return bin(s.dir, s.pre + n.slice(0, -1), root); // suffix already in the name
  return bin(s.dir, s.pre + n + s.suf, root);
};
const bodyFile = (s, root) => bin(s.dir, s.pre + s.body.file, root);

const OUT = process.env.OUT;
const outMeshes = 'public/library/panasonic-meshes.json', outFacts = 'src/library/data/panasonic-geometry.json';
const meshes = fs.existsSync(outMeshes) ? JSON.parse(fs.readFileSync(outMeshes, 'utf8')).meshes : {};
const facts = fs.existsSync(outFacts) ? JSON.parse(fs.readFileSync(outFacts, 'utf8')) : { note: '', bodies: {} };
facts.note = 'Measured from Panasonic STEP data by tools/library/build-panasonic-geometry.mjs. mm, body frame: case centre, x right seen from behind, y up, lens towards -z.';

const lensKey = (n) => 'pana-lens-' + n.replace(/\(.*\)|!|_SRF/g, '').toLowerCase().replace(/_/g, '-');
const fresh = new Set();
for (const s of SERIES) {
  if (only && !only.includes(s.id)) continue;
  const [W, H, D] = s.size, t0 = Date.now();
  const pair = s.body.pair?.map((n) => file(s, n)), src = pair ? { pair, cad: pair } : { file: bodyFile(s) };
  // sizes measured "with legs at shortest position": the case bottom is found from the flat underside, feet below
  const bopt = { fine: { ...FINE, plain: s.logo ?? [], ...s.fine }, floor: s.floor, ...(s.bottom && { bottom: 0 }), ...(s.turn && { turn: true }) };
  let b = body(src, s.size, s.body.single ? { ...bopt, fine: { ...FINE, rough: true } } : bopt);
  if (s.body.single) { // the standard lens is in the body file: find its axis, then leave it out of the body
    const r = lens(null, b, D, { from: b.full, radius: 140, measure: true }).ring;
    b = body(src, s.size, { ...bopt, cutAhead: [r.c[0], r.c[1], 140] });
  }
  const f = { zip: STEP + s.zip, size: s.size, found: b.found, centre: b.c.map(Math.round), bbox: b.bbox, feet: b.feet, mesh: 'pana-' + s.id, tris: b.tris, lenses: {} };
  meshes['pana-' + s.id] = b.mesh;
  // the lens mount axis: the median front-ring centre of the straight lenses (their front element is round, on axis)
  const rows = [];
  for (const n of s.lenses) {
    if (!fs.existsSync(file(s, n))) { f.lenses[n] = { missing: true }; continue; }
    rows.push([n, lens(file(s, n), b, D, { measure: true })]);
  }
  // the lens mount axis: the median front-ring centre (most lenses are straight, their front element round and on axis)
  const med = (k) => { const v = rows.map(([, l]) => l.ring.c[k]).sort((a, c) => a - c); return v.length ? v[v.length >> 1] : 0; };
  const axis = [med(0), med(1)];
  f.mount = { x: axis[0], y: Math.round(axis[1] + H / 2) };
  for (const [n] of rows) {
    const l = lens(file(s, n), b, D, { axis, deep: 40, ...LENS[n], fine: { ...FINE, max: LENS[n]?.max ?? 12000, panel: 300, slot: 0 } });
    const k = lensKey(n);
    if (!fresh.has(k)) { meshes[k] = l.mesh; fresh.add(k); } // a lens's own shape is the same on every body: first series in this run wins
    // a bent head: its front face (the "ring" found at the tip) sits well off the mount axis, on the side it turns to
    const dx = l.ring.c[0] - axis[0], dy = l.ring.c[1] - axis[1], bent = Math.hypot(dx, dy) > 40;
    const dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0, 0] : [0, Math.sign(dy), 0];
    f.lenses[n] = { mesh: k, protrusion: l.protrusion, ring: l.ring, extent: l.extent, tris: l.tris,
      ...(bent && { bent: { dir, exit: exitFace(l.local, dir) } }) };
  }
  if (s.body.single) { // one file holds body and its standard lens: the lens is what lies ahead of the case front on the axis
    const l = lens(null, b, D, { from: b.cut, axis, all: true, fine: { ...FINE, max: 12000, panel: 300, slot: 0 } }); // the parts cut from the body, rear in the bay included
    meshes[lensKey(s.body.single) + '-' + s.id] = l.mesh; fresh.add(lensKey(s.body.single) + '-' + s.id);
    f.lenses[s.body.single] = { mesh: lensKey(s.body.single) + '-' + s.id, protrusion: l.protrusion, ring: l.ring, extent: l.extent, tris: l.tris, note: 'standard lens in the body file' };
  }
  if (s.builtIn) { // a fixed lens that is part of the body: measure where it is (the body mesh keeps it)
    if (s.mirrorAt) { // the beam leaves a mirror window on top: x, mm below the top, mm behind the screen-side face
      const [x, down, back] = s.mirrorAt;
      f.lenses['Built-in lens'] = { builtIn: true, protrusion: 0, exit: [x, H / 2 - down, -D / 2 + back], note: 'mirror exit from the sheet (H and L formulas)' };
      f.mount = { x, y: Math.round(H - down), note: 'beam exit height from the sheet' };
    } else {
      // lensAt: lens centre from the sheet's front view (mm from the case centre line, mm below the top): the ring is searched only there
      const axis = s.lensAt && [s.lensAt[0], H / 2 - s.lensAt[1]];
      const l = lens(null, b, D, { from: b.full, measure: true, ...(axis && { axis, radius: 40 }) });
      f.lenses['Built-in lens'] = { builtIn: true, protrusion: l.protrusion, ring: l.ring, extent: l.extent };
      f.mount = axis ? { x: axis[0], y: Math.round(H - s.lensAt[1]), note: 'lens centre from the sheet\'s dimension drawing' }
        : { x: l.ring.c[0], y: Math.round(l.ring.c[1] + H / 2), note: 'centre of the built-in lens front' };
    }
  }
  facts.bodies[s.id] = f;
  console.log(s.id, JSON.stringify({ found: b.found, feet: b.feet, mount: f.mount, ms: Date.now() - t0 }));
  for (const [n, l] of Object.entries(f.lenses)) console.log('  ', n, l.missing ? 'MISSING' : `L1 ${l.protrusion} ring ${l.ring?.d}@${l.ring?.c ?? l.exit}${l.bent ? ` BENT ${l.bent.dir} exit ${l.bent.exit}` : ''}`);
}
if (OUT && only[0] !== 'merge') {
  fs.mkdirSync(OUT, { recursive: true });
  for (const id of only) fs.writeFileSync(`${OUT}/${id}.json`, JSON.stringify({ facts: facts.bodies[id], meshes: Object.fromEntries(Object.entries(meshes).filter(([k]) => k === `pana-${id}` || fresh.has(k))) }));
} else {
  if (OUT) for (const s of [...SERIES].reverse()) { // a lens on several bodies: the first body in the list wins
    const f = `${OUT}/${s.id}.json`; if (!fs.existsSync(f)) continue;
    const r = JSON.parse(fs.readFileSync(f, 'utf8')); Object.assign(meshes, r.meshes); facts.bodies[s.id] = r.facts;
  }
  // the RQ35K's files of these two lenses, one for each way the head can point, are the RQ25K's own turned round the lens axis
  for (const n of ['d3leu100', 'd3lew200']) for (const [d, c, si] of [['r', 1, 0], ['d', 0, 1], ['l', -1, 0], ['u', 0, -1]]) {
    const m = unpack(meshes[`pana-lens-${n}`]), b = Buffer.from(m.p, 'base64'), p = new Int16Array(new Uint8Array(b).buffer), r = p.slice();
    for (let i = 0; i < p.length; i += 3) { r[i] = c * p[i] - si * p[i + 1]; r[i + 1] = si * p[i] + c * p[i + 1]; }
    meshes[`pana-lens-${n}-${d}`] = { ...m, p: Buffer.from(r.buffer).toString('base64') };
  }
  for (const k of CHIPS) meshes[`pana-lens-${k}`] = withoutChips(unpack(meshes[`pana-lens-${k}`]));
  for (const [k, m] of Object.entries(meshes)) meshes[k] = pack(m);
  fs.writeFileSync(outMeshes, JSON.stringify({ source: 'From Panasonic STEP data, without lettering (see src/library/data/panasonic-geometry.json); PT-RQ50K and the cases without STEP data from the spec sheet drawings', meshes }));
  fs.writeFileSync(outFacts, JSON.stringify(facts, null, 1));
  console.log('meshes', Object.keys(meshes).length, (fs.statSync(outMeshes).size / 1e6).toFixed(2), 'MB');
}
