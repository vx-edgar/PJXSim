#!/usr/bin/env python3
"""Christie's specs -> src/library/data/christie.json.  Usage: data.py <christie-meshes.json> <out.json>
Every figure is read off Christie's public data sheets, lens throw ratio (LTR) sheets and line drawings (URLs below).

How Christie writes things, and what the library stores:
- Offsets are % of HALF the image (100 % V = 600 of 1200 lines), so shift = offset / 2.
- Throw distance TD = a x W + b, from the centre of the projector's front foot. a is the throw ratio from the beam's start;
  the start is then B - b behind the lens front, B being the drawing's distance from the lens front to that foot."""
import base64, json, sys
import numpy as np
PUB = 'https://www.christiedigital.com/globalassets/resources/public/'
meshes = json.load(open(sys.argv[1]))['meshes']
def length(key):
    v = meshes[key]; p = np.frombuffer(base64.b64decode(v['p']), dtype='<i2').reshape(-1, 3) * v['q']; return float(p[:, 2].max())

# part number: (kg, what the name says). UHC = ultra high contrast twin of the lens whose shape it shares.
KG = {'140-101103': .6, '140-102104': .78, '140-131106': .93, '140-107109': 1.01, '140-119102': .7, '140-133108': 2.72, '140-143109': 1.17, '900-300383': 5.3, '140-114107': 3, '140-115108': 1.8,
      '140-109101': 2.4, '140-110103': 2, '140-111104': 2.5, '140-116109': 2.4, '900-300413': 6.4, '140-144100': 2.4, '140-145101': 4.1, '140-158105': 2.5, '140-159106': 2.9, '140-165103': 1.9,
      '140-166104': 2.1, '140-164102': 3.4, '144-136101': 11, '144-110103': 6.5}
TWIN = {'118-132107': '118-100110', '118-133108': '118-130105', '163-116109': '144-110103', '163-117100': '144-111014', '163-118101': '144-129103', '163-119102': '144-130105', '163-120103': '144-131106',
        '163-121105': '144-107109', '163-122106': '144-108100'}
GEO_NOTE = 'Christie keeps the dimensioned drawings of this series and its lenses behind a partner sign-in: '
IN = .0254

def lens(pn, ratio, form, v, h, diag, src, A=None, B=None, nodal=None, notes=(), unv=(), shape=None, turn=None, exit=None, builtin=False, kind=None):
    """form: (a, b cm) or ((a, b), (a, b)); v / h: offset % as printed, one number for +- or (min, max); A, B in mm."""
    form = form if isinstance(form[0], tuple) else (form,); lo, hi = form[0], form[-1]; notes, unv = list(notes), list(unv)
    key = 'christie-lens-' + (shape or TWIN.get(pn, pn)); uhc = pn in TWIN or pn == '163-165103'  # ultra high contrast
    if nodal is None:
        each = [round(B / 1000 - b / 100, 4) for _, b in (lo, hi)]; nodal = sum(each) / 2
        if not 0 <= nodal <= length(key): notes.append('The throw formula puts the start of the beam outside the lens, so it is taken at the lens front.'); unv.append('Where the beam starts (taken at the lens front).'); nodal = 0; each = None
    else: each = [nodal, nodal]
    pair = lambda x: (x if isinstance(x, tuple) else (-x, x))
    (v0, v1), (h0, h1) = pair(v), pair(h)
    zoom = len(form) > 1
    out = {'id': (pn or 'built-in').lower(), 'name': f"{ratio}:1 {'UHC ' if uhc else ''}{kind or ('zoom' if zoom else 'fixed')}" + (f' · {pn}' if not builtin else ' (built in)'), 'throwMin': lo[0], 'throwMax': hi[0],
           'shiftVMin': v0 / 2, 'shiftVMax': v1 / 2, 'shiftHMin': h0 / 2, 'shiftHMax': h1 / 2}
    if v0 == v1 and h0 == h1: out['fixed'] = True
    if builtin: out['builtIn'] = True
    if diag: out['imageDiag'] = list(diag)
    info = {'kind': 'zoom' if zoom else 'fixed', 'l1': round(A / 1000, 4)}
    if pn in KG: info['weightKg'] = KG[pn]
    if each: info['nodal'] = each
    info['notes'] = [*([] if v0 == v1 != 0 else [f"Printed offset: V {v0:+g} / {v1:+g} %, H {h0:+g} / {h1:+g} % of half the image (the shift here is half of that, of the whole image)."]), *notes, 'Throw distances are +/- 5 %, offsets +/- 7 % (Christie).']
    if unv: info['unverified'] = unv
    info['source'] = src; out['info'] = info
    fit = {'protrusion': round(A / 1000, 4), 'nodal': round(nodal, 4)}
    if turn: fit['turnYaw'] = turn
    if exit: fit['exit'] = [round(x, 4) for x in exit]
    out['fit'] = fit
    if key in meshes: out['shape'] = {'barrel': [], 'mesh': key}
    elif not builtin: raise SystemExit('no mesh ' + key)
    return out

