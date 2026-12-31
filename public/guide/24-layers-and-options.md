# Layers, options and zones

**Layers** hide or lock things you don't want to touch. **Options** hold different layouts to compare. **Zones** split a big project into parts, each with its own scene and report.

## Display layers

**What it is for:** showing only the rigging, or freezing the venue while you work on the projectors.

**How to use it**

1. Open the **Layers** tab on the left and press **Add layer**. Type its name; its icon sets its colour.
2. Put items on it with the **dot** on their row in the Scene list, or with **Layer** in the inspector.
3. Click a layer to make it **active**. Everything you add from then on goes on it.
4. Press the **eye** to hide the layer, or the **lock** so its items can't be clicked.

![The Layers tab](img/24-layers.jpg)

The active layer shows at the foot of the left panel, beside **Everything**; pick another one there to switch. It also says when that layer is **hidden** or **locked**. Copies keep the layer of the original, and a group or array made around existing items stays on Default.

Items on a hidden layer give no light and cast no shadow. The **number** selects everything on the layer. The bin deletes the layer and puts its items back on **Default**.

## Design options

**What it is for:** comparing plan A and plan B in one project, for example four projectors against six.

**How to use it**

1. Open the **Option** menu at the top right.
2. Press **Duplicate this option** to try a variation, or **New empty option** to start with nothing in the scene.
3. Pick an option to switch to it. The filled dot marks the active one.

![The Option menu](img/24-options.jpg)

- Each option has its own scene: surfaces, models, projectors, anchors, arrays, seats, cameras and measurements. Moving an anchor in one option changes nothing in the others.
- To move an item to another option, pick it in **Option** under Placement. It keeps its place, and what it holds goes along. To have it in both, copy it, switch option and [paste](06-moving.md#duplicate-copy-and-paste).
- Saved views, display layers and settings are the same for all options of a [zone](#zones).
- Projects saved by an older version open with a copy of the shared surfaces, anchors and arrays in every option, so each looks as it did.
- In a project from the shared folder, a snapshot of where someone left off can become an option. See [Snapshots](34-shared-folder.md#snapshots).
- **Rename…** changes its name, and **Delete this option** removes it with everything in it. The last one can't be deleted.
- The report, the CSV and the share preview cover the active option.

## Zones

**What it is for:** planning the entrance, the main stage and the lounge in one project, without everything in one scene, and with a report for each.

**How to use it**

1. Open the **Zones** menu at the top right, beside Option.
2. Press **New zone with the same model** to start in the same venue, without its projectors, or **New empty zone** to start with nothing and import another model. What you already had becomes **Zone 1**.
3. Press **Rename zone…** to give the open zone its name.
4. Pick a zone in the menu to open it. The filled dot marks the open one.

![The Zone menu](img/24-zones.jpg)

- A zone is a project inside the project: it has its own scene, options, saved views, display layers, analysis settings, and report pages and text. The name, the logo and the file are shared.
- Only the open zone is in the scene, so a big project stays light. Each zone keeps its camera while the project is open.
- A model used in several zones is stored once in the file. Moving or hiding it in one zone changes nothing in the others.
- Light from one zone does not reach another. Plan surfaces that share light in the same zone.
- **Duplicate this zone** copies everything in it. To bring a few items to another zone, copy them, open that zone and [paste](06-moving.md#duplicate-copy-and-paste).
- **Delete this zone** removes the zone with everything in it; Undo brings it back.
- Projects with zones need PJxSim with zones: an older version says it can't open them. Projects without zones open everywhere as before.

See [a report for every zone](25-reports.md#a-report-for-every-zone).

## Project map

**What it is for:** seeing the whole project at once: its zones, the options in each and what they hold, and going straight to any of them.

**How to use it**

1. Press **Map** at the top right, beside Zones. In the Modern look it is beside the project's name on a Mac, and an icon at the top left on the iPad.
2. Click an option to open it. Its zone opens with it.
3. Press the page button on an option to make its report: the option opens with the [report panel](25-reports.md).

![The project map](img/24-map.jpg)

- Each zone has its own row. The coloured line and frame show what is open now. Click a zone's name to open it on the option it was left on.
- The map grows with the project. When it gets taller than the window, scroll in it.
- The small plan is a sketch from above: surfaces and models in grey, a dot for each projector and its beam as light, brighter where beams overlap. All options of a zone are drawn at the same scale, so you can compare them. Beams end at the first wall or the floor; heights and shadows are not looked at.
- The counts include live copies and every projector in a stack. What is hidden or switched off is not counted.
- A model over 20 MB in a zone you have not opened yet says **Open to see the model** in its plan.
- **Esc**, the cross, or a click outside closes the map. You can give it a key in **Settings › Shortcuts**.
