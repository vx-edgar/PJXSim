# Custom shortcuts (approved by Edgar, 2026-12-28)

**Ask:** "inside the settings page, add shortcuts where we can customize shortcuts for each button, and each shortcut gets validated."

**Design:** a sixth Settings tab, **Shortcuts**, with every button of the bars and menus in groups. Click a row, press a key, and it is checked: free (saved at once), used by another button (asks, then moves the key and leaves the other button without one: Edgar's choice), or kept by the browser, the system or the app (refused, with the reason).

**Approaches for a taken key:** ask and move (picked); ask and swap (gives the other button a key nobody chose); refuse (two steps for a common wish).

**Calls made while building:** one list of refused keys for web and desktop; Esc, W A S D and the mouse stay fixed; buttons that open a list have no shortcut, so Surface and Structure are listed by their kinds instead; shortcuts are kept on the device with the other settings; with a window open only Save, Save as and Guide answer.

**Where:** `src/core/keys.ts` (names, built-in keys, check), `src/ui/run-keys.ts` (what each does), `src/ui/Shortcuts.tsx` (the tab).

**2026-12-29, Edgar: "I want the shortcuts to save along with the user".** They are kept as one text in the Firebase database of the access codes, `users/<uid>/keys`, readable and writable by that Google account only (`src/access/my-keys.ts`). The device keeps its own copy, so they work without internet. The first time on a device the account wins; after that the last change wins as a whole. Without a sign-in, or before the new rules are published, they stay on the device.

**2026-12-29, Edgar: "all preferences in the settings should be carried by the user. so it will work similarly across devices."** The other settings now go the same way (`src/access/my-settings.ts`, `carry.ts`), setting by setting instead of as a whole. They share the text of the shortcuts, under `+`, so the published database rules stay as they are and 1.7.1 still finds the shortcuts. A setting is sent only once it was changed, so a new device never puts the built-in values over someone's own. Not carried: the Claude connector (its key belongs to one computer) and the shared folder's IDs and secrets.
