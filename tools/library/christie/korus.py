"""Korus Series (4K1000-KS, 4K1400-KS), from line drawing 020-002157-01."""
from kit import *

def body(sheet):
    S = sheet(1, 4); U, Vb, Vt = 1567.9, 1700.4, 1893.9; vc = (Vb + Vt) / 2; zf, zb = 822.2, 406.3; uc = (zf + zb) / 2
    front, back = View('front', U, vc), View('back', 3522.4, vc); right, left = View('right', uc, vc), View('left', 2313.5 + (zf - zb) / 2, vc)
    top = View('top', U, 2292 + (zf - zb) / 2); bottom = View('bottom', U, 864.3 + (zf - zb) / 2)
    parts = ['H30-BOTTOM', 'H30-RIGHT', 'H30-LEFT', 'H30K-FRONT', 'H30K-REAR', 'H30K-TOP']
    side = S.outline((zb - .1, Vb - .1, zf + .1, Vt + .1), parts); face = S.outline((1300, Vb - .1, 1836, Vt + .1), parts)
    lid = S.outline((1300, 2292, 1836, 2708), ['H30K-TOP']); core = S.outline((1306.8, 864.2, 1829, 1280.3), ['H30K-FRONT', 'H30K-REAR', 'H30-BOTTOM'])
    core = core.union(box(U - 93, 1000, U + 93, 1278)).difference(box(U - 130, 1278, U + 130, 1300)).buffer(0)  # without the lens collar
    side = side.union(box(700, 1709, zf, 1886))
    m = top.solid(lid, 88.6, 97) + bottom.solid(core, -89, 97) + right.solid(box(427.1, 1722.8, 781.6, 1885.4), 200, 267.5) + left.solid(box(2354.2, 1722.8, 2708.7, 1885.4), 200, 267.5)
    m += front.solid(disc(U, 1794.4, 175, 24), 100, (zf - zb) / 2)
    m = m ^ right.solid(side) ^ front.solid(face)
    # under the front cover, left and right of its apron, the tub curves back
    t = np.linspace(0, np.pi / 2, 9); curve = Polygon([(zf + 5, 1690), (773, 1690), *[(773 + 38 * np.sin(a), 1722.4 - 22 * np.cos(a)) for a in t], (zf + 5, 1722.4)])
    m = m - (right.solid(curve) ^ front.solid(MultiPolygon([Polygon([(U + q * x, y) for x, y in ((280, 1690), (280, 1722.4), (98, 1722.4), (88, 1713), (76, 1707), (61, 1704), (61, 1690))]) for q in (1, -1)])))
    F = S.faces((1299, 1690, 1837, 1895), ['H30K-FR', 'H30K-TOP', 'H30-BOT', 'H30K-IR', 'H30-RUB'])
    inside = lambda p, r: p.buffer(-.2).within(disc(U, 1794.4, 2 * r))
    # the lens opening: a collar with four bayonet gaps round the hole
    collar = unary_union([p.buffer(.4) for p in F if inside(p, 90)]).buffer(-.3).simplify(.15)
    hole = Polygon(max(F, key=lambda p: p.area).exterior).simplify(.1)
    m = sink(m, front, hole.buffer(6).intersection(disc(U, 1794.4, 172, 24)), 5)
    m -= front.solid(hole, 110)
    # the sweep of the top cover over the lens, and the edge of the front cover
    for q in (1, -1): m = groove(m, front, [(U + q * (55 + 113 * v), 1862 + 23.6 * (1 - (1 - v) ** 2.6)) for v in np.linspace(0, 1, 14)] + [(U + q * 262, 1885.6)], .8, .8)
    m = sink(m, front, rect(1386.2, 1805.1, 34, 27.2, 5), 1)
    for v, x0 in ((right, 450), (left, 2370)):
        m = louvre(m, v, *grille(x0, 1737, x0 + 317.4, 1871.8, 16, 1.9, 10, 2.7), 5, 2)
        m = sink(m, v, unary_union([disc(x0 + a, b, 4.6, 5) for a in (14, 82, 142, 232, 295) for b in (1731.8, 1877)]), 1)
    B = S.faces((3254, 1690, 3791, 1895), ['H30K-RE', 'H30-POW', 'H30K-IO', 'A70', '11-AC', 'BNC', 'DISP', '11_19', '61-', 'MRJN', '11-'])
    io = max((p for p in B if p.bounds[1] > 1815 and p.bounds[0] < 3310 and p.bounds[2] > 3740), key=lambda p: p.area)
    keys = max((p for p in B if p.bounds[0] > 3500 and p.bounds[3] < 1800), key=lambda p: p.area)
    m = panel(m, back, io, 3, 60, 7); m = panel(m, back, keys, 3, 90)
    m = sink(m, back, unary_union([disc(x, y, 6.5, 6) for x in (3297.4, 3747.4) for y in (1731.6, 1871.6)] + [disc(3452, 1731.6, 6.5, 6), disc(3597.4, 1731.6, 6.5, 6), disc(3447.4, 1871.6, 6.5, 6), disc(3597.4, 1871.6, 6.5, 6)]), 1.5)
    m = sink(m, top, rect(1567.6, 2677.6, 34.4, 27.3, 5), 1)
    m = sink(m, bottom, MultiPolygon([rect(x, 1062, 3, 250, 1.4) for x0 in (1336.6, 1773) for x in np.arange(x0, x0 + 26, 6.2)]), 2.5)
    y = Vb - vc
    for fx, fz in ((154.5, 1223), (-154.5, 1223), (224.5, 911), (-224.5, 911)): m += foot(fx, -(fz - bottom.v0), y + .5)
    for x in (-85, 85):
        for z in (1161.3, 1021.3): m += cs(disc(0, 0, 18)).extrude(9).rotate((90, 0, 0)).translate((x, y + .5, -(z - bottom.v0)))
    return m

