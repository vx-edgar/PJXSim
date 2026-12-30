"""Models a projector from its dimensioned drawing: outlines and panel shapes are read off the views, and cut out of
solid shapes. Everything is mm in the body frame: case centre at 0 (feet not counted), x right and y up seen from
behind, the lens towards -z. (pip install manifold3d shapely numpy)"""
import numpy as np
import shapely
from manifold3d import Manifold, CrossSection
from shapely.geometry import LineString, Polygon, box, MultiPolygon
from shapely.ops import polygonize, unary_union

BIG = 3000

class Sheet:
    def __init__(self, npz, scale=1.0):
        d = np.load(npz); s = d['s']; self.s = (s - np.tile(np.minimum(s[:, :2], s[:, 2:]).min(0), 2)) * scale; self.names, self.e = d['l'], d['e']
    def pick(self, rect, layers=None, skip=('CENTER', 'PHANTOM')):
        """Segments with both ends in rect (x0,y0,x1,y1); layers: only those whose name starts with one of these."""
        a, b, c, d = rect; s = self.s
        m = (s[:, [0, 2]].min(1) >= a) & (s[:, [0, 2]].max(1) <= c) & (s[:, [1, 3]].min(1) >= b) & (s[:, [1, 3]].max(1) <= d)
        good = np.array([not any(x in n for x in skip) and (layers is None or n.startswith(tuple(layers))) for n in self.names])
        return s[m & good[self.e]]
    def faces(self, rect, layers=None, snap=0.05):
        s = np.round(self.pick(rect, layers) / snap) * snap
        lines = [LineString([(p[0], p[1]), (p[2], p[3])]) for p in {tuple(x) for x in s} if (p[0], p[1]) != (p[2], p[3])]
        return list(polygonize(unary_union(lines)))
    def outline(self, rect, layers=None, close=0.6, tol=0.08):
        """The silhouette of what is drawn in rect: everything the lines enclose, small gaps closed."""
        s = np.unique(np.round(self.pick(rect, layers), 2), axis=0)
        u = unary_union(shapely.buffer(shapely.linestrings(s.reshape(-1, 2, 2)), close, quad_segs=2))
        g = max(getattr(u, 'geoms', [u]), key=lambda g: Polygon(g.exterior).area)
        return Polygon(g.exterior).buffer(-close, join_style=2).simplify(tol)

def cs(poly):
    polys = [poly] if isinstance(poly, Polygon) else list(getattr(poly, 'geoms', poly))
    rings = [r for p in polys if isinstance(p, Polygon) and p.area > 0 for r in (p.exterior, *p.interiors)]
    # exteriors counter-clockwise, holes clockwise
    out = []
    for p in polys:
        if not isinstance(p, Polygon) or p.area <= 0: continue
        from shapely.geometry.polygon import orient
        q = orient(p); out += [np.array(r.coords)[:-1] for r in (q.exterior, *q.interiors)]
    return CrossSection(out)

class View:
    """A drawn view: (u0, v0) is the case centre on the sheet. side: which face of the case it looks at."""
    # sheet right, sheet up, and out of the sheet (towards the viewer), as body axes
    AXES = {'front': ((-1, 0, 0), (0, 1, 0), (0, 0, -1)), 'back': ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
            'right': ((0, 0, -1), (0, 1, 0), (1, 0, 0)), 'left': ((0, 0, 1), (0, 1, 0), (-1, 0, 0)),
            'top': ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), 'bottom': ((-1, 0, 0), (0, 0, -1), (0, -1, 0))}
    def __init__(self, side, u0, v0, turn=0, axes=None):
        self.r, self.u, self.n = (np.array(a, float) for a in (axes or self.AXES[side])); self.u0, self.v0 = u0, v0
    def solid(self, poly, a=-BIG, b=BIG):
        """poly pushed from a to b mm along the view's own normal (b towards the viewer)."""
        m = np.column_stack([self.r, self.u, self.n, np.zeros(3)])
        return cs(poly).translate((-self.u0, -self.v0)).extrude(b - a).translate((0, 0, a)).transform(m)

