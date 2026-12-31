# The Panasonic cases Panasonic publishes no 3D file for, as our own solids from the drawings in their spec files
# (https://bizpartner.panasonic.net/public/ppr/file_view/<number>): RZ990 family 197269 p.4, LB426 family 193502 p.3,
# VW360 / VX430 172296 p.3, TW381R family 193508 p.3. No logos. Depths are not in the drawings: estimated. Not drawn there, so
# left plain: the back of the RZ990 (its terminals are put on the side opposite the filter: not verified) and the second side of the
# portables. mm; x as seen from the front, y from the case centre, z from the case front backwards.
#
#   python3 drawn.py out.json  (needs manifold3d numpy opencv-python-headless) -> {meshes: {'pana-rz990': ...}} in the app's format
import base64, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../epson'))
from solid import *; from look import tri

r_ = lambda *a: cs(rect(*a))
ci = lambda x, y, r, n=28: cs(circle(x, y, r, n))
def slot(x0, y0, x1, y1): return r_(x0, y0, x1, y1, min(x1 - x0, y1 - y0) / 2 - .01, 5)

class Body:
    def __init__(s, w, h, d, solid):
        s.W, s.H, s.D, s.m = w / 2, h / 2, d, solid
    def on(s, face, sec, a, b):
        """a section standing on a face from height a to b above it (below 0 = inside)"""
        W, H, D = s.W, s.H, s.D
        return {'front': lambda: along_z(sec, -b, -a), 'back': lambda: along_z(sec, D + a, D + b), 'left': lambda: side(sec, -W - b, -W - a),
                'right': lambda: side(sec, W + a, W + b), 'top': lambda: plan(sec, H + a, H + b), 'bottom': lambda: plan(sec, -H - b, -H - a)}[face]()
    def cut(s, face, sec, d, h=0): s.m -= s.on(face, sec, h - d, h + 12)
    def add(s, face, sec, a, b): s.m += s.on(face, sec, a, b)
    def groove(s, face, sec, w=.8, d=1): s.cut(face, sec - sec.offset(-w, M.JoinType.Miter), d)
    def slots(s, face, cells, d=5): s.cut(face, multi([rect(*c, .6, 2) for c in cells]), d)
    def screw(s, face, u, v, r=3.6, h=0):
        s.cut(face, ci(u, v, r + .9, 20), 2, h); s.add(face, ci(u, v, r, 18) - r_(u - r * .62, v - r * .13, u + r * .62, v + r * .13) - r_(u - r * .13, v - r * .62, u + r * .13, v + r * .62), h - 3, h - .4)
    def button(s, face, u, v, r, h=0):
        s.cut(face, ci(u, v, r + .8, 24), 1.6, h); s.add(face, ci(u, v, r, 24), h - 3, h + .5)
    # sockets on a panel whose surface is h above the face
    def jack(s, face, u, v, r=3.9, h=0): s.add(face, ci(u, v, r, 20), h - 3, h + 1.4); s.m -= s.on(face, ci(u, v, r * .5, 14), h - 7, h + 5)
    def rca(s, face, u, v, h=0):
        s.add(face, ci(u, v, 5.6, 24), h - 3, h + 1); s.add(face, ci(u, v, 4.1, 20), h, h + 6); s.m -= s.on(face, ci(u, v, 1.9, 12), h - 6, h + 8)
    def dsub(s, face, u, v, h=0, w=15.4, pins=(5, 4), plate=True):
        if plate: s.add(face, r_(u - w / 2 - 9, v - 6.2, u + w / 2 + 9, v + 6.2, 1.5), h - 1, h + .7)
        shell = cs([(u - w / 2 + 1.4, v - 4), (u + w / 2 - 1.4, v - 4), (u + w / 2, v + 4), (u - w / 2, v + 4)])
        s.m -= s.on(face, shell, h - 5, h + 8); s.add(face, shell - shell.offset(-.7, M.JoinType.Miter), h - 5, h + 4)
        n = len(pins)
        for j, k in enumerate(pins):
            for i in range(k): s.add(face, ci(u + (i - (k - 1) / 2) * 2.5, v + 1.9 - j * 3.8 / max(1, n - 1), .55, 6), h - 6, h - .5)
        for x in (-1, 1): s.add(face, cs(circle(u + x * (w / 2 + 4.8), v, 2.3, 6)) - ci(u + x * (w / 2 + 4.8), v, 1.1, 10), h - 1, h + 3)
    def hole(s, face, sec, tongue=None, h=0, d=8, rim=1):
        s.add(face, sec.offset(rim, M.JoinType.Miter), h - 2, h + .5); s.m -= s.on(face, sec, h - d, h + 5)
        if tongue is not None: s.add(face, tongue, h - d - 1, h - 1)
    def hdmi(s, face, u, v, h=0): s.hole(face, cs([(u - 5, v - 2.7), (u + 5, v - 2.7), (u + 7.4, v - .6), (u + 7.4, v + 2.7), (u - 7.4, v + 2.7), (u - 7.4, v - .6)]), r_(u - 5.4, v - .4, u + 5.4, v + .7), h)
    def usb(s, face, u, v, h=0, tall=False):
        a, b = (2.9, 6.6) if tall else (6.6, 2.9); s.hole(face, r_(u - a, v - b, u + a, v + b), r_(u - 1.8, v - 5, u - .2, v + 5) if tall else r_(u - 5, v + .2, u + 5, v + 1.8), h)
    def lan(s, face, u, v, h=0): s.hole(face, multi([[(u - 5.8, v + 4), (u - 5.8, v - 2.6), (u - 3.4, v - 2.6), (u - 3.4, v - 4.2), (u - 1.8, v - 4.2), (u - 1.8, v - 5.4), (u + 1.8, v - 5.4), (u + 1.8, v - 4.2), (u + 3.4, v - 4.2), (u + 3.4, v - 2.6), (u + 5.8, v - 2.6), (u + 5.8, v + 4)]]), r_(u - 4.4, v + 2.2, u + 4.4, v + 3), h, 10, 2)
    def mains(s, face, u, v, h=0):
        sec = cs([(u - 13, v - 9.5), (u + 13, v - 9.5), (u + 13, v + 5), (u + 8.5, v + 9.5), (u - 8.5, v + 9.5), (u - 13, v + 5)])
        s.hole(face, sec, None, h, 15, 2.2); s.add(face, sec.offset(-2, M.JoinType.Miter), h - 16, h - 3)
        for x, y in ((0, 2.5), (-7, -2), (7, -2)): s.add(face, r_(u + x - .9, v + y - 2.4, u + x + .9, v + y + 2.4), h - 5, h + 1)
    def foot(s, x, z, r, h, knurl=0, top=-6):
        p = [(x + (r if not knurl or k % 4 < 2 else r - .9) * math.cos(t), z + (r if not knurl or k % 4 < 2 else r - .9) * math.sin(t)) for k in range(knurl * 4 or 32) for t in (k * 2 * math.pi / (knurl * 4 or 32),)]
        s.add('bottom', cs(p), .8 if knurl else top, h * .78); s.add('bottom', ci(x, z, r * .55, 20), top, h * .8); s.add('bottom', ci(x, z, r * .78, 24), h * .7, h)

