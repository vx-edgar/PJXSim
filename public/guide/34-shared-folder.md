# Shared folder on Google Drive

Your projects in one Google Drive folder, on every device, for you and the person you share the folder with. It is free: nothing here needs a payment card.

![The Dashboard with the shared folder](img/34-home.jpg)

## Projects in the shared folder

**What it is for:** opening PJxSim anywhere, on a Mac, on Windows or on an iPad, and finding the same projects.

**How to use it**

1. Press **Sign in with Google** on the **Dashboard**. Google warns that it has not verified the app. That is expected, because the registration is your own: press **Advanced**, then **Go to PJxSim**.
2. **Shared folder** lists every project in the folder. Click one to open it.
3. **Save** a new project and choose **Shared folder**. From then on Save writes there. The title bar says when it was last saved.

![Save asks where the project should live](img/34-save.jpg)

Each project shows its **author**, the person who first saved it in the folder, and the date and hour it was last saved. If someone else saved it last, their name follows the hour. Press the **List** button beside **Search** to see them as a list.

![The shared folder as a list](img/34-list.jpg)

Only projects directly in the folder show, not those in folders inside it. **On this device** still lists what you worked on here.

On the web version and the iPad, Google's sign-in lasts about an hour, also when you close PJxSim and open it again; press the button again after that, or see [Stay signed in on the web and the iPad](#stay-signed-in-on-the-web-and-the-ipad). The desktop app stays signed in.

## Stay signed in on the web and the iPad

**What it is for:** signing in once per device instead of every hour.

**How to use it**

