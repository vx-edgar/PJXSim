# Builds src/library/data/panasonic.json from:
#  - src/library/data/panasonic-sheets/*.json: facts read from Panasonic's public spec files (projector and lens), with the
#    file id of each sheet. Typed out from the sheets, checked against the text; unclear points are listed in "unverified".
#    optics.json there: chip sizes, and the F-numbers and focal lengths lenses.json does not have.
#  - src/library/data/panasonic-geometry.json: body and lens shapes measured from Panasonic's public STEP data
#    (tools/library/build-panasonic-geometry.mjs).
# Run: python3 tools/library/build-panasonic-library.py
import json, math, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = os.path.join(ROOT, 'src', 'library', 'data')
sheets = lambda n: json.load(open(os.path.join(D, 'panasonic-sheets', n)))
BODIES = sheets('bodies-3chip.json') + sheets('bodies-1chip.json')
LENSES = {l['lens']: l for l in sheets('lenses.json')}
OPTICS = sheets('optics.json')
GEO = json.load(open(os.path.join(D, 'panasonic-geometry.json')))['bodies']

# spec files that Panasonic serves from its media server; the rest from its partner file server
PIM = {'180747', '180746', '175188', '175191', '181381', '173259', '181375', '188205', '92681', '174109', '92641', '172882', '189484', '181059', '181060', '181058',
       '182568', '182566', '182569', '172455', '172437', '172435', '175316', '172433', '172427'}
def sheet_url(i): return i if i.startswith('http') else f'https://pim-api.connect.panasonic.com/mediaStream/{i}' if i in PIM else f'https://bizpartner.panasonic.net/public/ppr/file_view/{i}'

def series(model):
    m = model.replace('PT-', '')
    for pre, s in [('RQ50K', 'rq50k'), ('RQ45K', 'rq45k'), ('RZ44K', 'rq45k'), ('RQ35K', 'rq35k'), ('RZ34K', 'rq35k'), ('RQ25K', 'rq25k'), ('RZ24K', 'rq25k'),
                   ('RQ18K', 'rq25k'), ('RZ17K', 'rq25k'), ('RZ14K', 'rq25k'), ('HTQ20', 'htq20'), ('REQ', 'req15'), ('REZ', 'req15'), ('RQ7', 'rq7'), ('RQ6', 'rq7'),
                   ('RZ7L', 'rq7'), ('RZ6L', 'rq7'), ('MZ882', 'mz882'), ('MZ782', 'mz882'), ('MZ682', 'mz882'), ('MZ', 'mz20k'), ('FRQ', 'frq60'), ('FRZ55', 'frz55'), ('FRZ', 'frz60'),
                   ('VMQ', 'vmz82'), ('VMZ82', 'vmz82'), ('VMZ52', 'vmz82'), ('VMZ7ST', 'vmz7st'), ('VMZ6ST', 'vmz7st'), ('VMZ72', 'vmz82'), ('VMZ62', 'vmz82'), ('VMZ5ES', 'vmz5es'), ('VMZ', 'vmz61'), ('VMW', 'vmz61'),
                   ('LMZ', 'lmz460'), ('LMW', 'lmz460'), ('LMX', 'lmz460'), ('CMZ50', 'cmz50'), ('TMZ', 'tmz400'), ('TMW', 'tmz400'), ('TMX', 'tmz400')]:
        if m.startswith(pre): return s
    return None  # no 3D data published (PT-RZ990 series, PT-LB / LW / VW360 / VX430 / TW381R series): a box of the sheet's size