D = lambda lo, hi: (round(lo * IN, 3), round(hi * IN, 3))
STD = D(50, 500); FAR = D(80, 500)
def body(mesh, w, h, d, feet, mx, my): return {'width': w, 'height': h, 'depth': d, 'feet': feet, 'mountX': mx, 'mountY': my, 'mesh': mesh}
KORUS, HS, GS, JAZZ = (body('christie-korus', .535, .1935, .4159, .0215, 0, .094), body('christie-hs', .596, .203, .6769, .011, 0, .0974), body('christie-gs', .48, .178, .555, .0254, 0, .073), body('christie-jazz', .52, .1986, .5996, .0215, 0, .0976))
INSPIRE = body('christie-inspire', .48, .155, .4057, .02, 0, .0637)
CAPTIVA = body('christie-captiva', .3824, .0885, .3176, .026, .0945, .067)
M = body('christie-m', .525, .27, .617, 0, 0, .113); GRIF = body('christie-griffyn', .635, .38, .922, .065, 0, .152); ECL = body('christie-eclipse', .711, .627, 1.397, .051, -.057, .3905)
# the case height is measured from its lowest flat face; feet are what stands below it (from the shapes themselves)
for b in (KORUS, HS, GS, JAZZ, INSPIRE, CAPTIVA, M, GRIF, ECL):
    v = meshes[b['mesh']]; y = np.frombuffer(base64.b64decode(v['p']), dtype='<i2').reshape(-1, 3)[:, 1] * v['q']; b['feet'] = round(max(0, -float(y.min()) - b['height'] / 2), 4)

LTR = {k: PUB + v for k, v in {'korus': '020-104045-01-christie-lit-tech-ref-korus-series-ltr.pdf', 'hs2k': '020-103718-03-Christie-LIT-TECH-REF-HS-2K-LTR.pdf', 'hs4k': '020-103738-05-Christie-LIT-TECH-REF-HS-Series-4K-LTR.pdf',
    'jazz': '020-103861-06-Christie-LIT-TECH-REF-Jazz-Series-LTR.pdf', 'gs': '020-103715-04-Christie-LIT-TECH-REF-GS-Series-LTR.pdf', 'inspire': '020-103497-04-Christie-LIT-TECH-REF-Inspire-Series.pdf',
    '4k860': '020-103864-01-christie-lit-tech-ref-4k860-is-ltr.pdf', 'captiva': '020-103551-01-christie-lit-tech-ref-captiva-dwu500s-ltr.pdf', 'm': '020-103495-05-Christie-LIT-TECH-REF-M-Series-RGB-LTR.pdf',
    'griffyn': '020-103422-08-Christie-LIT-TECH-REF-Griffyn-Series-LTR.pdf', 'sapphire': '020-103991-02-christie-lit-tech-ref-sapphire-ltr.pdf'}.items()}
DWG = {k: PUB + v for k, v in {'gs': '020-001921-01-Christie-DWG-Line-DWU880-1100-1400-GS-REV07.zip', 'hs2k': '020-001922-01-christie-dwg-line-dwu23-19-15-hs-series-rev04.zip', 'captiva': '020-001923-01-christie-dwg-line-dwu500s.zip',
    'inspire': '020-001924-01-Christie-DWG-Line-DWU760-860-960-iS-Rev06.zip', '960st': '020-001925-01-Christie-DWG-Line-DWU960ST-iS-Rev05.zip', 'hs4k': '020-002065-01-christie-dwg-line-4k22-4k13-hs-series-rev04.zip',
    '4k860': '020-002118-01-christie-dwg-line-4k860-4k860a-is-rev04.zip', 'jazz': '020-002119-01-Christie-DWG-Line-DWU2400-1800-JS-4K2100-4K1600-JS-Rev04.zip', 'korus': '020-002157-01-Christie-DWG-Line-4K1000-4K1400-KS-REV04.zip'}.items()}
