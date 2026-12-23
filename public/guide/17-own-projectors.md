# Your own projector models

## Add your own projector

**What it is for:** a projector or lens that isn't in the library yet.

**How to use it**

1. Open **Library › My projectors** and press **New**.
2. Type the brand, model, lumens and pixels.
3. Fill in the lens: its throw range and shift range. **Add lens** adds more.
4. Press **Save projector**. Click it in the list to add it to the stage.

![The projector editor](img/17-editor.jpg)

![My projectors](img/17-mine.jpg)

**Edit** and **Delete** under a model change or remove it. Your models are kept in this browser.

## Read a spec sheet PDF

**What it is for:** filling the editor from a Panasonic PDF instead of typing. It works on this computer, with no internet.

**How to use it**

1. Type the model name first, for example PT-RZ44K, so the right rows are picked.
2. Press **Read a PDF…** and choose a projector spec sheet, a lens spec sheet or a lens manual.
3. Read the line under the button, which says what was taken, and check it against the drawing.

A projector sheet gives the case size and feet. A lens sheet or manual adds the lens: throw ratio, beam start, shift range, barrel and how far it sticks out.

## Give your projector a real shape

**What it is for:** the true footprint, height and shadow of your model.

**How to use it**

1. In the editor press **Add body shape**.
2. Type the width, height and depth in millimetres, without feet or lens, then the feet and where the lens axis leaves the case. Use the printed numbers on the drawing, not a ruler.
3. Check the preview: the orange dot is where the beam starts.

![The body shape fields and the preview](img/17-body.jpg)

- **Corners**: the cut of each corner in the front, side and top views. Tick **Rounded corners** for curves.
- **Shape and fit on this body**, under each lens: the barrel steps, the rear block, the **Protrusion** (Panasonic's L1) and the **Nodal point**. From a throw formula L = a × size + b, the nodal point is −b.
- **Head**: a periscope turns the beam 90°, a mirror lens throws it back over the body.
- **Built into the body**: for small projectors that only come with their own lens.

## Import and share lists

**What it is for:** many models at once, or the same list on another computer.

**How to use it**

- **Import CSV** reads a spec list. The first row names the columns: Manufacturer, Model, Brightness, Resolution, Lens, Throw ratio min / max and shift min / max all work. Lines it can't read are skipped and listed.
- **Export list** saves your models as a file, and **Import list** loads that file on another computer.
