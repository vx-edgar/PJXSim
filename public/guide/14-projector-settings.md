# Projector and lens settings

Select a projector and everything about it is in the inspector, in sections. Click a title to open its section; the lens is open first.

![A projector in the inspector](img/14-inspector.jpg)

## Model and lens

**What it is for:** choosing the hardware. The model sets the lumens and resolution, the lens sets the zoom and shift range.

**How to use it**

1. Type in **Model** and pick one from the list.
2. Click **Lens** and pick one. The list runs from the shortest throw to the longest.

![The lens list, with the zoom range of each lens on one scale](img/14-lens-list.jpg)

- Each bar is the zoom range of a lens, on one throw ratio scale (distance ÷ image width). A dot is a lens without zoom.
- The dashed line is the throw ratio you have now. A lens whose bar it crosses can keep your image.

If a new lens can't keep the old zoom or shift, the value moves to its nearest limit and a note tells you. **Custom lens** removes all limits so you can plan what a lens *would need*; the inspector then lists library lenses that can do it.

## Resolution and aspect ratio

**What it is for:** planning with what the projector really sends out: 4K or its native resolution, and a 16:10, 16:9 or 4:3 image.

**How to use it:** in the **Projector** section, pick a **Resolution** and an **Aspect ratio**.

![Resolution and aspect ratio of a projector](img/14-output.jpg)

- **Resolution** lists what the maker's sheet gives. Panasonic projectors with Quad Pixel Drive have two: 4K with it on, and their native resolution, WUXGA or Full HD. The image keeps its size, only the pixels change. A projector with one resolution just shows it.
- **Aspect ratio** starts with the shape of the projector's own chip. Another shape uses only part of the chip: the image gets lower or narrower at the same zoom, and that part's share of the light reaches it (an estimate).
- The throw range and shift range follow the shape, as in the makers' sheets, so the **Throw ratio** changes while the lens itself stays where it is.
- Pixel size, brightness, test patterns, reports and CSV use what you picked. **Lumens** stays the projector's rated figure.

## Zoom and lens shift

**What it is for:** the size of the image, and sliding it into place without turning the projector, so it stays a clean rectangle.

**How to use it**

1. Drag **Throw ratio** (1). It is distance ÷ image width, so a lower number gives a bigger image from the same place.
2. Drag the dot on the **shift pad** (2), or the shift sliders (3).
3. Or type exact values in the fields (4).

![The Lens section](img/14-lens.jpg)

![The same projector, lower and level, with the image shifted up](img/14-shift.jpg)

- The pad draws the real shift range of this lens on this projector. Some lenses shift only one way, and some lose vertical shift when shifted sideways, so the pad has cut corners.
- At the limit, the dot and the image outline turn **orange**.
- The round arrow beside each shift slider puts it back to 0. Right-clicking the pad, a slider or a field does the same.

## The lens ring

**What it is for:** setting the lens and the aim while you look at the image, without going to the inspector.

**How to use it**

1. Select one projector. The ring comes up at the foot of the 3D view.
2. Click what you want to change: **Zoom**, **Shift H**, **Shift V**, **Pan** or **Tilt**.
3. Scroll over the ring: up is more. Hold **Ctrl** (or ⌘) for steps ten times finer, **Shift** for steps ten times coarser. Dragging the ring sideways works too, with the same keys.

![The lens ring](img/14-ring.jpg)

