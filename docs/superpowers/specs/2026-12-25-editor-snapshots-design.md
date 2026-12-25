# Add a snapshot as an Option: design

Status: revised 25 December 2026 after Edgar's messages that day. This part is not built yet. Pictures (mock-ups): 5 and 6 in `docs/editor-snapshots/` in the project files. Pictures 1 to 4 there show an earlier idea that is dropped.

## What Edgar asked for

- "On the other user can he ask for edit. Then the current editor approves it. When it gets approved it saves automatically, the person who ask the edit will automatically create snapshot."
- "The one who released the edit have snapshot of where left off. That can be saved to options."

## How it fits together

- Ask to edit, Approve, the automatic save and the snapshot at each handover, listed in Versions with **Open**, are built with Release edit (thread "Add Release button for shared projects").
- This part adds **Add as option** to each snapshot in Versions.
- One kind of snapshot: a full `.pjx` in the `_pjxsim` subfolder with the file properties `pjxSnap` (the project's file id), `pjxRev`, `pjxBy`, `pjxAt`.

## What the person sees

1. Versions shows the snapshot: whose it is, when, and its picture.
2. **Add as option** makes a new option named after the person and time, for example "Edgar 09:42", and switches to it. It is one normal edit, so Undo takes it back.

## Rules

- Whoever has the edit can add it, because it changes the project.
- The option takes the projectors of the option that was active in the snapshot, plus items in the snapshot that the project no longer has. Everything gets a new id. They come as loose items: out of their folders, with array and component copies as single items. Switched-off projectors are left out.
- Walls and models are shared by all options. One that changed since stays as it is in the project, and a message names it. **Open** shows the snapshot whole.
- An option made this way is like any other in the report and in share previews.

## Approaches

- **Copy the snapshot's projectors into a new option (chosen).** How options work today.
- **Let each option have its own walls and models.** Exact, but it changes what an option is, in the whole app.

## For the builder

- Pure code in `src/model/` with unit tests: `src/model/snapshot-option.ts` (written).
- A two-person test with `e2e/fake-drive.ts`. Update help texts and guide chapters 02, 24 and 34.

## Dropped

The first plan let the other person save beside the project without asking. Edgar chose asking and approving instead.
