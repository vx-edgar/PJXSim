# Writes src/library/data/sony.json and sharp-nec.json, and their rows of power.json. Every figure is typed over from the makers' manuals (README.md).
# Throw figures come from the makers' distance formulas: distance to the lens front = a x image width - b. a is the throw ratio from
# where the beam starts, b how far that lies behind the lens front (`nodal`); the ratio they print is kept in the notes.
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'); IN = .0254
CAT, HELP = 'https://www.sony.jp/products/catalog/VPL-GTZ380_2206.pdf', 'https://helpguide.sony.net/vpl/gtz380/v1/en/contents/TP1000003584.html'
MAN, GUIDE = 'https://business.sharpusa.com/Portals/0/downloads/Manuals/pv710ul_pv800ul-installation-manual.pdf', 'https://business.sharpusa.com/Portals/0/downloads/Manuals/pv710ul_pv800ul_installguide.pdf'
def lens(id, name, mesh, kind, throw, back, printed, shift, inches, prot, focal, f, kg, src, size=None, cut=None, notes=(), unverified=(), exit=None):
    (v0, v1), h = shift; near, far = throw; zoom = None if near == far else f'{far / near:.1f}×'
    info = {'kind': kind, 'focal': focal, 'fNumber': f, 'zoom': zoom, 'weightKg': kg, 'size': size, 'l1': prot, 'nodal': [round(b, 4) for b in back],
            'notes': [f'The maker prints a throw ratio of {printed}, for the distance to the lens front.', *notes], 'unverified': list(unverified), 'source': src}
    return {'id': id, 'name': name, 'throwMin': near, 'throwMax': far, 'shiftVMin': v0, 'shiftVMax': v1, 'shiftHMin': -h, 'shiftHMax': h,
            **({'shiftCutH': cut[0], 'shiftCutV': cut[1]} if cut else {}), **({'fixed': True} if near == far else {}), 'imageDiag': [round(i * IN, 3) for i in inches],
            'info': {k: v for k, v in info.items() if v not in (None, [])},
            'fit': {'protrusion': prot, 'nodal': round(sum(back) / 2, 4), **({'turnYaw': 180, 'exit': exit} if exit else {})}, 'shape': {'barrel': [], 'mesh': mesh}}

sony = {'id': 'sony-vpl-gtz380', 'brand': 'Sony', 'model': 'VPL-GTZ380', 'series': 'VPL-GTZ380', 'group': 'Large venue', 'lumens': 10000, 'resX': 4096, 'resY': 2160, 'lenses': [
    lens('vpll-z8014', 'VPLL-Z8014', 'sony-lens-z8014', 'middle throw zoom', (1.43, 2.75), (.082, .0737), '1.40–2.73', ((-80, 80), 31), (60, 600), .173, None, '2.9–3.2', 3.8, HELP, '141 × 170 × 297 mm', (31, 80)),
    lens('vpll-z8008', 'VPLL-Z8008', 'sony-lens-z8008', 'short throw zoom', (.83, 1.04), (.0706, .0658), '0.80–1.02', ((-50, 50), 18), (60, 1200), .184, None, '2.9', 4.1, HELP, '141 × 170 × 306 mm', (18, 50))],
    'source': CAT, 'chip': .74, 'body': {'width': .56, 'height': .228, 'depth': .76, 'feet': .032, 'mountX': 0, 'mountY': .12, 'mesh': 'sony-gtz380'},
    'info': {'weightKg': 51, 'size': '560 × 228 × 760 mm (without feet, lens and lens cover)', 'note': 'SXRD laser, 4096×2160, 1,800 W at 200–240 V, 39 dB. At 100–120 V the light falls to about a third.',
             'geometry': "3D shape modelled by us from the drawing in Sony's catalogue, without logos", 'unverified': ['Size of the single connectors and depth of the vents: our estimate.']}}

SIDE = ((-10, 50), 30); SMALL = ((-10, 50), 20)
CORNER = 'With the image fully up or down, the sideways shift goes down to ±10 %.'
n = lambda name, kind, a, b, printed, shift, inches, prot, focal, f, kg, **k: lens(name.lower(), name, 'sharp-lens-' + name[:4].lower(), kind, a, [x * IN for x in b], printed, shift, inches, prot, focal, f, kg, MAN,
    cut=None if shift[1] == 0 else (shift[1] - 10, 30), notes=[*k.pop('notes', []), *([CORNER] if shift[1] else [])], **k)
