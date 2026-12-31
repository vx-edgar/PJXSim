# Writes public/library/sony-meshes.json and sharp-nec-meshes.json: our own solids after the makers' drawings (README.md), without
# logos. Uses the solid tools of ../epson. Run it in a folder that has v/ncab.pkl, the line work of the NEC drawing page.
# Drawing frame (mm): x as seen from the front, y above the case's own zero, z from the case front backwards.
import base64, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../epson'))
from solid import *
from view import View
Q = .25  # mm
def turned(prof, y=0): return lathe(prof, 0, y, 72)
def glass(z, r, d): return [(z - d * (1 - (q / r) ** 2), q) for q in (r * .98, r * .82, r * .62, r * .4, r * .18)]
def foot(x, z, r, y0, y1):
    k = 72; g = [(x + (r if i % 2 else r * .95) * np.cos(2 * np.pi * i / k), z + (r if i % 2 else r * .95) * np.sin(2 * np.pi * i / k)) for i in range(k)]
    return plan(cs(g), y0 + 3, y1) + plan(cs(circle(x, z, r * .9)), y0 + 1.5, y0 + 4) + plan(cs(circle(x, z, r * .65)), y0, y0 + 4) + plan(cs(circle(x, z, r * .5)), y1 - 1, y1 + 6)

