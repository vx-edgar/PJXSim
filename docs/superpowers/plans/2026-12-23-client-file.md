# Client File Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A **Client file** button saves one `.pjxV.html` that opens the current stage in any computer browser, with its videos and images, to look around with view buttons, hover values, equipment and report, but not edit.

**Architecture:** A second Vite build turns a small viewer (`src/viewer/`) into one self-contained `dist/viewer.html` that reuses `createViewport`, `createSync` and the analysis shader. The app fetches that page, adds a compressed copy of the visible scene plus the videos, and hands it to `download()`. The viewer never imports `actions.ts` or `interact.ts`, so no editing code is in the file.

**Tech Stack:** TypeScript, Vite 8, three.js, Preact; the browser's own `CompressionStream` / `DecompressionStream`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-23-client-file-design.md`

## Global Constraints

- Start from the newest app branch (`claude/project-thread-hy0qb0`, PR 31, on 23 December; check for a newer one first).
- The client can orbit, pan, zoom and use the buttons in the spec: Views, Lux, Pixel density, Edge blending, Beams, Wireframe, Equipment, Report, Play / Pause, Reset view. Nothing they press is saved or edits the scene.
- File name `<project>.pjxV.html`.
- Works from `file://` with no network: no request other than `file:`, `data:` or `blob:`.
- Any lux / nits figure is marked an estimate. App and guide text is English.
- Every new control has an entry in `src/ui/help-text.ts`. Projects still open unchanged: `schemaVersion` stays 2.
- No size cap; over 25 MB the toast says it may be too big for email.
- Never write the desktop build tag in a commit message (see `.github/workflows/desktop.yml`).
- While fixing, run only the tests touched; the full suite once at the end.

## Review Focus

1. A project name with `</script>`, quotes or emoji: the file still opens and shows the name as typed. (Task 4)
2. A video not loaded on this machine: no file is saved, and the message names the video. (Task 4)
3. Two client files opened one after the other in the same browser: the second doesn't take Grid, Beams or units from the first through `localStorage`. (Task 6)
4. Hidden items, or items on another design option: absent from the file's data, not just unseen. (Task 2)
5. With no default view, a file made from a flat, lens or seat view, or from split view: opens in 3D and can orbit. (Task 2)
6. The default view is deleted, or its seat is: no crash, the file opens from the current 3D camera. (Task 2)
7. The hover number in a shadow, in a blend zone and with ambient light: agrees with the colour under the pointer. (Task 5)

## Files

| File | Job |
|---|---|
| `src/analysis/shader.ts` | decode video colours (existing fault) |
| `src/core/platform.ts` (new) | `isDesktop`, `pickFiles`, `toast`, `toasts`, `download`, moved out of `actions.ts` |
| `src/core/video.ts` | read a video's bytes; accept one from the file |
| `src/share/client-project.ts` (new) | the visible scene as a plain project; no DOM, unit-tested |
| `src/share/client-file.ts` (new) | gather the parts, write the HTML |
| `src/share/payload.ts` (new) | the shared data type, pack and unpack |
| `src/viewer/main.tsx`, `src/viewer/viewer.css`, `viewer.html`, `vite.viewer.config.ts` (new) | the client's page and its build |
| `src/scene/viewport.ts` | `orbitView()` |
| `src/library/meshes.ts`, `src/scene/people.ts` | hand out, and take in, library files |
| `src/ui/Legend.tsx` | `readOnly` |
| `src/viewer/hover.ts` (new) | the lux / pixel pitch under the pointer |
| `src/model/types.ts`, `src/actions.ts`, `src/ui/ViewBar.tsx` | the default view (star) |
| `src/ui/TopBar.tsx`, `src/ui/help-text.ts` | the button |

---

### Task 1: Videos on surfaces show their true colours

**Files:** Modify `src/analysis/shader.ts` (the `uHasContent` line and `withContent`). Test: `e2e/analysis.spec.ts`.

- [ ] **Step 1: Failing test** `a video on a surface has the same colour as an image of it`: a wall lit head-on by one projector on the `surface` pattern, content first a flat `rgb(120,40,160)` PNG, then a one-second `video/webm` of the same colour (recorded in the page with `MediaRecorder`, stored in IndexedDB as `pjx:video:v.webm`). Read one wall pixel from `vp.screenshot()` each time, away from the image-centre `+`:

```ts
for (const i of [0, 1, 2]) expect(Math.abs(video[i] - image[i])).toBeLessThanOrEqual(6);
```

- [ ] **Step 2:** `npx playwright test e2e/analysis.spec.ts --project=chromium --trace off -g "same colour"`. Expected: FAIL (about 180,110,204 against 118,39,158).
- [ ] **Step 3:** three.js decodes a `VideoTexture` only in its own materials. In `withContent`, set `uHasContent` to 2 when the texture is a `VideoTexture`, else 1. In the shader, 2 passes the texel through `sRGBTransferEOTF()` (three.js already puts it in every fragment shader); 0 stays black.
- [ ] **Step 4:** Run it again: PASS. Run it with `--project=webgpu` too; if that one fails, fix `withContent` in `src/analysis/node-shader.ts` the same way.
- [ ] **Step 5:** Commit "Videos on surfaces keep their true colours".

### Task 2: The default view, and the visible scene as a plain project

**Files:** Create `src/share/client-project.ts`. Modify `src/model/types.ts`, `src/actions.ts`, `src/ui/ViewBar.tsx`, `src/ui/help-text.ts`, `src/scene/viewport.ts`. Test: `tests/client-project.test.ts`, `e2e/client-file.spec.ts` (new).

**Interfaces — Produces:**
- `Project.defaultViewId?: string` (optional, so `schemaVersion` stays 2 and older files open)
- `actions.setDefaultView(id: string)`: stars it, or clears it when already starred; one undo step
- `openingView(p: Project, current: OpeningView): OpeningView`, with `type OpeningView = Omit<SavedView, 'id' | 'name'>`
- `clientProject(p: Project): Project`
- `vp.orbitView(): Omit<SavedView, 'id' | 'name' | 'mode'>`

- [ ] **Step 0: The star.** Failing e2e `star a saved view`: save two views, press the star on the second (`aria-pressed` true, first false), reload: still starred; press again: none; star it and delete the view: `defaultViewId` is undefined; Update and Rename keep the star. Then implement: a star button first in `SavedViewRow` (`aria-label` `Default view <name>`, `aria-pressed`, `data-help="view.default"`), `setDefaultView`, and `deleteView` clears a matching `defaultViewId`. Help entry: name "Default view", tip "Open the client file on this view", description "The client file opens on the starred view, and its Reset view button goes back to it. Press the star again to clear it."
- [ ] **Step 1: Failing unit tests** (build projects with `emptyProject`, `createSurface`, `createProjector`):

```ts
it('leaves out hidden items and other options', () => { expect(JSON.stringify(clientProject(p))).not.toContain('Secret wall'); }); // once hidden by its eye, once by its display layer, once by another option
it('flattens live copies', () => { const c = clientProject(p); expect(c.effectors).toEqual([]); expect(c.surfaces.length).toBe(resolveScene(p).surfaces.filter((s) => s.visible).length); });
it('looks the same when resolved again', () => { const pose = (x: any) => [x.id, x.position, x.rotation, x.scale, x.flip, x.holes]; expect(resolveScene(clientProject(p)).surfaces.map(pose)).toEqual(resolveScene(p).surfaces.filter((s) => s.visible).map(pose)); }); // with a line array, a flipped component copy and a room with a door
it('keeps only the assets it uses', () => { expect(Object.keys(clientProject(p).assets).sort()).toEqual(['content', 'logo', 'model', 'pattern']); });
it('keeps saved views, drops report settings and sprinkles', () => { const c = clientProject(p); expect(c.views.map((v) => v.name)).toEqual(['Front', 'Top']); expect([c.report, c.sprinkles]).toEqual([undefined, {}]); });
it('turns a seat view into a 3D camera at the same eye point', () => { const v = clientProject(p).views[0]; expect([v.kind, v.seatId, v.position]).toEqual(['persp', undefined, seatView.position]); });
it('opens on the default view, else the current camera', () => { expect(openingView({ ...p, defaultViewId: 'v2' }, now).position).toEqual(p.views[1].position); expect(openingView({ ...p, defaultViewId: 'gone' }, now)).toEqual(now); });
it('never keeps a path from this computer', () => { expect(JSON.stringify(clientProject(p))).not.toContain('C:\\'); }); // VideoRef.path
it('does not change the project it is given', () => { const before = JSON.stringify(p); clientProject(p); expect(JSON.stringify(p)).toBe(before); });
```

