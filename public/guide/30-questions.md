# Questions and fixes

## The model came in tiny, huge or lying down

The file was drawn in other units than PJxSim guessed. Select the model and change **File units** in the inspector (or pick **Import units** on the size check right after the import), and check it against the **Scale** person, box or car. If it lies on its side, change **Up axis in the file**.

## I can't move or click something in the view

If a click selects it but it has no handles and its fields are grey, it is locked. Press **Unlock** at the top of the inspector, click its lock in the Scene list, right-click it and press **Unlock**, or use **Unlock all** in the action ring (**More…**). If a click doesn't select it at all, its layer is locked: unlock that in the **Layers** tab.

## Something gives no light, or casts no shadow

It is switched off (H, or the eye in the Scene list), on a hidden layer, or on another design option. Switched-off items are also left out of stats and the report.

## The lens won't zoom or shift any further

The sliders stop at the lens's limits from its data sheet; at the edge the shift pad dot and the image outline turn orange. Pick another lens, move the projector, or choose **Custom lens** to see what a lens would need; the inspector then lists library lenses that can do it.

## My test pattern or content doesn't show

Patterns and surface content show only in **Coverage** mode. Surface content also needs a projector set to the **Surface content** test pattern, lighting that surface.

## A video is missing after I reopened the project

Videos are linked, not stored in the project file. Pick the video again with **Replace video…** on the surface (or **Video** on the projector). The same browser or the desktop app reopens it by itself.

## My client sees only a still picture

An iPhone or iPad does not run a file opened from Mail or Files, so the share preview shows its picture and a line of help there. The same happens in the preview of a mail program. Save the file on a computer and double-click it.

## A video is black in the share preview

The share has the video as you imported it, because your browser could not [make it smaller](26-share-preview.md#smaller-videos), and the client's browser can't play that kind. **H.264 MP4** works everywhere; HAP and some H.265 files don't. Convert the video, pick it again on the surface, and save a new share preview.

## Some buttons of the view bar or tool bar are missing

The window is too narrow for all of them. The last analysis modes (Brightness, Cameras) or **Blend** and **Clearance** then fall off the right edge. Make the window wider, zoom the browser out (Ctrl/⌘ −), or drag the side panels narrower.

## The view is slow

Turn on **Fast view** and **Plain projector bodies while moving** in [Settings](28-settings.md#graphics), or **Boxy** in the view bar, hide what you don't need with layers, and keep imported models light. Big models already move in a [lighter copy](09-models.md#big-models), made just after they load. On a slow computer the picture gets softer while it moves and sharp again when you stop. During a drag only the moved projector's shadows are redrawn; the rest catch up a moment after you stop. Moving a model redraws the shadows of the projectors that can see it. On a Windows laptop with two graphics chips, the desktop app asks for the fast one by itself; if the Graphics line still names a built-in chip, plug the laptop in and update its graphics driver. In Task Manager, the work shows under the Microsoft Edge WebView2 processes grouped below PJxSim, so PJxSim itself uses little memory.

## How do I move a project to another computer?

**Save** (Ctrl/⌘ S) downloads one `.pjx` file with everything in it, models and images included. On the other computer, press **File › Open** or drop the file on the window. Pick videos again there.

## I changed something by mistake

**Undo** (Ctrl/⌘ Z) steps back one change at a time. To go back further, **File › Versions** lists earlier saves; restoring one keeps the current state as a version too.

## How accurate are the brightness figures?

They are planning estimates: lumens × optical efficiency spread over the image area, adjusted for the angle of the light. Nits count each surface's gain. Lamp ageing is not included, and ambient light is never added: it shows as lower contrast. Check them on site.

## Where are my projects stored?

In this browser (or the desktop app) on this computer, saved a moment after every change. Nothing is sent to a server. Clearing the browser's site data removes them, so **Save** a file of any project you want to keep.
