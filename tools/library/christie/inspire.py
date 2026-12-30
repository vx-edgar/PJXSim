"""Inspire Series (DWU760/860/960-iS, DWU960ST-iS, 4K860-iS), from line drawings 020-001924-01, -001925-01 and
-002118-01. Numbers are read at 3.5 x the sheet; the sheet is 1:4, so the finished model is scaled by 4 / 3.5."""
from kit import *
K = 4 / 3.5

def hump(w, l, h, zf, y):
    """The soft bulge over the lens: an ellipse w wide to each side, l long, h high at its middle (0, zf)."""
    from manifold3d import Mesh
    n, r = 64, 14; a = np.linspace(0, 2 * np.pi, n, endpoint=False); v = [(0, y + h, zf)]; t = []
    for i in range(1, r + 1):
        s = i / r; v += [(w * s * np.cos(q), y + h * (1 - s * s) ** 1.5, zf + l * s * np.sin(q)) for q in a]
    v += [(w * np.cos(q), y - 6, zf + l * np.sin(q)) for q in a] + [(0, y - 6, zf)]; c = len(v) - 1
    for j in range(n):
        k = (j + 1) % n; t.append((0, 1 + k, 1 + j))
        for i in range(r): p, q = 1 + i * n, 1 + (i + 1) * n; t += [(p + j, p + k, q + j), (p + k, q + k, q + j)]
        t.append((1 + r * n + j, 1 + r * n + k, c))
    return Manifold(Mesh(np.array(v, np.float32), np.array(t, np.uint32)))

