# Content on surfaces

## Show an image or video

**What it is for:** seeing your real show content on the building, cut by shadows and only where the light reaches.

**How to use it**

1. Select the surface. Under **Content** in the inspector, press **Choose an image…** or **Choose a video…**.
2. Select the projectors that light it and choose **Surface content** as their [test pattern](15-test-patterns.md).
3. Stay in **Coverage** mode; content shows only there.

![Content on a façade, lit by two projectors](img/10-content.jpg)

To put one picture on a whole model, select the model's group and use **Content** there. **Replace…** picks another file, **Remove** takes it off.

## Play videos

**What it is for:** checking movement and timing on the surface.

**How to use it:** press **Play / Pause** at the top centre of the view. There is one button per video, and **Play all / Pause all** when there is more than one.

![The play button of a video](img/10-video.jpg)

Videos play muted and on a loop. A video is linked to its file, not stored in the project: this computer opens it again by itself, but on another one you pick it once more. Images are stored in the project. **H.264 MP4** plays everywhere.

## Live NDI source

**What it is for:** seeing the live output of your media server, a camera or another computer on the surface while you plan. NDI sends video over the network.

**In the Mac and Windows app only.** A browser, and so the iPad, can't receive NDI: there the surface shows a card with the name of the source.

**How to use it**

1. Install the free NDI Tools from [ndi.video/tools](https://ndi.video/tools/) on this computer, once.
2. Send NDI from the other program or computer, on the same network.
3. Select the surface. Under **Content** press **NDI source…** and pick the source from the list.
4. Set the projectors that light it to **Surface content**, as for a video. A projector set to **Video** can also show a source straight.

![Choosing a live NDI source](img/10-ndi.jpg)

![A live NDI source on a façade](img/10-ndi-live.jpg)

- **Pause** at the top of the view holds the picture as it is; **Play** goes on live.
- The project keeps only the name of the source. When it is on the network again, the picture comes back by itself.
- A report shows the picture of the moment you open it. A share preview leaves the source out.
- A source wider than 1920 pixels is shown at half its size or less, to stay smooth.
- The first time, a Mac asks if PJxSim may find devices on your network. Choose **Allow**.

NDI® is a registered trademark of Vizrt NDI AB. [ndi.video](https://ndi.video)

## UV maps

**What it is for:** checking how a picture wraps around a model before you make the content.

**How to use it**

1. Under **Content**, press **Test pattern** and pick a **UV map**.
2. Look for stretched, mirrored or turned cells: that is where the model's UVs need work.

![The UV colour grid on a wall](img/10-uv.jpg)

- Content follows the UV map made for the model in your 3D program. UVs beyond 0 to 1 repeat the picture. A model with no UV map gets a flat mapping over its two largest sides.
- A SketchUp face brings its UVs when it is painted with a texture; position that texture in SketchUp to lay out the map.
- Any test pattern can be content too. It is drawn at the surface's own width and height, so grid cells stay square and **Scan grid** shows the surface's name and size.
