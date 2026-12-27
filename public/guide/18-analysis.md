# Analysis modes

The modes colour the surfaces to show what the projectors do. Pick one on the right of the view bar; on an iPad that button opens the list. Every mode includes shadows, also those of a projector standing in another one's beam.

| Mode | What it is for |
|---|---|
| **Coverage** | Who lights what. Shows test patterns and content |
| **Overlap** | Checking blends and finding gaps |
| **Pixels** | Checking resolution on the surface: size, density, stretch and acuity |
| **Brightness** | Checking it is bright enough and even (estimate) |
| **Cameras** | What the [calibration cameras](20-calibration-cameras.md) see |

## Read a value

**What it is for:** the exact figures at one spot.

**How to use it:** hold the mouse over a lit surface. You see each projector's lux and pixel size there, the total, and the contrast in your ambient light. In **Pixels** you also see the long and short side of the pixel, its stretch, the pixels per metre and the acuity from your seat.

![The figures under the mouse](img/18-readout.jpg)

## Coverage

**What it is for:** seeing where the projected light lands, which projector is brighter, where images overlap, and where shadows fall.

**How to use it**

1. Press **Coverage**. Lit areas take the coverage look, with a thin line around each image.
2. Look for the **brighter** areas, where two images overlap, and the **dark** ones, which are shadow. The key at the bottom right shows the colours.

![Coverage](img/18-coverage.jpg)

Light adds up in a blend, so the overlap is about twice as bright until it is faded on site. Turn on [Blend](19-ambient-and-blend.md#blend) to see it faded.

### Which projector is brighter

The projector that puts the most lux on the surface at the centre of its image is drawn at full brightness. The others are dimmer in proportion, so distance, zoom, lumens and angle all show. Two identical projectors with the same throw ratio, one twice as far away: the far one gives a quarter of the light and looks clearly dimmer. Test patterns, images and videos follow the same rule.

- It is a comparison, not a measurement. When you move the brightest projector, the others change too. A projector on its own always shows at full brightness.
- A very weak projector stays faintly visible, so you can still see what it covers.
- Press [Brightness](#brightness) for the lux figures (estimates).

### Change the look

**What it is for:** a look that suits your scene or your client.

**How to use it:** open **Settings** and pick one on the **Coverage look** tab: Aurora (the default), Soft light, Ice, Lagoon, Edge glow, Blueprint, Hologram, Halftone, Champagne or Pearl. Blueprint draws a 1 m grid. **Projector colours** paints each spot in the colour of the projector that lights it, with stripes where images overlap, to tell who lights what.

![The coverage looks in Settings](img/18-looks.jpg)

The look is used in every project, in the reports and in the share preview.

## Overlap

**What it is for:** checking that neighbours meet in a clean, even band.

**How to use it:** press **Overlap**. Green is one projector, yellow two, red three or more. Grey means no projector reaches.

![Overlap](img/18-overlap.jpg)

## Pixel size

**What it is for:** checking that the surface the audience sees closest gets enough resolution.

**How to use it:** press **Pixels**, then **Size** in the legend. The colours show how big one projector pixel is, in millimetres: smaller is sharper. Press **Density** for pixels per metre: higher is sharper. Where images overlap, the smallest pixel counts.

![Pixel size](img/18-pixels.jpg)

## Pixel stretch

**What it is for:** finding where a steep angle pulls the pixels long, so text and round shapes lose detail one way.

**How to use it:** press **Pixels**, then **Stretch** in the legend. Stretch is the long side of a pixel on the surface ÷ its short side.

- **Green**, up to 1.5: fine. A square pixel is 1.
- **Amber**, 1.5 to 2: stretched. A wall 60° off square to the lens gives about 2.
- **Red**, over 2: too stretched. Move the projector to face that part, or light it from another one.

![Pixel stretch](img/18-stretch.jpg)

The colours are a rule of thumb, not a standard. Where images overlap, the smallest pixel counts. The legend shows the share of the lit surface in each colour, and both reports and the CSV list the stretch.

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
2. Press **Pixels**, then **Acuity** in the legend. **Green**: too small to see. **Amber**: just visible. **Red**: visible pixels.

![Acuity from the view](img/18-acuity.jpg)

The limit is one arc-minute of the viewer's sight for green and two for amber.

## The legend

**What it is for:** reading the colours, and seeing how much of the surface gets each value.

**How to use it**

1. Look at the bars: each shows how much of the lit surface falls in that colour.
2. Look at the curve on top: its peaks are the values most of the surface gets. Dips and long tails mean the picture is uneven.
3. Change the scale with **from** and **to**, and the number of colours with **steps**. **Auto** follows the stage as you work; **Fit** sets the scale once.
4. Press the arrow at the top right to fold the legend to its title, so it does not cover the stage. Press the title to open it again. Every analysis has this arrow, and the legend is open each time you switch to another analysis.

![The Brightness legend](img/18-legend.jpg)

![The legend folded to its title](img/18-legend-folded.jpg)

## Surface stats

**What it is for:** the totals in numbers.

**How to use it:** scroll down in the inspector to **Surface stats**. It covers all visible surfaces, or only the selected ones.

![Surface stats](img/18-stats.jpg)

- **Lit**: the share of the area that gets light. The back, the far sides and the inside of a building don't count: no projector there could light them.
- **Blend**: the share lit by two or more projectors.
- **In shadow**: the share a projector aims at but something blocks.
- **Lux**, **Contrast**, **Pixel mm** and **Pixel stretch**: the lowest, average and highest value. Lux is an estimate.

## About the estimates

Brightness is lumens × **Optical efficiency**, spread over the image area and adjusted for the angle at which the light meets the surface. Set the optical efficiency in the inspector when nothing is selected; 0.85 is a typical planning value. Nits also count each surface's [gain](08-surfaces.md#gain), seen from straight in front. Lamp ageing is not included. Treat every lux and nits figure as a **planning estimate**, not a site measurement.
