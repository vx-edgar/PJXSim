# Claude connector

**What it is for:** letting Claude do the clicking.
The Claude connector lets Claude (in Claude Desktop or Claude Code on the same computer) operate PJX Sim for you. You can ask it things like "add two Panasonic 30k projectors aimed at the screen wall", "what is the coverage now?", "check clearance" or "save the project to my Desktop", and it does the work in the open project while you watch.

![Settings › Claude connector, connected](img/32-settings.jpg)

## How it works

The connector is a small program that Claude starts by itself. PJX Sim talks to it on this computer only (the address 127.0.0.1, never the network), and only with a secret key. Nothing goes through the internet apart from your chat with Claude itself.

- **Off by default.** Claude can do nothing until you switch on **Let Claude use PJX Sim** in Settings, and you can switch it off at any time.
- **Every change is yours to undo.** Each edit Claude makes is one undo step, labelled "Claude: …" in Versions, with a short message at the bottom of the screen. Undo (Ctrl/⌘ Z) takes it back like any other edit.
- **Files go only where you ask.** Claude saves, exports or opens a file at the path you give it, and will not replace an existing file unless you say so.
- **Brightness figures are estimates.** Claude reads the same planning estimates the app shows, not site measurements.

## Set it up in Claude Desktop (once)

1. Get **PJX-Sim-connector.mcpb** (from the PJX Sim project files, or make it with `npm run connector:pack`).
2. Double-click it. Claude Desktop opens and shows the PJX Sim connector. Click **Install**. (Or in Claude Desktop: **Settings › Extensions › Advanced settings › Install Extension…** and pick the file.)
3. Claude Desktop runs it with its own built-in Node.js, so there is nothing else to install.
4. The first time it starts, the connector makes its key file, **.pjxsim/connector.json**, in your home folder.

**Without the .mcpb file:** with Node.js installed, open **Settings › Developer › Edit Config** in Claude Desktop and add PJX Sim to `claude_desktop_config.json`, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "pjxsim": { "command": "node", "args": ["/full/path/to/pjxsim/connector/server.mjs"] }
  }
}
```

## Set it up in Claude Code

In a terminal, once:

```
claude mcp add pjxsim -- node /full/path/to/pjxsim/connector/server.mjs
```

Claude Desktop and Claude Code can both have it; the second one to start shares the first one's connection.

## Switch it on in PJX Sim

1. Open **Settings** (tool strip › File › Settings) and open the **Claude connector** tab on the left.
2. Switch on **Let Claude use PJX Sim**.
3. **Desktop app:** the key is read from `.pjxsim/connector.json` by itself. **Browser:** open that file (on a Mac, Finder › Go › Go to Folder… and type `~/.pjxsim`; on Windows, `%USERPROFILE%\.pjxsim`) and paste its text into **Connector key**.
4. The dot turns green and the line says **Connected**. A **Claude** button appears in the title bar while the connector is on; its dot is green when Claude is connected, grey while waiting for Claude to start, and orange when the key is missing or wrong. Click it to open this tab.

![Title bar with the Claude button, and a projector Claude added](img/32-claude.jpg)

## What Claude can do

| Ask for | What happens |
|---|---|
| What is in the project | Projectors (model, lens, lumens, position, aim, where the image centre lands, throw distance, image size, pixel size and lux there), surfaces, seats, groups, saved views |
| Coverage and brightness | Coverage, blend and shadow share, brightness (lux, an estimate) and pixel size over all or some surfaces |
| Projectors from the library | Searches the library, adds a model and lens, places it and aims it at a point |
| Change a projector | Model, lens, position, pan / tilt / roll, aim point, zoom, lens shift, lumens, resolution, on / off. Zoom and shift stay inside the lens range, as in the inspector |
| Surfaces and seats | Adds a wall, floor, box, column, curved screen, dome or sphere; moves, turns, resizes, renames or hides it; adds seats |
| Analysis and the view | Switches the analysis mode, points the camera (3D, Top, Front, Side, ISO or through a lens) and takes a screenshot to look at |
| Checks | Runs Check clearance and lists every side that is too close |
| Files | New project, open a project file, save, write the report (HTML to print as PDF) or the CSV, import a model or projector table |
| Undo / redo | Steps back or forward, as you would |

Claude uses the same units you see: metres with **Z up**, angles in degrees, lens shift in % of the image width (H) or height (V).

An imported model opens the size check card as usual: confirm its units yourself.

## When it doesn't connect

- **"Waiting for Claude"**: Claude Desktop (or Claude Code) isn't running, or the connector isn't installed or is switched off in Claude Desktop's Extensions.
- **"No connector key yet"**: install the connector and start Claude once; it makes the key file.
- **"The key does not match"**: the key file was made again. Paste its text into **Connector key** again (browser), or clear the field (desktop).
- Claude says **PJX Sim is not connected**: PJX Sim is closed, or **Let Claude use PJX Sim** is off.
- Another program already uses port 47321: set `PJXSIM_PORT` for the connector (Claude Desktop config `env`) to another number; the key file and PJX Sim follow it.
