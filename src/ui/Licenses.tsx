// Settings › Open source licenses: the parts we ship and their license texts, from public/licenses.json (made by tools/licenses/build.mjs).
import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { registerHelp } from './help';

interface Part { where: 'app' | 'desktop'; name: string; version: string; license: string; url: string; texts: number[] }
interface Licenses { parts: Part[]; texts: string[] }
let loaded: Promise<Licenses> | null = null;
const load = () => loaded ??= fetch('licenses.json').then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Licenses>; }).catch((e) => { loaded = null; throw e; });
registerHelp('settings.license', { name: 'License', tip: 'Show the license text', desc: 'The name and version of an open source part PJxSim uses, and its license. Press it to read the whole text.' });

function Row({ part: p, texts }: { part: Part; texts: string[] }) {
  const [open, setOpen] = useState(false); // the texts are long, so only the open ones are on the page
  return <details class="license" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary class="set-row" data-help="settings.license"><span>{p.name} <i class="muted">{p.version}</i></span><span class="value">{p.license}</span></summary>
    {open && <div><a href={p.url} target="_blank" rel="noreferrer">{p.url}</a>{p.texts.map((t) => <pre key={t}>{texts[t]}</pre>)}</div>}
  </details>;
}

export function LicensesPage({ Card }: { Card: ComponentType<{ title?: string; note?: ComponentChildren; children: ComponentChildren }> }) {
  const [all, setAll] = useState<Licenses | null>(null), [error, setError] = useState('');
  useEffect(() => { load().then(setAll, (e) => setError((e as Error).message)); }, []);
  const rows = (where: Part['where']) => all!.parts.filter((p) => p.where === where).map((p) => <Row key={p.name + p.version} part={p} texts={all!.texts} />);
  if (!all) return <p class="muted">{error ? `The licenses could not be loaded (${error}).` : 'Loading…'}</p>;
  return <>
    <Card title="In every version" note="PJxSim is made with these open source parts. Press one to read its license.">{rows('app')}</Card>
    <Card title="People figures" note="Made with the MakeHuman project’s body, clothes, hair and skins, which it released to everyone under CC0.">
      <div class="set-row"><span>MakeHuman assets</span><a class="value" href="https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md" target="_blank" rel="noreferrer">CC0 1.0</a></div>
    </Card>
    <Card title="Only in the Mac and Windows app" note="The source code of each part is at the link inside it.">{rows('desktop')}</Card>
  </>;
}
