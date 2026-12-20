# Home and projects

## The Home page

The app opens on **Home**, sized to 60% of your screen. In the desktop app it is a window of its own: pick a project or a way to start, and the main window opens with it. Closing Home at start-up quits; the **Home** button brings it back later. The big **Continue** card shows the project you worked on last; press **Open** to pick it up where you left it. Below it, **Recent** lists your other projects with a picture of each, newest first. Click one to open it, or type in **Search** to find a project by name. The **×** on a project removes it from the list and from this browser's storage; files you saved are not touched.

**Start something new** offers:

- **Empty project**: a blank scene in metres.
- **From a preset**: a wall, curved screen, dome, room or building, with projectors placed for you.
- **Import a 3D model**: start from a 3D file (see *Surfaces and models*).
- **Open a project file**: open a `.pjx.json` project file.

Along the top right: **What's new** lists what changed in recent builds, **Check for updates** installs the latest build in the desktop app (the browser version is always the latest after a reload), and **User guide** (or F1) opens this guide. Go back to Home at any time with **Home** in the tool strip. You can also drop a model or a project file anywhere on the window.

## Saving

Your work is kept in this browser automatically, a moment after every change. That is what the recent list shows.

To move a project to another computer, or to keep a copy, press **Save** (Ctrl/⌘ S). It downloads one `.pjx.json` file with everything in it, imported models included. **Open** brings it back.

## Exporting to other 3D apps

**Export** in the tool strip saves what the view shows as a 3D file for other software: surfaces and imported models, each projector's body and lens, and, if you tick **Include projector beams**, each beam as a see-through pyramid from the lens to the image corners. Hidden items and other design options are left out. Every item keeps its name, and your groups, anchors, arrays and display layers come along wherever the format can hold them: each projector becomes a group holding its body, lens and beam.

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

Analysis colours (coverage, brightness, pixel size) and content images are not exported: the files hold the geometry and plain colours.

## Versions

**Versions** lists automatic snapshots of the project. **Restore** goes back to one; the state you leave is kept as a version too, so nothing is lost.

## Undo

Every change is one undo step: Ctrl/⌘ Z to undo, Ctrl/⌘ ⇧ Z (or Ctrl Y) to redo. A drag or a slider counts as one step.
