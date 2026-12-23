# Client file: design

Status: waiting for Edgar's OK. Nothing is built.

## What Edgar asked for

- "Give a client a small file to preview the simulation without them having to install pjxsim."
- "This should include the surfaces content, video, image etc. My goal is for them to see what I'm seeing in the stage, but without them able to edit. Only pan around and orbit."

## What it is

A new **Client file** button in the File group writes one `.html` file. The client double-clicks it and it opens in their browser: the same live 3D stage, from the camera Edgar had when he pressed the button. No install, no internet, no account.

**The client sees** what the stage shows at that moment: surfaces, models, projectors, people, dimensions, the content on the surfaces (images, test patterns, playing videos), the analysis mode, Blend, Solo, Grid, Beams, Proxy, Wire and Scale. Project name and logo (when the project has one) sit top left.

**The client can** drag to orbit, right-drag to pan, scroll to zoom (one finger, two fingers and pinch on a touch screen), and press **Reset view**.

**The client can't** select, move, change, save or export anything. That code is not in the file.

## Rules

- Opens in 3D. If the active view is a flat, lens or seat view, it opens from the last 3D camera.
- Videos and images travel inside the file. A video that isn't loaded on Edgar's machine stops the export with its name, so a client never gets a blank wall.
- Hidden items, other design options, saved views, report text, sprinkle data and unused files are left out. Live copies and components are flattened to plain items.
- When the stage shows Pixel size or Brightness, its scale shows too, read-only and marked as an estimate.
- Selection boxes, handles and the small axes of groups and anchors don't show.
- No size cap. After saving, the app says the size; over 25 MB it adds that the file may be too big for email.
- Where scripts can't run, the file shows a still picture of the stage and "Open this file in Chrome, Edge, Firefox or Safari on a computer to look around in 3D."

## Limits to know

- **iPhone and iPad:** tapping an .html file in Files, Mail or Messages runs no scripts ([Hostsmith's test](https://hostsmith.net/blog/open-html-file-on-iphone/)), so those clients get the still picture. Android varies. A web link would fix both, and needs hosting (phase 4).
- **Privacy:** the client can't edit, but a technical person could dig the model or video out of the file. Every format that shows live 3D has this limit.
- **Video format:** it must play in the client's browser. H.264 `.mp4` is the safe choice; ProRes or HEVC `.mov` may stay dark.
- **Email:** Outlook doesn't list .html among its [blocked attachments](https://support.microsoft.com/en-us/outlook/blocked-attachments-in-outlook), but a company's own filter may stop it. A zip or a file-transfer link gets round that.

## What was tested (throwaway trial, not in the repo)

A trial file with a facade model, two PT-RQ35K2 projectors, five people and a playing video was opened from disk in Chromium with the network off.

- The trial already had the colour fix below. It opened, the video played, orbit worked, and click + Delete removed nothing.
- Size 3.1 MB: about 0.65 MB viewer, 1.5 MB people, 0.4 MB projector bodies, 0.5 MB video.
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

Buttons for the client (saved views, analysis modes, play / pause, full screen), a password, an expiry date, comments, a web link.

## Left to the builder

Exact spacing and copy of the client page, within the app's neutral greys.