1. On a computer, open your [Google clients](https://console.cloud.google.com/auth/clients) and click the one of type **Web application**. Copy its **client secret**. If Google shows only its last characters, press **Add secret** and copy the new one straight away.
2. In PJxSim, open **Settings**, **Sharing**, **Shared folder**, **Change the folder or IDs**. Paste it in **Web client secret**, press **Use this folder**, and sign in.
3. Press **Copy the setup code** and send it to your iPad. There, open the same place, paste it in **Setup code**, press **Use this code**, and sign in once more.

![The web client secret in Settings](img/34-stay.jpg)

PJxSim then stays signed in until you press **Sign out on this device**. The key that does this opens your whole Google Drive and stays in the browser of that device, so lock the device with a passcode. If you lose it, remove PJxSim on [your Google account page](https://myaccount.google.com/connections).

## Your author name

**What it is for:** showing your own name instead of the one of your Google account.

**How to use it:** open **Settings**, **Sharing**, **Shared folder** and type it in **Author name**, then press **Enter**. You need internet and to be signed in.

![Author name in Settings](img/34-author.jpg)

Everyone who uses the folder sees it: on the **Dashboard**, when you have a project open, on [snapshots](#snapshots) and beside [the live cursor](#the-live-cursor). It also covers the projects you saved before, and your other devices take it by themselves. Clear the field to go back to the Google name.

## Rename a shared project

**What it is for:** giving a project a better name for everyone.

**How to use it:** on the **Dashboard**, in **Shared folder**, point at a project and press the pencil at its top right (on an iPad it is always there). Type the name and press **Enter**. You can also type it in the title bar and save. When another project in the folder has that name, yours gets a number.

![A project being renamed on the Dashboard](img/03-rename.jpg)

Everyone who uses the folder can do this, also while someone has the project open: theirs takes the new name at their next Save. If the folder has a project with that name already, the new one gets a number. You need internet and to be signed in. A name changed under **On this device** goes to the shared folder at the next Save.

## Duplicate a shared project

**What it is for:** starting the next job from the last one, or trying a big change, without touching the original.

**How to use it:** on the **Dashboard**, in **Shared folder**, point at a project and press the copy button at its top right (on an iPad it is always there). You need internet and to be signed in.

![The copy button on a shared project](img/34-duplicate.jpg)

The copy, named "… copy", is a file of its own in the shared folder, with you as its author. It holds what was last saved there, so if someone has the project open, their newest changes are not in it yet. A project of yours that is still waiting to upload gets the button once it is up.

## Delete a project

**What it is for:** clearing old projects out of the shared folder without opening Google Drive.

**How to use it:** on the **Dashboard**, point at a project in **Shared folder** and press the bin button at its top right (on an iPad it is always there), then **Delete**. Only projects your own Google account put in the folder have the button: nobody else can delete them.

![The bin button and its question](img/34-delete.jpg)

It leaves the Dashboard for everyone, and its file moves to a folder named **Archive** inside your shared folder, where it stays until you remove it in Google Drive. It leaves **On this device** too, on the device where you delete it, unless that copy has changes that are not in the shared folder. A copy on another device stays there. Preview links you shared keep working.

To use a deleted project again, download its file from **Archive** in Google Drive and open it with **Open a project file** on the Dashboard. Or move the file back to the shared folder in Google Drive, and it is on the Dashboard again.

## When someone has it open

**What it is for:** two people never overwrite each other's work.

**How to use it:** a project in use says who has it, and opening it asks:

- **Open to look** shows everything and changes nothing: see [Looking only](#looking-only).
- **Open a copy** makes your own copy beside it.

When it is open on another device of your own, nothing is asked: see [Switch to another device](#switch-to-another-device).

![Someone has it open](img/34-open.jpg)

### Switch to another device

**What it is for:** starting on the Mac and going on with the iPad, or the other way round.

**How to use it:** open the project on the new device, signed in with the same Google account. If you already have it open there to look, press **Edit here** beside its name.

- The old device saves and releases the project by itself. A bar on the new one shows how far it is, and then you edit there. The old device now only looks.
- It takes from ten seconds up to about a minute when PJxSim is behind other windows, plus the time of the upload.
- The old device may be asleep, offline or unable to save. After a little over a minute PJxSim tells you so, and you choose: **Try again**, **Open to look**, **Open a copy**, or **Edit here** from the last save. What was not saved stays on the old device, and PJxSim asks there which one to keep.
- An iPad stops PJxSim while you use another app, so it saves the shared project when you leave it.

![The new device waits while the old one saves and releases](img/34-switch.jpg)

### Not used for 30 minutes

**What it is for:** a project left open on a desk does not keep the others out.

**How to use it:** nothing to do. After 30 minutes without mouse, touch or keys in PJxSim, it saves the shared project and releases it. The note beside its name says so, and anyone can press **Edit**, you too.

- It needs internet and your Google sign-in. Without them your changes stay on the device, and the project is free after about five minutes.

### Looking only

**What it is for:** following someone's work without touching it.

**How to use it:** open the project **to look**.

- The mouse pointer is a padlock over the 3D view and the fields. On a tablet, **View only** shows in amber beside **Ask to edit**.
- Click anything to see its values. The handles stay hidden, the fields are grey, and nothing moves or gets deleted.
- With the [live cursor](#the-live-cursor) set up, their changes show on your screen as they work, and so does the option they switch to. You also see their cursor with their name, on the spot they point at. Without it, your screen follows each time they save.
- You still choose your own view, analysis and scale. You can look at another option too, until they switch.
- If their change leaves nothing in your view, such as a switch to an option that stands somewhere else, the view turns to what they have.
- A model or picture they add shows after their next Save. Until then a message beside the project name says so for models, so an empty stage is no surprise.
- To change something, press **Ask to edit**.

![Above, the person who edits; below, the one who looks](img/34-look.jpg)

### Release edit

**What it is for:** handing the project to the other person, without closing it.

**How to use it:**

1. When you are done, press **Release edit** beside the project name. It saves your changes first.
2. The other person, who has it **open to look**, sees **Free to edit** within about ten seconds and presses **Edit**. They get your latest version.
3. They press **Release edit** when it is your turn again.

Going to the **Dashboard** does the same by itself: PJxSim saves the last state, releases the project and closes it. Open it again to go on. If the save can't go up, for example without internet, the project stays yours until it has.

![Release edit, and Edit for the other person](img/34-release.jpg)

### Ask to edit

**What it is for:** asking the person who has the project open to let you edit it.

**How to use it:**

1. Open the project **to look** and press **Ask to edit** beside its name. **Cancel** takes the request back.
2. The person who edits sees your name within about ten seconds, with **Approve** and **Not now**.
3. **Approve** saves their changes and hands the project over. You can edit by yourself, from their latest version. With **Not now** they go on, and you are told so.

![Ben asks to edit, and Ana can approve](img/34-ask.jpg)

A request lapses about five minutes after you close PJxSim.

### Snapshots

**What it is for:** going back to where someone left off, before the next person's changes.

**How to use it:** PJxSim keeps a snapshot by itself each time someone releases the project or approves a request, and you can [add your own](03-home-and-projects.md#snapshots). Open the project, press **File › Versions**, and press **Open** on the snapshot you want. It opens as a project of its own, so the shared one stays as it is.

**Add as option** puts the snapshot in the project you are editing, as a new [design option](24-layers-and-options.md#design-options) with the snapshot's name, or the person and the time. You can then switch between the two layouts. Undo takes it back.

- The option holds everything the snapshot had: surfaces, models, projectors, anchors and arrays, switched-off items too. Your other options stay as they are.
- The bin deletes a snapshot for good. It works only on the ones you made yourself, by hand or by releasing; someone else's stay. PJxSim keeps a new one at your next release.

![Snapshots under Versions](img/34-snapshots.jpg)

Only one person edits at a time. What you change after releasing is not saved while the other person has it, so press **Edit** first.

The note also goes away when they open another project, and at the latest five minutes after they close PJxSim. If a project was changed in two places anyway, PJxSim asks which one to keep, or keeps both.

## Saving

**What it is for:** going on with your work straight after **Save**, also with a big model on a slow connection.

**How to use it:** press **Save**. The project is saved on this device at once, and the amber light goes off. The upload follows by itself: the title bar says **Uploading to Shared folder**, a bar in the bottom left corner shows how far it is, then **Saved to Shared folder** with the time. You can keep working, save again, open another project or go to the **Dashboard** meanwhile.

![The upload goes on while you work](img/34-upload.jpg)

- The other person can edit only once the upload is done, so they always start from your last save. **Release edit** and **Dashboard** wait for it.
- If you open the project again from the **Dashboard** while it uploads, it is still yours to edit.
- In the desktop app you can close PJxSim during an upload: the window goes away, the upload finishes in the background, and then PJxSim quits by itself. Open it again meanwhile to go on working.
- If the upload can't finish, for example without internet, nothing is lost: it starts again the next time you open PJxSim on that device. The same goes for **Quit** in the Mac's Dock menu and for shutting the computer down, which stop PJxSim at once.
- A page can't go on once it is closed. On the web and the iPad the bar says **Don’t close this page yet** while it uploads. A browser on a computer also asks before it closes; an iPad can't, so wait for **Saved to Shared folder**.
- A project with more than about 375 MB of models is too big for the shared folder.

## Without internet

**What it is for:** working on a site with no connection.

**How to use it:** projects you opened before open from this device; the others say **Needs internet**. The Dashboard says **Offline** when Google does not answer twice in a row, and tries again every 30 seconds. Save works as always, and the title bar says **Waiting to upload**. The project goes up by itself once you are online and signed in.

## Set it up

You do this once. It takes about fifteen minutes. Google renames its menus now and then, so a button can be called slightly different.

**The folder**

1. In Google Drive, make a folder for your projects. Share it with the other person as **Editor**. Every Google account that signs in here needs this, also a second one of your own; without it PJxSim says the account can’t open the shared folder.
2. Right-click it, choose **Share**, then **Copy link**. Keep that link.

**The registration**

1. Open [console.cloud.google.com/projectcreate](https://console.cloud.google.com/projectcreate), name the project `PJxSim` and press **Create**. Don't add billing.
2. Open [the Drive API page](https://console.cloud.google.com/apis/enableflow;apiid=drive.googleapis.com) and press **Enable**.
3. Open [Branding](https://console.cloud.google.com/auth/branding) and press **Get started**. App name `PJxSim`, your email, **External**, your email again, agree, **Create**.
4. In [Branding](https://console.cloud.google.com/auth/branding), add the home page `https://vx-edgar.github.io/PJXSim/` and the privacy policy `https://vx-edgar.github.io/PJXSim/privacy.html`, and press **Save**. Leave the logo empty: Google wants to verify an app that has one. Then open [Audience](https://console.cloud.google.com/auth/audience) and press **Publish app**. It must say **In production**; in "Testing" Google signs you out every seven days.
5. Open [Clients](https://console.cloud.google.com/auth/clients) and press **Create client**. Choose **Web application**. Under **Authorized JavaScript origins** add `https://vx-edgar.github.io`. Press **Create** and copy the client ID: this is the **Web client ID**. Copy the client secret too if you want to [stay signed in](#stay-signed-in-on-the-web-and-the-ipad).
6. Press **Create client** again and choose **Desktop app**. Copy the client ID and the client secret straight away.
7. Open [Credentials](https://console.cloud.google.com/apis/credentials), then **Create credentials**, **API key**. Restrict it to the **Google Drive API**, and to the website `https://vx-edgar.github.io/*`. Copy the key.

**In PJxSim**

1. Open **Settings**, **Sharing**, **Shared folder**. Paste the folder link, the IDs, the secret and the key. Press **Use this folder**, then sign in.
2. Press **Copy the setup code**. On your other devices, and for the other person, paste it in the same place.

![Settings, Shared folder](img/34-settings.jpg)

Google's permission covers your whole Drive, because it has no smaller one that shows files the other person made. PJxSim itself reads and writes only the projects folder and what it makes inside it: `_pjxsim` for the pictures and `Client links` for the shares. The [privacy policy](https://vx-edgar.github.io/PJXSim/privacy.html) says what is kept where.

## The live cursor

**What it is for:** your client sees your cursor, with your name, and your changes as you work, through a [live link](26-share-preview.md#live-link).

**How to use it:** this needs one more free Google service, Firebase. Its free plan allows 100 people at once and 10 GB a month.

1. Open [console.firebase.google.com](https://console.firebase.google.com), choose to create a project, then **Add Firebase to Google Cloud project**, and pick `PJxSim`. Say no to Analytics. Stay on the **Spark** plan.
2. Under **Authentication**, press **Get started**, then **Google** in the list of sign-in methods, and switch it on.
3. Under **Realtime Database**, press **Create database** and choose **locked mode**. Copy its address, which ends in `firebasedatabase.app` or `firebaseio.com`.
4. Open its **Rules** tab, replace everything with the text below, put in your two addresses, and press **Publish**. Only you two can then send; clients can only watch, and add the time they [opened a share](26-share-preview.md#count-the-views). If you use [access codes](35-access-codes.md#switch-the-lock-on), take the longer text from there.
5. In the project settings, copy the **Web API key**.
6. In PJxSim, open **Settings**, **Sharing**, **Shared folder**, **Change the folder or IDs**. Fill in **Live database** and **Live web key**, and press **Use this folder**. Copy the new setup code to the other devices.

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
    }
  }
}
```

If you did this before 30 December 2026, publish the text again (the longer one if you use access codes): the part under `views` is new, and nothing is counted without it.

Links you made before this step don't have the live cursor until your next Save.
