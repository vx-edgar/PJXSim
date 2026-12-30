# Writes src/library/data/epson.json: every figure is from Epson's specification sheets (SHEET below), typed over by hand.
# Run: python3 tools/library/epson/build_library.py . Shapes: build_meshes.py (same folder).
import json, os, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')
E, S = 'https://download3.ebz.epson.net/dsc/f/03/00/', 'https://files.support.epson.com/'
SHEET = {
    'pu22': S + 'pdf/specs/specifications_ebpu2220series_en_r103.pdf',
    'pu20': S + 'pdf/specs/specifications_ebpu2010series_en_r106.pdf',
    'pq22': E + '15/88/32/3fe37a314a2f5816b0569acfb2d9262dc5eddfab/Specifications_EBPQ2220B_EBPQ2216BW_EBPQ2213B_EN_Rev02.pdf',
    'pq20': S + 'docid/cpd6/cpd64101/source/specifications/reference/ebpq2008b_2010w/spex_general_ebpq2008b_2010w.html',
    'ql': E + '16/09/83/8905646ca3f52458bbed9a76e24b23a2c04b7b65/Specifications_EHQL3000B_EN_Rev00.pdf',
    'l17': E + '14/88/75/adf399b3ab3b55af5cca15cb037cad323c72f5d7/Specifications_EBL1755U_EN_Rev05.pdf',
    'l15': E + '08/17/70/05693f7c347ce5960737a731d458d18682f30498/Specification_L1505Useries_EN.pdf',
    'l10': E + '12/73/79/34587777eead17b425c20ca259e5bc1d237a6154/Specification_L1075Useries_EN_r110.pdf',
    'l30': E + '14/88/81/49f08cd82b9f4270dcb7ad0915b0ae2e0be63683/Specifications_EBL30000U_EN_Rev03.pdf',
    'l25': S + 'docid/cpd5/cpd52094/source/specifications/reference/pl25000u/spex_general_pl25000u.html',
    'l20': S + 'pdf/specs/specification_l20000useries_en.pdf',
    'l12': E + '12/74/75/178f50d47c8572a811a77c2e4998c4aaffde6d70/Specification_L12000Qseries_EN_r120.pdf',
    'xq': 'https://download-center.epson.com/softwares/?device_id=EB-XQ2030B',  # Specifications_EBXQ2030B_EN_Rev01.pdf, no fixed address
    'l89': E + '17/62/73/1dd001b4d15e406b6f805327d4459e38101cae78/Specifications_EB-L890E_EN_Rev03.pdf',
}
# Throw per lens: the sheet's formula distance (cm) = diagonal (inches) x a - b at wide / tele, then the throw ratio.
def throw(text):
    out = {}
    for row in text.strip().split('\n'):
        names, formula, ratio = row.split('|')
        ends = [tuple(map(float, re.fullmatch(r'([\d.]+)([-+][\d.]+)', p).groups())) for p in formula.split()]
        r = list(map(float, ratio.split('-')))
        for n in names.split(): out[n] = (r[0], r[-1], [-e[1] / 100 for e in ends])
    return out
