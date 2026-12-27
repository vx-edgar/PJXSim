import { simplified, type Shape } from './simplify';

onmessage = async (e: MessageEvent<Shape>) => {
  const s = await simplified(e.data);
  postMessage(s, { transfer: [s.pos.buffer, s.nrm.buffer, ...(s.uv ? [s.uv.buffer] : [])] });
};
