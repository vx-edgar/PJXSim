# Projectors and lenses

## Adding projectors

There are four ways to add a projector:

- **Projector** in the tool strip adds a generic projector in front of the view, aimed where you look. Pick a real model and lens for it in the inspector.
- The **Library** has real models from manufacturers' public data sheets, Panasonic first. Click a model to add it with its standard zoom lens, or open **Lenses** under it and click a lens to add it with that lens. Each lens has **Specs and limits**: see *The projector library*.
- Right-click on a surface and pick **Add projector** in the action ring: it is added aimed at that spot.
- A preset (*Home and projects*) or a projector table (below) places many at once.

## The library

Open the library with **Library** in the tool strip, or the **Library** tab of the left panel. It has three tabs.

![The Library tab](img/05-library.jpg)

- **Projectors**: every model in the built-in library. Type in **Search** (brand, model or lumens) or pick a **Brand**. Each row shows the lumens, the native resolution and the number of lenses. Every model's data comes from the manufacturer's public data sheet.
- **My projectors**: your own models, kept in this browser.
  - **New** opens the projector editor: brand, model, lumens, **Pixels wide** and **Pixels high**, and its lenses (name, throw range, shift range). **Add lens** and **Remove lens** change the list.
  - **Import CSV** reads a spec list. The header row names the columns; names from other planning tools work too, such as Manufacturer, Model, Brightness, Resolution, Lens, Throw ratio min / max and shift min / max. Lines it can't read are skipped and listed.
  - **Export list** saves your models as a file; **Import list** loads that file on another computer.
  - **Edit** and **Delete** under a model of yours change or remove it.
- **Surfaces**: simple shapes and ready-made sets (see *Surfaces and models*).

![The projector editor](img/05-editor.jpg)

## From a projector table