LENSES = {  # sheet, view on it, sheet x of the lens front, y of the axis, front hood depth, dome ahead of the rim, motor box width
    '140-165103': (11, (70, 585, 300, 740), 76, 660.2, dict(hood=14, glass=48)),
    '140-166104': (11, (384, 575, 640, 745), 385.9, 660.2, dict(dome=22)),
    '140-159106': (11, (384, 280, 645, 455), 386.4, 367.2, dict(hood=9, glass=70)),
    '140-144100': (12, (120, 610, 385, 785), 122, 697.4, dict(hood=5, glass=62)),
    '140-116109': (12, (464, 635, 735, 752), 465.2, 697.4, dict(hood=22, glass=36)),
    '140-110103': (12, (120, 338, 347, 450), 122, 397.1, dict(hood=14, glass=36)),
    '140-111104': (12, (464, 338, 725, 456), 465.3, 397.1, dict(hood=16, glass=43)),
}
def lens(sheet, pn):
    n, r, f, a, o = LENSES[pn]; S = sheet(n, 1)
    return lens_from_side(S.outline(r, close=.8), f, a, **o)

def ust(sheet):
    """140-164102: the folded lens. The beam leaves 222.6 mm above the mount axis, straight on."""
    S = sheet(11, 1); X0, A, T, C = 719.3, 0, 0, 816.4
    o = S.outline((718, 370, 1060, 722), close=.8); low, high = 436.6 - .0, 659.2
    low = (485 + 385.8) / 2
    v = View('left', X0, low)  # sheet x -> +z
    clip = lambda x0, y0, x1, y1: o.intersection(box(x0, y0, x1, y1))
    def turned(x0, x1, y):  # horizontal barrel between two sheet x
        p = clip(x0, y - 100, x1, y + 100); xs = np.arange(x0 + .05, x1, .5); r = []
        for x in xs:
            c = p.intersection(LineString([(x, y - 99), (x, y + 99)])); r.append(0 if c.is_empty else min(y - c.bounds[1], c.bounds[3] - y))
        return lathe(list(LineString([(x - X0, q) for x, q in zip(xs, r)]).simplify(.3).coords), 64).translate((0, y - low, 0))
    m = turned(719.6, 762, high) + turned(872, 1058, low)
    # the upright barrel, turned round its own axis
    ys = [(600, 43), (570, 43), (536, 54.5), (500, 54.5)]
    m += lathe([(600 - y, r) for y, r in ys], 64).rotate((90, 0, 0)).translate((0, 600 - low, C - X0))
    # the two elbows: the drawn outline, as deep as the barrels are wide, with the edges rounded off
    for x0, y0, x1, y1, w in ((758, 601, 868, 720, 58), (758, 374, 880, 505, 58)):
        p = clip(x0, y0, x1, y1).simplify(.4)
        for inset, half in ((0, w - 9), (3, w - 4), (8, w)): m += v.solid(p.buffer(-inset), -half, half)
    return m, (0, high - low, 0)
