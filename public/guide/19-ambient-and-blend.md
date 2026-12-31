# Ambient light, contrast and blend

## Ambient light

**What it is for:** planning for the light that is already there, such as street lamps or room lights, which washes the image out.

**How to use it**

1. Press **Brightness**.
2. In the legend, pick a venue under **Ambient**, or type your own value in lux. A light meter reading from the site is best.

![Ambient light in the Brightness legend](img/19-ambient.jpg)

| Venue | Lux | Based on |
|---|---|---|
| **Blackout** | 0 | a fully dark room |
| **Outdoor night** | 1 | a dark site, no street lights (typical) |
| **Show (house dark)** | 5 | an auditorium during the show, exit and aisle lights only (typical) |
| **Street at night** | 15 | EN 13201 pedestrian class P1 |
| **Theatre (house lights)** | 150 | EN 12464-1 |
| **Office** | 500 | EN 12464-1 |
| **Auditorium** | 500 | EN 12464-1 |
| **Retail / mall** | 750 | EN 12464-1 (supermarkets) |

The lux stays the **projector light only**; ambient light is never added to it. On site a light meter reads both together: take a reading with the projectors off and subtract it.

## Contrast

**What it is for:** knowing whether the picture will look strong or washed out. It is (projector + ambient) ÷ ambient.

**How to use it**

1. Set the ambient light.
2. Press **contrast** at the top of the Brightness legend.
3. Try other venues. The scale stays the same, so you see the map get weaker. It runs to 16:1; press **Scale** to set another maximum. In a blackout everything is above it, so everything is dotted.

![The contrast map on a street at night](img/19-contrast.jpg)

With 300 lx from the projectors:

| Ambient | Contrast | The image looks |
|---|---|---|
| 15 lx | 21:1 | strong (10:1 or more) |
| 50 lx | 7:1 | readable (5:1 to 10:1) |
| 100 lx | 4:1 | weak (3:1 to 5:1) |
| 300 lx | 2:1 | washed out (under 3:1) |

## See the picture wash out

**What it is for:** showing a client why the lights have to go down.

**How to use it:** press **Coverage** with [content](10-content.md) or a test pattern on. The brighter the venue, the more the picture fades into the bare wall.

![Outdoor at night, 1 lx](img/19-wash-dark.jpg)

![Theatre with house lights, 150 lx](img/19-wash-theatre.jpg)

![Shopping mall, 750 lx](img/19-wash-mall.jpg)

It is a guide to the look, not a photo: the eye and the camera both adapt.

## Blend

**What it is for:** seeing the stage with edge blending, the fade that the projectors or the media server apply on site. Without it, the overlap is a bright band.

**How to use it**

1. Press **Blend** in the tool bar under the view.
2. Look at **Brightness**: the band is gone. In **Coverage** the two images now cross-fade.

![Blend off: the overlap is a bright band](img/19-blend-off.jpg)

![Blend on: even brightness](img/19-blend-on.jpg)

It also changes the hover figures, the surface stats and the report. Overlap still counts the projectors. A shadow inside a blend shows as a dip, as it would on site. Blend is saved with the project. It is an estimate: real blend curves and black levels vary.

## Shadows

**What it is for:** making the places stand out that a projector aims at but its light can't reach, because something stands in the way.

**How to use it:** press **Shadows** in the tool bar under the view, beside **Blend**. In **Coverage** the blocked places get stripes. Press it again to leave them plain, like a surface with no light.

![Shadows on: stripes where two columns block the light](img/19-shadows-on.jpg)

![Shadows off: the blocked places stay plain](img/19-shadows-off.jpg)

Light is never drawn where it can't land, with Shadows on or off, and the figures are the same either way. In **Overlap**, **Pixels** and **Brightness** the button darkens the blocked places instead of striping them. Reports, exported pictures and **Cameras** always mark them; a [share preview](26-share-preview.md) never does. Shadows are off every time you open or start a project.

## Warp preview

**What it is for:** seeing the picture a projector has to send out so that the content lands straight on the surface. The more it is bent, the more pixels the warp costs you on site.

**How to use it**

1. Give the surfaces their [content](10-content.md), or use the grid.
2. Select a projector and press **Warp preview…** at the end of its settings, or right-click it.
3. On the left is what leaves the projector. On the right is the stage with that picture on it.
4. Switch **Warp** off to see the flat picture without any warp, and **Blend** on for soft edges where images overlap.
5. **Save as PNG** saves the left picture, one pixel for each pixel of the projector.

![The warp preview: the bent picture of one projector, and the facade it lands on](img/19-warp.jpg)

- **Grid** draws straight lines on the surface, so the bend is easy to judge. The size of the squares is under the picture.

![The same with the grid](img/19-warp-grid.jpg)

- What the light doesn't reach stays black: beside the building, and where people stand in the beam.
- **Stage seen from** shows the stage from your view, a seat or a person.
- For a rear screen you see the picture as it leaves the lens, mirrored from what the audience sees.
- This is a preview for planning. It makes no warp file for a media server, and the real warp is made on site.