def body():
    from scipy.interpolate import PchipInterpolator
    U, Vb, Vt, A, H = 1546.7, 1514.3, 1650, 1570, 177.5; vc = (Vb + Vt) / 2; Y = lambda y: y - vc; hw = 209.7
    front = View('front', U, vc); back = View('back', 3181.3, vc); left = View('left', 2348.7 + H, vc)
    right = View('', 2348.7 + H, vc, axes=((0, 0, 1), (0, 1, 0), (1, 0, 0)))  # mirrored: both sides are alike
    top = View('top', U, 2264.2); bottom = View('bottom', U, 937.8)
    fx = np.r_[np.linspace(0, 76.5, 9), np.linspace(80, hw, 30)]
    curve = lambda xs, v: [(x, z - 2264.2) for x, z in zip(fx, PchipInterpolator(xs, v)(fx))]
    low = front_plan(curve((0, 76.5, 95, 109, 122, 147, 167, 187, hw), (2086.7, 2086.7, 2094.5, 2100.5, 2105.6, 2112.3, 2115.3, 2117.7, 2120)), H, hw)
    lid = front_plan(curve((0, 50, 69, 86, 100, 118, 140, 165, 187, hw), (2099.5, 2101, 2103, 2105.5, 2108, 2111, 2114.5, 2117.5, 2119.5, 2121.5)), H, hw)
    m = slab(low, Y(1524), Y(1640)) + loft(low, lid, Y(1639.9), Y(1662))
    r = lambda d: box(-hw + d, -H - 50, hw - d, H - d).buffer(-16).buffer(16, quad_segs=6)
    cap = slab(box(-300, -300, 300, 300), Y(1500), Y(Vt)) + hump(118, 141, 11.4, 2100 - 2264.2, Y(Vt - .05))
    m = (m ^ slab(r(0), Y(1524), Y(1637.4))) + (m ^ loft(r(0), r(2.6), Y(1637.3), Y(1662)) ^ cap)
    for q in (1, -1): m -= slab(Polygon([(q * 212, 2140 - 2264.2), *[(q * (187 + 22.7 * np.cos(t)), 2140.5 - 2264.2 - 22.7 * np.sin(t)) for t in np.radians(np.linspace(0, 88, 9))], (q * 187, -H - 5), (q * 212, -H - 5)]), -200, 200)
    # grilles standing 2.7 proud of both sides
    z = lambda x: x - 2348.7 - H
    for v, q in ((left, -1), (right, 1)):
        win = box(2399, 1530, 2686, 1632.5).buffer(-12).buffer(12, quad_segs=4).union(box(2399, 1530, 2500, 1632.5))
        m += v.solid(win, hw - 3, hw + 2.7); m = louvre(m, v, *grille(2399, 1530, 2686, 1632.5, 14, 2, 13, 2.2), 7, 3)
        m = groove(m, v, [(2340, 1637.4), (2710, 1637.4)], .9, .9)
    # underside: a skirt all round, the plate and its pads
    m += top_down(bottom, rect(1546.7, 924, 405, 312, 14), Y(1524.1), Y(Vb), .96) + top_down(bottom, rect(1547, 943, 212, 226, 4), Y(1514.4), Y(1500.3), .77)
    for v in (left, right): m = sink(m, v, MultiPolygon([box(2412.5 + 6.6 * i, 1517, 2417 + 6.6 * i, 1522) for i in range(39)]), 3)
    for x, y in ((1472.5, 964.5), (1621, 964.5), (1546.7, 946.7), (1498.5, 875), (1595, 875), (1472.5, 842), (1621, 842)): m += bottom.solid(disc(x, y, 12), -Y(1501), -Y(1496)) - bottom.solid(disc(x, y, 5, 6), -Y(1497.5), -Y(1490))
    slots = [box(1506.5 + 13.7 * i, 849.5 + 4.27 * j, 1518.5 + 13.7 * i, 852 + 4.27 * j) for i in range(6) for j in range(-2 if 0 < i < 5 else 0, 15 if 0 < i < 5 else 17) if j < 17]
    slots += [box(1569.5 + 13.7 * i, 1006 + 4.27 * j, 1581.5 + 13.7 * i, 1008.5 + 4.27 * j) for i in range(4) for j in range(8)] + [box(1586 + 13.7 * i, 784 + 4.27 * j, 1598 + 13.7 * i, 786.5 + 4.27 * j) for i in range(4) for j in range(10)] + [box(1710.5 + 13.7 * i, 882.5 + 4.27 * j, 1722.5 + 13.7 * i, 885 + 4.27 * j) for i in range(2) for j in range(34)]
    m = sink(m, bottom, MultiPolygon(slots), 2.5); m = sink(m, bottom, MultiPolygon([box(x - .7, 828, x + .7, 1031) for x in (1359.5, 1366, 1372)]), 1.5)
    for x, zz in ((1372, 1056), (1722, 1056), (1372, 792.5), (1722, 792.5)): m += foot(U - x, 937.8 - zz, Y(Vb + .2), 37.5, 21)
    # the ring round the built-in lens, running back under the case
    ring = lathe([(0, 76.3), (1.5, 77.6), (3, 78.4), (45, 71), (60, 60)], 96)
    m += ring.translate((0, Y(A), -H))
    m = sink(m, front, disc(U, A, 143.6, 24).difference(disc(U, A, 142.4, 24)), .6); m -= front.solid(disc(U, A, 118.5, 24), H - 45, H + 9)
    for l in mirror_line(U, [(210, 1637.4), (68, 1637.4), (60, 1636.6), (53, 1634), (46.5, 1630.5)]): m = groove(m, front, l, .9, .9)
    m = groove(m, back, [(2960, 1637.4), (3400, 1637.4)], .9, .9)
    m = sink(m, front, rect(1413, 1582, 30, 24.6, 4).difference(rect(1413, 1582, 28.6, 23.2, 3.5)), 1); m = sink(m, front, rect(U, 1658, 3.6, 8, .5), 1.5); m = sink(m, top, rects((U, 2126, 3.6, 7, .5), (U, 2107, 3.6, 26, .5)), 1)
    m = sink(m, top, rect(1546.7, 2410.7, 35, 13, 2), .8)
    # back: connectors, keypad, grilles, mains
    io = box(3001.5, 1608, 3315, 1636).union(box(3254, 1595.5, 3315, 1620)); m = sink(m, back, io, 2)
    m = sink(m, back, rects((3014, 1627.7, 8, 7, .5), (3076.3, 1625, 14, 11, 1), (3098, 1625, 14, 11, 1), (3121.5, 1627.4, 13, 5, 1), (3146, 1627.4, 13, 5, 1), (3170.8, 1627.4, 13, 5, 1), (3202.5, 1625, 15, 9, 2.5), (3260.3, 1624, 5, 13, .5), (3295, 1605.8, 15, 7, 2.5)).union(unary_union([disc(x, 1624.8, 6, 6) for x in (3042.8, 3287, 3301.8)])), 6)
    for x in (3228.5, 3246): m = sink(m, back, disc(x, 1625, 14, 8).difference(disc(x, 1625, 11, 8)), 1.2); m = sink(m, back, disc(x, 1625, 7.5, 7).difference(disc(x, 1625, 2, 4)), 6)
    m = sink(m, back, rect(3284.5, 1566.5, 61, 45, 1.5), 1.2); keys = rects(*[(x, y, 10, 10, 3) for x, y in ((3266, 1578), (3266, 1566.5), (3266, 1554.6), (3279.7, 1566.5), (3291.5, 1566.5), (3303, 1566.5), (3291.5, 1578), (3291.5, 1554.6))]); m = sink(m, back, keys.buffer(.8).difference(keys), 1.5)
    m = sink(m, back, rects(*[(3340, 1574.2 + 4.8 * i, 32, 3.2, 1.5) for i in range(12)]), 4); m = sink(m, back, rects(*[(3027.8 + 22 * i, 1549.4 + 5.83 * j, 19.6, 3, .4) for i in range(3) for j in range(7)]), 4)
    m = sink(m, back, rect(3340, 1546.4, 31.5, 28, 3), 2); m = sink(m, back, rect(3333.5, 1546.4, 8, 18, .5), 1.5); m = sink(m, back, Polygon([(3340, 1536), (3340, 1557), (3350, 1557), (3353.8, 1553), (3353.8, 1540), (3350, 1536)]).difference(rects((3345.5, 1552.5, 3.6, 1.4), (3348.5, 1546.3, 3.6, 1.4), (3345.5, 1540.3, 3.6, 1.4))), 8)
    m = sink(m, back, rect(3032.5, 1537.6, 6.5, 3, 1.4), 5); m = sink(m, back, unary_union([disc(x, y, 6.5, 6) for x, y in ((2991, 1631.7), (3371, 1631.7), (2991, 1531), (3117.5, 1531), (3268.5, 1531))]), 1.2)
    return m.scale((K, K, K)).as_original()

