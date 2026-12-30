# Barco projectors and lenses for the library, typed from Barco's public pages and joined with the shapes measured by
# build-barco-geometry.mjs. Writes src/library/data/barco.json. Run: python3 tools/library/build-barco-library.py
#
# Sources: the product pages (https://www.barco.com/en/product/<slug>) and Barco's lens calculator (lens shift, throw,
# how far a lens stands out of the case, image circle, weight). The calculator counts lens shift in half images
# (its own maths: size / 2 x shift / 100); the app in whole images, so every shift is halved here.
import json, math, re

GEO = json.load(open('src/library/data/barco-geometry.json'))['bodies']
CALC, PAGE, DOC = 'https://lenscalculator.barco.com/', 'https://www.barco.com/en/product/', 'https://www.barco.com/en/support/docs/TDE'

# chips: width x height (mm) for the image circle, diagonal as published (inch)
CHIP = {'0.67': (14.5, 9.06), '0.8': (17.23, 10.77), '0.96': (20.68, 12.92), '0.98': (22.0, 11.7)}

# lens: id, order number, throw, shift H (+-), shift V (down, up) in half images, weight (kg), mm out of the case (calculator),
# image circle (mm), beam constant (m, calculator), focal, f-number, zoom, image size range (inch), page, shape
def L(id, no, name, thr, h, v, kg, out=None, circle=None, const=None, focal=None, f=None, zoom=None, inch=None, page=None, shape=None):
    return dict(id=id, no=no, name=name, thr=thr, h=h, v=v, kg=kg, out=out, circle=circle, const=const, focal=focal, f=f, zoom=zoom, inch=inch, page=page, shape=shape)

