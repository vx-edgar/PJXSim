// Opening the user guide, apart from the guide itself, which loads when it first opens (it keeps the app's first download small).
import { signal } from '@preact/signals';
import { overlay } from './app-parts';

// Where the guide returns to when closed, and which chapter it opens on.
export const guideFrom = signal<typeof overlay.value>(null);
export const guideChapter = signal(1); // 0 is What's new
export const openGuide = (chapter = guideChapter.value) => { if (overlay.value !== 'guide') guideFrom.value = overlay.value; guideChapter.value = chapter; overlay.value = 'guide'; };
