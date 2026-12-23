# Moving, turning and measuring

## Selecting

- **Click** an item in the view or in the **Scene** list to select it. Its settings appear in the inspector and it is tinted blue in the view.
- In the Scene list, **Shift-click** selects a range and **Ctrl/⌘-click** adds or removes one item.
- **Esc** clears the selection.
- Clicking a member of a **group** selects the whole group; a member of an **anchor** stays selectable on its own (see *Groups, copies, layers and options*).
- Locked items can't be clicked in the view, only in the Scene list.

## The Scene list

The **Scene** tab of the left panel lists everything in the project: surfaces and models, projectors (with their lumens), seats, measurements, groups, anchors and arrays.

- Type in **Filter by name** to find an item. The two menus under it show only one kind (**Everything**, surfaces, projectors…) or only one folder.
- The **arrow** on a group or array opens or closes it. Drag a row onto a group, anchor or array to put it inside.
- The **dot** on a row puts the item on a display layer. The **eye** switches the item on or off (H). A **lock** shows on a locked item; click it to unlock.
- **Double-click** a row to frame the item in the view.

## The action ring

Right-click in the view (without dragging) to open the action ring at the cursor: round buttons for the most common actions on what is under the mouse.

![The action ring](img/06-ring.jpg)

| Button | What it does |
|---|---|
| **Lock / Unlock** | Lock the item so it can't be clicked in the view, or unlock it |
| **Frame** | Zoom the view to it |
| **Duplicate** | Copy it in place (Ctrl/⌘ D) |
| **Delete** | Delete it |
| **View from projector** / **View from seat** / **View from person** | Look through that projector, from that seat, or through that person's eyes |
| **SOLO**, under the name | Only this projector shines; press it again to bring the others back |
| **Aim point…** | Aim the selected projector at this spot |
| **Add projector** | Add a projector aimed at this spot (on empty space or a surface) |
| **More…** | The full menu: lock all, unlock all, aim lock and more |

**SOLO** is also beside the projector's name at the top of the **More…** menu. While it is on, a note at the top of the view names the projector, with **Turn off solo**. Solo another projector to switch to it. It always isolates the one projector you right-clicked, also when that is a single copy inside an effector or a projector in a group. The view, the hover readout and the surface stats then count only that projector; the others stay in place and still cast shadows. Solo is not saved with the project, and the report always counts every projector.

The **+** next to a projector in the view opens the same ring for it.

## Tools

The tool bar under the view holds the tools, each with a key.

![The tool bar under the view](img/06-toolbar.jpg)

| Tool | Key | What it does |
|---|---|---|
| **Move** | M | Arrows move along one axis, squares move in a plane. |
| **Rotate** | R | Rings turn around one axis. |
| **Scale** | E | Boxes at the ends resize a surface along one axis (with Shift: all of it); the middle one resizes all of it. |
| **Anchor point** | P | Moves the point the item turns around, without moving the item. |
| **Select only** | V | Clicks select without showing handles. |
| **Measure** | T | Click two points to measure. |
| **Tape** | ⇧T | Pull a tape and leave a dotted guide where it ends. |

Clicking only selects; things move only with the handles, so nothing shifts by accident.

### Scale a surface

![Scale handles on a wall](img/06-scale.jpg)

Select a wall, a shape or an imported model and press **E**. Red is X, green is Y, blue is Z, always along the surface's own axes. The middle box grows the surface when you drag right or up, and shrinks it when you drag left or down.

- A drag changes only the direction of the handle you hold. Hold **Shift** to keep the proportions: the whole surface resizes. You can press or release Shift during the drag.
- **Keep proportions** under **Geometry** in the inspector is only for sizes you type there.
- The surface grows from its **anchor point**, which stays where it is.
- A label shows the scale in percent, the same number as **Scale X / Y / Z** in the inspector. After the drag, type a percentage and press **Enter**.
- With **Snap** on, the scale steps by 5 %.
- It works on one surface at a time. If the surface is in a group, pick it in the Scene list. Structures, motorized screens, doors and people have set sizes in the inspector instead.

### What clicks select

The dropdown in the tool bar is set to **Everything**. Pick a type, such as **Projectors**, and every projector is selected at once, in the view and in the Scene list, except hidden and locked ones. After that, clicks in the view select only that type, even when a wall stands in front of it or it sits in a group. A line under the dropdown shows that a type is chosen.

- **Effectors** and **Anchors and groups** have no body of their own: click anything that belongs to one.
- **All** selects every item of the chosen type again, after you selected something else.
- Back to **Everything** keeps what is selected and lets clicks select anything again.
- Parts of a component stay protected: double-click the component first to select inside it.

**World** handles follow the world axes; **Object** handles follow the item's own axes, which is easier for a turned projector.

**Blend** simulates edge blending in Brightness (see *Analysis modes › Blend*). **Clearance** checks the free space round every projector against its spec sheet (see *Projectors and lenses › Clearance check*).

## Exact values

- While dragging a handle, a label by the cursor shows the distance, angle or scale. Type a number and press **Enter** to move or turn by exactly that much, in the direction you dragged (like SketchUp).
- In the inspector, type a value and press Enter, use the arrow keys, turn the mouse wheel over the field, or drag a field's label sideways. Hold Shift for steps of 10, Ctrl/⌘ for steps of 0.1.
- The wheel over a number field changes only that value; the panel stays still. To scroll the panel, start the wheel over a label or empty space: it keeps scrolling even when fields pass under the mouse.
- **Position** and **Rotation** are in metres and degrees, Z up.

