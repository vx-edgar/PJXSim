// A minimal binary FBX 7.4 writer: one mesh model + lambert material per item, nested under null models for the
// groups, display layers as FBX display layers; Y up, 1 unit = 1 metre.
// Binary, not ASCII, because Blender reads only binary FBX. Layout per the FBX binary format as Blender's writer emits it.
import type { ExportMesh, GroupNode } from './formats';

type Prop = number | bigint | string | boolean | Float64Array | Int32Array | Uint8Array | { int: number } | { double: number };
interface Node { name: string; props: Prop[]; kids?: Node[] }
const N = (name: string, props: Prop[] = [], kids?: Node[]): Node => ({ name, props, kids });
const P = (name: string, type: string, label: string, flags: string, ...v: Prop[]) => N('P', [name, type, label, flags, ...v]);

const enc = new TextEncoder();
const FILE_ID = new Uint8Array([0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1]);
const FOOT_ID = new Uint8Array([0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e]);
const FOOT_MAGIC = new Uint8Array([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b]);
const VERSION = 7400;

class Buf {
  a = new Uint8Array(1 << 16); n = 0; v = new DataView(this.a.buffer);
  room(k: number) { if (this.n + k <= this.a.length) return; const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; this.v = new DataView(b.buffer); }
  u8(x: number) { this.room(1); this.a[this.n++] = x; }
  u32(x: number) { this.room(4); this.v.setUint32(this.n, x, true); this.n += 4; }
  bytes(b: Uint8Array) { this.room(b.length); this.a.set(b, this.n); this.n += b.length; }
}

function prop(b: Buf, p: Prop) {
  const arr = (code: string, x: Float64Array | Int32Array) => { b.u8(code.charCodeAt(0)); b.u32(x.length); b.u32(0); b.u32(x.byteLength); b.bytes(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)); };
  if (typeof p === 'string') { const s = enc.encode(p); b.u8(83); b.u32(s.length); b.bytes(s); } // S
  else if (typeof p === 'boolean') { b.u8(67); b.u8(p ? 1 : 0); } // C
  else if (typeof p === 'bigint') { b.u8(76); b.room(8); b.v.setBigInt64(b.n, p, true); b.n += 8; } // L
  else if (typeof p === 'number') { b.u8(73); b.room(4); b.v.setInt32(b.n, p, true); b.n += 4; } // I
  else if (p instanceof Float64Array) arr('d', p);
  else if (p instanceof Int32Array) arr('i', p);
  else if (p instanceof Uint8Array) { b.u8(82); b.u32(p.length); b.bytes(p); } // R
  else if ('double' in p) { b.u8(68); b.room(8); b.v.setFloat64(b.n, p.double, true); b.n += 8; }
  else { b.u8(73); b.room(4); b.v.setInt32(b.n, p.int, true); b.n += 4; }
}

function node(b: Buf, x: Node) {
  const at = b.n;
  b.u32(0); b.u32(x.props.length); b.u32(0);
  const name = enc.encode(x.name); b.u8(name.length); b.bytes(name);
  const p0 = b.n;
  for (const p of x.props) prop(b, p);
  b.v.setUint32(at + 8, b.n - p0, true);
  if (x.kids?.length || !x.props.length) { for (const k of x.kids ?? []) node(b, k); b.bytes(new Uint8Array(13)); }
  b.v.setUint32(at, b.n, true);
}

const D = (x: number) => ({ double: x });

