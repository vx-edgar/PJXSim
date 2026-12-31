# Live copies

**Line**, **Circle** and **Symmetry** repeat what you select, and the copies keep following it: change a lens on the original and every copy changes.

## Line

**What it is for:** a row of projectors, screens or people.

**How to use it**

1. Select one or more items and press **Line** in the tool strip.
2. Choose how the copies spread (see below).
3. Type the **Count**, with the original included, and the **Step between copies**.

![A line of four projectors](img/23-line.jpg)

## Circle

**What it is for:** a ring round a column, a dome or an audience.

**How to use it**

1. Select the items and press **Circle**.
2. Type the **Count** and the **Angle**, or tick **Full circle** to spread them evenly over 360°.
3. Set the **Centre**, or press **P** and drag it. **Rotation** tilts the ring, for example upright round a wall.

![Six projectors around a column](img/23-circle.jpg)

## Spread

**What it is for:** choosing where the original ends up in the row.

**How to use it:** pick one in the window that opens. You can change it later under **Spread** in the inspector.

![Choosing the spread; the red dot is the original](img/23-spread.jpg)

- **From the original**: the original stays put and the copies go on from it, one way.
- **Centre spread**: the copies balance around the original. With an odd count it stays in the middle; with an even count it moves half a step to become number 2. Going back puts it where it was.

## Symmetry

**What it is for:** a mirrored left and right side.

**How to use it**

1. Select the items and press **Symmetry**.
2. Pick the mirror plane. Move it later with **P**, or turn it with **Rotation**.

![Choosing the mirror plane](img/23-symmetry.jpg)

Projectors are placed mirrored, never flipped upside down, and imported models turn to face the other way.

## Find the original

**What it is for:** changing the item that all copies follow, without looking for it in the list.

**How to use it**

1. Click a copy: that selects the whole array, with its count and spacing.
2. **Double-click** a copy: that selects its original, whatever it is: a projector, surface, model, person, seat or camera. Change it, and every copy follows.

If the array repeats a group, the double-click selects that group. Press **Enter** to go [inside it](21-groups-and-anchors.md#edit-inside-a-group).

![Double-clicked the third projector of a line: its original, PJ 1, is selected](img/23-original.jpg)

## Names of the copies

**What it is for:** telling every copy apart, on the wall, in the readout and in the reports.

**How to use it**

1. The original keeps its own name, such as **PJ 2**. The copies count on from it: **PJ 2.2**, **PJ 2.3**, **PJ 2.4**.
2. An array inside another array goes on with the same count, row after row, so the name stays short however many are inside each other.
3. To see the names on the wall, tick **Show projector ID** under **Image** of the original.

The number is the place in the array, so it can change when you change the **Count**. With **Centre spread** the original keeps its own name in the middle.

![Four projectors across and three down: PJ 2 and its copies, PJ 2.2 to PJ 2.12](img/23-names.jpg)

## Change or finish an array

- Drop more items into its folder in the Scene list to repeat them too.
- **Repeat this effector** makes an array of the array.
- The **R** handles turn the whole array with its originals; the **Rotation** fields turn only the ring or the mirror plane.
- **Bake into a group** turns the copies into plain items that no longer follow.
- Selecting an array selects everything in it; deleting it deletes what is inside.
