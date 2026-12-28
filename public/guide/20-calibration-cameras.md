# Calibration cameras

A calibration camera looks at the projected images so that VIOSO's software can align and blend them. PJxSim helps you choose the camera and find a place for it before you are on site. It doesn't connect to a camera or run a calibration.

## Add a camera

**What it is for:** testing which kit sees the whole screen.

**How to use it**

1. Open **Add › Calibration cameras** and click a kit.
2. The CK_QXX-4 has six lenses: open **Lenses and specs** and click the one you want.

![The cameras in the Library](img/20-library.jpg)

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

## Place and aim a camera

**What it is for:** finding a spot that sees everything.

**How to use it**

1. Move and turn it with the handles, like a projector.
2. Hold **Alt (⌥)** and click a surface to aim it there.
3. To hang it, choose a truss, anchor or group under **Child of**.

The coloured lines show what it sees. **Beams** in the view bar shows them for every camera.

## Look through a camera

**What it is for:** checking its picture.

**How to use it:** press **Look through camera** in the inspector. The frame is the edge of its picture; what lies outside is dimmed.

![Looking through a camera](img/20-through.jpg)

## What the cameras see

**What it is for:** making sure no part of the image is hidden from all cameras.

**How to use it**

1. Press **Cameras** in the view bar. Each spot takes the colour of the camera that sees it. White stripes mean two or more see it, red stripes mean something is in the way, grey is outside every picture.
2. Hold the mouse over a surface to read the size of one camera pixel there.
3. Read **Projector images it sees** in the inspector.

![What a camera sees, with a column in the way](img/20-sees.jpg)

- **Seen**: how much of that projector's image this camera sees.
- **All cameras**: how much all the cameras see together. VIOSO asks for the whole screen in the picture, so aim for 100 %.
- **Camera px**: camera pixels across one projector pixel, lowest and average. Higher is finer. VIOSO publishes no minimum.

The report gets pages with the cameras, what they see and the view through each one. **Cameras as CSV**, under the small arrow beside **Open report**, saves the same figures.

## What the figures leave out

- **Lens distortion:** VIOSO publishes no figures, so the picture is drawn with straight edges. The ultra-wide kits differ most from that near the edges.
- **Picture height:** for the CK_W and CK_T kits, VIOSO's height angle is taller than their pixel count would give. The app uses the published angle, and the inspector shows both. Leave some room above and below.
- **Body size:** the camera is drawn as a symbol, not at its real size. It casts no shadow.
- **Focus, exposure and light level** are not checked.