LOSS = lambda n: f'Christie: this lens loses {n} % of the brightness (not taken off the lumens here).'
OLD = 'Christie marks this lens as discontinued in its drawing.'
def zex(b, A): return -(b['depth'] / 2 + A)

def one_dlp(b, rows, src):
    out = []
    for pn, ratio, form, v, h, diag, A, B, *more in rows:
        kw = more[0] if more else {}
        if pn == '140-164102': kw = {'exit': (b['mountX'], b['mountY'] - b['height'] / 2 + .2226, zex(b, A / 1000)), 'kind': 'ultra short throw', **kw, 'notes': ['The beam leaves 223 mm above the lens mount.', LOSS(10)]}
        out.append(lens(pn, ratio, form, v, h, diag, src, A, B, **kw))
    return sorted(out, key=lambda l: l['throwMin'])

UPSIDE = 'The lens bends the beam: it leaves to the left of the lens mount, seen from behind the projector.'
def side_hs(b, A, a, v, h, src, nodal, extra, unv=()):  # 900-300413 on HS and Jazz: glass 169.8 mm to the side, its axis 69.7 mm behind the front
    return dict(pn='900-300413', ratio=f'{round(a, 2)}', form=(a, 0), v=v, h=h, diag=D(200, 600), src=src, A=A, nodal=nodal, turn=90, exit=(b['mountX'] - .1698, b['mountY'] - b['height'] / 2, zex(b, A / 1000) + .0697), kind='ultra short throw',
                notes=[UPSIDE, LOSS(35), *extra], unv=list(unv))

korus = one_dlp(KORUS, [
    ('140-164102', '0.34–0.37', ((.339, 24.2), (.371, 24.6)), 102, 48, FAR, 197.67, 255.57), ('140-166104', '0.5–0.65', ((.501, 14.3), (.651, 13.7)), 102, 48, STD, 108.51, 166.41), ('140-144100', '0.78–0.9', ((.78, 15), (.899, 15.5)), 102, 48, STD, 116.24, 174.14),
    ('140-159106', '0.9–1.3', ((.897, 16.4), (1.286, 16.1)), 102, 48, STD, 104.94, 162.84), ('140-165103', '1.25–2.0', ((1.24, 13.3), (1.98, 13.2)), 102, 48, STD, 78.16, 136.06), ('140-110103', '1.8–2.4', ((1.799, 12.5), (2.382, 11.8)), 120, 50, STD, 76.24, 134.14),
    ('140-111104', '2.4–4.8', ((2.395, 17), (4.75, 16)), 120, 50, STD, 110.45, 168.35), ('140-116109', '4.8–8.64', ((4.848, 22), (8.682, 21)), 120, 50, STD, 135.42, 193.32)], LTR['korus'])
jazz = one_dlp(JAZZ, [
    ('140-164102', '0.34–0.37', ((.339, 24.2), (.371, 24.6)), 120, 50, STD, 210.53, 280.7), ('140-144100', '0.78–0.9', ((.793, 16), (.952, 9)), 102, 48, STD, 126.1, 196.28), ('140-159106', '0.9–1.3', ((.917, 12.735), (1.318, 13.065)), 102, 48, STD, 117.79, 187.97),
    ('140-158105', '1.3–1.8', ((1.321, 9.861), (1.82, 10.576)), 102, 48, STD, 102.39, 172.57), ('140-109101', '1.44–1.8', ((1.49, -1), (1.862, -1)), 120, 50, STD, 103.86, 174.03, {'notes': [OLD]}), ('140-110103', '1.8–2.4', ((1.826, 12), (2.427, 9)), 120, 50, STD, 89.09, 159.27),
    ('140-111104', '2.4–4.8', ((2.331, 31), (4.734, 23)), 120, 50, STD, 123.3, 193.47), ('140-116109', '4.8–8.64', ((4.75, 32), (8.579, 27)), 120, 50, STD, 148.27, 218.45), ('140-145101', '8.64–12.96', ((8.627, 26), (12.976, 26)), 120, 50, FAR, 220.14, 290.32)], LTR['jazz'])
