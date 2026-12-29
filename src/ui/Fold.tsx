// A group of buttons in one of the bars. Its ‹ folds it into one button with its name; a click on that opens it again. Remembered in this browser.
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { stored } from '../core/platform';
import { IconFold } from './icons';

const folded = signal(stored<Record<string, boolean>>('pjx:folded', {}));
const set = (id: string, on: boolean) => { folded.value = { ...folded.value, [id]: on }; localStorage.setItem('pjx:folded', JSON.stringify(folded.value)); };

// icon and now: what the folded button shows (now: what is chosen inside, else the name); on: something in it is on.
export function Fold({ name, icon, now, on, role = 'group', title, children }: { name: string; icon: ComponentChildren; now?: string; on?: boolean; role?: 'group' | 'radiogroup'; title?: boolean; children: ComponentChildren }) {
  const shut = !!folded.value[name];
  return <div class="seg" role={shut ? 'group' : role} aria-label={name}>
    {shut ? <button class={on ? 'on' : ''} data-help="bar.open" aria-label={`Open ${name}`} aria-expanded={false} onClick={() => set(name, false)}>{icon}<span class="tname">{now ?? name}</span><i class="fold"><IconFold size={12} /></i></button>
      : <>{title && <span class="act-name">{name}</span>}{children}
        <button class="fold" data-help="bar.fold" aria-label={`Fold ${name}`} aria-expanded onClick={() => set(name, true)}><IconFold size={12} /></button></>}
  </div>;
}

// Marks the groups that start a new row of a bar that wraps: no line stands before them.
export function useRows() {
  const bar = useRef<HTMLDivElement>(null), see = useRef<ResizeObserver | null>(null);
  useEffect(() => () => see.current?.disconnect(), []);
  useEffect(() => { // after every draw: groups come and go
    const el = bar.current!, items = [...el.children] as HTMLElement[];
    const mark = () => items.forEach((x, i) => x.classList.toggle('first', i > 0 && x.offsetTop > items[i - 1].offsetTop + items[i - 1].offsetHeight / 2));
    see.current?.disconnect(); see.current = new ResizeObserver(mark); for (const x of [el, ...items]) see.current.observe(x);
  });
  return bar;
}
