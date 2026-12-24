# Reads the "Screen size" row of each Panasonic spec file (text from `pdftotext -layout`) into the sheet entries:
# screenSize = {in: [min, max] diagonal in inches, lenses: {lens: [min, max]}, text: the row as printed}.
# Run: python3 tools/library/sheet-screen-sizes.py <folder of <specFileId>.txt>   (writes src/library/data/panasonic-sheets/bodies-*.json)
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SHEETS = os.path.join(ROOT, 'src', 'library', 'data', 'panasonic-sheets')
RANGE = re.compile(r'(\d+)\s*[-–]\s*(\d+)\s*(?:in\b|inches)')
LENS = re.compile(r'ET-[A-Z0-9]+')
# REQ / REZ sheets give the size only "with standard lens (C1S600)"; their distance tables leave these sizes out ("-")
TABLE = {'ET-C1U090': [100, 1000], 'ET-C1U100': [100, 1000], 'ET-C1U200': [100, 500]}

def row(text):  # the Screen size row and its continuation lines (until the next labelled row)
    lines = text.splitlines()
    for i, l in enumerate(lines):
        if re.match(r'\s{0,8}Screen size', l):
            out = [l]
            for m in lines[i + 1:]:
                if not m.strip() or re.match(r'\s{0,8}\S', m) and not m.strip().startswith(('[', '(', 'ET', 'E T', '1.', '2.', '3.', '5.')): break
                out.append(m)
            return ' '.join(re.sub(r'^\s*Screen size\s*(\(diagonal\)|\[diagonal\])?', '', x).strip() for x in out).strip()
    return None

def parse(t):
    t = re.sub(r'E[\s\x07]+T[-‑]', 'ET-', t).replace('‑', '-').replace('ET- ', 'ET-')
    default, lenses = None, {}
    parts = list(RANGE.finditer(t))
    for k, m in enumerate(parts):
        tail = t[m.end(): parts[k + 1].start() if k + 1 < len(parts) else len(t)]
        rng = [int(m.group(1)), int(m.group(2))]
        names = LENS.findall(tail) if 'with' in tail and 'standard lens' not in tail else []
        if not names: default = default or rng
        for n in names: lenses[n] = rng
    if default is None and parts:  # every range names its lenses: the first (widest list) stands for the rest
        default = [int(parts[0].group(1)), int(parts[0].group(2))]
    return default, lenses

if __name__ == '__main__':
    folder = sys.argv[1]
    for f in ('bodies-3chip.json', 'bodies-1chip.json'):
        P = os.path.join(SHEETS, f); bodies = json.load(open(P))
        for b in bodies:
            src = os.path.join(folder, f"{b['specFileId']}.txt")
            if not os.path.exists(src): print('no text for', b['model']); continue
            t = row(open(src, encoding='utf-8').read())
            if not t: print('no screen size row for', b['model']); continue
            d, lz = parse(t)
            if 'standard lens' in t: lz = {**{n: r for n, r in TABLE.items() if any(l['lens'] == n for l in b['lenses'])}, **lz}
            b['screenSize'] = {'in': d, **({'lenses': lz} if lz else {}), 'text': re.sub(r'\s+', ' ', t)}
            print(b['model'], d, lz)
        json.dump(bodies, open(P, 'w'), indent=1, ensure_ascii=False)
