// Builds the small import fixtures: a 1 m box as .skp, .glb, .obj and .dae (via openskp), plus a corrupt .skp.
// Run: node tests/fixtures/make-fixtures.mjs
import { createVff, SkpFile, toGLB, toOBJ, toDAE } from 'openskp';
import { writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const b = createVff();
const s = 39.3701; // SketchUp works in inches: 1 m box
const q = (pts) => b.addFace(pts.map((p) => p.map((v) => v * s)));
q([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
q([[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]);
q([[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]);
const bytes = b.toBytes();
writeFileSync(new URL('box.skp', here), bytes);
const scene = SkpFile.fromBuffer(bytes).buildScene();
writeFileSync(new URL('box.glb', here), toGLB(scene));
writeFileSync(new URL('box.obj', here), toOBJ(scene));
writeFileSync(new URL('box.dae', here), toDAE(scene).xml);
writeFileSync(new URL('corrupt.skp', here), bytes.slice(0, 200));
console.log('ok', bytes.length);
