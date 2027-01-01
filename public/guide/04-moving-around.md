# Moving around the view

How to look at the stage from anywhere, and how to change what the view draws.

## Mouse and keyboard

**What it is for:** getting to the angle you need.

| Do this | What happens |
|---|---|
| **Left drag** or **middle drag** | Slide the view |
| **Right drag** | Turn around the point under the mouse; that spot stays put |
| **Wheel** | Zoom towards the mouse. The nearer you are to what is under it, the finer the steps; it never stops, so you can go through a wall. On a trackpad, pinch to zoom and swipe with two fingers to slide |
| **Ctrl + right click** | Turn the camera to look at that spot, without moving it |
| **W A S D** | Fly forward, left, back and right. Hold **Shift** to go faster |
| **F**, or double-click a row in the Scene list | Zoom to fit the selection |
| **Right click** without dragging | Open the [action ring](05-selecting.md#the-action-ring) |

## Orbit and pan speed

**What it is for:** big moves across a large site, or fine ones beside a projector.

**How to use it**

1. Drag the slider under the view cube **up** to turn and slide further with the same drag, to 2×, or **down** for finer moves, to 0.1×.
2. Right-click it to go back to **1×**.

![The speed slider under the view cube](img/04-speed.jpg)

PJxSim keeps the speed for all your projects. The wheel and **W A S D** have their own. In a low window the slider gets shorter and the legend keeps to its left; only in a very small view does the slider stand beside the cube.

On an iPad or tablet, press the **gauge** at the foot of the rail under the cube and slide up or down: a big slider pops out beside it.

## The view cube

**What it is for:** looking straight at one side, and never losing your direction. It turns with the camera.

**How to use it**

1. Click a face, such as **Front** or **Top**, to look straight at it.
2. Press **3D** to go back to the perspective view, or **ISO** for 3D with parallel lines, handy for drawings.
3. Use the buttons under it to zoom and fit.

![The view cube and its buttons](img/04-cube.jpg)

The buttons, from left to right: **−** and **+** zoom. **Zoom extents** fits every surface and model. **Frame selection** fits what is selected. **Fit all** fits everything visible, projectors and seats too, without turning the camera.

On an iPad or tablet everything stands in one rail under the cube. The first two are switches, and show what is on: **3D** or **ISO**, and **World** or **Object** handles. Then **Zoom extents**, **Frame selection** and **Fit all**. The last two, **zoom** and **speed**, are sliders: press one and slide, and a big slider pops out beside the rail until you let go (up is closer, or faster). A pinch zooms too.

![The rail on an iPad](img/04-cube-tablet.jpg)

## The view bar

**What it is for:** choosing where you look from, what shows and how it is drawn. The buttons are grouped by what they do.

![The view bar](img/04-viewbar.jpg)

1. **Camera:** the layout, **Perspective** (3D), **Top**, **Front**, **Side**, **Through lens**, **From seat** and **Saved views**. The flat views read like a plan or an elevation. On a laptop screen they are on the view cube.
2. **What shows:** **Grid** (G), the floor grid ([its size](28-settings.md#floor-grid) is in Settings), which stands upright behind the scene in **Front**, **Back**, **Left** and **Right**, **Ruler**, **Dims** (dimensions, Alt/⌥ D), **Beams** (B) and **Scale**.
3. **How it is drawn:** **X-ray**, **Boxy** and **Simplify**.
4. **Analysis:** the [analysis modes](18-analysis.md).

Each button is explained below.

## Look through a lens

**What it is for:** seeing exactly what a projector sees: what its image covers and what blocks it.

**How to use it**

1. Press **Through lens** (Lens) in the view bar and pick a projector.
2. The frame is the projector's whole picture, in its own shape (such as 16:10) whatever the shape of the window. What lies outside it is dimmed.
3. Press **Perspective** (3D) to go back.

![Looking through a projector's lens](img/04-lens.jpg)

**Look through lens** in the inspector and **View from projector** in the action ring do the same.

## Ruler and crosshair

**What it is for:** reading places and sizes straight off the view, and seeing what lines up with what.

**How to use it:** press **Ruler**, beside Grid. Rulers stand along the top and left of the view, in the unit from [Settings](28-settings.md#units-and-view), and the mouse pointer becomes a crosshair as wide as the view. Its place is marked on both rulers. Press **Ruler** again to turn it off.

A 3D, lens or seat view turns to **ISO** when you switch the ruler on, because ISO has no perspective. Switching it off brings the view back. Top, Front and Side stay as they are. You can still pick **3D** while the ruler is on.

![The rulers and the crosshair in the Front view](img/04-ruler.jpg)

- **Top, Front, Side and the other flat views:** the rulers read the project's own X, Y and Z, named at the end of each ruler.
- **3D, ISO, through a lens and from a seat:** 0 is at the item you selected, else at the point the view turns about. Sizes are true at the distance named at the top left, for what faces you: things nearer look bigger, things further away smaller. For an exact size use **Measure**.
- **Measure and Tape:** the big crosshair jumps to the corner or edge they snap to.
- **Split view:** the rulers and the crosshair belong to the view you work in.
- **On the iPad:** the crosshair goes where you touch.

## Beams

**What it is for:** seeing where every projector throws, and what stands in the way.

**How to use it:** press **Beams** (B). With it off, only the selected projector shows its beam. Each line is light with a dark edge, so it shows over any background and any colour of the maps.

![All beams on](img/04-beams.jpg)

## X-ray

**What it is for:** seeing what stands behind or inside something.

**How to use it:** press **X-ray**. Surfaces and models turn see-through with their edges drawn; truss, scaffold and projectors become lines. Light, shadows and all figures stay the same.

![X-ray on](img/04-wire.jpg)

## Boxy

**What it is for:** keeping the view quick with many projectors.

**How to use it:** press **Boxy**, or **Ctrl + B** (**⌘ B** on a Mac). Library projectors are drawn as a plain box and lens of the same size. Beams, throw and shadows stay the same. Press it again for the detailed models.

## Simplify

**What it is for:** choosing between smooth movement and full detail while you move.

**How to use it:** press **Simplify**, beside Boxy, or **Alt + S** (**⌥ S** on a Mac). It is on until you turn it off, and stays as you leave it.

- **On:** while you orbit, pan, zoom or drag, [big models](09-models.md#big-models) are drawn as a lighter copy, and [trusses and scaffolds](12-truss-and-scaffold.md#boxes-while-moving) as plain boxes. When you stop, everything is back in full.
- **Off:** they stay in full while you move. Big projects can feel slow.

Light models never change, because they already move fast.

## Scale reference

**What it is for:** checking that a model has its true size.

**How to use it:** select the model, press **Scale** and pick a **Person**, **Box** or **Car** to stand beside it.

## Saved views

**What it is for:** coming back to the same picture with one click, laying out the report, and giving your client ready-made views.

**How to use it**

1. Set the camera, the analysis mode and the look you want.
2. Press **Saved views** (Views), type a name (4) and press **Save current view**. Or press **Shift V** to save it at once as View 1, View 2 and so on.
3. Pick a view in the list to bring it all back. The camera glides there, starting and stopping softly.

![The saved views list](img/04-saved-views.jpg)

- The **star** (1) makes it the default view: it is the main picture of both [reports](25-reports.md#the-main-picture), and the [share preview](26-share-preview.md) opens on it. One view at a time has the star.
- Click or scroll in the 3D view to skip the rest of a glide. If your device is set to **reduce motion**, views change at once.
- The **highlighted** view is the one you last opened, saved or updated. It stays lit when you move the camera, so you know which one to update.
- **Update** (2, the round arrow) replaces the view with what you see now, under the same name.
- **Rename** (3, the pencil) changes its name. The **×** deletes it.
- To change their **order**, drag their pictures under **Views** in [the report](25-reports.md#the-report-window).
- **PNG** (5, the picture) saves the view as a `.png` picture, 16:9, for a slide or a message. It shows the view as you saved it; the legend is not on it.

A view keeps the camera, the analysis mode, and Grid, Beams, Boxy, X-ray, Scale and Blend, on or off. A view saved before 23 December 2026 has no look stored; press **Update** to add it.

## From a seat

**What it is for:** seeing the show as the audience does.

**How to use it**

1. Press **From seat** (Seat) and pick a seat or a person.
2. **W A S D** turn your head. On the iPad, push the **joystick** at the bottom left of the view: further is faster, and letting go stops. Click or tap anywhere else to go back.

![The joystick on the iPad](img/04-seat-stick.jpg)

See [People and seats](11-people-and-seats.md) to add them.

## Split view

**What it is for:** working in plan, elevation and 3D at the same time, like a CAD program.

**How to use it**

1. Press the first button of the view bar and choose **Two, side by side**, **Two, one above the other** or **Four views**.
2. Choose what each pane shows from the list in its corner: perspective, isometric, a flat view, a projector's lens or a seat.
3. Click in a pane to make it the active one, with the bright frame. The view bar and the view cube work on that pane.

**X-ray**, **Beams** and **Boxy** are under each view and change only that view.

![Four views at once](img/04-split.jpg)

Selecting, handles, aiming and measuring work in every pane. **One view** shows the active pane large again.

## Show or hide the panels

**What it is for:** giving the 3D view the whole window.

**How to use it**

1. Press the **handle** in the middle of a side panel's inner edge to fold that panel away: Scene, Layers and Add on the left, the inspector and Info on the right.
2. Press it again, at the edge of the window, to bring the panel back.
3. Drag the handle to resize the panel, or all the way to the edge to hide it.

![Both panels folded away](img/04-panels.jpg)

PJxSim remembers which ones are folded. On an iPad held upright one handle folds both: see [Held upright](28-settings.md#held-upright).

## Axes, units and labels

- **Z is up** everywhere: in the fields, the handles, the report and the CSV. X is left / right and Y is front / back. Red is X, green is Y, blue is Z.
- Lengths are in mm unless you pick cm, m or inches in [Settings](28-settings.md). Angles are in degrees. Lens shift is in percent of the image width (horizontal) or height (vertical). Pixel size is in millimetres.
- The selected projector shows its image **width** and **height**, **throw ratio** and **throw distance** in the view. Under the **+** it shows its own brightness there (lux, an estimate) and its pixel size.
