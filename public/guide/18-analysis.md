# Analysis modes

The modes colour the surfaces to show what the projectors do. Pick one on the right of the view bar; on an iPad that button opens the list. Every mode includes shadows, also those of a projector standing in another one's beam.

| Mode | What it is for |
|---|---|
| **Coverage** | Who lights what. Shows test patterns and content |
| **Overlap** | Checking blends and finding gaps |
| **Pixels** | Checking resolution on the surface: size, density, stretch, sharpness and acuity |
| **Brightness** | Checking it is bright enough and even (estimate) |
| **Cameras** | What the [calibration cameras](20-calibration-cameras.md) see |

## Read a value

**What it is for:** the exact figures at one spot.

**How to use it:** hold the mouse over a lit surface. You see each projector's lux and pixel size there, the total, and the contrast in your ambient light. In **Pixels** you also see the long and short side of the pixel, its stretch, the pixels per metre and the acuity from your seat. In **Sharpness** you see how sharp it is in %, and how wide the blur is in pixels and millimetres.

![The figures under the mouse](img/18-readout.jpg)

## Coverage

**What it is for:** seeing where the projected light lands, which projector is brighter, where images overlap, and where shadows fall.

**How to use it**

1. Press **Coverage**. Lit areas take the coverage look, with a thin line around each image.
2. Look for the **brighter** areas, where two images overlap, and for places left plain inside an image, where something blocks the light. Press [Shadows](19-ambient-and-blend.md#shadows) to mark those with stripes. The key at the bottom right shows the colours.

![Coverage](img/18-coverage.jpg)

Light adds up in a blend, so the overlap is about twice as bright until it is faded on site. Turn on [Blend](19-ambient-and-blend.md#blend) to see it faded.

### Which projector is brighter

The projector that puts the most lux on the surface at the centre of its image is drawn at full brightness. The others are dimmer in proportion, so distance, zoom, lumens and angle all show. Two identical projectors with the same throw ratio, one twice as far away: the far one gives a quarter of the light and looks clearly dimmer. Test patterns, images and videos follow the same rule.

- It is a comparison, not a measurement. When you move the brightest projector, the others change too. A projector on its own always shows at full brightness.
- A very weak projector stays faintly visible, so you can still see what it covers.
- Press [Brightness](#brightness) for the lux figures (estimates).

### Change the look

**What it is for:** a look that suits your scene or your client.

**How to use it:** open **Settings › Look › Coverage look** and pick one: Aurora (the default), Soft light, Ice, Lagoon, Edge glow, Blueprint, Hologram, Halftone, Champagne or Pearl. Blueprint draws a 1 m grid. **Projector colours** paints each spot in the colour of the projector that lights it, with stripes where images overlap, to tell who lights what.

![The coverage looks in Settings](img/18-looks.jpg)

The look is used in every project, in the reports and in the share preview.

## Overlap

**What it is for:** checking that neighbours meet in a clean, even band.

**How to use it:** press **Overlap**. Green is one projector, yellow two, red three or more. Grey means no projector reaches.

![Overlap](img/18-overlap.jpg)

## Pixel size

**What it is for:** checking that the surface the audience sees closest gets enough resolution.

**How to use it:** press **Pixels**, then **Size** in the legend. The colours show how big one projector pixel is, in millimetres: smaller is sharper. Press **Density** for pixels per metre: higher is sharper. Where images overlap, the smallest pixel counts. The scale runs to 10 mm, or 500 pixels per metre, until you type another maximum in **to**; what is above it is dotted. As a guide, the eye stops seeing a 10 mm pixel from about 34 m, and a 2 mm one (500 per metre) from about 7 m.

![Pixel size](img/18-pixels.jpg)

## Pixel stretch

**What it is for:** finding where a steep angle pulls the pixels long, so text and round shapes lose detail one way.

**How to use it:** press **Pixels**, then **Stretch** in the legend. Stretch is the long side of a pixel on the surface ÷ its short side.

The colours run smoothly:

- **Green**, 1: a square pixel. Up to 1.5 is fine.
- **Yellow**, 1.5, to orange: stretched. A wall 60° off square to the lens gives about 2.
- **Red**, 2 or more: too stretched. Move the projector to face that part, or light it from another one.

![Pixel stretch](img/18-stretch.jpg)

The colours are a rule of thumb, not a standard. Where images overlap, the smallest pixel counts. The legend shows how much of the lit surface is fine and how much is too stretched, and both reports and the CSV list the stretch.

## Sharpness

**What it is for:** seeing which parts of a building, dome or curved screen are in focus, and which are too near or too far for the lens.

**How to use it:** press **Pixels**, then **Sharpness** in the legend. The colours run smoothly from green, 100 % in focus, over yellow to red, 0 %.

![Sharpness across a facade lit from the side](img/18-sharpness.jpg)

- The percentage is the contrast left in the finest detail, lines one pixel wide. 100 % is in focus, about 70 % still looks sharp, and at 0 % one-pixel detail is gone; larger shapes and text still show.
- It is worked out for each projector from the maker's focal length and F-number at your zoom, the size of its chip, and the distance it is focused on. A long lens has a shallow range, a wide lens a deep one.
- Set the focus in the inspector: see [Focus distance](14-projector-settings.md#focus-distance).
- Where images overlap, each one counts by its share of the light. Use **Solo** to see one projector alone.
- **Grey stripes** mean the maker's figures are not in the library. PJxSim then shows nothing rather than a guess. Nearly all Panasonic lenses have them; the other makers do not yet.

This is an estimate of focus only, for a perfect lens. A real picture is a little softer, most in the corners, and mirror and ultra short throw lenses follow it only roughly.

## Brightness

**What it is for:** checking that the picture is bright enough and even.

**How to use it**

1. Press **Brightness**. The colours show **lux**, added up over all projectors. Press **nits** for the light coming back, with each surface's [gain](08-surfaces.md#gain).
2. Look for an even colour. A big step between two areas will show in the show content.

![Brightness (estimate)](img/18-brightness.jpg)

For the effect of room and street light, see [Ambient light](19-ambient-and-blend.md#ambient-light).

## Acuity

**What it is for:** checking if people can see single pixels.

**How to use it**

1. Add a [seat](11-people-and-seats.md#seats) and tick **Use this seat for the Acuity map**. With no seat, it judges from where you are looking now.
2. Press **Pixels**, then **Acuity** in the legend. The colours run smoothly from **green**, too small to see, over **yellow** to **red**, visible pixels.

![Acuity from the view](img/18-acuity.jpg)

Yellow is one arc-minute of the viewer's sight, the limit of a good eye. Red is two or more.

## Map colours

**What it is for:** calmer maps with fewer colours, where darker always means a lower value.

**How to use it:** open **Settings › Look › Map colours** and pick **Rainbow** (the default, seven colours from blue to red) or **Ember** (dark red, orange, cream).

![Brightness in Ember (estimate)](img/18-ember.jpg)

It colours Brightness, Pixel size and Pixel density, with their legend and histogram, in every project, the reports and the share preview. Stretch, Sharpness, Acuity and Overlap keep green, yellow and red.

## The legend

**What it is for:** reading the colours, and seeing how much of the surface gets each value.

**How to use it**

1. In **Brightness**, look at the rows: each colour is filled to its share of the lit surface, with the percentage at the end. In a small 3D view, where the panel would cover more than 20% of it, the colours stand side by side instead, each with the value it starts at. The maps under **Pixels** have one smooth scale.
2. Under **Pixels** (Size and Density), look at the curve on top: its peaks are the values most of the surface gets. Dips and long tails mean the picture is uneven.
3. Set the scale with **from** and **to**. In **Brightness**, press **Scale** first; the number of colours is there too, under **steps**. **You set the maximum**, and it stays until you change it: 500 lux and 16:1 contrast to start with. **Nits follow lux**: nits = lux ÷ π on a matte white wall, so 500 lux is 159 nits, and typing one changes the other. Under **Pixels**, **Size** starts at 10 mm and **Density** at 500 pixels per metre, and each keeps its own maximum.
4. Look for **dots**: every surface above the maximum of the scale keeps the top colour with dots over it, in Brightness (lux, nits and contrast), Pixel size and Pixel density. The dotted row in the legend gives their share of the lit surface. Type your limit in **to**, and you see at once where it is passed. The reports show the same dots.
5. Press **Disclaimer** at the foot of the Brightness legend to read what these results are, and what to check on site.
6. Press the arrow at the top right to fold the legend to its title, so it does not cover the stage. Press the title to open it again. Every analysis has this arrow, and the legend is open each time you switch to another analysis.

![The Brightness legend](img/18-legend.jpg)

![The legend folded to its title](img/18-legend-folded.jpg)

## Surface stats

**What it is for:** the totals in numbers.

**How to use it:** scroll down in the inspector to **Surface stats**. It covers all visible surfaces, or only the selected ones.

![Surface stats](img/18-stats.jpg)

- **Lit**: the share of the area that gets light. The back, the far sides and the inside of a building don't count: no projector there could light them.
- **Blend**: the share lit by two or more projectors.
- **In shadow**: the share a projector aims at but something blocks.
- **Lux**, **Contrast**, **Pixel mm**, **Pixel stretch** and **Sharpness %**: the lowest, average and highest value. Lux and sharpness are estimates.

## About the estimates

Brightness is lumens × **Optical efficiency**, spread over the image area and adjusted for the angle at which the light meets the surface. Set the optical efficiency in the inspector when nothing is selected; 0.85 is a typical planning value. Nits also count each surface's [gain](08-surfaces.md#gain), seen from straight in front. Lamp ageing is not included. Treat every lux and nits figure as a **planning estimate**, not a site measurement.
