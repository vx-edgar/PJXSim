# Layers and design options

**Layers** hide or lock things you don't want to touch. **Options** hold different layouts to compare.

## Display layers

**What it is for:** showing only the rigging, or freezing the venue while you work on the projectors.

**How to use it**

1. Open the **Layers** tab on the left and press **Add layer**. Type its name; its icon sets its colour.
2. Put items on it with the **dot** on their row in the Scene list, or with **Layer** in the inspector.
3. Click a layer to make it **active**. Everything you add from then on goes on it.
4. Press the **eye** to hide the layer, or the **lock** so its items can't be clicked.

![The Layers tab](img/24-layers.jpg)

The active layer shows at the bottom left of the 3D view; pick another one there to switch. It also says when that layer is **hidden** or **locked**. Copies keep the layer of the original, and a group or array made around existing items stays on Default.

Items on a hidden layer give no light and cast no shadow. The **number** selects everything on the layer. The bin deletes the layer and puts its items back on **Default**.

## Design options

**What it is for:** comparing plan A and plan B in one project, for example four projectors against six.

**How to use it**

1. Open the **Option** menu at the top right.
2. Press **Duplicate this option** to try a variation, or **New empty option** to start with nothing in the scene.
3. Pick an option to switch to it. The filled dot marks the active one.

![The Option menu](img/24-options.jpg)

- Each option has its own scene: surfaces, models, projectors, anchors, arrays, seats, cameras and measurements. Moving an anchor in one option changes nothing in the others.
- To move an item to another option, pick it in **Option** under Placement. It keeps its place, and what it holds goes along. To have it in both, copy it, switch option and paste.
- Saved views, display layers and settings are the same for all options.
- Projects saved by an older version open with a copy of the shared surfaces, anchors and arrays in every option, so each looks as it did.
- In a project from the shared folder, a snapshot of where someone left off can become an option. See [Snapshots](34-shared-folder.md#snapshots).
- **Rename…** changes its name, and **Delete this option** removes it with everything in it. The last one can't be deleted.
- The report, the CSV and the share preview cover the active option.