def lens_std():
    """The built-in 1.25 - 2.0 lens; front at 0."""
    rings = [(q, r) for i in range(9) for q, r in ((3 + i * 1.5, 47.5 - i), (4.5 + i * 1.5, 47.5 - i))]
    m = lathe([(0, 56.5), (23, 58), (60, 58)], 96) - lathe([(-1, 55.5), (1, 55), (3, 49), *rings, (17, 38.5), (30, 38)], 72)
    m += lathe([(18, .1), *[(18 + 8 * (1 - np.cos(t)), 38.2 * np.sin(t)) for t in np.linspace(.1, np.pi / 2, 9)], (59, 38.2)], 72)
    return m.scale((K, K, K))

def lens_st():
    """The built-in 0.65 - 0.75 lens of the DWU960ST-iS; its glass stands ahead of the barrel."""
    dome = lambda r: 96 - np.sqrt(96 ** 2 - r * r)
    m = lathe([(4.8, 63.7), (60, 63.7)], 96) - lathe([(4, 61), (5.8, 58.2), *[(q, r) for i in range(7) for q, r in ((5.8 + i, 58 - i * 1.8), (6.8 + i, 58 - i * 1.8))], (30, 46)], 72)
    m += lathe([(dome(r), max(r, .1)) for r in np.linspace(0, 46.5, 12)] + [(59, 46.5)], 72)
    t = np.radians(np.linspace(-1, 1, 7) * 9 + 214)
    tab = cs(Polygon([(-r * np.cos(a), r * np.sin(a)) for a in t for r in (62,)] + [(-r * np.cos(a), r * np.sin(a)) for a in t[::-1] for r in (76.5,)])).extrude(13).translate((0, 0, .5))
    return (m + tab).scale((K, K, K))
