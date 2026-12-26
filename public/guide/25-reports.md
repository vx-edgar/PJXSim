# Reports

Press **Report** in the tool strip, choose a layout, and save it as a PDF.

| Layout | Who it is for |
|---|---|
| **Technical** (A4) | The crew and the integrator: every figure |
| **Presentation** (dark, 16:9) | The client: big pictures, page by page |

## Make a report

**How to use it**

1. Press **Report** and choose the layout at the top.
2. Tick the views and pages you want.
3. Press **Open report**. It opens in a new tab, or in your browser from the desktop app.
4. Press **Print or save as PDF** there. On an iPad, **Back to PJxSim** at the top left returns to your project.

The report covers the active [design option](24-layers-and-options.md#design-options). Every brightness figure is marked as an estimate.

In the claude.ai preview installed as an app, Claude first asks you to allow the app access to this computer, and asks again after an update. If you don't allow it, or inside Claude, **Open report** saves an `.html` file: double-click it to open it in your browser.

## The main picture

**What it is for:** choosing the big picture on the first page of both reports.

**How to use it:** press the **star** beside a [saved view](04-moving-around.md#saved-views). The report shows it as you saved it, with its own analysis. With no star, the Technical report uses the first view you ticked, and the Presentation cover the 3D view on screen.

![The starred view on the cover](img/25-pres-cover.jpg)

## Technical report

**What it is for:** building the rig and checking every number.

![The Technical layout](img/25-technical.jpg)

![First page: the main view, the key figures and the projectors used](img/25-tech-first.jpg)

![The brightness page](img/25-tech-light.jpg)

![The projector schedule](img/25-tech-schedule.jpg)

- **Views**: tick the [saved views](04-moving-around.md#saved-views) to lay out. With none, you get 3D, plan and elevation. Under each picture is the **average lux and contrast** of the lit surfaces in it.
- **X-ray**: when a view would hide the projection, such as a dome lit on its inside seen from above, both reports draw the surfaces as a wireframe with the light showing through. The line under the picture then starts with **X-ray**. Text seen from behind reads backwards.

![A dome lit on its inside: every view is an X-ray](img/25-xray.jpg)

- **Plan and section with dimensions**: seen from above and from the side, with the distance of every lens to the **zero point** (0 / 0 / 0) in red, the size of the building, and a table of where each lens hangs. Dimensions run to the lens, not to the case.

![Plan and section, measured from the zero point](img/25-tech-plan.jpg)

- **Photometric pages**: brightness, contrast and pixel size with their scales. The contrast page needs an ambient light above 0 lx.
- **Surface table**: size, area and lit share of each surface.
- **Projector schedule**: model, lens, position, aim, zoom, shift and lumens of every projector.
- **Projectors and lenses list**: how many of each, for hire, with the throw ratio of each projector and then the range of its lens.
- **Through each lens**: the view from every projector.
- **Structures**: the truss and scaffold pull list.
- **Calibration cameras**: the cameras and what they see.

## Pass or fail

**What it is for:** seeing on page 1 if the design does what the client asked for.

**How to use it**

1. In the Report window, choose **Technical** and fill in **Targets**: the share lit, the average brightness and contrast at least, and the pixel size at most. Leave one blank and it is not checked.
2. Press **Open report**. **Checks** on page 1 lists each target, the figure of your design, and **PASS** or **FAIL**.

- Two lines need no target: every zoom, shift and image size is within the limits of its lens, and no person on the stage stands in a beam. The names of those who do are under the table.
- Contrast is only checked with an ambient light above 0 lx.
- The targets are saved with the project.

## Client, document number and revision

**What it is for:** telling the crew which job and which version they are holding.

**How to use it:** in the Report window, fill in **Details**: location, client, prepared by, document no. and revision. They stand under the picture on page 1; the document number and revision are at the top of every page. The Presentation uses the same ones.

## Presentation report

**What it is for:** showing the plan to a client.

**How to use it**

1. Tick the pages, and use the arrows to change their order.
2. Fill in the text: client, prepared by, revision and so on. A blank field is written from the project for you.
3. Press **Save as my default** to start new projects with these pages and your house text. The title, client and findings of this job are not kept.

![The Presentation layout](img/25-presentation.jpg)

![The cover](img/25-pres-cover.jpg)

![The illuminance page](img/25-pres-page.jpg)

Projectors that stand together and aim the same way are counted as one stack ("PJ 1 ×2").

## Your logo

**What it is for:** your company's name on every report.

**How to use it:** press **Add a logo…** in the Report window and choose a PNG, SVG or JPG. **Replace logo…** picks another; untick **Show logo** to leave it out once.

- It shows on every Technical page, and on the Presentation's cover, Thank you page and the corner of the others.
- It is saved in the project file. Test patterns with **Show logo** use the same one.
- A black see-through logo gets a white background on the dark pages. A white see-through one can't be seen on the white Technical pages: use a dark or coloured version there.