G = [
    L('g-152', 'R9832756', 'G 1.52-2.92', (1.52, 2.92), 30, (-100, 100), .79, circle=23.5, focal='22.56–42.87 mm', f='2.30–3.39', zoom='1.9x', inch=(50, 300), page='g-lens-152-292'),
    L('g-065', 'R9802300', 'G 0.65-0.75', (.65, .75), 40, (-120, 120), 1.2, circle=25.2, focal='9.96–11.19 mm', f='2.0–2.1', zoom='1.15x', inch=(50, 350), page='g-lens-065-0751-short-throw'),
    L('g-075', 'R9801840', 'G 0.75-0.95', (.75, .95), 30, (-100, 100), .69, circle=23.5, focal='11.11–14.06 mm', f='2.30–2.53', zoom='1.26x', inch=(50, 300), page='g-lens-075-0951-short-throw-with-lens-ring'),
    L('g-095', 'R9832755', 'G 0.95-1.22', (.95, 1.22), 30, (-100, 100), .6, circle=23.5, focal='14.03–17.96 mm', f='2.30–2.57', zoom='1.25x', inch=(50, 300), page='g-lens-095-122'),
    L('g-122', 'R9801784', 'G 1.22-1.53', (1.22, 1.53), 30, (-100, 100), .92, circle=23.5, focal='18.2–22.6 mm', f='2.00–2.30', zoom='1.25x', inch=(50, 300), page='copy-of-g-lens-122-153', shape='g-122'),
    L('g-290', 'R9832778', 'G 2.90-5.50', (2.9, 5.5), 30, (-100, 100), .97, circle=23.5, focal='42.60–80.90 mm', f='2.30–2.74', zoom='1.9x', inch=(50, 300), page='g-lens-290---5501-ultra-long-zoom'),
]
GC_LONG = [L('gc-720', 'R9802187', 'GC 7.2-10.8', (7.2, 10.8), 50, (-120, 120), 4, 143.32, 35.5, focal='150.9–226.4 mm', f='2.3–3.1', zoom='1.5x', inch=(50, 500), page='gc-lens-720-1080')]
GC_065 = L('gc-065', 'R9802188', 'GC 0.65-0.75', (.65, .75), 48, (-102, 102), 2.2, 82.94, 33.7, focal='13.81–15.95 mm', f='2.2–2.6', zoom='1.15x', inch=(50, 500), page='gc-lens-065-075')
GC_084 = L('gc-084', 'R9802181', 'GC 0.84-1.02', (.84, 1.02), 26, (-74, 74), 3.2, 53.12, 30.9, focal='18.13–21.75 mm', f='2–2.3', zoom='1.2x', inch=(50, 500), page='gc-lens-084-102')
def gc(plus):  # the W25 takes the "+" version of four of them, same figures
    s = '+' if plus else ''
    n = (lambda no: no + '1') if plus else (lambda no: no)
    i = 'gcp-' if plus else 'gc-'
    return [
        L(i + '200', n('R9802185'), f'GC{s} 2.0-4.0', (2, 4), 50, (-120, 120), 3, 76.23, 35.5, focal='42.4–84.5 mm', f='2.2–2.8', zoom='2x', inch=(50, 500), page='gcplus-lens-200---400'),
        GC_065,
        *([L('gcpp-075', 'R9803365', 'GC++ 0.75-1.08', (.75, 1.08), 44, (-100, 100), 3, 56.79, 35.5, focal='15.9–22.8 mm', f='2.22–2.51', zoom='1.44x', inch=(50, 500), page='gc-plus-plus-lens-075-108-1')] if plus else []),
        GC_084,
        L('gcpp-108', 'R9803362', 'GC++ 1.08-1.5', (1.08, 1.5), 24, (-60, 60), 2.4, 56.79, 35.5, focal='23.0–31.7 mm', f='2.0–2.31', zoom='1.39x', inch=(50, 500), page='gc-plus-plus-lens-108-15-1') if plus else
        L('gc-102', 'R9802182', 'GC 1.02-1.36', (1.02, 1.36), 30, (-82, 82), 2, 6.42, 31.7, focal='21.5–28.7 mm', f='2–2.3', zoom='1.33x', inch=(50, 500), page='gc-lens-102-136'),
        L(i + '120', n('R9802183'), f'GC{s} 1.2-1.5', (1.2, 1.5), 50, (-120, 120), 3, 56.79, 35.5, focal='25.5–31.8 mm', f='2.2–2.6', zoom='1.25x', inch=(50, 500), page='gc-lens-120-150'),
        L(i + '150', n('R9802184'), f'GC{s} 1.5-2.0', (1.5, 2), 50, (-120, 120), 3.5, 42.02, 35.5, focal='31.8–42.1 mm', f='2–2.2', zoom='1.33x', inch=(50, 500), page='gc-lens-150-200', shape='gc-150'),
        L(i + '400', n('R9802186'), f'GC{s} 4.0-7.2', (4, 7.2), 50, (-120, 120), 3, 106.9, 35.5, focal='84.1–149.8 mm', f='2.2–2.6', zoom='1.8x', inch=(50, 500), page='gc-lens-400-720'),
        *GC_LONG,
    ]
