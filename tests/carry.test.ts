import { describe, expect, it } from 'vitest';
import { carry, pack, unpack } from '../src/access/carry';

const start = { accent: 'red', units: 'mm', keys: {} };
describe('settings go with the person', () => {
  it('a device nobody set up sends nothing, so it never decides for the others', () => expect(carry(start, start, {}, {})).toEqual({ take: {}, send: {} }));
  it('the first time on a device the account wins, and what it lacks goes up', () =>
    expect(carry({ ...start, accent: 'blue', units: 'm' }, start, {}, { accent: 'green' })).toEqual({ take: { accent: 'green' }, send: { units: 'm' } }));
  it('two devices that changed different settings keep both', () =>
    expect(carry({ ...start, units: 'm' }, start, start, { accent: 'green' })).toEqual({ take: { accent: 'green' }, send: { units: 'm' } }));
  it('going back to the built-in value reaches the others', () => {
    expect(carry(start, start, { ...start, accent: 'blue' }, { accent: 'blue' }).send).toEqual({ accent: 'red' });
    expect(carry({ ...start, accent: 'blue' }, start, { ...start, accent: 'blue' }, { accent: 'red' }).take).toEqual({ accent: 'red' });
  });
  it('leaves alone what it does not understand', () => expect(carry(start, start, start, { units: 7, later: true })).toEqual({ take: {}, send: {} }));
  it('the text keeps the shortcuts where 1.7.1 looks for them, and reads its text', () => {
    const all = { keys: { measure: ['7'] }, accent: 'blue' };
    expect(JSON.parse(pack(all)).measure).toEqual(['7']); expect(unpack(pack(all))).toEqual(all);
    expect(unpack('{"measure":["7"]}')).toEqual({ keys: { measure: ['7'] } }); expect(unpack('{}')).toEqual({ keys: {} }); expect(unpack(null)).toEqual({});
    expect(unpack(pack({ accent: 'blue' }))).toEqual({ accent: 'blue' }); expect(unpack(pack({ keys: {} }))).toEqual({ keys: {} });
  });
});