def grid(x0, y0, w, h, pu, pv, nu, nv): return [(x0 + i * pu, y0 - j * pv - h, x0 + i * pu + w, y0 - j * pv) for i in range(nu) for j in range(nv)]
def shell(w, h, d, front, edge):
    """rounded front outline, all along the depth, its front and back rims eased"""
    f = cs(front); c = lambda i: f.offset(-i, M.JoinType.Round, 2, 32)
    tap = lambda i, z0, z1: along_z(c(i), z0, z1)
    return tap(0, edge, d - edge) + Manifold.batch_hull([tap(0, edge, edge + .01), tap(edge * .3, edge * .3, edge * .3 + .01), tap(edge, 0, .01)]) + Manifold.batch_hull([tap(0, d - edge - .01, d - edge), tap(edge * .3, d - edge * .3 - .01, d - edge * .3), tap(edge, d - .01, d)])

# ---- PT-RZ990 / 890 / 790 / 690: 498 x 179.5 (200 with feet) x 538; y from the middle of the 200
def rz990():
    b = Body(498, 200, 538, None); TOP, BOT, D = 100, -79.5, 538
    b.m = shell(498, 180, 538, rect(-249, BOT, 249, TOP, 25, 8), 3)
    X = lambda px: -(px - 1245) / 1.2008; Y = lambda py: 100 - (691 - py) / 1.2008
    low = lambda sec, a, c: plan(sec, BOT - c, BOT - a)          # on the underside of the case
    # joints: front and back frame, top cover, seams of the top
    ring = r_(-260, -90, 260, 110) - cs(rect(-249, BOT, 249, TOP, 25, 8)).offset(-1.2)
    for z in (19.2, 517.5): b.m -= along_z(ring, z - .5, z + .5)
    for x in (-222, 222): b.cut('top', r_(x - .4, 20, x + .4, 517), 1)
    for f in ('left', 'right'): b.cut(f, r_(20, 74.3, 517, 75.3), 1.2)
    for z in (30, 523): b.cut('top', slot(-1.7, z - 7, 1.7, z + 7), 2)
    b.groove('top', r_(X(1335), 432.5, X(1155), 457.5, 2), .5, .5)
    # front grilles: 16 slots over two ribs, sensor, lamps
    for a, c in ((1008, 1143), (1346, 1482)):
        x0, x1 = X(c), X(a); w = (x1 - x0 - 2.4 * 2) / 3
        b.slots('front', [(x0 + i * (w + 2.4), Y(516) + j * 7.27, x0 + i * (w + 2.4) + w, Y(516) + j * 7.27 + 5) for i in range(3) for j in range(16)], 7)
    b.cut('front', ci(X(1504), Y(653), 12.8), 1.2)
    b.add('front', ci(X(1504), Y(653), 12), -3, .3)
    for px in (1353, 1383, 1413, 1443, 1473):
        q = box(X(px) - 2.9, 90.5, -1, X(px) + 2.9, 101, 10.5); b.m -= q - b.m.translate((0, -1, 1)); b.m += (q ^ box(X(px) - 2.2, 91.2, -1, X(px) + 2.2, 101, 9.8)) ^ shell(498, 180, 538, rect(-249, BOT, 249, TOP, 25, 8), 3)
    # lens: ring groove, collar with its knurled ring, open middle
    ly = 15.5
    b.m -= along_z(ci(0, ly, 78.3, 72) - ci(0, ly, 77.4, 72), -5, 1)
    col = [(6, 75), (2, 75), (-1, 74), (-4, 69), (-8, 66.4), (-11, 65.6), (-12, 65.6), (-12, 64.6), (-22, 64), (-22, 65), (-28, 63)]
    b.m += lathe(col[::-1], 0, ly, 72)
    b.m += along_z(multi([[(65.8 * math.cos(t + a), ly + 65.8 * math.sin(t + a)) for a in (-.012, .012)] + [(60 * math.cos(t), ly + 60 * math.sin(t))] for t in np.arange(90) * 2 * math.pi / 90]), -21, -13)
    b.m -= lathe([(-30, 58), (-24, 56), (45, 56)], 0, ly, 72)
    # right side: 17 long air slots, filter label, screws, rail
    y0 = -53.3; b.cut('right', r_(85, y0 - 1.5, 449, 70.5, 1), .8)
    b.slots('right', [(86.5 + i * 121.2, y0 + j * 7.2, 86.5 + i * 121.2 + 118.6, y0 + j * 7.2 + 4.9) for i in range(3) for j in range(17)], 7)
    b.groove('right', r_(22, -35.8, 83, 55.8, 2), .5, .6)
    for z in (40, 497):
        for y in (-44, 63): b.screw('right', z, y, 4.4)
    rail = r_(210, -79.4, 302, -64); b.add('right', rail, -20, .6)
    for y in (-75, -70.8): b.cut('right', r_(211, y - .5, 301, y + .5), 1.6, .6)
    b.screw('right', 256, -64.8, 3.6, .6)
    # left side: terminals (page 4), laid out as printed; the wall round them
    k = 4.28; P0 = (90, 57); Z = lambda px: P0[0] + (px - 309) / k; V = lambda py: P0[1] - (py - 139) / k
    b.cut('left', r_(Z(309) - 3, V(478) - 3, Z(1437) + 3, V(139) + 3, 4), 8); h = -8
    for px, py in ((338, 157), (1416, 157), (338, 459), (1416, 459)): b.screw('left', Z(px), V(py), 3.8, h)
    b.add('left', r_(Z(487), V(261), Z(967), V(165), .8) + r_(Z(376), V(238), Z(500), V(189), 5), h - 1, h + .6)
    for px in (400, 463): b.jack('left', Z(px), V(214), 3.9, h + .6)
    for px in (568, 726, 884): b.dsub('left', Z(px), V(215), h + .6, 17, (5, 4), False)
    b.add('left', ci(Z(515), V(340), 7.2), h - 2, h + 1); b.add('left', ci(Z(515), V(340), 5, 20) - ci(Z(515), V(340), 3.6, 18), h, h + 9); b.add('left', ci(Z(515), V(340), 1, 8), h, h + 6)
    for px, py in ((609, 347), (686, 347), (762, 347), (686, 419), (762, 419)):
        b.add('left', ci(Z(px), V(py), 7.3), h - 2, h + 1); b.add('left', ci(Z(px), V(py), 4.8, 20) - ci(Z(px), V(py), 3.4, 18), h, h + 9); b.add('left', ci(Z(px), V(py), 1, 8), h, h + 6)
    b.dsub('left', Z(933), V(341), h, 25, (8, 8, 8)); b.dsub('left', Z(933), V(408), h, 16.5, (5, 5, 5))
    b.add('left', r_(Z(1057), V(369), Z(1168), V(297), .8) + r_(Z(1079), V(401), Z(1145), V(350), .8), h - 1, h + .7); b.hdmi('left', Z(1112), V(333), h + .7); b.screw('left', Z(1112), V(376), 2.6, h + .7)
    for px in (1240, 1343): b.lan('left', Z(px), V(349), h)
    b.groove('left', ci(Z(1350), V(208), 11), .5, 8.6); b.m -= b.on('left', slot(Z(1335), V(214), Z(1367), V(201)), h - 5, h + 3)
    # underside: middle plate with its cooling fins, four feet
    b.m += low(r_(-200, 40, 200, 498), -3, 11); b.m += low(r_(-174, 14, 112, 60, 2) ^ r_(-174, 14, 112, 60), -4, 13)
    for j in range(24): b.m -= low(r_(-168 + j * 11.4, 5, -168 + j * 11.4 + 7, 46), 1, 20)
    for x in (-221, 221):
        for z in (40.5, 497.5):
            kn = [(x + (19.6 if q % 4 < 2 else 18.2) * math.cos(q * math.pi / 60), z + (19.6 if q % 4 < 2 else 18.2) * math.sin(q * math.pi / 60)) for q in range(120)]
            b.m += low(cs(kn), 2, 17.5) + low(ci(x, z, 12), -4, 18) + low(ci(x, z, 15), 17, 20.5)
    return b.m, 538

