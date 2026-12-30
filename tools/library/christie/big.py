"""M, Griffyn / Sapphire and Eclipse G3, and their ILS1 / ILS4 lenses. Christie keeps the dimensioned drawings of these
behind its partner sign-in, so they are modelled from the published case sizes and read off Christie's straight-on product
photos (mm = photo x published size / size in the photo). Lens sizes come from the photos of each lens the same way:
about +-15 mm, and the data file says so."""
from kit import *
from manifold3d import Manifold, Mesh
F, B, L, R, T, D = (View(s, 0, 0) for s in ('front', 'back', 'left', 'right', 'top', 'bottom'))

def io_panel(m, v, x, y, w=285, h=100, deep=14):
    """The input panel these projectors share, on view v: middle (x, y)."""
    s = w / 472; at = lambda px, py: (x + (px - 251) * s, y - (py - 622) * s)
    m = sink(m, v, rect(x, y, w, h, 2), deep)
    out = []
    for px, py in ((50, 602), (69, 582), (92, 602), (113, 582), (209, 654), (413, 654), (448, 654)): out.append((disc(*at(px, py), 12.5, 8), 11)); out.append((disc(*at(px, py), 5, 5), 12.5))
    for px, py in ((163, 651), (163, 682)): out.append((rect(*at(px, py), 28, 10, 2.5), 5))
    for px in (63, 108): out.append((disc(*at(px, 661), 22, 10).difference(disc(*at(px, 661), 17, 10)), 5))
    lift = -np.dot(np.array(m.bounding_box()[:3] if v.n.sum() < 0 else m.bounding_box()[3:]) * np.abs(v.n), -v.n)  # where the face is
    for a, hgt in out: m += v.solid(a, lift - deep - 1, lift - deep + hgt)
    holes = [rect(*at(px, py), a, b, r) for px, py, a, b, r in ((139, 607, 14, 5, 1), (174, 607, 14, 5, 1), (208, 607, 16, 5, 1), (243, 607, 16, 5, 1), (281, 605, 19, 9, .5), (315, 605, 15, 10, .5), (353, 597, 11, 17, .5), (397, 609, 9, 4, 1.5), (430, 601, 15, 13, .5), (456, 600, 6, 14, .5), (243, 647, 14, 5, 1), (278, 647, 16, 5, 1), (312, 647, 16, 5, 1), (368, 649, 20, 9, .5))]
    return sink(m, v, unary_union(holes), deep + 6)

def touch(m, v, x, y, s=1.0, drawer=False):
    """Screen and keypad; (x, y) is the middle of the screen."""
    m = sink(m, v, rect(x, y, 122 * s, 74 * s, 2), 2)
    k = [rect(x + a * s, y - b * s, 14 * s, 8 * s, 1.5) for a in (-52, -27, 33, 53) for b in (55, 69, 83)] + [rect(x - 6 * s, y - b * s, 14 * s, 8 * s, 1.5) for b in (55, 83)] + [disc(x + 13 * s, y - 69 * s, 12 * s, 6)]
    k += [Polygon([(x + 13 * s + a * s, y - 69 * s + b * s) for a, b in q]) for q in (((-6, 8), (6, 8), (4, 16), (-4, 16)), ((-6, -8), (6, -8), (4, -16), (-4, -16)), ((8, -6), (8, 6), (14, 4), (14, -4)), ((-8, -6), (-8, 6), (-14, 4), (-14, -4)))]
    k = unary_union(k); m = sink(m, v, k.buffer(1.2).difference(k), 1.6)
    if drawer: m = sink(m, v, rect(x, y - 119 * s, 118 * s, 46 * s, 2).difference(rect(x, y - 119 * s, 112 * s, 40 * s, 2)), 2)
    return m

def screws(m, v, pts, d=9):
    m = sink(m, v, unary_union([disc(x, y, d, 8).difference(disc(x, y, d * .62, 8)) for x, y in pts]), 1.5)
    return sink(m, v, unary_union([disc(x, y, d * .3, 3) for x, y in pts]), 3)

