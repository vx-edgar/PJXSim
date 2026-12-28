// The icon beside each inspector section's title, and the scene list's filter button.
import type { ComponentType } from 'preact';
import { rem } from '../core/view-prefs';
import { IconCamera, IconCircleArray, IconComponent, IconCopy, IconCrosshair, IconCube, IconEye, IconGrid, IconGroup, IconLayers, IconMirror, IconMove, IconPerson, IconPicture, IconPointer, IconRepeat, IconRotate, IconRuler, IconScale, IconSeat } from './icons';

const I = (d: string) => ({ size = 16 }: { size?: number }) => (
  <svg width={rem(size)} height={rem(size)} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const IconOverlap = I('M2.5 2.5h7v7h-7zM6.5 6.5h7v7h-7z');
export const IconFilter = I('M2 4h12M4.5 8h7M6.5 12h3');
const IconProjector = I('M1.5 4.5h13v7h-13zM10 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM4 8h1.5M3.5 11.5v1.5M12.5 11.5v1.5');
export const IconLens = I('M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z');
export const IconLight = I('M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9');
export const IconLook = I('M8 2a6 6 0 1 0 0 12c1.2 0 1.6-.8 1.2-1.7-.5-1.2.3-2.3 1.6-2.3h1.7c1 0 1.5-.7 1.5-1.7C14 4.7 11.3 2 8 2zM5 7v.01M7.5 5v.01M10.5 6v.01');
export const IconShare = I('M4 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM12 2.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM12 10.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM5.6 7.1l4.8-2.3M5.6 8.9l4.8 2.3');
export const IconKeys = I('M2.5 4h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4.5 6.7v.01M7 6.7v.01M9.3 6.7v.01M11.7 6.7v.01M5.5 9.5h5');
export const IconAbout = I('M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 7.5V11M8 5v.01');
const IconSurface = I('M4.5 3.5h10l-3 9h-10z');
export const IconStructure = I('M1.5 5h13v6h-13zM1.5 11 5 5l3 6 3-6 3.5 6');

const ICONS: Record<string, ComponentType<{ size?: number }>> = {
  Projector: IconProjector, Lens: IconLens, Light: IconLight, Position: IconMove, 'Aim / Rotation': IconRotate, Rotation: IconRotate, 'Test pattern': IconGrid, 'Fold mirror': IconMirror, Selection: IconPointer, Duplicate: IconCopy,
  Person: IconPerson, Surface: IconSurface, 'Floor plan': IconPicture, Structure: IconStructure, Geometry: IconCube, Content: IconPicture, Placement: IconLayers, Group: IconGroup, Component: IconComponent, 'Scale this copy': IconScale,
  Effector: IconCircleArray, 'Repeat this effector': IconRepeat, Seat: IconSeat, Camera: IconCamera, 'Projector images it sees': IconEye, Measurement: IconRuler, Start: IconCrosshair, End: IconCrosshair,
};
export const SectionIcon = ({ id }: { id: string }) => { const C = ICONS[id] ?? IconCube; return <C size={16} />; };
