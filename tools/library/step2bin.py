# STEP -> triangle soup grouped by shell/solid. Output: JSON header line + float32 positions (mm) + uint32 indices per group.
# usage: python step2bin.py in.stp out.bin [vent area mm2] [--fine]
# --fine: rounder curves (0.1 mm off at most), and faces that came out wrong (their holes ignored) meshed again on their own.
# With a vent area: holes in a face smaller than that (vent slots, grilles, screw holes) are filled flush with the face.
# The hole walls left behind are hidden inside; build-panasonic-geometry.mjs leaves out what can't be seen.
import os, sys, json, struct, time
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_SHELL, TopAbs_SOLID, TopAbs_REVERSED
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.IFSelect import IFSelect_RetDone

FINE = '--fine' in sys.argv
if FINE: sys.argv.remove('--fine')
COARSE = tuple(map(float, os.environ['MESH'].split(','))) if 'MESH' in os.environ else None  # MESH=0.3,0.3: for a file the fine setting never ends on
if COARSE: COARSE = (COARSE[0], False, COARSE[1], True)
t = time.time()
if sys.argv[1].endswith('.brep'):  # a cached read (BRepTools.Write_s of a STEP's shape): much quicker to load
    from OCP.BRepTools import BRepTools
    from OCP.BRep import BRep_Builder
    from OCP.TopoDS import TopoDS_Shape
    shape = TopoDS_Shape(); BRepTools.Read_s(shape, sys.argv[1], BRep_Builder())
else:
    r = STEPControl_Reader()
    assert r.ReadFile(sys.argv[1]) == IFSelect_RetDone
    r.TransferRoots()
    shape = r.OneShape()
if len(sys.argv) > 3:  # fill vent holes smaller than this many mm2 flush with their face
    from OCP.ShapeUpgrade import ShapeUpgrade_RemoveInternalWires
    ru = ShapeUpgrade_RemoveInternalWires(shape); ru.MinArea = float(sys.argv[3]); ru.RemoveFaceMode = False; ru.Perform()
    shape = ru.GetResult()
    print('vent holes filled', ru.RemovedWires().Size(), file=sys.stderr)
BRepMesh_IncrementalMesh(shape, *((COARSE or (0.1, False, 0.25, True)) if FINE else (0.6, False, 0.4, True)))
t1 = time.time()
print('read', int(t1 - t), 's', file=sys.stderr, flush=True)

def faces_of(s):
    ex = TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        yield TopoDS.Face(ex.Current()); ex.Next()

def area_of(tri):
    n = np.array([(p.X(), p.Y(), p.Z()) for p in (tri.Node(i) for i in range(1, tri.NbNodes() + 1))])
    t = np.array([tri.Triangle(i).Get() for i in range(1, tri.NbTriangles() + 1)]) - 1
    return np.linalg.norm(np.cross(n[t[:, 1]] - n[t[:, 0]], n[t[:, 2]] - n[t[:, 0]]), axis=1).sum() / 2

if FINE:  # a face whose mesh is not as big as the face itself
    import numpy as np
    from OCP.BRepGProp import BRepGProp
    from OCP.BRepTools import BRepTools
    from OCP.GProp import GProp_GProps
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Copy
    import signal
    def hangs(f, lin, ang):  # some faces never end: tried first in a copy of this program that stops after 8 s
        pid = os.fork()
        if not pid:
            signal.signal(signal.SIGALRM, signal.SIG_DFL); signal.alarm(8)
            c = TopoDS.Face(BRepBuilderAPI_Copy(f, True, False).Shape()); BRepTools.Clean_s(c, True); BRepMesh_IncrementalMesh(c, lin, False, ang, False)
            os._exit(0)
        return os.waitpid(pid, 0)[1] != 0
    fixed = {}
    for f in faces_of(shape):
        tri = BRep_Tool.Triangulation_s(f, TopLoc_Location())
        g = GProp_GProps(); BRepGProp.SurfaceProperties_s(f, g); true = abs(g.Mass())
        if true < 20: continue
        off = abs((area_of(tri) if tri and tri.NbTriangles() else 0) - true) / true
        if off < 0.03: continue
        was = off
        for lin, ang in ((0.1, 0.3), (0.1, 0.25), (0.03, 0.2), (0.3, 0.35), (0.6, 0.4), (1.5, 0.5)):  # which one works is luck
            if hangs(f, lin, ang): break
            c = TopoDS.Face(BRepBuilderAPI_Copy(f, True, False).Shape()); BRepTools.Clean_s(c, True); BRepMesh_IncrementalMesh(c, lin, False, ang, True)
            t2 = BRep_Tool.Triangulation_s(c, TopLoc_Location())
            now = abs(area_of(t2) - true) / true if t2 and t2.NbTriangles() else 9
            if now < off: fixed[f.__hash__()], off = c, now
            if off < 0.01: break
        print('face', round(true), 'mm2 was', round(100 * was), '% off, now', round(100 * off), file=sys.stderr)

groups = []
seen = set()
def add_group(s):
    P, I = [], []
    for f in faces_of(s):
        h = f.__hash__()
        if h in seen: continue
        seen.add(h)
        if FINE: f = fixed.get(h, f)
        loc = TopLoc_Location()
        tri = BRep_Tool.Triangulation_s(f, loc)
        if tri is None: continue
        tr = loc.Transformation()
        o = len(P) // 3
        for i in range(1, tri.NbNodes() + 1):
            p = tri.Node(i).Transformed(tr); P += [p.X(), p.Y(), p.Z()]
        rev = f.Orientation() == TopAbs_REVERSED
        for i in range(1, tri.NbTriangles() + 1):
            a, b, c = tri.Triangle(i).Get()
            I += [o + a - 1, o + c - 1, o + b - 1] if rev else [o + a - 1, o + b - 1, o + c - 1]
    if I: groups.append((P, I))

# group by solid, then by leftover shells, then leftover faces
for kind in (TopAbs_SOLID, TopAbs_SHELL):
    ex = TopExp_Explorer(shape, kind)
    while ex.More():
        add_group(ex.Current()); ex.Next()
add_group(shape)
hdr = {'groups': [[len(P) // 3, len(I) // 3] for P, I in groups], 'readMs': int((t1 - t) * 1000), 'totalMs': int((time.time() - t) * 1000)}
with open(sys.argv[2], 'wb') as f:
    h = json.dumps(hdr).encode() + b'\n'
    f.write(h)
    for P, I in groups:
        f.write(struct.pack('<%df' % len(P), *P)); f.write(struct.pack('<%dI' % len(I), *I))
print(json.dumps({k: hdr[k] for k in ('readMs', 'totalMs')}), len(groups), sum(g[1] for g in hdr['groups']))
