# Getting started

PJX Sim plans projection mapping before you go on site. You build the venue in 3D, in metres. Then you place projectors with real lenses around it and see where the light lands: which projector covers what, where images overlap, where something casts a shadow, how big a pixel is on the surface and roughly how bright it will be. When the plan works, you print a report for the client or the crew.

> Brightness figures in PJX Sim are **planning estimates**, not site measurements. They leave out surface gain, ambient light and lamp ageing.

## What you can do

- **Build the scene**: simple surfaces (wall, floor, box, column, curved screen, dome), ready-made sets, or your own 3D models (OBJ, GLB / glTF, DAE, FBX, SKP).
- **Place projectors**: real models and lenses from manufacturers' data sheets, or your own. Set zoom, lens shift, aim, lumens and resolution.
- **Analyse**: Coverage, Overlap, Pixel size, Brightness and Sharpness, all with shadows.
- **Check from the audience**: add seats and look from them, or look through any projector's lens.
- **Organise**: groups, anchors, components (linked copies), live arrays, mirror copies, display layers and design options (A / B / C layouts in one project).
- **Measure**: dimensions that stay in the scene and in the report.
- **Share the plan**: a Technical A4 report or a dark Presentation report for clients, and a CSV with every projector setting.
- **Extend it**: add your own features as *sprinkles* (see *Writing sprinkles*).

## Your first plan in five minutes

**1. Start a project.** On the **Home** page, choose **From a preset**.

![Home: Start something new](img/02-home.jpg)

**2. Pick a shape and its size.** Choose *Flat wall* and type its **Width** and **Height** in metres. Leave **Place projectors for me** ticked. Pick the **Projector**, **Lens**, **How many** and the **Blend overlap** between neighbouring images, then press **Create project**. PJX Sim places each projector at the distance its lens needs, at mid zoom, aimed at the surface.

![The preset window](img/01-preset.jpg)

**3. Select a projector.** Click one in the view or in the **Scene** list on the left. Its beam, image size, throw ratio and distance appear in the view, and its settings fill the **Inspector** on the right.

![A projector selected](img/01-selected.jpg)

**4. Change the lens and zoom.** In the inspector, change the **Model** and **Lens**, drag the **Throw ratio** slider and watch the image grow or shrink. Drag the dot on the **shift pad** to slide the image without turning the projector.

**5. Check the blend.** Switch the analysis mode above the view to **Overlap**. Green is one projector, yellow two, red three or more. Your blend zones should be a clean band between neighbours, with no gaps.

![Overlap mode](img/07-overlap.jpg)

**6. Check brightness and pixel size.** Switch to **Brightness** for an estimate in lux, or **Pixel size** for the size of one pixel on the surface. The legend in the corner of the view shows the scale and how much of the surface falls in each band.

**7. Save and report.** Your work is kept in this browser automatically. Press **Save** (Ctrl/⌘ S) to download a project file, and **Report** in the tool strip to make a PDF.

## The screen

![The screen](img/01-screen.jpg)

1. **Title bar**: the project name (click to rename it), undo / redo, and the design **Option** menu on the right.
2. **Tool strip**: Home, Open, Save, Versions, Report, Settings and Guide on the left (icons; hover one for its name). Then everything you can add (Model, Surface, Projector, Seat, Library), organise (Anchor, Group, Component) and copy (Line, Circle, Symmetry).
3. **Left panel**: the **Scene** list of everything in the project, the **Layers** tab and the **Library** tab. Drag its right edge to make it wider; double-click the edge to reset.
4. **View bar**: the camera views (3D, Lens, Grid, Beams, Scale, Views, Seat) and the six **analysis modes**.
5. **3D view**: the scene, the view cube in the top right corner and the legend in the bottom right.
6. **Tool bar**: the tools (Move, Rotate, Scale, Anchor point, Select only, Measure), what clicks select, World / Object handles and Snap.
7. **Right panel**: the **Inspector** for whatever is selected, **Surface stats** and the **Info** panel. Drag its left edge to resize it.

### Arrange the inspector

Drag a section of the inspector by its title to put it higher or lower; a line shows where it will land. Click the title to fold the section. Each kind of item (projectors, surfaces, groups and so on) keeps its own order, in every project. Set the order and which sections start folded in **Settings › Inspector**, where you can also reset it.

![Dragging a section of the inspector](img/01-inspector-drag.jpg)

On a laptop screen the tool strip shows the file tools as icons and the view bar uses short names. On screens 1700 pixels wide and more, the bars are bigger and show full names.

## Help while you work

Hover over any button or field. A short tooltip appears next to it, and the **Info** panel at the bottom right explains what the control does and shows its keyboard shortcut. Click the **Info** title to fold the panel away, and again to open it.

![A tooltip and the Info panel](img/01-help.jpg)

Press **F1** (or **Guide** in the tool strip) to open this guide at any time. Search every chapter with the box at the top of the chapter list. **Esc** closes the guide and takes you back where you were.
