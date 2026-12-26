# Power, noise and the outlet each projector needs, read from Panasonic's public spec files into src/library/data/power.json.
# Used by the Technical report's power page. Run: python3 tools/library/sheet-power.py FOLDER (downloads the sheets there; needs pdftotext)
import json, os, re, subprocess, sys

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'library', 'data')
folder = sys.argv[1]
# Laid out in a way the text search can't follow: read by eye. PT-VW360: "Normal: 320W, Eco: 240W".
BY_EYE = {'PT-VW360': {'w': 320}}
num = lambda m: int(m.group(1).replace(',', '')) if m else None
out = {}
for m in json.load(open(os.path.join(DATA, 'panasonic.json'))):
    if not re.search(r'/\d+$', m['source']): continue  # no spec file of its own (PT-VMZ52)
    pdf = os.path.join(folder, os.path.basename(m['source']) + '.pdf'); txt = pdf[:-4] + '.txt'
    if not os.path.exists(pdf): subprocess.run(['curl', '-sfL', '-o', pdf, m['source']], check=True)
    if not os.path.exists(txt): subprocess.run(['pdftotext', '-layout', pdf, txt], check=True)
    lines = open(txt).read().split('\n')
    at = lambda word: next(i for i, l in enumerate(lines) if re.search(word, l, re.I))
    power, noise = '\n'.join(lines[at('power consumption'):][:4]), ' '.join(lines[at('operati(ng|on) noise'):][:3])
    outlet = re.search(r'outlet\s+supporting\s+(\d+)\s*A\s+is\s+required\s+when\s+using\s+the\s+projector\s+with\s+AC\s?200', ' '.join(lines))
    supply = lines[at(r'^\s*power supply')]
    row = {'w': num(re.search(r'([\d,]+)\s*W\b', power)), 'va': num(re.search(r'([\d,]+)\s*VA', power)), 'db': num(re.search(r'(\d+)\s*dB', noise)),
           'outlet': num(outlet), 'volts': '100–240 V' if '100' in supply else '200–240 V', **BY_EYE.get(m['model'], {})}
    assert row['w'] and row['w'] > 100 and row['db'], m['model']
    out[m['id']] = {k: v for k, v in row.items() if v is not None}
with open(os.path.join(DATA, 'power.json'), 'w') as f: f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in out.items()) + '\n}\n')
print(len(out), 'models')
