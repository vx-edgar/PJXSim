# Epson projectors and lenses

Our own 3D shapes, modelled from the drawings in Epson's public specification sheets, without logos.

1. `python3 build_library.py` writes `src/library/data/epson.json` and the Epson rows of `power.json`. All figures are in the script, typed over from the sheets in `SHEET`.
2. `build_meshes.py` writes `public/library/epson-meshes.json` (needs `manifold3d numpy opencv-python-headless pypdfium2`). Download the sheets in a work folder and take the line work of their drawing pages into `v/` there, then run the script from that folder:

       python3 vec.py <sheet.pdf> <page> v/<name>.pkl

   | name | sheet | page |
   |---|---|---|
   | pu22_m15, pu22_x02 | EB-PU2220 | 24, 25 |
   | pu20, pu10, pu20x, pu10x | EB-PU2010 | 115, 116, 117, 118 |
   | l107, l107x | EB-L1075U | 9 |
   | l15, l15x | EB-L1505U | 8, 9 |
   | l17, l17x | EB-L1755U | 8, 9 |
   | l30, l30x | EB-L30000U | 6, 9 |
   | l20, l20b | EB-L12000Q | 8, 9 |
   | xq15 | EB-XQ2030B (from Edgar; Epson's download centre) | 15 |
   | ql3 | EH-QL3000 | 13 |
   | l890 | EB-L890E | 7 |

`solid.py` turns outlines into solids, `view.py` / `views.py` put the views of a drawing in one frame, `b_*.py` and `bodies.py` are the cases, `b_x02.py` and `lenses.py` the lenses. Drawing frame: mm, x as seen from the front, y above the feet, z from the case front backwards.
