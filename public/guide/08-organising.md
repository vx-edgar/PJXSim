# Groups, copies, layers and options

PJX Sim has several ways to keep a big project tidy and to repeat things without copying them by hand.

| Tool | What it does | When to use it |
|---|---|---|
| **Group** | Items move as one; a click picks the whole group | A truss with its projectors, an imported model |
| **Anchor** | A handle that carries its members, each still clickable | A projector position you move often |
| **Component** | Linked copies: edit any one and they all change | The same rig repeated around a venue |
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

### Add into an anchor

Select one anchor, then add something: a projector, surface, person, structure, seat, camera, imported model or a copy of a component. It goes inside that anchor, starts exactly on it and is turned the same way.

- The new item is then the one selected. To add another to the same anchor, click the anchor again first.
- **Position** of anything inside an anchor counts from the anchor, along the anchor's own axes: 0, 0, 0 is on the anchor. The inspector says which anchor it counts from. Moving or turning the anchor doesn't change these numbers.
- Take the item out (drag it out in the Scene list, or set **Child of** to None) and it stays where it is; its **Position** counts from the scene's 0, 0, 0 again.
- **Rotation**, **Pan** and **Tilt**, and the positions in the report and CSV, are always those in the scene.
- A ready-made set, such as a Room, is an anchor too. Click an empty spot first to add something outside it.
- A projector table (CSV) keeps the positions written in the file.

![A projector added into an anchor: its position counts from the anchor](img/08-anchor.jpg)

## Components

**Component** in the tool strip (or **Make component** in the inspector) turns the selection into a component. Every copy of a component is equal: there is no master copy, and editing any copy changes them all.

- **Place a copy** adds another copy 2 m along X. Copy and paste, Duplicate and Alt-drag also make linked copies.
- **Edit component**, or **double-click** a copy in the view, opens it. A blue box shows what is open and a bar at the top says how many copies change. Its parts are now clickable: move, resize or change them and every copy follows as you work. Press **Esc**, click outside it, or press **Close component** to finish.
- **Move and turn** each copy freely, like any item.
- **Scale this copy** sets the copy's own size in %, and **Flip X / Y / Z** mirrors it. Only that copy changes. Projectors inside move with the copy but keep their size, and are aimed mirrored, never flipped. **Reset scale** brings back 100 % with no flips.
- **Make unique** splits the copy off as a component of its own. It looks the same, but editing it no longer changes the others.
- **Explode** turns the copy into loose items where it stood (Ungroup does the same). The other copies stay.
- **Select all copies** picks every copy of the component.
- Deleting a copy leaves the others, whichever copy it is.

The **Components** tab of the Library lists every component in the project with its number of copies. From there, **Place a copy**, **Select copies**, or select some copies of another component and press **Replace selected** to swap them for this one (they keep their place, turn and scale).

![Editing a component in place: every copy changes](img/08-component.jpg)

## Live copies (effectors)

Select one or more items, then press **Line**, **Circle** or **Symmetry** in the tool strip (or the same buttons in the inspector). Line and Circle first ask how the copies should **spread** (change it later under **Spread** in the inspector):

- **From the original**: the original stays put and the copies go on from it, one way.
- **Centre spread**: the copies balance on the original's line. With an **odd Count** the original stays in the middle and the copies go out to both sides (Count 5: two each side). With an **even Count** the middle falls between #2 and #3, so the original moves half a step to become #2 (Count 4 over 180°: −90°, −30° for the original, +30°, +90°). Going back to an odd Count or to From the original puts it back where it was.

![The spread popup: the red dot is the original](img/08-spread.jpg)


- **Line**: copies in a row. Set the **Count** (including the source) and the **Step between copies** in metres, in the array's own axes. Moving or turning the array moves the whole row.
- **Circle**: copies around a **Centre**, over an **Angle**, or **Full circle** to spread them evenly round 360° (a full circle has no middle, so it never moves the original).

![A circular array of 4 over 180°, centre spread: the original (with its beam) is #2](img/08-circle.jpg)
- **Rotation** (Circle and Symmetry): turns the effector on X, Y and Z, so a ring can stand upright round a wall or tilt with a dome, and a mirror plane can sit at any angle. These fields turn the ring axis or mirror plane only; the sources stay where they are. The **R** handles turn the whole effector together with its sources.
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
