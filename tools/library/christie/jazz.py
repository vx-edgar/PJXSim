"""Jazz Series (DWU1800/2400-JS, 4K1600/2100-JS), from line drawing 020-002119-01 (mm)."""
from kit import *

def body():
    from scipy.interpolate import PchipInterpolator
    U, Vb, Vt, A, H = 2537.7, 1900.4, 2099, 1998, 299.8; vc = (Vb + Vt) / 2; Y = lambda y: y - vc
    front = View('front', U, vc); right = View('right', 1187.7, vc); left = View('left', 3752.7, vc); top = View('top', U, 2690.8); bottom = View('bottom', U, 1083.3)
    back = View('', U, 2332 - vc, axes=((-1, 0, 0), (0, -1, 0), (0, 0, 1)))
    fx = np.r_[np.linspace(0, 88, 9), np.linspace(94, 260, 26)]
    curve = lambda xs, v: [(x, z - 2690.8) for x, z in zip(fx, PchipInterpolator(xs, v)(fx))]
    low = front_plan(curve((0, 88, 110, 135, 175, 220, 242, 260), (2391, 2391, 2395, 2399.5, 2405, 2410, 2412.5, 2414)), H, 260)
    lid = front_plan(curve((0, 25, 60, 95, 140, 190, 242, 260), (2394.5, 2395, 2398, 2401.5, 2406, 2411, 2414.5, 2415.5)), H, 260)
    m = slab(low, Y(1906.5), Y(2070)) + loft(low, lid, Y(2069.9), Y(2086)) + slab(lid, Y(2085.9), Y(Vt))
    r = lambda d, w=0: box(-260 + d, -H - 50, 260 - d, H - d).union(box(-260 + d, -H - 50, 260 - d, 0)).buffer(-20).buffer(20, quad_segs=6)
    m = m ^ slab(r(0), Y(1911), Y(2086)) + (m ^ loft(r(0), r(3), Y(2085.9), Y(Vt))) + (m ^ loft(r(9), r(0), Y(1906.5), Y(1911.1)))
    for q in (1, -1): m -= slab(Polygon([(q * 262, -258), *[(q * (240 + 20 * np.cos(t)), -258.5 - 20 * np.sin(t)) for t in np.radians(np.linspace(0, 88, 9))], (q * 240, -H - 5), (q * 262, -H - 5)]), -200, 200)
    m = groove(m, right, [(885, 2086.4), (1490, 2086.4)], 1, 1); m = groove(m, left, [(3450, 2086.4), (4060, 2086.4)], 1, 1); m = groove(m, back, [(2270, 2332 - 2086.4), (2810, 2332 - 2086.4)], 1, 1)
    # underside: the shield-shaped plate and the bar between the front feet
    P = Polygon([(2328, 1296), (2390, 1296), (2432, 1256), (2643, 1256), (2685, 1296), (2747, 1296), (2689, 850), (2386, 850)]).buffer(-16).buffer(16, quad_segs=4)
    m += top_down(bottom, P, Y(1906.6), Y(Vb), .965) + top_down(bottom, rect(2537.5, 1329, 184, 34.6, 17), Y(1906.6), Y(Vb), .93)
    # the lens ring and opening
    m += front.solid(disc(U, A, 198, 28), H - 20, H)
    m = sink(m, front, disc(U, A, 198, 28).difference(disc(U, A, 196.4, 28)), .8)
    hole = unary_union([disc(U, A, 146, 24), *[Polygon([(U, A), (U + a * 71, A + b * 48), (U + a * 81, A + b * 46.5), (U + a * 78, A + b * 56), (U + a * 59, A + b * 72.5), (U + a * 45, A + b * 57)]) for a in (1, -1) for b in (1, -1)]]).buffer(-1.5).buffer(1.5, quad_segs=3)
    m = sink(m, front, hole.buffer(2), 3); m = sink(m, front, hole, 18); m -= front.solid(disc(U, A, 146, 24), 180)
    for l in mirror_line(U, [(258, 2086.4), (67, 2086.4), (55, 2071)]): m = groove(m, front, l, 1, 1)
    for q in (1, -1):
        m = sink(m, front, Polygon([(U + q * x, y) for x, y in ((107.5, 2075.5), (76, 2075.5), (77, 2071), (92, 2052.7), (107.5, 2052.7))]).buffer(-1).buffer(1), .8)
        x0 = 2304.8 if q > 0 else 2647
        m = louvre(m, front, *grille(x0, 1925, x0 + 123.3, 2076, 18, 1.9, 5, 3), 5, 2.2)
    m = sink(m, front, unary_union([disc(U + x, y, 9, 6) for x in (-220.5, -90, 90, 220.5) for y in (1917,)]), 1.2); m = sink(m, front, rect(U, 2096, 3.4, 7, .5), 2)
    # connector side
    for g in ((913, 2010, 960, 2076, 8, 1.9, 2, 3), (913, 1924.5, 1206, 2008, 10, 1.9, 12, 3), (1369, 1924.5, 1440.6, 2076, 18, 1.9, 3, 3)): m = louvre(m, right, *grille(*g), 5, 2.2)
    m = sink(m, right, rect(1084.7, 2046.7, 246.5, 73, 2), 2); m = sink(m, right, rect(1085, 2048.8, 238, 61, 2), 3)
    m = sink(m, right, rects((1009, 2042, 18, 7, 1), (1025, 2060, 15, 13, 1), (1114, 2060, 15, 13, 1), (1142, 2062.7, 15, 7, 1), (1176.5, 2060.5, 18, 10, 3), (1099.3, 2042, 15, 6, 1), (1129.3, 2042, 15, 6, 1), (1159.3, 2042, 15, 6, 1)).union(disc(1004.5, 2059.5, 8, 6)), 7)
    for x, y, d in ((1054, 2063, 12), (1084, 2063, 12), (1039, 2039, 14), (1069, 2039, 14), (1188.5, 2039, 11)):
        ring = disc(x, y, d, 7).difference(disc(x, y, d - 3.4, 7)).union(disc(x, y, 2.5, 4)); m = sink(m, right, disc(x, y, d + 7, 8).difference(ring), 1.2); m = sink(m, right, disc(x, y, d - 3.4, 7).difference(disc(x, y, 2.5, 4)), 6)
    m = sink(m, right, rect(1291.2, 2047.5, 142, 61.5, 2), 1); m = keypad(m, right, 1303.2, 2047)
    m = sink(m, right, rect(1281.3, 1951, 112, 52, 2), .6)
    m = sink(m, right, unary_union([disc(x, 1917, 9, 6) for x in (936.6, 1096.6, 1256.6, 1411.5)]), 1.2)
    # mains side
    for g in ((3500, 1984, 4014, 2076, 11, 1.9, 21, 3), (3745.5, 1924.5, 4014, 1982.6, 7, 1.9, 11, 3)): m = louvre(m, left, *grille(*g), 5, 2.2)
    m = sink(m, left, rect(3683, 1952.7, 120, 58, 1), 3); m = sink(m, left, rect(3655.2, 1942, 28, 35, 3).difference(rect(3655.2, 1942, 24, 31, 2)), 2); m = sink(m, left, rect(3655.2, 1935, 19, 13, .5), 2)
    m = sink(m, left, rect(3700.2, 1942, 38, 30, 3).difference(rect(3700.2, 1942, 31, 23, 3)), 1); m = sink(m, left, rect(3700.2, 1942, 31, 23, 3).difference(rects((3693.7, 1938, 5, 2), (3707, 1938, 5, 2), (3700.2, 1946, 5, 2))), 9)
    m = sink(m, left, unary_union([disc(x, 1916.6, 9, 6) for x in (3523, 3683, 3843, 4003)]), 1.2)
    # back
    m = louvre(m, back, *grille(2378.6, 256, 2770.4, 407.4, 18, 1.9, 16, 3), 5, 2.2)
    m = sink(m, back, unary_union([disc(x, y, 9, 6) for x, y in ((2322.5, 415.6), (2467.5, 415.6), (2607.5, 415.6), (2752.5, 415.6), (2310, 251), (2470, 251), (2605, 251), (2764.5, 251))]), 1.2)
    m = sink(m, back, rect(2338.3, 401.7, 7, 3, 1.4), 5); m = sink(m, top, rect(2537.5, 2973, 35, 35, .5), .8)
    m = sink(m, bottom, MultiPolygon([box(x - .9, a, x + .9, b) for x, a, b in ((2301.5, 1066, 1196), (2322.7, 1066, 1196), (2743.8, 1066, 1196), (2765.3, 1066, 1196), (2303.7, 916, 1046), (2331, 916, 1046), (2351.7, 916, 1046), (2720.5, 916, 1046), (2742, 916, 1046), (2763.3, 916, 1046))]), 2)
    m = sink(m, bottom, unary_union([disc(x, y, 6, 5) for a, b in ((2362.5, 1264), (2712.5, 1264), (2422.5, 909), (2652.5, 909)) for x, y in ((a - 14, b - 14), (a + 14, b - 14), (a - 14, b + 14), (a + 14, b + 14), (a, b))]), 3)
    for x, z in ((2422.5, 1313), (2652.5, 1313), (2308.5, 814.7), (2766.5, 814.7)): m += foot(U - x, -(z - 1083.3), Y(1907), 41, 26)
    return m