# ---------- Sharp NEC NP-PV800UL: installation manual page 131 ----------
def pv800():
    k = 72 / 200; H = 595.28; s = 424.3 * k / 499; P = lambda x, y: (x * k, H - y * k)
    v = lambda x0, y0, x1, y1, org, m=((1, 0), (0, 1)): View('ncab', (*P(x0, y1), *P(x1, y0)), s, P(*org), m)
    top = v(294, 406, 732, 766, (512.7, 760))
    side_ = v(804, 406, 956, 768, (951, 760), ((0, 1), (-1, 0)))
    half = [(247, 20), (249.5, 52), (248, 151), (246, 153), (190, 160), (120, 164.6), (60, 167.2)]
    f = half + [(0, 168)] + [(-x, y) for x, y in half[::-1]]; t = clean(top.outline(), -249.6, 0, 249.6, 408); sd = clean(side_.outline(), 0, 20, 408, 168)
    c = Case(f, sd, t, (499, 407))
    under = [(-229, 52), (-104, 52), (-99, 22), (99, 22), (104, 52), (246, 52), (246, 286), (229, 286), (229, 392), (-229, 392)]
    c.add(plan(cs(under), 4, 21)); c.sub(plan(cs(rect(-12, 10, 12, 30)), 0, 19)); c.add(plan(cs(rect(-90, 363, 90, 373, .6)), .5, 5))
    for x in (-194, 194): c.add(foot(x, 35, 20, 0, 19.5))
    for q in (rect(5, 98, 175, 243, 2), rect(-79, 194, -52, 241, 2)): c.sub(plan(cs(q) - cs(q).offset(-1.2, M.JoinType.Miter), 0, 5.2))
    for x in (-125, 125):
        for z in (64, 264): c.sub(plan(cs(circle(x, z, 5.5, 20)), 0, 5.5)); c.sub(plan(cs(circle(x, z, 2.2, 12)), 0, 13))
    c.groove(box(-300, 51.8, -5, 300, 52.7, 420))
    # front: raised rim, intake, sensor window, lens opening
    rim = cs([(-237.5, 146), (-191, 155), (0, 161), (191, 155), (237.5, 146), (237.5, 50), (225, 35), (172, 28), (0, 22.5), (-172, 28), (-225, 35), (-237.5, 50)][::-1])
    c.cut('front', rim - rim.offset(-1, M.JoinType.Miter), 1.2)
    c.cut('front', rect(-215, 43, -114.5, 143, 1), 1.5); c.grille('front', -210, 46, -120, 140, 17, 3, bar=2.2, rib=2.2, d=8)
    c.cut('front', rect(157.5, 122.5, 185.5, 141, 2), 1)
    AX = 90; c.sub(along_z(cs(circle(0, 92, 81.5, 72)) ^ cs(rect(-90, 28, 90, 157)), -5, 5)); hole = cs(circle(0, AX, 64, 72)) + cs(rect(-13, 140, 13, 151.5)) + cs(rect(-63.5, 81, -50, 103))
    c.sub(along_z(hole, -5, 60)); c.add(turned([(61, 62), (38, 62), (38, 50), (61, 50)], AX) - along_z(cs(circle(0, AX, 49.5, 64)), 30, 70)); c.sub(along_z(cs(rect(-34, 58, 34, 127, 16)), 55, 90))
    for x in (-57.5, 57.5):
        for y in (44, 142): c.add(along_z(cs(circle(x, y, 3, 16)), 3.5, 8))
    # top: lid line, latch at the back, lamps
    lid = cs([(-240, 380), (-228, 394), (-53, 399), (53, 399), (228, 394), (240, 380), (240, 36), (228, 25), (75, 11), (-75, 11), (-228, 25), (-240, 36)]); lid = lid if lid.area() > 0 else cs(lid.to_polygons()[0][::-1])
    c.cut('top', lid - lid.offset(-1, M.JoinType.Miter), 1); c.cut('top', rect(-40, 363, 40, 374, 2), .8)
    c.groove(box(-51.5, 150, 387.5, 51.5, 175, 388.5)); c.groove(box(-51.5, 150, 388, -50.5, 175, 420)); c.groove(box(50.5, 150, 388, 51.5, 175, 420)); c.groove(box(-51, 149.8, 395, 51, 150.8, 420))
    for x, z in ((132.5, 14.5), (147.5, 15.5), (162.5, 16.5), (182.5, 18.5)): c.cut('top', rect(x - 1.4, z, x + 1.4, z + 11, .8), 1)
    # sides: filter door and vents
    c.add(side(cs(rect(55, 24, 280, 149, 2)), 238, 251.5)); c.grille('right', 62, 28, 270, 145, 21, 6, bar=2.4, rib=2, d=4); c.grille('right', 296, 28, 378, 145, 21, 3, bar=2.4, rib=2, d=4)
    c.grille('left', 178, 28, 280, 141, 20, 3, bar=2.4, rib=2, d=4); c.grille('left', 328, 28, 374, 47, 4, 2, bar=2.2, rib=2, d=4)
    for q in (rect(34, 60, 170, 141, 2), rect(290, 60, 384, 141, 2)): c.cut('left', cs(q) - cs(q).offset(-1, M.JoinType.Miter), .9)
    # back: exhaust, connector panel, mains
    ex = cs([(-233, 26), (-84.5, 26), (-84.5, 163), (-190, 160), (-231, 154)]); c.cut('back', ex, 1.2)
    n = 23; H_ = (156 - 28) / n
    c.cut('back', multi([rect(x, 28 + j * H_, x + 26.2, 28 + j * H_ + 3.4) for x in (-227.5, -199.5, -171, -142.5, -114) for j in range(n if x > -200 else n - 1)]), 6)
    c.cut('back', rect(-66, 79, 202, 155, 3), 1.5)
    for q in ((17, 123, 34, 147), (87, 132, 120, 147), (125, 127, 146, 150), (151, 127, 172, 150), (180, 131, 198, 149)): c.cut('back', rect(*q, 1), 3)
    for q in ((19.5, 125.5, 31.5, 133.5), (19.5, 136, 31.5, 144.5), (92, 135.5, 115, 143.5), (128, 136, 143, 141), (154, 136, 169, 141), (182.5, 133.5, 195.5, 146.5)): c.cut('back', rect(*q, .8), 10)
    c.cut('back', rect(17, 88, 198, 109, 2), 3)  # the lower row
    for x in (28, 53, 78, 103, 128, 153, 178): c.add(along_z(cs(rect(x - 9, 91, x + 9, 106, 1)) - cs(rect(x - 6, 94, x + 6, 103, .8)), 400, 404.5))
    key = lambda q, z=406.2: c.add(along_z(cs(q), 398, z))
    for x in (53, 73): c.add(along_z(cs(circle(x, 139, 5.5, 24)) - cs(circle(x, 139, 2.4, 16)), 398, 408))
    key(circle(-23, 139, 8, 28))
    for i in range(3):
        for j in range(4): key(rect(-51 + i * 20, 92 + j * 9, -35 + i * 20, 98 + j * 9, 1.5))
    c.cut('back', rect(154, 33, 187.5, 57.5, 5), 2); c.cut('back', rect(158.5, 38, 183, 54, 2), 14); c.add(along_z(cs(rect(160.5, 40, 181, 51.5)), 389, 398))
    return c.body