jazz.insert(1, lens(**side_hs(JAZZ, 322.09, .456, 120, 50, LTR['jazz'], .0165, ['Throw distance measured from the front of the glass.'])))
def hs(kind):
    k4 = kind == 'hs4k'; V = 140 if k4 else 120; src = LTR[kind]
    rows = [('140-144100', '0.65–0.75', ((.66, 9), (.77, 9)), 75 if k4 else 65, 31 if k4 else 30, STD, 76, 133), ('140-115108', '1.02–1.36', ((1.03, -1), (1.37, -1)), 40 if k4 else 27, 14 if k4 else 11, STD, .4, 60.4, {'notes': [OLD]}),
            ('140-109101', '1.2–1.5', ((1.24, -2), (1.55, -1)), V, 50, STD, 50.8, 110.7, {'notes': [OLD]}), ('140-110103', '1.5–2.0', ((1.52, 3), (2.02, 3)), V, 50, STD, 36, 96), ('140-111104', '2.0–4.0', ((1.95, 31), (3.94, 23)), V, 50, STD, 70.2, 130.2),
            ('140-116109', '4.0–7.2', ((3.95, 32), (7.14, 27)), V, 50, STD, 95.2, 155.1), ('140-145101', '7.2–10.8', ((7.18, 26), (10.8, 26)), V, 50, FAR, 167.1, 227)]
    rows += [('140-159106', '0.75–1.08', ((.76, 14.37), (1.1, 14.7)), 120, 44, STD, 64.6, 124.6), ('140-158105', '1.08–1.5', ((1.1, 11.5), (1.52, 12.21)), 80, 30, STD, 49.2, 109.2)] if k4 else [('140-114107', '0.84–1.02', ((.87, 1), (1.05, 1)), 27, 11, STD, 47, 107)]
    side = side_hs(HS, 269, .38, (-60, 120) if k4 else (-50, 100), (-8, 25) if k4 else (-4, 25), src, 0, ['The throw formula counts from the side feet and puts the start of the beam just outside the glass, so it is taken at the glass.'], ['Where the beam starts (taken at the front of the glass).'])
    return [lens(**side)] + one_dlp(HS, rows, src)
gs = one_dlp(GS, [
    ('140-143109', '0.65–0.75', ((.669, 11.82), (.773, 11.79)), 100, 30, STD, 58.3, 157.2), ('140-119102', '0.75–0.95', ((.761, 9.05), (.966, 9)), 100, 30, STD, 18.2, 117.1), ('140-101103', '0.95–1.22', ((.966, 7.94), (1.24, 8.1)), 100, 30, STD, 10.5, 109.4),
    ('140-131106', '1.22–1.52', ((1.236, 8.73), (1.543, 8.86)), 100, 30, STD, 29.8, 128.7), ('140-102104', '1.52–2.89', ((1.546, 6.98), (2.948, 7.74)), 100, 30, STD, 30.3, 129.2), ('140-107109', '2.9–5.5', ((2.822, 29.32), (5.362, 27.43)), 100, 30, STD, 58, 156.9)], LTR['gs'])
A16 = PUB + '020-102569-07-Christie-LIT-INST-SHT-A16-LensInstall.pdf'
gs = [lens('140-133108', '0.36', (.34, 8.38), (184, 184), (0, 0), D(120, 350), LTR['gs'], 272.1, nodal=-.0838, turn=180, exit=(0, -.007, zex(GS, .2721)), kind='ultra short throw (mirror)',
           notes=['The mirror sends the beam back over the projector: the lens side faces away from the screen.', f'Height of the image from the setup table of the lens sheet: {A16}'], unv=['The printed offset is only "fixed": the shift is worked out from the setup table.']),
      lens('900-300383', '0.37–0.4', ((.382, -5.19), (.413, -5.22)), 100, 20, D(200, 600), LTR['gs'], 282.6, nodal=.052, turn=90, exit=(-.1546, GS['mountY'] - GS['height'] / 2, zex(GS, .2826) + .0638), kind='ultra short throw', notes=[UPSIDE, 'Throw distance measured from the front of the glass.'])] + gs
def inspire(src, st=False):
    if st: return [lens('', '0.65–0.75', ((.67, 5.02), (.77, 5.02)), 110, 50, D(50, 300), src, 21.93, 89.62, shape='003-007197', builtin=True)]
    return [lens('', '1.25–2.0', ((1.28, 4.07), (2.03, 4.15)), 110, 50, D(60, 200), src, 26.13, 93.82, shape='003-007490', builtin=True)]
