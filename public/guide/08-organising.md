# Groups, copies, layers and options

PJX Sim has several ways to keep a big project tidy and to repeat things without copying them by hand.

| Tool | What it does | When to use it |
|---|---|---|
| **Group** | Items move as one; a click picks the whole group | A truss with its projectors, an imported model |
| **Anchor** | A handle that carries its members, each still clickable | A projector position you move often |
| **Component** | Linked copies that follow a master | The same rig repeated around a venue |
| **Line / Circle / Symmetry** | Live copies in a row, round a centre, or mirrored | Rows of projectors, a ring round a dome, a symmetric show |
| **Display layers** | Hide or lock sets of items | Show only the rigging, freeze the venue |
| **Design options** | Alternative projector layouts in one project | Compare plan A and plan B |

## Groups and anchors

- Select items and press **Group** in the tool strip (Ctrl/⌘ G) to make items move as one. A click on any member picks the whole group.
- **Anchor** makes a handle that carries its members, but each member stays clickable on its own.
- A group or anchor has a **Name**, a **Kind** (switch between group and anchor), a **Position** and a **Rotation**. Moving or turning it carries every member.
- **Ungroup** or **Remove anchor, keep items** (Ctrl/⌘ ⇧ G) takes the items out and keeps them.
- **Delete** on a group removes the group and everything inside it; undo brings them back.
- Drag items onto a group in the Scene list to put them inside, or use **Child of** under **Placement** in the inspector.

![A group in the inspector](img/08-group.jpg)

## Components

**Component** in the tool strip (or **Make component** in the inspector) turns the selection into a master. Then:

- **Place an instance** adds another linked copy. Move and turn each instance freely; everything else follows the master.
- **Select all instances** and **Select master** find the others.
- **Make master** turns any instance into the master.
- **Unlink from master** makes the selected instances independent copies again.

## Live copies (effectors)

Select one or more items, then press **Line**, **Circle** or **Symmetry** in the tool strip (or the same buttons in the inspector).

- **Line**: copies in a row. Set the **Count** (including the source) and the **Step between copies** in metres, in the array's own axes. Moving or turning the array moves the whole row.
- **Circle**: copies around a **Centre**, over an **Angle**, or **Full circle** to spread them evenly round 360°.
- **Symmetry**: a mirrored copy across a plane. **Choose the mirror plane…** picks it, and **Mirror across** X, Y or Z flips it. Projectors are placed mirrored, never flipped upside down, and imported models are turned to face the other way.

![A line array in the inspector](img/08-array.jpg)

The copies follow the source as you edit it: change a lens on the source and every copy changes. Press **P** to drag a circle's centre or the mirror plane. Drop more items into the array's folder in the Scene list to repeat them too. **Repeat this effector** makes an array of the array. **Bake into a group** turns the copies into plain items in a group, and they stop following the source.

Selecting an array selects everything in it; deleting it deletes what is inside.

## Display layers

The **Layers** tab of the left panel sorts items into display layers. Every item starts on **Default**.

![The Layers tab](img/08-layers.jpg)

- **Add layer** makes a new one. Type in its name to rename it; its dot sets its colour.
- The **dot** on a row in the Scene list (or **Layer** under Placement in the inspector) puts an item on a layer.
- **Hide** a layer: its items give no light and cast no shadow.
- **Lock** a layer: its items can't be clicked in the view.
- The **number** on a layer selects everything on it.
- The bin deletes a layer; its items go back to Default.

## Design options

The **Option** menu at the top right of the title bar holds alternative layouts in one project: option A with four projectors, option B with six. Each option keeps its own projectors; surfaces are shared unless you put one on a single option (**Option** under Placement in the inspector).

![The Option menu](img/08-options.jpg)

- Pick an option to switch to it; the filled dot marks the active one.
- **New empty option** starts one with no projectors; **Duplicate this option** copies the active one with all its projectors, to try a variation.
- **Rename…** renames the active option; **Delete this option and its projectors** removes it (undo brings it back). The last option can't be deleted.

The report and CSV cover the active option.
