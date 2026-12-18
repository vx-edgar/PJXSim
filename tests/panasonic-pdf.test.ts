import { describe, it, expect } from 'vitest';
import { parsePanasonicText } from '../src/importers/panasonic-pdf';

// Lines as pdf-text.ts gives them, cut from real Panasonic PDFs (ET-D75LE95 spec sheet, ET-C1T900 instructions)
// and the PT-RZ7G spec sheet's size block.
const D75 = [['Fixed-Focus Lens ET- D75LE95', 'This lens is an ultra-short focal length lens which uses a mirror.', 'Lens shift Vertical shift Horizontal shift',
  'PT-RQ32K/RQ22K/RQ13K up:10% down:5% left:21% right:21%',
  'PT- RQ45K/RZ44K/RQ35K2/RZ34K2/RQ35K/RZ34K/', 'up: 5% down:5% left:12% right:12%', 'HTQ20/RZ31K/RZ21K/RZ16K/RZ12K',
  'Dimensions (W × H × D) 463.5 mm × ø154 mm [18-1/4 × ø6-1/16 inches]', 'Ø122.5 Ø126.5', 'Ø71', 'Ø154'],
  ['L1 (m) =0.0083 x Diagonal image size (inches) + 0.02']];
const C1T = [['Model No. ET-C1T900', 'z Dimension for L1 (approximate values) (Unit: m)', 'Projector model Dimension for L1 (approximate values)',
  'PT-REQ15 / PT-REQ12 / PT-REQ10 / PT-REQ80 /', '0.165', 'PT-REZ15 / PT-REZ12 / PT-REZ10 / PT-REZ80', 'Note',
  'Dimensions Height 148 mm (5-13/16")', 'Depth 259 mm (10-3/16")', 'Φ110 (4-11/32")'],
  ['Lorsque le rapport d’aspect de l\'écran est 16:10 =5.3867 × SD + 0.2939 =9.3177 × SD + 0.2899',
   'Lorsque le rapport d’aspect de l\'écran est 16:9 =5.5365 × SD + 0.2939 =9.5767 × SD + 0.2899']];
const RZ7 = [['PT-RZ7LB', 'Dimensions Width 498 mm [19 19/32 in]', 'Height 180 mm (feet at shortest), 170 mm (excluding feet)', 'Depth 440 mm (excluding protrusions)']];

describe('Panasonic PDF text', () => {
  it('reads a mirror lens spec sheet: size, Ø steps, throw, nodal point and shift per projector', () => {
    const f = parsePanasonicText(D75);
    expect(f).toMatchObject({ kind: 'lens', model: 'ET-D75LE95', length: 0.4635, diameter: 0.154, throwMin: 0.39, throwMax: 0.39, nodal: -0.02 });
    expect(f.diameters).toEqual([0.154, 0.1265, 0.1225, 0.071]);
    expect(f.shifts[0]).toEqual({ bodies: ['PT-RQ32K', 'PT-RQ22K', 'PT-RQ13K'], v: [-5, 10], h: [-21, 21] });
    expect(f.shifts[1].bodies).toContain('PT-RZ44K'); expect(f.shifts[1].bodies).toContain('PT-RZ12K'); // the wrapped list
    expect(f.shifts[1].v).toEqual([-5, 5]);
  });
  it('reads zoom lens instructions: 16:10 formula range and the L1 table', () => {
    const f = parsePanasonicText(C1T);
    expect(f).toMatchObject({ kind: 'lens', model: 'ET-C1T900', height: 0.148, length: 0.259, throwMin: 6.35, throwMax: 10.99, nodal: -0.2919 });
    expect(f.diameters).toEqual([0.11]);
    expect(f.protrusions).toEqual([{ bodies: ['PT-REQ15', 'PT-REQ12', 'PT-REQ10', 'PT-REQ80', 'PT-REZ15', 'PT-REZ12', 'PT-REZ10', 'PT-REZ80'], l1: 0.165 }]);
  });
  it('reads a projector body: case without feet, and the feet', () => {
    const f = parsePanasonicText(RZ7);
    expect(f).toMatchObject({ kind: 'body', model: 'PT-RZ7LB', width: 0.498, height: 0.17, depth: 0.44 });
    expect(f.feet).toBeCloseTo(0.01);
    expect(parsePanasonicText([['PT-RZ120LB 498 x 200 x 538 mm without lens']])).toMatchObject({ width: 0.498, height: 0.2, depth: 0.538 });
  });
});

describe('applyPdf', () => {
  const body = () => ({ width: 0.6, height: 0.3, depth: 0.75, mountX: 0, mountY: 0.15 });
  const start = { id: 'm', brand: 'My brand', model: 'New projector', lumens: 1, resX: 1, resY: 1, source: '', custom: true,
    lenses: [{ id: 'l', name: 'Standard lens', throwMin: 1.5, throwMax: 2.5, shiftHMin: 0, shiftHMax: 0, shiftVMin: 0, shiftVMax: 0 }] };
  it('a body PDF names the model and fills the case; a lens PDF then adds its lens with the shift for that body', async () => {
    const { applyPdf } = await import('../src/library/from-pdf');
    const a = applyPdf(start, { ...parsePanasonicText(RZ7), model: 'PT-RZ44K' }, body).model;
    expect(a.model).toBe('PT-RZ44K');
    expect(a.body).toMatchObject({ width: 0.498, height: 0.17, depth: 0.44, mountY: 0.15 });
    const { model: b, found } = applyPdf(a, parsePanasonicText(D75), body);
    expect(b.lenses).toHaveLength(1); // the untouched starting lens is replaced
    expect(b.lenses[0]).toMatchObject({ name: 'ET-D75LE95', throwMin: 0.39, fixed: true, shiftVMin: -5, shiftVMax: 5, shiftHMin: -12, shiftHMax: 12 });
    expect(b.lenses[0].fit).toMatchObject({ nodal: -0.02, turnYaw: 180 });
    expect(b.lenses[0].shape?.head?.kind).toBe('mirror');
    expect(found.join(' ')).toContain('protrusion not in this PDF');
  });
  it('takes L1 from the protrusion table for this body', async () => {
    const { applyPdf } = await import('../src/library/from-pdf');
    const { model } = applyPdf({ ...start, model: 'PT-REQ12' }, parsePanasonicText(C1T), body);
    expect(model.lenses[0]).toMatchObject({ name: 'ET-C1T900', throwMin: 6.35, throwMax: 10.99 });
    expect(model.lenses[0].fit?.protrusion).toBe(0.165);
    expect(model.lenses[0].shape?.barrel).toEqual([[0.11, 0.259]]);
  });
});