Model import (and drag and drop) also reads a projector table, the .csv or .txt that Mapping Matter exports and disguise reads with "Import projectors from table". Each row becomes a projector: lens position (Lens_X/Y/Z, Z up, in the table's Unit_Dim), aim at its Target point (or Pitch / Yaw when there is no target), Roll, throw ratio, lens shift H/V, native resolution and total lumens. New projectors go into a group named after the file; a projector whose name is already in the project is updated instead. The projectors come in as custom projectors: pick a model and lens from the library afterwards if you want its limits.

## A projector in the inspector

Select a projector to see its settings. The sections from top to bottom are **Projector** (name, model, lens), **Lens** (zoom and shift), **Aim / Rotation**, **Image centre**, **Light**, **Stack**, **Fold mirror**, **Test pattern**, **Anchor point** and **Placement**. Each section title folds its section away; click it again to open it.

![A projector in the inspector](img/05-inspector.jpg)

## Model and lens

In the inspector, **Model** sets lumens, resolution and the available lenses. **Lens** lists each lens with its throw range. If a new lens can't keep the old zoom or shift, the value moves to its nearest limit and a note tells you.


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
- The selected projector's beam shows its image width, height, throw ratio and throw distance (along the beam), always the same size on screen. Under the "+" it shows that projector's brightness there (lux, an estimate) and its pixel size in mm.
- **Shift horizontal** and **Shift vertical** move the image without turning the projector, in percent of image width and height. The image slides without keystone: it stays rectangular and the same size.
- The **shift pad** above them draws the shift this lens allows on this projector, from its data sheet, with a dot for the current shift. Drag the dot or use the arrow keys (Shift for 5 % steps). Right-click the pad, a shift slider or a shift field to centre the shift again (0 %). Some lenses only shift one way (the ET-D3QW200 on a PT-RQ50K: vertical −8 % to +50 %, horizontal 0 to +17 %), and some lose part of their vertical shift when shifted sideways: the pad then has cut corners. At the edge the dot and the image outline turn orange. Under the pad you see the shift in metres on the surface.
- The sliders stop at the lens limits. Type exact values in the fields below them.

## Aim / Rotation

**Pan** (left / right), **Tilt** (up / down) and **Roll** (around the lens axis) turn the projector, in degrees. Hold **Alt (⌥)** and click a surface to aim the selected projector at that spot. You can also right-click a spot and pick **Aim point…** in the action ring.

The **+** on the surface marks the image centre, drawn as a thin cross in the projector colour at full strength (a white or black projector gets the opposite colour, so it still shows). Under **Image centre**, **Throw distance** shows the distance from the front of the lens (the mirror surface on a mirror lens) to the surface, measured in the direction of the beam and ending in vertical line with the +. Turn the projector and the line turns with it. Vertical lens shift moves the + up or down but not the throw distance; the dashed line from the lens shows it. The beam itself starts at the lens nodal point, a little behind the front, which is why the image size follows the nodal point; type a new one and the projector slides along its centre line, keeping the + where it is. **Lock aim to this point** keeps the projector pointing at the + while you move it anywhere; **Unlock aim** stops that.

## Anchor point

A projector turns around its lens nodal point, where the beam starts. Its offset from the case is under **Anchor point = lens nodal point**. For a model with a real body this comes from the lens's **Nodal point** and **Protrusion**, so you rarely need to change it.

## Light

**Lumens** is the rated output (ISO lumens) from the data sheet; change it to plan with a dimmer lamp setting or an older unit. Brightness in the analysis is lumens × the project's **Optical efficiency**, spread over the image (see *Analysis modes*). **Colour** sets the colour of this projector's beam and its colour in **Coverage**.

**Look through lens** jumps to the view from this projector.

## Fold mirror

A fold mirror is a flat mirror plate in front of the lens that bounces the beam: for a projector lying on the floor or hanging flat under a low ceiling, or to win throw distance in a short room. Turn on **Mirror in front of the lens** in the **Fold mirror** group of the inspector.

![A projector looking up into a fold mirror that sends the image to the wall](img/05-mirror.jpg)

- **Distance**: lens to the middle of the plate, along the lens axis.
- **Mirror tilt**: the plate's angle to the lens axis. 45° folds the beam 90°.
- **Mirror turn**: turns the plate about the lens axis to choose which way the beam goes: 0° towards the projector's feet, 90° and −90° to its sides, 180° towards its top.
- **Plate width** and **Plate height** in mm, and **Reflectivity** (a front-surface mirror reflects about 95%, a glass mirror about 85%).

![The Fold mirror fields, with the warning shown when the plate is too small](img/05-mirror-fields.jpg)

The plate is drawn light blue in front of the lens. It turns **red** when part of the beam runs past its edge: that light is lost, and the image on the surface is cut where the plate ends. **Fit plate to beam** sets the plate to just catch the whole beam, rounded up to 10 mm.

Everything after the mirror follows the bounced beam: the beam lines, the image outline, shadows, all analysis modes, the throw distance (lens → mirror → surface), the report and the CSV. Brightness drops by the reflectivity (a planning estimate). The image comes off the mirror reversed, so set the projector to its rear or mirror mode on site.

## Clearance check

Projectors need free space round the case for air intake and exhaust. Each library model carries the minimum from its spec sheet (left, right, back and top for the Panasonic models; the sheets give none for the lens side). Click **Clearance** in the bottom tool bar to check every projector:

![Two projectors side by side, too close: red outlines and the warning list](img/05-clearance.jpg)

- Each case gets an outline of the space it needs: **green** when clear, **red** when a surface or another projector is too close, with the blocked side filled red.
- The list over the view gives each warning: the projector, the side, the free space found and the minimum. Click a line to select the projector.
- Projectors with a warning get a **⚠** in the scene list, and the Clearance button shows how many there are.
- Projectors without clearance data (custom models, or a model whose sheet gives none) are listed as such, not guessed.

The check runs again after every edit while Clearance is on. Left and right are as seen from behind the projector, looking along the beam. Some figures are read from the sheet's drawing and marked not verified in the library; check the maker's sheet for the final word.

## Projector stacks

Put two or more of the same projector on one image for more light. Select the projector and, under **Stack** in the inspector, type how many **Projectors in the stack** there are, this one included.

![Three projectors stacked on top of each other](img/05-stack.jpg)

- **Others go** chooses where the added projectors stand: on **Top**, at the **Bottom**, **Left** or **Right** of the original, seen from behind it. The original stays where it is. Bottom suits a projector hung from the ceiling.
- **Gap between cases** starts at the clearance the maker asks for on the sides that face each other, and never goes below it. Type a larger gap for a frame or cables. If the maker publishes no figure for those sides, it starts at 0.10 m and a note says so.
- A stack stays **one projector** in the project: one row in the Scene list, one aim, one zoom, and it counts once in Overlap. Its lumens add up in every brightness figure (an estimate). It adds light, not resolution.
- **Lens shift needed** lists the shift each projector needs so all the images land on the first one. Orange means more than the lens can do.
- All cases show in the view, cast shadows on other beams, count in **Check clearance** and go into the 3D export. The report and the equipment list count every projector in the stack.

The beam and its shadows are worked out from the original projector's lens. Lining up the images exactly is done on site.

To stack several projectors at once, select them all and set the stack: each one gets its own. Type 1 to go back to a single projector.

## Test patterns

Each projector can show a test pattern. Patterns show in **Coverage** mode, cut by shadows, exactly where the light lands.

Click **Test pattern** in the inspector to open the **Test patterns** panel, with a thumbnail of each pattern. It stays open while you try them and follows the selection, so you can click the next projector and pick again. Drag it by its title bar; Esc or × closes it.

![The Test patterns panel, with Radar on PJ 1](img/05-pattern-panel.jpg)

| Pattern | Shows |
|---|---|
| **None** | Plain coverage colour |
| **Grid** | Grid lines; set **Cells across**, **Cells down** (0 keeps cells square), **Line width**, the **Lines** and **Background** colours, a **Circle** and a **Centre cross** |
| **Checkerboard** | A checkerboard with the same cell settings |
| **Colour bars** | Standard colour bars |
| **Full white** | A white image, to judge overlap brightness by eye |
| **UV colour grid** | An 8 × 8 map, A1 at the top left. Each cell has its own colour, its name and its position from 0 to 1, so any small piece tells where it is |
| **UV dark with axes** | The same cells in dark greys, with a red **U** arrow to the right, a blue **V** arrow up and a circle that turns oval where the picture is stretched |
| **UV four corners** | A colour and a label for each corner and an arrow pointing up in every cell, so mirrored or upside-down content shows at once |
| **Scan grid** | Animated: grid with the cells along the diagonal numbered (1 at the top left, the last at the bottom right), circle and centre cross, with two bright bars whose crossing + moves from the top-left corner to the bottom-right, plus name, resolution, timecode and frame count. Good for blend seams and sync |
| **Diagonal scan** | Animated: a faint grid with one bright line sweeping from the top-left corner to the bottom-right every 4 seconds. Good for blend seams and checking that images line up |
| **Radar** | Animated: a radar scope with range rings, rulers along the edges and a sweep arm turning every 4 seconds with a fading tail and echoes. The small gauges in the corners are decoration, not measurements. Good for the centre, edges and curved surfaces |
| **Image** | An image of your own |
| **Video** | A video file, linked rather than stored |
| **Surface content** | Each lit surface's own image or video (see *Surfaces and models*); black elsewhere |

Scan grid, Diagonal scan and Radar are drawn in the projector's colour. Pick another under **Colour**; **Projector colour** goes back.

On any pattern you can add **Show projector ID** (the projector's name), **Show logo** (your logo, the same one as on the report) and a **Border round the image** with its colour and width. Select several projectors to give them all the same pattern at once.


![Scan grid on PJ 1 and Radar on PJ 2, in Coverage](img/05-animated-patterns.jpg)

## Several projectors at once

Pick **Projectors** in the tool bar's selection dropdown to select every projector, or Shift or Ctrl/⌘ click some in the Scene list. The inspector then shows the settings they share: **Test pattern**, **Model** and **Lens**, **Throw** and lens shift, **Lumens** and **Colour**, **Position**, **Pan / Tilt / Roll**, **Stack** and **Fold mirror**. A change goes to all of them, as one undo step.

- A field that says **Mixed** has a different value on some of them. Type a value to give all of them the same one, or leave it and nothing changes.
- A tick box with a dash is on for some of them only.
- Each projector keeps to its own lens range; a note says when some could not reach the value.
- **Position** sets one axis at a time, for example Z to put them all at the same height.

You can also group them, make arrays from them, or put them on a layer or option. Projectors that stand together and aim the same way are listed as one stack in the Presentation report ("PJ 1 ×2").
