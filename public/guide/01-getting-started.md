# Getting started

PJxSim plans projection mapping before you go on site. You build the venue in 3D, at its real size. Then you place projectors with real lenses around it and see where the light lands: which projector covers what, where images overlap, where something casts a shadow, how big a pixel is on the surface and roughly how bright it will be. When the plan works, you print a report or send a preview to the client.

![A town hall with two projectors and show content](img/01-hero.jpg)

> Brightness figures in PJxSim are **planning estimates**, not site measurements. They leave out lamp ageing. A bright room does not change the lux; it lowers the contrast.

## How this guide is organised

Every chapter covers one job. Each feature in it says **what it is for**, then **how to use it**, with a picture of the screen.

- New here? Do the five-minute plan below, then read on in order.
- Looking for one feature? [All features](02-all-features.md) lists every one on a single page, with a link to where it is explained.
- Looking for a word? Type it in the search box above the chapter list.

## Your first plan in five minutes

**1. Start a project.** On the **Dashboard**, choose **From a preset**.

![The Dashboard, with From a preset marked](img/01-home.jpg)

**2. Pick a shape and its size.** Choose a shape (1) and type its size in mm (2). Leave **Place projectors for me** ticked (3), pick a projector and a lens (4) and how many (5), then press **Create project** (6). PJxSim puts each projector at the distance its lens needs, aimed at the surface.

![The preset window](img/01-preset.jpg)

**3. Select a projector.** Click one in the view or in the **Scene** list (1). Its beam, image size, throw ratio and distance show in the view, and its settings fill the **Inspector** (2).

![A projector selected](img/01-selected.jpg)

**4. Change the lens and zoom.** In the inspector, change the **Model** and **Lens**, and drag the **Throw ratio** slider to make the image bigger or smaller. Drag the dot on the **shift pad** to slide the image without turning the projector.

**5. Check the blend.** Press **Overlap** above the view. Green is one projector, yellow two, red three or more. You want a clean yellow band between neighbours, with no grey gaps.

![Overlap mode](img/01-overlap.jpg)

**6. Check brightness and pixel size.** Press **Brightness** for an estimate in lux, or **Pixels** to see how big one pixel is on the surface.

**7. Save and share.** Your work is kept automatically. Press **Save** (Ctrl/⌘ S) for a project file, **File › Report** for a PDF, or **File › Share preview** for a file your client can look around in.

## The screen

![The screen, with its eight parts numbered](img/01-screen.jpg)

| | Part | What it is for |
|---|---|---|
| 1 | **Title bar** | The project name (click to rename it), undo and redo, and the design **Option** menu |
| 2 | **Tool strip** | On the left the **File** menu (Open, Save as, Versions, Report, Share preview, Export 3D, Guide), **Dashboard**, **Save** and **Settings** (the wrench). In the middle, what organises and copies items |
| 3 | **Left panel** | **Scene**: a list of everything in the project. **Layers**: show, hide and lock sets of items. **Add**: models, projectors, surfaces, structures, seats, and the library. At its foot, what clicks select and the active layer |
| 4 | **View bar** | Camera views on the left, analysis modes on the right |
| 5 | **3D view** | The stage, with **World / Object** and the view cube at the top right and the legend at the bottom right |
| 6 | **Tool bar** | Move, Rotate, Scale, Anchor point, Select only, Measure, Tape, Angle and Arc length, snapping, Blend, Shadows and Clearance |
| 7 | **Inspector** | The settings of whatever is selected, with **Surface stats** under it |
| 8 | **Info** | Explains whatever is under the mouse; click it to open |

Drag the inner edge of a side panel to make it wider; double-click the edge to reset it. On screens under 1700 pixels wide the bars use short names and icons, so **3D** is Perspective and **Views** is Saved views.

## Help while you work

**What it is for:** finding out what a button does without leaving your work.

**How to use it**

1. Hold the mouse over any button or field. A short tooltip shows next to it.
2. For the full explanation and the shortcut, click **Info** at the bottom right to open its panel. Click it again to fold it away; the app remembers your choice.
3. Press **F1**, or **File › Guide**, to open this guide. **Esc** takes you back.

![A tooltip and the Info panel](img/01-help.jpg)

## Arrange the inspector

**What it is for:** keeping the settings you use most at the top.

**How to use it**

1. Click a title to open its section; the one that was open folds shut. Click it again to fold it.
2. **Collapse all**, the button with two arrows beside the item's name, folds them all. When none is open, it opens them all together.
3. Drag a section by its title to put it higher or lower; a line shows where it will land.

![Dragging a section of the inspector](img/01-inspector-drag.jpg)

Each kind of item (projectors, surfaces, groups and so on) keeps its own order, in every project. [Settings](28-settings.md#order-of-the-inspector) holds the order, which sections start open, and a reset.
