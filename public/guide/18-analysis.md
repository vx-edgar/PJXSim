# Analysis modes

The modes colour the surfaces to show what the projectors do. Pick one on the right of the view bar. Every mode includes shadows, also those of a projector standing in another one's beam.

| Mode | What it is for |
|---|---|
| **Coverage** | Who lights what. Shows test patterns and content |
| **Overlap** | Checking blends and finding gaps |
| **Pixel size** | Checking resolution on the surface |
| **Brightness** | Checking it is bright enough and even (estimate) |
| **Sharpness** | Checking whether a seat can see the pixels |
| **Cameras** | What the [calibration cameras](20-calibration-cameras.md) see |

## Read a value

**What it is for:** the exact figures at one spot.

**How to use it:** hold the mouse over a lit surface. You see each projector's lux and pixel size there, the total, and the contrast in your ambient light.

![The figures under the mouse](img/18-readout.jpg)

## Coverage

**What it is for:** seeing which projector lights each spot, and where shadows fall.

**How to use it**

1. Press **Coverage**. Each spot takes the colour of its projector.
2. Look for **hatched** areas, where two images overlap, and **dark grey with red stripes**, which is shadow.

![Coverage](img/18-coverage.jpg)

Light adds up in a blend, so the overlap is about twice as bright until it is faded on site. Turn on [Blend](19-ambient-and-blend.md#blend) to see it faded.

## Overlap

**What it is for:** checking that neighbours meet in a clean, even band.

**How to use it:** press **Overlap**. Green is one projector, yellow two, red three or more. Grey means no projector reaches.

![Overlap](img/18-overlap.jpg)

## Pixel size

**What it is for:** checking that the surface the audience sees closest gets enough resolution.

**How to use it:** press **Pixel size**. The colours show how big one projector pixel is, in millimetres; press **px/m** in the legend for pixels per metre. Smaller is sharper. Where images overlap, the smallest pixel counts.

![Pixel size](img/18-pixels.jpg)

## Brightness

**What it is for:** checking that the picture is bright enough and even.

**How to use it**

1. Press **Brightness**. The colours show **lux**, added up over all projectors. Press **nits** for the light coming back off a matte white surface.
2. Look for an even colour. A big step between two areas will show in the show content.

![Brightness (estimate)](img/18-brightness.jpg)

For the effect of room and street light, see [Ambient light](19-ambient-and-blend.md#ambient-light).

## Sharpness

**What it is for:** checking if people can see single pixels.

**How to use it**

1. Add a [seat](11-people-and-seats.md#seats) and tick **Use this seat for the sharpness view**. With no seat, it judges from where you are looking now.
2. Press **Sharpness**. **Green**: too small to see. **Amber**: just visible. **Red**: visible pixels.

![Sharpness from the view](img/18-sharpness.jpg)

The limit is one arc-minute of the viewer's sight for green and two for amber.

## The legend

**What it is for:** reading the colours, and seeing how much of the surface gets each value.

**How to use it**

1. Look at the bars: each shows how much of the lit surface falls in that colour.
2. Look at the curve on top: its peaks are the values most of the surface gets. Dips and long tails mean the picture is uneven.
3. Change the scale with **from** and **to**, and the number of colours with **steps**. **Auto** follows the stage as you work; **Fit** sets the scale once.

![The Brightness legend](img/18-legend.jpg)

## Surface stats

**What it is for:** the totals in numbers.

**How to use it:** scroll down in the inspector to **Surface stats**. It covers all visible surfaces, or only the selected ones.

![Surface stats](img/18-stats.jpg)

- **Lit**: the share of the area that gets light.
- **Blend**: the share lit by two or more projectors.
- **In shadow**: the share a projector aims at but something blocks.
- **Lux**, **Contrast** and **Pixel mm**: the lowest, average and highest value. Lux is an estimate.

## About the estimates

Brightness is lumens × **Optical efficiency**, spread over the image area and adjusted for the angle at which the light meets the surface. Set the optical efficiency in the inspector when nothing is selected; 0.85 is a typical planning value. Surface gain and lamp ageing are not included. Treat every lux and nits figure as a **planning estimate**, not a site measurement.