ILD = [
    L('ild-140', 'R9803061', 'ILD 1.4-2.1', (1.4, 2.1), 30, (-110, 110), 2.0, focal='24.95–37.43 mm', f='2–2.25', zoom='1.5x', inch=(50, 400), page='ild-lens-14-21-1', shape='ild-140'),
    L('ild-037', 'R9803077', 'ILD 0.37 UST 90°', (.37, .37), 30, (-110, 110), 6.2, focal='6.66 mm', f='2', inch=(50, 400), page='ild-lens-037-1', shape='ild-037'),
    L('ild-050', 'R9803076', 'ILD 0.5', (.5, .5), 30, (-110, 110), 5.1, focal='9.19 mm', f='2', inch=(50, 400), page='ild-lens-05-1', shape='ild-050'),
    L('ild-065', 'R9803072', 'ILD 0.65-0.8', (.65, .8), 30, (-110, 110), 3.75, focal='11.40–14.03 mm', f='2.0–2.16', zoom='1.23x', inch=(50, 400), page='ild-lens-065-08-1', shape='ild-065'),
    L('ild-080', 'R98030711', 'ILD 0.8-1.0', (.8, 1), 30, (-80, 110), 3.8, focal='14.34–17.91 mm', f='2–2.14', zoom='1.25x', inch=(50, 400), page='ild-lens-08-10-1', shape='ild-080'),
    L('ild-100', 'R9803070', 'ILD 1.0-1.4', (1, 1.4), 30, (-110, 110), 2.53, focal='17.28–24.19 mm', f='2.0–2.15', zoom='1.41x', inch=(50, 400), page='ild-lens-10-14-1', shape='ild-100'),
    L('ild-210', 'R9803075', 'ILD 2.1-4.0', (2.1, 4), 30, (-110, 110), 3.7, focal='37.51–71.60 mm', f='2–2.25', zoom='1.9x', inch=(50, 400), page='ild-lens-21-40-1', shape='ild-210'),
    L('ild-400', 'R9803073', 'ILD 4.0-7.4', (4, 7.4), 30, (-110, 110), 3.47, focal='70.05–131.15 mm', f='2', zoom='1.86x', inch=(45, 500), page='ild-lens-40-74-1', shape='ild-400'),
]
# TLD+: the throw depends on the chip (WUXGA 0.96", native 4K 0.98")
def tld(n4k, rgb=False):
    t = lambda wu, n: n if n4k else wu
    rows = [
        L('tld-200', 'R9862020', 'TLD+ 2.0-2.8', t((1.89, 2.55), (1.77, 2.39)), 30, (-100, 130), 5.1, 160, 34.6, .11),
        L('tld-065', 'R9862001', 'TLD+ 0.65-0.85', t((.67, .88), (.63, .83)), 20, (-100, 130), 9.8, 345, 33.4, -.14),
        L('tld-080', 'R9801414', 'TLD+ 0.8-1.16', t((.86, 1.25), (.81, 1.17)), 30, (-100, 100), 11, 298, 31.4, .2, shape='tld-080'),
        L('tld-125', 'R9862005', 'TLD+ 1.25-1.6', t((1.17, 1.5), (1.1, 1.41)), 30, (-100, 130), 5.75, 228, 31.4, .18),
        L('tld-150', 'R9862010', 'TLD+ 1.5-2.0', t((1.39, 1.89), (1.3, 1.77)), 30, (-100, 130), 6, 196, 34.6, .14),
        L('tld-280', 'R9862030', 'TLD+ 2.8-4.5', t((2.56, 4.13), (2.4, 3.87)), 30, (-100, 130), 5.15, 146, 34.6, .38),
        L('tld-450', 'R9862040', 'TLD+ 4.5-7.5', t((4.12, 6.97), (3.86, 6.53)), 30, (-100, 130), 4.5, 130, 34.6, .42),
        L('tld-750', 'R9829997', 'TLD+ 7.5-11.2', t((6.92, 10.21), (6.49, 9.57)), 30, (-100, 130), 5.5, 191, 34.6, .58),
    ]
    return [r for r in rows if not (rgb and r['id'] == 'tld-750')]