def mains(m, v, x, y, gap=34):
    """Mains inlet with its switch above."""
    m = sink(m, v, rect(x, y + gap / 2, 44, gap + 34, 2), 6)
    m = sink(m, v, rect(x, y + gap, 28, 14, 1.5), 9)
    return sink(m, v, Polygon([(x - 13, y - 9), (x + 13, y - 9), (x + 13, y + 5), (x + 8, y + 10), (x - 8, y + 10), (x - 13, y + 5)]), 16)

def slats(m, v, x0, y0, x1, y1, pitch, bar, depth=4):
    n = int((y1 - y0 + bar) // pitch); y1 = y0 + n * pitch - bar
    return sink(m, v, MultiPolygon([box(x0, y0 + i * pitch, x1, y0 + i * pitch + pitch - bar) for i in range(n)]), depth)

def vent(m, v, x0, y0, x1, y1, pitch, bar, cols, rib, depth=7):
    n = round((y1 - y0 + bar) / pitch); s, r = grille(x0, y0, x1, y1, n, bar, cols, rib)
    return louvre(m, v, s, r, depth, depth * .5)

def mount(m, x, y, z, r, deep, lobes):
    """The lens opening: a dish with the clamp ring in it."""
    m -= F.solid(disc(-x, y, 2 * r, 24), -z - deep, -z + 60)
    ring_ = disc(-x, y, 2 * r - 1, 24).difference(bayonet(-x, y, r * .72, r * .9, lobes))
    return m + F.solid(ring_, -z - deep - 1, -z - deep + 12)

# --- M 4K15 / 4K+15 / 4K25 / 4K+25: 525 x 270 x 617 -------------------------------------------------------------------
def m_series():
    H, Z = 135, 308.5; ax = -22
    nose = [(0, -Z), (40, -Z + .8), (80, -Z + 3.2), (120, -Z + 7.2), (160, -Z + 12.5), (200, -Z + 19), (235, -Z + 26), (250, -Z + 31), (258.5, -Z + 38), (262, -Z + 48)]
    def plan(d, back=Z - 6, extra=0): return front_plan([(max(0, x - d) if x else 0, z + d + (extra if x < 262 else 0)) for x, z in nose], back - d, 262 - d)
    base, lid = plan(0), plan(5)
    lower = -109
    m = loft(base, base, lower, 126) + loft(base, lid, 125.9, H) + loft(plan(26, Z - 10), plan(12, Z - 10), -H, lower + .5)
    m = m.as_original()
    m = groove(m, L, [(-Z - 5, 125.5), (Z + 5, 125.5)]); m = groove(m, R, [(-Z - 5, 125.5), (Z + 5, 125.5)]); m = groove(m, B, [(-270, 125.5), (270, 125.5)])
    m += F.solid(Polygon([(-262, -100), (-262, -109), (-170, -113), (-100, -121), (100, -121), (170, -113), (262, -109), (262, -100)]), Z - 70, Z + 1) ^ loft(base, base, -125, -95)  # the front dips under the lens
    # parting line of the front: over the lens, down to its ring
    for k in (1, -1): m = groove(m, F, [(k * x, y) for x, y in ((262, 124), (182, 124), (165, 121), (152, 114), (140, 103), (118, 80), (84, 47))], 1.1, 1.1)
    m = mount(m, 0, ax, -Z, 90, 62, [(20, 70), (110, 160), (200, 250), (290, 340)])
    m = sink(m, F, sector(0, ax, 93, 106, 70, 110), .8)
    m = screws(m, F, [(-83, 77), (80, 77)], 10); m = sink(m, F, Polygon([(178, 53), (222, 53), (222, 22), (179, 20)]), 1.2)
    # keypad side
    m = sink(m, L, rect(-155, 42, 154, 172, 3).difference(rect(-155, 42, 150, 168, 2.5)), 1); m = touch(m, L, -155, 78, 1.0)
    m = io_panel(m, L, 130, 60); m = mains(m, L, 262 - 15, -55); m = screws(m, L, [(-17, 118), (273, 118), (-17, 8), (273, 8)], 9)
    m = groove(m, L, [(-240, 110), (-240, -100)], .8, .8)
    # the other side: one big filter grille; back: slats all over
    m = vent(m, R, -293, -98, 262, 118, 9, 2.2, 13, 2.6, 6); m = screws(m, R, [(-275, 105), (-17, 105), (250, 105), (-275, -88), (-17, -88), (250, -88)], 10)
    m = vent(m, B, -240, -94, 240, 112, 7.4, 2.6, 13, 2.2, 6); m = sink(m, B, rects((-193, 80, 38, 22, 1), (-118, 80, 50, 8, 1), (-78, 80, 24, 12, 1)), 1.5)
    m = screws(m, B, [(-228, 100), (0, 100), (228, 100), (-228, -88), (0, -88), (228, -88)], 10)
    # underside
    m = sink(m, D, rect(0, -20, 300, 330, 10).difference(rect(0, -20, 294, 324, 9)), 1.2)
    m = vent(m, D, -110, -150, 110, -60, 8, 3, 8, 3, 5)
    for x in (-234, 234):
        for z in (-256, 278): m += foot(x, z, lower + 1, 46, 32, 14)
    return m.as_original()

# --- the framed cases ------------------------------------------------------------------------------------------------
def frame(W, H, Z0, Z1, r=17):
    """A case with all its edges rounded, flat front at Z0."""
    d = Z1 - Z0; zc = (Z0 + Z1) / 2
    a = slab(rect(0, zc, 2 * W, d, r), -H, H); b = F.solid(rect(0, 0, 2 * W, 2 * H, r)); c = L.solid(rect(zc, 0, d, 2 * H, r))
    return (a ^ b ^ c).as_original()

def octo(x0, y0, x1, y1, c): return Polygon([(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)])

def panels(m, v, x0, y0, x1, y1, c=20, inset=30):
    o = octo(x0, y0, x1, y1, c); m = sink(m, v, o.difference(o.buffer(-2.6)), 2.5)
    return screws(m, v, [(x, y) for x in (x0 + inset, x1 - inset) for y in (y0 + inset, y1 - inset)], 15)

def pillow(W, H, z0, high, cx, cy, r, n=44):
    """The front cover: a smooth cushion on the frame, highest about the lens; `high` is reached at the rim of the opening."""
    f = lambda x, y: (1 - (x / W) ** 2) * (1 - (y / H) ** 2)
    k = high / f(cx, cy + r) if cy <= 0 else high / f(cx, cy - r)
    xs, ys = np.linspace(-W, W, n), np.linspace(-H, H, n * 2 // 3); X, Y = np.meshgrid(xs, ys); Zf = z0 - k * f(X, Y)
    top = np.column_stack([X.ravel(), Y.ravel(), Zf.ravel()]); N = len(top); bot = top.copy(); bot[:, 2] = z0 + 4
    nx, ny = n, len(ys); i = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)).ravel()
    t = np.vstack([np.column_stack([i, i + nx, i + 1]), np.column_stack([i + 1, i + nx, i + nx + 1])])
    rim = np.concatenate([np.arange(nx), np.arange(1, ny) * nx + nx - 1, (ny - 1) * nx + np.arange(nx - 2, -1, -1), np.arange(ny - 2, 0, -1) * nx]); q = np.roll(rim, -1)
    tri = np.vstack([t, t[:, ::-1] + N, np.column_stack([rim, q, q + N]), np.column_stack([rim, q + N, rim + N])])
    return Manifold(Mesh(np.vstack([top, bot]).astype(np.float32), tri.astype(np.uint32)))

