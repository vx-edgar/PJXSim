# Analysis modes

Pick a mode above the view. Every mode includes shadows: a surface hidden from a lens gets no light from it. Projectors are solid too: a projector's case standing in another one's beam casts a shadow (the case is a 42 × 18 × 34 cm box for every model). A projector never shadows its own light.

| Mode | Shows |
|---|---|
| **Coverage** | Which projector lights each spot, in the projector's colour. Test patterns show here. |
| **Overlap** | How many projectors hit each spot: check blends and gaps. |
| **Pixel size** | The size of one pixel on the surface, in mm or pixels per metre. Smaller is sharper. |
| **Brightness** | Light on the surface in lux, or nits for a matte white surface. |
| **Sharpness** | Whether the chosen seat can see single pixels. |

![Coverage](img/07-coverage.jpg)

![Overlap](img/07-overlap.jpg)

![Pixel size, with its legend](img/07-pixel-size.jpg)

![Brightness (estimate)](img/07-brightness.jpg)

## The legend

In Pixel size and Brightness a legend appears in the corner of the view. It uses stepped colour bands, each with a bar showing how much of the lit area falls in it.

![The legend in Pixel size](img/07-legend.jpg)

- **Range low / high** set the scale. **Auto** follows the lit surfaces as you work; **Fit** sets the range once.
- **Colour steps** sets the number of bands.
- Switch between mm and px/m, or lux and nits.

## Surface stats

The panel under the inspector shows how much of the surfaces is lit, in shadow and in blends, with the values for the current mode.

![Surface stats](img/07-stats.jpg)

## About the estimates

Brightness is worked out as lumens × optical efficiency, spread over the image area and adjusted for the angle the light meets the surface. Set the **Optical efficiency** in the inspector when nothing is selected. Surface gain, ambient light and lamp ageing are not included. Treat every lux and nits figure as a **planning estimate**, not a site measurement.

For **Sharpness**, add a seat and tick **Use this seat for the sharpness view** in its inspector. With no seat, it judges from where you are looking now. Only lit areas are coloured.
