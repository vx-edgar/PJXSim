// VIOSO Calibration Kit v4 cameras. Figures as VIOSO prints them (angles of view H × V in degrees); fps is left out where none is published.
import type { CalCamera } from '../../model/types';

export interface CameraLens { id: string; fovH: number; fovV: number; }
export type CameraKit = Pick<CalCamera, 'model' | 'sensor' | 'resX' | 'resY' | 'fps' | 'multicam' | 'source'> & { type: string; lenses: CameraLens[] };
const source = 'https://helpdesk.vioso.com/documentation/core-system-preparation/camera-setup/vioso-calibration-kit-v4-daheng/';
const kit = (model: string, type: string, sensor: string, res: [number, number], fps: number | undefined, multicam: boolean, fovs: [number, number][]): CameraKit =>
  ({ model, type, sensor, resX: res[0], resY: res[1], fps, multicam, source, lenses: fovs.map(([fovH, fovV]) => ({ id: `${fovH.toFixed(1)}° × ${fovV.toFixed(1)}°`, fovH, fovV })) });

export const CAMERA_KITS: CameraKit[] = [
  kit('CK_W56-4', 'Wide-angle', '1/1.8"', [3088, 2048], 18, true, [[56.8, 44]]),
  kit('CK_W76-4', 'Wide-angle', '1/1.8"', [3088, 2048], 18, true, [[76, 60.8]]),
  kit('CK_W89-4', 'Wide-angle', '1/1.8"', [3088, 2048], 18, true, [[89, 73.8]]),
  kit('CK_QXX-4', 'High resolution', '1.1"', [4096, 3000], 9, true, [[16.1, 12.1], [22.1, 16.7], [31.5, 23.9], [48.2, 36.7], [60, 46.9], [79.2, 63.8]]),
  kit('CK_WQ95-4', 'High resolution, wide-angle', '1.1"', [4096, 3000], 9, true, [[95.7, 78.7]]),
  kit('CK_WU120-4', 'Ultra wide-angle', '1/2.5"', [2592, 1944], 23, false, [[110, 94]]),
  kit('CK_WU135-4', 'Ultra wide-angle', '1/2.5"', [2592, 1944], 23, false, [[135, 119]]),
  kit('CK_T29-4', 'Telephoto', '1/1.8"', [3072, 2048], undefined, false, [[28.9, 21.9]]),
  kit('CK_T44-4', 'Telephoto', '1/1.8"', [3072, 2048], undefined, false, [[44.7, 33.9]]),
];
