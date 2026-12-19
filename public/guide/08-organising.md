# Groups, copies, layers and options

## Groups and anchors

- **Group** (Ctrl/⌘ G) makes items move as one. A click on any member picks the whole group.
- **Anchor** is a handle that carries its members, but each member stays clickable on its own.
- **Delete** on a group removes the group and everything inside it (undo brings them back). To keep the items, ungroup instead.
- Ctrl/⌘ ⇧ G ungroups. Drag items onto a group in the Scene list to put them inside, or use **Child of** in the inspector.

## Components

**Component** turns the selection into a master. **Place an instance** adds linked copies that follow every change to the master. Any instance can **Make master**; **Unlink from master** makes it independent again.

## Live copies (effectors)

- **Line**: copies in a row with a set step.
- **Circle**: copies around a centre, over an angle or a full circle.
- **Symmetry**: a mirrored copy across the X, Y or Z plane. Projectors are placed mirrored, never flipped.

The copies follow the source as you edit it. Change the count, step or angle in the inspector. **Bake into a group** turns them into plain items.

## Display layers

The **Layers** tab sorts items into display layers. The dot on a Scene row puts an item on a layer.

![The Layers tab](img/08-layers.jpg)

- **Hide** a layer: its items give no light and cast no shadow.
- **Lock** a layer: its items can't be clicked in the view.
- The number on a layer selects everything on it.

## Design options

The **Option** menu in the title bar holds alternative layouts in one project: option A with four projectors, option B with six. Each option keeps its own projectors; surfaces are shared unless you put one on a single option. Switch, duplicate, rename or delete options from the menu.
