# Access codes: design

Status: Edgar chose "30 one-time codes" on 24 December 2026. The rules were tested against Google's own database emulator; not yet with real Google accounts.

## What Edgar asked for

Google sign-in is free for everyone, so he wants about 30 random passwords to give out: "if i give the password. then i have control." Nothing may cost money.

## Approaches

- **One-time codes (chosen):** each belongs to the first Google account that uses it. He sees who used which and cancels one.
- **A list of allowed Gmail addresses:** he would need every address first.
- **Leave it open:** his projects are protected by the Drive folder either way.

## Decisions (mine unless marked)

- Codes sit in the free Firebase database that carries the live cursor. Its rules do the checking: only the owner reads the list, a code can be taken once, nobody can read another's.
- This sign-in asks only for name and email, so Google shows no warning and its limit of 100 people, which is about sensitive permissions, should not apply (Google's help pages; not stated in one sentence).
- The IDs reach the page at build time from the GitHub secret `PJX_ACCESS`, so they are not in the repo and the lock is off until Edgar sets it. The desktop's client secret is left out of the web page.
- Without internet the app opens for a week after the last check. A cancelled person's work is saved first and stays on the device.
- The owner needs no code. Share previews for clients are not locked.

## Limits

The page and the repo are public: the lock stops ordinary use, not someone who changes the code. Desktop versions up to 1.0.3 have no lock.