I_SIZE = '504 × 522 × 198 mm (W × L × H, without feet) in the 3D file; the sheet prints 522 × 494 × 198 mm'
# family: body, group, chip, lens list, what is not in yet, plain stand-in barrel for lenses with no shape
FAM = {
    'g62': dict(series='G62', group='Installation · 1-chip DLP', chip='0.67', like='g-122', missing='G 0.36 UST and G 0.37-0.4 UST 90°'),
    'g100': dict(series='G100', group='Large venue · 1-chip DLP', chip='0.96', like='gc-150', missing='FLDX 0.38 UST 90°'),
    'i600': dict(series='I600', group='Installation · 1-chip DLP', chip='0.8', size=I_SIZE),
    'i65': dict(series='I65', group='Installation · 1-chip DLP', chip='0.8', size=I_SIZE, body='i600', missing='ILD 0.35 UST',
                note="Case drawn from the I600's 3D file: Barco gives both the same size; the I65's own drawing is not in yet."),
    'qdx': dict(series='QDX', group='Large venue · 3-chip DLP', chip='0.96', missing='TLD+ 0.37 UST 90°'),
    'qdxn': dict(series='QDX', group='Large venue · 3-chip DLP', chip='0.98', body='qdx', missing='TLD+ 0.37 UST 90°'),
}
UHD, WU, DC = (3840, 2400), (1920, 1200), (4096, 2176)
# model, slug, family, ISO lumens, centre / ANSI lumens, image, chip pixels, kg without lens, contrast, noise dB(A), power W (max or typical)
M = [
    ('G62-W9', 'g62-w9', 'g62', 9500, '8,900 centre / 8,000 ANSI', WU, WU, 17.4, '1,200:1', '36–40', '750 max', G),
    ('G62-W11', 'g62-w11', 'g62', 11000, '10,600 centre / 10,000 ANSI', WU, WU, 22.7, '1,200:1', '35–39', '970 max', G),
    ('G62-W14', 'g62-w14', 'g62', 13600, '12,800 centre / 11,500 ANSI', WU, WU, 22.7, '1,200:1', '35–39', '970 max', G),
    ('G100-W16', 'g100-w16', 'g100', 17200, '16,200 centre / 14,500 ANSI', WU, WU, 50, '1,100:1', '36–40', '985 max', gc(False)),
    ('G100-W19', 'g100-w19', 'g100', 19000, '17,800 centre / 16,000 ANSI', WU, WU, 50, '1,100:1', '36–40', '1,150 max', gc(False)),
    ('G100-W22', 'g100-w22', 'g100', 22000, '20,600 centre / 18,500 ANSI; 23,750 ISO in Super Bright mode', WU, WU, 54, '1,100:1', '38–42', '1,380 max', gc(False)),
    ('G100-W25', 'g100-w25', 'g100', 25000, '23,500 centre / 21,100 ANSI', WU, WU, 55.2, '1,100:1', '38–46', '1,500 max', gc(True)),
    ('I600-4K8', 'i600-4k8', 'i600', 8000, None, UHD, WU, 21.5, '1,600:1', '40', '640 typical', ILD),
    ('I600-4K10', 'i600-4k10', 'i600', 10000, None, UHD, WU, 23.6, '1,600:1', '40', '860 typical', ILD),
    ('I600-4K15', 'i600-4k15', 'i600', 14000, None, UHD, WU, 23.7, '1,600:1', '40', '1,200 typical', ILD),
    ('I65-W10', 'i65-w10', 'i65', 10000, None, WU, WU, 20, '1,600:1', '39', '600', ILD),
    ('I65-W13', 'i65-w13', 'i65', 12500, None, WU, WU, 22.3, '1,600:1', '39', '785', ILD),
    ('I65-W16', 'i65-w16', 'i65', 15000, None, WU, WU, 22.64, '1,600:1', '40', '800', ILD),
    ('I65-4K10', 'i65-4k10', 'i65', 10000, None, UHD, WU, 20, '1,600:1', '39', '600', ILD),
    ('I65-4K13', 'i65-4k13', 'i65', 12500, None, UHD, WU, 22.3, '1,600:1', '39', '785', ILD),
    ('I65-4K16', 'i65-4k16', 'i65', 15000, None, UHD, WU, 22.64, '1,600:1', '40', '800', ILD),
    ('QDX-W35', 'qdx-w35', 'qdx', 35000, '33,000 centre / 31,000 ANSI', WU, WU, 77.5, '2,200:1', None, None, tld(False)),
    ('QDX-W45', 'qdx-w45', 'qdx', 45000, '43,000 centre / 41,000 ANSI', WU, WU, 77.5, '2,200:1', None, None, tld(False)),
    ('QDX-4K35', 'qdx-4k35', 'qdx', 35000, '33,000 centre / 31,000 ANSI', UHD, WU, 77.5, '2,200:1', None, None, tld(False)),
    ('QDX-4K45', 'qdx-4k45', 'qdx', 45000, '43,000 centre / 41,000 ANSI', UHD, WU, 77.5, '2,200:1', '52', '3,500 max at 230 V, 2,300 at 120 V', tld(False)),
    ('QDX-N4K25', 'qdx-n4k25', 'qdxn', 25000, '24,000 centre / 23,000 ANSI', DC, DC, 79, '2,200:1', None, None, tld(True)),
    ('QDX-N4K35', 'qdx-n4k35', 'qdxn', 35000, '33,000 centre / 31,000 ANSI', DC, DC, 79, '2,200:1', None, None, tld(True)),
    ('QDX-N4K45', 'qdx-n4k45', 'qdxn', 40000, '38,500 centre / 36,000 ANSI', DC, DC, 79, '2,200:1', None, None, tld(True)),
    ('QDX-N4K25 RGB', 'qdx-n4k25-rgb', 'qdxn', 25000, '24,000 centre / 23,000 ANSI', DC, DC, 76, '2,200:1', None, None, tld(True, True)),
    ('QDX-N4K35 RGB', 'qdx-n4k35-rgb', 'qdxn', 34000, '32,000 centre / 30,000 ANSI', DC, DC, 76, '2,200:1', None, None, tld(True, True)),
    ('QDX-N4K45 RGB', 'qdx-n4k45-rgb', 'qdxn', 38000, '36,500 centre / 34,000 ANSI', DC, DC, 76, '2,200:1', None, None, tld(True, True)),
]
# QDX: the 3D file holds the TLD+ 0.8-1.16 at 322 mm, the calculator says 298 mm for every TLD+ body: the QDX's mount sits that much further out
OUT_MORE = {'qdx': GEO['qdx']['lenses']['tld-080']['protrusion'] - 298}

