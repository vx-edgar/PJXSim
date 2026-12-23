// The share preview's ambient light slider: evenly spaced stops, one per labelled light level of the app.
import { AMBIENT_PRESETS } from '../model/photometry';

export const STOPS = [...new Set(AMBIENT_PRESETS.map((x) => x.lux))].sort((a, b) => a - b)
  .map((lux) => ({ lux, names: AMBIENT_PRESETS.filter((x) => x.lux === lux).map((x) => x.name), example: AMBIENT_PRESETS.filter((x) => x.lux === lux).at(-1)!.example }));
const END = STOPS.length - 1;

// Slider place (0 to the last stop) to lux and back. More than the last stop sits at the end.
export function luxAtStop(t: number): number {
  const i = Math.min(END - 1, Math.max(0, Math.floor(t))), v = STOPS[i].lux + (STOPS[i + 1].lux - STOPS[i].lux) * Math.min(1, t - i);
  return v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
}
export function stopOfLux(lux: number): number {
  const i = STOPS.findIndex((s) => s.lux > lux) - 1;
  return i < 0 ? END : i + (lux - STOPS[i].lux) / (STOPS[i + 1].lux - STOPS[i].lux);
}
export const nearestStop = (lux: number) => STOPS[Math.round(stopOfLux(lux))];
