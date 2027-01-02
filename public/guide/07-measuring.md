# Measuring and guides

## Measure

**What it is for:** dimensions that stay on the stage and in the report, and follow the objects they measure.

**How to use it**

1. Press **T**, or **Measure** in the tool bar.
2. Click two points. The cursor jumps to corners, edges and lenses and turns green when it has caught one; the line under the view names it.
3. Press **V** when you are done.

![A width and a height measured on a wall](img/07-measure.jpg)

**On an iPad,** with a finger or the Pencil:

1. Press **Measure**.
2. Press on the start, **slide** to the end and **lift**. The magnifier shows the point under your finger, what it has caught and the length so far. Two taps, one on each end, work too.
3. To correct an end, drag its round **grip**. The grips also come back when you select a dimension later.
4. Two fingers move and zoom the view at any time. Press **Measure** again to turn the view with one finger.

![Measuring with a finger on an iPad](img/07-ipad-measure.jpg)

- It snaps to projectors first (the lens centre, then the corners and sides of the case), then to the **+** of each image, and to the corners, edges and middles of every surface and model.
- The tool bar shows switches for **Corners**, **Object edges** and **Image edges**, and lets you lock the second point to **X**, **Y** or **Z**. In Modern on an iPad the switches are in the **Snap to** list.
- Locked to an axis, the mouse can still leave the line. Move it to a corner, an edge, a lens or a face anywhere: the line stays straight and its end stops level with what you touch. A dotted line joins the two, and the line under the view names the reference.
- Each end remembers its point. Move, turn or resize the object and the dimension follows. An end in empty space or on a guide stays where it is.

![The height of a wall, locked to Z, taken from the corner of a box beside it](img/07-level.jpg)

### Change a dimension

Select it. In the inspector you can type the **Start** and **End** points (this frees that end), a **Text** instead of the distance, a **Note** on a second line, the **Text size** and the **Dimension colour**. Move it with the handles (**M**) to pull the line clear of the object; the length stays the same and it keeps following.

The text and arrows stay the same size on screen at any zoom. **Text size** is in pixels. Set the size for all of them under **Settings › Look › Dimensions**; a dimension with a size of its own keeps it.

![A dimension in the inspector](img/07-measure-fields.jpg)

### Hide all dimensions

**What it is for:** a clean look at the stage, without losing what you hid on purpose.

**How to use it:** press **Alt + D** (**⌥ D** on a Mac), or **Dims** in the view bar; in the Modern look on the iPad it is **Dimensions** in the **Show** list. Press it again and they come back, except the ones you hid with their eye in the Scene list.

- Tape guides stay. Hide those with the eye of their folder.
- Reports, share previews and exported pictures keep their dimensions. To leave one out of the report, hide it in the Scene list.
- Drawing a new dimension, or opening another project, turns them on again.

![The same stage with its dimensions hidden](img/07-hidden.jpg)

## Automatic dimension

**What it is for:** all the usual dimensions of a stage in one press, kept up to date while you work.

**How to use it**

1. Press **Automatic dimension** in the tool bar. In the Modern look it is also in the **Arrange** list, and on an iPad only there.
2. Pick one of the two sets:
   - **Relative dimension** measures the screens, and each projector from its screen and its neighbour.
   - **From origin** measures each lens tip from the origin (0, 0, 0), along X, Y and Z. Its lines are fuchsia pink; change that under **Settings › Look › Dimensions**.
3. Press it again after you add a projector or a surface: the new one is measured too, and the dimensions of what you deleted are gone.
4. To measure only some things, select them first: surfaces, projectors or a group. Then pick **Relative, only selected** or **From origin, only selected**. The dimensions of everything else stay as they are.

![A raised screen and a row of three projectors, measured in one press](img/07-auto-relative.jpg)

| What | Relative dimension shows |
| --- | --- |
| Screen | width, height and the clearance from the ground when it is raised |
| Curved screen | width, arc length, degrees of curvature, height, clearance |
| Dome and sphere | radius (R), diameter (Ø), height, clearance |
| Projector | distance to its screen along the beam, lens height from the ground, and the distance from lens to lens in a row |

![The width, arc length and degrees of a curved screen](img/07-auto-curved.jpg)