NEC = {  # profile (z from the case front, minus = ahead; radius), glass radius; from the installation guide's lens pages (inches there)
 'np11': (27.9, [(0, 43), (-26, 43), (-27.9, 42)], 35), 'np12': (27.9, [(0, 43), (-17.5, 43), (-22.7, 48.6), (-27.9, 48.6)], 38),
 'np13': (35.6, [(0, 51), (-7, 51), (-8, 47.5), (-28.5, 46.3), (-28.8, 45.6), (-34.6, 45), (-35.6, 44)], 34), 'np14': (17.8, [(0, 41.2), (-16.8, 41.2), (-17.8, 40.2)], 34), 'np15': (17.8, [(0, 41), (-17.2, 41), (-17.8, 40.2)], 34),
 'np40': (58.4, [(0, 49.8), (-5.7, 49.8), (-5.7, 35), (-9.3, 35), (-9.3, 55.4), (-39, 55.4), (-39, 54.6), (-39.6, 54.6), (-39.6, 58.4), (-58.4, 58.4)], 44), 'np41': (63.5, [(0, 41), (-18, 41), (-18, 57.4), (-40, 57.4), (-40, 56.6), (-40.8, 56.6), (-40.8, 57.4), (-63.5, 57.4)], 42),
 'np43': (76.2, [(0, 49.4), (-20, 49.4), (-20.8, 48.6), (-20.8, 35.6), (-27.3, 35.6), (-27.3, 41.9), (-52, 41.9), (-52, 41.1), (-52.8, 41.1), (-52.8, 41.9), (-76.2, 41.9)], 34)}
def tube(p, prof, cup, back=[(55, 36), (24, 36), (24, 40)], deep=10):
    R = prof[-1][1]
    body = turned(back + prof + [(-p, R - 3), (-p + deep * .5, cup + (R - 3 - cup) * .5), (-p + deep, cup + .8)] + glass(-p + deep + .5, cup, 4))
    return body
def nec_lens(k):
    p, prof, cup = NEC[k]; m = tube(p, prof, cup)
    if k in ('np12', 'np14', 'np15'): m = m + box(prof[0][1] - 3, -4, -5, prof[0][1] + 8, 4, -1) + box(prof[0][1] + 2, -5, -13, prof[0][1] + 10, 5, -3)  # the zoom lever
    return m, p
def bracket(w, z0, z1, tall): # support kit: a plate under the case with folded sides ahead of it
    return box(-w, -89, z0, w, -86, z1) + box(-w, -89, z0, -w + 2.5, tall, -2) + box(w - 2.5, -89, z0, w, tall, -2)
def np50():
    m = turned([(55, 36), (24, 36), (24, 45), (0, 45), (0, 50), (-20, 50), (-20, 62), (-60, 62), (-60, 68), (-66, 68), (-66, 76.8), (-74, 76.8), (-74, 68)] + [(-74 - 17.4 * (1 - (r / 67) ** 2), r) for r in (66, 58, 46, 32, 16)])
    yoke = along_z(cs(rect(-68, -87, 68, 20, 4)) + cs(rect(-95, -20, 95, 10, 3)) - cs(circle(0, 0, 58, 48)), -52, -49)
    return m + bracket(112, -43, 53, -58) + yoke + box(-68, -89, -52, 68, -86, -40), 91.4
def np44():
    s = .157; F = lambda p: [((x - 119.3) / s, (448 - y) / s) for x, y in p]
    prof = F([(119.3, 451.5), (77, 451.5), (76.4, 450.5), (76.4, 447), (78, 442.5), (81.5, 436), (86.5, 431.5), (89.5, 429.7), (92.3, 429.7), (93.2, 431.7), (118.5, 443.5), (119.3, 445)])
    out = [(-102, -29), (-159, -65), (-159, -117), (-100, -247), (-60, -268), (-20, -279), (20, -279), (60, -268), (100, -247), (159, -117), (159, -65), (102, -29), (60, 0), (-60, 0)]
    pl = cs(out); pl = pl if pl.area() > 0 else cs(out[::-1])
    a = side(cs(prof) if cs(prof).area() > 0 else cs(prof[::-1]), -200, 200)
    head = a ^ plan(pl, -300, 300)
    # the hump over the mirror leans in at its sides, and the sunk window in the sloped top
    hump = Manifold.batch_hull([plan(pl, -30, 62), plan(pl.scale((.62, .97)), 110, 118)]); head = head ^ hump
    slope = lambda d: side(cs([(-168 + 0, 105 - d), (0, 26.5 - d), (0, 300), (-168, 300)]), -200, 200)
    win = plan(cs([(-132, -72), (-126, -52), (126, -52), (132, -72), (86, -140), (-86, -140)][::-1]), -300, 300)
    head = head - (slope(26) ^ win)
    t = turned([(55, 36), (24, 36), (24, 45), (2, 45), (2, 57), (-60, 57), (-125, 40), (-150, 20)])
    lug = box(-10, 50, -30, 10, 61, -14)
    posts = box(-60, -88, -200, -44, -20, -178) + box(44, -88, -200, 60, -20, -178)
    return head + t + lug + bracket(102, -210, 82, -70) + posts + box(-102, -89, -210, 102, -86, -2), 273.3