# Panasonic's own series names and groups, as on its projector lineup page (https://docs.connect.panasonic.com/projector/products/lineup/)
LINEUP = [('Large venue · 3-chip DLP', [('PT-RQ50K', ['RQ50K']), ('PT-RQ45K Series', ['RQ45K', 'RZ44K']), ('PT-RQ35K2 Series', ['RQ35K', 'RZ34K']),
                                         ('PT-RQ25K Series', ['RQ25K', 'RZ24K', 'RQ18K', 'RZ17K']), ('PT-RZ14K', ['RZ14K'])]),
          ('Large venue · 1-chip DLP', [('PT-HTQ20', ['HTQ20'])]),
          ('Installation · 1-chip DLP', [('PT-REQ15 Series', ['REQ']), ('PT-REZ15 Series', ['REZ']), ('PT-RQ7 Series', ['RQ7', 'RQ6', 'RZ7L', 'RZ6L']),
                                          ('PT-RZ990 Series', ['RZ990', 'RZ890', 'RZ790', 'RZ690']), ('PT-FRQ60 Series', ['FRQ']), ('PT-FRZ60 / FRZ50', ['FRZ60', 'FRZ50']), ('PT-FRZ55', ['FRZ55'])]),
          ('Installation · LCD', [('PT-MZ20K Series', ['MZ20K', 'MZ17K', 'MZ14K', 'MZ11K']), ('PT-MZ882 Series', ['MZ882', 'MZ782', 'MZ682'])]),
          ('Portable · LCD', [('PT-VMQ85 Series', ['VMQ']), ('PT-VMZ82 Series', ['VMZ82', 'VMZ72', 'VMZ62', 'VMZ52']),
                              ('PT-VMZ71 Series', ['VMZ71', 'VMZ61', 'VMZ51', 'VMZ5ES', 'VMZ41', 'VMW']), ('PT-VW360 Series', ['VW360', 'VX430']),
                              ('PT-LMZ460 Series', ['LMZ', 'LMW', 'LMX']), ('PT-LB426 Series', ['LB', 'LW'])]),
          ('Short throw · LCD', [('PT-VMZ7ST Series', ['VMZ7ST', 'VMZ6ST']), ('PT-TMZ400 Series', ['TMZ', 'TMW', 'TMX']), ('PT-TW381R Series', ['TW', 'TX'])]),
          ('Ultra short throw · LCD', [('PT-CMZ50', ['CMZ50'])])]