def spindle(x, z, top, h, d=54):
    """A levelling foot: threaded rod, star knob, plate."""
    a = np.linspace(0, 2 * np.pi, 64, endpoint=False); knob = Polygon([((d / 2 - 4 + 3.5 * np.cos(6 * t)) * np.cos(t), (d / 2 - 4 + 3.5 * np.cos(6 * t)) * np.sin(t)) for t in a])
    m = cs(disc(0, 0, 20, 4)).extrude(h * .55) + cs(knob).extrude(h * .32).translate((0, 0, h * .38)) + cs(disc(0, 0, 30)).extrude(h * .9) + cs(disc(0, 0, d - 4)).extrude(h * .12).translate((0, 0, h * .88))
    return m.rotate((90, 0, 0)).translate((x, top + 1, z))

def griffyn():
    W, H, Z = 317.5, 190, 461; zf = -Z + 56; ax = -38
    m = frame(W, H, zf, Z) + pillow(W - 24, H - 9, zf, 50, 0, ax, 112)
    m = panels(m, F, -293, -178, 293, 178, 22, 22); m = mount(m, 0, ax, -Z, 112, 82, [(60, 120), (150, 210), (240, 300), (330, 385)])
    m = sink(m, F, rect(241, 1, 46, 40, 1), 1.2)
    # keypad side
    m = panels(m, L, zf + 22, -175, Z - 22, 175, 26, 30)
    m = sink(m, L, rect(-181, 2, 264, 292, 2).difference(rect(-181, 2, 260, 288, 2)), 1.2); m = sink(m, L, rect(-184, 0, 152, 224, 2).difference(rect(-184, 0, 147, 219, 2)), 1.5); m = touch(m, L, -184, 55, 1.05, True)
    m = sink(m, L, disc(-290, 0, 32, 12).difference(disc(-290, 0, 27, 12)), 2); m = sink(m, L, disc(-290, 0, 15, 8), 4)
    m = io_panel(m, L, 153, 72); m = sink(m, L, rect(380, 67, 66, 108, 2).difference(rect(380, 67, 62, 104, 2)), 1.5); m = mains(m, L, 380, 42, 44)
    # filter side and back: slats, deeper where the air goes through
    m = panels(m, R, -Z + 22, -175, -zf - 22, 175, 26, 30); a = MultiPolygon
    m = slats(m, R, -Z + 60, -150, -zf - 60, 150, 11.3, 3.4, 3.5)
    for x0, y0, x1, y1, c in ((-330, 4, -212, 118, 4), (-140, 4, -22, 118, 4), (22, -105, 230, 128, 9)): m = vent(m, R, x0, y0, x1, y1, 11.3, 3.4, c, 5, 12)
    m = panels(m, B, -290, -175, 290, 175, 26, 28)
    m = slats(m, B, -262, -148, 262, 122, 11.3, 3.4, 3.5); m = vent(m, B, -262, -124, 262, 122, 11.3, 3.4, 12, 3, 9)
    m = sink(m, B, rects((-172, 150, 34, 20, 1), (-112, 149, 42, 9, 1), (-76, 149, 20, 9, 1)), 1.5)
    for v in (T, D): m = sink(m, v, rect(0, 28, 590, 800, 8).difference(rect(0, 28, 586, 796, 7)) if v is T else rect(0, -28, 590, 800, 8).difference(rect(0, -28, 586, 796, 7)), 1.2)
    for x in (-279, 279):
        for z in (-367, 419): m += spindle(x, z, -H, 66) + cs(disc(0, 0, 30, 8)).extrude(5).rotate((-90, 0, 0)).translate((x, H - 1, z))
    return m.as_original()