# ---------- Sony VPL-GTZ380: catalogue (June 2022) page 4, help guide pictures ----------
def gtz380():
    W, D, T = 560, 760, 228; plate = cs(rect(-280, 0, 280, D, 34, 10))
    b = plan(plate, 0, T); mid = lambda d: b.translate((0, 0, 0)) ^ plan(plate.offset(-d, M.JoinType.Round, 2, 40), -9, 300)
    c = Case(rect(-280, 0, 280, T), rect(0, 0, D, T), rect(-280, 0, 280, D, 34, 10), (W, D))
    fr = plate - plate.offset(-3, M.JoinType.Round, 2, 40)
    c.sub(plan(fr, 29, 200))  # the bands at the top and the bottom stand out
    ys = (29.5, 199.5); xs = [i * 15.2 for i in range(-15, 16)]
    for z0, z1, a, e in ((-5, 24, 3, 24), (D - 24, D + 5, D - 24, D - 3)):
        c.sub(along_z(cs(rect(-238, ys[0], 238, ys[1])), z0, z1))
        for x in xs:
            c.add(along_z(cs(rect(x - 2.4, 29, x + 2.4, 200)), a, e))
            c.add(along_z(cs(rect(x + 5.2, 29, x + 8, 200)), a + (9 if a < 99 else 0), e - (0 if a < 99 else 9)))
    for x in (-269, 269):
        for y in (39, 189): c.cut('front', circle(x, y, 3.6, 16), 3)
    # indicators and the remote sensor between the fins
    c.add(along_z(cs(rect(147, 174, 164, 199.8)), 6, 24)); c.add(along_z(cs(rect(178, 174, 196, 199.8)), 6, 24))
    # top: sunk cover, stacking corners, screws
    lid = cs([(-240, 66), (-214, 40), (214, 40), (240, 66), (240, 694), (214, 720), (-214, 720), (-240, 694)])
    c.cut('top', lid, 1); c.cut('top', lid - lid.offset(-1, M.JoinType.Miter), 2.2)
    for x in (-212, 212):
        for z in (69, 236, 526, 694): c.cut('top', circle(x, z, 6.5, 20), 2.6); c.add(plan(cs(circle(x, z, 4, 16)), 220, 226.4))
    for x in (-246.4, 246.4):
        for z in (33.6, 726.3): c.cut('top', circle(x, z, 20, 32), 2); c.cut('top', circle(x, z, 9.5, 24), 9); c.add(foot(x, z, 25, -32, 0))
    for x in (-202, 202): c.groove(box(x - .5, 199, -5, x + .5, 230, 40)); c.groove(box(x - .5, 199, 720, x + .5, 230, 770)); c.groove(box(x - .5, -2, -5, x + .5, 29, 40)); c.groove(box(x - .5, -2, 720, x + .5, 29, 770))
    for z in (79, 681): c.groove(box(-290, 199, z - .5, -240, 230, z + .5)); c.groove(box(240, 199, z - .5, 290, 230, z + .5))
    # connector side (left as seen from the front): intake fins, control keys, connectors in the drawing's own arrangement
    c.cut('left', multi([rect(z, 34, z + 5, 195, 1) for z in np.arange(70, 480, 10.2)]), 9)
    c.cut('left', rect(500, 34, 722, 195, 3), 4)
    k = .7; X = lambda u: 716 - u * k; Y = lambda v_: 128 + v_ * k  # the panel is drawn enlarged; its size is set by the network and serial sockets
    R = lambda u0, v0, u1, v1, r=0: rect(X(u1), Y(v0), X(u0), Y(v1), r)
    for q, d in ((R(9, -53, 68, -8, 3), 7), (R(18, -47, 59, -17, 2), 20), (R(85, -51, 272, -7, 3), 5), (R(170, -114, 194, -97, 1), 7), (R(174, -111, 190, -100), 15), (R(255, -114, 276, -103, 1), 10)): c.cut('left', q, d)
    for u in (7, 48, 89, 130): c.cut('left', R(u, -119, u + 32, -100, 1), 5); c.cut('left', R(u + 5, -115, u + 27, -105, 1), 13)
    for u, w, r in ((56, -66, 9), (106, -68, 9), (137, -68, 9), (169, -66, 6), (196, -66, 6), (223, -70, 5.5), (245, -70, 5.5)): c.add(side(cs(circle(X(u), Y(w), r * k, 24)) - cs(circle(X(u), Y(w), r * k * .55, 16)), -279.4, -270))
    c.add(side(cs(R(202, -113, 246, -98, 4)) - cs(R(212, -111, 236, -100, 2)), -279.4, -270))
    for i, z in enumerate((708, 672, 654, 636, 654, 654, 612, 594)): c.add(side(cs(rect(z - 5, (164 if i not in (4, 5) else (178 if i == 4 else 150)), z + 5, (174 if i not in (4, 5) else (188 if i == 4 else 160)), 2)), -278, -270))
    c.groove(box(-300, 142, 500, -270, 142.9, 722), 5)
    # lens cover: the round collar the lens stands in
    AX = 120; c.sub(along_z(cs(circle(0, AX, 99, 96)), -5, 60)); c.add(turned([(62, 100), (-81, 100), (-84, 98), (-84, 92), (-80, 90), (30, 90), (30, 74), (62, 74)], AX) - along_z(cs(circle(0, AX, 73, 72)), -90, 58))
    return c.body
