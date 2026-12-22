# Surfaces and models

Surfaces are what the light lands on: walls, floors, screens, domes, buildings and any 3D model you import. Every surface takes part in the analysis and casts shadows on the others.

## Simple surfaces

**Surface** in the tool strip opens a menu of simple shapes, added in front of the view:

| Shape | What it is | Sizes |
|---|---|---|
| **Wall** | A flat vertical rectangle | Width, height |
| **Floor** | A flat rectangle lying down | Width, depth |
| **Box** | A box with six faces | Width, height, depth |
| **Column** | A round column | Radius, height |
| **Curved screen** | An arc of a cylinder, seen from inside | Radius, arc, height |
| **Dome** | A half sphere, seen from inside | Radius |
| **Sphere** | A full ball resting on the floor, seen from outside | Radius |

![The Surface menu](img/04-surface-menu.jpg)

The **Surfaces** tab of the **Library** has the same shapes plus **ready-made sets**: a 10 × 4 m screen wall, a 120° curved screen, an 8 m dome, a room (four walls and a floor) and a building block. Click one to add it.

## Importing a 3D model

**Model** in the tool strip imports **OBJ**, **GLB / glTF**, **DAE** (Collada), **FBX** and **SKP** (SketchUp) files. You can also drop the file on the window, or start from **Import a 3D model** on Home.

After the import a **size check** card appears. It shows the model's width, depth and height as read with the guessed units, standing next to a person, box or car (**Compare with**). If it looks wrong, a building the size of a shoe for example, pick the **Units** the file was drawn in: mm, cm, m, inch or ft. In the picture the stage was drawn in centimetres but read as millimetres, so it came in at 1.2 m wide: picking cm fixes it. You can also type the model's **Position** and **Rotation** on the card. **Confirm size** keeps it and removes the reference.

![The size check after an import](img/04-size-check.jpg)

Each import goes into its own group, named after the file. Moving or turning the group carries every part of the model; parts that came in separately keep their own names inside it, so you can select one part (a single façade, say) and give it its own content.

A model is stored inside the project once, even when you use it several times, and it travels inside the saved project file.

**Tips for models**

- Keep models light: the venue's surfaces are enough; furniture and small detail slow the view without changing the plan.
- SketchUp files: if an SKP won't load, export a DAE or GLB from SketchUp instead.
- If the model lies on its side, change **Up axis in the file** in the inspector.

## Structures: truss and scaffold

The Library's Surfaces tab has five **Structures** at rental-stock sizes. Use them to show where projectors really sit.

Projectors and other structures can hang from a structure: set **Child of** to the truss (or drag them onto it in the scene list). Moving or turning the structure takes them along; deleting it keeps them where they are.

- **Truss line**: horizontal 30 cm square truss (Prolyte H30V, Global Truss F34, Eurotruss FD34 class). Type a **Length**: it snaps to 0.25 m steps and is built from the fewest stocked pieces (4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25 m). **Hang height** is the underside of the truss above the floor.
- **Corner block**: a 30 cm box corner (dado) with a truss arm out of each side you give a length: **Right**, **Left**, **Front**, **Back** (0 = none). Two arms make a right-angle corner, three a T, four a cross. Arms use the same stocked lengths.
- **Truss circle**: type the outer **Diameter**. Only 2, 3, 4, 5, 6, 7, 8 and 10 m are kept; any other value snaps to the nearest. **Parts** shows the split (2 m: 2 × 180°; 3 and 4 m: 4 × 90°; 5 to 8 m: 8 × 45°; 10 m: 12 × 30°). 3 m also comes as 8 parts and 6 m as 12.
- **Truss tower**: an upright on a **Square** (0.6, 0.8, 1.0 m) or **Round** (0.71 m) base plate.
- **Square truss**: a hung rectangle with a 2-way corner block on each corner. **Width** and **Depth** are outside sizes, corner blocks included; a typed size snaps to the nearest one you can build (2 × 0.29 m blocks + a straight run on 0.25 m steps, e.g. 6 m → 6.08 m).
- **Goal post**: two uprights on base plates, a 2-way corner block on each, and a beam. **Span** is the beam and **Upright** each leg, both built from stocked pieces.
- **Layher tower**: a Layher Allround scaffold tower. **W** and **D** are the ledger sizes (0.73 to 3.07 m), **H** goes in 0.5 m steps (one rosette every 0.5 m), and **Wall width** repeats bays of width W side by side to build a scaffold wall (it snaps to whole bays; one bay is a tower). **Platform levels** takes a list such as `2, 4`. Each level sits on a 0.5 m step and leaves 1 m above it for the guardrail. Heights count from the top of the base jacks, 0.2 m above the floor. **Deck width** is 0.32 or 0.61 m.