- **Back to the default:** right-click a value or the ring; on an iPad tap it twice. Shift, Pan and Tilt go to 0, Zoom to 1.5:1 or the nearest the lens can do. A locked projector stays as it is.
- The ring ends where the lens ends. One turn of the wheel, or one drag, is one step for **Undo**.
- Pan and Tilt are off while the aim is locked. 
- **The lock** at the right locks the projector: the ring fades and nothing moves it. Press it again to unlock. If its group or layer holds the lock, that one is unlocked, and a message says so.
- It steps aside while you measure, work on the report or split the view.
- On an iPad, slide it with your thumb. It is there in Classic and in Modern. See [Modern on an iPad](28-settings.md#modern-on-an-ipad).

## Aim

**What it is for:** pointing the projector.

**How to use it**

- Hold **Alt (⌥)** and click a surface: the selected projector aims there. Or right-click the spot and press **Aim point…**.
- Type **Pan** (left / right), **Tilt** (up / down) and **Roll** (around the lens) in degrees.
- **Image centre**, at the end of the same section, says where the middle of the picture lands.
- Tick **Lock aim** to keep the projector pointing at that spot while you move it. Untick it to let go. With several projectors selected, one tick locks them all.
- The crosshair with a padlock on the projector's row in the Scene list does the same. It is coloured while the aim is locked.
- In an array or symmetry the aim lock belongs to the array: each copy has its own aim point, and the points move and turn with the array.

![Aim and image centre in one section](img/14-aim.jpg)

## Distance and labels

**What it is for:** reading the throw, the image size and the figures at the centre without opening anything.

**How to use it:** select the projector and look at the view. The thin **+** marks the image centre.

![A selected projector and its labels](img/14-labels.jpg)

- **Throw distance** runs from the front of the lens to the surface along the beam, and ends in vertical line with the +. Vertical lens shift moves the + but not this distance.
- Type a new throw distance in the inspector and the projector slides along its beam, keeping the + where it is.
- **Diagonal** is the image size corner to corner, always in inches, at the top right corner of the image, beside a slanted arrow, and under **Lens** in the inspector. Type a size there and the lens zooms to it; the projector stays where it is. When the lens cannot zoom that far, it stops at its limit and a note says so: change the throw distance for the rest. The value on the beam is amber when the lens is at the end of its zoom, or the image at the smallest or largest size the [maker gives](#image-size-limit).
- To hide the values on the beam, right-click a projector and press the small ***i***. Press it again to bring them back. It goes for every projector, and PJxSim remembers it.
- Under the + you see this projector's own lux there (an estimate) and its pixel size.
- The projector turns around its **lens nodal point**, a little behind the lens front, where the beam starts.

## Focus distance

**What it is for:** choosing which part of a deep surface is sharpest, such as the middle between the nearest and the farthest wall.

**How to use it:** select the projector and open **Lens › Focus**. It is focused on the image centre, the **+**, and follows it. Untick **Focus on the image centre**, or type a **Focus distance**, to keep a distance of your own.

![Focus distance and its sharp range](img/14-focus.jpg)

- The distance runs from the front of the lens, along the lens.
- The line below shows from where to where the picture stays 70 % sharp or better (an estimate).
- See the result in colour in [Sharpness](18-analysis.md#sharpness). The Technical report lists the best focus for each projector.

## Image size limit

**What it is for:** knowing when a picture is bigger than the projector can show well, which matters most with the small portable and short-throw projectors.

**How to use it:** select the projector and look at **Diagonal** and **Maker's diagonal** under **Lens** in the inspector.

![A portable projector throwing a picture bigger than its maker allows](img/14-size-limit.jpg)

- **Diagonal** is the image size across its corners, in inches. **Maker's diagonal**, below it, is the range for this lens, for example 30–300 in.
- When the image is bigger than the maker's largest, the range turns orange and a note says so: the picture may not focus sharply and looks dim. Move the projector closer or zoom in.
- An image smaller than the maker's smallest gets a note too, because the lens may not focus that close.
- The report marks the same projectors in its image size column.
- The ranges come from each spec sheet's **Screen size** line, per lens where the sheet gives one. A custom lens has no range and no warning.

## Light

**What it is for:** planning with a dimmer setting or an older unit, and telling projectors apart.

**How to use it:** type the **Lumens** (the rated output to start with) and pick its **Colour**: it marks the projector in lists, patterns and reports, and its + in the view. **Body colour** is the case itself, dark grey on a new projector. Coverage has its own colours, see [Change the look](18-analysis.md#change-the-look).

Brightness is lumens × the project's **Optical efficiency**, spread over the image. Set the efficiency in the inspector with nothing selected. See [About the estimates](18-analysis.md#about-the-estimates).

## Several projectors at once

**What it is for:** changing the lens, height or test pattern of a whole rig in one go.

**How to use it**

1. Pick **Projectors** in the [selection dropdown](05-selecting.md#select-every-item-of-a-type), or Shift or Ctrl/⌘ click some in the Scene list.
2. Change a setting. All of them follow, as one undo step.

![Two projectors selected: the inspector shows what they share](img/14-several.jpg)

- A field that says **Mixed** has a different value on some of them. Type a value to give all of them the same one, or leave it and nothing changes.
- A tick box with a dash is on for some of them only.
- Each projector keeps to its own lens range; a note says when some could not reach the value.
- **Position** sets one axis at a time, for example Z to put them all at the same height.
