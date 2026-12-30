"""The lenses that are not on the Korus sheet: GS (sheet 12 of 020-001921-01), HS and Jazz (sheets 7 and 8 of 020-001922-01)."""
from kit import *

SIDE = {  # part: sheet, view on it, sheet x of the lens front, y of the axis, how the glass sits
    '140-101103': ('gs', 12, (64, 712, 219, 808), 65, 763, dict(hood=20, glass=27)),
    '140-102104': ('gs', 12, (316, 712, 487, 808), 317, 763, dict(hood=14, glass=31)),
    '140-131106': ('gs', 12, (580, 712, 754, 810), 581.5, 763, dict(hood=9, glass=38)),
    '140-107109': ('gs', 12, (850, 712, 1051, 808), 851.5, 763, dict(hood=16, glass=33)),
    '140-119102': ('gs', 12, (61, 485, 224, 593), 62, 538.6, dict(hood=20, glass=33)),
    '140-143109': ('gs', 12, (844, 462, 1046, 612), 844.6, 537, dict(dome=5)),
    '140-114107': ('hd', 7, (294, 645, 535, 832), 296, 738.5, dict(hood=18, glass=58)),
    '140-115108': ('hd', 7, (652, 676, 843, 801), 654, 738.5, dict(hood=14, glass=42)),
    '140-109101': ('hd', 7, (1019, 676, 1258, 801), 1021, 738.5, dict(hood=16, glass=46)),
    '140-158105': ('hd', 8, (384, 285, 623, 431), 386.5, 359.2, dict(hood=14, glass=50)),
    '140-145101': ('hd', 8, (841, 608, 1178, 762), 844, 685.5, dict(hood=30, glass=56)),
}
def lens(sheets, pn):
    s, n, r, f, a, o = SIDE[pn]; return lens_from_side(sheets(s)(n, 1).outline(r, close=.8), f, a, **o)

def elbow(barrel, glass, c, zc, reach, high):
    """A lens with one bend, the way Christie draws it on the projector: the glass looks to the left of the case (-x).
    barrel: (z, r) of the part going into the case; glass: (distance behind the glass, r); c: half width of the prism housing;
    zc: the glass axis behind the outer edge of the glass barrel (z = 0); reach: glass to the barrel axis."""
    dome = [(reach_ + 1e-3, r) for reach_, r in glass]
    m = lathe(barrel, 72) + lathe(dome, 72).rotate((0, 90, 0)).translate((-reach, 0, zc))
    prism = Polygon([(-c, zc - c), (-c, zc + c), (c, zc + c), (c, zc + c * .42), (-c * .42, zc - c)])
    y0, y1 = -high, high
    m += slab(prism, y0, y1)
    for x, z in ((-c * .5, zc + c * .5), (c * .5, zc + c * .5), (-c * .5, zc - c * .45)):  # the screws of its lid
        m += cs(disc(0, 0, 9)).extrude(2 * high + 3).translate((0, 0, -high - 1.5)).rotate((90, 0, 0)).translate((x, 0, z))
    return m

def cap(R, edge, depth, n=9):
    """The glass standing out of its ring: a cap `depth` high on a circle of radius R, then the ring from there on."""
    q = (R * R + depth * depth) / (2 * depth)
    return [(q - np.sqrt(q * q - (R * k / n) ** 2), R * k / n) for k in range(1, n + 1)] + edge

def ust_hs():
    """900-300413 (0.38:1 on HS, 0.46:1 on Jazz). z = 0 is the outer edge of the Ø139 glass barrel, 294.5 on the sheet."""
    f = lambda x: x - 294.5
    barrel = [(f(384), 40), (f(414), 40), (f(414.2), 39.5), (f(419.5), 39.5), (f(419.7), 33), (f(467), 33), (f(467.2), 47.5), (f(470.6), 47.5), (f(470.8), 49.8),
              (f(476.5), 49.8), (f(476.7), 40.7), (f(524), 40.7), (f(524.2), 39.3), (f(531.5), 39.3), (f(531.7), 27.2), (f(552), 27.2), (f(552.2), 35.8), (f(562.6), 35.8), (f(562.8), 33.8), (f(621.5), 33.8),
              (f(621.7), 25.3), (f(630), 25.3), (f(631), 27.8), (f(654), 27.8), (f(654.2), 40.4), (f(667), 40.4), (f(667.2), 43.5), (f(672), 43.5), (f(672.2), 35), (f(740), 35), (f(740.2), 26.4), (f(745), 26.4)]
    g = lambda y: y - 139.2
    glass = cap(56.5, [(g(158.2), 69.6), (g(178.8), 69.6), (g(179), 56.5), (g(190.3), 56.5), (g(190.5), 51.2), (g(248), 51.2), (g(248.2), 59), (g(255), 59), (g(255.2), 58.5), (g(255.9), 58.5), (g(256), 59.2), (g(267), 59.2), (g(272), 40)], 19)
    m = elbow(barrel, glass, 47, 364.2 - 294.5, 309.2 - 139.2, 40)
    for a in range(0, 360, 60): m += cs(disc(0, 0, 6)).extrude(8).translate((0, 0, f(419.5))).translate((35 * np.cos(np.radians(a)), 35 * np.sin(np.radians(a)), 0))
    return m + cs(rect(-12, 42, 24, 12, 2)).extrude(9).translate((0, 0, f(659)))

