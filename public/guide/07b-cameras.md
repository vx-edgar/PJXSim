# Calibration cameras

A calibration camera looks at the projected images so that VIOSO's software can align and blend them. PJX Sim helps you choose the camera and find a place for it before you are on site. It doesn't connect to a camera or run a calibration.

## Adding a camera

Open **Library › Cameras** and click a kit. It is added at 0, 0, 0, or inside the anchor you have selected. The CK_QXX-4 comes with six lenses: open **Lenses and specs** and click the one you want.

| Kit | Sees (width × height) | Pixels | Frames per second | Multicam ready |
|---|---|---|---|---|
| CK_W56-4 | 56.8° × 44.0° | 3088 × 2048 | 18 | Yes |
| CK_W76-4 | 76.0° × 60.8° | 3088 × 2048 | 18 | Yes |
| CK_W89-4 | 89.0° × 73.8° | 3088 × 2048 | 18 | Yes |
| CK_QXX-4 | 16.1° × 12.1° to 79.2° × 63.8° | 4096 × 3000 | 9 | Yes |
| CK_WQ95-4 | 95.7° × 78.7° | 4096 × 3000 | 9 | Yes |
| CK_WU120-4 | 110.0° × 94.0° | 2592 × 1944 | 23 | No |
| CK_WU135-4 | 135.0° × 119.0° | 2592 × 1944 | 23 | No |
| CK_T29-4 | 28.9° × 21.9° | 3072 × 2048 | not published | No |
| CK_T44-4 | 44.7° × 33.9° | 3072 × 2048 | not published | No |

## Placing and aiming

- Move and turn it with the handles, like a projector. Hold **Alt** and click a surface to aim it there.
- To hang it, choose a truss, anchor or group under **Child of**. It then moves with it.
- The coloured lines show what it sees. **Beams** in the view bar shows them for every camera.
- **Look through camera** in the inspector shows its view. The frame is the edge of its picture; what lies outside is dimmed.

![Looking through a camera](img/07b-through.jpg)

## What the cameras see

**Cameras** in the view bar colours each spot by the camera that sees it. Stripes mean two or more see it, red stripes mean something is in the way, and grey is outside every picture. Point at a surface to read the size of one camera pixel there.

![What two cameras see](img/07b-cameras.jpg)

In the inspector, **Projector images it sees** lists every projector:

- **Seen**: how much of that projector's image this camera sees.
- **All cameras**: how much all the cameras see together. VIOSO asks for the whole screen in the picture, so aim for 100 %.
- **Camera px**: camera pixels across one projector pixel, lowest and average. Higher is finer. VIOSO publishes no minimum.

The report gets pages with the cameras, what they see and the view through each one. **Cameras CSV** in the report window saves the same figures.

## What the figures leave out

- **Lens distortion:** VIOSO publishes no figures, so the picture is drawn with straight edges. The ultra-wide kits differ most from that near the edges.
- **Picture height:** for the CK_W and CK_T kits, VIOSO's height angle is taller than their pixel count would give. The app uses the published angle, and the inspector shows both. Leave some room above and below.
- **Body size:** the camera is drawn as a symbol, not at its real size. It casts no shadow.
- **Focus, exposure and light level** are not checked.
