// View preferences from the Settings page (kept in this browser, not in the project).
import { signal } from '@preact/signals';

export const showBeams = signal(true);
export const measureColor = signal('#ffd166'); // dimensions with no colour of their own // off: only the selected projector's beam lines are drawn