captiva = [lens('', '0.25', (.253, 0), (135.2, 135.2), (0, 0), D(130, 150), LTR['captiva'], 0, nodal=.2577, shape='none', builtin=True, kind='ultra short throw (mirror)',
                notes=['The side with the connectors faces the screen and is the front here. The mirror sits inside the case.'], unv=['The height of the image: Christie prints only "fixed", so it is taken as on a similar projector (67.6 % of the image height above the lens). Check it on site before you fix the mount.'])]

EST = GEO_NOTE + 'how far this lens stands out, and where its beam starts, come from product photos (about +/- 15 mm).'
def ils(rows, base, foot, p_off, src, b_, elbow):
    out = []
    for pn, ratio, form, v, h, diag, notes in rows:
        if elbow[0] == pn: A, kw = elbow[1], dict(nodal=elbow[4], turn=90, exit=(b_['mountX'] - elbow[2], b_['mountY'] - b_['height'] / 2, zex(b_, elbow[1] / 1000) + elbow[3]), kind='ultra short throw'); notes = [UPSIDE, *notes]
        else: A = length('christie-lens-' + TWIN.get(pn, pn)) * 1000 - 124 - p_off if p_off == 60 else length('christie-lens-' + TWIN.get(pn, pn)) * 1000 - 146 - p_off; kw = dict(B=A + foot)
        out.append(lens(pn, ratio, form, v, h, diag, src, A, notes=notes, unv=[EST], **kw))
    return sorted(out, key=lambda l: (l['throwMin'], l['id']))
def m_lenses(plus):
    r = (3840 ** 2 + (2400 if plus else 2160) ** 2) ** .5 / 3840
    T = [('118-131106', '0.37', (.381, -8.2), (128, 72), (124, 60), (475, 1484)), ('118-100110', '0.67', (.701, 17.1), (35, 12), (22, 9), (138, 1405)), ('118-132107', '0.67', (.701, 17.1), (35, 12), (22, 9), (138, 1405)), ('118-100117', '1.1', (1.141, 19.8), (128, 72), (114, 55), (254, 1346)),
         ('118-130105', '0.8–1.16', ((.863, 22.4), (1.244, 22.3)), (128, 72), (95, 43), (150, 1325)), ('118-133108', '0.8–1.16', ((.863, 22.4), (1.244, 22.3)), (110, 35), (100, 32), (150, 1325)), ('118-100111', '1.16–1.49', ((1.158, 19.9), (1.495, 20)), (128, 72), (82, 38), (188, 1275)),
         ('163-165103', '1.28–1.87', ((1.279, 17.6), (1.88, 17.5)), (128, 58), (90, 42), (500, 2500)), ('118-100112', '1.4–1.8', ((1.389, 34.1), (1.883, 15.1)), (128, 72), (114, 55), (216, 1706)), ('118-100113', '1.8–2.6', ((1.875, 12.2), (2.569, 12.2)), (128, 72), (114, 55), (150, 1325)),
         ('118-100114', '2.6–4.1', ((2.505, 40.6), (4.114, 39.5)), (128, 72), (114, 55), (213, 1714)), ('118-100115', '4.1–6.9', ((4.081, 43.6), (6.866, 43.1)), (128, 72), (114, 55), (168, 1940)), ('118-100116', '6.9–10.4', ((6.738, 60), (10.108, 59.5)), (128, 72), (114, 55), (110, 1150))]
    hood = {'118-100115': 'Needs a 185 mm lens hood extension (163-168106), not drawn.', '118-100116': 'Needs a 410 mm lens hood extension (163-167105), not drawn.'}
    rows = [(pn, n, f, *(k5 if plus else k4), (round(w[0] * r / 100, 2), round(w[1] * r / 100, 2)), ['The offsets depend on the boresight setup (Christie).'] + ([hood[pn]] if pn in hood else [])) for pn, n, f, k4, k5, w in T]
    return ils(rows, None, 52, 60, LTR['m'], M, ('118-131106', 155, .17, .074, .018))
