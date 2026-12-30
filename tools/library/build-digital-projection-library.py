#!/usr/bin/env python3
"""Digital Projection models for the library: src/library/data/digital-projection.json, from the typed spec sheets
(digital-projection-sheets.json), the measured shapes (digital-projection-geometry.json) and the numbers below, which are
dimensions printed on the maker's drawings and in its user manuals. Run after build-digital-projection-geometry.mjs."""
import json, os, re
D = os.path.join(os.path.dirname(__file__), '../../src/library/data')
load = lambda f: json.load(open(os.path.join(D, f)))
SHEETS, GEO = load('digital-projection-sheets.json')['models'], load('digital-projection-geometry.json')
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace('+', ' plus')).strip('-')
INCH = 0.0254

UG = 'https://digitalprojection.co.uk/dpdownloads/User%20Guides/'
UM = 'https://www.digitalprojection.com/wp-content/uploads/'
STEP = "the maker's 3D file"; DRAWN = "a drawing: the maker has no 3D file for it"
# Free space the manuals ask for
WALL = {'back': 0.5, 'left': 0.3, 'right': 0.3, 'top': 0.3, 'note': '50 cm between the ventilation outlets (at the back) and any wall, 30 cm on all other sides.'}
SIDES = {'left': 0.3, 'right': 0.5, 'note': '50 cm clear at the air outlet, 30 cm at the inlet, and 1 m from the outlet to the inlet of another projector.', 'unverified': ['Outlet on the right seen from behind: read from the arrows on the drawing.']}
ROUND = {'back': 0.5, 'left': 0.5, 'right': 0.5, 'note': 'More than 50 cm around all exhaust vents.', 'unverified': ['The manual gives one figure for all vents: used at the back and on both sides.']}
# mount: lens axis from the case centre (x, + right seen from behind) and above the case bottom (y), mm; feet: when loose parts hang lower than the feet
BODY = {
    'mv27': dict(mount=(10, 137), src=STEP, clearance=(WALL, UM + '2025/01/M-Vision-30000-WU_27000-WU_24000-WU_21000-WU-UM_01-20241108.pdf')),
    'evl15': dict(mount=(0, 108), src=STEP, clearance=(WALL, UM + '2026/03/E-Vision-13.5K_16K-_24K-WU_12K_15K_22K-4K-UM_06-20260313.pdf')),
    'titan37': dict(mount=(-103.9, 213.9), src=STEP, clearance=(WALL, UG + 'Titan-Laser/Titan%20Laser%20WUXGA%20User%20Manual%20119-712B%20EN.pdf')),
    'titan47': dict(mount=(-103.9, 204.7), feet=31.5, src=STEP, clearance=(WALL, UG + 'Titan-Laser-II/Titan%2047000%20WU_43000%20WU_42000%20WU_41000%204K-UHD_37000%204K-UHD%20UM_01_English.pdf')),
    'luma': dict(mount=(0, 180.4), src=DRAWN, clearance=(WALL, UM + '2026/01/TITAN-Luma-WUXGA_4K-UM-Eng-01-20250930.pdf')),
    'ins8k': dict(mount=(91, 299.5), src=STEP),
    'ev6110': dict(mount=(-80.2, 85.8), src=DRAWN, clearance=(SIDES, UG + 'E-Vision-6110/E-Vision%206110%20Series%20User%20Manual%20123-862A%20EN.pdf')),
    'ev7010': dict(mount=(-80.5, 87), src=DRAWN, clearance=(SIDES, UM + '2026/03/E-Vision-7xxx-6xxx-Series-UM-20260420.pdf')),
    'ev7520': dict(mount=(0, 77.4), src=DRAWN, clearance=(ROUND, UM + '2026/03/E-Vision-7xxx-6xxx-Series-UM-20260420.pdf')),
    'ust5000': dict(mount=(-79, 94.4), src=DRAWN, clearance=(ROUND, UM + '2025/05/E-Vision-5000-UST-User-Manual-124-369A-EN.pdf')),
}
LARGE, THREE, ONE, SHORT = 'Large venue · 1-chip DLP', 'Large venue · 3-chip DLP', 'Installation · 1-chip DLP', 'Ultra short throw · 1-chip DLP'
# name starts with -> body, series, group
MODELS = [
    ('INSIGHT Laser 8K', 'ins8k', 'INSIGHT Laser 8K Series', THREE),
    ('TITAN Luma', 'luma', 'TITAN Luma Series', THREE),
    ('TITAN Laser 4', 'titan47', 'TITAN Laser 47000 Series', THREE),
    ('TITAN Laser 3', 'titan37', 'TITAN Laser 37000 Series', THREE),
    ('M-Vision', 'mv27', 'M-Vision Series', LARGE),
    ('E-Vision Laser', 'evl15', 'E-Vision Laser Series', ONE),
    ('E-Vision 7520', 'ev7520', 'E-Vision 7000 / 6000 Series', ONE), ('E-Vision 7010', 'ev7010', 'E-Vision 7000 / 6000 Series', ONE),
    ('E-Vision 6220', 'ev7520', 'E-Vision 7000 / 6000 Series', ONE), ('E-Vision 6110', 'ev6110', 'E-Vision 7000 / 6000 Series', ONE),
    ('E-Vision 5000', 'ust5000', 'E-Vision UST Series', SHORT),
    ('E-Vision', 'evl15', 'E-Vision i Series', ONE),
]
# Lens front ahead of the case front, mm
TITAN = {'105-607': 141, '105-608': 205, '109-236': 162.5, '105-610': 130.5, '105-611': 95.3, '105-612': 88.7, '105-613': 55, '120-510': 215, '120-511': 281, '120-827': 235, '109-235': 124.8}
LUMA = {'105-607': 157, '105-608': 221, '109-236': 178, '105-610': 146.5, '105-611': 111.3, '105-612': 97.1, '105-613': 71, '120-510': 231, '120-511': 297, '120-827': 251.3, '109-235': 140.8}
OUT = {
    'mv27': {'123-417': 368.65, '120-624': 139.5, '120-625': 122.4, '120-626': 118.2, '120-627': 142.1, '120-628': 139, '123-418': 286,
             '124-441': 138.65, '124-442': 127.36, '124-443': 116.85, '124-444': 155.05, '124-445': 213.07},
    'evl15': {'117-341': 287.5, '112-499': 25, '115-339': 54.4, '112-500': 31.5, '112-501': 5.7, '112-502': 24.9, '112-503': 41.7, '112-504': 82.3,
              '124-318': 237, '124-319': 113.1, '124-320': 83.5, '124-321': 110.1, '124-322': -6.6, '124-323': 138.1, '124-446': 124.9},
    'titan37': TITAN, 'titan47': TITAN, 'luma': LUMA,
    'ins8k': {'115-627': 224.5, '115-630': 193.7, '115-632': 193.7},
}
# Lenses the maker publishes no shape for: the nearest one of the same kind stands in, at the printed protrusion
STAND_IN = {'124-441': '120-624', '124-442': '120-625', '124-443': '120-626', '124-444': '120-627', '124-445': '120-628',
            '124-319': '115-339', '124-320': '112-499', '124-321': '112-500', '124-322': '112-501', '124-323': '112-502', '124-446': '112-504',
            '115-630': '115-627', '115-632': '115-627'}