# ---- shared by the two small cases of one family (LB426, TW381R): the panel at the back. X, Y: drawing to mm
def small_back(b, X, Y, dy, usbmini=False):
    q = lambda x0, y0, x1, y1, *r: r_(X(x1), Y(y1 + dy), X(x0), Y(y0 + dy), *r)
    b.cut('back', q(520, 1231, 945, 1341, 1.5), 7); h = -7
    b.cut('back', q(520, 1341, 945, 1363), 9); b.m += b.on('back', q(520, 1341, 945, 1363), -9.5, -8)
    for x, y in ((567, 1260), (567, 1292)): b.jack('back', X(x), Y(y + dy), 4, h)
    for y in (1259, 1290, 1321): b.rca('back', X(601), Y(y + dy), h)
    for y in (1260, 1301): b.dsub('back', X(656), Y(y + dy), h, 16.5, (5, 5, 5))
    b.dsub('back', X(747), Y(1307 + dy), h, 16.5, (5, 4)); b.lan('back', X(733), Y(1261 + dy), h)
    b.add('back', q(763, 1237, 871, 1270, .8) + q(772, 1262, 806, 1287, 1) + q(828, 1262, 862, 1287, 1), h - 1, h + .7)
    for x in (788, 844): b.hdmi('back', X(x), Y(1252 + dy), h + .7); b.screw('back', X(x), Y(1272 + dy), 2.3, h + .7)
    b.usb('back', X(905), Y(1255 + dy), h); b.screw('back', X(567), Y(1276 + dy), 2, h)
    if usbmini: b.hole('back', q(797, 1290, 815, 1301), None, h, 5)
    b.cut('back', multi([circle(X(860 + 7.7 * i), Y(1298 + dy + 7.4 * j), 1.1, 8) for i in range(11) for j in range(6)]), 3, h)
    b.cut('back', q(690, 1349, 726, 1408 + 30, 1), 11); b.m += b.on('back', q(695, 1353, 721, 1408 + (8 if usbmini else 0), 1.5) - q(699, 1357, 717, 1400), -11.5, -1)

