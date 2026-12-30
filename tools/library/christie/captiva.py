"""Captiva DWU500S, from sheet 1 of 020-001923-01 (its PDF; numbers are mm on the sheet). The mirror throws the beam back
over the case, so the side with the connectors is the one that faces the screen: that side is the front here (-z)."""
from kit import *
from shapely.affinity import scale as sc
U, V, G, Y0 = 654.3, 1355.8, 1216.4, 884.0
Y = lambda v: v - Y0
def plan(pts): return Polygon([(U - x, y - V) for x, y in pts])
def round_plan(x0, x1, yb, r, front):
    """Rounded back corners (yb) and a bowed far side: front = [(x from the middle, y)], for the right half."""
    a = np.radians(np.linspace(0, 90, 8)); w = (x1 - x0) / 2
    right = [(w - r + r * np.sin(t), yb + r - r * np.cos(t)) for t in a] + front
    return plan([(U + x, y) for x, y in right] + [(U - x, y) for x, y in right[::-1]])
BOW = [(190.8, 1458), (187, 1474), (178, 1490), (160, 1501), (136, 1507.5), (100, 1512), (50, 1514.4), (0.01, 1514.8)]
LOW = [(189, 1458), (185, 1470), (175, 1481), (157, 1489), (136, 1493), (100, 1496.5), (50, 1498.6), (0.01, 1499)]
def ring(d, bow, dy=0): return [(max(x - d * min(1, x / 60), .01), y - d + dy) for x, y in bow]

