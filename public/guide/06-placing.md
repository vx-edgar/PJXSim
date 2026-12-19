# Moving, turning and measuring

## Selecting

Click an item in the view or in the Scene list. Shift-click selects a range in the list; Ctrl/⌘-click adds or removes. **Esc** clears the selection. Right-click in the view for quick actions.

![The action ring (right-click)](img/06-ring.jpg)

## Tools

The tool bar under the view has the tools, each with a key:

![The tool bar under the view](img/06-toolbar.jpg)

| Tool | Key | What it does |
|---|---|---|
| Move | M | Arrows move along one axis, squares in a plane. |
| Rotate | R | Rings turn around one axis. |
| Anchor point | P | Moves the point the item turns around. |
| Select only | V | Clicks select without handles. |
| Measure | T | Click two points to measure. |

Clicking only selects; things move only with the handles, so nothing shifts by accident.

**World** handles follow the world axes, **Object** handles follow the item's own axes.

## Exact values

While dragging a handle, type a number and press Enter to move or turn by exactly that much. In the inspector, type values, use the arrow keys, or drag a field's label sideways (Shift steps by 10, Ctrl/⌘ by 0.1).

## Snap

**Snap** (N) makes moves step by the snap distance and turns by the snap angle. Hold Shift to flip snapping for one drag. Set the default steps in **Settings**.

## Duplicate, copy and paste

- Hold **Alt** as you start dragging a move or rotate handle: a copy stays where it was and you carry on moving or turning.
- Ctrl/⌘ D duplicates; the **Duplicate 1 m along** buttons copy 1 m along an axis, and Ctrl/⌘ D repeats the last one.
- Ctrl/⌘ C, X and V copy, cut and paste.
- **H** switches the selection on or off. Items switched off give no light and are left out of stats and the report.

## Measuring

Press **T** and click two points. The measure snaps to corners, object edges and projected image edges (switch them in the tool bar), and can be locked to an axis. Measurements stay in the scene, can carry a text and a note, and appear in the report. An end clicked on a surface or model stays on it: move or resize that object and the dimension updates. Typing a Start or End point frees that end.

![A measurement on the wall](img/06-measure.jpg)
