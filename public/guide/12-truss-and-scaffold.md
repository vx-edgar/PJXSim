# Truss and scaffold

## Add a structure

**What it is for:** showing where projectors really hang or stand, with sizes you can rent.

**How to use it**

1. Open the **Add** tab, press **Structure** and pick one.
2. Type its sizes in the inspector. A value that isn't stocked jumps to the nearest one, and a note says so.
3. Read **Pieces** in the inspector to see what it is built from.

![The seven structures](img/12-structures.jpg)

| Structure | What it is | What you type |
|---|---|---|
| **Truss line** | Horizontal 30 cm square truss (Prolyte H30V, Global Truss F34, Eurotruss FD34 class) | **Length** in 0.25 m steps, **Hang height** of its underside |
| **Corner block** | A 30 cm box corner with truss arms: two arms make a corner, three a T, four a cross | **Right**, **Left**, **Front**, **Back** (0 = none) |
| **Square truss** | A hung rectangle with a corner block on each corner | **Width** and **Depth**, outside sizes |
| **Truss circle** | A ring of 2, 3, 4, 5, 6, 7, 8 or 10 m | Outer **Diameter**, and **Parts** for 3 and 6 m |
| **Truss tower** | An upright on a base plate | Height, **Square** (0.6, 0.8, 1.0 m) or **Round** (0.71 m) plate |
| **Goal post** | Two uprights and a beam | **Span** and **Upright** |
| **Layher tower** | Layher Allround scaffold, one tower or a wall of bays | **W** and **D** (0.73 to 3.07 m), **H** in 0.5 m steps, **Wall width**, **Platform levels** such as `2, 4`, **Deck width** |

Truss is built from the fewest stocked pieces: 4, 3, 2.5, 2, 1.5, 1, 0.5 and 0.25 m. Each Layher platform leaves 1 m above it for the guardrail, and heights count from the top of the base jacks, 0.2 m above the floor.

> These are catalogue sizes for planning, with no weights or load check. A rigger signs the structure off.

## Hang projectors from a structure

**What it is for:** moving the truss with everything on it.

**How to use it**

1. Drag the projector onto the structure in the Scene list, or choose the structure under **Placement › Child of** in the projector's **Projector** section.
2. Move or turn the structure: the projectors go along.

![Two projectors hung from a truss](img/12-hang.jpg)

Structures can hang from each other the same way. Deleting a structure keeps what hung from it. They cast shadows but don't count as lit area. **X-ray** in the view bar draws them as lines.

## Boxes while moving

**What it is for:** keeping the view quick with many trusses and scaffolds.

**How to use it:** nothing to switch on. ([Simplify](04-moving-around.md#simplify) in the view bar turns it off.) While you orbit, pan, zoom or drag, every structure is a plain see-through box; when you stop, or hold still for a moment, all its tubes are back.

![The same structures while the view turns, and once it stops](img/12-boxes.jpg)

Shadows, Surface stats, reports, saved pictures and 3D exports always use the real structure.

## Pull list

**What it is for:** ordering the pieces.

**How to use it:** press **File › Report** and tick **Structures** in the strip. The page starts with a summary, how many of each type and size (width × depth × height), then all the pieces and what each structure is built from. The **Equipment** list of a [share preview](26-share-preview.md#what-the-client-can-do) has the same summary, with the pieces folded under **All pieces**. For a spreadsheet, press the small arrow beside **Open report**, then **Structures as CSV**: totals first, then piece by piece for each structure.
