"""GS Series (DWU880/1100/1400-GS), from line drawing 020-001921-01 (mm)."""
from kit import *

def body():
    U, Vb, Vt, A = 2102, 1472.7, 1650.6, 1545.6; vc = (Vb + Vt) / 2; Y = lambda y: y - vc; H = 277.5
    front = View('front', U, vc); back = View('back', 610.5, vc); right = View('right', 1621.7 - H, vc)
    left = View('right', 1621.7 - H, vc, axes=((0, 0, -1), (0, 1, 0), (-1, 0, 0)))  # the same drawing, mirrored to the other side
    top = View('', 1621.7 - H, 2070.5, axes=((0, 0, -1), (-1, 0, 0), (0, 1, 0))); bottom = View('', 1621.7 - H, 955, axes=((0, 0, -1), (1, 0, 0), (0, -1, 0)))
    xs = [0, 25, 50, 80, 105, 130, 155, 180, 205, 221, 240]; z = lambda v: 1621.7 - H - v
    from scipy.interpolate import PchipInterpolator
    fx = np.r_[np.linspace(0, 80, 9), np.linspace(85, 240, 32)]; curve = lambda v: [(x, z(q)) for x, q in zip(fx, PchipInterpolator(xs, v)(fx))]
    low = front_plan(curve((1621.7, 1621.7, 1621.7, 1621.7, 1605, 1590, 1578.5, 1568, 1560, 1555, 1549)), H, 240)
    lid = front_plan(curve((1604.5, 1603, 1597.5, 1587, 1578, 1570, 1563, 1557, 1552.5, 1549.5, 1545)), H, 240)
    # the back is slightly curved, the corners round
    edge = Polygon([(-240, -H - 5), (240, -H - 5), *[(240 * q, H - 4.5 * q * q) for q in np.linspace(1, -1, 17)]]); edge = edge.buffer(-24).buffer(24, quad_segs=7)
    m = slab(low, Y(Vb), Y(1626)) + loft(low, lid, Y(1625.9), Y(Vt))
    m = m ^ slab(box(-240, -H, 240, 0).union(edge), -200, 200)
    # round the two front corners of the plan
    for q in (1, -1): m -= slab(Polygon([(q * 241, z(1521)), *[(q * (216 + 24 * np.cos(t)), z(1532 + 24 * np.sin(t))) for t in np.radians(np.linspace(0, 80, 9))], (q * 216, -H - 5), (q * 241, -H - 5)]), -200, 200)
    # the walls under the lid stand 4.5 mm in, except where the grilles are
    m -= slab(box(-250, -300, 250, 300).difference(box(-235.6, -300, 235.6, 300)).difference(box(-250, z(1541.5), 250, z(1082))), Y(Vb) - 1, Y(1640.4))
    trim = Polygon([(-238, Y(Vt)), (238, Y(Vt)), (240, Y(1640)), (240, -150), (-240, -150), (-240, Y(1640))])
    m = m ^ View('back', 0, 0).solid(trim)
    m += front.solid(disc(U, A, 160, 24), H - 12, H)
    for l in mirror_line(U, [(236, 1640.4), (124, 1640.4), (110, 1638.5), (97, 1634), (84, 1627), (72, 1617), (57, 1602), (40, 1586)]): m = groove(m, front, l, .9, 1)
    m = sink(m, front, disc(U, A, 160, 24).difference(disc(U, A, 158.6, 24)), .8)
    lobes = ((94, 113), (-22, -1), (-148, -119)); hole = bayonet(U, A, 56, 65, lobes)
    m = sink(m, front, hole.buffer(1.6), 2); m = sink(m, front, hole, 14); m -= front.solid(disc(U, A, 112, 24), 170)
    m = sink(m, front, unary_union([disc(U + q * 45.7, 1592, 8, 6) for q in (1, -1)]), 1.5)
    m = sink(m, front, rect(2292, 1611.7, 25.5, 25.5), .8); m = sink(m, front, rect(U, 1646, 3, 11, .3), 2)
    m = sink(m, top, rect(1085.5, 2070.5, 37, 35, .5), .8)
    for v in (right, left): m = louvre(m, v, *grille(1083, 1475.5, 1540.5, 1639, 22, 2.4, 18, 2.6), 7, 4)
    # back: the cable cover, mains inlet and lock
    for l in ([(395.5, 1640.4), (395.5, 1570), (398, 1567.5), (823, 1567.5), (825.5, 1570), (825.5, 1640.4)], [(376, 1640.4), (845, 1640.4)]): m = groove(m, back, l, 1, 1)
    m = sink(m, back, rects((539, 1638.2, 22, 2.4, 1), (682, 1638.2, 22, 2.4, 1)), 1.5)
    m = sink(m, back, rect(724, 1522, 41, 30.5, 2.5), 2.5); m = sink(m, back, Polygon([(707, 1514), (707, 1529), (711, 1534), (722.5, 1534), (722.5, 1510.5), (711, 1510.5)]), 9); m = sink(m, back, rect(734, 1522, 10, 16, .5), 2); m = sink(m, back, rect(734, 1519, 8, 8, .5), 2)
    m = sink(m, back, rect(773, 1509, 7, 3, 1.4), 5)
    # underneath: two air boxes, slots, three feet
    m += top_down(bottom, rect(1391.5, 973.5, 126, 126, 8), Y(1472.8), Y(1461), .82) + top_down(bottom, rect(1175, 965, 126, 126, 8), Y(1472.8), Y(1467.8), .92)
    m = sink(m, bottom, MultiPolygon([box(1345 + i * 9.4, 930 + j * 11, 1351 + i * 9.4, 937 + j * 11) for i in range(10) for j in range(8)]), 2.5)
    m = sink(m, bottom, MultiPolygon([box(1130 + i * 9.4, 921 + j * 11, 1136 + i * 9.4, 928 + j * 11) for i in range(10) for j in range(8)]), 2.5)
    m = sink(m, bottom, MultiPolygon([box(1336 - w, y, 1336 + w, y + 3) for y, w in ((1170, 100), (1162, 90), (1154, 80), (1147, 70), (1139, 60), (737.5, 100), (745, 90), (753, 80), (760, 70), (768, 60))]), 2.5)
    for x, y in ((1523, 1137), (1523, 773), (1108, 955)): m += foot(y - 955, z(x), Y(1473), 41, 25.7)
    return m
