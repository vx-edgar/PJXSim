# STEP -> triangle soup grouped by shell/solid. Output: JSON header line + float32 positions (mm) + uint32 indices per group.
# usage: python step2bin.py in.stp out.bin [vent area mm2]
# With a vent area: holes in a face smaller than that (vent slots, grilles, screw holes) are filled flush with the face.
# The hole walls left behind are hidden inside; build-panasonic-geometry.mjs leaves out what can't be seen.
import sys, json, struct, time
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_SHELL, TopAbs_SOLID, TopAbs_REVERSED
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.IFSelect import IFSelect_RetDone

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
BRepMesh_IncrementalMesh(shape, 0.6, False, 0.4, True)
t1 = time.time()

def faces_of(s):
    ex = TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        yield TopoDS.Face(ex.Current()); ex.Next()

groups = []
seen = set()
def add_group(s):
    P, I = [], []
    for f in faces_of(s):
        h = f.__hash__()
        if h in seen: continue
        seen.add(h)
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