T10 = throw('''X02|.77-3.40|.35
U03 U03S|1.05-3.49 1.26-3.28|.48-.57
U04 U02|1.42-5.65 1.71-5.52|.64-.77
W05|1.70-7.86 2.35-5.80|.77-1.07
W08|1.88-3.92 2.64-5.10|.86-1.21
W06 W04|2.61-7.51 3.55-6.99|1.19-1.62
M08|2.31-5.10 3.70-4.54|1.06-1.69
M15 M09 S04|3.45-8.18 5.57-8.02|1.57-2.56
M10 M06|5.33-13.21 8.10-13.08|2.42-3.71
M11 M07|7.81-23.86 11.83-23.55|3.54-5.41
L08 L07|11.59-31.52 16.21-31.81|5.27-7.41
R04|1.56-6.62|.70''')
T43 = throw('''X02|.75-3.33|.36
U03 U03S|1.02-3.26 1.23-3.20|.49-.59
U04 U02|1.37-4.76 1.66-4.87|.66-.80
W05|1.66-7.93 2.29-5.80|.79-1.11
W06 W04|2.55-7.77 3.46-7.10|1.23-1.67
W08|1.83-3.70 2.57-4.71|.89-1.25
M15 M09 S04|3.36-8.14 5.44-8.03|1.62-2.65
M10 M06|5.18-13.31 7.90-13.12|2.50-3.84
M11 M07|7.59-24.12 11.53-23.62|3.64-5.58
L08 L07|11.29-32.51 15.79-31.92|5.43-7.65
R04|1.52-6.67|.72''')
# The EB-L12000Q sheet prints 0.68-0.83 for ELPLU04 and 1.27-1.74 for ELPLW06 at 16:9, the 16:10 ratios: its formulas give these
T4K = throw('''X02 X02S|.77-3.41|.34
U03 U03S|1.04-3.47 1.25-3.28|.46-.56
U04 U02|1.40-5.23 1.69-5.30|.62-.75
W05|1.69-7.87 2.34-5.81|.74-1.04
W08|1.87-3.98 2.63-5.13|.83-1.17
W06 W04|2.60-7.47 3.53-6.97|1.15-1.57
M08|2.30-5.10 3.68-4.54|1.02-1.64
M15 M09 S04|3.43-8.09 5.54-8.00|1.52-2.47
M10 M06|5.29-13.19 8.05-13.07|2.34-3.59
M11 M07|7.76-23.84 11.75-23.54|3.42-5.23
L08 L07|11.53-32.22 16.10-31.78|5.09-7.16
R04|1.54-6.64|.67''')
TXQ = T4K | throw('''U06H X04H|.87-1.83 1.09-1.83|.39-.49
U07H|1.04-3.17 1.41-3.57|.46-.62
U04H|1.40-4.33 1.96-4.18|.62-.87
L11H|14.97+60.57 23.84+60.78|6.99-11.00''') | {n + 'H': T4K[n] for n in ('W08', 'W06', 'M15', 'M10', 'M11')}
T76 = throw('''X01|.79-5.16|.35
U03 U03S|1.44-3.77 1.72-3.63|.65-.78
U04 U02|1.94-5.72 2.33-5.68|.87-1.05
W05|2.32-7.65 3.21-5.81|1.04-1.46
W06 W04|3.58-7.32 4.87-8.32|1.62-2.22
W08|2.58-4.78 3.62-5.44|1.18-1.66
M08|3.16-5.00 5.05-4.49|1.44-2.32
M15 M09 S04|4.73-8.00 7.59-7.93|2.16-3.48
M10 M06|7.30-13.04 11.03-13.01|3.32-5.06
M11 M07|10.70-23.67 16.14-23.47|4.85-7.38
L08 L07|15.87-31.85 22.11-31.62|7.21-10.11
R04|2.12-6.10|.95''')
TXGA = throw('''X01|.76-5.38|.36
U03 U03S|1.38-3.63 1.66-3.41|.66-.80
U04 U02|1.87-5.64 2.25-5.58|.89-1.08
W05|2.24-7.78 3.09-5.79|1.07-1.49
W06 W04|3.45-7.40 4.69-7.18|1.66-2.27
W08|2.49-4.54 3.48-5.35|1.20-1.69
M08|3.05-5.05 4.87-4.52|1.47-2.38
M15 M09 S04|4.55-8.03 7.32-7.95|2.20-3.56
M10 M06|7.03-13.08 10.64-13.03|3.39-5.17
M11 M07|10.31-23.72 15.56-23.49|4.95-7.54
L08 L07|15.29-31.95 21.32-31.66|7.36-10.33
R04|2.04-6.15|.97''')
T30 = throw('''X03|.78-4.24|.35
R05|1.35-10.18|.60
U05|1.98-7.56 2.39-7.35|.90-1.09
W07|2.82-10.15 3.85-10.49|1.29-1.76
M12|3.81-12.74 5.12-12.04|1.74-2.35
M13|4.99-17.44 7.54-16.08|2.28-3.46
M14|7.14+41.07 10.84+39.76|3.41-5.12
L09|10.10+43.96 15.30+43.65|4.79-7.20
L10|14.63+70.47 22.16+68.69|6.96-10.45''')
TBI = {'std': (1.35, 2.20, [.0357, .0351]), 'short': (.79, 1.36, [.0277, .0428]), 'wide': (.5, .7, [.0381, .0318])}
# weight kg, f-number, focal length mm, zoom, diameter mm
OPT = {'X01': (3.5, '1.9', '5.8', 0, 0), 'X02': (5, '1.9', '8.0', 0, 0), 'X02S': (5, '1.9', '8.0', 0, 0), 'X03': (13, '2.2', '11.16', 0, 0),
    'R04': (1.95, '1.9', '16.2', 0, 115), 'R05': (9.6, '2.2', '19.1', 0, 0), 'U02': (3, '2.0–2.1', '14.8–17.7', 1.2, 0), 'U03': (1.8, '2.0–2.3', '11.1–13.1', 1.2, 149.9),
    'U03S': (2.3, '2.0–2.3', '11.1–13.1', 1.2, 149.9), 'U04': (3.1, '2.0–2.1', '14.8–17.7', 1.2, 150), 'U05': (9.4, '2.4–2.6', '28.4–34.0', 1.2, 0),
    'W04': (2.86, '1.8–2.3', '27.3–37.0', 1.4, 130), 'W05': (1.45, '2.0–2.2', '17.6–24.3', 1.4, 135), 'W06': (2.95, '1.8–2.3', '27.3–37.0', 1.4, 129.8),
    'W07': (9.5, '2.2–2.5', '40.6–55.2', 1.4, 0), 'W08': (3.05, '2.0–2.2', '19.7–27.5', 1.4, 138.5), 'S04': (1.82, '1.7–2.5', '36.0–57.4', 1.6, 112),
    'M06': (2.6, '1.8–2.4', '55.4–83.3', 1.5, 0), 'M07': (2.2, '1.8–2.4', '80.6–121.1', 1.5, 0), 'M08': (1.2, '1.7–2.3', '24.0–38.2', 1.6, 114.9),
    'M09': (1.9, '1.8–2.3', '36.0–57.4', 1.6, 104.6), 'M15': (1.9, '1.8–2.3', '36.0–57.4', 1.6, 104.6), 'M10': (2.2, '1.8–2.4', '55.4–83.3', 1.5, 0),
    'M11': (2.2, '1.8–2.4', '80.6–121.1', 1.5, 0), 'M12': (7.7, '1.9–2.1', '54.7–73.0', 1.4, 0), 'M13': (8, '1.9–2.4', '71.6–107.3', 1.5, 0),
    'M14': (8.7, '2.1–2.4', '106.8–160.9', 1.5, 0), 'L07': (2.2, '1.8–2.5', '119.0–165.4', 1.4, 0), 'L08': (2.2, '1.8–2.5', '119.0–165.4', 1.4, 104),
    'L09': (9.7, '2.1–2.5', '149.7–225.0', 1.5, 0), 'L10': (10.9, '2.2–2.6', '216.6–326.8', 1.5, 0)}