def eclipse():
    W, H, Z = 355.5, 313.5, 698.5; zf = -Z + 26; cx, cy = -57, 77
    m = frame(W, H, zf, Z, 20) + pillow(W - 26, H - 14, zf, 24, cx, cy, 165)
    m = panels(m, F, -329, -298, 329, 298, 28, 28); m = mount(m, cx, cy, -Z, 140, 100, [(20, 75), (100, 170), (200, 255), (280, 345)])
    m = m - lathe([(0, 163), (14, 143), (30, 120)], 64).translate((cx, cy, -Z - .5))  # the dish round the opening
    X = lambda f: zf + (Z - zf) * f
    for v, s in ((L, 1), (R, -1)):
        a, b = sorted((s * X(.018), s * X(.452))); c, d = sorted((s * X(.468), s * X(.982)))
        m = panels(m, v, a, -296, b, 296, 26, 26); m = panels(m, v, c, -296, d, 296, 26, 26)
    m = sink(m, L, rect(X(.655), 232, 330, 128, 1).difference(rect(X(.655), 232, 326, 124, 1)), 1.2); m = io_panel(m, L, X(.655), 118, 300, 112, 22)
    m = sink(m, L, rect(X(.872), 118, 166, 260, 2).difference(rect(X(.872), 118, 160, 254, 2)), 2); m = touch(m, L, X(.872), 186, 1.12, True)
    turned = lambda m, v, x0, y0, x1, y1, n, bar, depth: sink(m, v, MultiPolygon([box(x0 + (x1 - x0 + bar) / n * i, y0, x0 + (x1 - x0 + bar) / n * (i + 1) - bar, y1) for i in range(n)]), depth)
    m = turned(m, R, -X(.865), 32, -X(.6), 252, 26, 4, 8)
    # back
    m = panels(m, B, -329, -298, 329, 298, 28, 28)
    m = vent(m, B, -285, 40, 25, 212, 12, 3.6, 15, 3.6, 8); m = sink(m, B, rect(-176, 263, 158, 34, 2), 2); m = sink(m, B, rects((-222, 263, 36, 20, 1), (-160, 263, 78, 9, 1)), 4)
    m = sink(m, B, rect(-232, -90, 138, 140, 2), 5); m = sink(m, B, disc(-258, -55, 44, 14), 12); m = sink(m, B, rects((-190, -55, 20, 16, 2), (-190, -118, 14, 28, 1)), 12); m = sink(m, B, disc(-256, -118, 26, 10), 12); m += B.solid(disc(-258, -55, 24, 10), Z - 16, Z - 6)
    m = sink(m, B, rect(238, -120, 106, 190, 3), 70)
    for x in (214, 262): m += B.solid(disc(x, -70, 26, 10), Z - 71, Z - 22) + B.solid(disc(x, -70, 34, 3), Z - 60, Z - 45)
    m = screws(m, B, [(20, -80)], 16)
    m = sink(m, T, rect(0, X(.46), 660, 3), 1.2)
    for v, s in ((T, 1), (D, -1)): m = sink(m, v, rect(0, s * 13, 664, 1290, 8).difference(rect(0, s * 13, 660, 1286, 7)), 1.2)
    for x in (-318, 318):
        for z in (X(.03), X(.97)): m += spindle(x, z, -H, 52, 50) + cs(disc(0, 0, 32, 8)).extrude(5).rotate((-90, 0, 0)).translate((x, H - 1, z))
    return m.as_original()

