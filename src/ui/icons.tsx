// PJxSim's icons. The drawings are in hairline.ts; `size` is the old 16 px grid's, drawn half as big again so the lines stay clear.
import { drawIcon, wakeIcons } from './hairline';

const still = new Map<string, string>();
const Hair = ({ id, size = 16, color }: { id: string; size?: number; color?: string }) => {
  if (!still.has(id)) still.set(id, drawIcon(id, 0));
  return <svg class="hl" data-icon={id} width={size * 1.5} height={size * 1.5} viewBox="0 0 48 48" style={color && { color }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: still.get(id)! }} />;
};
const I = (id: string) => (p: { size?: number }) => <Hair id={id} size={p.size} />;
if (typeof document !== 'undefined') wakeIcons();

export const IconUndo = I('IconUndo');
export const IconRedo = I('IconRedo');
export const IconMove = I('IconMove');
export const IconRotate = I('IconRotate');
export const IconReset = I('IconReset');
export const IconScale = I('IconScale');
export const IconPointer = I('IconPointer');
export const IconRuler = I('IconRuler');
export const IconTape = I('IconTape');
export const IconMagnet = I('IconMagnet');
export const IconEye = I('IconEye');
export const IconEyeOff = I('IconEyeOff');
export const IconTrash = I('IconTrash');
export const IconPlay = I('IconPlay');
export const IconPause = I('IconPause');
export const IconPlus = I('IconPlus');
export const IconGrip = I('IconGrip');
export const IconChevron = I('IconChevron');
export const IconClose = I('IconClose');
export const IconPerson = I('IconPerson');
export const IconSeat = I('IconSeat');
export const IconCamera = I('IconCamera');
export const IconAnchor = I('IconAnchor');
export const IconGroup = I('IconGroup');
export const IconRepeat = I('IconRepeat');
export const IconComponent = I('IconComponent');
export const IconCube = I('IconCube');
export const IconCircleArray = I('IconCircleArray');
export const IconMirror = I('IconMirror');
export const IconReport = I('IconReport');
export const IconClientFile = I('IconClientFile');
export const IconExport = I('IconExport');
export const IconSave = I('IconSave');
export const IconSaveAs = I('IconSaveAs');
export const IconOpen = I('IconOpen');
export const IconBook = I('IconBook');
export const IconHistory = I('IconHistory');
export const IconGear = I('IconGear');
export const IconLock = I('IconLock');
export const IconUnlock = I('IconUnlock');
export const IconExtents = I('IconExtents');
export const IconMinus = I('IconMinus');
export const IconSidePanel = I('IconSidePanel');
export const IconLayers = I('IconLayers');
export const IconFitAll = I('IconFitAll');
export const IconFrame = I('IconFrame');
export const IconClearance = I('IconClearance');
export const IconBlend = I('IconBlend');
export const IconCrosshair = I('IconCrosshair');
export const IconMore = I('IconMore');
export const IconCopy = I('IconCopy');
export const IconHome = I('IconHome');
export const IconPreset = I('IconPreset');
export const IconPencil = I('IconPencil');
export const IconPicture = I('IconPicture');
export const IconSearch = I('IconSearch');
export const IconSpark = I('IconSpark');
export const IconRefresh = I('IconRefresh');
export const IconGrid = I('IconGrid');
export const IconList = I('IconList');
export const IconLayoutOne = I('IconLayoutOne');
export const IconLayoutTwo = I('IconLayoutTwo');
export const IconLayoutStack = I('IconLayoutStack');
export const IconLayoutFour = I('IconLayoutFour');
/** Projector: the lens takes the projector's colour. */
export const Beam = ({ color }: { color?: string }) => <Hair id="Beam" color={color} />;
export const SurfaceGlyph = I('SurfaceGlyph');

/** The app icon (src-tauri/icons/icon.svg) without its rounded square. */
export const AppLogo = () => (
  <svg width="22" height="18" viewBox="164 244 660 536" aria-hidden="true">
    <path d="M690 318L434 512L690 706" fill="none" stroke="#FF4040" stroke-width="72" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M788 280V744" fill="none" stroke="#8A90A0" stroke-width="72" stroke-linecap="round" stroke-linejoin="round" />
    <rect x="200" y="422" width="196" height="180" rx="44" fill="#8A90A0" />
  </svg>
);