def r(v, n=4): v = round(v, n); return int(v) if v == int(v) else v

def cut(l, chip):  # corners of the shift range that fall outside the lens's image circle
    if not l['circle']: return {}
    w, h, R = chip[0] / 2, chip[1] / 2, l['circle'] / 2
    H, V = l['h'] / 100 * w, max(l['v']) / 100 * h
    room = lambda half, other, s: max(0, math.sqrt(max(0, R * R - (other + s) ** 2)) - half)
    ch, cv = H - min(H, room(w, h, V)), V - min(V, room(h, w, H))
    return {'shiftCutH': r(ch / chip[0] * 100, 1), 'shiftCutV': r(cv / chip[1] * 100, 1)} if ch > .05 and cv > .05 else {}

def lens(l, fam, body_id):
    g, chip = GEO[body_id], CHIP[fam['chip']]
    own = g['lenses'].get(l['shape'] or '')
    un, notes = [], [f"Order number {l['no']}."]
    more = OUT_MORE.get(body_id, 0)
    if own: out = own['protrusion']
    elif l['out']:
        out = l['out'] + more
        if more: un.append(f"{r(out, 0)} mm out of the case: Barco's lens calculator says {r(l['out'], 0)} mm for all TLD+ projectors, plus the {more} mm by which its 3D file of the QDX differs.")
    else:
        out = g['lenses'][fam['like']]['protrusion']; un.append('How far it stands out of the case is not published: taken from the 1.22-1.53 lens.')
    mesh = None
    if own: mesh = own['mesh']
    elif fam.get('like') and out < 110: mesh = g['lenses'][fam['like']]['mesh']; un.append(f"Shape: the {'1.22-1.53' if fam['like'] == 'g-122' else '1.5-2.0'} lens stands in until this lens's own drawing is in.")
    else: un.append("Shape: a plain barrel until this lens's own drawing is in.")
    d = .1 if body_id == 'g100' else .15
    shape = {'barrel': [], 'mesh': mesh} if mesh else {'barrel': [[d, .03], [r(d * .92), r(out / 1000 * .6)], [d, r(out / 1000 * .4 + .05)]]}
    fit = {'protrusion': r(out / 1000), 'nodal': 0}
    if l['const'] is not None and l['const'] < 0: fit['nodal'] = -l['const']
    else: un.append('Beam start not published: taken at the lens front.')
    if l['const'] and l['const'] > 0: notes.append(f"Barco's calculator adds {l['const']} m to every distance of this lens (focus travel); the app does not.")
    if own and 'exit' in own:
        ex, m, s = own['exit'], g['mount'], g['size']
        fit.update(turnYaw=-90, exit=[r((m['x'] + ex[0]) / 1000), r((m['y'] - s[1] / 2 + ex[1]) / 1000), r((-s[2] / 2 - out + ex[2]) / 1000)])
        notes.append('Bent lens: the beam leaves to the right, seen from behind the projector, as in the 3D file.')
    c = cut(l, chip)
    un.append('Shift both ways at once: worked out from the image circle in the lens calculator.' if c else 'Whether full shift both ways at once is possible is not published.')
    fixed = l['thr'][0] == l['thr'][1]
    info = {'kind': 'fixed' if fixed else 'zoom', 'focal': l['focal'], 'fNumber': l['f'], 'zoom': l['zoom'], 'weightKg': l['kg'], 'l1': r(l['out'] / 1000) if l['out'] else None,
            'notes': notes, 'unverified': un, 'source': PAGE + l['page'] if l['page'] else CALC}
    return {'id': l['id'], 'name': l['name'], 'throwMin': l['thr'][0], 'throwMax': l['thr'][1],
            'shiftVMin': r(l['v'][0] / 2), 'shiftVMax': r(l['v'][1] / 2), 'shiftHMin': r(-l['h'] / 2), 'shiftHMax': r(l['h'] / 2), **c,
            **({'fixed': True} if fixed else {}), **({'imageDiag': [r(x * .0254, 2) for x in l['inch']]} if l['inch'] else {}),
            'info': {k: v for k, v in info.items() if v is not None}, 'fit': fit, 'shape': shape}