nec = {'id': 'sharp-nec-np-pv800ul', 'brand': 'Sharp NEC', 'model': 'NP-PV800UL', 'series': 'PV Series', 'group': 'Installation', 'lumens': 8000, 'resX': 1920, 'resY': 1200, 'lenses': [
    n('NP13ZL', 'middle throw zoom', (1.49, 2.97), (1.974, 1.974), '1.46–2.95', SIDE, (30, 500), .0356, '24.4–48.6 mm', '1.7–2.37', .84, notes=['From a 150-inch image up, the sideways shift is ±15 %.']),
    n('NP11FL', 'short throw, fixed', (.81, .81), (1.354, 1.354), '0.81', ((0, 0), 0), (40, 150), .0279, '13.2 mm', '2.3', 1.2, notes=['Use it in the home position: no lens shift.'],
      unverified=['Its shape and how far it stands out: taken from the NP12ZL.']),
    n('NP12ZL', 'short throw zoom', (1.19, 1.54), (1.794, 1.794), '1.16–1.52', SIDE, (30, 500), .0279, '19.4–25.3 mm', '2.2–2.69', 1.2),
    n('NP14ZL', 'long throw zoom', (2.96, 4.74), (4.844, 4.844), '2.90–4.64', SIDE, (60, 500), .0178, '48.5–77.6 mm', '2.2–2.64', 1.0),
    n('NP15ZL', 'long throw zoom', (4.68, 7.12), (7.63, 7.63), '4.59–7.02', SIDE, (60, 500), .0178, '76.6–116.5 mm', '2.2–2.7', 1.0),
    n('NP40ZL', 'short throw zoom', (.81, 1.13), (1.535, 1.632), '0.79–1.11', SMALL, (50, 500), .0584, '13.3–18.6 mm', '2.0–2.5', 1.6),
    n('NP41ZL', 'middle throw zoom', (1.32, 3.03), (1.763, 1.539), '1.30–3.02', SMALL, (50, 500), .0635, '21.8–49.8 mm', '1.7–2.0', 1.7),
    n('NP43ZL', 'long throw zoom', (2.99, 5.93), (0, 0), '2.99–5.93', SMALL, (50, 500), .0762, '49.7–99.8 mm', '2.2–2.6', 1.7, unverified=['Where the beam starts: taken at the lens front.']),
    n('NP50ZL', 'ultra-short throw zoom', (.63, .78), (1.932, 2.024), '0.60–0.75', SMALL, (50, 500), .0914, '10.2–12.8 mm', '1.9–2.1', 2.5, unverified=['Shape of its support kit: from the guide\'s small drawing.', 'Weight: 2.5 kg in the data sheet, 1.6 kg in the guide.']),
    n('NP44ML-01LK', 'ultra-short throw, mirror', (.34, .34), (1.333, 1.333), '0.32', ((85, 85), 0), (80, 400), .2733, '6.27 mm', '2.0', 3.1, exit=[0, .085, -.3325],
      notes=['Mirror lens: the beam leaves backwards over the projector. No lens shift: the bottom of the image is 35 % of its height above the mirror.'],
      unverified=['Height of the mirror: 167 mm above the case bottom in the drawing, 131 mm in the table.', "Shape of its support kit: from the guide's small drawing."])],
    'source': MAN, 'chip': .76, 'body': {'width': .499, 'height': .164, 'depth': .407, 'feet': .004, 'mountX': 0, 'mountY': .086, 'mesh': 'sharp-pv800'},
    'info': {'weightKg': 11.2, 'size': '499 × 164 × 407 mm (without feet and lens)', 'note': '3LCD laser, WUXGA, 490 W, 42 dB', 'geometry': "3D shape modelled by us from the drawings in the maker's installation manual and guide, without logos",
             'geometrySource': GUIDE, 'unverified': ['Depth of the vents and of the lens opening: our estimate.']}}
POWER = {sony['id']: {'w': 1800, 'db': 39, 'volts': '200–240 V'}, nec['id']: {'w': 490, 'db': 42, 'volts': '100–240 V'}}
for f, m in (('sony', sony), ('sharp-nec', nec)): json.dump([m], open(f'{ROOT}/src/library/data/{f}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
p = f'{ROOT}/src/library/data/power.json'; rows = {**json.load(open(p)), **POWER}
open(p, 'w').write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in rows.items()) + '\n}\n')
