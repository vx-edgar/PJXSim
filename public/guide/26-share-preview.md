# Share preview

**What it is for:** letting a client look around the stage in 3D, with nothing to install. You send a link or a file; it opens in their browser without sign-in. They can look, not change anything.

![The share preview open in a browser](img/26-share.jpg)

## Send one

**How to use it**

1. Save the views the client should see, and give the first one the **star** (see [Saved views](04-moving-around.md#saved-views)). The preview opens on it, just as you saved it. With no star it opens in 3D from the front.
2. Press **File › Share preview** and choose what to make.
3. Press **Preview** to see the page your client will get. Then **Get the link** or **Save the file** sends out exactly that page; nothing leaves your computer before.

![Preview shows the client's own page](img/26-look.jpg)

![The Share preview window](img/26-share-dialog.jpg)

| Choice | What your client sees |
|---|---|
| **Snapshot link** | The stage as it is now. Later changes don't show. Make as many as you like, like versions |
| **Live link** | Always the latest. See [Live link](#live-link) |
| **Save a file** | One `.pjxV.html` file you send yourself. It never changes, and opens without internet |

Links need the [shared folder on Google Drive](34-shared-folder.md). Whoever has the link can view; they need no Google account.

Before you send it:

- Switched-off items, hidden layers and options you did not tick are left out. The equipment, positions and the full Technical report are inside for anyone who can open it.
- Without videos it aims to stay under 10 MB: PJxSim sends only the shape of an imported model, not its own materials and pictures, and makes images smaller. Very detailed models lose their smallest details.
- Videos are made smaller for the web first, see [Smaller videos](#smaller-videos). A long one can still go over 10 MB.
- If a video has to be picked again first, PJxSim names it and makes nothing.
- A file needs a computer with Chrome, Edge, Safari or Firefox: an iPhone or iPad shows only a still picture of it.

## Smaller videos

**What it is for:** a share that opens fast. A 30-second Full HD video of 23 MB travels as about 12 MB and looks almost the same (only the finest texture gets a little softer); big masters shrink far more, 88 MB to about 4 MB in one test.

**How to use it:** nothing to press. While the share is made, the progress bar says **Making the videos smaller…**. That takes about as long as the video plays, less on a fast computer, and only once per video until you close PJxSim.

- Your project and the video you imported stay exactly as they are. Only the copy in the share is smaller.
- A video larger than Full HD goes down to as many pixels as Full HD, in its own shape: 3840 × 2160 becomes 1920 × 1080, a wide 7680 × 1080 becomes 3840 × 540. The frame rate stays; the sound, which PJxSim never plays, is left out.
- A video that is already small, or that your browser can't convert (HAP), travels as it is. **ProRes** is converted, so it plays for your client too.

## Choose the options

**What it is for:** showing one or several [design options](24-layers-and-options.md), and keeping the others to yourself.

**How to use it:** tick them under **Options your client sees**. With more than one, your client picks from **Option** at the bottom and compares them from the same spot, on one colour scale. In a project with [zones](24-layers-and-options.md#zones) you tick zones here, and each opens from its own view. While the page is made, the stage shows each ticked option for a moment.

![The client picks an option](img/26-share-options.jpg)

## Choose the dimensions

**What it is for:** showing the measurements your client needs, and keeping the others to yourself.

**How to use it:** untick them under **Dimensions your client sees**; **All** ticks or unticks the whole list. Each line has its name or its length, with the item it is on. With several options ticked, each has its own list. Everything is ticked at first. Tape guides are in the list too; what is switched off in the Scene list is not, because it is never sent.

![Tick the dimensions your client sees](img/26-dimensions.jpg)

An unticked dimension is left out of the stage, the opening picture and the report of that share, and stays in your project. A **live link** keeps your ticks at every Save, and shows dimensions you draw later. To change them on a snapshot link, press **Change version** and pick **The stage as it is now**.

## Live link

**What it is for:** walking a client through your work, or letting them always find the latest behind one link.

**How to use it**

1. Choose **Live link** and send it.
2. Work as usual. Every **Save** puts the new version behind the same link.
3. With the [live cursor](34-shared-folder.md#the-live-cursor) set up, your client also sees your cursor with your name, and every change while you make it, saved or not.

**Live** in the title bar shows that your changes go out. Click it to pause: their stage stays as it is until you click again. New models, pictures and videos, and the report, show after your next Save; the client then gets a **Load the new save** button.

![What the client sees of a live link](img/26-live.jpg)

## PIN code

**What it is for:** a link that got forwarded is no use without the PIN.

**How to use it:** type at least 4 characters under **PIN code** before you make the share. The client types it once each time they open it. The whole page is locked with it, its picture and name included. A short PIN can still be guessed by someone determined, so use a longer one for a secret show.

Forgot it? It is under **Shared so far**.

## Everything you shared

**What it is for:** finding a link or a PIN again, and stopping, starting or deleting a link.

**How to use it:** open **File › Share preview** again. **Shared so far**, on the right, lists every share of this project with its kind, options, date and PIN. **Copy link** gives you the link again. The switch at the end of a line says **Sharing**; switch it off to close the link: nobody can open it any more, but its line stays, with the date you stopped it. Switch it on again to open the same link, with the same PIN, so your client can use the one they already have. A snapshot shows the stage as it was; a live link shows the project as it is now.

A page a client has open closes too, within seconds. A file you sent can't be taken back. The pages of stopped links wait in **Client links** in your shared folder.

To take a share off the list, press the bin at the end of its line and then **Delete**. That is for good: the link never works again, and the versions kept with it and its views go too. For a file, only the line goes. The list is kept in the project, so save the project after you share, stop or start.

![Shared so far](img/26-shared.jpg)

## Change what a link shows

**What it is for:** sending one link and deciding later which version is behind it.

**How to use it**

1. Under **Shared so far**, press **Change version** on a snapshot link.
2. Pick **The stage as it is now**, one of your [snapshots](03-home-and-projects.md#snapshots), or a version you shared before.
3. Press **Change the link**.

![Change version](img/26-change-version.jpg)

The link and the PIN stay the same, also while your client has it open: their page changes within seconds, and asks for the PIN again if there is one. What the link showed before is kept as a version, so you can go back to it. A live link always follows the project.

To make a new link from a snapshot, choose it under **Your client sees** before you press **Get the link**.

## Count the views

**What it is for:** knowing if your client opened the share, how many times, and when.

**How to use it:** open **File › Share preview**. Under each share it says **Viewed 3 times** with the last time. Click it for the date and hour of each view, in your own time zone. The count goes on when you stop and start a link.

![Each view with its date and hour](img/26-views.jpg)

- A view counts once the page opens, after the PIN if it has one. Opening it again in the same tab within ten minutes counts as one, and your own **Preview** does not count. Your own visits to the link do.
- Only the time is kept. It does not say who looked.
- This needs the [live cursor](34-shared-folder.md#the-live-cursor) set up, with the rules from 30 December 2026 or later. Until then the list says so.
- Not counted: snapshots and files made before this version, a live link until your next Save, and a file opened without internet.

## What the client can do

Drag to look around, right-drag to slide, scroll to zoom. The buttons:

| Button | What it is for |
|---|---|
| **Views** | Your saved views, each with its own look |
| **Lux**, **Nits**, **Contrast**, **Pixel density** | The colour scales. Point at a surface to read its value. Lux is the light that lands on it; nits is what it sends back, with its [gain](08-surfaces.md#gain) |
| **Edge blending**, **Beams**, **X-ray** | On or off |
| **Projector border**, **Projector ID** | The line round each projector's image, and its name on it. They start as you set them under [Test pattern](15-test-patterns.md#pattern-options); where no projector has one, the button puts it on all of them. Only there when a projector shows an image, a video, a pattern or surface content |
| **Ambient light** | A slider from a blackout to a shopping mall. The picture washes out as it would there |
| **Equipment** | Every projector and lens, with quantities and the total. Truss and scaffolding by type and size, such as 5 towers of 2.07 × 2.07 × 7.5 m; click **All pieces** for the parts |
| **Report** | The Technical report, with your logo |
| **Play / Pause** | Only when the stage has a video |
| **Reset view** | Back to the view with the star. With no star, 3D from the front with the whole stage in sight |

![The nits scale in the share preview](img/26-share-nits.jpg)

![Contrast and the ambient light slider in the share preview](img/26-share-ambient.jpg)

![The Equipment list with the structures summed up and their pieces open](img/26-share-equipment.jpg)