def big_lenses(kind, b_):
    T = [('144-136101', '0.38', (.3864, -14.4), (-60, 85), (-35, 15), 1.4), ('144-110103', '0.72', (.7449, 24), 0, 0, 1.4), ('163-116109', '0.72', (.7449, 24), 0, 0, 1.4), ('144-111014', '0.9', (.9354, 24.2), 45, 15, 3.8), ('163-117100', '0.9', (.9354, 24.2), 45, 15, 3.8),
         ('144-129103', '1.13–1.66', ((1.129, 23.6), (1.67, 22.2)), 45, 20, 2.8), ('163-118101', '1.13–1.66', ((1.129, 23.6), (1.67, 22.2)), 45, 20, 2.8), ('144-130105', '1.45–2.17', ((1.449, 16.6), (2.195, 7.5)), 55, 20, 2.3), ('163-119102', '1.45–2.17', ((1.449, 16.6), (2.195, 7.5)), 55, 20, 2.3),
         ('144-131106', '1.95–3.26', ((1.951, 5.3), (3.318, -4.1)), 45, 30, 1.6), ('163-120103', '1.95–3.26', ((1.951, 5.3), (3.318, -4.1)), 45, 30, 1.6), ('144-107109', '2.71–3.89', ((2.734, 2.6), (3.945, -5.1)), 45, 15, 1.3), ('163-121105', '2.71–3.89', ((2.734, 2.6), (3.945, -5.1)), 45, 15, 1.3),
         ('144-108100', '3.89–5.43', ((3.942, 19), (5.553, 9.8)), 85, 25, 1.9), ('163-122106', '3.89–5.43', ((3.942, 19), (5.553, 9.8)), 85, 25, 1.9), ('144-109101', '4.98–7.69', ((5.031, 3.9), (7.86, -6.8)), 90, 40, 1.5)]
    if kind == 'eclipse': T = [t for t in T if t[0] in ('144-110103', '144-111014', '144-136101', '144-129103', '144-131106', '144-107109', '163-116109', '163-118101', '163-120103', '163-121105', '163-117100', '163-119102')]  # the list on its product page
    H = {'4k35': {'144-109101': 185}, 'sapphire': {'144-109101': 185}, '4k50': {'144-131106': 30, '163-120103': 30, '144-107109': 185, '163-121105': 185, '144-108100': 185, '163-122106': 185, '144-109101': 410}, 'eclipse': {}}[kind]
    rows = []
    for pn, n, f, v, h, dmin in T:
        notes = [f'Smallest image {dmin} m diagonal; Christie prints no largest one.'] + ([f'Needs a {H[pn]} mm lens hood extension, not drawn.'] if pn in H else []) + ([OLD.replace('drawing', 'throw sheet')] if pn == '163-116109' else [])
        if pn == '144-136101': notes += ['Brightness drops by up to 30 % with this lens (Christie), not taken off the lumens here.']
        if kind == 'eclipse': notes += ["Christie prints no throw sheet for the Eclipse G3: these are the Griffyn's figures for the same lens and chip width."]
        rows.append((pn, n, f, v, h, None, notes))
    r = ils(rows, None, 94, 80, LTR['sapphire' if kind == 'sapphire' else 'griffyn'], b_, ('144-136101', 182, .205, .084, .071))
    if kind == 'eclipse':
        for l in r: l['info']['unverified'].append("Throw ratio and shift on the Eclipse G3 (taken from the Griffyn's throw sheet).")
    return r

DRAWN = lambda k: ("Our own 3D shape, drawn from Christie's line drawings", DWG[k], [])
PHOTO = lambda src: ("Our own 3D shape, from the published size and Christie's product photos", src, [GEO_NOTE + 'width, depth and height are as published, the place of the lens and the details are read off photos (about +/- 10 mm).'])
UHDP = dict(res=(3840, 2400), native=(1920, 1200))
def standard_first(ls):
    """The first lens is what a new projector gets: the current zoom nearest to 1.6:1; the others follow from wide to long."""
    zooms = [l for l in ls if l['throwMax'] > l['throwMin'] and OLD not in l['info']['notes'] and 'UHC' not in l['name']]
    first = min(zooms or ls, key=lambda l: abs((l['throwMin'] + l['throwMax']) / 2 - 1.6)); return [first] + [l for l in ls if l is not first]