## Anchor point

Every item turns around its anchor point. Press **P** (or **Drag it** in the inspector) and drag the handles to move the point without moving the item, or type it under **Anchor point**.

![The anchor point caught on the corner of a wall](img/06-anchor.jpg)

- **The squares snap to objects:** drag a square, or the middle of the handles, and the point jumps onto the nearest corner, edge, middle of a side, projector body or lens, or tape guide. A green cross shows when it has caught one. The arrows stay on their own axis.
- **Exact distance:** as with Move, the distance shows by the cursor while you drag; let go (or just click an arrow), type the exact distance and press Enter.

**To centre** puts it in the middle of the item; **Reset** puts it back. A projector's anchor point is its lens nodal point, and **Reset** puts it back on the nodal point from the projector's model data (lens and body), for every projector.

## Snap

**Snap** (N) makes moves step by the snap distance and turns step by the snap angle; scaling steps by 5 %. Type the steps in the two fields next to it. Set the steps new projects start with in **Settings**.

## Duplicate, copy and paste

- Hold **Alt (⌥)** as you start dragging a move or rotate handle: a copy stays where it was and you carry on moving or turning the original.
- **A projector inside an anchor, group, structure or array:** a pop-up asks where its copy goes. **Keep inside** makes it part of the same one, so an array repeats it too. **Place in the scene** leaves it on its own. It asks for Duplicate, copy and paste, and at the end of an Alt-drag.
- **Ctrl/⌘ D** duplicates in place. The **Duplicate 1 m along** buttons in the inspector (+X, −X, +Y, −Y, +Z, −Z) copy 1 m along an axis, and Ctrl/⌘ D repeats the last one: press it again and again to make a row.
- **Ctrl/⌘ C**, **X** and **V** copy, cut and paste.
- **H** switches the selection on or off. Items switched off give no light, cast no shadow and are left out of stats and the report.
- **Delete** or **Backspace** deletes the selection. Undo brings it back.

## Measuring

Press **T** (or **Measure** in the tool bar) and click two points. The measurement stays in the scene and in the report.

The measure snaps to everything on the stage. Projectors come first: the **lens centre** (the beam start, the middle of the lens and the front of the lens), then the **body corners** and the **middle of every edge and side** of the case. Then the **+** where each projected image centre lands, and the **corners, edge middles and side middles of every model's and surface's bounding box** (with Corners on). The cursor is a small crosshair with a pick box; it jumps onto the point it snaps to and turns bright green. The status line under the view names what it snapped to.

![A measurement on the wall](img/06-measure.jpg)

- While measuring, the tool bar shows what the measure snaps to: **Corners**, **Object edges** and **Image edges** (the edges of projected images). The **second point** can be **Free** or locked to X, Y or Z. Locked, it stops level with the corner, edge or lens under the cursor.
- Each end remembers the point it was clicked on: a surface, a model, a projector or the **+** of an image centre. Move, turn or resize that object and the dimension grows, shrinks and follows at both ends (in the same undo step). An end in empty space or on a tape guide stays where it is. Typing a Start or End point frees that end.
- Move a measurement with the handles (**M**) to pull the whole line clear of the object. Both ends move together, the length stays the same, and the line keeps that distance while it follows the points it measures.
- Select a measurement to change it in the inspector: **Start** and **End** points, a **Text** (empty shows the distance), a **Note** on a second line, the **Text size** and the **Dimension colour** (**Use default** goes back to the colour set in Settings). A selected measurement draws thicker.

![A measurement in the inspector](img/06-measure-inspector.jpg)

## Tape and guides

Press **Shift + T** (or **Tape** in the tool bar) to mark a distance with a dotted guide, for example "the truss goes 2.5 m from this edge".

1. Click where the tape starts. It snaps to the same things as Measure.
2. Move the mouse the way you want to go. The box by the cursor shows the length so far.
3. Click where it ends, or **type the length and press Enter**. A number is in the unit you chose in Settings; you can also write the unit: `250cm`, `3 m`, `2500mm`, `8in`. A minus sign goes the other way.

![Pulling the tape from the edge of a wall](img/06-tape.jpg)

- **Start on an edge** and the tape leaves an **endless dotted line** beside that edge, at the distance you gave. Edges of projected images and other guides work too.
- **Start on a corner or any other point** and it leaves a **dotted line from there to a small +** where the tape ends. It works in empty space as well: with nothing under the cursor, the tape starts on the floor.
- Close to the X, Y or Z direction the tape goes straight along it and takes that colour (red, green, blue). The **Free / X / Y / Z** buttons in the tool bar hold it there.
- After a click the box stays open: type a length to correct the guide you just made.
- **Esc** drops a tape you started; Esc again leaves the tool.

![A guide line and a guide point](img/06-guides.jpg)

Guides sit in their own **Guides** folder in the Scene list: hide them all with its eye, or delete the folder to remove them. Measure and Tape snap to them. Select one to type a new distance, name it, change its colour or move it with the handles. Guides give no light and cast no shadow. They do show in the report pictures, so hide the folder first if you don't want them there. A guide stays where it is when you move the wall it was measured from.
