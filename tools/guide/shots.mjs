// Every picture of the user guide (public/guide/img). Build and serve the app first:
//   npm run build && npx vite preview --port 4173 &   then   node tools/guide/shots.mjs            (all)
//                                                     or     node tools/guide/shots.mjs 04 18      (chapters 04 and 18)
// Pictures are named after their chapter, so a renamed control or a new feature needs only that chapter run again.
// Taken by hand, not here: 06-paste, 01-inspector-drag, 03-progress, 06-anchor, 13-lineup, 13-periscope, 13-christie, 26-*, 32-*, 34-* (the last ones with a pretend Google: e2e/fake-drive.ts).
import { start } from './scenes.mjs';
import a from './chapters-1.mjs';
import b from './chapters-2.mjs';

const browser = await start(), want = process.argv.slice(2);
for (const [k, fn] of Object.entries({ ...a, ...b }).sort(([x], [y]) => x.localeCompare(y))) if (!want.length || want.includes(k)) {
  try { await fn(); } catch (e) { console.log(`chapter ${k} failed: ${e.message.split('\n').slice(0, 3).join(' | ')}`); process.exitCode = 1; }
}
await browser.close();