export function writeFbx(meshes: ExportMesh[], names: string[], tree: GroupNode): Uint8Array {
  let id = 1000000n;
  const objects: Node[] = [], links: Node[] = [], parentOf = new Map<number, bigint>(), layers = new Map<string, bigint>();
  const onLayer = (model: bigint, l?: string) => {
    if (!l || l === 'Default') return;
    if (!layers.has(l)) {
      const lid = id++; layers.set(l, lid);
      objects.push(N('CollectionExclusive', [lid, `${l}\x00\x01DisplayLayer`, 'DisplayLayer'], [N('Properties70', [], [P('Color', 'ColorRGB', 'Color', '', D(0.8), D(0.8), D(0.8)), P('Show', 'bool', '', '', 1), P('Freeze', 'bool', '', '', 0), P('LODBox', 'bool', '', '', 0)])]));
    }
    links.push(N('C', ['OO', model, layers.get(l)!]));
  };
  const groups = (t: GroupNode, parent: bigint) => {
    for (const i of t.items) parentOf.set(i, parent);
    for (const g of t.groups) {
      const mid = id++, aid = id++;
      objects.push(N('NodeAttribute', [aid, '\x00\x01NodeAttribute', 'Null'], [N('TypeFlags', ['Null'])]),
        N('Model', [mid, `${g.name}\x00\x01Model`, 'Null'], [N('Version', [232]), N('Properties70', [], []), N('Shading', [true]), N('Culling', ['CullingOff'])]));
      links.push(N('C', ['OO', mid, parent]), N('C', ['OO', aid, mid]));
      onLayer(mid, g.layer);
      groups(g, mid);
    }
  };
  groups(tree, 0n);
  meshes.forEach((m, i) => {
    const gid = id++, mid = id++, matId = id++;
    const poly = new Int32Array(m.indices.length), nrm = new Float64Array(m.indices.length * 3), p = m.positions;
    for (let t = 0; t < m.indices.length; t += 3) {
      const [a, b, c] = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
      poly[t] = a; poly[t + 1] = b; poly[t + 2] = ~c; // the last corner of each polygon is stored as -(i + 1)
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
      const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) nrm.set([nx, ny, nz], (t + k) * 3);
    }
    const [r, g, bl] = m.color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); // FBX colours are linear
    objects.push(
      N('Geometry', [gid, `${names[i]}\x00\x01Geometry`, 'Mesh'], [
        N('Vertices', [Float64Array.from(p)]),
        N('PolygonVertexIndex', [poly]),
        N('GeometryVersion', [124]),
        N('LayerElementNormal', [0], [N('Version', [101]), N('Name', ['']), N('MappingInformationType', ['ByPolygonVertex']), N('ReferenceInformationType', ['Direct']), N('Normals', [nrm])]),
        N('LayerElementMaterial', [0], [N('Version', [101]), N('Name', ['']), N('MappingInformationType', ['AllSame']), N('ReferenceInformationType', ['IndexToDirect']), N('Materials', [new Int32Array([0])])]),
        N('Layer', [0], [N('Version', [100]), N('LayerElement', [], [N('Type', ['LayerElementNormal']), N('TypedIndex', [0])]), N('LayerElement', [], [N('Type', ['LayerElementMaterial']), N('TypedIndex', [0])])]),
      ]),
      N('Model', [mid, `${names[i]}\x00\x01Model`, 'Mesh'], [N('Version', [232]), N('Properties70', [], [P('DefaultAttributeIndex', 'int', 'Integer', '', 0)]), N('Shading', [true]), N('Culling', ['CullingOff'])]),
      N('Material', [matId, `${names[i]}\x00\x01Material`, ''], [N('Version', [102]), N('ShadingModel', ['lambert']), N('MultiLayer', [0]), N('Properties70', [], [
        P('DiffuseColor', 'Color', '', 'A', D(r), D(g), D(bl)), P('Diffuse', 'Vector3D', 'Vector', '', D(r), D(g), D(bl)),
        P('TransparencyFactor', 'Number', '', 'A', D(1 - (m.opacity ?? 1))), P('Opacity', 'double', 'Number', '', D(m.opacity ?? 1)),
      ])]),
    );
    links.push(N('C', ['OO', mid, parentOf.get(i) ?? 0n]), N('C', ['OO', gid, mid]), N('C', ['OO', matId, mid]));
    onLayer(mid, m.layer);
  });
  const count = (t: string) => objects.filter((o) => o.name === t).length;
  const root: Node[] = [
    N('FBXHeaderExtension', [], [N('FBXHeaderVersion', [1003]), N('FBXVersion', [VERSION]), N('EncryptionType', [0]),
      N('CreationTimeStamp', [], [N('Version', [1000]), ...['Year', 'Month', 'Day', 'Hour', 'Minute', 'Second', 'Millisecond'].map((k) => N(k, [k === 'Year' ? 1970 : k === 'Month' || k === 'Day' ? 1 : 0]))]),
      N('Creator', ['PJX Sim'])]),
    N('FileId', [FILE_ID]), N('CreationTime', ['1970-01-01 10:00:00:000']), N('Creator', ['PJX Sim']),
    N('GlobalSettings', [], [N('Version', [1000]), N('Properties70', [], [
      P('UpAxis', 'int', 'Integer', '', 1), P('UpAxisSign', 'int', 'Integer', '', 1), P('FrontAxis', 'int', 'Integer', '', 2), P('FrontAxisSign', 'int', 'Integer', '', 1),
      P('CoordAxis', 'int', 'Integer', '', 0), P('CoordAxisSign', 'int', 'Integer', '', 1), P('OriginalUpAxis', 'int', 'Integer', '', 1), P('OriginalUpAxisSign', 'int', 'Integer', '', 1),
      P('UnitScaleFactor', 'double', 'Number', '', D(100)), P('OriginalUnitScaleFactor', 'double', 'Number', '', D(100)), // 100 cm: one unit is a metre
    ])]),
    N('Documents', [], [N('Count', [1]), N('Document', [999999n, '', 'Scene'], [N('Properties70', [], [P('SourceObject', 'object', '', ''), P('ActiveAnimStackName', 'KString', '', '', '')]), N('RootNode', [0n])])]),
    N('References'),
    N('Definitions', [], [N('Version', [100]), N('Count', [objects.length + 1]), N('ObjectType', ['GlobalSettings'], [N('Count', [1])]),
      ...['NodeAttribute', 'Geometry', 'Model', 'Material', 'CollectionExclusive'].filter((t) => count(t)).map((t) => N('ObjectType', [t], [N('Count', [count(t)])]))]),
    N('Objects', [], objects),
    N('Connections', [], links),
  ];
  const b = new Buf();
  b.bytes(enc.encode('Kaydara FBX Binary  \x00')); b.u8(0x1a); b.u8(0); b.u32(VERSION);
  for (const x of root) node(b, x);
  b.bytes(new Uint8Array(13)); // end of the top level
  b.bytes(FOOT_ID);
  b.bytes(new Uint8Array((16 - (b.n % 16)) % 16 || 16)); // pad to 16
  b.bytes(new Uint8Array(4)); b.u32(VERSION); b.bytes(new Uint8Array(120)); b.bytes(FOOT_MAGIC);
  return b.a.slice(0, b.n);
}