- [ ] **Step 2:** `npx vitest run tests/client-project.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3:** Implement on a `clone()` of `resolveScene(p)`: keep visible surfaces, active projectors, shown seats, cameras and measurements; `nodes`, `effectors`, `instances`, `viewLayers` empty; `views` kept, a `seat` view becoming `persp` with `zoom` 1 and no `seatId`; drop `parentId`, `viewLayerId`, surface `layerId`, `aimLock`, and measurement `aAt` / `bAt` / `offset` (their points are already in world metres). Keep `id`s, including copies' ids. Assets kept: `surface.model.assetId`, `surface.image`, projector `patternOptions.imageAssetId`, `logoAssetId`. A `VideoRef` keeps only a name; two different files with one name get `2-<name>`, and `clientVideos(p: Project): { name: string; ref: VideoRef }[]` (exported) lists them under the same names. If the door test shows a second cut, keep the doors and drop `holes` before resolving.
- [ ] **Step 4:** Run: PASS.
- [ ] **Step 5: Failing e2e** `orbitView is always a 3D camera`: after `setView('top')`, after `setView({ lens })`, and with four panes and Top active, `vp.orbitView().kind` is `'persp'`; the view on screen (`vp.view.value`) and its camera position are unchanged. From ISO it returns `'iso'`.
- [ ] **Step 6:** Implement `orbitView()` beside `currentView()`: the active pane if it is `persp` or `iso`; else, in split view, pane 3; else that pane's `persp` camera placed at `lastPersp`. Reads only: never calls `setView`.
- [ ] **Step 7:** Run both: PASS. Commit "Default view, visible scene as a plain project, and the last 3D camera".

### Task 3: Shared code the viewer can use without the editor

**Files:** Create `src/core/platform.ts`. Modify `src/actions.ts`, `src/core/video.ts`, `src/library/meshes.ts`, `src/scene/people.ts`, `src/ui/Legend.tsx`. Test: `tests/meshes.test.ts` (new), existing tests.

**Interfaces — Produces:**
- `platform.ts`: `isDesktop`, `toasts`, `toast`, `pickFiles`, `download`, same signatures; `actions.ts` re-exports them so no other import changes.
- `video.ts`: `videoBlob(v: VideoRef): Promise<Blob>` (rejects when missing); `addVideo(name: string, file: Blob): void`
- `meshes.ts`: `packedMeshes(keys: Iterable<string>): Record<string, Packed>` (export `Packed`; unknown keys skipped)
- `people.ts`: `PERSON_FILES(who: PersonId): string[]`, the `mid` and `far` `.glb` + `.jpg` paths under `library/people/`; `useFiles(files: Record<string, string>): void`, path to `data:` URL, tried before the network
- `Legend({ readOnly }: { readOnly?: boolean })`

- [ ] **Step 1:** Move the functions to `platform.ts`; `video.ts` imports from there. Run `npx tsc --noEmit && npx vitest run`: PASS, no other file edited.
- [ ] **Step 2: Failing test** in `tests/meshes.test.ts`: after `addMeshes({ a, b })`, `packedMeshes(['a', 'zz'])` equals `{ a }`.
- [ ] **Step 3:** Implement the functions above. `videoBlob`: on the desktop with a `path`, `readFile` from `@tauri-apps/plugin-fs`; otherwise `fetch` the player's object URL. If the desktop refuses a path from an earlier session, fall back to `fetch(convertFileSrc(path))`, which the player already uses. The `near` figures (0.7–0.9 MB each) are left out: when `useFiles` was called, `near` loads fail quietly and `mid` stays, as `people.ts` already handles.
- [ ] **Step 4:** `readOnly` in Legend renders no input, select or button (units, range, Fit, Auto, steps, ambient presets), no area bars, and never calls `compute` (slow, and it needs `app.actions`); bands, unit and "estimate" stay; a set ambient shows as "Includes N lx of ambient light".
- [ ] **Step 5:** `npx vitest run` and `npx playwright test e2e/smoke.spec.ts e2e/people.spec.ts --project=chromium --trace off`: PASS. Commit "Split platform helpers from the editor; share library files".

### Task 4: Build the viewer page and write the client file

**Files:** Create `src/share/payload.ts`, `src/share/client-file.ts`, `src/viewer/main.tsx`, `src/viewer/viewer.css`, `viewer.html`, `vite.viewer.config.ts`. Modify `package.json`, `tests/bundle-size.test.ts`. Test: `tests/payload.test.ts`, `e2e/client-file.spec.ts`.

**Interfaces:**
- Consumes: everything Tasks 2 and 3 produce.
- Produces:

```ts
// payload.ts
export interface ClientData { project: Project; view: OpeningView; look: ViewLook; report: string; solo: string | null; units: LengthUnit; measureColor: string;
  meshes: Record<string, Packed>; files: Record<string, string>; date: string }