for n in ('W08', 'W06', 'M15', 'M10', 'M11'): OPT[n + 'H'] = OPT[n]
OPT |= {'U06H': (4.1, '2.0–2.2', '9.1–11.4', 1.3, 141), 'X04H': (4.3, '2.0–2.2', '9.1–11.4', 1.3, 0), 'U07H': (3.22, '1.9–2.2', '10.9–14.6', 1.35, 153), 'U04H': (3.3, '1.9–2.2', '14.7–20.6', 1.4, 153),
    'L11H': (3.5, '1.8–2.3', '164.6–255.0', 1.6, 131)}
KIND = {'X': 'ultra-short throw', 'U': 'short throw', 'R': 'short throw, fixed', 'W': 'wide zoom', 'S': 'standard zoom', 'M': 'middle throw zoom', 'L': 'long throw zoom'}
MESH = {'M09': 'm15', 'U03S': 'u03', 'U02': 'u04', 'W04': 'w06', 'M06': 'm10', 'M11': 'l08', 'M07': 'l08', 'L07': 'l08', 'X02S': 'x02', 'U06H': 'u06', 'X04H': 'x04', 'U07H': 'u07', 'U04H': 'u04', 'W08H': 'w08', 'W06H': 'w06', 'M15H': 'm15', 'M10H': 'm10', 'M11H': 'l08', 'L11H': 'l11'}
DRAWN = {'M15', 'M09', 'M08', 'X01', 'X02', 'X02S', 'X03', 'M15H', 'U06H', 'X04H'}
# How far the lens front stands out of the case, mm, per case
def out(text): return {n: float(v) for part in text.split(';') for v, ns in [part.split(':')] for n in ns.split()}
P22 = out('68:X02;60:U03 U03S;89:U04 W08;29:W05;59:W06;19:M08;26:M09 M15;69:M10;76:M11;74:L08')
PQL = out('53:X02S;45:U03 U03S;74:U04 W08;13:W05;44:W06;4:M08;11:M09 M15;54:M10;61:M11;59:L08')
P20 = out('64:X01;99:X02 M07 M11 L07 L08;116:U02 U04;89:U03 U03S W04 W06;56:W05;117:W08;95:M06 M10;48:M08;53:M09 M15 S04;54:R04')
P17 = out('51:X02;7:X01;32:U03 U03S W04 W06;59:U02 U04;-0.1:W05;60:W08;-8.5:M08;-3.8:M09 M15 S04;38:M06 M10;42:M07 M11 L07 L08;-2.3:R04')
P30 = out('100:X03;45.8:R05;41.4:U05;38.8:W07;.3:M12;22.3:M13;12.3:M14;26.4:L09;62.2:L10')
P20K = out('115.6:X02;111.2:U03 U03S;138.3:U04 U02;80.9:W05;137.4:W08;111.6:W06 W04;78.3:M09;75.7:M15 S04;117.7:M10 M06;121.7:M11 M07 L08 L07;77.2:R04')  # sheet: from the lens cover, 70 mm out
PXQ = out('63.9:X02;226.9:U06H;53:X04H;81.9:U07H;92.7:U04H;85:W08H W08;56:W06H W06;21.6:M15H M15;64.6:M10H M10;71.4:M11H M11;69.8:L08;127.9:L11H;55.5:U03S;84.5:U04')
# Cases, mm: width, height, depth, underside above the feet, lens axis above the feet; where the picture leaves the ultra-short
# lens (above the feet, behind the case front); free space (m) with its page
HOT = 'So that air can go in and out (sheet, "Installation space").'
def case(mesh, w, h, d, low, axis, exits, clear, page, src, side, unv=()): return dict(mesh=mesh, w=w, h=h, d=d, low=low, axis=axis, exits=exits, clear=clear, page=page, src=src, side=side, unv=list(unv))
NOTOP = 'Space above the projector is not given as a figure for this position.'
C = {
    'pu22': case('pu22', 586, 185, 492, 33, 125, {'X02': (344, 267.8)}, dict(front=.3, left=.3, right=.3, back=.2), 32, 'pu22', .7),
    'pq22': case('pu22', 586, 185, 492, 33, 125, {'X02': (344, 267.8)}, dict(front=.3, left=.3, right=.3, back=.2), 24, 'pq22', .7),
    'pu20': case('pu20', 545, 164, 436, 25, 90.8, {'X02': (307.7, 237.7), 'X01': (259, 104)}, dict(front=.3, left=.2, right=.3, back=.1), 25, 'pu20', .7),
    'l10': case('l10', 545, 164, 436, 25, 90.8, {'X01': (259, 104)}, dict(front=.3, left=.2, right=.3, back=.1), 45, 'l10', .7),
    'ql': case('ql3', 568, 181, 568, 11, 92.3, {'X02S': (311.3, 282.8)}, dict(front=.3, left=.2, right=.3, back=.1), 21, 'ql', .7),
    'l17': case('l15', 586, 185, 492, 34.5, 121.4, {'X02': (333, 293)}, dict(front=.5, left=.5, right=.8, back=.4), 50, 'l17', .5),
    'l15': case('l15', 586, 185, 492, 34.5, 121.4, {'X01': (289.6, 160.6)}, dict(front=.5, left=.5, right=.8, back=.4), 45, 'l15', .5),
    'l30': case('l30', 790, 299, 710, 71.5, 216.5, {'X03': (532.3, 355)}, dict(front=.5, left=.5, back=.5), 33, 'l30', .2, ['The space on the right is not given.']),
    'l20': case('l20', 620, 280, 720, 75, 195, {'X02': (415, 220.9)}, dict(front=.2, left=.2, right=.5, back=.5), 27, 'l20', .5),
    'l12': case('l20', 620, 280, 720, 75, 195, {'X02': (415, 220.9)}, dict(front=.2, left=.2, right=.5, back=.5), 31, 'l12', .5),
    'xq': case('xq', 620, 205, 530, 46, 151, {'X02': (369.3, 271.5), 'X04H': (397.6, 19.8)}, dict(front=.3, back=.2, left=.3, right=.3, top=.2), 20, 'xq', 1),
    'l89': case('l89', 440, 122, 304, 16, 78.2, {}, dict(front=.4, left=.2, right=.4, back=.1), 35, 'l89', 1.5),
}
DERIVED = {('l10', 'X01'), ('ql', 'X02S'), ('l15', 'X01')}  # mirror place worked out from the same lens on another case
# Lens shift: (V ±, H ±, V left at full H) for most lenses, the same for the wide ones, then the ultra-short lens (up, down, H)
SH = {'pu22': ((60, 18, 32), (24, 10, 0), (20, 5, 15)), 'pu20': ((60, 18, 19), (24, 10, 0), (20, 5, 15)), '76': ((67, 30, 19), (67, 30, 19), (17, 0, 10)),
    'pq': ((58, 16, 33), (18, 6, 0), (18, 5, 10)), 'ql': ((64, 16, 34), (25, 8, 0), (25, 5, 13)), 'l17': ((60, 18, 31), (24, 10, 0), (20, 5, 15)),
    '43': ((55, 19, 32), (16, 9, 0), (5, 5, 5)), 'xga': ((57, 30, 16), (57, 30, 16), (7, 0, 8)), 'l20': ((60, 18, 0), (60, 18, 0), (20, 5, 15)), 'l12': ((58, 16, 34), (18, 6, 0), (18, 5, 10)), 'xq': ((64, 16, 33), (25, 8, 0), (25, 5, 13)), 'l30': ((65, 30, 0), (55, 25, 0), (20, 5, 15))}
