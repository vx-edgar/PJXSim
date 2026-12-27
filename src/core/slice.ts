// Long sums hand the page back every few milliseconds, so dragging and orbiting stay smooth meanwhile.
// While something is dragged or the view turned they wait: the first slow pictures would set the pace of the whole movement.
// A message, not setTimeout: browsers hold nested timeouts back 4 ms each.
import { held } from './view-prefs';

const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel();
const waiting: (() => void)[] = [];
if (channel) { channel.port1.onmessage = () => waiting.shift()?.(); (channel.port1 as any).unref?.(); }
const nextTask = () => new Promise<void>((r) => { if (channel) { waiting.push(r); channel.port2.postMessage(0); } else setTimeout(r); });

export function createSlicer(ms = 8) {
  let t = performance.now();
  return { due: () => performance.now() - t > ms, rest: async () => { do await (held.value ? new Promise<void>((r) => setTimeout(r, 50)) : nextTask()); while (held.value); t = performance.now(); } };
}
