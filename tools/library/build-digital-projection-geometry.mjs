// Digital Projection bodies and lenses from the maker's public STEP files (product pages and "Lens drawings" zips on
// www.digitalprojection.com). Writes our simplified meshes and the measured facts, as build-panasonic-geometry.mjs does.
//
// Run: tessellate each STEP with step2bin.py into $STEP_BIN/<key>.bin, the bodies again with their vent holes filled
// (`step2bin.py in out 1500`) into $CAD_BIN/<key>.bin; then this script once per key (each writes $PARTS/<key>.json, so they can run
// side by side) and once without a key, which puts the parts together.
import fs from 'fs';
import { read, body, direct, pack, bbox, exitFace } from './step-geo.mjs';

const BIN = process.env.STEP_BIN ?? 'step-bin', CAD = process.env.CAD_BIN ?? 'cad-bin', PARTS = process.env.PARTS ?? 'parts';
const ERR = (e) => { process.env.CAD_ERR ??= e; }; // mm off the CAD at most: these files are far more detailed than Panasonic's
const outMeshes = 'public/library/digital-projection-meshes.json', outFacts = 'src/library/data/digital-projection-geometry.json';

// Directions in a file's own axes
const X = [1, 0, 0], nX = [-1, 0, 0], Y = [0, 1, 0], nY = [0, -1, 0], Z = [0, 0, 1], nZ = [0, 0, -1];
// size: case W x H x D (mm, no feet, handles or eyebolts); at: the case centre in the CAD's axes (handles, feet and bowed
// fronts hide it from a search); turn: [front, up]; lens: axis from the case centre (x right seen from behind, y up) and the
// radius its parts stay in; skip: parts whose surfaces are broken in the file, or loose pins on a cable; err: more than 0.7 mm off for the most detailed files; ownLens: keep the lens cut from this file under that key. From the drawings' dimensions.
const BODIES = {
  mv27: { size: [598.8, 270, 669.4], turn: [Z, Y], at: [-32.4, 83.25, 768.9], lens: [10, 2, 112] },
  evl15: { size: [500, 214, 598.3], turn: [X, Y], at: [17.98, -6.05, 101.7], lens: [0, 1, 80] },
  titan37: { size: [650, 375, 969.3], turn: [X, Y], at: [-8.65, -39.4, 557.1], lens: [-103.9, 26.4, 125] },
  titan47: { size: [650, 350, 840], turn: [nZ, Y], at: [0, 198, -85.5], lens: [-103.9, 29.7, 125], skip: [1073, 1107, 1145, 4022, 433, 434, 435, 439, 440, 441, 445, 446, 447, 451, 452, 453] },
  ins8k: { size: [750, 397, 1130], turn: [nY, nZ], at: [-405.5, -101.5, 577.5], lens: [91, 101, 122], ownLens: '115-627', err: 2 },
  // drawn by draw-digital-projection.py
  luma: { size: [525, 318, 760], turn: [nZ, Y], at: [0, 0, 0] },
  ev6110: { size: [360, 151.9, 437.1], turn: [nZ, Y], at: [0, 0, 0] },
  ev7010: { size: [360, 151.9, 445.6], turn: [nZ, Y], at: [0, 0, 0] },
  ev7520: { size: [496, 160, 380], turn: [nZ, Y], at: [0, 0, 0] },
  ust5000: { size: [380, 165.4, 405], turn: [nZ, Y], at: [0, 0, 0] },
};
// front of each lens file, up is Y
const LENSES = {
  '120-624': nX, '120-625': Z, '120-626': Z, '120-627': Z, '120-628': nX, '123-417': nX, '123-418': nX,
  '105-607': nX, '105-608': nX, '105-610': nX, '105-611': nX, '105-612': nX, '105-613': nX, '109-235': nX, '109-236': nX,
  '112-499': nZ, '112-500': nZ, '112-501': nZ, '112-502': nZ, '112-503': nZ, '112-504': nZ, '115-339': nZ, '117-341': nZ, '124-318': nZ,
  '120-510': nZ, '120-511': nZ, '120-512': nZ,
};
const LEFT = [-1, 0, 0], BENT = { '123-417': LEFT, '120-510': LEFT, '120-511': LEFT }; // where the beam leaves, seen from behind

const key = process.argv[2], mb = (m) => ((m.p.length + m.i.length) / 1e6).toFixed(2) + ' MB';
const part = (mesh, fact, as = key) => { fs.mkdirSync(PARTS, { recursive: true }); fs.writeFileSync(`${PARTS}/${as}.json`, JSON.stringify({ mesh, fact })); console.log(as, JSON.stringify(fact), mb(mesh)); };

if (BODIES[key]) { ERR(BODIES[key].err ?? 0.7);
  const k = key, b = BODIES[key];
  const g = body({ file: `${BIN}/${k}.bin`, cad: [`${CAD}/${k}.bin`] }, b.size, { at: b.at, turn: b.turn, skip: b.skip, ...(b.lens && { cutAhead: b.lens }) });
  const fact = { size: b.size, feet: g.feet, bbox: g.bbox, found: g.found, tris: g.tris };
  if (g.cut?.I.length) { const c = bbox(g.cut); fact.ownLens = [c.mn, c.mx].map((p) => p.map((v, i) => +(v - g.c[i]).toFixed(1))); }
  part(g.mesh, fact);
  if (b.ownLens) {
    const o = [g.c[0] + b.lens[0], g.c[1] + b.lens[1], bbox(g.cut).mn[2]], m = direct({ P: g.cut.P.map((v, i) => v - o[i % 3]), I: g.cut.I });
    part(pack(m), { bbox: [bbox(m).mn, bbox(m).mx].map((p) => p.map(Math.round)), tris: m.I.length / 3, from: k }, b.ownLens);
  }
}
if (LENSES[key]) { ERR(0.5);
  const k = key, f = LENSES[key];
  const m = read(`${BIN}/l${k}.bin`, [f, Y]), P = m.P, tip = bbox(m).mn[2];
  for (let i = 2; i < P.length; i += 3) P[i] -= tip;
  const s = direct({ P, I: m.I }), b = bbox(s);
  part(pack(s), { tip: +(-tip).toFixed(1), bbox: [b.mn, b.mx].map((p) => p.map(Math.round)), tris: s.I.length / 3, ...(BENT[k] && { bent: BENT[k], exit: exitFace(s, BENT[k]) }) });
}
if (!key) {
  const meshes = {}, facts = { bodies: {}, lenses: {} };
  for (const [list, pre, of] of [[BODIES, 'digital-', 'bodies'], [{ ...LENSES, ...Object.fromEntries(Object.values(BODIES).flatMap((b) => (b.ownLens ? [[b.ownLens, 1]] : []))) }, 'digital-lens-', 'lenses']]) for (const k of Object.keys(list)) {
    if (!fs.existsSync(`${PARTS}/${k}.json`)) { console.log('missing', k); continue; }
    const p = JSON.parse(fs.readFileSync(`${PARTS}/${k}.json`)); meshes[pre + k] = p.mesh; facts[of][k] = p.fact;
  }
  fs.writeFileSync(outMeshes, JSON.stringify({ source: 'From Digital Projection STEP data, vent holes filled (see src/library/data/digital-projection-geometry.json)', meshes }));
  fs.writeFileSync(outFacts, JSON.stringify(facts, null, 1));
  console.log(Object.keys(meshes).length, 'meshes', (fs.statSync(outMeshes).size / 1e6).toFixed(2), 'MB');
}
