# Client file: design

Status: waiting for Edgar's OK. Nothing is built.

## What Edgar asked for

- "Give a client a small file to preview the simulation without them having to install pjxsim."
- "This should include the surfaces content, video, image etc. My goal is for them to see what I'm seeing in the stage, but without them able to edit. Only pan around and orbit."
- Client buttons: saved views, lux (value on hover), pixel density (pixel pitch on hover), edge blending, play / pause, beams on / off, wireframe, equipment total, and the technical report.
- "In the save view I can pick which one is the default view, and that will be the reset view in the viewer."
- A file name and icon of its own that still opens in the browser: `.pjxV.html`.

## What it is

A new **Client file** button in the File group writes one file, `<project>.pjxV.html`. The client double-clicks it and it opens in their browser: the same live 3D stage, from Edgar's default view. No install, no internet, no account.

**The client sees** what the stage shows at that moment: surfaces, models, projectors, people, dimensions, the content on the surfaces (images, test patterns, playing videos), the analysis mode, Blend, Solo, Grid, Beams, Proxy, Wire and Scale. Project name and logo (when the project has one) sit top left, the PJX Sim logo top right and on the browser tab.

**The client can** drag to orbit, right-drag to pan, scroll to zoom (one finger, two fingers and pinch on a touch screen), and use these buttons:

| Button | What it does |
|---|---|
| **Views** | Lists Edgar's saved views. Picking one applies its camera, analysis mode and look, like in the app. Hidden when none are saved. |
| **Lux** | Colours the stage by brightness with its scale. Hovering (tapping on a touch screen) shows the lux at that spot, marked "estimate". Press again for the picture. |
| **Pixel density** | The same for pixel pitch: millimetres, with pixels per metre under it. |
| **Edge blending**, **Beams**, **Wireframe** | On / off. They start as on Edgar's stage. |
| **Equipment** | Projector and lens models, quantities, total lumens and a **Total** row, like the table on the report's first page. Cameras, motorized screens and structure pieces are listed too when the project has any. |
| **Report** | Opens the technical report over the stage, with its own "Print or save as PDF" button. |
| **Play / Pause** | All videos together. Hidden when there are none. |
| **Reset view** | Back to the default view, with its mode and look. |

**The default view:** in PJX Sim, each row of the Views menu gets a star. One view at a time can be starred; pressing the star again clears it. The client file opens on the starred view and **Reset view** returns to it. With no star, it opens from the camera Edgar had when he pressed the button. The star is saved in the project.

**The client can't** select, move, change or save the project. The buttons change only what the client sees, and nothing is remembered when the file is closed. That code is not in the file.

## Rules

- With no default view, it opens in 3D: if the active view is a flat, lens or seat view, from the last 3D camera.
- A flat saved view (Top, Front) stays flat, and left drag slides it. A seat view opens from that seat's eyes in 3D.
- Lux and Pixel density are one at a time. The hover number matches the colour under it: it counts blending, ambient light and shadows. Where no light lands it says "No projection here".
- The colour scale is fitted when the file is made, so it opens right. It has no controls and no area bars.
- The report is made when the file is saved. It is the same technical report Edgar opens, so it always shows the full project details and ignores Solo.
- Videos and images travel inside the file. A video that isn't loaded on Edgar's machine stops the export with its name, so a client never gets a blank wall.
- Hidden items, other design options, saved report settings, sprinkle data and unused files are left out. Live copies and components are flattened to plain items.
- Selection boxes, handles and the small axes of groups and anchors don't show.
- No size cap. After saving, the app says the size; over 25 MB it adds that the file may be too big for email.
- Where scripts can't run, the file shows a still picture of the stage and "Open this file in Chrome, Edge, Firefox or Safari on a computer to look around in 3D."

## Limits to know

- **iPhone and iPad:** tapping an .html file in Files, Mail or Messages runs no scripts ([Hostsmith's test](https://hostsmith.net/blog/open-html-file-on-iphone/)), so those clients get the still picture. Android varies. A web link would fix both, and needs hosting (phase 4).
- **Name and icon:** Windows usually hides `.html`, so the file reads `Old Town Hall.pjxV`. Its icon in the folder is the browser's; only an installed app can change that.
- **The report tells all:** throw distances, positions and lens settings travel in every client file.
- **Privacy:** the client can't edit, but a technical person could dig the model or video out of the file. Every format that shows live 3D has this limit.
- **Video format:** it must play in the client's browser. H.264 `.mp4` is the safe choice; ProRes or HEVC `.mov` may stay dark.
- **Email:** Outlook doesn't list .html among its [blocked attachments](https://support.microsoft.com/en-us/outlook/blocked-attachments-in-outlook), but a company's own filter may stop it. A zip or a file-transfer link gets round that.

## What was tested (throwaway trial, not in the repo)

A trial file with a facade model, two PT-RQ35K2 projectors, five people and a playing video was opened from disk in Chromium with the network off.

- The trial already had the colour fix below. It opened, the video played, orbit worked, and click + Delete removed nothing.
- All the buttons worked: hover read 137 lux and 4.9 mm (204 px/m) on the wall, and less light in a person's shadow.
- Size 4.3 MB: about 0.65 MB viewer, 1.5 MB people, 0.4 MB projector bodies, 0.5 MB video, 1.2 MB report (8 pages).
- The star in the Views menu is only a drawing on a screenshot so far.
- Not tested: Safari, Firefox, Edge, a real graphics card, the desktop app.
- **A fault in today's app turned up:** in the classic renderer a video on a surface shows paler than it is. Source colour 120,40,160 shows as 118,39,158 from an image, but 180,110,204 from a video. The plan fixes it first, or clients would see washed-out content.

## Approaches

| | One HTML file with the live 3D (picked) | 3D model file (GLB) | Web link | Small viewer app |
|---|---|---|---|---|
| Client needs | a browser | a 3D viewer | internet | to run an unknown .exe |
| Moving video | yes | no | yes | yes |
| Same picture as the stage | yes, same code | no, the light is baked in | yes | yes |
| Phones | still picture on iPhone | some | yes | no |
| Cost | none | none | hosting | a build per system |

Picked by Claude under Edgar's standing rule (take the recommended option and tell him). He can overrule it.

## Not in this version

The Presentation report, Overlap / Sharpness / Cameras buttons, a way to leave the report or single buttons out, full screen, a password, an expiry date, comments, a web link.

## Left to the builder

Exact spacing and copy of the client page, within the app's neutral greys.