export const pack: (d: ClientData) => Promise<string>;   // JSON, gzip, base64
export const unpack: (b64: string) => Promise<ClientData>;
// client-file.ts
export function clientHtml(page: string, parts: { data: string; poster: string; title: string; videos: { name: string; type: string; b64: string }[] }): Blob;
export function saveClientFile(app: App): Promise<void>;
```

- [ ] **Step 1: Failing unit tests** in `tests/payload.test.ts`: `unpack(await pack(d))` equals `d`; `clientHtml` with title `</script><b>"Ü 🎭` contains `&lt;/script&gt;&lt;b&gt;&quot;Ü 🎭` in `<title>` and no raw `<b>`; a page without the marker `<!--pjx-client-data-->` throws `The client page is missing from this build`.
- [ ] **Step 2:** Implement `payload.ts` and `clientHtml`. The marker is replaced by the poster block, `<script type="application/octet-stream" id="pjx-data">` and one `<script type="application/octet-stream" data-video data-type>` per video. Assemble as `new Blob([...])`, not one long string, so big videos don't hit the string limit; base64 comes from `FileReader.readAsDataURL`.
- [ ] **Step 3: The build.** `npm run build` becomes `tsc --noEmit && vite build && vite build -c vite.viewer.config.ts`. The second config: input `viewer.html`, `outDir: 'dist'`, `emptyOutDir: false`, `publicDir: false`, `modulePreload: false`, `codeSplitting: false`, an alias that swaps `node-parts` for an empty module (the client file always uses the classic renderer), and a small plugin that inlines the JS and CSS **in `writeBundle`**. (Inlining in `generateBundle` leaves `__VITE_PRELOAD__` in the code and models fail to load.) The plugin stores the JS gzipped + base64 with a short starter that unpacks it into an inline `<script type="module">`: a module can't be loaded by address from `file://`.
- [ ] **Step 4:** Extend `tests/bundle-size.test.ts`: `dist/viewer.html` exists, is under 900 KB, and has no `<script src` or `<link rel="stylesheet"`.
- [ ] **Step 5: The viewer** (`src/viewer/main.tsx`), in this order: unpack; `addVideo`, `addMeshes`, `useFiles`; set `defaults` (units, dimension colour, renderer `webgl`, `fastView` and `quickBodies` off) and `solo`; `createStore`, `createViewport`; left drag `ROTATE`, right drag `PAN`; load the project through `parseProject`; `await vp.sync.whenLoaded()`; `applyView(view)`; hide the poster. Page: logo and project name top left; `<Legend readOnly />` only in Pixel size, Brightness, Overlap, Sharpness and Cameras modes; at the bottom "Drag to look around · Right-drag to slide · Scroll to zoom" and **Reset view** (`applyView(view)` again, with its mode and blend). The other buttons come in Task 5. The page's icon is `src-tauri/icons/icon.svg` as a `data:` URL; `<AppLogo />` and "PJX Sim" sit top right. On a touch screen: "One finger to look around · Two fingers to slide or zoom". No keyboard shortcuts.
- [ ] **Step 6: The poster:** `vp.snapshot(view, 1400, 900)` of the opening view behind the page, with "Open this file in Chrome, Edge, Firefox or Safari on a computer to look around in 3D." The script hides it when the stage is ready, and keeps it with "This browser can't show the 3D view" if WebGL 2 or `DecompressionStream` is missing.
- [ ] **Step 7: `saveClientFile`:** `await vp.sync.whenLoaded()`; collect every video from `clientVideos()`; if any `videoMissing`, `toast('Can’t make the client file: pick these videos again first: a.mp4, b.mp4', 8000)` and stop; fetch `viewer.html`; gather the used meshes and people; `report = await reportHtml()` (its default options). `reportHtml` also fits the colour ranges, so after it set the client project's `settings.ranges` to `rangeFor(settings, key)` for both keys, `autoRange` to false, `brightnessUnit` to `lux` and `pixelUnit` to `mm`. `view = openingView(p, { ...vp.orbitView(), mode })`; `look` is the stage's look, applied first, for views saved before looks were kept. `download('<project>.pjxV.html', bytes, 'text/html')`: check that `download()` keeps both extensions on the desktop, in the browser and in the preview. Then toast `Client file ready: 4.3 MB. It opens in any computer browser.`; from 25 MB add ` It may be too big for email: send it with a file-transfer link.` Show `Making the client file…` meanwhile.
- [ ] **Step 8: e2e** in `e2e/client-file.spec.ts`. Call `saveClientFile` through `window.__pjx`, save the download, open it with `file://` in a new context with `offline: true`, and check:
  - the stage draws, there are no page errors, and every request is `file:`, `data:` or `blob:`
  - a wall pixel matches the app's own `vp.snapshot` at the same view within 6 per channel, for an image and for a video (paused on its first frame)
  - the video's pixels change over 2 seconds
  - a drag moves the camera; **Reset view** brings it back within 1 mm
  - click, `Delete`, `Ctrl+Z`, `M` + drag: `store.project.value` stays the same object
  - an imported model, a library projector and a person all have a mesh in the scene
  - project name `</script>"Ü 🎭` shows as typed
  - a missing video: no download, and the toast names it
  - with `javaScriptEnabled: false`: the poster and its sentence are visible
