# Report and CSV

Press **Report** in the tool strip to make a printable report of the plan, or a CSV for a spreadsheet. Choose one of two layouts at the top of the window.

## Your logo

Press **Add a logo…** under the layout and choose a PNG, SVG or JPG. It goes on both layouts: at the top left of every Technical page (larger on the first one), and in the Presentation on the cover, the Thank you page and the top right of the other pages. The full-picture Audience perspective page stays clean.

- Untick **Show logo** to make a report without it. **Replace logo…** picks another.
- The logo is saved in the project file. Test patterns with **Show logo** use the same one.
- The logo is used as it is, see-through parts included. A black see-through logo gets a white background with rounded corners on the dark Presentation pages, so it stays readable. A logo that already has a white background, such as most JPGs, keeps it and gets the same rounded corners. A white see-through one has no background on the white Technical pages: use a dark or coloured version there.

## Technical report

**Technical (A4, full detail)** is for the crew and the integrator: A4 landscape pages with every figure.

![The Technical report window](img/09-report.jpg)

- **First page**: the main view, the key figures, and **Projectors used**: how many of each projector and lens, their lumens, and the overall total. The figures of each single projector are in the projector schedule.
- **Views**: tick the saved views to lay out. With no saved views the report uses a standard set: 3D, plan and elevation. Save your own with **Saved views** above the 3D view (see *Moving around the view*). Each picture shows the view with its own grid, beams, proxy, wire and scale figures. **Blend** follows the project in every picture, so the pictures match the figures. Small text under each picture gives the **average lux and contrast** of the lit surfaces you can see in that view (the contrast needs an ambient light above 0 lx). A wall seen edge-on, as in the plan, says "No lit surface faces this view". The Presentation shows the same line for its views and the Audience perspective.
- **Contrast**: with an ambient light set in the Brightness legend, the report adds a **contrast page** (map, scale and how the image will look: washed out, weak, readable or strong), the average contrast on the first page, and contrast columns in the surface table and the projector schedule. With no ambient light (0 lx) these are left out.

![The contrast page of the Technical report](img/09-contrast.jpg)

- **Photometric pages**: brightness, contrast and pixel size, each with a stepped colour scale. The brightness page also has the **histogram** (share of the lit surface at each value), as in the legend.
- **Surface table**: size, area, and lit share per surface.
- **Projector schedule**: every projector with its model, lens, position, aim, zoom, shift and lumens.
- **Projectors and lenses list**: how many of each projector and lens, for hire.
- **Through each lens**: a view from every projector.
- **Structures**: the truss and scaffold pull list: total pieces over all visible structures, and what each one is built from.

## Presentation report

**Presentation (client, dark 16:9)** is a dark, wide report for the client, page by page.

![The Presentation report window](img/09-presentation.jpg)

- **Pages**: tick a page to include it, and use the arrows to change the order. The pages are: Cover, Project overview, Projection system overview, Projector and lens, Projector positioning (plan), Mounting and projection angles, Projection coverage, Projected illuminance (with the histogram), Contrast in ambient light (only with an ambient light set), Brightness and uniformity, Pixel density, Views (standard and saved), Audience perspective, Technical summary, Conclusion and Thank you.
- **Text**: study type, title, location, client, prepared by, revision, date, overview, objectives, scope, assessment, outstanding requirements and disclaimer. Leave a field blank to have it written from the project (for example the title, date, overview and assessment).
- **Save as my default**: new projects start with these pages and your house text (study type, prepared by, objectives, scope, requirements and disclaimer). The job's own title, client and findings are not kept.
- Projectors that stand together and aim the same way are counted as one stack ("PJ 1 ×2").

## Opening and saving the report

**Open report** opens the pages in a new tab. Use *Print or save as PDF* there to save a PDF or print it. In the desktop app the report opens in your web browser.

In the claude.ai preview installed as an app, the report opens in your default browser too. Claude first asks you to allow the app access to this computer, and asks again after an update of the preview. If you don't allow it, or when you use the preview inside Claude, **Open report** saves the report as an `.html` file instead: double-click it to open it in your browser, then press *Print or save as PDF*.

## Send a share preview

**Share preview** in the tool bar saves `<project>.pjxV.html`: the stage in one file, for someone who does not have PJX Sim. Send it like any other file. The client double-clicks it and it opens in their browser: no installation, no sign-in, no internet.

![The share preview open in a browser](img/09-client-file.jpg)

They see what you see on the stage, with images and videos playing, and can only look: drag to look around, right-drag to slide, scroll to zoom. Nothing can be moved or changed. Their buttons:

- **Views**: your saved views, each with its own look. **Reset view** returns to the view with the star (see *Moving around the view*). With no star, it is the view you had when you saved the file.
- **Lux**, **Contrast** and **Pixel density**: the colour scales. Point at a surface to read its brightness, its contrast ratio (with a word for it, from washed out to strong) or its pixel pitch there. The scale has the same histogram as in PJX Sim: how much of the lit surface sits at each value.
- **Ambient light**: opens a slider with example places, from a blackout to a shopping mall. Slide to a brighter place and the picture washes out, as it would there. The contrast beside it drops, while the lux stays the projector's own light. It starts at the ambient light of your project.
- **Edge blending**, **Beams**, **Wireframe**: on or off.
- **Equipment**: every projector model and lens with its quantity, and the total.
- **Report**: the Technical report, with your logo.
- **Play / Pause**: only when the stage has a video.

![Contrast and the ambient light slider in the share preview](img/09-client-ambient.jpg)

Before you send it:

- The file is a copy of this moment. After a change, save a new one.
- Switched-off items, hidden layers and other design options are left out. The equipment, positions and full Technical report are inside for anyone who has the file.
- Videos travel inside the file, so its size is mostly theirs. PJX Sim shows the size after saving. Mail often stops at about 20 MB: use a file-sharing link above that.
- If a video has to be picked again first, PJX Sim names it and saves nothing.
- It needs a computer with Chrome, Edge, Safari or Firefox. See *Questions and fixes* for phones.

## CSV

**Download CSV** saves one row per switched-on projector of the active design option, array copies included, with every parameter: option, name, brand, model, lens, lumens, resolution, position (x, y, z in metres, Z up), pan, tilt and roll in degrees, throw ratio, lens shift in %, the lens's throw and shift limits, throw distance, image width and height, pixel size and lux at the image centre (an estimate), the group it sits in, its test pattern and colour, the ambient light, and the contrast at the image centre (an estimate, empty at 0 lx ambient). Below the projectors comes a list of how many of each projector and lens. Open it in any spreadsheet, or use it as a hire list.

**Structures CSV** saves the truss and scaffold pieces: totals first, then per structure.

Every brightness figure in the report and the CSV is marked as an estimate.
