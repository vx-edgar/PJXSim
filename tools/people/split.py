"""Splits the people GLBs into a mesh (.glb, no picture) and its picture, for public/library/people/.
The app loads pictures itself: a GLB's built-in picture needs blob: addresses, which some pages the app runs in refuse.
Usage: python3 split.py <folder with near/ mid/ far/> <public/library/people>"""
import json, struct, sys, pathlib
src, out = map(pathlib.Path, sys.argv[1:3])
for f in sorted(src.glob('[nmf][eia][adr]*/*.glb')):
    if f.parent.name not in ('near', 'mid', 'far'): continue
    d = f.read_bytes(); n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n]); body = d[28 + n:]
    im = j['images'][0]; views = j['bufferViews']; at = im['bufferView']; new = b''
    part = lambda v: body[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    pic = part(views[at])
    for i, v in enumerate(views):
        if i != at: b = part(v); v['byteOffset'] = len(new); new += b + b'\0' * (-len(b) % 4)
    views.pop(at); body = new
    for a in j['accessors']: a['bufferView'] -= a['bufferView'] > at
    for k in ('images', 'textures', 'materials', 'extensionsUsed', 'extensionsRequired', 'samplers'): j.pop(k, None)
    j['meshes'][0]['primitives'][0].pop('material', None)
    j['buffers'] = [{'byteLength': len(body)}]
    h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    dst = out / f.parent.name; dst.mkdir(parents=True, exist_ok=True)
    (dst / f.name).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(body)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(body), b'BIN\0') + body)
    (dst / f.stem).with_suffix('.webp' if 'webp' in im['mimeType'] else '.jpg').write_bytes(pic)
