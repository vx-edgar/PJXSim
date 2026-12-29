import { useEffect, useRef } from 'preact/hooks';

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
