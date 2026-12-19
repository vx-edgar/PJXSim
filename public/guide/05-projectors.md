# Projectors and lenses

## Adding projectors

- **Projector** in the tool strip adds a generic projector aimed at the view.
- The **Library** (a tab of the left panel, or **Library** in the tool strip) has real models from manufacturers' public data sheets, Panasonic first. Click a model to add it with its first lens, or a lens to add it with that lens.
- **My projectors** in the library holds your own models; add them by hand or import a CSV of specs.

![The Library tab](img/05-library.jpg)

## From a projector table

Model import (and drag and drop) also reads a projector table, the .csv or .txt that Mapping Matter exports and disguise reads with "Import projectors from table". Each row becomes a projector: lens position (Lens_X/Y/Z, Z up, in the table's Unit_Dim), aim at its Target point (or Pitch / Yaw when there is no target), Roll, throw ratio, lens shift H/V, native resolution and total lumens. New projectors go into a group named after the file; a projector whose name is already in the project is updated instead. The projectors come in as custom projectors: pick a model and lens from the library afterwards if you want its limits.

## Model and lens

In the inspector, **Model** sets lumens, resolution and the available lenses. **Lens** lists each lens with its throw range. If a new lens can't keep the old zoom or shift, the value moves to its nearest limit and a note tells you.

![A projector in the inspector](img/05-inspector.jpg)

**Custom lens** removes all limits so you can plan what a lens *would need*. The inspector then lists library lenses that can do that zoom and shift.

## Real body and lens shape

In **My projectors**, open a model and press **Add body shape**. Type the case from the data-sheet drawing in millimetres: width, height and depth without feet or lens, the feet height, and where the lens axis leaves the case front. Panasonic drawings are marked "not drawn to scale", so use the printed numbers, not a ruler.

- **Corners**: give the cut size of each corner in the front, side and top views. The case is what lies inside all three outlines, so a chamfer on any view shows in 3D. Tick **Rounded corners** for curves instead of bevels.
- **Each lens** has **Shape and fit on this body**: the barrel steps (diameter × length from the front), the rear block, the **Protrusion** (lens front ahead of the case front, Panasonic's L1) and the **Nodal point** (where the beam starts, behind the lens front; from a throw formula L = a × size + b it is −b).
- **Periscope and mirror lenses**: pick the **Head**. A periscope turns the beam sideways (Beam turn 90°), a mirror (reverse) lens throws it back over the body (Beam turn 180°, tilted up). The projector's position is always the beam start, so the case swings round it.
- **Built into the body**: for small projectors that only come with their own lens. The inspector's lens choice is then fixed.

**Read a PDF…** at the top of the editor fills the model from a Panasonic PDF, on this computer with no internet. A projector spec sheet gives the case size and feet. A lens spec sheet or lens manual adds the lens: throw ratio and nodal point from its throw formula (16:10), the shift range for this projector, the Ø steps of the barrel, the protrusion L1 when the manual lists it, and a mirror head for mirror lenses. Name the model first (for example PT-RZ44K) so the right shift and L1 rows are picked. A line under the button says what was taken; check it against the drawing.

The preview shows the case, the lens, the beam start (orange dot) and the beam direction. In the scene the projector shows its real case and lens, and both cast shadows on other beams.

## Zoom and shift

- **Throw ratio** is distance ÷ image width. A lower number gives a bigger image from the same place.
- The selected projector's beam shows its image width, height, throw ratio and distance to the "+" (image centre), always the same size on screen. Under the "+" it shows that projector's brightness there (lux, an estimate) and its pixel size in mm.
- **Shift horizontal** and **Shift vertical** move the image without turning the projector, in percent of image width and height. The image slides without keystone: it stays rectangular and the same size.
- The **shift pad** above them draws the shift this lens allows on this projector, from its data sheet, with a dot for the current shift. Drag the dot or use the arrow keys (Shift for 5 % steps). Right-click the pad, a shift slider or a shift field to centre the shift again (0 %). Some lenses only shift one way (the ET-D3QW200 on a PT-RQ50K: vertical −8 % to +50 %, horizontal 0 to +17 %), and some lose part of their vertical shift when shifted sideways: the pad then has cut corners. At the edge the dot and the image outline turn orange. Under the pad you see the shift in metres on the surface.
- The sliders stop at the lens limits. Type exact values in the fields below them.

## Aim

**Pan**, **Tilt** and **Roll** turn the projector in degrees. Hold **Alt (⌥)** and click a surface to aim the selected projector at that spot.

The **+** on the surface marks the image centre. **Distance to +** shows the distance from the lens; type a new one and the projector slides along its centre line, keeping the + where it is. **Lock aim to this point** keeps the projector pointing at the + while you move it anywhere.

## Anchor point

A projector turns around its lens nodal point, where the beam starts. Its offset from the case is under **Anchor point = lens nodal point**.

## Light

**Lumens** is the rated output from the data sheet. **Colour** sets the colour of its beam and coverage.

## Test patterns

Each projector can show a grid, checkerboard, colour bars, full white, your own image, a video, or **Surface content** (each lit surface shows its own image or video, see Surfaces and models). Patterns show in **Coverage** mode. Grid options include cell count, line width, colours, a circle and a centre cross, the projector's ID and your logo.

![Colour bars on PJ 1 in Coverage](img/05-test-pattern.jpg)
