// Did the page die the last time, instead of being closed? Safari on an iPad ends a page that takes too much memory and opens it again at once:
// if that loads the same project by itself, it dies again, until Safari gives up with "A problem repeatedly occurred".
// A mark stands while the page is in sight and goes when it is left or hidden (a hidden page may be ended at any time, which is no crash).
// shortcut: one mark for all tabs, so a second tab opened beside a running one starts without its last project.
const KEY = 'pjx:running';
type Where = { doc: Pick<Document, 'visibilityState' | 'addEventListener'>; win: Pick<Window, 'addEventListener'>; kept: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> };
export function diedLastTime({ doc, win, kept }: Where = { doc: document, win: window, kept: localStorage }): boolean {
  const died = kept.getItem(KEY) !== null;
  const mark = () => { try { if (doc.visibilityState === 'visible') kept.setItem(KEY, '1'); else kept.removeItem(KEY); } catch { /* no room: no mark */ } };
  mark();
  doc.addEventListener('visibilitychange', mark);
  win.addEventListener('pageshow', mark);
  win.addEventListener('pagehide', () => kept.removeItem(KEY));
  return died;
}
