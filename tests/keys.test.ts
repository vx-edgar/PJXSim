import { describe, expect, it } from 'vitest';
import { checkKey, cleanKeys, giveKey, KEY_GROUPS, keyFrom, keysOf, keyText, type OwnKeys } from '../src/core/keys';

const press = (key: string, code = '', mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => keyFrom({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
const all = Object.values(KEY_GROUPS).flat();

describe('shortcuts', () => {
  it('names a pressed key the same on every keyboard', () => {
    expect(press('M', 'KeyM')).toBe('m'); // Caps Lock
    expect(press('T', 'KeyT', { shiftKey: true })).toBe('shift+t');
    expect(press('z', 'KeyZ', { metaKey: true })).toBe(press('z', 'KeyZ', { ctrlKey: true }));
    expect(press('å', 'KeyA', { altKey: true })).toBe('alt+a'); expect(press('ß', 'KeyS', { altKey: true })).toBe('alt+s'); expect(press('Dead', 'KeyE', { altKey: true })).toBe('alt+e'); // ⌥ on a Mac
    expect(press('!', 'Digit1', { shiftKey: true })).toBe('shift+1'); expect(press('?', 'Slash', { shiftKey: true })).toBe('?');
    expect(press('ة', 'KeyM')).toBe('m'); // Arabic
    expect(press('a', 'KeyQ')).toBe('a'); // AZERTY: the letter counts
    expect(press('+', 'Equal', { ctrlKey: true, shiftKey: true })).toBe('mod+shift+plus');
    expect(press('+', 'Equal', { shiftKey: true })).toBe('plus'); expect(press('+', 'NumpadAdd')).toBe('plus');
    expect(press('Shift', 'ShiftLeft', { shiftKey: true })).toBeNull();
  });
  it('every built-in key passes its own check and belongs to one button', () => {
    const keys = all.flatMap(([id, , ...ks]) => ks.map((k) => [id, k]));
    for (const [id, k] of keys) expect(checkKey(id, k, {}), k).toBe('free');
    expect(new Set(keys.map((x) => x[1])).size).toBe(keys.length);
    expect(new Set(all.map((x) => x[0])).size).toBe(all.length);
  });
  it('refuses what the browser, the system or the app keeps', () => {
    for (const k of ['mod+t', 'mod+w', 'mod+shift+n', 'mod+q', 'mod+r', 'f5', 'mod+1', 'mod+plus', 'mod+shift+plus', 'w', 'shift+d', 'enter', 'tab', 'alt+tab', 'arrowup', 'mod+shift+i', 'f12', 'alt+f4', 'audiovolumeup']) expect(checkKey('grid', k, {}), k).toHaveProperty('kept');
    for (const k of ['1', 'shift+7', '?', 'mod+k', 'alt+m', 'alt+w', 'f2', 'mod+shift+l', '.']) expect(checkKey('grid', k, {}), k).toBe('free');
  });
  it('a taken key moves: the other button is left without it, also after the first gets another', () => {
    expect(checkKey('move', 'r', {})).toEqual({ used: 'rotate' });
    let own: OwnKeys = giveKey({}, 'move', 'r');
    expect([keysOf('move', own), keysOf('rotate', own)]).toEqual([['r'], []]);
    own = giveKey(own, 'move', 'j'); expect(keysOf('rotate', own)).toEqual([]); expect(checkKey('grid', 'm', own)).toBe('free');
    own = giveKey(own, 'grid', 'mod+y'); expect(keysOf('redo', own)).toEqual(['mod+shift+z']); // the other of its two keys stays
    expect(keysOf('grid', giveKey(own, 'grid', null))).toEqual([]);
  });
  it('keeps only what it knows from storage, and an own key wins over a built-in one', () => {
    expect(cleanKeys({ move: ['x'], gone: ['y'], rotate: 'r', scale: [1] })).toEqual({ move: ['x'] }); expect(cleanKeys(null)).toEqual({}); expect(cleanKeys('x')).toEqual({});
    expect(keysOf('rotate', { move: ['r'] })).toEqual([]);
  });
  it('shows keys as they are printed', () => {
    expect(keyText('mod+shift+s', true)).toBe('⌘ ⇧ S'); expect(keyText('mod+s', false)).toBe('Ctrl S'); expect(keyText('f1', true)).toBe('F1'); expect(keyText('space', true)).toBe('Space'); expect(keyText('mod+plus', true)).toBe('⌘ +');
  });
});
