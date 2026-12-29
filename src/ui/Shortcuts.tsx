// Settings › Shortcuts: every button with its key. Click a key, press a new one; it is checked (core/keys.ts) before it is kept.
import type { ComponentType, ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { defaults } from '../store/defaults';
import { checkKey, giveKey, KEY_GROUPS, keyFrom, keyName, keyParts, keysOf, keyText } from '../core/keys';
import { registerHelp } from './help';
import { keysWith } from '../access/my-keys';

for (const g of Object.keys(KEY_GROUPS)) registerHelp(`settings.row.keys.${g}`, { tip: `Keys of the buttons under ${g}` });
registerHelp('keys.change', { name: 'Change a shortcut', tip: 'Click, then press the new key', desc: 'The key is checked first: a free one is kept at once, one that another button has can be moved here, and one that the browser or the system keeps is refused. Backspace takes the key away, Esc leaves it as it was.' });
registerHelp('keys.find', { name: 'Find a shortcut', tip: 'Type a button’s name, or press its key', desc: 'Shows the buttons with this name. A single letter also finds the button with that key; for a key with Ctrl or ⌘, press it here.' });
registerHelp('keys.take', { name: 'Use it here', tip: 'Move the key to this button', desc: 'The other button is left without this key until you give it a new one.' });
registerHelp('keys.cancel', { name: 'Cancel', tip: 'Leave the key as it was', key: 'Esc' });
registerHelp('keys.reset', { name: 'Reset shortcuts', tip: 'Every button back to its built-in key', desc: 'Only the shortcuts; the other settings stay as they are.' });

const save = (keys: typeof defaults.value.keys) => { defaults.value = { ...defaults.value, keys }; };
type State = { id: string; key?: string; tone?: 'ok' | 'used' | 'kept'; text: string };

export function Shortcuts({ Row }: { Row: ComponentType<{ id: `keys.${string}`; name: string; value?: string; children: ComponentChildren }> }) {
  const own = defaults.value.keys, [now, setNow] = useState<State | null>(null), [find, setFind] = useState('');
  const row = useRef<HTMLDivElement>(null), take = useRef<HTMLButtonElement>(null);
  const waiting = now && now.tone !== 'ok' ? now.id : null;
  useLayoutEffect(() => { if (now?.tone === 'used') take.current?.focus(); }, [now]);
  useLayoutEffect(() => { // the next key belongs to this button: nothing else in the app may act on it
    if (!waiting) return;
    const press = (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).closest?.('.key-say')) return; // on Use it here or Cancel
      e.preventDefault(); e.stopImmediatePropagation();
      const key = keyFrom(e); if (!key || e.repeat) return;
      if (key === 'escape') return setNow(null);
      if (key === 'backspace' && waiting !== 'delete') { save(giveKey(own, waiting, null)); return setNow({ id: waiting, tone: 'ok', text: 'No key.' }); }
      const v = checkKey(waiting, key, own);
      if (v === 'free') { save(giveKey(own, waiting, key)); setNow({ id: waiting, tone: 'ok', text: 'Free. Saved.' }); }
      else if ('used' in v) setNow({ id: waiting, key, tone: 'used', text: `${keyName(v.used)} uses ${keyText(key)}.` });
      else setNow({ id: waiting, key, tone: 'kept', text: `${keyText(key)} ${v.kept}. Press another key.` });
    };
    const away = (e: PointerEvent) => { if (!row.current?.contains(e.target as Node)) setNow(null); };
    window.addEventListener('keydown', press, true); window.addEventListener('pointerdown', away, true);
    return () => { window.removeEventListener('keydown', press, true); window.removeEventListener('pointerdown', away, true); };
  }, [waiting, own]);

  const line = ([id, name]: readonly [string, string, ...string[]]) => {
    const me = now?.id === id ? now : null, keys = me?.key ? [me.key] : me && me.tone !== 'ok' ? [] : keysOf(id);
    return <div key={id} class={`key-row${me ? ` now ${me.tone ?? ''}` : ''}`} ref={me ? row : undefined}>
      <button class="key-top" data-help="keys.change" aria-label={`${name}: ${keysOf(id).map((k) => keyText(k)).join(' or ') || 'no key'}`} onClick={() => setNow({ id, text: `Press the new key. Esc cancels${id === 'delete' ? '' : ', ⌫ takes the key away'}.` })}>
        <span>{name}</span>{keys.length ? keys.map((k, i) => <span key={k} class="keys">{i > 0 && <i>or</i>}{keyParts(k).map((x) => <kbd key={x}>{x}</kbd>)}</span>) : <i>{me && me.tone !== 'ok' ? '…' : 'Add'}</i>}</button>
      {me && <div class="key-say"><span role="status">{me.tone && <b aria-hidden="true">{{ ok: '✓', used: '!', kept: '✕' }[me.tone]}</b>}{me.text}</span>
        {me.tone === 'used' && <button class="btn small" ref={take} data-help="keys.take" onClick={() => { save(giveKey(own, id, me.key!)); setNow({ id, tone: 'ok', text: 'Saved.' }); }}>Use it here</button>}
        {me.tone !== 'ok' && <button class="btn small ghost" data-help="keys.cancel" onClick={() => setNow(null)}>Cancel</button>}</div>}
    </div>;
  };
  const q = find.trim().toLowerCase();
  const hits = q && Object.values(KEY_GROUPS).flat().filter(([id, name]) => name.toLowerCase().includes(q) || keysOf(id).some((k) => keyText(k).toLowerCase() === q));
  return <>
    <div class="key-find"><input class="field" type="search" data-help="keys.find" aria-label="Find a shortcut" placeholder="Find a button or press its key" value={find} onInput={(e) => setFind(e.currentTarget.value)}
      onKeyDown={(e) => { const k = keyFrom(e); if (k && /^(mod\+(?![acvxz]$)|f\d)/.test(k)) { e.preventDefault(); e.stopPropagation(); setFind(keyText(k)); } }} />
      <button class="btn small ghost" data-help="keys.reset" disabled={!Object.keys(own).length} onClick={() => { save({}); setNow(null); }}>Reset shortcuts</button></div>
    <p class="muted small key-with" role="status">{keysWith.value ? `Saved with ${keysWith.value}. The same on every device where you sign in.` : 'Saved on this device.'}</p>
    {hits ? <div class="key-hits">{hits.length ? hits.map(line) : <p class="muted small">No button found.</p>}</div>
      : Object.entries(KEY_GROUPS).map(([g, list]) => <Row key={g} id={`keys.${g}`} name={g} value={`${list.filter(([id]) => keysOf(id).length).length} of ${list.length} have a key`}><div class="key-list">{list.map(line)}</div></Row>)}
  </>;
}