WIDE = {'U03', 'U03S', 'W05', 'M08', 'U05', 'L09', 'L10'}
NEW = 'U03 U03S U04 W05 W08 W06 M08 M09 M15 M10 M11 L08'.split(); OLD = 'U02 R04 W04 S04 M06 M07 L07'.split()
NO08 = [n for n in NEW if n != 'M08']
# Smallest and largest image, inches
def img(base, **k): return lambda n: k.get(n[:3], base)
I10, I76 = img((60, 1000), X02=(100, 1000), U03=(80, 1000), M08=(80, 1000)), img((50, 1000), X01=(100, 1000), U03=(80, 1000))
I43 = img((60, 1000), X02=(100, 1000), U03=(80, 1000)); IXGA = img((50, 1000), X01=(100, 1000), U03=(100, 1000)); I30 = img((100, 1000), X03=(120, 1000))
I15, I14 = img((60, 500), U03=(110, 400), W05=(70, 400)), img((50, 300), X01=(100, 380), U03=(80, 300))
# Light with each lens (lm), one column per model
def light(text): return {n: [int(x.replace('-', '0')) for x in v.split()] for row in text.strip().split('\n') for ns, v in [row.split('|')] for n in ns.split()}
L22 = light('''U03|11700 11700 11300
U03S|17400 13900 11300
U04 M11 L08|19000 15200 12300
W05|11700 11800 11500
W08|19100 15300 12400
W06|19200 15300 12400
M08|10000 10000 10000
M09|12000 12000 11900
M10|19900 15900 12900''')
LPQ = light('''X02|16900 13500 11000
U03|12000 12000 11100
U03S|17100 13700 11100
U04|18900 15100 12300
W05|12000 12000 11400
W08 M11 L08|19000 15200 12300
W06|19100 15300 12400
M08|10000 10000 10000
M09|12000 12000 12000
M10|19800 15800 12800''')
LQL = light('''X02S|8400 5000
U03 U03S|8500 5100
U04|9400 5600
W05|8700 5200
W08 W06|9500 5700
M08|9600 5700
M09 M10|9900 5900
M11|7100 5700
L08|5200 5100''')
L20 = light('''X01|- 7300 6000 5100
X02|8400 0 0 0
U02 U04|9500 7700 6300 5400
U03 U03S|8700 7300 6000 5100
W04 W06|9600 8100 6600 5700
W05|8900 7400 6100 5200
W08|9500 7200 6000 5100
M06 M10|9900 8300 6800 5800
M07 M11 L07 L08|9500 8000 6600 5600
M08|10000 8500 7000 6000
M09 M15 S04|10000 8400 6900 5900
R04|9100 7700 6400 5400''')
L1K = light('''X01 U03 U03S|6000 5100 4700 6500
U04 U02|6300 5400 5000 6900
W05|6100 5200 4800 6600
W06 W04|6600 5700 5200 7100
W08|6000 5100 4700 6400
M15 M09 S04|6900 5900 5400 7400
M10 M06|6800 5800 5400 7300
M11 M07 L08 L07|6600 5600 5100 7000
R04|6400 5400 4900 6900''')
L17 = light('''X02|12400 9900 7400
U03|11800 10400 7800
U03S|12800 10400 7800
U04 M11 L08|14200 11400 8500
W05|12000 10700 8000
W06|14300 11500 8600
W08|14700 11800 8800
M09|12000 12000 9000
M10|14900 11900 8900
U02 M07 L07|11400 11400 8500
R04|11000 11000 8200
W04|11500 11500 8600
S04|12600 12600 9000
M06|11900 11900 8900''')
L15 = light('''X01|- 6900 6000 5100
U03|10400 6800 6000 5100
U04 U02|11400 7300 6300 5400
W05|10700 7000 6100 5200
W06 W04|11500 7600 6600 5700
M09|12000 7900 6900 5900
M10 M06|11900 7800 6800 5800
M11 L08 M07 L07|11400 7500 6600 5600
R04|11000 7300 6400 5400''')
L20K = light('''X02|16600
U04 W06|18600
W08|18500
M15|20000
M10|19500
M11 L08|19300''')
L12K = light('''X02|10700
U03 U03S|10200
U04 U02|10800
W05|10400
W08|11500
W06|11700
M09|11900
M15|12000
M10 M06|11400
M11 L08 M07 L07|11200
R04|10500
W04|10900
S04|12400''')
LXQ = light('''X02 U03S U04 W08 W06 M15 M10 M11|20000
U06H|23800
X04H|23500
U07H|26700
U04H|27800
W08H M11H L08|28500
W06H|28700
M15H|30000
M10H|29700
L11H|28800''')
R30 = {'X03': 73, 'R05': 84, 'U05': 84, 'W07': 92, 'M13': 98, 'M14': 94, 'L09': 92, 'L10': 93}

