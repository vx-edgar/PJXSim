// Help for every control: a short tooltip and a longer description shown in the Info panel (bottom right).
import { hintOf } from '../core/keys';
import { placeTip } from './tip-place';
// A control is found by its data-help id, else by its name (aria-label, field label, title or text), so most
// controls need no markup. Entries live in help-text.ts; sprinkles add their own with app.help.register().
import { signal } from '@preact/signals';

export interface HelpEntry { name?: string; tip: string; desc?: string; key?: string; } // key: '@move' is the key that button has now (core/keys.ts)
export interface HelpShown { name: string; tip: string; desc?: string; key?: string; known?: boolean; }

export const helpEntries = signal<Record<string, HelpEntry>>({});
// The built-in texts are large, so they come just after the app is on screen; entries registered meanwhile keep their place on top.
export const loadHelp = () => import('./help-text').then(({ HELP_TEXT }) => { helpEntries.value = { ...HELP_TEXT, ...helpEntries.value }; });
export const registerHelp = (id: string, e: HelpEntry) => { helpEntries.value = { ...helpEntries.value, [id]: e }; };
export const hovered = signal<HelpShown | null>(null);
export let hideTip = () => {}; // for a list that opens where the tooltip is

const CONTROL = '[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio],[role=separator],a[href],summary';
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

// The name a control is known by, and the heading of the inspector group it sits in.
export function controlName(c: Element): { id?: string; name: string; group?: string } {
  const id = c.getAttribute('data-help') ?? undefined;
  const text = (el: Element) => { const t = el.cloneNode(true) as Element; t.querySelectorAll('kbd, i, output, option, input, select').forEach((k) => k.remove()); return clean(t.textContent); };
  let name = clean(c.getAttribute('aria-label'));
  const field = c.closest('label');
  if (!name && field) name = text(field.querySelector(':scope > span') ?? field);
  if (!name && c.tagName !== 'SELECT') name = text(c).slice(0, 60);
  if (!name) name = clean(c.getAttribute('title') ?? (c as HTMLElement).dataset?.tip);
  const group = clean(c.closest('.sub-block,.group-block')?.querySelector('h4')?.textContent ?? c.closest('.actionbar .seg')?.getAttribute('aria-label')).replace(/\s*\(.*\)$/, '') || undefined;
  return { id, name, group };
}

// A button without a key says nothing, nor does what follows ("@duplicate repeats").
const keyNow = (key?: string) => { const [, id, rest] = /^@([\w.-]+)(.*)$/.exec(key ?? '') ?? []; if (!id) return key; const now = hintOf(id); return now && now + rest; };
// Look-up order: data-help id, "Group › Name", then the plain name.
export function helpFor(c: Element): HelpShown | null {
  const { id, name, group } = controlName(c);
  const all = helpEntries.value;
  const e = (id && all[id]) || (group && all[`${group} › ${name}`]) || all[name];
  const title = clean((c as HTMLElement).dataset?.tip);
  const n = c.closest('label')?.control?.matches('input[type=number], [data-number]') ? c.closest('label')!.control as HTMLInputElement : null;
  const scrub = !n ? '' : `Drag the number up or down to change it: Shift for bigger steps, Ctrl or ⌘ for smaller ones.${n.dataset.reset == null || /ight-click/.test(e?.desc ?? '') ? '' : ' Right-click: back to the default.'}`;
  if (!e) return name ? { name, tip: title || name, desc: scrub || undefined } : null;
  return { name: e.name ?? name, tip: e.tip, desc: [e.desc, scrub].filter(Boolean).join(' ') || undefined, key: keyNow(e.key), known: true };
}

// One listener for the whole page: feeds the Info panel and shows our own tooltip (native titles are moved
// to data-tip so the two never show together).
export function installHelp() {
  void loadHelp();
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.appendChild(tip);
  let timer = 0, current: Element | null = null;
  const hide = hideTip = () => { clearTimeout(timer); tip.hidden = true; };
  document.addEventListener('pointerover', (e) => {
    const c = (e.target as Element).closest?.(CONTROL) ?? null;
    if (c === current) return;
    current = c; hide();
    if (!c) return; // the Info panel keeps the last control
    if (c.hasAttribute('title')) { (c as HTMLElement).dataset.tip = c.getAttribute('title')!; c.removeAttribute('title'); }
    const h = helpFor(c);
    hovered.value = h;
    if (!h || c.matches('.viewport')) return; // the 3D view fills the window: its tooltip would lie on the tool bar
    timer = window.setTimeout(() => {
      tip.textContent = h.key ? `${h.tip}  ·  ${h.key}` : h.tip;
      tip.hidden = false;
      const at = placeTip(c.getBoundingClientRect(), { w: tip.offsetWidth, h: tip.offsetHeight }, { w: window.innerWidth, h: window.innerHeight });
      tip.style.left = `${at.x}px`; tip.style.top = `${at.y}px`;
    }, 450);
  });
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', hide, true);
}