def body():
    case = round_plan(463.5, 845.1, 1197, 34, BOW); base = round_plan(465, 843.6, 1199, 34, LOW); foot_ = round_plan(475, 833.6, 1210, 28, ring(9, LOW)); lid = round_plan(469, 839.6, 1200, 31, ring(6, LOW, 7)); lid2 = round_plan(484, 824.6, 1217, 14, ring(20, LOW, 3))
    m = loft(foot_, base, Y(839.7), Y(851)) + loft(base, base, Y(850.9), Y(853)) + loft(case, case, Y(852.6), Y(916)) + loft(case, round_plan(466.5, 842, 1199, 33, ring(3, BOW)), Y(915.9), Y(919.5)) + loft(round_plan(466.5, 842, 1199, 33, ring(3, BOW)), lid, Y(919.4), Y(921.5))
    # the lid: flat over the back half, a bowed hump over the mirror
    side = Polygon([(1050, 915), (1062, 921.5), (1078, 928), (1192, 928.3), (1200, 926.7), (1220, 928), (1240, 931), (1262, 935.6), (1280, 940), (1305, 944), (1318, 945), (1341.5, 945.8), (1362, 928.5), (1372, 918), (1372, 915)])
    face = Polygon([(462, 915), (469, 921), (484.5, 931.8), (520, 937), (560, 941), (605, 944.2), (654.3, 945.8), (703.6, 944.2), (748.6, 941), (788.6, 937), (824, 931.8), (839.6, 921), (846, 915)])
    left, right, front, back, top, bottom = View('left', G, Y0), View('right', G, Y0), View('front', U, Y0), View('back', 0, Y0), View('top', U, V), View('bottom', U, 389.1)
    hump = left.solid(side) ^ front.solid(face)
    m += slab(lid, Y(915), 90) ^ hump
    # the light path: a ramp down to the mirror window, open towards the screen
    way = Polygon([(469.5, 1349), (485, 1339), (520, 1336.6), (570, 1333.5), (650, 1331.5), (720, 1333.4), (795, 1337), (790, 1349), (775, 1370), (755, 1388), (730, 1403), (712, 1415), (697, 1431), (683, 1449), (622, 1450), (616, 1455), (603, 1463), (560, 1462), (485, 1459), (470, 1451)])
    ramp = Polygon([(1334 - 139.4, 975), (1334 - 139.4, 927), (1418 - 139.4, 890), (1428 - 139.4, 890), (1449 - 139.4, 931), (1463 - 139.4, 942), (1466 - 139.4, 975)])
    m -= top.solid(way, -60, 90) ^ left.solid(ramp)
    m = m.as_original()
    win = Polygon([(508, 1431.5), (612, 1431.5), (597, 1448), (523, 1448)]); m = sink(m, top, win.buffer(2.5).difference(win), 1.2); m = sink(m, top, win, 2.5)
    m = sink(m, top, sc(disc(656, 1440.5, 1), 38, 12.5), 1.5)
    m = groove(m, top, [(484.5, 1231), (484.5, 1325), (520, 1325), (520, 1323.8), (789.5, 1323.8), (789.5, 1325), (824.7, 1325), (824.7, 1231)], .9, .9); m = groove(m, top, [(U, 1482), (U, 1501)], 10, .8)
    # keypad
    pad = rect(555, 1270, 87, 104, 11); m = sink(m, top, pad.difference(rect(555, 1270, 85.4, 102.4, 10.3)), 1)
    keys = [rect(x, 1295.5, 10, 10, 2.5) for x in (535.7, 554.8, 574)] + [Polygon(p).buffer(-1).buffer(1) for p in ([(534, 1284.5), (576, 1284.5), (577, 1282), (566, 1273), (544, 1273), (533, 1282)], [(534, 1244.5), (576, 1244.5), (577, 1247), (566, 1256), (544, 1256), (533, 1247)], [(528, 1249), (528, 1280), (531, 1280.5), (541, 1271), (541, 1258), (531, 1248.5)], [(582, 1249), (582, 1280), (579, 1280.5), (569, 1271), (569, 1258), (579, 1248.5)])] + [rect(555, 1264.5, 22, 12, 3)]
    keys = unary_union(keys); m = sink(m, top, keys.buffer(.9).difference(keys), 1.3); m = sink(m, top, unary_union([disc(x, 1308, 5, 6) for x in (535.7, 554.8, 574)]), 1.5); m = sink(m, top, rect(555, 1229.8, 52, 12, 2.5), .7)
    # connectors: the side towards the screen
    m = sink(m, front, rect(654.8, 885.5, 288, 57, 4), 1.2)
    m = sink(m, front, unary_union([rect(x, y, 21, 9, 4) for x, y in ((529, 904), (529, 885.3), (579, 883.5))] + [Polygon([(x - 8, 910), (x + 8, 910), (x + 8, 906), (x + 5, 903), (x - 5, 903), (x - 8, 906)]) for x in (561, 587)] + [rect(608, 905, 11.5, 10, 1), rect(626, 905, 14, 11, .5), rect(641.7, 903.6, 5, 13, .5)]), 5)
    for x, y in ((604, 883.6), (620, 883.6), (635, 883.6)): m = sink(m, front, disc(x, y, 13, 8).difference(disc(x, y, 9.5, 8)), 1.2); m = sink(m, front, disc(x, y, 5, 6), 6)
    for x, y in ((516.5, 904.5), (541.7, 904.5), (516.5, 885.5), (541.7, 885.5), (567, 883.7), (592, 883.7)): m += front.solid(disc(x, y, 4.6, 2), 155, 160.4)
    for x, y in ((506.4, 914), (651, 914), (800, 914), (508, 857.2), (642.6, 857.2), (800, 857.2)): m = sink(m, front, disc(x, y, 4.5, 5), 1)
    m = sink(m, front, rect(777, 873, 33.5, 26, 2).difference(rect(777, 873, 31.5, 24, 1.5)), 1.5); m = sink(m, front, Polygon([(765, 865), (789, 865), (789, 876), (784, 881), (770, 881), (765, 876)]), 9)
    m += front.solid(rects((770, 871, 2, 4), (777, 875, 2, 4), (784, 871, 2, 4)), 148, 156)
    m = sink(m, front, rect(642.5, 869, 3.4, 7, 1), 5); m = groove(m, front, [(498.6, 853), (498.6, 924)], .8, .8); m = groove(m, front, [(811, 853), (811, 924)], .8, .8)
    # louvres on both sides, a row of slots in the skirt
    s, r = grille(1072, 857.5, 1322, 911.5, 9, 1.1, 15, 1.6)
    flip = lambda p: sc(p, -1, 1, origin=(G, 0))
    m = louvre(m, left, s, r, 5, 2); m = louvre(m, right, flip(s), flip(r), 5, 2)
    low = MultiPolygon([box(1304 - 1.0 + 7.05 * i - 210, 842, 1304 + 4.0 + 7.05 * i - 210, 849) for i in range(33) if i not in (2, 12, 21)]); m = sink(m, left, low, 3)
    m = sink(m, back, sc(disc(0, 915.5, 1), 102, 11).intersection(box(-60, 880, 60, 915.5)), 1.5)  # the finger grip under the lid
    # underside
    B = Y(839.7)
    m += top_down(bottom, Polygon([(506, 263), (506, 430), (572, 430), (572, 520), (800, 520), (800, 263)]), B + .5, Y(832), .99) + top_down(bottom, Polygon([(524, 263), (524, 425), (573, 425), (573, 518.5), (777, 518.5), (777, 313), (615, 313), (615, 263)]), Y(832.5), Y(826.5), .985)
    m = m.as_original()
    vents = [box(626.5 + 21.3 * i, 430 + 5.46 * j, 645 + 21.3 * i, 433.4 + 5.46 * j) for i in range(3) for j in range(12)] + [box((723.5 if i == 0 and 2 <= j < 6 else 713.5) + 21.2 * i, 420.5 + 5.4 * j, 732 + 21.2 * i, 423.8 + 5.4 * j) for i in range(3) for j in range(17)]
    rnd = disc(668, 346, 31, 10).intersection(MultiPolygon([box(*b) for i in range(6) for b in ((652, 330.8 + 5.4 * i, 666.5, 333.8 + 5.4 * i), (669, 330.8 + 5.4 * i, 684, 333.8 + 5.4 * i))]))
    m = sink(m, bottom, unary_union(vents + [rnd]), 3)
    for x in (584.2, 714.3):
        for y in (354, 442): m += bottom.solid(disc(x, y, 11, 8), 0, -Y(820)) - bottom.solid(disc(x, y, 4, 5), 0, 200)
    m = sink(m, bottom, rect(483.5, 321.5, 26, 101, 1).difference(rect(483.5, 321.5, 24.6, 99.6, 1)), 1)
    for x, y in ((513.2, 505.2), (798.4, 505.2), (654.5, 290)):
        q = 389.1 - y; pod = lathe([(0, 16.8), (12, 14.8)], 40).rotate((90, 0, 0)).translate((U - x, B + 1, q)); m += pod + foot(U - x, q, Y(828.5), 32, 14.5, 6)
    return m.as_original()
