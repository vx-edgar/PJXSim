#!/usr/bin/env python3
"""One DXF drawing sheet -> .npz of straight segments in sheet units, each with its layer.
Usage: dxf2seg.py sheet.dxf out.npz   (pip install ezdxf numpy)"""
import sys
import ezdxf, numpy as np
from ezdxf import path as P
from ezdxf.disassemble import recursive_decompose

SKIP = {'TEXT', 'MTEXT', 'DIMENSION', 'HATCH', 'VIEWPORT', 'POINT', 'SOLID', 'ATTRIB', 'IMAGE', 'OLE2FRAME'}

def main(src, out):
    doc = ezdxf.readfile(src)
    segs, layers, owner = [], [], []
    for layout in doc.layouts:
        for e in recursive_decompose(layout):
            if e.dxftype() in SKIP: continue
            try: v = np.array([(q.x, q.y) for q in P.make_path(e).flattening(0.02)])
            except Exception: continue  # an entity with no path (a light, a proxy) draws nothing
            if len(v) > 1:
                segs.append(np.hstack([v[:-1], v[1:]])); owner.append(np.full(len(v) - 1, len(layers))); layers.append(f'{e.dxf.layer}|{e.dxf.linetype}|{e.dxf.color}')
    s = np.vstack(segs)
    np.savez_compressed(out, s=s - np.tile(np.minimum(s[:, :2], s[:, 2:]).min(0), 2), e=np.concatenate(owner), l=np.array(layers))

main(*sys.argv[1:3])