def lb426():
    k = 1.2746; X = lambda p: (p - 455.5) / k; Y = lambda p: 43.5 - (p - 684.5) / k; ZT = lambda p: (602.5 - p) / 1.276; Z = lambda p: (p - 921) / 1.276
    b = Body(335, 87, 250, shell(335, 87, 250, rect(-167.5, -43.5, 167.5, 43.5, 14, 7), 1.6))
    # the case is drawn in at the front foot
    b.m -= side(cs([(-3, -50), (-3, -24), (0, -26), (4.7, -38), (12, -43.5), (12, -50)]), -200, 200)
    split = r_(-200, Y(769) - .4, 200, Y(769) + .4) - r_(-166.6, -60, 166.6, 60); b.m -= along_z(split, 6, 250)
    # front: sensor, ring round the lens, room for the lens
    b.cut('front', ci(X(285.5), Y(729), 9.6), 1); b.add('front', ci(X(285.5), Y(729), 8.8), -3, .2)
    lx, ly = -69.5, 8.5
    b.m -= along_z(ci(lx, ly, 37.4, 64) - ci(lx, ly, 36.7, 64), -2, 1) ^ along_z(r_(-200, -60, 200, 42), -2, 1)
    b.m -= along_z(ci(lx, ly, 33, 64), -2, 14)
    # top: lamp cover, keys, lever window with the two rings of the lens in it
    lid = r_(X(489), ZT(449), 170, ZT(339), 1.5); b.m -= plan(lid - lid.offset(-.7, M.JoinType.Miter), 42.4, 50); b.cut('right', r_(Z(1074), Y(703), Z(1183), 50) - r_(Z(1074) + .7, Y(703) + .7, Z(1183) - .7, 50), 1)
    for px, pz in ((437, 347), (420, 365), (455, 365), (437, 383), (420, 401), (455, 401)): b.button('top', X(px), ZT(pz), 5.4)
    for px in (420, 455): b.cut('top', ci(X(px), ZT(422.5), 1.6, 14), 1)
    win = r_(X(324), ZT(593), X(411), ZT(552), 2.5); b.m -= Manifold.batch_hull([plan(win, 43.4, 43.6), plan(win.offset(-4, M.JoinType.Miter), 33, 33.2)]) + plan(win, 43.5, 50)
    for z0, z1, n in ((12, 19, 72), (22, 35, 56)):
        g = multi([[(lx + r * math.cos(t), 8.5 + r * math.sin(t)) for t, r in ((a + d * 2 * math.pi / n / 4, 33.2 if d < 2 else 32.2) for a in np.arange(n) * 2 * math.pi / n for d in range(4))]])
        b.m += along_z(g, z0, z1) ^ box(lx - 21, 20, 0, lx + 21, 60, 60)
    # right side
    b.slots('right', [(Z(950 + 14.65 * i), Y(p + 4.8), Z(950 + 14.65 * i + 12.6), Y(p)) for i in range(15) for p in [706 + 7.7 * j for j in range(8)] + [771, 777.6, 784.2]], 4); b.screw('right', Z(1161), Y(695.5), 3); b.screw('right', Z(939), Y(758), 3)
    small_back(b, lambda p: -(p - 606) / 2.161, lambda p: 43.5 - (p - 1220) / 2.161, 0)
    b.slots('back', [(-(549 + 26.4 * i + 23 - 606) / 2.161, 43.5 - (p + 6 - 1220) / 2.161, -(549 + 26.4 * i - 606) / 2.161, 43.5 - (p - 1220) / 2.161) for i in range(5) for p in (1370, 1381, 1392)], 4)
    # underside
    b.m += plan(r_(-60, 25, 20, 215, 3), -45, -43); b.foot(-1, 24, 10, 9, 22, -3)
    for x in (-139, 139): b.foot(x, 228, 7.5, 9)
    for x, z in ((-120, 24), (-40, 24), (120, 24), (-120, 200), (120, 200)): b.add('bottom', ci(x, z, 4.6, 20), -2, 6.5)
    return b.m, 250

