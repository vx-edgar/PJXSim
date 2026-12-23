# Analysis modes

The analysis modes colour the surfaces to show what the projectors do. Pick a mode on the right of the view bar. Every mode includes shadows: a surface hidden from a lens gets no light from it. Projectors are solid too: a projector's case standing in another one's beam casts a shadow (a 42 × 18 × 34 cm box, or the real case for a model with a body shape). A projector never shadows its own light.

| Mode | Shows | Use it to |
|---|---|---|
| **Coverage** | Which projector lights each spot, in the projector's colour | See who covers what; view test patterns and content |
| **Overlap** | How many projectors hit each spot | Check blends and find gaps |
| **Pixel size** | The size of one pixel on the surface | Check resolution |
| **Brightness** | Light on the surface in lux, or nits | Check the image is bright enough and even |
| **Sharpness** | Whether a seat can see single pixels | Check resolution from the audience |
| **Cameras** | What the calibration cameras see | Place cameras for VIOSO calibration (see *Calibration cameras*) |

## Coverage

Each surface takes the colour of the projector that lights it. Blend zones, where two images overlap, are hatched. Light adds up in a blend, so it is brighter than the rest (about twice with two projectors) until edge blending in the media server or projector fades each image down across the overlap; the analysis shows the overlap before that blending. Shadows are dark grey with red stripes. The legend at the bottom right of the view explains the colours. Test patterns and surface content show only in this mode.

![Coverage](img/07-coverage.jpg)

## Overlap

Counts the projectors on each spot: **1** green, **2** yellow, **3+** red. A good blend shows as an even band where neighbours meet. Grey means no projector reaches.

![Overlap](img/07-overlap.jpg)

## Pixel size

A heatmap of the size of one projector pixel on the surface, in millimetres (or pixels per metre with **px/m**). Smaller is sharper. Where images overlap, the smallest pixel counts. Use it to check that the surface the audience sees closest gets enough resolution.

![Pixel size, with its legend](img/07-pixel-size.jpg)

## Brightness

A heatmap of light on the surface in **lux**, summed over overlapping projectors, or **nits** (the luminance of a matte white surface). Brighter blends show where images overlap. Look for an even picture: a big step between areas shows on the show content.

![Brightness (estimate)](img/07-brightness.jpg)

### Ambient light

The light already on the surfaces (room lights, street lights) washes the image out. Set it under **Ambient light** at the bottom of the Brightness legend: pick a venue, or type your own value in lux (a light meter reading from the site is best).

| Preset | Lux | Based on |
|---|---|---|
| **Blackout** | 0 | a fully dark room |
| **Outdoor night** | 1 | a dark site, no street lights (typical) |
| **Show (house dark)** | 5 | an auditorium during the show, exit and aisle lights only (typical) |
| **Street at night** | 15 | EN 13201 pedestrian class P1 |
| **Theatre (house lights)** | 150 | EN 12464-1 |
| **Office** | 500 | EN 12464-1 |
| **Auditorium** | 500 | EN 12464-1 |
| **Retail / mall** | 750 | EN 12464-1 (supermarkets) |

Lux and nits are always the **projector light only**: ambient light is never added to them. What a bright room takes away is **contrast**: (projector + ambient) ÷ ambient. It shows in the surface stats and beside the cursor when you hover a lit surface, in every analysis mode except Cameras (at 0 lx it says **dark room**), and it falls as the room gets brighter. With 300 lx from the projectors:

| Ambient | Contrast | The image looks |
|---|---|---|
| 15 lx | 21:1 | strong (10:1 or more) |
| 50 lx | 7:1 | readable (5:1 to 10:1) |
| 100 lx | 4:1 | weak (3:1 to 5:1) |
| 300 lx | 2:1 | washed out (under 3:1) |

Press **contrast** at the top of the legend to colour the surfaces by contrast. Its scale is fixed, so you can switch between venues and see the map get weaker.

![The contrast map in a mall](img/07-contrast.jpg)