A typed value that isn't stocked never stays: the field snaps and a note says what it became. **Pieces** lists what the structure is built from. These are catalogue sizes for planning, with no weights or load check: a rigger signs the structure off.

Structures are drawn plain grey, not coloured by the analysis, and they don't count as lit area in the numbers. They do block light, so their shadows show in the beams. **Wire** in the view bar draws them, and the projector bodies, as wireframe. Move and turn them about any anchor point (P), group a projector with one to hang it there, and repeat them with Line, Circle or Symmetry like any surface.

## A surface in the inspector

Select a surface or a model to see it in the inspector.

![A surface in the inspector](img/04-surface.jpg)

- **Name**: used in the Scene list, labels and the report.
- **Position** and **Rotation**: where it is (metres, Z up) and how it is turned (degrees). **Put on floor** rests its bottom on the floor; **Centre** moves it to the middle of the floor.
- **Geometry**: its sizes in metres and a **Scale X / Y / Z** in percent. With **Keep proportions** ticked, changing one size changes the others with it; untick it to stretch one axis. A curved screen also has its **Arc** in degrees, a column, dome or sphere its **Radius**.
- **File units** and **Up axis in the file** (models only): the units and up direction the file was drawn in. Change them if the model came in at the wrong size or lying down. **Size reference** stands a person, box or car beside it.
- **Content**: an image or video placed on the surface (see below).
- **Anchor point**: the point it turns around (see *Moving, turning and measuring*).
- **Placement**: its display **Layer**, the design **Option** it belongs to (or every option), and the group, anchor or array it sits in (**Child of**).
- **On**, **Frame**, **Delete** at the bottom: switch it off (no light, no shadow, left out of stats and the report), zoom the view to it, or delete it.

## Content on a surface

Under **Content**, pick a video (**Choose a video…**) or an image (**Choose an image…**) for the surface: your show content, placed by the model's own texture coordinates. A model without texture coordinates gets a flat mapping over its two largest sides.

Content shows only where a projector set to the **Surface content** test pattern lights the surface, in **Coverage** mode, with shadows. Everywhere else the surface looks as usual. That way you see your real content as the audience would: cut by shadows, and only where light reaches.

![Surface content shown by a projector](img/04-content.jpg)

Or click **Test pattern** under Content and pick one from the panel of thumbnails: Grid, Checkerboard, Colour bars, Full white, a **UV map**, or the animated **Scan grid**, **Diagonal scan** and **Radar**. It is drawn at the surface's own width and height, so the grid cells stay square and Scan grid shows the surface's name and size (for example 10.00 × 4.00 m). Scan grid, Diagonal scan and Radar have a **Colour**. The UV maps follow the model's own UVs, so stretched, mirrored or turned cells show where a model's UVs need work. Choosing a video or image replaces it.

![Scan grid as a wall's own content, lit by two projectors on Surface content](img/04-content-pattern.jpg)

Videos play muted and on a loop. **Play / Pause** buttons float at the top centre of the view, one per video; they stop or start that video everywhere it shows. With more than one video, **Play all / Pause all** under them do every video at once.

A video is linked to its file, not stored in the project. The desktop app opens it again from its place on disk, and the browser keeps its own copy so it loads again by itself. On another computer or browser, pick it once more. Images are stored in the project. **Replace…** picks another file, **Remove** takes it off.
