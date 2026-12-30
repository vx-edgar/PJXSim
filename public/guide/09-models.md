# 3D models

Bring in the real building, set or object.

## Import a model

**What it is for:** projecting on your own 3D file: **OBJ**, **GLB / glTF**, **DAE** (Collada), **FBX** or **SKP** (SketchUp).

**How to use it**

1. Press **Add › Model** and pick the file, or drop it on the window.
2. Check its size on the card that opens: a person, box or car stands beside it (2).
3. If it is far too big or small, pick the **Units** the file was drawn in (1): mm, cm, m, inch or ft.
4. Press **Confirm size** (3).

![The size check after an import](img/09-size-check.jpg)

You can also type the model's **Position** and **Rotation** on the card.

## Work with a model's parts

**What it is for:** giving one façade its own content, or switching off a part you don't need, or turning only the windows to glass.

**How to use it:** each import goes into a group named after the file. Click it to move everything together; **double-click** it to go inside, then click one part to work on that part alone. **Shift-click** adds more parts, **Esc** goes back out. See [Edit inside a group](21-groups-and-anchors.md#edit-inside-a-group).

To pick parts of several models without opening each one:

1. At the bottom of the left panel, change **Everything** to **Model parts** (1).
2. Click a part. **Shift-click** more parts to add them; Shift-click one again to let it go. On an iPad, just tap them. Dragging still turns the view.
3. Change them together in the inspector, for example **Material › Glass** (2). See [Glass](08-surfaces.md#glass).
4. Go back to **Everything** when you are done.

![Windows of a model picked with Shift-click and turned to glass](img/09-parts.jpg)

A model of more than 200 parts is one item in the Scene list. A part you click is taken out of it and gets a line of its own there; **Undo** puts it back. Only what the 3D file names as a separate part can be picked: if the windows are one part with the wall, split them in your 3D program first.

## Fix the size or direction later

**What it is for:** a model that came in tiny, huge or lying on its side.

**How to use it:** select it and change **File units** or **Up axis in the file** in the inspector. **Size reference** stands a person, box or car beside it. Or type a real size under **Geometry**.

![The sizes of an imported model](img/09-fields.jpg)

## Big models

**What it is for:** working with a big or very detailed model as if it were a small one.

**How to use it:** nothing to switch on. ([Simplify](04-moving-around.md#simplify) in the view bar turns it off.) Just after a model loads, the app makes a lighter copy of it in the background. While you orbit, pan, zoom or drag, you see that copy; when you stop, or hold still for a moment, the full model is back.

![The same building while the view turns, and once it stops](img/09-light-copy.jpg)

Surface stats, reports, saved pictures and 3D exports always use the full model.

## Good to know

- Keep models light: the venue's surfaces are enough. Furniture and small detail slow the view without changing the plan.
- **GLB is the easiest file type:** the smallest file, the fastest to open, and it arrives at the right size. An OBJ file does not say its unit, so check the size.
- A .gltf with a separate .bin file can't be opened: export it as GLB, one file with everything in it.
- A very detailed model, such as a site with a million parts, looks rougher while you move and may show gaps between its parts. They close when you stop.
- If an SKP file won't load, export a DAE or GLB from SketchUp instead.
- A model is stored in the project once, even when you use it several times, and travels inside the saved file.
- To send the scene the other way, see [Export to other 3D apps](27-csv-and-3d-export.md#export-to-other-3d-apps).
