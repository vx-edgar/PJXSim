// The Lens field of the inspector: its list draws each lens's zoom range on one throw ratio scale, shortest throw first.
// The field stays a real <select> (name, look, screen readers); only the list it opens is ours.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { byThrow, throwText } from '../library/library';
import type { ProjectorModel } from '../library/types';
import { lensScale } from '../model/lens-scale';

export function LensSelect({ model, value, disabled, now, onPick, children }: { model?: ProjectorModel; value: string; disabled?: boolean; now?: number; onPick: (id: string) => void; children?: ComponentChildren }) {
  const [hi, setHi] = useState<number | null>(null), open = hi !== null; // the row under the mouse or the arrow keys; null = shut
  const field = useRef<HTMLSelectElement>(null), list = useRef<HTMLDivElement>(null);
  const lenses = byThrow(model?.lenses ?? []), ids = [...lenses.map((l) => l.id), 'custom'], { at, ticks } = lensScale(lenses, now);
  const show = () => { if (!field.current!.matches(':disabled')) setHi(Math.max(0, ids.indexOf(value))); };
  const shut = () => { setHi(null); field.current?.focus(); };
  const pick = (id: string) => { shut(); if (id !== value) onPick(id); };
  useLayoutEffect(() => {
    if (!open) return;
    const el = list.current!, r = field.current!.getBoundingClientRect();
    el.showPopover?.(); // above every panel; an older webview shows it in its place, position: fixed
    el.style.left = `${Math.max(8, Math.min(r.right, innerWidth - 8) - el.offsetWidth)}px`;
    el.style.top = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - 8 - el.offsetHeight))}px`;
    el.focus(); el.querySelector('.hi')?.scrollIntoView({ block: 'center' });
    const off = (e: Event) => { if (!el.contains(e.target as Node)) setHi(null); };
    addEventListener('pointerdown', off, true); addEventListener('scroll', off, true); addEventListener('resize', off);
    return () => { removeEventListener('pointerdown', off, true); removeEventListener('scroll', off, true); removeEventListener('resize', off); };
  }, [open]);
  useLayoutEffect(() => { list.current?.querySelector('.hi')?.scrollIntoView({ block: 'nearest' }); }, [hi]);
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowDown: hi! + 1, ArrowUp: hi! - 1, Home: 0, End: ids.length - 1 }[e.key];
    e.stopPropagation(); // not a nudge or a shortcut of the stage
    if (to !== undefined) { e.preventDefault(); setHi(Math.max(0, Math.min(ids.length - 1, to))); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(ids[hi!]); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); shut(); }
  };
  const row = (i: number, body: ComponentChildren) => <div key={ids[i]} id={`lens-${i}`} role="option" aria-selected={ids[i] === value}
    class={`lens-row${i === hi ? ' hi' : ''}${ids[i] === value ? ' on' : ''}`} onPointerMove={() => i !== hi && setHi(i)} onClick={() => pick(ids[i])}>{body}</div>;
  return <>
    {/* the click is taken here, not by the select, so no system list opens over ours (an iPad opens one on any tap) */}
    <label class="f lens-select" onClick={(e) => { e.preventDefault(); show(); }}><span>Lens</span>
      <select ref={field} class="field" disabled={disabled} value={value} onChange={(e) => onPick(e.currentTarget.value)}
        onKeyDown={(e) => { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); show(); } }}>
        {lenses.map((l) => <option key={l.id} value={l.id}>{l.name} ({throwText(l)}:1)</option>)}
        {children}
        <option value="custom">Custom lens (no limits)</option></select></label>
    {open && <div ref={list} class="lens-list" popover="manual" role="listbox" aria-label="Lens" tabIndex={-1} aria-activedescendant={`lens-${hi}`} onKeyDown={keys}>
      {lenses.length > 0 && <div class="lens-head" aria-hidden="true"><span>Throw ratio</span><span class="track">{ticks.map((t) => <i key={t} style={{ left: `${at(t)}%` }}>{t}</i>)}</span></div>}
      {lenses.map((l, i) => { const [name, ...more] = l.name.split(' · '), a = at(l.throwMin); return row(i, <>
        <span class="lens-name">{name}{more.length > 0 && <span class="muted"> {more.join(' · ')}</span>}</span>
        <span class="track" aria-hidden="true">{now !== undefined && <i class="now" style={{ left: `${at(now)}%` }} />}
          <i class={l.throwMin === l.throwMax ? 'dot' : 'bar'} style={{ left: `${a}%`, width: l.throwMin === l.throwMax ? undefined : `${at(l.throwMax) - a}%` }} /></span>
        <span class="lens-throw">{throwText(l)}:1</span></>); })}
      {row(lenses.length, <><span class="lens-name">Custom lens</span><span class="track" /><span class="lens-throw">no limits</span></>)}
    </div>}
  </>;
}