In **Coverage**, test patterns and surface content wash out too: the brighter the room, the more the picture fades into the bare wall. It is a guide to the look, not a photo: the eye and the camera both adapt.

![The same picture on a street at night and in a mall](img/07-washout.jpg)

On site a light meter reads projector and room light together. To compare it with PJX Sim, take a reading with the projectors off and subtract it.

![Office lighting (500 lx): lux stays the projector's own, the contrast drops](img/07-ambient.jpg)

## Blend

Where two images overlap, their light adds up: before blending, the overlap is a bright band (a hotspot), about twice as bright with two projectors. **Blend** in the bottom tool bar simulates an edge blend, the fade that the projectors or the media server apply on site: each image fades out towards its edges and the overlapping images share the light, so the overlap is as bright as the rest.

![Brightness with Blend off: the overlap is a bright band](img/07-blend-off.jpg)

![The same wall with Blend on: even brightness](img/07-blend-on.jpg)

Blend changes **Coverage**, where the projector colours and test patterns cross-fade across the overlap instead of the hatched band, **Brightness**, the hover readout (each projector's share and the total) and the surface stats. Overlap still counts the projectors.

![Coverage with a grid test pattern and Blend on: the two grids cross-fade](img/07-blend-coverage.jpg) A shadow inside a blend shows as a dip, as it would on site, because the other image is already faded there. Blend is saved with the project. It is an estimate: real blend curves and black levels vary.

## Sharpness

Compares the pixel size with what the eye can resolve from a seat: **green** means the pixels are too small to see, **amber** just visible, **red** visible pixels. (The limit is one arc-minute of the viewer's sight for green and two for amber.) Add a seat with **Seat** in the tool strip and tick **Use this seat for the sharpness view** in its inspector. With no seat, it judges from where you are looking now. Only lit areas are coloured.

![Sharpness from the view](img/07-sharpness.jpg)

## The legend

In Pixel size and Brightness a legend appears in the corner of the view. It uses stepped colour bands, each with a bar showing how much of the lit surface falls in that band. On top sits a **histogram**: a smooth curve of the share of the lit surface at each value, low on the left and high on the right, over the legend range. Its peaks are the values most of the surface gets; dips and long tails show where the image is uneven. Values outside the range pile up at the two ends.

![The legend in Pixel size](img/07-legend.jpg)

- **mm / px/m** or **lux / nits / contrast** switch the unit.
- **from** and **to** (Range low / high) set the scale. **Auto** follows the lit surfaces as you work; **Fit** sets the range to the current values once.
- **steps** (Colour steps) sets the number of bands.

## Surface stats

The **Surface stats** panel under the inspector shows, for all visible surfaces (or the selected ones):

- **Lit**: the share of the surface area that gets light.
- **Blend**: the share lit by two or more projectors. These areas are brighter (light adds up) unless the images are edge-blended; a line under the bar says so.
- **In shadow**: the share a projector aims at but something blocks.
- **Lux** and **Pixel mm**: the minimum, average and maximum. Lux is marked as an estimate.

![Surface stats](img/07-stats.jpg)

## Seats and the audience view

A **seat** is a viewer's eye point. Add one with **Seat** in the tool strip, then move it like any item. In its inspector, set the **Eye height** above the floor, tick **Use this seat for the sharpness view**, or press **View from this seat** to look from it. **Seat** in the view bar picks any seat to look from. Click in the view to go back. You can also look through the eyes of a person from the Library (Surfaces and models › People).

![A seat in the inspector](img/07-seat.jpg)

## About the estimates

Brightness is worked out as lumens × optical efficiency, spread over the image area and adjusted for the angle at which the light meets the surface. Set the **Optical efficiency** in the inspector when nothing is selected; 0.85 is a typical planning value. Surface gain and lamp ageing are not included; ambient light is never added, it only sets the contrast. Treat every lux and nits figure as a **planning estimate**, not a site measurement.
