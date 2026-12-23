# Moving around the view

## Mouse

| Mouse | What it does |
|---|---|
| **Left drag** | Pan: slide the view. |
| **Middle drag** | Pan too. |
| **Right drag** | Orbit around the point under the cursor when you start the drag (a surface, or the floor): that spot stays put while the view turns. |
| **Right click** (no drag) | Open the action ring (see *Moving, turning and measuring*). |
| **Ctrl + right click** | Turn the camera to look at the spot you clicked (a surface, or the floor), without moving it. |
| **Wheel** | Zoom towards the mouse. On a trackpad, pinch to zoom; a two-finger swipe pans. |
| **Click** | Select an item. |
| **Alt/⌥ click** on a surface | Aim the selected projector at that spot. |

Double-click an item in the **Scene** list, or press **F**, to frame the selection: the view zooms to fit it.

## Split view

![Four views at once](img/03-split.jpg)

The first button of the view bar chooses the layout: **One view**, **Two, side by side**, **Two, one above the other** or **Four views**. With four, the panes start as Top, Front, Right and Perspective, with the perspective one bottom right.

- The list in the corner of each pane sets what it shows: perspective, isometric, a flat view, through a projector's lens or from a seat.
- Click, drag or scroll in any pane and it becomes the active one, with a bright frame. The view bar, the view cube and the zoom buttons work on the active pane.
- Selecting, handles, aiming and measuring work in every pane, and a change shows in all of them at once.
- Going back to **One view** shows the active pane large. The split remembers its views until you close the app.

## Keyboard flying

Hold **W A S D** to fly forward, left, back and right through the scene; hold **Shift** to go faster. It is the quickest way to walk through a room or along a façade. When you look from a seat, W A S D turn your head instead of moving.

## The view bar

![View buttons and analysis modes](img/03-viewbar.jpg)

The bar above the view holds the camera buttons on the left and the analysis modes on the right (see *Analysis modes*).

- **3D** (Perspective): the normal 3D view. Pan, orbit and zoom freely.
- **Top**, **Front**, **Side**: flat views without perspective, so they read like a plan or an elevation. On a laptop screen these are on the view cube instead.
- **Lens** (Through lens): pick a projector to see the scene exactly as it sees it, with its image frame. What its image covers and what blocks it are plain to see. Press **3D** to go back.
- **Grid** (G): the 1 m floor grid on or off.
- **Beams** (B): the light cones of every projector on or off. The selected projector always shows its beam.
- **Proxy**: draws every library projector as a plain box and lens of the same size as the real ones, instead of the maker's detailed model. Use it when moving around a big rig feels slow; beams, throw and shadows stay the same.
- **Wire**: see through everything, like X-ray in SketchUp. Surfaces and models turn see-through with their edges drawn, and truss, scaffold and every projector body and lens become wireframe. Light, shadows and all figures stay the same.
- **Scale**: stand a **Person**, **Box** or **Car** beside the selected model, so a model drawn in the wrong units shows at a glance.
- **Views** (Saved views): type a name and press **Save current view** to keep the camera position, the analysis mode and how the scene looks: **Grid**, **Beams**, **Proxy**, **Wire**, **Scale** and **Blend**, on or off. Pick a saved view to bring all of it back. A view saved before 23 December 2026 has no look stored, so it leaves the display as it is; press **Update** to add it. **Update** beside it replaces it with the camera, analysis mode and look you have now, under the same name; undo brings the old one back. **Rename** changes its name: type and press Enter. The **star** makes it the default view: the share preview opens on it and returns to it with **Reset view** (see *Report and CSV › Send a share preview*). One view at a time has the star; press it again to have none. The **×** deletes it. **Shift V** saves the current view at once, named View 1, View 2 and so on. The report can lay out the views you save.
- **Seat** (From seat): put the camera at a seat's eye height, as that person in the audience sees the show, or at the eyes of a person from the Library. Click anywhere in the view to go back to where you were.

![Looking through a projector's lens](img/03-lens-view.jpg)

![The saved views list, with the star, Update and Rename on each view](img/03-saved-views.jpg)

## View cube

![The view cube](img/03-viewcube.jpg)

The cube in the top right corner of the view turns with the camera, so it always shows which way you are looking. Click a face (Front, Back, Left, Right, Top, Bottom) to look straight at it from that side. **ISO** gives an isometric view: 3D with parallel lines, handy for drawings. Switching between **3D** and **ISO** keeps the same angle and size, only the perspective changes: turn the view in ISO, press 3D, and the perspective view looks from that same angle. From a flat view (Top, Front…) **3D** goes back to where you left the perspective view.

The buttons under it:

- **−** and **+** zoom out and in, like the mouse wheel.
- **Zoom extents** (the arrows pointing out) fits every surface and model in the view.
- **Frame selection** (the corners) zooms to what is selected, like **F**. It is greyed out when nothing is selected.
- **Fit all** (the corners with blocks inside) fits everything visible: surfaces, projectors, seats and live copies. It keeps the current angle and only moves and zooms the camera.

## Axes and units

Z is up everywhere in PJX Sim: in the fields, the handle colours, the report and the CSV. X is left / right and Y is front / back. The move handles are coloured red for X, green for Y and blue for Z.

Lengths are in metres unless you pick another unit in **Settings** (mm, cm, m or inches). Angles are in degrees. Lens shift is in percent of the image width (horizontal) or height (vertical). Pixel size is in millimetres.

## Labels in the view

- The selected projector shows its image **width** and **height**, its **throw ratio** and the **throw distance** from the lens front, along the beam to the point in vertical line with the + (vertical lens shift moves the + but not this). Under the + it shows its own brightness there (lux, an estimate) and its pixel size in mm. These labels stay the same size on screen as you zoom.
- Measurements show their length or your text.
