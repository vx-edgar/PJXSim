// Settings → Sharing → Shared folder: the one-time setup, and who is signed in.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { isDesktop, toast } from '../actions';
import { driveConfig, databaseUrl, folderId, readSetupCode, setDriveConfig, setupCode, type DriveConfig } from '../drive/config';
import { dropToken, me, signOut, signedIn, token } from '../drive/auth';
import { drive, refresh, setAuthor, waiting } from '../drive/list';
import { SignIn } from './DriveParts';
import { openGuideAt } from './Guide';
import { registerHelp } from './help';

const EMPTY: DriveConfig = { folder: '', webId: '', desktopId: '', desktopSecret: '', apiKey: '', liveUrl: '', liveKey: '' };
const FIELDS: [keyof DriveConfig, string, string][] = [['folder', 'Folder link', 'https://drive.google.com/drive/folders/…'], ['webId', 'Web client ID', '….apps.googleusercontent.com'], ['webSecret', 'Web client secret', 'GOCSPX-…, optional: stay signed in'], ['desktopId', 'Desktop client ID', '….apps.googleusercontent.com'], ['desktopSecret', 'Desktop client secret', 'GOCSPX-…'], ['apiKey', 'API key', 'AIza…, for client links'], ['liveUrl', 'Live database', 'https://….firebasedatabase.app, optional'], ['liveKey', 'Live web key', 'AIza…, optional']];

// The name others see, instead of the one of the Google account. Kept when you leave the field or press Enter.
function AuthorName() {
  const [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), now = me.value?.name ?? '';
  useEffect(() => { void refresh(); }, []); // another device may have changed it
  const keep = async () => {
    if (text === null || text.trim() === now) { setText(null); return; }
    setBusy(true);
    try { await setAuthor(text); toast(`Your author name is ${me.value?.name}`, 4000); } catch (e) { toast(`Could not change your name: ${(e as Error).message}`, 8000); }
    setBusy(false); setText(null);
  };
  return <label class="f set-row" data-help="drive.author"><span>Author name</span><input class="field wide" data-help="drive.author" autocomplete="off" maxLength={30} disabled={busy} placeholder={me.value?.google} value={text ?? now}
    onInput={(e) => setText(e.currentTarget.value)} onBlur={() => void keep()} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>;
}

export function DriveSettings({ Card }: { Card: (p: { title?: string; note?: ComponentChildren; children: ComponentChildren }) => ComponentChildren }) {
  const c = driveConfig.value, [d, setD] = useState<DriveConfig>(c ?? EMPTY), [code, setCode] = useState(''), [open, setOpen] = useState(false);
  useState(() => { if (c && !signedIn.value) void token().catch(() => {}); }); // signs in by itself when there is a long-lived key
  const ready = folderId(d.folder) && d.webId.trim() && d.desktopId.trim();
  const wrong = !!d.liveUrl.trim() && !databaseUrl(d.liveUrl);
  const use = (x: DriveConfig) => { if (!isDesktop && x.webSecret && x.webSecret !== c?.webSecret) dropToken(); setDriveConfig(x); setD(x); setOpen(false); drive.entries.value = null; drive.state.value = 'idle'; };
  const paste = () => { const x = readSetupCode(code); if (x) { use(x); setCode(''); } else toast('That is not a setup code. Copy it again from the other device'); };
  const copy = () => navigator.clipboard.writeText(setupCode(c!)).then(() => toast('Setup code copied. Paste it in PJxSim on the other device', 6000), () => toast('The browser did not allow copying'));
  const form = <Card title="From your Google registration" note={<>You do this once, on one device. <button class="btn ghost small" data-help="drive.guide" onClick={() => openGuideAt('34-shared-folder.md')}>How to set up</button></>}>
    {FIELDS.map(([k, n, ph]) => <label key={k} class="f set-row" data-help={`drive.${k}`}><span>{n}</span><input class="field wide" data-help={`drive.${k}`} autocomplete="off" placeholder={ph} value={d[k] ?? ''} onInput={(e) => setD({ ...d, [k]: e.currentTarget.value })} /></label>)}
    <button class="set-row" data-help="drive.use" disabled={!ready || wrong} onClick={() => use({ folder: folderId(d.folder), webId: d.webId.trim(), desktopId: d.desktopId.trim(), desktopSecret: d.desktopSecret.trim(), apiKey: d.apiKey.trim(), liveUrl: databaseUrl(d.liveUrl), liveKey: d.liveKey.trim(), webSecret: d.webSecret?.trim() || undefined })}>Use this folder</button>
    {wrong && <p class="small warn" role="status">The live database address ends in firebasedatabase.app or firebaseio.com.</p>}
  </Card>;
  if (!c || open) return <>
    <Card title="Already set up on another device?" note="Copy the setup code there (Settings → Sharing → Shared folder) and paste it here."><label class="f set-row" data-help="drive.code"><span>Setup code</span><input class="field wide" data-help="drive.code" autocomplete="off" placeholder="PJXDRIVE-…" value={code} onInput={(e) => setCode(e.currentTarget.value)} /></label>
      <button class="set-row" data-help="drive.usecode" disabled={!code.trim()} onClick={paste}>Use this code</button></Card>
    {form}
  </>;
  return <>
    <Card title="Google account" note="PJxSim shows and changes only the projects folder and what it makes inside it, though Google’s permission covers your whole Drive.">
      {signedIn.value ? <><div class="set-row"><span>Signed in as</span><span class="muted value">{me.value?.email ?? 'Google account'}</span></div><AuthorName /></>
        : <div class="set-row"><span>Not signed in</span><SignIn /></div>}
      {waiting.value.length > 0 && <div class="set-row"><span>Waiting to upload</span><span class="muted value">{waiting.value.map((w) => w.name).join(', ')}</span></div>}
    </Card>
    <Card title="Other devices" note="Only for the two of you: it holds the IDs of your Google registration, not your password."><button class="set-row" data-help="drive.copycode" onClick={copy}>Copy the setup code</button></Card>
    <Card title="This device" note="Your projects stay on Google Drive and on this device. Projects waiting to upload wait until you sign in again.">
      <button class="set-row" data-help="drive.change" onClick={() => setOpen(true)}>Change the folder or IDs</button>
      {signedIn.value && <button class="set-row danger" data-help="drive.signout" onClick={() => void signOut().catch((e) => toast(e.message))}>Sign out on this device</button>}
      <button class="set-row danger" data-help="drive.off" onClick={() => { void signOut().catch(() => {}); setDriveConfig(null); setD(EMPTY); }}>Stop using the shared folder here</button>
    </Card>
  </>;
}

