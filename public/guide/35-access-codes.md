# Access codes

You decide who can use PJxSim. Each person needs a Google account and a code from you. It is free, and it uses the same Google project as the [shared folder](34-shared-folder.md).

## Opening PJxSim with a code

**What it is for:** people you gave a code to can use the app, and others can't.

**How to use it**

1. Press **Sign in with Google**. PJxSim only learns your name and email address, nothing from your Drive.
2. Type the code and press **Open PJxSim**. You do this once.

![The lock asks for the code](img/35-lock.jpg)

The code then belongs to your Google account. On your other devices, sign in with the same account; you don't need the code again. PJxSim also opens without internet, for up to a week after it last checked.

## Give and cancel codes

**What it is for:** the owner makes codes, sees who used each one, and stops one.

**How to use it:** open **Settings**, **Sharing**, **Access codes**. Only the owner sees this row once the lock is on.

- **Make 30 codes** adds random codes. Change **How many** for another number.
- **Copy** takes one code, and **Copy the free codes** takes all that nobody has used. Give each person a different one.
- A used code shows the person's email address and the date.
- **Cancel** stops a code. If someone uses it, they are locked out when PJxSim next checks: at the next start, or within a day while it stays open. Without internet it can take a week. Their projects stay on their device. **Allow again** gives the access back.

![The codes, with who used which](img/35-codes.jpg)

The lock stops ordinary use. The web page and the code of PJxSim are public, so someone who can program could get around it. Your projects have their own lock: only people you share the Google Drive folder with can open them. Desktop versions installed before the lock have no lock.

## Switch the lock on

**What it is for:** the one-time setup, done by the owner. Until then PJxSim opens for everyone.

**How to use it**

1. Set up the [shared folder](34-shared-folder.md#set-it-up) and [the live cursor](34-shared-folder.md#the-live-cursor) first. The codes use the same free database.
2. In Firebase, open the database's **Rules** tab, replace everything with the text below, put in your addresses, and press **Publish**. The address under `access` is the owner's, in two places.
3. In PJxSim, open **Settings**, **Sharing**, **Access codes**, and sign in with the owner's account. Press **Make 30 codes**.
4. Press **Copy the access line**. In the PJxSim repository on GitHub, open **Settings**, **Secrets and variables**, **Actions**, press **New repository secret**, name it `PJX_ACCESS`, and paste the line.
5. The lock is on from the next web update and the next desktop build. To switch it off, delete the secret and update again.

```
{
  "rules": {
    "rooms": {
      "$room": {
        ".read": true,
        ".write": "auth != null && auth.token.email_verified === true && (auth.token.email === 'you@gmail.com' || auth.token.email === 'partner@gmail.com')"
      }
    },
    "views": {
      "$share": {
        ".read": "auth != null && auth.token.email_verified === true && (auth.token.email === 'you@gmail.com' || auth.token.email === 'partner@gmail.com')",
        ".write": "auth != null && auth.token.email_verified === true && (auth.token.email === 'you@gmail.com' || auth.token.email === 'partner@gmail.com')",
        "on": { ".validate": "newData.val() === true" },
        "last": {
          ".write": "data.parent().child('on').val() === true && newData.exists() && (!data.exists() || data.child('at').val() < now - 2000)",
          ".validate": "newData.hasChildren(['at', 'id'])",
          "at": { ".validate": "newData.val() === now" },
          "id": { ".validate": "newData.isString() && newData.val().length <= 40" },
          "$other": { ".validate": false }
        },
        "times": {
          "$id": {
            ".write": "!data.exists() && newData.exists() && newData.parent().parent().child('last/id').val() === $id && newData.parent().parent().child('last/at').val() === now",
            ".validate": "newData.val() === now"
          }
        },
        "$other": { ".validate": false }
      }
    },
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid",
        "keys": { ".validate": "newData.isString() && newData.val().length <= 8000" },
        "$other": { ".validate": false }
      }
    },
    "access": {
      ".read": "auth != null && auth.token.email_verified === true && auth.token.email === 'you@gmail.com'",
      ".write": "auth != null && auth.token.email_verified === true && auth.token.email === 'you@gmail.com'",
      "codes": {
        "$code": {
          ".read": "auth != null && data.child('by/uid').val() === auth.uid",
          "by": {
            ".write": "auth != null && auth.token.email_verified === true && !data.exists() && newData.exists() && data.parent().child('made').exists() && !data.parent().child('off').exists()",
            ".validate": "newData.child('uid').val() === auth.uid && newData.child('email').val() === auth.token.email && newData.child('at').val() === now && newData.child('name').isString() && newData.child('name').val().length <= 100"
          }
        }
      },
      "people": {
        "$uid": {
          ".read": "auth != null && auth.uid === $uid",
          ".write": "auth != null && auth.uid === $uid && newData.isString() && newData.parent().parent().child('codes').child(newData.val()).child('by/uid').val() === auth.uid"
        }
      }
    }
  }
}
```
