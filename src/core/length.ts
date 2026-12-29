// The unit lengths are shown in (Defaults page). Data stays in metres; convert only for display and typed input.
import { signal } from '@preact/signals';

export type LengthUnit = 'm' | 'cm' | 'mm' | 'in';
// unit, label, how many per metre, decimals shown
export const LENGTH_UNITS: [LengthUnit, string, number, number][] = [['mm', 'mm', 1000, 0], ['cm', 'cm', 100, 1], ['m', 'm', 1, 2], ['in', 'inch', 1 / 0.0254, 2]];
export const lengthUnit = signal<LengthUnit>('m');
const spec = (u = lengthUnit.value) => LENGTH_UNITS.find((x) => x[0] === u)!;
export const lenFactor = (u?: LengthUnit) => spec(u)[2];
export const lenDigits = (u?: LengthUnit) => spec(u)[3];
export const lenLabel = (u?: LengthUnit) => (spec(u)[0] === 'in' ? 'in' : spec(u)[0]);
// Typed length → metres: "2.5" is in the unit shown, "250cm", "3 m", "8 in" or 8" in the one written. null = not a length.
export function parseLen(text: string, u?: LengthUnit): number | null {
  const m = /^\s*(-?(?:\d+[.,]?\d*|[.,]\d+))\s*(mm|cm|m|in|")?\s*$/i.exec(text);
  return m && parseFloat(m[1].replace(',', '.')) / lenFactor(m[2] ? (m[2] === '"' ? 'in' : m[2].toLowerCase() as LengthUnit) : u);
}
// An image's diagonal is always in inches, as screens are sold, whatever unit is chosen: 185.7"
export const fmtDiag = (width: number, height: number) => `${(Math.hypot(width, height) / 0.0254).toFixed(1)}"`;
// metres → "12.34 m" / "12340 mm" / "485.83 in"
export const fmtLen = (metres: number, u?: LengthUnit) => `${(metres * lenFactor(u)).toFixed(lenDigits(u))} ${lenLabel(u)}`;
export const fmtLens = (metres: number[], sep = ' × ', u?: LengthUnit) => metres.map((m) => (m * lenFactor(u)).toFixed(lenDigits(u))).join(sep) + ` ${lenLabel(u)}`;
