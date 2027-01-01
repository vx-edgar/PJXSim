# Moving, turning and scaling

The tool bar under the view holds the tools. Each has a key.

![The tool bar](img/06-toolbar.jpg)

| Tool | Key | What it is for |
|---|---|---|
| **Move** | M | Put an item somewhere else |
| **Rotate** | R | Turn it |
| **Scale** | E | Make a surface or model bigger or smaller |
| **Anchor point** | P | Choose the point it turns around |
| **Select only** | V | Click without any handles in the way; on an iPad, [draw a marquee](05-selecting.md#draw-a-marquee-on-an-ipad) |
| **Measure** | T | [Dimensions](07-measuring.md) |
| **Tape** | ⇧ T | [Dotted guides](07-measuring.md#tape-and-guides) |
| **Angle** | | [The degrees between two sides](07-measuring.md#angle) |
| **Arc length** | | [The length along a curve](07-measuring.md#arc-length) |

Pick **World** or **Object** above the view cube (on a tablet: the switch under the cube). **World** handles follow the world's X, Y and Z. **Object** handles follow the item's own directions, which is easier for a turned projector.

The Move handles point the way each axis counts up: X red, Y green, Z blue. While you drag, the handle you hold lights up and the others fade. With a mouse the handles are thin flat lines, like a technical drawing; on an iPad they are solid and thicker, for your finger.

## Move

**What it is for:** placing anything by eye, or by an exact distance.

**How to use it**

1. Select the item and press **M**.
2. Drag a **line** or the **diamond** at its end to move along one axis, or a **square** to move in a plane.
3. For an exact distance, type a number and press **Enter**, during the drag or just after it. It moves by that much in the direction you dragged. On an iPad no box opens after a drag, so the keyboard stays away: type exact values in the inspector.

With **several items** selected the handles stand in the middle of them and move them all by the same distance. Locked items stay where they are. Turning and scaling work on one item at a time; [group](21-groups-and-anchors.md) them to turn them together.

The highlight goes away while you drag, so you see the item itself, and comes back when you let go. The same goes for Rotate and Scale. A dashed line shows where the item came from.

![The Move handles](img/06-move.jpg)

![Typing an exact distance](img/06-type.jpg)

## Rotate

**What it is for:** turning an item around its anchor point.

**How to use it:** press **R** and drag a ring or its diamond. Red turns around X, green around Y, blue around Z; the yellow ring outside turns the item in the view, and has a mark every 5°. Type an angle and press **Enter** to be exact. While you turn, a dial with a mark every 15° shows how far you have gone.

![The Rotate handles](img/06-rotate.jpg)

![The dial while turning](img/06-turning.jpg)

**On an iPad** three sliders, X, Y and Z, are under the rings. Slide one to turn about that axis: its ring lights up. The number on the right is the item's real angle, the same as in the inspector (for a projector X is **Tilt**, Y is **Roll** and Z is **Pan**); the small number is how far you have turned. Let go and the slider returns to the middle, ready for the next turn. With **Snap** on it goes in snap steps.

![The three rotate sliders on an iPad](img/06-rotate-ipad.jpg)

## Scale

**What it is for:** resizing a wall, a shape or an imported model by hand.

**How to use it**

1. Select one surface or model and press **E**.
2. Drag the box at the end of an arm to change that direction only. Drag the middle box, or hold **Shift**, to resize all of it.
3. Type a percentage and press **Enter** to be exact.

![The Scale handles, with the percentage by the cursor](img/06-scale.jpg)

- It grows from its **anchor point**, which stays where it is.
- It works on one surface at a time. If it is in a group, pick it in the Scene list.
- Structures, motorized screens, doors and people have set sizes in the inspector instead.

## Exact values in the inspector

**What it is for:** typing positions, angles and sizes from a drawing.

**How to use it**

1. Select the item and open **Position** or **Rotation** in the inspector.
2. Type a value and press **Enter**.
3. Or press on the number itself, or on its name, and drag: up or right for more, down or left for less. While you drag, the value shows at the top of the 3D view and the mouse pointer is held in place, so you can go on without reaching the edge of the screen. Click a field and two small arrows open beside it: press, hold or drag them. The arrow keys work too. The mouse wheel only scrolls the panel; it never changes a number.
4. One step is 10 for lengths in mm and 1 for most other numbers. A few have a step that suits them: 100 for lumens, 0.01 for the throw ratio. Hold **Shift** to go ten times as fast, **Ctrl/⌘** ten times as slow, also in the middle of a drag. Truss and scaffold sizes go from one catalogue size to the next.
5. **Right-click** a number to bring its default back: what a new item starts with, for example 0 for a position or an angle, 100 % for a scale and the maker's figure for lumens. The start and end of a measurement, its length and the throw distance have no default.

![The arrows beside the field being edited](img/06-arrows.jpg)

![The value at the top of the 3D view while you drag a number](img/06-drag-number.jpg)

**On an iPad** the first tap makes the field bigger, with big arrows beside it. Tap it again to type: only then the keyboard opens. The number between the arrows is the size of a step: tap it for a tenth or ten times as much. The round arrow brings the default back. Dragging sideways on a number changes it without opening the keyboard; hold it for a moment, tap it first or use an Apple Pencil to drag in any direction. The panel stays still while a value changes. A quick swipe up or down still scrolls it.

![Position, anchor point and duplicate fields](img/06-fields.jpg)

**Put on floor** rests its bottom on the floor. **Centre** moves it to the middle of the floor. Inside an anchor, Position counts from the anchor: see [Groups and anchors](21-groups-and-anchors.md#add-into-an-anchor).

## Anchor point

**What it is for:** choosing the point an item turns and scales around, for example the hinge side of a wall.

**How to use it**

1. Select the item and press **P**, or **Drag it** under **Anchor point**, in the **Position** section of the inspector.
2. Drag a **square** or the middle: the point jumps onto the nearest corner, edge, middle of a side, projector or guide. A green cross shows when it has caught one.
3. Or drag an **arrow**, let go, type the exact distance and press **Enter**.

![The anchor point caught on the corner of a wall](img/06-anchor.jpg)

The item itself doesn't move. **To centre** puts the point in the middle; **Reset** puts it back. A projector's anchor point is its lens nodal point, where the beam starts.

## Snap

**What it is for:** clean, round positions.

**How to use it:** press **Snap** in the tool bar under the view, tick **Snap** (N) and type the move step and the angle step. Moves and turns go in those steps, and scaling in steps of 5 %. [Settings](28-settings.md#snapping) sets what new projects start with.

## Duplicate, copy and paste

**What it is for:** making more of the same.

**How to use it**

- **Ctrl/⌘ D** copies in place.
- Hold **Alt (⌥)** as you start dragging a handle: a copy stays behind and you carry on with the original.
- The **Duplicate 1 m along** buttons in the inspector copy along an axis. Press Ctrl/⌘ D again and again to continue the row.
- **Ctrl/⌘ C**, **X** and **V** copy, cut and paste.
- On an iPad, press and hold a row in the Scene list and press **Copy** or **Cut**. A **Paste** button appears at the top of the list.
- **Paste** is also there when you right-click, or press and hold, the empty part of the Scene list or of the 3D view.

**To another option or zone:** copy, open the other option or zone, and paste. The items land on the same spot as the originals. If that option has the same item there already, they land half a metre beside it. A component comes with its parts.

![Copied on an iPad: Paste at the top of the list](img/06-paste.jpg)

When the projector sits in an anchor, group, structure or array, a window asks where its copy goes. **Keep inside** makes it part of the same one; **Place in the scene** leaves it on its own.

![Where does the copy go?](img/06-ask.jpg)

For copies that keep following the original, use [components](22-components.md) or [live copies](23-live-copies.md).

## Switch off and delete

- **H** switches the selection on or off. Off means no light, no shadow, and left out of the figures and the report.
- **Delete** or **Backspace** deletes it. Undo brings it back.
