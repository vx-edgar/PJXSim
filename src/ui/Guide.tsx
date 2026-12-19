// The user guide that ships with the app: Markdown pages in public/guide/, listed in public/guide/index.json.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { overlay } from './app-parts';
import { markdown } from './markdown';
import { IconClose } from './icons';

interface Chapter { file: string; title: string; text: string; }
// Where the guide returns to when closed, and which chapter it opens on.
export const guideFrom = signal<typeof overlay.value>(null);
export const guideChapter = signal(1); // 0 is What's new
export const openGuide = (chapter = guideChapter.value) => { if (overlay.value !== 'guide') guideFrom.value = overlay.value; guideChapter.value = chapter; overlay.value = 'guide'; };

let loaded: Promise<Chapter[]> | null = null;
const load = () => loaded ??= fetch('guide/index.json').then((r) => r.json()).then((list: { file: string; title: string }[]) =>
  Promise.all(list.map((c) => fetch(`guide/${c.file}`).then((r) => r.text()).then((text) => ({ ...c, text })))))
  .catch((e) => { loaded = null; throw e; });
// Open the chapter in this file (chapter numbers move when chapters are added).
export const openGuideAt = (file: string) => load().then((list) => openGuide(Math.max(0, list.findIndex((c) => c.file === file))), () => openGuide());

export function Guide() {
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const at = guideChapter.value;
  useEffect(() => { load().then(setChapters, (e) => setError((e as Error).message)); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, []);
  const close = () => { overlay.value = guideFrom.value; };
  useEffect(() => { document.querySelector('.guide-page')?.scrollTo(0, 0); }, [at]);
  const html = useMemo(() => (chapters?.[at] ? markdown(chapters[at].text) : ''), [chapters, at]);
  const term = q.trim().toLowerCase();
  const hits = term && chapters ? chapters.map((c, i) => {
    const t = c.text.replace(/[#*`|>]/g, ''), k = t.toLowerCase().indexOf(term);
    return k < 0 ? null : { i, title: c.title, snip: `…${t.slice(Math.max(0, k - 40), k + 80).replace(/\s+/g, ' ')}…` };
  }).filter((x) => x !== null) : null;
  // links to another page (href="#05-projectors.md") open it in the reader
  const click = (e: MouseEvent) => {
    const a = (e.target as Element).closest('a'), href = a?.getAttribute('href') ?? '';
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const i = chapters?.findIndex((c) => c.file === href.slice(1)) ?? -1;
    if (i >= 0) guideChapter.value = i; else document.getElementById(href.slice(1))?.scrollIntoView();
  };
  return (
    <div class="page guide" role="dialog" aria-label="User guide">
      <aside class="guide-nav">
        <div class="guide-title"><span>User guide</span><button class="btn icon ghost" data-help="guide.close" aria-label="Close the guide" onClick={close}><IconClose size={14} /></button></div>
        <input class="field" type="search" data-help="guide.search" aria-label="Search the guide" placeholder="Search the guide" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <nav aria-label="Chapters">
          {hits ? (hits.length ? hits.map((h) => <button key={h.i} class="guide-hit" data-help="guide.chapter" onClick={() => { guideChapter.value = h.i; setQ(''); }}><b>{h.title}</b><span class="muted small">{h.snip}</span></button>)
            : <p class="muted small">Nothing found for “{q}”.</p>)
            : chapters?.map((c, i) => <button key={c.file} class={i === at ? 'on' : ''} aria-current={i === at ? 'page' : undefined} data-help="guide.chapter" onClick={() => { guideChapter.value = i; }}>
              <span class="muted">{i ? String(i).padStart(2, '0') : '✦'}</span>{c.title}</button>)}
        </nav>
      </aside>
      <main class="guide-page" onClick={click}>
        {error ? <p class="warn">The guide could not be loaded ({error}).</p> : !chapters ? <p class="muted">Loading…</p> : <>
          <article dangerouslySetInnerHTML={{ __html: html }} key={at} />
          <div class="guide-steps">
            {at > 0 ? <button class="btn" data-help="guide.prev" onClick={() => { guideChapter.value = at - 1; }}>← {chapters[at - 1].title}</button> : <span />}
            {at < chapters.length - 1 && <button class="btn" data-help="guide.next" onClick={() => { guideChapter.value = at + 1; }}>{chapters[at + 1].title} →</button>}
          </div>
        </>}
      </main>
    </div>
  );
}