- [ ] **Step 9:** `npm run build && npx vitest run && npx playwright test e2e/client-file.spec.ts --project=chromium --trace off`: PASS. Commit "Client file: the stage in one HTML page, look only".

### Task 5: The client's buttons

**Files:** Create `src/viewer/hover.ts`. Modify `src/viewer/main.tsx`, `src/viewer/viewer.css`. Test: `tests/hover.test.ts`, `e2e/client-file.spec.ts`.

**Interfaces — Produces:**

```ts
// shadowed: from createOcclusionTester; null = no light lands here
export function hoverValue(projectors: Projector[], point: Vec3, normal: Vec3, s: Settings, shadowed: (x: Projector, p: Vec3) => boolean): { lux: number; pitch: number } | null;
```

- [ ] **Step 1: Failing unit tests** in `tests/hover.test.ts`: one projector gives `luxAt(...)` and `pixelSizeAt(...)`; two overlapping with `blend` on give the weighted mean, with it off the sum; a shadowed projector adds no light but keeps its blend weight; `ambient` 5 adds 5; the pitch is the finest of those that land; all shadowed gives `null`.
- [ ] **Step 2:** Implement, with the app's own functions:

```ts
let W = 0, blended = 0, sum = 0, pitch = Infinity;
for (const x of projectors) {
  const lux = luxAt(x, point, normal, s.efficiency);
  if (!lux) continue;
  const w = blendWeight(x, point);
  W += w;
  if (shadowed(x, point)) continue;
  sum += lux; blended += w * lux; pitch = Math.min(pitch, pixelSizeAt(x, point, normal)!);
}
return pitch < Infinity ? { lux: (s.blend ? blended / W : sum) + (s.ambient ?? 0), pitch } : null;
```

