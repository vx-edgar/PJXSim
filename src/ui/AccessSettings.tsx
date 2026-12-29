// Settings → Access codes, for the owner of the app: make codes, see who used which, cancel one.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { toast } from '../core/platform';
import { accessIds, accessSignIn, cancelCode, kept, listCodes, lock, makeCodes, standing, type Code } from '../access/access';
import { accessLine } from '../access/line';
import { readyWeb } from '../drive/auth';
import { isDesktop } from '../core/platform';
import { GoogleMark } from './GoogleMark';
import { openGuideAt } from './Guide';
import { registerHelp } from './help';

const copy = (text: string, said: string) => navigator.clipboard.writeText(text).then(() => toast(said, 6000), () => toast('The browser did not allow copying'));
export function AccessSettings({ Card }: { Card: (p: { title?: string; note?: ComponentChildren; children: ComponentChildren }) => ComponentChildren }) {
  const k = kept.value, [codes, setCodes] = useState<Code[] | null>(null), [n, setN] = useState(30), [busy, setBusy] = useState(false);
  const go = (work: () => Promise<unknown>) => async () => {
    setBusy(true);
    try { await work(); setCodes(kept.value?.owner ? await listCodes() : null); } catch (e) { toast((e as Error).message, 8000); }
    setBusy(false);
  };
  useEffect(() => { if (!isDesktop) void readyWeb().catch(() => {}); if (k) void go(standing)(); }, []);
  const signIn = go(async () => { await accessSignIn(); await standing(); });
  const guide = <button class="btn ghost small" data-help="access.guide" onClick={() => openGuideAt('35-access-codes.md')}>How to set up</button>;
  if (!k?.owner) return <Card title="Owner" note={<>{k ? 'Only the owner of PJxSim, named in the database’s rules, can make codes.' : 'For the owner of PJxSim: sign in with the account named in the database’s rules.'} {guide}</>}>
    <div class="set-row"><span>{k ? k.email : 'Not signed in'}</span><button class="btn primary google" data-help="access.signin" disabled={busy} onClick={signIn}><GoogleMark />Sign in with Google</button></div>
  </Card>;
  const free = codes?.filter((c) => !c.by && !c.off) ?? [];
  return <>
    <Card title="Lock" note={lock ? 'People need a Google account and one of your codes. You need no code.' : <>PJxSim still opens for everyone. To switch the lock on, put this line in GitHub’s settings. {guide}</>}>
      {lock ? <div class="set-row"><span>The lock is on</span><span class="muted value">{k.email}</span></div>
        : <button class="set-row" data-help="access.line" onClick={() => copy(accessLine(accessIds()!), 'Access line copied. Paste it in GitHub as the secret PJX_ACCESS')}>Copy the access line</button>}
    </Card>
    <Card title="Make codes" note="Give one code to each person. It belongs to the first Google account that uses it.">
      <label class="f set-row" data-help="access.count"><span>How many</span><input class="field" data-help="access.count" type="number" min="1" max="500" data-reset="30" value={n} onInput={(e) => setN(Math.max(1, Math.min(500, Math.round(+e.currentTarget.value) || 1)))} /></label>
      <button class="set-row" data-help="access.make" disabled={busy} onClick={go(() => makeCodes(n))}>{n === 1 ? 'Make 1 code' : `Make ${n} codes`}</button>
      {free.length > 0 && <button class="set-row" data-help="access.copyfree" onClick={() => copy(free.map((c) => c.code).join('\n'), `${free.length} free codes copied`)}>Copy the {free.length} free codes</button>}
    </Card>
    {codes && codes.length > 0 && <Card title="Your codes" note="A cancelled person is locked out when the app next checks: at the next start, or within a day while it stays open. Without internet it can take a week.">
      <ul class="codes">{codes.map((c) => <li key={c.code} class={`set-row ${c.off ? 'off' : ''}`}>
        <span class="code">{c.code}</span>
        <span class="who">{c.off && <b>Cancelled</b>}{c.by ? <><span>{c.by.email}</span><span class="muted small">{c.by.name} · since {new Date(c.by.at).toLocaleDateString()}</span></> : !c.off && <span class="muted">Free</span>}</span>
        {!c.by && !c.off && <button class="btn small" data-help="access.copy" aria-label={`Copy ${c.code}`} onClick={() => copy(c.code, `${c.code} copied`)}>Copy</button>}
        <button class={`btn small ${c.off ? '' : 'danger'}`} data-help="access.cancel" aria-label={`${c.off ? 'Allow' : 'Cancel'} ${c.code}`} disabled={busy} onClick={go(() => cancelCode(c.code, !c.off))}>{c.off ? 'Allow again' : 'Cancel'}</button>
      </li>)}</ul>
    </Card>}
  </>;
}

for (const [id, name, tip, desc] of [
  ['access.guide', 'How to set up', 'Open the guide at the steps', undefined],
  ['access.signin', 'Sign in with Google', 'Shows that you are the owner', 'Only tells PJxSim who you are. It gives no access to your Google Drive.'],
  ['access.line', 'Copy the access line', 'For the secret PJX_ACCESS in GitHub', 'One line with the IDs the lock needs. Paste it only in GitHub’s secrets. The lock is on from the next web update or desktop build.'],
  ['access.count', 'How many', 'How many codes to make', undefined], ['access.make', 'Make codes', 'Add new random codes to the list', undefined],
  ['access.copyfree', 'Copy the free codes', 'One code per line', 'Copies every code that nobody has used and you have not cancelled.'],
  ['access.copy', 'Copy', 'Copy this code', undefined],
  ['access.cancel', 'Cancel / Allow again', 'Stop this code, or let it work again', 'Cancelling locks out the person who used it. Their projects stay on their own device. Allow again gives the access back to the same person.'],
] as const) registerHelp(id, { name, tip, desc });
