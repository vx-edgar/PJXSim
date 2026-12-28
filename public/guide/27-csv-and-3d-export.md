# CSV and 3D export

## CSV

**What it is for:** a hire list, or every projector setting in a spreadsheet.

**How to use it**

1. Press **File › Report**.
2. Press the small arrow beside **Open report**: **Projectors as CSV**, **Structures as CSV** for truss and scaffold pieces, or **Cameras as CSV** for the calibration cameras.

There is one row per switched-on projector of the active design option, live copies included, and a list of how many of each projector and lens below them. A row holds the option, name, brand, model, lens, lumens, resolution, position (metres, Z up), pan, tilt and roll, throw ratio, lens shift and its limits, throw distance, image size, pixel size, lux and contrast at the image centre (estimates), group, test pattern, colour and ambient light.

## Export to other 3D apps

**What it is for:** handing the stage to CAD, SketchUp, 3ds Max, Blender, Unreal or Unity.

**How to use it**

1. Press **File › Export 3D**. The formats open under it.
2. Tick **Include projector beams** to add each beam as a see-through pyramid.
3. Pick a format.

![The Export menu](img/27-export.jpg)

| Format | Opens in | Notes |
|---|---|---|
| SketchUp (.skp) | SketchUp 2021 and later | Groups nest as in the scene, display layers become tags, flat areas as single faces |
| AutoCAD DXF (.dxf) | AutoCAD, Vectorworks, Rhino, BricsCAD | Millimetres, Z up, on your display layers (DXF has no groups) |
| FBX (.fbx) | 3ds Max, Maya, Cinema 4D, Blender, Unreal, Unity | Groups as a hierarchy, display layers as FBX layers, 1 unit = 1 m |
| OBJ (.obj) | Almost any 3D app | Flat: each object is named with its groups; no colours |
| COLLADA (.dae) | SketchUp, Vectorworks, Blender 4 | Groups as nested nodes, display layers as layers (SketchUp tags), colours |
| STL (.stl) | CAD and 3D printing | Geometry only, Z up: no names, groups or layers |
| glTF binary (.glb) | Web viewers, Blender, Unreal, Unity | Groups as nested nodes with colours; layer names in each node's extras |

**DWG:** AutoCAD's own DWG format is closed and can only be written by Autodesk-licensed software. Export DXF, open it in AutoCAD and use Save As → DWG.

It saves what the view shows, at real size: surfaces, models, and each projector's body and lens. Every item keeps its name. Hidden items and other design options are left out. Analysis colours and content images are not exported.
