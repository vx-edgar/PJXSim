// The user guide that ships with the app: Markdown pages in public/guide/, listed in public/guide/index.json.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Fragment } from 'preact';
import { signal } from '@preact/signals';
import { overlay } from './app-parts';
import { markdown, slug } from './markdown';
import { IconClose } from './icons';

interface Chapter { part: string; file: string; title: string; text: string; }
// Where the guide returns to when closed, and which chapter it opens on.
export const guideFrom = signal<typeof overlay.value>(null);
export const guideChapter = signal(1); // 0 is What's new
export const openGuide = (chapter = guideChapter.value) => { if (overlay.value !== 'guide') guideFrom.value = overlay.value; guideChapter.value = chapter; overlay.value = 'guide'; };

let loaded: Promise<Chapter[]> | null = null;
const load = () => loaded ??= fetch('guide/index.json').then((r) => r.json()).then((list: Omit<Chapter, 'text'>[]) =>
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
  // Go to a chapter, and to a heading in it. Pictures above the heading can still be loading, so scroll again when each arrives.
  const target = useRef('');
  const show = () => { if (target.current) document.getElementById(target.current)?.scrollIntoView(); };
  const go = (i: number, heading = '') => { target.current = heading; if (i === at) { if (heading) show(); else document.querySelector('.guide-page')?.scrollTo(0, 0); } else guideChapter.value = i; };
  useLayoutEffect(() => {
    if (target.current) show(); else document.querySelector('.guide-page')?.scrollTo(0, 0);
    document.querySelector('.guide-nav button.on')?.scrollIntoView({ block: 'nearest' });
  }, [at, chapters]);
  const html = useMemo(() => (chapters?.[at] ? markdown(chapters[at].text) : ''), [chapters, at]);
  const term = q.trim().toLowerCase();
  const hits = term && chapters ? chapters.map((c, i) => {
    const t = c.text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`|>]/g, ''), k = t.toLowerCase().indexOf(term);
    const heading = k < 0 ? '' : [...t.slice(0, t.indexOf('\n', k) + 1 || undefined).matchAll(/^##+ (.*)$/gm)].at(-1)?.[1] ?? '';
    return k < 0 ? null : { i, title: c.title, heading, snip: `…${t.slice(Math.max(0, k - 40), k + 80).replace(/[#\s]+/g, ' ')}…` };
  }).filter((x) => x !== null) : null;
  // links to another page (href="#14-projector-settings.md", or with "#aim" after it) open it in the reader
  const click = (e: MouseEvent) => {
    const a = (e.target as Element).closest('a'), href = a?.getAttribute('href') ?? '';
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const [file, heading] = href.slice(1).split('#'), i = chapters?.findIndex((c) => c.file === file) ?? -1;
    if (i >= 0) go(i, heading); else go(at, file);
  };
  return (
    <div class="page guide" role="dialog" aria-label="User guide">
      <aside class="guide-nav">
        <div class="guide-title"><span>User guide</span><button class="btn icon ghost" data-help="guide.close" aria-label="Close the guide" onClick={close}><IconClose size={14} /></button></div>
        <input class="field" type="search" data-help="guide.search" aria-label="Search the guide" placeholder="Search the guide" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <nav aria-label="Chapters">
          {hits ? (hits.length ? hits.map((h) => <button key={h.i} class="guide-hit" data-help="guide.chapter" onClick={() => { go(h.i, slug(h.heading)); setQ(''); }}><b>{h.title}{h.heading && ` › ${h.heading}`}</b><span class="muted small">{h.snip}</span></button>)
            : <p class="muted small">Nothing found for “{q}”.</p>)
            : chapters?.map((c, i) => <Fragment key={c.file}>
              {c.part !== chapters[i - 1]?.part && <h2>{c.part}</h2>}
              <button class={i === at ? 'on' : ''} aria-current={i === at ? 'page' : undefined} data-help="guide.chapter" onClick={() => go(i)}>
                <span class="muted">{i ? String(i).padStart(2, '0') : '✦'}</span>{c.title}</button>
              {i === at && [...c.text.matchAll(/^## (.*)$/gm)].map(([, h]) => <button key={h} class="guide-sub" data-help="guide.section" onClick={() => go(i, slug(h))}>{h}</button>)}
            </Fragment>)}
        </nav>
      </aside>
      <main class="guide-page" onClick={click} onLoadCapture={show} onWheel={() => { target.current = ''; }} onPointerDown={() => { target.current = ''; }}>
        {error ? <p class="warn">The guide could not be loaded ({error}).</p> : !chapters ? <p class="muted">Loading…</p> : <>
          <article dangerouslySetInnerHTML={{ __html: html }} key={at} />
          <div class="guide-steps">
            {at > 0 ? <button class="btn" data-help="guide.prev" onClick={() => go(at - 1)}>← {chapters[at - 1].title}</button> : <span />}
            {at < chapters.length - 1 && <button class="btn" data-help="guide.next" onClick={() => go(at + 1)}>{chapters[at + 1].title} →</button>}
          </div>
        </>}
      </main>
    </div>
  );
}
