# Surfaces and models

## Simple surfaces

**Surface** in the tool strip adds a wall, floor, box, column, curved screen or dome in front of the view. The **Surfaces** tab of the library has the same shapes plus ready-made sets. Change their size in the inspector under **Geometry**.

## Importing a 3D model

**Model** in the tool strip imports OBJ, GLB / glTF, DAE, FBX and SKP files. You can also drop the file on the window.

After import a **size check** card appears. It shows the model's width, depth and height as read with the guessed units, next to a person, box or car. If it looks wrong (a building the size of a shoe), pick the units the file was drawn in. You can also type the model's **Position** and **Rotation** on the card before you **Confirm size**.

Each import goes into its own group, named after the file. Moving or turning the group carries every part of the model; parts that came in separately keep their own names inside it.

You can change the **File units** and **Up axis in the file** later in the inspector. Every model is stored inside the project once, even when you use it several times.

## Size and scale

Under **Geometry** every surface and model has sizes in metres and a **Scale** in percent. With **Keep proportions** ticked, changing one changes the others with it. Untick it to stretch one axis.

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

Structures are drawn plain grey, not coloured by the analysis, and they don't count as lit area in the numbers. They do block light, so their shadows show in the beams. **Wire** in the view bar draws them as wireframe. Move and turn them about any anchor point (P), group a projector with one to hang it there, and repeat them with Line, Circle or Symmetry like any surface.

## Placing

Type **Position** and **Rotation**, or use the handles (see *Moving, turning and measuring*). **Put on floor** rests the bottom on the floor; **Centre** moves it to the middle of the floor.

## Content on a surface

Under **Content**, pick a video or an image for the surface: your projection content, placed by the model's own texture coordinates (a model without them gets a flat mapping over its two largest sides). It shows only where a projector set to the **Surface content** test pattern lights the surface, in **Coverage** mode, with shadows; everywhere else the surface looks as usual.

Videos play muted and looped. The **Play / Pause** buttons at the top centre of the view stop or start each video everywhere it shows; with more than one video, **Play all / Pause all** under them does every video at once. A video is linked to the file, not stored in the project: the desktop app reopens it from its place on disk, and the browser keeps its own copy so it loads again by itself. On another computer or browser you pick it once more. Images are stored in the project.
