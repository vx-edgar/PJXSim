# Two people editing one project at the same time: design

Status: on hold by Edgar since 25 December 2026, not approved. Nothing is built. Release edit (turn-taking) was built instead. Pictures (mock-ups): `docs/edit-together/` in the project files.

## What Edgar asked for

- "Is it possible to have 2 users working on the same file simultaneously at the same time?" After reading how Mapping Matter does it, he chose "Both edit at the same time" over taking turns.
- Standing rules that apply: only free services, the same on web, desktop and iPad, our own look and wording.

## Goals

- Two people open the same project from the shared folder and both change it. Each sees the other's changes within about a second.
- Nobody loses work without being told.
- Undo takes back only your own changes.

## Not in this version

- Chat, comments, following the other person's camera, voice.
- Editing together on projects that are not in the shared folder.
- Clients editing through a share link. Links stay look-only.

## What the person sees

1. **Joining.** Opening a project someone has open offers **Edit together** first, then Open to look and Open a copy.
2. **Who is there.** Initials in the top bar, in each person's colour. The other's cursor on the stage, with their name.
3. **What they hold.** The item the other person is changing has a frame in their colour and their name in the Scene list. You can select and look at it, but not change it until they let go.
4. **Your own view.** Camera, selection, tool, design option, active layer and analysis mode stay yours.
5. **Undo.** Takes back your last change. If the other person has changed that item since, it is skipped, and a message says so.
6. **Save.** Either person saves for both; both see "Saved".
7. **Leaving.** Closing the project leaves the session. The other person carries on.

## Approaches

- **Send each changed item through the Firebase database already set up (chosen).** The live link already does this one way, item by item. No new dependency, and it is free. We write the merging and undo ourselves.
- **A ready-made merging library (such as Yjs).** Merges finer than whole items and handles long offline work well. It would mean a new dependency and rebuilding the store around it. More than two people need.
- **One lock for the whole scene, passed quickly.** Simplest, but two people could not drag two projectors at once, which is the point of the request.

## How it works

- **The shared copy.** While a project is open for editing, `desks/<file id>` in the database holds its parts: every item by kind and id, plus the small shared settings, each as JSON text. The Drive file stays the saved version. The first person fills the desk; the next one reads it. When the last person leaves, it is removed.
- **Own feed.** The client feed (`src/share/live.ts`) leaves out folders, hidden items and more, so the desk has its own list of parts covering the whole project. The comparing (`changes`) and listening (`hear`) code is reused.
- **Personal fields.** `activeLayerId` and `activeViewLayerId` are in the project today. They are not sent.
- **Changes in.** Remote changes enter the store by a new route that updates the project without adding an undo step.
- **Holding an item.** A hold starts with a drag or an edit and ends 3 seconds after the last change, so nobody blocks an item by leaving it selected. A hold also lapses after 10 seconds without a sign of life. A hold on a group covers its members, because moving a group moves them.
- **Two people grab the same item in the same moment.** The database takes one hold; the other person's change goes back, with a message.
- **Undo.** Each step keeps the before and after of the items it changed, in place of a whole project. Undo puts back only those, and only where the item is still as you left it. Outside a session it must behave exactly as now.
- **Deleting.** A held item can't be deleted by the other person. Deleting a group someone else has just added to keeps the new item, at the top level.
- **Models and pictures.** Imported files are too big for the free database. They go to the shared folder as a separate file, and the desk names it. Until it arrives, the other person sees a box with the file's name.
- **Saving.** Save writes the project as it is on the desk, and records which version of the Drive file the desk matches, so both people's copies count as saved and the "changed in two places" question stays away.
- **No internet.** You keep working on your device. On return, items only one of you changed merge by themselves. If you both changed the same item, the existing question asks which version to keep.
- **Different app versions.** If the project format differs, the older app opens it to look only, and says to update.

## Security

- The desk is readable and writable only by the listed editors, unlike client rooms, which anyone with the link can read. This needs new database rules, which Edgar pastes once in Firebase. The app must say so plainly when the old rules are still in place.

## Free limits

Firebase's free plan: 100 connections, 1 GB stored, 10 GB downloaded a month (read from Google's pricing page through a summarising tool, 25 December 2026). An estimate, not a measurement: one projector is about 2 KB, sent at most 8 times a second while dragging, so an hour of dragging without a pause is about 60 MB for the one person receiving it. That is far inside the limit.

## Risks

- **Undo is the core of the app.** It changes for everyone, not only in a session. Do it first, on its own, with the full tests.
- **Real Google and two real devices** can't be tested here, only a pretend Drive and database with two browsers.
- **Web sign-in lasts about an hour.** An expired sign-in must pause the session and keep the work, not end it.
- **The main code file is close to its size limit**, so this loads only when a shared project is opened.

## Order of work

Each step is its own pull request and leaves the app working.

1. Undo by item in place of whole projects. Nothing looks different.
2. The desk: joining, changes both ways, initials and cursors.
3. Holding items, Save for both, leaving.
4. Models and pictures, no internet, expired sign-in.
5. Guide chapter, new database rules and the steps for Edgar.

## Tests

- Unit: taking a project apart and putting it back gives the same project; undo skips items the other changed; merging after no internet.
- Two browsers on the pretend Drive and database: both drag different items; both grab the same one; one undoes; one saves; one loses the connection; one imports a model.
- All existing undo, save and live link tests still pass.

## My calls, for Edgar to change if he likes

- Holds end 3 seconds after the last change.
- Save stays a button; there is no automatic save to the shared folder.
- No limit on the number of editors, but it is designed and tested for two.
