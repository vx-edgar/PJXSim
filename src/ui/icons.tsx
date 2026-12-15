// Inline icons drawn for PJX Sim: 16 px grid, 1.5 px strokes.
const I = (d: string, extra?: any) => (p: { size?: number }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{extra}<path d={d} /></svg>
);
export const IconUndo = I('M5 4 2 7l3 3M2 7h8a4 4 0 0 1 0 8H8');
export const IconRedo = I('m11 4 3 3-3 3M14 7H6a4 4 0 0 0 0 8h2');
export const IconMove = I('M8 1v14M1 8h14M8 1 6 3m2-2 2 2M8 15l-2-2m2 2 2-2M1 8l2-2M1 8l2 2m12-2-2-2m2 2-2 2');
export const IconRotate = I('M13 8a5 5 0 1 1-1.5-3.5M13 2v3h-3');
export const IconPointer = I('M3 2l9 5-4 1.2L6.5 13z');
export const IconRuler = I('M2 11 11 2l3 3-9 9zM5 8l1.5 1.5M7 6l1 1M9 4l1.5 1.5');
export const IconMagnet = I('M4 2v6a4 4 0 0 0 8 0V2M4 5h3M9 5h3');
export const IconEye = I('M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z', <circle cx="8" cy="8" r="2" />);
export const IconEyeOff = I('M2 2l12 12M6.5 3.3A7 7 0 0 1 8 3c4.5 0 7 5 7 5a12 12 0 0 1-2 2.6M4 5.2A12 12 0 0 0 1 8s2.5 5 7 5a6.8 6.8 0 0 0 3-.7');
export const IconTrash = I('M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5');
export const IconPlus = I('M8 3v10M3 8h10');
export const IconChevron = I('m4 6 4 4 4-4');
export const IconClose = I('m4 4 8 8M12 4l-8 8');
export const IconSeat = I('M5 2v7h6v5M5 9v5M5 9h6');
export const IconFrame = I('M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3');
// Projector: a body with a beam opening out of the lens. The beam takes the projector's colour.
export function Beam({ color }: { color: string }) {
  return (
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
      <path d="M7 7 17 1v12z" fill={color} opacity="0.45" />
      <rect x="1" y="4" width="7" height="6" rx="1.5" fill="none" stroke={color} stroke-width="1.5" />
    </svg>
  );
}
export function SurfaceGlyph() {
  return <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M2 12 6 2h10l-4 10z" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>;
}