r4, slug = (lambda v: round(v, 4) + 0), (lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-'))
def lens(n, ca, tt, sh, im, prot, lm, src, borrowed):
    tmin, tmax, b = tt[n]; k = C[ca]; w, f, foc, zoom, dia = OPT[n]; ust = n[0] == 'X' and n != 'X04H'; p = prot[n]
    s = {'id': 'elpl' + n.lower(), 'name': 'ELPL' + n, 'throwMin': tmin, 'throwMax': tmax}
    if ust: up, dn, h = SH[sh][2]; s |= {'shiftVMin': 50 - dn, 'shiftVMax': 50 + up, 'shiftHMin': -h, 'shiftHMax': h}
    else:
        v, h, left = (0, 0, 0) if n == 'R04' else (15, 5, 0) if n == 'R05' else SH[sh][n in WIDE]
        s |= {'shiftVMin': -v, 'shiftVMax': v, 'shiftHMin': -h, 'shiftHMax': h}
        if h: s |= {'shiftCutH': h, 'shiftCutV': v - left}
    if tmin == tmax: s['fixed'] = True
    s['imageDiag'] = [round(i * .0254, 3) for i in im(n)]
    unv, notes = list(borrowed), []
    ok = all(-.03 <= x <= .4 for x in b); nodal = sum(b) / len(b) if ok else 0
    if not ok: unv.insert(0, 'Beam start not published: taken at the lens front')
    if lm: notes.append(f"Epson's sheet: {lm} with this lens.")
    if ust: notes.insert(0, 'Mirror lens: the beam leaves backwards over the projector. The bottom of the image starts level with the lens axis (vertical shift 50 %).'); notes.append("At full horizontal shift the image can't be moved up.")
    if n == 'X01': notes.append('Also sold as ELPLX01S, ELPLX01W and ELPLX01WS.')
    if n == 'X02': notes.append('Also sold as ELPLX02S, ELPLX02W and ELPLX02WS.')
    if n == 'X02' and ca in ('l20', 'l12'): notes.append('With its cover on, the lens reaches 25 mm further out.')
    if n == 'X02S': notes.append('ELPLX02WS is the white one.')
    if n == 'X04H': notes.append('The beam leaves straight up from the projector, or straight down when it hangs upside down.')
    if n in ('U06H', 'X04H', 'W08H'): notes.append(f"With its hood on, the lens reaches {({'U06H': 7.2, 'X04H': 67.2, 'W08H': 8.9})[n]:g} mm further out.")
    if ca == 'xq' and lm == '20,000 lm': notes.append('The projector limits its light with this lens.')
    if n in OLD: notes.append('Older lens: set its number in the projector menu (Lens Type).')
    if (ca, n) in DERIVED: unv.append('Place of the mirror on this projector worked out from the same lens on another Epson.')
    if ca == 'l30' and not ust: unv.append('The lens itself is not drawn in the sheet: its width inside the hood is our estimate.')
    elif n not in DRAWN: unv.append('No drawing of this lens: shape is our estimate from its published ' + ('diameter and ' if dia else '') + 'length out of the case.')
    s['info'] = {k: v for k, v in {'kind': KIND[n[0]], 'focal': foc + ' mm', 'fNumber': f, 'zoom': f'{zoom}×' if zoom else None, 'weightKg': w, 'size': f'⌀{dia} mm' if dia else None,
        'l1': r4(p / 1000), 'nodal': [r4(b[0]), r4(b[-1])] if ok else None, 'notes': notes, 'unverified': unv, 'source': src}.items() if v not in (None, [])}
    s['fit'] = {'protrusion': r4(p / 1000), 'nodal': r4(nodal)}
    if ust: y, z = k['exits'][n]; s['fit'] |= {'turnYaw': 180, 'exit': [0, r4((y - k['low'] - k['h'] / 2) / 1000), r4((z - k['d'] / 2) / 1000)]}
    if n == 'X04H': y, z = k['exits'][n]; s['fit'] |= {'turnPitch': 90, 'exit': [0, r4((y - k['low'] - k['h'] / 2) / 1000), r4((z - k['d'] / 2) / 1000)]}
    s['shape'] = {'barrel': [], 'mesh': 'epson-lens-' + MESH.get(n, n.lower())}
    return s

M = []
def add(names, series, group, lumens, res, chip, kg, note, ca, lenses, src=None, unv=(), outputs=None, mesh=None):
    k = C[ca]; url = SHEET[src or k['src']]; m = {'id': 'epson-' + slug(names.split(' / ')[0]), 'brand': 'Epson', 'model': names, 'series': series, 'group': group, 'lumens': lumens, 'resX': res[0], 'resY': res[1]}
    if outputs: m |= {'outputs': [{'name': 'pixel shifting', 'resX': res[0], 'resY': res[1]}, {'name': 'native resolution', 'resX': outputs[0], 'resY': outputs[1]}], 'native': list(outputs)}
    m |= {'lenses': lenses, 'source': url, 'chip': chip,
        'body': {'width': k['w'] / 1000, 'height': k['h'] / 1000, 'depth': k['d'] / 1000, 'feet': r4(k['low'] / 1000), 'mountX': 0, 'mountY': r4((k['axis'] - k['low']) / 1000), 'mesh': 'epson-' + (mesh or k['mesh'])},
        'clearance': {**k['clear'], 'source': SHEET[k['src']] + (f"#page={k['page']}" if '.pdf' in SHEET[k['src']] else ''), 'note': f"{HOT} Between projectors side by side: {k['side']} m.", 'unverified': [*([] if 'top' in k['clear'] else [NOTOP]), *k['unv']]},
        'info': {'weightKg': kg, 'size': f"{k['w']} × {k['h']} × {k['d']} mm (without feet and lens)", 'note': note, 'geometry': "3D shape modelled by us from the drawings in Epson's sheet, without logos",
                 'unverified': ['Depth of the lens opening and of the vents: our estimate.', *unv]}}
    if spec.last and spec.last[1] and note.endswith('dB'): POWER[m['id']] = {'w': spec.last[0], 'db': spec.last[1], 'volts': '200–240 V' if ca == 'l30' else '100–240 V'}
    M.append(m)
def many(names, ca, tt, sh, im, prot, col, table, std, src=None, borrowed=()):
    names = sorted(names, key=lambda n: n != std)  # the lens it is supplied with comes first: a new projector gets it
    def lm(n):
        if table is None: return None
        if table is R30: return f'{table[n]} % of the light' if n in table else None
        v = table.get(n); return f'{v[col]:,} lm' if v and v[col] else None
    return [lens(n, ca, tt, sh, im, prot, lm(n), SHEET[src or C[ca]['src']], list(borrowed)) for n in names]
HD, WU, UHD = (1920, 1080), (1920, 1200), (3840, 2160); LV, INS, HOME = 'Large venue', 'Installation', 'Home cinema'
POWER = {}  # watts at 220-240 V and noise, for the report's power list; a model without a noise figure is left out
def spec(kind, w, db): spec.last = (w, db); return f'3LCD laser, {kind}, {w:,} W' + (f', {db} dB' if db else '')
spec.last = None
for i, (n, lm, kg, w, db) in enumerate([('EB-PU2220B / PU2120W', 20000, 24.4, 1301, 45), ('EB-PU2216B / PU2116W', 16000, 24.2, 1083, 38), ('EB-PU2213B / PU2113W', 13000, 23.7, 864, 34)]):
    add(n, 'EB-PU2220 Series', LV, lm, WU, 1.0, kg, spec('WUXGA', w, db), 'pu22', many(['X02', *NEW], 'pu22', T10, 'pu22', I10, P22, i, L22, 'M15'))
for i, (n, lm, kg, w, db) in enumerate([('EB-PQ2220B', 20000, 29.2, 1431, 48), ('EB-PQ2216B / PQ2216W', 16000, 28.8, 1114, 44), ('EB-PQ2213B', 13000, 28.8, 925, 37)]):
    add(n, 'EB-PQ2220 Series', LV, lm, UHD, 1.04, kg, spec('4K by pixel shifting', w, db), 'pq22', many(['X02', *NEW], 'pq22', T4K, 'pq', I10, P22, i, LPQ, 'M15'), outputs=HD)
for n, lm, kg, w in [('EB-PQ2010B / PQ2010W', 10000, 18.6, 640), ('EB-PQ2008B / PQ2008W', 8000, 18.4, 522)]:
    B = ["Throw and lens shift from the EB-PQ2220 sheet, place of the lens from the EB-PU2010B: Epson's own sheet for this model was not at hand."]
    add(n, 'EB-PQ2010 Series', INS, lm, UHD, 1.04, kg, spec('4K by pixel shifting', w, None), 'pu20', many(['X02', *NEW], 'pu20', T4K, 'pq', I10, P20, 0, None, 'M15', 'pq22', B), 'pq20',
        ['Chip size and clearance from the related models (EB-PQ2220, EB-PU2010).'], HD)
for i, (n, lm, kg, w) in enumerate([('EB-PU2010B / PU2010W', 10000, 16.8, 535), ('EB-PU1008B / PU1008W', 8500, 16.3, 535), ('EB-PU1007B / PU1007W', 7000, 16.3, 431), ('EB-PU1006W', 6000, 15.4, 367)]):
    big = i == 0; l = many(['X02' if big else 'X01', *NEW, *OLD], 'pu20', T10 if big else T76, 'pu20' if big else '76', I10 if big else I76, P20, i, L20, 'M15' if big else 'M08')
    add(n, 'EB-PU2010 Series', INS, lm, WU, 1.0 if big else .76, kg, spec('WUXGA', w, None), 'pu20', l)
for i, (n, lm, w, db) in enumerate([('EH-QL7000B / QL7000W', 10000, 612, 33), ('EH-QL3000B / QL3000W', 6000, 437, 28)]):
    add(n, 'EH-QL Series', HOME, lm, UHD, 1.04, 21.1, spec('4K by pixel shifting', w, db), 'ql', many(['X02S', *NEW], 'ql', T4K, 'ql', I10, PQL, i, LQL, 'M15'), outputs=HD)
for n in ('EB-L30000U / L30002U', 'EB-L25000U'):
    l25 = 'L25' in n
    add(n, 'EB-L30000 Series', LV, 25000 if l25 else 30000, WU, 1.43, 65.6 if l25 else 63.8, '3LCD laser, WUXGA' if l25 else spec('WUXGA', 2325, 49), 'l30', many(list(T30), 'l30', T30, 'l30', I30, P30, 0, None if l25 else R30, 'M12'),
        'l25' if l25 else None, ['Shape, lens figures, chip size and clearance from the EB-L30000U, which has a case of the same size and takes the same lenses.'] if l25 else [])
add('EB-XQ2030B', 'EB-XQ2030 Series', LV, 30000, UHD, 1.04, 34.4, spec('4K by pixel shifting', 2073, 47), 'xq', many([*PXQ], 'xq', TXQ, 'xq', I10, PXQ, 0, LXQ, 'M15H'), unv=['Smallest and largest image from the EB-L12000Q sheet: this one gives none.'], outputs=HD)
add('EB-L20000U / L20002U', 'EB-L20000 Series', LV, 20000, WU, 1.03, 49.6, spec('WUXGA', 1860, 45), 'l20', many(list(L20K), 'l20', T10, 'l20', I10, P20K, 0, L20K, 'M15'))
add('EB-L12000Q / L12002Q', 'EB-L20000 Series', LV, 12000, UHD, 1.04, 51.3, spec('4K, no pixel shifting', 1741, 45), 'l12', many(['X02', *NO08, *OLD], 'l12', T4K, 'l12', I10, P20K, 0, L12K, 'M15'))
for n, lm, res, chip, w, db, col in [('EB-L1755U / L1750U', 15000, WU, 1.03, 1024, 40, 0), ('EB-L1715S / L1710S', 15000, (1400, 1050), 1.06, 1024, 40, 0), ('EB-L1505UH / L1500UH', 12000, WU, 1.03, 908, 37, 1),
                                 ('EB-L1515S / L1510S', 12000, (1400, 1050), 1.06, 908, 37, 1), ('EB-L1495U / L1490U', 9000, WU, 1.03, 626, None, 2)]:
    s = res != WU
    add(n, 'EB-L1700 Series', LV, lm, res, chip, 22, spec('SXGA+' if s else 'WUXGA', w, db), 'l17', many(['X02', *NO08, *OLD], 'l17', T43 if s else T10, '43' if s else 'l17', I43 if s else I10, P17, col, L17, 'M15'))
N15 = [n for n in NO08 if n not in ('U03S', 'W08', 'M15')]
for n, lm, kg, w, col in [('EB-L1505U / L1500U', 12000, 22, 908, 0), ('EB-L1405U', 8000, 19.5, 625, 1), ('EB-L1300U', 8000, 19.5, 625, 1), ('EB-L1200U', 7000, 19.4, 566, 2), ('EB-L1105U / L1100U', 6000, 19, 454, 3)]:
    big = col == 0
    add(n, 'EB-L1500 Series', INS, lm, WU, 1.03 if big else .76, kg, spec('WUXGA', w, None), 'l15',
        many([*N15, *OLD] if big else ['X01', 'M08', *N15, *OLD], 'l15', T10 if big else T76, 'l17' if big else '76', I15 if big else I14, P17, col, L15, 'M09' if big else 'M08'))
XG, WX = (1024, 768), (1280, 800)
for n, lm, res, w, db, col in [('EB-L1075U / L1070U', 7000, WU, 416, 36, 0), ('EB-L1070W', 7000, WX, 416, 36, 0), ('EB-L1070', 7500, XG, 416, 36, 3), ('EB-L1065U / L1060U', 6000, WU, 345, 34, 1), ('EB-L1060W', 6000, WX, 345, 34, 1), ('EB-L1050U', 5500, WU, 416, None, 2)]:
    x = res == XG
    add(n, 'EB-L1000 Series', INS, lm, res, .79 if x else .76, 15.6, spec({WU: 'WUXGA', WX: 'WXGA', XG: 'XGA'}[res], w, db), 'l10', many(['X01', *NEW, *OLD], 'l10', TXGA if x else T76, 'xga' if x else '76', IXGA if x else I76, P20, col, L1K, 'M08'))
BI = {'std': ('1.5–1.7', '20.0–31.8', '1.6×', 34.5, (50, 500)), 'short': ('1.7–2.1', '11.6–19.9', None, 58, (60, 400)), 'wide': ('1.8–2.0', '7.54–10.55', None, 64, (80, 500))}
for n, lm, kg, kind, w, db in [('EB-L890E / L895E / L890U / L895U', 8000, 8.5, 'std', 450, 36), ('EB-L790U', 7300, 8.2, 'std', 399, 34), ('EB-L690E / L690U', 6500, 8.2, 'std', 399, 32),
                               ('EB-L790SE / L795SE', 7000, 9.3, 'short', 450, 36), ('EB-L790SU', 7000, 9.2, 'short', 450, 36), ('EB-L690SU / L695SU', 6200, 8.9, 'short', 399, 34), ('EB-L690SE / L695SE', 6000, 9.3, 'wide', 415, 36)]:
    f, foc, zoom, p, im = BI[kind]; a, z, b = TBI[kind]
    l = {'id': 'built-in-lens', 'name': 'Built-in lens', 'throwMin': a, 'throwMax': z, 'shiftVMin': -50, 'shiftVMax': 50, 'shiftHMin': -20, 'shiftHMax': 20, 'shiftCutH': 20, 'shiftCutV': 38, 'imageDiag': [round(i * .0254, 3) for i in im],
         'info': {k: v for k, v in {'kind': 'short throw zoom' if kind != 'std' else 'standard zoom', 'focal': foc + ' mm', 'fNumber': f, 'zoom': zoom, 'focus': 'manual', 'l1': p / 1000, 'nodal': b, 'notes': ['Zoom, focus and lens shift are set by hand.'], 'source': SHEET['l89']}.items() if v},
         'builtIn': True, 'fit': {'protrusion': p / 1000, 'nodal': r4(sum(b) / 2)}}
    add(n, 'EB-L890 Series', INS, lm, WU, .67, kg, spec('WUXGA', w, db), 'l89', [l], mesh='l89-' + kind)
if __name__ == '__main__':
    assert len({m['id'] for m in M}) == len(M)
    json.dump(M, open(os.path.join(ROOT, 'src/library/data/epson.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    p = os.path.join(ROOT, 'src/library/data/power.json'); rows = {k: v for k, v in json.load(open(p)).items() if not k.startswith('epson-')} | POWER  # the other brands' rows stay
    open(p, 'w').write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in rows.items()) + '\n}\n')
    print(len(M), 'models', sum(len(m['lenses']) for m in M), 'pairs')
