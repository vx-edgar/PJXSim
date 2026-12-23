# Home and projects

## The Home page

The app opens on **Home**, a window sized to 60% of your screen. In the desktop app it is a window of its own: pick a project or a way to start, and the main window opens with it. Closing Home at start-up quits the app. The **Home** button at the left of the tool strip brings it back at any time.

![The Home page](img/02-home.jpg)

- **Continue**: the big card shows the project you worked on last. Press **Open** to pick it up where you left it.
- **Recent**: your other projects, newest first, each with a picture. Click one to open it. Type in **Search** to find a project by name. The **×** on a project removes it from the list and from this browser's storage; files you saved are not touched.
- **Duplicate**: on the big card, or the copy button that shows when you point at a project under **Recent**. It makes a separate copy with everything in it, named “… copy” and listed first; change it freely, the original stays as it is. Undo steps and earlier versions stay with the original. Rename the copy at the top of the window once it is open.
- **Start something new**:
  - **Empty project**: a blank scene in metres. Add surfaces, models and projectors from the tool strip.
  - **From a preset**: a flat wall, curved screen, dome, room or building, with projectors placed and blended for you (see below).
  - **Import a 3D model**: start from a 3D file (see *Surfaces and models*).
  - **Open a project file**: open a `.pjx` file saved with **Save**, for example from another computer.
- Along the top right: **What's new** lists what changed in recent builds, **Check for updates** installs the newest build in the desktop app (the browser version is always the newest after a reload), and **User guide** (F1) opens this guide.

You can also drop a 3D model or a project file anywhere on the window.

## Starting from a preset

**From a preset** opens the **New from a preset** window with five shapes. Each one comes in at a typical size; type your own.

| Preset | Sizes you type | What you get |
|---|---|---|
| **Flat wall** | Width, height | One wall, 10 × 4 m to start |
| **Curved screen** | Radius, arc angle, height | An arc of a cylinder, seen from inside |
| **Dome** | Radius | A half sphere, seen from inside |
| **Room** | Width, depth, height | Four walls and a floor |
| **Building** | Width, depth, height | A block seen from outside, on a large ground |

![The preset window](img/01-preset.jpg)

With **Place projectors for me** ticked, choose the **Projector**, its **Lens**, **How many** and the **Blend overlap** in percent. For a curved screen, dome or room you can also choose the **Arrangement**: *In a row* or *In a ring*. PJX Sim puts each projector at the distance its lens needs, at mid zoom, aimed at the surface, and warns you when the lens can't reach. Untick **Place projectors for me** to start with the surface only. **Create project** makes it.

## Saving

Your work is kept in this browser (or the desktop app) automatically, a moment after every change. That is what the **Recent** list on Home shows. Nothing is sent to a server.

To move a project to another computer, or to keep a copy, press **Save** (Ctrl/⌘ S). It downloads one `.pjx` file with everything in it, imported models and images included. Older `.pjx.json` files open too. In the preview installed as an app from Claude, **Save** writes the `.pjx` into your Downloads folder once you allow it to use files; in the preview inside Claude it can only save `.pjx.json`, which opens the same. With the desktop app installed, `.pjx` files show the PJX Sim icon and open with a double-click. **Open** (or **Open a project file** on Home) brings it back. Opening a file replaces what is on screen; the project you were working on stays in the Recent list.

Videos are not stored in the file, only linked (see *Content on a surface*).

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

**Versions** in the tool strip lists automatic snapshots of the project, with the time and the last change before each one. The browser keeps the last 20 saves. **Restore** goes back to one; the state you leave is kept as a version first, so nothing is lost, and restoring is a normal edit that you can undo.

![Earlier versions](img/02-versions.jpg)

## Undo

Every change is one undo step: **Ctrl/⌘ Z** undoes, **Ctrl/⌘ ⇧ Z** (or Ctrl Y) redoes. The arrows in the title bar do the same. A whole drag, or a whole slider move, counts as one step.

## Renaming a project

Click the project name at the top left of the title bar and type. The name is used in the Recent list, on the report and in the names of saved files.
