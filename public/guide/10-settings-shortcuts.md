# Settings and shortcuts

## Settings

**Settings** (the gear in the tool strip) holds app settings. They are kept in this browser (or the desktop app), not in the project, so they apply to every project.

![Settings](img/10-settings.jpg)

- **Units**: show lengths in mm, cm, m or inches. Files always store metres.
- **View**: the **Dimension colour** new measurements start with, and **Projector beams** for all projectors (off shows only the selected projector's beam).
- **Graphics**: the line under the title names the graphics chip in use. Choose the renderer: **WebGL (classic)** is the stable default, **WebGPU (beta)** is newer; **Restart the 3D view now** switches. **Fast view** draws one pixel per screen point: smoother on high-resolution and laptop screens, slightly softer. **Plain projector bodies while moving** draws library projectors as plain boxes and lenses while you orbit, pan or drag, and brings the real models back when you stop. On a Windows laptop with two graphics chips, the desktop app asks for the fast one by itself; if the Graphics line still names a built-in chip, plug the laptop in and update its graphics driver. In Task Manager, the work shows under the Microsoft Edge WebView2 processes grouped below PJX Sim, so PJX Sim itself uses little memory.
- **Inspector**: the order of the inspector's sections. Choose the kind of item under **Sections for**, drag the rows into the order you want, and untick **Open** for sections that should start folded. **Reset these sections** goes back to the built-in order for that kind. The order is used in every project.

![The order of the inspector sections in Settings](img/10-inspector-sections.jpg)

- **Snapping**: whether new projects start with **Snap on**, and their **Move step** and **Rotate step**. **Use in this project** applies them to the open project now.
- **Update** (desktop app): your version, and the button to check for a new build or install it.
- **Claude connector**: **Let Claude use PJX Sim** lets Claude Desktop or Claude Code on this computer operate the app, with the **Connector key**. Off by default. See Claude connector.

**Done** closes the window.

## Shortcuts

| Key | Action |
|---|---|
| F1 | User guide |
| Ctrl/⌘ Z, Ctrl/⌘ ⇧ Z | Undo, redo |
| Ctrl/⌘ S | Save project file |
| Ctrl/⌘ C, X, V | Copy, cut, paste |
| Ctrl/⌘ D | Duplicate (repeats the last duplicate) |
| Ctrl/⌘ G, Ctrl/⌘ ⇧ G | Group, ungroup |
| Delete / Backspace | Delete the selection |
| Esc | Clear the selection |
| M, R, E, P, V, T | Move, rotate, scale, anchor point, select only, measure |
| ⇧ T | Tape: leave a dotted guide |
| ⇧ V | Save the current view to Views |
| N | Snap on / off |
| F | Frame the selection |
| H | Switch the selection on / off |
| G | Floor grid |
| B | Beams |
| W A S D | Fly (Shift: faster) |
| Alt/⌥ ↑, ↓ | Move the focused inspector section up or down |
| Alt/⌥ click | Aim the selected projector at a surface |

## The desktop app

PJX Sim also comes as a desktop app for Mac and Windows. It is the same app in its own window and works offline.

- **Home** opens as a window of its own at start-up; closing it then quits the app.
- Projects are kept by the app, like the browser keeps them. **Save** writes a project file wherever you choose.
- **Update to …** appears in the title bar and on Home when a new build is out. The app looks for one when it starts and every four hours. A test build says **(pre-release)**. Press the button once: it downloads the build, saves your work, installs it and restarts with the same project open, in the same view, with your undo steps. That works for a project you never saved to a file too. If your work can't be saved, it stops and tells you. **Check for updates** on Home and in Settings looks right away.
- The report opens in your web browser, where you print it or save it as a PDF.
- Videos on surfaces open again from their place on disk.

The browser version needs no install: open its page and it is always the newest build after a reload.