def model(row):
    name, slug, fam_id, lm, other, img, chip_px, kg, contrast, noise, watt, lenses = row
    fam = FAM[fam_id]; body_id = fam.get('body', fam_id); g = GEO[body_id]; w, h, d = g['size']
    note = [f"{'3-chip' if '3-chip' in fam['group'] else '1-chip'} DLP, laser phosphor" if 'RGB' not in name else '3-chip DLP, RGB laser', f'{lm:,} ISO lumens' + (f' ({other})' if other else ''), f'contrast {contrast}']
    if noise: note.append(f'noise {noise} dB(A)')
    if watt: note.append(f'power {watt} W')
    un = [x for x in (fam.get('note'), f"Not in yet: {fam['missing']} (waits for its drawing)." if fam.get('missing') else None) if x]
    return {'id': 'barco-' + re.sub(r'[^a-z0-9]+', '-', name.lower()), 'brand': 'Barco', 'model': name, 'series': fam['series'], 'group': fam['group'],
            'lumens': lm, 'resX': img[0], 'resY': img[1],
            **({'outputs': [{'name': '4K UHD on', 'resX': img[0], 'resY': img[1]}, {'name': 'native resolution', 'resX': chip_px[0], 'resY': chip_px[1]}], 'native': list(chip_px)} if img != chip_px else {}),
            'chip': float(fam['chip']), 'lenses': [lens(l, fam, body_id) for l in lenses], 'source': PAGE + slug,
            'body': {'width': w / 1000, 'height': h / 1000, 'depth': d / 1000, 'feet': g['feet'] / 1000, 'mountX': r(g['mount']['x'] / 1000), 'mountY': r(g['mount']['y'] / 1000), 'mesh': g['mesh']},
            'info': {'weightKg': kg, 'size': fam.get('size') or f'{w} × {d} × {h} mm (W × L × H, without feet)', 'note': '; '.join(note),
                     'geometry': "3D shape simplified from Barco's STEP CAD file", 'geometrySource': f"{DOC}{g['tde']}", **({'unverified': un} if un else {})}}

out = [model(m) for m in M]
json.dump(out, open('src/library/data/barco.json', 'w'), indent=1, ensure_ascii=False)
print(len(out), 'models,', sum(len(m['lenses']) for m in out), 'pairs')
