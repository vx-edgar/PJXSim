import { rem } from '../core/view-prefs';
// Inline icons drawn for PJxSim: 16 px grid, 1.5 px strokes.
const I = (d: string, extra?: any) => (p: { size?: number }) => (
  <svg width={rem(p.size ?? 16)} height={rem(p.size ?? 16)} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{extra}<path d={d} /></svg>
);
export const IconSpeed = I('M3.3 12.5a6 6 0 1 1 9.4 0M8 9l3-3.5M8 9v.01');
export const IconInfo = I('M9.4 3.2v.01M6.4 6.6h2.3L7 12.6h2.4'); // a small italic i (Edgar)
export const IconUndo = I('M5 4 2 7l3 3M2 7h8a4 4 0 0 1 0 8H8');
export const IconRedo = I('m11 4 3 3-3 3M14 7H6a4 4 0 0 0 0 8h2');
export const IconMove = I('M8 1v14M1 8h14M8 1 6 3m2-2 2 2M8 15l-2-2m2 2 2-2M1 8l2-2M1 8l2 2m12-2-2-2m2 2-2 2');
export const IconRotate = I('M13 8a5 5 0 1 1-1.5-3.5M13 2v3h-3');
export const IconReset = I('M3 8a5 5 0 1 0 1.5-3.5M3 2v3h3');
export const IconScale = I('M2 9h5v5H2zM9 7l5-5M10 2h4v4');
export const IconPointer = I('M3 2l9 5-4 1.2L6.5 13z');
export const IconSeveral = I('M2 5V3.5A1.5 1.5 0 0 1 3.5 2H9a1.5 1.5 0 0 1 1.5 1.5M5.5 5.5h7A1.5 1.5 0 0 1 14 7v5.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 4 12.5V7a1.5 1.5 0 0 1 1.5-1.5M6.7 9.8l1.6 1.6 3-3.3');
export const IconRuler = I('M2 11 11 2l3 3-9 9zM5 8l1.5 1.5M7 6l1 1M9 4l1.5 1.5');
export const IconAutoDim = I('M2 3v10M14 3v10M2 8h12M4.5 5.5 2 8l2.5 2.5M11.5 5.5 14 8l-2.5 2.5');
export const IconTape = I('M1.5 12.5v-5a5 5 0 0 1 10 0v5zM8 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M11.5 12.5H15v2');
export const IconAngle = I('M14 13H2L10.5 3M8.2 13a6 6 0 0 0-2.1-4.7');
export const IconArc = I('M2 12.5a6 6.5 0 0 1 12 0M2 12.5 1 9.8M2 12.5l2.6-1.2M14 12.5l1-2.7M14 12.5l-2.6-1.2');
export const IconMagnet = I('M4 2v6a4 4 0 0 0 8 0V2M4 5h3M9 5h3');
export const IconEye = I('M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z', <circle cx="8" cy="8" r="2" />);
export const IconEyeOff = I('M2 2l12 12M6.5 3.3A7 7 0 0 1 8 3c4.5 0 7 5 7 5a12 12 0 0 1-2 2.6M4 5.2A12 12 0 0 0 1 8s2.5 5 7 5a6.8 6.8 0 0 0 3-.7');
export const IconTrash = I('M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5');
export const IconPlay = I('M5 3v10l8-5z');
export const IconPause = I('M5 3v10M11 3v10');
export const IconPlus = I('M8 3v10M3 8h10');
export const IconGrip = I('M6 3.5v.01M10 3.5v.01M6 8v.01M10 8v.01M6 12.5v.01M10 12.5v.01');
export const IconChevron = I('m4 6 4 4 4-4');
export const IconCollapseAll = I('m4.5 2.5 3.5 3.5 3.5-3.5M4.5 13.5 8 10l3.5 3.5');
export const IconExpandAll = I('M4.5 6 8 2.5 11.5 6M4.5 10 8 13.5l3.5-3.5');
export const IconClose = I('m4 4 8 8M12 4l-8 8');
export const IconPerson = I('M8 1.8a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zM5 6.8h6v4.2h-1v3.5H6V11H5z');
export const IconSeat = I('M5 2v7h6v5M5 9v5M5 9h6');
export const IconCamera = I('M1.5 5h7.5v6.5H1.5zM9 7l5-2.5v7.5L9 9.5M5 11.5V14M3 14h4');
export const IconAnchor = I('M8 2.5a1.5 1.5 0 1 0 0 .01M8 4v10M4 7h8M2.5 10a5.5 4 0 0 0 11 0');
export const IconGroup = I('M2 4h5l1 1.5h6V13H2z');
export const IconRepeat = I('M2 4h3v8H2zM6.5 4h3v8h-3zM11 4h3v8h-3z');
export const IconComponent = I('M8 1.5 14.5 8 8 14.5 1.5 8z M8 5 11 8 8 11 5 8z');
export const IconInstance = I('M8 1.5 14.5 8 8 14.5 1.5 8z');
export const IconCube = I('M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8zM2 4.8 8 8l6-3.2M8 8v6.5');
export const IconCircleArray = I('M8 2a1.3 1.3 0 1 0 0 .01M13.2 11a1.3 1.3 0 1 0 0 .01M2.8 11a1.3 1.3 0 1 0 0 .01M4.5 5.5A5 5 0 0 1 11.5 5.5M12.6 8.6l-1.3 3.4M3.4 8.6l1.3 3.4');
export const IconMirror = I('M8 1.5v13M6 4 2 12h4zM10 4l4 8h-4z');
export const IconReport = I('M4 1.5h5.5L12.5 4.5V14.5h-8.5zM9 1.5v3.5h3.5M6.5 8.5h4M6.5 11h4');
export const IconClientFile = I('M1.5 3h13v10h-13zM1.5 5.8h13M6.5 7.6l3.5 1.9-3.5 1.9z');
export const IconExport = I('M8 10V1.5M5 4.5l3-3 3 3M3 7.5v6.5h10V7.5');
export const IconDownload = I('M8 1.5V10M5 7l3 3 3-3M3 11v3h10v-3');
export const IconSave = I('M2.5 2.5h9l2 2v9h-11zM5 2.5v3.5h5V2.5M5 13.5v-4h6v4');
export const IconSaveAs = I('M7 13.5H2.5v-11h9l2 2V7M5 2.5v3.5h5V2.5M8.5 14l.6-2.3 4-4 1.7 1.7-4 4z');
export const IconOpen = I('M2 4h4.5l1 1.5H14V13H2zM2 7.5h12');
export const IconBook = I('M2.5 3h4.5a1.5 1.5 0 0 1 1 .5 1.5 1.5 0 0 1 1-.5h4.5v10H9a1 1 0 0 0-1 .8 1 1 0 0 0-1-.8H2.5zM8 3.5v10.3');
export const IconNew = I('M4 1.5h5.5L12.5 4.5V14.5h-8.5zM9 1.5v3.5h3.5M8.25 7.5v4.5M6 9.75h4.5');
export const IconMap = I('M1.8 6h3.7v4H1.8zM10.5 1.8h3.7v4h-3.7zM10.5 10.2h3.7v4h-3.7zM5.5 8H8M10.5 3.8H8v8.4h2.5');
export const IconHistory = I('M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2 2.5V5h2.5M8 5v3l2 1.5');
export const IconWrench = I('M11.8 1.93 9.8 3.93 12.07 6.2 14.07 4.2A3.8 3.8 0 0 1 9.02 9L4.2 13.8A1.42 1.42 0 0 1 2.2 11.8L7 6.98A3.8 3.8 0 0 1 11.8 1.93z');
export const IconLock = I('M4 7.5h8v6.5H4zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5');
export const IconUnlock = I('M4 7.5h8v6.5H4zM5.5 7.5V5a2.5 2.5 0 0 1 4.9-.7');
export const IconExtents = I('M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4M2 2l4 4M14 2l-4 4M14 14l-4-4M2 14l4-4');
export const IconMinus = I('M3 8h10');
export const IconMenu = I('M2.5 4h11M2.5 8h11M2.5 12h11');
export const IconTree = I('M2.5 4h7M5.5 8h8M5.5 12h8M2.5 4v8');
export const IconLayers = I('M8 2.5 14 5.5 8 8.5 2 5.5Z M2 8.5l6 3 6-3 M2 11.5l6 3 6-3');
export const IconFitAll = I('M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3M5 6h2v2H5zM9 8h2v2H9zM6 10h2v2H6z');
export const IconFrame = I('M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3');
// Clearance: a case with the space it needs drawn round it.
export const IconClearance = I('M6 6h4v4H6zM2 4V2h2M7 2h2M12 2h2v2M14 7v2M14 12v2h-2M9 14H7M4 14H2v-2M2 9V7');
// Blend: two overlapping images.
export const IconShadow = I('M8 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM2.5 13.5h11');
export const IconBlend = I('M1.5 4h8v8h-8zM6.5 4h8v8h-8z');
// Projector: a body with a beam opening out of the lens. The beam takes the projector's colour.
export function Beam({ color }: { color: string }) {
  return (
    <svg width={rem(18)} height={rem(14)} viewBox="0 0 18 14" aria-hidden="true">
      <path d="M7 7 17 1v12z" fill={color} opacity="0.45" />
      <rect x="1" y="4" width="7" height="6" rx="1.5" fill="none" stroke={color} stroke-width="1.5" />
    </svg>
  );
}
export function SurfaceGlyph() {
  return <svg width={rem(18)} height={rem(14)} viewBox="0 0 18 14" aria-hidden="true"><path d="M2 12 6 2h10l-4 10z" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>;
}
export const IconCrosshair = I('M8 1.5v4M8 10.5v4M1.5 8h4M10.5 8h4', <circle cx="8" cy="8" r="5" />);
// A crosshair with a small padlock, shut or open: not the plain padlock of a locked item.
const aim = (shackle: string) => I('M8 1v3M1 8h3M8 12v3', <><path d="M12.4 6.2A4.8 4.8 0 1 0 7 12.7" /><path d={`M9.5 11h5.5v4H9.5zM10.7 11V9.8a1.55 1.55 0 0 1 ${shackle}`} stroke-width="1.3" /></>);
export const IconAimLock = aim('3.1 0V11');
export const IconAimUnlock = aim('3-.5');
export const IconMore = I('M3.5 8h.01M8 8h.01M12.5 8h.01');
export const IconCopy = I('M5 5h8.5v8.5H5zM3 11V2.5h8.5');
export const IconPaste = I('M5.5 3.5h-2v10.5h9V3.5h-2M5.5 2h5v3h-5zM5.8 8.5h4.4M5.8 11h4.4');
export const IconHome = I('M2 7.5 8 2.5l6 5M3.5 6.5v7.5h3.5v-4h2v4h3.5V6.5');
export const IconPreset = I('M2.5 2.5h11v11h-11zM5.5 11V7.5M8 11V5M10.5 11V8.5');
export const IconThrow = I('M2.5 2.5v11M2.5 3l9 5-9 5M11.5 6.2h3v3.6h-3z');
export const IconPencil = I('M2.5 13.5l.8-3.3 7.7-7.7 2.5 2.5-7.7 7.7zM9.5 4l2.5 2.5');
export const IconPicture = I('M2 3h12v10H2zM2 11l3.5-3.5 3 3 2-2L14 12M10.8 5.8v.01');
export const IconSearch = I('M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3 14 14');
export const IconSpark = I('M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z');
export const IconRefresh = I('M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3h-3');

export const IconGrid = I('M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z');
export const IconList = I('M2.5 4h1M6 4h7.5M2.5 8h1M6 8h7.5M2.5 12h1M6 12h7.5');
export const IconLayoutOne = I('M2 3h12v10H2z');
export const IconLayoutTwo = I('M2 3h12v10H2zM8 3v10');
export const IconLayoutStack = I('M2 3h12v10H2zM2 8h12');
export const IconEnter = I('M6 2.5H2v11h12V9M7.5 8.5 14 2M9.5 2H14v4.5'); // into the group
export const IconLayoutFour = I('M2 3h12v10H2zM8 3v10M2 8h12');

/** The app icon (src-tauri/icons/icon.svg) without its rounded square. */
export const AppLogo = () => (
  <svg width={rem(22)} height={rem(18)} viewBox="164 244 660 536" aria-hidden="true">
    <path d="M690 318L434 512L690 706" fill="none" stroke="#FF4040" stroke-width="72" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M788 280V744" fill="none" stroke="#8A90A0" stroke-width="72" stroke-linecap="round" stroke-linejoin="round" />
    <rect x="200" y="422" width="196" height="180" rx="44" fill="#8A90A0" />
  </svg>
);
