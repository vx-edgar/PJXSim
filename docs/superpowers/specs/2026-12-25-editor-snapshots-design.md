# Snapshots of other people's versions, added as Options: design

Status: written for Edgar's approval on 25 December 2026. Nothing is built. Pictures (mock-ups): `docs/editor-snapshots/` in the project files.

## What Edgar asked for

- "When someone who isn't the author edits, can a snapshot be made automatically, and can that snapshot be assigned to an option?" (said in Tagalog on a call; translated).
- He said yes to a plan with pictures first.
- Standing rules that apply: only free services; the same on web, desktop and iPad.

## What the person sees

1. **The other person saves.** Their work becomes a snapshot with their name, time and device. The author's project does not change. They don't have to wait for the author to close it.
2. **The author is told.** A message, and a dot on Versions until they look.
3. **Versions** gets a part "From other people": picture, name, time and what changed, with **Add as option** and **Open**.
4. **Add as option** makes a new option named after the person and time, and switches to it. It is one normal edit, so Undo takes it back.

## Rules

- **Author** = the owner of the file in the shared folder, as Home shows and as the delete button uses.
- **Release edit** still hands over the project itself. After the author presses it, the other person's Save goes into the project, and the version from before their first save is kept as a snapshot, so it can come back. Without a release, their Save makes a snapshot.
- This changes one thing from today: a project the author only closed, without releasing it, can no longer be saved over by someone else.
- **One snapshot for each sitting.** Later saves update it until they close the project. Next time they open the project, they can carry on with their version or start from the author's.
- **What an option takes:** the snapshot's projectors from the option that person was on, plus new items they added. Items get new ids. Walls and models are shared by all options, so changed or deleted ones stay as the author has them, and Versions names them. **Open** shows the snapshot whole.
- **Nothing is deleted by itself.** Each person can delete the snapshots they own; the author can also hide one from the list.
- A client's share preview never contains snapshots. An option made from one is an option like any other, ticked or not in the share dialog.

## Approaches

- **A snapshot file beside the project (chosen).** A full project file in the `_pjxsim` subfolder, linked to the project by a file property. Uses the upload, picture and offline code we have. Each one takes the full size of the project in Google Drive.
- **Google Drive's own version history.** No extra space to manage, but Drive drops old versions by itself, and the other person's save would have to replace the author's project.
- **Put every edit straight in as an option.** No step for the author, but it changes the author's project without asking, and every save adds one.

## For the builder

- Builds on Release edit (`claude/project-thread-cogya0`): `save`, `letGo`, `openDrive`, `claim` and `flush` in `src/drive/drive.ts`. Start after that is merged.
- Release has to leave a lasting mark on the file (a property), because today it only clears the "in use" note, which looks the same as closing.
- Waiting (offline) saves must remember that they are a snapshot, or `flush` would write over the project.
- Comparing two projects and building the option is pure code in `src/model/`, with unit tests: groups, effectors and components holding projectors, new surfaces, imported models the author doesn't have.
- Two-person tests use `e2e/fake-drive.ts`. Update help texts, guide chapter 34, the Options chapter and `02-all-features.md`.