def tw381():
    k = 1.2097; X = lambda p: (p - 483.5) / 1.209; Y = lambda p: -62 + (864 - p) / k; ZT = lambda p: (640 - p) / k; Z = lambda p: (p - 794) / k
    b = Body(335, 124, 329, None); b.H = 62; T = Y(759)
    case = shell(335, 87, 329, rect(-167.5, -62, 167.5, T, 14, 7), 1.2) ^ side(cs([(Z(818), -62), (Z(794), Y(812)), (Z(794), Y(806)), (Z(808), Y(777)), (Z(820), T), (329, T), (329, -62)]), -200, 200)
    front = cs([(X(300), 0), (X(300), Y(759)), (X(316), Y(754)), (X(328), Y(743)), (X(346), Y(721)), (X(355), Y(715.5)), (X(364), Y(714)), (X(434), Y(714)), (X(444), Y(716.5)), (X(455), Y(724)), (X(478), Y(746)), (X(489), Y(755)), (X(502), Y(759)), (X(502), 0)])
    prof = cs([(Z(794), Y(809)), (Z(808), Y(777)), (Z(820), Y(752)), (Z(838), Y(714)), (Z(868), Y(717)), (Z(897), Y(726)), (Z(985), Y(758.5)), (Z(985), 0), (Z(794), 0)])
    top = cs([(X(305), -5), (X(316), ZT(612)), (X(330), ZT(560)), (X(346), ZT(505)), (X(352), ZT(484)), (X(361), ZT(466)), (X(374), ZT(456)), (X(427), ZT(456)), (X(440), ZT(466)), (X(448), ZT(484)), (X(454), ZT(505)), (X(470), ZT(560)), (X(485), ZT(612)), (X(496), -5)])
    hood = side(prof, -200, 200) ^ plan(top, 0, 70) ^ along_z(front, -1, 340)
    b.m = case + hood
    # lens pocket under the hood; the round lens in it is a mesh of its own
    pocket = cs([(X(334), Y(804)), (X(334), Y(762)), (X(341), Y(745)), (X(357), Y(728)), (X(377), Y(722)), (X(425), Y(722)), (X(444), Y(728)), (X(460), Y(745)), (X(467), Y(762)), (X(467), Y(804))])
    inner = pocket.offset(-5, M.JoinType.Miter)
    b.m -= Manifold.batch_hull([along_z(pocket, -2, -1.9), along_z(inner, 46, 46.1)]) + along_z(inner, 0, 52)
    lx, ly = X(400.5), Y(800); lens = lathe([(20, .1), (20.4, 10), (22, 20), (25, 30), (29, 38), (30, 41), (60, 41)], lx, ly, 64); b.lens = (lens ^ box(-160, Y(804), 0, 160, 62, 52.5)).translate((-lx, -ly, 0))
    # front: sensor window, lens for the remote, joint
    for px, r in ((528.5, 11), (580, 11.6)):
        a = along_z(ci(X(px), Y(781.5), r), -2, 40); skin = side(cs([(Z(794) - 1, Y(809)), (Z(808), Y(777)), (Z(820), Y(752)), (Z(820) + 1.4, Y(752)), (Z(808) + 1.4, Y(777)), (Z(794) + 1.4, Y(809))]), -200, 200)
        b.m -= (a - along_z(ci(X(px), Y(781.5), r - .8), -2, 40)) ^ skin
        if px > 570: b.m -= (along_z(ci(X(px), Y(782), 6.8) - ci(X(px), Y(782), 5.4), -2, 40)) ^ skin
    ring = r_(-200, Y(811) - .4, 200, Y(811) + .4) - r_(-166.4, -80, 166.4, 80); b.m -= along_z(ring, 0, 329)
    b.m -= side(cs([(Z(794) - 1, Y(811) - .4), (Z(794) + 1.6, Y(811) - .4), (Z(794) + 1.6, Y(811) + .4), (Z(794) - 1, Y(811) + .4)]), -200, 200)
    yl = Y(838.5); b.m -= along_z(r_(-200, yl - .4, 200, yl + .4) - r_(-166.4, -80, 166.4, 80), 0, 329)
    # top: lever window on the slope of the hood, lamp cover, keys
    win = cs(rect(X(339), ZT(566), X(463), ZT(535), 5)); b.m -= plan(win, Y(741), 70) ^ side(cs([(Z(868), Y(741)), (Z(868), 80), (Z(899), 80), (Z(899), Y(741))]), -200, 200)
    kn = cs([(lx + (57 if q % 4 < 2 else 55.8) * math.cos(q * math.pi / 180), ly + (57 if q % 4 < 2 else 55.8) * math.sin(q * math.pi / 180)) for q in range(360)])
    b.m += along_z(kn, Z(871), Z(896)) ^ box(lx - 33, Y(746), 0, lx + 33, 80, 200)
    H = b.H; b.H = T
    lid = r_(X(516), ZT(399.5), 170, ZT(295), 1.5); b.m -= plan(lid - lid.offset(-.7, M.JoinType.Miter), T - 1.1, 50); b.cut('right', r_(Z(1034), Y(775), Z(1139), 50) - r_(Z(1034) + .7, Y(775) + .7, Z(1139) - .7, 50), 1)
    for px, pz in ((466.5, 302.5), (449.5, 319.5), (483, 319.5), (466.5, 336.5), (449.5, 353.5), (483, 353.5)): b.button('top', X(px), ZT(pz), 5.6)
    for px in (449.5, 483): b.cut('top', ci(X(px), ZT(374), 1.7, 14), 1)
    b.H = H
    rows = [780 + 7.33 * i for i in range(8)] + [842, 848, 854]
    b.slots('right', [(Z(903 + 14.9 * i), Y(p + 4.5), Z(903 + 14.9 * i + 12.8), Y(p)) for i in range(14) for p in rows], 4)
    b.screw('right', Z(1118), Y(769.5), 3); b.screw('right', Z(890), Y(828), 3)
    small_back(b, lambda p: -(p - 606) / 2.161, lambda p: T - (p - 1261) / 2.161, 41, True)
    XB = lambda p: -(p - 608) / 2.161; YB = lambda p: T - (p - 1261) / 2.161
    b.slots('back', [(XB(x1), YB(p + 6), XB(x0), YB(p)) for x0, x1 in ((539, 558), (562, 582), (626, 646), (649, 669)) for p in (1410, 1421, 1432)], 4)
    b.cut('back', ci(XB(604), YB(1424), 9), 1); b.add('back', ci(XB(604), YB(1424), 8.2), -2, 0)
    # underside
    b.m += plan(r_(-60, 60, 30, 285, 3), -64, -61)
    for x in (X(306), X(659)): b.foot(x, Z(841), 12.5, 10, 24, -6)
    b.foot(X(483.5), Z(1165), 7.5, 10)
    for x, z in ((X(344), 72), (X(623), 72), (X(344), 230), (X(623), 230)): b.add('bottom', ci(x, z, 5, 20), -2, 7.5)
    return b.m, 329, b.lens