SAME = {'120-827': '120-512'}  # its older part number, on the drawing
NO_SHAPE = {'124-318'}         # a plain tube of the printed length
START = 'Beam start not published: taken at the lens front, where the maker measures the throw from.'
# Built-in lenses: throw, shift (% of the image: H min, max, V min, max; + = up), protrusion and beam start in mm, smallest and largest image in inches
BUILT_IN = {
    'ev7520': dict(shift=(-2, 2, 45, 65), out=-10, nodal=39, diag=(36.4, 250), unverified=['Protrusion not published: about 10 mm inside the case front, from the drawing.'],
                   notes=['Fixed 115 % offset with a small shift around it.', 'Beam start worked out from the throw table in the manual.']),
    'ev7010': dict(shift=(0, 0, 65, 65), out=-5.9, nodal=0, unverified=[START]),
    'ev6110': dict(shift=(0, 0, 60.5, 60.5), out=-0.6, nodal=0, diag=(70.6, 125.4), notes=['Offset 110.5 % in the manual, 0.6 frame on the sheet.', 'Beam start at the lens front: the throw table is exactly 0.5 × the width.']),
    'ust5000': dict(shift=(0, 0, 70, 70), out=-317, nodal=16.7, throw=0.234, diag=(70, 150),
                    notes=['The side facing the screen is the front. The beam leaves a window in the top, 317 mm behind the front.', 'Printed throw ratio 0.25:1; 0.234:1 from the beam start fits the table in the manual.'],
                    unverified=['Beam start worked out from the distance table and the drawing.']),
}
BUILT_IN['ev6220'] = {**BUILT_IN['ev7520'], 'shift': (-2, 2, 50, 72.2), 'notes': ['Fixed offset (122 % at 16:9) with a small shift around it.', 'Beam start worked out from the throw table in the manual.']}
pc = lambda v: round(v * 100, 1)
m3 = lambda v: round(v / 1000, 4)

