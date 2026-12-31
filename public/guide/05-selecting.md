# Selecting and the Scene list

Pick what you want to work on, in the view or in the list.

## Select in the view

**What it is for:** telling the app which item you want to change. Its settings then fill the inspector, and it takes your accent colour in the view. In the analysis maps only its border does, so the colours of the map stay true.

**How to use it**

1. Click an item. Clicking only selects; things move only with the [handles](06-moving.md), so nothing shifts by accident.
2. In the Scene list, **Shift-click** selects a range and **Ctrl/⌘-click** adds or removes one item.
3. Press **Esc** to select nothing.

A click on a member of a **group** picks the whole group, and a **double-click** goes [inside it](21-groups-and-anchors.md#edit-inside-a-group); a member of an **anchor** can be picked on its own. On a copy made by **Line**, **Circle** or **Symmetry**, a click picks the array and a double-click [the original](23-live-copies.md#find-the-original). A click on something **locked** selects it too, or the locked group it is part of, and marks it in the Scene list; if its folder is closed there, the folder lights up. It gets a thin border but no colour over it, and nothing can change it: no handles, no drags, no typed numbers, no delete. Press **Unlock** at the top of the inspector to work on it.

## See what a click will pick

**What it is for:** being sure you are on the right item before you click, above all inside a group or a model with many parts.

**How to use it**

1. Choose the **Select** tool (**V**).
2. Move the mouse over the stage, without clicking. What a click would pick gets a **coloured border**: a single item, or a whole group or model.
3. A **dashed** border means the item is locked. A click selects it, but it stays locked; right-click it to unlock.
4. Double-click a group or model to go [inside it](21-groups-and-anchors.md#edit-inside-a-group). Now each part gets the border on its own, and is a little lighter too.

What you clicked has your [accent colour](28-settings.md#units-and-view); what you point at has the opposite colour on the colour wheel: red and aqua, blue and orange-yellow. A grey accent has no opposite, so it goes with aqua. The iPad has no mouse pointer, so there is no border with a finger.

![Inside an open model: the clicked part has the accent colour, the one under the mouse the opposite colour](img/05-hover.jpg)

## Draw a marquee on an iPad

**What it is for:** picking everything in one area with a single stroke of the Pencil or a finger, as in CAD.

**How to use it**

1. Press **Select only**, the arrow in the tool bar. One finger or the Pencil now selects and no longer turns the view.
2. Drag over what you want. **To the right** (solid line) takes what is all inside the rectangle. **To the left** (dashed line) takes whatever it touches, also partly.
3. A tap still picks one item. Two fingers still move and zoom the view.
4. Press **Select only** again to turn the view with one finger. The items stay selected.

It takes what stands behind other things too. A group counts as one item, and locked items stay out. Set **Everything** at the bottom of the left panel to a type, such as **Projectors**, to pick only those. While [Select several](#select-several-on-an-ipad) is on, each marquee adds to what you picked.

![A marquee drawn to the left, over two projectors, a truss and a wall](img/05-marquee.jpg)

## Select several on an iPad

**What it is for:** picking different things together with your finger, such as a structure and its projectors, to move, group, copy or delete them in one go.

**How to use it**

1. Press **Select several**, the button beside **All** at the bottom of the left panel.
2. Tap each item, in the view or in the Scene list. Tap one again to let it go. A tap beside everything changes nothing, and you can still turn and zoom the view.
3. Press the button again to finish. The items stay selected, and [Move](06-moving.md#move) moves them together.

While the button is on there are no handles in the way. **All** adds every item of the type to what you picked. While the left panel is folded away, the button is in the tool bar under the view. With a mouse, use **Shift-click** or **Ctrl/⌘-click** instead.

![A truss and its projectors picked with Select several](img/05-several.jpg)

## Select every item of a type

**What it is for:** changing all projectors at once, or picking a projector that stands behind a wall.

**How to use it**

1. At the bottom of the left panel, change **Everything** to a type, such as **Projectors**. Every projector is selected at once, except hidden and locked ones.
2. Clicks in the view now select only that type, even through a wall or inside a group.
3. Press **All** to select them all again. Go back to **Everything** when you are done; what is selected stays selected.

While the left panel is folded away, the dropdown and the active layer are in the tool bar under the view.

![Projectors chosen in the selection dropdown](img/05-dropdown.jpg)

**Model parts** is for the parts of an imported model: it starts empty, a click picks one and **Shift-click** adds more. See [Work with a model's parts](09-models.md#work-with-a-model-s-parts).

With several projectors selected, one change goes to all of them: see [Several projectors at once](14-projector-settings.md#several-projectors-at-once). **Effectors** and **Anchors and groups** have no body of their own: click anything that belongs to one. Parts of a component stay protected; double-click the component first.

## The Scene list

**What it is for:** finding, grouping, hiding and locking anything in the project.

**How to use it**

1. Open the **Scene** tab on the left and click a row to select it. Double-click it to zoom to it. A click on the empty part of the list selects nothing.
2. Type in **Filter by name** (1). The button beside it opens two lists to show only one type (2) or one folder; press it again to close them and see everything.
3. **Collapse all** (7), the button with two arrows at the end of that line, closes every group, array and structure. Press it again to open them all.
4. Drag a row onto a group, anchor, array or truss to put it inside.

**The item's menu:** right-click a row, or press and hold it on an iPad, to frame, copy, cut, duplicate, group, switch off, lock, unlock or delete it. If several items are selected it acts on all of them. On the empty part of the list the menu has **Paste**. See [Duplicate, copy and paste](06-moving.md#duplicate-copy-and-paste).

![The Scene list](img/05-scene-list.jpg)

The list is grouped by type, with the number of items beside each heading. A model you import stands under **Imported models**, with its parts inside. Dragging changes the order inside a group.

- The **arrow** (3) opens or closes a group or an effector. The list remembers it, also after you open another tab or restart PJxSim.
- The **dot** (4), beside the item's icon, puts the item on a [display layer](24-layers-and-options.md#display-layers).
- The **eye** (5) switches it on or off, like **H**. An item that is off gives no light, casts no shadow and is left out of the figures and the report.
- The **lock** (6) keeps an item as it is: it can't be moved, turned, scaled, edited or deleted. A click still selects it. It is coloured while the item is locked; click it again to unlock.
- The **crosshair with a padlock**, on every projector, locks its [aim](14-projector-settings.md#aim). It is coloured while the aim is locked; click it again to unlock.

## The action ring

**What it is for:** the most common actions, right where your mouse is.

**How to use it**

1. Right-click an item, without dragging. On an iPad or another touch screen, press and hold an item or an empty spot for half a second instead.
2. Click a round button. Hold the mouse over one to read its name.

![The action ring on a projector](img/05-ring.jpg)

| Button | What it does |
|---|---|
| **Lock / Unlock** | Stop clicks in the view from picking it |
| **Frame** | Zoom to it |
| **Duplicate** | Copy it in place |
| **Delete** | Delete it |
| **View from projector / seat / person** | Look from there |
| **SOLO** | Only this projector shines |
| *i* (**Info**) | Show or hide the [values on the beam](14-projector-settings.md#distance-and-labels), for every projector |
| **Aim point…** | Aim the selected projector at this spot |
| **Add projector** | Add a projector (on an empty spot of an iPad) |
| **More…** | The full menu: lock all, unlock all, aim lock and more |

The **+** beside a projector in the view opens the same ring for it.

## Insert with a right-click

**What it is for:** adding something new without going to the bars.

**How to use it**

1. Right-click an empty part of the stage with a mouse, without dragging. A floor counts as an item, not as empty.
2. Press a tile, or pick from the library. The list closes once something was added; **Esc** or a click outside closes it too.

**Paste** (after you copied something), **Lock all** and **Unlock all** are at the bottom of the list.

![Insert, opened with a right-click](img/05-insert.jpg)

## Solo a projector

**What it is for:** checking one projector's light on its own, without switching the others off one by one.

**How to use it**

1. Right-click the projector and press **SOLO** under its name.
2. Look at the coverage, the hover figures and the surface stats: they count only that projector.
3. Press **Turn off solo** at the top of the view, or SOLO again.

![Solo on PJ 1](img/05-solo.jpg)

The other projectors stay in place and still cast shadows. It works on a single copy inside a live array too. Solo is not saved with the project, and the report always counts every projector.
