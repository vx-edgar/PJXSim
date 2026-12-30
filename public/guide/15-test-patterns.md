# Test patterns

## Put a pattern on a projector

**What it is for:** checking alignment, blend seams and pixel layout exactly where the light lands, cut by shadows.

**How to use it**

1. Select a projector, or [several](14-projector-settings.md#several-projectors-at-once).
2. Click **Image** in the inspector. A panel opens with a picture of each pattern.
3. Click one: the panel closes and the pattern shows. Stay in **Coverage** mode; patterns show only there.
4. To change it, click **Image** again. Drag the panel by its title; **Esc** closes it without a change.

![The Image panel, with Radar on PJ 1](img/15-panel.jpg)

![Grid on one projector and the UV colour grid on the other](img/15-grid.jpg)

## Which pattern to use

| Pattern | What it is for |
|---|---|
| **None** | Plain coverage colour |
| **Grid** | Straight lines, alignment and keystone |
| **Checkerboard** | Focus and pixel edges |
| **Colour bars** | Colour between projectors |
| **Full white** | Judging overlap brightness by eye |
| **UV colour grid** | An 8 × 8 map from A1 at the top left. Every cell has its own colour and name, so any small piece tells where it is |
| **UV dark with axes** | The same cells in dark greys, with a red **U** arrow, a blue **V** arrow and a circle that turns oval where the picture is stretched |
| **UV four corners** | A colour and label per corner and an arrow up in every cell, so mirrored or upside-down content shows at once |
| **Scan grid** | Animated: two bright bars cross a numbered grid, with name, resolution and timecode. For blend seams and sync |
| **Diagonal scan** | Animated: one bright line sweeps from corner to corner every 4 seconds. For seams and lining up images |
| **Radar** | Animated: a turning sweep with range rings. For the centre, edges and curved surfaces. The small gauges are decoration |
| **Degree grid**, **Compass colours**, **Triangle mesh** and their moving versions | Only on [domes and globes](#dome-and-globe-patterns) |
| **Image** | A picture of your own |
| **Video** | A video file, linked rather than stored |
| **Surface content** | The [image or video on each surface](10-content.md); black elsewhere |

![Scan grid and Diagonal scan](img/15-animated.jpg)

## Dome and globe patterns

**What it is for:** lining up projectors on a dome or a globe, where a flat grid bends.

**How to use it:** add a **Dome** or a **Sphere**. The **Image** panel then has a **Dome and globe** group. Pick one for a projector, or select the dome or globe itself and pick it as its [content](10-content.md).

- **Degree grid**: a line every 5° and 15°, with bearings along the amber line and heights on the way up. The red line is the front.
- **Compass colours**: 12 numbered colour wedges of 30°. Wedge 1 is the front.
- **Triangle mesh**: numbered triangles that keep about the same size up to the top.
- **Degree sweep**: the Degree grid with a line turning round every 8 seconds and a ring climbing to the top.
- **Compass chase**: the wedges light up in turn, one a second.
- **Triangle wave**: a ring of light runs from the top down over the triangles every 4 seconds.

The pattern belongs to the dome or globe, so the images of several projectors meet in one picture. It shows on domes and globes only; other surfaces stay black. Imported models don't count as a dome or globe.

![The Dome and globe group in the panel, with Compass colours on a globe](img/15-globe.jpg)

![Degree grid inside a dome](img/15-dome.jpg)

## Pattern options

**What it is for:** labelling each projector and matching the pattern to your grid.

**How to use it:** pick a pattern, then change the fields under it.

![The options of the Grid pattern](img/15-options.jpg)

- **Grid** and **Checkerboard**: **Cells across** and **Cells down** (0 keeps the cells square), **Line width** and colours, a **Circle** and a **Centre cross**.
- **Scan grid**, **Diagonal scan** and **Radar**: a **Colour**; **Projector colour** goes back.
- On any pattern: **Show projector ID**, **Show logo** (the same one as on the [report](25-reports.md#your-logo)) and a **Border round the image**. With **Blend** on, the picture fades where images overlap but the border stays at full strength, so you see where each image ends.