def z80(wide):
    rim = 175 if wide else 173; cup = 50 if wide else 47
    m = turned([(120, 40), (60, 40), (60, 52), (30, 52), (30, 60), (-60, 60), (-60, 65), (-rim + 1, 65), (-rim, 64), (-rim, 58), (-rim + 6, 57), (-rim + 6, 55.5), (-rim + 12, 55.5), (-rim + 12, 54), (-rim + 18, 54), (-rim + 18, 52.5), (-rim + 24, 52.5)] + (
        [(-rim + 24, cup + .8)] + [(-184 + 33 * (r / cup) ** 2, r) for r in (cup, 42, 32, 21, 10)] if wide else [(-rim + 30, cup + .8)] + glass(-rim + 31, cup, 6)))
    return m, 184 if wide else 173

def pack(key, m, dy, dz, out):
    m = m.simplify(.05); assert m.status().name == 'NoError', key
    g = m.to_mesh(); v, f = np.asarray(g.vert_properties)[:, :3], np.asarray(g.tri_verts)
    p = np.round((v + [0, dy, dz]) * [-1, 1, 1] / Q).astype(np.int32); f = f[:, ::-1]
    p, inv = np.unique(p, axis=0, return_inverse=True); f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    assert abs(p).max() < 32767; big = len(p) > 65535; b = lambda a: base64.b64encode(a.tobytes()).decode()
    out[key] = {'q': Q / 1000, 'p': b(p.astype('<i2')), 'i': b(f.astype('<u4' if big else '<u2')), **({'i32': True} if big else {})}
    print(key, len(f), 'triangles,', len(m.decompose()), 'pieces', (p.min(0) * Q).tolist(), (p.max(0) * Q).tolist())
sony, sharp = {}, {}
pack('sony-gtz380', gtz380(), -114, -380, sony)
for k, w in (('z8014', 0), ('z8008', 1)): m, p = z80(w); pack('sony-lens-' + k, m, 0, p, sony)
pack('sharp-pv800', pv800(), -86, -203.5, sharp)
for k in NEC: m, p = nec_lens(k); pack('sharp-lens-' + k, m, 0, p, sharp)
for k, f in (('np50', np50), ('np44', np44)): m, p = f(); pack('sharp-lens-' + k, m, 0, p, sharp)
for name, who, o in (('sony', "Sony's catalogue drawing", sony), ('sharp-nec', "Sharp NEC's manuals", sharp)):
    json.dump({'source': f'Our own models after {who} (tools/library/sony-nec); no logos.', 'meshes': o}, open(os.path.join(HERE, '../../..', f'public/library/{name}-meshes.json'), 'w'), separators=(',', ':'))
