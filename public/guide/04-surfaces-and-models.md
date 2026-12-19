# Surfaces and models

## Simple surfaces

**Surface** in the tool strip adds a wall, floor, box, column, curved screen or dome in front of the view. The **Surfaces** tab of the library has the same shapes plus ready-made sets. Change their size in the inspector under **Geometry**.

## Importing a 3D model

**Model** in the tool strip imports OBJ, GLB / glTF, DAE, FBX and SKP files. You can also drop the file on the window.

After import a **size check** card appears. It shows the model's width, depth and height as read with the guessed units, next to a person, box or car. If it looks wrong (a building the size of a shoe), pick the units the file was drawn in. You can also type the model's **Position** and **Rotation** on the card before you **Confirm size**.

Each import goes into its own group, named after the file. Moving or turning the group carries every part of the model; parts that came in separately keep their own names inside it.

You can change the **File units** and **Up axis in the file** later in the inspector. Every model is stored inside the project once, even when you use it several times.

## Size and scale

Under **Geometry** every surface and model has sizes in metres and a **Scale** in percent. With **Keep proportions** ticked, changing one changes the others with it. Untick it to stretch one axis.

![A surface in the inspector: Geometry sizes and scale](img/04-surface.jpg)

## Placing

Type **Position** and **Rotation**, or use the handles (see *Moving, turning and measuring*). **Put on floor** rests the bottom on the floor; **Centre** moves it to the middle of the floor.

## Content on a surface

Under **Content**, pick a video or an image for the surface: your projection content, placed by the model's own texture coordinates (a model without them gets a flat mapping over its two largest sides). It shows only where a projector set to the **Surface content** test pattern lights the surface, in **Coverage** mode, with shadows; everywhere else the surface looks as usual.

Videos play muted and looped. The **Play / Pause** buttons at the top centre of the view stop or start each video everywhere it shows; with more than one video, **Play all / Pause all** under them does every video at once. A video is linked to the file, not stored in the project: the desktop app reopens it from its place on disk, and the browser keeps its own copy so it loads again by itself. On another computer or browser you pick it once more. Images are stored in the project.
