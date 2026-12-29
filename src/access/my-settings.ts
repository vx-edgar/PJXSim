// The settings go with the person: kept in the Firebase database under the Google account PJxSim was opened with, so every
// device signed in to it has the same ones. Without that sign-in, without internet or without the rule in the database, they stay on the device.
// Not carried: the Claude connector (its key belongs to one computer) and the shared folder's IDs and secrets.
import { computed, effect, signal } from '@preact/signals';
import { cleanKeys } from '../core/keys';
import { LENGTH_UNITS } from '../core/length';
import { defaults, factory, type Defaults } from '../store/defaults';
import { accessIds, db, kept, NO } from './access';
import { carry, pack, unpack, type Values } from './carry';

const KEY = 'pjx:keys-account'; // { uid, base }: what this device and that account last agreed on; text: 1.7.1, only the shortcuts
const agreed = (): { uid: string; base: Values } | null => { try { const a = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return a && { uid: a.uid, base: a.base ?? { keys: JSON.parse(a.text) } }; } catch { return null; } };
export const savedWith = signal(''); // the address they are saved with now; '' = only on this device

const uid = computed(() => kept.value?.uid);
async function sync() {
  const me = uid.value, was = agreed();
  if (!me || !accessIds()) { savedWith.value = ''; return; }
  const text = await db('GET', `${me}/keys`, undefined, 'users');
  if (text === NO) throw new Error('no rule for it in the database');
  if (uid.value !== me) return; // someone else signed in meanwhile: their turn follows
  const theirs = unpack(text), start = factory();
  if (was && was.uid !== me) defaults.value = factory(); // a new person on this device does not get the settings of the one before
  const base = was?.uid === me ? was.base : {}, now = { ...defaults.value }, { take, send } = carry(now, { ...start }, base, theirs);
  if (take.keys) take.keys = cleanKeys(take.keys);
  if (take.snap) take.snap = { ...start.snap, ...(take.snap as object) };
  if (take.units && !LENGTH_UNITS.some(([u]) => u === take.units)) delete take.units; // from a newer version
  if (Object.keys(take).length) defaults.value = { ...defaults.value, ...take } as Defaults;
  const both: Values = { ...now, ...take }, agree = (x: Values) => localStorage.setItem(KEY, JSON.stringify({ uid: me, base: x }));
  if (Object.keys(send).length) {
    // until it is up, what goes up still counts as changed here
    agree({ ...Object.fromEntries(Object.entries(both).filter(([k]) => !(k in send))), ...Object.fromEntries(Object.entries(base).filter(([k]) => k in send)) });
    if (await db('PUT', `${me}/keys`, pack({ ...theirs, ...send }), 'users') === NO) throw new Error('no rule for it in the database');
  }
  agree(both); // what was sent, not what is there now: a setting changed during the upload still counts as new
  savedWith.value = kept.value?.email ?? '';
}

let timer = 0, busy = false, again = false;
async function run() {
  if (busy) { again = true; return; }
  busy = true;
  await sync().catch(() => { savedWith.value = ''; }); // tried again at the next change, on coming back to the page, and at the next start
  busy = false;
  if (again) { again = false; void run(); }
}
export function startMySettings() {
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(run, 600); };
  effect(() => { void defaults.value; void uid.value; soon(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  window.addEventListener('online', soon);
}