def lens(b, l, body, r):
    part, geo = l['part'], GEO['lenses']
    s = l['shift']; info = {'focus': f"{l['focus'][0]}–{l['focus'][1]} m", 'notes': [], 'unverified': [START]}
    out = {'name': part, 'throwMin': l['throw'][0], 'throwMax': l['throw'][1], 'shiftVMin': -pc(s[1]), 'shiftVMax': pc(s[0]), 'shiftHMin': -pc(s[2]), 'shiftHMax': pc(s[3])}
    if part == 'Built-in lens':
        c = BUILT_IN['ev6220' if '6220' in r['model'] else b]; h0, h1, v0, v1 = c['shift']
        if c.get('throw'): out['throwMin'] = out['throwMax'] = c['throw']
        out.update(shiftVMin=v0, shiftVMax=v1, shiftHMin=h0, shiftHMax=h1, builtIn=True, fit={'protrusion': m3(c['out']), 'nodal': m3(c['nodal'])})
        if c.get('diag'): out['imageDiag'] = [round(d * INCH, 3) for d in c['diag']]
        info.update(notes=c.get('notes', []), unverified=c.get('unverified', []))
    else:
        prot = OUT[b][part]; mesh = STAND_IN.get(part) or SAME.get(part, part); g = geo[mesh]
        fit = {'protrusion': m3(prot), 'nodal': 0}; front = [body['mountX'], body['mountY'] - body['height'] / 2, -body['depth'] / 2 - prot / 1000]
        at = lambda e: [round(front[i] + e[i] / 1000, 4) for i in range(3)]
        if g.get('bent'):
            out['name'] = f'{part} · beam left'; fit.update(turnYaw=90, exit=at(g['exit']))
            info['notes'].append('Bent lens: the beam leaves to the left, seen from behind.')
        if part == '117-341':
            fit.update(turnYaw=180, exit=at([0, 69, 186])); out.update(shiftVMin=88, shiftVMax=88)
            info['notes'].append('Mirror lens: the beam leaves backwards over the projector.')
            info['unverified'].insert(0, 'Shift "depends on image size" on the sheet: 88 % up used, as on a comparable mirror lens.')
        if part in STAND_IN: info['unverified'].append(f"Shape not published: drawn like the {STAND_IN[part]}, at the maker's protrusion for this lens.")
        if part in NO_SHAPE: info['unverified'].append("Shape not published: a plain tube at the maker's protrusion for this lens.")
        if part in SAME: info['notes'].append(f'Same lens as {SAME[part]}, its older part number.')
        if b == 'luma': info['unverified'].append('Protrusion from the lens drawings: the table on the TITAN Luma drawing lists its values against the wrong part numbers.')
        if part == '123-417': info['unverified'].append('Protrusion as printed on the drawing; the 3D files put it about 3 cm nearer.')
        if part == '109-235' and b in ('titan37', 'titan47'): info['unverified'].append('Protrusion not printed: measured in the 3D file.')
        if b == 'evl15' and part.startswith('124-') and re.search(r'1[56]000i', r['model']): info['notes'].append('Protrusion from the E-Vision 24000i drawing: the one for this model prints some values against other lenses.')
        out.update(fit=fit, shape={'barrel': [], 'mesh': f'digital-lens-{mesh}'})
    if out['shiftVMin'] == out['shiftVMax'] and out['shiftHMin'] == out['shiftHMax']: out['fixed'] = True
    for k in ('notes', 'unverified'):
        if not info[k]: del info[k]
    return {'id': slug(out['name']), **out, 'info': info}

