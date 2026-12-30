#!/usr/bin/env python3
"""Christie bodies and lenses -> public/library/christie-meshes.json (then data.py writes the specs).
The sheets come from Christie's public line drawings (zips named in data.py): dxf2seg.py / pdf2seg.py turn them into .npz.  Usage: build.py <folder with NN sheets as .npz> <out.json> [only]"""
import json, sys, time, functools, os
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import kit, korus, hs, gs, jazz, inspire, captiva, lenses, big
SEG = sys.argv[1]
def sheets(prefix): return functools.lru_cache(None)(lambda n, scale: kit.Sheet(f'{SEG}/{prefix}{n}.npz', scale))
JOBS = {'christie-captiva': captiva.body, 'christie-lens-003-007197': lambda: inspire.lens_st(), 'christie-inspire': lambda: inspire.body(), 'christie-lens-003-007490': lambda: inspire.lens_std(), 'christie-jazz': lambda: jazz.body(), 'christie-gs': lambda: gs.body(), 'christie-hs': lambda: hs.body(sheets('hd')), 'christie-korus': lambda: korus.body(sheets('ks')), 'christie-lens-140-164102': lambda: korus.ust(sheets('ks'))[0]}
for pn in korus.LENSES: JOBS[f'christie-lens-{pn}'] = functools.partial(lambda pn: korus.lens(sheets('ks'), pn), pn)
for pn in lenses.SIDE: JOBS[f'christie-lens-{pn}'] = functools.partial(lambda pn: lenses.lens(sheets, pn), pn)
JOBS |= {'christie-m': big.m_series, 'christie-griffyn': big.griffyn, 'christie-eclipse': big.eclipse, 'christie-lens-118-131106': lambda: big.ust(True), 'christie-lens-144-136101': lambda: big.ust(False)}
for pn in (*big.ILS1, *big.ILS4): JOBS[f'christie-lens-{pn}'] = functools.partial(big.ils, pn)
JOBS |= {'christie-lens-900-300413': lenses.ust_hs, 'christie-lens-900-300383': lenses.ust_gs, 'christie-lens-140-133108': lenses.mirror}
def run(k):
    t = time.time(); m = JOBS[k](); p, n = kit.pack(m); return k, p, n, [round(v, 1) for v in m.bounding_box()], len(m.decompose()), round(time.time() - t, 1)
if __name__ == '__main__':
    out, only = sys.argv[2], sys.argv[3:]
    old = json.load(open(out))['meshes'] if only and os.path.exists(out) else {}
    with ProcessPoolExecutor(2) as ex:
        for k, p, *info in ex.map(run, [k for k in JOBS if not only or any(o in k for o in only)]): old[k] = p; print(k, *info, flush=True)
    json.dump({'source': "Our own models, made from Christie's public line drawings and photos by tools/library/christie/", 'meshes': dict(sorted(old.items()))}, open(out, 'w'), separators=(',', ':'))
    print(os.path.getsize(out) // 1024, 'KB')
