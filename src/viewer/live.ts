// The side that looks on (a live link's page, or a colleague in the app: src/drive/follow.ts): listens to the room and says when something changed.
import { hear, type Room } from '../share/live';

const QUIET = 50_000; // the editor gives a sign of life every 20 s
export function listen(live: { url: string; room: string; stamp: number }, changed: (room: Room | null) => void): () => void {
  let room: Room | null = null, last = 0, on = false;
  const tell = () => { on = !!room && (room.at ?? 0) >= live.stamp && Date.now() - last < QUIET; changed(on ? room : null); }; // older than this page: left behind by a window that closed badly
  const source = new EventSource(`${live.url}/rooms/${live.room}.json`);
  for (const kind of ['put', 'patch'] as const) source.addEventListener(kind, (e) => {
    const { path, data } = JSON.parse((e as MessageEvent).data);
    room = hear(room, kind, path, data); last = Date.now(); tell();
  });
  const timer = setInterval(() => { if (on && Date.now() - last >= QUIET) tell(); }, 5000);
  return () => { source.close(); clearInterval(timer); };
}