- All of them stand in the **Automatic dimension** group of the Scene list, each set in a folder of its own. **From origin** has a folder for each projector.
- They follow the stage by themselves when you move, turn or resize something. Press the button only for what is new.
- A colour, a text or a place you gave one of them stays when you press again.
- An imported model is measured as a whole, also when it came in parts: its width, height and clearance, under the name of its group. A part you moved away is measured by itself.
- A floor, a box, a column, a model or the wall of a room is measured only when a projector points at it, or when you select it and use **Relative, only selected**.
- One **Undo** takes the whole press back. **Dims** hides them like every dimension.

![The lens tips of three projectors measured from the origin, a folder for each](img/07-auto-origin.jpg)

![Only the selected projector is measured](img/07-auto-selected.jpg)

## Angle

**What it is for:** the degrees between two sides: two walls, a tilted projector, a slope. It works like the Protractor in SketchUp.

**How to use it**

1. Press **Angle** in the tool bar. A protractor lies on whatever is under the mouse.
2. Click the **corner** of the angle.
3. Click a point on the **first side**.
4. Click a point on the **second side**, or **type the degrees and press Enter**. A slope such as `1:12` works too. A minus sign goes the other way.

![Measuring the angle between two walls with the protractor](img/07-angle.jpg)

The degrees stay on the stage, with an endless dotted **guide** along the second side.

![The angle with its guide](img/07-angle-done.jpg)

- The colour of the protractor tells which way it faces: red X, green Y, blue Z. It chooses by itself (**Auto**). To choose yourself, press **X**, **Y** or **Z** in the tool bar, or the **arrow keys**: right X, left Y, up Z, down Auto. Hold **Shift** to keep the plane it has now.
- Close to the middle it goes in steps of 15°, further out in tenths of a degree. Corners and edges are always caught exactly.
- Tap **Ctrl**, or press **With guide** in the tool bar, to measure without leaving a guide.
- Just after the last click you can type other degrees. Later, change **Measured angle** in the inspector.
- **Esc** starts over. Once more leaves the tool.
- Move the angle with its handles and its arc slides nearer or further, always between its two sides. The angle and its guide stay linked: move or open one and the other follows.
- It follows the objects you clicked, like every dimension.

**On an iPad:** press **Measure**, then **Angle**. Press on the corner, slide along the first side and lift. Then press on the second side and lift. Three taps work too. The number pad sets the exact degrees.

## Arc length

**What it is for:** the length along a curve: a curved screen, the foot of a dome, a bent truss.

**How to use it**

1. Press **Arc length** in the tool bar.
2. Click one end of the curve, then its other end.
3. Click a point of the curve **between** them.

![The length along the foot of a curved screen](img/07-arc.jpg)

- The curve must be part of a circle. On other curves it measures the circle through your three points.
- It follows the object, and moves with its handles like every dimension.

Angles are amber and arc lengths are light blue, also those of [Automatic dimension](#automatic-dimension). Change both under **Settings › Look › Dimensions**.

**On an iPad:** press **Measure**, then **Arc length**. Press on one end, slide to the other and lift. Then press on the curve and lift.

## Tape and guides

**What it is for:** marking a distance with a dotted line you can snap to, for example "the truss goes 2.5 m from this edge".

**How to use it**

1. Press **Shift + T**, or **Tape** in the tool bar.
2. Click where the tape starts, then move the mouse the way you want to go.
3. Click where it ends, or **type the length and press Enter**. You can add a unit: `250cm`, `3 m`, `2500mm`, `8in`. A minus sign goes the other way.

![Pulling the tape from the edge of a wall](img/07-tape.jpg)

**On an iPad** press **Guide** (called Tape in Classic). Press on an edge or a point, slide away and lift. Then type the exact distance on the **number pad** and press **Set length**, or close the pad to keep the guide where it is.

![The number pad for the distance of a guide](img/07-ipad-guide.jpg)

- Start on an **edge** and you get an endless dotted line beside that edge.
- Start on a **corner** or any other point and you get a dotted line to a small **+** where the tape ends.
- Close to X, Y or Z the tape goes straight along it and takes that colour. The **Free / X / Y / Z** buttons hold it there, and then the mouse can leave the line to pick up a reference, as with [Measure](#measure).
- After a click, type a length to correct the guide you just made. **Esc** drops a tape you started.

![A guide line and a guide point, in the Guides folder](img/07-guides.jpg)

Guides sit in their own **Guides** folder in the Scene list. Hide them with its eye, or delete the folder to remove them all. Measure, Tape and the anchor point snap to them. They give no light and cast no shadow, but they do show in the report pictures, so hide the folder first if you don't want them there. A guide stays where it is when you move the wall it was measured from.