def ust_gs():
    """900-300383 (0.37-0.4:1 on GS). z = 0 is the outer edge of the Ø128 glass barrel, 75.8 on sheet 12."""
    f = lambda x: x - 75.8
    barrel = [(f(160), 35), (f(178.2), 35), (f(178.4), 35), (f(183), 35), (f(183.2), 33.4), (f(228), 33.4), (f(228.2), 39.8), (f(232), 39.8), (f(232.2), 42.2), (f(237.2), 42.2), (f(237.4), 39.5),
              (f(239.6), 39.5), (f(239.8), 42.2), (f(244.6), 42.2), (f(244.8), 40.2), (f(259.5), 40.2), (f(259.7), 37), (f(296.4), 37), (f(296.6), 46.8), (f(304), 46.8), (f(304.2), 43), (f(348.6), 43),
              (f(348.8), 30.2), (f(445), 30.2), (f(445.2), 34), (f(451), 34), (f(451.2), 24.3), (f(484), 24.3), (f(484.2), 23.6), (f(494), 23.6)]
    g = lambda y: y - 95.6
    glass = cap(49.5, [(g(111.4), 64), (g(132), 64), (g(132.2), 56.4), (g(140.4), 56.4), (g(140.6), 51.2), (g(192.6), 51.2), (g(192.8), 58.8), (g(199.8), 58.8), (g(200), 52), (g(200.9), 52), (g(201), 59.2), (g(214.5), 59.2), (g(220), 38)], 15.8)
    m = elbow(barrel, glass, 40, 139.6 - 75.8, 250.4 - 95.6, 36)
    m += slab(rect(0, (f(228.4) + f(296.4)) / 2, 34, f(296.4) - f(228.4)), 30, 53.2)  # zoom and focus motors over the barrel
    return m + slab(rect(0, (f(408) + f(445)) / 2, 40, f(445) - f(408)), 25, 43)

def mirror():
    """140-133108 (0.36:1 on GS): the mirror sits behind the front shell and throws the beam up and back over the projector.
    Its housing from three views of sheet 10: side, from above and from the front."""
    side = Polygon([(0, 24), (0, 66), (68, 144), (72, 152), (104, 152), (118, 145), (149, 119), (186, 111), (249, 60), (252, 46), (268, 46), (268, 0), (264, -4), (244, -4), (244, 24)])
    half = [(0, 0), (31, 0), (60, 9), (93, 31), (125, 136), (125, 177), (122, 180), (102, 185), (66, 190), (62, 194), (62, 270), (0, 270)]
    plan = Polygon(half + [(-x, y) for x, y in half[::-1]])
    fr = [(109, 24), (109, 90), (125, 90), (125, 119), (90, 137), (62, 150), (46, 152)]
    front = Polygon(fr + [(-x, y) for x, y in fr[::-1]])
    toside = np.array([[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]], float)
    shell = slab(plan, -40, 170) ^ cs(side).extrude(300).translate((0, 0, -150)).transform(toside)
    neck = Polygon([(-62, -20), (62, -20), (62, 60), (54, 86), (30, 93), (-30, 93), (-54, 86), (-62, 60)])
    face = unary_union([front, Polygon([(-109, 24), (109, 24), (109, 80), (-109, 80)])])
    shell = shell ^ (cs(face).extrude(196) + cs(neck).extrude(80).translate((0, 0, 194)))
    # the belly under the light path
    belly = Polygon([(125, 26), (186, -20), (268, -20), (268, 40), (125, 40)])
    shell += cs(belly).extrude(100).translate((0, 0, -50)).transform(toside)
    # the slot in the roof the beam leaves through: glass under a rim
    slot = Polygon([(-109, 168), (-109, 150), (-40, 112), (40, 112), (109, 150), (109, 168)]).buffer(-3).buffer(3)
    shell = shell - slab(slot, 96, 200) + slab(slot.buffer(1), 90, 97)
    shell = shell.as_original()
    # the big rounded window of the shell and its parting line, seen from the front
    win = [(31, 66), (52, 79), (66, 100), (72, 122), (70, 138), (66, 148)]
    f = View('front', 0, 0)
    for k in (1, -1):
        shell = groove(shell, f, [(k * x, y) for x, y in win], 1.2, 1.5)
        shell = groove(shell, f, [(0, 59), (k * 40, 58), (k * 91, 46), (k * 100, 46), (k * 109, 92)], 1.2, 1.5)
    shell = groove(shell, f, [(-31, 66), (31, 66)], 1.2, 1.5)
    shell = shell.translate((0, -40.3, 0))  # so far y was counted from 1597.2 on sheet 10; the lens axis is at 1637.5
    # what goes into the projector, from the side view of sheet 12 (shell front at 335, axis 477)
    g = lambda x: x - 335
    barrel = [(g(600), 44), (g(638.5), 44), (g(638.7), 35.5), (g(654.5), 35.5), (g(654.7), 30.5), (g(700), 30.5), (g(700.2), 36), (g(702.8), 36), (g(703), 30), (g(731), 30), (g(731.2), 23), (g(745), 23), (g(746), 10)]
    shell += lathe(barrel, 72)
    return shell + slab(rect(0, (g(657) + g(687)) / 2, 36, g(687) - g(657)), -52, -25)
