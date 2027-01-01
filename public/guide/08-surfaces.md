# Surfaces, rooms and screens

Surfaces are what the light lands on. Every surface takes part in the analysis and casts shadows on the others.

## Simple shapes

**What it is for:** building a stage fast, without a 3D program.

**How to use it**

1. Open the **Add** tab on the left, press **Surface** and pick a shape. It is added in front of the view.
2. Type its sizes under **Geometry** in the inspector.
3. Move it into place with **M**.

![Surface in the Add tab](img/08-menu.jpg)

![Wall, floor, box, column, curved screen, dome and sphere](img/08-shapes.jpg)

| Shape | What it is | Sizes |
|---|---|---|
| **Wall** | A flat vertical rectangle | Width, height |
| **Floor** | A flat rectangle lying down | Width, depth |
| **Floor plan** | A floor with your drawing on it, see [Floor plan](#floor-plan) | Width, depth |
| **Box** | A box with six faces | Width, height, depth |
| **Column** | A round column | Radius, height |
| **Curved screen** | An arc of a cylinder, seen from inside | Radius, arc, height |
| **Dome** | A half sphere, seen from inside, whole or a slice | Radius, slice |
| **Sphere** | A full ball resting on the floor, seen from outside | Radius |

## Floor plan

**What it is for:** placing projectors, walls and seats on the real drawing of the room, and seeing where the light lands on it.

**How to use it**

1. Press **Add › Surface › Floor plan**.
2. In the inspector, under **Floor plan**, press **Choose a plan…**. The picture window opens.
3. Press **Choose a file…** for a PNG, a JPG or a [PDF](#a-page-of-a-pdf), or paste a picture you copied with **Paste picture**, **⌘V** or **Ctrl+V**. Crop or adjust it if you like, then press **Use picture**. See [Edit the picture](#edit-the-picture).
4. Type its real width under **Geometry**. The depth follows the picture. Check a length you know with the **Measure** tool.
5. Untick **Show picture** to hide the drawing; it stays in the project.

![A floor plan with projector light on it](img/08-plan.jpg)

- You see the drawing without a projector. Projector light falls on top, and the lines stay readable under the colours, in every analysis mode.
- Untick **Accepts light** to keep it as a drawing only: no light shows on it and it is left out of the figures.
- Any floor can have a plan, also the floor of a ready-made room. That one keeps the size of the room, so the drawing is stretched to fit it.

## A page of a PDF

**What it is for:** using the architect's drawing as it comes, at its real size, without making a screenshot first.

**How to use it**

1. Under **Floor plan**, press **Choose a plan…**, then **Choose a file…**, and pick the PDF.
2. Click the page you need. A PDF with one page opens it straight away. **Other page…** goes back to the pages.
3. Type the **Drawing scale** printed on the drawing, such as 100 for 1 : 100. The window shows how wide the floor becomes.
4. Crop or adjust it if you like, then press **Use picture**.

![The pages of a PDF](img/08-pdf-pages.jpg)

![The drawing scale of the page, and the real width it gives](img/08-pdf.jpg)

- The real width is worked out from the paper size of the PDF. A drawing that was printed smaller, such as an A1 on A3, gives a wrong size: check a length you know with the **Measure** tool, and type the right **Width** under **Geometry**.
- The page is stored as a picture, at most 4096 pixels on its long side. The PDF itself is not kept in the project.
- The floor of a ready-made room keeps its own size, so it has no drawing scale.
- A PDF with a password can't be opened: save a copy without it.

## Edit the picture

**What it is for:** cleaning up a scan or photo of a floor plan: cut off the title block, turn it the right way, make faint lines stand out.

**How to use it**

1. The window opens when you choose a plan. To open it again, right-click the floor (press and hold on an iPad) and choose **Edit picture…**, or press **Edit picture…** under **Floor plan** in the inspector. It works on a floor in a group too.
2. Drag the frame, its sides or its corners to crop.
3. **Rotate left** and **Rotate right** make a quarter turn. **Straighten** corrects a crooked scan.
4. Set **Brightness** and **Contrast**, or tick **Grayscale**. **Invert** swaps dark and light, for a drawing with white lines on black.
5. Press **Use picture**.

![The picture window](img/08-picture.jpg)

- Pasting or choosing another file in the window replaces the picture.
- The floor takes the proportions of the result, and the drawing keeps its scale: crop off half and the floor is half as wide.
- The picture as it came stays in the project. **Reset all** brings it back. A share preview only gets the edited one.

## Ready-made sets

**What it is for:** a complete setting in one click: a 10 × 4 m screen wall, a 120° curved screen, an 8 m dome, a room or a building block.

**How to use it:** open the **Add** tab, press **Ready-made sets** under **From the library**, and click one.

![Ready-made sets in the Add tab](img/08-library.jpg)

## Surface settings

**What it is for:** the name, size and use of one surface.

**How to use it:** select the surface and change its sections in the inspector.

![A surface in the inspector](img/08-inspector.jpg)

- **Name**: used in the Scene list, the labels and the report.
- **Accepts light**: untick it for something that shouldn't be projected on, such as a black drape. It turns plain dark and is left out of the figures and the report, but it still blocks light.
- **Projection**: **Front** or **Rear**, on walls and motorized screens. See [Front or rear projection](#front-or-rear-projection).
- **Gain**: how much light it sends back. See [Gain](#gain).
- **Geometry**: its sizes and a **Scale X / Y / Z** in percent. With **Keep proportions** ticked, one size changes the others with it.
- **Content**: a picture, video or test pattern on the surface. See [Content on surfaces](10-content.md).
- **Position** (with the **Anchor point** in it) and **Rotation**: see [Moving, turning and scaling](06-moving.md).
- **Placement**: its display **Layer**, its design **Option**, and the group, anchor or structure it belongs to (**Child of**).
- **On**, **Frame**, **Delete** at the bottom: switch it off, zoom to it, or delete it.

## Front or rear projection

**What it is for:** a wall or roll-up screen with the projector behind it, so nobody walks through the beam.

**How to use it**

1. Select a wall or a motorized screen.
2. Under **Projection** press **Rear**. **Front** puts it back.
3. Place the projector on one side and look from the other: the image shows there, the right way round.

![A rear-projection screen seen from the audience's side, the projector behind it](img/08-rear.jpg)

The projector's own side shows a faint copy. On site, set the projector to its rear mode. Type the maker's rear gain under **Gain**: it differs from the front gain. The contrast figure is worked out for front projection.

## Gain

**What it is for:** how bright the image looks on each surface. A grey wall sends back less light than a white screen.

**How to use it**

1. Select a surface, or several, or a group: one value goes on all of them.
2. Type its **Gain**. 1 is a matte white screen. Right-click the field to go back to the usual value. Or pick a [material](#materials).
3. On a motorized screen pick the **Fabric** instead: the gain is the maker's, with a link to the sheet.

![The gain of a motorized screen](img/08-gain.jpg)

Gain changes the **nits** (lux × gain ÷ π) and how bright the surface looks in Coverage. It does not change the **lux**, or the **contrast** against ambient light, because a matte surface sends the room's light back in the same measure.

### Materials

Don't know the gain? Pick a **Material** group (**Screens**, **Walls**, **Facades**, **Floors** or **Metal**), then slide from its darkest to its brightest material. It sets the gain only, not the colour. The last group is [Glass](#glass). A motorized screen from the library has its maker's **Fabric** list instead.

![Concrete picked on the material slider](img/08-material.jpg)

| Group | Usual gains (estimates) |
|---|---|
| **Screens** | black velvet 0.02, light curtain 0.4, white gauze 0.5, grey screen 0.6, white tarpaulin 0.8, matte white screen 1, silver cinema screen 2.4 |
| **Walls** | dark grey wall 0.2, beige matt wall 0.5, light grey wall 0.55, light wallpaper 0.55, ivory matt wall 0.65, white matt wall 0.8 |
| **Facades** | red brick, old 0.1, concrete 0.3, red brick, new 0.3, sandstone 0.35, limestone 0.5, light render 0.5, white marble 0.55, white facade 0.75 |
| **Floors** | asphalt 0.1, dark carpet 0.1, grass 0.25, mid carpet 0.25, light wood 0.35, light carpet 0.45, white tiles 0.75 |
| **Metal** | glossy metal 0.15, galvanised steel 0.35, matt aluminium 0.7 |

They are for clean, dry surfaces. We found no published figure for tarpaulin and glossy metal: those two are our own judgement. Glossy metal mirrors the light, so expect a hot spot. On site, measure it: gain = nits × π ÷ lux.

### Shiny surfaces from a seat

**What it is for:** silver screens, metal and high-gain fabrics. They send most of the light where a mirror would, so every seat sees another picture. With a blend, each projector is brightest from a different place: the blend that looks even from one seat shows a step from another.

**How to use it**

1. Pick the material, or type the **Gain** and the **Half-gain angle** from the maker's sheet. If the sheet gives a viewing angle instead, use half of it. 0 is matte: the same from everywhere.
2. Press **From seat** and pick a seat or a person. **Coverage** and **Brightness › Nits** now show the surface as seen from there.
3. Point at the surface: **Gain from this seat** is the gain at that spot, over all its projectors.
4. Compare two seats side by side in [Split view](04-moving-around.md#split-view).

![The same blend on a silver screen, from the left seat and the right seat](img/08-shine.jpg)

These start with an angle: silver cinema screen 24°, matt aluminium 25°, galvanised steel 20°, glossy metal 6°, and fabrics whose maker gives a gain above 1 with a viewing angle. The three metals are our own estimate. A metal's **Gain** is its average over all directions, so its hot spot is brighter than that number.

Only the view from a seat or a person counts the angle ([metal](#how-metal-reflects-the-light) and [frosted glass](#glass) show their hot spot in every 3D view of Coverage), and the seat pictures in the report. The other views, the shares in the legend, the tables, the CSV and share previews keep the gain from straight in front. The **contrast** does not count it.

### How metal reflects the light

**What it is for:** showing a client what a projection on metal really looks like, before it is on site.

**How to use it**

1. Select the surface, or [just some parts of a model](09-models.md#work-with-a-model-s-parts), and pick **Metal** under **Material**, then slide to the metal.
2. Look at it in **Coverage** and walk round it.

![A projection on glossy metal and on matt aluminium, with people and a lit wall mirrored in them](img/08-metal.jpg)

- **The projection gets a hot spot** where the metal mirrors the lens to you. It moves as you walk past, and the rest of the image is dimmer.
- **People, the floor and lit walls show in it as a blurred mirror image:** clear where they touch the metal, softer the further away they stand.
- **Half-gain angle** sets how blurred: glossy metal 6°, galvanised steel 20°, matt aluminium 25°. A bigger angle gives a wider, weaker hot spot.

The maps, such as **Brightness**, leave the mirror image out, so their colours match the legend. The light a metal throws on to other walls is not drawn. In one view the six biggest metal surfaces mirror what is around them; the others only show the hot spot. The angles are our own estimate: test a sample.

## Glass

**What it is for:** projecting on a shop window or a glass façade. Clear glass shows almost nothing; frosted glass or a perforated sticker makes it a screen.

**How to use it**

1. Select the surface, or several, or [just some parts of a model](09-models.md#work-with-a-model-s-parts).
2. Under **Material** press **Glass** (1), then **Clear**, **Frosted** or **Perforated sticker** (2). Gain and transparency are set for you.
3. To use the figures of a maker's sheet, type your own **Gain** and **Transparency (%)** (3), and for frosted glass the **Half-gain angle**.

![The same picture on a white wall, clear glass, frosted glass and a perforated sticker, with people behind](img/08-glass.jpg)

| Glass | Gain | Goes through | What you see |
|---|---|---|---|
| **Clear** | 0.05 | 87 % | A ghost of the image. Most light lands on what is behind the glass. |
| **Frosted** | 0.08 from the front, 0.75 from behind | 9 % | Faint from the projector's side, bright from the other: set **Projection** to **Rear**. |
| **Perforated sticker** | 0.43 | 44 % | A clear image on the white side, about half as bright as on a white screen. The film is white, with or without light on it, and the room behind shows faintly through the holes. |

You see through the glass in the 3D view, and what stands behind it gets the light that is left. The figures, the Brightness map and the report count that too.

**Coverage** draws the sticker as the eye sees it from the projector's side: by the white between the holes, so the image looks brighter there than its gain. The maps and the figures keep the average, 0.43. From behind it is black.

### How frosted glass spreads the light

![Frosted glass with people behind it, and with a rear projection on it](img/08-frosted.jpg)

- **What is behind it blurs**, more the further back it stands: a person at the glass is easy to see, one a few steps back is only a shadow.
- **A rear projection gets a hot spot:** brightest where you look in line with the lens, dimmer beside it. It moves as you walk past. **Coverage** shows it from anywhere, **Brightness › Nits** only **From seat**; the figures keep the average.
- **Half-gain angle** sets how wide it spreads. Frosted glass starts at 8°: at 8° beside the lens it is half as bright. Films made for rear projection are 38 to 60°, so type the angle of your film. A wide angle gives a weak hot spot and more blur, 0 spreads the light evenly.

- **The image itself stays sharp** on the frosted face, when the lens is focused on it. Bright parts get a soft halo that hides fine detail; the app does not draw the halo.

No glass maker publishes this angle. The 8° was [measured on ground glass](https://ceur-ws.org/Vol-3271/Paper13_CVCS2022.pdf) by PTB, the German standards laboratory; the rear screens are from [Barco](https://assets.barco.com/m/2839bcbe4658072/original/Whitepaper-Barco-rear-projection-screens-pdf.pdf) and [Stewart](https://www.stewartfilmscreen.com/Files/files/Support%20Material/Material%20Data%20Sheets/CrystalView%2070.pdf). So the blur and the hot spot are an estimate: test a sample.

These are planning estimates. Good to know on site:

- Clear glass mirrors about 8 % of the light, so the lens can show up as a bright spot. PJxSim does not draw this. Place the projector so the mirrored beam misses the audience.
- The usual perforated sticker is white in front and black behind: project on the white side only. From inside there is no image.
- Keep the room behind the glass dark. Its light comes through the holes and washes the image out.
- Of several panes one behind the other, only the first counts. Frosted glass does not show other frosted glass behind it, and the light it scatters into the room is not drawn.
- Sources: [clear glass](https://www.specifiedby.com/pilkington/pilkington-optifloat-clear), [frosted glass](https://www.walkerglass.com/wp-content/uploads/2025/04/2-products-specifications-walker-publ-vem-038a-2503.pdf), [perforated film, 50 % open](https://multimedia.3m.com/mws/media/1024741O/product-8170-p50.pdf). We found no published gain for any of the three: the gains are worked out from these figures.

## Slice a dome

**What it is for:** half and quarter domes.

**How to use it:** select the dome and type **Slice** under Geometry. 360° is the whole dome, 180° half, 90° a quarter, cut like a pie seen from above.

![A dome sliced to 180°](img/08-dome.jpg)

The slice keeps its height and opens to the front; turn it with **Rotation Z**. Pictures and videos fill the slice that is left, and the figures and report count only that slice.

## Room and door

**What it is for:** immersive rooms: four walls and a floor that stay joined when you change the size.

**How to use it**

1. Click **Room** under **Add › Ready-made sets**.
2. Type its **Length** (1), **Depth** and **Wall height** in the inspector.
3. Untick a wall under **Accepts light** (2) if it won't be projected on.
4. Tick **Door** (3) to add a door that cuts a real opening, so light passes through. **Open by** (4) is its angle.

![A room with an open door](img/08-room.jpg)

The door starts at 0.9 × 2.1 m in the front wall, open at 45°. **In wall** moves it to another wall and **From the wall's middle** slides it along; you can also drag it in the view. Two ticks swap the hinge side and the side it opens to. Untick **Door** to close the wall again.

## Motorized screens

**What it is for:** real roll-up screens at the sizes the makers publish, with their black border and case.

**How to use it**

1. Open **Add › Motorized screens** and open a maker.
2. Click a size. The screen comes in lowered, 1 m above the floor.
3. Change it later with **Screen size** in the inspector.

![A motorized screen from the Library](img/08-screens.jpg)

- **Projecta Elpro Concept**: 1.8 to 4 m wide. **Elpro Large Electrol**: 4 to 5 m wide.
- **Elite Screens Saker Tab-Tension**: 84″ to 180″, with the black drop on top.
- **Da-Lite Motorized Scenic Roller**: 4.3 to 9.1 m wide, for stages. Da-Lite doesn't publish the thickness of the roller, so it is drawn at 25 cm.

Each comes with the gain its maker publishes: 1.0, or 1.1 on Elite's MaxWhite. See [Gain](#gain).

Only the white area takes light and counts in the figures. Each list links to the maker's sheet; check the current one before you order.
