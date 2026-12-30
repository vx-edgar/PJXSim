"""HS Series (DWU15/19/23-HS, 4K13/22-HS), from line drawings 020-001922-01 and 020-002065-01 (mm = 3.5 x the sheet)."""
from kit import *
from kit import View as V

def body(sheet):
    S = sheet(1, 3.5); U, Vb, Vt, A = 2079.3, 1712.6, 1915.6, 1810.2; vc = (Vb + Vt) / 2; Y = lambda y: y - vc
    front = V('front', U, vc); right = V('right', 1109 - 338.5, vc); left = V('left', 3020.8 + 338.5, vc); top = V('top', U, 2151.8 + 338.5); bottom = V('bottom', U, 974.6)
    back = V('', 1274, 2049.6 - vc, axes=((-1, 0, 0), (0, -1, 0), (0, 0, 1)))  # drawn upside down
    plan = S.outline((1780, 2095, 2378.5, 2829.4)).intersection(box(U - 298, 2151.8, U + 298, 2829.1)).simplify(.12)
    lid = plan.buffer(-1.8, join_style=1, quad_segs=3)
    m = top.solid(plan, Y(1729.6), Y(1909)) + top.solid(lid, Y(1905), Y(1916))
    arc = lambda c, h: Polygon([(c - h, 1600), (c + h, 1600), *[(c + h * q, 1911.3 + 4.3 * (1 - q * q)) for q in np.linspace(1, -1, 25)]])
    m = m ^ front.solid(arc(U, 299)) ^ right.solid(arc(770.5, 339))
    # the raised underside, with room for the feet
    tub = box(1834, 682, 2324, 1246).buffer(-14).buffer(14, quad_segs=3).union(Polygon([(1980, 1240), (2028, 1262), (2130, 1262), (2180, 1240)]))
    tub = tub.difference(unary_union([disc(1945, 1253, 64), disc(2213, 1253, 64), disc(1826, 681, 76), disc(2342, 713, 66)])).union(box(1814, 779, 1850, 1018)).buffer(-2).buffer(2, quad_segs=2).simplify(.2)
    m += top_down(bottom, tub, Y(1729.8), Y(Vb), .96)
    # the lens ring
    m += front.solid(disc(U, A, 184, 24), 320, 338.5)
    hole = bayonet(U, A, 66, 84, ((24, 40), (140, 156), (-91, -65)))
    m = sink(m, front, disc(U, A, 171, 24).difference(disc(U, A, 169.6, 24)), .8)
    m = sink(m, front, hole.buffer(2.5), 3); m = sink(m, front, hole, 16); m -= front.solid(disc(U, A, 132, 24), 250)
    comb = sector(U, A, 68, 89, 162, 198)
    m = sink(m, front, comb, 1.2); m = sink(m, front, unary_union([sector(U, A, r, r + 1.2, 164, 196) for r in np.arange(70, 87, 2.6)]), 1.5)
    for l in mirror_line(U, [(298, 1896.6), (66, 1896.8), (49.5, 1875.5)]): m = groove(m, front, l, .9, 1)
    for q in (1, -1): m = sink(m, front, Polygon([(U + q * x, y) for x, y in ((92, 1894.5), (68, 1894.5), (60, 1884), (73, 1871), (92, 1871))]), .8)
    m = sink(m, front, rect(U, 1909, 3.4, 7, .5), 2); m = sink(m, top, rect(U, 2810.5, 35, 36, 1), .8)
    for v, x0, x1 in ((right, 435, 1109), (left, 3020.8, 3696), (back, 976, 1572)): m = groove(m, v, [(x0, 1896.6 if v is not back else 153), (x1, 1896.6 if v is not back else 153)], .9, 1)
    # intake, exhaust and side grilles
    m = louvre(m, right, *grille(461, 1741, 1057, 1895, 22, 1.9, 26, 2.6), 5, 2.2)
    m = louvre(m, left, *grille(3072, 1741, 3238, 1895, 22, 1.9, 7, 2.6), 5, 2.2)
    m = louvre(m, back, *grille(1167, 154.5, 1542, 310, 22, 1.9, 17, 2.6), 5, 2.2)
    m = sink(m, back, unary_union([disc(x, 158.7, 9, 6) for x in (1177, 1376, 1531)]), 1)
    # connectors
    m = sink(m, back, rect(1103, 232, 122.5, 157.5, 2), 7)
    m = sink(m, back, unary_union([rect(*r) for r in ((1058.5, 271, 12, 14, 1), (1088, 249, 17, 9, 1.5), (1128, 249, 17, 9, 1.5), (1088, 222, 19, 11, 3), (1062.5, 167, 20, 9, 1), (1086.5, 171, 18, 16, 1), (1111.5, 190, 15, 8, 1))] + [disc(x, y, d, 6) for x, y, d in ((1078, 272, 9), (1098, 272, 9), (1136.5, 199, 23))]), 7)
    for x, y in ((1118, 272), (1138, 272), (1113, 170.5), (1138, 170.5)): m += back.solid(disc(x, y, 13, 7).difference(disc(x, y, 9.5, 7)), 325, 335.5) + back.solid(disc(x, y, 2.5, 4), 325, 335)
    m = groove(m, back, [(1042, 205), (1100, 205), (1110, 208), (1124, 221), (1136, 225.5), (1164, 225.5)], 1.2, 1)
    # keypad and mains panel
    m = keypad(m, left, 3527, 1864.6); m = groove(m, left, [(3446, 1838), (3448, 1835.5), (3584, 1835.5), (3586, 1838)], .9, .9)
    m = sink(m, left, rect(3492.5, 1770, 185, 46, 3), 1.6); m = sink(m, left, rect(3438, 1770, 74, 42, 1).difference(rect(3438, 1770, 72, 40, 1)), 1); m = sink(m, left, rect(3403, 1770, 4, 25, 1), 3)
    m = sink(m, left, disc(3494, 1768, 24).difference(disc(3494, 1768, 19)), 1.5); m = sink(m, left, rect(3494, 1768, 9, 2), 1.5)
    m = iec(m, left, 3529, 1768.5); m = sink(m, left, rect(3569, 1768.5, 16, 22, 1.5), 2); m = sink(m, left, rect(3569, 1762.5, 11, 8, .5), 2)
    m = sink(m, left, rect(3616, 1750, 7, 3, 1.4), 5)
    m = sink(m, bottom, MultiPolygon([box(x, 758, x + 2.4, 1208) for x in (2330, 2337, 2344, 2351, 2358, 1798, 1805)]), 2)
    for x, z in ((1945, 1253), (2213, 1253), (1826, 681), (2342, 713)): m += foot(-(x - U), -(z - 974.6), Y(1730), 42, 28.2)
    return m

LENSES = {}