def vw360():
    k = 1.2445; X = lambda p: (p - 426) / k; Y = lambda p: 45 - (p - 691) / k; ZT = lambda p: (595.5 - p) / 1.247; Z = lambda p: (p - 904) / 1.247
    b = Body(352, 90, 255, shell(352, 90, 255, rect(-176, -45, 176, 45, 15, 7), 1.6)); lx, ly = -63, 2
    b.m -= side(cs([(-3, -50), (-3, -34), (0, -36), (9, -45), (9, -50)]), -200, 200)
    frame = lambda y: r_(-200, y - .4, 200, y + .4) - r_(-175.1, -60, 175.1, 60)
    b.m -= along_z(frame(Y(788)), 0, 255) + along_z(r_(-200, Y(709.5) - .4, 200, Y(709.5) + .4) - r_(-174.9, -60, 174.9, 60), 0, 255)
    b.cut('front', r_(-170, Y(794) - .4, 170, Y(794) + .4), 1)
    b.cut('front', slot(X(504), Y(762), X(526), Y(709)), 1); b.add('front', slot(X(504) + .8, Y(762) + .8, X(526) - .8, Y(709) - .8), -3, .2)
    b.m -= along_z(ci(lx, ly, 39.6, 64) - ci(lx, ly, 38.4, 64), -2, 2)
    # top: joint of the front part, lever window with the two rings of the lens, lamp cover, keys
    b.cut('top', r_(-180, ZT(531.5) - .4, 180, ZT(531.5) + .4), 1)
    win = r_(X(304), ZT(573), X(391), ZT(541), 5); b.m -= Manifold.batch_hull([plan(win, 44.9, 45.1), plan(win.offset(-5, M.JoinType.Miter), 34, 34.2)]) + plan(win, 45, 50)
    for z0, z1, n in ((ZT(565), ZT(556.5), 90), (ZT(554.5), ZT(546), 64)):
        g = multi([[(lx + r * math.cos(t), ly + r * math.sin(t)) for t, r in ((a + d * 2 * math.pi / n / 4, 41 if d < 2 else 40) for a in np.arange(n) * 2 * math.pi / n for d in range(4))]])
        b.m += along_z(g, z0, z1) ^ box(lx - 20.5, 20, 0, lx + 20.5, 60, 80)
    lid = r_(X(479), ZT(441), 180, ZT(326), 1); b.m -= plan(lid - lid.offset(-.7, M.JoinType.Miter), 43.9, 50)
    for z in (965, 1056, 1170): b.cut('right', r_(Z(z) - .4, Y(709.5), Z(z) + .4, 50), 1)
    for px in (401, 423.5, 446):
        for pz in (419.5, 442, 464.5): b.button('top', X(px), ZT(pz), 4.9)
    b.button('top', X(460), ZT(419.5), 2.8)
    for pz in (435, 449.5, 464): b.cut('top', ci(X(460), ZT(pz), 1.6, 14), 1)
    # right side: air slots, loudspeaker, screws, feet
    cells = [(Z(915 + 15.1 * i), Y(p + 5.2), Z(915 + 15.1 * i + 13), Y(p)) for i in range(12) for j, p in enumerate([717 + 7.85 * n for n in range(11)]) if not (i < 1 and j < 1) and not (i < 2 and j > 6)]
    b.slots('right', cells, 4)
    b.cut('right', multi([rect(Z(1152 + 3.95 * i), Y(720 + 3.95 * j + 2.6), Z(1152 + 3.95 * i + 2.6), Y(720 + 3.95 * j)) for i in range(13) for j in range(13)]), 2.5)
    for z, y in ((914.5, 720), (1113, 702), (1113, 720)): b.screw('right', Z(z), Y(y), 2.8)
    for x0, y0, x1, y1 in ((919, 773, 938, 799), (1162, 776, 1187, 793)): b.groove('right', r_(Z(x0), Y(y1), Z(x1), Y(y0)), .6, 1)
    # back
    XB = lambda p: -(p - 277.5) / 2.156; YB = lambda p: 45 - (p - 1170) / 2.156; q = lambda x0, y0, x1, y1, *r: r_(XB(x1), YB(y1), XB(x0), YB(y0), *r)
    b.cut('back', q(206, 1178, 606, 1289, 2) + q(206, 1270, 312, 1354, 2), 7); h = -7
    b.cut('back', q(312, 1289, 650, 1336), 3); b.cut('back', q(627, 1257, 647, 1286, 2), 5); b.add('back', q(632, 1261, 647, 1282), -6, -1)
    b.lan('back', XB(236), YB(1207), h); b.usb('back', XB(270.5), YB(1206), h, True); b.hole('back', q(294, 1194, 313, 1209, 1), q(299, 1199, 308, 1204), h)
    for x in (359, 439.5): b.dsub('back', XB(x), YB(1204), h, 16.5, (5, 5, 5))
    b.dsub('back', XB(322.5), YB(1243), h, 16.5, (5, 4))
    for x in (380, 412, 442.5): b.rca('back', XB(x), YB(1244), h)
    for x in (478, 511, 544): b.jack('back', XB(x), YB(1244), 4, h)
    b.add('back', q(502, 1179, 604, 1212, .8) + q(503, 1205, 537, 1230, 1) + q(561, 1205, 593, 1230, 1), h - 1, h + .7)
    for x in (520, 577): b.hdmi('back', XB(x), YB(1198), h + .7); b.screw('back', XB(x), YB(1217), 2.3, h + .7)
    for x, y in ((484, 1189), (397, 1259), (428, 1259)): b.screw('back', XB(x), YB(y), 2, h)
    b.m -= b.on('back', q(242, 1261, 257, 1268, 1), h - 5, h + 3); b.mains('back', XB(260), YB(1325), h)
    # underside
    b.m += plan(r_(-90, 30, 60, 220, 3), -46.5, -44)
    for x in (X(222.5), X(629)): b.foot(x, Z(929), 10, 8, 22, -6)
    b.foot(0, Z(1175), 7.5, 8); b.add('bottom', ci(X(347.5), 12, 1.6, 12), -2, 3)
    return b.m, 255

def pack(m, D, q=.05):
    v, f = tri(m); p = np.round((v + [0, 0, -D / 2]) * [-1, 1, 1] / q).astype(np.int32); f = f[:, ::-1]
    p, inv = np.unique(p, axis=0, return_inverse=True); f = inv.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    big = len(p) > 65535; b = lambda a: base64.b64encode(a.tobytes()).decode()
    return {'q': q / 1000, 'p': b(p.astype('<i2')), 'i': b(f.astype('<u4' if big else '<u2')), **({'i32': True} if big else {})}

if __name__ == '__main__':
    out = {}
    for name in sys.argv[2:] or ('rz990', 'lb426', 'tw381', 'vw360'):
        m, D, *lens = globals()[name](); assert m.status().name == 'NoError'; m = m.simplify(.04)
        parts = m.decompose(); print(name, m.num_tri(), 'triangles;', [round(x, 1) for x in m.bounding_box()], len(parts), 'pieces', sorted(round(p.volume()) for p in parts)[:4])
        out['pana-' + name] = pack(m, D)
        if lens: out['pana-lens-' + name] = pack(lens[0], 0)  # the glass under the hood, from the lens axis at the case front
    json.dump({'meshes': out}, open(sys.argv[1], 'w'))
