#!/usr/bin/env python3
"""Barco cases and lenses with no 3D file, modelled by us (no logos), added to public/library/barco-meshes.json and
src/library/data/barco-geometry.json. F70 and F80: outlines and numbers from Barco's dimensioned drawings TDE8892 and
TDE9520 (sheet 3 of the second has the FLD, FLD+ and GLD lenses from the side). UDM, F400 and FL40 have no drawing:
modelled from the published size and Barco's spec sheet photos, so where the lens sits is read off a photo.
Usage: build-barco-drawn.py <folder with f70.npz and f80.npz, made by christie/pdf2seg.py in real mm> [only]"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'christie'))
from kit import *
from shapely.affinity import translate, scale as grow
from manifold3d import Manifold
SEG = sys.argv[1]
F, B, L, R, T, U = (View(s, 0, 0) for s in ('front', 'back', 'left', 'right', 'top', 'bottom'))

def smooth(m): return m.as_original()
def cased(front, side, plan):
    """What is inside all three outlines. front: (sheet x to the left = +x, y); side: (z, y); plan: (x, z)."""
    return smooth(F.solid(front) ^ L.solid(side) ^ slab(plan, -BIG, BIG))
def slots(poly, pitch, bar, y0, y1):
    """Long slots between slats, following the panel's outline."""
    n = int((y1 - y0) // pitch) + 1
    return unary_union([box(-BIG, y0 + i * pitch, BIG, y0 + i * pitch + pitch - bar) for i in range(n)]).intersection(poly)
def opening(m, x, y, front, d, ring, deep=70, out=3):
    """The lens opening with the ring round it. x, y: the lens axis; front: z of the ring's face."""
    c = lambda q: disc(-x, y, q, 24)
    m = m + F.solid(c(d + 2 * ring), -front - 60, -front) - F.solid(c(d), -front - deep, BIG)
    m = m + F.solid(c(d - 2).difference(c(d - 26)), -front - deep - 1, -front - deep + 14)
    return smooth(m)
def display(m, view, x, y, s=1.0, keys=True):
    """Screen and keypad, (x, y) = the middle of the screen; the keys to the right of it."""
    m = sink(m, view, rect(x, y, 112 * s, 68 * s, 3), 2)
    if not keys: return m
    k = [disc(x + 140 * s, y + 13 * s, 19 * s, 8), disc(x + 140 * s, y - 16 * s, 19 * s, 8), rect(x + 169 * s, y + 16 * s, 21 * s, 12 * s, 1.5), rect(x + 169 * s, y - 19 * s, 21 * s, 12 * s, 1.5)]
    k += [rect(x + a * s, y - 43 * s, 21 * s, 12 * s, 1.5) for a in (90, 116, 142, 168)]
    k += [sector(x + 103 * s, y, 13 * s, 24 * s, a + 8, a + 82, 6) for a in (45, 135, 225, 315)] + [disc(x + 103 * s, y, 16 * s, 8)]
    k = unary_union(k); return sink(m, view, k.buffer(1.3).difference(k), 1.8)
def connectors(m, view, x, y, w, h, deep=6):
    """An input panel: a sunk plate with rows of sockets."""
    m = sink(m, view, rect(x, y, w, h, 3), deep); out = []
    for i in range(int(w // 38)):
        cx = x - w / 2 + 24 + i * 38
        out += [disc(cx, y + h * .25, 15, 7) if i % 3 else rect(cx, y + h * .25, 20, 14, 1), rect(cx, y - h * .22, 24, 8, 2) if i % 2 else rect(cx, y - h * .22, 15, 12, .5)]
    return sink(m, view, unary_union(out), 8)

# --- F70 / FS70 (TDE8892): 475 x 256 x 587 without lens and feet, the lens 86.4 ahead ------------------------------------
def f70():
    s = Sheet(f'{SEG}/f70.npz'); k, Y = 1.5, 2121.43; at = lambda a, b, c, d: (a * k, Y - d * k, c * k, Y - b * k)
    base, W, H, D = 520.0, 475, 271.15, 587.16                    # the foot line, sheet y; feet hang 14.94 below it
    fr = s.outline(at(298, 880, 632, 1082), close=1); sd = s.outline(at(850, 880, 1310, 1082), close=1); pl = s.outline(at(298, 165, 632, 625), close=1)
    u = fr.bounds[2] - W / 2; v = base + H / 2                     # case middle; the dust filter stands 14.25 out at the left
    up = box(-BIG, -H / 2, BIG, BIG)
    front = translate(fr, -u, -v).intersection(up).buffer(0)
    zf = sd.bounds[2] - 86.39; side = translate(sd, -(zf - D / 2), -v).intersection(up).intersection(box(-BIG, -BIG, D / 2, BIG)); side = grow(side, -1, 1, origin=(0, 0))
    top = pl.bounds[3] - 86.39; plan = translate(pl, -u, -(top - D / 2)).intersection(box(-BIG, -D / 2 - 6, BIG, D / 2))
    plan = grow(plan, -1, -1, origin=(0, 0))                       # seen from below with the front up: x to the left, z down
    big = lambda g: max(getattr(g, 'geoms', [g]), key=lambda q: q.area)
    m = cased(big(front), big(side), big(plan)); ax, ay = -(W / 2 - 211.7), 159 - H / 2
    m = opening(m, ax, ay, -D / 2, 174, 11)
    m = sink(m, F, rect(-(W / 2 - 60), 10, 150, 24).difference(disc(-ax, ay, 230)), 3)  # the dark strip beside the ring
    m = sink(m, F, unary_union([disc(-ax + q * 122, y - H / 2, 15, 7) for q in (1, -1) for y in (75.5, 215.5)]), 12)
    for q in (1, -1):
        sx = -ax + q * 98; e = -ax + q * 222
        for a, b in ((ay + 60, ay + 14), (ay - 60, ay - 32)): m = groove(m, F, [(sx - q * 12, a), (sx + q * 8, a - 12 * np.sign(a - ay)), (sx + q * 24, b), (e, b)], 1.4, 1.4)
    # the dust filter: the drawn grid, five rows of nine
    cell = [box(-(238 - 51.7 * i) + 2, -98 + 35.4 * j + 2, -(238 - 51.7 * i) + 49.7, -98 + 35.4 * j + 33.4) for i in range(9) for j in range(5)]
    m = sink(m, R, unary_union(cell), 5)
    m = groove(m, R, list(rect(0, -10, 500, 206, 14).exterior.coords), 1.4, 1.6)
    # the other side: slats above and below a plate with the screen
    p = Polygon([(-246, -98), (252, -98), (262, 0), (246, 84), (-246, 84), (-262, 0)]).buffer(-6).buffer(6)
    plate = rect(30, -6, 380, 92, 3); m = sink(m, L, slots(p, 13, 5, -98, 84).difference(plate), 7)
    m = display(m, L, -40, -6, .9)
    # the back: the inputs under a rim
    m = connectors(m, B, 0, 0, 330, 120, 7)
    m = groove(m, T, list(rect(0, 10, 380, 440, 20).exterior.coords), 1.5, 1.5)
    for x in (-198.2, 198.2):
        for z in (D / 2 - 62, D / 2 - 62 - 465): m += foot(x, z, -H / 2 + 1, 40, 14)
    return m, (W, H, D), (ax, ay), 15, 8892

# --- F80 (TDE9520): 480 x 227 x 680, the manual GLD lens 49 ahead ---------------------------------------------------------
def f80():
    s = Sheet(f'{SEG}/f80.npz'); W, H, D, FOOT = 480, 226.6, 679.7, 12
    fr = s.outline((1500, 1322, 1987, 1566), close=1); sd = s.outline((311, 1322, 1045, 1566), close=1); pl = s.outline((311, 1857, 1045, 2344), close=1)
    u = (fr.bounds[0] + fr.bounds[2]) / 2; v = fr.bounds[1] + FOOT + H / 2; up = box(-BIG, -H / 2, BIG, BIG)
    zf = sd.bounds[2] - D; big = lambda g: max(getattr(g, 'geoms', [g]), key=lambda q: q.area)
    front = big(translate(fr, -u, -v).intersection(up))
    side = big(translate(sd, -(zf + D / 2), -v).intersection(up).intersection(box(-D / 2, -BIG, BIG, BIG)))
    w = (pl.bounds[1] + pl.bounds[3]) / 2; plan = big(translate(pl, -(zf + D / 2), -w).intersection(box(-D / 2, -BIG, BIG, BIG)))
    plan = Polygon([(-y, x) for x, y in plan.exterior.coords])     # from below, front to the left: the sheet's up is the -x side
    m = cased(front, side, plan); ax, ay = -(W / 2 - 135.1), 134 - H / 2
    m = opening(m, ax, ay, -D / 2, 141, 14)
    m = sink(m, F, box(-W / 2 + 4, ay - 23, W / 2 - 4, ay - 12).difference(disc(-ax, ay, 172)), 3)
    m = groove(m, F, [(-W / 2, ay + 72), (0, ay + 80), (60, ay + 92)], 1, 1)
    p = Polygon([(-307, 55), (-100, 62), (300, 63), (300, -93), (150, -91), (0, -86), (-150, -80), (-300, -72), (-316, -10)]).buffer(-5).buffer(5)
    plate = Polygon([(-101, 10), (152, 7), (152, -91), (-93, -83)])
    for v_ in (L, R): m = sink(m, v_, slots(grow(p, 1 if v_ is L else -1, 1, origin=(0, 0)), 8.8, 3, -93, 63).difference(plate if v_ is L else Polygon()), 6)
    m = groove(m, L, list(plate.exterior.coords), 1.3, 1.3); m = display(m, L, -27, -35, .95)
    m = connectors(m, B, 20, 0, 380, 110, 10)
    for x, z in ((2.6, -289), (165, 300), (-161, 300)): m += foot(x, z, -H / 2 + 2, 32, FOOT + 2)
    return m, (W, H, D), (ax, ay), FOOT, 9520

def bowed(W, D, bow, back=0, n=24):
    """Plan with a bowed front (and back)."""
    a = np.linspace(-1, 1, n); return Polygon([(x * W / 2, -D / 2 + bow * x * x) for x in a] + [(x * W / 2, D / 2 - back * x * x) for x in a[::-1]])
def domed(W, H, bow, r=6, n=24):
    a = np.linspace(-1, 1, n); return Polygon([(-W / 2, -H / 2), (W / 2, -H / 2)] + [(x * W / 2, H / 2 - bow * x * x) for x in a[::-1]]).buffer(-r).buffer(r, quad_segs=4)

# --- F400 / FS400: 472 x 293 x 562, no drawing ----------------------------------------------------------------------------
def f400():
    W, H, D = 472, 293, 562; side = Polygon([(-D / 2, -H / 2 + 14), (-D / 2 + 6, -H / 2), (D / 2, -H / 2), (D / 2, H / 2 - 12), (-D / 2 + 150, H / 2), (-D / 2 + 40, H / 2 - 8), (-D / 2 + 9, H / 2 - 20)])
    m = cased(domed(W, H, 16), side, bowed(W, D, 26)); ax, ay = -38, 6
    m = opening(m, ax, ay, -D / 2, 176, 7)
    m = sink(m, F, box(-W / 2 + 6, 0, -W / 2 + 104, 26), 1.6)
    m = sink(m, F, unary_union([disc(x, y, 11, 6) for x in (-214, -150, 150, 214) for y in (-118, 112)]), 5)
    for q in (1, -1): m = groove(m, F, [(-ax + q * 110, ay - 34), (-ax + q * 170, ay - 40), (q * W / 2, ay - 40)], 1.4, 1.4)
    for v_ in (L, R):
        for y in (58, -56): m = sink(m, v_, rect(10, y, 452, 88, 4), 6); m = sink(m, v_, unary_union([rect(-200 + i * 14, y, 9, 78, 2) for i in range(31)]), 3)
        m = groove(m, v_, [(-240, 1), (260, 1)], 2, 3)
    for q in (1, -1):  # the raised rails along the top
        m += slab(rect(q * 214, 60, 34, 400, 4), H / 2 - 16, H / 2 - 2)
    m = groove(m, T, list(rect(0, 20, 370, 430, 8).exterior.coords), 1.5, 1.5); m = connectors(m, B, 0, 10, 380, 170, 8); return smooth(m), (W, H, D), (ax, ay), 0, None

# --- FL40 / FS40: 450 x 244 (feet counted) x 457, no drawing ---------------------------------------------------------------
def fl40():
    W, H, D, FOOT = 450, 229, 457, 15; side = Polygon([(-D / 2, -H / 2 + 26), (-D / 2 + 9, -H / 2), (D / 2 - 6, -H / 2), (D / 2, H / 2 - 16), (-D / 2 + 130, H / 2), (-D / 2 + 30, H / 2 - 8), (-D / 2 + 10, H / 2 - 16)])
    m = cased(domed(W, H, 18), side, bowed(W, D, 30)); ax, ay = 12, 6
    m = opening(m, ax, ay, -D / 2, 168, 10)
    m = sink(m, F, unary_union([disc(-ax + q * 128, ay + y, 11, 6) for q in (1, -1) for y in (-50, 50)]), 6)
    for q in (1, -1): m = groove(m, F, [(-ax + q * 104, ay + 4), (-ax + q * 150, ay - 4), (q * W / 2, ay - 4)], 1.6, 1.6)
    for v_ in (L, R):
        m = sink(m, v_, MultiPolygon([box(-200, y, 205, y + 5) for y in (62, 52, 42, -58, -68, -78)]), 5)
        m = groove(m, v_, [(-215, 74), (215, 74)], 1.5, 1.5)
        if v_ is R: m = sink(m, v_, MultiPolygon([box(-190 + i * 13, -44, -182 + i * 13, 30) for i in range(30)]), 5)
    m = display(m, L, 30, -8, .75)
    for q in (1, -1): m += slab(rect(q * 205, 20, 26, 290, 4), H / 2 - 16, H / 2 - 5)
    m = connectors(m, B, 0, 10, 330, 120, 8)
    for x in (-180, 180):
        for z in (-170, 185): m += foot(x, z, -H / 2 + 2, 36, FOOT + 2)
    return smooth(m), (W, H, D), (ax, ay), FOOT, None

# --- UDM: 540 x 339 x 725 over its tube frame, no drawing -------------------------------------------------------------------
def udm():
    W, H, D, r = 540, 339, 725, 19; x, y, z = W / 2 - r - 3, H / 2 - r - 8, D / 2 - r - 3
    b = smooth(Manifold.cube((436, 262, 640), True).translate((0, 6, 10))); f = 310; ax, ay = -112, 20  # f: the machine's front, mm ahead of the middle
    b = sink(b, F, rect(-ax, ay - 8, 206, 216, 12), 60)
    b += F.solid(Polygon([(-ax - 82, ay + 40), (-ax - 56, ay + 90), (-ax + 56, ay + 90), (-ax + 82, ay + 40), (-ax + 82, ay - 92), (-ax - 82, ay - 92)]).difference(disc(-ax, ay, 176, 18)), f - 66, f - 4)
    b = sink(b, F, slots(box(-208, -112, -4, 124), 6, 2.6, -112, 124), 3)
    b = groove(b, F, [(3, -125), (3, 137)], 2, 3)
    for v_, side in ((R, 1), (L, -1)):  # mesh panels before and behind the middle of each side
        b = sink(b, v_, unary_union([slots(box(min(c, d), -110, max(c, d), 118), 6, 2.6, -110, 118) for c, d in ((side * 66, side * 296), (side * -92, side * -300))]), 3)
    b = sink(b, R, box(-84, -118, 58, 128), 4); b = display(b, R, -13, 84, .85, False)
    b = sink(b, R, unary_union([disc(-62 + i * 25, y_, 17, 8) if y_ > 0 else rect(-62 + i * 25, y_, 15, 11, 1) for i in range(5) for y_ in (24, -4, -28, -52)]), 9)
    b = sink(b, B, slots(box(-190, -105, 190, 115), 9, 3, -105, 115), 6)
    def tube(p, q):
        p, q = np.array(p, float), np.array(q, float); d = q - p; n = np.linalg.norm(d); c = Manifold.cylinder(n, r, r, 28)
        return (c if d[2] else c.rotate((0, 90, 0)) if d[0] else c.rotate((-90, 0, 0))).translate(tuple(p))
    t = Manifold()
    for sx in (-x, x):
        for sz in (-z, z):
            t += tube((sx, -y, sz), (sx, y, sz)) + Manifold.cylinder(H, 9, 9, 16).rotate((-90, 0, 0)).translate((sx, -H / 2, sz))
            for sy in (-y, y): t += Manifold.sphere(r + 4, 32).translate((sx, sy, sz))
        for sy in (-y, y): t += tube((sx, sy, -z), (sx, sy, z))
    for sy in (-y, y):
        for sz in (-z, z): t += tube((-x, sy, sz), (x, sy, sz))
    for q in (-1, 1):  # brackets between machine and frame
        for zz in (-190, 190): t += Manifold.cube((44, 14, 60), True).translate((q * 230, 120, zz)) + Manifold.cube((44, 14, 60), True).translate((q * 230, -118, zz))
    return smooth(b + t), (W, H, D), (ax, ay), 0, None

# --- lenses: (mm from the front, radius) read off TDE9520 sheet 3; how far out = the printed length less the 680 of the case ---
P = .8463  # mm a pixel of that sheet as read
LENS = {  # id: printed length, dome (px the glass stands ahead), glass radius (px), profile (px)
    'fld-160': (757.62, 0, 60, [(0, 74), (17, 74), (17, 78), (56, 78), (57, 77), (57, 74), (190, 74)]),
    'fld-079': (771.12, 8, 68, [(0, 79), (17, 79), (18, 78), (24, 78), (25, 76.5), (27, 78), (63, 78), (64, 74), (190, 74)]),
    'fld-116': (785.72, 2, 72, [(0, 89), (13, 89), (22, 78), (47, 78), (48, 76.5), (50, 78), (87, 78), (88, 74), (190, 74)]),
    'fld-124': (790.13, 0, 72, [(0, 89), (15, 89), (26, 78), (54, 78), (55, 76.5), (57, 78), (95, 78), (96, 75), (190, 75)]),
    'fld-237': (785.62, 2, 64, [(0, 75.5), (16, 75.5), (17, 74), (37, 74), (37, 78), (77, 78), (77, 74), (190, 74)]),
    'fld-380': (782.88, 0, 64, [(0, 75.5), (17, 75.5), (18, 74), (44, 74), (44, 78), (83, 78), (83, 74), (190, 74)]),
    'fldp-170': (770.18, 0, 60, [(0, 78), (12, 78), (12, 77), (62, 77), (63, 75.5), (65, 77), (200, 77)]),
    'fldp-080': (819.65, 0, 70, [(0, 85), (12, 85), (25, 77), (110, 77), (111, 75.5), (113, 77), (250, 77)]),
    'fldp-120': (821.14, 0, 62, [(0, 77), (11, 77), (12, 76), (47, 76), (48, 74.5), (50, 76), (113, 76), (114, 74.5), (116, 76), (250, 76)]),
    'fldp-250': (830.15, 0, 64, [(0, 78), (11, 78), (11, 77), (81, 77), (82, 75.5), (84, 77), (260, 77)]),
    'fldp-zoom': (824.15, 0, 80, [(0, 96), (9, 96), (10, 94.5), (12, 96), (33, 96), (64, 80), (77, 79), (77, 77), (250, 77)]),
    'fldp-065': (839.83, 28, 102, [(0, 126), (16, 126), (44, 98), (44, 84), (60, 84), (64, 77), (260, 77)]),
    'gld-135m': (728.65, 0, 40, [(0, 49), (25, 49), (25, 38), (28, 40), (130, 40)]),
    'gld-080': (817.65, 0, 84, [(0, 100), (29, 100), (29, 83), (44, 83), (51, 72), (240, 72)]),
    'gld-100': (802.14, 0, 66, [(0, 78), (19, 78), (26, 72), (47, 72), (48, 71), (59, 71), (60, 72), (230, 72)]),
    'gld-135': (761.33, 0, 58, [(0, 71), (13, 71), (13, 72), (180, 72)]),
    'gld-200': (761.25, 0, 60, [(0, 71), (13, 71), (13, 72), (180, 72)]),
}
def turned(name):
    _, dome, g, prof = LENS[name]; g *= P; dome *= P; r0 = prof[0][1] * P
    m = lathe([(z * P + dome, r * P) for z, r in prof], 64)
    a = np.linspace(.02, np.pi / 2, 10)
    if dome: m += lathe([(dome * (1 - np.cos(t)), g * np.sin(t)) for t in a] + [(dome + 6, g)], 64)
    else:
        lip = r0 - 2.5; m = m - lathe([(-1, lip), (5, lip - 1), (12, g + 1), (15, g), (34, g), (34.1, .1)], 64) + lathe([(14 + g * .16 * (1 - np.cos(t)), g * np.sin(t)) for t in a] + [(36, g)], 64)
    if name == 'gld-135m': m += Manifold.cylinder(9, 5, 5, 16).rotate((-90, 0, 0)).translate((0, 42, 30))
    return m.as_original()

# TLD+ lenses Barco has no drawing of: how far out from the lens calculator; the shape after its photos (barrel, zoom ring,
# motor box on top, a wider hood on the short throws), front radius a reading of those
TLD = {'tld-065': (345, 104), 'tld-125': (228, 84), 'tld-150': (196, 78), 'tld-200': (160, 70), 'tld-280': (146, 66), 'tld-450': (130, 66), 'tld-750': (191, 74), 'tld-073': (206, 88), 'tld-120': (176.7, 80)}
def tld(name):
    out, R = TLD[name]; b = 64; n = min(out * .42, 95); back = out + 70
    m = lathe([(0, R), (9, R), (9.1, R - 2), (14, R - 2), (n, b + 3), (n + 2, b), (out * .62, b), (out * .62, b + 4), (out * .62 + 16, b + 4), (out * .62 + 16, b), (out - 24, b), (out - 24, 82), (out - 4, 82), (out - 4, 74), (back, 74)], 72)
    ribs = unary_union([disc(0, 0, 2 * b + 10, 24).intersection(LineString([(0, 0), (200 * np.cos(a), 200 * np.sin(a))]).buffer(1.6)) for a in np.linspace(0, 2 * np.pi, 48, endpoint=False)])
    m += cs(ribs).extrude(13).translate((0, 0, out * .62 + 1.5))
    z0 = max(n + 6, out - 96); box_ = Polygon([(-44, 40), (44, 40), (44, 88), (34, 98), (-34, 98), (-44, 88)])
    m += cs(box_).extrude(out - 22 - z0).translate((0, 0, z0))
    g = R - 14; a = np.linspace(.02, np.pi / 2, 10)
    m = m - lathe([(-1, R - 4), (6, R - 5), (16, g + 1), (18, g), (40, g), (40.1, .1)], 72) + lathe([(20 + g * .18 * (1 - np.cos(t)), g * np.sin(t)) for t in a] + [(42, g)], 72)
    return m.as_original()

BODIES = {'f70': f70, 'f80': f80, 'f400': f400, 'fl40': fl40, 'udm': udm}
only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
MESH, FACT = 'public/library/barco-meshes.json', 'src/library/data/barco-geometry.json'
made, facts = {}, {}
for k, fn in BODIES.items():
    if only and k not in only: continue
    m, size, axis, feet, tde = fn(); made['barco-' + k], n = pack(m); b = m.bounding_box()
    facts[k] = {'tde': tde, 'size': size, 'bbox': [[round(v) for v in b[:3]], [round(v) for v in b[3:]]], 'feet': feet, 'mesh': 'barco-' + k, 'tris': n, 'mount': {'x': round(axis[0], 1), 'y': round(axis[1] + size[1] / 2, 1)}, 'lenses': {}}
    print(k, n, facts[k]['bbox'], facts[k]['mount'], len(m.decompose()), 'parts')
if not only or 'lenses' in only:
    for k in LENS: made['barco-lens-' + k], n = pack(turned(k)); print(k, n, round(LENS[k][0] - 679.7, 1), 'mm out')
    for k in TLD: made['barco-lens-' + k], n = pack(tld(k)); print(k, n)
j = json.load(open(MESH)); j['meshes'].update(made); json.dump(j, open(MESH, 'w'), separators=(',', ':'))
g = json.load(open(FACT)); g['bodies'].update(facts); g['drawn'] = {k: {'mesh': 'barco-lens-' + k, 'protrusion': round(v[0] - 679.7, 1)} for k, v in LENS.items()} | {k: {'mesh': 'barco-lens-' + k, 'protrusion': v[0]} for k, v in TLD.items()}
json.dump(g, open(FACT, 'w'), indent=1); print(os.path.getsize(MESH) // 1000, 'KB')