models = []
for r in SHEETS:
    _, b, series, group = next(m for m in MODELS if r['model'].startswith(m[0]))
    c, g = BODY[b], GEO['bodies'][b]; w, h, d = g['size']
    body = {'width': m3(w), 'height': m3(h), 'depth': m3(d), 'feet': m3(c.get('feet', g['feet'])), 'mountX': m3(c['mount'][0]), 'mountY': m3(c['mount'][1]), 'mesh': f'digital-{b}'}
    lenses = [lens(b, l, body, r) for l in r['lenses']]
    # a new projector gets a plain zoom that covers 2:1, else the first plain lens
    plain = [l for l in lenses if 'turnYaw' not in l['fit']] or lenses
    first = next((l for l in plain if l['throwMin'] < l['throwMax'] and l['throwMin'] <= 2 <= l['throwMax']), plain[0])
    lenses.remove(first); lenses.insert(0, first)
    rx, ry = r['res']; size = ' × '.join(f'{v:g}' for v in r['size'])
    more, part = {}, ''
    if (chip := r.get('native')):
        # the image shape of the full resolution, cut out of the chip: the app counts throw and light for one shape
        nx, ny = min(chip[0], chip[1] * rx // ry), min(chip[1], chip[0] * ry // rx)
        if [nx, ny] != chip: part = f'; the chip has {chip[0]} × {chip[1]} pixels, the {rx} × {ry} image uses {nx} × {ny} of them'
        more = {'outputs': [{'name': 'pixel shifting on' if rx == 7680 else 'Smooth Picture on', 'resX': rx, 'resY': ry}, {'name': 'native resolution', 'resX': nx, 'resY': ny}], 'native': chip}
    clear = {'clearance': {**c['clearance'][0], 'source': c['clearance'][1]}} if c.get('clearance') else {}
    models.append({'id': slug('Digital Projection ' + r['model']), 'brand': 'Digital Projection', 'model': r['model'], 'series': series, 'group': group,
                   'lumens': r['lumens'], 'resX': rx, 'resY': ry, **more, 'lenses': lenses, 'source': r['sheet'], 'chip': r['chip'], 'body': body, **clear,
                   'info': {**({'weightKg': r['weightKg']} if r['weightKg'] else {}), 'size': f'{size} mm (W × H × D)', 'note': f"{r['chip']}″ {group.split(' · ')[1]}" + (f", {r['ansi']:,} ANSI lumens" if r['ansi'] else '') + part,
                            'geometry': f"Body from {c['src']}.", 'unverified': r.get('unverified', [])}})
order = [m[2] for m in MODELS]
models.sort(key=lambda m: (order.index(m['series']), -m['lumens']))
json.dump(models, open(os.path.join(D, 'digital-projection.json'), 'w'), indent=1, ensure_ascii=False)
print(len(models), 'models', sum(len(m['lenses']) for m in models), 'lenses')