for (const [id, name, tip, desc] of [
  ['drive.guide', 'How to set up', 'Open the guide at the steps', undefined],
  ['drive.folder', 'Folder link', 'The link of the Google Drive folder', 'In Google Drive, right-click the folder and choose Share → Copy link. Projects directly in this folder show on the Dashboard; folders inside it do not.'],
  ['drive.webId', 'Web client ID', 'For the web version and the iPad', 'From your own Google registration. The guide shows where to find it.'],
  ['drive.webSecret', 'Web client secret', 'Stay signed in on the web and the iPad', 'Google gives it together with the web client ID. With it, the web version stays signed in until you sign out, and keeps a key to your Google Drive in the browser of each device: lock those devices with a passcode. Without it, Google asks again after an hour.'],
  ['drive.desktopId', 'Desktop client ID', 'For the Mac and Windows app', 'From your own Google registration. The guide shows where to find it.'],
  ['drive.desktopSecret', 'Desktop client secret', 'Comes with the desktop client ID', 'Google gives it together with the desktop client ID. It says which app is asking; it is not your password.'],
  ['drive.apiKey', 'API key', 'Lets clients open your links', 'Only needed for share links. It is part of every link you send, so limit it to the Google Drive API and to the PJxSim web page.'],
  ['drive.liveUrl', 'Live database', 'For the live cursor, optional', 'The address of your free Firebase Realtime Database. Without it a live link follows your saves only.'],
  ['drive.liveKey', 'Live web key', 'For the live cursor, optional', 'The Web API key from the Firebase project settings. It is a different key from the one above.'],
  ['drive.use', 'Use this folder', 'Save these and start using the folder', undefined],
  ['drive.code', 'Setup code', 'From the device that is set up already', 'One line that holds the folder and the IDs, so you type them only once.'], ['drive.usecode', 'Use this code', 'Set up this device', undefined],
  ['drive.copycode', 'Copy the setup code', 'To set up another device', 'Paste it in Settings → Sharing → Shared folder there, then sign in. Send it only to the person who shares the folder with you.'],
  ['drive.change', 'Change the folder or IDs', 'Open the fields again', undefined],
  ['drive.author', 'Author name', 'The name others see', 'Shows as the author on the Dashboard, when you have a project open, on snapshots and beside your live cursor, for everyone who uses the shared folder and on all your devices. It covers projects you saved before too. Clear it to go back to the name of your Google account.'],
  ['drive.signout', 'Sign out on this device', 'Take PJxSim’s access back here', 'Projects you opened stay on this device. The shared folder shows again after you sign in.'],
  ['drive.off', 'Stop using the shared folder here', 'Forget the folder on this device', 'Signs out and forgets the folder and the IDs here. Nothing on Google Drive changes.'],
] as const) registerHelp(id, { name, tip, desc });