- [ ] **Step 3: Failing e2e**, on the file from Task 4:
  - **Lux**: pressed; scale shown; hover on the wall shows `NNN lux` and `estimate`; the number falls inside the colour step drawn under the pointer; lower in a person's shadow; "No projection here" on an unlit side; press again: the picture is back, no number
  - **Pixel density** switches Lux off; hover shows `N.N mm` and `NNN px/m`
  - **Edge blending**, **Beams**, **Wireframe** toggle `aria-pressed` and change the picture; they start as on the stage
  - **Views** lists the saved names, the default one with a star; picking one applies camera, mode and look; absent with no saved views; a flat view slides on left drag and stays flat
  - **Reset view** after picking another view and pressing Lux: the default view's camera, mode and look
  - **Pause** stops every video (pixels stay the same for 2 seconds), then reads **Play**; absent with no video
  - **Equipment**: for two models and a stack of 2, the quantities and Total row equal the report's "Projectors used" table
  - **Report**: the frame shows "page 1 of"; Close and Escape return to the stage; it has the print button; no network request
  - every button works from the keyboard and has a name; at 390 px wide the bar scrolls sideways and nothing is cut off
- [ ] **Step 4:** Implement in `main.tsx`. Lux and Pixel density set `settings.mode` (`brightness` / `pixels`, or back to `coverage`). Build `createOcclusionTester(vp.renderer, vp.scene, litProjectors(p, solo.value), 1024)` once, on the first press. Hover ray-casts `vp.sync.surfaceRoots()` on `SURFACE_LAYER` (skip truss and scaffold), not while dragging; a tap does the same on touch. Views: `applyView`, then mode and `look.blend`, as `actions.goToView` does; set the left button to `PAN` for flat views, `ROTATE` for 3D. Equipment: `modelTotals`, `countUnits`, `totalLumens`; cameras, screens (`screenById`) and `structureReport` rows only when there are any. Report: `<iframe srcdoc>`, created only while open.
- [ ] **Step 5:** `npx vitest run tests/hover.test.ts` and `npx playwright test e2e/client-file.spec.ts --project=chromium --trace off`: PASS. Commit "Client file: views, lux, pixel density, blend, beams, wireframe, equipment, report".

### Task 6: The button, the guide and a check on real machines

**Files:** Modify `src/ui/TopBar.tsx`, `src/ui/icons.tsx`, `src/ui/help-text.ts`, `src/main.tsx`, `src/viewer/main.tsx`, `public/guide/00-whats-new.md`, `09-report.md`, `12-questions.md`, `docs/checklists/phase-1.md`. Create `public/guide/img/09-client-file.jpg`. Test: `e2e/client-file.spec.ts`.

- [ ] **Step 1: Failing e2e** `the Client file button saves <project>.pjxV.html`; and `two files keep their own look`: in one browser context open a file made with Beams on and Grid off, then one made with Beams off and Grid on; each shows its own.
- [ ] **Step 2:** Add **Client file** after **Report** in the File group, loading `client-file.ts` with `import()` so the main chunk stays under 1.5 MB. Help entry `File › Client file`: tip "Save a file your client can open in a browser", description "Saves what the stage shows now, with its videos and images, as one HTML file. Your client opens it in a computer browser, without PJX Sim, and can look around, read lux and pixel size, and open the equipment list and the report, but not change anything. Star a saved view to choose where it opens."
- [ ] **Step 3:** If the two-files test fails, the viewer replaces `localStorage` use: import `src/viewer/no-storage.ts` first, which gives `defaults.ts` and `viewport.ts` an in-memory store instead.
- [ ] **Step 4:** Run `e2e/client-file.spec.ts`, `e2e/help.spec.ts` and `e2e/layout.spec.ts` (the tool strip must still fit at 1366 px): PASS.
- [ ] **Step 5:** Guide: "Send a client file" in chapter 9 with a picture, saying that the technical report travels inside; the star where the guide explains saved views; in Questions, "My client opened the file on an iPhone and sees only a picture" and "The video is dark on the client's computer" (use H.264 .mp4). One line in What's new. Checklist section "Client file" with one line per rule in the spec.
- [ ] **Step 6:** Full run once: `npm test`, `npm run build`, `npm run e2e`. Take screenshots of the button and the client page, and make the PDF report Edgar expects in `docs/app-review/client-file/`.
- [ ] **Step 7:** Commit, open the PR, then update the browser preview. `viewer.html` must be in the upload; note it in the project memory `html-preview.md`.
- [ ] **Step 8: With Edgar:** a file with his own video, made by the preview and later by the desktop app, opened in Safari on his Mac and in Edge or Chrome on his Windows laptop.
