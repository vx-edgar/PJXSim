# Sony VPL-GTZ380 and Sharp NEC NP-PV800UL

Our own 3D shapes, modelled from the makers' public drawings, without logos.

1. `python3 build_library.py` writes `src/library/data/sony.json`, `sharp-nec.json` and their rows of `power.json`. All figures are in the script.
2. `build_meshes.py` writes `public/library/sony-meshes.json` and `sharp-nec-meshes.json` (needs `manifold3d numpy opencv-python-headless pypdfium2`). Take the line work of the NEC drawing page first, then run it from the same folder:

       python3 ../epson/vec.py <installation-manual.pdf> 162 v/ncab.pkl

| what | from |
|---|---|
| GTZ380 case, lens table | Sony's catalogue of June 2022, pages 3 and 4 |
| GTZ380 throw (17:9) and lens shift, facts | Sony's help guide, TP1000003584 and TP1000003577 |
| PV800UL case, throw, lens shift | installation manual, printed pages 117 to 131 |
| PV800UL throw formulas, lenses, support kits | installation guide, pages 1 to 11 |

Drawing frame: mm, x as seen from the front, y above the floor (Sony: above the case bottom), z from the case front backwards.

Not verified: the NP11FL's shape and protrusion (taken from the NP12ZL), the support kits of NP44ML and NP50ZL, the height of the NP44ML's mirror (drawing and table differ), the parts of the lenses inside the case, Sony's connector sizes. The corner cuts of the NEC lens shift are not the same at the top and the bottom; the app has one cut for all four, so the notes give the real limit.
