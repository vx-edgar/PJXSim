// Shortcuts go with the person: kept in the Firebase database under the Google account PJxSim was opened with, so every
// device signed in to it has the same ones. Without that sign-in, without internet or without the rule in the database, they stay on the device.
import { computed, effect, signal } from '@preact/signals';
import { cleanKeys, ownKeys } from '../core/keys';
import { defaults } from '../store/defaults';
import { accessIds, db, kept, NO } from './access';

const KEY = 'pjx:keys-account'; // { uid, text }: what this device and that account last agreed on
const agreed = (): { uid: string; text: string } | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
export const keysWith = signal(''); // the address they are saved with now; '' = only on this device

const uid = computed(() => kept.value?.uid);
async function sync() {
  const me = uid.value, was = agreed();
  if (!me || !accessIds()) { keysWith.value = ''; return; }
  const theirs = await db('GET', `${me}/keys`, undefined, 'users'), mine = JSON.stringify(ownKeys.value);
  if (theirs === NO) throw new Error('no rule for it in the database');
  if (uid.value !== me) return; // someone else signed in meanwhile: their turn follows
  let sent = false;
  const changedHere = was?.uid === me && mine !== was.text;
  // shortcut: the last change wins as a whole, when two devices were changed without internet
  if (typeof theirs === 'string' && !changedHere) take(JSON.parse(theirs)); // also a first time here: the account's win
  else if (was && was.uid !== me) take({}); // a new person on this device does not get the keys of the one before
  else if (mine !== '{}' || changedHere) {
    if (await db('PUT', `${me}/keys`, mine, 'users') === NO) throw new Error('no rule for it in the database');
    sent = true;
  }
  // what was sent, not what is there now: a key changed during the upload still counts as new
  localStorage.setItem(KEY, JSON.stringify({ uid: me, text: sent ? mine : JSON.stringify(ownKeys.value) }));
  keysWith.value = kept.value?.email ?? '';
}
const take = (x: unknown) => { const keys = cleanKeys(x); if (JSON.stringify(keys) !== JSON.stringify(ownKeys.value)) defaults.value = { ...defaults.value, keys }; };

let timer = 0, busy = false, again = false;
async function run() {
  if (busy) { again = true; return; }
  busy = true;
  await sync().catch(() => { keysWith.value = ''; }); // tried again at the next change, on coming back to the page, and at the next start
  busy = false;
  if (again) { again = false; void run(); }
}
export function startMyKeys() {
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(run, 600); };
  effect(() => { void ownKeys.value; void uid.value; soon(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  window.addEventListener('online', soon);
}