# --- lenses: (length ahead of the mounting flange, front diameter, rows of (distance behind the front, diameter) from there)
ILS1 = {
    '118-100110': (210, 132, [(26, 132), (40, 112), (120, 100), (186, 100)], 0), '118-100111': (236, 116, [(26, 116), (36, 96), (170, 94)], 3), '118-100112': (217, 120, [(48, 120), (56, 112), (120, 112)], 4),
    '118-100113': (202, 122, [(40, 122), (50, 116), (110, 116)], 4), '118-100114': (200, 125, [(38, 125), (42, 121), (118, 121)], 4), '118-100115': (189, 126, [(30, 126), (36, 123), (108, 123)], 4),
    '118-100116': (224, 120, [(86, 120), (90, 114), (140, 114)], 4), '118-100117': (256, 128, [(24, 128), (36, 100), (110, 92), (200, 96)], 2), '118-130105': (223, 140, [(30, 140), (42, 124), (90, 108), (160, 104)], 4),
    '163-165103': (240, 118, [(70, 118), (74, 108), (170, 108)], 4)}
ILS4 = {
    '144-107109': (232, 128, [(112, 128), (116, 124), (190, 124)], 2), '144-108100': (269, 126, [(150, 126), (153, 122), (222, 122)], 2), '144-109101': (288, 122, [(112, 122), (115, 134), (236, 134)], 2),
    '144-110103': (271, 124, [(40, 124), (54, 116), (160, 112), (170, 100), (236, 100)], 0), '144-111014': (264, 122, [(36, 122), (44, 116), (150, 112), (216, 108)], 0), '144-129103': (274, 114, [(96, 114), (100, 110), (150, 106), (165, 122), (222, 122)], 2),
    '144-130105': (252, 128, [(60, 128), (64, 124), (206, 124)], 2), '144-131106': (199, 128, [(44, 128), (47, 122), (72, 122), (76, 130), (120, 130)], 2)}

def gears(z, r, w=7, n=60):
    a = np.linspace(0, 2 * np.pi, n * 4, endpoint=False); q = Polygon([((r if i % 4 < 2 else r - 2) * np.cos(t), (r if i % 4 < 2 else r - 2) * np.sin(t)) for i, t in enumerate(a)])
    return cs(q).extrude(w).translate((0, 0, z))