def sink(body, view, poly, depth):
    """Cut poly into the face it is seen on, `depth` deep, following a curved or sloped face."""
    if poly is None or getattr(poly, 'is_empty', False): return body
    half = view.solid(poly, 0, BIG)
    inner = body.translate(tuple(-view.n * depth))
    # as_original: every boolean adds up where its triangles came from, so without it each cut takes four times as long
    return (body - (body ^ half) + ((body ^ inner) ^ half)).as_original()

def lathe(profile, n=72):
    """profile: (distance from the lens front, radius) pairs, front to back. Turned round the axis, front at z = 0, back to +z."""
    p = Polygon([(0, profile[0][0]), *[(r, z) for z, r in profile], (0, profile[-1][0])]).buffer(0)
    return cs(p).revolve(n)  # revolves round the section's y axis, which becomes z

def rect(cx, cy, w, h, r=0):
    b = box(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
    return b.buffer(-r).buffer(r, quad_segs=5) if r else b

def disc(cx, cy, d, n=12):
    from shapely.geometry import Point
    return Point(cx, cy).buffer(d / 2, quad_segs=n)

def foot(x, z, top, d=43, h=22, notches=10):
    """A round adjustable foot with grip notches, hanging from y = top."""
    a = np.linspace(0, 2 * np.pi, notches * 6, endpoint=False)
    knob = Polygon([((d / 2 - (3 if (i % 6) > 3 else 0)) * np.cos(t), (d / 2 - (3 if (i % 6) > 3 else 0)) * np.sin(t)) for i, t in enumerate(a)])
    m = cs(knob).extrude(h * 0.42).translate((0, 0, h * 0.2)) + cs(disc(0, 0, d * 0.58)).extrude(h) + cs(disc(0, 0, d * 0.3)).extrude(h * 0.3).translate((0, 0, -h * 0.3))
    return m.rotate((90, 0, 0)).translate((x, top, z))  # extruded +z becomes -y

def mesh(m, tol=0.05):
    m = m.simplify(tol) if hasattr(m, 'simplify') else m
    g = m.to_mesh(); return np.asarray(g.vert_properties)[:, :3], np.asarray(g.tri_verts)

def grille(x0, y0, x1, y1, rows, bar, columns=0, rib=2.5):
    """Slots of a louvre panel as (slots, ribs): `rows` slots between y0 and y1 with bars `bar` high between them; the
    ribs cross behind them. Sink the slots, then stand the ribs back up with a shallower sink."""
    h = (y1 - y0 - bar * (rows - 1)) / rows
    slots = MultiPolygon([box(x0, y0 + i * (h + bar), x1, y0 + i * (h + bar) + h) for i in range(rows)])
    p = (x1 - x0) / columns if columns else 0
    ribs = MultiPolygon([box(x0 + p * i - rib / 2, y0, x0 + p * i + rib / 2, y1) for i in range(1, columns)]) if columns else None
    return slots, ribs

def louvre(body, view, slots, ribs, depth=5, rib_depth=2):
    if ribs is None: return sink(body, view, slots, depth)
    back = slots.intersection(ribs)
    return sink(sink(body, view, slots.difference(ribs), depth), view, back, rib_depth)

def groove(body, view, line, w=0.9, depth=0.9):
    """A parting line between panels: `line` is a list of sheet points."""
    return sink(body, view, LineString(line).buffer(w / 2, cap_style=2, join_style=2), depth)

def lens_from_side(outline, front, axis, back=None, side=-1, block=(-26, 26), glass=None, dome=0, hood=10, step=0.5, n=64):
    """A lens from its side view. outline: silhouette on the sheet with the front to the left; front / axis: sheet x of the
    lens front and y of its axis. What is the same above and below the axis is turned; what sticks out on one side (motors,
    connectors) is pushed `block` wide. Returns the mesh frame of the app: front at z = 0, back towards +z, y up."""
    x0, _, x1, _ = outline.bounds; back = min(back or x1, x1)
    prof = []; xs = np.arange(max(front, x0) + 1e-3, back, step)
    for x in xs:
        c = outline.intersection(LineString([(x, axis - 500), (x, axis + 500)]))
        if c.is_empty: prof.append(0); continue
        _, a, _, b = c.bounds; prof.append(max(0, min(axis - a, b - axis)))
    line = LineString([(x - front, r) for x, r in zip(xs, prof)]).simplify(0.35)
    body = lathe(list(line.coords), n)
    turned = Polygon([(front, axis)] + [(x, axis + r) for x, r in zip(xs, prof)] + [(back, axis)])
    turned = unary_union([turned, Polygon([(front, axis)] + [(x, axis - r) for x, r in zip(xs, prof)] + [(back, axis)])]).buffer(0.8)
    extra = outline.intersection(box(front, axis - 500, back, axis + 500)).difference(turned)
    extra = [g.buffer(1.2, join_style=2).simplify(0.4) for g in getattr(extra, 'geoms', [extra]) if g.area > 60]
    if extra:
        # sheet x -> +z, sheet y -> y, pushed along x
        e = unary_union([g.intersection(outline).simplify(0.3) for g in extra])
        m = np.array([[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]], float)
        body += cs(e).translate((-front, -axis)).extrude(block[1] - block[0]).translate((0, 0, block[0])).transform(m)
    R = prof[2]; g = glass or R * 0.82  # the glass: a dome sunk in the hood, or standing ahead of it
    if dome <= 0:
        rings = [(0, R * 0.95), (hood * .33, R * .95 - (R * .95 - g) * .4), (hood * .36, R * .95 - (R * .95 - g) * .5), (hood * .7, g * 1.03), (hood, g), (hood + 9, 0.1)]
        cut = lathe([(-1, R * 0.95), *rings], n)
        cap = lathe([(hood - 1 + g * 0.16 * (1 - np.cos(t)) , g * np.sin(t)) for t in np.linspace(0.02, np.pi / 2, 10)] + [(hood + 14, g)], n)
        body = body - cut + cap
    return body

def panel(body, view, face, depth=3, keep=60, socket=0, limit=1200):
    """A sunk panel whose drawn parts (buttons, connectors bigger than `keep` mm2) stay standing; lettering is left out.
    socket: sink the middle of those parts by this much, as plugs have."""
    parts = [Polygon(r).simplify(0.15) for r in face.interiors if Polygon(r).area > keep]
    body = sink(body, view, Polygon(face.exterior).simplify(0.1).difference(unary_union(parts)) if parts else Polygon(face.exterior), depth)
    if socket and parts:
        inner = unary_union([p.buffer(-1.8).simplify(0.3) for p in parts if p.area < limit])
        if not inner.is_empty: body = sink(body, view, inner, socket)
    return body

def pack(m):
    """The stored form the app reads (src/library/meshes.ts): int16 positions in steps of q metres, base64."""
    import base64
    v, t = mesh(m, .005); q = 2e-5 if np.abs(v).max() < 650 else 4e-5  # fine steps, and flat faces that stay flat: a tilted sliver shows as a streak
    p = np.round(v / 1000 / q).astype(np.int64)
    p, back = np.unique(p, axis=0, return_inverse=True); t = back.reshape(-1)[t]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    assert np.abs(p).max() < 32767
    wide = len(p) > 65535; b = lambda a: base64.b64encode(a.tobytes()).decode()
    return dict(q=q, p=b(p.astype('<i2')), i=b(t.astype('<u4' if wide else '<u2')), **({'i32': True} if wide else {})), len(t)

# --- bodies built from read-off numbers -------------------------------------------------------------------------------
def slab(poly, y0, y1):
    """poly in plan, as (x, z), pushed from y0 to y1."""
    # (x, z) -> extruded along +y: a turn of the sheet, so z is mirrored first to keep the solid the right way out
    from shapely.affinity import scale
    return cs(scale(poly, 1, -1, origin=(0, 0))).extrude(y1 - y0).rotate((-90, 0, 0)).translate((0, y0, 0))

def front_plan(curve, zb, hw):
    """Plan with a curved front: curve = [(x, z)...] for x >= 0, mirrored; straight back at zb. Same points for the same x list."""
    c = sorted(curve); return Polygon([(x, z) for x, z in [(-x, z) for x, z in reversed(c)] + c[(1 if c[0][0] == 0 else 0):]] + [(hw, zb), (-hw, zb)])

def loft(a, b, ya, yb):
    """Ruled solid between two plans with the same number of points."""
    from manifold3d import Mesh, triangulate
    A, B = (np.array(p.exterior.coords)[:-1] for p in (a, b)); n = len(A); assert n == len(B)
    if Polygon(A).exterior.is_ccw: A, B = A[::-1], B[::-1]
    v = np.vstack([np.column_stack([A[:, 0], np.full(n, ya), A[:, 1]]), np.column_stack([B[:, 0], np.full(n, yb), B[:, 1]])])
    # seen from above (x right, z down) these run counter-clockwise
    cap = triangulate([np.column_stack([A[:, 0], -A[:, 1]])]); cap2 = triangulate([np.column_stack([B[:, 0], -B[:, 1]])])
    i = np.arange(n); j = (i + 1) % n
    t = np.vstack([cap[:, ::-1], cap2 + n, np.column_stack([i, j, j + n]), np.column_stack([i, j + n, i + n])])
    return Manifold(Mesh(v.astype(np.float32), t.astype(np.uint32)))

def bayonet(cx, cy, r, R, lobes, n=10):
    """The lens opening: a round hole of radius r with lobes (from, to in degrees) out to R."""
    pts = lambda q, a, b: [(cx + q * np.cos(t), cy + q * np.sin(t)) for t in np.radians(np.linspace(a, b, n))]
    return unary_union([disc(cx, cy, 2 * r, 18), *[Polygon([(cx, cy), *pts(R, a, b)]) for a, b in lobes]]).buffer(-1.5).buffer(1.5, quad_segs=3)

def sector(cx, cy, r, R, a, b, n=12):
    pts = lambda q, a, b: [(cx + q * np.cos(t), cy + q * np.sin(t)) for t in np.radians(np.linspace(a, b, n))]
    return Polygon(pts(r, a, b) + pts(R, b, a))

def rects(*rs): return unary_union([rect(*r) for r in rs])
def mirror_line(U, pts): return [[(U + x, y) for x, y in pts], [(U - x, y) for x, y in pts]]

def keypad(body, view, x, y, s=1.0):
    """Christie's keypad: a round Enter key in a cross of arrows, with keys round it and a power key ahead of them."""
    keys = [rect(x + dx * s, y + dy * s, 15 * s, 9 * s, 2 * s) for dx in (-38.5, 38.5) for dy in (-13.2, 0, 13.2)] + [rect(x + dx * s, y + dy * s, 14 * s, 8.5 * s, 2 * s) for dx in (-18, 18) for dy in (-13.4, 13.4)]
    keys += [Polygon([(x + a * s, y + b * s) for a, b in q]) for q in (((-7, 18), (7, 18), (10, 7), (-10, 7)), ((-7, -18), (7, -18), (10, -7), (-10, -7)), ((-20, 5), (-20, -5), (-10, -8), (-10, 8)), ((20, 5), (20, -5), (10, -8), (10, 8)))]
    keys += [rect(x - 62 * s, y + 13.2 * s, 15 * s, 9 * s, 2 * s)]
    keys = unary_union(keys).difference(disc(x, y, 18 * s)).union(disc(x, y, 14 * s))
    return sink(body, view, keys.buffer(1.1).difference(keys), 1.6)

def iec(body, view, x, y, depth=6):
    """A mains inlet."""
    body = sink(body, view, rect(x, y, 34, 26, 4), 2); body = sink(body, view, rect(x, y, 25, 17, 4), depth + 6)
    return body + (view.solid(rects((x - 7, y - 2, 2, 5), (x + 7, y - 2, 2, 5), (x, y + 3, 2, 5)), 0, 400) ^ (body.translate(tuple(-view.n * 3)) - body))

def top_down(bottom, poly, y0, y1, taper):
    """The raised underside: poly (on the bottom view) from the case down, tapering towards its own middle."""
    c = poly.envelope.centroid; from shapely.affinity import translate
    p = cs(translate(poly, -c.x, -c.y)).extrude(y0 - y1, scale_top=(taper, taper))
    m = np.column_stack([bottom.r, bottom.u, bottom.n, bottom.r * (c.x - bottom.u0) + bottom.u * (c.y - bottom.v0) + np.array([0, y0, 0])])
    return p.transform(m)
