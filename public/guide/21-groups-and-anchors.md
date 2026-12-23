# Groups and anchors

Both make items move as one. The difference is what a click picks.

| Tool | What a click picks | Use it for |
|---|---|---|
| **Group** | The whole group | A truss with its projectors, an imported model |
| **Anchor** | The item itself; the anchor is a separate handle | A projector position you adjust often |

## Group

**What it is for:** moving or turning several items as one.

**How to use it**

1. Select the items and press **Group** in the tool strip (Ctrl/⌘ G).
2. Click any member and move it: the whole group goes along.
3. To take it apart, press **Ungroup** (Ctrl/⌘ ⇧ G). The items stay.

![A group in the inspector](img/21-group.jpg)

Drag a row onto the group in the Scene list to add it, or choose the group under **Child of**. **Kind** in the inspector switches between group and anchor. **Delete** removes the group and everything in it; undo brings it back.

## Anchor

**What it is for:** a point that carries its members while each one can still be clicked and changed on its own.

**How to use it**

1. Select the items and press **Anchor** in the tool strip. With nothing selected you get an empty anchor to fill.
2. Move or turn the anchor to carry everything on it.
3. **Remove anchor, keep items** takes it away again. **Delete** takes its members with it.

## Add into an anchor

**What it is for:** building a rig around a known point, with positions that count from there.

**How to use it**

1. Select one anchor.
2. Add a projector, surface, person, structure, seat, camera, model or component. It starts exactly on the anchor, turned the same way.
3. Type its **Position**: 0, 0, 0 is on the anchor.

![A projector added into an anchor](img/21-anchor.jpg)

- The new item is selected after you add it. To add another, click the anchor again first.
- Moving or turning the anchor doesn't change these numbers.
- Take the item out (drag it out, or set **Child of** to None) and it stays where it is; its position counts from the scene's 0, 0, 0 again.
- **Rotation**, **Pan** and **Tilt**, and all positions in the report and CSV, are always those in the scene.
- A ready-made set such as a Room is an anchor too. Click an empty spot first to add something outside it.
