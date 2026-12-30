"""Digital Projection bodies and lenses with no 3D file, drawn from the dimensions on the maker's public drawings and in its
manuals (mm). Lengths that are not printed are measured on the drawing. Needs `pip install cadquery`.

Run: python3 draw-digital-projection.py OUT_DIR [key ...]  -> OUT_DIR/<key>.brep, then step2bin.py and
build-digital-projection-geometry.mjs like the maker's own files.

Bodies: origin at the case centre, x right seen from behind, y up, the lens towards -z.
Lenses: origin on the axis at the most forward point, z back into the projector.
"""
import os, sys
import cadquery as cq

def cyl(d, z0, z1, x=0, y=0): return cq.Workplane('XY', origin=(x, y, z0)).circle(d / 2).extrude(z1 - z0)
def cone(d0, d1, z0, z1): return cq.Workplane('XY', origin=(0, 0, z0)).circle(d0 / 2).workplane(offset=z1 - z0).circle(d1 / 2).loft()
def box(x0, x1, y0, y1, z0, z1): return cq.Workplane('XY').box(x1 - x0, y1 - y0, z1 - z0).translate(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
def fuse(*parts):
    out = parts[0]
    for p in parts[1:]: out = out.union(p)
    return out
def poly(pts, plane, a, b):  # outline pts in a plane, pushed from a to b along its normal
    w = cq.Workplane(plane).polyline(pts).close().extrude(b - a)
    n = cq.Plane.named(plane).zDir
    return w.translate((n.x * a, n.y * a, n.z * a))

def barrel(steps, glass, motor=None, hood=0):
    """steps: [diameter, z0, z1] or [diameter at z0, z0, z1, diameter at z1]; glass: [diameter, apex z, rim z];
    hood: how deep the front is hollow; motor: [half width, y from, y to, z0, z1] of the drive box under the lens."""
    out = fuse(*[cyl(s[0], s[1], s[2]) if len(s) == 3 else cone(s[0], s[3], s[1], s[2]) for s in steps])
    gd, apex, rim = glass
    if hood: out = out.cut(cone(steps[0][0] - 5, gd + 1, -0.01, max(hood, rim)))
    lens = cq.Workplane('XZ').moveTo(0, apex).threePointArc((gd * 0.3, apex + (rim - apex) * 0.33), (gd / 2, rim)).lineTo(gd / 2, rim + 3).lineTo(0, rim + 3).close().revolve(360, (0, 0, 0), (0, 1, 0))
    out = out.union(lens) if not hood or apex < rim else out
    if motor:
        w, y0, y1, z0, z1 = motor
        out = out.union(box(-w, w, y0, y1, z0, z1))
    return out

# E-Vision H6 lens family: 60 mm barrel into the mount 111 to 188 mm behind the front (0 on the drawings), drive under it
def h6(mount, front, glass, rings, hood, rear):
    z = mount
    return barrel([*front, *rings, [60, rings[-1][2], z - 6], [66, z - 6, z], [60, z, z + 20], [rear[0], z + 20, z + rear[1]]], glass,
                  [15, -44, -20, z - 66, z - 14], hood)
def ribbed(d, z0, z1): return [d, z0, z1]

LENSES = {
    '112-499': lambda: h6(130.8, [[104, 0, 12], [100, 12, 31.6]], [68, 16, 26], [[71, 31.6, 36], [60, 36, 60], [65, 60, 80]], 24, [52.5, 28.3]),
    '112-500': lambda: h6(137.3, [[100, 0, 49]], [74, 6, 18], [[76, 49, 53], [72, 53, 69], [65, 69, 87]], 14, [52.7, 28.2]),
    '112-501': lambda: h6(111.6, [[100, 0, 29.5]], [74, 6, 16], [[73, 29.5, 34], [70, 34, 45], [65, 45, 63]], 14, [52, 29.9]),
    '112-502': lambda: h6(130.7, [[100, 0, 45]], [68, 8, 16], [[76, 45, 49], [73, 49, 60], [66, 60, 78]], 14, [52, 29.4]),
    '112-503': lambda: h6(147.6, [[100, 0, 40.5]], [58, 16, 22], [[78, 40.5, 64], [70, 64, 81], [65, 81, 98]], 20, [49.5, 25.6]),
    '112-504': lambda: h6(188.2, [[100, 0, 30], [96.6, 30, 79.1]], [76, 6, 14], [[74, 79.1, 104], [70, 104, 121], [65, 121, 138]], 12, [47, 22.5]),
    '115-339': lambda: h6(160.2, [[147.4, 0, 15.5], [117, 15.5, 37, 108], [92, 37, 58]], [128, 4, 26], [[80, 58, 71], [90, 71, 75], [75, 75, 102], [65, 102, 114]], 24, [52, 28]),
    # no drawing of this one: only its throw and extension are published
    '124-318': lambda: barrel([[130, 0, 22], [118, 22, 60], [96, 60, 150], [80, 150, 300]], [122, 0, 18]),
}

# TITAN lenses with the 63.5 mm wide drive box beside them (towards -x, like the glass of the two bent ones)
def titan_rear(flange):  # what sits on the axis from 54 mm ahead of the mounting flange to the back
    f = flange
    return fuse(cyl(132, f - 83, f - 64), cone(118, 122, f - 60, f), cyl(112, f - 64, f - 60), cyl(126, f - 6, f + 1), cyl(110, f, f + 80), cyl(73, f + 80, f + 116), cone(73, 70, f + 116, f + 120.7),
                box(-111.5, -52, -63.5, 63.5, f - 103, f - 67).edges('|Z and <X').chamfer(22), box(-88, -52, -30, 30, f - 67, f - 20))
def bent(out, flange, off, arm, neck, cut):
    """out: from the axis of the beam to the outer edge; off: glass apex from the lens axis; arm: [diameter, from, to] from
    the lens axis; neck: [diameter, z0, z1]; cut: half size of the bend's box."""
    c = cut
    bend = poly([(-c, out - c), (c * 0.25, out - c), (c, out - c + c * 0.75), (c, out + c), (-c, out + c)], 'XZ', -c, c)
    a = fuse(*[cyl(s[0], s[1], s[2]) if len(s) == 3 else cone(s[0], s[3], s[1], s[2]) for s in arm])
    gd, rim = arm[-1][0] - 10, arm[-1][2]
    glass = cq.Workplane('XZ').moveTo(0, off).threePointArc((gd * 0.28, off - (off - rim + 8) * 0.31), (gd / 2, rim - 8)).lineTo(0, rim - 8).close().revolve(360, (0, 0, 0), (0, 1, 0))
    a = a.cut(cone(gd - 1, gd + 6, rim - 12, rim + 0.01)).union(glass)
    a = a.rotate((0, 0, 0), (0, 1, 0), -90).translate((0, 0, out))
    return fuse(bend, a, *[cyl(*n) for n in neck], titan_rear(flange))
LENSES |= {
    '120-510': lambda: bent(76, 309, 198, [[132, 45, 65], [115, 65, 146], [130, 146, 158], [152, 158, 178]], [[96, 115, 165], [84, 165, 232]], 50),
    '120-511': lambda: bent(96.5, 375.2, 173.1, [[111, 42, 94], [126, 94, 112], [140, 112, 132, 180], [193, 132, 170]], [[82, 130, 205], [74, 205, 300]], 44),
    '120-512': lambda: fuse(barrel([[193, 0, 38], [178, 38, 52, 155], [155, 52, 88], [138, 88, 194], [124, 194, 250]], [182, 2, 30], None, 32), titan_rear(328.1)),
}

def mirror_lens():
    """117-341B: the beam comes back over the projector from a mirror in the housing. The drawing prints some lengths twice as
    long as they are drawn (288.7 against 393.4 on the same line); the three views agree with 309 wide and 393.4 long."""
    tip, m = 0, 393.4
    side = [(-62, 0), (22, 0), (57, 40), (110, 125), (110, 188), (62, 249), (-44, 249), (-52, 215), (-52, 120), (0, 60), (-62, 60)]
    # side outline: (up, back from the tip); the window looks back and up over the case
    core = poly([(z, y) for y, z in [(-52, 249), (35, 249), (35, 215), (108, 150), (108, 95), (20, 20), (0, 0), (-52, 0)]], 'ZY', -92, 92)
    wings = poly([(z, y) for y, z in [(28, 215), (108, 150), (108, 95), (28, 90)]], 'ZY', -154.5, 154.5)
    window = box(-132, 132, 50, 88, 158, 215).rotate((0, 69, 186), (1, 69, 186), 39)
    return fuse(core, wings).cut(window.translate((0, 14, 6))).union(cyl(103, 249, 300)).union(cyl(86, 300, 340)).union(cyl(60, 340, m + 20)).union(cyl(52, m + 20, m + 25.6))
LENSES['117-341'] = mirror_lens

def slots(face, u0, u1, v0, v1, nu, nv, gap_u=4, gap_v=6, deep=3):
    """A grid of vent slots, `deep` mm into a face of the case. face: (axis, value, outward sign); u, v: the other two axes in x, y, z order."""
    ax, at, s = face; out = None; du, dv = (u1 - u0) / nu, (v1 - v0) / nv
    boxes = []
    for i in range(nu):
        for j in range(nv):
            a = [u0 + i * du + gap_u / 2, u0 + (i + 1) * du - gap_u / 2]; b = [v0 + j * dv + gap_v / 2, v0 + (j + 1) * dv - gap_v / 2]
            d = sorted([at + s, at - s * deep]); r = [a, b]; r.insert(ax, d)
            boxes.append(box(*r[0], *r[1], *r[2]).val())
    return cq.Workplane(obj=cq.Compound.makeCompound(boxes))
def feet(w, d, y, h, r, zs=None):
    zs = zs or (-d / 2, d / 2)
    return [cq.Workplane('XZ', origin=(x, y, z)).circle(r).extrude(h) for x in (-w / 2, w / 2) for z in zs]
def bowed(w, h, front, corner, back, cut, top_cut):  # case with a front bowed to `front` in the middle and `corner` at the sides
    c = cut
    top = cq.Workplane('XZ', origin=(0, h / 2, 0)).moveTo(-w / 2, corner).threePointArc((0, front), (w / 2, corner)).lineTo(w / 2, back - c).lineTo(w / 2 - c, back).lineTo(-w / 2 + c, back).lineTo(-w / 2, back - c).close().extrude(h)
    t = top_cut; fr = poly([(-w / 2 + t, h / 2), (w / 2 - t, h / 2), (w / 2, h / 2 - t), (w / 2, -h / 2 + t), (w / 2 - t, -h / 2), (-w / 2 + t, -h / 2), (-w / 2, -h / 2 + t), (-w / 2, h / 2 - t)], 'XY', front - 5, back + 5)
    return top.intersect(fr)

def luma():
    W, H, D = 525, 318, 760; f, b = -D / 2, D / 2
    y = 180.4 - H / 2
    c = bowed(W, H, f, f + 22, b, 6, 14)
    c = c.cut(cyl(270, f - 5, f + 95, 0, y)).cut(cone(300, 270, f - 0.1, f + 22).translate((0, y, 0)))
    c = c.cut(box(W / 2 - 3, W, -110, 128, f + 14, f + 16))
    c = c.cut(slots((2, b, 1), -60, 184, -119, 127, 5, 15)).cut(slots((2, b, 1), 184, 184 + 1, 0, 1, 1, 1, 0, 0)).cut(slots((2, b, 1), -184, -60, 0, 127, 3, 8))  # rear outlet
    c = c.cut(slots((0, -W / 2, -1), -116, 118, f + 78, f + 538, 5, 7, 6, 8))  # left inlet
    c = c.cut(slots((0, W / 2, 1), -110, 86, f + 130, f + 304, 12, 3, 6, 6))  # right inlet
    c = c.cut(box(W / 2 - 4, W, -60, 88, f + 336, f + 456)).cut(box(W / 2 - 4, W, 6, 88, f + 470, f + 700)).cut(box(W / 2 - 4, W, -106, -50, f + 470, f + 540))  # keypad, inputs, mains
    c = c.cut(slots((1, H / 2, 1), 80, 186, b - 384, b - 288, 2, 6, 6, 6))  # top inlet
    return fuse(c, *feet(W - 90, 0, -H / 2, 38, 27, (f + 75, b - 60)))

def portable(front, corner_back, lens_x, lens_y, ring, hump, feet_h):
    W, H, D = 360, 151.9, front; f, b = -D / 2, D / 2
    c = bowed(W, H, f, f + corner_back, b, 14, 14)
    if hump: c = c.union(cyl(ring + 22, f + 8, f + 70, lens_x, lens_y).intersect(box(-W / 2, W / 2, -H / 2 + 4, H / 2 + hump, f, b)))
    c = c.cut(cyl(ring, f - 5, f + 16, lens_x, lens_y)).union(cyl(ring - 12, f + 12, f + 30, lens_x, lens_y)).cut(cyl(ring - 34, f + 7, f + 40, lens_x, lens_y))
    for s in (-1, 1): c = c.cut(slots((0, s * W / 2, s), -H / 2 + 24, H / 2 - 26, f + 46, b - 20, 13, 9, 3, 3, 4))
    c = c.cut(box(-W / 2 + 30, W / 2 - 30, -H / 2 + 22, H / 2 - 22, b - 5, b + 1))
    return fuse(c, *feet(270, 0, -H / 2, feet_h, 17, (f + 62, b - 40)))
def ev6110(): return portable(437.1, 15.1, -80.2, 85.8 - 75.95, 124, 11.4, 13.8)
def ev7010(): return portable(445.6, 14.3, -80.5, 87 - 75.95, 126, 0, 13.8)

def ev7520():
    W, H, D = 496, 160, 380; f, b = -D / 2, D / 2; y = 77.4 - H / 2
    c = cq.Workplane('XY').box(W, H, D).edges('|Y').fillet(44).edges('|X and >Y').chamfer(6)
    c = c.union(poly([(-92, 75), (-62, 90.5), (62, 90.5), (92, 75)], 'XY', f + 2, f + 62))
    c = c.cut(cq.Workplane('XY', origin=(0, y, f - 0.1)).rect(154, 146).workplane(offset=26).circle(56).loft()).union(cyl(110, f + 14, f + 50, 0, y)).cut(cyl(88, f + 10, f + 30, 0, y))
    for s in (-1, 1): c = c.cut(slots((2, f, -1), min(s * 95, s * 216), max(s * 95, s * 216), -52, 62, 1, 14, 0, 3.2, 4))
    for x in (-47, 47): c = c.union(cq.Workplane('XZ', origin=(x, H / 2 + 5, f + 76)).circle(26).extrude(6))
    return fuse(c, *feet(380, 0, -H / 2, 12.8, 18, (f + 60, b - 50)))

def ust5000():  # the side towards the screen is the front; the beam leaves the window on top
    W, H, D = 380, 165.4, 405; f, b = -D / 2, D / 2; wz = f + 317
    c = cq.Workplane('XY').box(W, H, D).edges('|Y').fillet(36)
    trough = poly([(f + 150, H / 2 + 1), (f + 175, H / 2 - 4), (wz - 14, H / 2 - 32), (wz + 14, H / 2 - 32), (wz + 30, H / 2 + 1)], 'ZY', -190, -10)
    c = c.cut(trough).union(box(-134, -24, H / 2 - 36, H / 2 - 28, wz - 13, wz + 13).rotate((0, H / 2 - 32, wz), (1, H / 2 - 32, wz), 0))
    c = c.cut(box(-124, -12, H / 2 - 1.5, H / 2 + 1, wz + 34, wz + 80))
    c = c.cut(box(-W / 2 + 40, W / 2 - 40, -45, 45, f - 1, f + 4))
    for s in (-1, 1): c = c.cut(slots((0, s * W / 2, s), -58, 44, f + 45, b - 45, 11, 6, 4, 4, 4))
    return fuse(c, *feet(W - 90, 0, -H / 2, 8.3, 19, (f + 55, b - 55)))
BODIES = {'luma': luma, 'ev6110': ev6110, 'ev7010': ev7010, 'ev7520': ev7520, 'ust5000': ust5000}

out, only = sys.argv[1], sys.argv[2:]
for k, make in [*BODIES.items(), *(('l' + k, v) for k, v in LENSES.items())]:
    if only and k not in only: continue
    s = make().val(); b = s.BoundingBox()
    s.exportBrep(os.path.join(out, k + '.brep'))
    print(k, [round(v, 1) for v in (b.xmin, b.xmax, b.ymin, b.ymax, b.zmin, b.zmax)], 'valid' if s.isValid() else 'NOT VALID', s.ShapeType(), len(s.Solids()), flush=True)