def model(name, series, group, iso, ansi, res, chip, lenses, b, sheet, geo, kg, size, note, native=None, clearance=None, unv=()):
    lum = iso or ansi; g, gs_, gu = geo
    m = {'id': 'christie-' + name.lower().replace(' ', '-').replace('+', 'plus-').replace('--', '-'), 'brand': 'Christie', 'model': name, 'series': series, 'group': group, 'lumens': lum, 'resX': res[0], 'resY': res[1]}
    if native: m['outputs'] = [{'name': 'pixel shifting on', 'resX': res[0], 'resY': res[1]}, {'name': 'native resolution', 'resX': native[0], 'resY': native[1]}]; m['native'] = list(native)
    m |= {'lenses': standard_first(lenses), 'source': PUB + sheet}
    if chip: m['chip'] = chip
    m['body'] = b
    if clearance: m['clearance'] = clearance
    m['info'] = {'weightKg': kg, 'size': size, 'note': (f"{note}. " + (f"{iso:,} ISO lumens, {ansi:,} ANSI lumens" if iso else f"{ansi:,} ANSI lumens (no ISO figure printed)")), 'geometry': g, 'geometrySource': gs_}
    if gu or unv: m['info']['unverified'] = [*gu, *unv]
    return m

ONE, THREE = '1-chip DLP laser', '3-chip DLP RGB laser'
KS, GSS, HSS, JS, IS = 'korus-series-data_sheet.pdf', 'gs-series-datasheet-dwu880-dwu1100-dwu1400.pdf', 'dwu19-hs-dwu23-hs-datasheet.pdf', 'jazz-series-data_sheet.pdf', 'Christie-Inspire-Series-data-sheet.pdf'
jc = {'left': .5, 'right': .5, 'back': .5, 'source': DWG['jazz'], 'note': 'For the air vents (line drawing).'}
gc = {'bottom': .019, 'source': DWG['gs'], 'note': 'Gap below the case for the air intake (line drawing).'}
ic = {'bottom': .015, 'source': PUB + '020-001933-04-Christie-LIT-GUID-SET-Inspire-Series.pdf', 'note': 'Gap between a ceiling mount and the intake vents in the bottom.'}
cc = {'left': .3, 'right': .3, 'bottom': .015, 'source': DWG['captiva'], 'note': 'For the air vents (line drawing).'}
ec = {'back': .5, 'source': PUB + '020-104012-03-Christie-LIT-GUID-SET-Eclipse-Gen3.pdf', 'note': 'Christie asks for 0.5 m on the exhaust side.', 'unverified': ['That the exhaust side is the back.']}
sz = lambda w, h, d: f'{w} × {h} × {d} mm (W × H × D, without lens and feet)'
gl = 'Eclipse / Griffyn / Sapphire / M · 3-chip'
G1, G3 = '1-chip DLP laser', '3-chip DLP RGB laser'
models = [
    *[model('Eclipse G3', 'Eclipse', G3, None, 30000, (4096, 2160), 1.38, big_lenses('eclipse', ECL), ECL, 'eclipse-g3-data-sheet.pdf', PHOTO(PUB + 'eclipse-g3-data-sheet.pdf'), 188, sz(711, 627, 1397), '6-chip DLP, RGB laser, separate chiller', clearance=ec,
            unv=["Chip size 1.38 inch: the sheet prints only 6DLP; it takes the same 4K ILS4 lenses as the Griffyn."])],
    model('Griffyn 4K50-RGB', 'Griffyn', G3, 50000, 44500, (4096, 2160), 1.38, big_lenses('4k50', GRIF), GRIF, 'Griffyn-4K50-RGB-data-sheet.pdf', PHOTO(PUB + 'Griffyn-4K50-RGB-data-sheet.pdf'), 89.3, sz(635, 380, 922), THREE + ', 3,800 W max'),
    model('Griffyn 4K35-RGB', 'Griffyn', G3, 36500, 32500, (4096, 2160), 1.38, big_lenses('4k35', GRIF), GRIF, 'Griffyn-4K35-RGB-data_sheet.pdf', PHOTO(PUB + 'Griffyn-4K35-RGB-data_sheet.pdf'), 81, sz(635, 380, 922), THREE + ', 2,800 W max'),
    model('Sapphire 4K40-RGBH', 'Sapphire', G3, 40950, 36400, (4096, 2160), 1.38, big_lenses('sapphire', GRIF), GRIF, 'sapphire-4k40-rgbh-datasheet.pdf', PHOTO(PUB + 'sapphire-4k40-rgbh-datasheet.pdf'), 92, sz(635, 380, 922), '3-chip DLP, RGB laser and laser phosphor, 4,000 W max', unv=['Chip size 1.38 inch: taken from the Griffyn, whose 4K lenses it shares.']),
    *[model(f'M 4K{p}{lm}-RGB', 'M RGB', G3, iso, ansi, (3840, 2400 if p else 2160), .96 if p else .95, m_lenses(bool(p)), M, f, PHOTO(PUB + f), kg, sz(525, 270, 617), THREE + f', {w}, Precision Pixel-Shifting', unv=['The sheet does not print the resolution of the chip without pixel shifting.'])
      for lm, iso, ansi, f, kg, w in ((25, 25300, 22500, 'M-4K25-RGB-datasheet.pdf', 41.7, '1,800 W'), (15, 15750, 14000, 'M-4K15-RGB-data_sheet.pdf', 38.1, '1,200 W max')) for p in ('+ ', '')],
    *[model(f'{n}-HS', 'HS', G1, iso, ansi, (1920, 1200), .96, hs('hs2k'), HS, f, DRAWN('hs2k'), 42, sz(596, 203, 677), f'{ONE}, {w:,} W') for n, iso, ansi, f, w in (('DWU23', 23650, 21000, HSS, 1604), ('DWU19', 19150, 17000, HSS, 1270), ('DWU15', 15750, 14000, 'dwu15-hs-datasheet.pdf', 1030))],
    *[model(f'{n}-HS', 'HS', G1, iso, ansi, (3840, 2160), .95, hs('hs4k'), HS, 'christie-4K13-4K22-HS-data-sheet.pdf', DRAWN('hs4k'), 43.5, sz(596, 203, 677), f'{ONE}, {w:,} W, pixel shifted 4K UHD', unv=['The sheet does not print the resolution of the chip without pixel shifting.']) for n, iso, ansi, w in (('4K22', 22500, 19000, 1553), ('4K13', 14800, 12500, 1030))],
    *[model(f'{n}-JS', 'Jazz', G1, iso, ansi, (3840, 2400) if k else (1920, 1200), .8, jazz, JAZZ, JS, DRAWN('jazz'), 29.4, sz(520, 199, 600), f'{ONE}, {w:,} W', native=(1920, 1200) if k else None, clearance=jc) for n, iso, ansi, w, k in (('DWU2400', 23750, 20000, 1290, 0), ('DWU1800', 17800, 15000, 930, 0), ('4K2100', 21350, 18000, 1340, 1), ('4K1600', 16600, 14000, 1020, 1))],
    *[model(f'{n}-KS', 'Korus', G1, iso, ansi, (3840, 2400), .8, korus, KORUS, KS, DRAWN('korus'), 17, sz(535, 194, 416), f'{ONE}, {w} W', native=(1920, 1200)) for n, iso, ansi, w in (('4K1400', 14250, 12000, 755), ('4K1000', 10050, 8500, 656))],
    *[model(f'{n}-GS', 'GS', G1, iso, ansi, (1920, 1200), .67, gs, GS, GSS, DRAWN('gs'), kg, sz(480, 178, 555), f'{ONE}, {w} W', clearance=gc) for n, iso, ansi, kg, w in (('DWU1400', 14250, 12000, 22.8, 985), ('DWU1100', 11850, 10000, 22.8, 800), ('DWU880', 9500, 8000, 19, 620))],
    model('4K860-iS', 'Inspire', G1, 8500, 7200, (3840, 2160), .65, inspire(LTR['4k860']), INSPIRE, '4k860-is-data_sheet.pdf', DRAWN('4k860'), 15, sz(480, 155, 406), f'{ONE}, 660 W', clearance=ic, unv=['The sheet does not print the resolution of the chip without pixel shifting.']),
    *[model(f'{n}-iS', 'Inspire', G1, iso, ansi, (1920, 1200), .67, inspire(LTR['inspire'], n.endswith('ST')), INSPIRE, IS, DRAWN('960st' if n.endswith('ST') else 'inspire'), kg, sz(480, 155, 406), f'{ONE}, {w}', clearance=ic) for n, iso, ansi, kg, w in (('DWU960', 9600, 8100, 14, '545 W'), ('DWU960ST', 9600, 8100, 13.7, '545 W, short throw'), ('DWU860', 8500, 7200, 14, '520 W'), ('DWU760', 7150, 6000, 13.5, '415 W'))],
    model('Captiva DWU500S', 'Captiva', G1, 5000, 4500, (1920, 1200), .67, captiva, CAPTIVA, 'captiva-dwu500s-data-sheet.pdf', DRAWN('captiva'), 5.8, sz(382, 88, 318), f'{ONE}, ultra short throw, 350 W', clearance=cc),
]
json.dump(models, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(models), 'models', sum(len(m['lenses']) for m in models), 'pairs')
