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
| **Dome** | A half sphere, seen from inside, whole or a slice of it | Radius, slice |
| **Sphere** | A full ball resting on the floor, seen from outside | Radius |
| **Motorized screen** | A roll-up screen with its border and case | Catalogue sizes |

![The Surface menu](img/04-surface-menu.jpg)

The **Surfaces** tab of the **Library** has the same shapes plus **ready-made sets**: a 10 × 4 m screen wall, a 120° curved screen, an 8 m dome, a room (four walls and a floor) and a building block. Click one to add it. Click a red heading, such as **Shapes**, to fold that part away or open it again.

## Slice a dome

Select the dome and type **Slice** in the inspector, under Geometry. It cuts the dome like a pie, seen from above: 360° is the whole dome, 180° half and 90° a quarter. The slice keeps its height and opens to the front; turn it with **Rotation Z**. Pictures and videos on the dome fill the slice that is left. Coverage, shadows, the figures and the report count only that slice.

![A dome sliced to 180°](img/04-dome-slice.jpg)

## A room

Click **Room** under Ready-made sets in the Library. The four walls and the floor hang from one anchor; with that anchor selected, the inspector shows the room's **Length**, **Depth** and **Wall height**. Type a new size at any time: the floor and walls resize and stay joined, wherever the room stands and however it is turned.

![A room with an open door, its sizes in the inspector](img/04-room.jpg)

**Accepts light** has a tick for each wall and the floor. Untick one for a wall that shouldn't be projected on, such as a black drape or glass. No light or shadow shows on it, it turns plain dark, and the coverage, brightness and pixel figures and the report leave it out. It still blocks light. Every other surface has the same tick under its name.

### The door

Tick **Door** in the room's inspector and a door stands open at 45° in the front wall, 0.9 × 2.1 m. It cuts a real opening, and light passes through it. Its properties are right below the tick: **In wall** moves it to another wall, **From the wall's middle** slides it along, and **Open by** is the angle of the leaf. Two ticks swap the hinge side and the side it opens to. You can also drag the door in the view. Untick **Door** to close the wall again; its settings are kept. The door stays in its wall when the room changes size.

## Motorized screens

Under **Motorized screens** in the Library, open a maker and click a size:

- **Projecta Elpro Concept**: 1.8 to 4 m wide, and **Elpro Large Electrol**: 4 to 5 m wide.
- **Elite Screens Saker Tab-Tension**: 84″ to 180″, with the black drop on top.
- **Da-Lite Motorized Scenic Roller**: 4.3 to 9.1 m wide, for stages.

![Motorized screens in the Library](img/04-screens.jpg)

The screen comes in lowered, 1 m above the floor, with its black border, case and bottom bar. Only the white area takes light and counts in the figures. **Screen size** in the inspector switches to any other size, and the text under it gives the image area, the case length and the height of the case. Sizes come from the makers' sheets, linked under each list. Da-Lite doesn't publish the thickness of the roller, so it is drawn at 25 cm. Check the current sheet before you order.

## People

**Library › People** has a man, a woman and a child, each standing or seated. Use them to see where people can stand without shading the image, and what they see from there.

- **Shadows**: a person blocks projector light like any object. The light that lands on them tints them. A person in the beam doesn't move the + or the throw distance, and is not counted in the coverage, brightness and pixel figures.
- **Figure**, **Pose** and **Height** in the inspector change who it is. A seated figure has its feet on the floor; the inspector shows how high the seat is, so you can put a box or a chair under it.
- **View from this person** puts the camera at their eyes, looking the way they face. **W A S D** look around, and a click goes back. The right-click ring, **Seat** in the view bar and the pane lists of the split view have it too.
- **Detail**: the app decides. Close up you see faces and cloth; as people get smaller on screen they are drawn with fewer details, so many of them don't slow the view.

For an audience, select one person and use **Line** or **Circle** in the tool strip.

![People in front of a screen, and their shadows](img/04-people.jpg)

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

Under **Content**, pick a video (**Choose a video…**) or an image (**Choose an image…**) for the surface: your show content, placed by the UV map made for the model in your 3D app. OBJ, GLB / glTF, DAE and FBX files bring their UVs along. A SketchUp face brings them when it is painted with a texture; position that texture in SketchUp to lay out the map. UVs beyond 0 to 1 repeat the picture. A model with no UV map gets a flat mapping over its two largest sides.

To put one picture on a whole model, select the model's group and use **Content** there: every part takes the same image, video or pattern, each part showing its own piece of the UV map.

Content shows only where a projector set to the **Surface content** test pattern lights the surface, in **Coverage** mode, with shadows. Everywhere else the surface looks as usual. That way you see your real content as the audience would: cut by shadows, and only where light reaches.

![Surface content shown by a projector](img/04-content.jpg)

Or click **Test pattern** under Content and pick one from the panel of thumbnails: Grid, Checkerboard, Colour bars, Full white, a **UV map**, or the animated **Scan grid**, **Diagonal scan** and **Radar**. It is drawn at the surface's own width and height, so the grid cells stay square and Scan grid shows the surface's name and size (for example 10.00 × 4.00 m). Scan grid, Diagonal scan and Radar have a **Colour**. The UV maps follow the model's own UVs, so stretched, mirrored or turned cells show where a model's UVs need work. Choosing a video or image replaces it.

![Scan grid as a wall's own content, lit by two projectors on Surface content](img/04-content-pattern.jpg)

Videos play muted and on a loop. **Play / Pause** buttons float at the top centre of the view, one per video; they stop or start that video everywhere it shows. With more than one video, **Play all / Pause all** under them do every video at once.

A video is linked to its file, not stored in the project. The desktop app opens it again from its place on disk, and the browser keeps its own copy so it loads again by itself. On another computer or browser, pick it once more. Images are stored in the project. **Replace…** picks another file, **Remove** takes it off.
