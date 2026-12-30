# Writes public/library/epson-meshes.json from our own solids of Epson's drawings (bodies in b_*.py and bodies.py, lenses in
# b_x02.py and lenses.py). Needs manifold3d, numpy, opencv; run it in a folder that has v/*.pkl (see README.md).
import base64, json, os, sys
import numpy as np
import b_pu20, b_x02, bodies, lenses
from look import tri
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')
Q = .25  # mm
out = {}
def put(key, m, dy, dz):  # drawing frame (x seen from the front, z towards the back) -> app frame (x seen from behind), metres
    m = m.simplify(.05); assert m.status().name == 'NoError', key
    v, f = tri(m); p = np.round((v + [0, dy, dz]) * [-1, 1, 1] / Q).astype(np.int32); f = f[:, ::-1]
    p, inv = np.unique(p, axis=0, return_inverse=True); f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    assert abs(p).max() < 32767; big = len(p) > 65535
    b = lambda a: base64.b64encode(a.tobytes()).decode()
    out['epson-' + key] = {'q': Q / 1000, 'p': b(p.astype('<i2')), 'i': b(f.astype('<u4' if big else '<u2')), **({'i32': True} if big else {})}
    print(key, len(f), 'triangles', (p.min(0) * Q).tolist(), (p.max(0) * Q).tolist())
def body(key, m, low, top, depth): put(key, m, -(low + top) / 2, -depth / 2)
import b_pu22
body('pu22', b_pu22.c.body, 33, 218, 492)
body('pu20', b_pu20.build(False), 25, 189, 436); body('l10', b_pu20.build(True), 25, 189, 436)
for key, f, d in (('l15', bodies.l15, 492), ('ql3', bodies.ql3, 568), ('l30', bodies.l30, 710), ('l20', bodies.l20, 720), ('xq', bodies.xq, 530)):
    m, _, (lo, hi) = f(); body(key, m, lo, hi, d)
for kind in ('std', 'short', 'wide'):
    m, _, (lo, hi), front = bodies.l890(kind); body('l89-' + kind, m + front, lo, hi, 304)
for key, f in lenses.STRAIGHT.items(): put('lens-' + key[4:], f(), 0, 0)
put('lens-x01', lenses.X01(), -90.8, 64); put('lens-x02', b_x02.build(), -125, 68); put('lens-x04', lenses.X04(), -151, 53); put('lens-x03', lenses.X03(), -216.5, 100)
json.dump({'source': "Modelled from the drawings in Epson's specification sheets (tools/library/epson); no logos.", 'meshes': out}, open(os.path.join(ROOT, 'public/library/epson-meshes.json'), 'w'), separators=(',', ':'))
