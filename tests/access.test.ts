import { describe, expect, it } from 'vitest';
import { accessLine, lineTrouble, newCode, readAccessLine, tidyCode } from '../src/access/line';

describe('access codes', () => {
  it('codes are all different, and read back however someone types them', () => {
    const all = Array.from({ length: 500 }, newCode);
    expect(new Set(all).size).toBe(500);
    for (const c of all) { expect(c).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/); expect(tidyCode(` ${c.toLowerCase().replace('-', ' ')} `)).toBe(c); }
    for (const x of ['', 'K7Q2', 'K7Q2-9MXA1', 'K7Q2-9MX0', '../owner']) expect(tidyCode(x)).toBe('');
  });
  it('the access line comes back whole, and a broken one is refused', () => {
    const ids = { webId: 'w', liveUrl: 'https://x.firebasedatabase.app', liveKey: 'k', desktopId: 'd', desktopSecret: 's' };
    expect(readAccessLine(`${accessLine(ids)}\n`)).toEqual(ids);
    expect(readAccessLine(`PJX_ACCESS = ${accessLine(ids)}`)).toEqual(ids);
    for (const [x, why] of [[`${newCode()}\n${newCode()}`, 'access codes'], ['PJXDRIVE-abc', 'setup code'], ['hello', 'no PJXACCESS-'], [accessLine(ids).slice(0, -9), 'cut short'], [accessLine({ ...ids, liveKey: '' }), 'empty: live web key']]) expect(lineTrouble(x)).toContain(why);
    for (const x of ['', 'PJXACCESS-', accessLine(ids).slice(0, -9), accessLine({ ...ids, liveKey: '' })]) expect(readAccessLine(x)).toBeNull();
  });
});