def outputs(x, y):  # every 3840-wide Panasonic shifts a 1920-wide chip about: its sheet gives both, as [QUAD PIXEL DRIVE] ON and OFF (PT-FRQ60 / FRQ50: only ON and the chip)
    if x != 3840: return {}
    return {'outputs': [{'name': 'Quad Pixel Drive on', 'resX': x, 'resY': y}, {'name': 'native resolution', 'resX': x // 2, 'resY': y // 2}], 'native': [x // 2, y // 2]}
def lineup(model):
    m = model.replace('PT-', '')
    for group, rows in LINEUP:
        for name, pres in rows:
            if any(m.startswith(p) for p in pres) and not (name == 'PT-VMZ71 Series' and m.endswith('ST')): return name, group
    raise ValueError(f'{model} is not on the lineup page')

# Recommended space around the body, from the "Notes on projector placement" drawing in each spec file (page given in
# `source`). Metres from the body faces; left / right as seen from behind; the lens side (front) is not given.
# Sheet figures: (left, right, back, top) in mm, read from the drawings: the front view's left wall is the projector's right.
CLEAR = [(('RQ50K', 'RQ35K', 'RZ34K', 'RZ990', 'RZ890', 'RZ790', 'RZ690', 'FRQ', 'FRZ'), (500, 500, 500, 100)),
         (('RQ45K', 'RZ44K'), (500, 200, 800, 100)),
         (('HTQ20', 'RQ25K', 'RZ24K', 'RQ18K', 'RZ17K', 'RZ14K'), (300, 200, 500, 100)),
         (('MZ882', 'MZ782', 'MZ682'), (500, 500, 1000, 100)), (('MZ',), (300, 300, 600, 100)), (('REQ', 'REZ'), (300, 300, 500, 100)), (('RQ7', 'RQ6', 'RZ7L', 'RZ6L'), (300, 300, 400, 100)),
         (('VMQ', 'VMZ', 'VMW', 'LMZ', 'LMW', 'LMX', 'TMZ', 'TMW', 'TMX'), (1000, 500, 500, 200)), (('CMZ50',), (500, 1000, 0, 0))]
CLEAR_PAGE = {'175188': 21, '175191': 21, '180746': 24, '180747': 24, '181381': 33, '191515': 13, '197266': 16, '197267': 16, '197268': 16, '197269': 16,
              '198042': 8, '198043': 8, '198044': 8, '202133': 8, '205483': 8, '207323': 24, '207343': 19, '207345': 19, '207346': 19, '207347': 19,
              '207780': 24, '207784': 24, '207785': 24, '210772': 26, '210773': 26, '210775': 26, '210777': 26, '210778': 26, '210779': 26, '212377': 24,
              '213172': 26, '213176': 26, '214122': 23, '214123': 23, '214124': 23, '214125': 23,
              '213571': 20, '213572': 20, '213573': 20, '181059': 20, '181060': 20, '181058': 20,
              '182568': 14, '182566': 14, '182569': 14, '172455': 14, '172437': 14, '172435': 14, '175316': 13, '210710': 14, '172433': 14, '172427': 14, '207046': 11, '207047': 11, '207048': 11,
              **{str(i): 12 for i in range(205195, 205202)}, **{str(i): 12 for i in range(207050, 207056)}}
def clearance(b):
    m = b['model'].replace('PT-', ''); sid = b.get('clearanceSheet', b['specFileId']); page = CLEAR_PAGE.get(sid)  # clearanceSheet: a sister model's sheet (same case)
    fig = next((f for pres, f in CLEAR if m.startswith(pres)), None)
    if not fig or not page: return None
    l, r, k, t = fig
    walls = fig[3] == 100 and fig not in ((500, 500, 500, 100), (500, 500, 1000, 100))  # these sheets also draw side and back walls no more than 100 mm above the projector
    if m.startswith('CMZ50'):  # ultra short throw: the screen side is the front; the sheet gives intake and exhaust sides and 1200 mm between projectors
        return {'left': l / 1000, 'right': r / 1000, 'back': 0, 'top': 0, 'source': f"{sheet_url(sid)}#page={page}",
                'note': 'For air intake (500 mm) and exhaust (1000 mm) (spec file, "Cautions when setting the projectors"). Two projectors side by side: at least 1200 mm apart, or a partition.',
                'unverified': ['Which side is intake and which is exhaust is read from the drawing; the sheet gives no figure for the back or the top.']}
    return {'left': l / 1000, 'right': r / 1000, 'back': k / 1000, 'top': t / 1000, 'source': f"{sheet_url(sid)}#page={page}",
            'note': 'For air intake and exhaust (spec file, "Notes on projector placement and operation"). Top: space to anything above, or between stacked projectors.'
                    + (' In a recess the side and back walls should be no more than 100 mm higher than the projector.' if walls else ''),
            'unverified': ['Read from the drawing: the sheet gives no figure for the lens side, and left / right are taken from the front view (its left wall is the projector\'s right).']}

def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def r3(v): return None if v is None else round(v, 4)
ANGLE = {'right': 0, 'up': 90, 'left': 180, 'down': -90}  # seen from behind the projector
DIRS = {'right': (1, 0), 'up': (0, 1), 'left': (-1, 0), 'down': (0, -1)}
TURN = {'right': (-90, 0), 'left': (90, 0), 'up': (0, 90), 'down': (0, -90)}  # yaw + = left, pitch + = up (model/hardware.ts)
def dir_name(d): return {(1, 0): 'right', (0, 1): 'up', (-1, 0): 'left', (0, -1): 'down'}[(d[0], d[1])]
def rot(p, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]

def geo_for(sid, lens):  # this body's measured entries for a lens: {'': entry} or {'up': entry, ...}
    if not sid: return {}
    key = lens.replace('ET-', '')
    out = {}
    for k, v in GEO[sid]['lenses'].items():
        base = re.sub(r'\(.*\)|!|_SRF', '', k)
        if base == key: out[''] = v
        elif base.startswith(key + '_') and v.get('bent'): out[dir_name(v['bent']['dir'])] = v
    return out

def any_geo(lens):  # the lens's shape from any body (a lens's own shape is the same everywhere)
    for sid in GEO:
        g = geo_for(sid, lens)
        if g: return g
    return {}

def lens_len(info):  # the lens's own length (sheet size D), else a generous 0.4 m
    m = re.search(r'×\s*([\d.]+)\s*mm', info.get('size') or '')
    return float(m.group(1)) / 1000 if m else 0.4

def mm_txt(n): return f"{round(n * 1000)} mm"

def nodal_of(f):
    if not f: return None
    if 'fixed' in f: return [r3(-f['fixed'][1])] * 2
    if 'wide' in f and 'tele' in f: return [r3(-f['wide'][1]), r3(-f['tele'][1])]
    return None

def mirror_offset(l):  # mirror lenses: L2 = L1 + x, the lens tip is x behind the mirror surface (seen from the screen)
    txt = ' '.join(str(l.get(k) or '') for k in ('l1Note', 'l2Formula', 'formulaFrom'))
    if 'mirror' not in txt.lower(): return None
    m = re.search(r'L2\s*=\s*L1\s*\+\s*([\d.]+)', txt)
    return float(m.group(1)) if m else None

def cut_of(text):  # "full vertical ±aV only at horizontal 0; at full horizontal ±bH the vertical range is limited to ±cV"
    m = re.search(r'full vertical ±([\d.]+)V only at horizontal 0; at full horizontal ±([\d.]+)H the vertical range is limited to ±([\d.]+)V', text or '')
    if not m: return {}
    a, b, c = map(float, m.groups())
    return {'shiftCutH': round(b * 100, 1), 'shiftCutV': round((a - c) * 100, 1)}

LIMIT = re.compile(r'cannot|can not|not support|not be used|only on|handle|bracket|attachment|remove|must|fixed|vibration|not possible', re.I)
def lens_info(name, bl, body):
    L = LENSES.get(name, {})
    O = L if L.get('focalMm') else OPTICS['builtIn'].get(body['model'], {}) if name == 'Built-in lens' else OPTICS['lenses'].get(name, {})
    fmt = lambda v, u='': None if not v else (f'{v[0]}{u}' if len(v) == 1 or v[0] == v[1] else f'{v[0]}–{v[1]}{u}')
    dims = L.get('dimsMm') or {}
    size = (f"{dims['w']} × {dims['h']} × {dims['d']} mm (W × H × D)" if dims.get('w') and dims.get('h') and dims.get('d') else
            f"⌀{dims['diameter']} × {dims['length']} mm" if dims.get('diameter') and dims.get('length') else None)
    notes = [n for n in (L.get('notes') or []) if LIMIT.search(n) and not n.lower().startswith('weight')][:4]
    notes += [n for n in (bl.get('notes') or []) if n not in notes][:3]
    # the sheets' own boilerplate ("Please use the lens only on the specified projector") says nothing about this pair
    notes = [re.sub(r'^(\*|NOTE:|Note:)\s*', '', n) for n in notes if 'only on the specified' not in n]
    unv = list(bl.get('unverified') or []) + list(L.get('unverified') or [])
    kind = L.get('type')
    info = {'kind': kind, 'focal': fmt(O.get('focalMm'), ' mm'), 'fNumber': fmt(O.get('fNumber')), 'zoom': L.get('zoom'), 'focus': L.get('focus'),
            'weightKg': L.get('weightKg'), 'size': size, 'l1': bl.get('l1'), 'nodal': nodal_of(bl.get('formula')), 'notes': notes,
            'unverified': unv[:4], 'source': sheet_url(L['specFileId']) if L.get('specFileId') else O.get('source') or sheet_url(body['specFileId'])}
    if bl.get('shiftCut') and not cut_of(bl['shiftCut']): info['notes'].append('Lens shift area: ' + bl['shiftCut'])
    return {k: v for k, v in info.items() if v not in (None, [], '')}

# Lenses whose projector sheet defers to the lens sheet: throw from the lens sheet; shift read from the lens sheet's figure.
OVERRIDE = {('PT-RQ50K', 'ET-D3QW200'): {'shiftV': [-8, 50], 'shiftH': [0, 17], 'l1': 0.312,
  'notes': ['Shift with the RQ50K handle fitted; vertical -50 % to +50 % with the handle removed (see the lens sheet).'],
  'unverified': ['Shift limits read from the lens sheet figure (0.17 H, 0.5 V, 0.08 V), not from a table.']}}

# Lenses Panasonic publishes no 3D file for. ALIKE: the drawing is the same as that of a lens with a 3D file.
# DRAWN: modelled from the drawing by tools/library/drawn-lenses.mjs. BENT: such a lens that turns the beam; `dir` is its
# standard state seen from behind, `reach` lens axis to the front glass, `depth` case front to the centre of the glass (L2), in m.
ALIKE = {'ET-EMS650': 'ET-EMS600', 'ET-EMT750': 'ET-EMT700', 'ET-EMT850': 'ET-EMT800', 'ET-DLE020G': 'ET-DLE020'}
DRAWN = {'ET-C1T700': 'pana-lens-c1t700', 'ET-C1T800': 'pana-lens-c1t700', 'ET-C1T900': 'pana-lens-c1t900', 'ET-C1U090': 'pana-lens-c1u090'}
BENT = {'ET-C1U090': {'dir': 'left', 'reach': 0.286, 'depth': 0.097}}

models = []
MIRROR = {bl['lens']: mirror_offset(bl) for b in BODIES for bl in b['lenses'] if mirror_offset(bl) is not None}
for b in BODIES:
    sid = series(b['model']); g = GEO.get(sid) if sid else None
    W, H, Dd = (b['dims'].get('w'), b['dims'].get('h') or b['dims'].get('hWithFeet'), b['dims'].get('d'))
    size_txt = f"{W} × {H} × {Dd} mm" + (f" ({b['dims']['note']})" if b['dims'].get('note') else '')
    if g:
        gw, gh, gd = [v / 1000 for v in g['size']]
        body = {'width': gw, 'height': gh, 'depth': gd, 'feet': g['feet'] / 1000, 'mountX': g['mount']['x'] / 1000, 'mountY': g['mount']['y'] / 1000, 'mesh': g['mesh']}
        geometry = "3D shape modelled from the sheet's drawing, depths from Panasonic's STEP CAD file" if sid == 'rq50k' else "3D shape simplified from Panasonic's STEP CAD file"; geo_src = g['zip']
    else:
        hh = (b['dims'].get('h') or b['dims'].get('hWithFeet') or 200) / 1000
        box = b.get('box') or {}  # lens axis read from the sheet's drawing, when it is off centre
        body = {'width': W / 1000, 'height': hh, 'depth': 0.538 if re.match(r'PT-RZ[6-9]90', b['model']) else Dd / 1000,  # the case without the supplied lens (sheet: L model depth)
                'mountX': box.get('mountX', 0), 'mountY': box.get('mountY', hh / 2)}
        if b['dims'].get('h') and b['dims'].get('hWithFeet'): body['feet'] = round((b['dims']['hWithFeet'] - b['dims']['h']) / 1000, 4)
        rz = re.match(r'PT-RZ[6-9]90', b['model'])
        if rz: body['mountY'] = 0.1155  # lens axis above the feet, printed on the drawing
        body['mesh'] = 'pana-rz990' if rz else 'pana-' + box['mesh']  # our own solids: tools/library/panasonic/drawn.py
        geometry = "No 3D data published: modelled from the sheet's drawing" + (' (the back is not drawn; the terminals are put on the side opposite the filter, not verified)' if rz else ' (one side is not drawn)'); geo_src = None
    lenses = []
    for bl in b['lenses']:
        name = bl['lens']
        if (b['model'], name) in OVERRIDE:
            o = OVERRIDE[(b['model'], name)]; bl = {**bl, **{k: v for k, v in o.items() if k not in ('notes', 'unverified')}}
            bl['notes'] = o['notes']; bl['unverified'] = o['unverified']
        if bl.get('throwMin') is None:
            t = next((t for t in LENSES.get(name, {}).get('throwByBody') or [] if t['body'] == b['model']), None)
            if t: bl = {**bl, 'throwMin': t['throwMin'], 'throwMax': t['throwMax']}
        if bl.get('throwMin') is None and not (bl['lens'] == 'Built-in lens'): continue  # fisheye: no throw ratio, not a pinhole lens
        tmin, tmax = bl.get('throwMin'), bl.get('throwMax') or bl.get('throwMin')
        if name == 'Built-in lens' and b.get('builtInLens'): tmin, tmax = b['builtInLens']['throwMin'], b['builtInLens']['throwMax']
        sv, sh = bl.get('shiftV') or [0, 0], bl.get('shiftH') or [0, 0]
        spec = {'name': name, 'throwMin': tmin, 'throwMax': tmax, 'shiftVMin': sv[0], 'shiftVMax': sv[1], 'shiftHMin': sh[0], 'shiftHMax': sh[1], **cut_of(bl.get('shiftCut'))}
        if tmin == tmax: spec['fixed'] = True
        ss = b.get('screenSize') or {}; rng = (ss.get('lenses') or {}).get(name) or ss.get('in')
        if rng: spec['imageDiag'] = [round(rng[0] * 0.0254, 3), round(rng[1] * 0.0254, 3)]  # maker's smallest / largest image (diagonal, m)
        info = lens_info(name, bl, b)
        if bl.get('fit'):  # the sheet's own beam start (mirror inside the body)
            info['nodal'] = [bl['fit']['nodal']] * 2; info.setdefault('notes', []).insert(0, bl['fit']['note'])
        nod = info.get('nodal')
        if nod and not bl.get('fit') and not all(-0.03 <= n <= lens_len(info) for n in nod):  # a curve-fit intercept outside the glass is no beam start
            info.setdefault('unverified', []).insert(0, f"The throw formula's offset puts the beam start {', '.join(mm_txt(n) for n in nod)} from the lens front, outside the lens, so it is not used: beam start taken at the lens front.")
            info['nodal'] = nod = None
        nodal = sum(nod) / 2 if nod else 0  # shortcut: one beam start for the whole zoom (wide and tele differ by a few cm), mean of the two
        if not nod: info.setdefault('unverified', []).insert(0, 'Beam start not published: taken at the lens front')
        variants = [('', None)]
        own = geo_for(sid, name); shared = own or any_geo(ALIKE.get(name, name))
        bent = {k: v for k, v in shared.items() if k} or ({'': shared['']} if shared.get('') and shared[''].get('bent') else {})
        plan = BENT.get(name)
        if bent or plan: variants = [(d, None) for d in ('up', 'down', 'left', 'right')]
        mo = mirror_offset(bl)
        if mo is None: mo = MIRROR.get(name)  # the sheet for this body doesn't say: the same lens is a mirror lens on another body
        for d, _ in variants:
            v = dict(spec); v['info'] = json.loads(json.dumps(info))
            if name == 'Built-in lens':
                v['builtIn'] = True
                if bl.get('fit'): v['fit'] = {'protrusion': bl['fit']['protrusion'], 'nodal': r3(nodal)}
                elif g: v['fit'] = {'protrusion': g['lenses']['Built-in lens']['protrusion'] / 1000, 'nodal': r3(nodal)}
                elif bl.get('l1') is not None: v['fit'] = {'protrusion': bl['l1'], 'nodal': r3(nodal)}
                if not g and bl.get('l1') is not None:  # box body: its lens modelled from the drawing (drawn-lenses.mjs)
                    v['shape'] = {'barrel': [], 'mesh': f"pana-lens-{b['box']['mesh']}"}
                    v['info'].setdefault('notes', []).append('No 3D file: the body and the lens are modelled from the drawing in the spec file.')
                v['id'] = slug(name); lenses.append(v); continue
            if d: v['name'] = f'{name} · beam {d}'
            if d and plan: src, meas, roll = {'mesh': DRAWN[name]}, None, (ANGLE[d] - ANGLE[plan['dir']] + 180) % 360 - 180
            elif d:
                # the shape: this direction's own file, else one direction turned about the lens axis
                src_dir = d if d in bent else next(iter(bent))
                src = bent[src_dir]; roll = (ANGLE[d] - ANGLE[dir_name(src['bent']['dir'])] + 180) % 360 - 180
                meas = own.get(d) or own.get(src_dir) or (own.get('') if own.get('') and own[''].get('bent') else None)
            else:
                src = shared.get('') or ({'mesh': DRAWN[name]} if name in DRAWN else None); roll = 0; meas = own.get('')
            prot = (meas or {}).get('protrusion')
            prot = prot / 1000 if prot is not None else (bl.get('l1') if bl.get('l1') is not None else None)
            if prot is None and (src or {}).get('protrusion') is not None:  # no L1 for this pair: the same lens measured on another body
                prot = src['protrusion'] / 1000
                v['info'].setdefault('unverified', []).append('Protrusion on this projector not published: taken from the same lens on another Panasonic body.')
            if prot is not None:
                fit = {'protrusion': round(prot, 4), 'nodal': r3(nodal)}
                front = [body['mountX'], body['mountY'] - body['height'] / 2, -body['depth'] / 2 - prot]
                if d:
                    yaw, pitch = TURN[d]
                    if yaw: fit['turnYaw'] = yaw
                    if pitch: fit['turnPitch'] = pitch
                    e = rot([DIRS[plan['dir']][0] * plan['reach'] * 1000, 0, (prot - plan['depth']) * 1000] if plan else src['bent']['exit'], roll)
                    fit['exit'] = [round(front[0] + e[0] / 1000, 4), round(front[1] + e[1] / 1000, 4), round(front[2] + e[2] / 1000, 4)]
                elif mo is not None:  # mirror: the beam leaves backwards over the case, from the mirror inside the lens head
                    ring = (src or {}).get('ring', {}).get('c', [0, 0])
                    up = (ring[1] - (GEO[sid]['mount']['y'] - GEO[sid]['size'][1] / 2)) / 1000 if g else 0  # box bodies: no 3D file, mirror on the lens axis
                    fit['turnYaw'] = 180
                    fit['exit'] = [round(front[0], 4), round(front[1] + up, 4), round(front[2] + mo, 4)]
                    v['info'].setdefault('notes', []).insert(0, f'Mirror lens: the beam leaves backwards over the projector from a mirror {round(mo * 1000)} mm behind the lens tip.')
                v['fit'] = fit
                if src: v['shape'] = {'barrel': [], 'mesh': src['mesh'], **({'meshRoll': roll} if roll else {})}
                else:  # no 3D file of this lens at all: a plain barrel, as wide as the sheet's lens size, out to the protrusion
                    m = re.match(r'([\d.]+)\s*×\s*([\d.]+)', v['info'].get('size') or '')
                    v['shape'] = {'barrel': [[round(min(float(m.group(1)), float(m.group(2))) / 1000 * 0.9 if m else 0.12, 3), round(prot, 4)]]}
                if plan: v['info'].setdefault('notes', []).insert(0, 'Bent lens: it leaves the factory with the beam to the left and turns by 90 or 180 degrees.')
                if meas is None: v['info'].setdefault('notes', []).append('No 3D file for this lens on this projector: protrusion from the sheet\'s L1, ' + (f'shape of the {ALIKE[name]}, which has the same drawing.' if name in ALIKE else 'shape modelled from the drawing in its spec file.' if name in DRAWN else 'shape from the same lens on another Panasonic body.' if src else 'drawn as a plain barrel of the sheet\'s lens size.'))
            v['id'] = slug(v['name'])
            lenses.append(v)
    if not lenses: continue
    # The lens a new projector gets: a plain zoom (no periscope variant) that covers 2:1, else the first plain lens; the rest keep sheet order.
    plain = [l for l in lenses if '·' not in l['name']] or lenses
    first = next((l for l in plain if l['throwMin'] < l['throwMax'] and l['throwMin'] <= 2 <= l['throwMax']), plain[0])
    lenses.remove(first); lenses.insert(0, first)
    sname, sgroup = lineup(b['model'])
    models.append({'id': slug('Panasonic-' + b['model']), 'brand': 'Panasonic', 'model': b['model'], 'series': sname, 'group': sgroup, 'lumens': b['lumens'], 'resX': b['resX'], 'resY': b['resY'], **outputs(b['resX'], b['resY']),
                   'lenses': lenses, 'source': sheet_url(b['specFileId']), **({'chip': c} if (c := OPTICS['chips'].get(b['model'])) else {}), 'body': body, **({'clearance': c} if (c := clearance(b)) else {}),
                   'info': {'weightKg': b.get('weightKg'), 'size': size_txt, 'note': b.get('chip'), 'geometry': geometry, **({'geometrySource': geo_src} if geo_src else {}), 'unverified': (b.get('unverified') or [])[:3]}})

ORDER = [name for _, rows in LINEUP for name, _ in rows]
models.sort(key=lambda m: ORDER.index(m['series']))  # the lineup page's order, so each series is one block in the library
models.sort(key=lambda m: m['model'] != 'PT-RQ50K')  # the flagship first: the preset wizard's default projector
json.dump(models, open(os.path.join(D, 'panasonic.json'), 'w'), indent=1, ensure_ascii=False)
print(len(models), 'models', sum(len(m['lenses']) for m in models), 'lenses')
