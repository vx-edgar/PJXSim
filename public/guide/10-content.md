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

## UV maps

**What it is for:** checking how a picture wraps around a model before you make the content.

**How to use it**

1. Under **Content**, press **Test pattern** and pick a **UV map**.
2. Look for stretched, mirrored or turned cells: that is where the model's UVs need work.

![The UV colour grid on a wall](img/10-uv.jpg)

- Content follows the UV map made for the model in your 3D program. UVs beyond 0 to 1 repeat the picture. A model with no UV map gets a flat mapping over its two largest sides.
- A SketchUp face brings its UVs when it is painted with a texture; position that texture in SketchUp to lay out the map.
- Any test pattern can be content too. It is drawn at the surface's own width and height, so grid cells stay square and **Scan grid** shows the surface's name and size.