def ils(pn):
    one = pn in ILS1; len_, d, rows, rings = (ILS1 if one else ILS4)[pn]
    fl = 96 if one else 108  # half width of the flange plate
    back = [(len_, 50), (len_ + 60, 50), (len_ + 62, 46), (len_ + 104, 44), (len_ + 106, 38), (len_ + 124, 36)] if one else [(len_, 56), (len_ + 86, 56), (len_ + 89, 51), (len_ + 128, 51), (len_ + 131, 42), (len_ + 146, 40)]
    neck = 47 if one else 52
    prof = [(0, d / 2 - 2), (2, d / 2)] + [(z, q / 2) for z, q in rows] + [(rows[-1][0] + 3, neck)] + back
    m = lathe(prof, 80)
    hood, g = 9, d / 2 - 9
    m = m - lathe([(-1, d / 2 - 3.5), (0, d / 2 - 3.5), (4, d / 2 - 6), (hood, g), (hood + 12, .1)], 72) + lathe([(hood - 1 + g * .17 * (1 - np.cos(t)), g * np.sin(t)) for t in np.linspace(.02, np.pi / 2, 10)] + [(hood + 14, g)], 72)
    z = len_ - 12
    for i in range(rings): m += gears(z - 12 - i * 12, (rows[-1][1] / 2 if rows[-1][1] / 2 > neck + 2 else neck) + 5)
    # the flange: a ring with ears, and the motor housing over the zoom and focus rings
    if one:
        plate = unary_union([disc(0, 0, 124, 20), Polygon([(-20, -40), (-62, -76), (-44, -88), (-8, -60)]), Polygon([(20, -40), (62, -76), (44, -88), (8, -60)])])
        m += cs(plate).extrude(7).translate((0, 0, len_ - 7)) + lathe([(len_ - 14, 56), (len_ - 9, 56)], 48)
        cover = Polygon([(-44, 52), (-44, 74), (-26, 92), (26, 92), (44, 74), (44, 52)])
        m += cs(cover).extrude(64).translate((0, 0, len_ - 66))
    else:
        m += lathe([(len_ - 10, 74), (len_, 74)], 64) - cs(sector(0, 0, 60, 69, 150, 175)).extrude(30).translate((0, 0, len_ - 20))
        m += cs(rect(0, -70, 30, 16, 3)).extrude(26).translate((0, 0, len_ - 34))
        r0 = neck - 2
        m += cs(sector(0, 0, r0, 94, 52, 128, 14)).extrude(54).translate((0, 0, len_ - 66)) + cs(sector(0, 0, 80, 97, 60, 120, 10)).extrude(16).translate((0, 0, len_ - 28))
    return m.as_original()

def ust(one):
    """The bent ultra short throw lenses: 118-131106 (0.37:1) and 144-136101 (0.38:1)."""
    from lenses import elbow, cap
    if one: R_, c, zc, reach, L_ = 66, 46, 74, 170, 215
    else: R_, c, zc, reach, L_ = 78, 58, 84, 205, 262
    n = 50 if one else 56
    barrel = [(zc + 20, c - 6), (L_ - 70, c - 6), (L_ - 68, n), (L_ - 12, n), (L_ - 10, 62 if one else 74), (L_, 62 if one else 74), (L_ + .2, n), (L_ + (60 if one else 86), n), (L_ + (62 if one else 89), n - 6), (L_ + (110 if one else 134), n - 8)]
    glass = cap(R_ - 9, [(R_ * .22, R_ - 5), (R_ * .16, R_ - 2), (R_ * .16 + 22, R_), (R_ * .16 + 30, R_ - 8), (reach - c - 8, R_ - 12), (reach - c - 7, c + 8), (reach - c + 4, c + 8), (reach - c + 6, c - 8)], R_ * .16)
    glass = [q for i, q in enumerate(glass) if i != 9]
    m = elbow(barrel, glass, c, zc, reach, c - 6)
    r0 = 50 if one else 58
    return (m + cs(sector(0, 0, r0, 92 if one else 96, 55, 125, 12)).extrude(56).translate((0, 0, L_ - 68))).as_original()
