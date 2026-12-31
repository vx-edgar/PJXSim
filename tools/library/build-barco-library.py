# Barco projectors and lenses for the library, typed from Barco's public pages and joined with the shapes measured by
# build-barco-geometry.mjs (3D files) and build-barco-drawn.py (our own models). Writes src/library/data/barco.json. Run: python3 tools/library/build-barco-library.py
#
# Sources: the product pages (https://www.barco.com/en/product/<slug>) and Barco's lens calculator (lens shift, throw,
# how far a lens stands out of the case, image circle, weight). The calculator counts lens shift in half images
# (its own maths: size / 2 x shift / 100); the app in whole images, so every shift is halved here.
import json, math, re

_G = json.load(open('src/library/data/barco-geometry.json')); GEO, DRAWN = _G['bodies'], _G['drawn']
CALC, PAGE, DOC = 'https://lenscalculator.barco.com/', 'https://www.barco.com/en/product/', 'https://www.barco.com/en/support/docs/TDE'

# chips: width x height (mm) for the image circle, diagonal as published (inch). '0.642' is the 16:10 part of the F80's 2716 x 1600 chip, '0.848' the 4:3 part of a WUXGA one.
CHIP = {'0.642': (13.82, 8.64), '0.67w': (14.67, 8.64), '0.848': (17.23, 12.92), '0.9': (19.35, 12.1), '0.67': (14.5, 9.06), '0.8': (17.23, 10.77), '0.96': (20.68, 12.92), '0.98': (22.0, 11.7)}

# lens: id, order number, throw, shift H (+-), shift V (down, up) in half images, weight (kg), mm out of the case (calculator),
# image circle (mm), beam constant (m, calculator), focal, f-number, zoom, image size range (inch), page, shape
def L(id, no, name, thr, h, v, kg, out=None, circle=None, const=None, focal=None, f=None, zoom=None, inch=None, page=None, shape=None):
    return dict(id=id, no=no, name=name, thr=thr, h=h, v=v, kg=kg, out=out, circle=circle, const=const, focal=focal, f=f, zoom=zoom, inch=inch, page=page, shape=shape)

