# The projector library

The **Library** tab of the left panel lists real projectors and their lenses. Every figure comes from the maker's public spec sheets and 3D files, with a link to each source. Panasonic comes first (83 projectors, 711 projector and lens pairs, from the large-venue models to the portable ones and the PT-CMZ50 ultra short throw); more brands follow. Projectors with a built-in lens have no lens choice. The few with no published 3D file (PT-LB426 and PT-LW376 series, PT-VW360, PT-VX430) are drawn as a box of the sheet's size, with a plain barrel where the drawing puts the lens.

## Adding a projector from the library

- Type part of a name in **Search** (for example `RQ35K2`), or pick a brand.
- Click a model to add it with its standard zoom lens (a zoom that reaches 2:1, if the model has one).
- Open **Lenses** and click a lens to add the projector with that lens. The numbers after a lens are its throw ratio range on that projector.

## Real size and shape

![Panasonic projectors side by side, each at its true size](img/05b-lineup.jpg)

Each Panasonic body and lens is drawn from Panasonic's own 3D CAD (STEP) file for that projector, simplified so the scene stays fast. The case keeps its chamfered edges, feet, handles and frame (the PT-RQ50K stands in its frame), so a projector on stage has its true footprint and height. Where Panasonic publishes no 3D file (the PT-RZ990 series), the body is a plain box of the sheet's case size, and the library says so.

Each lens has its real outline, not a plain cylinder. A few lenses have no 3D file at all (for example ET-C1T700 to ET-C1T900, ET-EMS650, ET-EMT750, ET-EMT850): they are drawn as a plain barrel of the sheet's lens size, still with the sheet's protrusion. **Periscope lenses** (ET-D3LEW200, ET-D3LEW201, ET-D3LEU100, ET-D3LEU101, ET-D3QW200) are listed four times, once for each way the head can turn the beam: up, down, left or right, as seen from behind the projector. **Mirror lenses** (ET-D75LE95, ET-C1U200, ET-DLE035) throw the beam back over the body; the projector faces away from the screen.

![A periscope lens set to beam up: to throw level, the body stands on its front](img/05b-periscope.jpg)

## Specs and limits

![Specs and limits of a lens](img/05b-specs.jpg)

Under each lens, **Specs and limits** shows what the maker publishes for that lens on that projector:

- **Type** and **Optics**: zoom or fixed, focal length and F number.
- **Shift here**: the lens shift this projector allows with this lens, in % of the image. The shift pad in the inspector draws the same range, with any cut corners.
- **Sticks out**: how far the lens front stands out of the case front, measured from Panasonic's 3D file. The sheet's own figure (L1) is shown beside it; they agree within a few millimetres.
- **Beam starts**: where the projection cone starts, behind the lens front. Panasonic does not publish nodal points, so this is worked out from the throw-distance formula on the lens sheet (L = a × image size + b, so the beam starts −b behind the lens front). It changes with zoom: the wide and tele figures are shown, and the projector uses their average. For a few long lenses the formula's offset lands outside the lens (it is a curve fit, not an optical measurement); there the beam start is taken at the lens front and marked not verified.
- **Size** and weight of the lens, notes from the sheet (shift area shape, keystone limits, adapters needed) and a link to the spec sheet.

Anything the sheets don't state, or state unclearly, is listed in orange under **Not verified**. Check those on the sheet before you rely on them.

Above the lenses, each model shows its case size, weight and chip type, and links to the 3D file and the spec sheet.

## Good to know

- The projector's position is always the beam start; the body and lens are placed around it.
- Brightness, zoom and shift come from the sheet; lux figures in the app are still planning estimates.
- Your own models stay in **My projectors**, where you can type a body shape by hand.
