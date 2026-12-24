# Shared folder on Google Drive, share links and the live cursor: design

Status: approved by Edgar on 24 December 2026 and built. Tested with a pretend Google only.

## What Edgar asked for

- Wherever he opens the app, he sees his projects. Two people, each with a normal Google account, no admin, and nothing that costs money.
- A share preview as a link: whoever has it can view. A PIN if he wants, 4 characters or more, and he can look it up again.
- A snapshot that never changes, or a live link; he ticks which options the client sees, and previews the page before sharing.
- On a live link the client sees a cursor with the editor's name.

## Approaches

- **OneDrive / SharePoint:** the real sign-in needs an admin of the company. Dropped.
- **Google Drive with his own registration (chosen):** free, no admin. Google shows a warning because the app is not verified; 100 accounts at most.
- **The cursor through Drive:** Drive only stores files, so it can't carry a moving cursor. **Firebase's free database (chosen)** can; it needs one more setup step.

## Decisions

- Scope is the full `drive`: the smaller `drive.file` is not documented to show files the other person made. The code touches only the projects folder and what it makes in it.
- Desktop: sign-in in the person's own browser, back on 127.0.0.1 with PKCE; the long-lived key sits in the system keychain. Web: Google's own window, about an hour.
- A save replaces a file only if it is still the version ours came from; else the person chooses. Drive has no conditional upload, so two saves within the same second or so can still meet; Drive keeps both versions.
- Who has it open: a note in the file's properties, renewed every 2 minutes, void after 5.
- PIN: the finished page is encrypted (AES-GCM, key from PBKDF2 with 600,000 rounds). The PIN is in `project.shares`, never in the client's page or on Drive's file properties. A short PIN can be guessed by someone determined.
- `public/view.html` shows the public file in a sandboxed frame without `allow-same-origin`: a stranger's file can't reach what the app keeps for this site.
- Live: the editor sends each changed item and the cursor's spot in the scene, at most every 120 ms; the client draws them on its own stage. The room's name is random and only inside the link's page. The database rules let only the two addresses write.
- New models, pictures and the report reach a live client with the next Save.