G = [
    L('g-152', 'R9832756', 'G 1.52-2.92', (1.52, 2.92), 30, (-100, 100), .79, circle=23.5, focal='22.56–42.87 mm', f='2.30–3.39', zoom='1.9x', inch=(50, 300), page='g-lens-152-292', shape='g-152'),
    L('g-065', 'R9802300', 'G 0.65-0.75', (.65, .75), 40, (-120, 120), 1.2, circle=25.2, focal='9.96–11.19 mm', f='2.0–2.1', zoom='1.15x', inch=(50, 350), page='g-lens-065-0751-short-throw', shape='g-065'),
    L('g-075', 'R9801840', 'G 0.75-0.95', (.75, .95), 30, (-100, 100), .69, circle=23.5, focal='11.11–14.06 mm', f='2.30–2.53', zoom='1.26x', inch=(50, 300), page='g-lens-075-0951-short-throw-with-lens-ring', shape='g-075'),
    L('g-095', 'R9832755', 'G 0.95-1.22', (.95, 1.22), 30, (-100, 100), .6, circle=23.5, focal='14.03–17.96 mm', f='2.30–2.57', zoom='1.25x', inch=(50, 300), page='g-lens-095-122', shape='g-095'),
    L('g-122', 'R9801784', 'G 1.22-1.53', (1.22, 1.53), 30, (-100, 100), .92, circle=23.5, focal='18.2–22.6 mm', f='2.00–2.30', zoom='1.25x', inch=(50, 300), page='copy-of-g-lens-122-153', shape='g-122'),
    L('g-290', 'R9832778', 'G 2.90-5.50', (2.9, 5.5), 30, (-100, 100), .97, circle=23.5, focal='42.60–80.90 mm', f='2.30–2.74', zoom='1.9x', inch=(50, 300), page='g-lens-290---5501-ultra-long-zoom', shape='g-290'),
    L('g-037', 'R9801830', 'G 0.37-0.4 UST 90°', (.37, .4), 40, (-120, 120), 5.3, circle=25, page='g-lens-037-04-ust', shape='g-037'),
]
G = [next(l for l in G if l['id'] == i) for i in ('g-152', 'g-037', 'g-065', 'g-075', 'g-095', 'g-122', 'g-290')]
G62 = [*G, L('g-036', 'R9801785', 'G 0.36 UST back projecting', (.36, .36), 0, (182, 186), 2.72, shape='g-036')]
GC_LONG = [L('gc-720', 'R9802187', 'GC 7.2-10.8', (7.2, 10.8), 50, (-120, 120), 4, 143.32, 35.5, focal='150.9–226.4 mm', f='2.3–3.1', zoom='1.5x', inch=(50, 500), page='gc-lens-720-1080', shape='gc-720')]
GC_065 = L('gc-065', 'R9802188', 'GC 0.65-0.75', (.65, .75), 48, (-102, 102), 2.2, 82.94, 33.7, focal='13.81–15.95 mm', f='2.2–2.6', zoom='1.15x', inch=(50, 500), page='gc-lens-065-075', shape='gc-065')
GC_084 = L('gc-084', 'R9802181', 'GC 0.84-1.02', (.84, 1.02), 26, (-74, 74), 3.2, 53.12, 30.9, focal='18.13–21.75 mm', f='2–2.3', zoom='1.2x', inch=(50, 500), page='gc-lens-084-102', shape='gc-084')
UST_90 = L('fldx-038', 'R9801832', 'FLDX 0.38 UST 90°', (.38, .38), (0, 50), (-120, 90), 6.6, 257.14, 35.8, focal='8.2 mm', f='2.4', inch=(200, 600), page='fldx-lens-0-38-1-ust-90', shape='fldx-038')
def gc(plus):  # the W25 takes the "+" version of four of them, same figures
    s = '+' if plus else ''
    n = (lambda no: no + '1') if plus else (lambda no: no)
    i = 'gcp-' if plus else 'gc-'
    return [
        L(i + '200', n('R9802185'), f'GC{s} 2.0-4.0', (2, 4), 50, (-120, 120), 3, 76.23, 35.5, focal='42.4–84.5 mm', f='2.2–2.8', zoom='2x', inch=(50, 500), page='gcplus-lens-200---400', shape='gc-200'),
        GC_065,
        *([L('gcpp-075', 'R9803365', 'GC++ 0.75-1.08', (.75, 1.08), 44, (-100, 100), 3, 56.79, 35.5, focal='15.9–22.8 mm', f='2.22–2.51', zoom='1.44x', inch=(50, 500), page='gc-plus-plus-lens-075-108-1', shape='gcpp-075')] if plus else []),
        GC_084,
        L('gcpp-108', 'R9803362', 'GC++ 1.08-1.5', (1.08, 1.5), 24, (-60, 60), 2.4, 56.79, 35.5, focal='23.0–31.7 mm', f='2.0–2.31', zoom='1.39x', inch=(50, 500), page='gc-plus-plus-lens-108-15-1', shape='gcpp-108') if plus else
        L('gc-102', 'R9802182', 'GC 1.02-1.36', (1.02, 1.36), 30, (-82, 82), 2, 6.42, 31.7, focal='21.5–28.7 mm', f='2–2.3', zoom='1.33x', inch=(50, 500), page='gc-lens-102-136', shape='gc-102'),
        L(i + '120', n('R9802183'), f'GC{s} 1.2-1.5', (1.2, 1.5), 50, (-120, 120), 3, 56.79, 35.5, focal='25.5–31.8 mm', f='2.2–2.6', zoom='1.25x', inch=(50, 500), page='gc-lens-120-150', shape='gc-120'),
        L(i + '150', n('R9802184'), f'GC{s} 1.5-2.0', (1.5, 2), 50, (-120, 120), 3.5, 42.02, 35.5, focal='31.8–42.1 mm', f='2–2.2', zoom='1.33x', inch=(50, 500), page='gc-lens-150-200', shape='gc-150'),
        L(i + '400', n('R9802186'), f'GC{s} 4.0-7.2', (4, 7.2), 50, (-120, 120), 3, 106.9, 35.5, focal='84.1–149.8 mm', f='2.2–2.6', zoom='1.8x', inch=(50, 500), page='gc-lens-400-720', shape='gc-400'),
        *GC_LONG, UST_90,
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
TLD_UST = lambda thr, h=60, v=(-150, 160): L('tld-037', 'R9801661', 'TLD+ 0.37 UST 90°', (thr, thr), h, v, 8.5, 280, const=-.13)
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
    rows.append(TLD_UST(.36 if n4k else .39))
    return [r for r in rows if not (rgb and r['id'] == 'tld-750')]
def tld_for(kind):  # the same lenses on the 2560 x 1600 chip (UDM-4K), the WUXGA UDM and the 1600 x 1200 UDX-U45LC
    thr = {'q': {'200': (2.02, 2.73), '065': (.71, .93), '080': (.93, 1.33), '125': (1.25, 1.6), '150': (1.49, 2.03), '280': (2.74, 4.43), '450': (4.42, 7.46), '750': (7.41, 11.03)},
           'ux': {'200': (2.26, 3.06), '065': (.8, 1.05), '080': (1.04, 1.49), '125': (1.4, 1.8), '150': (1.78, 2.27), '280': (3.07, 4.96), '450': (4.94, 8.36), '750': (8.32, 12.35)}}.get(kind)
    rows = [{**r, 'thr': thr[r['id'][4:]]} if thr else r for r in tld(False) if r['id'] != 'tld-037']
    if kind == 'ux': rows = [{**r, 'h': 10, 'v': (-100, 110)} if r['id'] == 'tld-065' else r for r in rows]; rows.sort(key=lambda r: r['id'] != 'tld-150')
    if kind != 'q':
        a, b = (.67, 1.14) if kind == 'wu' else (.8, 1.36)
        rows += [L('tld-073', 'R9862000', 'TLD+ 0.73', (a, a), 20, (-30, 35), 5.25, 206, 22.08), L('tld-120', 'R9840775', 'TLD+ 1.2', (b, b), 30, (-100, 130), 5.8, 176.69)]
    return [*rows, {'q': TLD_UST(.41), 'wu': TLD_UST(.38), 'ux': TLD_UST(.46, (-10, 20), (-100, 130))}[kind]]

def udx(kind, fixed=True):  # the earlier UDX: their sheets keep every lens within H 40 and V -100 to +130; those of the 40s name no TLD+ 0.73 and 1.2
    return [{**r, 'h': 40, 'v': (-100, 130)} if r['id'] == 'tld-037' and kind != 'ux' else r for r in tld_for(kind) if fixed or r['id'] not in ('tld-073', 'tld-120')]

# FLD, FLD+, FLDX and GLD lenses, from the calculator. Per chip: throw, shift H and V in half images; None = not made for it.
# w = 1920 x 1200 (F70, FL40), q = 2560 x 1600 (F70, FL40, F400), n = 4096 x 2176 (F400), e = the 16:10 image of the F80; its 2716 wide one sees x 0.9425
FL = [  # no, name, EN, kg, circle, shape in build-barco-drawn.py, its own drawing?, w, q, n, e, page
    ('R9802241', 'FLDX 1.7-2.5', 61, 2.54, 35.3, 'fldp-170', 0, ((1.58, 2.33), 58, 120), ((1.7, 2.5), 71, 144), ((1.48, 2.18), 50, 134), ((2.38, 3.51), 53, 125), 'fldx-17-25-1-en61'),
    ('R9801216', 'FLD+ 1.7-2.5', 41, 2.54, 35.3, 'fldp-170', 1, ((1.58, 2.33), 58, 120), ((1.7, 2.5), 71, 144), None, None, None),
    ('R9801214', 'FLD 1.6-2.32', 11, 2.2, 37, 'fld-160', 1, ((1.6, 2.32), 67, 136), ((1.71, 2.48), 81, 161), None, None, None),
    ('R9802244', 'FLDX 0.61', 67, 5.4, 29, 'fldp-065', 0, ((.57, .57), 25, 56), ((.61, .61), 36, 79), ((.53, .53), 20, 60), None, 'fldx-061-1-en67'),
    ('R9801295', 'FLD+ 0.61', 47, 5.4, 29, 'fldp-065', 1, ((.57, .57), 25, 56), ((.61, .61), 36, 79), None, None, None),
    ('R9801218', 'FLD 0.79', 12, 1.9, 25, 'fld-079', 1, ((.74, .74), 3, 8), ((.79, .79), 13, 31), None, None, None),
    ('R9802010', 'FLDX 0.8', 62, 2.7, 23, 'fldp-080', 0, ((.75, .75), 0, 0), ((.8, .8), 1, 3), None, None, None),
    ('R9801226', 'FLD+ 0.8', 42, 2.7, 23, 'fldp-080', 1, ((.75, .75), 0, 0), ((.8, .8), 1, 3), None, None, None),
    ('R9802243', 'FLDX 0.8-1.21 short focus', 66, 3.14, 27, 'fldp-zoom', 0, ((.75, 1.13), 14, 33), ((.8, 1.21), 25, 56), ((.71, 1.06), 10, 32), None, 'fldx-08-121-1-en66-short-focus'),
    ('R9801221', 'FLD+ 0.8-1.21 short focus', 46, 3.14, 27, 'fldp-zoom', 1, ((.75, 1.13), 14, 33), ((.8, 1.21), 25, 56), None, None, None),
    ('R9801220', 'FLD+ 0.8-1.21 long focus', 45, 3.14, 27, 'fldp-zoom', 0, ((.75, 1.13), 14, 33), ((.8, 1.21), 25, 56), ((.7, 1.06), 10, 32), None, 'ultra-wide-angle-zoom-lens-high-resolution-long-focus-en45'),
    ('R9802003', 'FLDX 0.95-1.3', 76, 3.66, 28, 'fldp-zoom', 0, ((.89, 1.21), 20, 45), ((.95, 1.3), 30, 67), ((.83, 1.14), 15, 46), None, 'fldx-en76'),
    ('R9802242', 'FLDX 1.2-1.7', 63, 2.84, 32.6, 'fldp-120', 0, ((1.12, 1.58), 44, 94), ((1.2, 1.7), 56, 117), ((1.06, 1.5), 37, 104), None, 'fldx-12-17-1-en63'),
    ('R9801230', 'FLD+ 1.2-1.7', 43, 2.84, 32.6, 'fldp-120', 1, ((1.12, 1.58), 44, 94), ((1.2, 1.7), 56, 117), None, None, None),
    ('R9867889', 'FLC 1.1-1.6', 83, 3.68, 32.5, 'fldp-120', 0, None, None, ((1.1, 1.61), 37, 103), None, None),
    ('R9801225', 'FLD 1.16', 15, 2.4, 37.2, 'fld-116', 1, ((1.16, 1.16), 67, 136), ((1.24, 1.24), 81, 161), None, None, None),
    ('R9801228', 'FLD 1.24-1.6', 13, 2.6, 37.2, 'fld-124', 1, ((1.24, 1.6), 68, 138), ((1.33, 1.71), 82, 163), None, None, None),
    ('R9802473', 'FLDX 2.5-4.6', 64, 3.08, 35.3, 'fldp-250', 0, ((2.33, 4.3), 58, 120), ((2.5, 4.6), 71, 144), ((2.19, 4.05), 50, 134), None, 'fldx-25---46-en64'),
    ('R9801211', 'FLD+ 2.5-4.6', 44, 3.08, 35.3, 'fldp-250', 1, ((2.33, 4.3), 58, 120), ((2.5, 4.6), 71, 144), None, ((3.5, 6.45), 53, 125), None),
    ('R9801209', 'FLD 2.37-3.79', 14, 2.5, 37.2, 'fld-237', 1, ((2.37, 3.79), 68, 138), ((2.54, 4.05), 82, 163), None, None, None),
    ('R9801249', 'FLD 3.8-6.5', 16, 2.5, 37.2, 'fld-380', 1, ((3.8, 6.5), 68, 138), ((4.07, 6.95), 82, 163), None, ((5.7, 9.75), 53, 125), 'extra-long-throw-zoom-lens-en16'),
    ('R9802237', 'FLD 6.5-9.01', 69, None, 33.19, 'fld-380', 0, ((6.5, 9.01), 47, 100), ((6.06, 8.93), 60, 123), None, ((9.75, 13.5), 53, 125), None),
]
GLD = [
    ('R98017201', 'GLD 1.43-2.12', None, 1.83, 23.45, 'gld-135', 1, None, None, None, ((1.43, 2.12), 45, 100), 'gld-143m'),
    ('R98017191', 'GLD 1.43-2.12 manual', None, 1.48, 23.45, 'gld-135m', 1, None, None, None, ((1.43, 2.12), 45, 100), 'gld-143'),
    ('R98017241', 'GLD 0.85-1.06', None, 3.87, 23.62, 'gld-080', 1, None, None, None, ((.85, 1.06), 45, 102), 'gld-085'),
    ('R98017221', 'GLD 1.06-1.43', None, 3.06, 24.34, 'gld-100', 1, None, None, None, ((1.06, 1.43), 50, 112), 'gld-106'),
    ('R98017211', 'GLD 2.12-3.18', None, 2, 24.34, 'gld-200', 1, None, None, None, ((2.12, 3.18), 50, 112), 'gld-212'),
]
FOCAL = {61: ('2.1–2.5', '1.47x'), 63: ('2.4–2.7', '1.42x'), 64: ('2.04–2.87', '1.85x'), 66: ('2.4–3.29', '1.51x'), 67: ('2.1', None), 76: ('2.1–2.32', '1.37x'), 16: ('2.1–2.66', '1.74x')}
def fld(kind):  # kind: w, q, n, or e / E = the F80 with a 16:10 image / with its whole 2716 x 1600 chip
    col = {'w': 7, 'q': 8, 'n': 9, 'e': 10, 'E': 10}[kind]; out = []
    for row in (GLD if kind in 'eE' else []) + FL:
        no, name, en, kg, circle, shape, own = row[:7]
        if not row[col]: continue
        thr, h, v = row[col]; k = .9425 if kind == 'E' else 1; f, z = FOCAL.get(en, (None, None))
        id = re.sub(r'[^a-z0-9]+', '-', name.lower().replace('+', 'p').replace('.', '')).strip('-')
        out.append({**L(id, no, name + (f' (EN{en})' if en else ''), tuple(round(x * k, 2) for x in thr), h if kind != 'e' else h / .9425, (-v, v), kg, circle=circle, f=f, zoom=z, page=row[11]), 'drawn': shape, 'own': own})
    thr, h, v = {'w': (.38, 55, 120), 'q': (.41, 70, 145), 'e': (.57, 56, 125), 'E': (.54, 53, 125)}.get(kind, (None, 0, 0))
    if thr: out.append({**UST_90, 'name': f'FLDX {thr} UST 90°', 'thr': (thr, thr), 'h': h, 'v': (-v, v), 'out': None, 'inch': (133, 400) if kind in 'eE' else (200, 600), 'stand': ('g100', 'fldx-038', 310 if kind in 'eE' else 306)})
    if kind in 'eE': out.append({**L('gld-037', 'R9409803', 'GLD 0.37-0.40 UST 90°', (.37, .4), 50, (-135, 135), 5.8, circle=25.25, page='gld-037-040-ust'), 'stand': ('g50', 'g-037', 276)})
    return out

I_SIZE = '504 × 522 × 198 mm (W × L × H, without feet) in the 3D file; the sheet prints 522 × 494 × 198 mm'
PHOTO = "Barco publishes no drawing of this model: the case is ours, from the published size and Barco's photos, so where the lens sits is read off a photo (some 20 mm either way)."
# family: body, group, chip, what is not in yet. lent: takes its lens shapes from another body, standing so many mm further out there.
SHEET = 'https://assets.barco.com/m/'
UDX_OLD = "Case drawn from Barco's 3D file of the UDX-4K32; all UDX have the same published size. Not in Barco's lens calculator: throw and shift of each lens are those of the UDM or UDX-U45LC with the same chip."
FL_MISSING = 'the mirror lens EN68 (0.28 to 0.3)'
F_OFF = round(86.4 - DRAWN['fldp-170']['protrusion'], 1)  # the F70's own drawing has the 1.7-2.5 lens 86.4 mm out, the F80's 90.5
FAM = {
    'g50': dict(series='G50', group='Installation · 1-chip DLP', chip='0.67'),
    'g62': dict(series='G62', group='Installation · 1-chip DLP', chip='0.67', lent=('g50', GEO['g62']['lenses']['g-122']['protrusion'] - GEO['g50']['lenses']['g-122']['protrusion'], "worked out from Barco's G50 files, by the 1.22-1.53 lens that both files hold.")),
    'g100': dict(series='G100', group='Large venue · 1-chip DLP', chip='0.96'),
    'i600': dict(series='I600', group='Installation · 1-chip DLP', chip='0.8', size=I_SIZE),
    'i65': dict(series='I65', group='Installation · 1-chip DLP', chip='0.8', size=I_SIZE, lent=('i600', 0, "taken from the I600's file: same case, same mount."), missing='ILD 0.35 UST'),
    'i90': dict(series='I90', group='Large venue · 1-chip DLP', chip='0.8', lent=('i600', -6, "worked out from the I600's file, measured from the mount both share.")),
    'f70': dict(series='F70', group='Installation · 1-chip DLP', chip='0.96', off=F_OFF, missing=FL_MISSING),
    'f70q': dict(series='F70', group='Installation · 1-chip DLP', chip='0.9', body='f70', off=F_OFF, missing=FL_MISSING),
    'fs70': dict(series='FS70', group='Simulation · 1-chip DLP', chip='0.96', body='f70', off=F_OFF, missing=FL_MISSING),
    'fs70q': dict(series='FS70', group='Simulation · 1-chip DLP', chip='0.9', body='f70', off=F_OFF, missing=FL_MISSING),
    'f80': dict(series='F80', group='Installation · 1-chip DLP', chip='0.642', off=0, note="The picture uses 2560 of the chip's 2716 pixels across, as 16:10 does."),
    'f80w': dict(series='F80', group='Installation · 1-chip DLP', chip='0.67w', body='f80', off=0),
    'f400q': dict(series='F400', group='Simulation · 1-chip DLP', chip='0.9', body='f400', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'f400n': dict(series='F400', group='Simulation · 1-chip DLP', chip='0.98', body='f400', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fs400q': dict(series='FS400', group='Simulation · 1-chip DLP', chip='0.9', body='f400', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fs400n': dict(series='FS400', group='Simulation · 1-chip DLP', chip='0.98', body='f400', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fl40': dict(series='FL40', group='Simulation · 1-chip DLP', chip='0.96', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fl40q': dict(series='FL40', group='Simulation · 1-chip DLP', chip='0.9', body='fl40', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fs40': dict(series='FS40', group='Simulation · 1-chip DLP', chip='0.96', body='fl40', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'fs40q': dict(series='FS40', group='Simulation · 1-chip DLP', chip='0.9', body='fl40', off=F_OFF, note=PHOTO, missing=FL_MISSING),
    'qdx': dict(series='QDX', group='Large venue · 3-chip DLP', chip='0.96'),
    'qdxn': dict(series='QDX', group='Large venue · 3-chip DLP', chip='0.98', body='qdx'),
    'udm': dict(series='UDM', group='Large venue · 3-chip DLP', chip='0.96', note=PHOTO),
    'udmq': dict(series='UDM', group='Large venue · 3-chip DLP', chip='0.9', body='udm', note=PHOTO),
    'udx': dict(series='UDX', group='Large venue · 3-chip DLP', chip='0.848', note="Case drawn from Barco's 3D file of the UDX-4K32: the UDX-U45LC has the same published size. The picture uses the 4:3 part of a WUXGA chip."),
    'udxu': dict(series='UDX', group='Large venue · 3-chip DLP', chip='0.848', body='udx', note=UDX_OLD + ' The picture uses the 4:3 part of a WUXGA chip.'),
    'udxw': dict(series='UDX', group='Large venue · 3-chip DLP', chip='0.96', body='udx', note=UDX_OLD),
    'udxq': dict(series='UDX', group='Large venue · 3-chip DLP', chip='0.9', body='udx', note=UDX_OLD),
}
UHD, WU, DC, WQ, UX = (3840, 2400), (1920, 1200), (4096, 2176), (2560, 1600), (1600, 1200)
# model, slug, family, ISO lumens, centre / ANSI lumens, image, chip pixels, kg without lens, contrast, noise dB(A), power W (max or typical)
M = [
    ('G50-W6', 'g50-w6', 'g50', 6400, '6,000 centre / 5,400 ANSI', WU, WU, 11, '1,200:1', '32–36', '300', G),
    ('G50-W7', 'g50-w7', 'g50', 7400, '7,000 centre / 6,300 ANSI', WU, WU, 11.8, '1,200:1', '32–36', '390', G),
    ('G50-W8', 'g50-w8', 'g50', 8900, '8,300 centre / 7,500 ANSI', WU, WU, 13, '1,200:1', '34–38', '500', G),
    ('G62-W9', 'g62-w9', 'g62', 9500, '8,900 centre / 8,000 ANSI', WU, WU, 17.4, '1,200:1', '36–40', '750 max', G62),
    ('G62-W11', 'g62-w11', 'g62', 11000, '10,600 centre / 10,000 ANSI', WU, WU, 22.7, '1,200:1', '35–39', '970 max', G62),
    ('G62-W14', 'g62-w14', 'g62', 13600, '12,800 centre / 11,500 ANSI', WU, WU, 22.7, '1,200:1', '35–39', '970 max', G62),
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
    ('I90-4K22', 'i90-4k22', 'i90', 21500, '20,000 centre / 18,000 ANSI', UHD, WU, 34.6, '1,700:1', '46', '1,100', ILD),
    ('I90-4K26', 'i90-4k26', 'i90', 25500, '23,800 centre / 21,500 ANSI', UHD, WU, 34.6, '1,700:1', '48', '1,450', ILD),
    # F70 and FS70: Barco gives ANSI or plain lumens, no ISO figure
    *[(f'{s}70-{n}', f'{s.lower()}70-{n.lower()}', s.lower() + ('70q' if n[0] == '4' else '70'), lm, what, UHD if n[0] == '4' else WU, WQ if n[0] == '4' else WU, 37, '1,800–6,000:1', '36', '1,100 max', fld('q' if n[0] == '4' else 'w'))
      for s, rows in (('F', (('4K4', 3800, 'lumens'), ('4K6', 5400, 'ANSI lumens'), ('4K8', 7500, 'lumens'), ('W6', 5900, 'ANSI lumens'), ('W8', 8000, 'lumens'))), ('FS', (('4K4', 3800, 'lumens'), ('4K6', 5400, 'ANSI lumens'), ('W6', 5900, 'ANSI lumens')))) for n, lm, what in rows],
    *[(f'F80-{k}{n}', f'f80-{k.lower()}{n}', 'f80' if k == '4K' else 'f80w', lm, other, UHD if k == '4K' else (2716, 1600), WQ if k == '4K' else (2716, 1600), kg, '1,200:1', noise, watt, fld('e' if k == '4K' else 'E'))
      for k in ('4K', 'Q') for n, lm, other, kg, noise, watt in ((7, 7500, '7,000 centre / 6,600 ANSI', 25.5, '35', '850 max'), (9, 9600, '9,000 centre / 8,500 ANSI', 25.5, '35', '1,100 max'), (12, 12000, '11,300 centre / 10,700 ANSI', 26.8, '35–39', '1,200 max'))],
    *[(f'{s}400-{n}', f'{s.lower()}400-{n.lower()}', f"{s.lower()}400{'n' if n == 'N4K' else 'q'}", lm, 'ANSI lumens', DC if n == 'N4K' else UHD, DC if n == 'N4K' else WQ, 31, c, '34', '815 typical, 1,200 max', fld('n' if n == 'N4K' else 'q'))
      for s in ('F', 'FS') for n, lm, c in (('4K', 5400, '1,800–6,000:1'), ('N4K', 5000, '2,000–10,000:1'))],
    *[(f'{s}40-{n} MKII', f'{s.lower()}40-{n.lower()}-mkii', s.lower() + ('40q' if n == '4K' else '40'), lm, 'ANSI lumens', UHD if n == '4K' else WU, WQ if n == '4K' else WU, 21.5, '1,800–6,000:1', '33', '520 typical, 700 max', fld('q' if n == '4K' else 'w'))
      for s in ('FL', 'FS') for n, lm in (('4K', 2870), ('WU', 3200))],
    ('UDM-4K15', 'udm-4k15', 'udmq', 15000, '14,500 centre / 14,000 ANSI', UHD, WQ, 48, '2,200:1', '46', '1,550 max', tld_for('q')),
    ('UDM-4K22', 'udm-4k22', 'udmq', 22000, '20,000 centre / 19,000 ANSI', UHD, WQ, 48, '2,200:1', '48', '2,200 max', tld_for('q')),
    ('UDM-4K30', 'udm-4k30', 'udmq', 27000, '25,500 centre / 25,000 ANSI', UHD, WQ, 48, '2,000:1', '49', '2,300 max', tld_for('q')),
    ('UDM-W15', 'udm-w15', 'udm', 15000, '14,500 centre / 14,000 ANSI', WU, WU, 48, '2,200:1', '46', '1,550 max', tld_for('wu')),
    ('UDM-W19', 'udm-w19', 'udm', 20000, '18,500 centre / 17,800 ANSI', WU, WU, 48, '2,200:1', '47', '1,700 max', tld_for('wu')),
    ('UDM-W22', 'udm-w22', 'udm', 22000, '21,000 centre / 20,000 ANSI', WU, WU, 48, '2,200:1', '48', '2,200 max', tld_for('wu')),
    ('UDM-W30', 'udm-w30', 'udm', 31000, '29,000 centre / 27,000 ANSI', WU, WU, 48, '2,200:1', '49', '2,300 max', tld_for('wu')),
    ('UDX-U45LC', 'udx-u45lc', 'udx', 45000, '41,000 centre / 39,500 ANSI', UX, UX, 92, '2,200:1', '58', '3,750 max', tld_for('ux')),
    # the earlier UDX, from their spec sheets
    ('UDX-4K40 FLEX', SHEET + '668cf02f3a6c9d9b/original/UDX-4K40-FLEX-en-Spec-sheet.pdf', 'udxq', 40000, '37,500 centre / 36,500 ANSI', UHD, WQ, 92, '2,200:1', '58', '3,750 max', udx('q', False)),
    ('UDX-W40 FLEX', SHEET + '58ad5f096b4a886c/original/UDX-W40-FLEX-en-Spec-sheet.pdf', 'udxw', 43000, '40,000 centre / 39,000 ANSI', WU, WU, 92, '2,200:1', '58', '3,750 max', udx('wu', False)),
    ('UDX-U40', SHEET + '6862403f18e8764d/original/UDX-U40-en-Spec-sheet.pdf', 'udxu', 40000, '37,500 centre / 36,500 ANSI', UX, UX, 92, '2,200:1', '58', '3,750 max', udx('ux', False)),
    ('UDX-4K32', SHEET + '68e96a3b1d09716e/original/UDX-4K32-en-Spec-sheet.pdf', 'udxq', 33000, '31,000 centre / 30,000 ANSI', UHD, WQ, 92, '2,200:1', '52', '3,100 max', udx('q')),
    ('UDX-W32', SHEET + 'b4dff8a6139799a/original/UDX-W32-en-Spec-sheet.pdf', 'udxw', 34000, '32,000 centre / 31,000 ANSI', WU, WU, 92, '2,200:1', '52', '3,100 max', udx('wu')),
    ('UDX-U32', SHEET + '399342e97071e54/original/UDX-U32-nl-Spec-sheet.pdf', 'udxu', 32000, '30,000 centre / 29,000 ANSI', UX, UX, 92, '2,200:1', '52', None, udx('ux')),
]
# QDX: the 3D file holds the TLD+ 0.8-1.16 at 322 mm, the calculator says 298 mm for every TLD+ body: the QDX's mount sits that much further out
OUT_MORE = {'qdx': GEO['qdx']['lenses']['tld-080']['protrusion'] - 298}

def r(v, n=4): v = round(v, n); return int(v) if v == int(v) else v

def sides(l): return l['h'] if isinstance(l['h'], tuple) else (-l['h'], l['h'])  # shift H, from and to

def cut(l, chip):  # corners of the shift range that fall outside the lens's image circle
    if not l['circle'] or sides(l)[0] != -sides(l)[1]: return {}  # an uneven range has the circle's corners taken off already
    w, h, R = chip[0] / 2, chip[1] / 2, l['circle'] / 2
    H, V = max(abs(x) for x in sides(l)) / 100 * w, max(abs(x) for x in l['v']) / 100 * h
    room = lambda half, other, s: max(0, math.sqrt(max(0, R * R - (other + s) ** 2)) - half)
    ch, cv = H - min(H, room(w, h, V)), V - min(V, room(h, w, H))
    return {'shiftCutH': r(ch / chip[0] * 100, 1), 'shiftCutV': r(cv / chip[1] * 100, 1)} if ch > .05 and cv > .05 else {}

def shape_of(l, fam, body_id, un):
    """The lens's mesh, how far it stands out (mm) and, for a bent one, where its beam leaves."""
    g, lent = GEO[body_id]['lenses'], fam.get('lent'); shape = l['shape'] or ''
    if shape in g: s = g[shape]; return s['mesh'], s['protrusion'], s.get('exit')
    if lent and shape in GEO[lent[0]]['lenses']:
        s = GEO[lent[0]]['lenses'][shape]; un.append('How far it stands out: ' + lent[2]); return s['mesh'], s['protrusion'] + lent[1], s.get('exit')
    if 'drawn' in l:
        s = DRAWN[l['drawn']]; un.append("Shape modelled from Barco's side view of this lens (TDE9520)." if l['own'] else 'Shape: a lens of the same optics or length stands in; its own is not published.')
        if not l['own'] or fam['off']: un.append("How far it stands out: from Barco's drawing of the F80" + (', less the 4 mm by which the F70 differs' if fam['off'] else '') + (', for the lens that stands in.' if not l['own'] else '.'))
        return s['mesh'], round(s['protrusion'] + fam['off'], 1), None
    if 'stand' in l:
        src, k, out = l['stand']; s = GEO[src]['lenses'][k]
        un.append(f"How far it stands out: {'read off the drawing of the F80 (TDE9520)' if k == 'fldx-038' else 'taken from the G50, whose lens of the same throw stands in for the shape too'}."); return s['mesh'], out, s['exit']
    out = l['out'] + OUT_MORE.get(body_id, 0)
    if body_id in OUT_MORE: un.append(f"{r(out, 0)} mm out of the case: Barco's lens calculator says {r(l['out'], 0)} mm for all TLD+ projectors, plus the {OUT_MORE[body_id]} mm by which its 3D file of the QDX differs.")
    if l['id'] == 'tld-037': s = GEO['i600']['lenses']['ild-037']; un.append("Shape: the bent ILD 0.37 lens stands in; this lens's own drawing is not in."); return s['mesh'], out, s['exit']
    if shape: return GEO['qdx']['lenses'][shape]['mesh'], out, None
    un.append("Shape: modelled by us after Barco's photos of the TLD+ lenses; its diameter is an estimate."); return DRAWN[l['id']]['mesh'], out, None

def lens(l, fam, body_id):
    g, chip = GEO[body_id], CHIP[fam['chip']]
    un, notes = [], [f"Order number {l['no']}."]
    mesh, out, ex = shape_of(l, fam, body_id, un)
    fit = {'protrusion': r(out / 1000), 'nodal': 0}
    if l['const'] is not None and l['const'] < 0: fit['nodal'] = -l['const']
    else: un.append('Beam start not published: taken at the lens front.')
    if l['const'] and l['const'] > 0: notes.append(f"Barco's calculator adds {l['const']} m to every distance of this lens (focus travel); the app does not.")
    if ex:
        m, s = g['mount'], g['size']; back = l['id'] == 'g-036'
        fit.update(turnYaw=180 if back else -90 if ex[0] > 0 else 90, exit=[r((m['x'] + ex[0]) / 1000), r((m['y'] - s[1] / 2 + ex[1]) / 1000), r((-s[2] / 2 - out + ex[2]) / 1000)])
        notes.append('Mirror lens: it throws the picture backwards, over the projector.' if back else f"Bent lens: the beam leaves to the {'right' if ex[0] > 0 else 'left'}, seen from behind the projector, as in the 3D file.")
        if back: un.append('Where the mirror stands inside the housing: estimated.')
        elif sides(l)[0] != -sides(l)[1] or l['v'][0] != -l['v'][1]: un.append('Which way its uneven lens shift runs on the bent beam is not published.')
    c = cut(l, chip)
    un.append('Shift both ways at once: worked out from the image circle in the lens calculator.' if c else 'Whether full shift both ways at once is possible is not published.')
    fixed = l['thr'][0] == l['thr'][1]
    info = {'kind': 'fixed' if fixed else 'zoom', 'focal': l['focal'], 'fNumber': l['f'], 'zoom': l['zoom'], 'weightKg': l['kg'], 'l1': r(l['out'] / 1000) if l['out'] else None,
            'notes': notes, 'unverified': un, 'source': PAGE + l['page'] if l['page'] else CALC}
    return {'id': l['id'], 'name': l['name'], 'throwMin': l['thr'][0], 'throwMax': l['thr'][1],
            'shiftVMin': r(l['v'][0] / 2), 'shiftVMax': r(l['v'][1] / 2), 'shiftHMin': r(sides(l)[0] / 2, 1), 'shiftHMax': r(sides(l)[1] / 2, 1), **c,
            **({'fixed': True} if fixed else {}), **({'imageDiag': [r(x * .0254, 2) for x in l['inch']]} if l['inch'] else {}),
            'info': {k: v for k, v in info.items() if v is not None}, 'fit': fit, 'shape': {'barrel': [], 'mesh': mesh}}

OURS = ('f70', 'f80', 'f400', 'fl40', 'udm')  # build-barco-drawn.py
def model(row):
    name, slug, fam_id, lm, other, img, chip_px, kg, contrast, noise, watt, lenses = row
    fam = FAM[fam_id]; body_id = fam.get('body', fam_id); g = GEO[body_id]; w, h, d = g['size']
    note = [f"{'3-chip' if '3-chip' in fam['group'] else '1-chip'} DLP, {'RGB LED' if '40-' in name and 'MKII' in name else 'laser phosphor'}" if 'RGB' not in name else '3-chip DLP, RGB laser', f'{lm:,} {other}' if other and 'lumens' in other else f'{lm:,} ISO lumens' + (f' ({other})' if other else ''), f'contrast {contrast}']
    if noise: note.append(f'noise {noise} dB(A)')
    if watt: note.append(f'power {watt} W')
    un = [x for x in (fam.get('note'), f"Not in yet: {fam['missing']} (no drawing)." if fam.get('missing') else None) if x]
    pix = [{'name': '4K UHD on', 'resX': img[0], 'resY': img[1]}, {'name': 'native resolution', 'resX': chip_px[0], 'resY': chip_px[1]}] if img != chip_px else None
    if '400-N4K' in name: pix = [{'name': 'native resolution', 'resX': 4096, 'resY': 2176}, {'name': 'pixel shifting 6K', 'resX': 6144, 'resY': 3264}, {'name': 'pixel shifting 8K', 'resX': 8192, 'resY': 4352}]
    return {'id': 'barco-' + re.sub(r'[^a-z0-9]+', '-', name.lower()), 'brand': 'Barco', 'model': name, 'series': fam['series'], 'group': fam['group'],
            'lumens': lm, 'resX': img[0], 'resY': img[1],
            **({'outputs': pix, 'native': list(chip_px)} if pix else {}),
            'chip': float(fam['chip'].strip('w')), 'lenses': [lens(l, fam, body_id) for l in lenses], 'source': slug if slug.startswith('http') else PAGE + slug,
            'body': {'width': w / 1000, 'height': h / 1000, 'depth': d / 1000, 'feet': g['feet'] / 1000, 'mountX': r(g['mount']['x'] / 1000), 'mountY': r(g['mount']['y'] / 1000), 'mesh': g['mesh']},
            'info': {'weightKg': kg, 'size': fam.get('size') or f'{w} × {d} × {h} mm (W × L × H, without feet)', 'note': '; '.join(note),
                     'geometry': "3D shape simplified from Barco's STEP CAD file" if body_id not in OURS else "Modelled by us from Barco's dimensioned drawing" if g['tde'] else 'Modelled by us from the published size and photos', **({'geometrySource': f"{DOC}{g['tde']}"} if g['tde'] else {}), **({'unverified': un} if un else {})}}

out = [model(m) for m in M]
json.dump(out, open('src/library/data/barco.json', 'w'), indent=1, ensure_ascii=False)
print(len(out), 'models,', sum(len(m['lenses']) for m in out), 'pairs')
